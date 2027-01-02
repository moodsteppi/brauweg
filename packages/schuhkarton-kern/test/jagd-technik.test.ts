/** Die Kabel im Terrarienraum: Sie stecken in nichts und liegen so, wie man darüber läuft. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BECKEN, WASSERHAUT } from '../src/jagd/aquarium.js';
import { FEST, STATIONEN, unterkante } from '../src/jagd/arena.js';
import { KABEL, KLETTERKABEL, KLETTERSTELLE, KONSOLE } from '../src/jagd/technik.js';
import { PLANETENSTUFE } from '../src/jagd/terrarienraum.js';
import type { Punkt, Punkt3 } from '../src/jagd/typen.js';

const ALLE = [...KABEL, KLETTERKABEL], HINDERLICH = FEST.filter((f) => !/planetenfuss|konsole/.test(`${(f as { art?: string }).art}`) && !f.id.startsWith('aquarium-kabel'));
const schritte = (punkte: readonly Punkt3[]): Punkt3[] => punkte.slice(1).flatMap((b, i) => { const a = punkte[i]!; return Array.from({ length: 41 }, (_, n) => ({ x: a.x + ((b.x - a.x) * n) / 40, y: a.y + ((b.y - a.y) * n) / 40, z: a.z + ((b.z - a.z) * n) / 40 })); });

test('Jedes Kabel fängt an der Konsole an und steckt in keinem Möbel und keiner Wand', () => {
  assert.ok(KABEL.length >= 8 && KABEL.length <= 12 && new Set(ALLE.map((k) => k.id)).size === ALLE.length);
  for (const { id, radius, punkte } of ALLE) {
    assert.ok(Math.abs(Math.max(Math.abs(punkte[0]!.x - KONSOLE.x), Math.abs(punkte[0]!.z - KONSOLE.z)) - KONSOLE.halb) < 1e-9 && punkte[0]!.y < KONSOLE.hoehe, id);
    const r = radius - 0.011;
    for (const p of schritte(punkte)) for (const f of HINDERLICH) {
      if (p.y - r >= f.y || p.y + r <= unterkante(f)) continue;
      const steckt = f.rund ? Math.hypot(p.x - f.x, p.z - f.z) < f.b / 2 + r : Math.abs(p.x - f.x) < f.b / 2 + r && Math.abs(p.z - f.z) < f.t / 2 + r;
      assert.ok(!steckt, `${id} steckt bei ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)} in ${f.id}`);
    }
  }
});

test('Am Boden kreuzen sich keine zwei, und die Stufe zum Planeten bleibt frei', () => {
  const boden = ALLE.map(({ id, radius, punkte }) => ({ id, radius, weg: schritte(punkte.filter((p) => p.y === radius)) }));
  for (const [i, a] of boden.entries()) {
    for (const b of boden.slice(i + 1)) for (const p of a.weg) for (const q of b.weg) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > a.radius + b.radius - 0.011, `${a.id} und ${b.id} bei ${p.x.toFixed(2)} ${p.z.toFixed(2)}`);
    for (const p of a.weg) assert.ok(Math.abs(p.x - PLANETENSTUFE.x) > PLANETENSTUFE.b / 2 || Math.abs(p.z - PLANETENSTUFE.z) > PLANETENSTUFE.t / 2, a.id);
  }
});

test('Das Kletterkabel lässt beide Wasserhäute und den Platz der Hand mit dem Algenwerfer frei', () => {
  const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
  for (const h of Object.values(WASSERHAUT)) assert.ok(KLETTERSTELLE.x < h.x0 - 1 || KLETTERSTELLE.x > h.x1 + 1);
  assert.ok(Math.abs(KLETTERSTELLE.z - BECKEN.z0) < 0.3 && weit(KLETTERSTELLE, STATIONEN.algen) > 1.5);
});
