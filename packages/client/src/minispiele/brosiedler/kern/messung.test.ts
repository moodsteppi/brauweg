// @vitest-environment node
/**
 * Brosiedler-Kern: die Balance-Messung. Läuft nur auf Wunsch
 * (`BROSIEDLER_MESSEN=1 npx vitest run src/minispiele/brosiedler/kern/messung`),
 * weil zwei Spielstunden mit mehreren Bots eine Weile rechnen.
 *
 * Gemessen wird ein Bot der Stärke „mittel“, der wie ein Spieler
 * wirtschaftet (er baut nur über `befehl`, siehe bots.ts): Taler, Bilanz und
 * Bewohner nach 30, 60 und 120 Spielminuten, dazu, wie viele Inseln die Bots
 * zusammen halten. Die Ergebnisse stehen im Kopf von `katalog.ts`.
 */
import { describe, expect, it } from 'vitest';

import { neuesSpiel, sichtFuer, takt } from './index';

const AN = typeof process !== 'undefined' && process.env.BROSIEDLER_MESSEN === '1';

describe.runIf(AN)('Balance-Messung', () => {
  for (const [saat, bots] of [
    [7, 1],
    [13, 1],
    [21, 1],
    [13, 3],
    [21, 2],
  ] as const) {
    it(`Saat ${saat}, ${bots} Bot(s)`, () => {
      const s = neuesSpiel({ saat, bots, staerke: 'mittel', kampf: false });
      const zeilen: string[] = [];
      let tiefst = Infinity;
      for (let m = 1; m <= 120; m++) {
        takt(s, 60);
        tiefst = Math.min(tiefst, s.spieler[1].taler);
        if (m === 30 || m === 60 || m === 90 || m === 120) {
          for (let p = 1; p <= bots; p++) {
            const e = sichtFuer(s, p).eigen;
            const inseln = s.inseln.filter((i) => i.besitzer === p).length;
            zeilen.push(
              `min ${m} Bot ${p}: ${Math.round(e.taler)} Taler, ${e.bilanz >= 0 ? '+' : ''}${Math.round(e.bilanz)}/min, ` +
                `${e.bewohnerGesamt} Bewohner (${e.bewohner.bauern}/${e.bewohner.buerger}/${e.bewohner.kaufleute}/${e.bewohner.adel}), ${inseln} Inseln`,
            );
          }
        }
      }
      const frei = s.inseln.filter((i) => i.besitzer < 0);
      zeilen.push(`frei am Ende: ${frei.length} Inseln, Fruchtbarkeiten ${[...new Set(frei.flatMap((i) => i.fruchtbarkeiten))].sort().join(',')}`);
      zeilen.push(`tiefster Kassenstand Bot 1: ${Math.round(tiefst)}`);
      console.log(`Saat ${saat}, ${bots} Bot(s)\n  ` + zeilen.join('\n  '));
      expect(zeilen.length).toBeGreaterThan(0);
    }, 600000);
  }
});
