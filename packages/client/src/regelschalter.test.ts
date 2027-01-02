// @vitest-environment node
import { makeRuleSet } from '@brauweg/game-doppelkopf';
import { describe, expect, it } from 'vitest';
import { t } from './i18n';
import { regelSchalter, schalteRegel } from './regelschalter';
import { regelListe } from './startseite/regelListe';

describe('Schalter im Regelblatt', () => {
  const namen = regelSchalter({ ...makeRuleSet() }).map(([key]) => key);

  it('bietet keinen Schalter an, der am Tisch nichts ändert', () => {
    expect(namen).not.toContain('stilleHochzeit');
    expect(regelListe('doppelkopf', { ...makeRuleSet() }).map((r) => r.key)).not.toContain('stilleHochzeit');
  });

  it('lässt alle anderen stehen, jeden mit einem Namen', () => {
    expect(namen).toContain('hochzeit');
    expect(namen).toContain('armutAnnounceReturnedTrumps');
    expect(namen.filter((key) => t(`regel.${key}`) === `regel.${key}`)).toEqual([]);
  });

  it('schaltet die stille Hochzeit mit der Hochzeit um, sonst nichts nebenbei', () => {
    const an = { ...makeRuleSet() };
    const aus = schalteRegel(an, 'hochzeit', false);
    expect(aus).toEqual({ ...an, hochzeit: false, stilleHochzeit: false });
    expect(schalteRegel(aus, 'hochzeit', true)).toEqual(an);
    expect(schalteRegel(an, 'armut', false)).toEqual({ ...an, armut: false });
    expect(schalteRegel({ hochzeit: true }, 'hochzeit', false)).toEqual({ hochzeit: false });
  });

  it('nennt auch die Geberwahl beim Schwimmen beim Namen', () => {
    expect(t('regel.geberwahl')).not.toBe('regel.geberwahl');
    expect(regelListe('schwimmen', { asse: 'feuer', geberwahl: true })).toEqual([
      { key: 'geberwahl', name: t('regel.geberwahl'), an: true },
    ]);
  });
});
