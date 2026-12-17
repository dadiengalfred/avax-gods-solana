import React, { useState, useEffect } from 'react';
import { useGlobalContext } from '../context';
import { CustomButton, CustomInput, GameLoad, PageHOC } from '../components';
import styles from '../styles';

const JoinBattle = () => {
  const { contract, liveBattles, unavailable, gameData, setErrorMessage, startSolo } = useGlobalContext();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (gameData.activeBattle) setBusy(false);
  }, [gameData.activeBattle]);
  if (gameData.activeBattle?.battleStatus === 0) return <GameLoad />;
  async function submit(join) {
    if (busy) return;
    setBusy(true);
    try {
      if (join) await contract.joinBattle(join);
      else await contract.createBattle(name);
    } catch (e) {
      setErrorMessage(e);
      setBusy(false);
    }
  }
  return (
    <>
      <h2 className={styles.joinHeadText}>
        {contract?.network === 'local' ? 'Local validator' : 'Solana devnet'} · {liveBattles.length} open{' '}
        {liveBattles.length === 1 ? 'battle' : 'battles'}
      </h2>
      <div className={styles.joinContainer}>
        {liveBattles.map((b) => (
          <div key={b.pubkey} className={styles.flexBetween}>
            <p className={styles.joinBattleTitle}>
              <span className="text-green-400">●</span> {b.name} · {b.players[0].slice(0, 6)}…
            </p>
            <CustomButton title="Join" handleClick={() => submit(b.name)} disabled={busy} />
          </div>
        ))}
        {!liveBattles.length && (
          <p className={styles.joinLoading}>
            {unavailable
              ? 'Lobby service unavailable. Retrying…'
              : 'No hosts active right now. Start a battle or play the computer.'}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-4">
        <CustomInput
          label="Host a battle"
          placeHolder="Enter battle name"
          value={name}
          handleValueChange={setName}
        />
        <CustomButton
          title={busy ? 'Confirming…' : 'Create Battle'}
          handleClick={() => submit()}
          disabled={busy || !name || unavailable}
        />
        <button
          type="button"
          className="text-white underline text-left font-rajdhani text-lg"
          disabled={busy || contract?.network !== 'devnet'}
          onClick={startSolo}
        >
          Play vs Computer · Devnet fees apply
        </button>
      </div>
    </>
  );
};
export default PageHOC(
  JoinBattle,
  <>Multiplayer</>,
  <>Join an active host or invite a challenger. The list updates automatically.</>,
);
