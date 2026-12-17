import React from 'react';

import styles from '../styles';

const CustomButton = ({ title, handleClick, restStyles, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    className={`${styles.btn} disabled:opacity-50 ${restStyles}`}
    onClick={handleClick}
  >
    {title}
  </button>
);

export default CustomButton;
