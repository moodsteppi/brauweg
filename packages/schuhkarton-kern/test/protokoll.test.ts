import assert from 'node:assert/strict';
import test from 'node:test';
import { Eingabepuffer } from '../src/bewegung.js';
import { leseAktion, rolleVon, sichtErgaenzen, Sichtsender } from '../src/protokoll.js';
import type { Sicht } from '../src/typen.js';
import { runde } from './hilfe.js';

test('leseAktion lässt nur saubere Aktionen durch', () => {
  assert.deepEqual(leseAktion({ art: 'laufen', x: 3, z: 4, folge: 5, extra: 1 }), { art: 'laufen', x: 0.6, z: 0.8, folge: 5 });
  assert.deepEqual(leseAktion({ art: 'hand', x: 1e9, y: -5, z: -1e9, greift: true }), { art: 'hand', x: 29, y: 0, z: -8, greift: true });
  assert.deepEqual(leseAktion({ art: 'schenken', wunsch: 'weich', ding: 'sofa' }), { art: 'schenken', wunsch: 'weich', ding: 'sofa' });
  for (const schlecht of [
    null, 1, 'laufen', [], {}, { art: 'fliegen' }, { art: 'laufen', x: NaN, z: 0 }, { art: 'laufen', x: 1 }, { art: 'laufen', x: 1, z: 0, folge: 0 },
    { art: 'laufen', x: 1, z: 0, folge: 1.5 }, { art: 'laufen', x: Infinity, z: 0 }, { art: 'halten' }, { art: 'zeichen', zeichen: 'schimpfen' },
    { art: 'wunsch', wunsch: 'toString' }, { art: 'schenken', wunsch: 'weich', ding: 'schrank' }, { art: 'pruefen', moebel: -1 },
    { art: 'pruefen', moebel: '3' }, { art: 'kippen', richtung: 2 }, { art: 'wand', wand: 'hinten', hoch: true }, { art: 'hand', x: 1, y: 1, z: 1 },
  ]) assert.equal(leseAktion(schlecht), null, JSON.stringify(schlecht));
});

test('rolleVon trennt die Aktionen', () => {
  assert.equal(rolleVon({ art: 'becher', x: 0, z: 0, unten: true }), 'alien');
  assert.equal(rolleVon({ art: 'zappeln' }), 'mensch');
});

test('Sichtsender schickt nur Geändertes, und das Gerät setzt genau dieselbe Sicht zusammen', () => {
  const r = runde();
  r.schritt();
  const sender = new Sichtsender();
  let gestellt: Sicht | null = null, voll = 0, klein = 0, seit = 0;
  for (let i = 0; i < 60; i++) {
    if (i % 5 === 0) r.handeln(1, { art: 'laufen', x: Math.sin(i), z: 1 });
    r.schritt();
    const s = r.sichtFuer(1, seit);
    seit = r.letztesEreignis;
    const text = sender.nachricht(s);
    if (i === 0) voll = text.length; else klein = Math.max(klein, text.length);
    gestellt = sichtErgaenzen(gestellt, JSON.parse(text));
    assert.deepEqual(gestellt, JSON.parse(JSON.stringify(s)));
  }
  assert.ok(klein < voll / 2, `${klein} gegen ${voll} Zeichen`);
  assert.equal(sichtErgaenzen(null, { voll: false, s: {} }), null, 'ohne volle Sicht kein halbes Bild');
});

test('Zweimal dasselbe Ereignis kommt zweimal an', () => {
  const r = runde();
  const s = r.sichtFuer(1);
  const mit: Sicht = { ...s, ereignisse: [{ art: 'turmFertig', um: 1 }] };
  const sender = new Sichtsender();
  sender.nachricht(mit);
  assert.ok(sender.nachricht(mit).includes('turmFertig'));
  assert.ok(sender.nachricht({ ...s, ereignisse: [] }).includes('"ereignisse":[]'));
});

test('Eingabepuffer: ein Schritt je Takt, Lücken werden überbrückt und wieder eingeholt', () => {
  const p = new Eingabepuffer();
  p.lege(1, 0, 1);
  assert.deepEqual(p.naechste(), { x: 1, z: 0 });
  assert.deepEqual(p.naechste(), { x: 1, z: 0 }, 'zwei Takte ohne Nachricht: weiter wie zuletzt');
  assert.deepEqual(p.naechste(), { x: 1, z: 0 });
  p.lege(1, 0, 2); p.lege(1, 0, 3); p.lege(0, 1, 4);
  assert.deepEqual(p.naechste(), { x: 0, z: 1 }, 'die zwei Nachzügler sind schon gelaufen');
  assert.equal(p.ack, 4);
});

test('Eingabepuffer: Schnellsenden bringt keinen Weg, Altes zählt nicht doppelt, nach leeren() gilt 1 wieder', () => {
  const p = new Eingabepuffer();
  for (let i = 1; i <= 100; i++) p.lege(1, 0, i);
  let schritte = 0;
  for (let i = 0; i < 100; i++) if (p.naechste().x) schritte++;
  assert.ok(schritte <= 9, `${schritte} Schritte aus 100 Nachrichten in einem Takt`);
  p.lege(1, 0, 50);
  assert.equal(p.ack, 100);
  p.leeren();
  p.lege(-1, 0, 1);
  assert.deepEqual(p.naechste(), { x: -1, z: 0 });
});
