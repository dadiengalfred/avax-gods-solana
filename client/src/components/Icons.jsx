import React from 'react';

// One authored set: 24px grid, 2px stroke, square caps, currentColor.
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'square',
  strokeLinejoin: 'miter',
  'aria-hidden': true,
};

export const SwordIcon = (props) => (
  <svg {...base} {...props}>
    <path d="M21 3V6.5L11.5 16L8 12.5L17.5 3Z" fill="currentColor" fillOpacity=".18" />
    <path d="M17 7L10 14" />
    <path d="M5.5 11.5L12.5 18.5" />
    <path d="M7.5 16.5L4 20" />
    <path d="M2.5 20H4.5V22H2.5Z" fill="currentColor" />
  </svg>
);

export const ShieldIcon = (props) => (
  <svg {...base} {...props}>
    <path d="M12 3L20 6V11.5C20 16 16.8 19.6 12 21C7.2 19.6 4 16 4 11.5V6Z" />
    <path d="M12 8V16" />
  </svg>
);

export const InfoIcon = (props) => (
  <svg {...base} {...props}>
    <path d="M4 4H20V20H4Z" />
    <path d="M12 11V16" />
    <path d="M12 8V8.01" />
  </svg>
);

// The mark: a rift cut through a cast block.
export const Mark = (props) => (
  <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
    <rect x="1.5" y="1.5" width="29" height="29" fill="#111114" />
    <path d="M17.5 5L12 15.5H17L13.5 27L21 13.5H16L17.5 5Z" fill="#f65311" />
  </svg>
);
