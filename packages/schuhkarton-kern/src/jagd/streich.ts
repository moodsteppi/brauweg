/**
 * Streiche: An drei Stellen im Haus können die Menschen selbst etwas anstellen. Licht aus, Teller zum Klirren bringen, Wasser aufdrehen.
 * Das stört das Alien wie jede Panne, und heil wird es auch nur, wenn es hinläuft und repariert. Dafür weiß es, wo eben jemand war.
 *
 * Aktionen: { art: 'tun' } vor einer solchen Stelle, wenn sie bereit ist. Schreibt: alien.pannen. Meldet: streich, panne.
 * Bereit ist sie nicht, solange dasselbe schon stört oder schon zu viel kaputt ist, und danach eine Weile nicht. Das steht in der Sicht der
 * Menschen (zusatz.streich.bereit), das Alien erfährt es nicht. Wo sie sind: STREICHE in arena.ts, Zahlen: STREICH.
 */
import { STREICHE } from './arena.js';
import { bereiteStreiche, vorStreich } from './tun.js';
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';
import { menschAnSitz } from './welt.js';
import { PANNE, STOERT, STREICH } from './werte.js';

export const streich: RegelteilFabrik = () => {
  /** Je Stelle: ab wann es wieder geht, und ob ihr Streich gerade noch wirkt. Und wann es überhaupt wieder einer sein darf. */
  const wiederUm = STREICHE.map(() => 0), wirkt = STREICHE.map(() => false);
  let naechsterUm = 0;
  const bereit = ({ welt }: Kontext, nr: number): boolean => {
    const { pannen } = welt.alien, { spiel } = STREICHE[nr]!;
    return welt.zeit >= Math.max(wiederUm[nr]!, naechsterUm) && welt.uhr.rest > PANNE.keineVorEnde && pannen.length < STREICH.hoechstens && !pannen.some((p) => STOERT[p.spiel] === STOERT[spiel]);
  };
  return {
    name: 'streich',
    start(_k: Kontext): void {},
    schritt({ welt }: Kontext, _dt: number): void {
      for (const { nr, spiel } of STREICHE) {
        const jetzt = welt.alien.pannen.some((p) => p.spiel === spiel);
        if (wirkt[nr] && !jetzt) wiederUm[nr] = welt.zeit + STREICH.pause;
        wirkt[nr] = jetzt;
      }
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (aktion.art !== 'tun' || !f) return false;
      const nr = vorStreich(f);
      if (nr === null || !bereit(k, nr)) return false;
      const { spiel } = STREICHE[nr]!;
      welt.alien.pannen.push({ spiel, seit: welt.zeit });
      wirkt[nr] = true;
      naechsterUm = welt.zeit + STREICH.abstand;
      f.lautBis = Math.max(f.lautBis, welt.zeit + STREICH.laut);
      k.melde({ art: 'streich', stelle: nr, mensch: f.id, x: f.x, y: f.y, z: f.z });
      k.melde({ art: 'panne', spiel });
      return true;
    },
    sicht: (k: Kontext): Teilsicht | null => ({ nurMenschen: { [bereiteStreiche]: STREICHE.map(({ nr }) => bereit(k, nr)) } }),
  };
};
