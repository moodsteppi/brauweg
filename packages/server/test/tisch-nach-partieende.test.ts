/**
 * Zurueck an einen Tisch, dessen Partie zu Ende ist.
 *
 * Der Client zeigt „Diese Partie ist vorbei", sobald auf die Tischnachricht
 * keine Sicht folgt (useTable.ts, VORBEI_KARENZ_MS). Das stimmt nur, solange
 * der Server beides so haelt wie hier: Kennt er die Partie noch, schickt er die
 * Sicht mit; kennt er sie nicht mehr, kommt allein der Tisch.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { startHarness, tableWithTwoHumans, type Harness } from './harness.js';
import { TestClient } from './client.js';

const warte = (ms: number): Promise<void> => new Promise((weiter) => setTimeout(weiter, ms));

/** Spielt eine Partie zu Ende und kommt danach mit frischer Leitung zurueck. */
async function zurueckNachDemEnde(h: Harness): Promise<TestClient> {
  const { anna, bert, table } = await tableWithTwoHumans(h);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'Anna');
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId), 'Bert');
  a.join(table.id);
  b.join(table.id);
  await a.waitFor(() => a.lastView?.finished === true, 'Partie-Ende', 60_000);
  // Die kurze Aufbewahrung der ersten Probe ist dann sicher vorbei.
  await warte(500);

  const wieder = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'Anna wieder da');
  wieder.join(table.id);
  await wieder.waitFor(() => wieder.lastTable !== null, 'Tischnachricht');
  // Eine Sicht kaeme gleich hinter der Tischnachricht.
  await warte(300);
  return wieder;
}

test('ist die Partie vergessen, kommt beim Beitritt nur der beendete Tisch', async (t) => {
  const h = await startHarness({ finishedRetentionMs: 50 });
  t.after(() => h.close());

  const wieder = await zurueckNachDemEnde(h);
  assert.equal(wieder.lastTable!.status, 'finished');
  assert.equal(wieder.messages('view').length, 0, 'keine Sicht');
  assert.equal(wieder.messages('party').length, 0, 'keine Partienachricht');
  assert.deepEqual(wieder.errors, [], 'und keine Absage');
});

test('kennt der Server die Partie noch, kommt die Schlusssicht mit', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const wieder = await zurueckNachDemEnde(h);
  assert.equal(wieder.lastTable!.status, 'finished');
  assert.equal(wieder.lastView?.finished, true);
});
