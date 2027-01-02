/**
 * Was man am Wurmloch in der Hand hat: der Sternring, der es aufmacht, und die Nähkanone, mit der das Alien es wieder zuzieht. Gebaut wie die übrigen: das Werkzeug längs auf x und rund 1,3 m breit
 * (modelle/werkzeug.ts), die Waffe längs auf x, vorn +x, der Griff im Nullpunkt (modelle/waffenform.ts). Griff und Kugel kommen von dort.
 */
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.6): Anstrich => ({ farbe, muster: 'stift', linie }), leuchtet = (farbe: string, linie = 1.2): Anstrich => ({ farbe, linie, licht: [0.45, 0.85] });
export const FADENROSA = '#ff8ff0';
const laengs = (k: Bastler, profil: readonly P2[], a: Anstrich, { x = 0, y = 0, z = 0, ecken = 12 }: { x?: number; y?: number; z?: number; ecken?: number } = {}, hart?: number): void => k.bei(lage(x, y, z, 0, 0, -R), () => k.drehkoerper(profil, ecken, a, hart));

/** Dunkles Metall mit drei goldenen Marken, so ungleich verteilt wie die Sterne (KNACK.marken.bild), und Sternenstaub, der darin hängen blieb. */
export function sternringform(k: Bastler): void {
  const r = 0.47, metall = papp('#4a4664', 1.5), gold = leuchtet('#ffd45c', 1.2), n = 16;
  k.schlauch([...kreis(r, n), [r, 0] as const].map(([x, y]): [number, number, number] => [x, y, 0]), 0.085, 7, metall);
  for (const w of KNACK.marken.bild) k.bei(lage(Math.sin(w) * (r + 0.06), Math.cos(w) * (r + 0.06), 0, 0, 0, -w), () => k.drehkoerper([[0.085, 0], [0.06, 0.1], [0, 0.2]], 6, gold));
  for (let i = 0; i < 9; i++) { const w = i * 2.4 + 0.5; k.bei(lage(Math.sin(w) * r, Math.cos(w) * r, (i % 2 ? 1 : -1) * 0.086), () => k.kugel(0.02 + 0.008 * (i % 3), 4, leuchtet(i % 3 ? '#a8f4ff' : '#ffffff', 0))); }
  // In der Mitte schwebt ein Stern: Er hält nicht einmal hier ganz still.
  k.bei(lage(0.03, -0.02, 0, 0, 0, 0.2), () => k.platte(Array.from({ length: 8 }, (_, i): P2 => { const w = (i / 8) * 2 * Math.PI, q = i % 2 ? 0.05 : 0.17; return [Math.cos(w) * q, Math.sin(w) * q]; }), 0.05, leuchtet('#8ff0ff'), leuchtet('#8ff0ff'), leuchtet('#8ff0ff')));
}

/** Halb Nähmaschine, halb Strahlenkanone: Oben dreht sich die Garnrolle, der Faden läuft durch zwei Ösen nach vorn, und dort wippt eine Nadel, die größer ist, als sie sein müsste. */
export function fadenform(k: Bastler): void {
  const lack = papp('#5b3fa0', 1.7), gold = papp('#e0b04a', 1.2), stahl = papp('#c3cfd2', 1.2), garn = leuchtet(FADENROSA, 1.1);
  laengs(k, [[0, -0.95], [0.24, -0.92], [0.34, -0.74], [0.34, 0.3], [0.24, 0.5], [0, 0.5]], lack);
  for (const x of [-0.62, 0.16]) laengs(k, [[0.345, x - 0.05], [0.39, x - 0.03], [0.39, x + 0.03], [0.345, x + 0.05]], gold);
  // Der Arm der Nähmaschine, mit einem Handrad hinten.
  k.schlauch([[-0.5, 0.3, 0], [-0.44, 0.62, 0], [0.1, 0.74, 0], [0.72, 0.66, 0], [0.9, 0.34, 0]], (t) => 0.13 - 0.03 * t, 9, lack);
  laengs(k, [[0.06, -1.16], [0.26, -1.12], [0.3, -1.06], [0.26, -1], [0.06, -0.96]], gold, { ecken: 13 });
  k.bei(lage(-1.06, 0.2, 0.22), () => k.kugel(0.075, 7, papp('#c8313c', 1)));
  // Die Garnrolle steht quer darauf.
  k.bei(lage(-0.06, 0.82, 0), () => { k.drehkoerper([[0.2, 0], [0.22, 0.03], [0.2, 0.07], [0.09, 0.07]], 12, { farbe: '#e2b777', muster: 'dielen', linie: 1.2 }, 0.5); k.drehkoerper([[0.15, 0.07], [0.19, 0.12], [0.19, 0.34], [0.15, 0.39]], 12, garn, 0.3); k.drehkoerper([[0.09, 0.39], [0.2, 0.39], [0.22, 0.43], [0.2, 0.46], [0, 0.46]], 12, { farbe: '#e2b777', muster: 'dielen', linie: 1.2 }, 0.5); });
  k.schlauch([[0.12, 1.02, 0.02], [0.42, 1.0, 0.03], [0.74, 0.82, 0.02], [0.98, 0.4, 0.02], [1.16, 0.12, 0]], 0.022, 4, garn);
  for (const [x, y] of [[0.74, 0.82], [0.98, 0.4]] as const) k.bei(lage(x, y, 0.02, 0, 0, -0.5), () => k.drehkoerper([[0.03, -0.03], [0.065, 0], [0.03, 0.03], [0.03, -0.03]], 8, gold, 0.2));
  // Der Lauf und die Nadel mit ihrem Öhr.
  laengs(k, [[0.16, 0.46], [0.13, 0.92], [0.2, 0.98], [0.2, 1.06], [0.08, 1.1], [0, 1.1]], stahl, { ecken: 10 });
  laengs(k, [[0.055, 1.06], [0.055, 1.4], [0.03, 1.56], [0, 1.72]], stahl, { ecken: 7 });
  k.bei(lage(1.2, 0, 0.058), () => k.blatt([[-0.07, -0.018], [0.07, -0.018], [0.07, 0.018], [-0.07, 0.018]], { farbe: FARBE.tinte }));
}
