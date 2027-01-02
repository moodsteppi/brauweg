/** Das Labyrinth im Kleiderschrank und die halbe Deckung hinter hohen Möbeln. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HANDSPERREN, INNEN, KAESTEN, KASTENMASS, MOEBEL, SCHRANK, SCHRANKTUEREN, amHohenVorbei, fachMitte, imSchrank, inWand, istFrei, kreisGegen } from '../src/jagd/arena.js';
import { knotenBei, lagemacher, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { WEGE } from '../src/jagd/bots/werte.js';
import { DECKMOEBEL, GAENGE, gedeckt, imGang } from '../src/jagd/deckung.js';
import type { Runde } from '../src/jagd/runde.js';
import { siehtMensch } from '../src/jagd/sicht.js';
import { vorKasten } from '../src/jagd/tun.js';
import type { Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DECKUNG, DT, KASTEN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, HAUS, fehlerhaft, gemeldet, greife, handUeber, raeumeAus, runde, rundeMitAlien, schlage, spiele, takte, zeige } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const boden = ({ x, z }: Punkt): Punkt3 => ({ x, y: 0, z });
const frei = (p: Punkt): boolean => istFrei(p.x, 0, p.z, HAUS);
/** Vor dem Spalt im Zimmer und im Gang vor dem Loch. */
const DRAUSSEN: Record<keyof typeof SCHRANKTUEREN, Punkt> = { spalt: { x: fachMitte(4, 2).x, z: SCHRANK.z1 + 0.6 }, loch: { x: fachMitte(1, 0).x, z: 0.6 } };
const kasten = (p: Punkt3): number | null => vorKasten({ ...p, amBoden: true });
const TRUHE = KAESTEN.find(imSchrank)!;

/** Welche Fächer von diesem aus zu Fuß erreichbar sind: Dazwischen ist frei, wenn man geradeaus von Mitte zu Mitte kommt. */
function nachbarn(s: number, r: number): [number, number][] {
  return ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([a, b]): [number, number] => [s + a, r + b]).filter(([i, j]) => {
    if (i < 0 || j < 0 || i >= SCHRANK.spalten || j >= SCHRANK.reihen) return false;
    const a = fachMitte(s, r), b = fachMitte(i, j);
    return [0.4, 0.5, 0.6].every((t) => frei({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }));
  });
}

test('das Labyrinth hängt zusammen, hat zwei Eingänge und mindestens zwei Sackgassen, und links läuft man im Kreis', () => {
  const da = new Set(['4 2']), offen: [number, number][] = [[4, 2]];
  for (const [s, r] of offen) for (const [i, j] of nachbarn(s, r)) if (!da.has(`${i} ${j}`)) { da.add(`${i} ${j}`); offen.push([i, j]); }
  assert.equal(da.size, SCHRANK.spalten * SCHRANK.reihen, 'jedes Fach ist erreichbar');
  const tuer = (s: number, r: number): boolean => Object.values(SCHRANKTUEREN).some((t) => t.spalte === s && t.reihe === r);
  const sackgassen = offen.filter(([s, r]) => nachbarn(s, r).length === 1 && !tuer(s, r));
  assert.ok(sackgassen.length >= 2, `${sackgassen.length}`);
  // So viele Übergänge wie Fächer oder mehr heißt: Es gibt einen Kreis, und niemand sitzt in der Falle.
  assert.ok(offen.reduce((n, [s, r]) => n + nachbarn(s, r).length, 0) / 2 >= offen.length);
  assert.ok(sackgassen.some(([s, r]) => Math.abs(fachMitte(s, r).x - TRUHE.x) < 0.1 && Math.abs(fachMitte(s, r).z - TRUHE.z) < 0.6), 'Das Kästchen steht in einer davon.');
  // Hinein geht es nur durch die beiden.
  for (let x = SCHRANK.x0 + 0.05; x < SCHRANK.x1; x += 0.1) for (const [z, t] of [[SCHRANK.z0 + 0.15, SCHRANKTUEREN.loch], [SCHRANK.z1 - 0.15, SCHRANKTUEREN.spalt]] as const) {
    const luft = SCHRANK.fach / 2 - MENSCH.radius - Math.abs(x - fachMitte(t.spalte, 0).x);
    if (Math.abs(luft) > 0.01) assert.equal(frei({ x, z }), luft > 0, `${x} ${z}`);
  }
});

test('von beiden Eingängen führt ein Weg im Netz der Bots zum Kästchen und zum anderen Eingang wieder hinaus, ohne Sprung', () => {
  const n = netz(), r = runde(1);
  raeumeAus(r);
  const lage = lagemacher()(r.welt);
  for (const [name, ab] of Object.entries(DRAUSSEN)) {
    const karte = sucheWege(n, { start: knotenBei(n, boden(ab)), lage, zu: new Set<number>(), gesperrt: new Set<string>(), haende: [] });
    const vor = n.knoten.filter((k) => kasten(k) === TRUHE.nr).sort((a, b) => karte.dauer[a.nr]! - karte.dauer[b.nr]!)[0]!;
    const andere = knotenBei(n, boden(name === 'spalt' ? DRAUSSEN.loch : DRAUSSEN.spalt));
    for (const ziel of [vor.nr, andere]) {
      const weg = wegNach(karte, ziel);
      assert.ok(weg.length > 0 && karte.dauer[ziel]! < 12, `${name}: ${karte.dauer[ziel]}`);
      assert.ok(weg.every((s) => s.kante.art === 'gehen'), name);
    }
    assert.ok(wegNach(karte, vor.nr).filter((s) => imSchrank(n.knoten[s.von]!)).length * WEGE.raster > 4, 'ein Umweg, kein Griff hinein');
  }
  // Durch die Wäsche hindurch kommt niemand an das Kästchen.
  for (const p of [fachMitte(0, 1), fachMitte(1, 0), fachMitte(2, 1), { x: TRUHE.x, z: 0.6 }]) assert.equal(kasten(boden(p)), null);
  assert.ok(KASTEN.reichweite < TRUHE.z - KASTENMASS.t / 2 - SCHRANK.z0 - SCHRANK.wand);
});

test('niemand klemmt im Schrank fest, auch wer nur Unsinn drückt, und hinauf kommt dort niemand', () => {
  const zufall = zufallAus(9);
  for (let i = 0; i < 24; i++) {
    const ab = fachMitte(i % SCHRANK.spalten, (i >> 2) % SCHRANK.reihen);
    if (!frei(ab)) continue;
    let w = 0;
    const { verlauf } = spiele(boden(ab), 500, (t) => { if (t % 11 === 0) w = zufall() * 2 * Math.PI; return E(Math.sin(w), Math.cos(w), zufall() < 0.3); });
    for (const f of verlauf) { assert.equal(fehlerhaft(f), null); assert.ok(!imSchrank(f) || f.y < SCHRANK.innen, `${f.x} ${f.y} ${f.z}`); }
    // Und danach geht es von dort noch weiter.
    const { f } = spiele(verlauf.at(-1)!, 6, () => E(0, 0));
    assert.ok([0, 1, 2, 3].some((v) => weit(spiele(f, 12, () => E(Math.sin((v * Math.PI) / 2), Math.cos((v * Math.PI) / 2))).f, f) > 0.4), `${f.x} ${f.z}`);
  }
});

test('ein Bot holt das Kästchen aus dem Schrank und kommt wieder heraus', () => {
  for (const [start, ab] of [[5, DRAUSSEN.spalt], [6, DRAUSSEN.loch], [7, { x: 28.2, z: 16 }]] as const) {
    const r = runde(1, start), f = r.welt.menschen[0]!;
    for (const k of r.welt.kaesten) k.zustand = k.nr === TRUHE.nr ? 'zu' : 'leer';
    r.welt.schluessel.noetig = 1;
    versetze(f, boden(ab));
    r.setzeBot(1, true);
    let drin = 0;
    for (let i = 0; i < 60 * TAKT && r.welt.schluessel.da === 0; i++) { r.schritt(); if (imSchrank(f)) drin++; if (r.welt.alien.pflicht === null && weit(r.welt.alien.hand, f) < 12) handUeber(r, { x: 60, z: 40 }); }
    assert.equal(r.welt.schluessel.da, 1, `ab ${ab.x} ${ab.z}: ${f.x} ${f.z}`);
    assert.ok(drin > 0);
    for (let i = 0; i < 20 * TAKT && (imSchrank(f) || imGang(f)); i++) { r.schritt(); if (weit(r.welt.alien.hand, f) < 12) handUeber(r, { x: 60, z: 40 }); }
    assert.ok(!imSchrank(f), `kommt nicht heraus: ${f.x} ${f.z}`);
  }
});

// ---------------------------------------------------------------- Deckung

/** Steht jemand hier, und steht die Hand dort: Sieht das Alien ihn? Gefragt wird, was der Server ihm schickt. */
function blick(r: Runde, hand: Punkt, wo: Punkt3): boolean {
  const f = r.welt.menschen[0]!;
  versetze(f, wo);
  r.schritt();
  versetze(f, wo);
  handUeber(r, hand);
  const s = r.sichtFuer(0).menschen.length;
  assert.equal(s === 1, siehtMensch(r.welt, f));
  return s === 1;
}

test('hinter jedem hohen Möbel ist ein Gang, in dem man läuft; das Alien sieht einen dort nicht, bis die Hand am offenen Ende oder dicht dran ist', () => {
  const r = rundeMitAlien(1);
  raeumeAus(r);
  assert.equal(GAENGE.length, 6);
  for (const g of GAENGE) {
    const laengsX = g.b > g.t, mitte = { x: g.x, z: g.z }, name = `${g.x} ${g.z}`, vor = (d: number): Punkt => {
      // Auf die andere Seite des Möbels: Die Wand steht hinter dem Gang.
      const zurWand = laengsX ? (g.z < 1 || (g.z > 23 && g.z < 30) ? 1 : -1) : -1;
      return laengsX ? { x: g.x, z: g.z + zurWand * d } : { x: g.x + zurWand * d, z: g.z };
    };
    // Nur der hinter dem Vorratsschrank ist eine Sackgasse: Unten stößt er an die Mauer, und weiter als bis an sie kommt niemand.
    const sack = g.z > 40 && !laengsX, bis = sack ? 0.5 - MENSCH.radius / g.t : 0.5;
    assert.ok(frei(mitte), `${name}: kein Platz`);
    for (let t = -0.5; t <= bis; t += 0.05) assert.ok(frei(laengsX ? { x: g.x + t * g.b, z: g.z } : { x: g.x, z: g.z + t * g.t }), `${name}: kein Durchgang bei ${t}`);
    assert.ok(!blick(r, vor(7), boden(mitte)), `${name}: von vorn`);
    assert.ok(blick(r, mitte, boden(mitte)), `${name}: darüber`);
    // Von jedem offenen Ende sieht sie hinein, solange das Licht reicht.
    for (const s of sack ? [-1] : [-1, 1]) {
      const l = (laengsX ? g.b : g.t) / 2, ende = laengsX ? { x: g.x + s * (l + 0.4), z: g.z } : { x: g.x, z: g.z + s * (l + 0.4) };
      if (weit(ende, mitte) < ALIEN.licht) assert.ok(blick(r, ende, boden(mitte)), `${name}: vom Ende ${s}`);
    }
  }
});

test('hinter dem Fernseher: gedeckt, bis die Hand über ihn hinweg ist; gehört wird man wie überall', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, bank = MOEBEL.find((m) => m.art === 'fernsehbank')!;
  raeumeAus(r);
  const hinten = boden({ x: 11, z: 45.4 }), vorn = { x: 11, z: 38.6 };
  assert.ok(!blick(r, vorn, hinten));
  // Oben hinter dem Bildschirm steht man auch.
  assert.ok(!blick(r, vorn, { x: 11.8, y: bank.y, z: 44.4 }) && blick(r, vorn, { x: 11.8, y: bank.y, z: 42.8 }));
  // Über der Bank schaut sie neben dem Fernseher auf beiden Seiten hinunter, davor steht er noch im Weg.
  assert.ok(blick(r, { x: 6.2, z: 43.9 }, hinten) && !blick(r, { x: 11, z: 42.8 }, hinten));
  // Am Boden vor der Bank deckt nichts, auch nicht im Zimmer dahinter.
  assert.ok(blick(r, vorn, boden({ x: 11, z: 41.2 })) && blick(r, { x: 17.6, z: 39 }, boden({ x: 18.2, z: 45.4 })));
  // Die Anzeige sagt es ihm, dem Alien niemand.
  assert.ok(!blick(r, vorn, hinten));
  assert.deepEqual(r.sichtFuer(1).menschen[0]!.geheim, { verdeckt: false, gedeckt: true });
  assert.ok(!JSON.stringify(r.sichtFuer(0)).includes('gedeckt'));
  // Er rennt, das Alien horcht: Die Welle findet ihn.
  versetze(f, hinten);
  handUeber(r, vorn);
  assert.ok(r.handeln(0, { art: 'horchen' }));
  let hin = 1;
  for (let i = 0; i < 3 * TAKT; i++) { if (Math.abs(f.x - 11) > 2) hin = f.x > 11 ? -1 : 1; r.handeln(1, { art: 'laufen', x: hin, z: 0, springen: false }); r.schritt(); }
  assert.ok(gemeldet(r, 'echo').length > 0);
});

test('im Kleiderschrank sieht es nur, was dicht unter der Hand ist, auch von oben und durch den Spalt', () => {
  const r = rundeMitAlien(1);
  raeumeAus(r);
  const f = fachMitte(4, 2), k = fachMitte(1, 2);
  assert.ok(!blick(r, { x: f.x, z: 9.5 }, boden(f)), 'durch den Spalt');
  assert.ok(blick(r, { x: f.x, z: 7.6 }, boden(f)), 'dicht davor');
  assert.ok(!blick(r, fachMitte(4, 1), boden(k)) && blick(r, fachMitte(1, 1), boden(k)));
});

test('kein Ort ist unangreifbar: Über jede freie Stelle hinter den Möbeln und im Schrank kommt die Hand so nah, dass sie ihn sieht und packt', () => {
  assert.ok(DECKUNG.nah > ALIEN.griffWeite);
  let n = 0;
  for (let x = INNEN.x0 + 0.25; x < INNEN.x1; x += 0.25) for (let z = INNEN.z0 + 0.25; z < INNEN.z1; z += 0.25) {
    const p = { x, z };
    if (!(imGang(p) || imSchrank(p)) || !frei(p)) continue;
    n++;
    const h = amHohenVorbei(p);
    assert.ok(weit(h, p) < ALIEN.griffWeite - 0.4 && !gedeckt(h, p), `${x} ${z}: ${weit(h, p)}`);
    assert.ok(HANDSPERREN.every((w) => kreisGegen(h.x, h.z, 0.25, w) === null) && !inWand(h), `${x} ${z}: in der Wand`);
  }
  assert.ok(n > 700, `${n}`);
  // Und im Spiel: Sie fährt von vorn heran und packt zu.
  for (const wo of [{ x: 11, z: 45.4 }, { x: 40.4, z: 0.6 }, { x: 67.4, z: 9 }, { x: 39.4, z: 24.3 }, { x: 21, z: 0.6 }, fachMitte(4, 1), { x: TRUHE.x, z: 5 }, fachMitte(0, 0)]) {
    const r = rundeMitAlien(1), f: Mensch = r.welt.menschen[0]!;
    raeumeAus(r);
    versetze(f, boden(wo));
    handUeber(r, { x: Math.min(60, Math.max(8, wo.x)), z: wo.z > 23 ? 34 : 12 });
    greife(r, wo);
    for (let i = 0; i < 5 * TAKT && f.zustand !== 'zappelt'; i++) r.schritt();
    assert.equal(f.zustand, 'zappelt', `${wo.x} ${wo.z}`);
  }
});

test('im Schrank wühlt die Hand sich langsam durch die Mäntel, und die Faust wirft auch dort um', () => {
  const dauer = (von: Punkt, nach: Punkt): number => {
    const r = rundeMitAlien(1);
    handUeber(r, von);
    zeige(r, nach);
    let n = 0;
    for (; n < 5 * TAKT && weit(r.welt.alien.hand, nach) > 0.05; n++) r.schritt();
    return n * DT;
  };
  const innen = dauer(fachMitte(0, 2), fachMitte(5, 0)), aussen = dauer({ x: 16, z: 13 }, { x: 24.5, z: 9.6 });
  assert.ok(innen > 1.7 * aussen, `${innen} statt ${aussen}`);
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  versetze(f, boden(fachMitte(2, 1)));
  handUeber(r, fachMitte(3, 1));
  schlage(r);
  takte(r, TAKT);
  assert.ok(gemeldet(r, 'geworfen').length > 0 || f.zustand === 'geworfen');
});

test('Deckung gilt nur dicht hinter dem Möbel und für den, der niedriger ist', () => {
  // Am niedrigsten ist das kleinste Becken bei den Terrarien: Auch hinter dem verschwindet einer ganz, der am Boden steht.
  for (const k of DECKMOEBEL) assert.ok(k.y > MENSCH.hoehe);
  const kommode = MOEBEL.find((m) => m.art === 'kommode')!, hinten = { x: 67.4, z: 9 }, vorn = { x: 60, z: 9 };
  assert.ok(gedeckt(vorn, hinten) && !gedeckt(vorn, { ...hinten, y: kommode.y }) && !gedeckt(vorn, { ...hinten, y: -2.2 }));
  // Mitten im Zimmer sieht es von oben über alles hinweg.
  assert.ok(!gedeckt({ x: 40, z: 33 }, { x: 40, z: 24.3 + 7 }) && !gedeckt({ x: 21, z: -3 }, { x: 21, z: 8.6 }));
});
