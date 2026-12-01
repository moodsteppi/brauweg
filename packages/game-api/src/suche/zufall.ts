/**
 * Zufall fuer die Suche — reproduzierbar, nie `Math.random`.
 *
 * Ein Spielmodul hat keinen Zufall ausser dem Seed (Grundsatz 1 in
 * `index.ts`). Der Bot zieht trotzdem Stichproben, also braucht er eine
 * Quelle. Sie wird aus der Sicht selbst gesaet (`keimAus`): Dieselbe Sicht
 * ergibt dieselben Stichproben, und ein auffaelliger Zug laesst sich im Test
 * genau so nachstellen, wie er am Tisch fiel.
 */

/** Gleichverteilte Zahl in [0, 1). */
export type Zufallsquelle = () => number;

/** mulberry32: klein, schnell, fuer Stichproben voellig ausreichend. */
export function zufallAusKeim(keim: number): Zufallsquelle {
  let a = keim >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a ueber beliebige Teile — macht aus einer Sicht einen Keim. */
export function keimAus(...teile: readonly (number | string)[]): number {
  let h = 0x811c9dc5;
  for (const teil of teile) {
    const s = String(teil);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 0x2c;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Ganze Zufallszahl in [0, n). */
export function zufallsIndex(rng: Zufallsquelle, n: number): number {
  return Math.floor(rng() * n);
}

/** Mischt in place (Fisher-Yates). */
export function mischeInPlace<T>(feld: T[], rng: Zufallsquelle): T[] {
  for (let i = feld.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = feld[i]!;
    feld[i] = feld[j]!;
    feld[j] = t;
  }
  return feld;
}
