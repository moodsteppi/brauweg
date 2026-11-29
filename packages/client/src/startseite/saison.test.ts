import { describe, expect, it } from 'vitest';

import { saisonAm } from './saison';

describe('Saison der Startseite', () => {
  it('ist vom 1. Dezember bis 6. Januar Weihnachten', () => {
    expect(saisonAm(new Date(2026, 11, 1))).toBe('weihnacht');
    expect(saisonAm(new Date(2026, 11, 24))).toBe('weihnacht');
    expect(saisonAm(new Date(2027, 0, 6))).toBe('weihnacht');
  });
  it('ist sonst keine', () => {
    expect(saisonAm(new Date(2026, 10, 30))).toBe(null);
    expect(saisonAm(new Date(2027, 0, 7))).toBe(null);
    expect(saisonAm(new Date(2027, 6, 1))).toBe(null);
  });
});
