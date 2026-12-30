import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl, t } from '../../../i18n';
import { Kartenschau } from './Kartenschau';

const sorten = (): HTMLElement[] => within(screen.getByRole('dialog')).getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'));
const gezeigt = (): string[] => [...new Set([...document.querySelectorAll('[data-zeichen]')].map((e) => e.getAttribute('data-zeichen')!))];
const satz = (): string => document.querySelector('.skj-kartenschau p')!.textContent!;

describe('Die Karte zum Nachsehen', () => {
  afterEach(() => setzeSprachwahl('de'));

  it('ein Tipp auf ein Zeichen zeigt nur diese Sorte und sagt, wozu sie gut ist; noch einer, und alles ist wieder da', () => {
    render(<Kartenschau onZu={() => undefined} />);
    const alles = gezeigt(), saetze = new Set<string>();
    expect(alles.length).toBeGreaterThanOrEqual(3);
    for (const knopf of sorten()) {
      fireEvent.click(knopf);
      expect(knopf.getAttribute('aria-pressed')).toBe('true');
      expect(gezeigt().length, knopf.textContent!).toBeLessThanOrEqual(1);
      expect(satz()).not.toBe(t('schuhkarton.karte.tipp'));
      saetze.add(satz());
      fireEvent.click(knopf);
      expect(gezeigt()).toEqual(alles);
      expect(satz()).toBe(t('schuhkarton.karte.tipp'));
    }
    expect(saetze.size).toBe(sorten().length);
  });
  it.each(['de', 'en'] as const)('kein Zeichen ohne Namen und Satz: %s', (sprache) => {
    setzeSprachwahl(sprache);
    render(<Kartenschau onZu={() => undefined} />);
    for (const knopf of sorten()) { fireEvent.click(knopf); expect(`${knopf.textContent} ${satz()}`).not.toContain('schuhkarton.'); }
  });
  it('zu geht sie mit dem Knopf und mit Escape', () => {
    const zu = vi.fn();
    render(<Kartenschau onZu={zu} />);
    fireEvent.click(screen.getByRole('button', { name: t('schuhkarton.fertig') }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(zu).toHaveBeenCalledTimes(2);
  });
});
