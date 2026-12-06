import { afterEach, expect, it, vi } from 'vitest';

/*
 * Partykiste auf Türchen 24 (Tom, 06.12.2026): In der App bleibt sie
 * ausgeblendet, bis der Server diese Tür öffnet — kein App-Update nötig.
 */
afterEach(() => {
  vi.resetModules();
  vi.doUnmock('./laufzeit');
});

async function laden(inApp: boolean) {
  vi.doMock('./laufzeit', async (orig) => ({ ...(await orig<object>()), inApp }));
  const umfang = await import('./umfang');
  const { inAppSichtbar } = await import('./app-sichtbar');
  return { umfang, inAppSichtbar };
}

it('Partykiste: in der App erst mit offenem Türchen, auf der Webseite immer', async () => {
  const app = await laden(true);
  app.umfang.setzeKalenderFrei(['doppelkopf']);
  expect(app.inAppSichtbar('partykiste')).toBe(false);
  app.umfang.setzeKalenderFrei(['doppelkopf', 'partykiste']);
  expect(app.inAppSichtbar('partykiste')).toBe(true);
  expect(app.inAppSichtbar('skat')).toBe(true);
  vi.resetModules();
  const web = await laden(false);
  expect(web.inAppSichtbar('partykiste')).toBe(true);
});
