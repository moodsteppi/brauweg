/** Der Weg durch die Luft auf der Karte: ein Papierflugzeug in seiner Farbe, immer dort, wo der nächste Schritt ist, und das Steigrohr in der Ecke der Garage. */
import type { ReactNode } from 'react';

import { STEIGWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { LOCH, ROLLTOR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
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
    <ellipse rx="1.7" ry="2.7" fill="#ff8fbe" stroke={FARBE.tinte} strokeWidth="0.8" />
    <ellipse cx="-0.5" cy="-1" rx="0.4" ry="0.7" fill={FARBE.weiss} />
  </g>
);
/** Beides ändert sich nie: das Rolltor in der Außenwand und das Rohr, das nur nach oben führt. */
export const Garagenplan = ({ s }: { s: number }): ReactNode => (
  <g>
    <path d={`M${ROLLTOR.x + 0.3} ${ROLLTOR.z0}V${ROLLTOR.z1}`} stroke="#8d95a8" strokeWidth="1.3" data-rolltor />
    <circle cx={STEIGWEG.b.x} cy={STEIGWEG.b.z + 0.6} r={1.25 * s} fill={FARBE.creme} stroke={ROHRFARBE} strokeWidth={0.9 * s} data-steigrohr />
  </g>
);
