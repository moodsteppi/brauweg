/**
 * Die Badewanne läuft über. An der Armatur sitzen zwei Griffe, links warm und rechts kalt, und das Wasser drückt abwechselnd gegen einen davon: Der klappert.
 * Genau den dreht man ein Stück zu. Am anderen gedreht, spritzt es. Nach sechs guten Drehungen ist Ruhe; wer sich gar nicht zurechtfindet, dem hilft
 * nach SPIEL.wanne.laengstens der Überlauf, dann ist sie auch so leer genug.
 */
import type { SpielZug, WanneAufgabe } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { wanne: Z } = SPIEL;

export const wanne: Spiel<WanneAufgabe, Extract<SpielZug, { spiel: 'wanne' }>> = {
  neu(zufall, zeit) {
    const plan: number[] = [];
    // Nie dreimal derselbe hintereinander: Sonst drückte man blind weiter.
    for (let i = 0; i < Z.drehungen; i++) { const g = zufall() < 0.5 ? 0 : 1; plan.push(i > 1 && plan[i - 1] === g && plan[i - 2] === g ? 1 - g : g); }
    return { art: 'wanne', ab: zeit, plan, dran: 0 };
  },
  zug(a, { griff }) {
    if (wanne.fertig(a)) return 'nichts';
    if (a.plan[a.dran] !== griff) return 'falsch';
    a.dran++;
    return 'gut';
  },
  schritt(a, zeit) {
    if (wanne.fertig(a) || zeit - a.ab < Z.laengstens) return 'nichts';
    a.dran = a.plan.length;
    return 'gut';
  },
  fertig: (a) => a.dran >= a.plan.length,
};
