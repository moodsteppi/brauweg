/**
 * Der Plasma-Nagler über der Bodenluke: Der Deckel liegt lose darauf und schwankt um seine Mitte. Vier Ecken, eine nach der anderen; mit jedem Nagel sitzt er ein
 * bisschen fester.
 */
import type { NaglerAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, kreislauf, type Feldort, type Schuss } from './gemeinsam.js';

const { nagler: Z } = SPIEL;
const ECKEN = 4;

/** Wie weit der Deckel gerade verdreht ist (Bogenmaß). */
export const deckelwinkel = (a: Pick<NaglerAufgabe, 'ab' | 'start' | 'drin'>, zeit: number): number => Z.wackelt * (1 - a.drin / ECKEN) * Math.sin(kreislauf(a, Z.takt, zeit));
/** Ecke 0 ist links oben, dann im Uhrzeigersinn. */
export function eckenort(a: Pick<NaglerAufgabe, 'ab' | 'start' | 'drin'>, nr: number, zeit: number): Feldort {
  const w = deckelwinkel(a, zeit), x = nr === 0 || nr === 3 ? -Z.ecke : Z.ecke, y = nr < 2 ? -Z.ecke : Z.ecke;
  return { x: MITTE.x + x * Math.cos(w) - y * Math.sin(w), y: MITTE.y + x * Math.sin(w) + y * Math.cos(w) };
}

export const nagler: Spiel<NaglerAufgabe, Schuss<'nagler'>> = {
  neu(zufall, zeit) {
    const rest = Array.from({ length: ECKEN }, (_, i) => i), reihe: number[] = [];
    while (rest.length > 0) reihe.push(...rest.splice(Math.floor(zufall() * rest.length), 1));
    return { art: 'nagler', ab: zeit, start: zufall(), reihe, drin: 0 };
  },
  zug(a, schuss, zeit) {
    const ecke = a.reihe[a.drin];
    if (ecke === undefined) return 'nichts';
    if (entfernt(schuss, eckenort(a, ecke, zeit)) > Z.trifft) return 'falsch';
    a.drin++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.drin >= a.reihe.length,
};
