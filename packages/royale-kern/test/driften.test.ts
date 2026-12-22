// Driften (raid-kern/fahrzeuge.ts, fahren): Handbremse bricht das Heck aus, Loslassen fängt ihn ein. Liegt hier wie rammen.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grundrisse } from '@brauweg/raid-kern/kollision';
import { neuerKoerper, type Absicht, type Koerper } from '@brauweg/raid-kern/bewegung';
import { DRIFT, fahren, FZ } from '@brauweg/raid-kern/fahrzeuge';

const DT = 1 / 30, flach = () => 0;
function ebene(): Grundrisse {
  const w = Object.create(Grundrisse.prototype) as Grundrisse;
  return Object.assign(w, { autoKasten: new Map(), autoRaster: new Map(), autoStoss: new Map(), autoMassen: new Map(), autoFelge: new Set(), beruehrt: new Set(), gegenstaende: [], schieben: (p: { x: number; y: number }, dx: number, dy: number) => { p.x += dx; p.y += dy; } });
}
const wagen = (v: number): Koerper => Object.assign(neuerKoerper(0, 0, 0), { fz: 1, platz: 0, kurs: 0, form: 0, vy: v, schub: { v: 0.2, an: false, k: 0 } });
const tempo = (k: Koerper) => Math.hypot(k.vx, k.vy);
/** wie weit der Bug weiter rechts zeigt als die Fahrt */
const winkel = (k: Koerper) => { const w = (k.kurs ?? 0) - Math.atan2(k.vx, k.vy); return Math.atan2(Math.sin(w), Math.cos(w)); };
const fahr = (k: Koerper, sek: number, a: Partial<Absicht>, je?: (k: Koerper) => void) => { const w = ebene(); for (let i = 0; i < sek / DT; i++) { fahren(k, { vor: 1, seit: 0, rennen: false, springen: false, blick: 0, ...a }, DT, w, flach); je?.(k); } return k; };

test('ohne Handbremse fährt der Wagen, wohin der Bug zeigt', () => {
  fahr(wagen(16), 2, { seit: 1 }, (k) => assert.ok(Math.abs(winkel(k)) < 1e-6));
});

test('Handbremse und Lenken: der Wagen rutscht quer, dreht enger und behält Schwung', () => {
  let groesster = 0; const k = fahr(wagen(18), 1.5, { seit: 1, springen: true }, (q) => { groesster = Math.max(groesster, winkel(q)); }), normal = fahr(wagen(18), 1.5, { seit: 1 });
  assert.ok(groesster > 0.35 && groesster <= DRIFT.WINKEL, `Driftwinkel ${(groesster * 57.3).toFixed(0)}°`);
  assert.ok(winkel(k) > 0.25, 'er bleibt quer, solange die Taste gehalten wird');
  assert.ok((k.kurs ?? 0) < -0.5 || (k.kurs ?? 0) > (normal.kurs ?? 0), 'dreht enger als ohne');
  assert.ok(tempo(k) > 9 && tempo(k) <= FZ.VMAX, `noch ${tempo(k).toFixed(1)} m/s`);
});

test('links und rechts sind spiegelgleich', () => {
  const r = fahr(wagen(17), 1.2, { seit: 1, springen: true }), l = fahr(wagen(17), 1.2, { seit: -1, springen: true });
  assert.ok(Math.abs(r.x + l.x) < 1e-9 && Math.abs(r.y - l.y) < 1e-9 && Math.abs(winkel(r) + winkel(l)) < 1e-9);
});

test('Loslassen fängt den Wagen in unter einer Sekunde ein', () => {
  const k = fahr(wagen(18), 1.2, { seit: 1, springen: true }), v = tempo(k); fahr(k, 0.8, {});
  assert.ok(Math.abs(winkel(k)) < 1e-6, `noch ${(winkel(k) * 57.3).toFixed(1)}° quer`); assert.ok(tempo(k) > v * 0.8, 'ohne den Schwung zu verlieren');
});

test('Gegenlenken nimmt den Winkel zurück', () => {
  const a = fahr(wagen(18), 0.8, { seit: 1, springen: true }), w = winkel(a); fahr(a, 0.2, { seit: -1, springen: true }); assert.ok(winkel(a) < w - 0.2);
});

test('nie schneller durch Driften, Boost füllt sich', () => {
  const k = wagen(20); k.schub!.v = 0.1; let v = tempo(k); fahr(k, 2, { vor: 0, seit: 1, springen: true }, (q) => { assert.ok(tempo(q) <= v + 1e-9); v = tempo(q); });
  const b = wagen(20); b.schub!.v = 0.1; fahr(b, 1.5, { seit: 1, springen: true }); const n = wagen(20); n.schub!.v = 0.1; fahr(n, 1.5, { seit: 1 });
  assert.ok(b.schub!.v > n.schub!.v + 0.15, `${b.schub!.v.toFixed(2)} gegen ${n.schub!.v.toFixed(2)}`);
});

test('im Stand und rückwärts passiert nichts Besonderes', () => {
  const k = fahr(wagen(0), 1, { vor: -1, seit: 1, springen: true }); assert.ok(Math.abs(Math.abs(winkel(k)) - Math.PI) < 1e-6);
});
