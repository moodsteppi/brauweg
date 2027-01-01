/** Die Zeichen an den Knöpfen rund um das Spiel: eine Tintenlinie im Feld von 24 × 24. Der Text steht immer daneben, für Vorleser gibt es sie nicht. */
import type { ReactNode } from 'react';

const PFADE = {
  verlassen: 'M10 4H5v16h5M9 12h11M16 8l4 4-4 4',
  hinein: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4',
  neu: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  zurueck: 'M15 5l-7 7 7 7',
  weiter: 'M4 12h15M13 6l6 6-6 6',
  zu: 'M6 6l12 12M18 6L6 18',
  haken: 'M5 13l5 5 9-12',
  nochmal: 'M19.5 13a7.5 7.5 0 1 1-2-6.2L20 9M20 3.5V9h-5.5',
  teilen: 'M12 15V4M7.5 8L12 3.5 16.5 8M5 12v8h14v-8',
  freunde: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-4 2.5-6 6.5-6s6.5 2 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14.5c2 .9 3 2.8 3 5.5',
  anleitung: 'M12 7C10 5 7 5 3.5 5v13c3.5 0 6.5 0 8.5 2 2-2 5-2 8.5-2V5C17 5 14 5 12 7ZM12 7v13',
  karte: 'M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5ZM9 4v13.5M15 6.5V20',
  haus: 'M3 11.5L12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-6h4v6',
  wuerfel: 'M4.5 4.5h15v15h-15ZM9 9v.1M15 15v.1M15 9v.1M9 15v.1',
  ziel: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  nichtMehr: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6ZM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM4 4l16 16',
  mensch: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 21c0-5 3-7.5 7.5-7.5s7.5 2.5 7.5 7.5Z',
  alien: 'M12 3c5 0 8.5 3 8.5 7 0 5-4.5 11-8.5 11S3.5 15 3.5 10c0-4 3.5-7 8.5-7ZM8 10l2.5 2M16 10l-2.5 2',
  stick: 'M12 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM12 9v6M4 15h16v6H4Z',
  finger: 'M9 13V4.3a1.8 1.8 0 0 1 3.6 0V10l5 1c1.7.4 2.5 1.5 2.2 3.2l-.8 4.3c-.3 1.7-1.4 2.5-3 2.5h-3.2c-1.3 0-2.3-.5-3-1.6L5 14.3c-.8-1.4.8-2.8 2-1.7Z',
  tasten: 'M8.8 4h6.4v6.4H8.8ZM1.8 13.2h6.4v6.4H1.8ZM8.8 13.2h6.4v6.4H8.8ZM15.8 13.2h6.4v6.4h-6.4Z',
  maus: 'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0ZM12 4v6',
  vibration: 'M8 4h8v16H8ZM4 8.5v7M20 8.5v7',
} as const;
export type Symbolart = keyof typeof PFADE | 'los';

export function Symbol({ art }: { art: Symbolart }): ReactNode {
  return (
    <svg className="sk-symbol" viewBox="0 0 24 24" aria-hidden="true">
      {art === 'los' ? <path d="M7 4.5l12.5 7.5L7 19.5Z" fill="currentColor" /> : <path d={PFADE[art]} />}
    </svg>
  );
}
