import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Kraftanzeige } from './Kraftanzeige';

/* Volle Kraft sagt „MAX" und zuckt einmal — nicht in jedem Bild (Robin, 29.11.2026). */
describe('Kraftanzeige', () => {
  afterEach(() => vi.restoreAllMocks());

  it('zeigt die Zahl unter voller Kraft und MAX bei voller', () => {
    const { container, rerender } = render(<Kraftanzeige kraft={0.99} zieht />);
    const zahl = (): HTMLElement => container.querySelector('[data-golf-kraftzahl]')!;
    expect(zahl().textContent).toBe('99');
    expect(zahl().dataset['max']).toBe('nein');
    rerender(<Kraftanzeige kraft={1} zieht />);
    expect(zahl().textContent).toBe('MAX');
    expect(zahl().dataset['max']).toBe('ja');
    expect((container.querySelector('[data-golf-kraft]') as HTMLElement).dataset['max']).toBe('ja');
  });

  it('vibriert nur beim Erreichen, nicht solange es voll bleibt', () => {
    const vibrieren = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrieren });
    const { rerender } = render(<Kraftanzeige kraft={0.5} zieht />);
    rerender(<Kraftanzeige kraft={1} zieht />);
    rerender(<Kraftanzeige kraft={1} zieht />);
    expect(vibrieren).toHaveBeenCalledTimes(1);
    rerender(<Kraftanzeige kraft={0.8} zieht />);
    rerender(<Kraftanzeige kraft={1} zieht />);
    expect(vibrieren).toHaveBeenCalledTimes(2);
  });

  it('ohne Ziehen ist nichts voll', () => {
    const { container } = render(<Kraftanzeige kraft={1} zieht={false} />);
    expect((container.querySelector('[data-golf-kraftzahl]') as HTMLElement).dataset['max']).toBe('nein');
  });
});
