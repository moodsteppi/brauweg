import assert from 'node:assert/strict';
import test from 'node:test';
import { freierStand, handSchritt } from '../src/alien-hand.js';
import type { Griff, Punkt3 } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { ALIEN, DT, GRIFF, TAKT, ZEITEN } from '../src/werte.js';
import { ALIEN_SITZ, druecken, finde, loslassenBei, nichtsIneinander, sek, stelle, zielen } from './alien-hilfe.js';
import { runde, takte } from './hilfe.js';

test('Trägheit: Die Hand läuft an, wird nie zu schnell und kommt ohne Überschwingen genau an', () => {
  for (const weite of [0.05, 0.4, 3, 17]) {
    let hand: Punkt3 = { x: 0, y: 0, z: 0 }, v: Punkt3 = { x: 0, y: 0, z: 0 };
    const ziel = { x: weite, y: 0, z: 0 };
    const tempi: number[] = [];
    for (let i = 0; i < 100; i++) {
      const x = hand.x;
      ({ hand, v } = handSchritt(hand, v, ziel, ALIEN.handTempo, GRIFF.beschleunigung, DT));
      tempi.push((hand.x - x) / DT);
      assert.ok(hand.x <= weite + 1e-6, `schwingt bei ${weite} über`);
    }
    assert.deepEqual(hand, ziel);
    assert.ok(Math.max(...tempi) <= ALIEN.handTempo + 1e-6);
    assert.ok(tempi[0]! <= GRIFF.beschleunigung * DT + 1e-6, 'springt nicht aus dem Stand');
  }
});

test('Ein Möbel greifen: erst der sichtbare Anlauf, dann hängt es, dann steht es frei', () => {
  const r = runde();
  const tisch = finde(r, 'tisch');
  stelle(r, 0, 0.5, 4.5); stelle(r, 1, 5.5, 4.5);
  zielen(r, tisch.x, tisch.z);
  druecken(r, tisch.x, tisch.z);
  takte(r, 2);
  assert.equal(r.welt.alien.haelt, null, 'nicht sofort');
  for (const sitz of [0, 1]) {
    const a = r.sichtFuer(sitz).teile['alien-hand']!.anlauf as { art: string; x: number; z: number };
    assert.deepEqual([a.art, a.x, a.z], ['moebel', tisch.x, tisch.z]);
  }
  takte(r, sek(GRIFF.anlauf) - 3);
  assert.equal(r.welt.alien.haelt, null, 'noch im Anlauf');
  takte(r, 3);
  assert.deepEqual([(r.welt.alien.haelt as Griff | null)?.art, tisch.inDerHand], ['moebel', true]);
  assert.equal(r.sichtFuer(1).teile['alien-hand'], undefined);
  druecken(r, 5, 2.5);
  takte(r, 40);
  assert.ok(Math.abs(tisch.x - 5) < 0.01);
  loslassenBei(r, 5, 2.5);
  takte(r, 1);
  assert.deepEqual([r.welt.alien.haelt, tisch.inDerHand, tisch.y], [null, false, 0]);
  nichtsIneinander(r, 'nach dem Absetzen');
});

test('Loslassen im Anlauf bricht den Griff ab', () => {
  const r = runde();
  const stuhl = finde(r, 'stuhl');
  zielen(r, stuhl.x, stuhl.z);
  druecken(r, stuhl.x, stuhl.z);
  takte(r, 5);
  assert.ok(r.welt.alien.anlauf);
  loslassenBei(r, stuhl.x, stuhl.z);
  takte(r, 20);
  assert.deepEqual([r.welt.alien.anlauf, r.welt.alien.haelt, stuhl.inDerHand], [null, null, false]);
});

test('Verzeihen: knapp daneben zählt, weit daneben nicht', () => {
  for (const [daneben, trifft] of [[0.25 + GRIFF.umkreis - 0.1, true], [0.25 + GRIFF.umkreis + 0.1, false]] as const) {
    const r = runde();
    const stuhl = finde(r, 'stuhl');
    stelle(r, 0, 5.6, 4.6); stelle(r, 1, 5.6, 3);
    zielen(r, stuhl.x - daneben, stuhl.z);
    druecken(r, stuhl.x - daneben, stuhl.z);
    takte(r, 30);
    assert.equal(stuhl.inDerHand, trifft, `${daneben} m daneben`);
  }
});

test('Losgelassen in ein anderes Möbel oder neben das Haus: Es steht am nächsten freien Fleck', () => {
  for (const [x, z] of [[4.9, 0.4], [0.8, 1.2], [3.2, 3.6], [-3, 9], [5.99, 0]] as const) {
    const r = runde();
    const stuhl = finde(r, 'stuhl');
    zielen(r, stuhl.x, stuhl.z);
    druecken(r, stuhl.x, stuhl.z);
    takte(r, 25);
    assert.equal(stuhl.inDerHand, true);
    druecken(r, x, z);
    takte(r, 60);
    loslassenBei(r, x, z);
    takte(r, 1);
    assert.equal(stuhl.inDerHand, false);
    nichtsIneinander(r, `Ziel ${x}/${z}`);
  }
});

test('Wer unter dem abgesetzten Möbel stand, steht danach daneben', () => {
  const r = runde();
  const tisch = finde(r, 'tisch');
  zielen(r, tisch.x, tisch.z); druecken(r, tisch.x, tisch.z); takte(r, 25);
  druecken(r, 3, 2.2); takte(r, 40);
  stelle(r, 0, 3, 2.2);
  loslassenBei(r, 3, 2.2); takte(r, 1);
  assert.equal(tisch.inDerHand, false);
  nichtsIneinander(r, 'auf den Kopf');
});

test('Schweres, Verstecke und Teppiche hebt nur das Prüfen an', () => {
  for (const art of ['bett', 'schrank', 'kiste', 'teppich', 'sofa'] as const) {
    const r = runde();
    r.welt.moebel = r.welt.moebel.filter((m) => m.art === art);
    const m = r.welt.moebel[0] ?? stelleMoebel(r.welt, art, 3, 2.5);
    stelle(r, 0, 5.7, 4.7); stelle(r, 1, 5.7, 4.1);
    zielen(r, m.x, m.z); druecken(r, m.x, m.z); takte(r, 30);
    assert.deepEqual([m.inDerHand, r.welt.alien.haelt], [false, null], art);
  }
});

test('Über einem zugedeckten Möbel nimmt die Hand die Decke, und wer darunter steckte, steht da', () => {
  const r = runde();
  const tisch = finde(r, 'tisch');
  const decke = stelleMoebel(r.welt, 'decke', tisch.x, tisch.z);
  tisch.verdecktVon = decke.id; tisch.zustand = 'verdeckt';
  const f = r.welt.menschen[0]!;
  Object.assign(f, { x: tisch.x, z: tisch.z, versteckIn: tisch.id, zustand: 'versteckt' });
  stelle(r, 1, 0.5, 4.5);
  zielen(r, tisch.x, tisch.z); druecken(r, tisch.x, tisch.z); takte(r, 25);
  assert.deepEqual([decke.inDerHand, tisch.inDerHand, tisch.verdecktVon, tisch.zustand], [true, false, null, 'normal']);
  assert.deepEqual([f.versteckIn, f.zustand === 'versteckt'], [null, false]);
  nichtsIneinander(r, 'aufgedeckt');
});

test('Vom Stapel nimmt sie das Oberste', () => {
  const r = runde();
  const tisch = finde(r, 'tisch'), stuhl = finde(r, 'stuhl');
  Object.assign(stuhl, { x: tisch.x, z: tisch.z, y: 0.75, auf: tisch.id });
  zielen(r, tisch.x, tisch.z); druecken(r, tisch.x, tisch.z); takte(r, 25);
  assert.deepEqual([stuhl.inDerHand, stuhl.auf, tisch.inDerHand], [true, null, false]);
});

test('Wer am Möbel zog, hat losgelassen, wenn die Hand es nimmt', () => {
  const r = runde();
  const tisch = finde(r, 'tisch'), f = r.welt.menschen[0]!;
  f.zieht = tisch.id; tisch.gezogenVon = [0]; tisch.zustand = 'gezogen';
  stelle(r, 0, tisch.x, tisch.z + 0.75); stelle(r, 1, 0.5, 4.5);
  zielen(r, tisch.x, tisch.z - 0.3); druecken(r, tisch.x, tisch.z - 0.3); takte(r, 25);
  assert.deepEqual([tisch.inDerHand, f.zieht, tisch.gezogenVon], [true, null, []]);
});

test('Wand: Anlauf, dann hebt sie sich; nur eine zugleich; nachts ist der Karton zu', () => {
  const r = runde();
  r.schritt();
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'wand', wand: 'rechts', hoch: true }), true);
  takte(r, sek(GRIFF.anlauf) - 2);
  assert.equal(r.welt.alien.waende.rechts, 0, 'im Anlauf bewegt sich nichts');
  takte(r, 60);
  assert.equal(r.welt.alien.waende.rechts, 1);
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'wand', wand: 'vorn', hoch: true }), true);
  takte(r, 60);
  assert.deepEqual(r.welt.alien.waende, { vorn: 1, links: 0, rechts: 0 });
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'wand', wand: 'vorn', hoch: false }), true);
  takte(r, 20);
  assert.equal(r.welt.alien.waende.vorn, 0);
  r.handeln(ALIEN_SITZ, { art: 'wand', wand: 'links', hoch: true });
  takte(r, ZEITEN.tag * TAKT - r.welt.takt + 40);
  assert.equal(r.welt.uhr.phase, 'nacht');
  assert.deepEqual(r.welt.alien.waende, { vorn: 0, links: 0, rechts: 0 });
});

test('Das Haus drehen geht jederzeit und bewegt nichts in der Welt', () => {
  const r = runde();
  r.schritt();
  const vorher = JSON.stringify([r.welt.moebel, r.welt.menschen]);
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'drehen', winkel: 2 }), true);
  assert.equal(JSON.stringify([r.welt.moebel, r.welt.menschen]), vorher);
  assert.equal(r.sichtFuer(1).alien.drehung, 2);
});

test('Schaut das Alien weg, setzt es ab, was es hält', () => {
  const r = runde();
  const stuhl = finde(r, 'stuhl');
  zielen(r, stuhl.x, stuhl.z); druecken(r, stuhl.x, stuhl.z); takte(r, 25);
  assert.equal(stuhl.inDerHand, true);
  r.welt.alien.regal.wegBis = r.welt.zeit + 4;
  takte(r, 2);
  assert.equal(stuhl.inDerHand, false);
  nichtsIneinander(r, 'weggeschaut');
});

test('freierStand findet auch eine Lücke, die genau passt, und meldet ein volles Haus', () => {
  const r = runde();
  r.welt.moebel = [];
  for (let x = 0; x < 6; x++) for (let z = 0; z < 5; z++) if (x !== 4 || z !== 3) {
    const k = stelleMoebel(r.welt, 'kiste', x + 0.5, z + 0.5);
    k.viertel = 0;
  }
  const hocker = stelleMoebel(r.welt, 'hocker', 0.5, 0.5);
  const p = freierStand(r.welt, hocker, { x: 0.5, z: 0.5 });
  assert.ok(p, 'Lücke gefunden');
  Object.assign(hocker, p);
  const bett = stelleMoebel(r.welt, 'bett', 3, 2);
  assert.equal(freierStand(r.welt, bett, { x: 3, z: 2 }), null);
});
