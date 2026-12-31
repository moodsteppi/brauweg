/**
 * BroLegends: Wegsuche für den Bot (Tom, 08.12.2026 — der Dschungel hat jetzt Gassen und Kammern, geradeaus
 * kommt man nicht mehr überall hin).
 *
 * Ein Raster von 0,5 m (die engen Gassen sind nur 2 m breit), gesperrt wo Felsen, Türme oder ein Nexus stehen. Für ein Ziel wird einmal von dort aus
 * geflutet (Breitensuche); jedes Feld kennt dann seinen Abstand zum Ziel. Wer laufen will, geht zum
 * Nachbarfeld mit dem kleinsten Abstand. Die Flutkarten werden je Zielfeld aufgehoben.
 */

import { HALB_X, HALB_Z, HINDERNISSE, NEXUS, TUERME } from './karte';

/** Felder je Meter. */
const F = 2;
const HX = HALB_X * F;
const HZ = HALB_Z * F;
const B = HX * 2 + 1;
const H = HZ * 2 + 1;
/** So viel Platz braucht ein Pinguin um seine Mitte (Radius 0,8 und etwas Luft). */
const LUFT = 0.95;

/** Feld zu Feldkoordinaten (cx, cz in halben Metern). */
const feld = (cx: number, cz: number): number => (cz + HZ) * B + (cx + HX);
const feldX = (f: number): number => ((f % B) - HX) / F;
const feldZ = (f: number): number => ((f - (f % B)) / B - HZ) / F;

let gesperrt: Uint8Array | null = null;
function sperren(): Uint8Array {
  if (gesperrt) return gesperrt;
  const g = new Uint8Array(B * H);
  const kreise = [...HINDERNISSE, ...TUERME.map((t) => ({ x: t.x, z: t.z, r: 1.6 })), ...NEXUS.map((n) => ({ x: n.x, z: n.z, r: 2.8 }))];
  // Je Kreis nur die Felder in seinem Kasten: Mit dem Außendschungel sind es rund 200 Kreise auf 39 000 Feldern.
  for (const k of kreise) {
    const r = k.r + LUFT;
    const z0 = Math.max(-HZ, Math.ceil((k.z - r) * F));
    const z1 = Math.min(HZ, Math.floor((k.z + r) * F));
    const x0 = Math.max(-HX, Math.ceil((k.x - r) * F));
    const x1 = Math.min(HX, Math.floor((k.x + r) * F));
    for (let cz = z0; cz <= z1; cz += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        if (Math.hypot(cx / F - k.x, cz / F - k.z) < r) g[feld(cx, cz)] = 1;
      }
    }
  }
  gesperrt = g;
  return g;
}

const FERN = 30000;
const karten = new Map<number, Int16Array>();

/** Abstand jedes Felds zum Ziel, in Zwanzigstelmetern (diagonal 14, gerade 10 je halbem Meter). */
function flute(ziel: number): Int16Array {
  const alt = karten.get(ziel);
  if (alt) return alt;
  const g = sperren();
  const d = new Int16Array(B * H).fill(FERN);
  d[ziel] = 0;
  // Dijkstra mit Eimern wäre genauer; für 39 000 Felder reicht eine Schlange, die Felder bei Bedarf neu besucht.
  const schlange = [ziel];
  for (let i = 0; i < schlange.length; i += 1) {
    const f = schlange[i]!;
    const fx = f % B;
    const fz = (f - fx) / B;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dz === 0) continue;
        const nx = fx + dx;
        const nz = fz + dz;
        if (nx < 0 || nz < 0 || nx >= B || nz >= H) continue;
        const n = nz * B + nx;
        if (g[n]) continue;
        // Nicht diagonal zwischen zwei Felsen hindurch.
        if (dx !== 0 && dz !== 0 && (g[fz * B + nx] || g[nz * B + fx])) continue;
        const neu = d[f]! + (dx !== 0 && dz !== 0 ? 14 : 10);
        if (neu < d[n]!) {
          d[n] = neu;
          schlange.push(n);
        }
      }
    }
  }
  if (karten.size > 96) karten.clear();
  karten.set(ziel, d);
  return d;
}

/** So weit sucht `freiBei` (Felder): Aus der hintersten Ecke eines Massivs neben den Basen sind es 18 m bis zum freien Boden. */
const SUCHE = 40;

/** Das nächste freie Feld zu einem Punkt (der Punkt selbst kann in einem Felsen oder Turm liegen). */
function freiBei(x: number, z: number): number {
  const g = sperren();
  const cx = Math.max(-HX, Math.min(HX, Math.round(x * F)));
  const cz = Math.max(-HZ, Math.min(HZ, Math.round(z * F)));
  for (let r = 0; r <= SUCHE; r += 1) {
    let best = -1;
    let bestD = Infinity;
    for (let dz = -r; dz <= r; dz += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (Math.abs(nx) > HX || Math.abs(nz) > HZ || g[feld(nx, nz)]) continue;
        const d = Math.hypot(nx / F - x, nz / F - z);
        if (d < bestD) {
          bestD = d;
          best = feld(nx, nz);
        }
      }
    }
    if (best >= 0) return best;
  }
  return feld(cx, cz);
}

/** Ist die gerade Strecke frei von Felsen? (Türme und Nexus zählen nicht: Um die schiebt `loese` herum.) */
const BAUTEN = [...TUERME.map((t) => ({ x: t.x, z: t.z, r: 1.6 })), ...NEXUS.map((n) => ({ x: n.x, z: n.z, r: 2.8 }))];

/** Wie `freieBahn`, aber auch Türme und Nexus versperren den Weg — für den Mausklick, der genau dahinter zielt. */
export function freieBahn(ax: number, az: number, bx: number, bz: number, luft = 0.85, mitBauten = false): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  for (const h of mitBauten ? [...HINDERNISSE, ...BAUTEN] : HINDERNISSE) {
    const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((h.x - ax) * dx + (h.z - az) * dz) / l2));
    const px = ax + dx * t - h.x;
    const pz = az + dz * t - h.z;
    const r = h.r + luft;
    if (px * px + pz * pz < r * r) return false;
  }
  return true;
}

/** Wohin als Nächstes, um von (x, z) nach (zx, zz) zu kommen: das Ziel selbst, wenn der Weg frei ist, sonst ein Feld auf dem Weg. */
export function naechsterSchritt(x: number, z: number, zx: number, zz: number, mitBauten = false): { x: number; z: number } {
  if (freieBahn(x, z, zx, zz, 0.85, mitBauten)) return { x: zx, z: zz };
  const d = flute(freiBei(zx, zz));
  let f = freiBei(x, z);
  // Ein paar Felder vorausschauen: Das glättet den Zickzack des Rasters.
  const start = f;
  let ziel = f;
  for (let schritt = 0; schritt < 6; schritt += 1) {
    const fx = f % B;
    const fz = (f - fx) / B;
    let best = f;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = fx + dx;
        const nz = fz + dz;
        if (nx < 0 || nz < 0 || nx >= B || nz >= H) continue;
        const n = nz * B + nx;
        if (d[n]! < d[best]!) best = n;
      }
    }
    if (best === f) break;
    f = best;
    // Nur so weit voraus, wie die Bahn dorthin frei ist.
    if (schritt > 0 && !freieBahn(x, z, feldX(f), feldZ(f), 0.85, mitBauten)) break;
    ziel = f;
  }
  if (ziel === start) ziel = f;
  return { x: feldX(ziel), z: feldZ(ziel) };
}

/** Weglänge in Metern, `Infinity` wenn es keinen Weg gibt — für Tests und für den Bot, der Umwege scheut. */
export function wegLaenge(x: number, z: number, zx: number, zz: number): number {
  const d = flute(freiBei(zx, zz))[freiBei(x, z)]!;
  return d >= FERN ? Infinity : d / 10 / F;
}

/** Kann ein Pinguin hier stehen? Gefragt wird das Feld des Rasters (0,5 m), in dem der Punkt liegt. */
export function begehbar(x: number, z: number): boolean {
  if (Math.abs(x) > HALB_X || Math.abs(z) > HALB_Z) return false;
  return !sperren()[feld(Math.round(x * F), Math.round(z * F))];
}

/** Der Punkt selbst, wenn man dort stehen kann — sonst die nächste freie Stelle (Klick in einen Felsen oder Turm). */
export function freierPunkt(x: number, z: number): { x: number; z: number } {
  const g = sperren();
  const cx = Math.max(-HX, Math.min(HX, Math.round(x * F)));
  const cz = Math.max(-HZ, Math.min(HZ, Math.round(z * F)));
  if (!g[feld(cx, cz)] && Math.abs(x) <= HALB_X && Math.abs(z) <= HALB_Z) return { x, z };
  const f = freiBei(x, z);
  return { x: feldX(f), z: feldZ(f) };
}
