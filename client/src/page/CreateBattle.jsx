import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useGlobalContext } from '../context';
import { CustomButton, GameLoad, PageHOC } from '../components';

const CreateBattle = () => {
  const { contract, gameData, startSolo, equipped } = useGlobalContext();
  const local = contract?.network === 'local';
  const unclaimed = gameData.match?.status === 2;
  const navigate = useNavigate();
  if (gameData.activeBattle?.battleStatus === 0) return <GameLoad />;
  return (
    <div className="flex flex-col items-start gap-3 font-rajdhani text-siteWhite">
      <CustomButton
        disabled={!contract}
        title={
          unclaimed
            ? 'Reveal saved victory card'
            : local
              ? 'Play vs Computer · Practice'
              : 'Play vs Computer · Devnet'
        }
        handleClick={startSolo}
      />
      <p className="mb-3">
        {local
          ? 'Practice on a local validator. No tradable rewards.'
          : unclaimed
            ? 'Your win is saved. Claim the card before starting another computer battle.'
            : 'One signature starts the match on a MagicBlock Ephemeral Rollup. Every turn after that is free and needs no wallet pop-up. Win to unlock a tradable card.'}
      </p>
      {!local && (
        <p className="text-yellow-300">
          {equipped ? 'Card equipped · bonus HP applies at the start of the match' : 'No card equipped · equip one in the market for bonus HP'}
        </p>
      )}
      <button className="text-white underline mb-3" onClick={() => navigate('/market')}>
        Victory market · My cards · Equip
      </button>
      <CustomButton
        title={contract?.network === 'local' ? 'Play Multiplayer' : 'Play Online'}
        handleClick={() => navigate('/join-battle')}
      />
      <p>
        {contract?.network === 'local'
          ? 'Find players on this local validator.'
          : 'Find active players on Solana devnet.'}
      </p>
    </div>
  );
};
export default PageHOC(
  CreateBattle,
  <>
    Choose your <br /> battle
  </>,
  <>Collect cards or face another player.</>,
);
