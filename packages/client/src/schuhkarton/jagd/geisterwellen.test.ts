import { describe, expect, it } from 'vitest';

import { MAUER, MAUSELOECHER, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUSSENWAND, INNEN } from '@brauweg/schuhkarton-kern/jagd/grund';

import { GEISTERRINGE, geisterwellen, wandBei } from './geisterwellen';

const tuer = TUEREN.find((t) => t.achse === 'x')!, loch = MAUSELOECHER.find((t) => t.achse === 'x')!, NEBEN = tuer.von - 3;

describe('Wellen an der Wand', () => {
  it('laufen auf beiden Seiten der Mauer auseinander und schauen jede in ihr Zimmer', () => {
    const r = geisterwellen({ x: MAUER.x + 0.4, y: 3, z: NEBEN }, 1, 2.6, 1, 0.2);
    expect(r).toHaveLength(GEISTERRINGE / 2);
    for (const e of r) {
      expect(Math.abs(e.x - MAUER.x)).toBeGreaterThan(MAUER.dicke / 2);
      expect(Math.sign(e.x - MAUER.x)).toBe(e.wand!.x);
      expect([e.y, e.z]).toEqual([3, NEBEN]);
      expect(e.radius).toBeLessThanOrEqual(2.6);
    }
    expect(new Set(r.map((e) => e.wand!.x))).toEqual(new Set([1, -1]));
    // Nach außen hin verblassen sie.
    const seite = r.filter((e) => e.wand!.x === 1).sort((a, b) => a.radius - b.radius);
    expect(seite[0]!.deckung).toBeGreaterThan(seite.at(-1)!.deckung);
  });
  it('gibt es nur, wo wirklich eine Wand ist und solange es ein Geist ist', () => {
    expect(wandBei({ x: MAUER.x, z: (tuer.von + tuer.bis) / 2 }, 1)).toBeNull();
    expect(wandBei({ x: MAUER.x - 6, z: NEBEN }, 1)).toBeNull();
    expect(wandBei({ x: MAUER.x, z: (loch.von + loch.bis) / 2 }, 1)).not.toBeNull();
    expect(wandBei({ x: INNEN.x0 - AUSSENWAND / 2, z: 35 }, 1)!.halb).toBeCloseTo(AUSSENWAND / 2);
    expect(geisterwellen({ x: MAUER.x, y: 3, z: NEBEN }, 1, 2.6, 0, 0.2)).toEqual([]);
  });
});
