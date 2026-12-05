/**
 * Brosiedler — Sicherung der Spielstände (src/http/brosiedler-routen.ts).
 *
 * Geprüft wird, was beim Gerätewechsel zählt: Der neuere Stand gewinnt, ein
 * älterer überschreibt nichts, Löschen bleibt als Grabstein sichtbar, und
 * jedes Konto sieht nur seine eigenen Plätze.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildApp } from '../src/http/app.js';
import { BROSIEDLER_MAX_DATEN } from '../src/http/brosiedler-routen.js';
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

const kopf = (gespeichert: number, bewohner = 10) => ({ name: 'Anna', takt: 600, gespeichert, bewohner, stufe: 1, saat: 42 });

test('Brosiedler: neuer Stand gewinnt, alter wird abgewiesen, Löschen bleibt als Grabstein', async (t) => {
  const s = await setup();
  t.after(() => s.close());

  const leer = await s.app.inject({ method: 'GET', url: '/api/brosiedler', headers: s.anna });
  assert.equal(leer.statusCode, 200, leer.body);
  assert.deepEqual(leer.json(), { plaetze: [] });

  const erst = await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/1', headers: s.anna, payload: { kopf: kopf(1000.7), daten: 'QUJD' } });
  assert.equal(erst.statusCode, 200, erst.body);
  assert.deepEqual(erst.json(), { ok: true });

  // Ein Gerät mit älterem Stand (eine Woche im Flugmodus) überschreibt nichts.
  const alt = await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/1', headers: s.anna, payload: { kopf: kopf(500, 3), daten: 'WFla' } });
  assert.deepEqual(alt.json(), { ok: false });
  const nachAlt = await s.app.inject({ method: 'GET', url: '/api/brosiedler/platz/1', headers: s.anna });
  assert.equal(nachAlt.json().daten, 'QUJD');
  assert.equal(nachAlt.json().kopf.bewohner, 10);

  const neu = await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/1', headers: s.anna, payload: { kopf: kopf(2000, 20), daten: 'REVG' } });
  assert.deepEqual(neu.json(), { ok: true });
  const liste = await s.app.inject({ method: 'GET', url: '/api/brosiedler', headers: s.anna });
  assert.deepEqual(liste.json(), { plaetze: [{ platz: 1, kopf: kopf(2000, 20), gespeichert: 2000 }] });

  // Ben sieht Annas Siedlung nicht.
  assert.deepEqual((await s.app.inject({ method: 'GET', url: '/api/brosiedler', headers: s.ben })).json(), { plaetze: [] });
  assert.equal((await s.app.inject({ method: 'GET', url: '/api/brosiedler/platz/1', headers: s.ben })).statusCode, 404);

  // Löschen mit älterer Zeit greift nicht, mit neuerer schon — und der Platz bleibt als Grabstein in der Liste.
  assert.deepEqual((await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/1/loeschen', headers: s.anna, payload: { gespeichert: 1500 } })).json(), { ok: false });
  assert.deepEqual((await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/1/loeschen', headers: s.anna, payload: { gespeichert: 3000 } })).json(), { ok: true });
  assert.deepEqual((await s.app.inject({ method: 'GET', url: '/api/brosiedler', headers: s.anna })).json(), { plaetze: [{ platz: 1, kopf: null, gespeichert: 3000 }] });
  assert.equal((await s.app.inject({ method: 'GET', url: '/api/brosiedler/platz/1', headers: s.anna })).statusCode, 404);
});

test('Brosiedler: falsche Plätze, kaputte Daten und Gäste ohne Anmeldung werden abgewiesen', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const gut = { kopf: kopf(1), daten: 'QUJD' };
  assert.equal((await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/3', headers: s.anna, payload: gut })).statusCode, 400);
  assert.equal((await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/0', headers: s.anna, payload: { ...gut, daten: 'kein base64!' } })).statusCode, 400);
  assert.equal((await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/0', headers: s.anna, payload: { kopf: { ...kopf(1), stufe: 9 }, daten: 'QUJD' } })).statusCode, 400);
  assert.equal((await s.app.inject({ method: 'GET', url: '/api/brosiedler' })).statusCode, 401);
  // Ein großer Stand passt durch die eigene Grenze, obwohl er über der allgemeinen liegt.
  const gross = 'A'.repeat(600_000);
  assert.ok(gross.length < BROSIEDLER_MAX_DATEN);
  const antwort = await s.app.inject({ method: 'POST', url: '/api/brosiedler/platz/0', headers: s.anna, payload: { kopf: kopf(5), daten: gross } });
  assert.equal(antwort.statusCode, 200, antwort.body.slice(0, 200));
});
