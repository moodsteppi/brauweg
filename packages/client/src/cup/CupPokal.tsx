import { useId } from 'react';

/**
 * Der Cup-Pokal: goldener Pokal mit Stechpalme und Schneehaube, gezeichnet
 * statt bestellt — eine Form für Kopf, Podest und Zahlen, in jeder Größe
 * scharf. Keine Emojis (Vorgabe für den Cup).
 */
export function CupPokal({ groesse = 24, className = '' }: { groesse?: number; className?: string }): React.JSX.Element {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={`cup-pokal ${className}`} width={groesse} height={groesse} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fff1b0" />
          <stop offset=".45" stopColor="#f5c02e" />
          <stop offset="1" stopColor="#b9780f" />
        </linearGradient>
        <linearGradient id={`s${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dbe6ff" />
        </linearGradient>
      </defs>
      <g stroke="#5a3300" strokeWidth="2.2" strokeLinejoin="round">
        <path d="M14 14h-6c0 10 5 15 11 16M50 14h6c0 10-5 15-11 16" fill="none" />
        <path d="M14 10h36v8c0 12-7 20-18 20S14 30 14 18z" fill={`url(#g${id})`} />
        <path d="M27 38h10v8H27z" fill={`url(#g${id})`} />
        <path d="M19 46h26l3 8H16z" fill={`url(#g${id})`} />
      </g>
      <path d="M13 11c3-4 9-5 12-3 3-3 10-3 14 0 3-2 9-1 12 3-2 2-6 2-8 1-3 2-8 2-11 1-3 1-8 1-11-1-3 1-6 1-8-1z" fill={`url(#s${id})`} stroke="#9fb3e0" strokeWidth="1" />
      <path d="M21 22c3-1 6 0 8 3-3 1-6 0-8-3zm22 0c-3-1-6 0-8 3 3 1 6 0 8-3z" fill="#2e8b57" stroke="#14532d" strokeWidth="1.2" />
      <circle cx="30" cy="25.5" r="2.4" fill="#d94b55" stroke="#7f1d1d" strokeWidth="1" />
      <circle cx="34" cy="25.5" r="2.4" fill="#e65a64" stroke="#7f1d1d" strokeWidth="1" />
      <circle cx="32" cy="22.6" r="2.2" fill="#d94b55" stroke="#7f1d1d" strokeWidth="1" />
      <path d="M22 16c1 6 3 10 6 13" stroke="#fff8d6" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".7" />
    </svg>
  );
}
