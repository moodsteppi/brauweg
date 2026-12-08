import { describe, expect, it } from 'vitest';

import { BRUNNEN, BUESCHE, HINDERNISSE, LAGER, LANE_X, buschBei } from './karte';
import { freieBahn, naechsterSchritt, wegLaenge } from './pfad';

describe('BroLegends: Dschungel und Wegsuche', () => {
  it('die Karte ist punktgespiegelt: Kein Team hat den kürzeren Weg', () => {
    for (const h of HINDERNISSE) expect(HINDERNISSE.some((o) => o.x === -h.x && o.z === -h.z && o.r === h.r)).toBe(true);
    for (const b of BUESCHE) expect(BUESCHE.some((o) => o.x === -b.x && o.z === -b.z)).toBe(true);
  });

  it('jedes Lager ist von beiden Brunnen und beiden Lanes aus zu erreichen', () => {
    const starts = [...BRUNNEN.map((b) => ({ x: b.x, z: b.z + (b.z < 0 ? 4 : -4) })), { x: -LANE_X, z: 0 }, { x: LANE_X, z: 0 }];
    for (const l of LAGER) for (const s of starts) expect(wegLaenge(s.x, s.z, l.x, l.z + (l.typ === 'drache' ? 4 : 2.5))).toBeLessThan(140);
  });

  it('kein Lager und kein Busch steckt in einem Felsen', () => {
    for (const l of LAGER) for (const h of HINDERNISSE) expect(Math.hypot(l.x - h.x, l.z - h.z)).toBeGreaterThan(h.r + 2);
    for (const b of BUESCHE) for (const h of HINDERNISSE) expect(Math.hypot(b.x - h.x, b.z - h.z)).toBeGreaterThan(h.r + 0.8);
    expect(buschBei(BUESCHE[0]!.x, BUESCHE[0]!.z)).toBe(0);
    expect(buschBei(-LANE_X, 0)).toBe(-1);
  });

  it('wer den Schritten folgt, kommt von der Lane durch die Gassen zum Yeti', () => {
    const yeti = LAGER[0]!;
    let x = LANE_X;
    let z = -20;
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
});
