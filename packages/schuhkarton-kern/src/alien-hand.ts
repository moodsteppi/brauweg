/**
 * Die Hand des Alien an Möbeln und Wänden.
 *
 * Aufgabe: Möbel und Decken greifen, umsetzen und fallen lassen; eine Wand abheben und wieder einsetzen.
 *
 * Liest: alien.hand (folgt schon dem Finger, runde.ts), alien.greift (Finger drückt; im Schlaf und beim
 *   Wegschauen immer falsch).
 * Aktion: { art: 'wand', wand, hoch }. Bewegt wird mit nachziehen() aus bewegung.ts und ALIEN.wandTempo.
 * Schreibt: alien.haelt (nur Art 'moebel'), alien.waende, Moebel.x/y/z, inDerHand; nimmt sie eine Decke weg,
 *   verdecktVon des Möbels darunter. Vor dem Greifen gezogener oder getragener Möbel: loslassen() der Figuren.
 * Geräusche: fallen. Zahlen: ALIEN, MOEBEL.
 * Nicht hier: Menschen hochheben (hochheben.ts), Prüfen (pruefen.ts), Geschenke (geschenke.ts), Becher (tischflucht.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const alienHand: RegelteilFabrik = () => ({
  name: 'alien-hand',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
