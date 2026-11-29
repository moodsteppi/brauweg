import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { liesGolfSchalter } from './schalter';

/*
 * Der Schalter zwischen Golf neu und dem alten Golf
 * (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 3). Seit dem 29.11.2026 ist NEU der
 * Normalfall — kein Parameter, kein Speicher —, das alte Golf gibt es über
 * `?golf=alt`, und die Wahl merkt sich und lässt sich zurücknehmen.
 */

function oeffne(suche: string): void {
  window.history.replaceState(null, '', `/${suche}`);
}

describe('Schalter ?golf=alt|neu', () => {
  beforeEach(() => {
    localStorage.clear();
    oeffne('');
  });

  afterEach(() => {
    localStorage.clear();
    oeffne('');
    vi.restoreAllMocks();
  });

  it('steht ohne Parameter und ohne Speicher auf NEU', () => {
    expect(liesGolfSchalter()).toBe(true);
  });

  it('?golf=alt schaltet aufs alte Golf und merkt es sich', () => {
    oeffne('?golf=alt');
    expect(liesGolfSchalter()).toBe(false);
    expect(localStorage.getItem('brauweg.golf')).toBe('alt');

    // Beim nächsten Aufruf ohne Parameter gilt die gemerkte Wahl.
    oeffne('');
    expect(liesGolfSchalter()).toBe(false);
  });

  it('?golf=neu nimmt die Wahl zurück', () => {
    localStorage.setItem('brauweg.golf', 'alt');
    oeffne('?golf=neu');
    expect(liesGolfSchalter()).toBe(true);
    expect(localStorage.getItem('brauweg.golf')).toBeNull();

    oeffne('');
    expect(liesGolfSchalter()).toBe(true);
  });

  it('ein gemerktes „neu" aus der Testzeit bleibt beim neuen Golf', () => {
    localStorage.setItem('brauweg.golf', 'neu');
    expect(liesGolfSchalter()).toBe(true);
  });

  it('ein fremder Wert ändert nichts — weder am Speicher noch an der Antwort', () => {
    oeffne('?golf=irgendwas');
    expect(liesGolfSchalter()).toBe(true);
    localStorage.setItem('brauweg.golf', 'alt');
    expect(liesGolfSchalter()).toBe(false);
    expect(localStorage.getItem('brauweg.golf')).toBe('alt');
  });

  it('andere Parameter stören nicht (die Proben benutzen ?probe=)', () => {
    oeffne('?probe=golf-neu-ui&fall=einstieg&golf=alt');
    expect(liesGolfSchalter()).toBe(false);
  });

  it('ohne Speicher gilt der Parameter trotzdem — und ohne ihn NEU', () => {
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
      oeffne('?golf=alt');
      expect(liesGolfSchalter()).toBe(false);
      oeffne('?golf=neu');
      expect(liesGolfSchalter()).toBe(true);
      oeffne('');
      expect(liesGolfSchalter()).toBe(true);
    } finally {
      if (vorher) Object.defineProperty(window, 'localStorage', vorher);
      else delete (window as unknown as { localStorage?: Storage }).localStorage;
    }
  });
});
