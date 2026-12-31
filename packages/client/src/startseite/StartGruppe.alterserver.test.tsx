import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { GruppenAbruf, GruppenSicht, KalenderSicht } from '../api';
import { api, ApiError, gruppeApi, spielartenApi } from '../api';
import { probeKonto } from '../screens/probe-konto';
import { setzeNichtHier } from '../umfang';
import { Freundescode } from './Codekaesten';
import { StartGruppe } from './StartGruppe';

/*
 * Die App 1.4 läuft bis zum Update-Tag gegen die Produktion vom 07.12.2026.
 * Dort ist die Führung immer schon bereit, `bereit` startet nichts, und
 * Vorschläge und Freundescodes gibt es nicht. Erkannt wird sie daran, dass
 * `cup` in `/api/me` fehlt.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));

vi.mock('./echteGruppe', async (original) => {
  const echt = await original<typeof import('./echteGruppe')>();
  return {
    ...echt,
    useEchteGruppe: () => ({ art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: vi.fn() }),
  };
});

/** So kommt die Gruppe vom alten Server: k1 führt und steht ohne eigenes Zutun auf bereit. */
function gruppe(ich: 'k1' | 'k2', tomBereit: boolean, mehr: Partial<GruppenSicht> = {}): GruppenSicht {
  const sicht: GruppenSicht = {
    id: 'g1',
    code: 'ABCDE',
    fuehrt: 'k1',
    ich,
    mitglieder: [
      { id: 'k1', name: 'Eisvogel', bereit: true, online: true, emote: null, skin: null },
      { id: 'k2', name: 'Tom', bereit: tomBereit, online: true, emote: null, skin: null },
    ],
    modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' },
    tisch: null,
    suche: null,
    ...mehr,
  };
  stand.abruf = { gruppe: sicht, einladungen: [], freunde: [], clan: null };
  return sicht;
}

function zeige(): HTMLButtonElement {
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel', cup: undefined })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  return document.querySelector<HTMLButtonElement>('.sg-spielen')!;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  stand.abruf = null;
  setzeNichtHier(null);
});

it('ein Tipp der Führung startet, sobald die anderen bereit sind', async () => {
  const sicht = gruppe('k1', true);
  const start = vi.spyOn(gruppeApi, 'start').mockResolvedValue(sicht);
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(sicht);
  const knopf = zeige();
  expect(knopf.textContent).toContain('Bereit?');
  expect(screen.queryByText('Alle bereit')).toBeNull();
  await act(async () => { fireEvent.click(knopf); });
  expect(start).toHaveBeenCalledTimes(1);
  expect(bereit).not.toHaveBeenCalled();
});

it('fehlt noch jemand, sagt der Knopf das, statt ohne ihn zu starten', async () => {
  gruppe('k1', false);
  const start = vi.spyOn(gruppeApi, 'start');
  const knopf = zeige();
  await act(async () => { fireEvent.click(knopf); });
  expect(start).not.toHaveBeenCalled();
  expect(screen.getByText('Noch nicht alle in der Gruppe sind bereit.')).toBeTruthy();
});

it('auch hinter einem Kalendertürchen startet die Führung nicht ohne die anderen', async () => {
  // Hier zählt nur der Ablauf; `findBy…` braucht die echte Uhr.
  vi.useRealTimers();
  gruppe('k1', false);
  vi.spyOn(api, 'kalender').mockResolvedValue({
    aktiv: true,
    tag: 3,
    tueren: [
      { tag: 1, zustand: 'offen', spiel: 'doppelkopf' },
      { tag: 3, zustand: 'heute', spiel: 'skat' },
    ],
  } as KalenderSicht);
  vi.spyOn(api, 'games').mockRejectedValue(new Error('offline'));
  vi.spyOn(spielartenApi, 'liste').mockResolvedValue({ spielarten: [] } as never);
  const start = vi.spyOn(gruppeApi, 'start');
  zeige();
  fireEvent.click(await screen.findByRole('button', { name: 'Türchen 3 öffnen' }, { timeout: 20_000 }));
  fireEvent.click(await screen.findByRole('button', { name: 'Jetzt spielen' }));
  expect(await screen.findByText('Noch nicht alle in der Gruppe sind bereit.')).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
});

it('ruft „Alle bereit!“ nicht aus, wenn die Führung mit einer alten App ohne Zusagen gestartet hat', () => {
  gruppe('k1', false, { countdownRest: 4000 });
  zeige();
  expect(screen.queryByText('Alle bereit!')).toBeNull();
  expect(screen.getByText('1 von 2 bereit')).toBeTruthy();
});

it('wer nicht führt, wartet auf die Führung und kann kein Spiel vorschlagen', () => {
  gruppe('k2', true);
  const knopf = zeige();
  expect(knopf.textContent).toContain('Warte auf Eisvogel');
  expect((screen.getByRole('button', { name: 'Modus ändern' }) as HTMLButtonElement).disabled).toBe(true);
});

it('im Countdown verspricht der Knopf nur der Führung das Abbrechen', () => {
  gruppe('k2', true, { countdownRest: 4000 });
  const mitglied = zeige();
  expect(mitglied.disabled).toBe(true);
  expect(mitglied.textContent).not.toContain('Tippen zum Abbrechen');
  expect(screen.getByText('Alle bereit!')).toBeTruthy();
  // Mit ihrem Start hat auch die Führung zugesagt.
  expect(screen.getByText('Alle bereit')).toBeTruthy();
  cleanup();
  gruppe('k1', true, { countdownRest: 4000 });
  const fuehrung = zeige();
  expect(fuehrung.disabled).toBe(false);
  expect(fuehrung.textContent).toContain('Tippen zum Abbrechen');
});

it('geht nicht an den Tisch der Gruppe, wenn es das Spiel hier nicht gibt, und sagt es', () => {
  setzeNichtHier(['easypoker']);
  const onResume = vi.fn();
  const me = probeKonto({ displayName: 'Tom', cup: undefined });
  const seite = (): React.JSX.Element => (
    <StartGruppe me={me} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onResume={onResume} />
  );
  gruppe('k2', true);
  const { rerender } = render(seite());
  gruppe('k2', true, { tisch: { id: 't1', gameId: 'easypoker', nr: 1, teilnehmer: ['k1', 'k2'] } });
  rerender(seite());
  expect(onResume).not.toHaveBeenCalled();
  expect(screen.getByText('Dieses Spiel gibt es noch nicht.')).toBeTruthy();
  // Der nächste Tisch hat ein Spiel, das es hier gibt: Dorthin geht es wie immer.
  gruppe('k2', true, { tisch: { id: 't2', gameId: 'doppelkopf', nr: 2, teilnehmer: ['k1', 'k2'] } });
  rerender(seite());
  expect(onResume).toHaveBeenCalledWith('doppelkopf', 't2');
});

it('wählt die Führung ein Spiel, das es hier nicht gibt, steht kein anderes am Knopf, und niemand sagt zu', async () => {
  setzeNichtHier(['easypoker']);
  const bereit = vi.spyOn(gruppeApi, 'bereit');
  const me = probeKonto({ displayName: 'Tom', cup: undefined });
  const seite = (): React.JSX.Element => (
    <StartGruppe me={me} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />
  );
  gruppe('k2', false);
  const { rerender } = render(seite());
  const knopf = document.querySelector<HTMLButtonElement>('.sg-spielen')!;
  expect(knopf.textContent).toContain('Doppelkopf');
  gruppe('k2', false, { modus: { spiel: 'easypoker', art: null, auffuellen: 'online' } });
  rerender(seite());
  expect(knopf.textContent).toContain('Dieses Spiel fehlt hier');
  expect(knopf.textContent).not.toContain('Doppelkopf');
  // Auch die kleine Zeile darunter rechnete mit dem Ersatzspiel.
  expect(knopf.textContent).not.toContain('Mitspielersuche');
  expect(screen.getByText('wählt ein Spiel, das hier fehlt')).toBeTruthy();
  await act(async () => { fireEvent.click(knopf); });
  expect(bereit).not.toHaveBeenCalled();
  expect(screen.getByText('Dieses Spiel gibt es hier nicht. Bitte um ein anderes oder verlass die Gruppe.')).toBeTruthy();
});

// Der alte Server lässt die Zusage stehen, wenn die Führung das Spiel wechselt.
it('wer schon zugesagt hat, sieht es auch und kann die Zusage zurücknehmen', async () => {
  setzeNichtHier(['easypoker']);
  const sicht = gruppe('k2', true, { modus: { spiel: 'easypoker', art: null, auffuellen: 'online' } });
  const bereit = vi.spyOn(gruppeApi, 'bereit').mockResolvedValue(sicht);
  const knopf = zeige();
  expect(knopf.textContent).toContain('Dieses Spiel fehlt hier');
  await act(async () => { fireEvent.click(knopf); });
  expect(bereit).toHaveBeenCalledWith(false);
  // Der alte Server startet auch ohne Zusage. Nur Verlassen hilft, und das steht da.
  expect(screen.getByText('Dieses Spiel gibt es hier nicht. Bitte um ein anderes oder verlass die Gruppe.')).toBeTruthy();
});

it.each([['k2', 2], ['k1', 2], ['k1', 1]] as const)('auch in der Suche steht nur, dass es das Spiel hier nicht gibt (%s von %i)', (ich, anzahl) => {
  setzeNichtHier(['easypoker']);
  gruppe(ich, true, {
    mitglieder: gruppe(ich, true).mitglieder.slice(0, anzahl),
    modus: { spiel: 'easypoker', art: null, auffuellen: 'online' },
    suche: { gameId: 'easypoker', restMs: 15_000, suchende: 2 },
  });
  const knopf = zeige();
  expect(knopf.querySelector('small')?.textContent).toBe('Dieses Spiel fehlt hier');
  // Wer die Führung geerbt hat oder allein vom Web in die App wechselt, kann abbrechen, aber keinen Pokertisch mit Bots öffnen.
  expect(knopf.disabled).toBe(ich === 'k2');
  if (ich === 'k1') expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Gegen Bots spielen' }).disabled).toBe(true);
});

it.each([
  ['doppelkopf', '2 in der Gruppe · Doppelkopf'],
  ['easypoker', 'In einer Gruppe mit 2 Spielern'],
])('eine Einladung zu %s nennt nur ein Spiel, das es hier gibt', (modus, zeile) => {
  setzeNichtHier(['easypoker']);
  stand.abruf = {
    gruppe: null,
    einladungen: [{ id: 'e1', von: { id: 'k3', name: 'Ida', skin: null }, groesse: 2, modus }],
    freunde: [],
    clan: null,
  };
  zeige();
  expect(document.querySelector('.sg-einladung small')?.textContent).toBe(zeile);
});

it('ohne Freundescodes am Server fehlen beide Kästen, bei einem Netzfehler bleiben sie', async () => {
  const abruf = vi.spyOn(api, 'freundescode').mockRejectedValue(new ApiError('not_found', 'error.notFound', 404));
  await act(async () => { render(<Freundescode echt />); });
  expect(document.querySelector('.sg-codekasten')).toBeNull();
  cleanup();
  abruf.mockRejectedValue(new TypeError('Failed to fetch'));
  await act(async () => { render(<Freundescode echt />); });
  expect(document.querySelectorAll('.sg-codekasten')).toHaveLength(2);
});

it('antwortet der Server erst nach dem Öffnen, kommt der eigene Freundescode nach', async () => {
  const abruf = vi.spyOn(api, 'freundescode').mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue({ code: 'ABCD2345' });
  const { rerender } = render(<Freundescode echt verbunden={false} />);
  await act(async () => {});
  expect(screen.queryByText('ABCD-2345')).toBeNull();
  await act(async () => { rerender(<Freundescode echt verbunden />); });
  expect(screen.getByText('ABCD-2345')).toBeTruthy();
  expect(abruf).toHaveBeenCalledTimes(2);
});
