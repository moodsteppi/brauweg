/**
 * Der Kaugummiautomat auf E1 und die Knöpfe, mit denen man ihn bezahlt.
 *
 * NOCH LEER (Aufgabe Nachschub). Aufgabe: Knöpfe an freien Plätzen (KNOPF_PLAETZE) auslegen und nachwachsen lassen, drei
 *   Teile anbieten, gegen Knöpfe eins davon auswerfen.
 *
 * Aktionen: { art: 'kaufen', teil } in Reichweite, wenn das Teil im Angebot ist, genug Knöpfe da sind und der Automat
 *   gerade nicht arbeitet.
 * Schreibt: nachschub.automat, Mensch.knoepfe. Knöpfe liegen als Teil mit art 'knopf' in der Welt, aufheben kann sie
 *   lager.ts.
 * Meldet: nachschubAngekuendigt beim Kauf (das Alien soll es sehen), nachschubDa über nachschubKam(), beide mit weg
 *   'automat'.
 * Orte: AUTOMAT, KNOPF_PLAETZE. Zahlen: AUTOMATWERTE. Das Angebot sehen nur Menschen, dafür sorgt sicht.ts.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from '../typen.js';

export const automat: RegelteilFabrik = () => {
  return {
    name: 'automat',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
