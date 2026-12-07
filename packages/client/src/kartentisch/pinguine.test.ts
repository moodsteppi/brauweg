import { describe, expect, it } from 'vitest';

import { TISCH_RASTER, TISCH_SPALTEN, figurenAmTisch, tischRaster } from './pinguine';

describe('figurenAmTisch', () => {
  it('setzt Menschen in ihren Skin und Unbekanntes auf den Start-Pinguin', () => {
    const f = figurenAmTisch([
      { seat: 0, isBot: false, skin: 'skin-lebkuchen' },
      { seat: 1, isBot: false, skin: null },
      { seat: 2, isBot: false, skin: 'skin-gibtsnicht' },
      { seat: 3, isBot: false },
    ]);
    expect([...f.entries()]).toEqual([
      [0, 'lebkuchen'],
      [1, 'basis'],
      [2, 'basis'],
      [3, 'basis'],
    ]);
  });

  it('gibt Bots Figuren, die am Tisch noch niemand traegt, und nie den Start-Pinguin', () => {
    const f = figurenAmTisch([
      { seat: 0, isBot: false, skin: 'skin-lebkuchen' },
      { seat: 1, isBot: true },
      { seat: 2, isBot: true },
      { seat: 3, isBot: true },
    ]);
    const bots = [f.get(1), f.get(2), f.get(3)];
    expect(bots).not.toContain('lebkuchen');
    expect(bots).not.toContain('basis');
    expect(new Set(bots).size).toBe(3);
  });

  it('haengt nur an der Sitznummer — jedes Geraet sieht dieselben Bots', () => {
    const a = figurenAmTisch([
      { seat: 2, isBot: true },
      { seat: 0, isBot: false, skin: 'skin-mia' },
      { seat: 1, isBot: true },
    ]);
    const b = figurenAmTisch([
      { seat: 0, isBot: false, skin: 'skin-mia' },
      { seat: 1, isBot: true },
      { seat: 2, isBot: true },
    ]);
    expect(a.get(1)).toBe(b.get(1));
    expect(a.get(2)).toBe(b.get(2));
  });
});

describe('Tischraster', () => {
  it('passt zum Blatt aus tischpinguine.mjs (9,6 Zellen breit, eine Zeile je Haltung)', () => {
    expect(TISCH_SPALTEN).toBe(9.6);
    expect(TISCH_RASTER.map((r) => r.zeile)).toEqual([0, 1, 2, 3, 4]);
    expect(tischRaster('jubeln').weite).toBe(1.2);
  });
});
