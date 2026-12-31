/** Die Karte von Tropfstadt. Sie steht an der Stelle der Hauskarte, solange man dort unten ist; groß gemacht zeigt die Karte weiter das ganze Haus. */
import { memo, type ReactNode } from 'react';

import { ABFLUSS, BAUCH, BAUPLAETZE, imStadt, KANAL, LEITUNG, oertlich, ROHRHOF, STADTRAND, STEINPLATZ, TORPLATZ, TORSTUFE, WASSERWERK, type Kasten } from '@brauweg/schuhkarton-kern/jagd/stadt';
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
const DACH = { reich: ['#f6e3c0', '#eab04a', '#9fd2cf', '#e79a9f', '#f0cf7a'], arm: ['#b98a5e', '#a97a5a', '#8e9a7c', '#9c7f94', '#c39a62'] } as const;
const Feld = ({ r, fill }: { r: Kasten; fill: string }): ReactNode => <rect x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} fill={fill} />;
const rohr = (l: readonly { x: number; z: number }[]): string => `M${l.map((p) => `${p.x} ${p.z}`).join('L')}`;
const Grund = memo(function Grund(): ReactNode {
  const w = WASSERWERK, hof = ROHRHOF;
  return (
    <g>
      {/* Die Wanne von oben. Davor liegt das Bad, dorthin geht es hinaus. */}
      <rect x={STADTRAND.x0 - 0.12} y="0" width={STADTRAND.x1 - STADTRAND.x0 + 0.24} height={STADTRAND.z1 + 0.12} rx="0.3" fill="#77688f" stroke={FARBE.tinte} strokeWidth="0.24" />
      {/* Unter dem Bauch ist es dunkler und enger. */}
      <rect x={BAUCH.x0} y={BAUCH.z0} width={BAUCH.x1 - BAUCH.x0} height={BAUCH.z1 - BAUCH.z0} rx="0.7" fill="#584a72" />
      <Feld r={KANAL} fill="#6fb3cf" />
      {[TORPLATZ, TORSTUFE, hof].map((r, i) => <Feld key={i} r={r} fill="#e6c594" />)}
      {BAUPLAETZE.map((p) => { const farbe = p.immer === 'rathaus' ? '#f4c542' : DACH[p.viertel][p.nr % 5]!; return p.immer === 'rohrhof' ? null : p.form === 'rund' ? <circle key={p.nr} cx={p.x} cy={p.z} r={p.b / 2} fill={farbe} stroke={FARBE.tinte} strokeWidth="0.1" /> : <rect key={p.nr} x={p.x - p.b / 2} y={p.z - p.t / 2} width={p.b} height={p.t} fill={farbe} stroke={FARBE.tinte} strokeWidth="0.1" />; })}
      <circle cx={ABFLUSS.x} cy={ABFLUSS.z} r={ABFLUSS.r} fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.1" />
      <circle cx={STEINPLATZ.x} cy={STEINPLATZ.z} r="0.66" fill="#3f3a5c" /><path transform={`translate(${STEINPLATZ.x} ${STEINPLATZ.z}) scale(0.44)`} d="M0 -1.3L0.8 0L0 1.3L-0.8 0Z" fill="#7df0d2" stroke={FARBE.creme} strokeWidth="0.2" />
      {/* Das Rohr: am Wasserwerk aus Glas, links hinauf zum Hahn. */}
      <g data-rohr fill="none" strokeLinejoin="round" strokeLinecap="round">
        {[LEITUNG.herein, LEITUNG.hinauf].map((l, i) => <g key={i}><path d={rohr(l)} stroke={FARBE.tinte} strokeWidth="0.42" /><path d={rohr(l)} stroke="#e0a75c" strokeWidth="0.24" /></g>)}
        <rect x={w.x - w.halb} y={w.z - w.tief} width={2 * w.halb} height={2 * w.tief} rx="0.16" fill="#bfeaf5" stroke={FARBE.tinte} strokeWidth="0.12" /><path d={`M${w.x - 0.45} ${w.z}H${w.x + 0.45}M${w.x} ${w.z - 0.26}V${w.z + 0.26}`} stroke="#a8703f" strokeWidth="0.16" />
        <circle cx={LEITUNG.hinauf.at(-1)!.x} cy={LEITUNG.hinauf.at(-1)!.z} r="0.32" fill="#e0a75c" stroke={FARBE.tinte} strokeWidth="0.12" />
      </g>
      {/* Hier geht es hinaus. */}
      <g data-ausgang transform="translate(0 -0.1)"><circle r="0.72" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.14" /><path d="M0 0.42V-0.36M-0.34 -0.04L0 -0.42L0.34 -0.04" fill="none" stroke={FARBE.pflaume} strokeWidth="0.2" strokeLinecap="round" strokeLinejoin="round" /></g>
    </g>
  );
});
const STERN = Array.from({ length: 10 }, (_, i) => { const w = -Math.PI / 2 + (i / 10) * 2 * Math.PI, r = i % 2 ? 0.55 : 1.2; return `${(Math.cos(w) * r).toFixed(2)} ${(Math.sin(w) * r).toFixed(2)}`; }).join('L');

export function Stadtplan({ stadt, ich, andere }: { stadt: Stadtkarte; ich: Punkt & { skin: SkinId; grad: number }; andere: readonly (Punkt & { id: number; skin: SkinId })[] }): ReactNode {
  const hier = (p: Punkt): Punkt => oertlich({ ...p, y: 0 }), o = hier(ich);
  return (
    // Dieselbe Form wie die Hauskarte, sonst spränge sie beim Hineingehen in der Höhe.
    <svg viewBox="-2.75 -4 14.5 13.92" aria-hidden="true" data-stadtplan style={{ stroke: 'none' }}>
      <Grund />
      {stadt.handel.map((p, i) => <g key={i} transform={`translate(${p.x} ${p.z})`} data-handel><circle r="0.72" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.12" /><path transform="scale(0.48)" d={`M${STERN}Z`} fill="#f7c948" stroke={FARBE.tinte} strokeWidth="0.18" /></g>)}
      {andere.filter((a) => stadt.andere.includes(a.id)).map((a) => { const p = hier(a); return <circle key={a.id} cx={p.x} cy={p.z} r="0.4" fill={SKINFARBE[a.skin]} stroke={FARBE.tinte} strokeWidth="0.17" />; })}
      <path data-ich transform={`translate(${o.x} ${o.z}) rotate(${ich.grad}) scale(0.2)`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill={SKINFARBE[ich.skin]} stroke={FARBE.creme} strokeWidth="2.6" strokeLinejoin="round" paintOrder="stroke" />
      <path transform={`translate(${o.x} ${o.z}) rotate(${ich.grad}) scale(0.2)`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill="none" stroke={FARBE.tinte} strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}
