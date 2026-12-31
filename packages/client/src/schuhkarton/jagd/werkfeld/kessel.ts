/** Der blaue Kessel auf der Arbeitsplatte mit seinem Kocher, davor ein Glas im Halter, auf dessen Wand das grüne Feld eingezeichnet ist, und ein Tablett für die vollen. */
import type { Becher } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Anstrich } from '../../modelle/stil-haus';
import type { Modell, Teil } from './modell';

/** Das Glas: Mitte, halbe Innenweite oben und unten. Der Füllstand läuft genau zwischen `rand` und `boden`. */
export const BECHER = { x: 416, rand: 166, boden: 306, oben: 60, unten: 47 } as const;
export const HERD: Ort = { x: 172, y: 236 }, SCHWEBT: Ort = { x: 248, y: 172 };
export const hoehe = (stand: number): number => BECHER.boden - Math.min(1, Math.max(0, stand)) * (BECHER.boden - BECHER.rand);
export const breite = (y: number): number => BECHER.unten + ((BECHER.boden - y) / (BECHER.boden - BECHER.rand)) * (BECHER.oben - BECHER.unten);
/** Die Tülle vom Kessel aus. */
export const TUELLE: Ort = { x: 87, y: -38 };
const TEE = { farbe: '#b8682f', licht: [0.12, 0.12] } as const, TEE_HELL = { farbe: '#e0a065', licht: [0.2, 0.2] } as const, GRUEN = { farbe: '#6fae4e', licht: [0.15, 0.15] } as const, TISCH = 312;
/** So viele Scheiben hat der Tee im Glas; er steigt eine nach der anderen. */
export const SCHEIBEN = 20;
/** Wo die vollen Tassen stehen: quer rechts daneben, hochkant vorn an der Kante. */
export const TASSEN = { quer: { x: [548, 612, 676], y: 304, z: 0, s: 1 }, hoch: { x: [400, 448, 496], y: 322, z: 96, s: 0.8 } } as const;

function tasse(m: Modell): void { m.gedreht(0, 0, 0, [[16, 0], [22, 5], [25, 40], [21, 40], [19, 32], [0, 32]], FARBE.creme, { ecken: 16 }); m.gedreht(0, -33, 0, [[0, 0], [20, 0]], TEE, { ecken: 16 }); m.schlauch('M22 -32C40 -34 38 -8 20 -10', 3.6, FARBE.creme, { ecken: 8 }); m.strich('M-8 -18Q0 -11 8 -18', FARBE.tinte, 2.6, 24.5); for (const x of [-9, 9]) m.strich(`M${x} -24V-23.6`, FARBE.tinte, 4, 24); }

export interface Kesselteile { flammen: Teil; kessel: Teil; pfiff: Teil[]; glas: Teil; scheiben: Teil[]; spiegel: Teil; strahl: Teil[]; tassen: Teil[]; dampf: Teil[]; spritzer: Teil[]; lache: Teil }
export function baueKessel(m: Modell, hoch: boolean): Kesselteile {
  const { x: tx, y: ty, z: tz, s: ts } = TASSEN[hoch ? 'hoch' : 'quer'], h = BECHER.boden - BECHER.rand;
  m.stueck(() => {
    // Der Kocher.
    m.schatten(HERD.x + 6, TISCH, 30, 130, 34, 0.5); m.kasten(HERD.x, 302, -56, 172, 26, 112, FARBE.creme);
    for (const x of [-52, -16]) { m.rund(HERD.x + x, 302, 55, [[0, 0], [9, 0], [8, 6], [0, 6]], FARBE.terrakotta, { ecken: 12 }); m.strich(`M${HERD.x + x} 302L${HERD.x + x + 4} 296`, FARBE.tinte, 2.6, 62); }
    for (const x of [-46, 0, 46]) m.schlauch(`M${HERD.x + x} 284.1L${HERD.x + x} 284`, 4, '#4a4652', { z: (t) => -44 + 88 * t, ecken: 8 });
  });
  m.stueck(() => { const mitte = (tx[0] + tx[2]) / 2, b = (tx[2] - tx[0] + 62) * 1; m.kasten(mitte, ty + 6, tz - 34, b * (hoch ? 0.96 : 1), 8, 72, FARBE.blaugrau); m.schatten(mitte, ty + 10, tz + 38, b * 0.62, 18, 0.35); });
  const umriss = (rand: number, tief: number): string => `M${-BECHER.oben - rand} ${-h - 6}H${BECHER.oben + rand}L${BECHER.unten + rand * 0.8} ${tief}H${-BECHER.unten - rand * 0.8}Z`;
  return {
    flammen: m.teil('flammen', () => { for (let i = 0; i < 7; i++) m.pappe(`M${-54 + i * 18 - 9} 0Q${-54 + i * 18 - 8} -14 ${-54 + i * 18 + (i % 2 ? 2 : -2)} ${i % 2 ? -22 : -17}Q${-54 + i * 18 + 8} -12 ${-54 + i * 18 + 9} 0Z`, { farbe: i % 2 ? '#e8642f' : '#f0a63c', licht: [0.45, 0.45] }, { z: 20, dick: 3, linie: 1.2 }); }),
    // Derselbe Kessel, der sonst hier steht (modelle/): blau, rund, mit dicker Tülle.
    kessel: m.teil('kessel', () => {
      m.gedreht(0, 50, 0, [[46, 0], [58, 8], [64, 34], [58, 62], [42, 80], [26, 86]], FARBE.blaugrau, { ecken: 18, flach: 0.85 });
      m.gedreht(0, -35, 0, [[27, 0], [27, 5], [14, 12], [0, 14]], FARBE.senf, { ecken: 16 }); m.kugel(0, -54, 0, 7, FARBE.creme, { ecken: 10 });
      m.schlauch('M44 14Q70 8 74 -14L87 -36', (t) => 17 - 8 * t, FARBE.blaugrau, { ecken: 12 }); m.schlauch('M85 -33L90 -41', 10.5, '#48798a', { ecken: 12 });
      m.schlauch('M-44 -20C-50 -86 44 -92 42 -24', 6.5, FARBE.senf, { ecken: 10 }); m.gedreht(0, 30, 0, [[61.6, 0], [64.6, 9]], FARBE.creme, { ecken: 18, flach: 0.85 });
      m.strich('M-40 0Q-36 -18 -20 -25', '#9cc6cf', 7, 46);
    }),
    pfiff: [0, 1, 2].map(() => m.teil('pfiff', () => { m.kugel(0, 0, 0, 10, { farbe: '#ffffff', licht: [0.3, 0.3], linie: 1.2 }, { ecken: 10 }); m.kugel(9, 5, 2, 7, { farbe: '#ffffff', licht: [0.3, 0.3], linie: 1.2 }, { ecken: 10 }); })),
    // Aufgeschnitten gebaut: hinten die Wand, vorn nur der Rand. So sieht man den Tee steigen und das Feld davor.
    glas: m.teil('becher', () => {
      m.pappe(umriss(4, 6), '#e4eeec', { z: -26, dick: 6 }); m.kasten(0, 8, -30, 2 * BECHER.unten + 16, 10, 74, FARBE.creme);
      for (const s of [-1, 1]) m.schlauch(`M${s * (BECHER.oben + 5)} ${-h - 8}L${s * (BECHER.unten + 5)} 4`, 5, FARBE.creme, { z: 34, ecken: 10 });
      m.schlauch(`M${-BECHER.oben - 5} ${-h - 8}H${BECHER.oben + 5}`, 5, FARBE.creme, { z: -22, ecken: 10 }); m.schlauch('M56 -112C104 -118 100 -44 52 -48', 7.5, FARBE.creme, { z: 6, ecken: 10 });
      m.schatten(8, 12, 40, 84, 22, 0.45); m.schatten(0, 11, 0, 90, 26, 0.3);
    }),
    scheiben: Array.from({ length: SCHEIBEN }, (_, i) => m.teil('tee', () => { const je = h / SCHEIBEN, b = breite(BECHER.boden - (i + 0.5) * je); m.kasten(0, -je / 2, -18, 2 * b, je, 52, { ...TEE, linie: 0 }); })),
    spiegel: m.teil('spiegel', () => { m.kasten(0, 0, -18, 100, 4, 52.6, { ...TEE_HELL, linie: 0 }); }),
    strahl: Array.from({ length: 9 }, () => m.teil('strahl', () => m.schlauch('M-5 0H5', 6, TEE, { ecken: 8 }))),
    tassen: tx.map(() => m.teil('tasse', () => m.bei(0, 0, { s: ts }, () => tasse(m)))), dampf: tx.map(() => m.teil('dampf', () => m.strich('M-8 0Q-15 -9 -8 -18M8 0Q1 -9 8 -18', { farbe: '#ffffff', licht: [0.4, 0.4] }, 5, 0))),
    spritzer: Array.from({ length: 6 }, () => m.teil('spritzer', () => m.kugel(0, 0, 0, 8, { farbe: '#c9763a', licht: [0.3, 0.3] }, { ry: 11, ecken: 10 }))),
    lache: m.teil('lache', () => m.pappe('M-88 10Q-88 -4 -44 -3Q-10 -12 34 -5Q86 -8 92 6Q92 18 40 17Q-10 24 -48 18Q-86 20 -88 10Z', TEE, { z: 58, dick: 5 })),
  };
}

/** Das grüne Feld auf dem Glas, bei jedem ein anderes: vorn als Rahmen, hinten als Fläche, damit man es sieht, bevor der Tee da ist. `drin`, solange der Tee darin steht. */
export function baueFeld(m: Modell, { von, bis }: Becher): { feld: Teil; drin: Teil } {
  const oben = hoehe(bis) - BECHER.boden, unten = hoehe(von) - BECHER.boden, a = breite(hoehe(bis)), b = breite(hoehe(von)), mitte = (oben + unten) / 2;
  const rahmen = (ton: Anstrich, dick: number, s: number): void => {
    const d = `M${-a - 8} ${oben}H${a + 8}L${b + 8} ${unten}H${-b - 8}Z`;
    m.strich(d, FARBE.tinte, dick + 5, 42); m.strich(d, ton, dick, 42.8);
    m.blatt(`M${-a} ${oben}H${a}L${b} ${unten}H${-b}Z`, { farbe: '#b9dba4', licht: [0.1, 0.1] }, -25);
    m.bei(-74, mitte, { s }, () => m.pappe('M-24 -14L0 0L-24 14Z', ton, { z: 44, dick: 7 }));
  };
  return { feld: m.teil('feld', () => rahmen(GRUEN, 6, 1)), drin: m.teil('drin', () => rahmen({ farbe: '#b6f58c', licht: [0.5, 0.5] }, 9, 1.25)) };
}
