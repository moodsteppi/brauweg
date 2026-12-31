/** Am Bügel feilen, solange der Wachkäfer schnarcht. Wer in der Pause weiterfeilt, weckt ihn. Schnarcher und Pausen sind jedes Mal anders lang; kurz vor jeder Pause sieht man es ihm an. */
import type { KaeferAufgabe, KnackZugMehr } from './aufgaben.js';
import { KNACK, KNACKEN } from '../werte.js';
import type { Knackspiel, Knackurteil } from './index.js';

const { kaefer: Z } = KNACK;
const DT = 1 / Z.jeSekunde, EPS = 1e-6;

const geschafft = (a: KaeferAufgabe): boolean => a.gefeilt >= Z.feilen - EPS;
export const schnarcht = (a: Pick<KaeferAufgabe, 'abschnitt'>): boolean => a.abschnitt % 2 === 0;
const dauer = (a: KaeferAufgabe): number => a.dauern[a.abschnitt % a.dauern.length]!;
/** So viele Sekunden dauert dieser Schnarcher oder diese Pause noch, zu einer Zeit, bis zu der schon gerechnet ist. */
export const nochSo = (a: KaeferAufgabe, zeit: number): number => a.seit + a.bis * DT - zeit;

/** Rechnet bis zu dieser Zeit, immer in denselben festen Schritten. */
function rechne(a: KaeferAufgabe, zeit: number): Knackurteil {
  const bis = Math.floor((zeit - a.seit) / DT + EPS), nachsicht = Math.round(Z.nachsicht / DT);
  while (a.schritt < bis && !geschafft(a)) {
    a.schritt++;
    if (a.schritt > a.bis) { a.abschnitt++; a.bis += dauer(a); if (schnarcht(a)) a.davor = a.gefeilt; }
    if (!a.feilt) continue;
    if (schnarcht(a)) { a.gefeilt += DT; continue; }
    if (a.schritt <= a.bis - dauer(a) + nachsicht) continue;
    a.feilt = false;
    a.gefeilt = a.davor = Math.max(0, a.davor - Z.verliert);
    // Er sieht sich um, und mit dem Ende der Sperre fängt ein neuer Schnarcher an.
    a.schritt += Math.round(KNACKEN.sperre / DT);
    a.abschnitt++;
    a.bis = a.schritt + dauer(a);
    return 'falsch';
  }
  return geschafft(a) ? 'gut' : 'nichts';
}

export const kaefer: Knackspiel<KaeferAufgabe, Extract<KnackZugMehr, { spiel: 'kaefer' }>> = {
  neu(zufall, zeit) {
    const zwischen = ({ von, bis }: { von: number; bis: number }): number => Math.round((von + zufall() * (bis - von)) / DT);
    const dauern = Array.from({ length: 2 * Z.atemzuege }, (_, i) => zwischen(i === 0 ? Z.erster : i % 2 === 0 ? Z.schnarcht : Z.pause));
    return { art: 'kaefer', seit: zeit, schritt: 0, dauern, abschnitt: 0, bis: dauern[0]!, feilt: false, gefeilt: 0, davor: 0 };
  },
  zug(a, { feilt }, um) {
    const urteil = rechne(a, um);
    if (urteil !== 'nichts') return urteil;
    const anders = a.feilt !== feilt;
    a.feilt = feilt;
    return anders ? 'weiter' : 'nichts';
  },
  schritt: rechne,
  // Halb gefeilt ist nicht halb offen: Sonst ginge man vor jeder Pause weg und finge neu an.
  anteil: (a) => (geschafft(a) ? 1 : 0),
};
