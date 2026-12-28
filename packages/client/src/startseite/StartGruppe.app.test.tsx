import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

/*
 * Das Emote-Rad in der App: Der Shop dort verkauft keine Emotes, also darf
 * das Rad nicht dorthin schicken (Apple Guideline 2.1). Dieselbe Weiche wie
 * bei den Zurufen am Tisch, siehe `tisch/zuruf-weg.ts`.
 */

const lage = vi.hoisted(() => ({ app: true }));
vi.mock('../laufzeit', async () => {
  const echt = await vi.importActual<typeof import('../laufzeit')>('../laufzeit');
  return {
    ...echt,
    get inApp() {
      return lage.app;
    },
    mitEdelsteinen: () => !lage.app,
  };
});
vi.mock('./echteGruppe', async (original) => ({
  ...(await original<typeof import('./echteGruppe')>()),
  useEchteGruppe: () => ({ art: 'probe', abruf: null, neu: vi.fn(), setze: vi.fn() }),
}));

import { t } from '../i18n';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';

afterEach(cleanup);

it.each([
  ['in der App ohne', true, 0],
  ['auf der Webseite mit', false, 1],
])('Emote-Rad %s Knopf in den Shop', (_name, app, zahl) => {
  lage.app = app;
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: t('sg.figur.ich') }));
  expect(screen.getByRole('dialog', { name: t('sg.emote.waehlen') })).toBeInTheDocument();
  expect(screen.queryAllByRole('button', { name: t('sg.emote.imShop') })).toHaveLength(zahl);
  expect(screen.queryAllByRole('button', { name: t('sg.emote.mehr') })).toHaveLength(zahl);
});

it.each([
  ['in der App ohne', true, 0],
  ['auf der Webseite mit', false, 1],
])('Emote-Rad %s Emote gegen Edelsteine', (_name, app, zahl) => {
  lage.app = app;
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: t('sg.figur.ich') }));
  const rad = screen.getByRole('dialog', { name: t('sg.emote.waehlen') });
  expect(rad.querySelectorAll('[data-preis]')).toHaveLength(zahl);
  // Die freien Emotes bleiben in beiden Fällen stehen.
  expect(screen.getByRole('button', { name: t('sg.emote.winken') })).toBeInTheDocument();
});

/*
 * Antwortet der Server (noch) nicht, zeigt die Webseite Beispiele. In der App
 * wären „Probe“ und erfundene Freunde ein Platzhalter (Guideline 2.1).
 */
it.each([
  ['in der App ohne', true, 0],
  ['auf der Webseite mit', false, 1],
])('ohne Antwort vom Server: %s Probe-Knopf und Beispiel-Freunde', (_name, app, zahl) => {
  lage.app = app;
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  expect(document.querySelectorAll('.sg-probe')).toHaveLength(zahl);
  expect(document.querySelectorAll('.sg-online')).toHaveLength(zahl);
  fireEvent.click(screen.getAllByRole('button', { name: t('sg.freunde') })[0]!);
  const seite = within(screen.getByRole('dialog', { name: t('sg.freunde') }));
  expect(seite.queryAllByText(t('sg.freunde.keine'))).toHaveLength(app ? 1 : 0);
});
