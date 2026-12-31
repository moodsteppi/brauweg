/** Wege im Film: weich durch Stützpunkte, für die Kamera (sabotagefilm.ts) und für alles, was sich in den Fluchtfilmen bewegt (modelle/flucht/ablauf.ts). Nur Rechnen. */
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

export type Stelle = readonly [number, number, number];
/** Eine Stellung der Kamera: wann, wo sie steht, wohin sie schaut und wie weit sie offen ist (Grad). */
export interface Stuetze { t: number; ort: Stelle; ziel: Stelle | ((t: number) => Stelle); offen: number }

/** Kubisch durch die Stützpunkte; die Steigung ist so begrenzt, dass sie zwischen zweien nie über deren Werte hinausschießt (Fritsch und Carlson). */
export function weich(zeit: readonly number[], wert: readonly number[], t: number): number {
  const n = zeit.length - 1;
  if (t <= zeit[0]!) return wert[0]!;
  if (t >= zeit[n]!) return wert[n]!;
  const i = zeit.findIndex((z) => z > t) - 1, steil = (j: number): number => (wert[j + 1]! - wert[j]!) / (zeit[j + 1]! - zeit[j]!);
  const m = (j: number): number => { if (j === 0 || j === n) return 0; const a = steil(j - 1), b = steil(j); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const h = zeit[i + 1]! - zeit[i]!, u = (t - zeit[i]!) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * wert[i]! + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * wert[i + 1]! + (u3 - u2) * h * m(i + 1);
}

/** Ein Punkt auf dem Weg: wann (s) und wo. */
export type Wegpunkt = readonly [t: number, x: number, y: number, z: number];
/** Wo auf dem Weg man dann ist. Davor und danach steht man an seinem Ende. */
export function aufWeg(weg: readonly Wegpunkt[], t: number): Punkt3 {
  const zeit = weg.map((p) => p[0]), an = (i: 1 | 2 | 3): number => weich(zeit, weg.map((p) => p[i]), t);
  return { x: an(1), y: an(2), z: an(3) };
}
/** Wohin man dort schaut, wenn man nach vorn schaut; 0 = +z. */
export function richtung(weg: readonly Wegpunkt[], t: number): number {
  const e = 0.06, erste = weg[0]![0], letzte = weg.at(-1)![0], m = Math.min(letzte - e, Math.max(erste + e, t)), a = aufWeg(weg, m - e), b = aufWeg(weg, m + e);
  return Math.atan2(b.x - a.x, b.z - a.z);
}
/** So schnell ist man dort (m/s). */
export function tempo(weg: readonly Wegpunkt[], t: number): number {
  const e = 0.05, a = aufWeg(weg, t - e), b = aufWeg(weg, t + e);
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / (2 * e);
}
