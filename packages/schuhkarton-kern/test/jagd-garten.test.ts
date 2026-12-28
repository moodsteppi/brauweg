/** Der Garten: Wer aus dem Haus kommt, ist erst hinter einem Tor frei. Davor liegen Hindernisse, und das Alien hört jeden Schritt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUSGAENGE, DINGE, GLAESER, HANDSPERREN, amHohenVorbei, drinnen, freieSicht, handweg, handweite, istFrei, kreisGegen, liegtUeber } from '../src/jagd/arena.js';
import { lagemacher, knotenBei, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { AUSSENWAENDE, BAECHE, GARTENTORE, GARTENTUEREN, GRUND, HINDERNISSE, imWasser, torBei, tormitte } from '../src/jagd/grund.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Punkt } from '../src/jagd/typen.js';
import { imGarten, versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, GARTENWERTE, MENSCH, TAKT, TRAGEN } from '../src/jagd/werte.js';
import { E, HAUS, gemeldet, greife, handUeber, raeumeAus, runde, rundeMitAlien, spiele, takte, zeige } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const wegVon = (nr: number): { dauer: number; klettert: number; tor: number } => {
  const n = netz(), lage = lagemacher()(runde().welt), karte = sucheWege(n, { start: knotenBei(n, AUSGAENGE[nr]!.b), zu: new Set(), gesperrt: new Set(), hand: null, lage });
  const [bestes] = GARTENTORE.map((t) => ({ tor: t.nr, ziel: knotenBei(n, { ...tormitte(t), y: 0 }, 2) })).map((t) => ({ ...t, dauer: karte.dauer[t.ziel]! })).sort((a, b) => a.dauer - b.dauer);
  return { dauer: bestes!.dauer, tor: bestes!.tor, klettert: wegNach(karte, bestes!.ziel).filter((w) => HINDERNISSE.some((h) => h.griffig && liegtUeber(h, n.knoten[w.kante.nach]!.x, n.knoten[w.kante.nach]!.z)) && w.kante.art === 'springen').length };
};

test('von jedem Ausgang sind es 14 bis 24 s bis zum nächsten Tor, und man muss mindestens zweimal klettern', () => {
  for (const [i, d] of AUSGAENGE.entries()) {
    const { dauer, klettert } = wegVon(i);
    assert.ok(dauer > 14 && dauer < GARTENWERTE.nachspiel, `${d.art}: ${dauer.toFixed(1)} s`);
    assert.ok(klettert >= 2, `${d.art}: nur ${klettert}-mal`);
  }
  assert.equal(new Set(AUSGAENGE.map((_, i) => wegVon(i).tor)).size, 3, 'jedes Tor wird gebraucht');
});

test('Hindernisse stehen im Garten, nicht im Haus und nicht vor Ausgang, Gartentür oder Tor', () => {
  for (const h of HINDERNISSE) {
    assert.ok(h.x - h.b / 2 >= GRUND.x0 - 1e-9 && h.x + h.b / 2 <= GRUND.x1 + 1e-9 && h.z - h.t / 2 >= GRUND.z0 - 1e-9 && h.z + h.t / 2 <= GRUND.z1 + 1e-9, h.id);
    assert.ok(Math.abs(h.x - 34) >= 34.6 + h.b / 2 - 1e-9 || Math.abs(h.z - 23) >= 23.6 + h.t / 2 - 1e-9, `${h.id} steht im Haus`);
    for (const d of AUSGAENGE) assert.equal(kreisGegen(d.b.x, d.b.z, 0.8, h), null, `${h.id} vor ${d.art}`);
    for (const t of GARTENTORE) assert.equal(kreisGegen(tormitte(t).x, tormitte(t).z, 1.4, h), null, `${h.id} vor Tor ${t.nr}`);
  }
  for (const t of GARTENTORE) assert.equal(torBei(tormitte(t)), t.nr);
  assert.equal(torBei({ x: GRUND.x0, z: 20 }), null, 'Am Zaun ist Schluss.');
});

test('die Außenwand hält: Hinaus kommt niemand außer durch einen Ausgang, und herein niemand', () => {
  for (const [x, z, dx, dz] of [[50, 1, 0, -1], [1, 18, -1, 0], [67, 20, 1, 0], [30, 45, 0, 1], [50, -2, 0, 1], [-2, 18, 1, 0], [70, 20, -1, 0]] as const) {
    const vorher = drinnen({ x, z }), { f } = spiele({ x, y: 0, z }, 60, (t) => E(dx, dz, t % 12 < 2));
    assert.equal(drinnen(f), vorher, `${x} ${z}`);
  }
  for (const w of AUSSENWAENDE) assert.ok(!istFrei(w.x, 0, w.z, HAUS));
});

test('im Bach watet man, auf den Steinen nicht', () => {
  for (const b of BAECHE) assert.ok(imWasser(b.x, b.z) && HINDERNISSE.filter((h) => h.art === 'stein' && imWasser(h.x, h.z)).length > 8);
  const watet = spiele({ x: 37, y: 0, z: -7.5 }, 10, () => E(0, 1)), trocken = spiele({ x: 28, y: 0, z: -5 }, 10, () => E(1, 0));
  const tempo = (s: typeof watet): number => Math.max(...s.verlauf.slice(4).map((f) => f.tempo));
  assert.ok(tempo(watet) < MENSCH.tempo * GARTENWERTE.waten + 0.05 && tempo(trocken) > MENSCH.tempo - 0.05, `${tempo(watet)} ${tempo(trocken)}`);
});

test('erst durchs Tor ist man frei; draußen sieht das Alien jeden, wo auch immer seine Hand ist', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
  handUeber(r, { x: 24, z: 40 });
  for (const d of AUSGAENGE) {
    versetze(f, d.b);
    r.schritt();
    assert.ok(imGarten(f) && r.sichtFuer(0).menschen.some((m) => m.id === 0), d.art);
    assert.equal(r.sichtFuer(0).stand[0]!.lage, 'haus');
  }
  const tor = GARTENTORE[2]!, { x, z } = tormitte(tor);
  versetze(f, { x: x - 1.5, y: 0, z });
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false });
  takte(r, 10);
  assert.equal(f.ort, 'frei');
  assert.deepEqual(gemeldet(r, 'entkommen').map((e) => [e.mensch, e.tor]), [[0, tor.nr]]);
});

test('den Ausbruch erfährt jeder sofort, mit der Stelle, an der er im Garten steht', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = AUSGAENGE[3]!;
  handUeber(r, { x: 60, z: 40 });
  r.welt.durchgaenge[d.nr]!.zustand = 'offen';
  versetze(f, d.a);
  assert.ok(r.handeln(1, { art: 'tun' }));
  takte(r, 2 * TAKT);
  for (const sitz of [0, 1]) {
    const [e, ...mehr] = r.sichtFuer(sitz, 0).ereignisse.filter((x) => x.art === 'ausbruch');
    assert.ok(e && mehr.length === 0 && e.durchgang === d.nr && e.x === d.b.x && e.z === d.b.z);
  }
});

test('das Alien langt durch die Gartentüren hinaus: Die Hand kommt überallhin und schafft jeden von dort in ein Glas', () => {
  const draussen: Punkt[] = [], innen: Punkt[] = [];
  for (let x = GRUND.x0 + 1; x < GRUND.x1; x += 4) for (let z = GRUND.z0 + 1; z < GRUND.z1; z += 4) {
    const p = amHohenVorbei({ x, z });
    if (weit(p, { x, z }) < 1e-9 && HANDSPERREN.every((f) => kreisGegen(x, z, 0.7, f) === null)) (drinnen(p) ? innen : draussen).push(p);
  }
  assert.ok(draussen.length > 60 && innen.length > 60);
  /** Läuft den Weg der Hand nach und misst ihn. */
  const laufe = (von: Punkt, nach: Punkt): number => {
    let ort = von, lang = 0;
    for (let i = 0; i < 700 && weit(ort, nach) > 0.01; i++) {
      const h = handweg(ort, nach), d = weit(h, ort), t = Math.min(1, 0.3 / d), neu = amHohenVorbei({ x: ort.x + (h.x - ort.x) * t, z: ort.z + (h.z - ort.z) * t });
      lang += weit(neu, ort);
      ort = neu;
    }
    assert.ok(weit(ort, nach) <= 0.01, `${von.x} ${von.z} nach ${nach.x} ${nach.z}: hängt bei ${ort.x} ${ort.z}`);
    return lang;
  };
  for (const [i, p] of draussen.entries()) for (const [j, q] of [...innen, ...draussen].entries()) {
    if ((i + 2 * j) % 7) continue;
    for (const [von, nach] of [[p, q], [q, p]] as const) { const l = laufe(von, nach), soll = handweite(von, nach); assert.ok(l < soll * 1.2 + 4, `${von.x} ${von.z} nach ${nach.x} ${nach.z}: ${l.toFixed(1)} statt ${soll.toFixed(1)}`); }
  }
  for (const p of draussen) { const bis = Math.min(...GLAESER.map((g) => handweite(p, g))); assert.ok(bis / ALIEN.handTempo + 0.6 < TRAGEN.hoechstens, `${p.x} ${p.z}: ${(bis / ALIEN.handTempo).toFixed(1)} s bis zum Glas`); }
});

test('gesehen und gegriffen wird durch die Gartentür, durch die Wand nicht', () => {
  for (const t of GARTENTUEREN) {
    const mitte = (t.von + t.bis) / 2, bei = (hinaus: number, laengs = mitte): Punkt => (t.achse === 'x' ? { x: t.bei + t.seite * hinaus, z: laengs } : { x: laengs, z: t.bei + t.seite * hinaus });
    assert.ok(freieSicht(bei(-3), bei(4)) && freieSicht(bei(4), bei(-3)));
    assert.ok(!freieSicht(bei(-3, t.von - 3), bei(4, t.von - 3)) && !freieSicht(bei(4, t.bis + 3), bei(-3, t.bis + 3)));
  }
  assert.ok(!freieSicht({ x: -5, z: 20 }, { x: 75, z: 20 }), 'quer durchs Haus');
  assert.ok(freieSicht({ x: -5, z: -5 }, { x: 75, z: -5 }));
});

test('im Garten packt die Hand zu, trägt zurück ins Haus, und ein Ding bleibt drinnen', () => {
  for (const d of AUSGAENGE) {
    const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
    versetze(f, { x: Math.max(GRUND.x0 + 3, Math.min(GRUND.x1 - 3, d.b.x)), y: 0, z: d.b.z });
    handUeber(r, { x: 34 + 6 * Math.sign(d.b.x - 34), z: 12 });
    raeumeAus(r);
    let n = 0;
    for (; n < 6 * TAKT && r.welt.alien.traegt === null; n++) { if (!r.welt.alien.anlauf && !r.welt.alien.griff) greife(r, f); r.schritt(); }
    assert.ok(r.welt.alien.traegt, `${d.art}: nicht gepackt`);
    const g = GLAESER.reduce((a, b) => (handweite(f, a) <= handweite(f, b) ? a : b));
    for (n = 0; n < TRAGEN.hoechstens * TAKT && f.imGlas === null; n++) { zeige(r, g); r.schritt(); }
    assert.equal(f.imGlas, g.nr, `${d.art}: in ${n * DT} s nicht am Glas`);
  }
  const r = rundeMitAlien(1), tisch = DINGE.find((d) => d.art === 'tisch')!, { alien, dinge } = r.welt;
  handUeber(r, tisch);
  greife(r, tisch);
  takte(r, 2 * TAKT);
  assert.equal(alien.haelt?.nr, tisch.nr);
  greife(r, { x: 50, z: -8 });
  takte(r, 5 * TAKT);
  assert.equal(alien.haelt, null);
  assert.ok(drinnen(dinge[tisch.nr]!));
});

test('auch wenn die Hand beim Ausbruch in der hintersten Ecke des Hauses ist, holt sie einen fehlerlosen Läufer noch vor dem Tor ein', () => {
  for (const d of AUSGAENGE) {
    const r = rundeMitAlien(1, 5), f = r.welt.menschen[0]!, { hand } = r.welt.alien;
    let fern: Punkt = d.b;
    for (let x = 2; x < 67; x += 3) for (let z = 2; z < 45; z += 3) if (handweite({ x, z }, d.b) > handweite(fern, d.b)) fern = { x, z };
    handUeber(r, fern);
    versetze(f, d.b);
    r.setzeBot(1, true);
    let n = 0, nah = 0;
    // Sie weiß erst nach einem Augenblick Bescheid, und dann läuft sie nur hinterher, statt ihm den Weg abzuschneiden.
    while (f.ort === 'haus' && n++ < GARTENWERTE.nachspiel * TAKT) { if (n > 0.8 * TAKT) zeige(r, f); r.schritt(); if (weit(r.welt.alien.hand, f) < 2) nah++; }
    assert.equal(f.ort, 'frei', d.art);
    assert.ok(nah >= 2.5 * TAKT, `${d.art}: nur ${nah * DT} s zum Zugreifen, von ${hand.x} ${hand.z}`);
  }
});

test('ein Bot läuft vom Ausgang aus selbst zum Tor, von jedem', () => {
  for (const d of AUSGAENGE) {
    const r: Runde = runde(1, 5), f = r.welt.menschen[0]!;
    takte(r, 20);
    versetze(f, d.b);
    r.setzeBot(1, true);
    let n = 0;
    while (!r.vorbei && n++ < GARTENWERTE.nachspiel * TAKT) r.schritt();
    assert.equal(f.ort, 'frei', `${d.art}: nach ${n * DT} s bei ${f.x} ${f.z}`);
  }
});
