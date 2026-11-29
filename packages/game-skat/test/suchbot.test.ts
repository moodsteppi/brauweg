/**
 * Der Skat-Such-Bot: Spielwert-Spiegel, legale Gaben mit allen Stufen,
 * Zeitbudget beim Reizen und im Stich.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TISCH_BUDGET, jetztMs } from '@brauweg/game-api';

import { createDeck, sumAugen } from '../src/cards.js';
import { botAction } from '../src/bot.js';
import { makeRuleSet } from '../src/ruleset.js';
import { type RoundAction, type RoundState, apply, createRound, currentActor, viewFor } from '../src/round.js';
import { alleinspielerPunkte, bewerteSpiele, skatStichEntscheidung } from '../src/suchbot.js';

const deck = createDeck();
const karten = (...keys: string[]) => keys.map((k) => deck.find((c) => `${c.suit}${c.rank}` === k)!);

test('alleinspielerPunkte spiegelt die Abrechnung', () => {
  const ohne = { hand: false, ouvert: false, schneiderAngesagt: false, schwarzAngesagt: false, reizWert: 18, faktor: 1 };
  // Kreuz-Spiel mit dem Kreuz-Buben allein: „mit 1, Spiel 2" = 24.
  const zwoelf = karten('CJ', 'CA', 'CT', 'CK', 'CQ', 'C9', 'SA', 'ST', 'HA', 'HT', 'D7', 'D8');
  assert.equal(alleinspielerPunkte({ kind: 'suit', trump: 'C' }, 61, 5, 5, zwoelf, ohne), 24);
  assert.equal(alleinspielerPunkte({ kind: 'suit', trump: 'C' }, 60, 5, 5, zwoelf, ohne), -48, 'verloren zaehlt doppelt');
  assert.equal(alleinspielerPunkte({ kind: 'suit', trump: 'C' }, 95, 7, 3, zwoelf, ohne), 36, 'Schneider: eine Stufe mehr');
  // Ueberreizt: 24 gereizt auf ein Spiel, das nur 24 wert ist, geht; 27 nicht.
  assert.ok(alleinspielerPunkte({ kind: 'suit', trump: 'C' }, 70, 6, 4, zwoelf, { ...ohne, reizWert: 27 }) < 0);
  // Null: gewonnen nur ohne Stich.
  assert.equal(alleinspielerPunkte({ kind: 'null' }, 0, 0, 10, zwoelf, ohne), 23);
  assert.equal(alleinspielerPunkte({ kind: 'null' }, 0, 1, 9, zwoelf, ohne), -46);
});

function spieleGabe(keim: string, stufen: readonly ('anfaenger' | 'standard' | 'genie')[]): RoundState {
  let s = createRound(makeRuleSet(), 0, keim);
  for (let i = 0; i < 300 && s.phase !== 'vorbei'; i++) {
    const seat = currentActor(s)!;
    const a = botAction(viewFor(s, seat), stufen[seat]);
    assert.ok(a && a.type !== 'weiter', `keine Aktion in Phase ${s.phase}`);
    s = apply(s, seat, a!);
  }
  return s;
}

test('Such-Bot: Gaben laufen regelkonform durch, Augen summieren sich zu 120', () => {
  for (let i = 0; i < 6; i++) {
    const s = spieleGabe(`such-${i}`, i % 2 === 0 ? ['genie', 'genie', 'genie'] : ['genie', 'anfaenger', 'standard']);
    assert.equal(s.phase, 'vorbei');
    if (s.neuGeben || !s.result) continue;
    if (s.gameType?.kind === 'null') continue; // Null endet mit dem ersten Stich des Alleinspielers
    const alle = [0, 1, 2].reduce((sum, seat) => sum + sumAugen([...s.gewonnen[seat]!]), 0);
    const skat = s.gameType?.kind === 'ramsch' ? 0 : sumAugen([...(s.skatGenommen ? s.gedrueckt : s.skat)]);
    assert.equal(alle + skat, 120, `Gabe ${i}`);
  }
});

test('Such-Bot: Reizen und Stich bleiben im Zeitbudget', () => {
  const s = createRound(makeRuleSet(), 0, 'budget');
  const seat = currentActor(s)!;
  const view = viewFor(s, seat);
  const t0 = jetztMs();
  bewerteSpiele(view, view.hand, 'reizen', 0, TISCH_BUDGET);
  const reizen = jetztMs() - t0;
  assert.ok(reizen < TISCH_BUDGET.zeitMs + 500, `Reizen zu langsam: ${reizen.toFixed(0)} ms`);

  // Bis in den ersten Stich spielen und dort messen.
  let st = s;
  while (st.phase !== 'stich' && st.phase !== 'vorbei') {
    const sitz = currentActor(st)!;
    st = apply(st, sitz, botAction(viewFor(st, sitz), 'anfaenger') as RoundAction);
  }
  if (st.phase !== 'stich' || st.gameType?.kind === 'ramsch') return;
  const sitz = currentActor(st)!;
  const t1 = jetztMs();
  const e = skatStichEntscheidung(viewFor(st, sitz), null, TISCH_BUDGET);
  const stich = jetztMs() - t1;
  assert.ok(e, 'Stich muss sich nachbilden lassen');
  assert.ok(stich < TISCH_BUDGET.zeitMs + 500, `Stich zu langsam: ${stich.toFixed(0)} ms`);
});
