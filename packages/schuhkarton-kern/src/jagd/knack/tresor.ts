import type { KnackZug, TresorAufgabe } from '../typen.js';
import { KNACK } from '../werte.js';
import { einstellen } from './einstellen.js';
import type { Knackspiel } from './index.js';

const { tresor: Z } = KNACK;
/** Gegen die Rundung. */
const EPS = 1e-6;

/** So viele Striche leuchten, 0 bis 5. Alle fünf heißt: genau hier bleiben. */
export const striche = ({ ort, stand }: Pick<TresorAufgabe, 'ort' | 'stand'>): number => Z.striche.filter((weit) => Math.abs(stand - ort) <= weit + EPS).length;

export const tresor: Knackspiel<TresorAufgabe, Extract<KnackZug, { spiel: 'tresor' }>> = {
  neu(zufall) {
    const stand = zufall() < 0.5 ? 0 : 1, weg = Z.ort.von + zufall() * (Z.ort.bis - Z.ort.von);
    return { art: 'tresor', ort: stand === 0 ? weg : 1 - weg, stand, drinSeit: null, offen: false };
  },
  ...einstellen(Z.halten, (a, { stand }) => { const bewegt = a.stand !== stand; a.stand = stand; return bewegt; }, (a) => striche(a) === Z.striche.length),
};
