import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { GruppenSicht } from '../api';

const golfArten = [
  { id: 'burghof', config: { kurs: 'burghof', bahnsatz: 'neu' }, neu: true },
  { id: 'piratenbucht', config: { kurs: 'piratenbucht', bahnsatz: 'neu' }, neu: true },
  { id: 'anfaengerrunde', config: { kurs: 'anfaengerrunde' } },
  { id: 'flipperhalle', config: { kurs: 'flipperhalle' } },
];

vi.mock('../spielarten/useSpielarten', () => ({
  useSpielarten: () => ({ spielarten: golfArten, gewaehlt: golfArten[2], waehle: () => {}, fehler: false }),
}));

const { SpielBlatt } = await import('./SpielBlatt');

const gruppe = { ich: 'a', fuehrt: 'a', mitglieder: [{ id: 'a', name: 'Robin' }] } as unknown as GruppenSicht;

describe('SpielBlatt', () => {
  it('Golf zeigt nur die neuen Kurse, die gemerkte alte Wahl fällt auf den ersten neuen (Robin, 06.12.2026)', () => {
    render(<SpielBlatt gameId="golf" name="Golf" gruppe={gruppe} onEinstieg={() => {}} onZu={() => {}} />);
    const kurse = screen.getAllByRole('radio');
    expect(kurse).toHaveLength(2);
    expect(kurse[0]).toHaveAttribute('aria-checked', 'true');
  });
});
