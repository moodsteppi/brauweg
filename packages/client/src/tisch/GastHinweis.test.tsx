import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GastHinweis } from './GastHinweis';
import { setzeUmfang } from '../umfang';

/*
 * Ein Tisch mit Gast zaehlt fuer niemanden. Angesagt wurde das bis zum
 * 04.10.2026 nur in der Partykiste — an jedem anderen Tisch merkte man es
 * erst an der Abrechnung.
 */
describe('GastHinweis', () => {
  afterEach(() => setzeUmfang(null));

  // Die alte Regel gilt nur ohne Umfang `kisten`. Ohne Liste ist alles an.
  it('sagt an, wenn ein Sitz ein Gast ist (alte Regel, ohne Umfang `kisten`)', () => {
    setzeUmfang(['doppelkopf']);
    render(<GastHinweis sitze={[{ gast: false }, { gast: true }]} className="probe" />);
    expect(screen.getByText(/zählt nicht für die Rangliste/).className).toBe('probe');
  });

  it('schweigt mit Umfang `kisten`: Gäste zählen dann wieder (Robin, 07.12.2026)', () => {
    const { container } = render(<GastHinweis sitze={[{ gast: false }, { gast: true }]} className="probe" />);
    expect(container.innerHTML).toBe('');
  });

  it('schweigt ohne Gast — auch wenn ein älterer Server das Feld gar nicht schickt', () => {
    const { container } = render(<GastHinweis sitze={[{ gast: false }, {}]} className="probe" />);
    expect(container.innerHTML).toBe('');
  });
});
