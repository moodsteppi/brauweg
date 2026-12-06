/**
 * Startpause vor dem ersten Botzug (06.12.2026).
 *
 * Bei Mememory zog der Bot mit dem Plattformtakt (0,8 s), waehrend der Client
 * das Brett noch aufbaute — seine erste Karte war kaum zu sehen. Das Modul
 * nennt deshalb `meta.startpauseMs`, und die Laufzeit wartet vor dem ERSTEN
 * Zug so lange. Danach gilt wieder der normale Takt, und in Tests (Takt 0)
 * gibt es gar keine Pause.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mememory } from '@brauweg/game-mememory';

import { botWarteMs } from '../src/runtime/party.js';

test('vor dem ersten Zug wartet der Bot die Startpause des Moduls', () => {
  assert.equal(botWarteMs(800, 800, 2500, true), 2500);
});

test('danach gilt wieder der Takt der Plattform', () => {
  assert.equal(botWarteMs(800, 800, 2500, false), 800);
});

test('ohne Startpause im Modul aendert sich nichts', () => {
  assert.equal(botWarteMs(800, 800, undefined, true), 800);
});

test('steht die Laufzeit auf 0 (Tests), entfaellt die Startpause', () => {
  assert.equal(botWarteMs(0, 0, 2500, true), 0);
});

test('die Startpause verkuerzt nie', () => {
  assert.equal(botWarteMs(800, 800, 100, true), 800);
});

test('Mememory nennt eine Startpause und benannte Bots', () => {
  assert.ok((mememory.meta.startpauseMs ?? 0) >= 2000);
  assert.equal(mememory.meta.botsMitNamen, true);
});
