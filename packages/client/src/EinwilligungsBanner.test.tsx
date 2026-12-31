import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/*
 * Das Banner in der App: Sie laeuft bis zum Update-Tag gegen die alte
 * Produktion. Die kennt die Nutzungsanalyse nicht, und ihr Datenschutztext
 * auch nicht — dort darf die App nicht danach fragen.
 */
vi.mock('./laufzeit', async (original) => ({
  ...(await original<typeof import('./laufzeit')>()),
  inApp: true,
}));

import { analyseEinrichten, analyseWaehlen } from './analyse';
import { api } from './api';
import { EinwilligungsBanner } from './EinwilligungsBanner';
import { Rechtliches } from './screens/Auth';

const einstellungen = (): HTMLElement | null => screen.queryByRole('button', { name: 'Datenschutz-Einstellungen' });

async function starte(antwort: Promise<{ ok: true; analyse?: boolean }>): Promise<void> {
  vi.spyOn(api, 'gesundheit').mockReturnValue(antwort);
  render(
    <>
      <EinwilligungsBanner />
      <Rechtliches />
    </>,
  );
  await act(async () => {
    analyseEinrichten('direkt');
    await antwort.catch(() => undefined);
  });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

it('ohne Antwort des Servers fragt die App nicht', async () => {
  await starte(Promise.reject(new Error('kein Netz')));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(einstellungen()).toBeNull();
});

it('gegen einen alten Server fragt die App nicht und bietet nichts an', async () => {
  await starte(Promise.resolve({ ok: true }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(einstellungen()).toBeNull();
});

it('sagt der Server die Nutzungsanalyse zu, erscheint das Banner', async () => {
  await starte(Promise.resolve({ ok: true, analyse: true }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ablehnen' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  // Die Wahl bleibt aenderbar.
  fireEvent.click(einstellungen()!);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  act(() => analyseWaehlen('nein'));
});

it('wer schon gewaehlt hat, kommt auch dann an seine Wahl', async () => {
  analyseWaehlen('nein');
  await starte(Promise.resolve({ ok: true }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(einstellungen()).not.toBeNull();
});
