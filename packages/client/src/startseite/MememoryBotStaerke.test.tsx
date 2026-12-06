import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { MememoryBotStaerke } from './MememoryBotStaerke';

afterEach(() => cleanup());

it('steht ohne Wahl auf „Schwer“ und schreibt die Wahl als botStufe in die config', () => {
  const onConfig = vi.fn();
  render(<MememoryBotStaerke config={{ spalten: 4, zeilen: 6 }} onConfig={onConfig} />);
  expect(screen.getByRole('radio', { name: 'Schwer' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getAllByRole('radio')).toHaveLength(4);
  fireEvent.click(screen.getByRole('radio', { name: 'Experte' }));
  expect(onConfig).toHaveBeenCalledWith({ spalten: 4, zeilen: 6, botStufe: 'experte' });
});

it('zeigt eine gewaehlte Stufe an', () => {
  render(<MememoryBotStaerke config={{ botStufe: 'leicht' }} onConfig={() => {}} />);
  expect(screen.getByRole('radio', { name: 'Leicht' })).toHaveAttribute('aria-checked', 'true');
});
