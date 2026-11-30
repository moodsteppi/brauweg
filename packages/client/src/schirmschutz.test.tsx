import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Schirmschutz, einmalNeuLaden, istNachladefehler } from './schirmschutz';

describe('istNachladefehler', () => {
  it('erkennt die Meldungen von Chrome, Safari und Firefox', () => {
    expect(istNachladefehler(new TypeError('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true);
    expect(istNachladefehler(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(istNachladefehler(new TypeError('error loading dynamically imported module'))).toBe(true);
  });

  it('hält einen gewöhnlichen Fehler nicht für einen Nachladefehler', () => {
    expect(istNachladefehler(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(istNachladefehler(null)).toBe(false);
  });
});

describe('einmalNeuLaden', () => {
  beforeEach(() => sessionStorage.clear());

  it('lädt einmal neu, aber nicht gleich ein zweites Mal (keine Schleife)', () => {
    const laden = vi.fn();
    expect(einmalNeuLaden(1_000_000, laden)).toBe(true);
    expect(einmalNeuLaden(1_010_000, laden)).toBe(false);
    expect(laden).toHaveBeenCalledTimes(1);
  });

  it('darf nach Ablauf der Sperrfrist wieder neu laden', () => {
    const laden = vi.fn();
    einmalNeuLaden(1_000_000, laden);
    expect(einmalNeuLaden(1_040_000, laden)).toBe(true);
    expect(laden).toHaveBeenCalledTimes(2);
  });
});

describe('Schirmschutz', () => {
  let fehlerAusgabe: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    // React meldet einen gefangenen Fehler laut in der Konsole — gewollt, hier nur leise.
    fehlerAusgabe = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => fehlerAusgabe.mockRestore());

  function Kaputt(): never {
    throw new Error('Testfehler beim Zeichnen');
  }

  it('zeigt statt einer leeren Fläche einen Neu-laden-Knopf mit Fehlertext', () => {
    render(
      <Schirmschutz>
        <Kaputt />
      </Schirmschutz>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neu laden' })).toBeTruthy();
    expect(screen.getByText('Testfehler beim Zeichnen')).toBeTruthy();
  });

  it('lässt heile Kinder unverändert durch', () => {
    render(
      <Schirmschutz>
        <p>alles gut</p>
      </Schirmschutz>,
    );
    expect(screen.getByText('alles gut')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
