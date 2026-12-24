import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Die Werbelink-Kennung (`?q=`, herkunft.ts) geht auf JEDEM Weg mit, auf dem
 * ein Konto entsteht — nicht nur beim Gastkonto. Bis zum 18.12.2026 schickte
 * sie nur `gastLogin`; wer sich gleich mit Apple, Google oder Mail anmeldete,
 * fehlte in der Reel-Auswertung (4 von 12 neuen Konten vom 13.11. bis 15.12.).
 *
 * Und umgekehrt: Wo kein Konto entsteht (die Anmeldung selbst, der erste
 * Schritt bei Apple und Google), bleibt sie weg. Ohne Kennung fehlt das Feld
 * ganz, wie vor dem Werbetest.
 */

import { api } from './api';
import { merkeHerkunft, vergissHerkunft } from './herkunft';

const abrufe: { url: string; rumpf: Record<string, unknown> | null }[] = [];

beforeEach(() => {
  abrufe.length = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      abrufe.push({
        url,
        rumpf: typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null,
      });
      return new Response(JSON.stringify({ ok: true, neu: true, angemeldet: false }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
});

afterEach(() => {
  vergissHerkunft();
  vi.unstubAllGlobals();
});

/** Wie main.tsx: einmal beim Start, die Adresse kommt von aussen. */
function kamUeber(kennung: string): void {
  merkeHerkunft(vi.fn(), { pathname: '/', search: `?q=${kennung}`, hash: '' }, vi.fn());
}

function rumpfVon(pfad: string): Record<string, unknown> | null {
  const abruf = abrufe.find((a) => a.url.endsWith(`/api${pfad}`));
  expect(abruf, `Aufruf an ${pfad}`).toBeDefined();
  return abruf!.rumpf;
}

const REGISTRIERUNG = {
  email: 'anna@example.org',
  password: 'lang-genug-1234',
  displayName: 'Anna',
  birthday: '1990-01-01',
};

describe('Werbelink-Kennung bei der Kontoanlage', () => {
  it('Registrierung mit Mail schickt sie mit', async () => {
    kamUeber('bio-ig-1216-20');
    await api.register(REGISTRIERUNG);
    expect(rumpfVon('/auth/register')).toEqual({ ...REGISTRIERUNG, herkunft: 'bio-ig-1216-20' });
  });

  it('Erstanmeldung mit Apple oder Google schickt sie beim Abschluss mit', async () => {
    kamUeber('bio-tt-1216-20');
    await api.anbieterAbschliessen('schein-1', '1990-01-01', 'Anna');
    expect(rumpfVon('/auth/anbieter/abschliessen')).toEqual({
      schein: 'schein-1',
      birthday: '1990-01-01',
      displayName: 'Anna',
      herkunft: 'bio-tt-1216-20',
    });
  });

  it('das Gastkonto schickt sie weiter mit', async () => {
    kamUeber('tiktok-1');
    await api.gastLogin('Laufkunde');
    expect(rumpfVon('/auth/gast')).toEqual({ name: 'Laufkunde', herkunft: 'tiktok-1' });
  });

  it('ohne Werbelink fehlt das Feld ganz', async () => {
    await api.register(REGISTRIERUNG);
    await api.anbieterAbschliessen('schein-1', '1990-01-01');
    await api.gastLogin('Laufkunde');
    expect(rumpfVon('/auth/register')).not.toHaveProperty('herkunft');
    expect(rumpfVon('/auth/anbieter/abschliessen')).not.toHaveProperty('herkunft');
    expect(rumpfVon('/auth/gast')).not.toHaveProperty('herkunft');
  });

  it('wo kein Konto entsteht, bleibt sie weg', async () => {
    kamUeber('bio-ig-1216-20');
    await api.login('anna@example.org', 'lang-genug-1234');
    await api.appleLogin('id-token', 'Anna');
    await api.googleLogin('credential');
    for (const pfad of ['/auth/login', '/auth/apple', '/auth/google']) {
      expect(rumpfVon(pfad)).not.toHaveProperty('herkunft');
    }
  });
});
