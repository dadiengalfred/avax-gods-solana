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
    <div className="flex flex-col items-start gap-3 text-ink-2 max-w-[52ch]">
      <CustomButton
        disabled={!contract}
        title={
          unclaimed
            ? 'Reveal saved victory card'
            : local
              ? 'Play vs Computer, practice'
              : 'Play vs Computer'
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
        <p className="text-ink font-medium">
          {equipped ? 'Card equipped. Its bonus HP applies when the match starts.' : 'No card equipped. Equip one in the market for bonus HP.'}
        </p>
      )}
      <button className="link text-ink mb-3" onClick={() => navigate('/market')}>
        Victory market: your cards and equipment
      </button>
      <CustomButton
        secondary
        title={contract?.network === 'local' ? 'Play multiplayer' : 'Play online'}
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
