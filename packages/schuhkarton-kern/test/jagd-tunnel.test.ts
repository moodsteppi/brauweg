/** Die Tunnel: vier Netze unter dem Haus, in denen man läuft, doppelt so schnell wie oben, und in denen niemand einen greift. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, GLAESER, GLASLOECHER, GLASMASS, TIEFE, gangDauer, raumBei } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import { LOECHER, TUNNEL, TUNNELNETZE, imTunnel, tunnelBei, untenDrin } from '../src/jagd/tunnel.js';
import type { Mensch, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { wirkungVonTun } from '../src/jagd/tun.js';
import { DT, GLASWERTE, MENSCH, TAKT, TUNNELWERTE } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, gemeldet, greife, handUeber, runde, rundeMitAlien, schlage, spiele, takte } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const unten = (r: Runde, nr: number): Mensch => { const f = r.welt.menschen[0]!; versetze(f, DURCHGAENGE[nr]!.b); return f; };

test('vier Netze: jedes in sich verbunden, keines mit einem anderen, und in jedem kann man sich aussuchen, wo man herauskommt', () => {
  assert.ok(TUNNELNETZE.length === 4 && LOECHER.length === 15);
  for (const [nr, n] of TUNNELNETZE.entries()) {
    const alle = [...n.loecher, ...n.dazwischen], da = new Set([0]);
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

test('neben jedem Glas ist ein Loch: Wer frei wird, steht davor, drückt einmal und ist weg, bevor ihn die Hand wieder greifen kann', () => {
  for (const g of GLAESER) {
    const loch = GLASLOECHER[g.nr]!, abstand = weit(loch.a, g);
    assert.ok(loch.art === 'brett' && raumBei(loch.a.x, loch.a.z) === raumBei(g.x, g.z));
    // Dicht daneben, aber außer Reichweite des Glases: Über dem Loch heißt der Knopf immer „hinunter“, auch wenn drinnen noch jemand sitzt.
    assert.ok(abstand > GLASMASS.radius + GLASWERTE.reichweite + 0.1 && abstand < GLASMASS.radius + 1.1, `Glas ${g.nr}: ${abstand}`);
    const r = rundeMitAlien(5), { menschen, glaeser } = r.welt, wer = menschen.slice(0, 2);
    for (const f of wer) { versetze(f, { x: g.x, y: 0, z: g.z }); Object.assign(f, { zustand: 'im_glas', imGlas: g.nr, imGlasSeit: r.welt.zeit - GLASWERTE.dauer }); glaeser[g.nr]!.insassen.push(f.id); }
    handUeber(r, g);
    r.schritt();
    assert.deepEqual(gemeldet(r, 'befreit').map((e) => e.mensch), [0, 1]);
    for (const f of wer) {
      assert.deepEqual(wirkungVonTun({ figur: f, glaeser: [], kaesten: [], durchgaenge: r.welt.durchgaenge, schluessel: r.welt.schluessel, werkzeuge: [], streiche: [] }), { art: 'hindurch', nr: loch.nr, rueck: false });
      assert.ok(r.handeln(f.sitz, { art: 'tun' }));
    }
    greife(r, wer[0]!);
    takte(r, Math.ceil(gangDauer(loch) * TAKT) + 1);
    assert.ok(gangDauer(loch) < MENSCH.unangreifbar && wer.every((f) => untenDrin(f.y) && f.verdeckt), `Glas ${g.nr}`);
    // Und unten kann man sich aussuchen, wohin.
    assert.ok(LOECHER.filter((l) => l.netz === LOECHER[loch.nr]!.netz).length >= 3);
  }
});

test('hinunter, laufen und an einem anderen Loch wieder hinauf', () => {
  const r = runde(1), f = r.welt.menschen[0]!, n = TUNNELNETZE[1]!, [erstes, zweites] = [4, 5];
  versetze(f, DURCHGAENGE[erstes]!.a);
  const hinab = Math.ceil(gangDauer(DURCHGAENGE[erstes]!) * TAKT - 1e-6);
  assert.ok(r.handeln(1, { art: 'tun' }));
  takte(r, hinab);
  assert.ok(f.gang === null && untenDrin(f.y) && f.verdeckt);
  for (const ziel of [n.dazwischen[0]!, n.loecher[1]!]) for (let i = 0; i < 80 && weit(f, ziel) > 0.4; i++) { const l = weit(f, ziel); r.handeln(1, { art: 'laufen', x: (ziel.x - f.x) / l, z: (ziel.z - f.z) / l, springen: false }); r.schritt(); }
  assert.ok(r.handeln(1, { art: 'tun' }));
  takte(r, hinab);
  assert.deepEqual([f.x, f.y, f.z], [DURCHGAENGE[zweites]!.a.x, 0, DURCHGAENGE[zweites]!.a.z]);
  assert.deepEqual(gemeldet(r, 'durchgang').map((e) => [e.durchgang, e.rueck]), [[erstes, false], [zweites, true]]);
});

test('kein Griff, keine Faust, kein Tisch und kein Glas reicht hinunter, und unten bleibt keine Spur', () => {
  for (const nr of [1, 6, 14]) {
    const r = rundeMitAlien(1), f = unten(r, nr);
    r.welt.spuren.fill(null);
    handUeber(r, f);
    greife(r, f);
    takte(r, 2 * TAKT);
    schlage(r);
    for (let i = 0; i < 3 * TAKT; i++) { r.handeln(1, { art: 'laufen', x: Math.sin(i / 5), z: Math.cos(i / 5), springen: false }); r.schritt(); }
    assert.ok(untenDrin(f.y) && f.liegt === 0 && f.zustand !== 'zappelt', `Loch ${nr}`);
    assert.ok(r.welt.spuren.every((s) => s === null));
    assert.equal(r.sichtFuer(0).menschen.length, 0);
  }
  for (const g of GLAESER) if (imTunnel(g.x, g.z)) {
    const r = runde(2), f = unten(r, 1);
    versetze(f, { x: g.x, y: -TIEFE, z: g.z });
    r.welt.glaeser[g.nr]!.insassen.push(1);
    assert.equal(r.handeln(1, { art: 'tun' }), false);
  }
});
