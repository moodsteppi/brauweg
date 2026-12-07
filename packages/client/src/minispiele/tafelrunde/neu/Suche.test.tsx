import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Ladebild } from './Ladebild';
import { SucheSeite } from './Suche';

/*
 * Die Suche zeigt nur die Restzeit und einen neutralen Satz — keine
 * Wartenden, keine Zahl, kein Wort über Bots (Robin, 06.12.2026: Wer las,
 * dass er allein sucht und gleich Bots kommen, ist gegangen). Dazu das
 * Ladebild, das dieselbe Wartezeit danach fortsetzt.
 */

describe('Suche', () => {
  it('Restzeit und neutraler Satz, ohne Wartende, Zahl oder Bots', () => {
    const onAbbrechen = vi.fn();
    const { container } = render(
      <SucheSeite
        sekunden={27}
        suchende={2}
        wartende={[
          { id: 'a', name: 'Robin', bildUrl: '/bild/robin.webp' },
          { id: 'b', name: 'Tom', bildUrl: null },
        ]}
        onAbbrechen={onAbbrechen}
      />,
    );
    expect(screen.getByLabelText('Geschätzte Wartezeit: etwa 30 Sekunden')).toHaveTextContent('~30 s');
    expect(screen.getByText('Geschätzte Wartezeit – wir stellen den Tisch zusammen …')).toBeInTheDocument();
    expect(screen.queryByText('Robin')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).not.toMatch(/Bot|Spieler da|niemand/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Suche abbrechen' })[0]!);
    expect(onAbbrechen).toHaveBeenCalled();
  });
});

describe('Ladebild', () => {
  it('mit Zahlen ein Fortschritt, ohne Zahlen ein Schimmer', () => {
    const { rerender } = render(<Ladebild erledigt={3} gesamt={12} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
    expect(screen.getByText('3 von 12 Dateien')).toBeInTheDocument();
    rerender(<Ladebild />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('data-unbestimmt');
  });
});
