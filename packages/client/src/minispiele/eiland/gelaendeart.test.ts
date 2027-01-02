// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  BERG,
  GRAS,
  LINKS,
  OBEN,
  RECHTS,
  UNTEN,
  WASSER,
  dreheRichtungen,
  gelaendeArt,
  streuung,
  uferMaske,
} from './gelaendeart';

describe('Gelände der Eiland-Karte (Zeichnung)', () => {
  it('benennt die Kennungen, und ein Altstand mit null bleibt Wiese', () => {
    expect(gelaendeArt(GRAS)).toBe('gras');
    expect(gelaendeArt(WASSER)).toBe('wasser');
    expect(gelaendeArt(BERG)).toBe('berg');
    expect(gelaendeArt(3)).toBe('fluss');
    expect(gelaendeArt(null)).toBe('gras');
  });

  it('dreht Flussrichtungen um 180 Grad: oben wird unten, rechts wird links', () => {
    expect(dreheRichtungen(OBEN)).toBe(UNTEN);
    expect(dreheRichtungen(RECHTS)).toBe(LINKS);
    expect(dreheRichtungen(OBEN | RECHTS)).toBe(UNTEN | LINKS);
    expect(dreheRichtungen(OBEN | UNTEN)).toBe(OBEN | UNTEN);
  });

  it('zeichnet Ufer nur zu Land, nicht zu Wasser und nicht am Kartenrand', () => {
    // 3x3: Wasser in der Mitte, oben Berg, rechts Wasser, unten Gras, links Gras.
    const karte = [
      [GRAS, BERG, GRAS],
      [GRAS, WASSER, WASSER],
      [GRAS, GRAS, GRAS],
    ];
    const an = (z: number, s: number): number | undefined => karte[z]?.[s];
    expect(uferMaske(1, 1, an)).toBe(OBEN | UNTEN | LINKS);
    // Am rechten Rand: rechts ist offenes Meer.
    expect(uferMaske(1, 2, an) & RECHTS).toBe(0);
  });

  it('streut fest je Platz und bleibt im Bereich', () => {
    for (let p = 0; p < 100; p++) {
      const w = streuung(p, 3);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThan(3);
      expect(streuung(p, 3)).toBe(w);
    }
    // Nicht alle gleich — sonst wäre es keine Streuung.
    expect(new Set(Array.from({ length: 30 }, (_, p) => streuung(p, 3))).size).toBe(3);
  });
});
