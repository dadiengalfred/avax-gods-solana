import React from 'react';

const CustomButton = ({ title, handleClick, restStyles = '', disabled, secondary }) => (
  <button
    type="button"
    disabled={disabled}
    className={`${secondary ? 'btn-secondary' : 'btn-primary'} w-fit ${restStyles}`}
    onClick={handleClick}
  >
    {title}
  </button>
);

export default CustomButton;
