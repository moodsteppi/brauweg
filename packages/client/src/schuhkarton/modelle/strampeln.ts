/**
 * Wer in der Hand hängt, strampelt im Takt der Regeln (TRAGEN): Er holt aus, und in dem Augenblick, ab dem ein Druck sitzt, streckt er sich mit einem Ruck.
 * Figur, Hand und Flitzer rechnen alle hiermit, sonst zöge jeder in einem anderen Augenblick.
 */
import { TRAGEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { spur } from './mensch/rechnen';

/** Ab diesem Teil des Takts sitzt ein Druck. */
const AB = 1 - TRAGEN.fenster;
/** So viel vom Takt dauert der Ruck, bis er ganz da ist: im schnellsten acht Hundertstel. Noch kürzer sähe er wie ein Bildfehler aus. */
const SCHNELLT = 0.2;

/** `u`: So viel des Takts ist um, 0 bis 1; ein kurzer Takt läuft damit von selbst schneller ab. Am Anfang und am Ende ist beides 0, sonst spränge das Bild zwischen zwei Takten. */
export const strampeln = (u: number): { holtAus: number; ruck: number } => ({
  holtAus: spur(u, [0, 0], [AB - 0.06, 1], [AB, 1], [AB + SCHNELLT, 0]),
  ruck: spur(u, [AB, 0], [AB + SCHNELLT, 1], [1, 0]),
});
