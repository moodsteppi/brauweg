import { afterEach, describe, expect, it } from 'vitest';

import { liesGedaechtnis, merkeRegeln, zuletzt, zumMerken } from './regelgedaechtnis';

const KONTO = 'test-konto';

afterEach(() => localStorage.clear());

describe('Regeln wie zuletzt gespielt (Robin, 06.12.2026)', () => {
  it('merkt je Spiel und je Spielart, ein anderes Spiel überschreibt nichts', () => {
    merkeRegeln(KONTO, { spiel: 'doppelkopf', art: 'hart', config: { deck: 'with9', defusedDullen: true }, eigeneRegeln: true, runden: 8 });
    merkeRegeln(KONTO, { spiel: 'golf', art: 'eisberg', config: { kurs: 'eisberg', modus: 'fun' }, eigeneRegeln: true });
    const g = liesGedaechtnis(KONTO);
    expect(zuletzt(g, 'doppelkopf')).toEqual({ spiel: 'doppelkopf', art: 'hart', config: { deck: 'with9', defusedDullen: true }, eigeneRegeln: true, runden: 8 });
    expect(zuletzt(g, 'doppelkopf', 'hart')?.config).toEqual({ deck: 'with9', defusedDullen: true });
    expect(zuletzt(g, 'doppelkopf', 'standard')).toBeUndefined();
    expect(zuletzt(g, 'golf')?.art).toBe('eisberg');
  });

  it('eine blosse Kopie der Vorgabe wird nicht eingefroren, Spielart und Runden bleiben', () => {
    expect(zumMerken({ spiel: 'skat', art: 'hart', config: { ramsch: true }, runden: 6 })).toEqual({ spiel: 'skat', art: 'hart', runden: 6 });
    expect(zumMerken({ spiel: 'skat', config: { ramsch: false }, eigeneRegeln: true })).toEqual({ spiel: 'skat', config: { ramsch: false }, eigeneRegeln: true });
  });

  it('vergisst eine gemerkte Spielart, die es nicht mehr gibt (Eiland ohne Nebel)', () => {
    merkeRegeln(KONTO, { spiel: 'eiland', art: 'nebel', config: { variante: 'nebel' }, eigeneRegeln: true });
    const g = liesGedaechtnis(KONTO);
    expect(zuletzt(g, 'eiland', undefined, ['klar'])).toBeUndefined();
    // Ohne Liste (oder ohne Spielarten) bleibt alles, wie es war.
    expect(zuletzt(g, 'eiland')?.art).toBe('nebel');
    expect(zuletzt(g, 'eiland', undefined, [])?.art).toBe('nebel');
    merkeRegeln(KONTO, { spiel: 'eiland', art: 'klar' });
    expect(zuletzt(liesGedaechtnis(KONTO), 'eiland', undefined, ['klar'])?.art).toBe('klar');
  });

  it('kaputter Speicher ist einfach leer', () => {
    localStorage.setItem(`brauweg.start.regeln.v1.${KONTO}`, '{"doppelkopf": 5, "skat": {"spiel": "skat"}');
    expect(liesGedaechtnis(KONTO)).toEqual({});
    localStorage.setItem(`brauweg.start.regeln.v1.${KONTO}`, '{"doppelkopf": 5, "skat": {"spiel": "skat"}}');
    expect(liesGedaechtnis(KONTO)).toEqual({ skat: { spiel: 'skat' } });
  });
});
