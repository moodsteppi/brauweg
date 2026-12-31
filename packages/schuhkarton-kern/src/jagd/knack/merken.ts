import type { KnackZug, MerkAufgabe } from '../typen.js';
import { KNACK, KNACKEN } from '../werte.js';
import type { Knackspiel } from './index.js';

const { merken: Z } = KNACK;
/** Stehen die Klappen gerade offen? */
export const zeigt = (a: MerkAufgabe, zeit: number): boolean => zeit < a.zeigtBis;

export const merken: Knackspiel<MerkAufgabe, Extract<KnackZug, { spiel: 'merken' }>> = {
  neu(zufall, zeit) {
    const rest = Array.from({ length: Z.klappen }, (_, i) => i), ziele = Array.from({ length: Z.raeder }, () => rest.splice(Math.floor(zufall() * rest.length), 1)[0]!);
    return { art: 'merken', ziele, gefunden: [], zeigtBis: zeit + Z.zeigen };
  },
  zug(a, { feld }, um) {
    if (zeigt(a, um) || a.gefunden.includes(feld)) return 'nichts';
    if (!a.ziele.includes(feld)) {
      // Noch einmal hinsehen, solange ohnehin gesperrt ist.
      a.zeigtBis = um + KNACKEN.sperre;
      return 'falsch';
    }
    a.gefunden.push(feld);
    return 'gut';
  },
  anteil: (a) => a.gefunden.length / a.ziele.length,
};
