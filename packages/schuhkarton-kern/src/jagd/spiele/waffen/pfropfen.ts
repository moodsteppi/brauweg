/**
 * Der Pfropfenschießer vor dem Abflussrohr: Das Wasser drückt jeden Schuss zur Seite, und die Richtung dreht sich langsam im Kreis. Also hält man dagegen vor, dorthin, woher
 * der Strahl kommt. Mit jedem Pfropfen, der steckt, wird er schwächer.
 */
import type { PfropfenAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, kreislauf, type Feldort, type Schuss } from './gemeinsam.js';

const { pfropfen: Z } = SPIEL;

/** So weit drückt ihn das Wasser jetzt zur Seite. */
export function strom(a: Pick<PfropfenAufgabe, 'ab' | 'start' | 'drin'>, zeit: number): Feldort {
  const w = kreislauf(a, Z.takt, zeit), kraft = Z.strom * (1 - Z.weniger * a.drin);
  return { x: kraft * Math.cos(w), y: kraft * Math.sin(w) };
}

export const pfropfen: Spiel<PfropfenAufgabe, Schuss<'pfropfen'>> = {
  neu: (zufall, zeit) => ({ art: 'pfropfen', ab: zeit, start: zufall(), drin: 0 }),
  zug(a, { x, y }, zeit) {
    if (a.drin >= Z.anzahl) return 'nichts';
    const weg = strom(a, zeit);
    if (entfernt({ x: x + weg.x, y: y + weg.y }, MITTE) > Z.trifft) return 'falsch';
    a.drin++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.drin >= Z.anzahl,
};
