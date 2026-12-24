/**
 * Die Bremse des Kartfunks gegen eine gestellte Uhr. Dass das Gateway sie
 * auch benutzt, prüft kartfunk.test.ts.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FUNK_ANFANG, funkBremse, type FunkStand } from '../src/realtime/funkbremse.js';

const BEGINN = 1_000_000;

/** Schickt zu jeder Zeit einen Funk und zählt, was durchkommt. */
function schicke(stand: FunkStand, zeiten: readonly number[]): { durch: number; stand: FunkStand } {
  let durch = 0;
  for (const zeit of zeiten) {
    const ergebnis = funkBremse(stand, zeit);
    stand = ergebnis.stand;
    if (ergebnis.durch) durch += 1;
  }
  return { durch, stand };
}

const aufEinmal = (anzahl: number, zeit: number): number[] => Array.from({ length: anzahl }, () => zeit);

test('Funkbremse: von sechzig Funken auf einmal kommen genau acht durch', () => {
  assert.equal(schicke(FUNK_ANFANG, aufEinmal(60, BEGINN)).durch, 8);
});

test('Funkbremse: das leere Guthaben wächst alle 25 ms um einen Funk, höchstens auf acht', () => {
  const { stand: leer } = schicke(FUNK_ANFANG, aufEinmal(60, BEGINN));
  for (const [nachMs, erwartet] of [[0, 0], [24, 0], [25, 1], [49, 1], [50, 2], [200, 8], [60_000, 8]] as const) {
    assert.equal(schicke(leer, aufEinmal(60, BEGINN + nachMs)).durch, erwartet, `nach ${nachMs} ms`);
  }
});

test('Funkbremse: verworfene Funke schieben das Nachfüllen nicht vor sich her', () => {
  const { stand: leer } = schicke(FUNK_ANFANG, aufEinmal(60, BEGINN));
  // Jede Millisekunde einer: Die Zeit seit dem letzten Auffüllen muss trotzdem zusammenkommen.
  const zeiten = Array.from({ length: 1000 }, (_, i) => BEGINN + 1 + i);
  assert.equal(schicke(leer, zeiten).durch, 40);
});

test('Funkbremse: planmäßige 30 Funke je Sekunde kommen alle an', () => {
  const zeiten = Array.from({ length: 300 }, (_, i) => BEGINN + Math.round((i * 1000) / 30));
  assert.equal(schicke(FUNK_ANFANG, zeiten).durch, 300);
});
