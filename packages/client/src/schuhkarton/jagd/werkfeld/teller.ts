/** Vier Teller drehen sich auf Stäben, die auf dem Regalbrett stehen. Man sieht von vorn ein Stück darauf, sonst sähe man nicht, dass sie sich drehen. */
import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';

/** Mitte jedes Tellers, sein Boden, und das Tippfeld um ihn herum (halbe Breite, nach oben, nach unten). */
export interface Reihe { teller: readonly (Ort & { boden: number })[]; feld: { b: number; oben: number; unten: number }; leiste: { x0: number; x1: number; y: number }; s: number; ruht: Ort }
export const QUER: Reihe = { teller: [96, 272, 448, 624].map((x) => ({ x, y: 146, boden: 306 })), feld: { b: 88, oben: 160, unten: 176 }, leiste: { x0: 60, x1: 660, y: 318 }, s: 1, ruht: { x: 360, y: 420 } };
// Hochkant stehen zwei auf dem oberen Brett und zwei auf dem unteren, sonst wären sie halb so breit wie ein Daumen.
export const HOCH: Reihe = { teller: [{ x: 256, y: 10, boden: 146 }, { x: 464, y: 10, boden: 146 }, { x: 256, y: 252, boden: 392 }, { x: 464, y: 252, boden: 392 }], feld: { b: 104, oben: 100, unten: 142 }, leiste: { x0: 186, x1: 534, y: 404 }, s: 1.08, ruht: { x: 380, y: 480 } };
const GLASUR = ['#4f86a8', FARBE.blattgruen, FARBE.pflaume, '#e8bb4a'] as const;
/** So weit neigen sie sich zum Betrachter (Grad), und so lang ist ein Stab gebaut. */
export const NEIGT = 24, STAB = 100;
const HELL = [0.45, 0.45] as const;

export interface Tellerteile { teller: Teil[]; staebe: Teil[]; rufe: Teil[]; kreuz: Teil; scherben: Teil[]; voll: Teil; stern: Teil }
export function baueTeller(m: Modell, hoch: boolean): Tellerteile {
  const { teller, leiste } = hoch ? HOCH : QUER, bretter = [...new Set(teller.map((p) => p.boden))], x0 = Math.min(...teller.map((p) => p.x)) - 84, x1 = Math.max(...teller.map((p) => p.x)) + 84;
  m.stueck(() => {
    for (const y of bretter) {
      m.kasten((x0 + x1) / 2, y + 12, -62, x1 - x0, 20, 118, '#c08a52');
      for (const x of [x0 + 34, x1 - 34]) m.pappe(`M${x} ${y + 22}V${y + 62}L${x + (x < 360 ? 38 : -38)} ${y + 22}Z`, '#5a6473', { z: -30, dick: 8 });
    }
  });
  m.stueck(() => { for (const p of teller) { m.gedreht(p.x, p.boden + 2, 0, [[27, 0], [26, 6], [14, 14], [9, 26], [0, 27]], FARBE.senf, { ecken: 16 }); m.schatten(p.x, p.boden, 34, 40, 14, 0.4); } });
  // So lange noch: eine Rinne, die sich füllt.
  m.stueck(() => { const { x0: a, x1: b, y } = leiste; m.schlauch(`M${a} ${y}H${b}`, 13, '#6b5a4a', { z: 60, ecken: 12 }); m.strich(`M${a} ${y}H${b}`, '#e9dcbf', 15, 73.5); });
  return {
    teller: GLASUR.map((ton) => m.teil('teller', () => {
      m.gedreht(0, 14, 0, [[24, 0], [30, 3], [58, 11], [75, 19], [75, 22], [57, 15.5], [34, 9.5], [0, 9]], FARBE.creme, { ecken: 30 });
      // Drei farbige Felder und Tupfen auf dem Rand: Daran sieht man, wie schnell er dreht.
      m.gedreht(0, 1.6, 0, [[34, 0], [60, 5.4]], ton, { ecken: 30, hart: 0 }); m.gedreht(0, 4.2, 0, [[0, 0], [17, 0]], ton, { ecken: 20, hart: 0 });
      for (let i = 0; i < 6; i++) { const w = (i * Math.PI) / 3; m.bei(0, 0, { wende: (w * 180) / Math.PI }, () => m.bei(47, -4, { kipp: -90, dreh: 0 }, () => m.pappe(i % 2 ? 'M-6 0A6 6 0 1 1 6 0A6 6 0 1 1 -6 0Z' : 'M-9 -10L10 0L-9 10Z', FARBE.creme, { z: 2, dick: 3, linie: 1 }))); }
    })),
    staebe: teller.map(() => m.teil('stab', () => m.schlauch(`M0 0V${-STAB}`, 5, '#a4703f', { ecken: 10 }))),
    // Zacken und Ausrufezeichen, je dringender desto größer. Wer sie nicht hat, will in Ruhe gelassen werden.
    rufe: teller.map(() => m.teil('ruf', () => { m.pappe('M0 -40L10 -26L26 -32L26 -14L42 -8L30 4L36 20L19 20L10 34L0 23L-10 34L-19 20L-36 20L-30 4L-42 -8L-26 -14L-26 -32L-10 -26Z', { farbe: FARBE.terrakotta, licht: [0.15, 0.15] }, { z: 4, dick: 7 }); m.strich('M0 -20V0', { farbe: FARBE.creme, licht: HELL }, 9, 5); m.strich('M0 13V13.5', { farbe: FARBE.creme, licht: HELL }, 10, 5); })),
    kreuz: m.teil('kreuz', () => { m.strich('M-22 -22L22 22M22 -22L-22 22', FARBE.tinte, 20, 0); m.strich('M-22 -22L22 22M22 -22L-22 22', { farbe: FARBE.terrakotta, licht: HELL }, 12, 1); }),
    scherben: Array.from({ length: 6 }, (_, i) => m.teil('scherbe', () => m.pappe(i % 2 ? 'M-16 8L-10 -12L4 -6L16 -10L12 9Z' : 'M-13 9L-4 -13L14 7Z', i % 3 ? FARBE.creme : GLASUR[i % 4]!, { z: 2, dick: 5 }))),
    voll: m.teil('fortschritt', () => m.pappe('M0 -7.5H100V7.5H0Z', { farbe: '#6fae4e', licht: [0.12, 0.12] }, { z: 77, dick: 4, linie: 0 })),
    stern: m.teil('ziel', () => m.pappe('M0 -25L7.5 -9L25 -7.5L11.5 4.5L15.5 21.5L0 12.5L-15.5 21.5L-11.5 4.5L-25 -7.5L-7.5 -9Z', FARBE.senf, { z: 82, dick: 8 })),
  };
}
