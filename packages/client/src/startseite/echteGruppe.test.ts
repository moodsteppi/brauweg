import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * Der Link braucht den Server nicht. Ohne diese Zeile laedt jeder Fall die
 * ganze api.ts neu und laeuft auf einem vollen Rechner in die Zeitgrenze.
 */
vi.mock('../api', () => ({ gruppeApi: {} }));

/*
 * Der Einladungslink der Gruppe im Browser und in den Apps (27.12.2026).
 *
 * In den Apps ist die Herkunft der Seite keine oeffentliche Adresse; ein
 * „Teilen" verschickte dort `brauweg://app/?gruppe=…`, und kein Freund kam
 * damit in die Gruppe.
 *
 * `laufzeit.ts` liest `window.BRAUWEG_APP` beim Laden. Jeder Fall laedt das
 * Modul deshalb frisch (wie in laufzeit.test.ts).
 */
async function lade(huelle?: { apiBase: string }) {
  vi.resetModules();
  if (huelle) window.BRAUWEG_APP = huelle;
  else delete window.BRAUWEG_APP;
  return import('./echteGruppe');
}

/** Den Link so oeffnen, wie der Freund es tut: im Browser, nur der Pfad zaehlt fuer jsdom. */
function oeffne(link: string): void {
  const url = new URL(link);
  window.history.replaceState(null, '', `${url.pathname}${url.search}`);
}

afterEach(() => {
  delete window.BRAUWEG_APP;
  window.history.replaceState(null, '', '/');
  vi.resetModules();
});

describe('linkFuer', () => {
  const app = { apiBase: 'https://www.brauweg-spielen.de/' };

  it('zeigt in der App auf den Server statt ins App-Paket', async () => {
    const { linkFuer } = await lade(app);
    expect(linkFuer('K7P2Q')).toBe('https://www.brauweg-spielen.de/?gruppe=K7P2Q');
  });

  it('bleibt im Browser bei der eigenen Herkunft', async () => {
    const { linkFuer } = await lade();
    expect(linkFuer('K7P2Q')).toBe(`${window.location.origin}/?gruppe=K7P2Q`);
  });

  it.each([['Browser', undefined], ['App', app]] as const)(
    'codiert Sonderzeichen, und codeAusLink liest sie wieder (%s)',
    async (_wo, huelle) => {
      const { linkFuer, codeAusLink } = await lade(huelle);
      const link = linkFuer('A&B #ä+');
      const basis = huelle ? 'https://www.brauweg-spielen.de' : window.location.origin;
      expect(link).toBe(`${basis}/?gruppe=A%26B%20%23%C3%A4%2B`);
      oeffne(link);
      expect(codeAusLink()).toBe('A&B #ä+');
      expect(window.location.search).toBe('');
    },
  );
});
