import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Die verdeckte eigene Karte in der blinden ersten Runde: Ging der Zug
 * verloren, blieb sie unsichtbar und gesperrt. Lag sie schon im Stich (Bot
 * hat gelegt, Seite neu geladen), stand sie weiter in der Hand.
 */

vi.mock('../api', () => ({
  api: {
    shop: () => Promise.resolve({ tischware: [] }),
    pauseTable: () => Promise.resolve(),
    resumeTable: () => Promise.resolve(),
  },
}));

import { deckForGame } from '../decks';
import { verbindungFuer } from '../proben/zauberer/faelle';
import type { WizardGameView } from '../protocol';
import type { TableConnection } from '../useTable';
import { ZaubererTisch } from './WizardTable';

const nichts = (): void => undefined;

function tisch(send: () => void, karten: number): React.JSX.Element {
  const basis = verbindungFuer('blind');
  const sicht = basis.view!;
  const runde = sicht.view.round!;
  const verbindung = {
    ...basis,
    send,
    view: {
      ...sicht,
      legalActions: karten > 0 ? sicht.legalActions : [],
      view: {
        ...sicht.view,
        round: { ...runde, phase: 'playing', handCounts: { ...runde.handCounts, 0: karten } },
      },
    },
  } as unknown as TableConnection<WizardGameView>;
  return (
    <ZaubererTisch
      tableId="probe"
      deck={deckForGame('wizard', null)}
      szene="stube"
      onShowProfile={nichts}
      onLeave={nichts}
      verbindung={verbindung}
    />
  );
}

const karte = (): HTMLElement | null =>
  screen.queryByRole('button', { name: 'Deine verdeckte Karte legen' });
const warte = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('Zauberer: blinde erste Runde', () => {
  it('sendet die Karte einmal und laesst sie nach vier Sekunden wieder antippen', () => {
    const send = vi.fn();
    render(tisch(send, 1));
    fireEvent.click(karte()!);
    warte(200);
    expect(send).toHaveBeenCalledTimes(1);

    // Noch unterwegs: Ein zweiter Tipp sendet nichts.
    fireEvent.click(karte()!);
    warte(200);
    expect(send).toHaveBeenCalledTimes(1);

    warte(4000);
    fireEvent.click(karte()!);
    warte(200);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('zeigt die Karte nicht mehr, wenn sie schon im Stich liegt', () => {
    const { rerender } = render(tisch(nichts, 1));
    expect(karte()).not.toBeNull();
    rerender(tisch(nichts, 0));
    expect(karte()).toBeNull();
    expect(screen.queryByText('Keine Karten auf der Hand.')).not.toBeNull();
  });
});
