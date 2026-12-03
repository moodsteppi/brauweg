import { describe, expect, it } from 'vitest';

import type { TafelrundeSicht } from '../sicht';
import { tonZwischen } from './klaenge';
import { ruestsicht } from './testdaten';

/** Die Ruestsicht mit geaenderter eigener Haelfte. */
function mit(teil: Partial<NonNullable<TafelrundeSicht['eigenes']>>, sicht: Partial<TafelrundeSicht> = {}): TafelrundeSicht {
  const basis = ruestsicht(sicht);
  return { ...basis, eigenes: { ...basis.eigenes!, ...teil } };
}

const bank = (...ids: (string | null)[]) =>
  Array.from({ length: 8 }, (_, i) => (ids[i] ? { id: ids[i]!, stufe: 1 } : null));

describe('Klaenge der Tafelrunde', () => {
  it('kauft mit dem Kaufton, sobald die Sicht den Kauf bestaetigt', () => {
    const vorher = mit({ gold: 5, bank: bank('dorfwache') });
    const jetzt = mit({ gold: 3, bank: bank('dorfwache', 'astschuetze') });
    expect(tonZwischen(vorher, jetzt)?.name).toBe('kauf');
  });

  it('nimmt beim Kauf der letzten Kopie den Stufenton statt des Kauftons', () => {
    const vorher = mit({ gold: 5, bank: bank('grimmbart') });
    const brett = vorher.eigenes!.brett.map((k, i) => (i === 17 ? { id: 'grimmbart', stufe: 2 } : k));
    const jetzt = mit({ gold: 4, bank: bank(), brett });
    expect(tonZwischen(vorher, jetzt)?.name).toBe('stufe');
  });

  it('klingelt beim Verkaufen, aber nicht beim Einkommen der neuen Runde', () => {
    const vorher = mit({ gold: 3, bank: bank('dorfwache', 'astschuetze') });
    expect(tonZwischen(vorher, mit({ gold: 4, bank: bank('dorfwache') }))?.name).toBe('muenzenregen');
    const imKampf = mit({ gold: 3 }, { phase: 'kampf' });
    expect(tonZwischen(imKampf, mit({ gold: 9 }))?.name).toBe('runde-ende');
  });

  it('kuendigt den Kampf an und bleibt beim blossen Verschieben still', () => {
    expect(tonZwischen(ruestsicht(), ruestsicht({ phase: 'kampf' }))?.name).toBe('dran');
    const vorher = mit({ bank: bank('dorfwache') });
    const jetzt = mit({ bank: bank(null, 'dorfwache') });
    expect(tonZwischen(vorher, jetzt)).toBeNull();
  });

  it('beendet die Partie mit Sieg oder Niederlage und nicht mit dem Rundenende', () => {
    const kampf = ruestsicht({ phase: 'kampf' });
    expect(tonZwischen(kampf, ruestsicht({ phase: 'ende', fertig: true, sieger: 0 }))?.name).toBe('sieg');
    expect(tonZwischen(kampf, ruestsicht({ phase: 'ende', fertig: true, sieger: 1 }))?.name).toBe('niederlage');
  });

  it('spielt die Niederlage beim Ausscheiden einmal und am Partieende nicht noch mal', () => {
    const lebt = mit({ ausRunde: null }, { phase: 'kampf' });
    const raus = mit({ ausRunde: 5 });
    expect(tonZwischen(lebt, raus)?.name).toBe('niederlage');
    expect(tonZwischen(raus, mit({ ausRunde: 5 }, { phase: 'ende', fertig: true, sieger: 1 }))).toBeNull();
  });

  it('laesst Zuschauer nur die Phasen hoeren', () => {
    const zu = (teil: Partial<TafelrundeSicht>) => ruestsicht({ ich: null, eigenes: null, ...teil });
    expect(tonZwischen(zu({}), zu({ phase: 'kampf' }))?.name).toBe('dran');
    expect(tonZwischen(zu({ phase: 'kampf' }), zu({ phase: 'ende', fertig: true, sieger: 1 }))).toBeNull();
  });
});
