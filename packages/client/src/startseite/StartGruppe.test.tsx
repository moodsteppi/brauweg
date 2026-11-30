import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { probeKonto } from '../screens/probe-konto';
import { StartGruppe } from './StartGruppe';

/*
 * Die Klick-Probe der Startseite mit Gruppe: allein, einladen, beitreten,
 * Spielen. Die Freunde sind Beispiele (lobby.ts) — geprüft wird der Ablauf.
 */

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function zeige(): { onPick: ReturnType<typeof vi.fn> } {
  const onPick = vi.fn();
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={onPick} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  return { onPick };
}

it('steht allein mit zwei Plätzen zum Einladen da', () => {
  zeige();
  expect(screen.getAllByRole('button', { name: 'Freund einladen' })).toHaveLength(2);
  expect(screen.getByRole('button', { name: /Dein Pinguin/ })).toBeTruthy();
});

it('ein eingeladener Freund tritt bei und steht dann auf der Bühne', () => {
  zeige();
  fireEvent.click(screen.getAllByRole('button', { name: 'Freund einladen' })[0]!);
  expect(screen.getByRole('dialog', { name: 'In Gruppe einladen' })).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Einladen' })[0]!);
  act(() => {
    vi.advanceTimersByTime(4000);
  });
  expect(screen.getByText(/Robin ist der Gruppe beigetreten/)).toBeTruthy();
  expect(screen.getByRole('region', { name: /Gruppe 2 von 8/ })).toBeTruthy();
});

it('Spielen führt bei Golf in den Golf-Einstieg und von dort über die Golf-Reise ins Spiel', () => {
  const { onPick } = zeige();
  fireEvent.click(screen.getByRole('button', { name: /Spielen/ }));
  // Vorgabe ist Golf: erst die Kursauswahl mit Sternen.
  expect(screen.getByRole('radiogroup', { name: 'Kurs' })).toBeTruthy();
  // Allein geht es über die Golf-Reise (Story-Karte) ins Spiel.
  fireEvent.click(screen.getByRole('button', { name: /Golf-Reise/ }));
  expect(screen.getByRole('region', { name: 'Karte der Kurse' })).toBeTruthy();
  const spielen = screen.getAllByRole('button', { name: /Spielen/ });
  fireEvent.click(spielen[spielen.length - 1]!);
  expect(onPick).toHaveBeenCalledWith('golf');
});

it('Aufgaben und Belohnungen sind ein Knopf (Tom, 30.11.2026)', () => {
  zeige();
  expect(screen.getAllByRole('button', { name: /^Aufgaben und Belohnungen/ })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Belohnungen' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Tagesaufgaben' })).toBeNull();
});
