/**
 * Welche Klänge der Inkursion zwischen zwei Bildern fällig sind. Alles hängt an derselben Zahl wie das Bild (inkursionU): Läuft sie vorwärts, reißt, fliegt und kracht es;
 * läuft sie zurück, kommt dasselbe rückwärts, so schnell, wie das Alien dreht.
 */
import type { Inkursionsname } from './inkursionklaenge';

type Art = 'riss' | 'rakete' | 'einschlag' | 'stoss';
/** Bei welchem u was geschieht: erst der Riss, dann Schlag auf Schlag Raketen und ihre Einschläge, zuletzt der Zusammenstoß. */
export const MARKEN: readonly (readonly [number, Art])[] = [
  [0.02, 'riss'], [0.17, 'rakete'], [0.24, 'rakete'], [0.28, 'einschlag'], [0.33, 'rakete'], [0.38, 'einschlag'], [0.43, 'rakete'], [0.47, 'einschlag'], [0.52, 'rakete'],
  [0.55, 'einschlag'], [0.59, 'rakete'], [0.62, 'einschlag'], [0.65, 'rakete'], [0.69, 'einschlag'], [0.76, 'stoss'],
];
/** Ab hier brodelt es. */
export const BRODELT = 0.85;

/** Wer später dazukommt (`vorher` null), hört nichts nach. Springt u weit (Gerät war weg), kommt von jeder Art nur einer. */
export function inkursionsklaenge(vorher: number | null, jetzt: number): Inkursionsname[] {
  if (vorher === null || vorher === jetzt) return [];
  const zurueck = jetzt < vorher, [von, bis] = zurueck ? [jetzt, vorher] : [vorher, jetzt];
  const arten = new Set(MARKEN.filter(([u]) => u > von && u <= bis).map(([, art]) => art));
  return [...arten].map((art): Inkursionsname => (zurueck ? `ink_${art}_rueck` : `ink_${art}`));
}
