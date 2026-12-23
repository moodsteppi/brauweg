import assert from 'node:assert/strict';
import test from 'node:test';
import type { Runde } from '../src/runde.js';
import type { Tag, WunschArt } from '../src/typen.js';
import { MOEBEL, WUENSCHE, WUNSCH } from '../src/werte.js';
import { ALIEN_SITZ, ereignisse, sek, springe } from './ablauf-hilfe.js';
import { runde, takte } from './hilfe.js';

const morgen = (menschen: 1 | 2 | 3 = 3, startwert = 7): Runde => { const r = runde(menschen, startwert); takte(r, 1); return r; };
const waehle = (r: Runde, sitz: number, ...wahl: WunschArt[]): boolean[] => wahl.map((wunsch) => r.handeln(sitz, { art: 'wunsch', wunsch }));
const FRIST = sek(WUNSCH.wahlzeit);

test('Jeder Wunsch lässt sich mit mindestens drei verschiedenen Dingen erfüllen', () => {
  for (const [wunsch, { dinge }] of Object.entries(WUENSCHE)) {
    assert.ok(new Set(dinge).size >= 3, wunsch);
    for (const d of dinge) assert.ok(MOEBEL[d], `${d} steht in MOEBEL`);
  }
});

test('Morgens stehen vier verschiedene Wünsche zur Wahl, gewählt ist noch keiner', () => {
  const { wuensche } = morgen().welt;
  assert.equal(new Set(wuensche.angebot).size, WUNSCH.angebot);
  assert.deepEqual([wuensche.gewaehlt, wuensche.erfuellt, wuensche.stimmen], [[], [], {}]);
});

test('Die Mehrheit entscheidet, sobald alle gewählt haben', () => {
  const r = morgen(), [a, b, c, d] = r.welt.wuensche.angebot as [WunschArt, WunschArt, WunschArt, WunschArt];
  waehle(r, 1, a, d);
  waehle(r, 2, b, d);
  takte(r, 5);
  assert.deepEqual(r.welt.wuensche.gewaehlt, [], 'eine fehlt noch');
  waehle(r, 3, c, b);
  takte(r, 1);
  assert.deepEqual([...r.welt.wuensche.gewaehlt].sort(), [b, d].sort());
  assert.deepEqual(r.welt.wuensche.erfuellt, [false, false]);
  assert.equal(ereignisse(r, 'wunschGewaehlt').length, 1);
  assert.deepEqual(waehle(r, 1, a), [false], 'danach ist die Wahl vorbei');
});

test('Nach der Frist gilt, was da ist: eine einzelne Stimme zählt, den Rest füllt der Zufall', () => {
  for (let startwert = 1; startwert <= 30; startwert++) {
    const r = morgen(3, startwert), stimme = r.welt.wuensche.angebot[startwert % 4]!;
    waehle(r, 2, stimme);
    takte(r, FRIST - 1);
    assert.equal(r.welt.wuensche.gewaehlt.length, 0);
    takte(r, 1);
    const { gewaehlt, angebot } = r.welt.wuensche;
    assert.equal(new Set(gewaehlt).size, WUNSCH.waehlen);
    assert.ok(gewaehlt.includes(stimme) && gewaehlt.every((w) => angebot.includes(w)));
  }
});

test('Gleichstand und keine Wahl: der Zufall, gleichmäßig und aus dem Startwert', () => {
  const zaehle = (stimmen: (r: Runde) => void): number[] => {
    const treffer = [0, 0, 0, 0];
    for (let startwert = 0; startwert < 400; startwert++) {
      const r = morgen(2, startwert);
      stimmen(r);
      takte(r, FRIST);
      for (const w of r.welt.wuensche.gewaehlt) treffer[r.welt.wuensche.angebot.indexOf(w)]!++;
    }
    return treffer;
  };
  // Je zwei von vier: im Mittel 200 von 400.
  for (const n of zaehle(() => {})) assert.ok(n > 160 && n < 240, `ohne Wahl ${n}`);
  const gleich = zaehle((r) => { const [a, b, c, d] = r.welt.wuensche.angebot; waehle(r, 1, a!, b!); waehle(r, 2, c!, d!); });
  for (const n of gleich) assert.ok(n > 160 && n < 240, `Gleichstand ${n}`);
});

test('Dieselbe Wahl nimmt die Stimme zurück; eine dritte und Fremdes gelten nicht', () => {
  const r = morgen(2), [a, b, c] = r.welt.wuensche.angebot as [WunschArt, WunschArt, WunschArt];
  assert.deepEqual(waehle(r, 1, a, b, c), [true, true, false]);
  assert.deepEqual(waehle(r, 1, a, c), [true, true]);
  assert.deepEqual(r.welt.wuensche.stimmen[0], [b, c]);
  const fremd = (Object.keys(WUENSCHE) as WunschArt[]).find((w) => !r.welt.wuensche.angebot.includes(w))!;
  assert.deepEqual(waehle(r, 2, fremd), [false]);
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'wunsch', wunsch: a }), false, 'das Alien wählt nicht mit');
  springe(r, 'nacht', 1);
  assert.deepEqual(waehle(r, 2, a), [false], 'nachts nicht');
});

test('Wer schon über der Kante ist, hält die Wahl nicht auf', () => {
  const r = runde(3);
  takte(r, 1);
  r.welt.menschen[2]!.ort = 'frei';
  const [a, b] = r.welt.wuensche.angebot as [WunschArt, WunschArt];
  waehle(r, 1, a, b); waehle(r, 2, a, b);
  takte(r, 1);
  assert.equal(r.welt.wuensche.gewaehlt.length, 2);
});

test('Was gestern galt, steht am Folgetag nicht zur Wahl', () => {
  for (let startwert = 0; startwert < 60; startwert++) {
    const r = morgen(1, startwert);
    let gestern: WunschArt[] = [];
    for (const tag of [1, 2, 3, 4] as Tag[]) {
      if (tag > 1) springe(r, 'tag', tag);
      const { angebot } = r.welt.wuensche;
      assert.equal(new Set(angebot).size, WUNSCH.angebot);
      assert.ok(!angebot.some((w) => gestern.includes(w)), `Tag ${tag}: ${angebot} nach ${gestern}`);
      takte(r, FRIST);
      gestern = [...r.welt.wuensche.gewaehlt];
      if (tag < 4) springe(r, 'nacht', tag);
    }
  }
});

test('Das Alien erfährt vor der Entscheidung nichts, auch nicht, dass gewählt wird', () => {
  const r = morgen(3), stumm = morgen(3);
  waehle(r, 1, ...r.welt.wuensche.angebot.slice(0, 2)); waehle(r, 2, r.welt.wuensche.angebot[3]!);
  takte(r, 3); takte(stumm, 3);
  assert.deepEqual(r.sichtFuer(ALIEN_SITZ), stumm.sichtFuer(ALIEN_SITZ));
  assert.deepEqual(r.sichtFuer(1).wuensche.geheim?.angebot, r.welt.wuensche.angebot);
});
