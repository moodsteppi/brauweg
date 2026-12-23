import assert from 'node:assert/strict';
import test from 'node:test';
import { umfeldFuer } from '../src/haus.js';
import type { Runde } from '../src/runde.js';
import { moebelVon, stelleMoebel } from '../src/welt.js';
import { TAKT, TUNNEL_WEG, ZEITEN } from '../src/werte.js';
import { runde, takte } from './hilfe.js';
import { figur, setze, springe, zahl } from './wege-hilfe.js';

/** Neben dem Bett (Kante bei x = 1,4), mit Löffel. */
const ansBett = (r: Runde, i = 0, z = 1.4): void => { setze(figur(r, i), 1.7, z).material = ['loeffel']; };
const grabe = (r: Runde, i = 0, an = true): boolean => r.handeln(i + 1, { art: 'halten', an });
const NACHT = ZEITEN.nacht * TAKT;

test('Gegraben wird nur nachts, nur mit Werkzeug und nur unter Bett oder Teppich', () => {
  const r = runde();
  ansBett(r);
  // Derselbe Knopf tut am Bett auch anderes: Tippen versteckt, Halten zieht am Tag das Bett. Nur gegraben wird nicht.
  r.handeln(1, { art: 'benutzen' }); takte(r, 1);
  assert.equal(figur(r).zustand, 'versteckt');
  assert.equal(r.welt.wege.tunnel.length, 0, 'Tippen gräbt nicht');
  r.handeln(1, { art: 'benutzen' }); takte(r, 1);
  assert.equal(figur(r).versteckIn, null);
  ansBett(r);
  grabe(r); takte(r, 20);
  assert.notEqual(figur(r).zustand, 'graebt');
  assert.equal(r.welt.wege.tunnel.length, 0, 'am Tag');
  grabe(r, 0, false);
  springe(r, 'nacht', 1);
  figur(r).material = ['seil'];
  grabe(r); takte(r, 20);
  assert.equal(r.welt.wege.tunnel.length, 0, 'ohne Löffel und Feder');
  grabe(r, 0, false);
  setze(figur(r), 3, 1.5).material = ['feder'];
  grabe(r); takte(r, 20);
  assert.equal(r.welt.wege.tunnel.length, 0, 'mitten im Zimmer');
  grabe(r, 0, false);
  ansBett(r);
  figur(r).material = ['feder'];
  grabe(r); takte(r, 20);
  assert.equal(r.welt.wege.tunnel.length, 1);
  assert.ok(Math.abs(r.welt.wege.tunnel[0]!.gegraben - 1) < 0.06);
  assert.deepEqual(figur(r).material, ['feder'], 'Werkzeug nutzt sich nicht ab');
});

for (const menschen of [1, 2, 3] as const) {
  test(`${menschen} Menschen, einer gräbt: zwei Nächte, nie eine, und der Fortschritt bleibt`, () => {
    const r = runde(menschen);
    springe(r, 'nacht', 1);
    ansBett(r); grabe(r);
    takte(r, NACHT - 2);
    const t = r.welt.wege.tunnel[0]!;
    const nachEiner = t.gegraben;
    assert.ok(!t.fertig);
    assert.ok(nachEiner <= TUNNEL_WEG.jeNacht * r.zahlen.grabzeit + 1e-6 && nachEiner > r.zahlen.grabzeit / 2);
    springe(r, 'tag', 2);
    assert.equal(t.gegraben, nachEiner);
    springe(r, 'nacht', 2);
    ansBett(r); grabe(r);
    takte(r, NACHT - 2);
    assert.ok(t.fertig);
    assert.equal(r.welt.wege.tunnel.length, 1);
    assert.equal(zahl(r, 'gegraben', 0), 0, 'das Alien hört davon nichts als Lärm');
  });
}

test('Zu zweit geht es schneller, ist aber lauter', () => {
  const messe = (zuZweit: boolean): { stand: number; lautestes: number } => {
    const r = runde();
    springe(r, 'nacht', 1);
    ansBett(r); grabe(r);
    if (zuZweit) { ansBett(r, 1, 1.2); grabe(r, 1); }
    takte(r, 200);
    assert.equal(r.welt.wege.tunnel.length, 1);
    return { stand: r.welt.wege.tunnel[0]!.gegraben, lautestes: Math.max(...r.welt.laerm.geraeusche.map((g) => g.staerke)) };
  };
  const [einer, zwei] = [messe(false), messe(true)];
  assert.ok(zwei.stand > einer.stand * 1.4 && zwei.stand < einer.stand * 2);
  assert.ok(zwei.lautestes > einer.lautestes * 1.5);
});

test('In kurzen Tippern graben ist nicht leiser', () => {
  const r = runde();
  springe(r, 'nacht', 1);
  ansBett(r);
  let laut = 0;
  for (let i = 0; i < 12; i++) {
    grabe(r); takte(r, 6); grabe(r, 0, false); takte(r, 1);
  }
  laut = zahl(r, 'geraeusch');
  assert.ok(laut >= 2, `${laut} Geräusche`);
});

test('Loslassen und der Morgen beenden das Graben', () => {
  const r = runde();
  springe(r, 'nacht', 1);
  ansBett(r); grabe(r); takte(r, 5);
  assert.equal(figur(r).zustand, 'graebt');
  grabe(r, 0, false); takte(r, 1);
  assert.equal(figur(r).zustand, 'steht');
  grabe(r); takte(r, 5);
  springe(r, 'tag', 2);
  takte(r, 1);
  assert.equal(figur(r).zustand, 'steht');
});

/** Ein fertiges Loch unter dem Bett in der zweiten Nacht. */
function fertigerTunnel(): Runde {
  const r = runde();
  springe(r, 'nacht', 1);
  ansBett(r); grabe(r); takte(r, 2); grabe(r, 0, false);
  Object.assign(r.welt.wege.tunnel[0]!, { gegraben: r.zahlen.grabzeit, fertig: true });
  return r;
}

test('Fertig führt er hinaus, auch am Tag, auf einen freien Platz neben dem Haus', () => {
  const r = fertigerTunnel();
  springe(r, 'tag', 2);
  const f = figur(r);
  assert.ok(r.handeln(1, { art: 'benutzen' }));
  assert.equal(f.ort, 'tisch');
  assert.ok(f.x < 0);
  assert.ok(!umfeldFuer('tisch', r.welt.zimmer, r.welt.moebel).hindernisse.some((h) => Math.abs(f.x - h.x) < h.b / 2 && Math.abs(f.z - h.z) < h.t / 2));
  assert.deepEqual(f.weg, { art: 'tunnel', tunnel: 0 });
  assert.equal(zahl(r, 'draussen', 0), 0);
});

test('Verdeckt bleibt er geheim, auch mitten im scharfen Bereich', () => {
  const r = fertigerTunnel();
  springe(r, 'tag', 2);
  const t = r.welt.wege.tunnel[0]!;
  Object.assign(r.welt.alien, { blick: { x: t.x, z: t.z }, blickZiel: { x: t.x, z: t.z } });
  takte(r, 40);
  assert.equal(t.entdeckt, false);
  assert.deepEqual(r.sichtFuer(0).wege.tunnel, []);
  assert.equal(JSON.stringify(r.sichtFuer(0).teile).includes('tunnel'), false);
  assert.equal(r.sichtFuer(1).wege.tunnel.length, 1);
});

test('Weggezogen ist er offen: entdeckt nur im scharfen Bereich, zugedrückt mit der Hand, dann geht er nicht mehr', () => {
  const r = fertigerTunnel();
  springe(r, 'tag', 2);
  const t = r.welt.wege.tunnel[0]!, a = r.welt.alien;
  Object.assign(a, { blick: { x: 5.5, z: 4.5 }, blickZiel: { x: 5.5, z: 4.5 }, scharfRadius: 2 });
  moebelVon(r.welt, 1)!.z = 3.9;
  takte(r, 5);
  assert.equal(t.verdecktVon, null);
  assert.equal(t.entdeckt, false, 'unscharf sieht das Alien kein Loch');
  a.blick = { x: t.x, z: t.z }; a.blickZiel = { ...a.blick };
  takte(r, 1);
  assert.ok(t.entdeckt);
  assert.equal(zahl(r, 'tunnelEntdeckt', 0), 1);
  assert.equal(r.sichtFuer(0).wege.tunnel[0]!.gegraben, 0);
  assert.equal(t.zu, false, 'entdeckt ist noch nicht zu');
  const greife = (greift: boolean): void => {
    r.handeln(0, { art: 'hand', x: t.x, y: 0.5, z: t.z, greift });
  };
  Object.assign(a.hand, { x: t.x, y: 0.5, z: t.z });
  greife(true);
  takte(r, TUNNEL_WEG.zudruecken * TAKT - 5);
  greife(false); takte(r, 1);
  greife(true); takte(r, 10);
  assert.equal(t.zu, false, 'absetzen fängt von vorn an');
  takte(r, TUNNEL_WEG.zudruecken * TAKT);
  assert.ok(t.zu);
  ansBett(r);
  assert.equal(r.handeln(1, { art: 'benutzen' }), false);
});

test('Teppich darüber verdeckt ein offenes Loch wieder, ein getragenes oder gehaltenes Bett nicht', () => {
  const r = fertigerTunnel();
  const t = r.welt.wege.tunnel[0]!, bett = moebelVon(r.welt, 1)!;
  bett.inDerHand = true;
  takte(r, 1);
  assert.equal(t.verdecktVon, null);
  const teppich = stelleMoebel(r.welt, 'teppich', t.x, t.z);
  takte(r, 1);
  assert.equal(t.verdecktVon, teppich.id);
});
