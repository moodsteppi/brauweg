import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Fehler, Laedt, Leer } from './Zustand';

describe('Zustand', () => {
  it('sagt beim Laden den Satz an und versteckt die Platzhalter vor Vorlesern', () => {
    const { container } = render(<Laedt text="Wird geladen" plaetze={2} />);
    expect(screen.getByRole('status')).toHaveTextContent('Wird geladen');
    const plaetze = container.querySelector('.zst-plaetze')!;
    expect(plaetze).toHaveAttribute('aria-hidden', 'true');
    expect(plaetze.children).toHaveLength(2);
  });

  it('meldet einen Fehler mit einem echten Knopf, der genau einmal auslöst', () => {
    const nochmal = vi.fn();
    render(<Fehler text="Ging nicht." knopf="Erneut versuchen" onKnopf={nochmal} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Ging nicht.');
    const knopf = screen.getByRole('button', { name: 'Erneut versuchen' });
    expect(knopf).toHaveClass('hb-kn', 'is-gold');
    fireEvent.click(knopf);
    expect(nochmal).toHaveBeenCalledTimes(1);
  });

  it('nimmt für eine Meldung keinen Goldknopf: Es gibt nichts zu wiederholen', () => {
    render(<Fehler meldung text="Zu wenig Münzen." knopf="OK" onKnopf={() => undefined} />);
    expect(screen.getByRole('button', { name: 'OK' })).not.toHaveClass('is-gold');
  });

  it('schlägt bei „leer" keinen Alarm', () => {
    render(<Leer text="Noch nichts da." />);
    expect(screen.getByText('Noch nichts da.')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
