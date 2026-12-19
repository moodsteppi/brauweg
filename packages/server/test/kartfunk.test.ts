/**
 * Der Kartfunk (Pinguin-Kartrennen, seit dem 06.12.2026) geht am Modul
 * vorbei: Das Gateway reicht ihn an die anderen am Tisch weiter, stempelt
 * den Sitz und deckelt die Menge. Er erzeugt keine Sicht und keinen
 * Schnappschuss — fünfzehnmal je Sekunde und Gerät wäre das die Datenbank.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createTable, joinTable } from '../src/tables/service.js';
import { ENVELOPE_VERSION } from '../src/realtime/protocol.js';
import { createVerifiedAccount } from './helpers.js';
import { startHarness } from './harness.js';
import { TestClient } from './client.js';

test('der Kartfunk kommt beim anderen an, mit gestempeltem Sitz, und nicht zurück', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());
  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const bert = await createVerifiedAccount(h.ctx, 'Bert');
  const table = await createTable(h.ctx.db, { accountId: anna.accountId, gameId: 'kart', config: { strecke: 'burghof', runden: 3 }, seats: 2, rounds: 1 });
  await joinTable(h.ctx.db, table.id, bert.accountId);

  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'Anna');
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  t.after(() => {
    a.close();
    b.close();
  });
  a.passive = true;
  b.passive = true;
  a.join(table.id, 1, 'kart');
  b.join(table.id, 1, 'kart');
  await a.waitFor(() => a.lastView !== null, 'Partiebeginn bei Anna', 30_000);
  await b.waitFor(() => b.lastView !== null, 'Partiebeginn bei Bert', 30_000);
  const sichtenVorher = b.messages('view').length;

  a.raw({ v: ENVELOPE_VERSION, game: 'kart', type: 'kartfunk', tableId: table.id, zeit: 1.5, d: [0, 1, 2, 3], e: [[0, 4, 1]] });
  await b.waitFor(() => b.messages('kartfunk').length > 0, 'Funk bei Bert', 30_000);
  const funk = b.messages('kartfunk')[0] as unknown as { seat: number; zeit: number; d: number[]; e: number[][] };
  assert.equal(funk.seat, 0);
  assert.equal(funk.zeit, 1.5);
  assert.deepEqual(funk.d, [0, 1, 2, 3]);
  assert.deepEqual(funk.e, [[0, 4, 1]]);
  // Keine Sicht dazu: Der Funk läuft am Modul vorbei.
  assert.equal(b.messages('view').length, sichtenVorher);

  // Zu viele Zahlen sind kein Funk, sondern ein Fehler — und kommen drüben nicht an.
  await new Promise((r) => setTimeout(r, 60));
  a.raw({ v: ENVELOPE_VERSION, game: 'kart', type: 'kartfunk', tableId: table.id, zeit: 2, d: Array.from({ length: 1000 }, () => 1) });
  await a.waitFor(() => a.messages('error').length > 0, 'Ablehnung bei Anna', 30_000);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(b.messages('kartfunk').length, 1);
  assert.equal(a.messages('kartfunk').length, 0, 'der Absender bekommt seinen Funk nicht zurück');
});

test('BroLegends funkt über denselben Kanal: die Welt des Gastgebers kommt beim Gast an, auch mit mehr Zahlen als ein Kartrennen', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());
  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const bert = await createVerifiedAccount(h.ctx, 'Bert');
  const table = await createTable(h.ctx.db, { accountId: anna.accountId, gameId: 'brolegends', config: { kills: 7 }, seats: 2, rounds: 1 });
  await joinTable(h.ctx.db, table.id, bert.accountId);

  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'Anna');
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  t.after(() => {
    a.close();
    b.close();
  });
  a.passive = true;
  b.passive = true;
  a.join(table.id, 10, 'brolegends');
  b.join(table.id, 10, 'brolegends');
  await a.waitFor(() => a.lastView !== null, 'Partiebeginn bei Anna', 30_000);
  await b.waitFor(() => b.lastView !== null, 'Partiebeginn bei Bert', 30_000);

  // 500 Zahlen: mehr als die 320 des Kartrennens, weniger als die 800 von BroLegends.
  const welt = Array.from({ length: 500 }, (_, i) => i);
  a.raw({ v: ENVELOPE_VERSION, game: 'brolegends', type: 'kartfunk', tableId: table.id, zeit: 12, d: welt, e: [[1, 2, 3, 4, 5]] });
  await b.waitFor(() => b.messages('kartfunk').length > 0, 'Funk bei Bert', 30_000);
  const funk = b.messages('kartfunk')[0] as unknown as { seat: number; d: number[]; e: number[][] };
  assert.equal(funk.seat, 0);
  assert.equal(funk.d.length, 500);
  assert.deepEqual(funk.e, [[1, 2, 3, 4, 5]]);
});

test('ein Kartrennen nimmt weiter höchstens 320 Zahlen an', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());
  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const bert = await createVerifiedAccount(h.ctx, 'Bert');
  const table = await createTable(h.ctx.db, { accountId: anna.accountId, gameId: 'kart', config: { strecke: 'burghof', runden: 3 }, seats: 2, rounds: 1 });
  await joinTable(h.ctx.db, table.id, bert.accountId);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'Anna');
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  t.after(() => {
    a.close();
    b.close();
  });
  a.passive = true;
  b.passive = true;
  a.join(table.id, 1, 'kart');
  b.join(table.id, 1, 'kart');
  await a.waitFor(() => a.lastView !== null, 'Partiebeginn bei Anna', 30_000);
  await b.waitFor(() => b.lastView !== null, 'Partiebeginn bei Bert', 30_000);
  a.raw({ v: ENVELOPE_VERSION, game: 'kart', type: 'kartfunk', tableId: table.id, zeit: 2, d: Array.from({ length: 500 }, () => 1) });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(b.messages('kartfunk').length, 0, 'zu lang für ein Kartrennen: still verworfen');
});

/** Zwei Geräte an einem Kart-Tisch, beide in der Partie. */
async function kartTisch(t: { after: (f: () => void) => void }): Promise<{ a: TestClient; b: TestClient; tableId: string }> {
  const h = await startHarness();
  t.after(() => h.close());
  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const bert = await createVerifiedAccount(h.ctx, 'Bert');
  const table = await createTable(h.ctx.db, { accountId: anna.accountId, gameId: 'kart', config: { strecke: 'burghof', runden: 3 }, seats: 2, rounds: 1 });
  await joinTable(h.ctx.db, table.id, bert.accountId);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'Anna');
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  t.after(() => {
    a.close();
    b.close();
  });
  a.passive = true;
  b.passive = true;
  a.join(table.id, 1, 'kart');
  b.join(table.id, 1, 'kart');
  await a.waitFor(() => a.lastView !== null, 'Partiebeginn bei Anna', 30_000);
  await b.waitFor(() => b.lastView !== null, 'Partiebeginn bei Bert', 30_000);
  return { a, b, tableId: table.id };
}

test('Netz-Ausgleich: das Echo kommt nur zum Absender zurück, die Laufzeit geht an die anderen mit', async (t) => {
  const { a, b, tableId } = await kartTisch(t);
  a.raw({ v: ENVELOPE_VERSION, game: 'kart', type: 'kartfunk', tableId, zeit: 3, d: [0, 1], echo: 123456.5, l: 42 });
  await a.waitFor(() => a.messages('kartecho').length > 0, 'Echo bei Anna', 30_000);
  await b.waitFor(() => b.messages('kartfunk').length > 0, 'Funk bei Bert', 30_000);
  const echo = a.messages('kartecho')[0] as unknown as { echo: number; tableId: string };
  assert.equal(echo.echo, 123456.5);
  assert.equal(echo.tableId, tableId);
  const funk = b.messages('kartfunk')[0] as unknown as { l?: number; echo?: number };
  assert.equal(funk.l, 42);
  assert.equal(funk.echo, undefined, 'das Echo geht niemanden sonst etwas an');
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(b.messages('kartecho').length, 0);
});

test('Funk 30-mal je Sekunde: ein kurzer Stoß kommt ganz an, Dauerfeuer wird gebremst', async (t) => {
  const { a, b, tableId } = await kartTisch(t);
  // Fünf Funke auf einmal — wie nach einem Stocken im Handynetz. Die alte Sperre (40 ms) ließ nur den ersten durch.
  for (let i = 0; i < 5; i += 1) a.raw({ v: ENVELOPE_VERSION, game: 'kart', type: 'kartfunk', tableId, zeit: 1 + i / 30, d: [0, i] });
  await b.waitFor(() => b.messages('kartfunk').length >= 5, 'Stoß bei Bert', 30_000);
  // Leerlaufen lassen, dann sechzig auf einmal: Mehr als das Guthaben (8) kommt nicht durch.
  await new Promise((r) => setTimeout(r, 400));
  const vorher = b.messages('kartfunk').length;
  for (let i = 0; i < 60; i += 1) a.raw({ v: ENVELOPE_VERSION, game: 'kart', type: 'kartfunk', tableId, zeit: 5 + i / 1000, d: [0, i] });
  await new Promise((r) => setTimeout(r, 400));
  const durch = b.messages('kartfunk').length - vorher;
  assert.ok(durch >= 8 && durch <= 12, `durchgelassen: ${durch}`);
});
