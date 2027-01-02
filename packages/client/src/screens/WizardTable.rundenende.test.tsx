import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Rundenende am Zauberer-Tisch (04.12.2026).
 *
 * Das Modul gibt nach der letzten Karte sofort neu: Die Sicht zeigt danach die
 * neue Runde mit `lastTrick: null`. Bis zu diesem Tag verschwand der letzte
 * Stich deshalb ungesehen, und das Abrechnungsblatt lag sofort darueber. Jetzt
 * traegt die Abrechnung den Stich (`letzterStich`), der Tisch zeigt ihn erst,
 * und das Blatt kommt danach.
 */

vi.mock('../api', () => ({
  api: {
    shop: () => Promise.resolve({ tischware: [] }),
    pauseTable: () => Promise.resolve(),
    resumeTable: () => Promise.resolve(),
  },
}));

import { deckForGame } from '../decks';
import { suitSymbol } from '../i18n';
import { GESCHICHTE, verbindungFuer } from '../proben/zauberer/faelle';
import type { Card, WizardGameView, WizardRoundSummary, WizardRoundView } from '../protocol';
import type { TableConnection } from '../useTable';
import { ZaubererTisch } from './WizardTable';

const k = (id: number, suit: string, rank: string): Card => ({ id, suit, rank }) as Card;
const nichts = (): void => undefined;

/** Die Sicht des Schaukastens, mit eigener Runde, Geschichte und Zugliste. */
function verbindung(
  runde: Partial<WizardRoundView>,
  history: WizardRoundSummary[],
): TableConnection<WizardGameView> {
  const basis = verbindungFuer('spiel');
  const sicht = basis.view!;
  return {
    ...basis,
    view: {
      ...sicht,
      revision: sicht.revision + history.length,
      view: {
        ...sicht.view,
        roundIndex: history.length,
        history,
        round: { ...sicht.view.round!, ...runde },
      },
      legalActions: [],
      currentActor: 1,
    },
  } as TableConnection<WizardGameView>;
}

const LETZTER = {
  winnerSeat: 3,
  played: [
    { seat: 1, card: k(41, 'S', '4') },
    { seat: 2, card: k(42, 'S', '9') },
    { seat: 3, card: k(43, 'Z', '2') },
    { seat: 0, card: k(44, 'S', '13') },
  ],
};

const VORHER = GESCHICHTE.slice(0, 3);
const NACHHER = [...VORHER, { ...GESCHICHTE[3]!, letzterStich: LETZTER }];

/** Mitten in Runde 4: ein Stich liegt, die letzte Karte fehlt noch. */
const MITTEN: Partial<WizardRoundView> = {
  roundNumber: 4,
  handSize: 4,
  currentTrick: LETZTER.played.slice(0, 3),
  lastTrick: { winnerSeat: 0, played: [] },
};

/** Gleich danach: Runde 5 ist gegeben, noch kein Stich, Ansage laeuft. */
const NEU: Partial<WizardRoundView> = {
  phase: 'bidding',
  roundNumber: 5,
  handSize: 5,
  currentTrick: [],
  lastTrick: null,
  tricks: { 0: 0, 1: 0, 2: 0, 3: 0 },
  bids: {},
};

function tisch(v: TableConnection<WizardGameView>): React.JSX.Element {
  return (
    <ZaubererTisch
      tableId="probe"
      deck={deckForGame('wizard', null)}
      szene="stube"
      onShowProfile={nichts}
      onLeave={nichts}
      verbindung={v}
    />
  );
}

const stichKarten = (c: HTMLElement): number => c.querySelectorAll('.doko-trick-card').length;
const blattDa = (): boolean => screen.queryByText('Runde 4 abgerechnet') !== null;

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom kennt kein matchMedia. Reduzierte Bewegung: kein Austeilen und kein
  // Gleiten, nur das Liegenlassen - genau das, worum es hier geht.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: true, addEventListener: nichts, removeEventListener: nichts }),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Zauberer: Rundenende', () => {
  it('zeigt den letzten Stich der Runde, bevor die Abrechnung kommt', () => {
    const { container, rerender } = render(tisch(verbindung(MITTEN, VORHER)));
    expect(stichKarten(container)).toBe(3);

    rerender(tisch(verbindung(NEU, NACHHER)));
    // Alle vier Karten liegen - auch der Zauberer, der den Stich nahm.
    expect(stichKarten(container)).toBe(4);
    expect(blattDa()).toBe(false);

    act(() => void vi.advanceTimersByTime(1100));
    expect(stichKarten(container)).toBe(0);
    expect(blattDa()).toBe(true);
  });

  it('auch der letzte Stich der Partie liegt, bevor der Endstand kommt', () => {
    const { container, rerender } = render(tisch(verbindung(MITTEN, VORHER)));
    const ende = verbindung(NEU, NACHHER);
    rerender(
      tisch({
        ...ende,
        view: {
          ...ende.view!,
          finished: true,
          view: { ...ende.view!.view, roundIndex: 15, finished: true, round: null },
        },
      } as TableConnection<WizardGameView>),
    );
    expect(stichKarten(container)).toBe(4);
    // Die Sicht zaehlt schon weiter; eine 16. Runde von 15 gibt es aber nicht.
    expect(container.querySelector('.doko-top-mid strong')?.textContent).toBe('Runde 15 / 15');
    act(() => void vi.advanceTimersByTime(1100));
    expect(stichKarten(container)).toBe(0);
    expect(container.querySelector('.doko-felt')).toBeNull();
  });

  it('der neue Trumpf bleibt verdeckt, bis Stich und Abrechnung weg sind', () => {
    const { container, rerender } = render(tisch(verbindung(MITTEN, VORHER)));
    const neu = verbindung({ ...NEU, trump: 'D', upcard: k(95, 'D', '6') }, NACHHER);
    rerender(tisch(neu));
    const karo = suitSymbol('D');
    const zeile = (): string => container.querySelector('.doko-top-mid')?.textContent ?? '';
    const plakette = (): string => container.querySelector('.wiz-trumpf-text')?.textContent ?? '';

    // Erst liegt der letzte Stich, dann das Blatt der alten Runde.
    expect(stichKarten(container)).toBe(4);
    expect(zeile()).not.toContain(karo);
    expect(plakette()).toBe('Trumpf');
    act(() => void vi.advanceTimersByTime(1100));
    expect(blattDa()).toBe(true);
    expect(zeile()).not.toContain(karo);
    expect(plakette()).toBe('Trumpf');

    act(() => void vi.advanceTimersByTime(10_000));
    expect(blattDa()).toBe(false);
    expect(zeile()).toContain(karo);
    expect(plakette()).toContain(karo);
  });

  it('der Knopf „Letzten Stich ansehen" zeigt zu Rundenbeginn den Stich der Vorrunde', () => {
    render(tisch(verbindung(NEU, NACHHER)));
    const knopf = screen.getByRole('button', { name: 'Letzten Stich ansehen' }) as HTMLButtonElement;
    expect(knopf.disabled).toBe(false);
  });

  it('das Abrechnungsblatt geht nach zehn Sekunden, auch wenn die Bots weiterspielen', () => {
    const { rerender } = render(tisch(verbindung(MITTEN, VORHER)));
    rerender(tisch(verbindung(NEU, NACHHER)));
    act(() => void vi.advanceTimersByTime(1100));
    expect(blattDa()).toBe(true);

    // Jede Bot-Ansage ist ein neuer Serverfunk. Vorher startete jeder davon
    // den Zehn-Sekunden-Timer des Blatts neu.
    for (let i = 1; i <= 4; i++) {
      act(() => void vi.advanceTimersByTime(3000));
      rerender(tisch(verbindung({ ...NEU, bids: Object.fromEntries([[i % 4, 0]]) }, NACHHER)));
    }
    expect(blattDa()).toBe(false);
  });
});
