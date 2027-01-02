/** Der Garten: Wer aus dem Haus kommt, ist erst hinter einem Tor frei. Davor liegen Hindernisse; was einen dort deckt, prüft jagd-gruen.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, FEST, INNEN, MAUER, TUEREN, amHohenVorbei, drinnen, freieSicht, imKarton, inWand, istFrei, kreisGegen, liegtUeber } from '../src/jagd/arena.js';
import { lagemacher, knotenBei, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { AUSSENWAENDE, BAECHE, GARTENTORE, GARTENTUEREN, GRUND, HINDERNISSE, UMRISS, imWasser, torBei, tormitte } from '../src/jagd/grund.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Punkt } from '../src/jagd/typen.js';
import { imGarten, versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, GARTENWERTE, MENSCH, TAKT, TRAGEN } from '../src/jagd/werte.js';
import { gruenBei } from '../src/jagd/gruen.js';
import { GARTENAUSGAENGE as AUSGAENGE, E, HAUS, IM_KARTON, gemeldet, greife, gruenAb, handUeber, laufHinein, raeumeAus, runde, rundeMitAlien, spiele, takte, zeige } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const wegVon = (nr: number): { dauer: number; klettert: number; tor: number } => {
  const n = netz(), lage = lagemacher()(runde().welt), karte = sucheWege(n, { start: knotenBei(n, AUSGAENGE[nr]!.b), zu: new Set(), gesperrt: new Set(), haende: [], lage });
  const [bestes] = GARTENTORE.map((t) => ({ tor: t.nr, ziel: knotenBei(n, { ...tormitte(t), y: 0 }, 2) })).map((t) => ({ ...t, dauer: karte.dauer[t.ziel]! })).sort((a, b) => a.dauer - b.dauer);
  return { dauer: bestes!.dauer, tor: bestes!.tor, klettert: wegNach(karte, bestes!.ziel).filter((w) => HINDERNISSE.some((h) => h.griffig && liegtUeber(h, n.knoten[w.kante.nach]!.x, n.knoten[w.kante.nach]!.z)) && w.kante.art === 'springen').length };
};

test('von jedem Ausgang sind es 11 bis 20 s bis zum nächsten Tor, und klettern muss man dabei höchstens einmal', () => {
  for (const [i, d] of AUSGAENGE.entries()) {
    const { dauer, klettert } = wegVon(i);
    assert.ok(dauer > 11 && dauer < 20 && dauer < GARTENWERTE.nachspiel, `${d.art}: ${dauer.toFixed(1)} s`);
    assert.ok(klettert <= 1, `${d.art}: ${klettert}-mal`);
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
  for (const [x, z, dx, dz] of [[50, 1, 0, -1], [1, 18, -1, 0], [67, 8, 1, 0], [30, 45, 0, 1], [50, -2, 0, 1], [-2, 18, 1, 0], [70, 8, -1, 0], [76, 19, 0, 1]] as const) {
    const vorher = drinnen({ x, z }), { f } = spiele({ x, y: 0, z }, 60, (t) => E(dx, dz, t % 12 < 2));
    assert.equal(drinnen(f), vorher, `${x} ${z}`);
  }
  for (const w of AUSSENWAENDE) assert.ok(!istFrei(w.x, 0, w.z, HAUS));
});

test('im Bach watet man, auf den Steinen nicht', () => {
  for (const b of BAECHE) assert.ok(imWasser(b.x, b.z) && HINDERNISSE.filter((h) => h.art === 'stein' && imWasser(h.x, h.z)).length > 8);
  const watet = spiele({ x: 37, y: 0, z: -7.5 }, 10, () => E(0, 1)), trocken = spiele({ x: 28.5, y: 0, z: -3 }, 10, () => E(1, 0));
  const tempo = (s: typeof watet): number => Math.max(...s.verlauf.slice(4).map((f) => f.tempo));
  assert.ok(tempo(watet) < MENSCH.tempo * GARTENWERTE.waten + 0.05 && tempo(trocken) > MENSCH.tempo - 0.05, `${tempo(watet)} ${tempo(trocken)}`);
});

test('erst durchs Tor ist man frei; vor dem Haus sieht das Alien jeden, wo auch immer seine Hand ist', () => {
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

test('den Ausbruch erfährt jeder sofort, mit der Stelle, an der er durch die Hauswand kommt', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, d = AUSGAENGE[3]!;
  handUeber(r, { x: 60, z: 40 });
  r.welt.durchgaenge[d.nr]!.zustand = 'offen';
  versetze(f, d.a);
  assert.ok(laufHinein(r, f, d.nr));
  takte(r, 2 * TAKT);
  for (const sitz of [0, 1]) {
    const [e, ...mehr] = r.sichtFuer(sitz, 0).ereignisse.filter((x) => x.art === 'ausbruch');
    assert.ok(e && mehr.length === 0 && e.durchgang === d.nr);
    assert.ok(!drinnen(e) && weit(e, d.a) < weit(d.a, d.b) && Math.min(Math.abs(e.x - UMRISS.x0), Math.abs(e.x - UMRISS.x1), Math.abs(e.z - UMRISS.z0)) < 0.5, `${e.x} ${e.z}`);
  }
});

test('das Alien langt durch die Wände hinaus: Die Hand ist von überall schnell draußen und schafft jeden von dort in den Schuhkarton', () => {
  const ecken = [{ x: GRUND.x0 + 2, z: GRUND.z0 + 2 }, { x: GRUND.x1 - 2, z: GRUND.z0 + 2 }, { x: GRUND.x0 + 2, z: 40 }, { x: GRUND.x1 - 2, z: 13 }];
  // In jeder Wand geistert sie nur; so viel länger braucht sie dafür.
  const zoegert = ((MAUER.dicke + 2 * 0.7) / ALIEN.handTempo) * (1 / ALIEN.geistern - 1);
  const waende = (p: Punkt, g: Punkt): number => 1 + Number(p.x < MAUER.x !== g.x < MAUER.x) + Number(p.z < MAUER.z !== g.z < MAUER.z);
  assert.ok(zoegert > 0.2 && zoegert < 0.5);
  for (const p of ecken) for (const g of [IM_KARTON, { x: 60, z: 8 }]) {
    const r = rundeMitAlien(1), da = weit(p, amHohenVorbei(p));
    assert.ok(da < 1e-9 && !drinnen(p));
    handUeber(r, g);
    zeige(r, p);
    let n = 0;
    for (; n < 12 * TAKT && weit(r.welt.alien.hand, p) > ALIEN.angekommen; n++) r.schritt();
    // Geradeaus, ohne an einer Mauer stehen zu bleiben: Dazu kommt nur das Anfahren und Abbremsen.
    const soll = weit(p, g) / ALIEN.handTempo + 0.8 + waende(p, g) * zoegert;
    assert.ok(n * DT < soll, `${p.x} ${p.z} von ${g.x} ${g.z}: ${(n * DT).toFixed(1)} s statt ${soll.toFixed(1)}`);
  }
  for (const p of ecken) assert.ok(weit(p, IM_KARTON) / ALIEN.handTempo + 0.6 + waende(p, IM_KARTON) * zoegert < TRAGEN.hoechstens, `${p.x} ${p.z}`);
  // Und aus dem größten Teil des Hauses auch jeden, der keinen Takt danebenliegt. Aus den hinteren Ecken kommt so einer frei.
  const griffe = Array.from({ length: 400 }, (_, i) => gruenAb({ id: 0, seit: i }, TRAGEN.treffer - 1)), los = griffe.reduce((a, b) => a + b) / griffe.length, haus: Punkt[] = [];
  for (let x = INNEN.x0 + 1; x < INNEN.x1; x++) for (let z = INNEN.z0 + 1; z < INNEN.z1; z++) haus.push({ x, z });
  const knapp = haus.filter((p) => weit(p, IM_KARTON) / ALIEN.handTempo + 0.6 > los).length / haus.length;
  assert.ok(knapp > 0 && knapp < 0.3, `${knapp}`);
});

test('durch eine Wand geistert die Hand langsamer als durchs freie Zimmer, durch die Tür nicht, und stehen bleibt sie nie darin', () => {
  const dauer = (von: Punkt, nach: Punkt): number => {
    const r = rundeMitAlien(1);
    handUeber(r, von);
    zeige(r, nach);
    let n = 0;
    for (; n < 5 * TAKT && weit(r.welt.alien.hand, nach) > 0.05; n++) r.schritt();
    return n * DT;
  };
  const tuer = TUEREN.find((t) => t.achse === 'x')!, mitte = (tuer.von + tuer.bis) / 2, quer = (z: number): number => dauer({ x: MAUER.x - 4, z }, { x: MAUER.x + 4, z });
  const frei = quer(mitte), wand = quer(tuer.von - 2);
  assert.ok(Math.abs(frei - 8 / ALIEN.handTempo) < 0.6, `${frei}`);
  assert.ok(wand > frei + 0.2 && wand < frei + 0.7, `${wand} statt ${frei}`);
  assert.ok(!inWand({ x: MAUER.x, z: mitte }) && inWand({ x: MAUER.x, z: tuer.von - 2 }) && inWand({ x: INNEN.x0 - 0.3, z: 30 }));
  for (let x = GRUND.x0; x <= GRUND.x1; x += 1.3) for (let z = GRUND.z0; z <= GRUND.z1; z += 1.1) assert.ok(!inWand(amHohenVorbei({ x, z })), `${x} ${z}`);
});

test('entwischt ihr jemand mitten in einer Mauer, landet er daneben auf dem Boden und steckt nirgends fest', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, { alien } = r.welt;
  for (const p of [{ x: MAUER.x, z: 5 }, { x: MAUER.x, z: 27 }, { x: 10, z: MAUER.z }, { x: 60, z: MAUER.z }, { x: MAUER.x, z: MAUER.z }, { x: 20, z: INNEN.z0 - 0.6 }, { x: INNEN.x0 - 0.6, z: 10 }, { x: INNEN.x1 + 0.6, z: 35 }]) {
    Object.assign(f, { zustand: 'zappelt' });
    Object.assign(alien, { traegt: { id: f.id, seit: r.welt.zeit - TRAGEN.hoechstens }, hand: { ...p, y: 3 }, handZiel: p, griff: null, ablage: null });
    r.schritt();
    assert.equal(alien.traegt, null);
    assert.ok(istFrei(f.x, f.y, f.z, FEST), `${p.x} ${p.z}: steckt bei ${f.x} ${f.z}`);
    assert.ok(weit(f, p) < 4, `${p.x} ${p.z}: landet erst bei ${f.x} ${f.z}`);
  }
});

test('gesehen und gegriffen wird durch die Gartentür, durch die Wand nicht', () => {
  for (const t of GARTENTUEREN) {
    const mitte = (t.von + t.bis) / 2, bei = (hinaus: number, laengs = mitte): Punkt => (t.achse === 'x' ? { x: t.bei + t.seite * hinaus, z: laengs } : { x: laengs, z: t.bei + t.seite * hinaus });
    assert.ok(freieSicht(bei(-3), bei(4)) && freieSicht(bei(4), bei(-3)));
    // Neben der Tür zur Seite reicht das Haus nur in eine Richtung weit genug.
    const neben = [t.von - 3, t.bis + 3].filter((l) => drinnen(bei(-3, l)));
    assert.ok(neben.length > 0 && neben.every((l) => !freieSicht(bei(-3, l), bei(4, l)) && !freieSicht(bei(4, l), bei(-3, l))));
  }
  assert.ok(!freieSicht({ x: -5, z: 18 }, { x: 75, z: 18 }), 'quer durchs Haus');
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
    for (n = 0; n < TRAGEN.hoechstens * TAKT && r.welt.alien.traegt; n++) { zeige(r, IM_KARTON); r.schritt(); }
    assert.ok(imKarton(f) && f.faenge === 1, `${d.art}: in ${n * DT} s nicht am Schuhkarton`);
  }
  const r = rundeMitAlien(1), tisch = DINGE.find((d) => d.art === 'bank')!, { alien, dinge } = r.welt;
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
    let fern: Punkt = d.b, nah = 0;
    for (let x = 2; x < 67; x += 3) for (let z = 2; z < 45; z += 3) if (weit({ x, z }, d.b) > weit(fern, d.b)) fern = { x, z };
    // Jeder läuft ein bisschen anders: Es zählt, wie es im Schnitt ausgeht.
    const laeufe = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const saat of laeufe) {
      const r = rundeMitAlien(1, saat), f = r.welt.menschen[0]!;
      handUeber(r, fern);
      versetze(f, d.b);
      r.setzeBot(1, true);
      let n = 0;
      // Sie weiß erst nach einem Augenblick Bescheid, und dann läuft sie nur hinterher, statt ihm den Weg abzuschneiden.
      while (f.ort === 'haus' && n++ < GARTENWERTE.nachspiel * TAKT) { if (n > 0.8 * TAKT) zeige(r, f); r.schritt(); if (weit(r.welt.alien.hand, f) < 2) nah++; }
      assert.equal(f.ort, 'frei', d.art);
    }
    // Ein Griff daneben, und noch einer.
    assert.ok((nah * DT) / laeufe.length >= 2 * ALIEN.anlauf + ALIEN.fehlgriffPause, `${d.art}: nur ${(nah * DT) / laeufe.length} s zum Zugreifen, von ${fern.x} ${fern.z}`);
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

const STRAEUCHER = DINGE.filter((d) => d.art === 'strauch'), BAEUME = HINDERNISSE.filter((h) => h.art === 'baum');
const siehtIhn = (r: Runde): boolean => r.sichtFuer(0).menschen.some((m) => m.id === 0);

test('im Garten deckt ein Baum, solange er zwischen Hand und Figur steht; von der Seite und dicht heran nicht', () => {
  assert.ok(BAEUME.length >= 10);
  for (const b of BAEUME) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, dicht = b.b / 2 + MENSCH.radius + 0.15;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ort = { x: b.x + dx * dicht, y: 0, z: b.z + dz * dicht };
      if (!istFrei(ort.x, 0, ort.z, HAUS) || drinnen(ort) || gruenBei(ort)) continue;
      versetze(f, ort);
      handUeber(r, { x: b.x - dx * 9, z: b.z - dz * 9 });
      r.schritt();
      assert.ok(!siehtIhn(r), `${b.id}: hinter dem Stamm`);
      assert.deepEqual(r.sichtFuer(1).menschen.find((m) => m.id === 0)?.geheim, { verdeckt: false, gedeckt: true });
      handUeber(r, { x: b.x + dz * 9 + dx * 3, z: b.z + dx * 9 + dz * 3 });
      r.schritt();
      assert.ok(siehtIhn(r), `${b.id}: von der Seite`);
      handUeber(r, { x: ort.x + 1.4 * dz, z: ort.z + 1.4 * dx });
      r.schritt();
      assert.ok(siehtIhn(r), `${b.id}: dicht heran`);
    }
  }
});

test('hinter der Hauswand deckt kein Möbel: Wer draußen an ihr entlangläuft, ist zu sehen', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  handUeber(r, { x: 50, z: 11 });
  for (let z = 1; z < 19; z += 0.5) {
    versetze(f, { x: INNEN.x1 + 1.2, y: 0, z });
    r.schritt();
    assert.ok(siehtIhn(r) || BAEUME.some((b) => weit(b, f) < 3) || gruenBei(f), `${z}`);
  }
});

test('im Strauch verschwindet man auch draußen; das Alien reißt ihn aus, und er landet wieder im Garten', () => {
  assert.ok(STRAEUCHER.length >= 14 && STRAEUCHER.every((d) => !drinnen(d)) && DINGE.every((d) => d.art === 'strauch' || drinnen(d)));
  for (const d of STRAEUCHER) {
    const r = rundeMitAlien(1, d.nr), f = r.welt.menschen[0]!;
    versetze(f, { x: d.x, y: 0, z: d.z });
    handUeber(r, { x: d.x, z: d.z });
    takte(r, TAKT);
    assert.ok(!siehtIhn(r), `${d.nr}: noch zu sehen`);
    greife(r, d);
    takte(r, 3 * TAKT);
    const stand = r.welt.dinge[d.nr]!;
    assert.ok(stand.lage === 'steht' && weit(stand, d) > 1 && !drinnen(stand) && !imWasser(stand.x, stand.z), `${d.nr}: ${stand.lage} ${stand.x} ${stand.z}`);
    assert.ok(siehtIhn(r), `${d.nr}: jetzt steht er im Freien`);
  }
});

test('von jedem Ausgang ist es nicht weit bis zu einem Strauch oder Baum', () => {
  for (const a of AUSGAENGE) assert.ok(Math.min(...[...STRAEUCHER, ...BAEUME].map((d) => weit(d, a.b))) < 9.5, a.art);
});

test('der Computergegner sucht im Garten weiter, wenn ein Ausgebrochener in einem Strauch verschwindet', () => {
  let gefunden = 0;
  for (let i = 0; i < 24; i++) {
    const r = rundeMitAlien(1, 40 + i), f = r.welt.menschen[0]!, d = STRAEUCHER[(i * 3) % STRAEUCHER.length]!;
    r.setzeBot(0, true);
    versetze(f, { x: d.x, y: 0, z: d.z + 2.4 });
    handUeber(r, { x: 34, z: 12 });
    takte(r, 4);
    versetze(f, { x: d.x, y: 0, z: d.z });
    for (let n = 0; n < 25 * TAKT && f.zustand !== 'zappelt' && !imKarton(f); n++) r.schritt();
    if (f.zustand === 'zappelt' || imKarton(f)) gefunden++;
  }
  // Über 120 Runden findet es ihn in gut der Hälfte (gemessen am 01.01.2027: 63, mit dem Aquarium 64). Bei wenigen schwankt das stark, die Grenze liegt deshalb bei einem Drittel.
  assert.ok(gefunden >= 8, `nur ${gefunden} von 24`);
});
