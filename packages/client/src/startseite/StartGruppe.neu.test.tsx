import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { Modus } from './lobby';
import { ModusBlatt } from './StartGruppe';

/*
 * Abschnitt „Neu“ im Blatt „Modus wählen“ (Niklas, 31.12.2026). Mit der neuen
 * Startseite ist dieses Blatt die Spieleliste; der Reiter „Spiele“ zeigt dort
 * nur noch BroRemote (SpieleNeu.schuhkarton.test.tsx prüft die alte Liste).
 */

const GOLF: Modus = { spiel: 'golf', name: 'Golf', kategorie: 'denken', ziel: 'solo', min: 1, max: 4 };
const FELDHERR: Modus = { spiel: 'feldherr', name: 'Feldherr', kategorie: 'echtzeit', ziel: 'solo', min: 1, max: 2 };
const SCHUHKARTON: Modus = { spiel: 'schuhkarton', name: 'Schuhkarton', kategorie: 'echtzeit', ziel: '/schuhkarton', min: 1, max: 8 };

function zeige(katalog: readonly Modus[]): void {
  render(<ModusBlatt fehler="" katalog={katalog} gruppe={1} modus={{ spiel: 'golf' }} gedaechtnis={{}} auffuellen="bots" onWahl={vi.fn()} onZu={vi.fn()} />);
}
const namen = (wurzel: ParentNode): string[] => [...wurzel.querySelectorAll('.sg-modus-kachel strong')].map((e) => e.textContent ?? '');
const ueberschriften = (): string[] => [...document.querySelectorAll('.sg-listen-titel')].map((e) => e.textContent ?? '');
afterEach(cleanup);

it('unter „Alle“ steht der Schuhkarton ganz oben in „Neu“ und nur dort', () => {
  zeige([GOLF, FELDHERR, SCHUHKARTON]);
  expect(namen(screen.getByRole('region', { name: 'Neu' }))).toEqual(['Schuhkarton']);
  expect(namen(document)).toEqual(['Schuhkarton', 'Golf', 'Feldherr']);
  // Ohne zweite Überschrift sähe die Liste darunter aus, als wäre sie auch neu.
  expect(ueberschriften()).toEqual(['Neu', 'Alle Spiele']);
});

it('die Kachel in „Neu“ wählt das Spiel wie jede andere', () => {
  zeige([GOLF, SCHUHKARTON]);
  fireEvent.click(screen.getByRole('button', { name: /^Schuhkarton/ }));
  expect(document.querySelector('.sg-modus-name strong')).toHaveTextContent('Schuhkarton');
});

it('unter „Echtzeit“ und beim Suchen steht er in der Liste, ohne „Neu“', () => {
  zeige([GOLF, FELDHERR, SCHUHKARTON]);
  fireEvent.click(screen.getByRole('button', { name: 'Echtzeit' }));
  expect(screen.queryByRole('region', { name: 'Neu' })).toBeNull();
  expect(namen(document)).toEqual(['Feldherr', 'Schuhkarton']);
  fireEvent.click(screen.getByRole('button', { name: 'Alle' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'schuh' } });
  expect(screen.queryByRole('region', { name: 'Neu' })).toBeNull();
  expect(namen(document)).toEqual(['Schuhkarton']);
});

it('ohne Schuhkarton im Angebot fehlt „Neu“', () => {
  zeige([GOLF, FELDHERR]);
  expect(screen.queryByRole('region', { name: 'Neu' })).toBeNull();
  expect(namen(document)).toEqual(['Golf', 'Feldherr']);
  expect(ueberschriften()).toEqual([]);
});
