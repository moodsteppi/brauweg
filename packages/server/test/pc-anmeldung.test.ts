/**
 * Anmeldung im PC-Client über den Standardbrowser (http/pc-anmeldung-routen.ts).
 *
 * Geprüft wird vor allem, was die Konstruktion sicher macht: Ohne das
 * Geheimnis der Hülle ist ein Code wertlos, jeder Code gilt genau einmal —
 * auch ein falscher Versuch verbraucht ihn —, und er läuft ab.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import { createSession, sessionFromToken } from '../src/auth/service.js';
import { SESSION_COOKIE, buildApp } from '../src/http/app.js';
import { PcFreigaben, pruefwertVon } from '../src/http/pc-anmeldung-routen.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

const geheimnis = () => randomBytes(32).toString('base64url');

test('Freigaben: richtiges Geheimnis einmal, falsches verbraucht den Code', () => {
  const f = new PcFreigaben();
  const v = geheimnis();
  const code = f.freigeben(pruefwertVon(v), 'konto-1');
  assert.equal(f.einloesen(code, v), 'konto-1');
  assert.equal(f.einloesen(code, v), null, 'zweimal einlösen');

  const code2 = f.freigeben(pruefwertVon(v), 'konto-1');
  assert.equal(f.einloesen(code2, geheimnis()), null, 'fremdes Geheimnis');
  assert.equal(f.einloesen(code2, v), null, 'nach dem Fehlversuch ist der Code weg');
});

test('Freigaben: laufen nach fünf Minuten ab', () => {
  let jetzt = 1_000_000;
  const f = new PcFreigaben({ jetzt: () => jetzt });
  const v = geheimnis();
  const code = f.freigeben(pruefwertVon(v), 'konto-1');
  jetzt += 5 * 60_000 + 1;
  assert.equal(f.einloesen(code, v), null);
});

async function app() {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const server = await buildApp({
    db: ctx.db,
    runtime,
    auth: ctx.auth,
    cookieSecure: false,
    sessionTtlDays: 30,
  });
  return {
    ctx,
    server,
    async close() {
      runtime.shutdown();
      await server.close();
      await ctx.close();
    },
  };
}

test('HTTP: Browser gibt frei, Hülle löst mit Geheimnis ein und bekommt ein Cookie', async (t) => {
  const a = await app();
  t.after(() => a.close());
  const { accountId } = await createVerifiedAccount(a.ctx, 'Eisvogel');
  const browserCookie = `${SESSION_COOKIE}=${encodeURIComponent(await createSession(a.ctx.auth, accountId))}`;

  const v = geheimnis();
  const ohneAnmeldung = await a.server.inject({
    method: 'POST',
    url: '/api/auth/pc/freigeben',
    payload: { c: pruefwertVon(v) },
  });
  assert.equal(ohneAnmeldung.statusCode, 401, 'Freigeben nur angemeldet');

  const frei = await a.server.inject({
    method: 'POST',
    url: '/api/auth/pc/freigeben',
    headers: { cookie: browserCookie },
    payload: { c: pruefwertVon(v) },
  });
  assert.equal(frei.statusCode, 200);
  const { code } = frei.json() as { code: string };

  const falsch = await a.server.inject({
    method: 'POST',
    url: '/api/auth/pc/einloesen',
    payload: { code, v: geheimnis() },
  });
  assert.equal(falsch.statusCode, 404, 'Ein abgefangener Code ohne Geheimnis ist wertlos');

  // Neuer Durchgang, weil der Fehlversuch den Code verbraucht hat.
  const frei2 = await a.server.inject({
    method: 'POST',
    url: '/api/auth/pc/freigeben',
    headers: { cookie: browserCookie },
    payload: { c: pruefwertVon(v) },
  });
  const ein = await a.server.inject({
    method: 'POST',
    url: '/api/auth/pc/einloesen',
    payload: { code: (frei2.json() as { code: string }).code, v },
  });
  assert.equal(ein.statusCode, 200);
  const keks = ein.cookies.find((c) => c.name === SESSION_COOKIE);
  assert.ok(keks, 'Sitzungscookie gesetzt');
  assert.equal(keks.httpOnly, true);
  assert.equal(ein.json().token, undefined, 'Das Token steht nie im Rumpf');
  const sitzung = await sessionFromToken(a.ctx.db, keks.value);
  assert.equal(sitzung?.accountId, accountId);
});

test('HTTP: unsinnige Eingaben sind 400, nicht 500', async (t) => {
  const a = await app();
  t.after(() => a.close());
  const { accountId } = await createVerifiedAccount(a.ctx, 'Kiebitz');
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(await createSession(a.ctx.auth, accountId))}`;
  const kaputt = await a.server.inject({
    method: 'POST',
    url: '/api/auth/pc/freigeben',
    headers: { cookie },
    payload: { c: 'zu-kurz' },
  });
  assert.equal(kaputt.statusCode, 400);
  const leer = await a.server.inject({ method: 'POST', url: '/api/auth/pc/einloesen', payload: {} });
  assert.equal(leer.statusCode, 400);
});
