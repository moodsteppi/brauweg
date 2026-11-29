/**
 * Der Such-Bot (Stufe Genie): Spielwert, Determinismus, Zeitbudget, und dass
 * er auf echten Partien nur legale Zuege macht.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TISCH_BUDGET, jetztMs } from '@brauweg/game-api';

import { botAction, heuristikKarte } from '../src/bot.js';
import { makeRuleSet } from '../src/ruleset.js';
import { type RoundState, apply, createRound, currentActor, vorbehaltOffen, viewFor } from '../src/round.js';
import { sitzWert, suchEntscheidung } from '../src/suchbot.js';
import { NO_ANNOUNCEMENTS } from '../src/scoring.js';

const SITZE = [0, 1, 2, 3];

test('sitzWert folgt der Abrechnung', () => {
  const ohne = NO_ANNOUNCEMENTS;
  assert.equal(sitzWert(121, ohne, true, false), 1, 'Re mit 121 gewinnt einfach');
  assert.equal(sitzWert(121, ohne, false, false), -1);
  assert.equal(sitzWert(120, ohne, false, false), 2, 'Kontra mit 120: gewonnen, gegen die Alten');
  assert.equal(sitzWert(151, ohne, true, false), 2, 'keine 90');
  assert.equal(sitzWert(151, { ...ohne, re: true }, true, false), 4, 'Re verdoppelt');
  assert.equal(sitzWert(151, ohne, true, true), 6, 'der Solist kassiert dreifach');
  // Re sagt keine 90 an und schafft nur 140: verloren, Kontra braucht nur 90.
  assert.ok(sitzWert(140, { ...ohne, re: true, reAbsage: 1 }, true, false) < 0);
});

/** Spielt bis zu einer Lage, in der Sitz `seat` im Stich am Zug ist. */
function lageBis(keim: string, stich: number): RoundState {
  const rs = makeRuleSet({ solos: [], hochzeit: false, armut: false });
  let st = createRound(rs, SITZE, 0, keim);
  for (let i = 0; i < 400; i++) {
    if (st.phase === 'playing' && st.tricks.length >= stich && currentActor(st) !== null) return st;
    let seat = currentActor(st);
    if (seat === null) seat = vorbehaltOffen(st)[0] ?? null;
    if (seat === null) break;
    const a = botAction(viewFor(st, seat), 'standard');
    if (!a || a.type === 'weiter') break;
    st = apply(st, a);
  }
  return st;
}

test('Such-Bot: gleiche Sicht, gleiche Karte (kein Zufall ausser der Sicht)', () => {
  for (const keim of ['a', 'b', 'c']) {
    const st = lageBis(keim, 3);
    const seat = currentActor(st)!;
    const view = viewFor(st, seat);
    const budget = { zeitMs: Infinity, maxWelten: 20, minWelten: 20 };
    const e1 = suchEntscheidung(view, heuristikKarte(view, 'genie'), budget);
    const e2 = suchEntscheidung(view, heuristikKarte(view, 'genie'), budget);
    assert.ok(e1 && e2, 'Normalspiel muss sich nachbilden lassen');
    assert.equal(e1!.karte.id, e2!.karte.id);
    assert.ok(view.legal.some((c) => c.id === e1!.karte.id), 'nur legale Karten');
  }
});

test('Such-Bot: haelt das Zeitbudget am Tisch ein', () => {
  // Der teuerste Zug ist das Anspiel zum ersten Stich (zwoelf Karten, tiefe
  // Suche). Budget 300 ms; eine Stichprobe darf darueber hinausragen, die
  // Grenze hier laesst Luft fuer langsame Prueflaeufe.
  const st = lageBis('zeit', 0);
  const seat = currentActor(st)!;
  const view = viewFor(st, seat);
  const t0 = jetztMs();
  const e = suchEntscheidung(view, null, TISCH_BUDGET);
  const dauer = jetztMs() - t0;
  assert.ok(e);
  assert.ok(dauer < TISCH_BUDGET.zeitMs + 400, `zu langsam: ${dauer.toFixed(0)} ms`);
});

test('Such-Bot: der letzte Stich ist eindeutig', () => {
  const st = lageBis('ende', 11);
  const seat = currentActor(st)!;
  const view = viewFor(st, seat);
  const e = suchEntscheidung(view, null);
  assert.ok(e);
  assert.equal(view.legal.length, 1);
  assert.equal(e!.karte.id, view.legal[0]!.id);
});
