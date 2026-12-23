/**
 * Der eine Knopf der Menschen: verstecken, Material holen, Suppe essen, ausruhen, Zeichen geben.
 *
 * Aufgabe: Aus Nähe und Lage bestimmen, was `benutzen` meint, und es tun: in oder unter ein Möbel mit
 * MOEBEL.versteck schlüpfen und wieder heraus, Feder, Löffel und Seil gewinnen, Suppe essen oder auf dem Sofa
 * ruhen (Kraft), eine getragene Decke über ein Möbel legen. Dazu die Zeichen an das Team.
 *
 * Aktionen: { art: 'benutzen', ziel? }, { art: 'zeichen', zeichen }. Nur true zurückgeben, wenn wirklich etwas
 *   geschah; sonst kommt moebel.ts (Tragen, Schalten) nicht mehr dran.
 * Schreibt: Mensch.versteckIn, zustand/zustandBis ('versteckt', 'benutzt', 'ruht'), material, kraftBis, zeichen;
 *   Moebel.material, verdecktVon, zustand 'verdeckt'/'offen'.
 * Meldet: versteckt, material (beide gehen nur an Menschen). Zahlen: MENSCH, MOEBEL.
 * Zusatz für die Anzeige: Was der Knopf gerade täte, unter sicht().nurMenschen.
 * Nicht hier: Laufen (runde.ts), Graben, Klettern, Kiste (tunnel.ts, turm.ts, paket.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const handelnMensch: RegelteilFabrik = () => ({
  name: 'handeln-mensch',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
