/**
 * Das Licht von Tropfstadt, einmal beim Bauen ausgerechnet: Unter der Wanne steht alles still, was leuchtet und was Schatten wirft. So kosten fünfzig Laternen im
 * Bild nicht mehr als eine, auch am Handy.
 *
 * Ein grobes Raumgitter hält je Zelle, wie viel Lampenlicht dort ankommt (rgb) und wie viel vom Abfluss in der Decke (a). Der Stoff (stoff.ts) liest es einen halben Meter vor der
 * Fläche ab: Darum ist hell, was zur Lampe schaut, und dunkel, was hinter der Ecke liegt. Gespeichert ist die Wurzel, sonst reichten 8 Bit im Dunkeln nicht.
 */
import { Data3DTexture, LinearFilter, RGBAFormat, type Texture } from 'three';

import { unterkante } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ABFLUSS, STADTKOERPER, STADTRAND } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Flaeche, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

/** `kraft`: so hell ist es einen Meter daneben. `wirft`: Dahinter ist Schatten; das lohnt nur bei großen. */
export interface Lampe extends Punkt3 { farbe: readonly [number, number, number]; kraft: number; weite: number; wirft?: boolean }
const ZELLE = 0.5;
export const LICHTAB = [STADTRAND.x0 - 0.5, -0.5, STADTRAND.z0 - 0.5] as const;
const ZAHL = [58, 24, 38] as const;
export const LICHTMASS = ZAHL.map((n) => n * ZELLE) as [number, number, number];
/** Heller geht nicht hinein. */
export const LICHTSPITZE = 3;

/** Was Schatten wirft: alles Größere. */
const SCHATTIG: readonly Flaeche[] = STADTKOERPER.filter((f) => f.id !== 'grund' && !f.id.startsWith('pflaster') && Math.max(f.b, f.t) > 0.7 && f.dicke > 0.11);
/** Liegt etwas zwischen den beiden Stellen? */
function verdeckt(a: Punkt3, b: Punkt3, ausser: number): boolean {
  const d = [b.x - a.x, b.y - a.y, b.z - a.z] as const;
  for (let i = 0; i < SCHATTIG.length; i++) {
    if (i === ausser) continue;
    const f = SCHATTIG[i]!, u = unterkante(f), rund = f.rund ? 0.86 : 1;
    let ab = 0.03, bis = 0.97;
    for (let e = 0; e < 3 && ab < bis; e++) {
      const von = e === 0 ? a.x : e === 1 ? a.y : a.z, lo = e === 0 ? f.x - (f.b / 2) * rund : e === 1 ? u : f.z - (f.t / 2) * rund, hi = e === 0 ? f.x + (f.b / 2) * rund : e === 1 ? f.y : f.z + (f.t / 2) * rund, w = d[e]!;
      if (Math.abs(w) < 1e-6) { if (von < lo || von > hi) bis = -1; continue; }
      const p = (lo - von) / w, q = (hi - von) / w;
      ab = Math.max(ab, Math.min(p, q)); bis = Math.min(bis, Math.max(p, q));
    }
    if (ab < bis) return true;
  }
  return false;
}

export interface Lichtraum { bild: Texture; /** Wie hell es dort ist, für das, was die Grafikkarte nicht selbst nachsieht. */ bei(p: Punkt3): number }
/** Hält nach jeder Schicht an. */
export function* backeLicht(lampen: readonly Lampe[]): Generator<void, Lichtraum> {
  const [nx, ny, nz] = ZAHL, roh = new Float32Array(nx * ny * nz * 4), steckt = new Int16Array(nx * ny * nz).fill(-1), zelle = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const ort = (i: number, j: number, k: number): Punkt3 => ({ x: LICHTAB[0] + (i + 0.5) * ZELLE, y: LICHTAB[1] + (j + 0.5) * ZELLE, z: LICHTAB[2] + (k + 0.5) * ZELLE });
  const oben: Punkt3 = { x: ABFLUSS.x, y: ABFLUSS.y - 0.4, z: ABFLUSS.z };
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = ort(i, j, k), n = zelle(i, j, k);
      steckt[n] = SCHATTIG.findIndex((f) => p.y < f.y && p.y > unterkante(f) && Math.abs(p.x - f.x) < f.b / 2 && Math.abs(p.z - f.z) < f.t / 2);
      const quer = Math.hypot(p.x - oben.x, p.z - oben.z), kegel = 2.1 + (oben.y - p.y) * 0.16, strahl = Math.max(0, 1 - Math.max(0, quer - kegel * 0.72) / (kegel * 0.5)), schein = 0.34 * Math.exp(-((quer / 8.5) ** 2)), himmel = strahl * 1.15 + schein;
      if (himmel > 0.03) roh[n * 4 + 3] = himmel * (verdeckt(p, oben, steckt[n]!) ? 0.18 : 1);
    }
    yield;
  }
  for (const [nr, l] of lampen.entries()) {
    const von = (a: number, e: number): number => Math.max(0, Math.floor((a - l.weite - LICHTAB[e]!) / ZELLE)), bis = (a: number, e: number): number => Math.min(ZAHL[e]! - 1, Math.ceil((a + l.weite - LICHTAB[e]!) / ZELLE));
    for (let k = von(l.z, 2); k <= bis(l.z, 2); k++) for (let j = von(l.y, 1); j <= bis(l.y, 1); j++) for (let i = von(l.x, 0); i <= bis(l.x, 0); i++) {
      const p = ort(i, j, k), d = Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z);
      if (d > l.weite) continue;
      const n = zelle(i, j, k), rand = 1 - (d / l.weite) ** 2, hell = (l.kraft * rand * rand) / (0.35 + d * 0.5 + d * d * 0.15);
      if (hell < 0.01 || (l.wirft && verdeckt(p, l, steckt[n]!))) continue;
      for (let e = 0; e < 3; e++) roh[n * 4 + e]! += l.farbe[e]! * hell;
    }
    if (nr % 8 === 7 || l.wirft) yield;
  }
  // Was mitten in einem Haus liegt, bekommt den Mittelwert von draußen: Sonst zöge es einen dunklen Saum um jede Wand.
  const daten = new Uint8Array(nx * ny * nz * 4);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = zelle(i, j, k);
    for (let e = 0; e < 4; e++) {
      let w = roh[n * 4 + e]!;
      if (steckt[n]! >= 0) {
        let summe = 0, zahl = 0;
        for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]] as const) {
          const x = i + a, y = j + b, z = k + c;
          if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || steckt[zelle(x, y, z)]! >= 0) continue;
          summe += roh[zelle(x, y, z) * 4 + e]!; zahl++;
        }
        if (zahl > 0) w = Math.max(w, summe / zahl);
      }
      daten[n * 4 + e] = Math.round(255 * Math.sqrt(Math.min(1, w / LICHTSPITZE)));
    }
  }
  const bild = new Data3DTexture(daten, nx, ny, nz);
  bild.format = RGBAFormat;
  bild.magFilter = bild.minFilter = LinearFilter;
  bild.unpackAlignment = 1;
  bild.needsUpdate = true;
  return {
    bild,
    bei: (p) => { const c = [p.x, p.y, p.z].map((v, e) => Math.max(0, Math.min(ZAHL[e]! - 1, Math.floor((v - LICHTAB[e]!) / ZELLE)))), n = zelle(c[0]!, c[1]!, c[2]!) * 4; return (daten[n]! + daten[n + 1]! + daten[n + 2]!) / 765; },
  };
}
