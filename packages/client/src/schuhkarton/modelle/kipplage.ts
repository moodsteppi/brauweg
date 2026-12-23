import { HAUS } from '@brauweg/schuhkarton-kern/haus';
import type { Zimmer } from '@brauweg/schuhkarton-kern/typen';

/** Neigung des Hauses bei vollem Kippen, in Bogenmaß. */
const WINKEL = 0.12;

/**
 * Wie das Haus beim Kippen liegt: gedreht um die Mitte der Bodenplatte und so weit angehoben, dass die
 * tiefe Kante auf dem Tisch bleibt. Haus und Bewohner benutzen beide diese Lage, sonst rutschen die
 * Möbel sichtbar durch den Boden.
 */
export function kipplage(neigung: number, zimmer: Zimmer): { x: number; y: number; winkel: number } {
  const mitte = (zimmer * HAUS.zimmerBreite) / 2, winkel = -neigung * WINKEL;
  return { x: mitte - Math.cos(winkel) * mitte, y: (Math.abs(Math.sin(winkel)) - Math.sin(winkel)) * mitte, winkel };
}
