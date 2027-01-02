/** Das Badezimmer im Titelbild, vorn links neben den Terrarien wie im Spiel: volle Wanne mit Schaum, Boot und Ente, daneben das Klo. Gleicher Strich und gleicher Fluchtpunkt (367, -180) wie die Zimmer in Titelszene.tsx. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { MenschG } from './Figuren';
import { FEIN, Mauerkrone, STRICH, VORN, WELT } from './Titelszene';

/** Von Fliesen, Wanne und Möbeln im Spiel abgenommen (jagd/modelle/badezimmer.ts, wannenbau.ts, badmoebel.ts). */
const BAD = {
  fliese: '#dfe6d3', fliese2: '#c3cfba', fuge: '#a9c6b8', mint: '#7cc4b0', orange: '#eb9b78', gelb: '#f0c25a', lila: '#b9a0cf', boden: '#6fc0bf', rand: '#e8894b',
  wasser: '#8fd3e6', schaum: '#ffffff', schatten: '#cfe6ee', schuerze: '#4a9aa3', rumpf: '#c9503c', deck: '#2f6b86', segel: '#f0884a',
  blatt: '#4c9148', blatt2: '#6fb457', stiel: '#3f7a40', ente: '#ffd23f', deckel: '#ec6a4c', brille: '#d99a5b', matte: '#f3b9c6', tuch: '#e8743b', licht: '#ffe39a',
} as const;

/** Eine Schaumwolke aus Kugeln, Mitte unten bei (x, y): erst alle mit Rand, dann alle ohne, so bleibt nur der Umriss stehen. */
const Schaum = ({ x, y, s = 1, kugeln }: { x: number; y: number; s?: number; kugeln: readonly (readonly [number, number, number])[] }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g fill={BAD.schaum} {...FEIN} strokeWidth="7">{kugeln.map(([a, b, r]) => <circle key={`${a} ${b}`} cx={a} cy={b} r={r} />)}</g>
    <g fill={BAD.schaum}>{kugeln.map(([a, b, r]) => <circle key={`${a} ${b}`} cx={a} cy={b} r={r} />)}</g>
    <g fill="none" stroke={BAD.schatten} strokeWidth="4" strokeLinecap="round">{kugeln.map(([a, b, r]) => <path key={`${a} ${b}`} d={`M${a - r * 0.5} ${b + r * 0.45}Q${a} ${b + r * 0.8} ${a + r * 0.55} ${b + r * 0.35}`} />)}</g>
  </g>
);
/** Das Spielboot; wer darin sitzt, steckt bis zum Bauch hinter der Bordwand (`children`). Mitte der Wasserlinie bei (x, y). */
const Boot = ({ x, y, children }: { x: number; y: number; children?: ReactNode }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M17 -18V-84" fill="none" stroke={FARBE.tinte} strokeWidth="9" /><path d="M17 -18V-84" fill="none" stroke="#e2c48f" strokeWidth="3.5" />
    <path d="M21 -78C41 -70 51 -50 47 -30L21 -27Z" fill={BAD.segel} {...FEIN} /><path d="M25 -60L39 -56M25 -44L44 -41" stroke="#fbe3b4" strokeWidth="4" strokeLinecap="round" />
    {children}
    <path d="M-45 -22H49L38 2Q36 6 30 6H-25Q-30 6 -32 2Z" fill={BAD.rumpf} /><path d="M-45 -22H49L44 -12H-40Z" fill={BAD.deck} /><path d="M-39 -10H43" stroke={FARBE.creme} strokeWidth="5" />
    <path d="M-45 -22H49L38 2Q36 6 30 6H-25Q-30 6 -32 2Z" fill="none" {...FEIN} strokeWidth="4" />
    <path d="M-48 8Q-40 3 -32 8T-16 8T0 8T16 8T32 8T48 8" fill="none" stroke={FARBE.creme} strokeWidth="4" strokeLinecap="round" />
  </g>
);
const Ente = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={BAD.ente} {...FEIN} strokeWidth="3">
    <path d="M-15 -8C-18 2 -8 7 2 7C14 7 21 -1 20 -13C13 -8 8 -8 5 -10Z" /><circle cx="-7" cy="-16" r="10" /><path d="M-16 -17L-25 -14L-16 -11Z" fill="#f0803c" /><circle cx="-10" cy="-18" r="1.4" />
  </g>
);
/** Die Ranke hängt aus dem Wasser über den Rand bis zum Boden: Daran klettern die Menschen hinauf. */
const Ranke = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-8 -10C6 -14 4 4 0 14C-3 26 5 32 1 46" fill="none" stroke={FARBE.tinte} strokeWidth="9" strokeLinecap="round" /><path d="M-8 -10C6 -14 4 4 0 14C-3 26 5 32 1 46" fill="none" stroke={BAD.stiel} strokeWidth="4" strokeLinecap="round" />
    {([[-9, -10, 200], [5, -5, -30], [-2, 8, 165], [3, 17, 10], [-1, 28, 170], [4, 36, 15]] as const).map(([a, b, dreh], i) => <path key={b} transform={`translate(${a} ${b}) rotate(${dreh})`} d="M0 0C4 -8 14 -8 18 0C14 7 4 7 0 0Z" fill={i % 2 ? BAD.blatt2 : BAD.blatt} {...FEIN} strokeWidth="2.6" />)}
  </g>
);
/** Das Klo mit offenem Deckel, dem Fluchtweg im Bad. Fuß bei (x, y). */
const Klo = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`} fill={FARBE.creme} {...FEIN}>
    <path d="M-22 -108H22V-70H-22Z" /><path d="M-26 -116H26V-106H-26Z" />
    <path d="M-19 -52C-27 -88 -18 -101 0 -101C18 -101 27 -88 19 -52Z" fill={BAD.deckel} />
    <g strokeWidth="2">{[[-9, -83], [0, -90], [9, -83]].map(([a, b]) => <circle key={a} cx={a} cy={b} r="4.2" />)}</g><path d="M-9 -82.5H-8.9M0 -89.5H0.1M9 -82.5H9.1" stroke={FARBE.tinte} strokeWidth="4" />
    <path d="M-25 -52C-25 -30 -16 -22 -13 -14L-17 0H17L13 -14C16 -22 25 -30 25 -52Z" />
    <ellipse cy="-52" rx="26" ry="11" fill={BAD.brille} /><ellipse cy="-51" rx="16" ry="6" fill={BAD.wasser} strokeWidth="3" />
  </g>
);
/** Die Topfpflanze in der Ecke, von der nur die großen Blätter herausschauen. */
const Pflanze = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`} {...FEIN} strokeWidth="3">
    {([[-62, 0.8], [58, 0.8], [-24, 1], [22, 0.95]] as const).map(([dreh, s], i) => <path key={dreh} transform={`rotate(${dreh}) scale(${s})`} d="M0 0L-4 -12C-16 -16 -17 -28 -12 -37L-6 -34L0 -48L6 -34L12 -37C17 -28 16 -16 4 -12Z" fill={i % 2 ? BAD.blatt : BAD.stiel} />)}
  </g>
);

/** Bunte Fliesen im Muster der Rückwand: Spalte von rechts, Zeile von oben. */
const BUNT = [[1, 0, 'gelb'], [3, 1, 'mint'], [5, 0, 'orange'], [6, 1, 'gelb'], [8, 0, 'mint'], [9, 2, 'orange'], [10, 0, 'lila'], [11, 1, 'mint'], [12, 0, 'gelb'], [13, 1, 'orange'], [0, 2, 'mint'], [4, 2, 'lila'], [1, 1, 'lila']] as const;
const F = 16.5;
/** Links außen: hinten am Haus, vorn an der Mauer. Rechts teilt sich das Bad die Mauer mit der Garage. */
const HINTEN = 140, AUSSEN = 85;
/** Das Bad, vorn links angebaut. */
export const Bad = (): ReactNode => (
  <>
    <path d={`M${HINTEN} 432H371V${VORN + 36}H${AUSSEN}V${VORN}Z`} fill={WELT.bretter} {...STRICH} />
    <path d={`M${HINTEN} 432H371V498H149Z`} fill={BAD.fliese} />
    {BUNT.map(([i, j, farbe]) => <path key={`${i} ${j}`} d={`M${371 - (i + 1) * F} ${432 + j * F}h${F}v${F}h-${F}Z`} fill={BAD[farbe]} />)}
    <path d={`M142 ${432 + F}H371M144 ${432 + 2 * F}H371M146 ${432 + 3 * F}H371${Array.from({ length: 13 }, (_, i) => `M${371 - (i + 1) * F} 432V498`).join('')}`} stroke={BAD.fuge} strokeWidth="2.5" />
    <path d={`M${HINTEN} 432L${AUSSEN} ${VORN}H117L149 498Z`} fill={BAD.fliese2} />
    <path d={`M149 498H371V${VORN}H117Z`} fill={BAD.boden} {...FEIN} />
    <path d={`M288 520H371M286 543H371M284 566H371M318 498L315 ${VORN}M345 498V${VORN}`} stroke={BAD.schuerze} strokeWidth="3" />
    <path d={`M${371 - 6 * F} ${432 + F}h${2 * F}v${2 * F}h-${2 * F}Z`} fill={BAD.lila} stroke={BAD.fuge} strokeWidth="2.5" />
    <path d={`M${371 - 6 * F + 5} ${432 + 2 * F}q8 -10 16 -1l6 -5v12l-6 -5q-8 9 -16 -1Z`} fill={BAD.rand} {...FEIN} strokeWidth="2.5" />
    <Pflanze x={166} y={486} />
    {/* Die Wanne: Rand, Wasser, was darin schwimmt, davor die gekachelte Front mit ihrer Welle. */}
    <path d="M152 477H280Q291 477 291 488L288 541Q287 553 276 553H116Q102 553 107 540L133 486Q138 477 152 477Z" fill={FARBE.creme} {...FEIN} strokeWidth="4" />
    <path d="M157 487H273Q281 487 281 494L278 528Q277 536 269 536H129Q120 536 124 527L141 494Q145 487 157 487Z" fill={BAD.wasser} {...FEIN} strokeWidth="3" />
    <g fill={BAD.schaum} {...FEIN} strokeWidth="2.6"><circle cx="256" cy="466" r="5" /><circle cx="265" cy="454" r="3.5" /></g>
    <Boot x={196} y={522}><MenschG id={4} x={-14} y={-1} s={0.52} haltung="jubelt" /></Boot>
    <Ente x={263} y={519} s={0.9} />
    <path d={`M107 552H287V${VORN}H107Z`} fill={BAD.schuerze} {...FEIN} strokeWidth="4" />
    <path d={`M109 569H285${Array.from({ length: 10 }, (_, i) => `M${123 + i * 17} 554V${VORN}`).join('')}`} stroke={BAD.wasser} strokeWidth="2.5" /><path d="M158 555.5h14.5v12h-14.5ZM243 570.5h14.5v14h-14.5Z" fill={BAD.gelb} />
    <path d={`M196 541H224V${VORN}H196Z`} fill={BAD.tuch} {...FEIN} strokeWidth="3" /><path d="M199 552H221M199 563H221M199 574H221" stroke={FARBE.creme} strokeWidth="3.5" />
    <Schaum x={134} y={532} kugeln={[[4, -21, 9], [20, -19, 9], [-7, -10, 10], [9, -8, 12], [27, -7, 10], [-14, 5, 10], [3, 8, 11], [20, 6, 10], [-7, 20, 8], [10, 23, 8]]} />
    <Ranke x={281} y={545} s={0.85} />
    <ellipse cx="331" cy={VORN - 9} rx="34" ry="10" fill={BAD.matte} {...FEIN} />
    <Klo x={331} y={VORN - 8} />
    <Mauerkrone d={`M${HINTEN} 432H371V${VORN}H${AUSSEN}Z`} farbe={FARBE.creme} />
    <path d={`M${AUSSEN} ${VORN + 18}H371`} stroke={WELT.fuge} strokeWidth="3" /><path d={`M${AUSSEN} ${VORN + 10}V${VORN + 36}H371V${VORN + 10}`} fill="none" {...STRICH} />
    {/* Das kleine schiefe Fenster sitzt wie im Spiel in der Außenwand. */}
    <g transform={`translate(226 ${VORN + 21}) rotate(-4)`}><path d="M-24 -9L22 -10L25 9L-22 8Z" fill={BAD.licht} stroke={FARBE.tinte} strokeWidth="9" strokeLinejoin="round" /><path d="M-24 -9L22 -10L25 9L-22 8ZM0 -10L1 8" fill={BAD.licht} stroke={FARBE.creme} strokeWidth="3.5" strokeLinejoin="round" /></g>
  </>
);
