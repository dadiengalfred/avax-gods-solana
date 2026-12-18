import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import CustomButton from './CustomButton';
import { useGlobalContext } from '../context';
import { gameRules } from '../assets';
import { InfoIcon } from './Icons';
import styles from '../styles';

const GameInfo = () => {
  const { contract, gameData, setErrorMessage, solo, leaveSolo } = useGlobalContext();
  const [toggleSidebar, setToggleSidebar] = useState(false);
  const navigate = useNavigate();

  const handleBattleExit = async () => {
    if (solo) return leaveSolo();
    if (
      gameData.activeBattle.privateMode &&
      !window.confirm('Forfeit on Solana? Your opponent wins and the private session is abandoned.')
    )
      return;
    try {
      await contract.quitBattle(gameData.activeBattle);
    } catch (error) {
      setErrorMessage(error);
    }
  };

  return (
    <>
      <div className={styles.gameInfoIconBox}>
        <div className={`${styles.gameInfoIcon} ${styles.flexCenter}`} role="button" aria-label="Rules" onClick={() => setToggleSidebar(true)}>
          <InfoIcon className="w-6 h-6" />
        </div>
      </div>

      <div
        className={`${styles.gameInfoSidebar} ${toggleSidebar ? 'translate-x-0' : 'translate-x-full'} ${styles.flexBetween}`}
      >
        <div className="flex flex-col">
          <div className={styles.gameInfoSidebarCloseBox}>
            <div
              className={`${styles.flexCenter} ${styles.gameInfoSidebarClose}`}
              onClick={() => setToggleSidebar(false)}
            >
              Close
            </div>
          </div>

          <h3 className={styles.gameInfoHeading}>Rules</h3>

          <div className="mt-3">
            {gameRules.map((rule, index) => (
              <p key={`game-rule-${index}`} className={styles.gameInfoText}>
                {rule}
              </p>
            ))}
          </div>
        </div>

        <div className={`${styles.flexBetween} mt-10 gap-4 w-full`}>
          <CustomButton secondary title="Arena" handleClick={() => navigate('/battleground')} />
          <CustomButton secondary title="Exit battle" handleClick={() => handleBattleExit()} />
        </div>
      </div>
    </>
  );
};

export default GameInfo;
