/**
 * Den Sternring stellen: Um die Scheibe kreisen drei Sterne miteinander, und der Ring hat drei Marken im selben Abstand. Man dreht ihn mit dem Finger mit und lässt los, wenn jede Marke auf ihrem Stern
 * steht. Dreimal muss er sitzen; jedes Mal kehren die Sterne um und werden schneller. Sitzt er nicht, summt er, und das Alien hört es. Verloren geht dabei nichts.
 */
import type { KnackZug, MarkenAufgabe } from '../typen.js';
import { KNACK } from '../werte.js';
import type { Knackspiel } from './index.js';

const { marken: Z } = KNACK, VOLL = 2 * Math.PI;
export const MARKENTREFFER = Z.tempo.length;
/** Auf den kürzesten Weg gebracht, von −π bis π. */
export const kurzum = (w: number): number => w - VOLL * Math.round(w / VOLL);

/** So weit sind die Sterne um diese Zeit herum. */
export const sternwinkel = ({ ab, winkel, tempo }: Pick<MarkenAufgabe, 'ab' | 'winkel' | 'tempo'>, zeit: number): number => winkel + tempo * (zeit - ab);
/** So weit ist der Ring daneben. */
export const daneben = (a: Pick<MarkenAufgabe, 'ab' | 'winkel' | 'tempo'>, ring: number, zeit: number): number => Math.abs(kurzum(ring - sternwinkel(a, zeit)));
/** Zählt ein Loslassen schon wieder? */
export const markenBereit = ({ ab, treffer, summtUm }: Pick<MarkenAufgabe, 'ab' | 'treffer' | 'summtUm'>, zeit: number): boolean => zeit >= Math.max(treffer > 0 ? ab : -Infinity, summtUm ?? -Infinity) + Z.pause - 1e-6;

export const marken: Knackspiel<MarkenAufgabe, Extract<KnackZug, { spiel: 'marken' }>> = {
  neu: (zufall, zeit) => ({ art: 'marken', ab: zeit, winkel: zufall() * VOLL, tempo: (zufall() < 0.5 ? -1 : 1) * Z.tempo[0], treffer: 0, summtUm: null, gehoertUm: null }),
  zug(a, { winkel }, um) {
    if (a.treffer >= MARKENTREFFER || !markenBereit(a, um)) return 'nichts';
    if (daneben(a, winkel, um) > Z.genau) { a.summtUm = um; return 'laut'; }
    // Von dort, wo sie gerade sind, geht es andersherum weiter: Ein Sprung sähe aus wie ein Fehler.
    a.winkel = kurzum(sternwinkel(a, um));
    a.ab = um;
    a.treffer++;
    a.tempo = -Math.sign(a.tempo) * (Z.tempo[a.treffer] ?? Z.tempo[0]);
    return 'gut';
  },
  anteil: (a) => a.treffer / MARKENTREFFER,
};
