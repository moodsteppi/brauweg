/** Was die gebauten Bauwerke einer Sicht zur Arena beitragen: Flächen zum Zeigen, Stehen und Beschatten, Leitern zum Klettern. */
import { KLETTERSTELLEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { umfeldFuer } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { Flaeche, Kletterstelle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

export interface Gebautes {
  /** Nur Bauwerke. Der Zug fährt im Bild woanders als in der Sicht, seine Flächen lägen daneben. */
  flaechen: readonly Flaeche[];
  /** Feste und gebaute. */
  kletterstellen: readonly Kletterstelle[];
}

/** Je Sicht und nicht nur die letzte: Ein Bild fragt nach der angezeigten und der neuesten, ein einzelner Platz rechnete jedes Mal neu. */
const gemerkt = new WeakMap<Sicht, Gebautes>();

export function gebautIn(s: Sicht): Gebautes {
  let g = gemerkt.get(s);
  if (!g) {
    const u = umfeldFuer(s);
    gemerkt.set(s, (g = { flaechen: u.flaechen.filter((f) => f.bauwerk !== undefined), kletterstellen: [...KLETTERSTELLEN, ...u.kletterstellen] }));
  }
  return g;
}
