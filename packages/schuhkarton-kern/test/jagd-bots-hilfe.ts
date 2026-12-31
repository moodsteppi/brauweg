import { botAlienMit } from '../src/jagd/bots/alien.js';
import { botMenschMit } from '../src/jagd/bots/mensch.js';
import type { Staerke } from '../src/jagd/bots/werte.js';
import type { MenschWesen } from '../src/jagd/bots/wesen.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Aktion, BotKontext, Ereignis, Regelteil } from '../src/jagd/typen.js';

type Angemeldet = { teil: Regelteil<BotKontext>; k: BotKontext };
export const botsVon = (r: Runde): Angemeldet[] => (r as unknown as { bots: Angemeldet[] }).bots;
const ereignisse = (r: Runde): { ereignis: Ereignis }[] => (r as unknown as { gemerkt: { ereignis: Ereignis }[] }).gemerkt;

/** Setzt andere Bots ein. Die Runde selbst kennt keine Stärke, sie nimmt immer die mittlere, und das Wesen zieht jeder Bot selbst. */
export function mit(r: Runde, alien: Staerke, mensch: Staerke = 'mittel', wesen?: (nr: number) => Partial<MenschWesen>): Runde {
  for (const b of botsVon(r)) {
    b.teil = (b.teil.name === 'bot-alien' ? botAlienMit(alien) : botMenschMit(mensch, wesen))();
    b.teil.start(b.k);
  }
  return r;
}
/** Schreibt mit, was ein Sitz tut. */
export function mitschrift(r: Runde, sitz: number): { um: number; aktion: Aktion }[] {
  const zeilen: { um: number; aktion: Aktion }[] = [], echt = r.handeln.bind(r);
  r.handeln = (s, aktion) => {
    if (s === sitz) zeilen.push({ um: r.welt.zeit, aktion: structuredClone(aktion) });
    return echt(s, aktion);
  };
  return zeilen;
}
/** Jedes Ereignis genau einmal. */
export function lausche(r: Runde): () => Ereignis[] {
  let nr = 0;
  return () => {
    const neu = ereignisse(r).map((g) => g.ereignis).filter((e) => e.nr > nr);
    nr = Math.max(nr, ...neu.map((e) => e.nr));
    return neu;
  };
}
