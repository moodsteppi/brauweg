import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  window.localStorage.clear();
  vi.resetModules();
  vi.doUnmock('../laufzeit');
});

/** Das Modul mit einer bestimmten Serveradresse laden (`apiBase` steht beim Laden fest). */
async function mitServer(apiBase: string) {
  vi.resetModules();
  vi.doMock('../laufzeit', () => ({ apiBase }));
  return import('./kalender-probe');
}

describe('Probetag des Kalenders', () => {
  it('gegen Staging: Tag setzen, Kopfzeile mitschicken, Türchen gilt wieder als zu', async () => {
    const probe = await mitServer('https://staging.brauweg-spielen.de');
    window.localStorage.setItem('brauweg.kalender.gesehen', '9');
    expect(probe.probeErlaubt()).toBe(true);
    expect(probe.probeKopf()).toEqual({});
    probe.setzeProbeTag(4);
    expect(probe.probeTag()).toBe(4);
    expect(probe.probeKopf()).toEqual({ 'x-kalender-probe': '4' });
    // Damit das Aufgehen von Türchen 4 aufnehmbar ist.
    expect(window.localStorage.getItem('brauweg.kalender.gesehen')).toBe('3');
    probe.setzeProbeTag(null);
    expect(probe.probeKopf()).toEqual({});
  });

  it('gegen dev wie gegen Staging, gegen eine fremde Adresse nicht', async () => {
    expect((await mitServer('https://dev.brauweg-spielen.de')).probeErlaubt()).toBe(true);
    expect((await mitServer('https://dev.beispiel.de')).probeErlaubt()).toBe(false);
  });

  it('gegen die Produktion: nie eine Kopfzeile, auch wenn ein Wert liegen geblieben ist', async () => {
    // Der Speicher der App überlebt ein Update; die Produktion lehnte die Vorabfrage sonst ab.
    window.localStorage.setItem('brauweg.kalender.probe', '7');
    const probe = await mitServer('https://www.brauweg-spielen.de');
    expect(probe.probeErlaubt()).toBe(false);
    expect(probe.probeTag()).toBeNull();
    expect(probe.probeKopf()).toEqual({});
  });

  it('Unsinn im Speicher zählt nicht', async () => {
    const probe = await mitServer('https://staging.brauweg-spielen.de');
    window.localStorage.setItem('brauweg.kalender.probe', '40');
    expect(probe.probeTag()).toBeNull();
  });
});
