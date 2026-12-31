/**
 * Den Damm aufkurbeln: Das Wasser drückt mal mehr und mal weniger gegen den Schieber. Nur im Wellental lässt sich die Kurbel einen Zahn weiterdrehen, je Welle einmal; wer zu früh
 * oder zu spät reißt, dem rutscht sie einen zurück. Jede Welle ist anders lang, blind mitzählen hilft also nicht. Kein gewöhnlicher Riegel: Es kommt nur am Damm vor.
 */
import type { KnackZug, KurbelAufgabe } from '../typen.js';
import { KNACK } from '../werte.js';
import type { Knackspiel } from './index.js';

const { kurbeln: Z } = KNACK, EPS = 1e-6;

/** Die wievielte Welle um diese Zeit läuft, wie weit sie ist (0 bis 1) und wie lang sie dauert. */
export function welleBei({ seit, wellen }: Pick<KurbelAufgabe, 'seit' | 'wellen'>, zeit: number): { nr: number; im: number; lang: number } {
  let rest = Math.max(0, zeit - seit), nr = 0;
  for (; rest + EPS >= wellen[nr % wellen.length]!; nr++) rest -= wellen[nr % wellen.length]!;
  const lang = wellen[nr % wellen.length]!;
  return { nr, im: Math.max(0, rest) / lang, lang };
}
/** So stark drückt das Wasser gerade, 0 bis 1. Jede Welle beginnt und endet mit dem Berg. */
export const wasserdruck = (a: Pick<KurbelAufgabe, 'seit' | 'wellen'>, zeit: number): number => (1 + Math.cos(2 * Math.PI * welleBei(a, zeit).im)) / 2;
/** Gibt sie jetzt nach? Danach färbt auch das Gerät die Anzeige. */
export const gibtNach = (a: Pick<KurbelAufgabe, 'seit' | 'wellen'>, zeit: number): boolean => wasserdruck(a, zeit) <= Z.leicht;

export const kurbeln: Knackspiel<KurbelAufgabe, Extract<KnackZug, { spiel: 'kurbeln' }>> = {
  neu: (zufall, zeit) => ({
    art: 'kurbeln', seit: zeit, zaehne: 0, anzahl: Z.zaehne, zuletzt: -1,
    wellen: Array.from({ length: Z.wellen }, () => Math.round((Z.welle.von + zufall() * (Z.welle.bis - Z.welle.von)) * 1000) / 1000),
  }),
  zug(a, _zug, um) {
    const { nr } = welleBei(a, um);
    // In diesem Tal ist sie schon weiter: Ein zweiter Ruck geht ins Leere.
    if (nr <= a.zuletzt) return 'nichts';
    if (gibtNach(a, um)) { a.zuletzt = nr; a.zaehne++; return 'gut'; }
    a.zaehne = Math.max(0, a.zaehne - 1);
    return 'falsch';
  },
  anteil: (a) => a.zaehne / a.anzahl,
};
