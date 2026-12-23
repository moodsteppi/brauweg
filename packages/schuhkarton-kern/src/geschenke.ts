/**
 * Regal, Auswahl und Ablegen der Geschenke.
 *
 * Aufgabe: Das Alien öffnet das Regal, sieht je gewähltem, noch offenem Wunsch drei Dinge von brav bis
 * gefährlich, nimmt eines und stellt es ins Haus. Beim Griff ins Regal schaut es ALIEN.wegschauen Sekunden weg.
 *
 * Aktionen: { art: 'regal', auf } und { art: 'schenken', wunsch, ding }. `ding` muss zum Wunsch gehören.
 *   Danach hält das Alien { art: 'geschenk' }; lässt es über einem offenen Zimmer los (alien.greift wird falsch),
 *   steht das Ding dort, sonst bleibt es in der Hand.
 * Schreibt: welt.alien.regal, welt.alien.haelt (nur Art 'geschenk'), welt.wuensche.erfuellt; neue Möbel über
 *   stelleMoebel(..., { geschenktAm }). Größere Geschenke lassen eine leere 'kiste' zurück (für paket.ts).
 * Meldet: regal, geschenk, wunschErfuellt. Herzen über herzAendern(k, 1).
 * Zahlen: WUENSCHE, ALIEN.wegschauen, MOEBEL.
 * Nicht hier: was ein Geschenk im Haus bewirkt (handeln-mensch.ts, moebel.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const geschenke: RegelteilFabrik = () => ({
  name: 'geschenke',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
