import assert from 'node:assert/strict';
import test from 'node:test';
import type { Runde } from '../src/runde.js';
import type { Moebel } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { ALIEN, GRIFF, PRUEFUNG, TAKT, ZEITEN } from '../src/werte.js';
import { ALIEN_SITZ, ereignisse, finde, nichtsIneinander, sek, stelle, zielen } from './alien-hilfe.js';
import { runde, takte } from './hilfe.js';

const DAUER = sek(GRIFF.anlauf + ALIEN.pruefenDauer) + 6;
const pruefe = (r: Runde, m: Moebel): boolean => r.handeln(ALIEN_SITZ, { art: 'pruefen', moebel: m.id });
function vorbereitet(menschen: 1 | 2 | 3 = 2): { r: Runde; bett: Moebel } {
  const r = runde(menschen);
  const bett = finde(r, 'bett');
  r.welt.herzen = 3;
  zielen(r, bett.x, bett.z);
  return { r, bett };
}
const tunnel = (r: Runde, m: Moebel): void => {
  r.welt.wege.tunnel.push({ id: 0, x: m.x, z: m.z, gegraben: 12, fertig: false, verdecktVon: m.id, entdeckt: false, zu: false });
};

test('Je Tag 1/2/2 Prüfungen bei 1/2/3 Menschen, am nächsten Morgen wieder', () => {
  for (const [menschen, erlaubt] of [[1, 1], [2, 2], [3, 2]] as const) {
    const { r, bett } = vorbereitet(menschen);
    for (let i = 0; i < erlaubt; i++) {
      assert.equal(pruefe(r, bett), true, `Prüfung ${i + 1} bei ${menschen}`);
      takte(r, DAUER);
    }
    assert.equal(r.welt.herzen, 3 - erlaubt);
    assert.equal(pruefe(r, bett), false, 'aufgebraucht');
    assert.equal(r.sichtFuer(0).alien.eigen!.pruefungenRest, 0);
    takte(r, (ZEITEN.tag + ZEITEN.nacht) * TAKT - r.welt.takt + 5);
    zielen(r, bett.x, bett.z);
    assert.equal(pruefe(r, bett), true, 'neuer Tag');
  }
});

test('Kein Fund: ein Herz weniger, alle beleidigt, das Möbel steht wieder', () => {
  const { r, bett } = vorbereitet();
  pruefe(r, bett);
  takte(r, sek(GRIFF.anlauf + ALIEN.pruefenDauer / 2) + 1);
  assert.deepEqual([r.welt.alien.prueft?.moebel, r.welt.herzen], [bett.id, 3]);
  assert.ok(Math.abs(bett.y - PRUEFUNG.hub) < 1e-6, `angehoben auf ${bett.y}`);
  takte(r, DAUER - sek(GRIFF.anlauf + ALIEN.pruefenDauer / 2));
  assert.deepEqual([bett.y, r.welt.alien.prueft, r.welt.herzen], [0, null, 2]);
  assert.deepEqual(r.welt.menschen.map((f) => f.zustand), ['beleidigt', 'beleidigt']);
  const e = ereignisse(r.sichtFuer(0), 'geprueft')[0]!;
  assert.equal(e.art === 'geprueft' && e.gefunden, false);
  takte(r, sek(PRUEFUNG.beleidigt) + 2);
  assert.deepEqual(r.welt.menschen.map((f) => f.zustand), ['steht', 'steht']);
});

test('Tunnel darunter: entdeckt und zu, kein Herz verloren', () => {
  const { r, bett } = vorbereitet();
  tunnel(r, bett);
  assert.deepEqual(r.sichtFuer(0).wege.tunnel, []);
  pruefe(r, bett);
  takte(r, DAUER);
  const t = r.welt.wege.tunnel[0]!;
  assert.deepEqual([t.entdeckt, t.zu, r.welt.herzen], [true, true, 3]);
  assert.equal(ereignisse(r.sichtFuer(0), 'tunnelEntdeckt').length, 1);
  assert.ok(r.welt.menschen.every((f) => f.zustand !== 'beleidigt'));
  // Ein Loch, das schon zu ist, ist kein zweiter Fund.
  pruefe(r, bett);
  takte(r, DAUER);
  assert.equal(r.welt.herzen, 2);
});

test('Versteckte Figur: kommt hervor und steht frei; auch wer beim Anheben noch hinausschlüpft, zählt', () => {
  for (const schluepft of [false, true]) {
    const { r, bett } = vorbereitet();
    const f = r.welt.menschen[0]!;
    Object.assign(f, { x: bett.x, z: bett.z, versteckIn: bett.id, zustand: 'versteckt' });
    pruefe(r, bett);
    takte(r, sek(GRIFF.anlauf) + 3);
    assert.equal(r.welt.alien.prueft?.moebel, bett.id);
    if (schluepft) Object.assign(f, { versteckIn: null, zustand: 'steht', x: 2.5, z: 1.2 });
    takte(r, DAUER - sek(GRIFF.anlauf));
    assert.deepEqual([f.versteckIn, r.welt.herzen], [null, 3]);
    nichtsIneinander(r, 'nach dem Fund');
  }
});

test('Wer schon im Anlauf hinausschlüpft, war nicht da', () => {
  const { r, bett } = vorbereitet();
  const f = r.welt.menschen[0]!;
  Object.assign(f, { x: bett.x, z: bett.z, versteckIn: bett.id, zustand: 'versteckt' });
  pruefe(r, bett);
  takte(r, 4);
  Object.assign(f, { versteckIn: null, zustand: 'steht', x: 2.5, z: 1.2 });
  takte(r, DAUER);
  assert.equal(r.welt.herzen, 2);
});

test('Bluffen: Echtes Graben und bloßes Getue sehen für das Alien bis zum Ergebnis gleich aus', () => {
  const lauf = (echt: boolean): string[] => {
    const { r, bett } = vorbereitet();
    const f = r.welt.menschen[0]!;
    Object.assign(f, { x: 1.8, z: 1.2 });
    if (echt) { tunnel(r, bett); f.material = ['loeffel']; }
    const sichten: string[] = [];
    for (let i = 0; i < 40; i++) {
      if (echt) { f.zustand = 'graebt'; r.welt.wege.tunnel[0]!.gegraben += 0.05; }
      r.schritt();
      sichten.push(JSON.stringify(r.sichtFuer(0)));
    }
    sichten.push(String(pruefe(r, bett)));
    for (let i = 0; i < sek(GRIFF.anlauf + ALIEN.pruefenDauer) - 4; i++) {
      if (echt) f.zustand = 'graebt';
      r.schritt();
      sichten.push(JSON.stringify(r.sichtFuer(0)));
    }
    assert.ok(r.welt.alien.prueft, 'noch vor dem Ergebnis');
    assert.ok(sichten[0]!.includes('"menschen":[{"id":0'), 'die Figur ist im Bild');
    return sichten;
  };
  assert.deepEqual(lauf(true), lauf(false));
});

test('Falsch geprüft, während woanders gegraben wird: Auch die Grabende schmollt', () => {
  const { r, bett } = vorbereitet();
  r.welt.menschen[1]!.zustand = 'graebt';
  pruefe(r, bett);
  takte(r, DAUER);
  assert.deepEqual(r.welt.menschen.map((f) => f.zustand), ['beleidigt', 'beleidigt']);
});

test('Nicht möglich: nachts, aus der Ferne, mit voller Hand, in geschlossenem Zimmer, bei Getragenem', () => {
  const { r, bett } = vorbereitet();
  assert.equal(pruefe(r, finde(r, 'schrank')), false, 'zu weit weg');
  assert.equal(pruefe(r, finde(r, 'kommode')), false, 'Zimmer 2 ist zu');
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'pruefen', moebel: 999 }), false);
  const ball = stelleMoebel(r.welt, 'ball', 1, 3);
  ball.getragenVon = 0; r.welt.menschen[0]!.traegt = ball.id;
  assert.equal(pruefe(r, ball), false, 'wird getragen');
  r.welt.alien.haelt = { art: 'geschenk', ding: 'ball', wunsch: 'spielen' };
  assert.equal(pruefe(r, bett), false, 'Hand voll');
  r.welt.alien.haelt = null;
  takte(r, ZEITEN.tag * TAKT - r.welt.takt + 5);
  assert.equal(pruefe(r, bett), false, 'nachts');
  assert.equal(r.welt.alien.pruefungenHeute, 0);
});

test('Gestapeltes geht mit hoch und steht danach wieder obenauf', () => {
  const { r, bett } = vorbereitet();
  const stuhl = finde(r, 'stuhl');
  Object.assign(stuhl, { x: bett.x, z: bett.z, y: 0.6, auf: bett.id });
  pruefe(r, bett);
  takte(r, sek(GRIFF.anlauf + ALIEN.pruefenDauer / 2) + 1);
  assert.ok(stuhl.y > 1.2);
  takte(r, DAUER);
  assert.deepEqual([stuhl.y, stuhl.auf, bett.y], [0.6, bett.id, 0]);
});

test('Während der Prüfung daruntergeschoben oder daruntergestellt: Danach steckt nichts ineinander', () => {
  const { r, bett } = vorbereitet();
  pruefe(r, bett);
  takte(r, sek(GRIFF.anlauf) + 12);
  Object.assign(finde(r, 'stuhl'), { x: bett.x, z: bett.z });
  stelle(r, 0, bett.x, bett.z + 0.6);
  takte(r, DAUER);
  nichtsIneinander(r, 'nach der Prüfung');
});
