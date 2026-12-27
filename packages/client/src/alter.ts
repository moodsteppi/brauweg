/**
 * Die Altersabfrage der Webseite (Tom, 27.12.2026: „App 12 plus, Webseite
 * 18 plus, da machen wir die Abfrage“).
 *
 * Auf der Webseite gibt es Poker und die Partykiste mit Trinkmodus und derben
 * Texten, in der App nicht (`FREIGABE` und `APP_JUGENDFREI` in
 * server/src/games/registry.ts). Deshalb fragt nur die Webseite — auch der
 * PC-Client, denn er zeigt dieselbe Webseite.
 *
 * Gemerkt wird nur das Ja, und nur in diesem Browser: Ein Nein zu speichern
 * hiesse, dass sich niemand mehr vertippen darf, und am Server hat die Antwort
 * nichts zu suchen (wer ein Konto anlegt, gibt dort seinen Geburtstag an,
 * `MIN_AGE` in server/src/birthday.ts).
 */

import { inApp } from './laufzeit';

const SCHLUESSEL = 'alter.bestaetigt';

export function alterOffen(): boolean {
  if (inApp) return false;
  try {
    return localStorage.getItem(SCHLUESSEL) !== '1';
  } catch {
    // Gesperrte Seitendaten: lieber jedes Mal fragen als nie.
    return true;
  }
}

export function alterBestaetigen(): void {
  try {
    localStorage.setItem(SCHLUESSEL, '1');
  } catch {
    /* Privates Fenster: gilt bis zum Neuladen, dann wird wieder gefragt. */
  }
}
