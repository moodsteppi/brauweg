import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * BroChess allein gegen den Bot (Emile, 13.10.2026).
 *
 * Geprüft wird der Weg aus der Lobby: „Gegen Bots", Stärke wählen,
 * „Partie starten" — und dass der Tisch dabei so aufgemacht wird, wie es der
 * Server für einen Bot-Tisch braucht: freier Platz sofort mit Bot besetzt,
 * nicht in der öffentlichen Liste, mit der gewählten Stärke.
 *
 * Seit dem 28.11.2026 hat JEDES Lobby-Spiel „Gegen Bots" (Robin: Quick-Play,
 * Gegen Bots, Mit Freunden). Bis dahin stand hier „bietet den Weg nur bei
 * BroChess an"; jetzt steht dort, dass Spiele ohne Stärkewahl sofort einen
 * Bot-Tisch bekommen.
 */

const { createTable } = vi.hoisted(() => ({
  createTable: vi.fn(() => Promise.resolve({ id: 'bot-1' })),
}));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: {
      ...echt.api,
      tables: () => Promise.resolve([]),
      defaults: (gameId: string) =>
        Promise.resolve(
          gameId === 'brochess'
            ? { seatCounts: [2], rounds: { '2': [1] }, config: {} }
            : { seatCounts: [4, 5], rounds: { '4': [4, 8], '5': [5] }, config: {} },
        ),
      createTable,
    },
    spielartenApi: { liste: () => Promise.resolve({ spielarten: [] }) },
  };
});

import { Lobby } from './Lobby';

async function zeige(gameId: string): Promise<{ onEnter: ReturnType<typeof vi.fn> }> {
  const onEnter = vi.fn();
  render(<Lobby gameId={gameId} onEnter={onEnter} onBack={vi.fn()} />);
  await act(async () => {});
  return { onEnter };
}

describe('BroChess gegen den Bot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('startet eine Partie gegen den Bot mit der gewählten Stärke', async () => {
    const { onEnter } = await zeige('brochess');
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    fireEvent.click(screen.getByRole('button', { name: /^Anfänger/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Partie starten' }));
    await act(async () => {});
    expect(createTable).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId: 'brochess',
        seats: 2,
        rounds: 1,
        fillWithBots: true,
        visibility: 'on_request',
        botLevel: 'anfaenger',
      }),
    );
    expect(onEnter).toHaveBeenCalledWith('bot-1');
  });

  it('ein Spiel ohne Stärkewahl setzt sich sofort an einen Bot-Tisch', async () => {
    // Bis zum 30.11.2026 stand hier Skat; seitdem fragt Skat nach der Stärke
    // (siehe den Test darunter). Eiland kennt keine Stufen.
    const { onEnter } = await zeige('eiland');
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    await act(async () => {});
    expect(createTable).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'eiland', fillWithBots: true, visibility: 'on_request' }),
    );
    expect(onEnter).toHaveBeenCalledWith('bot-1');
  });

  it('Skat fragt nach der Stärke und startet ohne Wahl auf Genie', async () => {
    const { onEnter } = await zeige('skat');
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    await act(async () => {});
    expect(createTable).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Partie starten' }));
    await act(async () => {});
    expect(createTable).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'skat', fillWithBots: true, botLevel: 'genie' }),
    );
    expect(onEnter).toHaveBeenCalledWith('bot-1');
  });
});
