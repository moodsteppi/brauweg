/**
 * Die Hand: folgen, zupacken, daneben greifen, abreißen, Wagen heben.
 *
 * NOCH LEER (Aufgabe Alien). Aufgabe: die Hand mit ALIEN.handTempo zu handZiel führen, in ALIEN.schweben über
 *   obersteFlaeche(), und aus gedrückt/losgelassen einen Griff machen: Anlauf, dann packen, was in Reichweite ist.
 *
 * Aktionen: keine; { art: 'hand' } hat runde.ts schon in alien.handZiel und alien.greift übersetzt. In schritt() darauf
 *   achten, wann `greift` umschlägt.
 * Schreibt: alien.hand, anlauf, traegt, reisst, griffPause, fehlgriffBis, Bauwerk.wackelt (und entfernt Abgerissenes),
 *   Wagen.gehoben.
 * Meldet: griffAnlauf, fehlgriff, gegriffen, bauwerkWackelt, bauwerkAbgerissen.
 * Wen sie packen kann: !f.verdeckt, ort 'arena', imGlas null, zeit >= unangreifbarBis, Höhenunterschied zu einer der
 *   griffHoehen(). Dann loesen(f), zustand 'zappelt' und alien.traegt setzen; ab da führt fangen.ts die Figur. Ein
 *   Pappdach fängt den Griff ab: Es ist die oberste deckende Fläche mit `bauwerk`.
 * Geblendet (istGeblendet() in sicht.ts) tut sie nichts. Zahlen: ALIEN, BAUWERK[...].abreissen, BAUEN.zurueck.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const alienHand: RegelteilFabrik = () => {
  return {
    name: 'alien-hand',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
