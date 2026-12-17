import React from 'react';

import styles from '../styles';

const ActionButton = ({ imgUrl, label, disabled, handleClick, restStyles }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    disabled={disabled}
    className={`${styles.gameMoveBox} ${styles.flexCenter} ${styles.glassEffect} ${restStyles} `}
    onClick={handleClick}
  >
    <img src={imgUrl} alt="" className={styles.gameMoveIcon} />
  </button>
);

export default ActionButton;
