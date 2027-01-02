import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

/*
 * Der Hinweis „Diese Partie ist vorbei" in der ganzen App: Er hängt an jedem
 * Tisch und führt in die Spielauswahl. Golf ist der Sonderfall — ein Tisch kann
 * den Bildschirm auf das andere Golf umgestellt haben, und das gilt nur für ihn.
 */
vi.mock('./api', async () => {
  const echt = await vi.importActual<typeof import('./api')>('./api');
  return {
    ...echt,
    api: {
      ...echt.api,
      me: () => Promise.resolve({ id: 'konto-1', gast: false, themes: {}, entitlements: { staff: false } }),
      games: () => Promise.resolve([{ id: 'golf', availability: 'playable' }]),
    },
  };
});
vi.mock('./klang', () => ({ musikAn: () => {}, spiele: () => {}, ladeVor: () => {} }));
vi.mock('./screens/GameSelect', () => ({
  GameSelect: ({ onResume }: { onResume: (gameId: string, tableId: string) => void }) => (
    <button type="button" onClick={() => onResume('golf', 't1')}>Weiterspielen</button>
  ),
}));
vi.mock('./screens/Startbildschirm', async () => {
  const { useEffect } = await import('react');
  return { Startbildschirm: ({ onFertig }: { onFertig: () => void }) => { useEffect(onFertig, [onFertig]); return null; } };
});
vi.mock('./screens/GolfNeu', () => ({
  GolfNeu: ({ startTisch, onAnderesGolf }: { startTisch: string; onAnderesGolf: (tisch: string) => void }) => (
    <button type="button" onClick={() => onAnderesGolf(startTisch)}>Golf neu</button>
  ),
}));
vi.mock('./screens/Golf', () => ({ Golf: () => <p>Golf alt</p> }));

import { App } from './App';
import { setzeSprachwahl } from './i18n';

it('führt vom beendeten Tisch in die Spielauswahl und stellt Golf wieder zurück', async () => {
  setzeSprachwahl('de');
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Weiterspielen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Golf neu' }, { timeout: 5000 }));
  await screen.findByText('Golf alt', undefined, { timeout: 5000 });

  act(() => {
    window.dispatchEvent(new CustomEvent('brauweg:partie-vorbei', { detail: { status: 'finished', mitSicht: true } }));
  });
  expect(screen.getByRole('dialog', { name: 'Diese Partie ist vorbei' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Zur Spielauswahl' }));

  fireEvent.click(await screen.findByRole('button', { name: 'Weiterspielen' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await screen.findByRole('button', { name: 'Golf neu' })).toBeInTheDocument();
});
