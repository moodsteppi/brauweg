import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
afterEach(() => cleanup());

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
