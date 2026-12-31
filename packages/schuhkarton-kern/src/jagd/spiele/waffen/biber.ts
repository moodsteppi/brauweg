/**
 * Die Stammkanone vor dem Damm: Vier Stämme müssen quer vor das Tor, der unterste zuerst. In der Kanone dreht sich der nächste; quer liegt er nur, wenn man schießt, während er
 * gerade waagerecht steht. Sonst poltert er durch das Tor davon.
 */
import type { BiberAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, kreislauf, type Schuss } from './gemeinsam.js';

const { biber: Z } = SPIEL;

/** So steht der Stamm jetzt, in Bogenmaß; 0 und PI sind waagerecht. */
export const stammwinkel = (a: Pick<BiberAufgabe, 'ab' | 'start'>, zeit: number): number => kreislauf(a, Z.takt, zeit);
export const liegtQuer = (a: Pick<BiberAufgabe, 'ab' | 'start'>, zeit: number): boolean => Math.abs(Math.sin(stammwinkel(a, zeit))) <= Z.schief;

export const biber: Spiel<BiberAufgabe, Schuss<'biber'>> = {
  neu: (zufall, zeit) => ({ art: 'biber', ab: zeit, start: zufall(), drin: 0 }),
  zug(a, schuss, zeit) {
    if (a.drin >= Z.lagen.length) return 'nichts';
    if (!liegtQuer(a, zeit) || entfernt(schuss, { x: MITTE.x, y: Z.lagen[a.drin]! }) > Z.trifft) return 'falsch';
    a.drin++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.drin >= Z.lagen.length,
};
