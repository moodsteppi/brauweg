/** Kleine Bewegungen, die in vielen Spielen vorkommen. `seit` sind Sekunden, seit etwas geschah. */
import type { Punkt2 } from './pfad';
import type { Teil } from './modell';

/** Etwas will angefasst werden: Es wird im Takt ein wenig größer. */
export const pocht = (t: number, weit = 0.12): number => 1 + weit * Math.sin(t * 6.5);
/** Kopfschütteln nach einem Fehler, in Einheiten zur Seite. */
export const nein = (seit: number): number => (seit < 0 || seit > 0.45 ? 0 : Math.sin(seit * 38) * 10 * (1 - seit / 0.45));
/** Springt ins Bild und schwingt kurz über. */
export const plopp = (seit: number, dauer = 0.28): number => { if (seit <= 0) return 0; if (seit >= dauer) return 1; const k = seit / dauer - 1; return 1 + 2.7 * k ** 3 + 1.7 * k ** 2; };

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Eine Kurve mit zwei Griffen, an der Stelle `k`. */
export const bogen = (a: Punkt2, b: Punkt2, c: Punkt2, d: Punkt2, k: number): Punkt2 => {
  const p = (i: 0 | 1): number => { const ab = mix(a[i], b[i], k), bc = mix(b[i], c[i], k), cd = mix(c[i], d[i], k); return mix(mix(ab, bc, k), mix(bc, cd, k), k); };
  return [p(0), p(1)];
};
/** Legt eine Kette gleicher Glieder an eine Kurve. Jedes ist 10 Einheiten lang gebaut, von −5 bis 5, und wird passend gestreckt. */
export function kette(glieder: readonly Teil[], kurve: (k: number) => Punkt2, z: (k: number) => number, dick = 1): void {
  const n = glieder.length;
  let [ax, ay] = kurve(0);
  glieder.forEach((g, i) => {
    const [bx, by] = kurve((i + 1) / n), lang = Math.hypot(bx - ax, by - ay);
    g.setze((ax + bx) / 2, (ay + by) / 2, { z: z((i + 0.5) / n), dreh: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI, sx: Math.max(0.05, (lang + 3) / 10), sy: dick, sz: dick });
    ax = bx; ay = by;
  });
}
