/**
 * Wie ein Bot sich durch das Lasernetz im Spinnentunnel drückt (lasernetz.ts). Er nimmt sich vor jeder Ebene vor, wann, und zielt auf den Augenblick, in dem die Lücke am weitesten ist.
 * Wie weit er danebenliegt, folgt wie an der Liane (blatthand.ts) aus dem Takt, mit dem er an der Hecke zieht: Schwer trifft fast immer, mittel meistens, leicht gut jedes zweite Mal.
 */
import { netztakt } from '../lasernetz.js';
import type { Netzgang } from '../typen.js';
import { DT, KLETTERN, NETZ } from '../werte.js';
import type { Spanne } from './werte.js';

/** Der Lücke sieht man an, wann sie aufgeht, der Hecke nicht: So viel von seiner Ungenauigkeit bleibt. */
const RUHIG = 0.6;
const { von, bis } = KLETTERN.zug.takt;
/** So viele Sekunden, nachdem er sich hingestellt hat, drückt er. `zufall`: 0 bis 1. */
export const netzplan = (n: Netzgang, zugtakt: Spanne, zufall: number): number =>
  Math.max(NETZ.pause, netztakt(n.folge).erst + (zugtakt[0] + (zugtakt[1] - zugtakt[0]) * zufall - (von + bis) / 2) * RUHIG);
/** Fehlerlos, aber ohne je zwei Ebenen auf einmal zu nehmen. */
export const netzreif = (n: Netzgang): boolean => n.lage === 'steht' && n.seit + DT >= netztakt(n.folge).erst + NETZ.fenster.genau + 0.005;
