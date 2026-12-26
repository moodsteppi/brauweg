import { afterEach, expect, it, vi } from 'vitest';

/*
 * Die Stellen, die `testumgebung.ts` fragen und keinen eigenen Test haben. Auf
 * dev muss alles gehen, was auf staging geht; localhost bleibt je Stelle, wie
 * es vorher war. Vitest laeuft mit DEV = true, der fertige Bau wird deshalb
 * nachgestellt.
 */
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function auf(hostname: string) {
  vi.resetModules();
  vi.stubEnv('DEV', false);
  vi.stubGlobal('location', { ...window.location, hostname });
  const [app, netz, remote] = [
    await import('./app-sichtbar'),
    await import('./minispiele/kart/Netzanzeige'),
    await import('./broremote/spiele'),
  ];
  return {
    wuerfelglanz: app.inAppSichtbar('wuerfelglanz'),
    netzanzeige: netz.netzAnzeigeAn(),
    kegelnVorab: remote.vorschauAdresse(),
  };
}

it.each([
  ['staging.brauweg-spielen.de', true, true],
  ['dev.brauweg-spielen.de', true, true],
  ['localhost', false, true],
  ['127.0.0.1', false, true],
  ['www.brauweg-spielen.de', false, false],
  ['brauweg-spielen.de', false, false],
  ['www.broweggames.de', false, false],
  ['dev.beispiel.de', false, false],
])('%s: Würfelglanz im Browser %s, Netzanzeige und Kegeln vorab %s', async (host, wuerfelglanz, rest) => {
  expect(await auf(host)).toEqual({ wuerfelglanz, netzanzeige: rest, kegelnVorab: rest });
});
