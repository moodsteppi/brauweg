/**
 * Wie ein Bot auf den Blättern der Liane drückt (blattsprung.ts). Er nimmt sich bei jeder Landung vor, wann, und zielt dabei auf den Augenblick, in dem das Blatt umkehrt. Wie weit er
 * danebenliegt, folgt aus demselben Takt, mit dem er an der Hecke zieht (`zugtakt`): Schwer trifft fast immer, mittel drei von vier Malen, leicht jedes zweite.
 */
import { umkehr } from '../blattsprung.js';
import type { Blattsprung } from '../typen.js';
import { BLATT, DT, KLETTERN } from '../werte.js';
import type { Spanne } from './werte.js';

/** Dem Blatt sieht man an, wann es umkehrt, der Hecke nicht: So viel von seiner Ungenauigkeit bleibt. */
const RUHIG = 0.6;
const { von, bis } = KLETTERN.zug.takt;
/** So viele Sekunden nach der Landung drückt er. `zufall`: 0 bis 1. */
export const blattplan = (b: Blattsprung, zugtakt: Spanne, zufall: number): number => umkehr(b) + (zugtakt[0] + (zugtakt[1] - zugtakt[0]) * zufall - (von + bis) / 2) * RUHIG;
/** Fehlerlos, aber ohne je ein Blatt zu überspringen: So rechnet das Wegenetz den Weg hinauf. */
export const blattreif = (b: Blattsprung): boolean => b.lage === 'federt' && b.hin === null && b.seit + DT >= umkehr(b) + BLATT.fenster.genau + 0.005;
