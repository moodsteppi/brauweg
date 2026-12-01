/**
 * Ansage ueber die Simulation: nur erlaubte Ansagen, reproduzierbar, im
 * Zeitbudget, und ganze Runden laufen regelkonform durch.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TISCH_BUDGET, jetztMs } from '@brauweg/game-api';

import { botAction, heuristikAktion } from '../src/bot.js';
import { DEFAULT_RULESET, makeRuleSet } from '../src/ruleset.js';
import { type RoundState, apply, createRound } from '../src/round.js';
import { suchAnsage, suchKarte } from '../src/suchbot.js';
import { viewFor } from '../src/view.js';

const SITZE = [0, 1, 2, 3];

test('Such-Ansage: erlaubt, reproduzierbar, im Budget', () => {
  for (const runde of [3, 8, 15]) {
    const st = createRound(DEFAULT_RULESET, SITZE, 0, runde, `ansage-${runde}`);
    const view = viewFor(st, st.turn);
    const faust = heuristikAktion(view);
    assert.ok(faust && faust.type === 'bid');
    const t0 = jetztMs();
    const a = suchAnsage(view, heuristikAktion, faust.tricks, TISCH_BUDGET);
    const dauer = jetztMs() - t0;
    assert.ok(a !== null && view.legalBids.includes(a), `Runde ${runde}: Ansage ${a} nicht erlaubt`);
    assert.ok(dauer < TISCH_BUDGET.zeitMs + 300, `Runde ${runde}: ${dauer.toFixed(0)} ms`);
    const budget = { zeitMs: Infinity, maxWelten: 12, minWelten: 12 };
    assert.equal(
      suchAnsage(view, heuristikAktion, faust.tricks, budget),
      suchAnsage(view, heuristikAktion, faust.tricks, budget),
    );
  }
});

test('Such-Bot: Runden mit Summen-Sperre laufen regelkonform durch', () => {
  const rs = makeRuleSet({ bidSumForbidden: true });
  for (let r = 1; r <= 10; r++) {
    let st: RoundState = createRound(rs, SITZE, r % 4, r, `voll-${r}`);
    for (let i = 0; i < 300 && st.phase !== 'finished'; i++) {
      const a = botAction(viewFor(st, st.turn), i % 2 === 0 ? 'genie' : 'anfaenger');
      assert.ok(a, `keine Aktion in ${st.phase}`);
      st = apply(st, a!);
    }
    assert.equal(st.phase, 'finished');
  }
});

test('Such-Karte: erlaubt und reproduzierbar, mitten in der Runde', () => {
  let st: RoundState = createRound(DEFAULT_RULESET, SITZE, 1, 9, 'karte-mitte');
  // Bis in den dritten Stich mit der Faustregel.
  for (let i = 0; i < 200 && !(st.phase === 'playing' && (st.stiche ?? []).length >= 2); i++) {
    st = apply(st, heuristikAktion(viewFor(st, st.turn))!);
  }
  const view = viewFor(st, st.turn);
  assert.equal(view.alleStiche.length, 2);
  const budget = { zeitMs: Infinity, maxWelten: 10, minWelten: 10 };
  const a = suchKarte(view, heuristikAktion, null, budget);
  assert.ok(a && view.legal.some((c) => c.id === a.id));
  assert.equal(suchKarte(view, heuristikAktion, null, budget)!.id, a!.id);
});

test('Alter Spielstand ohne Stichliste: die Sicht bleibt heil', () => {
  const st = createRound(DEFAULT_RULESET, SITZE, 0, 5, 'alt');
  const { stiche: _weg, ...alt } = st;
  const view = viewFor(alt as RoundState, alt.turn);
  assert.deepEqual(view.alleStiche, []);
});
