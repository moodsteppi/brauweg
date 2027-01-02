// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { abstandJeRing, FARBWELLE_HOECHSTENS_MS, farbwelle, zurueckgefaerbt } from './farbwelle';
import type { FillerSicht } from './sicht';

/*
 * Brett 4 × 3, Sitz 0 startet unten links (Platz 8), Sitz 1 oben rechts (3).
 *
 *   0 1 2 3
 *   4 5 6 7
 *   8 9 10 11
 */
function sicht(zug: number, feld: number[], besitzer: (number | null)[]): FillerSicht {
  return { spalten: 4, zeilen: 3, zug, feld, besitzer } as unknown as FillerSicht;
}

describe('Farbwechsel als Welle', () => {
  const vorher = sicht(
    3,
    [5, 5, 3, 1, 4, 4, 3, 1, 2, 2, 2, 6],
    [null, null, null, 1, null, null, null, 1, 0, 0, 0, null],
  );

  it('läuft vom Startfeld über das alte Gebiet, Neues färbt sich mit dem letzten Ring', () => {
    // Sitz 0 wählt 4: Gebiet 8, 9, 10 wird 4, und 4, 5 kommen dazu.
    const nachher = sicht(
      4,
      [5, 5, 3, 1, 4, 4, 3, 1, 4, 4, 4, 6],
      [null, null, null, 1, 0, 0, null, 1, 0, 0, 0, null],
    );
    const w = farbwelle(vorher, nachher);
    expect(Object.fromEntries(w.ring)).toEqual({ 8: 0, 9: 1, 10: 2, 4: 2, 5: 2 });
    expect(w.ringe).toBe(3);
  });

  it('jeder Sitz von seiner eigenen Ecke', () => {
    const nachher = sicht(
      4,
      [5, 5, 3, 3, 4, 4, 3, 3, 2, 2, 2, 6],
      [null, null, null, 1, null, null, null, 1, 0, 0, 0, null],
    );
    const w = farbwelle(vorher, nachher);
    expect(Object.fromEntries(w.ring)).toEqual({ 3: 0, 7: 1 });
  });

  it('ohne Farbwechsel keine Welle', () => {
    expect(farbwelle(vorher, sicht(4, [...vorher.feld] as number[], [...vorher.besitzer])).ringe).toBe(0);
  });

  it('spult Ring für Ring zurück und endet beim Stand des Servers', () => {
    const nachher = sicht(
      4,
      [5, 5, 3, 1, 4, 4, 3, 1, 4, 4, 4, 6],
      [null, null, null, 1, 0, 0, null, 1, 0, 0, 0, null],
    );
    const w = farbwelle(vorher, nachher);
    const eins = zurueckgefaerbt(nachher, vorher, w, 1);
    expect(eins.feld.slice(8, 11)).toEqual([4, 2, 2]);
    expect(eins.besitzer[4]).toBeNull();
    expect(zurueckgefaerbt(nachher, vorher, w, 3)).toBe(nachher);
  });

  it('bleibt auch bei großem Gebiet kurz', () => {
    expect(abstandJeRing(40) * 40).toBeLessThanOrEqual(FARBWELLE_HOECHSTENS_MS);
  });
});
