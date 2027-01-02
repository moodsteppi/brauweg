import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../i18n';
import type { PartieVorbei } from '../useTable';
import { ZURUECK_EREIGNIS } from '../zuruecktaste';
import { PartieVorbeiHinweis } from './PartieVorbeiHinweis';

const melde = (detail: PartieVorbei | null): void => {
  act(() => {
    window.dispatchEvent(new CustomEvent('brauweg:partie-vorbei', { detail }));
  });
};
const knoepfe = (): (string | null)[] => screen.getAllByRole('button').map((k) => k.textContent);
/** Was der Browser bei Escape am offenen Dialog auslöst. */
const escape = (): void => {
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
};

const zurueck = vi.fn();
beforeEach(() => {
  setzeSprachwahl('de');
  zurueck.mockReset();
  render(<PartieVorbeiHinweis onZurueck={zurueck} />);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Hinweis „Diese Partie ist vorbei"', () => {
  it.each([
    ['de', 'finished', 'Diese Partie ist vorbei', ['Zur Spielauswahl', 'Schließen']],
    ['de', 'abandoned', 'Dieser Tisch ist geschlossen', ['Zur Spielauswahl', 'Schließen']],
    ['en', 'finished', 'This game is over', ['Back to all games', 'Close']],
    ['en', 'abandoned', 'This table is closed', ['Back to all games', 'Close']],
  ] as const)('%s, %s', (sprache, status, titel, texte) => {
    act(() => setzeSprachwahl(sprache));
    expect(screen.queryByRole('dialog')).toBeNull();
    melde({ status, mitSicht: true });
    expect(screen.getByRole('dialog', { name: titel })).toBeInTheDocument();
    expect(knoepfe()).toEqual([...texte]);
  });

  it('führt zur Spielauswahl und ist dann weg', () => {
    melde({ status: 'finished', mitSicht: true });
    fireEvent.click(screen.getByRole('button', { name: 'Zur Spielauswahl' }));
    expect(zurueck).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lässt sich schließen, kommt bei der nächsten Meldung wieder und geht mit der Rücknahme', () => {
    melde({ status: 'finished', mitSicht: true });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    melde({ status: 'finished', mitSicht: true });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    melde(null);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(zurueck).not.toHaveBeenCalled();
  });

  it('sagt dem Tisch, wenn er geschlossen wurde', () => {
    const zu = vi.fn();
    window.addEventListener('brauweg:partie-vorbei-zu', zu);
    melde({ status: 'finished', mitSicht: true });
    melde(null);
    expect(zu).not.toHaveBeenCalled();
    melde({ status: 'finished', mitSicht: true });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    window.removeEventListener('brauweg:partie-vorbei-zu', zu);
    expect(zu).toHaveBeenCalledTimes(1);
  });

  it('bleibt stehen, bis jemand antwortet', () => {
    vi.useFakeTimers();
    melde({ status: 'finished', mitSicht: true });
    act(() => {
      vi.advanceTimersByTime(600_000);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('bietet ohne Spielstand nur den Weg zurück, auch über Escape', () => {
    melde({ status: 'abandoned', mitSicht: false });
    expect(knoepfe()).toEqual(['Zur Spielauswahl']);
    escape();
    expect(zurueck).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('schließt mit Escape nur sich selbst, wenn ein Spielstand da ist', () => {
    melde({ status: 'finished', mitSicht: true });
    escape();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(zurueck).not.toHaveBeenCalled();
  });

  it.each([
    [true, 0],
    [false, 1],
  ])('beantwortet die Zurück-Taste der App (Spielstand: %s)', (mitSicht, wege) => {
    const taste = (): boolean => {
      const e = new Event(ZURUECK_EREIGNIS, { cancelable: true });
      act(() => {
        window.dispatchEvent(e);
      });
      return e.defaultPrevented;
    };
    expect(taste()).toBe(false);
    melde({ status: 'finished', mitSicht });
    expect(taste()).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(zurueck).toHaveBeenCalledTimes(wege);
  });

  describe('über einem Spiel, das am Fenster auf Tasten hört', () => {
    const spiel = vi.fn();
    beforeEach(() => {
      spiel.mockReset();
      window.addEventListener('keydown', spiel);
      window.addEventListener('keyup', spiel);
      melde({ status: 'finished', mitSicht: true });
    });
    afterEach(() => {
      window.removeEventListener('keydown', spiel);
      window.removeEventListener('keyup', spiel);
    });
    const knopf = (): HTMLElement => screen.getByRole('button', { name: 'Zur Spielauswahl' });

    it.each(['Enter', ' ', 'Tab'])('gehört „%s" dem Hinweis', (key) => {
      expect(fireEvent.keyDown(knopf(), { key })).toBe(true);
      fireEvent.keyUp(knopf(), { key });
      expect(spiel).not.toHaveBeenCalled();
    });

    it('drückt eine noch gehaltene Taste keinen Knopf, und das Spiel sieht das Loslassen', () => {
      expect(fireEvent.keyDown(knopf(), { key: ' ', repeat: true })).toBe(false);
      fireEvent.keyUp(knopf(), { key: ' ' });
      fireEvent.keyUp(knopf(), { key: 'ArrowLeft' });
      expect(spiel).toHaveBeenCalledTimes(3);
    });

    it('hält jede Taste für sich auseinander', () => {
      fireEvent.keyDown(knopf(), { key: ' ', repeat: true });
      fireEvent.keyDown(knopf(), { key: 'Tab' });
      spiel.mockReset();
      fireEvent.keyUp(knopf(), { key: ' ' });
      expect(spiel).toHaveBeenCalledTimes(1);
      fireEvent.keyUp(knopf(), { key: 'Tab' });
      expect(spiel).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    [true, 'Schließen'],
    [false, 'Zur Spielauswahl'],
  ])('sagt dem Controller, welcher Knopf „zurück" ist (Spielstand: %s)', (mitSicht, name) => {
    melde({ status: 'finished', mitSicht });
    const markiert = screen.getAllByRole('button').filter((k) => k.hasAttribute('data-pad-zurueck'));
    expect(markiert.map((k) => k.textContent)).toEqual([name]);
  });
});
