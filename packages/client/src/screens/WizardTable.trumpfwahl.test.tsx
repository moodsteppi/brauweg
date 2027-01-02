import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * Trumpfwahl am Zauberer-Tisch: Mit der Hausregel `jesterPicksTrump` waehlt der
 * Geber auch bei einem aufgedeckten Narren. Das Blatt sagte trotzdem immer,
 * es sei ein Zauberer. Dazu, was der Tisch waehrend und nach der Wahl zeigt.
 */

vi.mock('../api', () => ({
  api: {
    shop: () => Promise.resolve({ tischware: [] }),
    pauseTable: () => Promise.resolve(),
    resumeTable: () => Promise.resolve(),
  },
}));

import { deckForGame } from '../decks';
import { setzeSprachwahl, suitSymbol } from '../i18n';
import { verbindungFuer } from '../proben/zauberer/faelle';
import type { Card, WizardGameView, WizardRoundView } from '../protocol';
import type { TableConnection } from '../useTable';
import { ZaubererTisch } from './WizardTable';

const nichts = (): void => undefined;

function zeige(suit: string, teil: Partial<WizardRoundView> = {}): HTMLElement {
  const basis = verbindungFuer('trumpf');
  const sicht = basis.view!;
  const upcard = { id: 91, suit, rank: '3' } as Card;
  const verbindung = {
    ...basis,
    view: { ...sicht, view: { ...sicht.view, round: { ...sicht.view.round!, upcard, ...teil } } },
  } as TableConnection<WizardGameView>;
  return render(
    <ZaubererTisch
      tableId="probe"
      deck={deckForGame('wizard', null)}
      szene="stube"
      onShowProfile={nichts}
      onLeave={nichts}
      verbindung={verbindung}
    />,
  ).container;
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

  it('solange gewählt wird, sagt die Plakette nicht „kein Trumpf“', () => {
    const c = zeige('N');
    expect(c.querySelector('.wiz-trumpf-text')?.textContent).toBe('Trumpf');
    expect(c.querySelector('.wiz-trumpf-farbe')).toBeNull();
  });

  it('nach der Wahl trägt auch der Narr das Farbzeichen', () => {
    const c = zeige('N', { phase: 'bidding', trump: 'H', awaitingTrump: null });
    expect(c.querySelector('.wiz-trumpf-farbe')?.textContent).toBe(suitSymbol('H'));
  });

  it('wer blind wählt, hat trotzdem Karten', () => {
    zeige('Z', { hand: [] });
    expect(screen.queryByText('Keine Karten auf der Hand.')).toBeNull();
  });
});
