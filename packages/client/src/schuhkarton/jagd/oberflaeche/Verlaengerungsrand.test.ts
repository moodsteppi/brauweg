import { RUNDE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { leuchten, schlag, SCHLAEGE } from './Verlaengerungsrand';

const D = RUNDE.verlaengerung;
/** Alle hundertstel Sekunden ein Blick, von bis (Sekunden seit Beginn der Verlängerung). */
const verlauf = (von: number, bis: number, ruhig = false): number[] => Array.from({ length: Math.round((bis - von) * 100) }, (_, i) => leuchten(D - von - i / 100, D, ruhig));
const spitzen = (w: readonly number[]): number => w.filter((n, i) => i > 0 && i < w.length - 1 && n > w[i - 1]! && n >= w[i + 1]!).length;

describe('Der rote Rand in der Verlängerung', () => {
  it('schlägt zum Ende hin immer schneller, aber nie so schnell, dass es gefährlich blitzt', () => {
    const tempo = (t: number): number => (schlag(D - t - 0.01, D) - schlag(D - t, D)) / 0.01, alle = Array.from({ length: D }, (_, t) => tempo(t));
    for (let t = 1; t < D; t++) expect(alle[t]!).toBeGreaterThan(alle[t - 1]!);
    expect(alle[0]).toBeCloseTo(SCHLAEGE.anfang, 2); expect(tempo(D - 0.01)).toBeCloseTo(SCHLAEGE.ende, 2);
    expect(Math.max(...alle)).toBeLessThan(3);
    // Gezählt: In den letzten zehn Sekunden pulsiert er mehr als viermal so oft wie in den ersten.
    expect(spitzen(verlauf(D - 10, D))).toBeGreaterThan(4 * spitzen(verlauf(0, 10)));
  });
  it('wird dabei kräftiger, ist nie ganz weg und springt nicht', () => {
    const w = verlauf(0, D);
    expect(Math.min(...w)).toBeGreaterThan(0.2); expect(Math.max(...w)).toBeLessThanOrEqual(1);
    expect(Math.max(...w.slice(0, 1000))).toBeLessThan(0.65); expect(Math.max(...w.slice(-1000))).toBeGreaterThan(0.95);
    for (let i = 1; i < w.length; i++) expect(Math.abs(w[i]! - w[i - 1]!)).toBeLessThan(0.1);
  });
  it('wer weniger Bewegung will, bei dem pulsiert nichts: Er wird nur langsam stärker', () => {
    const w = verlauf(0, D, true);
    for (let i = 1; i < w.length; i++) { expect(w[i]!).toBeGreaterThanOrEqual(w[i - 1]!); expect(w[i]! - w[i - 1]!).toBeLessThan(0.001); }
  });
  it('vor dem Anfang und nach dem Ende bleibt er in seinen Grenzen', () => {
    for (const rest of [D + 5, D, 0, -3]) { const n = leuchten(rest, D); expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1); }
  });
});
