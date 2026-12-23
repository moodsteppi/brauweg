/**
 * Was beide Bots brauchen: ziehen aus einer Spanne, und ein Weg um Möbel herum.
 *
 * Der Weg wird allein aus dem Umfeld gesucht, das der Aufrufer aus seiner eigenen Sicht baut (umfeldFuer in haus.ts).
 * Hier kommt nichts aus der Welt hinein.
 */
import { streckeTrifft, type Umfeld } from '../haus.js';
import type { BotKontext, Punkt } from '../typen.js';
import { MENSCH } from '../werte.js';
import type { Spanne } from './werte.js';

export const zwischen = (k: BotKontext, [von, bis]: Spanne): number => von + k.zufall() * (bis - von);
export const eins = <T>(k: BotKontext, liste: readonly T[]): T | undefined => liste[Math.floor(k.zufall() * liste.length)];
export const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** So viel darf ein Weg ein Möbel streifen; laufen() gleitet daran entlang. */
const STREIFEN = 0.03;

export interface Laufweg { /** Dorthin geradeaus. */ naechster: Punkt; /** Strecke bis zum Ende. */ laenge: number; /** Kommt man wirklich an? Sonst endet er so nah wie möglich. */ erreicht: boolean }

/**
 * Der kürzeste Weg von `von` bis zu einem Punkt, an dem `da` gilt (A* auf einem Raster). `ziel` gibt die Richtung vor.
 * null: Es gibt rundherum gar keinen freien Fleck.
 */
export function laufweg(u: Umfeld, von: Punkt, ziel: Punkt, da: (p: Punkt) => boolean, raster: number): Laufweg | null {
  const r = MENSCH.radius, x0 = u.grenzen.x0 + r, z0 = u.grenzen.z0 + r;
  const nx = Math.floor((u.grenzen.x1 - r - x0) / raster + 1e-6) + 1, nz = Math.floor((u.grenzen.z1 - r - z0) / raster + 1e-6) + 1;
  const ort = (i: number): Punkt => ({ x: x0 + (i % nx) * raster, z: z0 + Math.floor(i / nx) * raster });
  const dick = u.hindernisse.map((h) => ({ x: h.x, z: h.z, b: h.b + 2 * (r - STREIFEN), t: h.t + 2 * (r - STREIFEN) }));
  const zu = new Uint8Array(nx * nz);
  for (const h of dick) {
    const a = Math.max(0, Math.ceil((h.x - h.b / 2 - x0) / raster)), b = Math.min(nx - 1, Math.floor((h.x + h.b / 2 - x0) / raster));
    const c = Math.max(0, Math.ceil((h.z - h.t / 2 - z0) / raster)), d = Math.min(nz - 1, Math.floor((h.z + h.t / 2 - z0) / raster));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) zu[j * nx + i] = 1;
  }

  let los = -1, naehe = Infinity;
  for (let i = 0; i < zu.length; i++) {
    if (zu[i]) continue;
    const w = weit(ort(i), von);
    if (w < naehe) { naehe = w; los = i; }
  }
  if (los < 0) return null;

  const kosten = new Float64Array(zu.length).fill(Infinity), vorher = new Int32Array(zu.length).fill(-1), fertig = new Uint8Array(zu.length);
  const halde: { i: number; f: number }[] = [];
  const hinein = (i: number, f: number): void => {
    let n = halde.push({ i, f }) - 1;
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (halde[p]!.f <= halde[n]!.f) break;
      [halde[p], halde[n]] = [halde[n]!, halde[p]!];
      n = p;
    }
  };
  const heraus = (): number => {
    const oben = halde[0]!, letzter = halde.pop()!;
    if (halde.length) {
      halde[0] = letzter;
      for (let n = 0; ;) {
        const a = 2 * n + 1, b = a + 1;
        let k = n;
        if (a < halde.length && halde[a]!.f < halde[k]!.f) k = a;
        if (b < halde.length && halde[b]!.f < halde[k]!.f) k = b;
        if (k === n) break;
        [halde[k], halde[n]] = [halde[n]!, halde[k]!];
        n = k;
      }
    }
    return oben.i;
  };

  kosten[los] = 0;
  hinein(los, weit(ort(los), ziel));
  let ende = los, rest = weit(ort(los), ziel), erreicht = false;
  while (halde.length) {
    const i = heraus();
    if (fertig[i]) continue;
    fertig[i] = 1;
    const p = ort(i), w = weit(p, ziel);
    if (da(p)) { ende = i; erreicht = true; break; }
    if (w < rest) { rest = w; ende = i; }
    const x = i % nx, z = Math.floor(i / nx);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const a = x + dx, b = z + dz, n = b * nx + a;
      if ((dx === 0 && dz === 0) || a < 0 || b < 0 || a >= nx || b >= nz || zu[n] || fertig[n]) continue;
      // Schräg nur, wo beide Seiten frei sind, sonst bliebe man an der Ecke hängen.
      if (dx !== 0 && dz !== 0 && (zu[z * nx + a] || zu[b * nx + x])) continue;
      const neu = kosten[i]! + raster * Math.hypot(dx, dz);
      if (neu < kosten[n]! - 1e-9) { kosten[n] = neu; vorher[n] = i; hinein(n, neu + weit(ort(n), ziel)); }
    }
  }

  const reihe: Punkt[] = [];
  for (let i = ende; i >= 0; i = vorher[i]!) reihe.push(ort(i));
  reihe.reverse();
  // Abkürzen: so weit voraus wie freie Bahn ist. Steht er schon dicht an einem Möbel, zählt das dafür nicht als im Weg.
  const imWeg = dick.filter((h) => !streckeTrifft(von, von, h));
  let naechster = reihe.find((p) => weit(p, von) > raster / 2) ?? reihe.at(-1)!;
  for (let i = reihe.length - 1; i > 0; i--) if (!imWeg.some((h) => streckeTrifft(von, reihe[i]!, h))) { naechster = reihe[i]!; break; }
  return { naechster, laenge: naehe + kosten[ende]!, erreicht };
}
