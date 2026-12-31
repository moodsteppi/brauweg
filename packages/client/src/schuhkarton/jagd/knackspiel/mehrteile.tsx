/** Kleine Teile, die sich Kippkasten, Echo, Halbieren, Schatten und Käfer teilen. */
import type { ReactNode } from 'react';

import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { RAND } from './teil';

/** Der Schlüssel von der Wippe, um seine Mitte, 50 breit bei `s` 1. */
export const Schluesselbild = ({ s = 1, rand = 13 }: { s?: number; rand?: number }): ReactNode => (
  <g transform={`scale(${s}) translate(1 -2)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
    {[{ stroke: FARBE.tinte, strokeWidth: rand }, { stroke: FARBE.senf, strokeWidth: 5.5 }].map((p, i) => <path key={i} d="M-9 0a8.5 8.5 0 1 0 -17 0a8.5 8.5 0 1 0 17 0H24M15 0V9M23 0V9" {...p} />)}
  </g>
);

/** Ein rundes Kissen für den Daumen; es sinkt ein, solange darüber `data-an` steht (skk-kissen). */
export const Rundkissen = ({ x, y, r, children }: { x: number; y: number; r: number; children: ReactNode }): ReactNode => (
  <g className="skk-kissen skk-rundkissen">
    <circle cx={x} cy={y + 6} r={r} fill={FARBE.tinte} />
    <g><circle cx={x} cy={y} r={r} fill={FARBE.creme} {...RAND} /><g transform={`translate(${x} ${y})`}>{children}</g></g>
  </g>
);

const p1 = (v: number): string => v.toFixed(1);
/** Eine geschlossene, weiche Linie durch alle Punkte (Catmull-Rom). An den `harten` knickt sie: Dort ging das Messer hindurch. */
export function weicheLinie(p: readonly Stelle[], hart: (o: Stelle) => boolean = () => false): string {
  const n = p.length, bei = (i: number): Stelle => p[(i + n) % n]!;
  let d = `M${p1(p[0]![0])} ${p1(p[0]![1])}`;
  for (let i = 0; i < n; i++) {
    const a = bei(i), b = bei(i + 1), davor = hart(a) ? a : bei(i - 1), danach = hart(b) ? b : bei(i + 2);
    if (hart(a) && hart(b)) { d += `L${p1(b[0])} ${p1(b[1])}`; continue; }
    d += `C${p1(a[0] + (b[0] - davor[0]) / 6)} ${p1(a[1] + (b[1] - davor[1]) / 6)} ${p1(b[0] - (danach[0] - a[0]) / 6)} ${p1(b[1] - (danach[1] - a[1]) / 6)} ${p1(b[0])} ${p1(b[1])}`;
  }
  return `${d}Z`;
}
/** Ausschwingen nach einem Stoß: 0 am Anfang, dann hin und her und immer leiser. */
export const schwinge = (seit: number, tempo = 22, daempft = 6): number => (seit < 0 ? 0 : Math.exp(-daempft * seit) * Math.sin(tempo * seit));
