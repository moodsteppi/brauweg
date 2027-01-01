/**
 * Der Algenwerfer am Filter: fünf Schlitze auf einem Rad, das sich langsam dreht, und jeder soll zuwachsen. Der Filter saugt jeden Samen zur Mitte hin, also zielt man ein Stück weiter
 * nach außen, als der Schlitz liegt.
 */
import type { AlgenAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, type Feldort, type Schuss } from './gemeinsam.js';

const { algen: Z } = SPIEL;

/** Wo der Schlitz `nr` um diese Zeit ist. */
export const schlitzort = ({ ab, start }: Pick<AlgenAufgabe, 'ab' | 'start'>, nr: number, zeit: number): Feldort => {
  const w = 2 * Math.PI * (start + (zeit - ab) / Z.takt + nr / Z.schlitze);
  return { x: MITTE.x + Math.cos(w) * Z.rand, y: MITTE.y + Math.sin(w) * Z.rand };
};
/** Dort landet ein Samen, der hierhin geschossen wird, und dahin muss man zielen, damit er hier landet. */
export const angesaugt = (p: Feldort): Feldort => ({ x: MITTE.x + (p.x - MITTE.x) * Z.sog, y: MITTE.y + (p.y - MITTE.y) * Z.sog });
export const vorhaltAlgen = (p: Feldort): Feldort => ({ x: MITTE.x + (p.x - MITTE.x) / Z.sog, y: MITTE.y + (p.y - MITTE.y) / Z.sog });

export const algen: Spiel<AlgenAufgabe, Schuss<'algen'>> = {
  neu: (zufall, zeit) => ({ art: 'algen', ab: zeit, start: zufall(), zu: Array.from({ length: Z.schlitze }, () => false) }),
  zug(a, schuss, zeit) {
    const p = angesaugt(schuss), nr = a.zu.findIndex((_, i) => entfernt(p, schlitzort(a, i, zeit)) <= Z.trifft);
    if (nr < 0) return 'falsch';
    // In einem, der schon zu ist, wächst nichts mehr: kein Fehler, nur umsonst.
    if (a.zu[nr]) return 'nichts';
    a.zu[nr] = true;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.zu.every(Boolean),
};
