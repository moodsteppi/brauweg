import { describe, expect, it } from 'vitest';

import { glasklaenge, glaslage, GLASZEITEN, KLOPFEN, klopfzeit, type Glasklang } from './glaslage';

const alle = (nummer: number, bis: number, schritt: number): [number, Glasklang][] => {
  const l: [number, Glasklang][] = [];
  for (let t = 0; t < bis; t += schritt) for (const k of glasklaenge(nummer, t, t + schritt)) l.push([t + schritt, k]);
  return l;
};

describe('Im Einmachglas', () => {
  it('er fällt hinein, dann setzt der Deckel auf, und nach drei Griffen ist er zu', () => {
    expect(glaslage(0).figur).toBeGreaterThan(3);
    expect(glaslage(GLASZEITEN.faellt).figur).toBe(0);
    expect(glaslage(GLASZEITEN.faellt).deckel).toBeGreaterThan(2);
    const drauf = glaslage(GLASZEITEN.deckelDrauf), zu = glaslage(GLASZEITEN.zu);
    expect(drauf.deckel).toBeLessThan(0.13); expect(Math.abs(drauf.dreh)).toBeGreaterThan(5);
    expect(zu.deckel).toBeCloseTo(0, 6); expect(zu.dreh).toBeCloseTo(0, 6);
    let dreh = drauf.dreh;
    for (let t = GLASZEITEN.deckelDrauf; t < GLASZEITEN.zu; t += 0.01) { const l = glaslage(t); expect(l.dreh).toBeGreaterThanOrEqual(dreh - 1e-9); dreh = l.dreh; }
    expect(Math.abs(glaslage(9).wackelt)).toBeLessThan(0.001);
  });
  it('es klingt, wenn es geschieht, und bei jeder Bildrate gleich oft', () => {
    for (const nummer of [0, 3]) for (const schritt of [1 / 144, 1 / 60, 1 / 24]) {
      const l = alle(nummer, 10, schritt), wann = (k: Glasklang): number[] => l.filter(([, n]) => n === k).map(([t]) => t);
      expect(wann('glas_rein')).toHaveLength(1); expect(wann('glas_rein')[0]! - GLASZEITEN.faellt).toBeLessThan(schritt + 1e-6);
      expect(wann('deckel_schraubt')).toHaveLength(1); expect(wann('deckel_schraubt')[0]! - GLASZEITEN.deckelDrauf).toBeLessThan(schritt + 1e-6);
      // Von 2,7 bis 4,4 s, alle 0,3 s einer; genau die, bei denen die Faust die Scheibe berührt.
      expect(wann('glas_klopft')).toHaveLength(5);
      for (const t of wann('glas_klopft')) { const k = klopfzeit(t - GLASZEITEN.faellt, nummer); expect(k).toBeGreaterThan(KLOPFEN.von); expect(k).toBeLessThan(KLOPFEN.bis); expect(k % KLOPFEN.takt).toBeLessThan(schritt + 1e-6); }
    }
  });
  it('wer mitten hinein kommt, holt nichts nach', () => { expect(glasklaenge(0, 0, 3)).toEqual([]); expect(glasklaenge(0, 1, 1)).toEqual([]); });
});
