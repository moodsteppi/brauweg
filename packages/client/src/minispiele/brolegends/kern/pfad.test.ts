import { describe, expect, it } from 'vitest';

import { BRUNNEN, BUESCHE, HINDERNISSE, LAGER, TUERME, buschBei, laneX } from './karte';
import { freieBahn, freierPunkt, naechsterSchritt, wegLaenge } from './pfad';

describe('BroLegends: Dschungel und Wegsuche', () => {
  it('die Karte ist punktgespiegelt: Kein Team hat den kürzeren Weg', () => {
    for (const h of HINDERNISSE) expect(HINDERNISSE.some((o) => o.x === -h.x && o.z === -h.z && o.r === h.r)).toBe(true);
    for (const b of BUESCHE) expect(BUESCHE.some((o) => o.x === -b.x && o.z === -b.z)).toBe(true);
  });

  it('jedes Lager ist von beiden Brunnen und beiden Lanes aus zu erreichen', () => {
    const starts = [...BRUNNEN.map((b) => ({ x: b.x, z: b.z + (b.z < 0 ? 4 : -4) })), { x: laneX(0, 0), z: 0 }, { x: laneX(1, 0), z: 0 }];
    for (const l of LAGER) for (const s of starts) expect(wegLaenge(s.x, s.z, l.x, l.z + (l.typ === 'drache' ? 4 : 2.5))).toBeLessThan(140);
  });

  it('kein Lager und kein Busch steckt in einem Felsen', () => {
    for (const l of LAGER) for (const h of HINDERNISSE) expect(Math.hypot(l.x - h.x, l.z - h.z)).toBeGreaterThan(h.r + 2);
    for (const b of BUESCHE) for (const h of HINDERNISSE) expect(Math.hypot(b.x - h.x, b.z - h.z)).toBeGreaterThan(h.r + 0.8);
    expect(buschBei(BUESCHE[0]!.x, BUESCHE[0]!.z)).toBe(0);
    expect(buschBei(laneX(0, 0), 0)).toBe(-1);
  });

  it('wer den Schritten folgt, kommt von der Lane durch die Gassen zum Yeti', () => {
    const yeti = LAGER[0]!;
    let z = -20;
    let x = laneX(1, z);
    expect(freieBahn(x, z, yeti.x, yeti.z)).toBe(false);
    let weg = 0;
    for (let i = 0; i < 400 && Math.hypot(x - yeti.x, z - yeti.z) > 3; i += 1) {
      const p = naechsterSchritt(x, z, yeti.x, yeti.z);
      const d = Math.hypot(p.x - x, p.z - z) || 1;
      x += ((p.x - x) / d) * 0.5;
      z += ((p.z - z) / d) * 0.5;
      weg += 0.5;
      for (const h of HINDERNISSE) expect(Math.hypot(x - h.x, z - h.z)).toBeGreaterThan(h.r + 0.5);
    }
    expect(Math.hypot(x - yeti.x, z - yeti.z)).toBeLessThanOrEqual(3);
    expect(weg).toBeLessThan(90);
  });

  it('der Mausklick hinter einen Turm führt um den Turm herum statt dagegen', () => {
    const t = TUERME[0]!;
    // Genau davor und genau dahinter: Die gerade Strecke geht mitten durch den Turm.
    let x = t.x;
    let z = t.z - 5;
    const zx = t.x;
    const zz = t.z + 5;
    expect(freieBahn(x, z, zx, zz)).toBe(true);
    expect(freieBahn(x, z, zx, zz, 0.85, true)).toBe(false);
    for (let i = 0; i < 200 && Math.hypot(x - zx, z - zz) > 0.4; i += 1) {
      const p = naechsterSchritt(x, z, zx, zz, true);
      const d = Math.hypot(p.x - x, p.z - z) || 1;
      const s = Math.min(0.2, d);
      x += ((p.x - x) / d) * s;
      z += ((p.z - z) / d) * s;
      expect(Math.hypot(x - t.x, z - t.z)).toBeGreaterThan(1.6 + 0.5);
    }
    expect(Math.hypot(x - zx, z - zz)).toBeLessThanOrEqual(0.4);
  });

  it('ein Klick in einen Felsen oder Turm landet auf der nächsten freien Stelle, ein freier Klick bleibt, wo er ist', () => {
    const t = TUERME[0]!;
    const p = freierPunkt(t.x, t.z);
    expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeGreaterThan(1.6);
    expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeLessThan(4.5);
    const h = HINDERNISSE[0]!;
    const q = freierPunkt(h.x, h.z);
    expect(Math.hypot(q.x - h.x, q.z - h.z)).toBeGreaterThan(h.r);
    const frei = laneX(1, 0.27) + 0.13;
    expect(freierPunkt(frei, 0.27)).toEqual({ x: frei, z: 0.27 });
  });
});
