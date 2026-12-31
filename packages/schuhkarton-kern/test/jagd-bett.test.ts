/** Das Labyrinth unter dem Bett: drei Eingänge, mehrere Wege, eine Brücke aus Büchern, und die Hand kommt nur so hinein wie in den Kleiderschrank. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, FEST, KAESTEN, KASTENMASS, MOEBEL, amHohenVorbei, bremst, dingPasst, flaecheUnter, flitzerKoerper, imSchrank, inWand, istFrei, liegtUeber, unterkante } from '../src/jagd/arena.js';
import { BETT, BETTKASTEN, BETTSTUECKE, BETTTUEREN, bettfach, unterBett } from '../src/jagd/bett.js';
import { knotenBei, lagemacher, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { gedeckt } from '../src/jagd/deckung.js';
import { ausPlan, gitter } from '../src/jagd/irrgang.js';
import type { Runde } from '../src/jagd/runde.js';
import { siehtMensch } from '../src/jagd/sicht.js';
import { vorKasten } from '../src/jagd/tun.js';
import type { Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, KASTEN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, HAUS, fehlerhaft, gemeldet, greife, handUeber, raeumeAus, runde, rundeMitAlien, schlage, spiele, takte, zeige } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const boden = ({ x, z }: Punkt): Punkt3 => ({ x, y: 0, z });
const frei = (p: Punkt): boolean => istFrei(p.x, 0, p.z, HAUS);
type Tuer = keyof typeof BETTTUEREN;
const TUEREN = Object.keys(BETTTUEREN) as Tuer[];
/** Vor jedem Eingang im Zimmer. */
const DRAUSSEN: Record<Tuer, Punkt> = { kante: { x: bettfach(2, 5).x, z: BETT.z1 + 0.7 }, decke: { x: bettfach(4, 5).x, z: BETT.z1 + 0.7 }, fuss: { x: BETT.x1 + 0.7, z: bettfach(5, 1).z } };
const TRUHE = KAESTEN.find(unterBett)!;
const [HINTEN, VORN] = [BETTSTUECKE.find((s) => s.y === BETT.bruecke && s.z < 5)!, BETTSTUECKE.find((s) => s.y === BETT.bruecke && s.z > 7)!], BUCH = BETTSTUECKE.find((s) => s.art === 'brueckenbuch')!;

/** Welche Fächer von diesem aus zu Fuß erreichbar sind: geradeaus von Mitte zu Mitte. */
function nachbarn(s: number, r: number): [number, number][] {
  return ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([a, b]): [number, number] => [s + a, r + b]).filter(([i, j]) => {
    if (i < 0 || j < 0 || i >= BETT.spalten || j >= BETT.reihen) return false;
    const a = bettfach(s, r), b = bettfach(i, j);
    return [0.35, 0.4, 0.5, 0.6, 0.65].every((t) => frei({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }));
  });
}
/** Alle Fächer, die man von diesem aus zu Fuß erreicht. */
function zuFuss(ab: { spalte: number; reihe: number }): [number, number][] {
  const da = new Set([`${ab.spalte} ${ab.reihe}`]), offen: [number, number][] = [[ab.spalte, ab.reihe]];
  for (const [s, r] of offen) for (const [i, j] of nachbarn(s, r)) if (!da.has(`${i} ${j}`)) { da.add(`${i} ${j}`); offen.push([i, j]); }
  return offen;
}

test('ein gezeichneter Plan wird zu genau den Stücken, die er zeigt', () => {
  const mass = { x0: 10, z0: 20, b: 2, t: 3, wand: 0.5 }, { streifen, mitte } = gitter(mass), stuecke = ausPlan(['.a...', '.a.BB', '...BB'], mass);
  assert.deepEqual([...stuecke.keys()], ['a', 'B']);
  assert.deepEqual(stuecke.get('a'), { x: 11.5, z: 21.75, b: 2, t: 3.5 });
  assert.deepEqual(stuecke.get('B'), { x: 14.25, z: 22.25, b: 2.5, t: 3.5 });
  assert.deepEqual([streifen('x', 1), streifen('z', 1), mitte(0, 0)], [12.5, 23.5, { x: 11.5, z: 22 }]);
});

test('unter dem Bett steckt nichts ineinander, und alles steht unter dem Bett', () => {
  const rahmen = MOEBEL.find((m) => m.art === 'riesenbett')!;
  assert.ok(Math.abs(rahmen.x - rahmen.b / 2 - BETT.x0) < 1e-9 && Math.abs(rahmen.x + rahmen.b / 2 - BETT.x1) < 1e-9 && Math.abs(rahmen.z + rahmen.t / 2 - BETT.z1) < 1e-9 && rahmen.y === BETT.oben && Math.abs(unterkante(rahmen) - BETT.unten) < 1e-9);
  for (const [i, a] of BETTSTUECKE.entries()) {
    assert.ok(a.x - a.b / 2 >= BETT.x0 - 1e-9 && a.x + a.b / 2 <= BETT.x1 + 1e-9 && a.z - a.t / 2 >= BETT.z0 - 1e-9 && a.z + a.t / 2 <= BETT.z1 + 1e-9, `${a.art} ${a.x} ${a.z}`);
    for (const b of BETTSTUECKE.slice(i + 1)) {
      const x = (a.b + b.b) / 2 - Math.abs(a.x - b.x), z = (a.t + b.t) / 2 - Math.abs(a.z - b.z), y = Math.min(a.y, b.y) - Math.max(a.y - a.dicke, b.y - b.dicke);
      assert.ok(x < 1e-9 || z < 1e-9 || y < 1e-9, `${a.art} ${a.x} ${a.z} in ${b.art} ${b.x} ${b.z}`);
    }
  }
  // Aus jedem Stück wird ein Möbel, hinten an der Liste.
  assert.deepEqual(MOEBEL.slice(-BETTSTUECKE.length).map((m) => m.art), BETTSTUECKE.map((s) => s.art));
  assert.ok(MOEBEL.slice(0, -BETTSTUECKE.length).every((m) => !unterBett({ ...m, y: unterkante(m) }) || m.art === 'riesenbett'));
});

test('das Labyrinth: drei Eingänge, drei Sackgassen, ein Kreis zu Fuß, und größer als das im Schrank', () => {
  const da = zuFuss(BETTTUEREN.decke);
  assert.ok(da.length >= 30, `${da.length} Fächer`);
  for (const t of TUEREN) assert.ok(da.some(([s, r]) => s === BETTTUEREN[t].spalte && r === BETTTUEREN[t].reihe), `${t} ist nicht dabei`);
  // Zu Ende ist es, wo man nur umkehren kann, auch nicht springend.
  const n = netz(), springt = (s: number, r: number): boolean => {
    const m = bettfach(s, r), da = [m, ...nachbarn(s, r).map(([i, j]) => bettfach(i, j))], drin = (p: Punkt, f: Punkt): boolean => Math.abs(p.x - f.x) < 0.95 && Math.abs(p.z - f.z) < 0.92;
    return n.knoten.some((k) => k.y >= 0 && k.y < 0.5 && drin(k, m) && k.kanten.some((e) => e.art === 'springen' && da.every((f) => !drin(n.knoten[e.nach]!, f))));
  };
  const tuer = (s: number, r: number): boolean => TUEREN.some((t) => BETTTUEREN[t].spalte === s && BETTTUEREN[t].reihe === r);
  const enden = da.filter(([s, r]) => nachbarn(s, r).length === 1 && !tuer(s, r)), sackgassen = enden.filter(([s, r]) => !springt(s, r));
  assert.deepEqual(sackgassen.map(([s, r]) => `${s} ${r}`).sort(), ['0 0', '0 3', '4 0']);
  assert.ok(enden.length > sackgassen.length, 'Wo es nur springend weitergeht, sieht es erst aus wie eine.');
  assert.ok(da.reduce((m, [s, r]) => m + nachbarn(s, r).length, 0) / 2 >= da.length, 'ein Kreis');
  assert.ok(da.filter(([s, r]) => nachbarn(s, r).length >= 3).length >= 5, 'Abzweigungen');
  // Hinein geht es nur durch die drei: vorn und am Fußende einmal außen herum.
  const luft = (lang: number, mitte: number, halb: number): number => halb - MENSCH.radius - Math.abs(lang - mitte);
  for (let x = BETT.x0 + 0.3; x < BETT.x1 - 0.6; x += 0.1) {
    const l = Math.max(...(['kante', 'decke'] as const).map((t) => luft(x, bettfach(BETTTUEREN[t].spalte, 5).x, 0.75)));
    if (Math.abs(l) > 0.01) assert.equal(frei({ x, z: BETT.z1 - 0.15 }), l > 0, `vorn ${x}`);
  }
  for (let z = BETT.z0 + 0.3; z < BETT.z1 - 0.6; z += 0.1) { const l = luft(z, bettfach(5, BETTTUEREN.fuss.reihe).z, 0.725); if (Math.abs(l) > 0.01) assert.equal(frei({ x: BETT.x1 - 0.15, z }), l > 0, `Fußende ${z}`); }
  // Aufrecht hinein, und wer dabei hüpft, stößt sich nur den Kopf.
  for (const t of TUEREN) for (const springt of [false, true]) {
    const ab = DRAUSSEN[t], hin = t === 'fuss' ? { x: -1, z: 0 } : { x: 0, z: -1 };
    assert.ok(spiele(boden(ab), 45, (i, f) => (unterBett(f) && weit(f, ab) > 1.5 ? E() : E(hin.x, hin.z, springt && i % 9 < 2))).verlauf.some((f) => unterBett(f) && weit(f, ab) > 1.5), `${t} ${springt}`);
  }
});

/** Was ein Bot von hier aus findet, wenn das Haus ausgeräumt ist. */
function karteAb(ab: Punkt) {
  const n = netz(), r = runde(1);
  raeumeAus(r);
  return { n, karte: sucheWege(n, { start: knotenBei(n, boden(ab)), lage: lagemacher()(r.welt), zu: new Set<number>(), gesperrt: new Set<string>(), haende: [] }) };
}

test('von jedem Eingang führt ein Weg im Netz der Bots zum Kästchen und zu jedem anderen Eingang hinaus; von der Bettkante ist der über die Brücke der kürzere', () => {
  for (const t of TUEREN) {
    const { n, karte } = karteAb(DRAUSSEN[t]), vor = n.knoten.filter((k) => vorKasten({ ...k, amBoden: true }) === TRUHE.nr).sort((a, b) => karte.dauer[a.nr]! - karte.dauer[b.nr]!)[0]!;
    for (const ziel of [vor.nr, ...TUEREN.filter((x) => x !== t).map((x) => knotenBei(n, boden(DRAUSSEN[x])))]) assert.ok(karte.dauer[ziel]! < 14 && wegNach(karte, ziel).length > 0, `${t}: ${karte.dauer[ziel]}`);
    const weg = wegNach(karte, vor.nr), oben = weg.some((s) => n.knoten[s.von]!.y === BETT.bruecke);
    assert.equal(oben, t === 'kante', t);
    if (t !== 'kante') assert.ok(weg.every((s) => s.kante.art === 'gehen'), `${t}: zu Fuß`);
    // Zu Fuß geht es auch von dort, nur weiter. Gerechnet wird vom Kästchen aus: Gehen gilt in beide Richtungen.
    if (t !== 'kante') continue;
    const dauer = new Map([[vor.nr, 0]]);
    for (let offen = [vor.nr]; offen.length;) offen = [...new Set(offen.flatMap((a) => n.knoten[a]!.kanten.filter((e) => e.art === 'gehen').flatMap((e) => { const d = dauer.get(a)! + e.kosten; if (!unterBett(n.knoten[e.nach]!) || d >= (dauer.get(e.nach) ?? Infinity) - 1e-9) return []; dauer.set(e.nach, d); return [e.nach]; })))];
    const drin = knotenBei(n, boden(bettfach(2, 5)));
    assert.ok(dauer.get(drin)! > karte.dauer[vor.nr]!, `die Abkürzung: ${karte.dauer[vor.nr]} statt ${dauer.get(drin)}`);
  }
  // Durch die Bücher hindurch kommt niemand an das Kästchen.
  for (const p of [bettfach(1, 0), bettfach(1, 1), bettfach(0, 2)]) assert.equal(vorKasten({ ...boden(p), amBoden: true }), null);
  assert.deepEqual([TRUHE.x, TRUHE.z, TRUHE.nr], [BETTKASTEN.x, BETTKASTEN.z, KAESTEN.length - 1], 'hinten an der Liste');
  assert.ok(KASTEN.reichweite < bettfach(1, 0).x - 0.75 + MENSCH.radius - TRUHE.x - KASTENMASS.b / 2);
});

test('die Brücke: vorn hinauf, über den Gang hinweg, drüben hinunter, und unten läuft jemand hindurch', () => {
  const x = VORN.x;
  // Geradeaus hinein: Die Stufe läuft man hinauf, am Pfeiler springt man.
  const { verlauf } = spiele({ x, y: 0, z: 10.5 }, 8 * TAKT, (_, f) => (f.z < HINTEN.z + 0.3 ? E() : E(0, -1, f.amBoden && f.y < BETT.bruecke - 0.1 && f.z > VORN.z)));
  assert.equal(verlauf.at(-1)!.y, BETT.bruecke, `${verlauf.at(-1)!.z}`);
  assert.ok(verlauf.some((f) => f.y === BETT.bruecke && Math.abs(f.z - BUCH.z) < 0.2 && f.amBoden), 'mitten auf dem Buch');
  for (const f of verlauf) assert.equal(fehlerhaft(f), null);
  // Drüben hinunter, zum Kästchen hin.
  const ab = spiele(verlauf.at(-1)!, 3 * TAKT, (_, f) => (f.x < 3.7 ? E() : E(-1, 0))).f;
  assert.ok(ab.y === 0 && ab.x < 4 && ab.z < 5.15, `${ab.x} ${ab.y} ${ab.z}`);
  // Der Rückweg geht genauso.
  const rueck = spiele({ x: 3, y: 0, z: HINTEN.z - 0.3 }, 6 * TAKT, (_, f) => (f.y >= BETT.bruecke - 1e-9 && f.x > 5 ? E() : E(1, 0, f.amBoden))).f;
  assert.equal(rueck.y, BETT.bruecke, `${rueck.x} ${rueck.z}`);
  // Und unten hindurch, auch hüpfend.
  for (const huepft of [false, true]) {
    const gang = spiele({ x: 3.4, y: 0, z: BUCH.z }, 3 * TAKT, (i) => E(1, 0, huepft && i % 7 < 2)).verlauf;
    assert.ok(gang.some((f) => f.x > 6.6 && f.y < 1) || huepft, 'läuft hindurch');
    for (const f of gang) assert.equal(fehlerhaft(f), null);
  }
  // Über den niedrigen Stapel rechts kommt nur, wer springt.
  const vor = { ...boden(bettfach(5, 4)) };
  assert.ok(spiele(vor, 2 * TAKT, () => E(0, -1)).f.z > 7.4 && spiele(vor, 3 * TAKT, (i) => E(0, -1, i % 12 < 3)).f.z < 6.9);
});

test('niemand klemmt fest, auch wer nur Unsinn drückt; auf die Wände und durch die Matratze kommt von dort niemand', () => {
  const zufall = zufallAus(11);
  for (let i = 0; i < 36; i++) {
    const m = bettfach(i % BETT.spalten, Math.floor(i / BETT.spalten)), y = flaecheUnter(m.x, m.z, 1.6, FEST)!.y, ab = { ...m, y };
    if (!istFrei(ab.x, ab.y, ab.z, HAUS)) continue;
    let w = 0;
    const { verlauf } = spiele(ab, 400, (t) => { if (t % 11 === 0) w = zufall() * 2 * Math.PI; return E(Math.sin(w), Math.cos(w), zufall() < 0.3); });
    for (const f of verlauf) { assert.equal(fehlerhaft(f), null); assert.ok(!unterBett(f) || f.y + MENSCH.hoehe <= BETT.unten + 1e-6, `${f.x} ${f.y} ${f.z}`); }
    const { f } = spiele(verlauf.at(-1)!, 12, () => E(0, 0));
    assert.ok([0, 1, 2, 3].some((v) => weit(spiele(f, 12, () => E(Math.sin((v * Math.PI) / 2), Math.cos((v * Math.PI) / 2))).f, f) > 0.4), `${f.x} ${f.z}`);
  }
});

test('auf das Bett geht es weiter außen hinauf, und oben ist alles wie vorher', () => {
  for (const [start, x, z] of [[{ x: 7.2, z: 12 }, 0, -1], [{ x: 11, z: 12 }, 0, -1], [{ x: 13, z: 8 }, -1, 0], [{ x: 13, z: 0.9 }, -1, 0]] as const) assert.equal(spiele(boden(start), 4 * TAKT, (_, f) => (f.y >= BETT.oben && f.amBoden ? E() : E(x, z))).f.y, BETT.oben, `${start.x} ${start.z}`);
  for (let x = 1; x < 11.8; x += 0.7) for (let z = 0.3; z < 10.9; z += 0.7) assert.equal(flaecheUnter(x, z, BETT.oben, FEST)?.y, BETT.oben);
  // Wer oben liegt, liegt offen da; wer im Tunnel darunter liefe, auch nicht darin.
  assert.ok(!unterBett({ x: 5, y: BETT.oben, z: 5 }) && !unterBett({ x: 5, y: -2.2, z: 5 }) && unterBett({ x: 5, z: 5 }));
  assert.ok(!gedeckt({ x: 11, z: 8 }, { x: 5, y: BETT.oben, z: 5 }) && gedeckt({ x: 11, z: 8 }, { x: 5, z: 5 }));
  // Kein Ding passt hinein, und der Flitzer auch nicht.
  const r = runde(1);
  for (const d of DINGE) for (let x = 0.5; x < 11.6; x += 0.25) for (let z = 0.25; z < 10.6; z += 0.25) assert.ok(!dingPasst(d.nr, { x, z }, r.welt.dinge), `${d.art} ${x} ${z}`);
  assert.ok(flitzerKoerper(FEST, [], null).some((f) => f.y === BETT.oben && f.dicke === BETT.oben && TUEREN.every((t) => liegtUeber(f, bettfach(BETTTUEREN[t].spalte, BETTTUEREN[t].reihe).x, bettfach(BETTTUEREN[t].spalte, BETTTUEREN[t].reihe).z))));
});

test('ein Bot holt das Kästchen unter dem Bett hervor und kommt wieder heraus, von jeder Seite', () => {
  for (const [start, ab] of [[5, DRAUSSEN.kante], [6, DRAUSSEN.decke], [7, DRAUSSEN.fuss], [8, { x: 28.2, z: 16 }]] as const) {
    const r = runde(1, start), f = r.welt.menschen[0]!;
    for (const k of r.welt.kaesten) k.zustand = k.nr === TRUHE.nr ? 'zu' : 'leer';
    r.welt.schluessel.noetig = 1;
    versetze(f, boden(ab));
    r.setzeBot(1, true);
    let drin = 0;
    // Reichlich Zeit: Ein neugieriger Bot macht unterwegs Umwege und Streiche und befreit die Kreatur (bots/wesen.ts), statt geradewegs hinzulaufen.
    for (let i = 0; i < 200 * TAKT && r.welt.schluessel.da === 0; i++) { r.schritt(); if (unterBett(f)) drin++; if (r.welt.alien.pflicht === null && weit(r.welt.alien.hand, f) < 12) handUeber(r, { x: 60, z: 40 }); }
    assert.equal(r.welt.schluessel.da, 1, `ab ${ab.x} ${ab.z}: ${f.x} ${f.z}`);
    assert.ok(drin > 0);
    for (let i = 0; i < 25 * TAKT && unterBett(f); i++) { r.schritt(); if (weit(r.welt.alien.hand, f) < 12) handUeber(r, { x: 60, z: 40 }); }
    assert.ok(!unterBett(f), `kommt nicht heraus: ${f.x} ${f.z}`);
  }
});

// ---------------------------------------------------------------- Das Alien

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

test('das Alien sieht nur, was dicht unter seiner Hand ist, wie im Kleiderschrank; wer auf dem Bett steht, ist zu sehen', () => {
  const r = rundeMitAlien(1), mitte = bettfach(3, 3);
  raeumeAus(r);
  assert.ok(!blick(r, { x: 14, z: 13.5 }, boden(bettfach(4, 5))), 'durch die hochgeschlagene Decke');
  assert.ok(blick(r, { x: bettfach(4, 5).x, z: 12 }, boden(bettfach(4, 5))), 'dicht davor');
  assert.ok(!blick(r, { x: mitte.x + 3, z: mitte.z }, boden(mitte)) && blick(r, { x: mitte.x + 1.5, z: mitte.z }, boden(mitte)));
  assert.ok(blick(r, { x: mitte.x + 3, z: mitte.z }, { ...mitte, y: BETT.oben }));
  assert.ok(!blick(r, { x: 11, z: 6 }, { x: VORN.x, y: BETT.bruecke, z: VORN.z }), 'auch auf der Brücke');
});

test('über jede freie Stelle dort unten kommt die Hand so nah, dass sie ihn sieht und packt', () => {
  let n = 0;
  for (let x = BETT.x0 + 0.05; x < BETT.x1; x += 0.25) for (let z = BETT.z0 + 0.25; z < BETT.z1; z += 0.25) {
    const p = { x, z };
    if (!frei(p)) continue;
    n++;
    const h = amHohenVorbei(p);
    assert.ok(weit(h, p) < ALIEN.griffWeite - 0.4 && !gedeckt(h, p) && !inWand(h), `${x} ${z}: ${weit(h, p)}`);
  }
  assert.ok(n > 500, `${n}`);
  for (const wo of [boden(bettfach(0, 0)), boden(bettfach(0, 3)), boden(bettfach(4, 0)), boden(BUCH), { x: VORN.x, y: BETT.bruecke, z: VORN.z }, { x: 6, y: BETT.oben, z: 6 }].map((p) => (p.x === bettfach(0, 0).x && p.z < 1 ? { ...p, z: 1.3 } : p))) {
    const r = rundeMitAlien(1), f: Mensch = r.welt.menschen[0]!;
    raeumeAus(r);
    versetze(f, wo);
    handUeber(r, { x: 13, z: 13 });
    greife(r, wo);
    for (let i = 0; i < 6 * TAKT && f.zustand !== 'zappelt'; i++) r.schritt();
    assert.equal(f.zustand, 'zappelt', `${wo.x} ${wo.y} ${wo.z}`);
  }
});

test('zwischen den Stapeln kommt sie nur langsam voran, über dem Bett und daran vorbei so schnell wie sonst, und die Faust wirft auch dort unten um', () => {
  const dauer = (von: Punkt, nach: Punkt, wo: Punkt3): number => {
    const r = rundeMitAlien(1);
    raeumeAus(r);
    versetze(r.welt.menschen[0]!, wo);
    handUeber(r, von);
    zeige(r, nach);
    let n = 0;
    for (; n < 6 * TAKT && weit(r.welt.alien.hand, nach) > 0.05; n++) r.schritt();
    return n * DT;
  };
  const [a, b] = [{ x: 2, z: 9 }, { x: 10, z: 3 }], fern = { x: 30, y: 0, z: 20 }, frei = dauer({ x: 16, z: 18 }, { x: 24, z: 12 }, fern);
  assert.ok(dauer(a, b, fern) > 1.7 * frei, `${dauer(a, b, fern)} statt ${frei}`);
  // Wer nur an der Ecke darüber hinwegwill, den hält es nicht auf.
  const [c, d] = [{ x: 14, z: 3 }, { x: 7, z: 14 }];
  assert.ok(dauer(c, d, fern) < weit(c, d) / ALIEN.handTempo + 0.8, `${dauer(c, d, fern)}`);
  assert.ok(bremst(a) && !bremst(a, BETT.oben) && bremst({ x: 20, z: 4 }, 0) && imSchrank({ x: 20, z: 4 }));
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  versetze(f, boden(bettfach(4, 3)));
  handUeber(r, bettfach(3, 3));
  schlage(r);
  takte(r, TAKT);
  assert.ok(gemeldet(r, 'geworfen').length > 0 || f.zustand === 'geworfen');
});
