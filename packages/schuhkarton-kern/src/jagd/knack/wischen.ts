import type { KnackZug, Stelle, WischAufgabe } from '../typen.js';
import { KNACK, KNACKFELD } from '../werte.js';
import type { Knackspiel } from './index.js';

const { wischen: Z } = KNACK;
const ANZAHL = Z.spalten * Z.zeilen, ALLES = ANZAHL * Z.schichten;
/** Mitte dieses Felds auf der Karte. */
export const staubfeld = (nr: number): Stelle => [((nr % Z.spalten) + 0.5) * (KNACKFELD.b / Z.spalten), (Math.floor(nr / Z.spalten) + 0.5) * (KNACKFELD.h / Z.zeilen)];
const FELDER = Array.from({ length: ANZAHL }, (_, i) => staubfeld(i));
const unterm = (nr: number, [x, y]: Stelle): boolean => Math.hypot(FELDER[nr]![0] - x, FELDER[nr]![1] - y) <= Z.lappen;

/** Ein Strich mit dem Lappen. Eine Schicht geht nur ab, wo er neu hinkommt: Stillhalten putzt nichts. */
function strich(a: WischAufgabe, nach: Stelle): boolean {
  const von = a.letzte ?? nach, schritte = Math.max(1, Math.ceil(Math.hypot(nach[0] - von[0], nach[1] - von[1]) / Z.schritt));
  let vorher = a.letzte, putzt = false;
  for (let i = 1; i <= schritte; i++) {
    const hier: Stelle = [von[0] + ((nach[0] - von[0]) * i) / schritte, von[1] + ((nach[1] - von[1]) * i) / schritte];
    for (let nr = 0; nr < ANZAHL; nr++) {
      if (a.staub[nr]! === 0 || !unterm(nr, hier) || (vorher && unterm(nr, vorher))) continue;
      a.staub[nr]!--;
      putzt = true;
    }
    vorher = hier;
  }
  a.letzte = nach;
  return putzt;
}

export const wischen: Knackspiel<WischAufgabe, Extract<KnackZug, { spiel: 'wischen' }>> = {
  neu: () => ({ art: 'wischen', staub: Array.from({ length: ANZAHL }, () => Z.schichten), letzte: null }),
  zug(a, { punkte, neu }) {
    if (neu) a.letzte = null;
    let putzt = false;
    for (let i = 0; i + 1 < punkte.length; i += 2) putzt = strich(a, [punkte[i]!, punkte[i + 1]!]) || putzt;
    if (wischen.anteil(a) >= 1) return 'gut';
    return putzt ? 'weiter' : 'nichts';
  },
  // Die letzten Krümel muss niemand suchen.
  anteil: (a) => Math.min(1, (ALLES - a.staub.reduce((n, s) => n + s, 0)) / (ALLES * Z.sauber)),
};
