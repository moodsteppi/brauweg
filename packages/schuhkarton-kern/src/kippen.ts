/**
 * Einmal je Runde das ganze Haus kippen.
 *
 * Aufgabe: Alles Lose rutscht zur Seite, Figuren stolpern mit, ein Turm fällt (das merkt turm.ts selbst an
 * alien.kippt), Tunnel unter weggerutschten Möbeln liegen offen.
 *
 * Aktion: { art: 'kippen', richtung } mit -1 oder 1; nur wach und solange alien.gekippt falsch ist.
 * Schreibt: alien.gekippt, alien.kippt, alien.neigung (-1 bis 1, für die Anzeige), Moebel.x/z über verschieben(),
 *   Mensch.x/z über laufen() (beide bewegung.ts), Tunnel.verdecktVon.
 * Geräusche: rutschen. Meldet: kippen. Zahlen: ALIEN.kippenDauer.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const kippen: RegelteilFabrik = () => ({
  name: 'kippen',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
