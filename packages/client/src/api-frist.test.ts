import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { api, ApiError, gruppeApi } from './api';

/*
 * Kommt vom Netz gar nichts zurück, scheitert `fetch` nicht, es wartet einfach
 * weiter. Der Knopf blieb dann grau, und es stand kein Grund da.
 */
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const WEGE: [string, () => Promise<unknown>][] = [
  ['Tisch pausieren', () => api.pauseTable('t1')],
  ['Tisch fortsetzen', () => api.resumeTable('t1')],
  ['Bereit melden', () => gruppeApi.bereit(true)],
];

it.each(WEGE)('%s: gibt nach 8 Sekunden ohne Antwort auf', async (_, rufe) => {
  vi.stubGlobal('fetch', (_url: string, init: RequestInit = {}) =>
    new Promise((_ok, nein) => init.signal?.addEventListener('abort', () => nein(new DOMException('zu spät', 'AbortError')))));
  const fehler = vi.fn();
  void rufe().catch(fehler);
  await vi.advanceTimersByTimeAsync(7900);
  expect(fehler).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  expect(fehler).toHaveBeenCalledTimes(1);
  // Kein ApiError: Die Seiten zeigen dann ihren eigenen Satz, nicht einen vom Server.
  expect(fehler.mock.calls[0]![0]).not.toBeInstanceOf(ApiError);
});

it.each(WEGE)('%s: schickt weiter ein POST, und nach der Antwort läuft keine Frist mehr', async (_, rufe) => {
  const abruf = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{"ok":true}', { status: 200 }));
  vi.stubGlobal('fetch', abruf);
  await expect(rufe()).resolves.toEqual({ ok: true });
  expect(abruf.mock.calls[0]![1]?.method).toBe('POST');
  expect(vi.getTimerCount()).toBe(0);
});
