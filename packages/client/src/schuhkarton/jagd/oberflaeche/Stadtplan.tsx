/** Die Karte von Tropfstadt. Sie steht an der Stelle der Hauskarte, solange man dort unten ist; groß gemacht zeigt die Karte weiter das ganze Haus. */
import { memo, type ReactNode } from 'react';

import { ABFLUSS, ABSATZ, BAUPLAETZE, BRUNNEN, FEILE, GALERIE, imStadt, KANAL, oertlich, STADTRAND, STEINPLATZ, TERRASSE, TORPLATZ, TREPPEN, WASSERRAD, type Kasten } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { abnehmer, stadtAus } from '@brauweg/schuhkarton-kern/jagd/stadtleben';
import type { MenschSicht, Punkt, Sicht, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, SKINFARBE } from '../../farben';

/** Was sich auf ihr bewegt, örtlich. `handel`: Hier will jemand haben, was man gefunden hat. */
export interface Stadtkarte { andere: number[]; handel: Punkt[] }
export function stadtkarte(sicht: Sicht, f: MenschSicht): Stadtkarte | null {
  if (!imStadt(f.y)) return null;
  const l = stadtAus(sicht), fund = l?.fund;
  return { andere: sicht.menschen.filter((m) => m.id !== f.id && imStadt(m.y)).map((m) => m.id), handel: fund && !fund.fertig && fund.mensch === f.id ? abnehmer(l!.wurf, fund.art).map(({ x, z }) => ({ x, z })) : [] };
}
const DACH = ['#e79a78', '#eab04a', '#9ccb86', '#7fb7c9', '#c78ac0', '#f0e3c4'] as const;
const Feld = ({ r, fill }: { r: Kasten; fill: string }): ReactNode => <rect x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} fill={fill} />;
const Grund = memo(function Grund(): ReactNode {
  return (
    <g>
      <rect x={STADTRAND.x0} y={STADTRAND.z0} width={STADTRAND.x1 - STADTRAND.x0} height={STADTRAND.z1 - STADTRAND.z0} rx="0.8" fill="#77688f" stroke={FARBE.tinte} strokeWidth="0.5" />
      <Feld r={KANAL} fill="#6fb3cf" />
      {[GALERIE, TORPLATZ, TERRASSE, ABSATZ, FEILE].map((r, i) => <Feld key={i} r={r} fill="#e6c594" />)}
      {TREPPEN.map((f) => <rect key={f.id} x={f.x - f.b / 2} y={f.z - f.t / 2} width={f.b} height={f.t} fill="#fbf0d8" stroke={FARBE.tinte} strokeWidth="0.08" />)}
      {BAUPLAETZE.filter((p) => p.immer !== 'block').map((p) => (p.form === 'rund' ? <circle key={p.nr} cx={p.x} cy={p.z} r={p.b / 2} fill={p.immer === 'rathaus' ? '#f4c542' : DACH[p.nr % 6]} stroke={FARBE.tinte} strokeWidth="0.2" /> : <rect key={p.nr} x={p.x - p.b / 2} y={p.z - p.t / 2} width={p.b} height={p.t} fill={DACH[p.nr % 6]} stroke={FARBE.tinte} strokeWidth="0.2" />))}
      <rect x={WASSERRAD.x - WASSERRAD.r} y={WASSERRAD.z - 0.4} width={2 * WASSERRAD.r} height="0.8" fill="#a8703f" stroke={FARBE.tinte} strokeWidth="0.2" />
      <circle cx={BRUNNEN.x} cy={BRUNNEN.z} r={BRUNNEN.r} fill="#9be7ff" stroke={FARBE.creme} strokeWidth="0.4" /><circle cx={ABFLUSS.x} cy={ABFLUSS.z} r="0.4" fill={FARBE.creme} />
      <circle cx={STEINPLATZ.x} cy={STEINPLATZ.z} r="1.5" fill="#3f3a5c" /><path transform={`translate(${STEINPLATZ.x} ${STEINPLATZ.z})`} d="M0 -1.3L0.8 0L0 1.3L-0.8 0Z" fill="#7df0d2" stroke={FARBE.creme} strokeWidth="0.2" />
      {/* Hier geht es hinaus. */}
      <g data-ausgang><circle cx="0" cy="0.5" r="1.15" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.25" /><path d="M0 1.1V0M-0.5 0.4L0 -0.2L0.5 0.4" fill="none" stroke={FARBE.pflaume} strokeWidth="0.32" strokeLinecap="round" strokeLinejoin="round" /></g>
    </g>
  );
});
const STERN = Array.from({ length: 10 }, (_, i) => { const w = -Math.PI / 2 + (i / 10) * 2 * Math.PI, r = i % 2 ? 0.55 : 1.2; return `${(Math.cos(w) * r).toFixed(2)} ${(Math.sin(w) * r).toFixed(2)}`; }).join('L');

export function Stadtplan({ stadt, ich, andere }: { stadt: Stadtkarte; ich: Punkt & { skin: SkinId; grad: number }; andere: readonly (Punkt & { id: number; skin: SkinId })[] }): ReactNode {
  const hier = (p: Punkt): Punkt => oertlich({ ...p, y: 0 }), o = hier(ich);
  return (
    // Dieselbe Form wie die Hauskarte, sonst spränge sie beim Hineingehen in der Höhe.
    <svg viewBox="-9.5 -14.9 30 28.8" aria-hidden="true" data-stadtplan style={{ stroke: 'none' }}>
      <Grund />
      {stadt.handel.map((p, i) => <g key={i} transform={`translate(${p.x} ${p.z})`} data-handel><circle r="1.5" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.25" /><path d={`M${STERN}Z`} fill="#f7c948" stroke={FARBE.tinte} strokeWidth="0.18" /></g>)}
      {andere.filter((a) => stadt.andere.includes(a.id)).map((a) => { const p = hier(a); return <circle key={a.id} cx={p.x} cy={p.z} r="0.8" fill={SKINFARBE[a.skin]} stroke={FARBE.tinte} strokeWidth="0.35" />; })}
      <path data-ich transform={`translate(${o.x} ${o.z}) rotate(${ich.grad}) scale(0.42)`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill={SKINFARBE[ich.skin]} stroke={FARBE.creme} strokeWidth="2.6" strokeLinejoin="round" paintOrder="stroke" />
      <path transform={`translate(${o.x} ${o.z}) rotate(${ich.grad}) scale(0.42)`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill="none" stroke={FARBE.tinte} strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}
