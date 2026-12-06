import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Chipwahl, Kachelwahl, Regelkacheln } from './Einstellungsteile';

describe('Bausteine des Regel-Blatts (Robin, 06.12.2026)', () => {
  it('Regelkacheln tragen das Zeichen der alten Tischerstellung und schalten um', () => {
    const onUmschalten = vi.fn();
    render(
      <Regelkacheln
        regeln={[
          { key: 'schweinchen', name: 'Schweinchen', an: true },
          { key: 'defusedDullen', name: 'Entschärfte Dullen', an: false },
        ]}
        onUmschalten={onUmschalten}
      />,
    );
    const schwein = screen.getByRole('button', { name: /Schweinchen/ });
    expect(schwein).toHaveAttribute('aria-pressed', 'true');
    expect(schwein.textContent).toContain('🐷');
    fireEvent.click(screen.getByRole('button', { name: /Entschärfte Dullen/ }));
    expect(onUmschalten).toHaveBeenCalledWith('defusedDullen', true);
  });

  it('Kachelwahl und Chipwahl: genau eine ist gewählt, gesperrte lassen sich nicht wählen', () => {
    const onWahl = vi.fn();
    render(
      <>
        <Kachelwahl
          label="Kurs"
          gewaehlt="burghof"
          onWahl={onWahl}
          kacheln={[
            { id: 'burghof', name: 'Burghof' },
            { id: 'vulkangipfel', name: 'Vulkangipfel', gesperrt: true },
          ]}
        />
        <Chipwahl label="Runden" wert={4} werte={[{ wert: 4, name: '4' }, { wert: 8, name: '8' }]} onWahl={onWahl} />
      </>,
    );
    expect(screen.getByRole('radio', { name: 'Burghof' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Vulkangipfel' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: '8' }));
    expect(onWahl).toHaveBeenCalledWith(8);
  });
});
