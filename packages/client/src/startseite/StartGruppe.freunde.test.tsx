import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { probeKonto } from '../screens/probe-konto';
import { StartGruppe, hatLangesWort } from './StartGruppe';

/*
 * Freunde, Einladen, Modus wählen (UI-Durchsicht 23.12.2026): was sich ohne
 * Layout prüfen lässt. Breiten und Trefferflächen kennt jsdom nicht.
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

function zeige(): void {
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
}

it('eine Suche ohne Treffer sagt das und lässt sich mit einem Tipp leeren', () => {
  zeige();
  fireEvent.click(screen.getByRole('button', { name: 'Modus ändern' }));
  expect(screen.queryByText('Kein Spiel gefunden')).toBeNull();
  const suche = document.querySelector<HTMLInputElement>('.sg-spielsuche')!;
  fireEvent.change(suche, { target: { value: 'qqqq' } });
  expect(screen.getByText('Kein Spiel gefunden')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Suche leeren' }));
  expect(suche.value).toBe('');
  expect(screen.queryByText('Kein Spiel gefunden')).toBeNull();
  expect(document.querySelectorAll('.sg-modus-kachel').length).toBeGreaterThan(5);
});

it('beim Einladen steht „Offline“ je Freund nur einmal', () => {
  zeige();
  fireEvent.click(screen.getAllByRole('button', { name: 'Freund einladen' })[0]!);
  const offline = [...document.querySelectorAll('.sg-freund[data-status="offline"]')];
  expect(offline.length).toBeGreaterThan(0);
  for (const zeile of offline) expect(zeile.textContent!.match(/offline/gi)).toHaveLength(1);
});

it('der Name steht in einer eigenen Spanne, damit nur er gekürzt wird und nicht die Stufe', () => {
  zeige();
  fireEvent.click(screen.getAllByRole('button', { name: 'Freund einladen' })[0]!);
  const name = document.querySelector('.sg-freund-name')!;
  expect(name.getAttribute('title')).toBe(name.textContent);
  expect(name.querySelector('.sg-stufe')).toBeNull();
  expect(name.parentElement!.querySelector('.sg-stufe')).toBeTruthy();
});

it('ein Kacheltitel wird nur kleiner, wenn ein einzelnes Wort zu lang ist', () => {
  expect(hatLangesWort('Kartenmanufaktur')).toBe(true);
  for (const name of ['Göttingen Raid', 'BroTanks Online', 'Bro Ice Clash', 'Pinguin-Kegeln', 'Kartrennen']) expect(hatLangesWort(name)).toBe(false);
  zeige();
  fireEvent.click(screen.getByRole('button', { name: 'Modus ändern' }));
  const klein = [...document.querySelectorAll('.sg-modus-kachel strong[data-langer-name]')].map((e) => e.textContent);
  expect(klein).toEqual(['Kartenmanufaktur']);
});
