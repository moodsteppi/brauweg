import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Startmenue } from './Startmenue';
import type { Speicherplatz } from './speicher';

const belegt: Speicherplatz = { art: 'belegt', kopf: { name: 'Robin', takt: 3600, gespeichert: 1, bewohner: 100, stufe: 1 } as never };

function menue(plaetze: Speicherplatz[], onBeispiel?: () => void) {
  return render(
    <Startmenue plaetze={plaetze} zuletzt={0} onSpielen={() => {}} onNeu={() => {}} onLoeschen={() => {}} onEinstellungen={() => {}} onBeispiel={onBeispiel} />,
  );
}

describe('Startmenü: Beispielsiedlung (nur staging)', () => {
  it('zeigt den Knopf, wenn ein Platz frei ist, und legt auf Tipp', () => {
    const legen = vi.fn();
    const { container } = menue([belegt, { art: 'leer' }, { art: 'leer' }], legen);
    const knopf = container.querySelector('[data-beispiel]');
    expect(knopf).not.toBeNull();
    fireEvent.click(knopf!);
    expect(legen).toHaveBeenCalledTimes(1);
  });

  it('ohne freien Platz kein Knopf — er würde sonst den letzten Platz überschreiben', () => {
    const { container } = menue([belegt, belegt, belegt], () => {});
    expect(container.querySelector('[data-beispiel]')).toBeNull();
  });

  it('ohne onBeispiel (Produktion) kein Knopf', () => {
    const { container } = menue([{ art: 'leer' }, { art: 'leer' }, { art: 'leer' }]);
    expect(container.querySelector('[data-beispiel]')).toBeNull();
    expect(screen.queryByText(/Beispielsiedlung/)).toBeNull();
  });
});
