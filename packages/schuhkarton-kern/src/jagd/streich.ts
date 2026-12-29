/**
 * Streiche: An drei Stellen im Haus können die Menschen selbst etwas anstellen. Licht aus, Teller zum Klirren bringen, Wasser aufdrehen.
 * Das stört das Alien wie jede Panne, und heil wird es auch nur, wenn es hinläuft und repariert. Dafür weiß es, wo eben jemand war.
 *
 * Aktionen: { art: 'tun' } vor einer solchen Stelle, wenn sie bereit ist. Schreibt: alien.pannen. Meldet: streich, panne.
 * Bereit ist sie nicht, solange etwas kaputt ist oder das Alien repariert, und danach noch PANNE.ruhe Sekunden. Jede Stelle geht einmal je
 * Runde, alle zusammen STREICH.jeRunde-mal: Sonst käme das Alien aus den Minispielen nicht mehr heraus. Das steht in der Sicht der Menschen
 * (zusatz.streich.bereit, und vorbei, wo in dieser Runde keiner mehr geht), das Alien erfährt es nicht. Wo sie sind: STREICHE in arena.ts, Zahlen: STREICH.
 */
import { STREICHE } from './arena.js';
import { bereiteStreiche, vorbeieStreiche, vorStreich } from './tun.js';
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';
import { menschAnSitz } from './welt.js';
import { PANNE, STREICH } from './werte.js';

export const streich: RegelteilFabrik = () => {
  /** Welche Stellen schon dran waren, und seit wann das Alien Ruhe hat. */
  const war = STREICHE.map(() => false);
  let ruheSeit = 0;
  const vorbei = ({ welt }: Kontext, nr: number): boolean => war[nr]! || war.filter(Boolean).length >= STREICH.jeRunde || welt.uhr.rest <= PANNE.keineVorEnde;
  const bereit = (k: Kontext, nr: number): boolean => !vorbei(k, nr) && k.welt.alien.pannen.length === 0 && k.welt.alien.pflicht === null && k.welt.zeit >= ruheSeit + PANNE.ruhe;
  return {
    name: 'streich',
    start(_k: Kontext): void {},
    schritt({ welt }: Kontext, _dt: number): void {
      if (welt.alien.pannen.length > 0 || welt.alien.pflicht) ruheSeit = welt.zeit;
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (aktion.art !== 'tun' || !f) return false;
      const nr = vorStreich(f);
      if (nr === null || !bereit(k, nr)) return false;
      const { spiel } = STREICHE[nr]!;
      welt.alien.pannen.push({ spiel, seit: welt.zeit });
      war[nr] = true;
      f.lautBis = Math.max(f.lautBis, welt.zeit + STREICH.laut);
      k.melde({ art: 'streich', stelle: nr, mensch: f.id, x: f.x, y: f.y, z: f.z });
      k.melde({ art: 'panne', spiel });
      return true;
    },
    sicht: (k: Kontext): Teilsicht | null => ({ nurMenschen: { [bereiteStreiche]: STREICHE.map(({ nr }) => bereit(k, nr)), [vorbeieStreiche]: STREICHE.map(({ nr }) => vorbei(k, nr)) } }),
  };
};
