import { describe, expect, it } from 'vitest';

import { streckeAus } from './streckewunsch';

describe('streckeAus', () => {
  it('nimmt die Strecke aus dem Regelsatz, auch wenn die Spielart „Zufall“ heißt (Vorentscheid der Suche)', () => {
    expect(streckeAus({ strecke: 'bergwerk', variante: 'zufall' }, 'zufall')).toBe('bergwerk');
  });
  it('Zufall ohne Entscheid ist noch offen', () => {
    expect(streckeAus({ strecke: 'zufall', variante: 'zufall' }, 'zufall')).toBeNull();
    expect(streckeAus(undefined, 'zufall')).toBeNull();
  });
  it('ohne Regelsatz die Spielart — nur bei Einzelrennen, ein Cup sagt seine Strecke im Regelsatz', () => {
    expect(streckeAus(undefined, 'burgnacht')).toBe('burgnacht');
    expect(streckeAus(undefined, 'cup-bro')).toBeNull();
    expect(streckeAus({ strecke: 'burghof', cup: 'bro', variante: 'cup-bro' }, 'cup-bro')).toBe('burghof');
  });
  it('Fremdes bleibt null', () => {
    expect(streckeAus(null)).toBeNull();
    expect(streckeAus('kaputt', null)).toBeNull();
  });
});
