import { describe, expect, it } from 'vitest';

import type { Aufstellung, Kaempfer } from '../zuege';
import { landeplatz } from './Kaufflug';

/*
 * Wohin der Kaufflug fliegt, liest sich am Unterschied zweier Sichten ab —
 * nie an einer eigenen Kaufregel (Kaufflug.tsx).
 */

const k = (id: string, stufe = 1): Kaempfer => ({ id, stufe });
const auf = (bank: (Kaempfer | null)[], brett: (Kaempfer | null)[] = [null, null, null]): Aufstellung => ({
  bank,
  brett,
  feldplaetze: 3,
  belegt: brett.filter(Boolean).length,
});

describe('landeplatz', () => {
  it('der gewoehnliche Kauf: der Bankplatz, der vorher leer war', () => {
    const vorher = auf([k('a'), null, null]);
    const jetzt = auf([k('a'), k('b'), null]);
    expect(landeplatz(vorher, jetzt, 'b')).toEqual({ ort: { bereich: 'bank', platz: 1 }, warLeer: true });
  });

  it('nimmt den Platz, den der Server gewaehlt hat, nicht den ersten freien', () => {
    const vorher = auf([null, null, null]);
    const jetzt = auf([null, null, k('b')]);
    expect(landeplatz(vorher, jetzt, 'b')?.ort).toEqual({ bereich: 'bank', platz: 2 });
  });

  it('beim Verschmelzen: die Einheit, die eine Stufe hoeher steht — nicht versteckt', () => {
    const vorher = auf([k('b'), null, null], [k('b'), null, null]);
    const jetzt = auf([null, null, null], [k('b', 2), null, null]);
    expect(landeplatz(vorher, jetzt, 'b')).toEqual({ ort: { bereich: 'brett', platz: 0 }, warLeer: false });
  });

  it('nichts Neues: kein Flug', () => {
    const gleich = auf([k('a'), null, null]);
    expect(landeplatz(gleich, gleich, 'b')).toBeNull();
  });
});
