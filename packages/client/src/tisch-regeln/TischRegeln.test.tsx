import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { setzeSprachwahl } from '../i18n';
import { RegelBlattTisch, RegelKnopf } from './TischRegeln';

afterEach(() => {
  cleanup();
  setzeSprachwahl('de');
});

// Schwimmen und DreckBro geben keine eigenen Beschriftungen mit.
describe('Regelknopf und Regelblatt ohne eigene Beschriftung', () => {
  it.each([
    ['de', 'Regeln', 'Verstanden'],
    ['en', 'Rules', 'Got it'],
  ] as const)('%s', (sprache, knopf, schliessen) => {
    setzeSprachwahl(sprache);
    render(
      <>
        <RegelKnopf onClick={() => {}} />
        <RegelBlattTisch titel="DreckBro" onClose={() => {}}>
          Text
        </RegelBlattTisch>
      </>,
    );
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([knopf, schliessen]);
  });
});
