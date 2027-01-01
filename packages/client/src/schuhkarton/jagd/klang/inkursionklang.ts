/**
 * Welche Klänge der Inkursion zwischen zwei Bildern fällig sind. Alles hängt an derselben Zahl wie das Bild (inkursionU): Läuft sie vorwärts, reißt, fliegt und kracht es;
 * läuft sie zurück, kommt dasselbe rückwärts, so schnell, wie das Alien dreht.
 */
import { TAKTE, type Taktart } from '../modelle/planet/inkursion';
import type { Inkursionsname } from './inkursionklaenge';

type Art = 'riss' | 'rakete' | 'einschlag' | 'stoss';
/** Was man davon hört. Das Wetterleuchten in den Wolken und die fliegenden Brocken bleiben stumm, sonst wäre es nur noch Lärm. */
const KLINGT: Partial<Record<Taktart, Art>> = { riss: 'riss', start: 'rakete', einschlag: 'einschlag', beruehrung: 'stoss', kern: 'einschlag' };
/** Bei welchem u was zu hören ist: dieselbe Liste, aus der auch das Bild gezeichnet wird, damit kein Knall neben seinem Blitz liegt. */
export const MARKEN: readonly (readonly [number, Art])[] = TAKTE.flatMap((t) => { const art = KLINGT[t.art]; return art ? [[t.u, art] as const] : []; });
/** Ab hier brodelt es. */
export const BRODELT = 0.85;

/** Wer später dazukommt (`vorher` null), hört nichts nach. Springt u weit (Gerät war weg), kommt von jeder Art nur einer. */
export function inkursionsklaenge(vorher: number | null, jetzt: number): Inkursionsname[] {
  if (vorher === null || vorher === jetzt) return [];
  const zurueck = jetzt < vorher, [von, bis] = zurueck ? [jetzt, vorher] : [vorher, jetzt];
  const arten = new Set(MARKEN.filter(([u]) => u > von && u <= bis).map(([, art]) => art));
  return [...arten].map((art): Inkursionsname => (zurueck ? `ink_${art}_rueck` : `ink_${art}`));
}
