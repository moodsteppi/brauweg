import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

/*
 * Das Emote-Rad in der App: Der Shop dort verkauft keine Emotes, also darf
 * das Rad nicht dorthin schicken (Apple Guideline 2.1). Dieselbe Weiche wie
 * bei den Zurufen am Tisch, siehe `tisch/zuruf-weg.ts`.
 */

const lage = vi.hoisted(() => ({ app: true, art: 'probe' as 'pruefe' | 'probe' }));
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
  useEchteGruppe: () => ({ art: lage.art, abruf: null, neu: vi.fn(), setze: vi.fn() }),
}));

// Zuerst: `api` und `umfang` laden sich gegenseitig, andersherum fehlt beim Laden eine Hälfte.
import '../umfang';
import { t } from '../i18n';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';
import { api, ApiError, gruppeApi } from '../api';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  lage.art = 'probe';
});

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

it.each([
  ['App, erste Antwort steht aus', true, 'pruefe', 'sg.meldung.verbindet'],
  ['App, Server nicht zu erreichen', true, 'probe', 'sg.meldung.verbindung'],
  ['Webseite, erste Antwort steht aus', false, 'pruefe', null],
  ['Webseite, Server nicht zu erreichen', false, 'probe', null],
] as const)('„Spielen“ ohne Antwort vom Server (%s): in der App ein Satz, auf der Webseite der Countdown', (_name, app, art, satz) => {
  lage.app = app;
  lage.art = art;
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  const knopf = document.querySelector<HTMLButtonElement>('.sg-spielen')!;
  fireEvent.click(knopf);
  expect(knopf.hasAttribute('data-countdown')).toBe(!app);
  for (const s of ['sg.meldung.verbindet', 'sg.meldung.verbindung']) expect(screen.queryAllByText(t(s))).toHaveLength(s === satz ? 1 : 0);
});

it.each([
  ['ein falscher Code', new ApiError('codeUnbekannt', 'error.codeUnbekannt', 404), 'sg.meldung.codeUnbekannt'],
  ['ein Netzfehler', new TypeError('Failed to fetch'), 'sg.meldung.verbindung'],
] as const)('Gruppencode: %s bekommt seinen eigenen Satz', async (_name, fehler, satz) => {
  lage.app = true;
  const beitreten = vi.spyOn(gruppeApi, 'beitreten').mockRejectedValue(fehler);
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Freund einladen' })[0]!);
  const feld = screen.getByRole('textbox', { name: t('sg.code.eingeben') });
  fireEvent.change(feld, { target: { value: 'ABCDE' } });
  await act(async () => { fireEvent.submit(feld.closest('form')!); });
  expect(beitreten).toHaveBeenCalledWith('ABCDE');
  // Über dem offenen Blatt liegt ein Abbild der Zeile, darum steht sie zweimal da.
  expect(screen.getAllByText(t(satz)).length).toBeGreaterThan(0);
});

it('die Namenssuche unterscheidet einen Netzfehler von „niemand gefunden“', async () => {
  lage.app = true;
  const suchen = vi.spyOn(api, 'searchPlayers').mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue([]);
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  fireEvent.click(screen.getAllByRole('button', { name: t('sg.freunde') })[0]!);
  const seite = within(screen.getByRole('dialog', { name: t('sg.freunde') }));
  fireEvent.click(seite.getByRole('button', { name: t('sg.freunde.reiterNeu') }));
  const feld = seite.getByRole('textbox', { name: t('sg.neu.nameSuchen') });
  fireEvent.change(feld, { target: { value: 'Tom' } });
  await waitFor(() => expect(seite.getByText(t('sg.meldung.verbindung'))).toBeInTheDocument(), { timeout: 10_000 });
  expect(seite.queryByText(t('sg.neu.niemand'))).toBeNull();
  fireEvent.change(feld, { target: { value: 'Toma' } });
  await waitFor(() => expect(seite.getByText(t('sg.neu.niemand'))).toBeInTheDocument(), { timeout: 10_000 });
  expect(seite.queryByText(t('sg.meldung.verbindung'))).toBeNull();
  expect(suchen).toHaveBeenCalledTimes(2);
});
