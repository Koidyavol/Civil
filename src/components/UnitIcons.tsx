import React from 'react';
import { UnitType } from '../game/types';

export const UNIT_ACCENT_COLOR: Record<UnitType, string> = {
  infanteri: '#e5d8b8',
  tank: '#e0a64b',
  artileri: '#e07a47',
  kapal: '#4ea8de',
  pesawat: '#80d4ff',
  rudal: '#ff5e47',
  pertahanan_udara: '#6ee0a4',
};

export const UnitIcon: React.FC<{ type: UnitType; className?: string }> = ({
  type,
  className = 'w-4 h-4',
}) => {
  const stroke = 'currentColor';
  switch (type) {
    case 'infanteri':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="12" cy="6" r="3" />
          <path d="M7 20v-4a5 5 0 0 1 10 0v4" />
          <path d="M17 4l4 8" />
        </svg>
      );
    case 'tank':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M3 16a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1Z" />
          <path d="M7 14l1-5h7l1 5" />
          <path d="M15.5 10.5H22" />
        </svg>
      );
    case 'artileri':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="9" cy="17" r="3" />
          <path d="M11.5 15.5L21 7" />
          <path d="M3 19h10" />
          <path d="M19 5l2 2" />
        </svg>
      );
    case 'kapal':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M3 15l2 4h14l2-4H3Z" />
          <path d="M6 15v-4h10v4" />
          <path d="M10 11V7h3v4" />
          <path d="M16 12h4" />
        </svg>
      );
    case 'pesawat':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 3l2.5 7L21 13l-6.5 1.5L13 21h-2l-1.5-6.5L3 13l6.5-3L12 3Z" />
        </svg>
      );
    case 'rudal':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M14 4c3 0 6 3 6 6-3 3-7 7-10 10l-6-6c3-3 7-7 10-10Z" />
          <path d="M6 18l-2 2" />
          <path d="M13 8l3 3" />
        </svg>
      );
    case 'pertahanan_udara':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M4 20h16" />
          <path d="M7 20l5-8 5 8" />
          <path d="M12 12V4" />
          <path d="M8 7a6 6 0 0 1 8 0" />
        </svg>
      );
  }
};
