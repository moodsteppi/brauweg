// Hauswände aus den geladenen Kacheln (nur lesen): echte Höhe, Giebel, Fenster und Türen. Die Kollisionskanten allein kennen nur die
// Dachhöhe, daran wüchsen Ranken über die Traufe in die Luft. Wahrzeichen (art > 15) bleiben frei.
import type * as THREE from 'three';
import type { Grundrisse } from '../../../../raid-kern/src/kollision.ts';
import type { Flaeche } from './ranken.ts';
import { oeffnungen, geschossHoehe, abschnitte, type Wand } from '../hausdetail/raster.ts';

export interface Loch { u0: number; u1: number; v0: number; v1: number; tuer: boolean; /** gesprühtes Zeichen, keine Öffnung */ zeichen?: boolean }
export interface WandBild { w: Wand; loecher: Loch[]; flaeche?: Flaeche }

type Feld = ArrayLike<number>;
/** Schrittweise (yield = darf unterbrochen werden): alle Wände einer Kachel, die wollen() durchlässt. Gleiche Rechnung wie waendeAus in
 *  hausdetail/raster.ts, aber für die ganze Stadt statt nur um den Brauweg. */
export function* waendeSammeln(g: THREE.BufferGeometry, wollen: (x: number, y: number) => boolean): Generator<void, Wand[]> {
  const ix = g.index!.array as Feld, P = g.attributes.position.array as Feld, N = g.attributes.normal.array as Feld, F = g.attributes.fass.array as Feld, S = g.attributes.stil.array as Feld, A = g.attributes.art.array as Feld;
  const waende: Wand[] = [], nach = new Map<string, Wand>();
  for (let d = 0; d < ix.length; d += 3) {
    if (d % 192 === 0) yield;
    const a = ix[d], b = ix[d + 1], c = ix[d + 2]; if (A[a] > 15.5) continue;
    const ax = P[a * 3], ay = -P[a * 3 + 2], az = P[a * 3 + 1];
    let nx = N[a * 3], ny = -N[a * 3 + 2]; const nl = Math.hypot(nx, ny); if (nl < 0.5) continue; nx /= nl; ny /= nl;
    let ux = -ny, uy = nx, v = b; if (Math.abs(F[c * 3] - F[a * 3]) > Math.abs(F[b * 3] - F[a * 3])) v = c;
    const du = F[v * 3] - F[a * 3]; if (Math.abs(du) < 1e-3) continue;
    if (((P[v * 3] - ax) * ux + (-P[v * 3 + 2] - ay) * uy) * du < 0) { ux = -ux; uy = -uy; }
    const x0 = ax - ux * F[a * 3], y0 = ay - uy * F[a * 3], z0 = az - F[a * 3 + 1], code = F[a * 3 + 2], L = code % 5000;
    if (L < 1.4) continue;
    const k = `${Math.round(x0 * 20)},${Math.round(y0 * 20)},${Math.round(z0 * 10)},${Math.round(ux * 50)},${Math.round(uy * 50)},${Math.round(code * 100)},${S[a * 4 + 3]},${A[a]}`;
    let w = nach.get(k);
    if (!w) {
      let will = false; for (let u = Math.min(1, L / 2); u < L && !will; u += 3) will = wollen(x0 + ux * u, y0 + uy * u);
      const traufH = Math.floor(code / 10000), art = Math.floor(A[a] + 0.5), s = S[a * 4 + 3] / 255, r = S[a * 4], gr = S[a * 4 + 1], bl = S[a * 4 + 2], epo = (r & 1) + 2 * (gr & 1);
      const fw = art % 2 === 1, neben = (art >> 2) % 2 === 1, ziegel = bl / 255 < 0.02, foto = !fw && !neben && s <= 0.998 && !ziegel && epo === 1, rasterF = s > 0.998 && !fw && !neben;
      const block = (traufH > 13.5 || epo > 1.5) && !foto && !fw && !neben && !ziegel && s <= 0.998;
      w = { x0, y0, z0, ux, uy, nx, ny, L, hoch: will ? 0 : -1, traufH, giebel: code % 10000 > 4999, s, farbe: [r / 255, gr / 255, bl / 255], fw, laden: (art >> 1) % 2 === 1, neben, ziegel, foto, rasterF, amt: rasterF && epo === 1, block, modern: block && epo === 3, tueren: [], uv: [] };
      nach.set(k, w); if (will) waende.push(w);
    }
    if (w.hoch < 0) continue;
    for (const q of [a, b, c]) { w.uv.push(F[q * 3], F[q * 3 + 1]); w.hoch = Math.max(w.hoch, F[q * 3 + 1]); }
  }
  return waende.filter((w) => w.hoch > 1.6);
}

const fr = (x: number) => x - Math.floor(x), tmp = new Set<number>();
/** echte Türen (Kollisionskanten mit Haus) eintragen, dann alle Öffnungen der Wand */
export function wandBild(w: Wand, welt: Grundrisse): WandBild {
  const x1 = w.x0 + w.ux * w.L, y1 = w.y0 + w.uy * w.L, k = welt.kanten, loecher: Loch[] = [];
  for (const e of welt.kantenIm(Math.min(w.x0, x1) - 0.4, Math.min(w.y0, y1) - 0.4, Math.max(w.x0, x1) + 0.4, Math.max(w.y0, y1) + 0.4, tmp)) {
    if (welt.tuerHaus[e] < 0) continue;
    const mx = (k[e * 4] + k[e * 4 + 2]) / 2 - w.x0, my = (k[e * 4 + 1] + k[e * 4 + 3]) / 2 - w.y0, u = mx * w.ux + my * w.uy, hb = Math.hypot(k[e * 4 + 2] - k[e * 4], k[e * 4 + 3] - k[e * 4 + 1]) / 2;
    if (Math.abs(mx * w.nx + my * w.ny) > 0.35 || u < 0 || u > w.L || hb > 3) continue;
    if (!w.tueren.some((t) => Math.abs(t.u - u) < 0.2)) w.tueren.push({ haus: welt.tuerHaus[e], u, hb, h: 2.2 });
    loecher.push({ u0: u - hb - 0.35, u1: u + hb + 0.35, v0: -1, v1: 2.75, tuer: true });
  }
  for (const o of oeffnungen(w)) loecher.push(o.art === 'tuerBild' ? { u0: o.u - o.b / 2 - 0.3, u1: o.u + o.b / 2 + 0.3, v0: -1, v1: o.h + 0.4, tuer: true } : { u0: o.u - o.b / 2 - 0.1, u1: o.u + o.b / 2 + 0.1, v0: o.v - 0.1, v1: o.v + o.h + 0.12, tuer: false });
  if (w.fw && w.L > 2.2) { // Fachwerk: Fenster zwischen den Ständern im 1,25-m-Raster (stadt.ts, fwFen)
    const n = Math.floor(w.L / 9 + 0.5), l = w.L > 14 ? w.L / n : w.L, g = geschossHoehe(w, abschnitte(w)[0].s), per = fr(w.s * 23.7) < 0.45 ? 3 : 2, rand = l > 5.5 ? 1.35 : 0.6;
    for (let i = -1; i < w.L / 1.25 + 1; i++) { const m = (i + 0.575 - w.s) * 1.25, mu = m % l, q = (((i + Math.floor(fr(w.s * 31.1) * per)) % per) + per) % per; if (m < 0 || m > w.L || mu < rand || mu > l - rand || !(per < 2.5 ? q < 0.5 : q > 0.5)) continue; for (let v = g; v < w.hoch; v += g) loecher.push({ u0: m - 0.6, u1: m + 0.6, v0: v + 0.8, v1: v + 2.45, tuer: false }); }
    if (w.laden) loecher.push({ u0: 0.4, u1: w.L - 0.4, v0: 0.3, v1: 2.8, tuer: false });
  }
  return { w, loecher };
}

const zx = new Map<number, number>(), zy = new Map<number, number>(), kx = new Set<number>(), ky = new Set<number>();
/** Steht (x, y) in einem Haus, das über z hinausragt? welt.dachBei zählt nur nach Osten; einzelne Grundrisse sind nicht geschlossen und
 *  gelten dort noch 160 m westlich als Haus. Hier müssen Ost- und Nordstrahl dasselbe Haus treffen. */
export function imHaus(welt: Grundrisse, x: number, y: number, z: number): boolean {
  const k = welt.kanten; zx.clear(); zy.clear();
  for (const e of welt.kantenIm(x, y - 0.01, x + 90, y + 0.01, kx)) { const g = welt.kanteGeb[e]; if (g >= welt.gebaeude || welt.oben[e] < z) continue; const x1 = k[e * 4], y1 = k[e * 4 + 1], x2 = k[e * 4 + 2], y2 = k[e * 4 + 3]; if (y1 > y !== y2 > y && x1 + ((y - y1) / (y2 - y1)) * (x2 - x1) > x) zx.set(g, (zx.get(g) ?? 0) + 1); }
  let offen = false; for (const c of zx.values()) if (c % 2) offen = true; if (!offen) return false;
  for (const e of welt.kantenIm(x - 0.01, y, x + 0.01, y + 90, ky)) { const g = welt.kanteGeb[e]; if (g >= welt.gebaeude || welt.oben[e] < z) continue; const x1 = k[e * 4], y1 = k[e * 4 + 1], x2 = k[e * 4 + 2], y2 = k[e * 4 + 3]; if (x1 > x !== x2 > x && y1 + ((x - x1) / (x2 - x1)) * (y2 - y1) > y) zy.set(g, (zy.get(g) ?? 0) + 1); }
  for (const [g, c] of zx) if (c % 2 && (zy.get(g) ?? 0) % 2) return true;
  return false;
}
