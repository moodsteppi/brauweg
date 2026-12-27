import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { api, gruppeApi, spielartenApi } from '../api';
import { setzeSprachwahl } from '../i18n';
import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';

/*
 * Tom, 27.12.2026: In der Gruppe ist niemand von selbst bereit, auch wer führt
 * nicht. Ohne Server (Probe): eingeladene Beispiel-Freunde sagen nach 1,8 s zu.
 */

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
  cleanup();
  setzeSprachwahl('de');
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const warte = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

function zuZweit(einladen: string, ladeEin: RegExp): void {
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  fireEvent.click(screen.getAllByRole('button', { name: einladen })[0]!);
  fireEvent.click(screen.getAllByRole('button', { name: ladeEin })[0]!);
  // Beitreten dauert je nach Status ein paar Sekunden, die Zusage folgt 1,8 s danach.
  warte(10_000);
}

it('die Führung muss selbst zusagen; dann läuft der Countdown, ein Tipp hält ihn an', () => {
  zuZweit('Freund einladen', /^Einladen/);
  expect(screen.getByText('1 von 2 bereit')).toBeTruthy();
  expect(screen.getByText('Bereit?')).toBeTruthy();
  expect(screen.queryByText('Alle bereit!')).toBeNull();
  fireEvent.click(document.querySelector('.sg-spielen')!);
  expect(screen.getByText('Alle bereit!')).toBeTruthy();
  expect(screen.getByRole('button', { name: /abbrechen/i })).toBeTruthy();
  fireEvent.click(document.querySelector('.sg-spielen')!);
  expect(screen.queryByText('Alle bereit!')).toBeNull();
  expect(screen.getByText('1 von 2 bereit')).toBeTruthy();
});

it('zeigt den Vorschlag eines Mitglieds als Blase und öffnet die Regeln', async () => {
  vi.useRealTimers();
  const sicht = {
    id: 'g1', code: 'AB2CD', ich: 'k1', fuehrt: 'k1', modus: { spiel: 'skat', art: null }, auffuellen: 'bots', countdownRest: null, tisch: null, suche: null,
    mitglieder: [
      { id: 'k1', name: 'Eisvogel', bereit: false, online: true, emote: null, skin: null },
      { id: 'k2', name: 'Tom', bereit: false, online: true, emote: null, skin: null, vorschlag: { nr: 3, spiel: 'doppelkopf', art: null, config: { deck: 'without9' }, auffuellen: 'online' } },
    ],
  };
  vi.spyOn(gruppeApi, 'abruf').mockResolvedValue({ gruppe: sicht, einladungen: [], freunde: [] } as never);
  vi.spyOn(api, 'games').mockRejectedValue(new Error('offline'));
  vi.spyOn(api, 'defaults').mockResolvedValue({ config: { deck: 'with9' } } as never);
  vi.spyOn(spielartenApi, 'liste').mockResolvedValue({ spielarten: [] } as never);
  const uebernehmen = vi.spyOn(gruppeApi, 'vorschlagUebernehmen').mockResolvedValue(sicht as never);
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /^Tom schlägt .* vor$/ }));
  expect(screen.getByRole('dialog', { name: /Tom schlägt vor/ })).toBeTruthy();
  expect(await screen.findByText('Ohne Neunen')).toBeTruthy();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' })); });
  expect(uebernehmen).toHaveBeenCalledWith('k2', 3);
});

it('dasselbe auf Englisch', () => {
  setzeSprachwahl('en');
  zuZweit('Invite a friend', /^Invite$/);
  expect(screen.getByText('1 of 2 ready')).toBeTruthy();
  expect(screen.getByText('Ready?')).toBeTruthy();
});

it('wer sich bereit meldet, sagt das mit einer Blase — man selbst nicht', () => {
  zuZweit('Freund einladen', /^Einladen/);
  expect(document.querySelectorAll('.sg-sprech')).toHaveLength(1);
  expect(document.querySelector('.sg-sprech')!.textContent).toContain('ist bereit!');
  warte(4000);
  expect(document.querySelector('.sg-sprech')).toBeNull();
  fireEvent.click(document.querySelector('.sg-spielen')!);
  expect(document.querySelector('.sg-sprech')).toBeNull();
});
