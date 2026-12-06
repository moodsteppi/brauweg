/**
 * Live-Blick fuers Team (src/team-live.ts, GET /api/team/live).
 *
 * Festgehalten:
 *   1. Ohne Schluessel gibt es die Route nicht (404) — sie nennt Namen.
 *   2. Mit Schluessel: wartende und laufende Tische mit Spiel, Sitzen, Namen,
 *      Gast-Kennzeichen und Summen. Beendete Tische fehlen.
 *   3. Keine Mail-Adressen in der Antwort.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { and, eq } from 'drizzle-orm';

import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createTable, joinTable } from '../src/tables/service.js';
import type { TeamLive } from '../src/team-live.js';
import { createTestContext, createVerifiedAccount, schema, seedInvite } from './helpers.js';

const SCHLUESSEL = 'team-schluessel-mindestens-20';

test('GET /api/team/live: nur mit Schluessel, Tische mit Sitzen und Namen', async (t) => {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({
    db: ctx.db,
    runtime,
    auth: ctx.auth,
    cookieSecure: false,
    sessionTtlDays: 30,
    teamSchluessel: SCHLUESSEL,
  });
  t.after(async () => {
    runtime.shutdown();
    await app.close();
    await ctx.close();
  });

  const anna = await createVerifiedAccount(ctx, 'Anna');
  const [gast] = await ctx.db.insert(schema.account).values({ displayName: 'Laufkunde', gastSeit: new Date() }).returning();
  const tisch = await createTable(ctx.db, { accountId: anna.accountId, gameId: 'partykiste', seats: 4, rounds: 3 });
  await joinTable(ctx.db, tisch.id, anna.accountId);
  await joinTable(ctx.db, tisch.id, gast!.id);
  // Ein Hausspieler (hausrunden.ts) sitzt als Bot mit Konto am Tisch — kein Mensch.
  const [haus] = await ctx.db.insert(schema.account).values({ displayName: 'Marie', hausspieler: true }).returning();
  await ctx.db.update(schema.tableSeat).set({ accountId: haus!.id, isBot: true }).where(and(eq(schema.tableSeat.tableId, tisch.id), eq(schema.tableSeat.seatIndex, 3)));
  // Ein beendeter Tisch gehoert nicht in den Live-Blick.
  // Von Bert: Wer einen neuen Tisch aufmacht, verlaesst seinen wartenden.
  const bert = await createVerifiedAccount(ctx, 'Bert');
  const alt = await createTable(ctx.db, { accountId: bert.accountId, gameId: 'partykiste', seats: 4, rounds: 3 });
  await ctx.db.update(schema.gameTable).set({ status: 'finished' }).where(eq(schema.gameTable.id, alt.id));

  const ohne = await app.inject({ method: 'GET', url: '/api/team/live' });
  assert.equal(ohne.statusCode, 404);

  const mit = await app.inject({ method: 'GET', url: '/api/team/live', headers: { 'x-team-schluessel': SCHLUESSEL } });
  assert.equal(mit.statusCode, 200);
  const live = mit.json<TeamLive>();

  assert.equal(live.tische.length, 1);
  const [lt] = live.tische;
  assert.equal(lt!.id, tisch.id);
  assert.equal(lt!.spiel, 'partykiste');
  assert.equal(lt!.status, 'waiting');
  const besetzt = lt!.sitze.filter((z) => z.name);
  assert.deepEqual(
    besetzt.map((z) => [z.name, z.gast, z.haus]).sort(),
    [
      ['Anna', false, false],
      ['Laufkunde', true, false],
      ['Marie', false, true],
    ],
  );
  assert.deepEqual(live.summe, { tische: 1, laufend: 0, wartend: 1, menschen: 2, gaeste: 1, hausspieler: 1 });
  assert.deepEqual(live.spiele, { partykiste: { laufend: 0, wartend: 1 } });
  assert.doesNotMatch(mit.body, /@/, 'keine Mail-Adressen');
});
