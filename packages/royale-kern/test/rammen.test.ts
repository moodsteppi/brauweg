// Rammen (raid-kern/rammen.ts): Stoß, Wegrollen, Gegenstände, Dellen. Liegt hier, weil raid-kern selbst keine Testumgebung hat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grundrisse, type AutoKasten } from '@brauweg/raid-kern/kollision';
import { neuerKoerper } from '@brauweg/raid-kern/bewegung';
import { autosRollen, delleVon, eindellen, GEGENSTAND, motorKraft, prallSchaden, rammen, zoneVon } from '@brauweg/raid-kern/rammen';

const DT = 1 / 30, flach = () => 0;
/** leere Ebene ohne Häuser: nur die Kästen zählen */
function ebene(): Grundrisse {
  const w = Object.create(Grundrisse.prototype) as Grundrisse;
  return Object.assign(w, { autoKasten: new Map(), autoRaster: new Map(), autoStoss: new Map(), autoMassen: new Map(), autoFelge: new Set(), beruehrt: new Set(), gegenstaende: [], schieben: (p: { x: number; y: number }, dx: number, dy: number) => { p.x += dx; p.y += dy; } });
}
const HL = 2.2, HB = 0.9;
/** Wagen 1 fährt mit v nach Norden auf Wagen 2 zu (20 m weiter), danach rollt alles aus */
function auffahren(v0: number, kurs = 0, quer = 0) {
  const w = ebene(), k = neuerKoerper(0, 0, 0); Object.assign(k, { fz: 1, platz: 0, kurs: 0, form: 0 }); w.autoFest(1, 0, 0, 0, 0, HL * 2, HB * 2, 1.45); w.autoFest(2, quer, 20, 0, kurs, HL * 2, HB * 2, 1.45);
  let v = v0, staerkster = 0, gestoppt = v0; const stoesse = [];
  for (let i = 0; i < 180; i++) {
    const x = k.x, y = k.y; k.x += Math.sin(k.kurs ?? 0) * v * DT; k.y += Math.cos(k.kurs ?? 0) * v * DT; [v] = rammen(k, v, 0, x, y, HL, HB, 1.45, w, flach); if (k.stoesse?.length) { gestoppt = Math.min(gestoppt, v); stoesse.push(...k.stoesse); k.stoesse = undefined; }
    for (const s of w.autoStoss.values()) staerkster = Math.max(staerkster, Math.hypot(s.vx, s.vy));
    stoesse.push(...autosRollen(w, flach, DT, (id) => id === 1)); if (stoesse.length) v *= 0.9;
  }
  return { k, er: w.autoVon(2) as AutoKasten, staerkster, gestoppt, stoesse, w };
}

test('Auffahren stößt den anderen Wagen weg, der eigene verliert Schwung', () => {
  const a = auffahren(18);
  assert.ok(a.staerkster > 6 && a.staerkster <= 22, `er wird ${a.staerkster.toFixed(1)} m/s schnell`);
  assert.ok(a.gestoppt < 14 && a.gestoppt > 0, `ich fahre mit ${a.gestoppt.toFixed(1)} m/s weiter`);
  assert.ok(a.er.y > 26, `er rollt bis ${a.er.y.toFixed(1)} m`);
  assert.equal(a.w.autoStoss.size, 0, 'am Ende steht alles');
  assert.ok(a.stoesse.some((s) => s.id === 1 && s.gegen === 2) && a.stoesse.some((s) => s.id === 2 && s.gegen === 1), 'beide bekommen einen Schlag ab');
});

test('schneller aufgefahren heißt weiter weggestoßen', () => {
  assert.ok(auffahren(30).er.y > auffahren(12).er.y + 8);
});

test('Treffer an der Ecke dreht den Wagen', () => {
  const kurs = (e: AutoKasten) => Math.atan2(e.nx, e.ny);
  assert.ok(Math.abs(kurs(auffahren(20, 0, 1.2).er)) > 0.08, 'Ecke dreht'); assert.ok(Math.abs(kurs(auffahren(20).er)) < 0.05, 'mittig nicht');
});

test('gleiche Eingaben ergeben dieselbe Lage (Vorhersage im Client)', () => {
  const a = auffahren(23, 0.4, 0.5), b = auffahren(23, 0.4, 0.5);
  assert.deepEqual([a.er.x, a.er.y, a.k.x, a.k.y], [b.er.x, b.er.y, b.k.x, b.k.y]);
});

test('Straßenmöbel reißt erst ab Schritttempo ab', () => {
  for (const [v, faellt] of [[1.5, false], [10, true]] as const) {
    const w = ebene(), k = neuerKoerper(0, 0, 0); Object.assign(k, { fz: 1, platz: 0, kurs: 0, form: 0 });
    w.gegenstaende = [{ x: 0, y: 6, z: 0, kurs: 0, hl: 0.12, hb: 0.12, h: 4, masse: 90, sorte: 0 }]; w.gegenstandFest(GEGENSTAND, 0);
    let t = v as number; for (let i = 0; i < 120; i++) { const y = k.y; k.y += t * DT; [t] = rammen(k, t, 0, 0, y, HL, HB, 1.45, w, flach); }
    assert.equal(!w.autoVon(GEGENSTAND), faellt, `${v} m/s`); if (faellt) assert.ok(t < v && t > v * 0.6, `fährt mit ${t.toFixed(1)} weiter`); else assert.ok(k.y < 6 - HL, 'bleibt davor stehen');
  }
});

test('Dellen sitzen da, wo es knallt, und wachsen nicht über die Grenze', () => {
  const f = { x: 0, y: 0, kurs: 0 };
  assert.deepEqual([[0, 3], [3, 0], [0, -3], [-3, 0]].map(([x, y]) => zoneVon(f, HL, HB, x, y)), [0, 2, 4, 6]);
  assert.equal(eindellen(0, 2, 1), 0, 'ein Rempler hinterlässt nichts');
  let d = eindellen(0, 2, 9); assert.ok(delleVon(d, 2) >= 3 && delleVon(d, 6) === 0 && delleVon(d, 1) > 0 && delleVon(d, 3) > 0);
  for (let i = 0; i < 40; i++) d = eindellen(d, i % 8, 30);
  for (let z = 0; z < 8; z++) assert.equal(delleVon(d, z), 7); assert.ok(d === 8 ** 8 - 1 && Number.isSafeInteger(d));
});

test('Schaden und Motorkraft', () => {
  assert.equal(prallSchaden(3), 0); assert.ok(prallSchaden(20) > prallSchaden(10) && prallSchaden(200) <= 95);
  assert.equal(motorKraft(1), 1); assert.ok(motorKraft(0.1) < 0.7 && motorKraft(0) >= 0.5, 'ein kaputter Wagen fährt noch');
});
