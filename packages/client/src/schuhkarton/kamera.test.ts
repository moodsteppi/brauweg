// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { alienKamera, gierAufTisch, menschKamera, stickZuWelt, verstelltBlick } from './kamera';

describe('stickZuWelt', () => {
  it('nach vorn heißt zum Alien, rechts ist rechts im Bild', () => {
    const vor = stickZuWelt(0, 1, 0), rechts = stickZuWelt(1, 0, 0);
    expect(vor.x).toBeCloseTo(0); expect(vor.z).toBeCloseTo(1);
    expect(rechts.x).toBeCloseTo(-1); expect(rechts.z).toBeCloseTo(0);
  });
  it('bleibt bei jeder Kameradrehung rechtwinklig und höchstens 1 lang', () => {
    for (const gier of [0.3, 1.7, -2.4]) {
      const v = stickZuWelt(0, 1, gier), r = stickZuWelt(1, 0, gier);
      expect(v.x * r.x + v.z * r.z).toBeCloseTo(0);
      expect(v.x).toBeCloseTo(Math.sin(gier));
      const schraeg = stickZuWelt(1, 1, gier);
      expect(Math.hypot(schraeg.x, schraeg.z)).toBeCloseTo(1);
    }
  });
});

describe('Kameras', () => {
  it('die Nahebene schneidet die Rückwand weg, aber nie die eigene Figur', () => {
    for (const z of [0.3, 1, 2.5, 4.7]) {
      const k = menschKamera({ x: 3, y: 0, z, ort: 'haus' }, 1, 0);
      // Das Fensterbrett ragt 0,06 ins Zimmer und darf nicht als loser Streifen vor den Figuren stehen bleiben.
      expect(k.ort.z + k.nah).toBeGreaterThan(k.ort.z < 0 ? 0.07 : -1);
      expect(k.ort.z + k.nah).toBeLessThan(z - 0.2);
    }
  });
  it('auf dem Tisch schaut sie vom Haus weg', () => {
    expect(Math.cos(gierAufTisch({ x: 9, z: 12 }, 3))).toBeCloseTo(1);
    expect(gierAufTisch({ x: 25, z: 2.5 }, 3)).toBeCloseTo(Math.PI / 2);
  });
  it('das Alien sieht jede Hausecke bis zur Wandoberkante, bei jeder Zimmerzahl, Drehung und Bildform', () => {
    for (const zimmer of [1, 2, 3] as const) for (const seiten of [844 / 390, 667 / 375, 16 / 9]) for (let d = -3; d <= 3; d += 0.5) {
      const k = alienKamera(zimmer, d, seiten);
      const halb = Math.tan((k.oeffnung * Math.PI) / 360);
      const blick = { x: Math.sin(k.gier) * Math.cos(k.neigung), y: Math.sin(k.neigung), z: Math.cos(k.gier) * Math.cos(k.neigung) };
      const rechts = { x: -Math.cos(k.gier), z: Math.sin(k.gier) };
      for (const x of [0, zimmer * 6]) for (const z of [0, 5]) for (const y of [0.2, 3.2]) {
        const v = { x: x - k.ort.x, y: y - k.ort.y, z: z - k.ort.z };
        const tiefe = v.x * blick.x + v.y * blick.y + v.z * blick.z;
        const quer = v.x * rechts.x + v.z * rechts.z;
        const hoch2 = v.x ** 2 + v.y ** 2 + v.z ** 2 - tiefe ** 2 - quer ** 2;
        expect(tiefe).toBeGreaterThan(k.nah);
        expect(Math.abs(quer) / tiefe).toBeLessThan(halb * seiten);
        expect(Math.sqrt(Math.max(0, hoch2)) / tiefe).toBeLessThan(halb);
      }
    }
  });
});

describe('verstelltBlick', () => {
  const schrank = { art: 'schrank', x: 4.9, z: 0.4, y: 0, viertel: 0 } as const;
  it('meldet den Schrank im Rücken der Figur, nicht daneben, davor oder weit dahinter', () => {
    expect(verstelltBlick({ x: 4.9, z: 1 }, schrank)).toBe(true);
    expect(verstelltBlick({ x: 5.7, z: 1 }, schrank)).toBe(true);
    expect(verstelltBlick({ x: 3.5, z: 1 }, schrank)).toBe(false);
    expect(verstelltBlick({ x: 4.9, z: 2.2 }, schrank)).toBe(false);
    expect(verstelltBlick({ x: 4.9, z: 2 }, { ...schrank, z: 3 })).toBe(false);
  });
  it('lässt niedrige Möbel stehen, einen Turm daraus nicht', () => {
    expect(verstelltBlick({ x: 4.9, z: 1 }, { ...schrank, art: 'tisch' })).toBe(false);
    expect(verstelltBlick({ x: 4.9, z: 1 }, { ...schrank, art: 'hocker', y: 0.75 })).toBe(true);
  });
});
