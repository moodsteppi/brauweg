import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Ort } from './werkzeug-zugang';

/*
 * Proben und `?dev=`-Werkzeuge duerfen in der Produktion nicht aufgehen
 * (Release-Pruefung 27.10.2026). Vitest laeuft mit DEV = true, der fertige Bau
 * wird deshalb nachgestellt; `laufzeit.ts` liest `window.BRAUWEG_APP` beim
 * Laden, jeder Fall laedt das Modul frisch.
 */
async function lade(fall: { dev?: boolean; apiBase?: string } = {}) {
  vi.resetModules();
  vi.stubEnv('DEV', fall.dev ?? false);
  if (fall.apiBase === undefined) delete window.BRAUWEG_APP;
  else window.BRAUWEG_APP = { apiBase: fall.apiBase };
  return import('./werkzeug-zugang');
}

function ort(hostname: string, pfad = '/'): Ort {
  const { pathname, search, hash } = new URL(pfad, 'https://egal.example');
  return { hostname, pathname, search, hash };
}

const PRODUKTION = 'https://www.brauweg-spielen.de';
const STAGING = 'https://staging.brauweg-spielen.de';
/** Herkunft der Seite in den Apps: iOS `brauweg://app`, Android der Paketlader. */
const APP_HOSTS = ['app', 'appassets.androidplatform.net'];

afterEach(() => {
  delete window.BRAUWEG_APP;
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Proben und dev-Werkzeuge', () => {
  it.each([
    'www.brauweg-spielen.de',
    'brauweg-spielen.de',
    'www.broweggames.de',
    'broweggames.de',
    'irgendwas.up.railway.app',
    'staging.brauweg-spielen.de.boese.de',
    'dev.beispiel.de',
  ])('bleiben auf %s zu, in jeder Schreibweise', async (host) => {
    const { istProbe, isDevFlag } = await lade();
    for (const pfad of ['/probe/manufaktur', '/#/probe/manufaktur', '/?probe=manufaktur']) {
      expect(istProbe('manufaktur', ort(host, pfad)), pfad).toBe(false);
    }
    for (const pfad of ['/?dev=runner', '/?dev%3Drunner', '/dev/runner', '/#runner', '/#/dev/runner']) {
      expect(isDevFlag('runner', ort(host, pfad)), pfad).toBe(false);
    }
  });

  it.each(['staging.brauweg-spielen.de', 'dev.brauweg-spielen.de', 'localhost', '127.0.0.1'])('gehen auf %s auf', async (host) => {
    const { istProbe, isDevFlag } = await lade();
    for (const pfad of ['/probe/manufaktur', '/#/probe/manufaktur', '/?probe=manufaktur']) {
      expect(istProbe('manufaktur', ort(host, pfad)), pfad).toBe(true);
    }
    for (const pfad of ['/?dev=runner', '/?dev%3Drunner', '/dev/runner', '/#runner', '/#/dev/runner']) {
      expect(isDevFlag('runner', ort(host, pfad)), pfad).toBe(true);
    }
    expect(istProbe('kart', ort(host, '/probe/manufaktur'))).toBe(false);
    expect(isDevFlag('runner', ort(host))).toBe(false);
  });

  it.each(APP_HOSTS)('richten sich in der App (%s) nach deren Server', async (host) => {
    const store = await lade({ apiBase: PRODUKTION });
    expect(store.istProbe('manufaktur', ort(host, '/probe/manufaktur'))).toBe(false);
    expect(store.isDevFlag('runner', ort(host, '/?dev=runner'))).toBe(false);

    const testflight = await lade({ apiBase: STAGING });
    expect(testflight.istProbe('manufaktur', ort(host, '/probe/manufaktur'))).toBe(true);

    const kaputt = await lade({ apiBase: 'kein-url' });
    expect(kaputt.werkzeugeErlaubt(ort(host))).toBe(false);
  });

  // werkzeug/store/screenshots.mjs, Bild 08: Seite von staging, apiBase www.
  it('gehen fuer die Store-Bilder auf, obwohl der Client die Produktion fuer seinen Server haelt', async () => {
    const { istProbe } = await lade({ apiBase: PRODUKTION });
    expect(istProbe('manufaktur', ort('staging.brauweg-spielen.de', '/probe/manufaktur?fall=mitte'))).toBe(true);
  });

  it('gehen im Dev-Server unter jeder Adresse auf (Handy im WLAN)', async () => {
    const { istProbe } = await lade({ dev: true });
    expect(istProbe('manufaktur', ort('192.168.1.20', '/probe/manufaktur'))).toBe(true);
  });
});
