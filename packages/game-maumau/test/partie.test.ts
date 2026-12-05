import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { BotLevel } from '@brauweg/game-api';

import {
  type Aktion,
  type Partie,
  type Runde,
  BLATT,
  STANDARD_REGELN,
  karteZu,
  maumau,
  neueRunde,
  rundeHandeln,
  rundenFuer,
} from '../src/index.js';

function partie(sitze = 3, seed = 7, botSeats: number[] = []): Partie {
  return maumau.createParty({ config: STANDARD_REGELN, seats: sitze, rounds: rundenFuer(sitze), seed, botSeats });
}

function durchspielen(p: Partie, stufe: BotLevel = 'standard', grenze = 5000): Partie {
  for (let i = 0; i < grenze && !maumau.isFinished(p); i++) {
    const sitz = maumau.currentActor(p);
    if (sitz === null) {
      p = maumau.advanceInterlude!(p);
      continue;
    }
    const zug = maumau.botAction(maumau.viewFor(p, sitz), stufe);
    assert.ok(
      maumau.legalActions(p, sitz).some((a) => JSON.stringify(a) === JSON.stringify(zug)),
      `Bot-Zug ${JSON.stringify(zug)} ist nicht unter den erlaubten`,
    );
    p = maumau.act(p, sitz, zug);
  }
  return p;
}

const id = (schl: string): number => BLATT.find((k) => `${k.suit}${k.rank}` === schl)!.id;

/** Eine Runde mit festen Händen für Regeltests. */
function runde(haende: string[][], oben: string, stapel: string[] = ['C9', 'S9', 'H9']): Runde {
  return {
    ...neueRunde(haende.length, haende.length - 1, () => 0.5),
    haende: haende.map((h) => h.map(id)),
    ablage: [id(oben)],
    stapel: stapel.map(id),
    amZug: 0,
  };
}

const p3 = partie(3);

test('Geben: fünf Karten je Person, eine offene, die Startkarte ist keine Sonderkarte', () => {
  for (let seed = 1; seed < 40; seed++) {
    const r = neueRunde(5, 4, (() => { let x = seed; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); })());
    const alle = [...r.haende.flat(), ...r.stapel, ...r.ablage];
    assert.equal(alle.length, 32);
    assert.equal(new Set(alle).size, 32);
    assert.ok(r.haende.every((h) => h.length === 5));
    assert.ok(!['7', '8', 'J'].includes(karteZu(r.ablage[0]!).rank));
  }
});

test('Gelegt wird nach Farbe oder Wert, der Bube passt auf alles außer auf einen Buben', () => {
  const r = runde([['HK', 'C7', 'SJ', 'D9'], ['CA'], ['CK']], 'H9');
  const aktionen = maumau.legalActions({ ...p3, runde: r }, 0).map((a) => JSON.stringify(a));
  assert.ok(aktionen.includes(JSON.stringify({ type: 'karte', karte: id('HK') })), 'Farbe passt');
  assert.ok(aktionen.includes(JSON.stringify({ type: 'karte', karte: id('D9') })), 'Wert passt');
  assert.ok(!aktionen.includes(JSON.stringify({ type: 'karte', karte: id('C7') })), 'passt nicht');
  assert.equal(aktionen.filter((a) => a.includes(`"karte":${id('SJ')}`)).length, 4, 'Bube mit vier Wünschen');
  assert.ok(aktionen.includes(JSON.stringify({ type: 'ziehen' })));
});

test('Sieben: die nächste zieht zwei, eine Sieben gibt weiter und macht vier daraus', () => {
  let r = runde([['H7', 'CA'], ['S7', 'CK'], ['DK', 'DQ']], 'H9', ['C9', 'S9', 'D9', 'DA', 'DT']);
  r = rundeHandeln(r, 0, { type: 'karte', karte: id('H7') }, p3);
  assert.equal(r.ziehen, 2);
  assert.equal(r.amZug, 1);
  assert.deepEqual(maumau.legalActions({ ...p3, runde: r }, 1).map((a) => a.type), ['karte', 'ziehen']);
  r = rundeHandeln(r, 1, { type: 'karte', karte: id('S7') }, p3);
  assert.equal(r.ziehen, 4);
  r = rundeHandeln(r, 2, { type: 'ziehen' }, p3);
  assert.equal(r.haende[2]!.length, 6);
  assert.equal(r.ziehen, 0);
  assert.equal(r.amZug, 0);
});

test('Acht: die nächste Person setzt aus; zu zweit ist man gleich wieder dran', () => {
  const r3 = rundeHandeln(runde([['H8', 'CA'], ['CK'], ['DK']], 'H9'), 0, { type: 'karte', karte: id('H8') }, p3);
  assert.equal(r3.amZug, 2);
  const p2 = partie(2);
  const r2 = rundeHandeln(runde([['H8', 'CA'], ['CK']], 'H9'), 0, { type: 'karte', karte: id('H8') }, p2);
  assert.equal(r2.amZug, 0);
});

test('Bube wünscht: danach gilt nur die gewünschte Farbe', () => {
  let r = runde([['HJ', 'CA'], ['CK', 'S9', 'D9'], ['DK']], 'H9');
  assert.throws(() => rundeHandeln(r, 0, { type: 'karte', karte: id('HJ') }, p3));
  r = rundeHandeln(r, 0, { type: 'karte', karte: id('HJ'), wunsch: 'S' }, p3);
  assert.equal(r.wunsch, 'S');
  const legal = maumau.legalActions({ ...p3, runde: r }, 1).filter((a): a is Extract<Aktion, { type: 'karte' }> => a.type === 'karte');
  assert.deepEqual(legal.map((a) => a.karte), [id('S9')]);
});

test('Ziehen: passt die Karte, darf man sie legen oder passen; sonst ist gleich die nächste dran', () => {
  let r = runde([['CA', 'D8'], ['CK'], ['DK']], 'H9', ['HK', 'C9']);
  r = rundeHandeln(r, 0, { type: 'ziehen' }, p3);
  assert.equal(r.gezogen, id('HK'));
  assert.deepEqual(maumau.legalActions({ ...p3, runde: r }, 0), [{ type: 'karte', karte: id('HK') }, { type: 'passen' }]);
  r = rundeHandeln(r, 0, { type: 'passen' }, p3);
  assert.equal(r.amZug, 1);
  r = rundeHandeln(runde([['CA'], ['CK'], ['DK']], 'H9', ['C8']), 0, { type: 'ziehen' }, p3);
  assert.equal(r.gezogen, null);
  assert.equal(r.amZug, 1);
});

test('Leerer Stapel: die Ablage bis auf die oberste Karte wird neu gemischt', () => {
  let r = runde([['CA', 'D8'], ['CK'], ['DK']], 'H9', []);
  r = { ...r, ablage: [id('S7'), id('C9'), id('H9')] };
  r = rundeHandeln(r, 0, { type: 'ziehen' }, p3);
  assert.deepEqual(r.ablage, [id('H9')]);
  assert.equal(r.haende[0]!.length, 3);
  assert.equal(r.gemischt, 1);
});

test('Wer zuerst keine Karte hat, gewinnt die Runde; die anderen schreiben ihre Reste auf', () => {
  const p = { ...p3, runde: runde([['H8'], ['CJ', 'CA'], ['D7']], 'H9') };
  const nach = maumau.act(p, 0, { type: 'karte', karte: id('H8') });
  assert.equal(nach.pause, true);
  assert.deepEqual(nach.verlauf[0]!.strafe, [0, 31, 7]);
  assert.deepEqual(nach.punkte, [0, 31, 7]);
  assert.deepEqual(maumau.standings(nach).map((s) => s.place), [1, 3, 2]);
});

test('Bots spielen zu zweit bis zu fünft jede Partie zu Ende, auf jeder Stufe', () => {
  for (const sitze of [2, 3, 4, 5]) {
    for (const stufe of ['anfaenger', 'standard', 'experte'] as const) {
      const p = durchspielen(partie(sitze, 11 + sitze, Array.from({ length: sitze }, (_, s) => s)), stufe);
      assert.ok(maumau.isFinished(p), `${sitze} Sitze, ${stufe}`);
      assert.equal(p.verlauf.length, rundenFuer(sitze));
      assert.ok(p.verlauf.every((e) => e.strafe.filter((x) => x === 0).length >= 1));
    }
  }
});

test('Die Sicht verrät keine fremde Hand, erst die Abrechnung zeigt die Reste', () => {
  const p = partie(3);
  const sicht = maumau.viewFor(p, 1);
  assert.equal(sicht.hand.length, 5);
  assert.deepEqual(sicht.anzahl, [5, 5, 5]);
  assert.ok(!JSON.stringify(sicht).includes('haende'));
  assert.equal(maumau.spectatorView!(p).hand.length, 0);
});

test('Ein Spielstand übersteht Speichern und Laden', () => {
  const p = durchspielen(partie(4), 'standard', 30);
  const zurueck = maumau.deserialize(JSON.parse(JSON.stringify(maumau.serialize(p))));
  assert.deepEqual(zurueck, p);
});
