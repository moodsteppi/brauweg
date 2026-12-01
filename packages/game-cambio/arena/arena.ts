/**
 * Cambio-Arena: rechnender Bot gegen die Faustregel, Duplicate.
 *
 *     node dist/arena/arena.js --runden 500 --start 0 [--sitze 4]
 *
 * Jede Austeilung wird einmal nur mit Faustregel-Bots gespielt (Bezug) und
 * dann je einmal mit dem rechnenden Bot auf jedem Platz. Cambio zaehlt
 * Minuspunkte; gemessen wird Bezug minus neu, positiv heisst besser.
 */

import { jetztMs } from '@brauweg/game-api';

import { CAMBIO_PARAMETER, botAction, heuristikAktion } from '../src/bot.js';
import { DEFAULT_RULESET } from '../src/ruleset.js';
import { type RoundAction, type RoundState, apply, createRound, currentActor } from '../src/round.js';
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

function spiele(keim: string, sitze: number[], spieler: readonly Spieler[]): Record<number, number> | null {
  let st: RoundState = createRound(DEFAULT_RULESET, sitze, 0, keim);
  for (let i = 0; i < 2000; i++) {
    if (st.phase === 'finished') return st.result!.scores;
    const seat = currentActor(st)!;
    const a = spieler[seat]!(viewFor(st, seat));
    if (!a) throw new Error(`keine Aktion in ${st.phase}`);
    st = apply(st, a);
  }
  return null; // zieht sich ohne Ruf endlos — zaehlt nicht
}

function main(): void {
  const runden = Number(arg('runden', '200'));
  const start = Number(arg('start', '0'));
  const zahl = Number(arg('sitze', '4'));
  for (const p of (arg('param', '') || '').split(',').filter(Boolean)) {
    const [k, v] = p.split('=');
    (CAMBIO_PARAMETER as Record<string, number>)[k!] = Number(v);
  }
  const sitze = Array.from({ length: zahl }, (_x, i) => i);
  const t0 = Date.now();
  let summe = 0;
  let quadrat = 0;
  let n = 0;
  let haenger = 0;
  for (let r = start; r < start + runden; r++) {
    const keim = `cambio-arena-${r}`;
    const bezug = spiele(keim, sitze, sitze.map(() => ALT));
    if (!bezug) {
      haenger++;
      continue;
    }
    for (const platz of sitze) {
      const mit = spiele(keim, sitze, sitze.map((s) => (s === platz ? NEU : ALT)));
      if (!mit) {
        haenger++;
        continue;
      }
      const d = bezug[platz]! - mit[platz]!;
      summe += d;
      quadrat += d * d;
      n++;
    }
  }
  zeiten.sort((a, b) => a - b);
  console.log(JSON.stringify({
    modus: 'dup', start, runden, paare: n, summe, quadrat, neuGesamt: summe, altGesamt: 0, haenger,
    zuege: zeiten.length,
    msMittel: zeiten.reduce((a, b) => a + b, 0) / Math.max(1, zeiten.length),
    msMax: zeiten[zeiten.length - 1] ?? 0,
    ms95: zeiten[Math.floor(zeiten.length * 0.95)] ?? 0,
    sekunden: (Date.now() - t0) / 1000,
  }));
}

main();
