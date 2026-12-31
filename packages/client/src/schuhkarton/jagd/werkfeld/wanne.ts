/** Die Armatur der Badewanne von vorn: links das Rad mit der Sonne, rechts das mit der Schneeflocke, dazwischen der Hahn, aus dem es schießt. Rot und Blau allein reichten nicht jedem. */
import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { eckig, oval } from './pfad';

/** Wo die beiden Räder sitzen, wo das Wasser herauskommt und bis wohin es fällt. */
export interface Armatur { rad: readonly [Ort, Ort]; hahn: Ort; unten: number; ruht: Ort; wand: readonly [number, number, number, number] }
export const QUER: Armatur = { rad: [{ x: 186, y: 176 }, { x: 534, y: 176 }], hahn: { x: 360, y: 150 }, unten: 348, ruht: { x: 392, y: 312 }, wand: [40, 26, 640, 318] };
export const HOCH: Armatur = { rad: [{ x: 256, y: 176 }, { x: 464, y: 176 }], hahn: { x: 360, y: 4 }, unten: 436, ruht: { x: 392, y: 372 }, wand: [164, -122, 392, 560] };
/** Halbmesser eines Rads, und so nah an seiner Mitte zählt ein Finger. */
export const RAD = 74, NAH = 104;
/** So weit dreht es sich mit jedem guten Druck (Grad). */
export const JE_DRUCK = 120;
/** So hoch über der Wand liegt die Oberseite der Räder. */
export const OBENAUF = 62;
const WASSER = '#5fb4d8', HELL = '#d9f3fb', CHROM = '#c3d1d4', WARM = '#d9604a', KALT = '#4f86c6';

const speichen = (n: number, r: number): string => Array.from({ length: n }, (_, i) => { const w = (i / n) * 2 * Math.PI - Math.PI / 2; return `M0 0L${(Math.cos(w) * r).toFixed(1)} ${(Math.sin(w) * r).toFixed(1)}`; }).join('');

export interface Wannenteile { raeder: readonly Teil[]; kranz: readonly Teil[]; strahl: Teil; tropfen: Teil[]; spritzer: Teil[] }
export function baueArmatur(m: Modell, hoch: boolean): Wannenteile {
  const l = hoch ? HOCH : QUER, [x0, y0, b, h] = l.wand, [links, rechts] = l.rad, y = links.y;
  m.stueck(() => {
    m.pappe(eckig(x0, y0, b, h, 14), '#efe6d2', { z: -10, dick: 10 });
    // Kacheln, jede ein wenig anders: So ist es das Bad und nicht die Küche.
    const je = hoch ? 78.4 : 80, nx = Math.round(b / je), ny = Math.floor(h / je), rest = (h - ny * je) / 2;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) m.pappe(eckig(x0 + i * je + 5, y0 + rest + j * je + 5, je - 10, je - 10, 5), ['#a9d8d2', '#8fc9c6', '#bfe3dc', '#9dd0d4'][(i * 3 + j * 5) % 4]!, { z: 0, dick: 3 });
  });
  m.stueck(() => {
    // Das dicke Rohr von einem Rad zum anderen, und in der Mitte biegt es sich zum Hahn.
    m.schatten(360, y + 16, 4, Math.abs(rechts.x - links.x) + 60, 70, 0.35);
    m.schlauch(`M${links.x} ${y}H${rechts.x}`, 21, CHROM, { z: 24, ecken: 14 });
    m.strich(`M${links.x + 20} ${y - 9}H${rechts.x - 20}`, '#f3f8f8', 5, 45);
    if (hoch) m.schlauch(`M360 ${y}V${l.hahn.y - 40}`, 21, CHROM, { z: 24, ecken: 14 });
    m.rund(360, y, 18, [[0, 0], [38, 0], [38, 16], [30, 26], [0, 29]], CHROM, { ecken: 22 });
  });
  m.stueck(() => {
    const { x, y: v } = l.hahn;
    m.schlauch(`M${x} ${v - 40}V${v + 6}`, (t) => 29 - 5 * t, CHROM, { z: 52, ecken: 16 });
    m.strich(`M${x - 12} ${v - 32}V${v - 4}`, '#f3f8f8', 6, 78);
    m.schlauch(`M${x} ${v + 2}V${v + 14}`, 30, '#e9bb3c', { z: 52, ecken: 16 });
  });
  const strahl = m.teil('strahl', () => {
    // Von oben her gebaut: Wird es weniger, wird er schmaler und bleibt oben am Hahn.
    m.schlauch(`M0 0V${l.unten - l.hahn.y - 16}`, (t) => 23 + 5 * t, { farbe: WASSER, licht: [0.12, 0.12], linie: 1 }, { z: 0, ecken: 12 });
    m.strich(`M-8 6V${l.unten - l.hahn.y - 40}`, HELL, 7, 25); m.strich(`M9 30V${l.unten - l.hahn.y - 90}`, HELL, 4, 25);
  });
  const rad = (nr: number): Teil => m.teil('rad', () => {
    const farbe = nr ? KALT : WARM;
    // Gedreht und kein Schlauch: Der ließe zwischen Ende und Anfang eine Lücke. Die Naht liegt hinten.
    m.rund(0, 0, 40, Array.from({ length: 11 }, (_, i): [number, number] => { const w = (i / 10 - 0.25) * Math.PI * 2; return [RAD - 12 + Math.cos(w) * 12, Math.sin(w) * 12]; }), farbe, { ecken: 28 });
    for (const s of speichen(3, RAD - 12).split('M').slice(1)) m.schlauch(`M${s}`, 9, farbe, { z: 40, ecken: 9 });
    m.rund(0, 0, 34, [[0, 0], [31, 0], [31, 18], [25, 24], [0, 25]], FARBE.creme, { ecken: 20 });
    if (nr) m.strich('M-15 0H15M-7.5 -13L7.5 13M7.5 -13L-7.5 13', FARBE.tinte, 5, 60);
    else { m.blatt(oval(0, 0, 8), FARBE.tinte, 60); m.strich(Array.from({ length: 8 }, (_, i) => { const w = (i / 8) * 2 * Math.PI; return `M${(Math.cos(w) * 12).toFixed(1)} ${(Math.sin(w) * 12).toFixed(1)}L${(Math.cos(w) * 18).toFixed(1)} ${(Math.sin(w) * 18).toFixed(1)}`; }).join(''), FARBE.tinte, 4, 60); }
    // Eine Kerbe am Rand zeigt, dass es sich dreht.
    m.kugel(0, -(RAD - 12), 50, 9, FARBE.creme, { ecken: 10 });
  });
  const kranz = [0, 1].map(() => m.teil('kranz', () => {
    // Zwei Pfeile rechtsherum: So dreht man zu.
    const r = RAD + 17, bogen = `M${(-r * 0.7).toFixed(1)} ${(-r * 0.7).toFixed(1)}A${r} ${r} 0 0 1 ${(r * 0.7).toFixed(1)} ${(-r * 0.7).toFixed(1)}M${(r * 0.7).toFixed(1)} ${(r * 0.7).toFixed(1)}A${r} ${r} 0 0 1 ${(-r * 0.7).toFixed(1)} ${(r * 0.7).toFixed(1)}`;
    m.strich(bogen, FARBE.tinte, 15, 0); m.strich(bogen, { farbe: FARBE.creme, licht: [0.4, 0.4] }, 8, 1);
    for (const w of [0, 180]) m.bei(0, 0, { dreh: w }, () => m.bei(r * 0.72, -r * 0.68, { dreh: 48 }, () => { m.blatt('M-13 -18L18 0L-13 18Z', FARBE.tinte, 1.5); m.blatt('M-8 -11L11 0L-8 11Z', { farbe: FARBE.creme, licht: [0.4, 0.4] }, 2.5); }));
  }));
  const nass = { farbe: WASSER, licht: [0.15, 0.15] as [number, number], linie: 1.2 };
  const tropfen = m.teile('tropfen', Array.from({ length: 10 }), () => m.kugel(0, 0, 0, 7.5, nass, { ry: 10, ecken: 9 }));
  const spritzer = m.teile('spritzer', Array.from({ length: 12 }), () => m.kugel(0, 0, 0, 7, nass, { ecken: 8 }));
  return { raeder: [rad(0), rad(1)], kranz, strahl, tropfen, spritzer };
}
