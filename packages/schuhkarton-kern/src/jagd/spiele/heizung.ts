/**
 * Jemand hat am Kessel zu weit aufgedreht, und jetzt klopft es in allen Rohren: In vier Steigrohren steht das heiße Wasser verschieden hoch. Zwischen je zweien sitzt ein Ventil, und
 * wer es aufdreht, lässt ein Stück aus dem volleren Rohr in das leerere hinüber, nie umgekehrt. Stehen alle vier gleich hoch, ist Ruhe. Eine Sackgasse gibt es nicht: Irgendein Ventil
 * führt immer näher heran (`hilft`).
 */
import type { HeizungAufgabe, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { heizung: Z } = SPIEL;

/** So viel muss durch jedes Ventil noch nach rechts, negativ: nach links. */
const fehlt = (rohre: readonly number[]): number[] => {
  const aus: number[] = [];
  for (const h of rohre.slice(0, -1)) aus.push((aus.at(-1) ?? 0) + h - Z.soll);
  return aus;
};
/** So viele Drehungen braucht es mindestens noch. */
export const drehungenBis = (rohre: readonly number[]): number => fehlt(rohre).reduce((n, f) => n + Math.abs(f), 0);
/** Die Ventile, an denen es gerade in die richtige Richtung fließt. */
export const hilft = (rohre: readonly number[]): number[] => fehlt(rohre).flatMap((f, i) => (f !== 0 && Math.sign(f) === Math.sign(rohre[i]! - rohre[i + 1]!) ? [i] : []));

/** Jede Stellung, die weder zu leicht noch zu lang ist und in der höchstens ein Rohr schon stimmt. */
const ANFAENGE: readonly (readonly number[])[] = (() => {
  const mengen = Array.from({ length: 2 * Z.soll + 1 }, (_, i) => i - Z.soll), aus: number[][] = [];
  for (const a of mengen) for (const b of mengen) for (const c of mengen) {
    const rohre = [Z.soll + a, Z.soll - a + b, Z.soll - b + c, Z.soll - c], n = drehungenBis(rohre);
    if (n >= Z.drehungen.von && n <= Z.drehungen.bis && rohre.every((h) => h >= 0 && h <= Z.voll) && rohre.filter((h) => h === Z.soll).length <= 1) aus.push(rohre);
  }
  return aus;
})();

export const heizung: Spiel<HeizungAufgabe, Extract<SpielZug, { spiel: 'heizung' }>> = {
  neu: (zufall) => ({ art: 'heizung', rohre: [...ANFAENGE[Math.floor(zufall() * ANFAENGE.length)]!] }),
  zug({ rohre }, { ventil }) {
    const [a, b] = [rohre[ventil], rohre[ventil + 1]];
    if (a === undefined || b === undefined || a === b) return 'nichts';
    const vorher = drehungenBis(rohre), nachRechts = a > b ? 1 : -1;
    rohre[ventil] = a - nachRechts;
    rohre[ventil + 1] = b + nachRechts;
    return drehungenBis(rohre) < vorher ? 'gut' : 'weiter';
  },
  schritt: () => 'nichts',
  fertig: ({ rohre }) => rohre.every((h) => h === Z.soll),
};
