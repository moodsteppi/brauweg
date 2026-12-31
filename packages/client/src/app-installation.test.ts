/**
 * Erster App-Start = Installation (11.12.2026, statistik-ereignis.ts).
 * Festgehalten: genau einmal, nie auf der Webseite, und der Bestand, der per
 * Update kommt (hat schon eine Sitzung), zaehlt nicht als neuer Download.
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  localStorage.clear();
  delete (window as { BRAUWEG_APP?: unknown }).BRAUWEG_APP;
  vi.resetModules();
});

async function laden(app: boolean) {
  if (app) window.BRAUWEG_APP = { apiBase: 'https://example.test', plattform: 'ios' };
  return import('./statistik-ereignis');
}

describe('App-Installation', () => {
  it('zaehlt den ersten Start einmal', async () => {
    const { ersterAppStart, INSTALLATION_SCHLUESSEL } = await laden(true);
    expect(ersterAppStart()).toBe(true);
    expect(localStorage.getItem(INSTALLATION_SCHLUESSEL)).toBe('1');
    expect(ersterAppStart()).toBe(false);
  });

  it('der Bestand mit Sitzung ist kein neuer Download', async () => {
    localStorage.setItem('brauweg.sitzung', 'alt');
    const { ersterAppStart, INSTALLATION_SCHLUESSEL } = await laden(true);
    expect(ersterAppStart()).toBe(false);
    // Merkzeichen trotzdem gesetzt: Abmelden und neu Anmelden zaehlt nie.
    expect(localStorage.getItem(INSTALLATION_SCHLUESSEL)).toBe('1');
  });

  it('auf der Webseite nie, und dort wird nichts abgelegt', async () => {
    const { ersterAppStart } = await laden(false);
    expect(ersterAppStart()).toBe(false);
    expect(localStorage.length).toBe(0);
  });
});
