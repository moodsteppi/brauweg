/** Probe: ein Tipp aufs Dach trifft das Haus, ein Tipp ins Leere nichts. */
import { describe, expect, it } from 'vitest';

import { gebaeudeNahe } from './auswahl';

const sicht = {
  gebaeude: [
    { id: 1, x: 10, y: 10, groesse: 1 },
    { id: 2, x: 20, y: 20, groesse: 3 },
  ],
} as never;

describe('gebaeudeNahe', () => {
  it('nimmt den direkten Treffer der Bühne', () => {
    expect(gebaeudeNahe(sicht, 0, 0, 7)).toBe(7);
  });
  it('ein Feld hinter dem Haus (Dach getroffen) gilt als das Haus', () => {
    expect(gebaeudeNahe(sicht, 10, 9, null)).toBe(1);
    expect(gebaeudeNahe(sicht, 11, 8, null)).toBe(1);
  });
  it('große Gebäude zählen ab ihrem Rand', () => {
    expect(gebaeudeNahe(sicht, 24, 21, null)).toBe(2);
  });
  it('weit weg ist nichts gemeint', () => {
    expect(gebaeudeNahe(sicht, 15, 15, null)).toBeNull();
  });
});
