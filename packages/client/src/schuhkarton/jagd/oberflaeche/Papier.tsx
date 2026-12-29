/**
 * Bastelpapier für die Bildfolgen der Anleitung: ein kleines Papiertheater. Hintergründe sind flache Bögen ohne Tinte,
 * nur worauf es ankommt, ist eine ausgeschnittene Figur mit hellem Rand und hartem Schatten.
 */
import { useId, type CSSProperties, type ReactNode } from 'react';

import { FARBE } from '../../farben';

/** Breite und Höhe jeder Bühne. */
export const BREIT = 320, HOCH = 240;

/** Ein Bogen Papier; `hoch` hebt ihn vom Bogen dahinter ab. */
export const Bogen = ({ d, farbe, hoch = 5 }: { d: string; farbe: string; hoch?: number }): ReactNode => (
  <g>
    {hoch > 0 && <path d={d} transform={`translate(${hoch * 0.6} ${hoch})`} fill={FARBE.tinte} opacity="0.26" />}
    <path d={d} fill={farbe} stroke={FARBE.creme} strokeOpacity="0.45" strokeWidth="2.4" strokeLinejoin="round" />
  </g>
);

/** Ausgeschnitten und aufgestellt. Schatten und Rand sind dieselbe Zeichnung noch einmal, umgefärbt im CSS. `lebt` ruckelt wie beim Trickfilm. */
export const Puppe = ({ children, lebt = false }: { children: ReactNode; lebt?: boolean }): ReactNode => (
  <g className={lebt ? 'skj-puppe skj-lebt' : 'skj-puppe'}>
    <g className="skj-puppe-schatten" transform="translate(4 6)">{children}</g><g className="skj-puppe-rand">{children}</g>{children}
  </g>
);

/** Zackiger Stern hinter einem Treffer oder Fund. */
export const Zacken = ({ x, y, r, farbe, n = 11 }: { x: number; y: number; r: number; farbe: string; n?: number }): ReactNode => {
  const ecken = Array.from({ length: 2 * n }, (_, i) => {
    // Jeder dritte Zacken ist länger: von Hand geschnitten, nicht gestanzt.
    const w = (i * Math.PI) / n, weit = i % 2 ? r * 0.62 : i % 3 ? r : r * 1.22;
    return `${(x + Math.sin(w) * weit).toFixed(1)} ${(y - Math.cos(w) * weit).toFixed(1)}`;
  });
  return <Bogen d={`M${ecken.join('L')}Z`} farbe={farbe} hoch={4} />;
};

/** Papierschnipsel auf dem Weg, den jemand genommen hat oder nehmen wird. */
export const Spur = ({ d, farbe = FARBE.creme }: { d: string; farbe?: string }): ReactNode => (
  <path d={d} fill="none" stroke={farbe} strokeWidth="6" strokeLinecap="round" strokeDasharray="0.1 13" />
);

/** Ein Zettel mit einem Wort darauf, so wie er auch im Spiel hängt. */
export const Zettel = ({ x, y, wort, farbe, dreh = 0 }: { x: number; y: number; wort: string; farbe: string; dreh?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(${dreh})`}>
    <Bogen d="M-36 -15L37 -14L35 15L-35 14Z" farbe={farbe} />
    <text y="8" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="900">{wort}</text>
  </g>
);

const LOCH = 'M13 15L96 11L204 14L308 11L306 118L309 228L186 225L78 229L11 226L14 112Z';
const RAHMEN = `M4 5L317 3L316 237L3 236Z${LOCH}`;

/**
 * Eine Bildfolge: alle Bilder liegen übereinander, das CSS zeigt sie reihum (`skj-folge`). Wer weniger Bewegung will, sieht sie
 * als Bogen mit vier Feldern nebeneinander.
 */
export function Bildfolge({ nr, bilder }: { nr: number; bilder: readonly [ReactNode, ReactNode, ReactNode, ReactNode] }): ReactNode {
  const id = useId();
  return (
    <svg className="sk-figur skj-folge" style={{ '--folge': nr } as CSSProperties} viewBox={`0 0 ${BREIT} ${HOCH}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs><clipPath id={id}><path d={LOCH} /></clipPath></defs>
      {bilder.map((b, i) => <g key={i} className="skj-folge-bild" data-bild={i + 1}><g clipPath={`url(#${id})`}>{b}<path d={RAHMEN} fillRule="evenodd" transform="translate(4 7)" fill={FARBE.tinte} opacity="0.32" /></g></g>)}
      <path className="skj-folge-rahmen" d={RAHMEN} fillRule="evenodd" fill="#cf9f63" stroke={FARBE.tinte} strokeWidth="3" strokeLinejoin="round" />
      <path className="skj-folge-rahmen" d="M8 34V206M312 30V210M40 8H282M36 233H284" fill="none" stroke="#a97b45" strokeWidth="2.6" strokeDasharray="7 6" />
    </svg>
  );
}
