/**
 * Auffuell-Bots kaufen auch dann, wenn der Mensch vor ihnen nichts tut.
 *
 * Die Plattform plant Botzuege nur fuer den Sitz, den das Modul nennt. Bis zum
 * 02.01.2027 nannte Tafelrunde den untaetigen Menschen auf Sitz 0, und die Bots
 * gingen mit leerem Brett in den Kampf. Die Regel selbst prueft
 * packages/game-tafelrunde/test/botsitze.test.ts; hier geht es darum, dass
 * `botSeats` wirklich bis zum Modul kommt und die Botzuege geplant werden.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { tafelrunde } from '@brauweg/game-tafelrunde';

import { createTable } from '../src/tables/service.js';
import { TestClient } from './client.js';
import { startHarness } from './harness.js';
import { createVerifiedAccount } from './helpers.js';

interface Sicht {
  readonly phase: string;
  readonly gegner: readonly { readonly sitz: number; readonly brett: readonly unknown[] }[];
}

test('nach der ersten Ladenfrist haben die Bots gekauft, obwohl der Mensch nichts tut', async (t) => {
  // Die Frist ist kurz gegen die echten 45 s, aber reichlich fuer die Botzuege
  // (Takt 0) — auch auf einem ausgelasteten Rechner. Die Schaupause ist lang,
  // damit die Kampfphase beim Nachsehen noch steht.
  const h = await startHarness({ phaseMaxMs: 4_000, interludeMaxMs: 5_000, botDelayMs: 0 });
  t.after(() => h.close());

  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const table = await createTable(h.ctx.db, {
    accountId: anna.accountId,
    gameId: 'tafelrunde',
    seats: 4,
    rounds: 1,
    fillWithBots: true,
  });

  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId), 'anna');
  t.after(() => a.close());
  a.passive = true;
  a.join(table.id, tafelrunde.protocolVersion, 'tafelrunde');

  await a.waitFor(() => (a.lastView?.view as Sicht | undefined)?.phase === 'kampf', 'erster Kampf');

  const { gegner } = a.lastView!.view as Sicht;
  assert.deepEqual(gegner.map((g) => g.sitz), [1, 2, 3]);
  for (const bot of gegner) {
    assert.ok(bot.brett.some((k) => k !== null), `Bot auf Sitz ${bot.sitz} hat ein leeres Brett`);
  }
});
