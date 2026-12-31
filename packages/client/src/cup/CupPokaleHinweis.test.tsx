import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { PartyMessage } from '../protocol';
import { CupPokaleHinweis } from './CupPokaleHinweis';

/**
 * „+x Cup-Pokale" am Partie-Ende: nur der eigene Sitz, je Tisch einmal, und
 * der Boost des Tages steht dabei, wenn es einen gab.
 */
const party = (tableId: string, cupPokale: PartyMessage['cupPokale']): PartyMessage =>
  ({
    v: 1,
    game: 'doppelkopf',
    type: 'party',
    tableId,
    standings: [],
    seats: [
      { seat: 0, displayName: 'Ich', accountId: 'ich', isBot: false, avatarUrl: null },
      { seat: 1, displayName: 'Bot', accountId: null, isBot: true, avatarUrl: null },
    ] as PartyMessage['seats'],
    cupPokale,
  }) as PartyMessage;

const funk = (p: PartyMessage) =>
  act(() => {
    window.dispatchEvent(new CustomEvent('brauweg:cup-pokale', { detail: p }));
  });

describe('CupPokaleHinweis', () => {
  it('zeigt nur die eigenen Pokale, mit Boost', () => {
    render(<CupPokaleHinweis accountId="ich" />);
    funk(party('t1', [{ seat: 1, pokale: 9, boost: 1 }]));
    expect(screen.queryByRole('status')).toBeNull();
    funk(party('t2', [{ seat: 0, pokale: 38, boost: 2 }]));
    const text = screen.getByRole('status').textContent ?? '';
    expect(text).toContain('+38 Cup-Pokale');
    expect(text).toContain('×2');
  });

  it('sagt, was die Runde für den Stand bedeutet', () => {
    render(<CupPokaleHinweis accountId="ich" />);
    funk(party('t4', [{ seat: 0, pokale: 9, boost: 1, plus: 6 }]));
    expect(screen.getByRole('status').textContent).toContain('+6 für heute');
    funk(party('t5', [{ seat: 0, pokale: 3, boost: 1, plus: 0 }]));
    expect(screen.getByRole('status').textContent).toContain('Deine drei besten Runden in Doppelkopf bleiben');
  });

  it('meldet denselben Tisch nicht zweimal (Wiederverbinden)', () => {
    render(<CupPokaleHinweis accountId="ich" />);
    funk(party('t3', [{ seat: 0, pokale: 5, boost: 1 }]));
    expect(screen.getByRole('status').textContent).toContain('+5');
    act(() => screen.getByRole('status').click());
    expect(screen.queryByRole('status')).toBeNull();
    funk(party('t3', [{ seat: 0, pokale: 5, boost: 1 }]));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
