/** Was der Finger am Drehregler tut: im Kreis oder geradeaus, ohne dass ein Zug mittendrin die Richtung wechselt. */
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { sternseite } from './Trennen';
import { drehe, fasse, rasten } from './drehgriff';

const M: Stelle = [100, 100];
/** Zieht durch diese Stellen; liefert jede Änderung. */
const zug = (von: Stelle, ...orte: Stelle[]): number[] => { const g = fasse(M, von); return orte.map((o) => drehe(g, o)); };
const summe = (a: number[]): number => a.reduce((n, v) => n + v, 0);
const am = (grad: number, r = 28): Stelle => [M[0] + r * Math.sin((grad * Math.PI) / 180), M[1] - r * Math.cos((grad * Math.PI) / 180)];
const strecke = (von: Stelle, nach: Stelle, n = 20): Stelle[] => Array.from({ length: n }, (_, i) => [von[0] + ((nach[0] - von[0]) * (i + 1)) / n, von[1] + ((nach[1] - von[1]) * (i + 1)) / n]);
const kreis = (von: number, bis: number, r = 28): Stelle[] => Array.from({ length: 30 }, (_, i) => am(von + ((bis - von) * (i + 1)) / 30, r));

describe('Der Finger am Drehregler', () => {
  it('am Rand entlang folgt der Regler dem Finger, im Uhrzeigersinn wird es mehr, egal wo man anfasst', () => {
    for (const ab of [0, 90, 200, -45]) {
      expect(summe(zug(am(ab), ...kreis(ab, ab + 135)))).toBeCloseTo(1, 1);
      expect(summe(zug(am(ab), ...kreis(ab, ab - 67.5)))).toBeCloseTo(-0.5, 1);
    }
    // Ganz herum und noch weiter, ohne Sprung bei 180 Grad.
    expect(Math.max(...zug(am(0), ...kreis(0, 400)).map(Math.abs))).toBeLessThan(0.2);
  });
  it('durch die Mitte: nach rechts und nach oben mehr, nach links und unten weniger', () => {
    for (const [nach, hin] of [[[140, 104], 1], [[60, 98], -1], [[103, 55], 1], [[99, 145], -1]] as const) expect(Math.sign(summe(zug(M, ...strecke(M, [...nach]))))).toBe(hin);
    // Einmal entschieden, bleibt es dabei: Ein Bogen am Ende des Strichs dreht nicht zurück.
    expect(summe(zug(M, ...strecke(M, [150, 100]), ...strecke([150, 100], [150, 160])))).toBeCloseTo(summe(zug(M, ...strecke(M, [150, 100]))), 5);
  });
  it('ein gerader Strich, oben oder unten angesetzt, geht immer weiter in dieselbe Richtung', () => {
    for (const [von, nach, hin] of [[am(0), [220, 72], 1], [am(0), [-20, 72], -1], [am(180), [220, 128], -1], [am(90), [128, 220], 1], [am(90), [128, -20], -1]] as [Stelle, Stelle, number][]) {
      const schritte = zug(von, ...strecke(von, nach, 40));
      expect(schritte.every((v) => v * hin >= 0)).toBe(true);
      expect(summe(schritte) * hin).toBeGreaterThan(0.9);
    }
  });
  it('ein Zittern beim Aufsetzen tut nichts', () => {
    expect(zug(am(30), [am(30)[0] + 2, am(30)[1] - 1], [am(30)[0] - 1, am(30)[1] + 3])).toEqual([0, 0]);
  });
});

describe('Das Mausrad', () => {
  it('eine Raste ist eine Raste, auch auf einem vergrößerten Bildschirm; ein Tastfeld bleibt fein', () => {
    expect([-100, -50, 66, 100, -300, -5000].map(rasten)).toEqual([1, 1, -1, -1, 3, 5]);
    expect(rasten(-4)).toBeCloseTo(0.04);
  });
});

describe('Die Seite der Sterne', () => {
  it('ist rechts, wenn nur rechts zählt; ohne Linie im Feld gehört alles einer Sorte', () => {
    expect(sternseite([1, 0, 0]).linie.map(([x]) => x)).toEqual([0, 0]);
    expect(sternseite([1, 0, 0]).ecken.every(([x]) => x >= 0)).toBe(true);
    expect(sternseite([-1, 0, 0]).ecken.every(([x]) => x <= 0)).toBe(true);
    expect(sternseite([0.1, 0.1, 0.9])).toMatchObject({ ecken: { length: 4 }, linie: [] });
    expect(sternseite([0.1, 0.1, -0.9])).toEqual({ ecken: [], linie: [] });
  });
});
