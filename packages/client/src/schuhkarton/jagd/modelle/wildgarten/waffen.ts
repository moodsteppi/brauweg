/**
 * Die drei Waffen, mit denen das Alien die Wege aus dem Wildgarten wieder zumacht: Harzspritze, Dornenwerfer und Stammkanone. Sie gehören zu den anderen (modelle/waffenform.ts)
 * und sind genauso gebaut: längs auf x, vorn ist +x, der Griff im Nullpunkt, rund 2,6 m lang. Griff und Kugel kommen von dort.
 */
import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { stamm } from './damm';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.6): Anstrich => ({ farbe, muster: 'stift', linie }), leuchtet = (farbe: string, linie = 1.2): Anstrich => ({ farbe, linie, licht: [0.45, 0.85] });
const STAHL = '#c3cfd2', DUNKEL = '#4c4653';
export const HARZGOLD = '#ffab2e', DORNGRUEN = '#8fe05f', BIBERBLAU = '#7cc4e2';
const laengs = (k: Bastler, profil: readonly P2[], a: Anstrich, { x = 0, y = 0, z = 0, ecken = 12 }: { x?: number; y?: number; z?: number; ecken?: number } = {}): void => k.bei(lage(x, y, z, 0, 0, -R), () => k.drehkoerper(profil, ecken, a));

/** Ein Honigglas voll Harz auf einem Rohr aus Rinde, vorn eine Tülle, von der es schon tropft. */
export function harzform(k: Bastler): void {
  laengs(k, [[0, -0.95], [0.24, -0.92], [0.31, -0.7], [0.3, 0.5], [0.2, 0.66], [0, 0.66]], { farbe: '#9c7350', muster: 'dielen', linie: 1.7 });
  for (const x of [-0.6, 0.36]) laengs(k, [[0.31, x - 0.07], [0.36, x], [0.31, x + 0.07]], papp('#e0a93a', 1.1));
  // Das Glas; darin steckt eine Fliege, die nicht aufgepasst hat.
  k.bei(lage(0.3, 0.3, 0), () => { k.drehkoerper([[0.2, 0], [0.42, 0.1], [0.45, 0.4], [0.36, 0.66], [0.26, 0.72], [0, 0.72]], 13, leuchtet(HARZGOLD, 1.6), 0.2); k.drehkoerper([[0.27, 0.7], [0.31, 0.74], [0.31, 0.88], [0, 0.9]], 12, papp('#c8313c', 1.4), 0.5); k.bei(lage(0.1, 0.36, 0.43), () => { k.kugel(0.06, 6, papp(FARBE.tinte, 0.8)); for (const s of [-1, 1]) k.blatt([[0, 0], [s * 0.13, 0.1], [s * 0.1, 0]].map(([a, b]): P2 => [a!, b!]), { farbe: '#fff3cf' }, [], 0.05); }); });
  laengs(k, [[0.19, 0.6], [0.15, 1.02], [0.24, 1.12], [0.3, 1.4], [0.2, 1.56], [0.13, 1.6], [0, 1.6]], papp('#e8b44a', 1.7), { ecken: 13 });
  for (const [x, l, r] of [[1.52, 0.34, 0.1], [1.34, 0.2, 0.07]] as const) k.bei(lage(x, -0.1, 0), () => k.drehkoerper([[0, -l - r], [r, -l], [r * 0.5, -l * 0.4], [r * 0.7, 0]], 8, leuchtet(HARZGOLD, 1.1), 0));
}
/** Eine Gießkanne, aus der es nicht gießt: Vorn schaut eine Knospe mit Zähnen heraus, und um das Rohr windet sich, was sie schon gefressen hat. */
export function dornenform(k: Bastler): void {
  laengs(k, [[0, -0.95], [0.3, -0.93], [0.38, -0.8], [0.38, 0.16], [0.26, 0.34], [0, 0.34]], papp('#4f9a6a'));
  laengs(k, [[0.385, -0.44], [0.41, -0.34], [0.385, -0.24]], papp(FARBE.creme, 1));
  k.schlauch([[-0.62, 0.32, 0], [-0.5, 0.62, 0], [0, 0.7, 0], [0.16, 0.34, 0]], 0.06, 6, papp('#3d7a53', 1.1));
  k.schlauch([[0.2, 0, 0], [0.7, 0.05, 0], [1.12, 0, 0]], (t) => 0.17 - 0.03 * t, 9, papp('#3d7a53'));
  // Die Ranke, dreimal herum.
  const p = Array.from({ length: 19 }, (_, i) => { const u = i / 18, w = u * Math.PI * 6, r = 0.24 - 0.05 * u; return [0.1 + u * 1, 0.03 + Math.cos(w) * r, Math.sin(w) * r] as const; });
  k.schlauch(p, 0.05, 5, papp('#7fb84f', 1)); for (const i of [2, 5, 8, 11, 14, 17]) { const [x, y, z] = p[i]!; k.bei(lage(x, y, z, 0, Math.atan2(z, y - 0.03)), () => k.bei(lage(0, 0.03, 0), () => k.drehkoerper([[0.045, 0], [0.02, 0.1], [0, 0.17]], 5, papp('#f0dfa8', 0.8)))); }
  // Die Knospe: fünf Blätter um einen Schlund.
  k.bei(lage(1.2, 0, 0, 0, 0, -R), () => { k.kugel(0.25, 10, papp('#d65cf0', 1.5), 0.2); k.bei(lage(0, 0.16, 0), () => k.kugel(0.17, 9, leuchtet('#ff8fd0', 1), 0.13)); for (let i = 0; i < 5; i++) k.bei(lage(0, 0, 0, (i * Math.PI * 2) / 5), () => { k.schlauch([[0.16, -0.02, 0], [0.34, 0.16, 0], [0.33, 0.32, 0], [0.2, 0.44, 0]], (t) => 0.11 - t * 0.085, 6, papp(i % 2 ? '#e07ff5' : '#c94be6', 1.2)); k.bei(lage(0.24, 0.26, 0, 0, 0, 0.9), () => k.drehkoerper([[0.05, 0], [0, 0.15]], 5, papp('#fffbe8', 0.9))); }); });
}
/** Ein kurzes dickes Rohr aus Fassdauben, geladen mit einem Stamm; obenauf sitzt ein Biberzahn als Korn. */
export function biberform(k: Bastler): void {
  laengs(k, [[0, -1], [0.26, -0.98], [0.42, -0.78], [0.44, 0.1], [0.4, 0.98], [0.46, 1.02], [0.46, 1.14], [0.31, 1.15], [0.3, 0.9], [0, 0.9]], { farbe: '#a06f45', muster: 'dielen', linie: 1.9 }, { ecken: 12 });
  for (const x of [-0.62, 0.02, 0.62]) laengs(k, [[0.43, x - 0.06], [0.475, x - 0.05], [0.475, x + 0.05], [0.43, x + 0.06]], papp('#4a9ac0', 1.2));
  k.bei(lage(1.02, 0, 0), () => stamm(k, 0.42, 0.2, 1));
  k.bei(lage(0.92, 0.48, 0), () => { for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.055), () => k.quader(0.05, 0.2, 0.095, { farbe: '#fffbe8', linie: 1.1 })); });
  // Hinten der Blasebalg, der sie antreibt.
  for (let i = 0; i < 3; i++) laengs(k, [[0.2, -1.28 + i * 0.1], [0.3, -1.23 + i * 0.1], [0.2, -1.18 + i * 0.1]], papp(i % 2 ? '#e0c49a' : '#c8a26c', 1));
  k.bei(lage(-0.05, 0.4, 0.2), () => k.kugel(0.1, 8, papp(STAHL, 1.1))); k.schlauch([[-0.05, 0.42, 0.2], [0.1, 0.62, 0.3], [0.3, 0.6, 0.34]], 0.035, 5, papp(DUNKEL, 0.9)); k.bei(lage(0.32, 0.6, 0.34, 0, R), () => k.blatt(kreis(0.05, 7), papp('#c8313c', 0.8)));
}
