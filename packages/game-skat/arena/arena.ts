/**
 * Skat-Arena: Such-Bot gegen die alte Faustregel, Duplicate.
 *
 *     node dist/arena/arena.js --runden 100 --start 0 --ms 300
 *     node dist/arena/arena.js --runden 100 --start 0 --welten 30
 *
 * Jede Austeilung wird viermal gespielt: einmal mit drei Faustregel-Bots
 * (Bezug), dann dreimal mit dem Such-Bot auf je einem anderen Platz. Weil im
 * Skat nur der Alleinspieler Punkte schreibt, wird auf Nullsumme umgerechnet:
 * eigene Punkte minus Mittel des Tisches. Ein Verteidiger, der den
 * Alleinspieler zu Fall bringt, bekommt so seinen Anteil — wie bei der
 * Seeger-Fabian-Liste, nur ohne die 50er-Zuschlaege.
 *
 * Ausgabe: eine JSON-Zeile; zusammenzaehlen mit
 * `node ../game-doppelkopf/arena/zusammen.mjs …` (gleiches Format).
 */

import { jetztMs, setzeSuchBudget } from '@brauweg/game-api';

import { botAction, heuristikAktion } from '../src/bot.js';
import { DEFAULT_RULESET, makeRuleSet } from '../src/ruleset.js';
import { type PlayerView, type RoundState, apply, createRound, currentActor, viewFor } from '../src/round.js';
import type { PartyAction } from '../src/party.js';
import { SKAT_PARAMETER } from '../src/suchbot.js';

type Spieler = (view: PlayerView) => PartyAction | null;
const zeiten: number[] = [];
const phasenZeit: Record<string, { n: number; ms: number; max: number }> = {};

/** Stellschrauben nur fuer NEU (A/B-Vergleich, `--ab`). */
const neuParameter: Record<string, number | string> = {};
function mitNeuParametern<T>(f: () => T): T {
  const vorher = { ...SKAT_PARAMETER };
  Object.assign(SKAT_PARAMETER, neuParameter);
  try {
    return f();
  } finally {
    Object.assign(SKAT_PARAMETER, vorher);
  }
}

const NEU: Spieler = (v) => {
  const t0 = jetztMs();
  const a = mitNeuParametern(() => botAction(v, STUFE));
  const dt = jetztMs() - t0;
  if (v.phase === 'stich') zeiten.push(dt);
  const b = (phasenZeit[v.phase] ??= { n: 0, ms: 0, max: 0 });
  b.n++;
  b.ms += dt;
  b.max = Math.max(b.max, dt);
  return a;
};
const AB = process.argv.includes('--ab');
/** Bezug: die alte Faustregel — oder mit `--ab` der Such-Bot mit Grundeinstellung. */
const ALT: Spieler = (v) => (AB ? botAction(v, 'genie') : heuristikAktion(v));

const STUFE = (process.argv.includes('--stufe') ? process.argv[process.argv.indexOf('--stufe') + 1] : 'genie') as 'standard' | 'experte' | 'genie';

function arg(name: string, vorgabe: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1]! : vorgabe;
}

const rs = makeRuleSet({ ...DEFAULT_RULESET });
const statistik = { spiele: 0, neuAllein: 0, neuGewonnen: 0, altAllein: 0, altGewonnen: 0, arten: {} as Record<string, number> };

function spieleRunde(keim: string, spieler: readonly Spieler[], neuSitz: number | null): number[] | null {
  let st: RoundState = createRound(rs, 0, keim);
  for (let schritt = 0; schritt < 300; schritt++) {
    if (st.phase === 'vorbei') {
      if (st.neuGeben || !st.result) return null;
      const p = [0, 1, 2].map((s) => st.result!.punkte[s] ?? 0);
      const d = st.declarer;
      if (d !== null && st.gameType?.kind !== 'ramsch') {
        if (neuSitz === d) {
          statistik.neuAllein++;
          if (st.result.gewonnen) statistik.neuGewonnen++;
          const art = st.gameType!.kind === 'suit' ? 'farbe' : st.gameType!.kind;
          statistik.arten[art + (st.handSpiel ? '-hand' : '')] = (statistik.arten[art + (st.handSpiel ? '-hand' : '')] ?? 0) + 1;
        } else if (neuSitz === null) {
          statistik.altAllein++;
          if (st.result.gewonnen) statistik.altGewonnen++;
        }
      }
      const mittel = (p[0]! + p[1]! + p[2]!) / 3;
      return p.map((x) => x - mittel);
    }
    const seat = currentActor(st);
    if (seat === null) throw new Error(`Niemand am Zug in Phase ${st.phase}`);
    const a = spieler[seat]!(viewFor(st, seat));
    if (!a || a.type === 'weiter') throw new Error(`Keine Aktion in Phase ${st.phase}`);
    st = apply(st, seat, a);
  }
  throw new Error('Runde endet nicht');
}

function main(): void {
  const runden = Number(arg('runden', '30'));
  const start = Number(arg('start', '0'));
  const ms = Number(arg('ms', '0'));
  const welten = Number(arg('welten', '0'));
  const lies = (name: string, ziel: Record<string, number | string>) => {
    for (const p of (arg(name, '') || '').split(',').filter(Boolean)) {
      const [k, v] = p.split('=');
      ziel[k!] = Number.isNaN(Number(v)) ? v! : Number(v);
    }
  };
  lies('param', SKAT_PARAMETER as unknown as Record<string, number | string>);
  lies('neu', neuParameter);
  setzeSuchBudget(
    welten > 0
      ? { zeitMs: Number.POSITIVE_INFINITY, maxWelten: welten, minWelten: Math.min(welten, 24) }
      : { zeitMs: ms > 0 ? ms : 300, maxWelten: 200, minWelten: 24 },
  );
  const t0 = Date.now();
  let summe = 0;
  let quadrat = 0;
  let n = 0;
  let gespielt = 0;
  for (let r = start; r < start + runden; r++) {
    const keim = `skat-arena-${r}`;
    const bezug = spieleRunde(keim, [ALT, ALT, ALT], null);
    if (!bezug) continue;
    gespielt++;
    for (const platz of [0, 1, 2]) {
      const mit = spieleRunde(keim, [0, 1, 2].map((s) => (s === platz ? NEU : ALT)), platz);
      if (!mit) continue;
      const d = mit[platz]! - bezug[platz]!;
      summe += d;
      quadrat += d * d;
      n++;
    }
  }
  zeiten.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      modus: 'dup',
      start,
      runden: gespielt,
      paare: n,
      summe,
      quadrat,
      neuGesamt: summe,
      altGesamt: 0,
      zuege: zeiten.length,
      msMittel: zeiten.reduce((a, b) => a + b, 0) / Math.max(1, zeiten.length),
      msMax: zeiten[zeiten.length - 1] ?? 0,
      ms95: zeiten[Math.floor(zeiten.length * 0.95)] ?? 0,
      sekunden: (Date.now() - t0) / 1000,
      phasenZeit,
      statistik,
      param: SKAT_PARAMETER,
    }),
  );
}

main();
