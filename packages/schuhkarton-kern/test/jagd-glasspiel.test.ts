/** Das Spiel im Glas: Fehlerlos spart es allein ein Viertel der Zeit, mehr nie, und die Hilfe von außen gilt daneben weiter. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GLAESER } from '../src/jagd/arena.js';
import { anteilImGlas, neuesGlasspiel, schlageGlas, schlagUm, zeigtStelle } from '../src/jagd/glasspiel.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Mensch, MenschId } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, GLASSPIEL, GLASWERTE, KNACKEN, KNACKFELD, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { gemeldet, handUeber, knackeBis, rundeMitAlien, takte, zeige } from './jagd-hilfe.js';

/** Trägt ihn ins Glas, wie das Alien es täte. */
function insGlas(r: Runde, id: MenschId, nr = 0): Mensch {
  const f = r.welt.menschen[id]!, g = GLAESER[nr]!;
  versetze(f, { x: g.x + 2, y: 0, z: g.z });
  handUeber(r, f);
  f.zustand = 'zappelt';
  r.welt.alien.traegt = { id, seit: r.welt.zeit };
  handUeber(r, g);
  r.schritt();
  assert.equal(f.imGlas, nr);
  zeige(r, { x: 58, z: 40 });
  return f;
}
/** Spielt mit diesem Fehler je Schlag, bis er draußen ist, und liefert die Sekunden im Glas. */
function spiele(r: Runde, wer: readonly { f: Mensch; fehler: number }[], hoechstens = 40): number {
  const [{ f }] = wer as [{ f: Mensch; fehler: number }], ab = f.imGlasSeit;
  for (let i = 0; i < hoechstens * TAKT && f.imGlas !== null; i++) {
    for (const { f: m, fehler } of wer) { const g = m.glasspiel; g?.schlaege.forEach((s, nr) => { if (s === null && Math.abs(r.welt.zeit - schlagUm(g, nr) - fehler) < DT / 2 + 1e-9) r.handeln(m.sitz, { art: 'glasschlag', stelle: nr, um: r.welt.zeit }); }); }
    r.schritt();
  }
  assert.equal(f.imGlas, null);
  return r.welt.zeit - ab;
}
const nah = (a: number, b: number, was = ''): void => assert.ok(Math.abs(a - b) <= 2 * DT + 1e-9, `${was} ${a} statt ${b}`);

test('der Plan: die Stellen liegen auf der Scheibe und nie zweimal am selben Fleck, und er ist lange vor dem Aufgehen gespielt', () => {
  for (let s = 1; s <= 30; s++) for (const n of [GLASSPIEL.stellen, GLASSPIEL.stellenAllein]) {
    const g = neuesGlasspiel(n, zufallAus(s), 10);
    assert.equal(g.stellen.length, n);
    g.stellen.forEach(([x, y], i) => {
      assert.ok(x >= GLASSPIEL.rand && x <= KNACKFELD.b - GLASSPIEL.rand && y >= GLASSPIEL.rand && y <= KNACKFELD.h - GLASSPIEL.rand);
      if (i) assert.ok(Math.hypot(x - g.stellen[i - 1]![0], y - g.stellen[i - 1]![1]) >= GLASSPIEL.abstand);
    });
    // Sonst wäre das Glas offen, bevor der letzte Schlag etwas bringen kann.
    const dauer = (n === GLASSPIEL.stellen ? GLASWERTE.dauer : GLASWERTE.alleDrin) * (1 - GLASWERTE.spart);
    assert.ok(schlagUm(g, n - 1) - g.seit + GLASSPIEL.gut < dauer, `${n} Stellen: ${schlagUm(g, n - 1) - g.seit} von ${dauer} s`);
  }
});

test('ein Schlag zählt, wenn der Ring sitzt; danebengetippt ist die Stelle verbraucht', () => {
  const neu = () => neuesGlasspiel(5, zufallAus(1), 0), g = neu(), um = schlagUm(g, 0);
  for (const [t, urteil, wert] of [[0, 'genau', 1], [GLASSPIEL.genau - 0.01, 'genau', 1], [-GLASSPIEL.gut + 0.01, 'gut', GLASSPIEL.halb], [-0.5, 'daneben', 0]] as const) {
    const h = neu();
    assert.deepEqual([schlageGlas(h, 0, um + t), h.schlaege[0]], [urteil, wert]);
    assert.equal(schlageGlas(h, 0, um), 'nichts', 'nur einmal');
  }
  assert.equal(schlageGlas(g, 0, um - GLASSPIEL.zeigt - 0.1), 'nichts', 'noch gar nicht zu sehen');
  assert.equal(schlageGlas(g, 0, um + GLASSPIEL.gut + 0.1), 'nichts', 'schon vorbei');
  for (const nr of [-1, 5, 0.5]) assert.equal(schlageGlas(g, nr, um), 'nichts');
  assert.ok(anteilImGlas(g) === 0 && anteilImGlas(null) === 0);
  for (let t = 0; t < 12; t += 0.05) assert.ok(g.stellen.filter((_, i) => zeigtStelle(g, i, t)).length <= 2, 'nie mehr als zwei zugleich');
});

test('fehlerlos spart es ein Viertel, ohne Spiel nichts, halb gut etwas dazwischen, ganz allein genauso', () => {
  for (const [menschen, dauer] of [[2, GLASWERTE.dauer], [1, GLASWERTE.alleDrin]] as const) {
    const mit = (fehler: number): number => { const r = rundeMitAlien(menschen); return spiele(r, [{ f: insGlas(r, 0), fehler }]); };
    nah(mit(99), dauer);
    nah(mit(0), dauer * (1 - GLASWERTE.spart));
    nah(mit(0.2), dauer * (1 - GLASWERTE.spart * GLASSPIEL.halb));
    nah(mit(-0.6), dauer);
  }
});

test('zu zweit im Glas zählen beide, mehr als ein Viertel wird es nie', () => {
  const r = rundeMitAlien(3), a = insGlas(r, 0), b = insGlas(r, 1);
  nah(spiele(r, [{ f: a, fehler: 0 }, { f: b, fehler: 0 }]), GLASWERTE.dauer * (1 - GLASWERTE.spart), 'beide');
  assert.deepEqual([a.glasspiel, b.glasspiel, r.welt.glaeser[0]!.risse], [null, null, 0]);
  assert.ok(gemeldet(r, 'riss').length > GLASSPIEL.stellen && gemeldet(r, 'riss').every((e) => e.gut));
});

test('die Hilfe von außen bleibt, wie sie war, auch wenn drinnen gespielt wird', () => {
  const r = rundeMitAlien(2), f = insGlas(r, 0), g = r.welt.menschen[1]!;
  versetze(g, { x: GLAESER[0]!.x + 1.4, y: 0, z: GLAESER[0]!.z });
  assert.ok(r.handeln(g.sitz, { art: 'tun' }));
  knackeBis(r, [g.sitz], () => f.imGlas === null);
  assert.deepEqual(gemeldet(r, 'befreit').map((e) => e.von), [[1]]);
  assert.ok(r.welt.zeit - f.imGlasSeit < 10);
});

test('niemand schlägt von draußen, für andere oder in der Zukunft; alle sehen die Risse, den Plan nur er selbst', () => {
  const r = rundeMitAlien(2), f = insGlas(r, 0), g = r.welt.menschen[1]!;
  assert.equal(r.handeln(g.sitz, { art: 'glasschlag', stelle: 0, um: r.welt.zeit }), false);
  assert.equal(r.handeln(0, { art: 'glasschlag', stelle: 0, um: r.welt.zeit }), false);
  const um = schlagUm(f.glasspiel!, 0);
  while (r.welt.zeit < um - 0.5) r.schritt();
  // Wer eine Zeit vorgibt, die noch nicht da ist, schlägt jetzt, und das ist zu früh. Eine alte zählt nur so weit zurück, wie eine Leitung braucht.
  assert.ok(r.handeln(f.sitz, { art: 'glasschlag', stelle: 0, um }));
  assert.equal(f.glasspiel!.schlaege[0], 0);
  const zweiter = schlagUm(f.glasspiel!, 1);
  while (r.welt.zeit < zweiter + KNACKEN.leitung - DT) r.schritt();
  assert.ok(r.handeln(f.sitz, { art: 'glasschlag', stelle: 1, um: zweiter }));
  assert.equal(f.glasspiel!.schlaege[1], 1);
  takte(r, 1);
  for (const sitz of [0, 1, 2]) assert.ok(Math.abs(r.sichtFuer(sitz).glaeser[0]!.risse - 1 / GLASSPIEL.stellen) < 1e-3, `Sitz ${sitz}`);
  assert.deepEqual([0, 1, 2].map((sitz) => r.sichtFuer(sitz).ich.glasspiel !== null), [false, true, false]);
});
