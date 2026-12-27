import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

/* Tabro: zwei gleichwertige Wege auf der Spielseite, der eine ganz ohne Server. */

vi.mock('../klang', () => ({ spiele: vi.fn(), ladeVor: vi.fn() }));
const createTable = vi.hoisted(() => vi.fn());
vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: {
      ...echt.api,
      games: () => Promise.resolve([{ id: 'tabro', availability: 'playable' }]),
      defaults: () => Promise.resolve({ seatCounts: [4, 8], rounds: { '4': [2], '8': [4] }, config: {} }),
      createTable,
    },
    spielartenApi: { liste: () => Promise.resolve({ spielarten: [] }) },
  };
});

import { Lobby } from './Lobby';

it('ein Clantisch bietet keine 100 Runden an, die das Modul ablehnt; andere Spiele schon', async () => {
  const { unmount } = render(<Lobby gameId="tabro" onEnter={vi.fn()} onBack={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Jeder mit seinem Handy/ }));
  fireEvent.click(await screen.findByRole('button', { name: /^Nur Clan/ }));
  expect(screen.getByRole('button', { name: /^Nur Clan/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('button', { name: '100' })).toBeNull();
  expect(document.body.textContent).not.toContain('100 Runden');
  unmount();

  render(<Lobby gameId="dreckbro" onEnter={vi.fn()} onBack={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Mit Freunden' }));
  fireEvent.click(await screen.findByRole('button', { name: /^Nur Clan/ }));
  expect(screen.getByRole('button', { name: '100' })).toBeInTheDocument();
  expect(document.body.textContent).toContain('bis 100 Runden');
});

it('beide Wege stehen da; „Ein Handy für alle" führt ohne Tisch in die Aufstellung und wieder zurück', async () => {
  const adresse = window.location.pathname;
  render(<Lobby gameId="tabro" onEnter={vi.fn()} onBack={vi.fn()} />);
  expect(await screen.findByRole('button', { name: /Jeder mit seinem Handy/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Ein Handy für alle/ }));
  expect(await screen.findByRole('button', { name: 'Spiel starten' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/tabro');
  expect(createTable).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Zurück' })); });
  expect(window.location.pathname).toBe(adresse);
  expect(screen.getByRole('button', { name: /Ein Handy für alle/ })).toBeInTheDocument();
});
