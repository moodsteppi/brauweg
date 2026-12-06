/**
 * Herkunftspruefung der Live-Verbindungen (src/realtime/ws-herkunft.ts).
 *
 * Anlass 06.12.2026: Die Liste kannte nur PUBLIC_URL (www.brauweg-spielen.de)
 * und die App. Wer ueber broweggames.de kam — auch ueber den Flyer —, bekam
 * jede Tischverbindung sofort und ohne Meldung geschlossen. Festgehalten:
 *
 *   1. Eine Seite vom selben Host wie die Verbindung kommt durch, egal unter
 *      welcher Domain.
 *   2. Eine fremde Seite bleibt draussen, auch wenn sie sich als
 *      broweggames.de-Unterseite ausgibt.
 *   3. Leere Liste = keine Pruefung (Entwicklung), wie bisher.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { WebSocket } from 'ws';

import { APP_ORIGIN, buildApp } from '../src/http/app.js';
import { Gateway } from '../src/realtime/gateway.js';
import { herkunftErlaubt } from '../src/realtime/ws-herkunft.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createTestContext, seedInvite } from './helpers.js';

const LISTE = ['https://www.brauweg-spielen.de', APP_ORIGIN];
const anfrage = (headers: Record<string, string | string[] | undefined>) => ({ headers });

test('gleicher Host kommt durch, mit und ohne www', () => {
  assert.equal(herkunftErlaubt('https://broweggames.de', anfrage({ host: 'broweggames.de' }), LISTE), true);
  assert.equal(herkunftErlaubt('https://www.broweggames.de', anfrage({ host: 'www.broweggames.de' }), LISTE), true);
  assert.equal(herkunftErlaubt('https://BroweGGames.de', anfrage({ host: 'broweggames.de' }), LISTE), true);
  // Hinter einem Proxy, der den Host umschreibt, zaehlt der weitergereichte.
  assert.equal(
    herkunftErlaubt('https://broweggames.de', anfrage({ host: 'intern:8080', 'x-forwarded-host': 'broweggames.de' }), LISTE),
    true,
  );
});

test('die Liste gilt weiter, auch fuer einen anderen Host', () => {
  assert.equal(herkunftErlaubt('https://www.brauweg-spielen.de', anfrage({ host: 'www.broweggames.de' }), LISTE), true);
  assert.equal(herkunftErlaubt(APP_ORIGIN, anfrage({ host: 'www.broweggames.de' }), LISTE), true);
});

test('fremde Seiten bleiben draussen', () => {
  assert.equal(herkunftErlaubt('https://boese.example', anfrage({ host: 'broweggames.de' }), LISTE), false);
  assert.equal(herkunftErlaubt('https://broweggames.de.boese.example', anfrage({ host: 'broweggames.de' }), LISTE), false);
  assert.equal(herkunftErlaubt('https://www.broweggames.de', anfrage({ host: 'broweggames.de' }), LISTE), false);
  assert.equal(herkunftErlaubt('null', anfrage({ host: 'broweggames.de' }), LISTE), false);
  assert.equal(herkunftErlaubt('file://broweggames.de', anfrage({ host: 'broweggames.de' }), LISTE), false);
  assert.equal(herkunftErlaubt(undefined, anfrage({ host: 'broweggames.de' }), LISTE), false);
  assert.equal(herkunftErlaubt('https://broweggames.de', anfrage({}), LISTE), false);
});

test('leere Liste prueft nichts', () => {
  assert.equal(herkunftErlaubt('https://boese.example', anfrage({ host: 'broweggames.de' }), []), true);
  assert.equal(herkunftErlaubt(undefined, anfrage({}), []), true);
});

/** Erste Antwort des Gateways: `unauthorized` (angenommen, nur ohne Sitzung) oder stilles Schliessen. */
async function ersteAntwort(url: string, origin: string): Promise<string> {
  const socket = new WebSocket(url, { headers: { origin } });
  const ergebnis = await new Promise<string>((resolve) => {
    const fertig = setTimeout(() => resolve('offen'), 1000);
    socket.on('message', (raw) => {
      clearTimeout(fertig);
      const nachricht = JSON.parse(raw.toString()) as { code?: string };
      resolve(nachricht.code ?? 'nachricht');
    });
    socket.on('close', () => {
      clearTimeout(fertig);
      resolve('geschlossen');
    });
    socket.on('error', () => {
      clearTimeout(fertig);
      resolve('geschlossen');
    });
  });
  socket.close();
  return ergebnis;
}

test('Tischverbindung: Seite vom eigenen Host wird angenommen, fremde still geschlossen', async (t) => {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({ db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const gateway = new Gateway(app.server, ctx.db, runtime, { allowedOrigins: LISTE });
  t.after(async () => {
    runtime.shutdown();
    await gateway.close();
    await app.close();
    await ctx.close();
  });
  const adresse = app.server.address();
  const port = typeof adresse === 'object' && adresse ? adresse.port : 0;
  const url = `ws://127.0.0.1:${port}/ws`;

  // Ohne Sitzung meldet der Gateway `unauthorized` — das heisst: Die
  // Herkunft war in Ordnung, er hat die Verbindung angenommen.
  assert.equal(await ersteAntwort(url, `http://127.0.0.1:${port}`), 'unauthorized');
  assert.equal(await ersteAntwort(url, 'https://www.brauweg-spielen.de'), 'unauthorized');
  assert.equal(await ersteAntwort(url, 'https://boese.example'), 'geschlossen');
});
