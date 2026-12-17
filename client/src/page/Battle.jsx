/* eslint-disable prefer-destructuring */
import React, { useEffect, useState } from 'react';

import styles from '../styles';
import { ActionButton, Alert, Card, GameInfo, PlayerInfo } from '../components';
import { useGlobalContext } from '../context';
import {
  attack,
  attackSound,
  defense,
  defenseSound,
  player01 as player01Icon,
  player02 as player02Icon,
} from '../assets';

import Arena from '../components/Arena';
import { playAudio } from '../utils/animation.js';

const Battle = () => {
  const {
    contract,
    solo,
    leaveSolo,
    startSolo,
    gameData,
    battleGround,
    walletAddress,
    setErrorMessage,
    showAlert,
    player1Ref,
    player2Ref,
  } = useGlobalContext();

  const [thinking, setThinking] = useState(false);
  const [pending, lock] = useState(false);
  const [latency, setLatency] = useState(null);
  const [stuck, setStuck] = useState(false);
  // The deciding turn commits to Solana by itself. Offer a manual commit only if it stalls.
  const settling = !!(solo?.delegated && solo.status !== 1);
  useEffect(() => {
    setStuck(false);
    if (!settling) return;
    const id = setTimeout(() => setStuck(true), 25000);
    return () => clearTimeout(id);
  }, [settling]);
  const battle = gameData.activeBattle;
  if (!solo && battle?.battleStatus !== 1) return null;
  const local = contract?.network === 'local';
  const player1 = solo?.human ?? gameData.players.find((p) => p.playerAddress === walletAddress);
  const player2 = {
    ...(solo?.cpu ?? gameData.players.find((p) => p.playerAddress !== walletAddress)),
    att: 'X',
    def: 'X',
  };
  async function run(fn) {
    if (pending) return;
    lock(true);
    try {
      await fn();
    } catch (e) {
      setErrorMessage(e);
    } finally {
      lock(false);
    }
  }
  const waiting =
    pending ||
    battle?.step ||
    (solo ? thinking || !!solo.result : battle.moves[battle.players.indexOf(walletAddress)] !== 0);
  const makeAMove = async (choice) => {
    if (waiting) return;
    try {
      if (choice === 1 && player1.mana < 3) throw Error('Defend to recover mana. Attacking costs 3.');
      playAudio(choice === 1 ? attackSound : defenseSound).catch(() => {});
      if (!solo) {
        await contract.play(battle, choice);
        return;
      }
      setThinking(true);
      const started = performance.now();
      await contract.turn(solo, choice);
      setLatency(Math.round(performance.now() - started));
      await new Promise((done) => setTimeout(done, 850));
    } catch (error) {
      setErrorMessage(error);
    } finally {
      setThinking(false);
    }
  };

  return (
    <div className={`arena ${styles.flexBetween} ${styles.gameContainer} ${battleGround}`}>
      <Arena
        fighters={[player1, player2]}
        refs={[player1Ref, player2Ref]}
        round={solo ? solo.round : battle.round}
      />
      {showAlert?.status && <Alert type={showAlert.type} message={showAlert.message} />}

      <PlayerInfo player={player2} playerIcon={player02Icon} mt />

      <div className={`${styles.flexCenter} flex-col arena-table`}>
        <Card card={player2} title={player2?.playerName} cardRef={player2Ref} playerTwo />

        {solo ? (
          <div
            hidden={!!solo.result}
            className="text-white text-center font-rajdhani bg-black bg-opacity-60 rounded-lg py-2 px-3"
            aria-live="polite"
          >
            <strong>
              {solo.delegated ? '⚡ MagicBlock Ephemeral Rollup' : local ? 'Local practice' : 'Solana devnet'} ·
              Round {solo.round + 1}
            </strong>
            {solo.delegated && (
              <p className="text-xs text-purple-200">
                Zero fees · No wallet pop-ups
                {latency ? ' · Last turn confirmed in ' + latency + ' ms' : ''}
              </p>
            )}
            {solo.bonus > 0 && <p className="text-xs text-yellow-300">Equipped card · +{solo.bonus} HP</p>}
            <p>{solo.summary || 'Attack costs 3 mana · Defend restores 3'}</p>
          </div>
        ) : (
          <div className="rounded-xl bg-black bg-opacity-80 text-white p-3 text-center font-rajdhani">
            {battle.privateMode ? (
              <strong>MagicBlock · {battle.step ? 'Private arena setup' : 'Private turns'}</strong>
            ) : (
              <strong>Public battle · Solana</strong>
            )}
            {contract.network === 'devnet' &&
              (battle.step || (!battle.privateMode && !battle.round && !battle.moves.some(Boolean))) && (
                <div>
                  <button
                    disabled={pending || battle.step?.startsWith('Syncing')}
                    className="text-purple-200 underline"
                    onClick={() => run(() => contract.privateStep(battle))}
                  >
                    {pending
                      ? 'Confirming…'
                      : battle.step ||
                        (battle.authenticated
                          ? 'Open private arena · rent + 0.002 test SOL'
                          : 'Authenticate for private play')}
                  </button>
                </div>
              )}
            {!battle.step && waiting && <p>Waiting for your opponent…</p>}
          </div>
        )}
        <div className="flex items-center flex-row">
          <ActionButton
            label="Attack"
            disabled={waiting}
            imgUrl={attack}
            handleClick={() => makeAMove(1)}
            restStyles="mr-2 hover:border-yellow-400"
          />

          <Card card={player1} title={player1?.playerName} cardRef={player1Ref} restStyles="mt-3" />

          <ActionButton
            label="Defend"
            disabled={waiting}
            imgUrl={defense}
            handleClick={() => makeAMove(2)}
            restStyles="ml-6 hover:border-red-600"
          />
        </div>
      </div>

      <PlayerInfo player={player1} playerIcon={player01Icon} />

      {solo?.status === 1 && (
        <button
          className="absolute top-3 left-3 text-white bg-black bg-opacity-60 rounded-lg p-2 font-rajdhani"
          onClick={leaveSolo}
        >
          Forfeit
        </button>
      )}
      {solo?.result && !thinking ? (
        <div
          className="fixed inset-0 z-[9] bg-black bg-opacity-90 overflow-y-auto px-5 text-center flex flex-col gap-5 items-center justify-center font-rajdhani text-white"
          role="dialog"
          aria-label="Battle result"
        >
          <h1 className={styles.headText}>{solo.result}</h1>
          <p>
            Round {solo.round} · {solo.summary}
          </p>
          {local && solo.status === 2 ? (
            <>
              <p>Local practice win. Only devnet battles earn tradable cards.</p>
              <button className={styles.btn} onClick={() => window.location.assign('/')}>
                Start fresh or connect a devnet wallet
              </button>
              <p className="text-sm">This ends your temporary local session.</p>
            </>
          ) : settling ? (
            <>
              <p className="animate-pulse">Committing the result from MagicBlock to Solana…</p>
              {stuck && (
                <button className={styles.btn} disabled={pending} onClick={() => run(() => contract.returnSolo())}>
                  {pending ? 'Confirming…' : 'Commit result manually'}
                </button>
              )}
            </>
          ) : solo.status === 2 ? (
            <>
              <p>One mystery card · Claim pays devnet rent, network and VRF fees.</p>
              <button
                className={styles.btn}
                disabled={pending}
                onClick={() => run(() => contract.claim(solo))}
              >
                {pending ? 'Requesting randomness…' : 'Reveal with MagicBlock VRF'}
              </button>
              <button className="underline" disabled={pending} onClick={leaveSolo}>
                Save for later and return to lobby
              </button>
            </>
          ) : (
            <>
              <button className={styles.btn} onClick={startSolo}>
                Play again
              </button>
              <button className="underline" onClick={leaveSolo}>
                Return to lobby
              </button>
            </>
          )}
        </div>
      ) : (
        <GameInfo />
      )}
    </div>
  );
};

export default Battle;
