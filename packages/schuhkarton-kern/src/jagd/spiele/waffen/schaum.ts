/**
 * Die Schaumkanone vor dem Mauseloch: In den Trümmern bricht eine Ritze nach der anderen auf, und jede bekommt einen Klecks, die großen zwei. Schießen, bevor man hinsieht,
 * trifft nur Stein.
 */
import type { SchaumAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { entfernt, type Feldort, type Schuss } from './gemeinsam.js';

const { schaum: Z } = SPIEL;

/** Ist diese Ritze schon aufgebrochen und noch nicht voll? */
export const klafft = (a: Pick<SchaumAufgabe, 'ab' | 'loecher' | 'voll'>, nr: number, zeit: number): boolean => zeit - a.ab >= a.loecher[nr]!.auf && a.voll[nr]! < a.loecher[nr]!.gross;

/** So viele Stellen, weit genug auseinander. Findet sich nach vielen Würfen keine, tut es die am weitesten entfernte. */
function stellen(zufall: () => number): Feldort[] {
  const da: Feldort[] = [], wurf = (): Feldort => ({ x: Z.rand + zufall() * (1 - 2 * Z.rand), y: Z.rand + zufall() * (1 - 2 * Z.rand) }), frei = (p: Feldort): number => Math.min(...da.map((q) => entfernt(p, q)));
  while (da.length < Z.loecher) {
    let beste = wurf();
    for (let i = 0; i < 24 && frei(beste) < Z.weg; i++) { const p = wurf(); if (frei(p) > frei(beste)) beste = p; }
    da.push(beste);
  }
  return da;
}

export const schaum: Spiel<SchaumAufgabe, Schuss<'schaum'>> = {
  neu(zufall, zeit) {
    // Die großen kommen nicht gleich am Anfang: Erst soll man sehen, dass sonst ein Klecks reicht.
    const orte = stellen(zufall), grosse = new Set<number>();
    while (grosse.size < Z.grosse) grosse.add(1 + Math.floor(zufall() * (Z.loecher - 1)));
    return { art: 'schaum', ab: zeit, loecher: orte.map((p, i) => ({ ...p, auf: i * Z.alle, gross: grosse.has(i) ? 2 : 1 })), voll: orte.map(() => 0) };
  },
  zug(a, schuss, zeit) {
    if (schaum.fertig(a)) return 'nichts';
    const nr = a.loecher.findIndex((l, i) => klafft(a, i, zeit) && entfernt(schuss, l) <= Z.trifft);
    if (nr < 0) return 'falsch';
    a.voll[nr]!++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.loecher.every((l, i) => a.voll[i]! >= l.gross),
};
