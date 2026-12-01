import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bogen, anzahl, VOLL } from '../src/wertung.js';

test('perfektes Spiel: zwölf Strikes ergeben 300, fünf Durchgänge 150', () => {
  const b = bogen(Array(12).fill(10), 10);
  assert.equal(b.gesamt, 300);
  assert.equal(b.fertig, true);
  assert.deepEqual(b.durchgaenge[9]!.zeichen, ['X', 'X', 'X']);
  assert.equal(bogen(Array(7).fill(10), 5).gesamt, 150);
});

test('nur Neunen ohne Spare: 90', () => {
  const b = bogen(Array(10).fill(0).flatMap(() => [9, 0]), 10);
  assert.equal(b.gesamt, 90);
  assert.equal(b.durchgaenge[0]!.zeichen.join(''), '9-');
});

test('Spare zählt den nächsten Wurf, Strike die nächsten zwei', () => {
  // 7/ | X | 3 4 | ...
  const b = bogen([7, 3, 10, 3, 4], 10);
  assert.equal(b.durchgaenge[0]!.summe, 20);
  assert.equal(b.durchgaenge[1]!.summe, 37);
  assert.equal(b.durchgaenge[2]!.summe, 44);
  assert.equal(b.gesamt, 44);
  assert.deepEqual(b.durchgaenge[0]!.zeichen, ['7', '/']);
});

test('offene Summe bleibt null, bis die Zusatzwürfe da sind', () => {
  const b = bogen([10, 10], 10);
  assert.equal(b.durchgaenge[0]!.summe, null);
  assert.equal(b.durchgaenge[1]!.summe, null);
  assert.equal(b.gesamt, 0);
  assert.equal(b.laufend, 2);
  assert.equal(b.stehenVorher, 10);
});

test('laufender Durchgang: zweiter Wurf auf die stehen gebliebenen', () => {
  const b = bogen([6], 10);
  assert.equal(b.laufend, 0);
  assert.equal(b.wurfImDurchgang, 1);
  assert.equal(b.stehenVorher, 4);
});

test('letzter Durchgang: Spare bringt einen dritten Wurf auf frische Kegel', () => {
  const w = [...Array(18).fill(0), 4, 6];
  let b = bogen(w, 10);
  assert.equal(b.fertig, false);
  assert.equal(b.stehenVorher, 10);
  assert.equal(b.wurfImDurchgang, 2);
  b = bogen([...w, 10], 10);
  assert.equal(b.fertig, true);
  assert.equal(b.gesamt, 20);
  assert.deepEqual(b.durchgaenge[9]!.zeichen, ['4', '/', 'X']);
});

test('letzter Durchgang: Strike, dann 7 und 3 ist ein Spare im Bonus', () => {
  const w = [...Array(18).fill(0), 10, 7];
  const b = bogen(w, 10);
  assert.equal(b.stehenVorher, 3);
  const f = bogen([...w, 3], 10);
  assert.deepEqual(f.durchgaenge[9]!.zeichen, ['X', '7', '/']);
  assert.equal(f.gesamt, 20);
  assert.throws(() => bogen([...w, 4], 10));
});

test('letzter Durchgang ohne Spare endet nach zwei Würfen', () => {
  const b = bogen([...Array(18).fill(0), 3, 4], 10);
  assert.equal(b.fertig, true);
  assert.equal(b.gesamt, 7);
  assert.throws(() => bogen([...Array(18).fill(0), 3, 4, 1], 10));
});

test('unmögliche Würfe werden abgewiesen', () => {
  assert.throws(() => bogen([7, 4], 10));
  assert.throws(() => bogen([11], 10));
  assert.throws(() => bogen([-1], 10));
  assert.throws(() => bogen([2.5], 10));
});

test('Maximum: was mit lauter Strikes noch ginge', () => {
  assert.equal(bogen([], 10).maximal, 300);
  assert.equal(bogen([9, 0], 10).maximal, 9 + 270);
  assert.equal(bogen([9, 1], 10).maximal, 20 + 270);
  assert.equal(bogen([...Array(18).fill(0), 3, 4], 10).maximal, 7);
});

test('Bitmaske: zehn Kegel', () => {
  assert.equal(anzahl(VOLL), 10);
  assert.equal(anzahl(0b101), 2);
  assert.equal(anzahl(0), 0);
});
