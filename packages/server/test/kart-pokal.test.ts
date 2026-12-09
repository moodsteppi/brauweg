/**
 * Kartrennen allein — Pokal-Stand am Konto (src/http/kart-pokal-routen.ts).
 *
 * Geprüft wird, was beim Gerätewechsel zählt: Der Stand kommt auf jedes Gerät,
 * zusammengeführt wird nur nach oben, und jedes Konto sieht nur seinen eigenen.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

async function setup() {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({ db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  const anna = await createVerifiedAccount(ctx, 'Anna');
  const ben = await createVerifiedAccount(ctx, 'Ben');
  const annaToken = await createSession(ctx.auth, anna.accountId);
  const benToken = await createSession(ctx.auth, ben.accountId);
  return {
    app,
    anna: { authorization: `Bearer ${annaToken}` },
    ben: { authorization: `Bearer ${benToken}` },
    async close() {
      runtime.shutdown();
      await app.close();
      await ctx.close();
    },
  };
}

test('Kart-Pokale: nur nach oben zusammengeführt, je Konto getrennt', async (t) => {
  const s = await setup();
  t.after(() => s.close());

  const leer = await s.app.inject({ method: 'GET', url: '/api/kart/pokale', headers: s.anna });
  assert.equal(leer.statusCode, 200, leer.body);
  assert.deepEqual(leer.json(), { pokale: {} });

  const erst = await s.app.inject({ method: 'POST', url: '/api/kart/pokale', headers: s.anna, payload: { pokale: { bro: { sterne: 2, krone: false } } } });
  assert.equal(erst.statusCode, 200, erst.body);
  assert.deepEqual(erst.json(), { pokale: { bro: { sterne: 2, krone: false } } });

  // Ein Gerät mit altem Stand (1 Stern) setzt nichts zurück; eine Krone von dort kommt aber dazu.
  const alt = await s.app.inject({ method: 'POST', url: '/api/kart/pokale', headers: s.anna, payload: { pokale: { bro: { sterne: 1, krone: true }, stern: { sterne: 3, krone: false } } } });
  assert.deepEqual(alt.json(), { pokale: { bro: { sterne: 2, krone: true }, stern: { sterne: 3, krone: false } } });

  const ben = await s.app.inject({ method: 'GET', url: '/api/kart/pokale', headers: s.ben });
  assert.deepEqual(ben.json(), { pokale: {} });
});

test('Kart-Pokale: Unsinn wird abgewiesen, ohne Anmeldung nichts', async (t) => {
  const s = await setup();
  t.after(() => s.close());

  const zuViel = await s.app.inject({ method: 'POST', url: '/api/kart/pokale', headers: s.anna, payload: { pokale: { bro: { sterne: 4, krone: false } } } });
  assert.equal(zuViel.statusCode, 400, zuViel.body);
  const name = await s.app.inject({ method: 'POST', url: '/api/kart/pokale', headers: s.anna, payload: { pokale: { 'DROP TABLE': { sterne: 1, krone: false } } } });
  assert.equal(name.statusCode, 400, name.body);
  const viele = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`p${i}`, { sterne: 1, krone: false }]));
  const zuViele = await s.app.inject({ method: 'POST', url: '/api/kart/pokale', headers: s.anna, payload: { pokale: viele } });
  assert.equal(zuViele.statusCode, 400, zuViele.body);
  const gast = await s.app.inject({ method: 'GET', url: '/api/kart/pokale' });
  assert.equal(gast.statusCode, 401, gast.body);
});
