import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '../api';
import { TarnnameAbschnitt } from './TarnnameAbschnitt';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Tarnname in den Einstellungen', () => {
  it('bleibt für Nicht-Admins weg (Server antwortet 403)', async () => {
    vi.spyOn(api, 'tarnname').mockRejectedValue(new Error('403'));
    const { container } = render(<TarnnameAbschnitt />);
    await act(async () => { await Promise.resolve(); });
    expect(container.innerHTML).toBe('');
  });

  it('Admin: Häkchen schaltet kontoweit um und lädt die App neu', async () => {
    vi.spyOn(api, 'tarnname').mockResolvedValue({ an: false, eigene: ['Lotte'], name: 'Robin' });
    const setzen = vi.spyOn(api, 'tarnnameSetzen').mockImplementation(async (s) => ({ ...s, name: 'Lotte' }));
    const neuLaden = vi.fn();
    render(<TarnnameAbschnitt neuLaden={neuLaden} />);
    const haken = await screen.findByRole('checkbox', { name: /anderem Namen/ });
    expect(haken).not.toBeChecked();
    vi.useFakeTimers();
    await act(async () => { fireEvent.click(haken); });
    expect(setzen).toHaveBeenCalledWith({ an: true, eigene: ['Lotte'] });
    expect(screen.getByRole('status')).toHaveTextContent('Du heißt jetzt „Lotte“');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(neuLaden).toHaveBeenCalledOnce();
  });
});
