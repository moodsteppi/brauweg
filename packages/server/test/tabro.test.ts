/**
 * Tabro am Tisch (27.12.2026): vier Konten über die Leitung. Geprüft wird vor
 * allem, was das ratende Team wirklich geschickt bekommt — die Regeln selbst
 * prüft das Modul (packages/game-tabro/test).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { TabroSicht } from '@brauweg/game-tabro';

import { freigabeAuf } from '../src/games/registry.js';
import { spielname } from '../src/push/texte.js';
import { ENVELOPE_VERSION } from '../src/realtime/protocol.js';
import { createTable, joinTable } from '../src/tables/service.js';
import { createVerifiedAccount } from './helpers.js';
import { startHarness } from './harness.js';
import { TestClient } from './client.js';
import { woerterbuchText } from './woerterbuch.js';

test('Tabro ist auf Webseite und in der App spielbar und heißt in der Mitteilung wie im Client', () => {
  assert.equal(freigabeAuf('tabro', 'web'), 'spielbar');
  assert.equal(freigabeAuf('tabro', 'app'), 'spielbar');
  assert.equal(spielname('tabro'), /'game\.tabro': '([^']+)'/.exec(woerterbuchText())?.[1]);
});

test('Durchstich: zu viert am Achtertisch starten, erklären, summen — das ratende Team bekommt die Karte nie', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const konten = [];
  for (const n of ['Anna', 'Bert', 'Cara', 'Dirk']) konten.push(await createVerifiedAccount(h.ctx, n));
  const tisch = await createTable(h.ctx.db, {
    accountId: konten[0]!.accountId, gameId: 'tabro', config: { tableSize: 8, rounds: 4 }, seats: 8, rounds: 4,
  });
  for (const k of konten.slice(1)) await joinTable(h.ctx.db, tisch.id, k.accountId);

  const clients: TestClient[] = [];
  for (const k of konten) {
    const c = await TestClient.connect(h.wsUrl, await h.cookieFor(k.accountId));
    c.passive = true;
    clients.push(c);
    c.join(tisch.id, 1, 'tabro');
    await c.waitFor(() => c.lastTable !== null, 'Tisch');
  }
  const schicke = (c: TestClient, rest: object): void =>
    c.raw({ v: ENVELOPE_VERSION, game: 'tabro', tableId: tisch.id, ...rest });
  const sicht = (c: TestClient): TabroSicht => c.lastView!.view as TabroSicht;
  const alle = (was: (s: TabroSicht) => boolean, text: string): Promise<unknown> =>
    Promise.all(clients.map((c) => c.waitFor(() => c.lastView !== null && was(sicht(c)), text)));

  schicke(clients[0]!, { type: 'startNow' });
  await alle((s) => s.phase === 'aufstellung' && s.sitze === 4, 'Aufstellung zu viert');

  schicke(clients[0]!, { type: 'action', action: { art: 'los' } });
  await alle((s) => s.phase === 'bereit', 'bereit');
  const erklaerer = clients[sicht(clients[0]!).erklaerer!]!;
  schicke(erklaerer, { type: 'action', action: { art: 'los' } });
  await alle((s) => s.phase === 'erklaeren', 'es wird erklärt');
  assert.ok(erklaerer.lastView!.interludeDeadline, 'die Uhr kommt vom Server');

  const rater = clients.find((c) => sicht(c).rolle === 'rater')!;
  const waechter = clients.find((c) => sicht(c).rolle === 'waechter')!;
  const begriffe: string[] = [sicht(erklaerer).karte!.begriff];
  assert.deepEqual(sicht(waechter).karte, sicht(erklaerer).karte);

  schicke(erklaerer, { type: 'action', action: { art: 'erraten', karte: 0 } });
  await alle((s) => s.karteNr === 1, 'zweite Karte');
  begriffe.push(sicht(erklaerer).karte!.begriff);
  schicke(waechter, { type: 'action', action: { art: 'verboten', karte: 1 } });
  await alle((s) => s.karteNr === 2, 'dritte Karte');
  begriffe.push(sicht(erklaerer).karte!.begriff);
  assert.equal(sicht(rater).zugPunkte, 0);

  // Mit Anführungszeichen gesucht, also als ganzer Text: Jede Partie-Nachricht
  // trägt das Feld `cupPokale`, und „Pokal" ist auch eine Karte.
  const beimRater = JSON.stringify(rater.verlauf);
  for (const b of begriffe) {
    assert.ok(!beimRater.includes(JSON.stringify(b)), `das ratende Team hat „${b}" bekommen`);
  }

  schicke(rater, { type: 'action', action: { art: 'verboten', karte: 2 } });
  await rater.waitFor(() => rater.errors.length > 0, 'Summer des ratenden Teams abgewiesen');
  assert.equal(sicht(erklaerer).karteNr, 2);
});
