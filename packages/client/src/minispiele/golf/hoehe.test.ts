import { describe, expect, it } from 'vitest';

import { bodenhoehe, gefaelle, hatHoehe, hoehenspanne } from './hoehe';
import type { Hoehenteil } from './karte';

const g = (teile: Hoehenteil[] | undefined, x: number, y: number): [number, number] => gefaelle(teile, x, y, [0, 0]);

describe('Bodenhöhe', () => {
  it('ist ohne Höhenteile überall 0', () => {
    expect(bodenhoehe(undefined, 3, 4)).toBe(0);
    expect(bodenhoehe([], 3, 4)).toBe(0);
    expect(g(undefined, 3, 4)).toEqual([0, 0]);
    expect(hatHoehe({})).toBe(false);
    expect(hatHoehe({ hoehen: [] })).toBe(false);
  });

  it('ein Plateau ist innen eben und außen 0', () => {
    const t: Hoehenteil[] = [{ art: 'plateau', x: 2, y: 2, w: 4, h: 3, hoch: 1.5 }];
    expect(bodenhoehe(t, 4, 3)).toBe(1.5);
    expect(bodenhoehe(t, 1.9, 3)).toBe(0);
    expect(g(t, 4, 3)).toEqual([0, 0]);
    expect(hatHoehe({ hoehen: t })).toBe(true);
  });

  it('eine Rampe nach Norden steigt mit kleinerem y gerade von `von` auf `bis`', () => {
    const t: Hoehenteil[] = [{ art: 'rampe', x: 0, y: 10, w: 4, h: 4, nach: 'n', von: 0, bis: 2 }];
    expect(bodenhoehe(t, 2, 14)).toBe(0);
    expect(bodenhoehe(t, 2, 12)).toBe(1);
    expect(bodenhoehe(t, 2, 10)).toBe(2);
    // Gefälle zeigt bergauf: nach Norden heißt −y, Steigung 2 auf 4 Einheiten.
    const [gx, gy] = g(t, 2, 12);
    expect(gx).toBeCloseTo(0, 12);
    expect(gy).toBe(-0.5);
  });

  it('kennt alle vier Richtungen', () => {
    const rampe = (nach: 'n' | 'o' | 's' | 'w'): Hoehenteil[] => [{ art: 'rampe', x: 0, y: 0, w: 2, h: 2, nach, von: 0, bis: 1 }];
    expect(bodenhoehe(rampe('o'), 2, 1)).toBe(1);
    expect(bodenhoehe(rampe('w'), 0, 1)).toBe(1);
    expect(bodenhoehe(rampe('s'), 1, 2)).toBe(1);
    expect(bodenhoehe(rampe('n'), 1, 0)).toBe(1);
    expect(g(rampe('o'), 1, 1)[0]).toBe(0.5);
    expect(g(rampe('w'), 1, 1)[0]).toBe(-0.5);
    expect(g(rampe('s'), 1, 1)[1]).toBe(0.5);
    expect(g(rampe('n'), 1, 1)[1]).toBe(-0.5);
  });

  it('bei übereinanderliegenden Rechtecken gilt das zuletzt genannte', () => {
    const t: Hoehenteil[] = [
      { art: 'plateau', x: 0, y: 0, w: 10, h: 4, hoch: 1 },
      { art: 'rampe', x: 4, y: 3, w: 2, h: 3, nach: 'n', von: 0, bis: 1 },
    ];
    // Im Überlapp (y 3 bis 4) gilt die Rampe, nicht das Plateau.
    expect(bodenhoehe(t, 5, 3.5)).toBeCloseTo((6 - 3.5) / 3, 12);
    expect(bodenhoehe(t, 5, 2)).toBe(1);
    expect(bodenhoehe(t, 5, 6)).toBe(0);
  });

  it('ein Hügel ist in der Mitte am höchsten und läuft am Rand glatt aus', () => {
    const t: Hoehenteil[] = [{ art: 'huegel', x: 5, y: 5, r: 2, hoch: 1 }];
    expect(bodenhoehe(t, 5, 5)).toBe(1);
    expect(bodenhoehe(t, 7, 5)).toBe(0);
    expect(bodenhoehe(t, 8, 5)).toBe(0);
    expect(bodenhoehe(t, 6, 5)).toBeCloseTo(0.5625, 12);
    expect(g(t, 5, 5)[0]).toBeCloseTo(0, 12);
    // Am Rand ist auch das Gefälle 0: kein Knick.
    expect(g(t, 7, 5)).toEqual([0, 0]);
    // Rechts der Mitte fällt der Hügel nach rechts ab.
    expect(g(t, 6, 5)[0]).toBeLessThan(0);
    expect(g(t, 6, 5)[1]).toBeCloseTo(0, 12);
  });

  it('eine Mulde ist ein Hügel mit negativer Höhe und zieht zur Mitte', () => {
    const t: Hoehenteil[] = [{ art: 'huegel', x: 5, y: 5, r: 2, hoch: -0.6 }];
    expect(bodenhoehe(t, 5, 5)).toBe(-0.6);
    // Bergauf zeigt von der Mitte weg; die Physik beschleunigt dagegen, also hinein.
    expect(g(t, 6, 5)[0]).toBeGreaterThan(0);
  });

  it('Hügel addieren sich zur Rechteckhöhe', () => {
    const t: Hoehenteil[] = [
      { art: 'plateau', x: 0, y: 0, w: 10, h: 10, hoch: 1 },
      { art: 'huegel', x: 5, y: 5, r: 2, hoch: 0.5 },
    ];
    expect(bodenhoehe(t, 5, 5)).toBe(1.5);
    expect(bodenhoehe(t, 1, 1)).toBe(1);
  });

  it('das Gefälle stimmt mit der Höhe überein (Differenzenquotient)', () => {
    const t: Hoehenteil[] = [
      { art: 'rampe', x: 0, y: 0, w: 10, h: 10, nach: 'o', von: 0.2, bis: 1.4 },
      { art: 'huegel', x: 4, y: 6, r: 3, hoch: 0.8 },
      { art: 'huegel', x: 6, y: 5, r: 2.5, hoch: -0.4 },
    ];
    const e = 1e-5;
    for (const [x, y] of [
      [3, 5],
      [5.2, 5.5],
      [4.4, 7.1],
      [7, 4],
    ]) {
      const [gx, gy] = g(t, x, y);
      expect(gx).toBeCloseTo((bodenhoehe(t, x + e, y) - bodenhoehe(t, x - e, y)) / (2 * e), 5);
      expect(gy).toBeCloseTo((bodenhoehe(t, x, y + e) - bodenhoehe(t, x, y - e)) / (2 * e), 5);
    }
  });

  it('die Höhenspanne umfasst Hügel und Mulden', () => {
    const karte = {
      breite: 10,
      hoehe: 10,
      hoehen: [
        { art: 'huegel', x: 3, y: 3, r: 2, hoch: 1.2 },
        { art: 'huegel', x: 7, y: 7, r: 2, hoch: -0.7 },
      ] as Hoehenteil[],
    };
    expect(hoehenspanne(karte)).toEqual({ tief: -0.7, hoch: 1.2 });
    expect(hoehenspanne({ breite: 10, hoehe: 10 })).toEqual({ tief: 0, hoch: 0 });
  });
});
