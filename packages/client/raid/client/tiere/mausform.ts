// Zombie-Maus (cm): spitze Schnauze, buckliger Rücken, eingefallene Flanken, Keulen, zerfetzte Ohren, Fellzotteln, nackter geknickter Schwanz.
import * as THREE from 'three';
import { FELD, type Feld } from './fell.ts';
import { kurve, mische, Netzbau, stufe, TEIL, wuerfel, type Haut, type V3 } from './koerper.ts';

const bild = (f: Feld, u: number, v: number): [number, number] => [f[0] + u * (f[2] - f[0]), f[1] + v * (f[3] - f[1])];
const RINGE = [[7.7, 1.5, 0.22, 0.2, 0.2], [7.2, 1.62, 0.5, 0.42, 0.38], [6.4, 1.92, 0.78, 0.74, 0.62], [5.3, 2.4, 1.12, 1.12, 0.92], [4.3, 2.7, 1.22, 1.2, 1.12], [3.3, 2.75, 1.0, 1.08, 1.1], [2.2, 2.75, 1.2, 1.28, 1.3], [0.9, 2.95, 1.28, 1.5, 1.2],
  [-0.7, 3.2, 1.22, 1.62, 1.02], [-2.3, 3.2, 1.4, 1.68, 1.15], [-3.8, 2.75, 1.52, 1.55, 1.4], [-5.1, 2.15, 1.15, 1.12, 1.15], [-6.1, 1.75, 0.5, 0.45, 0.5]];
const H: [number, number] = [-0.4, 2.2];

export function zombieMaus(fein: 0 | 1): THREE.BufferGeometry {
  const b = new Netzbau(), z = wuerfel(4711), lage = (p: V3): V3 => [p[0] - H[0], p[1] - H[1], p[2]], k = RINGE.length - 1;
  const hals: V3 = lage([3.2, 2.6, 0]), kopf: Haut = { teil: TEIL.KOPF, w: 1, gelenk: hals };
  const quer = (t: number, w: number, dick = 1): V3 => {
    const q = kurve(RINGE, t), v = kurve(RINGE, Math.min(1, t + 0.01)), a = kurve(RINGE, Math.max(0, t - 0.01)), tx = v[0] - a[0], ty = v[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = ty / l, ny = -tx / l, c = Math.cos(w), s = Math.sin(w);
    let br = q[2], h = c > 0 ? q[3] : q[4];
    // Rippen und eingefallene Flanke, Wirbelsäule als Grat, Keule und Schulter als Wölbung
    if (fein && q[0] > -1.8 && q[0] < 2.4) br *= 1 - 0.1 * stufe(0.2, 0.7, Math.abs(s)) + 0.05 * Math.sin(q[0] * 8.6);
    br *= 1 + 0.24 * Math.exp(-(((q[0] + 3.7) / 1.1) ** 2)) * stufe(0.4, -0.5, c) + 0.14 * Math.exp(-(((q[0] - 2.1) / 0.8) ** 2)) * stufe(0.3, -0.5, c);
    if (c > 0.9 && q[0] < 3) h *= 1.07 + 0.03 * Math.sin(q[0] * 7);
    return [q[0] + nx * c * h * dick, q[1] + ny * c * h * dick, s * br * dick];
  };
  const nu = fein ? 38 : 11, nv = fein ? 16 : 7, um = (j: number, n: number) => (j / n > 0.5 ? 2 - (2 * j) / n : (2 * j) / n), istKopf = (t: number) => t * k < 5;
  b.gitter(nu, nv, true, (i, j) => { const t = i / (nu - 1), w = (j / nv) * Math.PI * 2, [u, v] = bild(FELD.rumpf, t, um(j, nv)); return { p: lage(quer(t, w)), u, v, h: { ...(istKopf(t) ? kopf : { teil: TEIL.LEIB }), hell: 0.55 + 0.45 * stufe(-0.9, 0.3, Math.cos(w)), weich: true } }; });
  for (const t of [0, 1]) { const q = kurve(RINGE, t), [u, v] = bild(FELD.rumpf, t, 0.5), hh: Haut = { ...(t ? { teil: TEIL.LEIB } : kopf), weich: true }, m = b.punkt(lage([q[0] + (t ? -0.1 : 0.16), q[1], 0]), u, v, hh), s = t ? (nu - 1) * nv : 0; for (let j = 0; j < nv; j++) { const x = s + j, y = s + (j + 1) % nv; if (t) b.dreieck(m, x, y); else b.dreieck(m, y, x); } }
  // Ohren: gewölbte Lappen, zerfetzt (links schlimmer)
  for (const sd of [1, -1]) {
    const no = fein ? 9 : 4, m: V3 = [4.15, 3.55, 0.85 * sd];
    b.gitter(2 + (fein ? 1 : 0), no, false, (i, j) => {
      const r = i / (fein ? 2 : 1), w = mische(-0.35, Math.PI + 0.35, j / (no - 1)), riss = r === 1 ? 1 - (((j * 7 + (sd > 0 ? 3 : 0)) % 5) === 0 ? 0.55 : 0) - (sd < 0 && j > no * 0.55 ? 0.35 : 0) : 1, g = 1.35 * r * riss, x = Math.cos(w) * g * 0.8, y = Math.sin(w) * g, [u, v] = bild(FELD.ohr, 0.5 + Math.cos(w) * r * 0.48, 0.5 - Math.sin(w) * r * 0.48);
      return { p: lage([m[0] - 0.25 - y * 0.25 + x * 0.45, m[1] + y * 0.92, m[2] + sd * (y * 0.42 + (1 - r) * -0.12 + x * 0.65 * 0.5)]), u, v, h: { ...kopf, hell: 0.55 + r * 0.45 } };
    });
  }
  const auge = (rho: number, w: number): [number, number] => { const f = FELD.auge; return [(f[0] + f[2]) / 2 + Math.cos(w) * rho * (f[2] - f[0]) * 0.44, (f[1] + f[3]) / 2 + Math.sin(w) * rho * (f[3] - f[1]) * 0.44]; };
  const o: V3 = lage([5.75, 2.72, 0.86]);
  b.kuppel(o, [0.35, 0.35, 1], 0.36, fein ? 3 : 1, fein ? 10 : 5, auge, { ...kopf, stoff: 3 });
  b.kuppel([o[0], o[1], -o[2]], [0.35, 0.35, -1], 0.36, fein ? 3 : 1, fein ? 10 : 5, auge, { ...kopf, teil: TEIL.AUGE_DRIN, stoff: 3 });
  if (fein) { // das andere Auge hängt am Sehnerv aus einer dunklen Höhle
    b.kuppel([o[0], o[1], -o[2]], [0.35, 0.35, -1], 0.38, 1, 8, () => bild(FELD.wachs, 0.5, 0.5), { teil: TEIL.AUGE_RAUS, w: 0, gelenk: hals, hell: 0.35 }, 0.15);
    const nerv: V3[] = [[5.75, 2.7, -0.9], [5.95, 2.45, -1.35], [6.0, 1.95, -1.5], [5.95, 1.5, -1.5]];
    b.roehre(nerv.map(lage), [0.09, 0.07, 0.06, 0.07], 4, () => bild(FELD.wachs, 0.5, 0.5), (t) => ({ teil: TEIL.AUGE_RAUS, w: t, gelenk: hals }));
    for (const s of [1, -1]) b.kuppel(lage([5.95, 1.28, -1.5]), [0.4, 0, -s], 0.34, 3, 9, auge, { teil: TEIL.AUGE_RAUS, w: 1, gelenk: hals, stoff: 3 }, 1);
    for (const s of [0.09, -0.09]) b.roehre([lage([7.45, 1.35, s]), lage([7.6, 1.05, s]), lage([7.5, 0.78, s])], [0.1, 0.09, 0.05], 4, () => bild(FELD.schnabel, 0.5, 0.5), () => ({ ...kopf, stoff: 4 }));
    for (const sd of [1, -1]) for (let i = 0; i < 5; i++) { // Schnurrhaare
      const y = 1.5 + i * 0.09, e: V3 = [6.4 - i * 0.35, 1.2 + i * 0.35, sd * (2.0 - i * 0.12)], a = lage([7.05, y, sd * 0.42]), [u, v] = bild(FELD.kralle, 0.5, 0.5), p0 = b.punkt(a, u, v, kopf), p1 = b.punkt([a[0], a[1] + 0.05, a[2]], u, v, kopf), p2 = b.punkt(lage(e), u, v, kopf); b.dreieck(p0, p1, p2);
    }
    // Fellzotteln: kurze Spitzen nach hinten, an den Flanken und auf dem Rücken
    for (let i = 0; i < 130; i++) {
      const t = 0.24 + z() * 0.7, w = (z() * 2 - 1) * 2.1, a = quer(t, w, 0.97), c = quer(t, w, 1.18 + z() * 0.14), l = 0.4 + z() * 0.5, d = quer(t, w + 0.13, 0.98), h: Haut = istKopf(t) ? kopf : { teil: TEIL.LEIB }, [u, v] = bild(FELD.rumpf, t, Math.min(1, Math.abs(w) / Math.PI));
      b.dreieck(b.punkt(lage(a), u, v, h), b.punkt(lage(d), u, v, h), b.punkt(lage([c[0] - l, c[1] - 0.1, c[2]]), Math.min(FELD.rumpf[2], u + 0.02), v, h));
    }
  }
  // Pfoten: vorn kurz, hinten langer Fuß; Phasen so versetzt, dass sie gehoppelt trippelt
  for (const sd of [1, -1]) for (const vorn of [true, false]) {
    const s = (vorn ? 0 : 0.5) + (sd > 0 ? 0 : 0.18), zz = sd * (vorn ? 0.95 : 1.35), ps: V3[] = vorn ? [[2.5, 2.0, zz * 0.9], [2.25, 1.15, zz], [2.6, 0.32, zz * 1.05], [3.15, 0.14, zz * 1.08]] : [[-3.6, 2.0, zz * 0.85], [-3.0, 1.2, zz * 1.1], [-4.2, 0.4, zz], [-2.6, 0.16, zz * 1.1]], r = vorn ? [0.5, 0.26, 0.2, 0.2] : [0.95, 0.5, 0.24, 0.22];
    b.roehre(ps.map(lage), r, fein ? 7 : 3, (t, a) => (t > 0.5 ? bild(FELD.bein, a, t) : bild(FELD.rumpf, vorn ? 0.48 : 0.82, 0.5 + a * 0.3)), (t) => ({ teil: TEIL.PFOTE, w: Math.max(0, t * 1.5 - 0.35), s, hell: 0.75, weich: true }));
    if (fein) for (let i = -1; i <= 1; i++) { const e = ps[3], a = i * 0.45; b.roehre([lage([e[0] - 0.05, e[1], e[2]]), lage([e[0] + Math.cos(a) * 0.4, 0.14, e[2] + Math.sin(a) * 0.4]), lage([e[0] + Math.cos(a) * 0.68, 0.04, e[2] + Math.sin(a) * 0.68])], [0.1, 0.08, 0.02], 3, (t) => bild(t > 0.7 ? FELD.kralle : FELD.bein, 0.5, 0.5), () => ({ teil: TEIL.PFOTE, w: 1, s, stoff: 4 })); }
  }
  // Schwanz: nackt, geringelt, einmal geknickt
  const nr = fein ? 13 : 5, rute = [[-5.9, 1.75, 0], [-7.6, 1.25, 0.25], [-9.4, 0.75, 0.5], [-10.8, 1.25, 0.2], [-12.4, 1.0, -0.4], [-14.2, 0.5, -0.5], [-15.8, 0.6, 0]];
  b.roehre(Array.from({ length: nr }, (_, i) => lage(kurve(rute, i / (nr - 1)) as V3)), Array.from({ length: nr }, (_, i) => mische(0.36, 0.09, (i / (nr - 1)) ** 0.8)), fein ? 7 : 3, (t, a) => bild(FELD.rute, t, a), (t) => ({ teil: TEIL.RUTE, w: t }));
  return b.fertig(0.01);
}
export const MAUS_HUEFTE = H[1] / 100;
