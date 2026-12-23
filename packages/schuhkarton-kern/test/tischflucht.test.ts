import assert from 'node:assert/strict';
import test from 'node:test';
import { DECKUNG, TISCH } from '../src/haus.js';
import type { Runde } from '../src/runde.js';
import { aufDenTisch } from '../src/welt.js';
import { ALIEN, MENSCH, TAKT, TISCHFLUCHT, ZEITEN } from '../src/werte.js';
import { runde, takte } from './hilfe.js';
import { baueTurm, ereignisse, figur, setze, springe, zahl } from './wege-hilfe.js';

const ANLAUF = Math.round(TISCHFLUCHT.anlauf * TAKT);
const becher = (r: Runde, x: number, z: number, unten: boolean): boolean => r.handeln(0, { art: 'becher', x, z, unten });
/** Figur auf dem Tisch, Becher schwebt schon über dem Ziel. */
function draussen(x: number, z: number, bx = x, bz = z): Runde {
  const r = runde();
  takte(r, 1);
  aufDenTisch(r.welt, figur(r), { x, z });
  r.welt.alien.hand = { x: bx, y: 5, z: bz };
  r.welt.alien.handZiel = { x: bx, y: 5, z: bz };
  assert.ok(becher(r, bx, bz, false));
  takte(r, 1);
  return r;
}

for (const [name, x, z, dx, dz] of [
  ['links', -9, 2, -1, 0], ['rechts', 27, 2, 1, 0], ['hinten', -3, -6.5, 0, -1], ['vorn', 0, 14, 0, 1],
] as const) {
  test(`Über die Kante ${name} ist entkommen`, () => {
    const r = runde();
    takte(r, 1);
    aufDenTisch(r.welt, figur(r), { x, z });
    r.handeln(1, { art: 'laufen', x: dx, z: dz });
    takte(r, 25);
    assert.equal(figur(r).ort, 'frei');
    assert.equal(zahl(r, 'entkommen'), 1);
    assert.ok(TISCH.x0 < TISCH.x1);
  });
}

test('Der Becher hat Schatten und Anlauf: Wer stehen bleibt, ist gefangen, wer ausweicht, nicht', () => {
  for (const weicht of [false, true]) {
    const r = draussen(-6, 0);
    assert.ok(becher(r, -6, 0, true));
    takte(r, 1);
    const teil = r.sichtFuer(1).teile['tischflucht'] as { stand: string };
    assert.equal(teil.stand, 'faellt');
    if (weicht) r.handeln(1, { art: 'laufen', x: 0, z: 1 });
    takte(r, ANLAUF - 2);
    assert.notEqual(figur(r).zustand, 'gefangen', 'nicht vor dem Aufschlag');
    takte(r, 2);
    assert.equal(figur(r).zustand === 'gefangen', !weicht);
    assert.equal(r.welt.alien.becher?.unten, true);
  }
});

test('Einmal angesetzt lässt sich der Schlag nicht mehr umlenken, und unten braucht der Becher eine Pause', () => {
  const r = draussen(-6, 0);
  becher(r, -6, 2, true);
  takte(r, 1);
  assert.equal(becher(r, -6, 0, true), false);
  takte(r, ANLAUF + 10);
  assert.equal(r.welt.alien.becher?.unten, true);
  assert.equal(becher(r, -6, 0, true), false);
  takte(r, ALIEN.becherPause * TAKT);
  assert.ok(becher(r, -6, 0, true));
});

test('Der Becher folgt mit begrenztem Tempo und wird ohne Eingabe weggelegt', () => {
  const r = draussen(-6, 0, 20, 12);
  becher(r, -6, 0, false);
  takte(r, TAKT);
  const weg = Math.hypot(r.welt.alien.becher!.x - 20, r.welt.alien.becher!.z - 12);
  assert.ok(Math.abs(weg - TISCHFLUCHT.becherTempo) < 0.5);
  takte(r, TISCHFLUCHT.weglegen * TAKT + 1);
  assert.equal(r.welt.alien.becher, null);
  assert.equal(r.welt.alien.haelt, null);
});

test('Hinter Tasse, Büchern und Lampe prallt der Becher ab, hinter dem flachen Notizblock nicht', () => {
  for (const d of DECKUNG) {
    const x = d.x + d.b / 2 + MENSCH.radius + 0.05;
    const r = draussen(x, d.z);
    const f = setze(figur(r), x, d.z);
    becher(r, f.x, f.z, true);
    takte(r, ANLAUF + 3);
    assert.equal(f.zustand === 'gefangen', d.h <= MENSCH.hoehe, d.art);
  }
});

test('Deckung hilft nicht ewig: Nach 60 Sekunden im Freien geht es zurück ins Haus', () => {
  const r = runde();
  takte(r, 1);
  aufDenTisch(r.welt, figur(r), { x: -3, z: 0 });
  takte(r, ZEITEN.tischflucht * TAKT - 2);
  assert.equal(figur(r).ort, 'tisch');
  takte(r, 5);
  assert.equal(figur(r).ort, 'haus');
  assert.equal(zahl(r, 'gefangen'), 1);
});

test('Gefangene sitzen wieder im Haus; nur ihr eigener Weg ist zu', () => {
  const r = runde();
  baueTurm(r);
  const [f, g] = [figur(r), figur(r, 1)];
  r.welt.wege.tunnel.push(
    { id: 0, x: 1, z: 1.4, gegraben: 45, fertig: true, verdecktVon: 1, entdeckt: false, zu: false },
    { id: 1, x: 0.8, z: 0.6, gegraben: 12, fertig: false, verdecktVon: 1, entdeckt: false, zu: false },
  );
  const fange = (wen: typeof f): void => {
    r.welt.alien.hand = { x: wen.x, y: 5, z: wen.z };
    r.welt.alien.handZiel = { ...r.welt.alien.hand };
    if (r.welt.alien.becher) Object.assign(r.welt.alien.becher, { x: wen.x, z: wen.z });
    assert.ok(becher(r, wen.x, wen.z, true));
    takte(r, ANLAUF + 2);
    assert.equal(wen.zustand, 'gefangen');
    takte(r, ALIEN.becherPause * TAKT + 1);
    assert.equal(wen.ort, 'haus');
    assert.equal(wen.zustand, 'steht');
  };
  setze(g, 1.7, 1.4);
  assert.ok(r.handeln(2, { art: 'benutzen' }));
  setze(g, -6, 0);
  fange(g);
  assert.deepEqual(r.welt.wege.tunnel.map((t) => t.zu), [true, false]);
  assert.equal(r.welt.wege.tunnel[1]!.gegraben, 12);
  assert.equal(r.welt.wege.tunnel[1]!.entdeckt, false, 'der zweite bleibt geheim');
  assert.ok(r.welt.wege.turm.fertig, 'der Turm steht noch');

  r.handeln(1, { art: 'halten', an: true });
  takte(r, 62);
  assert.equal(f.ort, 'tisch');
  setze(f, -6, 0);
  fange(f);
  assert.deepEqual(r.welt.wege.turm.stufen, []);
  assert.equal(r.welt.wege.tunnel[1]!.zu, false);
});

test('Wer im Haus stampft, lenkt das Alien ab: Der Anlauf hält kurz an, aber nicht beliebig oft', () => {
  const r = draussen(-6, 0);
  becher(r, -6, 0, true);
  takte(r, 3);
  r.handeln(2, { art: 'zeichen', zeichen: 'hierher' });
  takte(r, 1);
  assert.equal((r.sichtFuer(1).teile['tischflucht'] as { schreck: boolean }).schreck, true);
  takte(r, ANLAUF);
  assert.notEqual(figur(r).zustand, 'gefangen');
  r.handeln(2, { art: 'zeichen', zeichen: 'hierher' });
  // Reicht für den Rest von Schreck und Anlauf, aber nicht, wenn der zweite Schreck gälte.
  takte(r, Math.round(TISCHFLUCHT.schreck * TAKT) + 2);
  assert.equal(figur(r).zustand, 'gefangen', 'die zweite Ablenkung kam zu bald');
});

test('Ohne Becher in der Luft bleibt ein Zeichen still', () => {
  const r = runde();
  takte(r, 1);
  r.handeln(1, { art: 'zeichen', zeichen: 'hierher' });
  takte(r, 2);
  assert.deepEqual(r.welt.laerm.geraeusche, []);
});

test('Der Becher geht auch, wenn niemand draußen ist, und das Alien erfährt daraus nichts', () => {
  const antwort = (draussen: boolean): unknown => {
    const r = runde();
    takte(r, 1);
    const f = figur(r);
    if (draussen) aufDenTisch(r.welt, f, { x: 20, z: 14 });
    // Stünde sie sichtbar im Zimmer, unterschiede sich die Sicht zu Recht. Verglichen wird, was das Alien nicht weiß:
    // sitzt sie im Bett, oder ist sie draußen?
    else Object.assign(f, { versteckIn: r.welt.moebel.find((m) => m.art === 'bett')!.id, zustand: 'versteckt' });
    const ja = becher(r, 3, -3, true);
    takte(r, 2);
    return [ja, r.sichtFuer(0).teile, r.sichtFuer(0).alien.becher];
  };
  assert.deepEqual(antwort(true), antwort(false));
});

test('Schläft das Alien, nimmt es keinen Becher; wer schon darunter sitzt, kommt trotzdem ins Haus', () => {
  const r = draussen(-6, 0);
  becher(r, -6, 0, true);
  takte(r, ANLAUF + 2);
  assert.equal(figur(r).zustand, 'gefangen');
  springe(r, 'nacht', 1);
  takte(r, ALIEN.becherPause * TAKT + 2);
  assert.equal(figur(r).ort, 'haus');
  assert.equal(r.welt.alien.becher, null);
  assert.equal(becher(r, 0, 0, false), false);
  assert.ok(ereignisse(r, 0).includes('gefangen'));
});
