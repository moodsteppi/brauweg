/** Heben, abstellen, wegwehen: Was das Alien mit den Verstecken macht, und dass niemand dabei im selben Griff gefangen wird. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DINGMASS, dingPasst, festmacher, istFrei } from '../src/jagd/arena.js';
import { hebe, stelleAb, wehe } from '../src/jagd/dinge.js';
import type { Runde } from '../src/jagd/runde.js';
import type { DingArt, DingStand, Kontext, Mensch, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DINGWERTE, DT, MENSCH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { falschGestellt, fehlerhaft, gemeldet, rundeMitAlien, takte } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

const EPS = 1e-6;
const ARTEN = Object.keys(DINGMASS) as DingArt[];
const HEBBAR = ARTEN.filter((a) => DINGMASS[a].weise === 'heben'), WEHBAR = ARTEN.filter((a) => DINGMASS[a].weise === 'wehen');
/** Eines dieser Art, möglichst mitten im Haus. */
const eins = (art: DingArt): number => DINGE.filter((d) => d.art === art).sort((a, b) => Math.hypot(a.x - 24, a.z - 15) - Math.hypot(b.x - 24, b.z - 15))[0]!.nr;
const hand = (r: Runde, p: Punkt, greift: boolean): void => { r.handeln(0, { art: 'hand', x: p.x, z: p.z, greift }); };
/** Die Hand hängt schon über der Stelle und tut nichts. */
function handUeber(r: Runde, p: Punkt): void { r.welt.alien.hand = { x: p.x, y: 4, z: p.z }; hand(r, p, false); takte(r, 2); }
/** Drückt über diesem Ding, bis es hochgehoben oder weggeweht ist. */
function nimm(r: Runde, nr: number): DingStand {
  const d = r.welt.dinge[nr]!;
  handUeber(r, d);
  hand(r, d, true);
  for (let i = 0; i < 20 && d.lage === 'steht'; i++) r.schritt();
  assert.notEqual(d.lage, 'steht');
  return d;
}
/** Hockt dort schon lange genug, dass ihn niemand sieht. */
function versteckt(r: Runde, f: Mensch, p: Punkt): void { versetze(f, { x: p.x, y: 0, z: p.z }); takte(r, MENSCH.untertauchen * TAKT + 1); assert.ok(f.verdeckt); }

// ---------------------------------------------------------------- Heben

for (const art of HEBBAR) test(`${art}: ein Druck hebt ihn nach ${DINGWERTE.anlauf} s, und wer darunter war, steht im Licht`, () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, nr = eins(art), d = r.welt.dinge[nr]!, ort = { x: d.x, z: d.z };
  versteckt(r, f, d);
  handUeber(r, d);
  assert.deepEqual(r.sichtFuer(0).menschen, []);
  hand(r, d, true);
  r.schritt();
  assert.deepEqual([r.welt.alien.anlauf!.ding, r.welt.alien.anlauf!.dauer], [nr, DINGWERTE.anlauf], 'Die Menschen sehen, dass sie nach dem Ding greift.');
  takte(r, DINGWERTE.anlauf * TAKT);
  assert.equal(d.lage, 'gehoben');
  assert.equal(r.welt.alien.haelt!.nr, nr);
  assert.ok(!f.verdeckt);
  assert.deepEqual(r.sichtFuer(0).menschen.map((m) => m.id), [0]);
  assert.deepEqual(gemeldet(r, 'dingHoch').map((e) => [e.ding, e.x, e.z]), [[nr, ort.x, ort.z]]);
  // Nichts steht mehr im Weg: Er läuft einfach los.
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false });
  takte(r, 3);
  assert.ok(f.x - ort.x > 0.6);
});

test('mit einem Ding in der Hand fängt sie niemanden, so lange sie auch drückt', () => {
  for (const art of HEBBAR) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = r.welt.dinge[eins(art)]!;
    versteckt(r, f, d);
    nimm(r, d.nr);
    // Genau über ihm, Finger drauf.
    for (let i = 0; i < 4 * TAKT; i++) { hand(r, f, true); r.schritt(); }
    assert.ok(r.welt.alien.haelt && !r.welt.alien.traegt, art);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 1);
  }
});

test('Loslassen stellt es ab, so nah wie möglich, und erst nach der Pause greift sie wieder', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = nimm(r, eins('tisch')), frei = { x: 28.8, z: 9.6 };
  versetze(f, { x: 23, y: 0, z: 16.4 });
  for (let i = 0; i < 12; i++) { hand(r, frei, true); r.schritt(); }
  hand(r, frei, false);
  r.schritt();
  const ab = r.welt.zeit, [hin] = gemeldet(r, 'dingHin');
  assert.deepEqual([d.lage, hin!.x, hin!.z, r.welt.alien.haelt], ['steht', d.x, d.z, null]);
  assert.ok(Math.hypot(d.x - frei.x, d.z - frei.z) < 3, `${Math.hypot(d.x - frei.x, d.z - frei.z)} m daneben`);
  assert.ok(Math.abs(d.von.x - r.welt.alien.hand.x) < 0.5, 'Das Bild gleitet von der Hand aus hinunter.');
  // Sofort wieder gedrückt, direkt über jemandem, den sie sieht.
  versetze(f, { x: r.welt.alien.hand.x, y: 0, z: r.welt.alien.hand.z });
  while (d.x === f.x) r.schritt();
  hand(r, f, true);
  while (!r.welt.alien.anlauf) { r.schritt(); hand(r, f, true); }
  assert.ok(r.welt.zeit - ab >= DINGWERTE.abstellen - EPS && r.welt.zeit - ab < DINGWERTE.abstellen + 0.2, `${r.welt.zeit - ab} s`);
});

test('wer es im Anlauf loslässt oder schon jemanden sieht, hebt nichts', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = r.welt.dinge[eins('tisch')]!;
  handUeber(r, d);
  hand(r, d, true);
  takte(r, 3);
  hand(r, d, false);
  takte(r, 20);
  assert.deepEqual([d.lage, gemeldet(r, 'dingHoch').length], ['steht', 0]);
  // Er läuft gerade erst unter den Tisch: Noch sieht sie ihn, also gilt der Griff ihm.
  versetze(f, { x: d.x, y: 0, z: d.z });
  hand(r, d, true);
  r.schritt();
  assert.equal(r.welt.alien.anlauf!.ding, null);
  takte(r, ALIEN.anlauf * TAKT);
  assert.deepEqual([r.welt.alien.traegt?.id, d.lage], [0, 'steht'], 'Zu spät untergetaucht.');
});

test('wer auf dem Tisch steht, fällt, wenn er hochgeht, und läuft weiter', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = r.welt.dinge[eins('tisch')]!;
  // An der Ecke, weiter vom Finger, als sie noch nach ihm griffe.
  versetze(f, { x: d.x + 1.5, y: 1.5, z: d.z });
  r.schritt();
  assert.equal(f.y, 1.5);
  hand(r, { x: d.x - 1, z: d.z }, false);
  takte(r, 20);
  hand(r, { x: d.x - 1, z: d.z }, true);
  takte(r, 24);
  assert.deepEqual([d.lage, f.y, f.amBoden, f.zustand], ['gehoben', 0, true, 'steht']);
});

test('muss das Alien gehen, stellt es ab, was es in der Hand hat', () => {
  const r = rundeMitAlien(1), d = nimm(r, eins('bank'));
  bis(r, (x) => stufe(x) === 'geht', () => hand(r, { x: 30, z: 9 }, true));
  assert.deepEqual([d.lage, r.welt.alien.haelt], ['steht', null]);
  assert.ok(dingPasst(d.nr, d, r.welt.dinge));
});

// ---------------------------------------------------------------- Wegwehen

for (const art of WEHBAR) test(`${art}: ein Druck weht ihn ein paar Meter weit weg, danach hat sie ${DINGWERTE.wehen} s Pause`, () => {
  for (const startwert of [7, 8, 9]) {
    const r = rundeMitAlien(1, startwert), f = r.welt.menschen[0]!, nr = eins(art), von = { x: DINGE[nr]!.x, z: DINGE[nr]!.z };
    versteckt(r, f, von);
    const d = nimm(r, nr), ab = r.welt.zeit;
    assert.deepEqual([d.lage, d.von, r.welt.alien.haelt, f.verdeckt], ['fliegt', von, null, false]);
    const weit = Math.hypot(d.x - von.x, d.z - von.z);
    assert.ok(weit >= DINGWERTE.weite.von * 0.75 - EPS && weit < DINGWERTE.weite.bis + 1.5, `${weit} m`);
    assert.ok(Math.abs(r.welt.alien.griffPause - DINGWERTE.wehen) < EPS);
    assert.equal(r.sichtFuer(0).alien.geste, 'wehen');
    // Loslassen und wie wild drücken hilft nichts.
    while (!r.welt.alien.anlauf) { hand(r, f, r.welt.takt % 2 === 0); r.schritt(); assert.ok(r.welt.zeit - ab < 1.3); }
    assert.ok(r.welt.zeit - ab >= DINGWERTE.wehen - EPS, `schon nach ${r.welt.zeit - ab} s`);
    assert.equal(d.lage, 'steht', 'Bis dahin liegt es längst wieder.');
    assert.ok(dingPasst(nr, d, r.welt.dinge));
  }
});

test('in der Luft verbirgt es niemanden, und wo es landet, kann man sich gleich wieder verstecken', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = nimm(r, eins('busch')), ab = r.welt.zeit;
  versetze(f, { x: d.x, y: 0, z: d.z });
  while (d.lage === 'fliegt') { r.schritt(); if (d.lage === 'fliegt') assert.ok(!f.verdeckt); }
  assert.ok(Math.abs(r.welt.zeit - ab - DINGWERTE.flug) <= DT + EPS);
  takte(r, MENSCH.untertauchen * TAKT);
  assert.ok(f.verdeckt);
});

// ---------------------------------------------------------------- Niemand wird im selben Griff gefangen

test('wer entdeckt wird, hat immer noch Zeit zum Weglaufen: Er kommt drei Meter weit, bevor sie zupacken kann', () => {
  for (const art of ARTEN) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = r.welt.dinge[eins(art)]!, von = { x: d.x, z: d.z };
    versteckt(r, f, d);
    nimm(r, d.nr);
    const ab = r.welt.zeit;
    // So schnell es geht: einmal loslassen und gleich wieder drücken, der Finger klebt an ihm. Er selbst bleibt stehen.
    for (let n = 0; !r.welt.alien.traegt; n++) { hand(r, f, n > 0); r.schritt(); assert.ok(n < 60, art); }
    const frist = r.welt.zeit - ab;
    assert.ok(frist >= (DINGMASS[art].weise === 'heben' ? DINGWERTE.abstellen : DINGWERTE.wehen) + ALIEN.anlauf - EPS, `${art}: ${frist} s`);
    assert.ok(frist * MENSCH.tempo > 3 && Math.hypot(f.x - von.x, f.z - von.z) < EPS, `${art}: ${frist * MENSCH.tempo} m`);
    assert.equal(gemeldet(r, 'gegriffen').length, 1);
  }
});

// ---------------------------------------------------------------- Wo etwas landet

test('zweitausend Mal umgeräumt, auch an den dümmsten Stellen: nie ineinander, nie auf Möbeln, nie draußen, meist nah an der Hand', () => {
  const r = rundeMitAlien(1), { welt } = r, zufall = zufallAus(11), k = { welt, zufall, melde: () => {} } as unknown as Kontext, daneben: number[] = [];
  for (let n = 0; n < 2000; n++) {
    const nr = Math.floor(zufall() * DINGE.length), d = welt.dinge[nr]!;
    if (DINGMASS[DINGE[nr]!.art].weise === 'wehen') { wehe(k, nr); d.lage = 'steht'; } else {
      hebe(k, nr);
      // Auch über Wänden, Gläsern und Kästchen und außerhalb des Hauses.
      Object.assign(welt.alien.hand, { x: -2 + zufall() * 52, z: -2 + zufall() * 34 });
      stelleAb(k);
      daneben.push(Math.hypot(d.x - welt.alien.hand.x, d.z - welt.alien.hand.z));
    }
    assert.equal(falschGestellt(welt.dinge), null, `beim ${n}. Mal`);
  }
  daneben.sort((a, b) => a - b);
  assert.ok(daneben[Math.floor(daneben.length / 2)]! < 3, `Die Hälfte landet mehr als ${daneben[Math.floor(daneben.length / 2)]} m daneben.`);
});

test('Tische stellen neben, auf und unter Leute, die springen und rennen: Niemand steckt fest, und alle kommen weg', () => {
  const zufall = zufallAus(23);
  let gestellt = 0;
  for (const startwert of [31, 32, 33]) {
    const r = rundeMitAlien(3, startwert), { welt } = r, festFuer = festmacher(), beine = DINGE.filter((d) => DINGMASS[d.art].beine).map((d) => d.nr);
    const k = { welt, zufall, melde: () => {} } as unknown as Kontext, letzte = welt.menschen.map((f) => ({ x: f.x, z: f.z, seit: 0 }));
    welt.menschen.forEach((f, i) => versetze(f, { x: 22 + 2 * i, y: 0, z: 16.2 }));
    for (let n = 0; n < 25 * TAKT && !r.vorbei; n++) {
      // Alle halbe Sekunde ein Möbel genau dorthin, wo gerade jemand ist, auch in der Luft und auf einem anderen Tisch.
      if (n % 10 === 0) {
        const f = welt.menschen[Math.floor(zufall() * 3)]!, nr = beine[Math.floor(zufall() * beine.length)]!;
        hebe(k, nr);
        Object.assign(welt.alien.hand, { x: f.x, z: f.z });
        stelleAb(k);
        gestellt++;
      }
      for (const f of welt.menschen) if (n % 14 === 0) { const w = zufall() * 2 * Math.PI; r.handeln(f.sitz, { art: 'laufen', x: Math.sin(w), z: Math.cos(w), springen: false }); } else if (n % 14 === 7) r.handeln(f.sitz, { art: 'laufen', x: Math.sin(n), z: Math.cos(n), springen: true });
      r.schritt();
      const fest = festFuer(welt.dinge);
      for (const [i, f] of welt.menschen.entries()) {
        assert.equal(fehlerhaft(f, [], fest), null, `Startwert ${startwert}, Takt ${n}, Mensch ${i}`);
        const l = letzte[i]!;
        if (Math.hypot(f.x - l.x, f.z - l.z) > 0.8) Object.assign(l, { x: f.x, z: f.z, seit: n });
        assert.ok(n - l.seit < 5 * TAKT, `Mensch ${i} kommt bei ${f.x} ${f.y} ${f.z} nicht weg`);
      }
    }
  }
  assert.ok(gestellt > 100);
});

test('ein Tisch darf genau über jemanden kommen: Der steht dann darunter und ist nach dem Untertauchen versteckt', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = nimm(r, eins('tisch')), ort = { x: DINGE[d.nr]!.x, z: DINGE[d.nr]!.z };
  versetze(f, { ...ort, y: 0 });
  hand(r, ort, false);
  r.schritt();
  assert.deepEqual([d.lage, d.x, d.z], ['steht', ort.x, ort.z]);
  assert.ok(istFrei(f.x, f.y, f.z, festmacher()(r.welt.dinge)) && !f.verdeckt);
  takte(r, MENSCH.untertauchen * TAKT);
  assert.ok(f.verdeckt);
});
