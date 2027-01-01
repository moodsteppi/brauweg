/** Der Weg durch die Luft auf der Karte: ein Papierflugzeug in seiner Farbe, immer dort, wo der nächste Schritt ist, und das Steigrohr in der Ecke der Garage neben dem Rolltor. */
import type { ReactNode } from 'react';

import { STEIGWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { EIMER } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { LOCH, ROLLTOR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { EIMERFARBE } from '../modelle/eimerfarben';
import { AUSGANGFARBEN, ROHRFARBE } from '../modelle/formen';

export type Fliegerstelle = Punkt & { stand: 'zu' | 'bereit' | 'offen' };
export const Fliegermarke = ({ x, z, s, stand }: Fliegerstelle & { s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-flieger={stand} strokeLinejoin="round">
    {stand !== 'zu' && <circle r="4.1" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.6" />}
    <circle r="3.1" fill={AUSGANGFARBEN[4]} stroke={FARBE.tinte} strokeWidth="0.8" />
    <path d="M-2.1 0.2L2.1 -1.8L0.8 1.9L-0.3 0.8L-0.5 1.7L-0.9 0.5Z" fill={FARBE.creme} stroke={FARBE.creme} strokeWidth="0.3" />
  </g>
);
/** Der Kaugummi im Loch, dort am Rolltor, wo es ist. */
export const Gummimarke = ({ s }: { s: number }): ReactNode => (
  <g transform={`translate(${LOCH.x} ${LOCH.z}) scale(${s})`} data-gummi>
    <ellipse rx="2.7" ry="1.7" fill="#ff8fbe" stroke={FARBE.tinte} strokeWidth="0.8" />
    <ellipse cx="-0.5" cy="-1" rx="0.4" ry="0.7" fill={FARBE.weiss} />
  </g>
);
/** Der große Farbeimer, dem die Farbe über den Rand läuft. */
export const Eimermarke = ({ x, z, s }: Punkt & { s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-eimer strokeLinejoin="round">
    <path d="M-2.3 -1.6a2.3 2.5 0 0 1 4.6 0" fill="none" stroke={FARBE.tinte} strokeWidth="0.7" />
    <path d="M-2.4 -1.5H2.4L1.8 2.8H-1.8Z" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.8" />
    <path d="M-2.4 -1.5H2.4L2.2 0.2Q1.7 1 1.2 0.1Q0.7 2.3 0 0.4Q-0.6 1.5 -1.2 0.2Q-1.8 0.9 -2.2 0Z" fill={EIMERFARBE[0]} stroke={FARBE.tinte} strokeWidth="0.5" />
  </g>
);
/** Das ändert sich nie: das Rolltor in der Außenwand, das Rohr, das nur nach oben führt, und das Brett mit dem Farbeimer. Beides hängt an einer Wand und rückt von ihr weg, sonst läge es auf dem dicken Strich. */
export const Garagenplan = ({ s }: { s: number }): ReactNode => (
  <g>
    <path d={`M${ROLLTOR.x0} ${ROLLTOR.z - 0.3}H${ROLLTOR.x1}`} stroke="#8d95a8" strokeWidth="1.3" data-rolltor />
    <circle cx={STEIGWEG.b.x} cy={STEIGWEG.b.z + 0.6} r={1.25 * s} fill={FARBE.creme} stroke={ROHRFARBE} strokeWidth={0.9 * s} data-steigrohr />
    <Eimermarke x={EIMER.x + 0.9} z={EIMER.z} s={s * 0.8} />
  </g>
);
