import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

/*
 * Das Emote-Rad in der App: Der Shop dort verkauft keine Emotes, also darf
 * das Rad nicht dorthin schicken (Apple Guideline 2.1). Dieselbe Weiche wie
 * bei den Zurufen am Tisch, siehe `tisch/zuruf-weg.ts`.
 */

const lage = vi.hoisted(() => ({ app: true, art: 'probe' as 'pruefe' | 'probe' | 'echt', abruf: null as object | null }));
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
  useEchteGruppe: () => ({ art: lage.art, abruf: lage.abruf, neu: vi.fn(), setze: vi.fn() }),
}));

// Zuerst: `api` und `umfang` laden sich gegenseitig, andersherum fehlt beim Laden eine Hälfte.
import '../umfang';
import { t } from '../i18n';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';
import { api, ApiError, gruppeApi, spielartenApi } from '../api';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  lage.art = 'probe';
  lage.abruf = null;
});

/** Eine Gruppe nur mit einem selbst, in der am Server Doppelkopf eingestellt ist. */
const ANDERES_SPIEL = {
  gruppe: {
    id: 'g1',
    code: 'ABCD',
    fuehrt: 'k1',
    ich: 'k1',
    mitglieder: [{ id: 'k1', name: 'Pippin', bereit: true, online: true, emote: null, skin: null }],
    modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' },
    tisch: null,
    suche: null,
  },
  einladungen: [],
  freunde: [],
  clan: null,
};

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
  ['in der App ein Hinweis', true],
  ['auf der Webseite der Countdown', false],
])('„Spielen“ ohne Antwort vom Server: %s', (_name, app) => {
  lage.app = app;
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  const knopf = document.querySelector<HTMLButtonElement>('.sg-spielen')!;
  fireEvent.click(knopf);
  expect(knopf.hasAttribute('data-countdown')).toBe(!app);
  expect(screen.queryAllByText(t('sg.meldung.verbindung'))).toHaveLength(app ? 1 : 0);
});

it.each([
  ['ist sie nach dem Countdown da, geht es los', 'echt', null, 1, 0],
  ['steht dort ein anderes Spiel, startet nichts von selbst', 'echt', ANDERES_SPIEL, 0, 0],
  ['bleibt sie aus, sagt die App das', 'pruefe', null, 0, 1],
] as const)('„Spielen“ vor der ersten Antwort: %s', async (_name, danach, abruf, starts, saetze) => {
  vi.useFakeTimers();
  lage.app = true;
  lage.art = 'pruefe';
  vi.spyOn(spielartenApi, 'liste').mockResolvedValue({ spielarten: [{ id: 'burghof', config: {} }] } as never);
  const start = vi.spyOn(gruppeApi, 'start').mockResolvedValue({ tisch: null, suche: null } as never);
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
  const knopf = document.querySelector<HTMLButtonElement>('.sg-spielen')!;
  fireEvent.click(knopf);
  expect(knopf.hasAttribute('data-countdown')).toBe(true);
  lage.art = danach;
  lage.abruf = abruf;
  await act(async () => { await vi.advanceTimersByTimeAsync(5100); });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  expect(knopf.hasAttribute('data-countdown')).toBe(false);
  expect(start).toHaveBeenCalledTimes(starts);
  expect(screen.queryAllByText(t('sg.meldung.verbindung'))).toHaveLength(saetze);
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
