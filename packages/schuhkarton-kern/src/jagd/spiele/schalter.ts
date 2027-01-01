/**
 * Jemand hat das Licht ausgemacht: vier Schalter nebeneinander, und jeder legt seine Nachbarn mit um. Hell ist es erst, wenn alle an sind.
 * Verdreht wird mit zwei oder drei Zügen, und genauso viele führen zurück. Falsch gibt es nicht: Wer herumprobiert, verliert nur Zeit.
 */
import { ziehe } from '../../zufall.js';
import type { SchalterAufgabe, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { schalter: Z } = SPIEL;

/** Legt diesen Schalter um und die links und rechts daneben. */
export const umgelegt = (an: readonly boolean[], nr: number): boolean[] => an.map((v, i) => (Math.abs(i - nr) <= 1 ? !v : v));
/** Der kürzeste Weg, bis alle an sind, für den Bot und die Tests. */
export function schalterLoesung(an: readonly boolean[]): number[] {
  // Jeder Schalter höchstens einmal, und die Reihenfolge ist gleich: Das sind 16 Möglichkeiten.
  let beste: number[] | null = null;
  for (let m = 0; m < 1 << an.length; m++) {
    const zuege = an.flatMap((_, i) => (m & (1 << i) ? [i] : []));
    if ((!beste || zuege.length < beste.length) && zuege.reduce(umgelegt, [...an]).every(Boolean)) beste = zuege;
  }
  return beste ?? [];
}

export const schalter: Spiel<SchalterAufgabe, Extract<SpielZug, { spiel: 'schalter' }>> = {
  neu(zufall) {
    const zuege = ziehe(Array.from({ length: Z.anzahl }, (_, i) => i), zufall() < 0.5 ? 2 : 3, zufall);
    return { art: 'schalter', an: zuege.reduce(umgelegt, Array.from({ length: Z.anzahl }, () => true)) };
  },
  zug(a, { nr }) {
    if (nr < 0 || nr >= a.an.length || a.an.every(Boolean)) return 'nichts';
    const vorher = a.an.filter(Boolean).length;
    a.an = umgelegt(a.an, nr);
    return a.an.filter(Boolean).length > vorher ? 'gut' : 'weiter';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.an.every(Boolean),
};
