// @vitest-environment node
import { makeRuleSet } from '@brauweg/game-doppelkopf';
import { describe, expect, it } from 'vitest';
import { t } from './i18n';
import { regelSchalter } from './regelschalter';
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
});
