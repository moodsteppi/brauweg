/** Etwas Schweres auf einem Loch im Boden: Dann ist es zu, bis das Alien es wieder nimmt oder jemand es von unten wegstemmt, und das hört jeder. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DINGMASS, DURCHGAENGE, dingPasst, machtDicht, versteckBei } from '../src/jagd/arena.js';
import { lochDarunter } from '../src/jagd/dinge.js';
import type { Runde } from '../src/jagd/runde.js';
import { LOECHER, TIEFE, untenDrin } from '../src/jagd/tunnel.js';
import type { Mensch, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DINGWERTE, SCHLAG, TAKT } from '../src/jagd/werte.js';
import { gemeldet, greife, handUeber, runde, rundeMitAlien, schlage, takte } from './jagd-hilfe.js';

const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const nummer = (art: keyof typeof DINGMASS): number => DINGE.find((d) => d.art === art)!.nr;
const BUCH = nummer('buch');
/** Ringsum ist Platz. */
const LOCH = 2;
/** Nur dieses Ding ist noch da, und das Alien hat es in der Hand. */
function inDerHand(r: Runde, nr: number): void {
  for (const d of r.welt.dinge) if (d.nr !== nr) d.lage = 'kaputt';
  const d = r.welt.dinge[nr]!;
  handUeber(r, d);
  greife(r, d);
  for (let i = 0; i < 2 * TAKT && !r.welt.alien.haelt; i++) r.schritt();
  assert.equal(r.welt.alien.haelt?.nr, nr);
}
/** Es trägt das Ding hin und lässt los. */
function legeAuf(r: Runde, nr: number, ort: Punkt): void {
  inDerHand(r, nr);
  r.welt.alien.hand = { x: ort.x, y: ALIEN.schweben, z: ort.z };
  takte(r, TAKT);
  greife(r, ort);
  for (let i = 0; i < 2 * TAKT && r.welt.alien.haelt; i++) { r.welt.alien.hand = { x: ort.x, y: ALIEN.schweben, z: ort.z }; r.schritt(); }
  assert.equal(r.welt.alien.haelt, null);
  takte(r, 2);
}
const zu = (r: Runde, loch: number): boolean => r.welt.durchgaenge[loch]!.zustand === 'verriegelt';
const unten = (r: Runde, nr: number, loch: number): Mensch => { const f = r.welt.menschen[nr]!; versetze(f, { x: LOECHER[loch]!.x, y: -TIEFE, z: LOECHER[loch]!.z }); return f; };

test('ein Buch über einem Loch losgelassen liegt genau darauf und macht es zu, auch von etwas daneben; Leichtes und was auf Beinen steht, nicht', () => {
  for (const daneben of [0, DINGWERTE.aufsLoch - 0.2]) {
    const r = rundeMitAlien(1), loch = LOECHER[LOCH]!;
    legeAuf(r, BUCH, { x: loch.x + daneben, z: loch.z });
    const d = r.welt.dinge[BUCH]!;
    assert.ok(abstand(d, loch) < 1e-6 && d.lage === 'steht' && zu(r, LOCH), `${daneben} m daneben: ${d.x} ${d.z}`);
    assert.equal(versteckBei(loch.x, 0, loch.z, r.welt.dinge), null, 'darunter ist kein Versteck');
  }
  for (const art of Object.keys(DINGMASS) as (keyof typeof DINGMASS)[]) {
    if (!DINGE.some((d) => d.art === art)) continue;
    assert.equal(machtDicht(nummer(art)), DINGMASS[art].weise === 'heben' && !DINGMASS[art].beine, art);
  }
  assert.ok(machtDicht(nummer('karton')) && machtDicht(BUCH) && !machtDicht(nummer('papier')) && !machtDicht(nummer('hocker')));
  assert.equal(lochDarunter(nummer('papier'), LOECHER[LOCH]!, []), null);
});

test('die meisten Löcher lassen sich zumachen; an den anderen steht ein Möbel im Weg', () => {
  const geht = LOECHER.filter((l) => dingPasst(BUCH, l, [], [], true));
  assert.ok(geht.length >= LOECHER.length * 0.6, `${geht.length} von ${LOECHER.length}`);
});

test('zu heißt zu: Von oben fällt niemand hinein, von unten kommt niemand hinauf; nimmt das Alien das Buch wieder, geht es wieder', () => {
  const r = rundeMitAlien(2), loch = LOECHER[LOCH]!;
  legeAuf(r, BUCH, loch);
  const oben = r.welt.menschen[0]!, f = unten(r, 1, LOCH);
  versetze(oben, { x: loch.x + 3, y: 0, z: loch.z });
  for (let i = 0; i < 2 * TAKT; i++) { r.handeln(1, { art: 'laufen', x: -1, z: 0, springen: i % 9 === 0 }); r.schritt(); assert.ok(!untenDrin(oben.y)); }
  assert.ok(r.handeln(2, { art: 'tun' }), 'unten macht er sich daran zu schaffen');
  takte(r, 1);
  assert.deepEqual([f.zustand, f.gang], ['knackt', null]);
  inDerHand(r, BUCH);
  takte(r, 2);
  assert.ok(!zu(r, LOCH) && f.zustand !== 'knackt');
  assert.ok(r.handeln(2, { art: 'tun' }));
  assert.equal(f.gang?.nr, LOCH);
});

test('von unten weggestemmt fliegt es beiseite, das Loch ist offen, und das Alien erfährt genau, wo; hinauf geht er erst, wenn er will', () => {
  const r = rundeMitAlien(1), loch = LOECHER[LOCH]!, d = r.welt.dinge[BUCH]!;
  legeAuf(r, BUCH, loch);
  const f = unten(r, 0, LOCH), stand = r.welt.durchgaenge[LOCH]!;
  // Ohne einen einzigen Schlüssel.
  assert.ok(r.welt.schluessel.da < r.welt.schluessel.noetig && r.handeln(1, { art: 'tun' }));
  r.schritt();
  stand.auf = stand.riegel;
  r.schritt();
  assert.deepEqual([stand.zustand, d.lage, f.zustand, f.gang], ['offen', 'fliegt', 'steht', null]);
  assert.ok(abstand(d, loch) > 2);
  const [e] = gemeldet(r, 'aufgestemmt');
  assert.deepEqual([e!.x, e!.y, e!.z, e!.durchgang], [loch.x, 0, loch.z, LOCH]);
  assert.ok(r.sichtFuer(0).ereignisse.some((x) => x.art === 'aufgestemmt' && x.x === loch.x));
  takte(r, TAKT);
  assert.ok(stand.zustand === 'offen' && d.lage === 'steht');
  // Und gleich noch einmal zu: Es ist wieder ein ganzer Riegel.
  legeAuf(r, BUCH, loch);
  assert.deepEqual([stand.zustand, stand.auf], ['verriegelt', 0]);
});

test('die Faust zerschlägt auch den Deckel, und danach ist das Loch offen', () => {
  const r = rundeMitAlien(1), loch = LOECHER[LOCH]!;
  legeAuf(r, BUCH, loch);
  while (r.welt.alien.griffPause > 0) r.schritt();
  handUeber(r, loch);
  assert.ok(schlage(r));
  takte(r, Math.ceil(SCHLAG.anlauf * TAKT) + 3);
  assert.deepEqual([r.welt.dinge[BUCH]!.lage, zu(r, LOCH)], ['kaputt', false]);
});

test('sind alle Löcher eines Tunnels zu, stemmt ein Bot eines auf und kommt wieder heraus', () => {
  const r = runde(1, 5), netz = LOECHER[LOCH]!.netz, loecher = [...LOECHER.entries()].filter(([, l]) => l.netz === netz);
  const schwer = r.welt.dinge.filter((d) => machtDicht(d.nr) && DINGE[d.nr]!.z > 0).slice(0, loecher.length);
  for (const [i, [, l]] of loecher.entries()) Object.assign(schwer[i]!, { x: l.x, z: l.z, lage: 'steht' });
  const f = unten(r, 0, LOCH);
  r.schritt();
  assert.ok(loecher.every(([nr]) => zu(r, nr)));
  r.setzeBot(1, true);
  let n = 0;
  for (; n < 60 * TAKT && untenDrin(f.y); n++) { r.welt.alien.pflicht ??= null; r.schritt(); }
  assert.ok(!untenDrin(f.y), `sitzt nach ${n / TAKT} s noch fest`);
  assert.ok(gemeldet(r, 'aufgestemmt').length >= 1);
  assert.ok(DURCHGAENGE[LOCH]!.art === 'brett');
});

test('wie weit unten jemand ist, sieht das Alien nur, wenn es hinsieht; dass das Loch zu ist, weiß es immer', () => {
  const r = rundeMitAlien(1), loch = LOECHER[LOCH]!, { alien } = r.welt, stand = r.welt.durchgaenge[LOCH]!;
  legeAuf(r, BUCH, loch);
  const sieht = (): unknown[] => { const d = r.sichtFuer(0).durchgaenge[LOCH]!; return [d.zustand, d.auf, d.fortschritt]; };
  Object.assign(stand, { auf: 1, fortschritt: 0.5 });
  assert.deepEqual(sieht(), ['verriegelt', 1, 0.5]);
  alien.hand = { x: loch.x > 34 ? 4 : 64, y: ALIEN.schweben, z: loch.z > 23 ? 4 : 42 };
  assert.deepEqual(sieht(), ['verriegelt', 0, 0]);
  // Die Menschen sehen es überall.
  assert.deepEqual([r.sichtFuer(1).durchgaenge[LOCH]!.auf, r.sichtFuer(1).durchgaenge[LOCH]!.fortschritt], [1, 0.5]);
});
