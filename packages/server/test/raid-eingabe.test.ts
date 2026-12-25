/** Eingaben des Raids (src/realtime/raid-eingabe.ts): Ehrliches bleibt, wie es war, Falsches faellt weg. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Eingabe } from '@brauweg/raid-kern/protokoll';

import { eingabeLesen } from '../src/realtime/raid-eingabe.js';

/** Jedes Feld belegt: Fehlt der Pruefung eines, kaeme es beim Spiel nie an. */
const VOLL: Required<Eingabe> = {
  seq: 7, vor: 1, seit: -0.5, blick: 1.5, rennen: true, springen: false, rutschen: true, zielen: true, schuss: true,
  zielA: 0, zielS: 1, zielG: 2, zielK: 3, zielSeite: -1, sicht: 60, zsicht: 80,
  nutzen: true, wechseln: false, nachladen: true, heilen: true, werfen: true, wurfArt: 1, platz: 2, versteck: true, lager: true, bauen: 3,
  ablegen: [1, 2, 3, 4], umsetzen: [1, 2, 3], lagern: [1, 2, 3, 4, 5, 6],
};

test('eine ehrliche Eingabe kommt unveraendert durch, ob voll oder knapp', () => {
  assert.deepEqual(eingabeLesen(VOLL), VOLL);
  const knapp = { seq: 1, vor: 0, seit: 0, blick: 0, rennen: false, springen: false };
  assert.deepEqual(eingabeLesen(knapp), knapp);
});

test('Felder falscher Art fallen weg, der Rest bleibt', () => {
  const gift = { valueOf: 1, toString: 1 };
  assert.deepEqual(eingabeLesen({ seq: 1, blick: 0, platz: gift, bauen: '3', lagern: 5, ablegen: [1, gift, 2], fremd: 1 }), {
    seq: 1, blick: 0, ablegen: [1, undefined, 2],
  });
});

test('ohne brauchbares seq oder blick zaehlt die Eingabe nicht', () => {
  for (const v of [null, 5, 'x', [], {}, { seq: 1 }, { blick: 0 }, { seq: '1', blick: 0 }, { seq: 1, blick: 1e300 }]) {
    assert.equal(eingabeLesen(v), null);
  }
});
