/**
 * Der Dornenwerfer vor der Schneise: Links wurzeln drei Ranken, rechts warten drei Haken in der Hecke. Eine Ranke packen, quer hinüberziehen und dort loslassen, dann sitzt sie.
 * Lässt man sie früher los, schnurrt sie zurück.
 */
import type { DornenAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { entfernt, type Feldort, type Schuss } from './gemeinsam.js';

const { dornen: Z } = SPIEL;
/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-6;

export const rankenort = (a: Pick<DornenAufgabe, 'wurzeln'>, nr: number): Feldort => ({ x: Z.links, y: a.wurzeln[nr]! });
export const rankenziel = (a: Pick<DornenAufgabe, 'ziele'>, nr: number): Feldort => ({ x: Z.rechts, y: a.ziele[nr]! });

export const dornen: Spiel<DornenAufgabe, Schuss<'dornen'>> = {
  neu(zufall) {
    const rueckt = (y: number): number => y + (zufall() * 2 - 1) * Z.rueckt;
    // Über Kreuz: Nie liegen alle Haken gerade gegenüber.
    const ab = 1 + Math.floor(zufall() * (Z.ranken - 1));
    return { art: 'dornen', wurzeln: Z.hoehen.map(rueckt), ziele: Z.hoehen.map((_, i) => rueckt(Z.hoehen[(i + ab) % Z.ranken]!)), dran: Z.hoehen.map(() => false), haelt: null };
  },
  zug(a, finger, zeit) {
    const { haelt } = a;
    if (!haelt) {
      const nr = a.dran.findIndex((dran, i) => !dran && entfernt(finger, rankenort(a, i)) <= Z.greift);
      if (nr < 0) return 'nichts';
      a.haelt = { nr, um: zeit };
      return 'weiter';
    }
    a.haelt = null;
    if (zeit - haelt.um < Z.haelt - EPS || entfernt(finger, rankenziel(a, haelt.nr)) > Z.hakt) return 'weiter';
    a.dran[haelt.nr] = true;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.dran.every(Boolean),
};
