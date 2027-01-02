import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { BotLevel } from '@brauweg/game-api';

import { type Partie, BLATT, STANDARD_REGELN, punkte, schwimmen } from '../src/index.js';

const id = (schl: string): number => BLATT.find((k) => `${k.suit}${k.rank}` === schl)!.id;

function partie(sitze = 3, seed = 7, botSeats: number[] = [], config = {}): Partie {
  return schwimmen.createParty({ config: { ...STANDARD_REGELN, ...config }, seats: sitze, rounds: 1, seed, botSeats });
}

function durchspielen(p: Partie, stufe: BotLevel = 'standard', grenze = 20000): Partie {
  for (let i = 0; i < grenze && !schwimmen.isFinished(p); i++) {
    const sitz = schwimmen.currentActor(p);
    if (sitz === null) {
      p = schwimmen.advanceInterlude!(p);
      continue;
    }
    const zug = schwimmen.botAction(schwimmen.viewFor(p, sitz), stufe);
    assert.ok(schwimmen.legalActions(p, sitz).some((a) => JSON.stringify(a) === JSON.stringify(zug)), JSON.stringify(zug));
    p = schwimmen.act(p, sitz, zug);
  }
  return p;
}

test('Punkte: beste Farbe, Drilling 30½, drei Asse nach Hausregel', () => {
  assert.equal(punkte([id('HA'), id('HK'), id('H10')], 'feuer'), 31);
  assert.equal(punkte([id('HA'), id('SK'), id('H7')], 'feuer'), 18);
  assert.equal(punkte([id('H8'), id('S8'), id('C8')], 'feuer'), 30.5);
  assert.equal(punkte([id('HA'), id('SA'), id('CA')], 'feuer'), 31);
  assert.equal(punkte([id('HA'), id('SA'), id('CA')], 'verlust'), 0);
  assert.equal(punkte([id('HA'), id('SA'), id('CA')], 'drilling'), 30.5);
});

test('Geben: drei Karten je Person, drei in der Mitte, alle verschieden', () => {
  const p = partie(4);
  const alle = [...p.haende.flat(), ...p.mitte, ...p.stapel];
  assert.equal(alle.length, 32);
  assert.equal(new Set(alle).size, 32);
  assert.ok(p.haende.every((h) => h.length === 3));
});

test('Die Sicht verrät keine fremde Hand, erst die Abrechnung', () => {
  const p = partie(3);
  const sicht = schwimmen.viewFor(p, 1);
  assert.equal(sicht.hand.length, 3);
  assert.ok(!JSON.stringify(sicht).includes('haende'));
  assert.equal(schwimmen.spectatorView!(p).hand.length, 0);
});

test('Klopfen: alle anderen ziehen noch einmal, dann verliert der Schwächste', () => {
  let p = partie(3, 3);
  // Feste Hände: Sitz 1 klopft mit 21, Sitz 2 hat 7.
  p = { ...p, phase: 'zug', dran: 1, klopfer: null, haende: [[id('C10'), id('S8'), id('D7')], [id('HA'), id('H10'), id('S7')], [id('C7'), id('S9'), id('D8')]], mitte: [id('SQ'), id('DQ'), id('CQ')] };
  p = schwimmen.act(p, 1, { type: 'klopfen' });
  p = schwimmen.act(p, 2, { type: 'passen' });
  assert.equal(p.phase, 'zug');
  p = schwimmen.act(p, 0, { type: 'passen' });
  assert.equal(p.phase, 'wertung');
  assert.deepEqual(p.wertung!.verluste, [0, 0, 1]);
  assert.equal(schwimmen.currentActor(p), null);
});

test('Eine 31 kostet alle anderen ein Leben, nicht nur den Schwächsten', () => {
  let p = partie(3, 3);
  // Sitz 0 holt sich die Herz-Zehn zur 31. Sitz 1 hat 21, Sitz 2 nur 9.
  p = { ...p, phase: 'zug', dran: 0, klopfer: null, haende: [[id('HA'), id('HK'), id('C10')], [id('SA'), id('S10'), id('D7')], [id('C7'), id('S9'), id('D8')]], mitte: [id('H10'), id('DQ'), id('CQ')] };
  p = schwimmen.act(p, 0, { type: 'tausch', eigen: 2, mitte: 0 });
  assert.equal(p.phase, 'wertung');
  assert.equal(p.wertung!.grund, 'einunddreissig');
  assert.deepEqual(p.wertung!.punkte, [31, 21, 9]);
  assert.deepEqual(p.wertung!.verluste, [0, 1, 1]);
  assert.deepEqual(p.leben, [3, 2, 2]);
});

test('Bots spielen zu zweit bis zu neunt eine Partie zu Ende, bis einer übrig bleibt', () => {
  for (const sitze of [2, 3, 4, 6, 9]) {
    for (const stufe of ['anfaenger', 'standard', 'experte'] as const) {
      for (const config of [{}, { asse: 'verlust' as const, geberwahl: true }]) {
        const p = durchspielen(partie(sitze, 5 + sitze, Array.from({ length: sitze }, (_, s) => s), config), stufe);
        assert.ok(schwimmen.isFinished(p), `${sitze} ${stufe}`);
        assert.equal(p.leben.filter((l) => l >= 0).length, 1);
        assert.equal(schwimmen.standings(p).filter((s) => s.place === 1).length, 1);
      }
    }
  }
});

test('Menschen am Tisch: Abrechnung wartet auf „Weiter“ von allen', () => {
  let p = partie(2, 9);
  p = { ...p, phase: 'zug', dran: 0, haende: [[id('HA'), id('HK'), id('H9')], [id('C7'), id('S8'), id('D9')]], mitte: [id('H10'), id('SQ'), id('DQ')] };
  p = schwimmen.act(p, 0, { type: 'tausch', eigen: 2, mitte: 0 });
  assert.equal(p.wertung!.grund, 'einunddreissig');
  assert.deepEqual(schwimmen.legalActions(p, 1), [{ type: 'weiter' }]);
  p = schwimmen.act(p, 0, { type: 'weiter' });
  assert.equal(p.phase, 'wertung');
  p = schwimmen.act(p, 1, { type: 'weiter' });
  assert.equal(p.phase === 'zug' || p.phase === 'wertung', true);
  assert.equal(p.runde, 2);
});

test('Zwei Abrechnungen hintereinander tragen verschiedene Merkmale', () => {
  // Eine Partie zu neunt suchen, in der zweimal nacheinander schon beim Geben eine 31 liegt.
  let erste: Partie | null = null;
  let zweite: Partie | null = null;
  for (let seed = 1; seed <= 20000 && zweite === null; seed++) {
    const p = partie(9, seed);
    if (p.phase !== 'wertung') continue;
    const danach = schwimmen.advanceInterlude!(p);
    if (danach.phase === 'wertung') [erste, zweite] = [p, danach];
  }
  assert.ok(erste && zweite, 'keine passende Partie gefunden');
  assert.equal(schwimmen.interludeMs!(zweite), 7_000);
  assert.notEqual(schwimmen.interludeKey!(zweite), schwimmen.interludeKey!(erste));

  // „Weiter“ verlängert die laufende Abrechnung nicht.
  const getippt = schwimmen.act(erste, 0, { type: 'weiter' });
  assert.equal(getippt.phase, 'wertung');
  assert.equal(schwimmen.interludeKey!(getippt), schwimmen.interludeKey!(erste));

  // Ein spätes „Weiter“ gilt nur der Abrechnung, die weggetippt wurde.
  assert.equal(schwimmen.act(zweite, 0, { type: 'weiter', runde: erste.runde }), zweite);
  assert.deepEqual(schwimmen.act(zweite, 0, { type: 'weiter', runde: zweite.runde }).weiter, [0]);
});

test('Ein spätes „Weiter“ beendet die Schlussabrechnung nicht', () => {
  const schluss: Partie = { ...partie(3), phase: 'ende' };
  assert.equal(schwimmen.act(schluss, 0, { type: 'weiter' }), schluss);
  assert.equal(schwimmen.act(schluss, 0, { type: 'weiter', runde: schluss.runde }), schluss);
  assert.equal(schwimmen.advanceInterlude!(schluss).fertig, true);
});

test('Ein Spielstand übersteht Speichern und Laden', () => {
  const p = partie(4);
  assert.deepEqual(schwimmen.deserialize(JSON.parse(JSON.stringify(schwimmen.serialize(p)))), p);
});

test('Geberwahl: die zweite Hand bleibt verdeckt, bis entschieden ist (Tom, 06.12.2026)', () => {
  let p = partie(3, 4, [], { geberwahl: true });
  assert.equal(p.phase, 'geberwahl');
  const geber = p.dran;
  const erste = [...p.haende[geber]!];
  const zweite = [...p.mitte];
  for (const sitz of [0, 1, 2]) {
    const sicht = schwimmen.viewFor(p, sitz);
    assert.deepEqual(sicht.mitte, [], `Sitz ${sitz} sieht die zweite Hand nicht`);
    assert.equal(sicht.mitteVerdeckt, 3);
    // Keine Karte der zweiten Hand steht irgendwo in der Sicht (Hand, Mitte, Abrechnung).
    const ids = [...sicht.hand, ...sicht.mitte].map((k) => k.id);
    assert.ok(!zweite.some((id) => ids.includes(id)), `Sitz ${sitz}`);
    assert.equal(sicht.wertung, null);
  }
  assert.deepEqual(schwimmen.viewFor(p, geber).hand.map((k) => k.id).sort(), [...erste].sort());
  // Blind die zweite nehmen: Sie ist jetzt die Hand, die erste liegt offen in der Mitte.
  p = schwimmen.act(p, geber, { type: 'geberwahl', zweite: true });
  if (p.phase === 'zug') {
    assert.deepEqual([...p.haende[geber]!].sort(), [...zweite].sort());
    assert.deepEqual([...schwimmen.viewFor(p, 1).mitte.map((k) => k.id)].sort(), [...erste].sort());
  }
});

test('Geberwahl: der Bot entscheidet ohne die verdeckte Hand', () => {
  const p = partie(2, 6, [0, 1], { geberwahl: true });
  const sicht = schwimmen.viewFor(p, p.dran);
  const zug = schwimmen.botAction(sicht, 'standard');
  assert.equal(zug.type, 'geberwahl');
});

test('Der Platz steht fest, wenn jemand raus ist oder die Schlussabrechnung steht', () => {
  const p = partie(3);
  assert.deepEqual([0, 1, 2].map((s) => schwimmen.platzFest!(p, s)), [false, false, false]);
  assert.deepEqual([0, 1, 2].map((s) => schwimmen.platzFest!({ ...p, leben: [0, -1, 3] }, s)), [false, true, false]);
  assert.equal(schwimmen.platzFest!({ ...p, leben: [0, -1, -1], phase: 'ende' }, 0), true);
});
