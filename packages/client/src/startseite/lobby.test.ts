import { describe, expect, it } from 'vitest';

import { BLATT_SPALTEN, BLATT_ZEILEN, GRUPPE_MAX, MODI, RASTER, passtZu, plaetzeFuer } from './lobby';

describe('Bühne der Gruppe', () => {
  it('stellt jede Gruppengröße bis zum Maximum vollständig und im Bild auf', () => {
    for (let n = 1; n <= GRUPPE_MAX; n += 1) {
      const p = plaetzeFuer(n);
      expect(p).toHaveLength(n);
      for (const platz of p) {
        expect(platz.x).toBeGreaterThan(0.05);
        expect(platz.x).toBeLessThan(0.95);
        expect(platz.fuss).toBeLessThanOrEqual(1);
        // Seit 01.12.2026 kleiner (BUEHNEN_MASS 0,6), aber nie winzig.
        expect(platz.hoehe).toBeGreaterThan(0.14);
      }
    }
  });

  it('macht die Figuren mit wachsender Gruppe kleiner (Robin: „immer kleiner und immer mehr Platz“)', () => {
    const groesste = (n: number): number => Math.max(...plaetzeFuer(n).map((p) => p.hoehe));
    expect(groesste(1)).toBeGreaterThan(groesste(3));
    expect(groesste(3)).toBeGreaterThanOrEqual(groesste(4));
    expect(groesste(4)).toBeGreaterThan(groesste(8));
  });

  it('stellt ab fünf in zwei Reihen auf, die hintere kleiner', () => {
    const p = plaetzeFuer(6);
    const hinten = p.filter((x) => x.hinten);
    const vorn = p.filter((x) => !x.hinten);
    expect(hinten.length).toBeGreaterThan(0);
    expect(vorn.length).toBeGreaterThan(0);
    expect(Math.max(...hinten.map((x) => x.hoehe))).toBeLessThan(Math.min(...vorn.map((x) => x.hoehe)));
  });
});

describe('Modus und Gruppengröße', () => {
  const skat = MODI.find((m) => m.spiel === 'skat')!;
  const doko = MODI.find((m) => m.spiel === 'doppelkopf')!;

  it('sagt, wenn ein Spiel für die Gruppe zu klein ist', () => {
    expect(passtZu(skat, 4).art).toBe('zuviel');
  });

  it('füllt fehlende Plätze mit Bots', () => {
    expect(passtZu(doko, 3)).toEqual({ art: 'bots', text: '1 Bot füllt auf' });
    expect(passtZu(doko, 2).text).toBe('2 Bots füllen auf');
  });

  it('passt genau', () => {
    expect(passtZu(skat, 3).art).toBe('passt');
  });
});

describe('Raster der Lobby-Blätter', () => {
  it('stimmt mit LOBBY_BEWEGUNGEN im Renderer überein (Abschrift)', () => {
    expect(RASTER.map((r) => `${r.name}:${r.bilder}:${r.weite}`)).toEqual([
      'stand:6:1',
      'winken:8:1',
      'tanzen:10:1.2',
      'jubeln:8:1.2',
      'lachen:8:1',
      'verbeugen:8:1',
      'daumen:6:1',
      'schneeball:8:1.2',
    ]);
    // Bei Kante 384: 4608 × 3072 px — so groß sind die Blätter unter public/start/gruppe/figuren.
    expect(BLATT_SPALTEN).toBe(12);
    expect(BLATT_ZEILEN).toBe(8);
  });
});
