import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das Ende am Zauberer-Tisch: zu Ende gespielt, abgebrochen, wieder geöffnet.
 */
const klang = vi.hoisted(() => ({ spiele: vi.fn() }));
vi.mock('../klang', async (original) => ({
  ...(await original<typeof import('../klang')>()),
  spiele: klang.spiele,
}));
vi.mock('../api', () => ({
  api: {
    shop: () => Promise.resolve({ tischware: [] }),
    pauseTable: () => Promise.resolve(),
    resumeTable: () => Promise.resolve(),
  },
}));

import { deckForGame } from '../decks';
import { t } from '../i18n';
import { GESCHICHTE, verbindungFuer } from '../proben/zauberer/faelle';
import type { Card, PartyMessage, ViewMessage, WizardGameView, WizardRoundView } from '../protocol';
import type { TableConnection } from '../useTable';
import { ZaubererTisch } from './WizardTable';

type Leitung = TableConnection<WizardGameView>;

const k = (id: number, suit: string, rank: string): Card => ({ id, suit, rank }) as Card;
const nichts = (): void => undefined;

const STICH = {
  winnerSeat: 3,
  played: [
    { seat: 1, card: k(41, 'S', '4') },
    { seat: 2, card: k(42, 'S', '9') },
    { seat: 3, card: k(43, 'Z', '2') },
    { seat: 0, card: k(44, 'S', '13') },
  ],
};

/** Ich bin Sitz 0. */
function leitung(
  spiel: Partial<WizardGameView>,
  sicht: Partial<ViewMessage<WizardGameView>> = {},
  standings: PartyMessage['standings'] = [],
): Leitung {
  const basis = verbindungFuer('spiel');
  return {
    ...basis,
    party: { ...basis.party!, standings },
    view: { ...basis.view!, ...sicht, view: { ...basis.view!.view, ...spiel } },
  };
}

const runde = (teil: Partial<WizardRoundView>): WizardRoundView => ({
  ...verbindungFuer('spiel').view!.view.round!,
  ...teil,
});

/** Die letzte Karte der ersten Runde fehlt noch. */
const ERSTE_RUNDE = leitung({
  roundIndex: 0,
  history: [],
  round: runde({ roundNumber: 1, handSize: 1, currentTrick: STICH.played.slice(0, 3), lastTrick: null, isMyTurn: false }),
});

/** Sitz 2 ist gegangen: Nach der ersten Runde ist Schluss, gegeben ist die zweite schon. */
const ABGEBROCHEN = leitung(
  {
    roundIndex: 1,
    history: [{ ...GESCHICHTE[0]!, letzterStich: STICH }],
    round: runde({
      phase: 'bidding',
      roundNumber: 2,
      handSize: 2,
      currentTrick: [],
      lastTrick: null,
      tricks: { 0: 0, 1: 0, 2: 0, 3: 0 },
      bids: {},
      isMyTurn: true,
    }),
  },
  { finished: true, leftSeats: [2] },
);

function tisch(verbindung: Leitung): React.JSX.Element {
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

const endstand = (): Element | null => document.querySelector('.doko-standings');
const klaenge = (): unknown[] => klang.spiele.mock.calls.flat();

beforeEach(() => {
  vi.useFakeTimers();
  klang.spiele.mockReset();
  // jsdom kennt kein matchMedia. Volle Bewegung: Nur dann wird ausgeteilt.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false, addEventListener: nichts, removeEventListener: nichts }),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Zauberer: Partieende', () => {
  it('nennt nach einem Ausstieg den Grund und nur die gespielten Runden', () => {
    const { rerender } = render(tisch(ERSTE_RUNDE));
    rerender(tisch(ABGEBROCHEN));
    // Der letzte Stich liegt auch hier erst, dann gleitet er weg.
    expect(endstand()).toBeNull();
    act(() => void vi.advanceTimersByTime(1_000));
    act(() => void vi.advanceTimersByTime(500));
    expect(endstand()).not.toBeNull();
    expect(screen.getByText(t('tisch.ende.ausgestiegen'))).toBeTruthy();
    expect(screen.getByText(t('tisch.ende.eineRunde'))).toBeTruthy();
    // Kein Sieger, keine neue Runde: Nur der Stich wird noch eingezogen.
    expect(klaenge()).toEqual(['stich-ein']);
  });

  it('zeigt bei einem Abbruch mitten in der Runde gleich den Endstand', () => {
    const mitten = (teil: Partial<WizardRoundView>, sicht?: Partial<ViewMessage<WizardGameView>>): Leitung =>
      leitung(
        {
          roundIndex: 1,
          history: [GESCHICHTE[0]!],
          round: runde({ roundNumber: 2, handSize: 2, currentTrick: [], lastTrick: null, isMyTurn: true, ...teil }),
        },
        sicht,
      );
    const { rerender } = render(tisch(mitten({})));
    expect(endstand()).toBeNull();
    // Alle waren zu lange weg. In der Zwischenzeit ist noch ein Stich gefallen.
    rerender(tisch(mitten({ lastTrick: STICH }, { finished: true })));
    expect(endstand()).not.toBeNull();
    expect(screen.getByText(t('tisch.ende.vorzeitig'))).toBeTruthy();
  });

  it('klingt nicht noch einmal, wenn man den Endstand wieder öffnet', () => {
    const { rerender } = render(tisch({ ...ABGEBROCHEN, view: null, party: null }));
    rerender(tisch(ABGEBROCHEN));
    expect(endstand()).not.toBeNull();
    expect(klaenge()).toEqual([]);
  });

  it.each([
    ['sieg', 2, { 0: 90, 1: 80, 2: 10, 3: 20 }],
    ['sieg', 2, { 0: 80, 1: 80, 2: 10, 3: 20 }],
    ['niederlage', 1, { 0: 70, 1: 80, 2: 10, 3: 20 }],
  ])('wählt den Schlussklang (%s) nach der letzten Runde, nicht nach der alten Rangliste (Platz %i)', (erwartet, platz, scores) => {
    // Die Sicht kommt vor der Partienachricht: Die Rangliste ist noch die alte.
    const rangliste = [
      { seat: 0, points: 60, place: platz, left: false },
      { seat: 1, points: 60, place: 3 - platz, left: false },
    ];
    const { rerender } = render(tisch(leitung({ roundIndex: 14 }, {}, rangliste)));
    rerender(
      tisch(leitung({ roundIndex: 15, finished: true, round: null, scores }, { finished: true }, rangliste)),
    );
    expect(klaenge().filter((name) => name === 'sieg' || name === 'niederlage')).toEqual([erwartet]);
  });
});
