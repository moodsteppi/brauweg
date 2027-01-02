import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * Trumpfwahl am Zauberer-Tisch: Mit der Hausregel `jesterPicksTrump` waehlt der
 * Geber auch bei einem aufgedeckten Narren. Das Blatt sagte trotzdem immer,
 * es sei ein Zauberer.
 */

vi.mock('../api', () => ({
  api: {
    shop: () => Promise.resolve({ tischware: [] }),
    pauseTable: () => Promise.resolve(),
    resumeTable: () => Promise.resolve(),
  },
}));

import { deckForGame } from '../decks';
import { setzeSprachwahl } from '../i18n';
import { verbindungFuer } from '../proben/zauberer/faelle';
import type { Card, WizardGameView } from '../protocol';
import type { TableConnection } from '../useTable';
import { ZaubererTisch } from './WizardTable';

const nichts = (): void => undefined;

function zeige(suit: string): void {
  const basis = verbindungFuer('trumpf');
  const sicht = basis.view!;
  const upcard = { id: 91, suit, rank: '3' } as Card;
  const verbindung = {
    ...basis,
    view: { ...sicht, view: { ...sicht.view, round: { ...sicht.view.round!, upcard } } },
  } as TableConnection<WizardGameView>;
  render(
    <ZaubererTisch
      tableId="probe"
      deck={deckForGame('wizard', null)}
      szene="stube"
      onShowProfile={nichts}
      onLeave={nichts}
      verbindung={verbindung}
    />,
  );
}

afterEach(() => setzeSprachwahl('de'));

describe('Zauberer: Trumpfwahl', () => {
  it('nennt den Narren, wenn ein Narr liegt', () => {
    zeige('N');
    expect(screen.queryByText('Aufgedeckt wurde ein Narr, du wählst die Farbe.')).not.toBeNull();
    expect(screen.queryByText('Aufgedeckt wurde ein Zauberer, du wählst die Farbe.')).toBeNull();
  });

  it('nennt weiter den Zauberer, wenn ein Zauberer liegt', () => {
    zeige('Z');
    expect(screen.queryByText('Aufgedeckt wurde ein Zauberer, du wählst die Farbe.')).not.toBeNull();
  });

  it('auch auf Englisch', () => {
    setzeSprachwahl('en');
    zeige('N');
    expect(screen.queryByText('A Fool was turned up, so you pick the suit.')).not.toBeNull();
  });
});
