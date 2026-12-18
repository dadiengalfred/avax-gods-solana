import React from 'react';

import { SwordIcon, ShieldIcon } from './Icons';

// A move is a cast plate: big icon, the move in Oswald capitals, its mana cost underneath.
const MOVES = {
  Attack: { Icon: SwordIcon, cost: 'Costs 3 mana', face: 'bg-ember text-ink', hover: 'hover:bg-[#ff6a2c]' },
  Defend: { Icon: ShieldIcon, cost: 'Restores 3 mana', face: 'bg-plate text-ink', hover: 'hover:bg-plate-ink' },
};

const ActionButton = ({ label, disabled, handleClick, restStyles = '' }) => {
  const { Icon, cost, face, hover } = MOVES[label];
  return (
    <button
      type="button"
      aria-label={`${label}, ${cost.toLowerCase()}`}
      disabled={disabled}
      onClick={handleClick}
      className={`group relative flex flex-col items-center justify-between sm:w-44 w-28 sm:h-56 h-40 border-[3px] border-ink ${face} ${hover}
        shadow-[6px_6px_0_#111114] transition-[translate,box-shadow,background-color] duration-100 ease-out
        enabled:active:translate-x-[4px] enabled:active:translate-y-[4px] enabled:active:shadow-[2px_2px_0_#111114]
        disabled:opacity-70 disabled:saturate-50 disabled:cursor-not-allowed motion-reduce:transition-none ${restStyles}`}
    >
      <span className="w-full border-b-[3px] border-ink py-1.5 font-display font-bold uppercase sm:text-3xl text-lg leading-none bg-ink text-plate-ink">
        {label}
      </span>
      <Icon className="sm:w-24 sm:h-24 w-14 h-14 transition-transform duration-100 group-enabled:group-hover:-rotate-6 motion-reduce:transition-none" />
      <span className="w-full border-t-2 border-ink/40 py-1.5 font-body font-semibold sm:text-sm text-[11px] leading-tight">{cost}</span>
    </button>
  );
};

export default ActionButton;
