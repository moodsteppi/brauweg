/** Die Wege der Kreatur durchs Haus (KREATURNETZ), nur gerechnet: Sie selbst läuft darauf, und ein Bot, der auf ihr reitet, findet darauf zum Ausgang. */
import { KREATURNETZ } from './arena.js';
import type { Punkt } from './typen.js';

const { punkte: PUNKTE, kanten: KANTEN } = KREATURNETZ;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Von welcher Stelle geht es wohin. */
export const NACHBARN: readonly (readonly number[])[] = PUNKTE.map((_, i) => KANTEN.filter((e) => e.includes(i)).map(([a, b]) => (a === i ? b : a)));

/** Der kürzeste Weg von Stelle zu Stelle, ohne die erste. */
export function weg(von: number, nach: number): number[] {
  const bis = PUNKTE.map(() => Infinity), ueber = PUNKTE.map(() => -1), offen = new Set(PUNKTE.keys());
  bis[von] = 0;
  while (offen.size > 0) {
    const i = [...offen].reduce((a, b) => (bis[b]! < bis[a]! ? b : a));
    if (i === nach) break;
    offen.delete(i);
    for (const n of NACHBARN[i]!) { const w = bis[i]! + weit(PUNKTE[i]!, PUNKTE[n]!); if (w < bis[n]!) { bis[n] = w; ueber[n] = i; } }
  }
  const strecke: number[] = [];
  for (let i = nach; i !== von && i >= 0; i = ueber[i]!) strecke.unshift(i);
  return strecke;
}
