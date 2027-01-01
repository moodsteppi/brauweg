/** Der Wildgarten auf der Karte: Hecke, Fluss mit Insel und Baum, Trittsteine, Stamm und Steg, und worin man sich versteckt. Gezeichnet wird in den Metern des Kerns, wie alles in Minikarte.tsx. */
import { memo, type ReactNode } from 'react';

import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BADECKE, BAUMLOCH, BAUMPILZE, DAMM, EICHHORNAST, FLUSS, FLUSSBREITE, FLUSSSTAMM, FLUSSSTEINE, KIPPFENSTER, MAEHER, RIESENBAUM, SPALIER, STEG, WILDGARTEN, WILDGRUEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { FARBE } from '../../farben';
import { PFADE } from '../modelle/wildgarten/fluss';

const W = WILDGARTEN, E = BADECKE, zug = (p: readonly Punkt[]): string => `M${p.map(({ x, z }) => `${x} ${z}`).join('L')}`;
const UMRISS = `M${W.x0} ${W.z0}H${E.x}V${E.z}H${W.x1}V${W.z1}H${W.x0}Z`, WASSER = [FLUSS.zulauf, FLUSS.links, FLUSS.rechts].map(zug).join('');
const TON = { gras: '#7fa65c', busch: '#4f8a45', farn: '#5d9a52', laub: '#cf8a45', schilf: '#8aa553' } as const;

/** Ändert sich nie. */
export const Wildplan = memo(function Wildplan(): ReactNode {
  const b = RIESENBAUM;
  return (
    <g data-wildgarten strokeLinejoin="round">
      <path d={UMRISS} fill="#bfdc8f" stroke={FARBE.tinte} strokeWidth="3.4" />
      <path d={UMRISS} fill="none" stroke="#4a7a46" strokeWidth="2.2" />
      <path d={PFADE.map(zug).join('')} fill="none" stroke="#dcc48f" strokeWidth="1" strokeLinecap="round" />
      <path d={WASSER} fill="none" stroke="#4f8fb0" strokeWidth={FLUSSBREITE + 0.8} strokeLinecap="butt" />
      <path d={WASSER} fill="none" stroke="#8cd0e0" strokeWidth={FLUSSBREITE - 0.2} strokeLinecap="butt" data-fluss />
      {WILDGRUEN.map((g, i) => (g.rund ? <circle key={i} cx={g.x} cy={g.z} r={g.b / 2} fill={TON[g.art]} stroke={FARBE.tinte} strokeWidth="0.35" /> : <rect key={i} x={g.x - g.b / 2} y={g.z - g.t / 2} width={g.b} height={g.t} rx="0.8" fill={TON[g.art]} />))}
      <g fill="#c9c5b5" stroke={FARBE.tinte} strokeWidth="0.35">{FLUSSSTEINE.map((s, i) => <circle key={i} cx={s.x} cy={s.z} r="0.7" />)}</g>
      <path d={zug([FLUSSSTAMM.a, FLUSSSTAMM.b])} stroke={FARBE.tinte} strokeWidth="1.9" strokeLinecap="round" /><path d={zug([FLUSSSTAMM.a, FLUSSSTAMM.b])} stroke="#b98a5c" strokeWidth="1.2" strokeLinecap="round" />
      <g fill="#b98a5c" stroke={FARBE.tinte} strokeWidth="0.4"><rect x={STEG.x - STEG.b / 2} y={STEG.z - STEG.t / 2} width={STEG.b} height={STEG.t} /><rect x={DAMM.x - DAMM.b / 2} y={DAMM.z - 0.5} width={DAMM.b} height="1" data-damm /></g>
      {/* Der Baum: Stamm mit Jahresringen, der Ast, die Pilze und auf der Seite zum Fenster das Loch. */}
      <path d={zug([EICHHORNAST.von, EICHHORNAST.bis])} stroke={FARBE.tinte} strokeWidth="2" strokeLinecap="round" /><path d={zug([b, EICHHORNAST.bis])} stroke="#a07652" strokeWidth="1.3" strokeLinecap="round" />
      <g fill="#ef9d4e" stroke={FARBE.tinte} strokeWidth="0.3">{BAUMPILZE.map((p, i) => <circle key={i} cx={p.x} cy={p.z} r="0.8" />)}</g>
      <circle cx={b.x} cy={b.z} r={b.r} fill="#a07652" stroke={FARBE.tinte} strokeWidth="0.7" /><circle cx={b.x} cy={b.z} r={b.hohl} fill="#f2b552" stroke="#6f4d33" strokeWidth="0.5" />
      <path d={`M${b.x + Math.cos(BAUMLOCH.w) * b.hohl * 0.8} ${b.z + Math.sin(BAUMLOCH.w) * b.hohl * 0.8}L${b.x + Math.cos(BAUMLOCH.w) * (b.r + 0.4)} ${b.z + Math.sin(BAUMLOCH.w) * (b.r + 0.4)}`} stroke="#f2b552" strokeWidth={BAUMLOCH.b} />
      <rect x={MAEHER.x - MAEHER.b / 2} y={MAEHER.z - MAEHER.t / 2} width={MAEHER.b} height={MAEHER.t} rx="0.7" fill="#e0695a" stroke={FARBE.tinte} strokeWidth="0.5" />
      <path d={`M${KIPPFENSTER.x - SPALIER.b / 2} ${E.z + 0.6}h${SPALIER.b}`} stroke={FARBE.creme} strokeWidth="1" data-kippfenster />
    </g>
  );
});
