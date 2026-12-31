/**
 * Die Magnetkanone vor der Katzenklappe: Am Strahl hängt eine Metallplatte und schwingt hin und her, aber nicht um die Stelle, auf die man zielt, sondern ein Stück
 * daneben. Man zieht sie gegen ihren Schwung vor die Klappe und lässt los, wenn sie davor ist. Drei Platten, jede hängt anders schief.
 */
import type { MagnetAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { kreislauf, zwischen, type Schuss } from './gemeinsam.js';

const { magnet: Z } = SPIEL;

/** Wie weit neben der gezielten Stelle die Platte gerade hängt, die dran ist. */
export function pendel(a: Pick<MagnetAufgabe, 'ab' | 'platten' | 'treffer'>, zeit: number): number {
  const p = a.platten[a.treffer];
  return p ? p.versatz + Z.ausschlag * Math.sin(kreislauf({ ab: a.ab, start: p.start }, p.takt, zeit)) : 0;
}

export const magnet: Spiel<MagnetAufgabe, Schuss<'magnet'>> = {
  neu(zufall, zeit) {
    const seite = zufall() < 0.5 ? -1 : 1;
    // Abwechselnd links und rechts daneben: Sonst bliebe man nach der ersten einfach stehen.
    return { art: 'magnet', ab: zeit, treffer: 0, platten: Array.from({ length: Z.platten }, (_, i) => ({ versatz: seite * (i % 2 ? -1 : 1) * zwischen(zufall, Z.versatz), takt: zwischen(zufall, Z.takt), start: zufall() })) };
  },
  zug(a, { x }, zeit) {
    if (a.treffer >= a.platten.length) return 'nichts';
    if (Math.abs(x + pendel(a, zeit) - 0.5) > Z.trifft) return 'falsch';
    a.treffer++;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.treffer >= a.platten.length,
};
