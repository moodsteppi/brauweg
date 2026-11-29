import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Leinwandwache, fehlerfest } from './Rueckfall';

/*
 * Der Weg in die Draufsicht, wenn die 3D-Leinwand trotz bestandenem
 * WebGL-Vortest scheitert (Codex-Review 29.11.2026): Der Vortest läuft auf
 * einer eigenen Leinwand, der echte Kontext kann trotzdem ausbleiben
 * (Kontextlimit), und ein Fehler in der Szene riss sonst die Partie mit.
 */

describe('fehlerfest', () => {
  it('reicht das Gebaute durch und meldet nichts, wenn der Bau gelingt', () => {
    const onFehler = vi.fn();
    const bauen = fehlerfest((n: number) => n * 2, onFehler);
    expect(bauen(21)).toBe(42);
    expect(onFehler).not.toHaveBeenCalled();
  });

  it('meldet einen gescheiterten Bau, bevor es den Fehler weiterwirft', () => {
    const onFehler = vi.fn();
    const kaputt = new Error('Error creating WebGL context.');
    const bauen = fehlerfest((): never => {
      throw kaputt;
    }, onFehler);
    expect(() => bauen(undefined)).toThrow(kaputt);
    expect(onFehler).toHaveBeenCalledWith(kaputt);
  });
});

describe('Leinwandwache', () => {
  function Wirft(): React.JSX.Element {
    throw new Error('Szene kaputt');
  }

  it('zeigt den Inhalt, solange nichts wirft', () => {
    const onFehler = vi.fn();
    const { getByText } = render(
      <Leinwandwache onFehler={onFehler}>
        <p>Bühne</p>
      </Leinwandwache>,
    );
    expect(getByText('Bühne')).toBeTruthy();
    expect(onFehler).not.toHaveBeenCalled();
  });

  it('fängt einen Fehler ab und meldet ihn, statt die Partie mitzureißen', () => {
    const onFehler = vi.fn();
    // React schreibt einen gefangenen Fehler zusätzlich in die Konsole; im Prüflauf nur Lärm.
    const still = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(
      <div>
        <Leinwandwache onFehler={onFehler}>
          <Wirft />
        </Leinwandwache>
        <p>Kopfband</p>
      </div>,
    );
    still.mockRestore();
    expect(onFehler).toHaveBeenCalledTimes(1);
    expect((onFehler.mock.calls[0][0] as Error).message).toBe('Szene kaputt');
    // Was neben der Leinwand steht, bleibt stehen.
    expect(container.textContent).toBe('Kopfband');
  });
});
