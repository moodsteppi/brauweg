/**
 * Das Lager und alles, was lose herumliegt.
 *
 * NOCH LEER (Aufgabe Nachschub). Aufgabe: entscheiden, WAS kommt (WIE es kommt, entscheiden die vier Wege), und die losen
 *   Teile führen: fallen lassen, liegen lassen, blinken und verschwinden lassen, aufheben und ablegen.
 *
 * Aktionen: { art: 'tun', an: true } hebt ein großes Teil auf oder legt das getragene ab. Steht in der Reihenfolge der
 *   Aktionen ganz hinten, bekommt also nur, was sonst niemand wollte. Kleine Teile und Knöpfe nimmt schritt() beim
 *   Drüberlaufen.
 * Schreibt: teile (vy, y, liegt, seit, entfernen), Mensch.tasche/haende/knoepfe, nachschub.lager.
 * Meldet: teilGenommen, teilAbgelegt.
 * Fertig in welt.ts: legeTeil(), entferneTeil(), nachschubKam(), verliertAlles(). Boden unter einem Teil: flaecheUnter()
 *   mit beweglicheFlaechen(). Zahlen: TEIL, LAGER.
 *
 * Teile mit `wagen` führt zug.ts; hier werden sie nur aufgehoben. Wer etwas aus einem Weg holen will, ruft
 *   naechstesTeil().
 */
import type { Aktion, Kontext, NachschubWeg, RegelteilFabrik, TeilArt, Teilsicht } from '../typen.js';

/**
 * Zieht das nächste Teil für einen Weg, nach Stufe und Sicherungen. null = gerade nichts, dann kommt über diesen Weg nichts
 * (Arena voll). Zählt noch nicht als gekommen: Das meldet der Weg mit nachschubKam(), sobald das Teil wirklich daliegt.
 */
export function naechstesTeil(_k: Kontext, _weg: NachschubWeg): TeilArt | null {
  return null;
}

export const lager: RegelteilFabrik = () => {
  return {
    name: 'lager',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
