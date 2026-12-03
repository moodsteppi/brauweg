import { describe, expect, it } from 'vitest';

import type { Aktion } from '../sicht';
import { uebungstipp } from './uebungstipp';

/*
 * Der Satz am Uebungstisch (uebungstipp.ts): je Lage genau einer, nur aus
 * der Sicht gelesen.
 */

type Platz = { id: string; stufe: number } | null;
interface Stand {
  bank: Platz[];
  brett: Platz[];
  laden: (string | null)[];
  feldplaetze: number;
  belegt: number;
  bereit: boolean;
  ausRunde: number | null;
}
const w = (id: string, stufe = 1): Platz => ({ id, stufe });
const basis: Stand = {
  bank: [null, null, null],
  brett: [null, null, null, null],
  laden: ['dorfwache', 'astschuetze', null],
  feldplaetze: 2,
  belegt: 0,
  bereit: false,
  ausRunde: null,
};
const KAUF: Aktion[] = [{ typ: 'kaufen', platz: 0 }, { typ: 'kaufen', platz: 1 }, { typ: 'bereit' }];
const tipp = (eigenes: Partial<Stand>, legal: Aktion[] = KAUF, phase: 'vorbereitung' | 'kampf' | 'ende' = 'vorbereitung') =>
  uebungstipp({ phase, eigenes: { ...basis, ...eigenes }, legal, verschmelzZahl: 2, nameVon: (id) => `<${id}>` });

describe('uebungstipp', () => {
  it('leeres Feld, leere Bank: kaufen', () => {
    expect(tipp({})).toEqual({ schluessel: 'kaufen', werte: { n: 2 } });
  });

  it('Recken auf der Bank und Platz frei: aufstellen', () => {
    expect(tipp({ bank: [w('grimmbart'), null, null], belegt: 1 })).toEqual({ schluessel: 'aufstellen', werte: { n: 1 } });
  });

  it('eine Kopie im Laden: verschmelzen, mit Namen und Zahl aus der Sicht', () => {
    expect(tipp({ brett: [w('dorfwache'), w('grimmbart'), null, null], belegt: 2 })).toEqual({
      schluessel: 'verschmelzen',
      werte: { name: '<dorfwache>', n: 2 },
    });
    // Eine schon verschmolzene zaehlt nicht als Paar-Partner.
    expect(tipp({ brett: [w('dorfwache', 2), w('grimmbart'), null, null], belegt: 2 })?.schluessel).toBe('bereit');
  });

  it('Kauf nicht erlaubt: sparen, Feld voll: bereit', () => {
    expect(tipp({}, [{ typ: 'bereit' }])).toEqual({ schluessel: 'sparen' });
    expect(tipp({ brett: [w('a'), w('b'), null, null], belegt: 2 })).toEqual({ schluessel: 'bereit' });
  });

  it('Kampf, Bereit, Raus und Ende', () => {
    expect(tipp({}, [], 'kampf')).toEqual({ schluessel: 'kampf' });
    expect(tipp({}, KAUF, 'kampf')).toEqual({ schluessel: 'kampfKaufen' });
    expect(tipp({ bereit: true })).toEqual({ schluessel: 'bereitGedrueckt' });
    expect(tipp({ ausRunde: 4 })).toEqual({ schluessel: 'raus' });
    expect(tipp({}, KAUF, 'ende')).toBeNull();
    expect(uebungstipp({ phase: 'vorbereitung', eigenes: null, legal: [], verschmelzZahl: 2, nameVon: String })).toBeNull();
  });
});
