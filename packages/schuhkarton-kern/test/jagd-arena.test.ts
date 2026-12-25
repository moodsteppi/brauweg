import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BEINE, DURCHGAENGE, FEST, GLAESER, GLASMASS, HANDSTART, INNEN, MOEBEL, PLATTE, RAEUME, RAUMNAMEN, STARTPLAETZE, TIEFE, TISCH, TUEREN, WAENDE, WAND,
  flaecheUnter, gangOrt, griffHoehen, istFrei, istVerdeckt, kanteBei, kreisGegen, liegtUeber, obersteFlaeche, raumBei, unterkante,
} from '../src/jagd/arena.js';
import { netz } from '../src/jagd/bots/gemeinsam.js';
import type { Flaeche, Raum } from '../src/jagd/typen.js';
import { DURCHGANG, KANTE, MENSCH } from '../src/jagd/werte.js';

const tisch = MOEBEL[0]!;

test('Höhen: was unter und was über einem liegt', () => {
  assert.equal(flaecheUnter(tisch.x, tisch.z, 0)?.id, 'boden');
  assert.equal(flaecheUnter(tisch.x, tisch.z, 2)?.id, tisch.id);
  assert.equal(obersteFlaeche(tisch.x, tisch.z)?.y, tisch.y);
  assert.equal(obersteFlaeche(-3, 5), null, 'über dem Schreibtisch');
  assert.equal(flaecheUnter(14.5, 6, -0.5), null, 'unter dem Boden');
});

test('jede Stelle im Haus gehört zu genau einem Raum, auch in Wand und Tür', () => {
  const zahl = new Map<Raum, number>();
  for (let x = 0; x <= INNEN.x1; x += 0.25) for (let z = 0; z <= INNEN.z1; z += 0.25) {
    const raum = raumBei(x, z);
    assert.ok(raum, `${x} ${z}`);
    const r = RAEUME[raum];
    assert.ok(Math.abs(x - r.x) <= r.b / 2 + 1e-9 && Math.abs(z - r.z) <= r.t / 2 + 1e-9, `${x} ${z} liegt nicht in ${raum}`);
    zahl.set(raum, (zahl.get(raum) ?? 0) + 1);
  }
  assert.deepEqual([...zahl.keys()].sort(), [...RAUMNAMEN].sort());
  for (const [x, z] of [[-0.1, 5], [30.1, 5], [5, -0.1], [5, 18.1]] as const) assert.equal(raumBei(x, z), null);
});

test('unter Tisch, Bett und Bank ist man verdeckt, darauf und daneben nicht; unter dem Boden immer', () => {
  const deckend = MOEBEL.filter((m) => m.deckt);
  assert.deepEqual([...new Set(deckend.map((m) => m.art))].sort(), ['bank', 'bett', 'tisch']);
  for (const m of deckend) {
    assert.ok(istVerdeckt(m.x, 0, m.z) && !istVerdeckt(m.x, m.y, m.z), m.id);
    assert.ok(unterkante(m) >= MENSCH.hoehe, `${m.id}: zu niedrig zum Stehen`);
    assert.ok(istFrei(m.x, 0, m.z), `${m.id}: kein Platz darunter`);
  }
  for (const m of MOEBEL.filter((x) => !x.deckt)) assert.ok(!istVerdeckt(m.x, m.y, m.z));
  assert.ok(istVerdeckt(14.5, -TIEFE, 6) && !istVerdeckt(14.5, 0, 6));
});

test('in jedem Raum gibt es ein Versteck, und im Startraum beginnen alle darin', () => {
  for (const raum of RAUMNAMEN) assert.ok(MOEBEL.some((m) => m.deckt && raumBei(m.x, m.z) === raum), raum);
  assert.equal(STARTPLAETZE.length, 3);
  for (const p of STARTPLAETZE) assert.ok(istFrei(p.x, p.y, p.z) && istVerdeckt(p.x, p.y, p.z) && raumBei(p.x, p.z) === 'start');
  for (const a of STARTPLAETZE) for (const b of STARTPLAETZE) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) >= 2 * MENSCH.radius);
  assert.equal(raumBei(HANDSTART.x, HANDSTART.z), 'start');
  for (const g of GLAESER) assert.equal(raumBei(g.x, g.z), 'start');
});

test('die Hand kommt auf ein Möbel, aber nicht darunter', () => {
  assert.deepEqual(griffHoehen(tisch.x, tisch.z), [tisch.y]);
  assert.deepEqual(griffHoehen(14.5, 6), [0]);
  const buecher = MOEBEL.find((m) => m.art === 'buecher')!;
  assert.deepEqual(griffHoehen(buecher.x, buecher.z), [buecher.y, 0]);
  assert.deepEqual(griffHoehen(-5, 0), [0]);
});

test('Möbel: nicht ineinander, an die Wand gerückt oder mit Platz dahinter, und keins führt auf eine Wand', () => {
  const steht: Flaeche[] = [...MOEBEL, ...FEST.filter((f) => f.id.startsWith('glas'))], breit = 2 * MENSCH.radius;
  /** Übereck stehen sie nur schräg voreinander: Das ist keine Lücke, in die jemand gerät. */
  const luecke = (a: Flaeche, b: Flaeche): number => {
    const x = Math.abs(a.x - b.x) - (a.b + b.b) / 2, z = Math.abs(a.z - b.z) - (a.t + b.t) / 2;
    return x >= 0 && z >= 0 && Math.max(x, z) > 1e-9 ? Infinity : Math.max(x, z);
  };
  for (const a of steht) {
    // Lehne und Sofa gehören zusammen und stehen aneinander.
    for (const b of steht) if (a !== b && raumBei(a.x, a.z) === raumBei(b.x, b.z) && !(a.id.startsWith('moebel') && b.id.startsWith('moebel') && luecke(a, b) > -1e-9 && luecke(a, b) < 1e-9)) assert.ok(luecke(a, b) >= breit, `${a.id} und ${b.id}: ${luecke(a, b)}`);
    // Die Querwand beginnt erst hinter der Längswand; dazwischen ist keine Lücke, sondern Wand.
    for (const w of WAENDE) { const l = luecke(a, w); if (WAENDE.some((d) => d !== w && Math.abs(luecke(a, d)) < 1e-9 && luecke(d, w) < 1e-9)) continue; assert.ok(l > -1e-9 && (l < 0.35 || l >= breit), `${a.id} und ${w.id}: ${l}`); }
    for (const l of [a.x - a.b / 2 - INNEN.x0, INNEN.x1 - a.x - a.b / 2, a.z - a.t / 2 - INNEN.z0, INNEN.z1 - a.z - a.t / 2]) assert.ok(l > -1e-9 && (l < 0.35 || l >= breit), `${a.id} am Rand: ${l}`);
  }
  for (const m of MOEBEL) assert.ok(m.y + KANTE.hoehe <= WAND.hoehe - 1e-9, `${m.id} ist eine Treppe auf die Wand`);
  assert.ok(GLASMASS.hoehe + KANTE.arme < WAND.hoehe);
  assert.ok(MOEBEL.filter((m) => m.deckt).every((m) => m.dicke === PLATTE) && BEINE.length === 4 * MOEBEL.filter((m) => m.deckt).length);
});

test('Türen: breit genug für zwei, und vor keiner steht etwas', () => {
  assert.equal(TUEREN.length, 4);
  for (const t of TUEREN) {
    assert.ok(t.bis - t.von >= 4 * MENSCH.radius);
    const m = (t.von + t.bis) / 2;
    for (let q = -1.2; q <= 1.2; q += 0.2) {
      const [x, z] = t.an === 'z' ? [m, 9 + q] : [(t.an === 'x1' ? 12 : 17) + q, m];
      assert.ok(istFrei(x, 0, z), `${t.an} ${m}: ${x} ${z}`);
    }
  }
});

test('Durchgänge: beide Enden frei, die inneren führen aus dem Startraum, die anderen aus dem Haus und keiner davon beginnt dort', () => {
  assert.deepEqual(DURCHGAENGE.map((d) => [d.nr, d.art, d.hinaus]), [[0, 'spalt', false], [1, 'loch', false], [2, 'brett', false], [3, 'klappe', true], [4, 'fenster', true], [5, 'luke', true]]);
  for (const d of DURCHGAENGE) {
    assert.ok(istFrei(d.a.x, d.a.y, d.a.z) && flaecheUnter(d.a.x, d.a.z, d.a.y)?.y === d.a.y, `${d.art}: Anfang`);
    if (d.hinaus) {
      assert.equal(raumBei(d.b.x, d.b.z), null, `${d.art} endet im Haus`);
      assert.ok(d.b.x > TISCH.x0 && d.b.x < TISCH.x1 && d.b.z > TISCH.z0 && d.b.z < TISCH.z1);
      assert.ok(DURCHGANG.aufdruecken[d.art] > 0);
      continue;
    }
    assert.ok(istFrei(d.b.x, d.b.y, d.b.z), `${d.art}: Ende`);
    assert.deepEqual([raumBei(d.a.x, d.a.z), raumBei(d.b.x, d.b.z) !== 'start'], ['start', true]);
  }
  const raeume = DURCHGAENGE.filter((d) => d.hinaus).map((d) => raumBei(d.a.x, d.a.z));
  assert.equal(new Set(raeume).size, 3, 'je Raum höchstens ein Hausausgang');
  assert.ok(!raeume.includes('start'));
});

test('der Weg durch einen Durchgang: von da, wo er steht, bis genau ans andere Ende, ohne Sprung, unten bleibt der Kopf unter dem Boden', () => {
  for (const d of DURCHGAENGE) for (const rueck of d.hinaus ? [false] : [false, true]) {
    const dauer = DURCHGANG.dauer[d.art], [ein, aus] = rueck ? [d.b, d.a] : [d.a, d.b], von = { x: ein.x + 0.3, y: ein.y, z: ein.z - 0.2 };
    const bei = (t: number): ReturnType<typeof gangOrt> => gangOrt({ nr: d.nr, rueck, von, rest: dauer * (1 - t), dauer });
    let vor = bei(0), tief = 0;
    assert.ok(Math.hypot(vor.x - von.x, vor.y - von.y, vor.z - von.z) < 1e-9, d.art);
    for (let t = 0.01; t <= 1.0001; t += 0.01) {
      const p = bei(Math.min(1, t)), weit = Math.hypot(aus.x - ein.x, aus.z - ein.z) + 2 * TIEFE + 1;
      assert.ok(Math.hypot(p.x - vor.x, p.y - vor.y, p.z - vor.z) < weit * 0.12, `${d.art} springt bei ${t}`);
      tief = Math.min(tief, p.y);
      vor = p;
    }
    assert.ok(Math.hypot(vor.x - aus.x, vor.y - aus.y, vor.z - aus.z) < 1e-9, d.art);
    assert.equal(tief, d.unten ? -TIEFE : 0);
  }
  assert.ok(TIEFE > MENSCH.hoehe);
});

test('Kanten: nur vor der Figur, nur in Reichweite, nur mit Platz oben', () => {
  const klotz: Flaeche = { id: 'klotz', x: 14.5, z: 6, b: 1, t: 1, y: 1.5, dicke: 1.5, deckt: false };
  const vor = { x: 13.7, z: 6 }, fest = [...FEST, klotz];
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.6, fest)?.y, 1.5);
  assert.equal(kanteBei(vor, { x: -1, z: 0 }, 1, 1.6, fest), null, 'schaut weg');
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.4, fest), null, 'zu hoch');
  assert.equal(kanteBei({ x: 13.3, z: 6 }, { x: 1, z: 0 }, 1, 1.6, fest), null, 'zu weit weg');
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.6, [...fest, { ...klotz, id: 'deckel', y: 2.2, dicke: 0.2, b: 2 }]), null, 'kein Platz für den Kopf');
});

test('das Wegenetz verbindet jeden Raum und jeden Ausgang, und kein Knoten steckt in etwas', () => {
  const { knoten } = netz(), gesehen = new Set<number>([knoten.find((k) => k.raum === 'start' && k.verdeckt)!.nr]), offen = [...gesehen];
  while (offen.length) for (const k of knoten[offen.pop()!]!.kanten) if (!gesehen.has(k.nach)) { gesehen.add(k.nach); offen.push(k.nach); }
  for (const raum of RAUMNAMEN) assert.ok(knoten.some((k) => k.raum === raum && gesehen.has(k.nr)), raum);
  for (const d of DURCHGAENGE) assert.ok(knoten.some((k) => gesehen.has(k.nr) && Math.hypot(k.x - d.a.x, k.z - d.a.z) < 0.6 && Math.abs(k.y - d.a.y) < 0.1), d.art);
  for (const k of knoten) {
    assert.ok(istFrei(k.x, k.y, k.z) && FEST.some((f) => f.y === k.y && liegtUeber(f, k.x, k.z)));
    assert.ok(WAENDE.every((w) => kreisGegen(k.x, k.z, MENSCH.radius, w) === null));
  }
});
