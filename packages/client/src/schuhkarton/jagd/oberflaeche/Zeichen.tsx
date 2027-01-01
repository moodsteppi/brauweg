/**
 * Was auf einer Taste oder einem Controllerknopf steht, klein am Knopf im Bild. Es richtet sich danach, womit gerade gespielt wird
 * (eingabe/geraet.ts): am Handy nichts, mit der Tastatur der Name der Taste, mit dem Controller sein Knopf, so beschriftet wie der in der Hand.
 */
import type { ReactNode } from 'react';

import type { PadFamilie } from '../../../eingabe/pads';
import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { useGeraet, usePadArt } from '../eingabe/geraet';
import type { Padknopf } from '../eingabe/padwerte';

/** Griffe, für die es beides gibt. Die Tasten selbst liest tasten.ts, die Knöpfe padtasten.ts. */
const GRIFFE = {
  gross: { taste: 'leer', pad: 'ja' },
  greifen: { taste: 'E', pad: 'ja' },
  schlag: { taste: 'leer', pad: 'links' },
  horchen: { taste: 'Q', pad: 'oben' },
  uebersicht: { taste: '1', pad: 'nein' },
  /** Der kleine Knopf des Menschen neben dem großen: loslassen oder tanzen. Oben liegt bei ihm schon die Karte. */
  nebenbei: { taste: 'Q', pad: 'links' },
  karte: { taste: 'M', pad: 'oben' },
  abbrechen: { taste: 'Q', pad: 'nein' },
  weiter: { taste: 'Enter', pad: 'wahl' },
  folgen: { taste: 'E', pad: 'oben' },
  haus: { taste: 'M', pad: 'nein' },
} as const satisfies Record<string, { taste: string; pad: Padknopf }>;
export type Griffart = keyof typeof GRIFFE;
/** Tasten, die auf jeder Sprache anders heißen. */
const NAMEN = ['leer', 'umschalt', 'pfeile'] as const;
export const tastenname = (k: string): string => ((NAMEN as readonly string[]).includes(k) ? t(`schuhkarton.taste.${k}`) : k);

export type Padzeichenart = Padknopf | 'stickLinks' | 'stickRechts' | 'kreuz';
const XBOX = { ja: 'A', nein: 'B', links: 'X', oben: 'Y' } as const, SWITCH = { ja: 'A', nein: 'B', links: 'Y', oben: 'X' } as const;
/** Helle Farben auf dunklem Knopf, wie sie auf den Controllern stehen. */
const TON: Readonly<Partial<Record<PadFamilie, Record<keyof typeof XBOX, string>>>> = {
  xbox: { ja: '#a6e07a', nein: '#ff9a8a', links: '#8fcbff', oben: '#ffdc62' },
  playstation: { ja: '#a9c8ff', nein: '#ffa1a1', links: '#f4b1e2', oben: '#8fe6c8' },
};
const FORM = { ja: 'M-6 -6L6 6M6 -6L-6 6', nein: 'M7 0A7 7 0 1 1 -7 0A7 7 0 1 1 7 0Z', links: 'M-6.2 -6.2H6.2V6.2H-6.2Z', oben: 'M0 -7.5L7.2 5H-7.2Z' } as const;
const SCHULTER: Record<'xbox' | 'playstation' | 'nintendo', Record<'lt' | 'rt' | 'lb' | 'rb', string>> = {
  xbox: { lt: 'LT', rt: 'RT', lb: 'LB', rb: 'RB' }, playstation: { lt: 'L2', rt: 'R2', lb: 'L1', rb: 'R1' }, nintendo: { lt: 'ZL', rt: 'ZR', lb: 'L', rb: 'R' },
};
const Schrift = ({ children, farbe = FARBE.creme, s = 17 }: { children: string; farbe?: string; s?: number }): ReactNode => <text y={s * 0.36} textAnchor="middle" fontSize={s} fontWeight="900" fill={farbe} stroke="none">{children}</text>;

/** Ein Knopf, rund 32 Einheiten groß, Mitte bei (0, 0). Er liegt in den Bildern der kleinen Spiele wie in der Anzeige. */
export function Padbild({ an, familie }: { an: Padzeichenart; familie: PadFamilie }): ReactNode {
  const f = familie === 'andere' ? 'xbox' : familie, dunkel = { fill: FARBE.tinte, stroke: FARBE.creme, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const, strich = { ...dunkel, fill: 'none', strokeWidth: 2.6 };
  if (an === 'ja' || an === 'nein' || an === 'links' || an === 'oben') {
    const farbe = TON[f]?.[an] ?? FARBE.creme;
    return <><circle r="14.5" {...dunkel} />{f === 'playstation' ? <path d={FORM[an]} {...strich} stroke={farbe} /> : <Schrift farbe={farbe}>{(f === 'nintendo' ? SWITCH : XBOX)[an]}</Schrift>}</>;
  }
  if (an === 'lt' || an === 'rt' || an === 'lb' || an === 'rb') return <><path d="M-17 11V-3Q-17 -11 -9 -11H9Q17 -11 17 -3V11Z" {...dunkel} /><Schrift s={14}>{SCHULTER[f][an]}</Schrift></>;
  if (an === 'stickLinks' || an === 'stickRechts' || an === 'l3' || an === 'r3') return <><circle r="15" {...dunkel} /><circle r="9.5" {...dunkel} fill={FARBE.creme} /><Schrift farbe={FARBE.tinte} s={13}>{an === 'stickLinks' || an === 'l3' ? 'L' : 'R'}</Schrift></>;
  if (an === 'start' || an === 'wahl') {
    const zeichen = f === 'nintendo' ? (an === 'start' ? 'M-6 0H6M0 -6V6' : 'M-6 0H6') : an === 'start' ? 'M-6 -4.5H6M-6 0H6M-6 4.5H6' : 'M-6.5 -5.5H2.5V1.5H-6.5ZM-2.5 1.5V5.5H6.5V-1.5H2.5';
    return <><circle r="13.5" {...dunkel} /><path d={zeichen} {...strich} strokeWidth="2.2" /></>;
  }
  const DREH = { hoch: -90, runter: 90, nachLinks: 180, nachRechts: 0, kreuz: null } as const, dreh = DREH[an];
  return <><path d="M-5 -14H5V-5H14V5H5V14H-5V5H-14V-5H-5Z" {...dunkel} />{dreh !== null && <path transform={`rotate(${dreh})`} d="M5 -5H14V5H5Z" fill={FARBE.creme} />}</>;
}
export function Padzeichen({ an }: { an: Padzeichenart }): ReactNode {
  const familie = usePadArt();
  return <svg className="skj-padzeichen" viewBox="-18 -18 36 36" aria-hidden="true"><Padbild an={an} familie={familie} /></svg>;
}

/** Das Zeichen zu einem Griff; mit dem Finger keines. */
export function Zeichen({ griff }: { griff: Griffart }): ReactNode {
  const geraet = useGeraet(), { taste, pad } = GRIFFE[griff];
  if (geraet === 'finger') return null;
  return <kbd aria-hidden="true" data-pad={geraet === 'pad' || undefined}>{geraet === 'pad' ? <Padzeichen an={pad} /> : tastenname(taste)}</kbd>;
}
