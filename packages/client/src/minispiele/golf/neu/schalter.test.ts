import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { liesGolfSchalter } from './schalter';

/*
 * Der Schalter von „Golf neu" (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 3).
 *
 * Die wichtigste Zusage dieses Umbaus hängt an diesen Zeilen: OHNE Schalter
 * bleibt Golf, wie es ist. Geprüft wird deshalb vor allem der Normalfall —
 * kein Parameter, kein Speicher, also ALT — und dass sich die Wahl merkt und
 * zurücknehmen lässt.
 */

function oeffne(suche: string): void {
  window.history.replaceState(null, '', `/${suche}`);
}

describe('Schalter ?golf=neu', () => {
  beforeEach(() => {
    localStorage.clear();
    oeffne('');
  });

  afterEach(() => {
    localStorage.clear();
    oeffne('');
    vi.restoreAllMocks();
  });

  it('steht ohne Parameter und ohne Speicher auf ALT', () => {
    expect(liesGolfSchalter()).toBe(false);
  });

  it('?golf=neu schaltet ein und merkt es sich', () => {
    oeffne('?golf=neu');
    expect(liesGolfSchalter()).toBe(true);
    expect(localStorage.getItem('brauweg.golf')).toBe('neu');

    // Beim nächsten Aufruf ohne Parameter gilt die gemerkte Wahl.
    oeffne('');
    expect(liesGolfSchalter()).toBe(true);
  });

  it('?golf=alt nimmt die Wahl zurück', () => {
    localStorage.setItem('brauweg.golf', 'neu');
    oeffne('?golf=alt');
    expect(liesGolfSchalter()).toBe(false);
    expect(localStorage.getItem('brauweg.golf')).toBeNull();

    oeffne('');
    expect(liesGolfSchalter()).toBe(false);
  });

  it('ein fremder Wert ändert nichts — weder am Speicher noch an der Antwort', () => {
    oeffne('?golf=irgendwas');
    expect(liesGolfSchalter()).toBe(false);
    localStorage.setItem('brauweg.golf', 'neu');
    expect(liesGolfSchalter()).toBe(true);
    expect(localStorage.getItem('brauweg.golf')).toBe('neu');
  });

  it('andere Parameter stören nicht (die Proben benutzen ?probe=)', () => {
    oeffne('?probe=golf-neu-ui&fall=einstieg&golf=neu');
    expect(liesGolfSchalter()).toBe(true);
  });

  it('ohne Speicher gilt der Parameter trotzdem — und ohne ihn ALT', () => {
    /*
     * Gesperrte Seitendaten (privates Fenster in manchen Browsern): Schon der
     * Zugriff auf `localStorage` wirft. Über die Eigenschaft am Fenster
     * nachgestellt, nicht über `Storage.prototype` — je nach Node-Fassung
     * ist der Speicher der Tests gar kein `Storage` (vitest.setup.ts).
     */
    const vorher = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('gesperrt');
      },
    });
    try {
      oeffne('?golf=neu');
      expect(liesGolfSchalter()).toBe(true);
      oeffne('?golf=alt');
      expect(liesGolfSchalter()).toBe(false);
      oeffne('');
      expect(liesGolfSchalter()).toBe(false);
    } finally {
      if (vorher) Object.defineProperty(window, 'localStorage', vorher);
      else delete (window as unknown as { localStorage?: Storage }).localStorage;
    }
  });
});
