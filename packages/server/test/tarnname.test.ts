/**
 * Tarnname am Tisch für Admins (src/tarnname.ts, src/http/tarnname-routen.ts).
 *
 * Geprüft wird, was Robin wollte: Mit Häkchen heißt ein Admin am Tisch wie
 * ein Bot (oder wie ein Name aus seiner eigenen Liste), ohne Profilbild — und
 * nur Admins kommen überhaupt an den Schalter.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BOTNAMEN } from '../src/botnamen.js';
import { createSession } from '../src/auth/service.js';
import * as s from '../src/db/schema.js';
import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { saubereListe, tarnnameFuer } from '../src/tarnname.js';
import { TestClient } from './client.js';
import { startHarness, tableWithTwoHumans } from './harness.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

test('tarnnameFuer: fest je Tisch, anders am nächsten, nie gleich einem Namen am Tisch', () => {
  const a = tarnnameFuer('tisch-1', 'konto', [], []);
  assert.ok(BOTNAMEN.includes(a));
  assert.equal(tarnnameFuer('tisch-1', 'konto', [], []), a);
  const andere = new Set(['tisch-2', 'tisch-3', 'tisch-4', 'tisch-5'].map((t) => tarnnameFuer(t, 'konto', [], [])));
  assert.ok(andere.size > 1, 'an verschiedenen Tischen verschiedene Namen');
  assert.notEqual(tarnnameFuer('tisch-1', 'konto', [], [a.toUpperCase()]), a);
  assert.ok(['Käpt’n', 'Lotte'].includes(tarnnameFuer('tisch-1', 'konto', ['Käpt’n', 'Lotte'], [])));
});

test('saubereListe: getrimmt, ohne Leere und Doppelte, gekürzt', () => {
  assert.deepEqual(saubereListe([' Lotte ', '', 'lotte', 'Ein sehr sehr langer Name']), ['Lotte', 'Ein sehr sehr la']);
});

test('Schalter: nur Admins lesen und setzen, die Liste kommt bereinigt zurück', async (t) => {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const robin = await createVerifiedAccount(ctx, 'Robin');
  const ben = await createVerifiedAccount(ctx, 'Ben');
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
  assert.deepEqual(leer.json(), { an: false, eigene: [] });
  const gesetzt = await app.inject({ method: 'PUT', url: '/api/me/tarnname', headers: kopfR, payload: { an: true, eigene: [' Lotte', 'lotte', ''] } });
  assert.equal(gesetzt.statusCode, 200, gesetzt.body);
  assert.deepEqual(gesetzt.json(), { an: true, eigene: ['Lotte'] });
  assert.deepEqual((await app.inject({ url: '/api/me/tarnname', headers: kopfR })).json(), { an: true, eigene: ['Lotte'] });
});

test('Am Tisch: der Admin mit Häkchen heißt wie ein Bot, ohne Profilbild; ohne Adminrecht wirkt das Häkchen nicht', async (t) => {
  let admin = '';
  const h = await startHarness({ botDelayMs: 0 }, 0, { admins: { istAdmin: async (id: string) => id === admin } });
  const { anna, bert, table } = await tableWithTwoHumans(h);
  admin = anna.accountId;
  await h.ctx.db.insert(s.adminTarnname).values([
    { accountId: anna.accountId, an: true, eigene: [] },
    // Bert ist kein Admin: Sein Häkchen in der Datenbank darf nichts ändern.
    { accountId: bert.accountId, an: true, eigene: ['Lotte'] },
  ]);
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  b.passive = true;
  t.after(async () => {
    b.close();
    await h.close();
  });
  b.join(table.id);
  await b.waitFor(() => b.lastTable !== null, 'Tisch für Bert');
  const sitzAnna = b.lastTable!.seats.find((sitz) => sitz.accountId === anna.accountId)!;
  const sitzBert = b.lastTable!.seats.find((sitz) => sitz.accountId === bert.accountId)!;
  assert.notEqual(sitzAnna.displayName, 'Anna');
  assert.ok(BOTNAMEN.includes(sitzAnna.displayName!), `Bot-Name statt ${sitzAnna.displayName}`);
  assert.equal(sitzAnna.avatarUrl, null);
  assert.equal(sitzBert.displayName, 'Bert');
});
