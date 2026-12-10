import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '../api';
import { TarnnameAbschnitt } from './TarnnameAbschnitt';

afterEach(() => vi.restoreAllMocks());

describe('Tarnname in den Einstellungen', () => {
  it('bleibt für Nicht-Admins weg (Server antwortet 403)', async () => {
    vi.spyOn(api, 'tarnname').mockRejectedValue(new Error('403'));
    const { container } = render(<TarnnameAbschnitt />);
    await act(async () => { await Promise.resolve(); });
    expect(container.innerHTML).toBe('');
  });

  it('Admin: Häkchen schaltet ein und schickt die eigene Liste mit', async () => {
    vi.spyOn(api, 'tarnname').mockResolvedValue({ an: false, eigene: ['Lotte'] });
    const setzen = vi.spyOn(api, 'tarnnameSetzen').mockImplementation(async (s) => s);
    render(<TarnnameAbschnitt />);
    const haken = await screen.findByRole('checkbox', { name: /zufälligem Namen/ });
    expect(haken).not.toBeChecked();
    await act(async () => { fireEvent.click(haken); });
    expect(setzen).toHaveBeenCalledWith({ an: true, eigene: ['Lotte'] });
    expect(await screen.findByRole('status')).toHaveTextContent('Gespeichert');
  });
});
