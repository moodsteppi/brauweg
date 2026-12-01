import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { PasswortFeld } from './PasswortFeld';

afterEach(cleanup);

it('zeigt das Passwort auf Tippen und verbirgt es wieder', () => {
  render(<PasswortFeld aria-label="Passwort" defaultValue="geheim123456" />);
  const feld = screen.getByLabelText('Passwort') as HTMLInputElement;
  expect(feld.type).toBe('password');
  fireEvent.click(screen.getByRole('button', { name: 'Zeichen anzeigen' }));
  expect(feld.type).toBe('text');
  fireEvent.click(screen.getByRole('button', { name: 'Zeichen verbergen' }));
  expect(feld.type).toBe('password');
});
