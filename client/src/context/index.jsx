import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

import { useLobby } from './useLobby';
import { friendlyError, isTransient } from '../contract/rpc';

const GlobalContext = createContext();
export const useGlobalContext = () => useContext(GlobalContext);
const empty = { players: [], pendingBattles: [], battles: [] };

export function GlobalContextProvider({ children }) {
  const [battleGround, setBattleGround] = useState(() => {
    const saved = localStorage.getItem('battleground');
    return ['bg-void', 'bg-forge', 'bg-frost', 'bg-grove'].includes(saved) ? saved : 'bg-forge';
  });
  const [battleName, setBattleName] = useState('');
  const [contract, setContract] = useState(null);
  const [gameData, setGameData] = useState(empty);
  const [showAlert, setShowAlert] = useState({ status: false });
  const [loadedContract, setLoadedContract] = useState(null);
  // Finished computer match the player closed, per wallet, so a reload does not reopen it.
  const [closed, setClosed] = useState({});
  // Card the player carries into computer battles. Stored per browser.
  const [equipped, setEquipped] = useState(() => localStorage.getItem('rift-relics-equip') || '');
  function equip(id) {
    localStorage.setItem('rift-relics-equip', id || '');
    setEquipped(id || '');
  }
  const walletAddress = contract?.owner;
  const closedKey = 'rift-relics-dismissed:' + walletAddress;
  const dismissed = walletAddress
    ? closed[walletAddress] ?? (Number(localStorage.getItem(closedKey)) || 0)
    : 0;
  function dismiss(nonce) {
    if (!walletAddress) return;
    setClosed((c) => ({ ...c, [walletAddress]: nonce }));
    if (nonce) localStorage.setItem(closedKey, String(nonce));
    else localStorage.removeItem(closedKey);
  }
  const player1Ref = useRef(),
    player2Ref = useRef();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { online, unavailable } = useLobby(contract, gameData.activeBattle, pathname === '/join-battle');
  const liveBattles = gameData.pendingBattles.filter(
    (b) =>
      b.players[0] !== walletAddress && online.includes([contract.network, b.pubkey, b.players[0]].join('/')),
  );
  const match = gameData.match;
  const fighter = (i) => ({
    health: match.health[i],
    mana: match.mana[i],
    att: match.attack[i],
    def: 10 - match.attack[i],
    playerName: i ? 'Computer' : gameData.players.find((p) => p.playerAddress === walletAddress)?.playerName,
    playerAddress: i ? 'Computer' : walletAddress,
  });
  const solo =
    match &&
    (match.delegated ||
      match.status === 1 ||
      (match.status === 2 && dismissed !== match.nonce && !gameData.activeBattle) ||
      (match.status === 3 && dismissed !== match.nonce && !gameData.activeBattle))
      ? {
          ...match,
          human: fighter(0),
          cpu: fighter(1),
          result: [null, null, 'Victory', 'Defeat', 'Forfeit', 'Claimed'][match.status],
          summary: match.last ? (match.last === 1 ? 'Computer attacked' : 'Computer defended') : '',
        }
      : null;
  async function startSolo() {
    if (match?.status === 2) return dismiss(0);
    if (!contract) return setErrorMessage('Connect a Solana devnet wallet to play the computer.');
    try {
      let relic = null;
      if (equipped) {
        const card = (await contract.market()).find((c) => c.pubkey === equipped);
        // Sold or listed cards cannot fight. Drop the stale choice instead of failing.
        if (card?.owner === contract.owner && card.rarity && !card.ask) relic = card.pubkey;
        else equip('');
      }
      await contract.startSolo(match?.nonce || 0, relic);
    } catch (e) {
      setErrorMessage(e);
    }
  }
  async function leaveSolo() {
    if (solo.status === 3 || solo.status === 2) {
      dismiss(solo.nonce);
      return;
    }
    if (solo.status === 1 && window.confirm('Forfeit this match? No card will be awarded.')) {
      try {
        await contract.turn(solo, 0);
      } catch (e) {
        setErrorMessage(e);
      }
    }
  }
  function setErrorMessage(error) {
    const message = friendlyError(error);
    setShowAlert({ status: true, type: 'failure', message: message.slice(0, 150) });
  }
  useEffect(() => {
    if (!showAlert.status) return;
    const id = setTimeout(() => setShowAlert({ status: false }), 5000);
    return () => clearTimeout(id);
  }, [showAlert]);
  useEffect(() => {
    if (!contract) return;
    let stopped = false,
      timer,
      previous;
    async function refresh() {
      try {
        const next = await contract.snapshot();
        if (stopped) return;
        setLoadedContract(contract);
        const prior = previous?.activeBattle;

        if (prior?.battleStatus === 1) {
          const ended = next.battles.find((b) => b.pubkey === prior.pubkey && b.battleStatus === 2);
          if (ended) {
            const won = ended.winner === walletAddress;
            setShowAlert({
              status: true,
              type: won ? 'success' : 'failure',
              message: won ? 'You won the battle!' : 'You lost the battle!',
            });
            setBattleName('');
          }
        }
        if (previous?.match?.status === 2 && next.match?.status === 5) navigate('/market');
        if (JSON.stringify(previous) !== JSON.stringify(next)) setGameData(next);
        previous = next;
      } catch (e) {
        // Background refreshes retry on the next tick, so devnet hiccups need no pop-up.
        if (!stopped && !e.quiet && !isTransient(e)) setErrorMessage(e);
      }
      if (!stopped)
        timer = setTimeout(
          refresh,
          previous?.activeBattle?.privateMode || previous?.match?.delegated ? 600 : 1800,
        );
    }
    refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [contract]);
  useEffect(() => {
    // The admin dashboard has its own login and never follows the game's wallet flow.
    if (pathname === '/admin') return;
    let target;
    if (solo) {
      if (pathname !== '/battleground' || solo.result) target = '/computer';
    } else if (!contract || !gameData.players.length) target = '/';
    else if (pathname === '/battleground') return;
    else if (gameData.activeBattle?.battleStatus === 1) target = '/battle/' + gameData.activeBattle.name;
    else if (!['/join-battle', '/market'].includes(pathname)) target = '/create-battle';
    if (target && target !== pathname) navigate(target, { replace: true });
  }, [gameData, contract, pathname, solo]);
  return (
    <GlobalContext.Provider
      value={{
        solo,
        equipped,
        equip,
        leaveSolo,
        startSolo,
        liveBattles,
        unavailable,
        contract,
        checkingPlayer: !!contract && loadedContract !== contract,
        setContract,
        gameData,
        walletAddress,
        player1Ref,
        player2Ref,
        battleGround,
        setBattleGround,
        battleName,
        setBattleName,
        setErrorMessage,
        showAlert,
        setShowAlert,
      }}
    >
      {children}
    </GlobalContext.Provider>
  );
}
