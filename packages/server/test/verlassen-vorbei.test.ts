/**
 * Einen Tisch verlassen, der schon vorbei ist (06.12.2026, Filler-Überarbeitung Punkt 7).
 *
 * Niklas sah auf der Startseite nach „X → Ja, verlassen“ am Banner „Filler –
 * Zurück an den Tisch“ die Meldung „Der Tisch ließ sich nicht verlassen“.
 * Auf Staging nachgestellt: Der Banner hält den Stand vom letzten Laden. Ist
 * der KI-Tisch inzwischen geschlossen (`abandoned`, etwa über den Zurück-Pfeil
 * auf einem anderen Gerät) oder zu Ende (`finished`), griff in `/leave` weder
 * `verlasseKiTisch` (nur `running`) noch der Zweig für laufende Tische — der
 * Weg fiel in `leaveLobby` und die antwortete 409 `tableAlreadyStarted`.
 *
 * Wer einen vorbeiseienden Tisch verlassen will, hat sein Ziel schon erreicht:
 * Das ist kein Fehler, sondern ein „ok“.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';

import * as s from '../src/db/schema.js';
import { activeTableFor, createTable } from '../src/tables/service.js';
import { createVerifiedAccount } from './helpers.js';
import { CONFIG, startHarness } from './harness.js';

async function kiTisch(h: Awaited<ReturnType<typeof startHarness>>) {
  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const table = await createTable(h.ctx.db, {
    accountId: anna.accountId,
    gameId: 'doppelkopf',
    config: CONFIG,
    seats: 4,
    rounds: 4,
    fillWithBots: true,
  });
  await h.runtime.start(table.id);
  const verlassen = (body: object) =>
    h.cookieFor(anna.accountId).then((cookie) =>
      fetch(`${h.baseUrl}/api/tables/${table.id}/leave`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );
  return { anna, table, verlassen };
}

test('ein schon geschlossener KI-Tisch lässt sich von der Startseite ohne Fehler verlassen', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());
  const { anna, verlassen } = await kiTisch(h);

  // Erstes Verlassen (Zurück-Pfeil im Spiel) schließt den KI-Tisch.
  const zurueck = await verlassen({});
  assert.equal(zurueck.status, 200, await zurueck.text());
  assert.equal(await activeTableFor(h.ctx.db, anna.accountId), null);

  // Die Startseite kennt den Tisch noch als laufend und schickt `endgueltig`.
  const x = await verlassen({ endgueltig: true });
  assert.equal(x.status, 200, await x.text());
});

test('ein zu Ende gespielter Tisch lässt sich ohne Fehler verlassen', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());
  const { table, verlassen } = await kiTisch(h);

  await h.ctx.db.update(s.gameTable).set({ status: 'finished' }).where(eq(s.gameTable.id, table.id));

  const x = await verlassen({ endgueltig: true });
  assert.equal(x.status, 200, await x.text());
  const ohne = await verlassen({});
  assert.equal(ohne.status, 200, await ohne.text());
  // Der Tisch bleibt, was er war — Verlassen schreibt kein Ergebnis um.
  const [zeile] = await h.ctx.db.select().from(s.gameTable).where(eq(s.gameTable.id, table.id));
  assert.equal(zeile?.status, 'finished');
});
