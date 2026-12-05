/**
 * EasyPoker-Arena: eine Bot-Stufe gegen eine andere.
 *
 *     node dist/arena/arena.js --partien 100 --start 0 [--sitze 4] [--stufe genie] [--gegen anfaenger] [--modus holdem]
 *
 * Jede Partie wird zweimal mit derselben Saat gespielt: einmal sitzen die
 * neuen Bots auf den geraden Plaetzen, einmal auf den ungeraden. Gemessen
 * wird der Jetonstand am Ende, neu minus alt je Bot. Der Bot wuerfelt selbst
 * (Bluffs), die Saat legt nur die Karten fest — ein Rest Rauschen bleibt.
 */

import type { BotLevel } from '@brauweg/game-api';

import { easypoker } from '../src/adapter.js';
import { POKER_PARAMETER, botZug } from '../src/bot.js';
import { DEFAULT_REGELN, type PokerModus } from '../src/regeln.js';
import type { EasyPokerSicht } from '../src/sicht.js';

function arg(name: string, vorgabe: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1]! : vorgabe;
}

function main(): void {
  const partien = Number(arg('partien', '50'));
  const start = Number(arg('start', '0'));
  const sitze = Number(arg('sitze', '4'));
  const stufe = arg('stufe', 'genie') as BotLevel;
  const gegen = arg('gegen', 'anfaenger') as BotLevel;
  const modus = arg('modus', 'holdem') as PokerModus;
  for (const p of (arg('param', '') || '').split(',').filter(Boolean)) {
    const [k, v] = p.split('=');
    (POKER_PARAMETER as Record<string, number | boolean>)[k!] = v === 'true' ? true : v === 'false' ? false : Number(v);
  }
  const runden = easypoker.meta.suggestedRounds(sitze)[0] ?? 20;
  let summe = 0;
  let quadrat = 0;
  let n = 0;
  for (let r = start; r < start + partien; r++) {
    let diff = 0;
    for (const versatz of [0, 1]) {
      const neu = (s: number) => s % 2 === versatz;
      let partie = easypoker.createParty({ config: { ...DEFAULT_REGELN, modus }, seats: sitze, rounds: runden, seed: 7000 + r });
      for (let schritt = 0; schritt < 20000 && !easypoker.isFinished(partie); schritt++) {
        const sitz = easypoker.currentActor(partie);
        if (sitz === null) {
          partie = easypoker.advanceInterlude!(partie);
          continue;
        }
        const sicht = easypoker.viewFor(partie, sitz) as EasyPokerSicht;
        const aktion = neu(sitz) ? botZug(sicht, stufe) : botZug(sicht, gegen);
        partie = easypoker.act(partie, sitz, aktion);
      }
      const ende = easypoker.viewFor(partie, 0) as EasyPokerSicht;
      for (let s = 0; s < sitze; s++) diff += (neu(s) ? 1 : -1) * (ende.jetons[s] ?? 0);
    }
    // Je Bot und Partie: Unterschied durch Zahl der Bots je Seite und zwei Durchgaenge.
    const d = diff / (2 * Math.ceil(sitze / 2));
    summe += d;
    quadrat += d * d;
    n++;
  }
  const m = summe / n;
  console.log(JSON.stringify({ partien: n, mittel: m, fehler: Math.sqrt((quadrat / n - m * m) / n), sitze, stufe, gegen, modus, startJetons: DEFAULT_REGELN.startJetons }));
}

main();
