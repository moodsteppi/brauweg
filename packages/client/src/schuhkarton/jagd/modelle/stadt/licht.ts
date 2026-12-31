/**
 * Das Licht von Tropfstadt, einmal beim Bauen ausgerechnet: Unter der Wanne steht alles still, was leuchtet und was Schatten wirft. So kosten fünfzig Laternen im
 * Bild nicht mehr als eine, auch am Handy.
 *
 * Ein Raumgitter hält je Zelle, wie viel Lampenlicht dort ankommt (rgb) und wie viel Tageslicht (a): durch die fehlende Fliese vom Badezimmer her und durch die Fuge unter dem
 * Wannenrand. Darum ist es am Rand hell und unter dem Bauch dämmrig. Der Stoff (stoff.ts) liest es eine Handbreit vor der Fläche ab: Hell ist, was zur Lampe schaut, und
 * dunkel, was hinter der Ecke liegt. Gespeichert ist die Wurzel, sonst reichten 8 Bit im Dunkeln nicht.
 */
import { Data3DTexture, LinearFilter, RGBAFormat, type Texture } from 'three';

import { unterkante } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAUCH, enge, STADTEINGANG, STADTKOERPER, STADTRAND, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Flaeche, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

/** `kraft`: so hell ist es einen Meter daneben. `wirft`: Dahinter ist Schatten; das lohnt nur bei großen. */
export interface Lampe extends Punkt3 { farbe: readonly [number, number, number]; kraft: number; weite: number; wirft?: boolean }
const ZELLE = 0.25;
export const LICHTAB = [STADTRAND.x0 - ZELLE, -ZELLE, STADTRAND.z0 - ZELLE] as const;
const ZAHL = [58, 22, 27] as const;
export const LICHTMASS = ZAHL.map((n) => n * ZELLE) as [number, number, number];
/** Heller geht nicht hinein. */
export const LICHTSPITZE = 3;

/** Was Schatten wirft: alles Größere. Der Stein und das Wasserwerk leuchten selbst, also nicht, was um sie herum ist; und der Rand darüber liegt über allem. */
const SCHATTIG: readonly Flaeche[] = STADTKOERPER.filter((f) => !/^(grund|pflaster|steg|steinmaschine|wannenrand|fliesen|wasserwerk)/.test(f.id) && Math.max(f.b, f.t) > 0.5 && f.dicke > 0.11);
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
  // Unter dem Bauch wird an allem gespart, auch am Licht.
  const daemmer = Float32Array.from({ length: nx * nz }, (_, n) => { const p = ort(n % nx, 0, Math.floor(n / nx)); return 1 - 0.5 * enge(p.x, p.z); });
  const loch: Punkt3 = { x: 0, y: TORHOEHE + STADTEINGANG.h * 0.6, z: 0.06 };
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = ort(i, j, k), n = zelle(i, j, k);
      steckt[n] = SCHATTIG.findIndex((f) => p.y < f.y && p.y > unterkante(f) && Math.abs(p.x - f.x) < f.b / 2 && Math.abs(p.z - f.z) < f.t / 2);
      // Unter dem Rand: am hellsten oben in der Lücke, unter dem Bauch nach einem Meter fast nichts mehr.
      const darunter = Math.min(p.x - BAUCH.x0, BAUCH.x1 - p.x, p.z - BAUCH.z0, BAUCH.z1 - p.z), rand = darunter < 0 ? 0.2 + 0.42 * Math.max(0, Math.min(1, (p.y - 1) / 3.4)) : 0.2 * Math.exp(-darunter / 0.5);
      const weit = Math.hypot(p.x - loch.x, p.y - loch.y, p.z - loch.z), tuer = p.z > 0 ? 0.8 / (1 + weit * weit * 0.6) : 0.9;
      roh[n * 4 + 3] = rand + (tuer > 0.03 && p.z > 0 && verdeckt(p, loch, steckt[n]!) ? tuer * 0.15 : tuer);
    }
    yield;
  }
  for (const [nr, l] of lampen.entries()) {
    const von = (a: number, e: number): number => Math.max(0, Math.floor((a - l.weite - LICHTAB[e]!) / ZELLE)), bis = (a: number, e: number): number => Math.min(ZAHL[e]! - 1, Math.ceil((a + l.weite - LICHTAB[e]!) / ZELLE));
    for (let k = von(l.z, 2); k <= bis(l.z, 2); k++) for (let j = von(l.y, 1); j <= bis(l.y, 1); j++) for (let i = von(l.x, 0); i <= bis(l.x, 0); i++) {
      const p = ort(i, j, k), d = Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z);
      if (d > l.weite) continue;
      const n = zelle(i, j, k), rand = 1 - (d / l.weite) ** 2, hell = (l.kraft * rand * rand) / (0.4 + d * 0.5 + d * d * 0.3);
      if (hell < 0.01 || (l.wirft && verdeckt(p, l, steckt[n]!))) continue;
      for (let e = 0; e < 3; e++) roh[n * 4 + e]! += l.farbe[e]! * hell * daemmer[i + nx * k]!;
    }
    if (nr % 4 === 3 || l.wirft) yield;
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
