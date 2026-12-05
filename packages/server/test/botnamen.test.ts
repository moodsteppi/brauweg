/**
 * Namen fuer Bots (src/botnamen.ts): fest je Tisch und Platz, am Tisch nie
 * doppelt und nie wie ein Mensch, der dort schon sitzt.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BOTNAMEN, botNamenFuer } from '../src/botnamen.js';

test('derselbe Tisch gibt denselben Plaetzen dieselben Namen', () => {
  const a = botNamenFuer('tisch-1', [1, 2, 3], ['Anna']);
  const b = botNamenFuer('tisch-1', [3, 1, 2], ['Anna']);
  assert.deepEqual([...a.entries()].sort(), [...b.entries()].sort());
  assert.equal(a.size, 3);
});

test('am Tisch heisst kein Bot wie ein anderer oder wie ein Mensch', () => {
  for (let t = 0; t < 200; t += 1) {
    const id = `tisch-${t}`;
    const mensch = botNamenFuer(id, [0], []).get(0)!;
    // Ein Mensch traegt genau den Namen, den Platz 0 sonst bekaeme — auch anders geschrieben.
    const namen = botNamenFuer(id, [0, 1, 2, 3, 4], [mensch.toUpperCase()]);
    const werte = [...namen.values()].map((n) => n.toLowerCase());
    assert.equal(new Set(werte).size, 5, id);
    assert.ok(!werte.includes(mensch.toLowerCase()), id);
  }
});

test('verschiedene Tische bekommen meist verschiedene Namen', () => {
  const erste = new Set<string>();
  for (let t = 0; t < 50; t += 1) erste.add(botNamenFuer(`t${t}`, [1], []).get(1)!);
  assert.ok(erste.size > 25, `nur ${erste.size} verschiedene Namen`);
});

test('die Liste hat keine doppelten Namen', () => {
  const klein = BOTNAMEN.map((n) => n.toLowerCase());
  assert.equal(new Set(klein).size, BOTNAMEN.length);
  assert.ok(BOTNAMEN.length >= 100);
});

test('die Namen sind kurz genug fuer die Namensschilder', () => {
  // Robin, 05.12.2026: Benutzernamen statt Vornamen. Laenger als 12 Zeichen
  // wird im Kopfband von Tafelrunde abgeschnitten.
  for (const name of BOTNAMEN) assert.ok(name.length <= 12, name);
});
