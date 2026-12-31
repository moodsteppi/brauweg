/**
 * Die Harzspritze vor dem Kobel: Vier Fugen hat das Törchen, und aus einer davon schaut immer das Eichhörnchen heraus, alle Augenblicke aus einer anderen. Verkleben lässt sich
 * nur, wo es gerade nicht ist; spritzt man ihm auf die Nase, schüttelt es alles wieder ab.
 */
import type { HarzAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { entfernt, type Schuss } from './gemeinsam.js';

const { harz: Z } = SPIEL;

/** Aus welcher Fuge es jetzt schaut. Ist die schon zu, aus der nächsten offenen im Uhrzeigersinn; `null`: Es kommt nirgends mehr heraus. */
export function schautAus(a: Pick<HarzAufgabe, 'ab' | 'plan' | 'zu'>, zeit: number): number | null {
  const n = a.zu.length, wo = a.plan[Math.max(0, Math.floor((zeit - a.ab) / Z.takt)) % a.plan.length]!;
  for (let i = 0; i < n; i++) if (!a.zu[(wo + i) % n]) return (wo + i) % n;
  return null;
}

export const harz: Spiel<HarzAufgabe, Schuss<'harz'>> = {
  neu(zufall, zeit) {
    // Nie zweimal hintereinander aus derselben, auch nicht vom Ende zum Anfang.
    const plan: number[] = [0];
    plan[0] = Math.floor(zufall() * 4);
    while (plan.length < 12) { const da = plan[plan.length - 1]!; let nr = (da + 1 + Math.floor(zufall() * 3)) % 4; if (plan.length === 11 && nr === plan[0]) nr = [0, 1, 2, 3].find((e) => e !== da && e !== plan[0])!; plan.push(nr); }
    return { art: 'harz', ab: zeit, plan, zu: Z.fugen.map(() => false) };
  },
  zug(a, schuss, zeit) {
    if (harz.fertig(a)) return 'nichts';
    const nr = Z.fugen.findIndex((f, i) => !a.zu[i] && entfernt(schuss, f) <= Z.trifft);
    // Bleibt nur noch eine, sitzt es drinnen in der Falle und kommt dort nicht mehr heraus.
    if (nr < 0 || (schautAus(a, zeit) === nr && a.zu.filter((zu) => !zu).length > 1)) return 'falsch';
    a.zu[nr] = true;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.zu.every(Boolean),
};
