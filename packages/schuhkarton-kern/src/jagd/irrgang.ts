/**
 * Woraus ein Labyrinth im Haus besteht: Fächer in Spalten und Reihen, dazwischen Streifen, in denen die Wände stehen. Der Kleiderschrank (arena.ts) und der
 * Raum unter dem Bett (bett.ts) rechnen damit, das Gerät stellt darin seinen Kleinkram auf.
 */
import type { Punkt, Rechteck } from './typen.js';

/** `x0`, `z0`: Hier beginnt der erste Streifen, hinten links. `b` und `t`: so groß ist ein Fach. `wand`: so breit ist ein Streifen. */
export interface Gittermass { x0: number; z0: number; b: number; t: number; wand: number }
export interface Gitter {
  /** Hier beginnt der Streifen Nummer `i` dieser Achse; dahinter liegt das Fach mit derselben Nummer. */
  streifen: (achse: 'x' | 'z', i: number) => number;
  /** Die Mitte eines Fachs, gezählt von hinten links. */
  mitte: (spalte: number, reihe: number) => Punkt;
}
export function gitter({ x0, z0, b, t, wand }: Gittermass): Gitter {
  const streifen: Gitter['streifen'] = (achse, i) => (achse === 'x' ? x0 + i * (b + wand) : z0 + i * (t + wand));
  return { streifen, mitte: (spalte, reihe) => ({ x: streifen('x', spalte) + wand + b / 2, z: streifen('z', reihe) + wand + t / 2 }) };
}

/**
 * Liest einen gezeichneten Plan. Streifen und Fächer wechseln sich darin ab, längs wie quer, beginnend mit einem Streifen. Jeder Buchstabe ist ein Stück und
 * füllt das Rechteck, das er im Plan einnimmt; ein Punkt ist frei. So kann die Zeichnung nie etwas anderes zeigen, als dort steht.
 */
export function ausPlan(plan: readonly string[], g: Gittermass): ReadonlyMap<string, Rechteck> {
  const { streifen } = gitter(g), kante = (achse: 'x' | 'z', n: number): number => streifen(achse, n >> 1) + (n % 2) * g.wand;
  const weit = new Map<string, [number, number, number, number]>();
  plan.forEach((zeile, j) => [...zeile].forEach((c, i) => {
    if (c === '.') return;
    const [a, b, d, e] = weit.get(c) ?? [i, i, j, j];
    weit.set(c, [Math.min(a, i), Math.max(b, i), Math.min(d, j), Math.max(e, j)]);
  }));
  return new Map([...weit].map(([c, [a, b, d, e]]) => {
    const x0 = kante('x', a), x1 = kante('x', b + 1), z0 = kante('z', d), z1 = kante('z', e + 1);
    return [c, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 }];
  }));
}
