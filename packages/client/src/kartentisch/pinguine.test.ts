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

  it('gibt Bots die Kauf-Skins, die am Tisch noch niemand traegt, und nie den Start-Pinguin', () => {
    const f = figurenAmTisch([
      { seat: 0, isBot: false, skin: 'skin-lebkuchen' },
      { seat: 1, isBot: true },
      { seat: 2, isBot: true },
      { seat: 3, isBot: true },
    ]);
    expect([f.get(1), f.get(2), f.get(3)]).toEqual(['astronaut', 'rennfahrer', 'kuh']);
  });

  it('gibt Bots reihum die Kauf-Skins (seit 07.12.2026 keine alten Figuren mehr)', () => {
    const f = figurenAmTisch([
      { seat: 0, isBot: false, skin: null },
      { seat: 1, isBot: true },
      { seat: 2, isBot: true },
      { seat: 3, isBot: true },
    ]);
    expect([f.get(1), f.get(2), f.get(3)]).toEqual(['lebkuchen', 'astronaut', 'rennfahrer']);
  });

  it('nimmt einen Skin, den kein Mensch am Tisch traegt', () => {
    const f = figurenAmTisch([
      { seat: 0, isBot: false, skin: 'skin-lebkuchen' },
      { seat: 1, isBot: false, skin: 'skin-astronaut' },
      { seat: 2, isBot: true },
    ]);
    expect(f.get(2)).toBe('rennfahrer');
  });

  it('faengt reihum von vorn an, wenn alle Kauf-Skins schon getragen werden', () => {
    const f = figurenAmTisch([
      { seat: 0, isBot: false, skin: 'skin-lebkuchen' },
      { seat: 1, isBot: false, skin: 'skin-astronaut' },
      { seat: 2, isBot: false, skin: 'skin-rennfahrer' },
      { seat: 3, isBot: false, skin: 'skin-kuh' },
      { seat: 4, isBot: false, skin: 'skin-weihnacht' },
      { seat: 5, isBot: true },
    ]);
    expect(f.get(5)).toBe('lebkuchen');
  });

  it('haengt nur an der Sitznummer — jedes Geraet sieht dieselben Bots', () => {
    const a = figurenAmTisch([
      { seat: 2, isBot: true },
      { seat: 0, isBot: false, skin: 'skin-astronaut' },
      { seat: 1, isBot: true },
    ]);
    const b = figurenAmTisch([
      { seat: 0, isBot: false, skin: 'skin-astronaut' },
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
