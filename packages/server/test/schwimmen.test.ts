/**
 * Schwimmen am Tisch (seit dem 05.12.2026, Tom: „schwimmen geht aktuell
 * nicht Multiplayer“): zwei echte Konten über die Leitung, zwei Bots, bis
 * nur noch eine Person im Boot ist.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { eq } from 'drizzle-orm';
import { schwimmen } from '@brauweg/game-schwimmen';

import * as schema from '../src/db/schema.js';
import { freigabeAuf, registry } from '../src/games/registry.js';
import { createTable, joinTable } from '../src/tables/service.js';
import { createVerifiedAccount } from './helpers.js';
import { startHarness } from './harness.js';
import { TestClient } from './client.js';

test('Schwimmen ist ein Tisch, auf Webseite und in der App spielbar', () => {
  assert.ok(registry.get('schwimmen'));
  assert.equal(freigabeAuf('schwimmen', 'web'), 'spielbar');
  assert.equal(freigabeAuf('schwimmen', 'app'), 'spielbar');
});

test('Durchstich: zwei Clients und zwei Bots spielen Schwimmen zu Ende', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const bert = await createVerifiedAccount(h.ctx, 'Bert');
  const table = await createTable(h.ctx.db, {
    accountId: anna.accountId,
    gameId: 'schwimmen',
    config: schwimmen.defaultConfig(),
    seats: 4,
    rounds: 1,
    fillWithBots: true,
  });
  await joinTable(h.ctx.db, table.id, bert.accountId);

  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'Anna');
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  a.join(table.id, 1, 'schwimmen');
  await a.waitFor(() => a.lastView !== null, 'erste Sicht fuer Anna');
  b.join(table.id, 1, 'schwimmen');
  await b.waitFor(() => b.lastView !== null, 'erste Sicht fuer Bert');

  assert.equal(a.lastView!.seat, 0);
  assert.equal(b.lastView!.seat, 1);
  const sicht = a.lastView!.view as { hand: unknown[]; mitte: unknown[] };
  assert.equal(sicht.hand.length, 3);
  assert.equal(sicht.mitte.length, 3);

  await a.waitFor(() => a.lastView?.finished === true, 'Partie-Ende', 90_000);
  await b.waitFor(() => b.lastView?.finished === true, 'Partie-Ende bei Bert', 90_000);
  assert.deepEqual(a.errors, [], 'kein Client-Fehler bei Anna');
  assert.deepEqual(b.errors, [], 'kein Client-Fehler bei Bert');

  const [party] = await h.ctx.db.select().from(schema.party).where(eq(schema.party.tableId, table.id));
  assert.equal(party!.status, 'finished');
});
