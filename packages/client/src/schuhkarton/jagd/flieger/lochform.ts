/**
 * Die Form des Lochs im Rolltor: die Untertasse, die hindurch wollte, ein wenig schief. Nur Rechnen. Sie schließt das Ei ein, durch das die Regeln fliegen lassen (LOCH im Kern):
 * Wo Blech zu sehen ist, darf man hängen bleiben, wo Himmel ist, nie.
 */
import { LOCH_MASS as LOCH, ROLLTOR_MASS as ROLLTOR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';

/** Von unten nach oben, gemessen von der Mitte: wie breit es dort zu jeder Seite ist. Unten der Bauch, dann der Rand, darüber die Kuppel. */
const PROFIL: readonly (readonly [y: number, halb: number])[] = [[-2.5, 0.3], [-2.3, 1.35], [-1.8, 1.95], [-1.1, 2.5], [-0.5, 2.8], [0, 2.9], [0.35, 2.72], [0.8, 2.6], [1.4, 2.25], [1.9, 1.72], [2.3, 1.1], [2.5, 0.3]];
export const LOCHUNTEN = LOCH.y + PROFIL[0]![0], LOCHOBEN = LOCH.y + PROFIL.at(-1)![0];
/** So viele Lamellen hat das Tor, und so hoch ist eine. */
export const LAMELLEN = 15, LAMELLE = (ROLLTOR.oben - ROLLTOR.unten) / LAMELLEN;
/** Jede Lamelle reißt woanders ab, und der Riss selbst ist gezackt. Immer nach außen: So bleibt das Ei frei. */
const zacke = (y: number, s: number): number => {
  const v = y * 2.6 + s * 1.7, u = Math.abs((v - Math.floor(v)) * 2 - 1), i = Math.floor((LOCH.y + y - ROLLTOR.unten) / LAMELLE), w = Math.sin(i * 12.9 + s * 4.1) * 43.7;
  return 0.16 * u + 0.34 * (w - Math.floor(w));
};
/** Der Rand des Lochs auf dieser Höhe, links (`s` = −1, kleineres z) oder rechts. */
export function lochrand(y: number, s: -1 | 1): number {
  const h = y - LOCH.y;
  if (h <= PROFIL[0]![0] || h >= PROFIL.at(-1)![0]) return LOCH.z;
  const i = PROFIL.findIndex(([a]) => a > h), [a, b] = [PROFIL[i - 1]!, PROFIL[i]!], u = (h - a[0]) / (b[0] - a[0]);
  return LOCH.z + s * (a[1] + (b[1] - a[1]) * u + zacke(h, s));
}
/** Derselbe Rand als geschlossene Linie [z, y], gegen den Uhrzeiger, wenn z nach rechts zeigt. */
export const lochumriss = (schritte = 22): (readonly [z: number, y: number])[] => {
  const h = Array.from({ length: schritte + 1 }, (_, i) => LOCHUNTEN + 0.01 + ((LOCHOBEN - LOCHUNTEN - 0.02) * i) / schritte);
  return [...h.map((y) => [lochrand(y, 1), y] as const), ...h.slice().reverse().map((y) => [lochrand(y, -1), y] as const)];
};
