import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { KalenderSicht } from '../api';
import { Adventskalender, KalenderKnopf, TagesTuer } from './Adventskalender';

/*
 * Der Dezember-Kalender: Die Tuer von heute geht erst auf Tippen auf, danach
 * fuehrt „Jetzt spielen" ins Spiel; spaetere Tuerchen verraten nichts.
 * Welche Tuer offen ist, sagt der Server — hier steht es fest in der Sicht.
 */

const SICHT: KalenderSicht = {
  aktiv: true,
  tag: 2,
  jahr: 2026,
  tueren: [
    { tag: 1, zustand: 'offen', spiel: 'golf' },
    { tag: 2, zustand: 'heute', spiel: 'cambio' },
    { tag: 3, zustand: 'morgen', spiel: 'mememory' },
    { tag: 4, zustand: 'zu' },
  ],
};

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/*
 * Eine Uhr, die den Abbau ueberlebt, feuert im Testlauf nach dem Ende der
 * Umgebung: „window is not defined“, gemeldet ausserhalb jedes Tests.
 *
 * Verfolgt wird genau die Uhr des Kalenders, erkannt an ihrer Dauer, statt
 * alle Uhren zu zaehlen: jsdoms localStorage stellt bei jedem Schreiben selbst
 * eine mit 0 ms (fuer das `storage`-Ereignis). Unter Node 22 (CI) lag die nach
 * dem Abbau noch da; ab Node 25 ersetzt vitest.setup.ts den Speicher, und der
 * Fehler war oertlich nicht zu sehen.
 */
it.each([
  ['Wackeln eines geschlossenen Tuerchens', 'Türchen 4', '.ak-wackel', 500],
  ['Film der Tuer von heute', 'Türchen 2 öffnen', '.ak-film-laeuft', 2500],
])('%s: die Uhr endet von selbst und wird beim Abbau abgeraeumt', async (_was, knopf, zeichen, dauer) => {
  const { api } = await import('../api');
  vi.spyOn(api, 'kalender').mockRejectedValue(new Error('offline'));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

  render(<Adventskalender sicht={SICHT} onZu={vi.fn()} onSpielen={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: knopf }));
  expect(document.querySelector(zeichen)).not.toBeNull();
  act(() => vi.advanceTimersByTime(dauer));
  expect(document.querySelector(zeichen)).toBeNull();
  cleanup();

  window.localStorage.clear();
  const gestellt = vi.spyOn(window, 'setTimeout');
  const geloescht = vi.spyOn(window, 'clearTimeout');
  try {
    render(<Adventskalender sicht={SICHT} onZu={vi.fn()} onSpielen={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: knopf }));
    const uhren = gestellt.mock.results.filter((_, i) => gestellt.mock.calls[i]![1] === dauer).map((r) => r.value);
    expect(uhren).toHaveLength(1);
    expect(geloescht).not.toHaveBeenCalledWith(uhren[0]);
    cleanup();
    expect(geloescht).toHaveBeenCalledWith(uhren[0]);
  } finally {
    // Hier und nicht als `restoreAllMocks` im afterEach: Das stellte nach JEDEM
    // weiteren Test noch einmal die falschen Uhren her, und `findBy…` hing.
    gestellt.mockRestore();
    geloescht.mockRestore();
  }
});

it('oeffnet die Tuer von heute erst auf Tippen und startet dann das Spiel', () => {
  const onSpielen = vi.fn();
  render(<Adventskalender sicht={SICHT} onZu={vi.fn()} onSpielen={onSpielen} />);
  expect(screen.queryByRole('button', { name: 'Jetzt spielen' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Türchen 2 öffnen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Jetzt spielen' }));
  expect(onSpielen).toHaveBeenCalledWith('cambio');
  // Gemerkt: beim naechsten Oeffnen steht die Tuer schon offen.
  cleanup();
  render(<Adventskalender sicht={SICHT} onZu={vi.fn()} onSpielen={onSpielen} />);
  expect(screen.getByRole('button', { name: 'Jetzt spielen' })).toBeTruthy();
});

it('neckt mit morgen und laesst geschlossene Tuerchen zu', () => {
  const onSpielen = vi.fn();
  render(<Adventskalender sicht={SICHT} onZu={vi.fn()} onSpielen={onSpielen} />);
  expect(screen.getByText('Morgen kommt …')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Türchen 4' }));
  fireEvent.click(screen.getByRole('button', { name: 'Türchen 3' }));
  expect(onSpielen).not.toHaveBeenCalled();
  // Ein offenes Tuerchen fuehrt direkt ins Spiel.
  fireEvent.click(screen.getByRole('button', { name: /^Türchen 1:/ }));
  expect(onSpielen).toHaveBeenCalledWith('golf');
});

it('der Knopf zeigt das heutige Tuerchen und „neu", bis es aufgemacht ist', () => {
  render(<KalenderKnopf sicht={SICHT} onOeffne={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Adventskalender, Türchen 2' }).textContent).toContain('neu');
  cleanup();
  window.localStorage.setItem('brauweg.kalender.gesehen', '2');
  render(<KalenderKnopf sicht={SICHT} onOeffne={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Adventskalender, Türchen 2' }).textContent).not.toContain('neu');
});

it('vor dem 1. Dezember: kein heute, Countdown auf das erste Tuerchen', () => {
  const vorher: KalenderSicht = { ...SICHT, tag: 0, tueren: [{ tag: 1, zustand: 'morgen', spiel: 'golf' }, { tag: 2, zustand: 'zu' }] };
  render(<Adventskalender sicht={vorher} onZu={vi.fn()} onSpielen={vi.fn()} />);
  expect(screen.getByText('Am 1. Dezember geht’s los')).toBeTruthy();
});

it('beim App-Start: Türchen öffnen, dann „Jetzt spielen" oder „Weiter zum Hauptmenü"', () => {
  const onSpielen = vi.fn();
  const onZu = vi.fn();
  render(<TagesTuer tuer={{ tag: 2, zustand: 'heute', spiel: 'browort' }} onZu={onZu} onSpielen={onSpielen} onKalender={vi.fn()} />);
  expect(screen.getByText('Hey, dein Türchen wartet!')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Türchen 2 öffnen' }));
  // Solo-Teile tragen ihren eigenen Namen, nicht „game.browort".
  expect(screen.getByRole('heading', { name: 'Browort' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Weiter zum Hauptmenü' }));
  expect(onZu).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Jetzt spielen' }));
  expect(onSpielen).toHaveBeenCalledWith('browort');
});

it('Belohnung: nach dem Sieg abholen, danach „Abgeholt" (Tom, 01.12.2026)', async () => {
  const { api } = await import('../api');
  window.localStorage.setItem('brauweg.kalender.gesehen', '2');
  const mitSieg: KalenderSicht = {
    ...SICHT,
    tueren: [
      { tag: 1, zustand: 'offen', spiel: 'golf', belohnung: { stueck: 'hut-doktorhut', zustand: 'offen' } },
      { tag: 2, zustand: 'heute', spiel: 'cambio', belohnung: { stueck: 'brille-monokel', zustand: 'gewonnen' } },
    ],
  };
  const abgeholt: KalenderSicht = {
    ...mitSieg,
    tueren: [mitSieg.tueren[0]!, { ...mitSieg.tueren[1]!, belohnung: { stueck: 'brille-monokel', zustand: 'abgeholt' } }],
  };
  const holen = vi.spyOn(api, 'kalenderBelohnung').mockResolvedValue(abgeholt);
  vi.spyOn(api, 'kalender').mockRejectedValue(new Error('offline'));
  const onNeu = vi.fn();
  render(<Adventskalender sicht={mitSieg} onZu={vi.fn()} onSpielen={vi.fn()} onNeu={onNeu} />);
  // Noch nicht gewonnen: als 🎁 an der Kachel des früheren Türchens.
  expect(screen.getByLabelText('Belohnung: einmal gewinnen')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Abholen 🎁' }));
  expect(holen).toHaveBeenCalledWith('cambio');
  expect(await screen.findByText('Abgeholt ✓')).toBeTruthy();
  expect(onNeu).toHaveBeenCalledWith(abgeholt);
});
