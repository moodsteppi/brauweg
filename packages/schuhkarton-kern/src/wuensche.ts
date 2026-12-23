/**
 * Die geheimen Wünsche des Tages.
 *
 * Aufgabe: Morgens vier Wünsche anbieten, je Figur bis zu zwei Stimmen annehmen, dann zwei festlegen. Wer
 * nicht rechtzeitig wählt, überlässt es dem Zufall.
 *
 * Auslöser: welt.uhr.frisch bei Phase 'tag' (neues Angebot, Stimmen und Erfülltes zurücksetzen); Ablauf von
 *   WUNSCH.wahlzeit oder alle Stimmen da (festlegen).
 * Aktion: { art: 'wunsch', wunsch } vom Menschen; nur Wünsche aus dem Angebot, dieselbe Wahl nimmt sie zurück.
 * Schreibt: welt.wuensche. Liest: welt.uhr, welt.menschen.
 * Meldet: wunschGewaehlt, erst wenn beide feststehen. Vorher erfährt das Alien nichts, auch nicht die Zahl der Stimmen.
 * Zahlen: WUNSCH, WUENSCHE. Zufall: k.zufall() mit ziehe() aus zufall.ts.
 * Nicht hier: das Erfüllen (geschenke.ts) und die Herzen (herzAendern in welt.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const wuensche: RegelteilFabrik = () => ({
  name: 'wuensche',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
