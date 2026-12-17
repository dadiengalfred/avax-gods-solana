import React from 'react';
import { useNavigate } from 'react-router-dom';

import CustomButton from './CustomButton';
import { useGlobalContext } from '../context';
import { player01, player02 } from '../assets';
import styles from '../styles';

const GameLoad = () => {
  const { walletAddress, contract, gameData, setErrorMessage, startSolo, unavailable } = useGlobalContext();
  const navigate = useNavigate();

  return (
    <div className={`${styles.flexBetween} ${styles.gameLoadContainer}`}>
      <div className={styles.gameLoadBtnBox}>
        <CustomButton
          title="Choose Battleground"
          handleClick={() => navigate('/battleground')}
          restStyles="mt-6"
        />
      </div>

      <div className={`flex-1 ${styles.flexCenter} flex-col`}>
        <h1 className={`${styles.headText} text-center`}>
          Waiting for a <br /> worthy opponent...
        </h1>
        <p className={styles.gameLoadText}>
          {gameData.activeBattle.name} ·{' '}
          {unavailable ? 'Reconnecting to lobby…' : 'Keep this tab open to stay visible.'}
        </p>

        <div className={styles.gameLoadPlayersBox}>
          <div className={`${styles.flexCenter} flex-col`}>
            <img src={player01} className={styles.gameLoadPlayerImg} />
            <p className={styles.gameLoadPlayerText}>{walletAddress.slice(0, 30)}</p>
          </div>

          <h2 className={styles.gameLoadVS}>Vs</h2>

          <div className={`${styles.flexCenter} flex-col`}>
            <img src={player02} className={styles.gameLoadPlayerImg} />
            <p className={styles.gameLoadPlayerText}>??????????</p>
          </div>
        </div>

        <div className="mt-10">
          <p className={`${styles.infoText} text-center mb-5`}>OR</p>

          <CustomButton
            title="Cancel and return to lobby"
            restStyles="block mb-3"
            handleClick={() =>
              contract
                .cancelBattle(gameData.activeBattle.name)
                .then(() => navigate('/create-battle'))
                .catch(setErrorMessage)
            }
          />
          <CustomButton
            title="Cancel and join other battles"
            handleClick={() =>
              contract
                .cancelBattle(gameData.activeBattle.name)
                .then(() => navigate('/join-battle'))
                .catch(setErrorMessage)
            }
          />
        </div>
      </div>
    </div>
  );
};

export default GameLoad;
