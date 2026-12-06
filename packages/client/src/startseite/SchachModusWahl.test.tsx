import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { SchachModusWahl } from './SchachModusWahl';

afterEach(cleanup);

const ALLE = ['schnell', 'fuenf', 'blitz', 'bullet', 'spezial', 'nebel', 'secretdame'];

it('Nebel-Schach und Secret Dame stehen als Modi wie beim Poker (Tom, 05.12.2026)', () => {
  const onWahl = vi.fn();
  render(<SchachModusWahl art="blitz" verfuegbar={ALLE} onWahl={onWahl} />);
  expect(screen.getByRole('radio', { name: 'Klassisch' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('radio', { name: 'Blitz' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(screen.getByRole('radio', { name: 'Nebel-Schach' }));
  expect(onWahl).toHaveBeenLastCalledWith('nebel');
  fireEvent.click(screen.getByRole('radio', { name: 'Secret Dame' }));
  expect(onWahl).toHaveBeenLastCalledWith('secretdame');
});

it('die Spezialmodi haben keine Zeitwahl, und was der Server nicht anbietet, ist gesperrt', () => {
  render(<SchachModusWahl art="nebel" verfuegbar={['schnell', 'blitz', 'bullet', 'nebel']} onWahl={() => {}} />);
  expect(screen.queryByRole('radiogroup', { name: 'Bedenkzeit' })).toBeNull();
  expect(screen.getByRole('radio', { name: /Secret Dame/ })).toBeDisabled();
});

it('5 Minuten steht als Bedenkzeit neben Schnell, Blitz und Bullet', () => {
  const onWahl = vi.fn();
  render(<SchachModusWahl art="schnell" verfuegbar={ALLE} onWahl={onWahl} />);
  fireEvent.click(screen.getByRole('radio', { name: '5 Minuten' }));
  expect(onWahl).toHaveBeenLastCalledWith('fuenf');
});
