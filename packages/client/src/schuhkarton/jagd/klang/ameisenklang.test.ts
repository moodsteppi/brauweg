/** Unter dem Harz krabbelt es: lauter, je näher man ist, und im Alarm schneller. */
import { describe, expect, it } from 'vitest';

import { RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { Ameisenklang, harznaehe } from './ameisenklang';

const lausche = (unruhe: number, x: number, sekunden = 20): { name: string; staerke: number }[] => { const l: { name: string; staerke: number }[] = [], k = new Ameisenklang((name, _, staerke) => l.push({ name, staerke: staerke! })); for (let i = 0; i < sekunden * 30; i++) k.stelle(1 / 30, unruhe, { x: RIESENBAUM.x + x, y: 0, z: RIESENBAUM.z }); return l; };
const viele = (l: { name: string }[], name: string): number => l.filter((e) => e.name === name).length, laut = (l: { staerke: number }[]): number => Math.max(...l.map((e) => e.staerke));

describe('Was man im hohlen Baum hört', () => {
  it('je näher, desto lauter, und draußen nichts', () => {
    expect(harznaehe({ x: RIESENBAUM.x, y: 0, z: RIESENBAUM.z })).toBe(1);
    expect(laut(lausche(0, 0))).toBeGreaterThan(laut(lausche(0, 3.5))); expect(lausche(0, 6)).toEqual([]);
    expect(harznaehe({ x: RIESENBAUM.x, y: 11, z: RIESENBAUM.z })).toBe(0);
  });
  it('im Alarm trippelt es mehr als doppelt so schnell, und ein Glöckchen schlägt genau einmal an', () => {
    const ruhig = lausche(0, 0), wild = lausche(0.8, 0);
    expect(viele(wild, 'kreatur_trippelt')).toBeGreaterThan(viele(ruhig, 'kreatur_trippelt') * 2);
    expect(viele(ruhig, 'gloeckchen')).toBe(0); expect(viele(wild, 'gloeckchen')).toBe(5);
  });
  it('wer nichts davon hören darf, hört nichts', () => { const l: string[] = [], k = new Ameisenklang((n) => l.push(n)); for (let i = 0; i < 300; i++) k.stelle(1 / 30, 1, null); expect(l).toEqual([]); });
});
