/** Der Spinnentunnel vom Bad zu den Terrarien (VERBINDUNG in grund.ts) und der Heizraum, an dem er vorbeiführt: Menschen laufen hindurch, auch auf der Kreatur, die Hand passt nicht hinein, und die Bots kennen ihn. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABLAGEN, BAD, BOEDEN, DINGE, DURCHGAENGE, FEST, KAESTEN, STATIONEN, STREICHE, amHohenVorbei, dingFlaeche, dingPasst, drinnen, flaecheUnter, freieSicht, inWand, istFrei, istVerdeckt, kreisGegen, raumBei, unterkante } from '../src/jagd/arena.js';
import { BADVERSTECKE, HEIZUNG, KESSEL, imBadversteck } from '../src/jagd/badmoebel.js';
import { HEIZRAUM, HEIZTUER } from '../src/jagd/badezimmer.js';
import { knotenBei, lagemacher, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { netzreif } from '../src/jagd/bots/netzhand.js';
import { LOCH, nebenDerGarage } from '../src/jagd/fliegerplatz.js';
import { AUSSENWAENDE, GANGSTURZ, TUNNELLUKE, VERBINDUNG, aufsGelaende, bereichBei, imBad, imHeizraum, imSpinnentunnel, imTerrarienraum, insHaus, inVerbindung } from '../src/jagd/grund.js';
import { KRACHMACHER } from '../src/jagd/krach.js';
import { TERRARIENRAUM } from '../src/jagd/terrarienraum.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, FLITZER, MENSCH, NETZ, RITT } from '../src/jagd/werte.js';
import { E, HAUS, fehlerhaft, greife, handUeber, runde, rundeMitAlien, spiele, zeige } from './jagd-hilfe.js';

const V = VERBINDUNG, Z = (V.z0 + V.z1) / 2, X = (V.x0 + V.x1) / 2, HINTEN = (HEIZUNG.x1 + V.x0) / 2, IM_BAD = { x: HINTEN, y: 0, z: Z }, DRUEBEN = { x: 36.8, y: 0, z: Z };
/** Länger als so viele Sekunden hält das Lasernetz niemanden auf, der trifft. */
const NETZZEIT = 5.6;
const LUKE = (TUNNELLUKE.von + TUNNELLUKE.bis) / 2, IM_RAUM = { x: 31.2, z: 49.6 };

test('von einem Raum in den anderen kommt man zu Fuß hindurch, in beide Richtungen, an jeder Seite und schräg, ohne hängen zu bleiben: erst laufen, dann durch das Lasernetz', () => {
  for (const [ab, nach, r] of [[IM_BAD, imTerrarienraum, 1], [DRUEBEN, imBad, -1]] as const) {
    assert.ok(!nach(ab));
    for (const [z, quer] of [[Z, 0], [V.z0 + 0.3, 0], [V.z1 - 0.3, 0], [Z, 0.3], [Z, -0.1]] as const) {
      const s = spiele({ ...ab, z }, 180, (_, f) => ({ ...E(r * Math.cos(quer), Math.sin(quer)), zieht: f.netz !== null && netzreif(f.netz) })), durch = s.verlauf.findIndex((f) => (r > 0 ? f.x > V.x1 + 0.3 : f.x < V.x0 - 0.3));
      assert.ok(durch > 0, `${r} ${z} ${quer}: bis ${s.f.x} ${s.f.z}`);
      assert.ok(durch * DT < ((V.x1 - V.x0 + 2) / MENSCH.tempo) * 1.5 + 0.4 + NETZZEIT, `${r} ${z} ${quer}: ${durch * DT}`);
      for (const f of s.verlauf) assert.ok(f.y >= 0 && f.gang === null && fehlerhaft(f) === null, `${f.x} ${f.z}: ${fehlerhaft(f)}`);
    }
  }
  // Ohne zu drücken, bleibt er vor der ersten Ebene stehen.
  for (const [ab, r, platz] of [[IM_BAD, 1, 0], [DRUEBEN, -1, NETZ.ebenen]] as const) assert.equal(spiele(ab, 200, () => E(r, 0)).f.netz?.platz, platz);
  // Springen stößt an die Decke, mehr nicht.
  const hoch = spiele({ x: V.x0 + 1, y: 0, z: Z }, 20, (i) => E(0, 0, i < 3));
  assert.ok(Math.max(...hoch.verlauf.map((f) => f.y)) <= V.hoch - MENSCH.hoehe + 1e-6 && hoch.f.y === 0);
  // Auf der Kreatur läuft man einfach hindurch, es ist ihr eigenes Netz, und mit dem Flitzer ebenso: dafür ist er gebaut. Viel Luft bleibt nicht.
  for (let x = V.x0 - 0.5; x <= V.x1 + 0.5; x += 0.25) assert.ok(istFrei(x, 0, Z, FEST, RITT.radius) && V.hoch > RITT.hoehe && istFrei(x, 0, Z, FEST, FLITZER.radius), `${x}`);
  assert.ok(V.hoch - RITT.hoehe < 0.5 && V.z1 - V.z0 < 4 * RITT.radius);
});

test('hinter der Heizung fängt er an: Hinter ihr läuft man entlang und durch ihre Spalten hinein', () => {
  const spalten = BADVERSTECKE.filter((p) => p.x > HEIZUNG.x0 && p.x < HEIZUNG.x1);
  assert.equal(spalten.length, HEIZUNG.rippen - 2);
  for (const p of spalten) {
    const s = spiele({ x: HEIZUNG.x0 - 0.8, y: 0, z: p.z }, 30, () => E(1, 0));
    assert.ok(s.f.x > HEIZUNG.x1 + 0.3, `${p.z}: ${s.f.x}`);
  }
  for (const r of [RITT.radius, FLITZER.radius]) for (let z = HEIZUNG.z0 - 1; z <= V.z1; z += 0.25) assert.ok(istFrei(HINTEN, 0, z, FEST, r), `${r} ${z}`);
  for (const p of spalten) assert.ok(imBadversteck(p) && !imBadversteck({ x: HINTEN, z: p.z }));
  // Von vorn sieht man ihn nicht, nur die Rippen davor.
  assert.ok(HEIZUNG.z0 < V.z0 && HEIZUNG.z0 + HEIZUNG.rippen * HEIZUNG.rippe + (HEIZUNG.rippen - 1) * HEIZUNG.spalt > V.z1 - 0.1 && HEIZUNG.hoch > V.hoch);
});

test('auf halbem Weg geht es durch eine Luke in den Heizraum und wieder hinaus', () => {
  const hinein = spiele({ x: LUKE, y: 0, z: Z }, 14, () => E(0, -1));
  assert.ok(imHeizraum(hinein.f) && !imSpinnentunnel(hinein.f) && hinein.f.z < HEIZRAUM.z1 - 1, `${hinein.f.z}`);
  const hinaus = spiele({ x: LUKE, y: 0, z: HEIZRAUM.z1 - 1.5 }, 40, () => E(0, 1));
  assert.ok(inVerbindung(hinaus.f), `${hinaus.f.z}`);
  // Auch wer schräg im Tunnel gegen die Wand läuft, kommt hinein.
  const schraeg = spiele({ x: V.x0 + 0.3, y: 0, z: Z }, 60, () => E(0.6, -0.8));
  assert.ok(!imSpinnentunnel(schraeg.f) && imHeizraum(schraeg.f), `${schraeg.f.x} ${schraeg.f.z}`);
  for (const r of [RITT.radius, FLITZER.radius]) for (let z = Z; z > HEIZRAUM.z1 - 1; z -= 0.2) assert.ok(istFrei(LUKE, 0, z, FEST, r), `${r} ${z}`);
});

test('der Heizraum mit dem ganzen Tunnel ist ein eigener Raum, und daneben ist weiter nichts', () => {
  assert.deepEqual([[HINTEN, Z], [V.x0 + 0.1, Z], [X, Z], [V.x1 - 0.1, Z], [V.x1 + 0.1, Z], [IM_RAUM.x, IM_RAUM.z], [LUKE, HEIZRAUM.z1 + 0.3]].map(([x, z]) => raumBei(x!, z!)), ['badezimmer', 'heizraum', 'heizraum', 'heizraum', 'terrarien', 'heizraum', 'heizraum']);
  for (let x = V.x0 - 0.5; x <= V.x1 + 0.5; x += 0.1) {
    assert.ok(drinnen({ x, z: Z }) && !nebenDerGarage({ x, z: Z }) && flaecheUnter(x, Z, 0.01, FEST)?.y === 0, `${x}`);
    // Wer hier steht, bleibt hier stehen, auch mit so viel Abstand, wie ein Körper braucht.
    for (const rand of [0, MENSCH.radius, RITT.radius, FLITZER.radius]) assert.deepEqual([aufsGelaende({ x, z: Z }, rand), insHaus({ x, z: Z }, rand)], [{ x, z: Z }, { x, z: Z }]);
  }
  // Im Heizraum selbst genauso, und überall darin ist Boden.
  for (let x = HEIZRAUM.x0 + 0.3; x < HEIZRAUM.x1 - 0.3; x += 0.3) for (let z = HEIZRAUM.z0 + 0.3; z < HEIZRAUM.z1 - 0.3; z += 0.3) {
    assert.deepEqual([bereichBei({ x, z }), aufsGelaende({ x, z }, 0.25), insHaus({ x, z }, 0.25)], ['heizraum', { x, z }, { x, z }]);
    assert.ok(drinnen({ x, z }) && !nebenDerGarage({ x, z }) && flaecheUnter(x, z, 9, FEST) !== undefined, `${x} ${z}`);
  }
  // Hinter seiner Wand ist neben dem Bad nichts mehr.
  assert.ok(!drinnen({ x: 34, z: V.z1 + 1 }) && nebenDerGarage({ x: 34, z: V.z1 + 1 }));
  for (let x = BAD.x0; x <= TERRARIENRAUM.x1; x += 0.37) for (let z = BAD.z0; z <= BAD.z1; z += 0.37) assert.ok([imBad, imHeizraum, imTerrarienraum].filter((f) => f({ x, z })).length <= 1, `${x} ${z}`);
});

test('die Wände schließen lückenlos an, darüber ist alles zu, und die Nummern der alten Wände sind geblieben', () => {
  const zu = (x: number, y: number, z: number): boolean => [...AUSSENWAENDE, ...GANGSTURZ].some((w) => Math.abs(w.x - x) <= w.b / 2 + 1e-9 && Math.abs(w.z - z) <= w.t / 2 + 1e-9 && w.y >= y && unterkante(w) <= y);
  for (const y of [0.1, 1.5, 3, 11]) {
    for (let z = BAD.z0 + 0.03; z < V.z1 + 0.5; z += 0.05) for (const x of [V.x0 + 0.3, V.x1 - 0.3]) assert.equal(zu(x, y, z), y > V.hoch || z < V.z0 || z > V.z1, `${x} ${y} ${z}`);
    for (let x = V.x0 + 0.03; x < V.x1; x += 0.05) {
      assert.ok(zu(x, y, V.z1 + 0.3), `${x} hinten`);
      assert.equal(zu(x, y, V.z0 - 0.3), y > V.hoch || x < TUNNELLUKE.von || x > TUNNELLUKE.bis, `${x} ${y} vorn`);
      assert.equal(zu(x, y, Z), y > V.hoch, `${x} ${y} darin`);
    }
    for (let z = V.z1 + 0.65; z <= BAD.z1; z += 0.05) assert.ok(zu(BAD.x1 + 0.3, y, z), `${y} ${z} Badwand`);
  }
  assert.deepEqual(AUSSENWAENDE.map((w) => w.id), AUSSENWAENDE.map((_, i) => `aussen-${i}`));
  // In einer davon sitzt das Loch im Rolltor.
  const tor = AUSSENWAENDE.find((w) => w.id === LOCH.wand)!;
  assert.ok(Math.abs(tor.z + tor.t / 2 - LOCH.z) < 0.01 && Math.abs(tor.x - LOCH.x) < tor.b / 2);
});

test('nichts steht davor oder darin: weder Möbel noch Dinge, Kästchen, Werkzeug, Stationen, Krachmacher oder ein Durchgang', () => {
  const rund = { y: MENSCH.hoehe, dicke: MENSCH.hoehe }, lauf = { id: 'lauf', x: (HEIZUNG.x1 + V.x1 + 1) / 2, z: Z, b: V.x1 + 1 - HEIZUNG.x1, t: V.z1 - V.z0, ...rund };
  const schacht = { id: 'schacht', x: LUKE, z: HEIZRAUM.z1 - 0.3, b: TUNNELLUKE.bis - TUNNELLUKE.von, t: 1.8, ...rund }, tuer = { id: 'tuer', x: 30.05, z: 46.6, b: 1.3, t: 3.2, ...rund };
  for (const frei of [lauf, schacht, tuer]) {
    for (const f of FEST) if (!BOEDEN.has(f) && unterkante(f) < V.hoch - 0.16) assert.ok(Math.abs(f.x - frei.x) >= (f.b + frei.b) / 2 - 1e-9 || Math.abs(f.z - frei.z) >= ((f.rund ? f.b : f.t) + frei.t) / 2 - 1e-9, `${frei.id}: ${f.id}`);
    for (const d of DINGE) { const f = dingFlaeche(d.nr, d); assert.ok(Math.abs(f.x - frei.x) >= (f.b + frei.b) / 2 || Math.abs(f.z - frei.z) >= (f.t + frei.t) / 2, `${frei.id}: ${d.art} ${d.x} ${d.z}`); }
    for (const p of [...KAESTEN, ...Object.values(STATIONEN), ...KRACHMACHER, ...STREICHE, ...ABLAGEN, ...DURCHGAENGE.flatMap((d) => [d.a, d.b])]) assert.ok(kreisGegen(p.x, p.z, 0.05, frei) === null, `${frei.id}: ${JSON.stringify(p)}`);
  }
  // Auch das Alien stellt nichts hinein: Sonst wäre er zu.
  const stand = runde().welt.dinge;
  for (let x = V.x0; x <= V.x1; x += 0.25) for (const d of DINGE) assert.ok(!dingPasst(d.nr, { x, z: Z }, stand), `${d.art} ${x}`);
});

test('im Tunnel sieht einen niemand; in den Heizraum sieht man nur durch seine Tür und durch keine Wand', () => {
  const sieht = (a: readonly [number, number], b: readonly [number, number], rand = 0): boolean => { const [p, q] = [{ x: a[0], z: a[1] }, { x: b[0], z: b[1] }], hin = freieSicht(p, q, rand); assert.equal(freieSicht(q, p, rand), hin, `${a} ${b}`); return hin; };
  for (let x = V.x0 + 0.1; x < V.x1; x += 0.5) {
    assert.ok(istVerdeckt(x, 0, Z, []), `${x}`);
    for (const von of [[20, 52], [HINTEN, Z], [44, Z], [LUKE, 50], [30.9, 44]] as const) assert.ok(!sieht(von, [x, Z]), `${von} ${x}`);
  }
  assert.ok(istVerdeckt(LUKE, 0, HEIZRAUM.z1 + 0.3, []) && sieht([V.x0 + 0.2, Z], [V.x1 - 0.2, Z]));
  // Durch die Tür vom Wohnzimmer aus, aber weder durch die Wand daneben noch vom Bad oder von den Terrarien her.
  assert.ok(sieht([30.9, 44], [31, 50]) && sieht([30.9, 44], [30, 51.5]) && !sieht([24, 45], [31, 50]) && !sieht([30.9, 44], [25, 50]) && !sieht([30.9, 44], [30, 56]));
  for (const a of [[24, 50], [26.9, 48], [30, 56], [20, 60], [37, 50], [44, 50]] as const) assert.ok(!sieht(a, [IM_RAUM.x, IM_RAUM.z]), `${a}`);
  // Das Bad selbst bleibt, wie es war, nur um die Ecke vom Heizraum sieht niemand.
  assert.ok(sieht([10, 50], [30, 58]) && sieht([24, 48], [24, 60]) && sieht([5, 60], [31, 60]) && !sieht([26.9, 48], [31.5, 56]));
  assert.ok(sieht([19.6, 45.5], [19.6, 50]) && !sieht([20, 40], [44, Z]) && !sieht([-4, 44], [X, Z]) && sieht([57, 45], [57, 52]) && !sieht([57, 45], [30, 60]));
});

test('die Hand kommt durch die große Tür in den Heizraum und greift dort, aber nie in den Tunnel', () => {
  for (let x = V.x0 - 2; x <= V.x1 + 2; x += 0.2) for (let z = 46.5; z <= V.z1 + 2; z += 0.2) {
    const p = amHohenVorbei({ x, z });
    assert.ok(!inWand(p) && drinnen(p) && !imSpinnentunnel(p), `${x} ${z}: ${p.x} ${p.z}`);
  }
  for (const p of [IM_RAUM, { x: (HEIZTUER.von + HEIZTUER.bis) / 2, z: 46.6 }, { x: 33.2, z: 70 }, { x: 33.2, z: 80 }]) assert.deepEqual(amHohenVorbei(p), p);
  // Wer im Heizraum steht, den erwischt sie von der Station aus. Im Tunnel gleich daneben nicht.
  for (const [ort, wird] of [[{ x: 30.4, y: 0, z: 49.6 }, true], [{ x: LUKE, y: 0, z: Z }, false]] as const) {
    const q = rundeMitAlien(2), f = q.welt.menschen[0]!;
    versetze(f, ort);
    versetze(q.welt.menschen[1]!, { x: 10, y: 0, z: 10 });
    handUeber(q, { x: 30.9, z: 48 });
    const ziel = { x: ort.x, z: ort.z };
    if (wird) assert.ok(greife(q, ziel)); else { zeige(q, ziel); greife(q, ziel); }
    for (let i = 0; i < 60 && f.zustand !== 'zappelt'; i++) q.schritt();
    assert.equal(f.zustand === 'zappelt', wird, `${f.zustand}`);
  }
});

test('der Kessel steht im Heizraum an der Wand zu den Terrarien, und vor sein Ventil passt genau einer', () => {
  const s = STREICHE.find((t) => t.spiel === 'heizung')!;
  assert.ok(bereichBei(s) === 'heizraum' && Math.hypot(s.x - KESSEL.rad.x, s.z - KESSEL.rad.z) < 0.8 && istFrei(s.x, 0, s.z, FEST));
  assert.ok(KESSEL.x0 > HEIZTUER.bis && KESSEL.x1 === HEIZRAUM.x1 && KESSEL.z0 > HEIZRAUM.z0 && KESSEL.z1 < HEIZRAUM.z1);
  assert.equal(bereichBei(STATIONEN.heizung), 'haus');
});

test('das Wegenetz verbindet Bad, Heizraum und Terrarien durch den Tunnel, und wer hinüberwill, nimmt ihn', () => {
  const n = netz(), lage = lagemacher()(runde().welt), such = { zu: new Set<number>(), gesperrt: new Set<string>(), haende: [], lage };
  const drin = n.knoten.filter((k) => k.y === 0 && inVerbindung(k) && Math.abs(k.z - Z) < 0.5);
  assert.ok(drin.length >= 8);
  for (const k of drin) assert.ok(k.kanten.some((e) => e.art === 'gehen' && n.knoten[e.nach]!.x > k.x) && k.kanten.some((e) => e.art === 'gehen' && n.knoten[e.nach]!.x < k.x), `${k.x} ${k.z}`);
  const BADSEITE = { x: 23, y: 0, z: 53 }, ANDERSEITE = { x: 38, y: 0, z: 56 }, RAUM = { ...IM_RAUM, y: 0 };
  for (const [a, b] of [[BADSEITE, ANDERSEITE], [ANDERSEITE, BADSEITE], [BADSEITE, RAUM], [ANDERSEITE, RAUM], [RAUM, ANDERSEITE]] as const) {
    const durchsNetz = a === ANDERSEITE || b === ANDERSEITE;
    const start = knotenBei(n, a), ziel = knotenBei(n, b), karte = sucheWege(n, { ...such, start }), weg = wegNach(karte, ziel);
    assert.ok(weg.length > 0 && weg.every((s) => s.kante.art === 'gehen'), `ohne Durchgang und ohne Sprung: ${a.x} ${b.x}`);
    assert.ok(weg.some((s) => inVerbindung(n.knoten[s.kante.nach]!)) && karte.dauer[ziel]! < 8 + (durchsNetz ? NETZZEIT : 0) && (!durchsNetz || karte.dauer[ziel]! > NETZZEIT), `${a.x} ${b.x}: ${karte.dauer[ziel]}`);
  }
  assert.ok(HAUS.length > FEST.length);
});
