import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FERNSEHER, MOEBEL, STATIONEN, STREICHE } from '../src/jagd/arena.js';
import { KRACHMACHER, grobeRichtung } from '../src/jagd/krach.js';
import type { Runde } from '../src/jagd/runde.js';
import { streicheAus, vorStreich } from '../src/jagd/tun.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, KRACH, PANNE, STREICH, TAKT, WEG } from '../src/jagd/werte.js';
import { gemeldet, handUeber, repariere, rundeMitAlien, takte } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

const TV = STREICHE[FERNSEHER]!;
const geht = (r: Runde): boolean => streicheAus(r.sichtFuer(1))[FERNSEHER]!.bereit, vorbei = (r: Runde): boolean => streicheAus(r.sichtFuer(1))[FERNSEHER]!.vorbei;
const laeuft = (r: Runde): boolean => r.welt.pannen.some((p) => p.spiel === 'fernseher');
/** Eine Runde, in der von allein nichts dazwischenkommt; der Erste steht vor dem Knopf. */
function davor(): Runde {
  const r = rundeMitAlien(2);
  handUeber(r, { x: 60, z: 12 });
  bis(r, () => r.welt.pannen.length > 0);
  r.welt.pannen = [];
  versetze(r.welt.menschen[0]!, TV);
  return bis(r, geht);
}
function an(r = davor()): Runde {
  versetze(r.welt.menschen[0]!, TV);
  assert.equal(r.handeln(1, { art: 'tun' }), true);
  return bis(r, laeuft);
}
/** Das Alien geht hin und drückt auf den Ausknopf, so schnell es geht. Wie lange war es damit beschäftigt? */
function aus(r: Runde): number {
  const ab = r.welt.zeit;
  assert.equal(repariere(r, 'fernseher'), true);
  bis(r, () => stufe(r) === 'weg');
  assert.equal(r.handeln(0, { art: 'spiel', nr: 1, zug: { spiel: 'fernseher' } }), true);
  bis(r, () => stufe(r) === null);
  return r.welt.zeit - ab;
}

test('anmachen kann ihn nur, wer auf der Bank steht, vor dem Knopf', () => {
  const r = davor(), f = r.welt.menschen[0]!;
  assert.equal(TV.y, MOEBEL.find((m) => m.art === 'fernsehbank')!.y);
  assert.equal(vorStreich(f), FERNSEHER);
  // Davor auf dem Boden kommt man nicht hin.
  versetze(f, { x: TV.x, y: 0, z: 41.7 });
  assert.equal(vorStreich(f), null);
  assert.equal(r.handeln(1, { art: 'tun' }), false);
});

test('läuft er, hört das Alien immer wieder, aus welcher Richtung, und sonst nichts; wer nah dran ist, weiß es ohnehin', () => {
  const r = an(), { alien } = r.welt, laerm = (): number[] => gemeldet(r, 'laerm').map((e) => e.richtung), richtung = grobeRichtung(alien.hand, TV, 0);
  takte(r, 4 * KRACH.droehnt.alle * TAKT);
  assert.ok(laerm().length >= 4, `${laerm()}`);
  assert.deepEqual([...new Set(laerm())], [richtung]);
  // Jemand tritt auf die Ente: Er ist laut, aber das geht im Getöse unter.
  const vorher = laerm().length, f = r.welt.menschen[1]!, ente = KRACHMACHER.find((k) => k.art === 'ente')!, war = gemeldet(r, 'krach').length;
  versetze(f, { x: ente.x - 0.8, y: 0, z: ente.z });
  for (let i = 0; i < TAKT; i++) { r.handeln(2, { art: 'laufen', x: 1, z: 0, springen: false }); r.schritt(); }
  assert.equal(gemeldet(r, 'krach').length, war + 1);
  assert.ok(laerm().length <= vorher + 1 && laerm().every((x) => x === richtung));
  // Horchen geht auch nicht.
  alien.horchPause = 0;
  assert.equal(r.handeln(0, { art: 'horchen' }), false);
  handUeber(r, STATIONEN.fernseher);
  const nah = laerm().length;
  takte(r, 3 * KRACH.droehnt.alle * TAKT);
  assert.equal(laerm().length, nah);
});

test('ein Druck auf den Ausknopf, und es ist still: Das Alien ist gleich wieder da, und eine Belohnung gibt es dafür nicht', () => {
  const r = an(), dauer = aus(r);
  assert.ok(Math.abs(dauer - (WEG.dauer.geht + WEG.knopf + WEG.dauer.kommt)) < 0.25, `${dauer} s`);
  assert.deepEqual([laeuft(r), r.welt.streiche.length], [false, 0], 'als wäre nichts gewesen');
  assert.equal(gemeldet(r, 'spielFertig').at(-1)!.schnell, false);
  const still = gemeldet(r, 'laerm').length;
  takte(r, 3 * KRACH.droehnt.alle * TAKT);
  assert.equal(gemeldet(r, 'laerm').length, still);
});

test('ohne den Druck läuft er weiter, und ein zweiter bewirkt nichts', () => {
  const r = an();
  repariere(r, 'fernseher');
  bis(r, () => stufe(r) === 'weg');
  takte(r, 3 * TAKT);
  assert.deepEqual([stufe(r), laeuft(r)], ['weg', true]);
  const drueck = (nr: number): boolean => r.handeln(0, { art: 'spiel', nr, zug: { spiel: 'fernseher' } });
  assert.deepEqual([drueck(1), drueck(2)], [true, false]);
});

test('er geht wieder an, aber mit Ruhe dazwischen und nicht öfter als vorgesehen; die anderen Sabotagen kostet das keine', () => {
  const r = davor();
  for (let n = 1; n <= STREICH.fernseher; n++) {
    assert.deepEqual([geht(r), vorbei(r)], [true, false], `${n}. Mal`);
    an(r);
    aus(r);
    assert.equal(geht(r), false, 'erst einmal Ruhe');
    r.welt.uhr.dauer = r.welt.zeit + 200;
    takte(r, Math.round((PANNE.ruhe + 1) / DT));
  }
  assert.deepEqual([geht(r), vorbei(r)], [false, true]);
  r.welt.pannen = [];
  assert.deepEqual(streicheAus(r.sichtFuer(1)).map((s) => s.vorbei), [false, false, false, true, false, false, false, false]);
});
