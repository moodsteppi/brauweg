import { describe, expect, it } from 'vitest';

import { BREITE, baue, darfBauen, erzeugeInsel, index, legeStrasse, reisseAb, startdorf, strassenweg, wegDurchNetz } from './karte';

describe('Brosiedler-Insel', () => {
  it('ist aus derselben Saat immer dieselbe Insel', () => {
    const a = erzeugeInsel(7);
    const b = erzeugeInsel(7);
    expect(a.boden).toEqual(b.boden);
    expect(a.baum).toEqual(b.baum);
    expect(erzeugeInsel(8).boden).not.toEqual(a.boden);
  });

  it('hat Wasser am Rand und freies Bauland in der Mitte', () => {
    const k = erzeugeInsel(7);
    expect(k.boden[index(0, 0)]).toBe('wasser');
    expect(k.boden[index(BREITE - 1, 5)]).toBe('wasser');
    const m = BREITE / 2;
    expect(darfBauen(k, 'kontor', m - 1, m - 1)).toBe(true);
  });

  it('legt Straßen ohne Diagonale und ohne Lücke', () => {
    const weg = strassenweg([2, 3], [6, 1]);
    expect(weg[0]).toEqual([2, 3]);
    expect(weg.at(-1)).toEqual([6, 1]);
    for (let i = 1; i < weg.length; i++) {
      const d = Math.abs(weg[i][0] - weg[i - 1][0]) + Math.abs(weg[i][1] - weg[i - 1][1]);
      expect(d).toBe(1);
    }
  });

  it('baut nicht doppelt, nicht auf Straße und nicht ins Wasser', () => {
    const k = erzeugeInsel(7);
    const m = BREITE / 2;
    expect(baue(k, 'huette', m, m)).not.toBeNull();
    expect(baue(k, 'huette', m, m)).toBeNull();
    legeStrasse(k, [[m + 1, m]]);
    expect(darfBauen(k, 'huette', m + 1, m)).toBe(false);
    expect(darfBauen(k, 'huette', 0, 0)).toBe(false);
  });

  it('räumt beim Abriss erst das Gebäude, dann die Straße', () => {
    const k = erzeugeInsel(7);
    const m = BREITE / 2;
    baue(k, 'muehle', m, m);
    expect(reisseAb(k, m + 1, m + 1)).toBe(true);
    expect(k.gebaeude).toHaveLength(0);
    expect(darfBauen(k, 'muehle', m, m)).toBe(true);
    legeStrasse(k, [[m, m]]);
    expect(reisseAb(k, m, m)).toBe(true);
    expect(k.strasse[index(m, m)]).toBe(false);
  });

  it('findet Wege durchs Startdorf', () => {
    const k = erzeugeInsel(7);
    startdorf(k);
    const m = BREITE / 2;
    const weg = wegDurchNetz(k, index(m - 6, m), index(m, m + 5));
    expect(weg).not.toBeNull();
    expect(weg!.every((i) => k.strasse[i])).toBe(true);
  });
});
