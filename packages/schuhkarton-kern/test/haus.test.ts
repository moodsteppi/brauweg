import assert from 'node:assert/strict';
import test from 'node:test';
import { laufen, verschieben } from '../src/bewegung.js';
import { DECKUNG, TISCH, beruehrt, grundflaeche, hausGrenzen, kreisGegenRechteck, moebelHindernisse, sichtFrei, streckeTrifft, ueberlappen, umfeldFuer } from '../src/haus.js';
import type { Punkt, Welt } from '../src/typen.js';
import { abstand } from '../src/turm.js';
import { freierPlatz, neueWelt, stelleMoebel } from '../src/welt.js';
import { EINRICHTUNG, MENSCH, MOEBEL, STARTPLAETZE, DT } from '../src/werte.js';
import { runde } from './hilfe.js';

const kiste = { x: 0, z: 0, b: 2, t: 1 };

test('Kreis gegen Rechteck: daneben, an der Kante, über Eck und mitten darin', () => {
  assert.equal(kreisGegenRechteck(2, 0, 0.5, kiste), null);
  assert.deepEqual(kreisGegenRechteck(1.2, 0, 0.5, kiste), { x: 1.5, z: 0 });
  const ecke = kreisGegenRechteck(1.1, 0.6, 0.5, kiste)!;
  assert.ok(Math.abs(Math.hypot(ecke.x - 1, ecke.z - 0.5) - 0.5) < 1e-9, 'an der Ecke genau einen Halbmesser entfernt');
  assert.deepEqual(kreisGegenRechteck(0, 0.4, 0.5, kiste), { x: 0, z: 1 }, 'von innen über die nächste Kante hinaus');
});

test('Kreismitte genau auf einer Kante oder Ecke: heraus, nie NaN', () => {
  assert.deepEqual(kreisGegenRechteck(1, 0, 0.5, kiste), { x: 1.5, z: 0 });
  assert.deepEqual(kreisGegenRechteck(-1, 0, 0.5, kiste), { x: -1.5, z: 0 });
  assert.deepEqual(kreisGegenRechteck(0, 0.5, 0.5, kiste), { x: 0, z: 1 });
  assert.deepEqual(kreisGegenRechteck(0, -0.5, 0.5, kiste), { x: 0, z: -1 });
  for (const x of [-1, 1]) for (const z of [-0.5, 0.5]) {
    const p = kreisGegenRechteck(x, z, 0.5, kiste)!;
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), `Ecke ${x}/${z}`);
    assert.ok(beruehrt(x, z, 0.5, kiste));
    assert.ok(!beruehrt(p.x, p.z, 0.5, kiste), 'danach steht er frei');
  }
});

test('freierPlatz gibt nie einen besetzten Platz aus, solange es irgendwo einen freien gibt', () => {
  // Eigenes Maß statt beruehrt(): Der Fehler saß darin, dass beide dieselbe Rechnung benutzten.
  const besetzt = (w: Welt, p: Punkt): boolean => umfeldFuer('haus', w.zimmer, w.moebel).hindernisse.some((k) => abstand(p, k) < MENSCH.radius - 2e-3);
  const w = neueWelt(runde(3).sitze);
  stelleMoebel(w, 'kommode', 0.3, 3.8, { viertel: 1 });
  for (let x = 0; x <= 6 + 1e-9; x += 0.05) for (let z = 0; z <= 5 + 1e-9; z += 0.05) {
    const p = freierPlatz(w, 'haus', { x, z });
    assert.ok(!besetzt(w, p), `von ${x.toFixed(2)}/${z.toFixed(2)} aus auf ${p.x}/${p.z}`);
  }
  // Zwei Zimmer bis oben hin voll: In sechs Metern Umkreis ist nichts frei, im ersten Zimmer schon.
  w.zimmer = 3;
  for (let x = 6.25; x < 18; x += 0.5) for (let z = 0.25; z < 5; z += 0.5) stelleMoebel(w, 'hocker', x, z);
  const weit = freierPlatz(w, 'haus', { x: 17.5, z: 2.5 });
  assert.ok(weit.x < 6.2 && !besetzt(w, weit), `${weit.x}/${weit.z}`);
});

test('Laufen gleitet an der Wand entlang und verlässt das Haus nicht', () => {
  const umfeld = umfeldFuer('haus', 1, []);
  let p = { x: 5, z: 2.5 };
  for (let i = 0; i < 200; i++) p = laufen(p, { x: 1, z: 0.3 }, 2.4, DT, umfeld);
  assert.ok(Math.abs(p.x - (6 - MENSCH.radius)) < 1e-6);
  assert.ok(Math.abs(p.z - (5 - MENSCH.radius)) < 1e-6);
});

test('Schräg ist nicht schneller, halb ausgelenkt langsamer', () => {
  const frei = { grenzen: { x0: -99, x1: 99, z0: -99, z1: 99 }, hindernisse: [] };
  const weg = (x: number, z: number): number => { const p = laufen({ x: 0, z: 0 }, { x, z }, 2, 1, frei); return Math.hypot(p.x, p.z); };
  assert.ok(Math.abs(weg(1, 1) - 2) < 1e-9);
  assert.ok(Math.abs(weg(0.5, 0) - 1) < 1e-9);
});

test('Zwischenwand: durch die Tür ja, durch die Wand nein, und nur bei offenem Zimmer', () => {
  const gehe = (z: number, zimmer: 1 | 2): number => {
    let p = { x: 5, z };
    for (let i = 0; i < 40; i++) p = laufen(p, { x: 1, z: 0 }, 2.4, DT, umfeldFuer('haus', zimmer, []));
    return p.x;
  };
  assert.ok(gehe(2.5, 2) > 7, 'durch die Tür');
  assert.ok(gehe(1, 2) < 6, 'die Wand hält');
  assert.ok(gehe(2.5, 1) < 6, 'Zimmer 2 ist noch zu');
});

test('Tausend zufällige Schritte zwischen Möbeln enden nie in einem Hindernis', () => {
  const { welt } = runde(3);
  const umfeld = umfeldFuer('haus', 3, welt.moebel);
  let p = { x: 3, z: 1.6 }, w = 0;
  for (let i = 0; i < 1000; i++) {
    w += Math.sin(i * 12.9898) * 1.3;
    p = laufen(p, { x: Math.sin(w), z: Math.cos(w) }, 4.2, DT, umfeld);
    assert.ok(!umfeld.hindernisse.some((k) => beruehrt(p.x, p.z, MENSCH.radius, k)), `Schritt ${i} steckt bei ${p.x}/${p.z}`);
  }
});

test('Verschieben hält an Wand und Möbel und springt auch schnell nicht durch die Zwischenwand', () => {
  const umfeld = umfeldFuer('haus', 2, []);
  const p = verschieben({ x: 4, z: 1, b: 1, t: 1 }, 8, 0, umfeld);
  assert.ok(p.x + 0.5 <= 6 - 0.075 + 1e-6 && p.x > 5.2, `bei ${p.x}`);
});

test('Vierteldrehung vertauscht Breite und Tiefe', () => {
  assert.deepEqual(grundflaeche({ art: 'schrank', x: 1, z: 2, viertel: 1 }), { x: 1, z: 2, b: MOEBEL.schrank.t, t: MOEBEL.schrank.b });
});

test('Sichtlinie: Hohes verdeckt, Niedriges nicht', () => {
  assert.ok(streckeTrifft({ x: -3, z: 0 }, { x: 3, z: 0 }, kiste));
  assert.ok(!streckeTrifft({ x: -3, z: 2 }, { x: 3, z: 2 }, kiste));
  assert.ok(!streckeTrifft({ x: -3, z: 0 }, { x: -2, z: 0 }, kiste), 'die Strecke endet davor');
  assert.ok(!sichtFrei({ x: -3, z: 0 }, { x: 3, z: 0 }, [{ ...kiste, h: 2 }]));
  assert.ok(sichtFrei({ x: -3, z: 0 }, { x: 3, z: 0 }, [{ ...kiste, h: 0.5 }]));
});

test('Grundeinrichtung: nichts steckt ineinander, in der Wand, in der Tür oder auf einem Startplatz', () => {
  const welt = neueWelt(runde(3).sitze);
  assert.equal(welt.moebel.length, EINRICHTUNG.length);
  const g = hausGrenzen(3), fest = moebelHindernisse(welt.moebel), umfeld = umfeldFuer('haus', 3, welt.moebel);
  for (const m of welt.moebel) {
    const r = grundflaeche(m);
    assert.ok(r.x - r.b / 2 >= g.x0 - 1e-9 && r.x + r.b / 2 <= g.x1 + 1e-9 && r.z - r.t / 2 >= g.z0 - 1e-9 && r.z + r.t / 2 <= g.z1 + 1e-9, `${m.art} ragt aus dem Haus`);
    for (const tuer of [6, 12]) assert.ok(!ueberlappen(r, { x: tuer, z: 2.5, b: 1.2, t: 1.2 }), `${m.art} steht in der Tür`);
  }
  for (const [i, a] of fest.entries()) for (const b of fest.slice(i + 1)) assert.ok(!ueberlappen(a, b), `Möbel ${a.id} und ${b.id}`);
  for (const p of STARTPLAETZE) assert.ok(!umfeld.hindernisse.some((k) => beruehrt(p.x, p.z, MENSCH.radius, k)));
});

test('Deckung liegt auf dem Tisch und nicht im Haus', () => {
  const haus = { x: 9, z: 2.5, b: 18.3, t: 5.3 };
  for (const d of DECKUNG) {
    assert.ok(d.x - d.b / 2 > TISCH.x0 && d.x + d.b / 2 < TISCH.x1 && d.z - d.t / 2 > TISCH.z0 && d.z + d.t / 2 < TISCH.z1, d.art);
    assert.ok(!ueberlappen(d, haus), d.art);
  }
});
