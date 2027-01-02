/** Die Tunnel: vier Netze unter dem Haus, in denen man läuft, doppelt so schnell wie oben, und in denen niemand einen greift. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ankunft, DURCHGAENGE, KARTONWEGE, TIEFE, gangDauer, imKarton } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import { KARTONLOECHER, LOECHER, TUNNEL, TUNNELNETZE, imTunnel, netzpunkte, tunnelBei, untenDrin } from '../src/jagd/tunnel.js';
import type { Mensch, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, MENSCH, TAKT, TUNNELWERTE } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, gemeldet, greife, handUeber, laufHinein, runde, rundeMitAlien, schlage, spiele, takte } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const unten = (r: Runde, nr: number): Mensch => { const f = r.welt.menschen[0]!; versetze(f, DURCHGAENGE[nr]!.b); return f; };

test('vier Netze: jedes in sich verbunden, keines mit einem anderen, und in jedem kann man sich aussuchen, wo man herauskommt', () => {
  assert.ok(TUNNELNETZE.length === 4 && LOECHER.length === 18);
  assert.equal(KARTONLOECHER.length, KARTONWEGE.filter((d) => d.art === 'bodenloch').length);
  for (const [nr, n] of TUNNELNETZE.entries()) {
    const alle = netzpunkte(n), da = new Set([0]);
    for (let i = 0; i < alle.length; i++) for (const [a, b] of n.strecken) { if (da.has(a)) da.add(b); if (da.has(b)) da.add(a); }
    assert.equal(da.size, alle.length, `Netz ${nr}`);
    assert.ok(n.loecher.length >= 3, `Netz ${nr}: nur ein Ausweg`);
  }
  // Zwischen zwei Netzen bleibt immer Erde stehen.
  for (const a of TUNNEL) for (const b of TUNNEL) {
    if (a.netz === b.netz) continue;
    for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
      const p = { x: a.a.x + ((a.b.x - a.a.x) * i) / 40, z: a.a.z + ((a.b.z - a.a.z) * i) / 40 }, q = { x: b.a.x + ((b.b.x - b.a.x) * j) / 40, z: b.a.z + ((b.b.z - b.a.z) * j) / 40 };
      assert.ok(weit(p, q) > 2 * (TUNNELWERTE.halb + MENSCH.radius) + 0.4, `Netz ${a.netz} und ${b.netz} bei ${p.x} ${p.z}`);
    }
  }
  assert.ok(TIEFE > MENSCH.hoehe + 0.6);
});

test('unten läuft man doppelt so schnell, bleibt zwischen den Wänden und springt nicht', () => {
  const n = TUNNELNETZE[0]!, von = n.loecher[0]!, zu = n.dazwischen[0]!, l = weit(von, zu), r = { x: (zu.x - von.x) / l, z: (zu.z - von.z) / l };
  const { f, vorfaelle } = spiele({ ...von, y: -TIEFE }, 10, () => E(r.x, r.z, true));
  assert.ok(Math.abs(weit(von, f) - TUNNELWERTE.schnell * MENSCH.tempo * 10 * DT) < 0.05, `${weit(von, f)}`);
  assert.ok(f.y === -TIEFE && f.amBoden && Math.abs(f.tempo - TUNNELWERTE.schnell * MENSCH.tempo) < 0.1);
  assert.ok(vorfaelle.every((v) => v.art !== 'sprung'));
  // Wer unten Unsinn drückt, steckt trotzdem nie in der Erde und kommt überallhin in seinem Netz, aber in kein anderes.
  const zufall = zufallAus(4);
  for (const [i, loch] of LOECHER.entries()) {
    let w = 0;
    const { verlauf } = spiele({ x: loch.x, y: -TIEFE, z: loch.z }, 600, (t) => { if (t % 9 === 0) w = zufall() * 2 * Math.PI; return E(Math.sin(w), Math.cos(w), zufall() < 0.2); });
    for (const g of verlauf) { assert.equal(fehlerhaft(g), null); assert.equal(tunnelBei(g.x, g.z).tunnel.netz, loch.netz, `Loch ${i}`); }
  }
});

test('durchs Loch im Boden des Schuhkartons geht es in ein Netz: Unten sucht man sich aus, wo man herauskommt, und die Hand kommt nicht mehr dazwischen', () => {
  for (const loch of KARTONWEGE.filter((d) => d.art === 'bodenloch')) {
    const r = rundeMitAlien(2), wer = r.welt.menschen;
    for (const d of KARTONWEGE) r.welt.durchgaenge[d.nr]!.zustand = d === loch ? 'offen' : 'zu';
    for (const f of wer) versetze(f, loch.a);
    greife(r, wer[0]!);
    takte(r, Math.ceil(gangDauer(loch) * TAKT) + 2);
    assert.ok(wer.every((f) => untenDrin(f.y) && f.verdeckt && !imKarton(f)), `Loch ${loch.nr}`);
    const { netz } = tunnelBei(loch.b.x, loch.b.z).tunnel;
    assert.ok(LOECHER.filter((l) => l.netz === netz).length >= 3);
  }
});

test('hinunter, laufen und an einem anderen Loch wieder hinauf', () => {
  const r = runde(1), f = r.welt.menschen[0]!, n = TUNNELNETZE[0]!, [erstes, zweites] = [0, 1];
  versetze(f, DURCHGAENGE[erstes]!.a);
  const hinab = Math.ceil(gangDauer(DURCHGAENGE[erstes]!) * TAKT - 1e-6);
  assert.ok(laufHinein(r, f, erstes));
  takte(r, hinab);
  assert.ok(f.gang === null && untenDrin(f.y) && f.verdeckt);
  for (const ziel of [n.dazwischen[0]!, n.loecher[1]!]) for (let i = 0; i < 80 && weit(f, ziel) > 0.4; i++) { const l = weit(f, ziel); r.handeln(1, { art: 'laufen', x: (ziel.x - f.x) / l, z: (ziel.z - f.z) / l, springen: false }); r.schritt(); }
  assert.ok(r.handeln(1, { art: 'tun' }));
  takte(r, hinab);
  const oben = ankunft(DURCHGAENGE[zweites]!, true);
  assert.deepEqual([f.x, f.y, f.z], [oben.x, 0, oben.z]);
  assert.deepEqual(gemeldet(r, 'durchgang').map((e) => [e.durchgang, e.rueck]), [[erstes, false], [zweites, true]]);
});

test('kein Griff reicht hinunter, und die Faust nur neben einem Loch (jagd-schlag.test.ts); auch unter dem Schuhkarton ist man sicher, und unten bleibt keine Spur', () => {
  for (const nr of [1, 6, 13]) {
    const r = rundeMitAlien(1), f = unten(r, nr);
    // Zu, denn sonst liefe er unter einem Loch gegen die Erde und stünde oben.
    for (const d of r.welt.durchgaenge) d.zustand = 'zu';
    r.welt.spuren.fill(null);
    handUeber(r, f);
    greife(r, f);
    takte(r, 2 * TAKT);
    // Daneben in die Dielen: Durch den Boden kommt der Schlag nicht.
    handUeber(r, { x: f.x + (f.x < 34 ? 4 : -4), z: f.z });
    schlage(r);
    for (let i = 0; i < 3 * TAKT; i++) { r.handeln(1, { art: 'laufen', x: Math.sin(i / 5), z: Math.cos(i / 5), springen: false }); r.schritt(); }
    assert.ok(untenDrin(f.y) && f.liegt === 0 && f.zustand !== 'zappelt', `Loch ${nr}`);
    assert.ok(r.welt.spuren.every((s) => s === null));
    assert.equal(r.sichtFuer(0).menschen.length, 0);
  }
  // Unter dem Schuhkarton hindurch: Dort sitzt niemand im Schuhkarton, und hinauf kommt man auch nicht.
  for (const p of KARTONLOECHER) {
    const r = runde(2), f = unten(r, 1);
    for (const d of KARTONWEGE) r.welt.durchgaenge[d.nr]!.zustand = 'offen';
    versetze(f, { ...p, y: -TIEFE });
    assert.ok(imTunnel(p.x, p.z) && !imKarton(f));
    assert.equal(r.handeln(1, { art: 'tun' }), false);
  }
});
