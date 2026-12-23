/**
 * Weg 3: in der leeren Lieferkiste hinaustragen lassen.
 *
 * Aufgabe: Steht eine leere 'kiste' im Haus, kann EINE Figur hineinsteigen. Zur Abholzeit räumt das Alien die
 * Kiste weg, und die Figur steht auf dem Tisch. Vorher kann das Alien die Kiste schütteln.
 *
 * Aktionen: { art: 'benutzen', ziel? } an der Kiste (hinein, hinaus), { art: 'schuetteln', moebel } vom Alien.
 * Schreibt: welt.wege.paket, Mensch.zustand 'versteckt' und versteckIn, Moebel.zustand 'offen'/'wackelt';
 *   hinaus mit aufDenTisch(), Kiste weg mit entferneMoebel() (beide welt.ts).
 * Meldet: kisteBestiegen (nur an Menschen), kisteGeschuettelt, kisteAbgeholt, draussen ({ weg: 'paket' }).
 * Zahlen: PAKET.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const paket: RegelteilFabrik = () => ({
  name: 'paket',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
