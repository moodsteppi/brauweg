/** Klänge von Brosiedler (klaenge.ts): welcher Ton zu was, und dass nichts übereinander klingt. */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../klang', () => ({ spiele: vi.fn() }));
import { spiele } from '../../../klang';
import { befehlsTon, DROSSEL_MS, ereignisKlang, klinge, vergissDrossel, wichtigsterTon } from './klaenge';

afterEach(() => {
  vergissDrossel();
  vi.mocked(spiele).mockClear();
});

describe('Brosiedler-Klänge', () => {
  it('ein abgelehnter Befehl klingt nach Fehler, ein Bau nach Legen', () => {
    expect(befehlsTon({ art: 'bauen', gebaeude: 'huette', x: 1, y: 1 }, { ok: false, grund: 'taler' })?.name).toBe('fehler');
    expect(befehlsTon({ art: 'bauen', gebaeude: 'huette', x: 1, y: 1 }, { ok: true, id: 3 })?.name).toBe('karte-legen');
    expect(befehlsTon({ art: 'abreissen', id: 3 }, { ok: true })?.name).toBe('kampf-wucht');
  });

  it('von vielen Ereignissen klingt nur das wichtigste', () => {
    const viele = [
      { art: 'haus_aufgestiegen' as const, daten: {} },
      { art: 'stufe_erreicht' as const, daten: {} },
      { art: 'mangel' as const, daten: {} },
    ];
    expect(wichtigsterTon(viele)?.name).toBe('sieg');
    expect(wichtigsterTon([{ art: 'aufstieg_wartet_platz', daten: {} }])).toBeNull();
    expect(ereignisKlang({ art: 'haendler_besuch', daten: { gekauft: 0, verkauft: 0 } })).toBeNull();
  });

  it('derselbe Ton kurz hintereinander klingt nur einmal', () => {
    const t = { name: 'stufe' as const, lautstaerke: 0.3, rang: 1 };
    expect(klinge(t, 1000)).toBe(true);
    expect(klinge(t, 1000 + DROSSEL_MS - 1)).toBe(false);
    expect(klinge(t, 1000 + DROSSEL_MS)).toBe(true);
    expect(spiele).toHaveBeenCalledTimes(2);
  });
});
