import { describe, expect, it } from 'vitest';

import { Feder, Gleiter, GLEITZEIT } from './gleiten';

const DT = 1 / 60;
describe('Gleiter', () => {
  it('folgt seiner Vorgabe genau, solange sie dieselbe bleibt', () => {
    const g = new Gleiter();
    for (let i = 0; i < 30; i++) expect(g.bild({ x: i * 0.2, z: 1 }, 'hand', DT)).toEqual({ x: i * 0.2, z: 1 });
  });
  it('gleitet beim Wechsel in einem Zug hinüber: ohne Ruck, ohne Überschießen, und nach der Gleitzeit ist er genau da', () => {
    const g = new Gleiter();
    let alt = g.bild({ x: 0, z: 0 }, 'schlag', DT).x, v = 0;
    for (let i = 1; i <= 40; i++) {
      // Die neue Vorgabe ist drei Meter weiter und läuft schon.
      const soll = 3 + i * DT * 10, x = g.bild({ x: soll, z: 0 }, 'hand', DT).x, w = (x - alt) / DT;
      expect(x).toBeGreaterThanOrEqual(alt - 1e-9);
      expect(x).toBeLessThanOrEqual(soll + 1e-9);
      expect(Math.abs(w - v), `Bild ${i}`).toBeLessThan(10);
      if (i * DT > GLEITZEIT + 2 * DT) expect(x).toBeCloseTo(soll, 9);
      alt = x; v = w;
    }
  });
  it('kommt von dem Tempo herunter, das er hatte, statt stehen zu bleiben', () => {
    const g = new Gleiter();
    let alt = 0, x = 0;
    for (let i = 0; i < 20; i++) { alt = x; x = g.bild({ x: i * 0.15, z: 0 }, 'hand', DT).x; }
    const weiter = g.bild({ x, z: 0 }, 'schlag', DT).x;
    expect(weiter - x).toBeCloseTo(x - alt, 6);
    for (let i = 0; i < 30; i++) alt = g.bild({ x, z: 0 }, 'schlag', DT).x;
    expect(alt).toBeCloseTo(x, 9);
  });
});

describe('Feder', () => {
  it('kommt ohne Überschwingen an, bei vielen Bildern wie bei wenigen', () => {
    for (const dt of [1 / 120, 1 / 60, 1 / 10]) {
      const f = new Feder();
      f.bild(0, dt, 20);
      let alt = 0;
      for (let t = 0; t < 1; t += dt) { const w = f.bild(1, dt, 20); expect(w).toBeGreaterThanOrEqual(alt - 1e-9); expect(w).toBeLessThanOrEqual(1 + 1e-9); alt = w; }
      expect(alt).toBeCloseTo(1, 3);
    }
  });
});
