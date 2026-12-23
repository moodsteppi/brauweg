/** Die Suppe kocht über: sechs Runden rühren, egal wie herum. Wer dauerhaft zu schnell rührt, dem spritzt sie (Fehler). */
import type { SpielZug, SuppeAufgabe } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { suppe: Z } = SPIEL;
const KREIS = 2 * Math.PI;

/**
 * Wie weit der Löffel dem erlaubten Tempo gerade voraus ist, in Runden. Gemessen wird gegen die Zeit und nicht von Zug zu Zug:
 * Eine stockende Leitung bringt mehrere Züge im selben Takt, und das ist kein hastiges Rühren.
 */
export const hastJetzt = (a: SuppeAufgabe, zeit: number): number => Math.max(0, a.hast - Z.tempo * (zeit - a.hastUm));

export const suppe: Spiel<SuppeAufgabe, Extract<SpielZug, { spiel: 'suppe' }>> = {
  neu: (_zufall, zeit) => ({ art: 'suppe', gedreht: 0, hast: 0, hastUm: zeit, winkel: null }),
  zug(a, zug, zeit) {
    if (suppe.fertig(a)) return 'nichts';
    const vorher = a.winkel, weit = vorher === null ? 0 : (zug.winkel - vorher) / KREIS;
    a.winkel = zug.winkel;
    // Der kürzere Weg herum.
    const gedreht = weit - Math.round(weit);
    if (vorher === null || Math.abs(gedreht) > Z.neuAngesetzt) return 'weiter';
    a.hast = hastJetzt(a, zeit) + Math.abs(gedreht);
    a.hastUm = zeit;
    if (a.hast > Z.vorsprung) {
      a.hast = 0;
      a.winkel = null;
      return 'falsch';
    }
    const runden = Math.floor(Math.abs(a.gedreht));
    a.gedreht += gedreht;
    return Math.floor(Math.abs(a.gedreht)) > runden ? 'gut' : 'weiter';
  },
  schritt: () => 'nichts',
  fertig: (a) => Math.abs(a.gedreht) >= Z.runden,
};
