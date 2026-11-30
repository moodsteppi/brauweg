/**
 * Zauberer-Arena: Ansage ueber die Simulation gegen die Faustregel, Duplicate.
 *
 *     node dist/arena/arena.js --runden 200 --start 0 --ms 300
 *
 * Jede Austeilung (Rundennummer 1–15, vier Spieler) wird fuenfmal gespielt:
 * einmal nur mit Faustregel-Bots (Bezug), dann viermal mit dem Such-Bot auf je
 * einem anderen Platz. Gemessen wird der Unterschied der eigenen Punkte
 * gegenueber dem Bezug auf demselben Platz mit denselben Karten.
 */

import { jetztMs, setzeSuchBudget } from '@brauweg/game-api';

import { botAction, heuristikAktion } from '../src/bot.js';
import { WIZARD_PARAMETER } from '../src/suchbot.js';
import { DEFAULT_RULESET } from '../src/ruleset.js';
import { type RoundAction, type RoundState, apply, createRound } from '../src/round.js';
import { type PlayerView, viewFor } from '../src/view.js';

type Spieler = (v: PlayerView) => RoundAction | null;
const zeiten: number[] = [];
const NEU: Spieler = (v) => {
  const t0 = jetztMs();
  const a = botAction(v, STUFE);
  zeiten.push(jetztMs() - t0);
  return a;
};
const ALT: Spieler = (v) => heuristikAktion(v);

const STUFE = (process.argv.includes('--stufe') ? process.argv[process.argv.indexOf('--stufe') + 1] : 'genie') as 'standard' | 'experte' | 'genie';

function arg(name: string, vorgabe: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1]! : vorgabe;
}

const SITZE = [0, 1, 2, 3];

function spiele(keim: string, runde: number, dealer: number, spieler: readonly Spieler[]): Record<number, number> {
  let st: RoundState = createRound(DEFAULT_RULESET, SITZE, dealer, runde, keim);
  for (let i = 0; i < 500 && st.phase !== 'finished'; i++) {
    const a = spieler[st.turn]!(viewFor(st, st.turn));
    if (!a) throw new Error(`keine Aktion in ${st.phase}`);
    st = apply(st, a);
  }
  return st.result!.scores;
}

function main(): void {
  const runden = Number(arg('runden', '50'));
  const start = Number(arg('start', '0'));
  const ms = Number(arg('ms', '300'));
  setzeSuchBudget({ zeitMs: ms, maxWelten: 200, minWelten: 24 });
  for (const p of (arg('param', '') || '').split(',').filter(Boolean)) {
    const [k, v] = p.split('=');
    (WIZARD_PARAMETER as Record<string, number | boolean>)[k!] = v === 'true' ? true : v === 'false' ? false : Number(v);
  }
  const t0 = Date.now();
  let summe = 0;
  let quadrat = 0;
  let n = 0;
  for (let r = start; r < start + runden; r++) {
    const runde = 1 + (r % 15);
    const dealer = r % 4;
    const keim = `wizard-arena-${r}`;
    const bezug = spiele(keim, runde, dealer, [ALT, ALT, ALT, ALT]);
    for (const platz of SITZE) {
      const mit = spiele(keim, runde, dealer, SITZE.map((s) => (s === platz ? NEU : ALT)));
      const d = mit[platz]! - bezug[platz]!;
      summe += d;
      quadrat += d * d;
      n++;
    }
  }
  zeiten.sort((a, b) => a - b);
  console.log(JSON.stringify({
    modus: 'dup', start, runden, paare: n, summe, quadrat, neuGesamt: summe, altGesamt: 0,
    zuege: zeiten.length,
    msMittel: zeiten.reduce((a, b) => a + b, 0) / Math.max(1, zeiten.length),
    msMax: zeiten[zeiten.length - 1] ?? 0,
    ms95: zeiten[Math.floor(zeiten.length * 0.95)] ?? 0,
    sekunden: (Date.now() - t0) / 1000,
  }));
}

main();
