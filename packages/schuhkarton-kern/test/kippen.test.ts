import assert from 'node:assert/strict';
import test from 'node:test';
import type { Runde } from '../src/runde.js';
import { stelleMoebel } from '../src/welt.js';
import { ALIEN, KIPPEN, MOEBEL } from '../src/werte.js';
import type { Alien, MoebelArt } from '../src/typen.js';
import { freierStand } from '../src/alien-hand.js';
import { zufallAus } from '../src/zufall.js';
import { ALIEN_SITZ, ereignisse, finde, nichtsIneinander, sek } from './alien-hilfe.js';
import { runde, takte } from './hilfe.js';

const GANZ = sek(KIPPEN.ankuendigung + ALIEN.kippenDauer) + 3;
const kippe = (r: Runde, richtung: -1 | 1): boolean => r.handeln(ALIEN_SITZ, { art: 'kippen', richtung });

test('Ankündigung 1,5 s: Alle erfahren davon, noch rutscht nichts', () => {
  const r = runde();
  r.schritt();
  const vorher = JSON.stringify(r.welt.moebel);
  assert.equal(kippe(r, 1), true);
  takte(r, sek(KIPPEN.ankuendigung) - 1);
  assert.equal(KIPPEN.ankuendigung, 1.5);
  assert.equal(JSON.stringify(r.welt.moebel), vorher);
  assert.equal(r.welt.alien.kippt, null);
  assert.ok(r.welt.alien.neigung > 0.1, 'es neigt sich schon');
  for (const sitz of [0, 1]) {
    const s = r.sichtFuer(sitz);
    assert.equal(ereignisse(s, 'teil').length, 1);
    assert.equal(ereignisse(s, 'kippen').length, 0);
    assert.deepEqual(s.teile.kippen, { ankuendigung: 1 });
  }
  takte(r, 2);
  assert.equal((r.welt.alien.kippt as Alien['kippt'])?.richtung, 1);
  assert.equal(ereignisse(r.sichtFuer(1), 'kippen').length, 1);
});

test('Es rutscht in die Richtung, Menschen stolpern mit, danach steht das Haus gerade und alles frei', () => {
  for (const richtung of [-1, 1] as const) {
    const r = runde();
    r.schritt();
    const tisch = finde(r, 'tisch'), x = tisch.x, mx = r.welt.menschen[0]!.x;
    kippe(r, richtung);
    takte(r, GANZ);
    assert.ok((tisch.x - x) * richtung > 0.5, `Tisch von ${x} nach ${tisch.x}`);
    assert.ok((r.welt.menschen[0]!.x - mx) * richtung > 0.3);
    assert.deepEqual([r.welt.alien.kippt, r.welt.alien.neigung], [null, 0]);
    nichtsIneinander(r, `Richtung ${richtung}`);
  }
});

test('Nur einmal je Runde, und nicht mit voller Hand oder im Schlaf', () => {
  const r = runde();
  r.schritt();
  r.welt.alien.haelt = { art: 'geschenk', ding: 'ball', wunsch: 'spielen' };
  assert.equal(kippe(r, 1), false);
  r.welt.alien.haelt = null;
  r.welt.alien.schlaeft = true;
  assert.equal(kippe(r, 1), false);
  r.welt.alien.schlaeft = false;
  assert.equal(r.sichtFuer(0).alien.eigen!.kippenFrei, true);
  assert.equal(kippe(r, 1), true);
  assert.equal(kippe(r, 1), false, 'auch nicht in der Ankündigung');
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'wand', wand: 'vorn', hoch: true }), false, 'die Hand hält das Haus');
  takte(r, GANZ);
  assert.equal(kippe(r, -1), false);
  assert.equal(r.sichtFuer(0).alien.eigen!.kippenFrei, false);
});

test('Türme fallen, Verstecktes liegt frei, Tunnel verlieren ihre Tarnung', () => {
  const r = runde(3);
  r.schritt();
  const tisch = finde(r, 'tisch'), stuhl = finde(r, 'stuhl'), schrank = finde(r, 'schrank'), bett = finde(r, 'bett');
  const hocker = stelleMoebel(r.welt, 'hocker', tisch.x, tisch.z);
  Object.assign(stuhl, { x: tisch.x, z: tisch.z, y: 0.75, auf: tisch.id });
  Object.assign(hocker, { y: 1.65, auf: stuhl.id });
  const [a, b, c] = r.welt.menschen;
  Object.assign(a!, { x: schrank.x, z: schrank.z, versteckIn: schrank.id, zustand: 'versteckt' });
  const kiste = stelleMoebel(r.welt, 'kiste', 2.6, 2.2);
  Object.assign(r.welt.wege.paket, { kiste: kiste.id, insasse: 1 });
  Object.assign(b!, { x: kiste.x, z: kiste.z, versteckIn: kiste.id, zustand: 'versteckt' });
  Object.assign(c!, { x: tisch.x, z: tisch.z, y: 1, zustand: 'klettert' });
  // Ein Bett am linken Rand kippt nach rechts von seinem Tunnel weg.
  r.welt.wege.tunnel.push({ id: 0, x: 0.3, z: 1.2, gegraben: 5, fertig: false, verdecktVon: bett.id, entdeckt: false, zu: false });
  kippe(r, 1);
  takte(r, GANZ);
  assert.deepEqual([stuhl.auf, stuhl.y, hocker.auf, hocker.y], [null, 0, null, 0]);
  assert.deepEqual([a!.versteckIn, b!.versteckIn, r.welt.wege.paket.insasse, c!.y], [null, null, null, 0]);
  assert.ok(r.welt.menschen.every((f) => f.zustand !== 'versteckt' && f.zustand !== 'klettert'));
  assert.equal(r.welt.wege.tunnel[0]!.verdecktVon, null);
  nichtsIneinander(r, 'nach dem Turm');
});

test('Decken rutschen herunter', () => {
  const r = runde();
  r.schritt();
  const tisch = finde(r, 'tisch'), decke = stelleMoebel(r.welt, 'decke', tisch.x, tisch.z);
  tisch.verdecktVon = decke.id; tisch.zustand = 'verdeckt';
  kippe(r, -1);
  takte(r, GANZ);
  assert.deepEqual([tisch.verdecktVon, tisch.zustand], [null, 'normal']);
});

test('150 zufällig eingerichtete Häuser: Nach dem Kippen steht nichts ineinander', () => {
  const zufall = zufallAus(2024);
  const arten = Object.keys(MOEBEL) as MoebelArt[];
  for (let n = 0; n < 150; n++) {
    const r = runde((1 + (n % 3)) as 1 | 2 | 3, n);
    r.schritt();
    r.welt.zimmer = (1 + Math.floor(zufall() * 3)) as 1 | 2 | 3;
    const breite = r.welt.zimmer * 6;
    for (let i = 0; i < 3 * r.welt.zimmer; i++) {
      const m = stelleMoebel(r.welt, arten[Math.floor(zufall() * arten.length)]!, 0, 0, { viertel: (Math.floor(zufall() * 4)) as 0 | 1 | 2 | 3 });
      const p = freierStand(r.welt, m, { x: zufall() * breite, z: zufall() * 5 });
      if (p) Object.assign(m, p); else r.welt.moebel.pop();
    }
    for (const f of r.welt.menschen) Object.assign(f, { x: 0.3 + zufall() * (breite - 0.6), z: 0.3 + zufall() * 4.4 });
    assert.equal(kippe(r, zufall() < 0.5 ? -1 : 1), true);
    takte(r, GANZ);
    nichtsIneinander(r, `Haus ${n}`);
  }
});

test('Was in einem geschlossenen Zimmer steht, bleibt stehen', () => {
  const r = runde();
  r.schritt();
  const zu = r.welt.moebel.filter((m) => m.x > 6).map((m) => [m.id, m.x, m.z]);
  kippe(r, 1);
  takte(r, GANZ);
  assert.deepEqual(r.welt.moebel.filter((m) => zu.some((z) => z[0] === m.id)).map((m) => [m.id, m.x, m.z]), zu);
});
