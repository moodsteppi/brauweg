/**
 * Tarnname am Tisch für Admins (src/tarnname.ts, src/http/tarnname-routen.ts).
 *
 * Geprüft wird, was Robin wollte: Mit Häkchen heißt ein Admin am Tisch wie
 * ein Bot (oder wie ein Name aus seiner eigenen Liste), ohne Profilbild — und
 * nur Admins kommen überhaupt an den Schalter.
 */

import { test } from 'node:test';
import { eq } from 'drizzle-orm';
import assert from 'node:assert/strict';

import { BOTNAMEN } from '../src/botnamen.js';
import { createSession } from '../src/auth/service.js';
import * as s from '../src/db/schema.js';
import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { saubereListe, tarnKandidaten, tarnungSetzen } from '../src/tarnname.js';
import { TestClient } from './client.js';
import { startHarness, tableWithTwoHumans } from './harness.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

test('tarnKandidaten: eigene Liste zuerst, sonst Bot-Namen ab fester Stelle je Konto', () => {
  assert.deepEqual(tarnKandidaten('konto', ['Lotte', 'Käpt’n']), ['Lotte', 'Käpt’n']);
  const a = tarnKandidaten('konto-a', []);
  assert.equal(a.length, BOTNAMEN.length);
  assert.deepEqual(tarnKandidaten('konto-a', []), a, 'fest je Konto');
  assert.ok(new Set(['k1', 'k2', 'k3', 'k4'].map((k) => tarnKandidaten(k, [])[0])).size > 1);
});

test('saubereListe: getrimmt, ohne Leere und Doppelte, gekürzt', () => {
  assert.deepEqual(saubereListe([' Lotte ', '', 'x', 'lotte', 'Ein sehr sehr langer Name']), ['Lotte', 'Ein sehr sehr la']);
});

test('Schalter: nur Admins; mit Häkchen tragen Name und Bild des Kontos überall die Tarnung, aus kommt das Echte zurück', async (t) => {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const robin = await createVerifiedAccount(ctx, 'Robin');
  const ben = await createVerifiedAccount(ctx, 'Ben');
  await ctx.db.update(s.account).set({ avatar: 'data:image/png;base64,iVBORw0KGgo=' }).where(eq(s.account.id, robin.accountId));
  const app = await buildApp({
    db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30,
    admins: { istAdmin: async (id: string) => id === robin.accountId, loeseCodeEin: async () => false },
  });
  t.after(async () => {
    runtime.shutdown();
    await app.close();
    await ctx.close();
  });
  const kopfR = { authorization: `Bearer ${await createSession(ctx.auth, robin.accountId)}` };
  const kopfB = { authorization: `Bearer ${await createSession(ctx.auth, ben.accountId)}` };

  assert.equal((await app.inject({ url: '/api/me/tarnname', headers: kopfB })).statusCode, 403);
  assert.equal((await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfB, payload: { an: true, eigene: [] } })).statusCode, 403);

  const leer = await app.inject({ url: '/api/me/tarnname', headers: kopfR });
  assert.deepEqual(leer.json(), { an: false, eigene: [], name: 'Robin' });
  // Ben trägt schon „Ben“: Die Tarnung nimmt den nächsten freien Namen der Liste.
  const gesetzt = await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfR, payload: { an: true, eigene: [' Ben', 'Lotte', 'lotte', ''] } });
  assert.equal(gesetzt.statusCode, 200, gesetzt.body);
  assert.deepEqual(gesetzt.json(), { an: true, eigene: ['Ben', 'Lotte'], name: 'Lotte' });
  // Kontoweit: /api/me trägt den Tarnnamen, das Profilbild ist weg.
  const ich = (await app.inject({ url: '/api/me', headers: kopfR })).json();
  assert.equal(ich.displayName, 'Lotte');
  assert.equal(ich.avatarUrl, null);
  assert.equal((await app.inject({ url: `/api/avatars/${robin.accountId}` })).statusCode, 404);

  // Alle Namen der Liste vergeben → Fehler statt doppelter Name.
  const voll = await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfR, payload: { an: true, eigene: ['Ben'] } });
  assert.equal(voll.statusCode, 409);
  assert.equal(voll.json().code, 'tarnnameVergeben');

  // Aus: echter Name und echtes Bild kommen zurück.
  const aus = await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfR, payload: { an: false, eigene: ['Lotte'] } });
  assert.deepEqual(aus.json(), { an: false, eigene: ['Lotte'], name: 'Robin' });
  const wieder = (await app.inject({ url: '/api/me', headers: kopfR })).json();
  assert.equal(wieder.displayName, 'Robin');
  assert.equal(wieder.avatarUrl, `/api/avatars/${robin.accountId}`);

  // Ohne eigene Liste: ein Bot-Name, und beim nächsten Einschalten derselbe.
  const bot1 = (await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfR, payload: { an: true, eigene: [] } })).json();
  assert.ok(BOTNAMEN.includes(bot1.name));
  await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfR, payload: { an: false, eigene: [] } });
  const bot2 = (await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfR, payload: { an: true, eigene: [] } })).json();
  assert.equal(bot2.name, bot1.name);
});

test('Am Tisch: der getarnte Admin heißt wie sein Konto jetzt, ohne Profilbild', async (t) => {
  const h = await startHarness({ botDelayMs: 0 }, 0);
  const { anna, bert, table } = await tableWithTwoHumans(h);
  const { name } = await tarnungSetzen(h.ctx.db, anna.accountId, true, []);
  assert.ok(BOTNAMEN.includes(name));
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  b.passive = true;
  t.after(async () => {
    b.close();
    await h.close();
  });
  b.join(table.id);
  await b.waitFor(() => b.lastTable !== null, 'Tisch für Bert');
  const sitzAnna = b.lastTable!.seats.find((sitz) => sitz.accountId === anna.accountId)!;
  assert.equal(sitzAnna.displayName, name);
  assert.equal(sitzAnna.avatarUrl, null);
  // Kein Bot am Tisch trägt denselben Namen.
  const botNamen = b.lastTable!.seats.filter((sitz) => sitz.isBot).map((sitz) => sitz.displayName);
  assert.ok(!botNamen.includes(name));
});
