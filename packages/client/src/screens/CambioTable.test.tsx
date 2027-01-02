import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DECKS } from '../decks';
import type { Action, CambioRoundView } from '../protocol';
import { CambioTable } from './CambioTable';

const { useTable, send } = vi.hoisted(() => ({ useTable: vi.fn(), send: vi.fn() }));
vi.mock('../useTable', () => ({ useTable, useCountdown: () => null }));
vi.mock('../api', () => ({ api: { shop: async () => ({ tischware: [] }) } }));

function zustand(phase: string, legal: Action[], extra: Partial<CambioRoundView> = {}) {
  const hand = () => Array.from({ length: 4 }, (_, index) => ({ index, card: null }));
  const round: CambioRoundView = {
    phase, legal, seat: 0, seats: [0, 1], dealer: 1, rs: {},
    hands: { 0: hand(), 1: hand() }, stockCount: 40, topDiscard: { id: 1, suit: 'C', rank: '7' },
    drawn: null, pendingAction: null, lookedAt: null, turn: 0, isMyTurn: true,
    caller: null, afterCall: [], result: null, ...extra,
  };
  useTable.mockReturnValue({
    connected: true, emotes: {}, send,
    table: { seats: [{ seat: 0, displayName: 'Lina' }, { seat: 1, displayName: 'Kim' }] },
    view: { leftSeats: [], view: { round, roundIndex: 0, totalRounds: 4, scores: {}, history: [] } },
  });
}
const tisch = <CambioTable tableId="probe" deck={DECKS[0]!} szene="stube" onLeave={() => {}} onShowProfile={() => {}} />;
async function zeige() {
  await act(async () => { render(tisch); });
}
const klick = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const ziel = (name: string) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));

describe('Bedienung am Cambio-Tisch', () => {
  beforeEach(() => {
    send.mockReset();
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  });

  it('lässt die offene Karte erst nach Wahl des eigenen Platzes nehmen', async () => {
    const nehmen = { type: 'takeDiscard', seat: 0, index: 2 };
    zustand('turn', [nehmen, { type: 'drawStock', seat: 0 }]);
    await zeige();
    klick('Offene nehmen');
    expect(send).not.toHaveBeenCalled();
    expect(within(screen.getByRole('dialog')).queryByText('Kim')).toBeNull();
    ziel('Zurück');
    klick('Offene nehmen');
    ziel('Lina · Platz 3');
    expect(send).toHaveBeenCalledExactlyOnceWith(nehmen);
  });

  it('trennt das Behalten einer Aktionskarte vom Einsatz ihres Effekts', async () => {
    const swap = { type: 'swap', seat: 0, index: 0 };
    const discard = { type: 'discardDrawn', seat: 0 };
    zustand('decide', [swap, discard], { drawn: { id: 2, suit: 'S', rank: '9' }, drawnEffect: 'peekOther' });
    await zeige();
    klick('Karte behalten');
    ziel('Lina · Platz 1');
    expect(send).toHaveBeenLastCalledWith(swap);
    ziel('Zurück');
    klick('Abwerfen & fremde ansehen');
    expect(send).toHaveBeenLastCalledWith(discard);
  });

  it('führt einen Blindtausch erst nach zwei verschiedenen Plätzen aus', async () => {
    const action = { type: 'resolveAction', seat: 0, targets: [{ seat: 0, index: 1 }, { seat: 1, index: 3 }] };
    zustand('action', [action], { pendingAction: 'blindSwap' });
    await zeige();
    ziel('Kim · Platz 4');
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('Kim · Platz 4 gewählt');
    ziel('Kim · Platz 4');
    expect(send).not.toHaveBeenCalled();
    ziel('Kim · Platz 4');
    ziel('Lina · Platz 2');
    expect(send).toHaveBeenCalledExactlyOnceWith(action);
  });

  it.each([
    ['peekOwn', 0, 'Lina', 'Kim'],
    ['peekOther', 1, 'Kim', 'Lina'],
  ] as const)('zeigt bei %s nur die erlaubte Hand zur Auswahl', async (effekt, seat, name, andere) => {
    const action = { type: 'resolveAction', seat: 0, targets: [{ seat, index: 1 }] };
    zustand('action', [action], { pendingAction: effekt });
    await zeige();
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: andere + ' · Platz 2' })).toBeNull();
    ziel(name + ' · Platz 2');
    expect(send).toHaveBeenCalledExactlyOnceWith(action);
  });

  it('zeigt beim Spiegeltausch die angesehene Karte und den erlaubten Platz', async () => {
    const skip = { type: 'skipAction', seat: 0 };
    const hand = Array.from({ length: 4 }, (_, index) => ({ index, card: null }));
    zustand('action', [skip, { type: 'resolveAction', seat: 0, targets: [{ seat: 0, index: 2 }] }], {
      pendingAction: 'lookAndSwap', lookedAt: { seat: 1, index: 2 },
      hands: { 0: hand, 1: hand.map(s => s.index === 2 ? { ...s, card: { id: 3, suit: 'H', rank: '7' } } : s) },
    });
    await zeige();
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('Herz 7')).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Lina · Platz 1' })).toBeDisabled();
    ziel('Nicht tauschen');
    expect(send).toHaveBeenCalledExactlyOnceWith(skip);
  });
});
