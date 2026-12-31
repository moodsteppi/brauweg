/**
 * Die Harzspritze am Astloch: vier Kleckse rund um den Rand, einer nach dem anderen. Dazwischen steckt das Eichhörnchen den Kopf heraus und leckt jeden frischen gleich wieder ab, also
 * wartet man, bis es drinnen ist.
 */
import type { HarzAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, type Feldort, type Schuss } from './gemeinsam.js';

const { harz: Z } = SPIEL;

/** Wo es im Takt gerade ist: Bis `guckt` schaut es heraus, danach ist es drinnen. */
export const eichtakt = ({ ab, start }: Pick<HarzAufgabe, 'ab' | 'start'>, zeit: number): number => { const t = (start + (zeit - ab) / Z.takt) % 1; return t < 0 ? t + 1 : t; };
export const guckt = (a: Pick<HarzAufgabe, 'ab' | 'start'>, zeit: number): boolean => eichtakt(a, zeit) < Z.guckt;
/** Stelle 0 ist rechts oben, dann im Uhrzeigersinn. */
export const harzstelle = (nr: number): Feldort => { const w = (2 * Math.PI * nr) / Z.stellen - Math.PI / 4; return { x: MITTE.x + Math.cos(w) * Z.rand, y: MITTE.y + Math.sin(w) * Z.rand }; };

export const harz: Spiel<HarzAufgabe, Schuss<'harz'>> = {
  neu(zufall, zeit) {
    const rest = Array.from({ length: Z.stellen }, (_, i) => i), reihe: number[] = [];
    while (rest.length > 0) reihe.push(...rest.splice(Math.floor(zufall() * rest.length), 1));
    return { art: 'harz', ab: zeit, start: zufall(), reihe, drin: 0 };
  },
  zug(a, schuss, zeit) {
    const nr = a.reihe[a.drin];
    if (nr === undefined) return 'nichts';
    if (guckt(a, zeit) || entfernt(schuss, harzstelle(nr)) > Z.trifft) return 'falsch';
    a.drin++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.drin >= a.reihe.length,
};
