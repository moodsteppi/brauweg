// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/welt.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Gemeinsame Weltgrößen. Datenkoordinaten: x = Ost, y = Nord, z = Höhe über 140 m NHN,
// Ursprung E 565000 / N 5709000 (UTM 32). In three.js: (x, z, -y).

export const URSPRUNG = { e: 565000, n: 5709000, z: 140 };
export const KACHEL = 250;
export const RASTER = { x0: -1000, y0: -1000, nx: 12, ny: 12 };
/** Spielgebiet der Runde: x0, y0, x1, y1 */
export const SPIELGEBIET = [-1000, -500, 1000, 1500] as const;

export interface Gelaende { e0: number; n0: number; zelle: number; n: number; h: number[] }

export function hoeheVon(gel: Gelaende, x: number, y: number): number {
  const fx = (x - gel.e0) / gel.zelle, fy = (y - gel.n0) / gel.zelle;
  const i = Math.max(0, Math.min(gel.n - 2, Math.floor(fx))), j = Math.max(0, Math.min(gel.n - 2, Math.floor(fy)));
  const tx = Math.min(1, Math.max(0, fx - i)), ty = Math.min(1, Math.max(0, fy - j));
  const h = (a: number, b: number) => gel.h[b * gel.n + a];
  return (h(i, j) * (1 - tx) + h(i + 1, j) * tx) * (1 - ty) + (h(i, j + 1) * (1 - tx) + h(i + 1, j + 1) * tx) * ty;
}

export const kachelName = (i: number, j: number) => `${i}_${j}`;
export const kachelVon = (x: number, y: number) => ({
  i: Math.floor((x - RASTER.x0) / KACHEL), j: Math.floor((y - RASTER.y0) / KACHEL),
});
