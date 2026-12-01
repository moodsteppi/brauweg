/**
 * Arena: Bots spielen tausende Runden gegeneinander — gemessen, nicht gefuehlt.
 *
 * Aufruf (nach `npx tsc -p .` im Paket):
 *
 *     node dist/arena/arena.js --modus dup --runden 200 --start 0 --ms 300
 *     node dist/arena/arena.js --modus duo --runden 200 --start 0 --welten 40
 *
 * **dup (Duplicate):** Jede Austeilung wird fuenfmal gespielt — einmal mit
 * vier alten Genies (Bezug), dann viermal mit dem neuen Bot auf je einem
 * anderen Platz und drei alten Genies daneben. Gemessen wird je Platz der
 * Unterschied zum Bezug: Was der neue Bot auf Platz 2 mit denselben Karten
 * mehr holt als der alte Genie auf Platz 2. Kartenglueck faellt so heraus,
 * und weil die Parteien im Doppelkopf an den Karten haengen und nicht am
 * Platz, ist das die ehrliche Form.
 *
 * **duo:** Zwei Standard-Bots gegen zwei starke Bots, auf beiden Platzpaaren
 * (0+2 / 1+3), einmal mit dem neuen und einmal mit dem alten Genie als
 * „starke" Seite. Gemessen: mittlere Punkte je Runde der starken Bots.
 *
 * Die Ausgabe ist eine JSON-Zeile — mehrere Laeufe mit verschiedenem
 * `--start` lassen sich parallel fahren und hinterher zusammenzaehlen
 * (`arena/zusammen.mjs`).
 */

import { setzeSuchBudget, jetztMs } from '@brauweg/game-api';

import { botAction, heuristikAktion } from '../src/bot.js';
import { DEFAULT_RULESET, makeRuleSet } from '../src/ruleset.js';
import {
  type PlayerView,
  type RoundState,
  apply,
  createRound,
  currentActor,
  vorbehaltOffen,
  viewFor,
} from '../src/round.js';
import type { PartyAction } from '../src/party.js';
import { SUCH_PARAMETER } from '../src/suchbot.js';

type Spieler = (view: PlayerView) => PartyAction | null;

const zeiten: number[] = [];
const vorbehaltZeiten: number[] = [];
const proRest: Record<number, { n: number; ms: number; max: number }> = {};

/** Stellschrauben nur fuer NEU (A/B-Vergleich, `--ab`). */
const neuParameter: Record<string, number | boolean> = {};
function mitNeuParametern<T>(f: () => T): T {
  const vorher = { ...SUCH_PARAMETER };
  Object.assign(SUCH_PARAMETER, neuParameter);
  try {
    return f();
  } finally {
    Object.assign(SUCH_PARAMETER, vorher);
  }
}

const NEU: Spieler = (v) => {
  const t0 = jetztMs();
  const a = mitNeuParametern(() => botAction(v, 'genie'));
  if (v.phase === 'vorbehalt') vorbehaltZeiten.push(jetztMs() - t0);
  if (v.phase === 'playing') {
    const dt = jetztMs() - t0;
    zeiten.push(dt);
    const rest = Math.ceil((Object.values(v.handCounts).reduce((x, y) => x + y, 0) + v.currentTrick.length) / 4);
    const b = (proRest[rest] ??= { n: 0, ms: 0, max: 0 });
    b.n++;
    b.ms += dt;
    if (dt > b.max) b.max = dt;
  }
  return a;
};
const AB = process.argv.includes('--ab');
/** Bezug: der alte Genie (Kartenzaehler) — oder mit `--ab` der Such-Bot mit Grundeinstellung. */
const ALT: Spieler = (v) => (AB ? botAction(v, 'genie') : heuristikAktion(v, 'genie'));
const STANDARD: Spieler = (v) => heuristikAktion(v, 'standard');

function arg(name: string, vorgabe: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1]! : vorgabe;
}

const SITZE = [0, 1, 2, 3];
const rs = makeRuleSet({ ...DEFAULT_RULESET });

/** Spielt eine Runde. Null bei Neugeben (Schmeissen, Armut ohne Abnehmer). */
function spieleRunde(keim: string, spieler: readonly Spieler[]): Record<number, number> | null {
  let st: RoundState = createRound(rs, SITZE, 0, keim);
  for (let schritt = 0; schritt < 400; schritt++) {
    if (st.phase === 'finished') return st.result!.scores;
    if (st.phase === 'redeal') return null;
    let seat = currentActor(st);
    if (seat === null) seat = vorbehaltOffen(st)[0] ?? null;
    if (seat === null) throw new Error(`Niemand am Zug in Phase ${st.phase}`);
    const a = spieler[seat]!(viewFor(st, seat));
    if (!a || a.type === 'weiter') throw new Error(`Keine Aktion in Phase ${st.phase}`);
    st = apply(st, a);
  }
  throw new Error('Runde endet nicht');
}

function main(): void {
  const modus = arg('modus', 'dup');
  const runden = Number(arg('runden', '50'));
  const start = Number(arg('start', '0'));
  const ms = Number(arg('ms', '0'));
  const welten = Number(arg('welten', '0'));
  // `--param` gilt fuer alle Such-Bots, `--neu` nur fuer den Herausforderer.
  const lies = (name: string, ziel: Record<string, number | boolean>) => {
    for (const p of (arg(name, '') || '').split(',').filter(Boolean)) {
      const [k, v] = p.split('=');
      ziel[k!] = v === 'true' ? true : v === 'false' ? false : Number.isNaN(Number(v)) ? (v as unknown as number) : Number(v);
    }
  };
  lies('param', SUCH_PARAMETER as unknown as Record<string, number | boolean>);
  lies('neu', neuParameter);
  setzeSuchBudget(
    welten > 0
      ? { zeitMs: Number.POSITIVE_INFINITY, maxWelten: welten, minWelten: Math.min(welten, 24) }
      : { zeitMs: ms > 0 ? ms : 300, maxWelten: 200, minWelten: 24 },
  );

  const t0 = Date.now();
  let gespielt = 0;
  if (modus === 'dup') {
    let summe = 0;
    let quadrat = 0;
    let n = 0;
    let neuGesamt = 0;
    let altGesamt = 0;
    for (let r = start; r < start + runden; r++) {
      const keim = `arena-${r}`;
      const bezug = spieleRunde(keim, [ALT, ALT, ALT, ALT]);
      if (!bezug) continue;
      gespielt++;
      for (const platz of SITZE) {
        const spieler = SITZE.map((s) => (s === platz ? NEU : ALT));
        const mit = spieleRunde(keim, spieler);
        if (!mit) continue;
        const d = mit[platz]! - bezug[platz]!;
        summe += d;
        quadrat += d * d;
        n++;
        neuGesamt += mit[platz]!;
        altGesamt += bezug[platz]!;
      }
    }
    zeiten.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        modus,
        start,
        runden: gespielt,
        paare: n,
        summe,
        quadrat,
        neuGesamt,
        altGesamt,
        zuege: zeiten.length,
        msMittel: zeiten.reduce((a, b) => a + b, 0) / Math.max(1, zeiten.length),
        msMax: zeiten[zeiten.length - 1] ?? 0,
        ms95: zeiten[Math.floor(zeiten.length * 0.95)] ?? 0,
        sekunden: (Date.now() - t0) / 1000,
        vorbehaltMsMax: Math.max(0, ...vorbehaltZeiten),
        vorbehaltMsMittel: vorbehaltZeiten.reduce((a, b) => a + b, 0) / Math.max(1, vorbehaltZeiten.length),
        param: SUCH_PARAMETER,
        proRest: process.env.ARENA_REST ? proRest : undefined,
      }),
    );
    return;
  }

  // duo: Standard-Paar gegen starkes Paar, beide Platzpaare, neu und alt.
  const ergebnis = { neu: 0, alt: 0, n: 0 };
  for (let r = start; r < start + runden; r++) {
    const keim = `arena-${r}`;
    for (const stark of [[0, 2], [1, 3]]) {
      const neu = spieleRunde(keim, SITZE.map((s) => (stark.includes(s) ? NEU : STANDARD)));
      const alt = spieleRunde(keim, SITZE.map((s) => (stark.includes(s) ? ALT : STANDARD)));
      if (!neu || !alt) continue;
      ergebnis.neu += (neu[stark[0]!]! + neu[stark[1]!]!) / 2;
      ergebnis.alt += (alt[stark[0]!]! + alt[stark[1]!]!) / 2;
      ergebnis.n++;
    }
    gespielt++;
  }
  zeiten.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      modus,
      start,
      runden: gespielt,
      ...ergebnis,
      zuege: zeiten.length,
      msMittel: zeiten.reduce((a, b) => a + b, 0) / Math.max(1, zeiten.length),
      msMax: zeiten[zeiten.length - 1] ?? 0,
      ms95: zeiten[Math.floor(zeiten.length * 0.95)] ?? 0,
      sekunden: (Date.now() - t0) / 1000,
      param: SUCH_PARAMETER,
    }),
  );
}

main();
