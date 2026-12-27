/*
 * Die Webseite ist ab 18, die App jugendfrei (Tom, 27.12.2026). Vor der
 * Antwort darf die App dahinter nicht einmal gebaut sein.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.resetModules();
  vi.doUnmock('./laufzeit');
});

async function zeige(inApp: boolean): Promise<void> {
  vi.resetModules();
  vi.doMock('./laufzeit', async (orig) => ({ ...(await orig<object>()), inApp }));
  const { Altersabfrage } = await import('./Altersabfrage');
  render(<Altersabfrage><p>Startseite</p></Altersabfrage>);
}

it('Webseite: erst nach dem Ja geht es weiter, und danach wird nicht mehr gefragt', async () => {
  await zeige(false);
  expect(screen.queryByText('Startseite')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Ja/ }));
  expect(screen.getByText('Startseite')).toBeTruthy();
  cleanup();
  await zeige(false);
  expect(screen.getByText('Startseite')).toBeTruthy();
});

it('Webseite: ein Nein lässt niemanden durch und wird nicht gemerkt', async () => {
  await zeige(false);
  fireEvent.click(screen.getByRole('button', { name: 'Nein' }));
  expect(screen.queryByText('Startseite')).toBeNull();
  expect(screen.queryByRole('button', { name: /Ja/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Zurück/ }));
  expect(screen.getByRole('button', { name: /Ja/ })).toBeTruthy();
  expect(localStorage.getItem('alter.bestaetigt')).toBeNull();
});

it('App: keine Abfrage', async () => {
  await zeige(true);
  expect(screen.getByText('Startseite')).toBeTruthy();
});
