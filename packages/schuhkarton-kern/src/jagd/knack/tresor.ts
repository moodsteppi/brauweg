import type { KnackZug, TresorAufgabe } from '../typen.js';
import { KNACK } from '../werte.js';
import type { Knackspiel } from './index.js';

const { tresor: Z } = KNACK;
/** Gegen die Rundung aufgelaufener Zeiten. */
const EPS = 1e-6;

/** So viele Striche leuchten, 0 bis 5. Alle fünf heißt: genau hier bleiben. */
export const striche = ({ ort, stand }: Pick<TresorAufgabe, 'ort' | 'stand'>): number => Z.striche.filter((weit) => Math.abs(stand - ort) <= weit + EPS).length;
const drin = (a: TresorAufgabe): boolean => striche(a) === Z.striche.length;

export const tresor: Knackspiel<TresorAufgabe, Extract<KnackZug, { spiel: 'tresor' }>> = {
  neu(zufall) {
    const stand = zufall() < 0.5 ? 0 : 1, weg = Z.ort.von + zufall() * (Z.ort.bis - Z.ort.von);
    return { art: 'tresor', ort: stand === 0 ? weg : 1 - weg, stand, drinSeit: null, offen: false };
  },
  zug(a, { stand }, um) {
    // Lange genug dort gewesen, bevor er jetzt weitergeht?
    if (tresor.schritt!(a, um) === 'gut') return 'gut';
    const bewegt = a.stand !== stand;
    a.stand = stand;
    a.drinSeit = drin(a) ? a.drinSeit ?? um : null;
    // Wer in der Zone liegen bleibt, ist nicht zu hören.
    return bewegt ? 'weiter' : 'nichts';
  },
  schritt(a, zeit) {
    if (a.offen || a.drinSeit === null || zeit - a.drinSeit < Z.halten - EPS) return 'nichts';
    a.offen = true;
    return 'gut';
  },
  anteil: (a) => (a.offen ? 1 : 0),
};
