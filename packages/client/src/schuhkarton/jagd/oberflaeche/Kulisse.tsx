/** Pappe, Leitern und Glas für die gezeichneten Szenen in Anleitung und Übung. Farben stehen in den Teilen, nicht im CSS. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';

export const TINTE = { stroke: FARBE.tinte, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
export const PAPPFARBE = { wand: '#ead9b6', welle: '#dfcba2', oben: '#dcb67c', kante: '#b58449', dunkel: '#8a6236' } as const;
const HOLZ = '#d9a86c';

/** Eine Pappfläche in der Schrägsicht: oben die Fläche (`t` hoch), darunter die Schnittkante. (x, y) ist die vordere Kante links. */
export const Platte = ({ x, y, b, t, dicke = 14 }: { x: number; y: number; b: number; t: number; dicke?: number }): ReactNode => (
  <g>
    <rect x={x} y={y - t} width={b} height={t} fill={PAPPFARBE.oben} {...TINTE} />
    <rect x={x} y={y} width={b} height={dicke} fill={PAPPFARBE.kante} {...TINTE} />
    <path d={`M${x + 8} ${y + dicke / 2}H${x + b - 8}`} stroke={PAPPFARBE.dunkel} strokeWidth="3" strokeDasharray="7 6" fill="none" />
  </g>
);

/** Fuß in der Mitte bei (x, y). `stand` unter 1: erst so weit gebaut, von unten nach oben. */
export function Leiterbild({ x, y, h, b = 56, stand = 1, blass }: { x: number; y: number; h: number; b?: number; stand?: number; blass?: boolean }): ReactNode {
  const hoch = h * stand, d = `M${-b / 2} 0V${-hoch}M${b / 2} 0V${-hoch}${Array.from({ length: Math.floor(hoch / 34) }, (_, i) => `M${-b / 2} ${-20 - i * 34}H${b / 2}`).join('')}`;
  return (
    <g transform={`translate(${x} ${y})`} opacity={blass ? 0.45 : 1} fill="none" strokeLinecap="round">
      <path d={d} stroke={FARBE.tinte} strokeWidth="14" strokeDasharray={blass ? '16 12' : undefined} />
      {!blass && <path d={d} stroke={HOLZ} strokeWidth="8" />}
    </g>
  );
}

/** Umgedrehtes Einmachglas, Mitte des Bodens bei (x, y). Der Inhalt steckt dahinter. */
export const Glas = ({ x, y, b = 190, h = 190, dreh = 0, children }: { x: number; y: number; b?: number; h?: number; dreh?: number; children?: ReactNode }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(${dreh})`}>
    {children}
    <path d={`M${-b / 2} 0V${-h + 40}q0 -40 40 -40H${b / 2 - 40}q40 0 40 40V0Z`} fill="#cfe5ea" fillOpacity="0.5" {...TINTE} strokeWidth="4" />
    <path d={`M${-b / 2 - 10} 0H${b / 2 + 10}`} {...TINTE} strokeWidth="9" />
    <path d={`M${-b / 2 + 20} ${-h + 50}V${-h / 2 + 10}`} {...TINTE} stroke={FARBE.creme} strokeWidth="7" />
  </g>
);

/** Pappdach auf zwei Stützen, Mitte unten bei (x, y). */
export const Dach = ({ x, y, b = 190, h = 130, children }: { x: number; y: number; b?: number; h?: number; children?: ReactNode }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <rect x={-b / 2 + 10} y={-h} width={b - 20} height={h} fill={FARBE.tinte} fillOpacity="0.72" />
    {children}
    <path d={`M${-b / 2 + 10} 0V${-h}M${b / 2 - 10} 0V${-h}`} {...TINTE} strokeWidth="13" />
    <path d={`M${-b / 2 + 10} 0V${-h}M${b / 2 - 10} 0V${-h}`} {...TINTE} stroke={HOLZ} strokeWidth="7" />
    <path d={`M${-b / 2 - 14} ${-h + 6}L0 ${-h - 46}L${b / 2 + 14} ${-h + 6}l-8 14L0 ${-h - 24}L${-b / 2 - 6} ${-h + 20}Z`} fill={PAPPFARBE.kante} {...TINTE} />
  </g>
);

/** Dicker Pfeil mit der Spitze bei (x, y); 0 Grad zeigt nach unten. */
export const Zeiger = ({ x, y, s = 1, dreh = 0, className }: { x: number; y: number; s?: number; dreh?: number; className?: string }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(${dreh}) scale(${s})`}>
    <path className={className} d="M0 0L-24 -28H-10V-62H10V-28H24Z" fill={FARBE.senf} {...TINTE} strokeWidth="4" />
  </g>
);

/** Wer hält, sieht hier, wie weit es ist. */
export const Fortschritt = ({ x, y, r, stand }: { x: number; y: number; r: number; stand: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(-90)`} fill="none">
    <circle r={r} stroke={FARBE.tinte} strokeWidth="15" /><circle r={r} stroke={FARBE.creme} strokeWidth="9" />
    <circle r={r} stroke={FARBE.pflaume} strokeWidth="9" pathLength="1" strokeDasharray="1 2" strokeDashoffset={1 - Math.min(1, stand)} />
  </g>
);
