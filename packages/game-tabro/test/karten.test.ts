import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KARTEN } from '../src/index.js';

const klein = (s: string): string => s.toLocaleLowerCase('de');

test('mindestens 300 Karten, kein Begriff doppelt', () => {
  assert.ok(KARTEN.length >= 300, `nur ${KARTEN.length}`);
  assert.equal(new Set(KARTEN.map((k) => klein(k.begriff))).size, KARTEN.length);
});

test('jede Karte: fünf verschiedene verbotene Wörter, der Begriff ist nicht dabei', () => {
  for (const k of KARTEN) {
    assert.equal(new Set(k.verboten.map(klein)).size, 5, k.begriff);
    assert.equal(k.verboten.length, 5, k.begriff);
    for (const wort of k.verboten) {
      assert.ok(wort.trim() === wort && wort.length > 1, `${k.begriff}: „${wort}"`);
      assert.ok(!klein(wort).includes(klein(k.begriff)), `${k.begriff} steckt in „${wort}"`);
    }
  }
});

test('jugendfrei: kein Alkohol, kein gesperrter Name', () => {
  const sperre = /\b(bier|wein|sekt|schnaps|wodka|rum|likör|cocktail|alkohol|betrunken|kater|zigarette|rauchen|droge\w*|sex\w*|nackt|lea|tabu)\b/i;
  for (const k of KARTEN) {
    for (const wort of [k.begriff, ...k.verboten]) assert.ok(!sperre.test(wort), `${k.begriff}: ${wort}`);
  }
});
