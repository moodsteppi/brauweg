// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/welt.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Gemeinsame Weltgrößen. Datenkoordinaten: x = Ost, y = Nord, z = Höhe über 140 m NHN,
// Ursprung E 565000 / N 5709000 (UTM 32). In three.js: (x, z, -y).

export const URSPRUNG = { e: 565000, n: 5709000, z: 140 };
export const KACHEL = 250;
export const RASTER = { x0: -1000, y0: -1000, nx: 12, ny: 12 };
/** Spielgebiet der Runde: x0, y0, x1, y1 */
export const SPIELGEBIET = [-1000, -500, 1000, 1500] as const;

/** wall: Stadtwall als feine Höhenflecken (werkzeug/wall_backen.py), Dezimeter über dem groben Gelände; mehrere Flecken → Maximum */
export interface WallFleck { x0: number; y0: number; z: number; nx: number; ny: number; h: number[] }
/** treppen: Treppen am Wall (nur Bild, die Böschung darunter bleibt begehbar) – Linienzug p, Breite b */
export interface Gelaende { e0: number; n0: number; zelle: number; n: number; h: number[]; wall?: WallFleck[]; treppen?: { p: [number, number][]; b: number }[] }

// Flecken je 50-m-Feld vorsortiert (hoeheVon läuft für Hunderte Zombies je Schritt)
const wallRaster = new WeakMap<Gelaende, Map<number, WallFleck[]>>();
function wallBei(gel: Gelaende, x: number, y: number): number {
  if (!gel.wall?.length) return 0;
  let r = wallRaster.get(gel);
  if (!r) {
    r = new Map();
    for (const f of gel.wall) {
      for (let cx = Math.floor(f.x0 / 50); cx <= Math.floor((f.x0 + (f.nx - 1) * f.z) / 50); cx++)
        for (let cy = Math.floor(f.y0 / 50); cy <= Math.floor((f.y0 + (f.ny - 1) * f.z) / 50); cy++) {
          const k = (cx + 1000) * 4096 + cy + 1000; (r.get(k) ?? (r.set(k, []), r.get(k)!)).push(f);
        }
    }
    wallRaster.set(gel, r);
  }
  const liste = r.get((Math.floor(x / 50) + 1000) * 4096 + Math.floor(y / 50) + 1000);
  if (!liste) return 0;
  let best = 0;
  for (const f of liste) {
    const fx = (x - f.x0) / f.z, fy = (y - f.y0) / f.z;
    if (fx < 0 || fy < 0 || fx > f.nx - 1 || fy > f.ny - 1) continue;
    const i = Math.min(f.nx - 2, Math.floor(fx)), j = Math.min(f.ny - 2, Math.floor(fy)), tx = fx - i, ty = fy - j, n = f.nx;
    const v = ((f.h[j * n + i] * (1 - tx) + f.h[j * n + i + 1] * tx) * (1 - ty) + (f.h[(j + 1) * n + i] * (1 - tx) + f.h[(j + 1) * n + i + 1] * tx) * ty) * 0.1;
    if (v > best) best = v;
  }
  return best;
}

export function hoeheVon(gel: Gelaende, x: number, y: number): number {
  return grobeHoehe(gel, x, y) + wallBei(gel, x, y);
}
function grobeHoehe(gel: Gelaende, x: number, y: number): number {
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
