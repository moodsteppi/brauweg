import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DINGMASS, DURCHGAENGE, INNEN, KAESTEN, KARTONWAENDE, KASTENMASS, LACHEN, MAUERN, MOEBEL, SCHNEE, STARTLOCH, STARTPLAETZE, STATIONEN, STREICHE, istFrei, unterkante } from '../src/jagd/arena.js';
import { GARAGE, imTerrarienraum, inGarage } from '../src/jagd/grund.js';
import { KRACHMACHER, RICHTUNGEN, aufKrach, grobeRichtung, krachBei, richtungsWinkel, type Krachmacher } from '../src/jagd/krach.js';
import type { Runde } from '../src/jagd/runde.js';
import { TERRARIENRAUM } from '../src/jagd/terrarienraum.js';
import { LOECHER } from '../src/jagd/tunnel.js';
import type { Mensch, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, KRACH, KRACHARTEN, MENSCH } from '../src/jagd/werte.js';
import { HAUS, gemeldet, handUeber, raeumeAus, repariere, rundeMitAlien, takte } from './jagd-hilfe.js';
import { stufe } from './jagd-spiele-hilfe.js';

interface Kasten { x0: number; x1: number; z0: number; z1: number }
const umriss = (o: Punkt, b: number, t: number): Kasten => ({ x0: o.x - b / 2, x1: o.x + b / 2, z0: o.z - t / 2, z1: o.z + t / 2 });
const vom = (k: Krachmacher): Kasten => (k.r > 0 ? umriss(k, 2 * k.r, 2 * k.r) : umriss(k, k.b, k.t));
const beruehrt = (a: Kasten, b: Kasten, rand = 0): boolean => a.x0 - rand < b.x1 && a.x1 + rand > b.x0 && a.z0 - rand < b.z1 && a.z1 + rand > b.z0;

/** Allein im Haus, das Alien weit weg am anderen Ende, und nichts steht im Weg. */
function allein(): { r: Runde; f: Mensch } {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  handUeber(r, { x: 62, z: 42 });
  return { r, f };
}
const einer = (art: Krachmacher['art']): Krachmacher => KRACHMACHER.find((k) => k.art === art)!;
/** Läuft von links über die Mitte hinweg, mit diesem Anteil des Tempos. */
function hinweg(r: Runde, f: Mensch, k: Krachmacher, tempo: number, springt = false): void {
  const quer = k.b > 0 && k.b < k.t ? { x: 1, z: 0 } : k.t > 0 ? { x: 0, z: 1 } : { x: 1, z: 0 }, weit = (k.r || Math.min(k.b, k.t) / 2) + 1;
  versetze(f, { x: k.x - quer.x * weit, y: 0, z: k.z - quer.z * weit });
  const n = Math.ceil((2 * weit) / (MENSCH.tempo * tempo * DT));
  for (let i = 0; i < n; i++) { r.handeln(1, { art: 'laufen', x: quer.x * tempo, z: quer.z * tempo, springen: springt && i === 0 }); r.schritt(); }
}
/** So viel vom Tempo, dass es gerade noch Schleichen ist. */
const LEISE = (MENSCH.leise - 0.1) / MENSCH.tempo;

test('sie liegen in allen vier Zimmern, in der Garage und bei den Terrarien, von jeder Art gibt es welche, und keiner steckt in etwas anderem', () => {
  assert.deepEqual(new Set(KRACHMACHER.map((k) => k.art)), new Set(Object.keys(KRACHARTEN)));
  for (const [x, z] of [[17, 11], [51, 11], [17, 34], [51, 34]]) assert.ok(KRACHMACHER.filter((k) => Math.abs(k.x - x!) < 17 && Math.abs(k.z - z!) < 12).length >= 8, `${x} ${z}`);
  assert.ok(KRACHMACHER.filter(inGarage).length >= 3 && KRACHMACHER.filter(imTerrarienraum).length >= 3);
  for (const k of KRACHMACHER) {
    const u = vom(k), was = `${k.art} ${k.x} ${k.z}`;
    assert.ok([INNEN, GARAGE, TERRARIENRAUM].some((r) => u.x0 >= r.x0 && u.x1 <= r.x1 && u.z0 >= r.z0 && u.z1 <= r.z1), was);
    for (const m of [...MOEBEL.filter((f) => unterkante(f) === 0), ...KARTONWAENDE, ...(k.art === 'glocke' ? [] : MAUERN)]) assert.ok(!beruehrt(u, umriss(m, m.b, m.t)), `${was} in ${m.id}`);
    for (const d of DINGE) assert.ok(!beruehrt(u, umriss(d, DINGMASS[d.art].b, DINGMASS[d.art].t)), `${was} unter ${d.art}`);
    for (const c of KAESTEN) assert.ok(!beruehrt(u, umriss(c, KASTENMASS.b, KASTENMASS.t), 0.7), `${was} vor einem Kästchen`);
    for (const p of [...STARTPLAETZE, ...STREICHE, ...Object.values(STATIONEN), ...DURCHGAENGE.flatMap((d) => [d.a, d.b])]) assert.ok(!aufKrach(k, p.x, p.z, 0.3), `${was} bei ${p.x} ${p.z}`);
    for (const l of [...LACHEN, ...SCHNEE]) assert.ok(k.art === 'glocke' || Math.hypot((k.x - l.x) / l.rx, (k.z - l.z) / l.rz) > 1, `${was} in einem Fleck`);
    // Vor dem Startloch ist rundherum Platz: Da kommen am Anfang alle auf einmal heraus.
    assert.ok(!aufKrach(k, STARTLOCH.b.x, STARTLOCH.b.z, 2), `${was} vor dem Startloch`);
    // Wer aus einem Loch steigt, soll nicht gleich darin stehen.
    for (const l of LOECHER) assert.ok(!aufKrach(k, l.x, l.z, 0.5), `${was} über dem Loch bei ${l.x} ${l.z}`);
    for (const o of KRACHMACHER) assert.ok(o.nr <= k.nr || !beruehrt(u, vom(o)), `${was} auf ${o.art}`);
  }
});

test('in jeder Tür zwischen den Zimmern liegt etwas im Weg, und in jeder kommt man leise durch', () => {
  // Die beiden Türen in der Mauer x = 34 und die beiden in z = 23.
  for (const [achse, bei, von, bis] of [['x', 34, 8, 16], ['x', 34, 31, 39], ['z', 23, 21, 29], ['z', 23, 46, 54]] as const) {
    let frei = 0, laut = 0;
    for (let q = von + MENSCH.radius; q <= bis - MENSCH.radius; q += 0.05) {
      // Einmal geradeaus hindurch.
      const still = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].every((d) => { const p = achse === 'x' ? { x: bei + d, y: 0, z: q } : { x: q, y: 0, z: bei + d }; return !krachBei(p, MENSCH.radius * 0.5); });
      if (still) frei++; else laut++;
    }
    assert.ok(laut > frei * 2, `${achse} ${von}: ${laut} laut, ${frei} still`);
    assert.ok(frei * 0.05 >= 0.3, `${achse} ${von}: nur ${(frei * 0.05).toFixed(2)} m still`);
  }
});

test('über das eine kommt niemand leise, über das andere schon, wer schleicht; wer springt, macht keinen Ton', () => {
  for (const [art, { wann }] of Object.entries(KRACHARTEN) as [Krachmacher['art'], (typeof KRACHARTEN)['ente']][]) {
    const k = einer(art), macht = (tempo: number): number => { const { r, f } = allein(); hinweg(r, f, k, tempo); return gemeldet(r, 'krach').filter((e) => e.stelle === k.nr).length; };
    assert.ok(macht(1) >= 1, `${art}: rennend`);
    assert.equal(macht(LEISE) > 0, wann === 'immer', `${art}: schleichend`);
  }
  const { r, f } = allein();
  hinweg(r, f, einer('glocke'), 1, true);
  assert.deepEqual(gemeldet(r, 'krach'), [], 'über die Schnur gesprungen');
});

test('wer darauf still steht, macht keinen Ton, und nach einem Ton ist kurz Ruhe', () => {
  const { r, f } = allein(), k = einer('folie');
  versetze(f, { x: k.x, y: 0, z: k.z });
  takte(r, 40);
  assert.deepEqual(gemeldet(r, 'krach'), []);
  let hin = 1;
  for (let i = 0; i < 100; i++) { if (Math.abs(f.x - k.x) > 0.3) hin = -Math.sign(f.x - k.x); r.handeln(1, { art: 'laufen', x: hin, z: 0, springen: false }); r.schritt(); }
  const zeiten = gemeldet(r, 'krach').map((e) => e.um);
  assert.ok(zeiten.length >= 4 && zeiten.length <= 6, `${zeiten.length}`);
  for (let i = 1; i < zeiten.length; i++) assert.ok(zeiten[i]! - zeiten[i - 1]! >= KRACHARTEN.folie.pause - 1e-6);
});

test('das Alien erfährt nur eine von acht Richtungen: nicht wer, nicht wo und nicht was', () => {
  const { r, f } = allein(), k = KRACHMACHER.find((x) => x.art === 'ente' && x.x < 25 && x.z < 20)!, ab = r.letztesEreignis;
  hinweg(r, f, k, 1);
  const alien = r.sichtFuer(0, ab).ereignisse, mensch = r.sichtFuer(1, ab).ereignisse;
  assert.deepEqual(alien.map((e) => Object.keys(e).sort()), [['art', 'richtung', 'um']]);
  const [e] = alien;
  assert.ok(e?.art === 'laerm');
  const { hand } = r.welt.alien, w = Math.atan2(k.x - hand.x, k.z - hand.z), daneben = Math.abs(((richtungsWinkel(e.richtung) - w + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  assert.ok(daneben <= Math.PI / RICHTUNGEN + KRACH.wackelt + 0.05, `${daneben}`);
  // Mit ihm ist der Letzte aus dem Karton, also geht im selben Augenblick das Startloch zu.
  assert.deepEqual(mensch.map((x) => x.art).filter((art) => art !== 'zugeklebt'), ['krach'], 'die Menschen hören, was es war, aber nicht, was das Alien daraus macht');
  assert.ok(f.lautBis > gemeldet(r, 'krach')[0]!.um + KRACH.laut - 1e-6, 'eine Schallwelle fände ihn jetzt');
});

test('die Richtung wackelt über die Grenzen hinweg, aber nie weiter als bis zur nächsten', () => {
  const von = { x: 0, z: 0 };
  for (let w = 0; w < 2 * Math.PI; w += 0.05) {
    const p = { x: Math.sin(w) * 20, z: Math.cos(w) * 20 }, genau = grobeRichtung(von, p, 0);
    assert.ok(genau >= 0 && genau < RICHTUNGEN);
    for (const v of [-KRACH.wackelt, KRACH.wackelt]) { const weg = (grobeRichtung(von, p, v) - genau + RICHTUNGEN) % RICHTUNGEN; assert.ok(weg <= 1 || weg === RICHTUNGEN - 1); }
  }
});

test('repariert das Alien gerade, hört es nichts, und danach kommt auch nichts nach', () => {
  const { r, f } = allein();
  r.welt.pannen.push({ spiel: 'suppe', seit: r.welt.zeit });
  assert.ok(repariere(r, 'suppe'));
  const ab = r.letztesEreignis;
  hinweg(r, f, einer('ente'), 1);
  assert.ok(stufe(r) !== null && gemeldet(r, 'krach').length > 0);
  assert.deepEqual(gemeldet(r, 'laerm'), []);
  assert.ok(!r.sichtFuer(0, ab).ereignisse.some((e) => e.art === 'laerm' || e.art === 'krach'));
});

test('im Tunnel und auf dem Tisch macht darunter nichts einen Ton', () => {
  const k = einer('kruemel');
  assert.equal(krachBei({ x: k.x, y: -2, z: k.z }), null);
  assert.equal(krachBei({ x: k.x, y: 1.5, z: k.z }), null);
  assert.equal(krachBei({ x: k.x, y: 0, z: k.z }), k);
  for (const m of KRACHMACHER) assert.ok(istFrei(m.x + (m.r > 0 ? m.r + 0.6 : 0), 0, m.z, HAUS) || istFrei(m.x - (m.r > 0 ? m.r + 0.6 : 0), 0, m.z, HAUS), `${m.art} ${m.x} ${m.z}: niemand kommt heran`);
});
