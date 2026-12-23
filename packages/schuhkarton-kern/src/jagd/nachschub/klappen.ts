/**
 * Vier Klappen in den Wänden, aus denen Päckchen fallen.
 *
 * NOCH LEER (Aufgabe Nachschub). Aufgabe: zur Zeit nachschub.klappeUm eine Klappe ankündigen, nach der Ankündigung füllen
 *   (naechstesTeil() aus lager.ts) und öffnen lassen; im Endspurt so viel schneller, wie RUNDE.endspurtFaktor sagt.
 *
 * Aktionen: { art: 'tun', an: true } vor einer vollen Klappe: tutAn = { art: 'klappe', nr } setzen und true liefern.
 *   schritt() zählt weiter, solange tutAn darauf zeigt.
 * Schreibt: nachschub.klappen, nachschub.klappeUm, Mensch.tutAn. Legt den Inhalt mit legeTeil() vor die Klappe.
 * Meldet: nachschubAngekuendigt (weg 'klappe'), nachschubDa über nachschubKam(). Orte: KLAPPEN in arena.ts. Zahlen:
 *   KLAPPE.
 * Geheim: Klappe.teile. sicht.ts gibt es niemandem, auch nicht über den Umweg eines Zusatzes.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from '../typen.js';

export const klappen: RegelteilFabrik = () => {
  return {
    name: 'klappen',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
