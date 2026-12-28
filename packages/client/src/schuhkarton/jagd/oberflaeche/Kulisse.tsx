/** Wände, Möbel und Glas für die gezeichneten Szenen in Anleitung und Übung. Farben stehen in den Teilen, nicht im CSS. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';

export const TINTE = { stroke: FARBE.tinte, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
/** Tapeten zweier Zimmer mit ihren Streifen, Dielen, Schnittkante der Wände, draußen. */
export const HAUSFARBE = {
  tapete: '#ead9b6', streifen: '#dfcba2', tapete2: '#cfdcd8', streifen2: '#bfd0cb', dielen: '#dcb67c', kante: '#b58449', dunkel: '#8a6236',
  loch: '#4a3f4d', himmel: '#dcebe6', wiese: '#a9cf8f',
} as const;
const HOLZ = '#d9a86c';

/** Der Fußboden in der Schrägsicht: oben die Fläche (`t` hoch), darunter die Schnittkante. (x, y) ist die vordere Kante links. */
export const Platte = ({ x, y, b, t, dicke = 14 }: { x: number; y: number; b: number; t: number; dicke?: number }): ReactNode => (
  <g>
    <rect x={x} y={y - t} width={b} height={t} fill={HAUSFARBE.dielen} {...TINTE} />
    <rect x={x} y={y} width={b} height={dicke} fill={HAUSFARBE.kante} {...TINTE} />
    <path d={`M${x + 8} ${y + dicke / 2}H${x + b - 8}`} stroke={HAUSFARBE.dunkel} strokeWidth="3" strokeDasharray="7 6" fill="none" />
  </g>
);

/** Umgedrehtes Einmachglas, Mitte des Bodens bei (x, y). Der Inhalt steckt dahinter. */
export const Glas = ({ x, y, b = 190, h = 190, dreh = 0, children }: { x: number; y: number; b?: number; h?: number; dreh?: number; children?: ReactNode }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(${dreh})`}>
    {children}
    <path d={`M${-b / 2} 0V${-h + 40}q0 -40 40 -40H${b / 2 - 40}q40 0 40 40V0Z`} fill="#cfe5ea" fillOpacity="0.5" {...TINTE} strokeWidth="4" />
    <path d={`M${-b / 2 - 10} 0H${b / 2 + 10}`} {...TINTE} strokeWidth="9" />
    <path d={`M${-b / 2 + 20} ${-h + 50}V${-h / 2 + 10}`} {...TINTE} stroke={FARBE.creme} strokeWidth="7" />
  </g>
);

/** Ein Tisch, unter dem man steht, Mitte unten bei (x, y). Der Inhalt steckt darunter, im Schatten. */
export const Tisch = ({ x, y, b = 190, h = 150, schatten = true, children }: { x: number; y: number; b?: number; h?: number; schatten?: boolean; children?: ReactNode }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    {schatten && <rect x={-b / 2 + 14} y={-h + 8} width={b - 28} height={h - 8} fill={FARBE.tinte} fillOpacity="0.5" />}
    {children}
    <path d={`M${-b / 2 + 20} 0V${-h + 6}M${b / 2 - 20} 0V${-h + 6}`} {...TINTE} strokeWidth="19" />
    <path d={`M${-b / 2 + 20} 0V${-h + 6}M${b / 2 - 20} 0V${-h + 6}`} {...TINTE} stroke={HOLZ} strokeWidth="13" />
    <rect x={-b / 2} y={-h - 8} width={b} height="24" rx="9" fill={HOLZ} {...TINTE} strokeWidth="4" />
  </g>
);

/** Was die Faust von einem Tisch übrig lässt, Mitte unten bei (x, y). */
export const Truemmer = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={HOLZ} {...TINTE} strokeWidth="4">
    <path d="M-92 -8L-14 -44L-6 -30L4 -34L-2 -18L-84 14Z" /><path d="M96 -4L22 -48L16 -32L6 -36L12 -16L86 18Z" />
    <path d="M-52 14L-58 2L-6 -4L-2 8Z" /><path d="M34 20L30 8L74 22L70 32Z" /><path d="M-22 26l12 -8 8 12 -14 4Z" />
  </g>
);

/** Risse im Boden rund um den Einschlag. */
export const Risse = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M-24 6L-58 14L-78 6L-116 16M24 6L54 16L82 8L118 20M-8 10L-22 26L-14 38M12 10L24 28" fill="none" stroke={HAUSFARBE.dunkel} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
);

/** Eine Schallwelle von der Seite, die nach rechts läuft: drei Bögen, der vorderste am kräftigsten. (x, y) ist ihr Fuß. */
export const Schall = ({ x, y, h = 170, links = false }: { x: number; y: number; h?: number; links?: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${links ? -1 : 1} 1)`} fill="none">
    {[0, 1, 2].map((i) => {
      const d = `M${-i * 34 - 26} 0Q${-i * 34 + 26} ${-h / 2} ${-i * 34 - 26} ${-h}`;
      return <g key={i} opacity={1 - i * 0.28}><path d={d} {...TINTE} strokeWidth={17 - i * 4} /><path d={d} {...TINTE} stroke={FARBE.senf} strokeWidth={10 - i * 3} /></g>;
    })}
  </g>
);
/** Ringe am Boden in der Farbe dessen, der sich verraten hat. */
export const Echo = ({ x, y, farbe, className }: { x: number; y: number; farbe: string; className?: string }): ReactNode => (
  <g transform={`translate(${x} ${y})`} fill="none" className={className}>{[42, 76].map((r) => <g key={r}><ellipse rx={r} ry={r * 0.32} {...TINTE} strokeWidth="13" /><ellipse rx={r} ry={r * 0.32} stroke={farbe} strokeWidth="8" /></g>)}</g>
);

/** Sterne über dem Kopf von jemandem, der benommen daliegt. */
export const Sterne = ({ x, y, className }: { x: number; y: number; className?: string }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <g className={className} fill={FARBE.senf} {...TINTE}>{[[-26, 2], [0, -10], [26, 2]].map(([a, b]) => <path key={a} transform={`translate(${a} ${b})`} d="m0 -11 3 8 8 1-6 5 2 8-7-5-7 5 2-8-6-5 8-1Z" />)}</g>
  </g>
);

/** Das Kästchen mit Schloss, Mitte unten bei (x, y). Mit `auf` klappt der Deckel hoch, und der Schlüssel schwebt heraus. */
export const Kaestchen = ({ x, y, s = 1, auf = false }: { x: number; y: number; s?: number; auf?: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {auf && <path d="M-44 -44L-52 -84H36L44 -44Z" fill="#8a4b62" {...TINTE} />}
    <rect x="-46" y={auf ? -44 : -60} width="92" height={auf ? 44 : 60} rx="7" fill={FARBE.pflaume} {...TINTE} strokeWidth="4" />
    {!auf && <path d="M-46 -40H46" {...TINTE} />}
    {auf
      ? <g transform="translate(-4 -112) rotate(-20)" fill="none"><path d="M0 9v34m0-3h12m-12-10h9" {...TINTE} strokeWidth="13" /><circle r="11" {...TINTE} strokeWidth="14" /><path d="M0 9v34m0-3h12m-12-10h9" {...TINTE} stroke={FARBE.senf} strokeWidth="6" /><circle r="11" {...TINTE} stroke={FARBE.senf} strokeWidth="7" /></g>
      : <g><path d="M-9 -34v-8a9 9 0 0 1 18 0v8" fill="none" {...TINTE} strokeWidth="5" /><rect x="-15" y="-35" width="30" height="25" rx="5" fill={FARBE.senf} {...TINTE} /></g>}
  </g>
);

/** Eine Wand von der Seite, unten durchbrochen. Mitte bei `x`, Fuß bei `y`; `h` hoch, die Öffnung ist `loch` hoch. */
export const Wand = ({ x, y, h = 330, b = 44, loch = 128 }: { x: number; y: number; h?: number; b?: number; loch?: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <rect x={-b / 2} y={-loch} width={b} height={loch} fill={HAUSFARBE.loch} />
    <path d={`M${-b / 2} ${-h}H${b / 2}V${-loch}L${b / 6} ${-loch + 9}L${-b / 8} ${-loch - 7}L${-b / 2} ${-loch + 5}Z`} fill={HAUSFARBE.kante} {...TINTE} strokeWidth="4" />
    <path d={`M0 ${-h + 14}V${-loch - 20}`} stroke={HAUSFARBE.dunkel} strokeWidth="4" strokeDasharray="9 8" fill="none" />
  </g>
);

/** Die Katzenklappe in einer solchen Wand: hängt oben und geht mit `auf` (0 bis 1) nach rechts auf. */
export const Klappe = ({ x, y, auf, loch = 128 }: { x: number; y: number; auf: number; loch?: number }): ReactNode => (
  <g transform={`translate(${x} ${y - loch}) rotate(${-auf * 74})`}><rect x="-9" y="0" width="18" height={loch - 4} rx="5" fill={HOLZ} {...TINTE} strokeWidth="4" /></g>
);

/** Das grüne Schild über den Ausgängen, wie im Spiel. */
export const Fluchtschild = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-42" y="-24" width="84" height="48" rx="7" fill="#6fae4e" {...TINTE} strokeWidth="4" />
    <circle cx="-9" cy="-11" r="5.5" fill={FARBE.creme} /><path d="M-10 -4L-16 7L-24 12M-10 -4L-1 5L-3 15M-10 -4L2 -4M12 0H30M23 -7L30 0L23 7" fill="none" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

/** Himmel, Wiese und Sonne ab `x` nach rechts. */
export const Garten = ({ x, y, b, h }: { x: number; y: number; b: number; h: number }): ReactNode => (
  <g>
    <rect x={x} y={y - h} width={b} height={h} fill={HAUSFARBE.himmel} />
    <circle cx={x + Math.min(b * 0.6, 260)} cy={y - Math.min(h * 0.72, 380)} r="42" fill={FARBE.senf} {...TINTE} />
    <path d={`M${x} ${y - 96}q${b * 0.25} -40 ${b * 0.5} -8t${b * 0.5} -4V${y + 900}H${x}Z`} fill={HAUSFARBE.wiese} {...TINTE} />
  </g>
);

/** Die Quietscheente; (x, y) ist ihr Platz auf dem Boden. Tritt jemand darauf, ist sie platt. */
export const Ente = ({ x, y, s = 1, platt = false }: { x: number; y: number; s?: number; platt?: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s} ${platt ? s * 0.45 : s})`} {...TINTE}>
    <path d="M-32 -14C-36 -34 -18 -30 -6 -26C-10 -52 20 -58 22 -36C22 -28 18 -24 22 -18C24 -4 12 0 -6 0C-22 0 -30 -4 -32 -14Z" fill={FARBE.senf} /><path d="M21 -40l14 4 -13 6Z" fill={FARBE.terrakotta} /><path d="M-16 -16q10 8 18 -2" fill="none" /><circle cx="10" cy="-40" r="2.6" fill={FARBE.tinte} stroke="none" />
    {platt && <path d="M-44 -30l-14 -14M44 -34l12 -16M0 -66v-18" strokeWidth="6" fill="none" />}
  </g>
);
/** Der Lichtschalter; (x, y) ist seine Mitte. */
export const Lichtschalter = ({ x, y, s = 1, an }: { x: number; y: number; s?: number; an: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} {...TINTE}><rect x="-24" y="-34" width="48" height="68" rx="8" fill={FARBE.creme} /><rect x="-10" y="-20" width="20" height="40" rx="10" fill={an ? '#c9e6b4' : '#d8c3a5'} /><circle cy={an ? -10 : 10} r="11" fill={an ? '#6fae4e' : FARBE.terrakotta} /></g>
);
/** Dicker Pfeil mit der Spitze bei (x, y); 0 Grad zeigt nach unten. */
export const Zeiger = ({ x, y, s = 1, dreh = 0, className }: { x: number; y: number; s?: number; dreh?: number; className?: string }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(${dreh}) scale(${s})`}>
    <path className={className} d="M0 0L-24 -28H-10V-62H10V-28H24Z" fill={FARBE.senf} {...TINTE} strokeWidth="4" />
  </g>
);

/** Der Ring um die Hand, während sie ausholt. */
export const Fortschritt = ({ x, y, r, stand }: { x: number; y: number; r: number; stand: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(-90)`} fill="none">
    <circle r={r} stroke={FARBE.tinte} strokeWidth="15" /><circle r={r} stroke={FARBE.creme} strokeWidth="9" />
    <circle r={r} stroke={FARBE.pflaume} strokeWidth="9" pathLength="1" strokeDasharray="1 2" strokeDashoffset={1 - Math.min(1, stand)} />
  </g>
);
