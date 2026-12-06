/**
 * Laufenden Tisch von der Startseite aus verlassen (05.12.2026).
 *
 * Testrunde Robin + Tom: Nach „X → Tisch verlassen“ auf der Startseite stand
 * der Tisch trotzdem wieder als „Du bist noch in einer Runde“ da. `/leave`
 * lief bei einem laufenden Tisch in `leaveLobby` und scheiterte dort still
 * mit 409, und selbst ein Verlassen über die Runtime hätte den Tisch nicht
 * aus `activeTableFor` genommen. Seither:
 *
 * - `{ endgueltig: true }` (nur die Startseite schickt das) übergibt den Sitz
 *   an einen Bot und vermerkt `verlassen_am` — der Tisch läuft weiter, taucht
 *   für diesen Spieler aber nicht mehr als „Weiterspielen“ auf.
 * - Ohne die Angabe bleibt alles wie vorher: Die Spielbildschirme rufen
 *   `/leave` beim bloßen Zurückgehen, und das darf niemanden aus der Partie
 *   werfen.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { activeTableFor } from '../src/tables/service.js';
import { startHarness, tableWithTwoHumans } from './harness.js';

test('endgültiges Verlassen: Bot übernimmt, der Tisch verschwindet aus „Weiterspielen“', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());
  const { anna, bert, table } = await tableWithTwoHumans(h);
  await h.runtime.start(table.id);

  const verlassen = (accountId: string, body: object) =>
    h.cookieFor(accountId).then((cookie) =>
      fetch(`${h.baseUrl}/api/tables/${table.id}/leave`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );

  // Ohne endgueltig: wie bisher, Bert bleibt am Tisch.
  const zurueck = await verlassen(bert.accountId, {});
  assert.notEqual(zurueck.status, 500);
  assert.equal((await activeTableFor(h.ctx.db, bert.accountId))?.tableId, table.id);
  assert.equal(h.runtime.get(table.id)!.leftSeats.size, 0);

  const weg = await verlassen(anna.accountId, { endgueltig: true });
  assert.equal(weg.status, 200, await weg.text());
  assert.equal(await activeTableFor(h.ctx.db, anna.accountId), null);
  const party = h.runtime.get(table.id)!;
  assert.ok(party.leftSeats.has(0), 'Annas Sitz gilt als verlassen');
  assert.ok(party.botControlled.has(0), 'ein Bot spielt für Anna weiter');
  // Bert sitzt weiter an seinem laufenden Tisch.
  assert.equal((await activeTableFor(h.ctx.db, bert.accountId))?.tableId, table.id);
});
