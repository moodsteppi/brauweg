import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

/*
 * Die Zurück-Taste in der Kartenlobby: Sie führt in die Spielauswahl, aber
 * nicht mitten aus „Ein Handy für alle" (Tabro) heraus. Das läuft in der Lobby.
 */
vi.mock('./api', async () => {
  const echt = await vi.importActual<typeof import('./api')>('./api');
  return {
    ...echt,
    api: {
      ...echt.api,
      me: () => Promise.resolve({ id: 'konto-1', gast: false, themes: {}, entitlements: { staff: false } }),
      games: () => Promise.resolve([{ id: 'tabro', availability: 'playable' }]),
      defaults: () => Promise.resolve({ seatCounts: [4, 8], rounds: { '4': [2], '8': [4] }, config: {} }),
    },
    spielartenApi: { liste: () => Promise.resolve({ spielarten: [] }) },
  };
});
vi.mock('./klang', () => ({ musikAn: () => {}, spiele: () => {}, ladeVor: () => {} }));
vi.mock('./screens/GameSelect', () => ({
  GameSelect: ({ onPick }: { onPick: (gameId: string) => void }) => <button type="button" onClick={() => onPick('tabro')}>Tabro wählen</button>,
}));
vi.mock('./screens/Startbildschirm', async () => {
  const { useEffect } = await import('react');
  return { Startbildschirm: ({ onFertig }: { onFertig: () => void }) => { useEffect(onFertig, [onFertig]); return null; } };
});

import { App } from './App';
import { ZURUECK_EREIGNIS } from './zuruecktaste';

/** Drückt die Taste wie die App-Hülle; `true` heißt, jemand hat sie verarbeitet; bei `false` geht die Hülle selbst zurück. */
async function zurueck(): Promise<boolean> {
  let verarbeitet = false;
  await act(async () => { verarbeitet = !window.dispatchEvent(new Event(ZURUECK_EREIGNIS, { cancelable: true })); });
  return verarbeitet;
}

it('blättert aus der Lobby zurück, aber nicht aus dem Spiel an einem Handy', async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Tabro wählen' }));
  fireEvent.click(await screen.findByRole('button', { name: /Ein Handy für alle/ }, { timeout: 5000 }));
  fireEvent.click(await screen.findByRole('button', { name: 'Spiel starten' }, { timeout: 5000 }));
  fireEvent.click(screen.getByRole('button', { name: 'Los!' }));
  expect(await zurueck()).toBe(true);
  expect(screen.getByRole('timer')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
  await screen.findByRole('button', { name: /Ein Handy für alle/ });
  expect(await zurueck()).toBe(true);
  expect(await screen.findByRole('button', { name: 'Tabro wählen' })).toBeInTheDocument();
});
