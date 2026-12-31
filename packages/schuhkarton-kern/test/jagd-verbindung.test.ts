/** Der offene Gang zwischen Bad und Garage (VERBINDUNG in grund.ts): Menschen laufen einfach hindurch, die Hand langt hinein, und die Bots kennen ihn. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABLAGEN, BAD, BOEDEN, DINGE, DURCHGAENGE, FEST, GARAGE, KAESTEN, MAUER, STATIONEN, STREICHE, amHohenVorbei, dingFlaeche, dingPasst, drinnen, flaecheUnter, freieSicht, inWand, istFrei, istVerdeckt, kreisGegen, raumBei, unterkante } from '../src/jagd/arena.js';
import { knotenBei, lagemacher, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { nebenDerGarage } from '../src/jagd/fliegerplatz.js';
import { AUSSENWAENDE, GANGSTURZ, VERBINDUNG, aufsGelaende, bereichBei, imBad, inGarage, insHaus, inVerbindung } from '../src/jagd/grund.js';
import { KRACHMACHER } from '../src/jagd/krach.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, FLITZER, MENSCH } from '../src/jagd/werte.js';
import { E, HAUS, fehlerhaft, greife, handUeber, runde, rundeMitAlien, spiele, zeige } from './jagd-hilfe.js';

const V = VERBINDUNG, Z = (V.z0 + V.z1) / 2, X = (V.x0 + V.x1) / 2, IM_BAD = { x: 29.6, y: 0, z: Z }, IN_GARAGE = { x: 38.6, y: 0, z: Z };

test('von einem Raum in den anderen läuft man einfach hindurch, in beide Richtungen, an jeder Seite und schräg, ohne hängen zu bleiben', () => {
  for (const [ab, nach, r] of [[IM_BAD, inGarage, 1], [IN_GARAGE, imBad, -1]] as const) {
    assert.ok(!nach(ab));
    // Schräg gegen die Wand gedrückt gleitet er an ihr entlang; an der Ecke der Öffnung kommt er herum. In der Garage steht gleich daneben der Käfig.
    for (const [z, quer] of [[Z, 0], [V.z0 + 0.3, 0], [V.z1 - 0.3, 0], [Z, 0.4], [Z, -0.4], [V.z0 - 0.1, 0.12], [r > 0 ? V.z1 + 0.1 : V.z1 - 0.25, -0.12]] as const) {
      const s = spiele({ ...ab, z }, 50, () => E(r * Math.cos(quer), Math.sin(quer))), durch = s.verlauf.findIndex((f) => (r > 0 ? f.x > V.x1 + 0.5 : f.x < V.x0 - 0.5));
      assert.ok(durch > 0, `${r} ${z} ${quer}: bis ${s.f.x} ${s.f.z}`);
      const gerade = Math.abs((r > 0 ? V.x1 + 0.5 : V.x0 - 0.5) - ab.x) / MENSCH.tempo;
      assert.ok(durch * DT < gerade * 1.5 + 0.4, `${r} ${z} ${quer}: ${durch * DT} statt ${gerade}`);
      for (const f of s.verlauf) assert.ok(f.y === 0 && f.gang === null && fehlerhaft(f) === null, `${f.x} ${f.z}: ${fehlerhaft(f)}`);
    }
  }
  // Springen geht darin auch: Bis zur Decke ist viel Luft.
  const hoch = spiele({ x: X, y: 0, z: Z }, 20, (i) => E(0, 0, i < 3));
  assert.ok(Math.max(...hoch.verlauf.map((f) => f.y)) > MENSCH.sprung * 0.9 && V.hoch > MENSCH.sprung + MENSCH.hoehe + 1);
  // Und der Flitzer passt hindurch.
  for (let x = V.x0 - 1; x <= V.x1 + 1; x += 0.25) assert.ok(istFrei(x, 0, Z, FEST, FLITZER.radius), `${x}`);
});

test('der Gang gehört zum Haus, halb zum Bad und halb zur Garage, und daneben ist weiter nichts', () => {
  assert.deepEqual([raumBei(X - 0.1, Z), raumBei(X + 0.1, Z), bereichBei({ x: X - 0.1, z: Z }), bereichBei({ x: X + 0.1, z: Z })], ['badezimmer', 'garage', 'bad', 'garage']);
  assert.equal(X, MAUER.x);
  for (let x = V.x0 - 0.5; x <= V.x1 + 0.5; x += 0.1) {
    assert.ok(drinnen({ x, z: Z }) && !nebenDerGarage({ x, z: Z }) && flaecheUnter(x, Z, 0.01, FEST)?.y === 0, `${x}`);
    // Wer hier steht, bleibt hier stehen, auch mit so viel Abstand, wie ein Körper braucht.
    for (const rand of [0, MENSCH.radius, FLITZER.radius]) assert.deepEqual([aufsGelaende({ x, z: Z }, rand), insHaus({ x, z: Z }, rand)], [{ x, z: Z }, { x, z: Z }]);
  }
  for (const z of [V.z0 - 1, V.z1 + 1]) assert.ok(!drinnen({ x: X, z }) && nebenDerGarage({ x: X, z }) && !inVerbindung({ x: X, z }));
  // Ein großer Abstand passt nicht hinein: Dann zählen nur die Räume.
  for (const rand of [1.5, 3]) { const p = insHaus({ x: X + 0.1, z: Z }, rand); assert.ok(p.x === GARAGE.x0 + rand && p.z === Z, `${p.x} ${p.z}`); }
});

test('die Wände schließen lückenlos an, die Decke auch, und die Nummern der alten Wände sind geblieben', () => {
  const zu = (x: number, y: number, z: number): boolean => [...AUSSENWAENDE, GANGSTURZ].some((w) => Math.abs(w.x - x) <= w.b / 2 + 1e-9 && Math.abs(w.z - z) <= w.t / 2 + 1e-9 && w.y >= y && unterkante(w) <= y);
  for (let z = BAD.z0; z <= BAD.z1; z += 0.05) for (const y of [0.1, 3, 11]) for (const x of [V.x0 + 0.3, V.x1 - 0.3]) assert.equal(zu(x, y, z), y > V.hoch || z <= V.z0 + 1e-9 || z >= V.z1 - 1e-9, `${x} ${y} ${z}`);
  for (let x = V.x0; x <= V.x1; x += 0.05) for (const z of [V.z0 - 0.05, V.z1 + 0.05]) assert.ok(zu(x, 2, z), `${x} ${z}`);
  assert.deepEqual(AUSSENWAENDE.map((w) => w.id), AUSSENWAENDE.map((_, i) => `aussen-${i}`));
  // An der 6 hängt das Loch im Rolltor.
  assert.ok(AUSSENWAENDE[6]!.x > GARAGE.x1);
});

test('nichts steht davor oder darin: weder Möbel noch Dinge, Kästchen, Werkzeug, Stationen, Krachmacher oder ein Durchgang', () => {
  const lauf = { id: 'lauf', x: X, z: Z, b: V.x1 - V.x0 + 4, t: V.z1 - V.z0, y: MENSCH.hoehe, dicke: MENSCH.hoehe }, trifftLauf = (x: number, z: number, r: number): boolean => kreisGegen(x, z, r, lauf) !== null;
  for (const f of FEST) if (!BOEDEN.has(f) && unterkante(f) < V.hoch - 0.01) assert.ok(Math.abs(f.x - lauf.x) >= (f.b + lauf.b) / 2 - 1e-9 || Math.abs(f.z - lauf.z) >= ((f.rund ? f.b : f.t) + lauf.t) / 2 - 1e-9, f.id);
  for (const d of DINGE) { const f = dingFlaeche(d.nr, d); assert.ok(Math.abs(f.x - lauf.x) >= (f.b + lauf.b) / 2 || Math.abs(f.z - lauf.z) >= (f.t + lauf.t) / 2, `${d.art} ${d.x} ${d.z}`); }
  for (const p of [...KAESTEN, ...Object.values(STATIONEN), ...KRACHMACHER, ...STREICHE, ...ABLAGEN, ...DURCHGAENGE.flatMap((d) => [d.a, d.b])]) assert.ok(!trifftLauf(p.x, p.z, 0.05), `${JSON.stringify(p)}`);
  // Auch das Alien stellt nichts hinein: Sonst wäre er zu.
  const stand = runde().welt.dinge;
  for (let x = V.x0; x <= V.x1; x += 0.25) for (const d of DINGE) assert.ok(!dingPasst(d.nr, { x, z: Z }, stand), `${d.art} ${x}`);
});

test('hindurch sieht man nur durch den Gang, und in ihm ist niemand gedeckt', () => {
  const sieht = (a: readonly [number, number], b: readonly [number, number], rand = 0): boolean => { const [p, q] = [{ x: a[0], z: a[1] }, { x: b[0], z: b[1] }], hin = freieSicht(p, q, rand); assert.equal(freieSicht(q, p, rand), hin, `${a} ${b}`); return hin; };
  for (const [a, b] of [[[28, Z], [44, Z]], [[X, Z], [20, Z]], [[X, Z], [50, Z + 1]], [[X - 1, Z], [X + 1, Z]], [[31, 54.6], [38, 57]]] as const) assert.ok(sieht(a, b), `${a} ${b}`);
  for (const [a, b] of [[[28, 52], [44, 52]], [[28, 62], [44, 62]], [[20, 50], [44, 62]], [[31, 50], [37, 62]], [[X, Z], [31, 49]], [[X, Z], [37, 62]]] as const) assert.ok(!sieht(a, b), `${a} ${b}`);
  // Dicht am Rand reicht es ohne Abstand, mit Abstand nicht mehr.
  assert.ok(sieht([28, V.z0 + 0.1], [44, V.z0 + 0.1]) && !sieht([28, V.z0 + 0.1], [44, V.z0 + 0.1], 0.3));
  // Aus dem Wohnzimmer durch die Badtür, das Bad und den Gang; durch die Wand daneben nicht. Und die alten Fälle gelten weiter.
  assert.ok(sieht([19.6, 45.5], [19.6, 50]) && !sieht([30.6, 45.5], [30.6, 50]) && !sieht([34, 45], [34, Z]) && !sieht([20, 40], [44, Z]) && !sieht([-4, 44], [X, Z]));
  assert.ok(sieht([57, 45], [57, 52]) && !sieht([57, 45], [X, Z]) && !sieht([57, 45], [30, 60]));
  for (let x = V.x0; x <= V.x1; x += 0.5) assert.ok(!istVerdeckt(x, 0, Z, []));
});

test('die Hand kommt hinein, hält dort nie in einer Wand und greift, wer darin steht', () => {
  for (let x = V.x0 - 1; x <= V.x1 + 1; x += 0.2) for (let z = V.z0 - 2; z <= V.z1 + 2; z += 0.2) { const p = amHohenVorbei({ x, z }); assert.ok(!inWand(p) && drinnen(p), `${x} ${z}: ${p.x} ${p.z}`); }
  assert.deepEqual(amHohenVorbei({ x: X, z: Z }), { x: X, z: Z });
  // Weiter hinten reicht der Wildgarten ein Stück neben das Bad: Auch dort hält sie nichts auf.
  for (const p of [{ x: 33.2, z: 70 }, { x: 33.2, z: 80 }]) assert.deepEqual(amHohenVorbei(p), p);
  // In einem Zug aus dem Bad in die Garage, ohne auszuweichen.
  const r = rundeMitAlien(2);
  handUeber(r, { x: 24, z: Z });
  assert.ok(zeige(r, { x: 40, z: Z }));
  for (let i = 0; i < 400 && r.welt.alien.hand.x < 39.8; i++) { r.schritt(); assert.ok(Math.abs(r.welt.alien.hand.z - Z) < 0.05 && !inWand(r.welt.alien.hand), `${r.welt.alien.hand.x} ${r.welt.alien.hand.z}`); }
  assert.ok(r.welt.alien.hand.x >= 39.8, `${r.welt.alien.hand.x}`);
  const q = rundeMitAlien(2), f = q.welt.menschen[0]!;
  versetze(f, { x: X, y: 0, z: Z });
  versetze(q.welt.menschen[1]!, { x: 10, y: 0, z: 10 });
  handUeber(q, { x: X - 2.5, z: Z });
  assert.ok(greife(q, { x: X, z: Z }));
  for (let i = 0; i < 60 && f.zustand !== 'zappelt'; i++) q.schritt();
  assert.equal(f.zustand, 'zappelt');
});

test('das Wegenetz verbindet beide Räume durch den Gang, und wer in die Garage will, nimmt ihn', () => {
  const n = netz(), lage = lagemacher()(runde().welt), such = { zu: new Set<number>(), gesperrt: new Set<string>(), haende: [], lage };
  for (const k of n.knoten) if (k.y === 0 && inVerbindung(k)) assert.ok(k.kanten.some((e) => e.art === 'gehen' && n.knoten[e.nach]!.x > k.x) && k.kanten.some((e) => e.art === 'gehen' && n.knoten[e.nach]!.x < k.x), `${k.x} ${k.z}`);
  for (const [a, b] of [[{ x: 24, y: 0, z: 52 }, { x: 41.5, y: 0, z: 56 }], [{ x: 41.5, y: 0, z: 56 }, { x: 24, y: 0, z: 52 }]]) {
    const start = knotenBei(n, a!), ziel = knotenBei(n, b!), karte = sucheWege(n, { ...such, start }), weg = wegNach(karte, ziel);
    assert.ok(weg.length > 0 && weg.every((s) => s.kante.art === 'gehen'), 'ohne Durchgang und ohne Sprung');
    assert.ok(weg.some((s) => inVerbindung(n.knoten[s.kante.nach]!)) && karte.dauer[ziel]! < 7, `${karte.dauer[ziel]}`);
  }
  assert.ok(HAUS.length > FEST.length);
});
