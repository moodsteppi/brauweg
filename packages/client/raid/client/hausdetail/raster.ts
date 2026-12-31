// Fensterraster der Fassaden auf der CPU – dieselbe Rechnung wie im Fassaden-Shader (stadt.ts, fassadenMaterial). Alles, was als echte
// Geometrie an die Wand kommt (Fensterbänke, Läden, Türen, Fallrohre), holt seine Lage hier, sonst sitzt es neben dem gemalten Fenster.
// Wer im Shader am Raster dreht, muss es hier nachziehen.
import { imDetail } from './gebiet.ts';

const fr = (x: number) => x - Math.floor(x);
/** h21 des Fassaden-Shaders */
export function h21(x: number, y: number) {
  let a = fr(x * 0.1031), b = fr(y * 0.103);
  const d = a * (b + 33.33) + b * (a + 33.33); a += d; b += d;
  return fr((a + b) * a);
}

export interface Haustuer { haus: number; u: number; hb: number; h: number }
export interface Wand {
  /** Wandpunkt u = 0, v = 0 in Datenkoordinaten, z0 = Welthöhe */
  x0: number; y0: number; z0: number;
  /** Richtung von u und Normale nach außen (Datenkoordinaten, Länge 1) */
  ux: number; uy: number; nx: number; ny: number;
  L: number; hoch: number; traufH: number; giebel: boolean;
  /** Stil-Samen 0..1 und Hausfarbe 0..1 (sRGB-Werte wie im Shader als linear benutzt) */
  s: number; farbe: [number, number, number];
  fw: boolean; laden: boolean; neben: boolean; ziegel: boolean; foto: boolean; rasterF: boolean; amt: boolean; block: boolean; modern: boolean;
  /** begehbare Haustüren (echte Öffnung in der Wand) */
  tueren: Haustuer[];
  /** Dreiecke der Wand in (u, v), je sechs Zahlen */
  uv: number[];
}
export interface Oeffnung {
  /** tuerBild = aufgemalte Haustür eines nicht begehbaren Hauses */
  art: 'fenster' | 'schaufenster' | 'tuerBild';
  /** Mitte längs der ganzen Wand, Unterkante über dem Wandfuß, Breite, Höhe (m) */
  u: number; v: number; b: number; h: number;
  stock: number; spalte: number;
  /** Stil-Samen des Hausabschnitts (lange Wände wechseln alle ~9 m), Fenstertyp 0..1, aufgeklappte Fensterläden, Rahmenfarbe */
  s: number; ft: number; laeden: boolean; rahmen: [number, number, number];
}

type Felder = Record<string, ArrayLike<number>>;

/** Alle Wände normaler Häuser einer Kachel, die im Gebiet liegen. dreieckWand[d] = Nummer der Wand des Dreiecks d oder -1 */
export function waendeAus(f: Felder): { waende: Wand[]; dreieckWand: Int32Array } {
  const ix = f.widx, P = f.wpos, N = f.wnor, F = f.wfass, S = f.wstil, A = f.wart, zahl = ix.length / 3;
  const dreieckWand = new Int32Array(zahl).fill(-1), waende: Wand[] = [], nach = new Map<string, number>();
  for (let d = 0; d < zahl; d++) {
    const a = ix[d * 3], b = ix[d * 3 + 1], c = ix[d * 3 + 2];
    if (A[a] > 15.5) continue; // Wahrzeichen haben ihren eigenen Stil
    const ax = P[a * 3], ay = -P[a * 3 + 2], az = P[a * 3 + 1];
    if (!imDetail(ax, ay, 200)) continue; // grob vorab, genau unten an der Wandmitte
    // Außennormale der Wand; u läuft in der Wandebene waagerecht, Vorzeichen aus zwei Ecken mit verschiedenem u
    let nx = N[a * 3], ny = -N[a * 3 + 2]; const nl = Math.hypot(nx, ny); if (nl < 0.5) continue; nx /= nl; ny /= nl;
    let ux = -ny, uy = nx;
    let v = b; if (Math.abs(F[c * 3] - F[a * 3]) > Math.abs(F[b * 3] - F[a * 3])) v = c;
    const du = F[v * 3] - F[a * 3]; if (Math.abs(du) < 1e-3) continue;
    if (((P[v * 3] - ax) * ux + (-P[v * 3 + 2] - ay) * uy) * du < 0) { ux = -ux; uy = -uy; }
    const x0 = ax - ux * F[a * 3], y0 = ay - uy * F[a * 3], z0 = az - F[a * 3 + 1], code = F[a * 3 + 2];
    // Die Mitte entscheidet für die ganze Wand: je Dreieck wäre eine Wand auf dem Rand schräg in glatt und aufgewertet geteilt
    const halb = (code % 5000) / 2; if (!imDetail(x0 + ux * halb, y0 + uy * halb)) continue;
    const k = `${Math.round(x0 * 20)},${Math.round(y0 * 20)},${Math.round(z0 * 10)},${Math.round(ux * 50)},${Math.round(uy * 50)},${Math.round(code * 100)},${S[a * 4 + 3]},${A[a]}`;
    let w = nach.get(k);
    if (w === undefined) {
      const L = code % 5000, traufH = Math.floor(code / 10000), art = Math.floor(A[a] + 0.5), s = S[a * 4 + 3] / 255;
      const r = S[a * 4], g = S[a * 4 + 1], bl = S[a * 4 + 2], epo = (r & 1) + 2 * (g & 1);
      const fw = art % 2 === 1, neben = (art >> 2) % 2 === 1, ziegel = bl / 255 < 0.02;
      const foto = !fw && !neben && s <= 0.998 && !ziegel && epo === 1, rasterF = s > 0.998 && !fw && !neben;
      const block = (traufH > 13.5 || epo > 1.5) && !foto && !fw && !neben && !ziegel && s <= 0.998;
      w = waende.length; nach.set(k, w);
      waende.push({ x0, y0, z0, ux, uy, nx, ny, L, hoch: 0, traufH, giebel: code % 10000 > 4999, s, farbe: [r / 255, g / 255, bl / 255],
        fw, laden: (art >> 1) % 2 === 1, neben, ziegel, foto, rasterF, amt: rasterF && epo === 1, block, modern: block && epo === 3, tueren: [], uv: [] });
    }
    dreieckWand[d] = w;
    const W = waende[w];
    for (const q of [a, b, c]) { W.uv.push(F[q * 3], F[q * 3 + 1]); W.hoch = Math.max(W.hoch, F[q * 3 + 1]); }
  }
  return { waende, dreieckWand };
}

/** Liegt (u, v) auf der gebauten Wand? (Giebelschrägen, Türöffnungen) */
export function aufWand(w: Wand, u: number, v: number): boolean {
  const t = w.uv;
  for (let i = 0; i < t.length; i += 6) {
    const d1 = (u - t[i + 2]) * (t[i + 1] - t[i + 3]) - (t[i] - t[i + 2]) * (v - t[i + 3]);
    const d2 = (u - t[i + 4]) * (t[i + 3] - t[i + 5]) - (t[i + 2] - t[i + 4]) * (v - t[i + 5]);
    const d3 = (u - t[i]) * (t[i + 5] - t[i + 1]) - (t[i + 4] - t[i]) * (v - t[i + 1]);
    if (!((d1 < -1e-6 || d2 < -1e-6 || d3 < -1e-6) && (d1 > 1e-6 || d2 > 1e-6 || d3 > 1e-6))) return true;
  }
  return false;
}
/** Wandkoordinaten in Datenkoordinaten; aus = Abstand vor der Wand */
export const wandPunkt = (w: Wand, u: number, v: number, aus = 0): [number, number, number] => [w.x0 + w.ux * u + w.nx * aus, w.y0 + w.uy * u + w.ny * aus, w.z0 + v];

/** Hausabschnitte einer Wand: lange Putzwände wechseln alle ~9 m Farbe und Fenster */
export function abschnitte(w: Wand): { u0: number; L: number; s: number; nr: number }[] {
  const epo = (Math.round(w.farbe[0] * 255) & 1) + 2 * (Math.round(w.farbe[1] * 255) & 1);
  if (w.fw || w.neben || w.L <= 14 || w.traufH > 13.5 || w.s > 0.998 || w.ziegel || epo > 0.5) return [{ u0: 0, L: w.L, s: w.s, nr: 0 }];
  const n = Math.floor(w.L / 9 + 0.5), l = w.L / n;
  return Array.from({ length: n }, (_, i) => ({ u0: i * l, L: l, nr: i, s: i ? Math.min(254, Math.floor(fr(w.s + i * 0.6180339) * 255 + 0.5)) / 255 : w.s }));
}
export function geschossHoehe(w: Wand, s: number) {
  let g = 3 + s * 0.5;
  if (w.rasterF) g = 3.4;
  if (w.amt && w.traufH > 2.5) g = w.traufH / Math.max(1, Math.floor(w.traufH / 3.6 + 0.35));
  if (w.block && w.traufH > 2.5) g = w.traufH / Math.max(1, Math.floor(w.traufH / 2.85 + 0.35));
  return g;
}

/** Fenster, Schaufenster und aufgemalte Türen einer Wand. Fachwerk und Rasterfassaden (Obergeschosse) sind bewusst nicht dabei:
 *  die haben ein eigenes Raster und kommen im Gebiet kaum vor */
export function oeffnungen(w: Wand): Oeffnung[] {
  const aus: Oeffnung[] = [];
  if (w.neben || w.L <= 2.2 || w.fw || w.rasterF) return aus;
  const fotoArt = w.foto ? Math.round(w.farbe[2] * 255) % 4 : -1;
  for (const { u0, L, s } of abschnitte(w)) {
    if (L <= 2.2) continue;
    const geschoss = geschossHoehe(w, s), abstand = 2.5 + fr(s * 7.3) * 1.2;
    const ft = w.foto ? (fotoArt > 1.5 ? 0.6 : fr(s * 13.7) * 0.55) : fr(s * 13.7);
    const zahl = Math.max(1, Math.floor((L - 1.4) / abstand)), off = (L - zahl * abstand) / 2;
    const bodentief = w.modern && fr(s * 61.3) < 0.4;
    const laeden = !w.ziegel && !w.block && (w.foto ? fotoArt === 1 : fr(s * 43.1) < 0.33);
    const rt = fr(s * 23.7);
    const rahmen: [number, number, number] = w.modern ? (rt < 0.7 ? [0.17, 0.18, 0.19] : rt < 0.9 ? [0.9, 0.9, 0.88] : [0.42, 0.3, 0.2])
      : w.block ? (rt < 0.55 ? [0.6, 0.61, 0.62] : rt < 0.8 ? [0.92, 0.92, 0.9] : [0.28, 0.2, 0.13])
      : rt < 0.82 ? [0.92, 0.92, 0.9] : rt < 0.91 ? [0.1, 0.27, 0.17] : [0.3, 0.19, 0.12];
    for (let stock = 0; stock * geschoss < w.hoch; stock++) for (let i = 0; i < zahl; i++) {
      const unten = stock === 0, u = u0 + off + (i + 0.5) * abstand;
      const mitte = Math.abs(i - Math.floor(zahl / 2)) < 0.5 && s > 0.25;
      if (unten && w.tueren.some((t) => Math.abs(u - t.u) < t.hb + 0.9)) continue; // echte Haustür: im Shader dieselbe Regel (dLoch)
      if (unten && !w.laden && mitte && !w.tueren.length) {
        aus.push({ art: 'tuerBild', u, v: 0, b: fr(s * 47.3) < 0.5 ? 1.2 : 1.5, h: 2.25, stock, spalte: i, s, ft, laeden: false, rahmen });
        continue;
      }
      let b = 1.05 + fr(s * 3.1) * 0.35, h = 1.45 + fr(s * 5.7) * 0.25, sohle = 0.95;
      if (ft >= 0.35 && ft < 0.55) b *= 1.18;
      if (ft >= 0.55 && ft < 0.8) { h *= 1.14; b *= 0.92; }
      if (w.block) { b = 1.45 + fr(s * 3.1) * 0.5; h = 1.38; sohle = 0.9; }
      if (w.modern) { b = Math.min(abstand - 0.5, abstand * (0.6 + 0.22 * fr(s * 3.1))); sohle = bodentief ? 0.08 : 0.6; h = geschoss - sohle - 0.42; }
      const schau = unten && w.laden;
      if (schau) { b = abstand * 0.84; h = 2.5; sohle = 0.3; }
      if (!w.block && !w.giebel && w.traufH > 2.5 && stock > 0) { const platz = w.traufH - 0.42 - stock * geschoss - sohle; if (platz < 0.62) continue; h = Math.min(h, platz); }
      if (w.block && w.traufH > 2.5 && stock * geschoss + sohle + h + 0.1 > w.traufH + 0.5) continue;
      const v = stock * geschoss + sohle;
      // nur Fenster, deren vier Ecken und Mitte auf der Wand liegen
      if (![[-1, 0], [1, 0], [-1, 1], [1, 1], [0, 0.5]].every(([a, c]) => aufWand(w, u + a * b * 0.5, v + c * h))) continue;
      aus.push({ art: schau ? 'schaufenster' : 'fenster', u, v, b, h, stock, spalte: i, s, ft, rahmen, laeden: laeden && !schau && abstand > b * 1.5 + 0.35 });
    }
  }
  return aus;
}
