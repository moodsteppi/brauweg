/**
 * Ausgeschieden und gegangen (30.12.2026, vor dem Neujahrscup).
 *
 * Wer gegen Bots ausschied und gleich „Noch einmal" oder das X der Startseite
 * tippte, bekam keine Cup-Pokale: `verlasseKiTisch` warf die Partie weg, obwohl
 * der Platz längst feststand. Jetzt spielen die Bots zu Ende, und gebucht wird
 * wie für jemanden, der bis zum Schluss zusieht. Wer noch im Spiel ist und
 * geht, gibt weiterhin auf.
 */

import { test, type TestContext as Lauf } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';

import type { Partie as Bluff } from '@brauweg/game-brobluff';
import { type DreckBroPartie, VOLL } from '@brauweg/game-dreckbro';
import type { Partie as Schwimmen } from '@brauweg/game-schwimmen';
import type { TafelrundePartie } from '@brauweg/game-tafelrunde';

import { requireModule } from '../src/games/registry.js';
import type { LiveParty } from '../src/runtime/party.js';
import { activeTableFor, createTable } from '../src/tables/service.js';
import { createVerifiedAccount, schema as s } from './helpers.js';
import { startHarness } from './harness.js';

/**
 * Der Mensch ist als Erster raus, und den Bots fehlt nur noch ein Fehler bis
 * zum Ausscheiden: So endet die Partie nach wenigen Runden. In DreckBro ist er
 * stattdessen als Erster fertig, und den Bots fehlt noch eine Stufe.
 */
const AUSGESCHIEDEN = {
  brobluff: (state: unknown, sitz: number): Bluff => {
    const p = state as Bluff;
    return {
      ...p,
      fehler: p.fehler.map((_, i) => (i === sitz ? 3 : 2)),
      ausgeschieden: [sitz],
      haende: p.haende.map((hand, i) => (i === sitz ? [] : hand)),
      amZug: (sitz + 1) % p.sitze,
    };
  },
  schwimmen: (state: unknown, sitz: number): Schwimmen => {
    const p = state as Schwimmen;
    return {
      ...p,
      leben: p.leben.map((_, i) => (i === sitz ? -1 : 0)),
      rausIn: p.rausIn.map((_, i) => (i === sitz ? 0 : null)),
      haende: p.haende.map((hand, i) => (i === sitz ? [] : hand)),
      phase: 'zug',
      wertung: null,
      dran: (sitz + 1) % p.sitze,
    };
  },
  dreckbro: (state: unknown, sitz: number): DreckBroPartie => {
    const p = state as DreckBroPartie;
    return {
      ...p,
      pinguine: p.pinguine.map((reihe, i) =>
        reihe.map((pinguin, nr) => ({ ...pinguin, dreck: i === sitz || nr > 0 ? VOLL : VOLL - 1 })),
      ),
      imZiel: [sitz],
      amZug: (sitz + 1) % p.sitze,
    };
  },
  tafelrunde: (state: unknown, sitz: number): TafelrundePartie => {
    const p = state as TafelrundePartie;
    return {
      ...p,
      heere: Object.fromEntries(
        Object.entries(p.heere).map(([i, heer]) => [
          i,
          Number(i) === sitz ? { ...heer, leben: 0, ausRunde: 0 } : { ...heer, leben: 1 },
        ]),
      ),
    };
  },
} as const;

type Spiel = keyof typeof AUSGESCHIEDEN;

async function gegenBots(t: Lauf, gameId: Spiel) {
  const vorher = process.env.CUP_HEUTE;
  process.env.CUP_HEUTE = '2027-01-02';
  t.after(() => {
    if (vorher === undefined) delete process.env.CUP_HEUTE;
    else process.env.CUP_HEUTE = vorher;
  });
  const h = await startHarness({ interludeMaxMs: 20 });
  t.after(() => h.close());
  const { accountId } = await createVerifiedAccount(h.ctx, 'Anna');
  const sitze = gameId === 'tafelrunde' ? 4 : 3;
  const { id } = await createTable(h.ctx.db, {
    accountId, gameId, config: requireModule(gameId).defaultConfig(), seats: sitze, rounds: 1, fillWithBots: true,
  });
  const party = await h.runtime.start(id);
  const cookie = await h.cookieFor(accountId);
  return {
    h, id, accountId, party, sitze,
    /**
     * Die Bots warten danach bis `weiter()`: Sonst wäre die Partie manchmal zu
     * Ende, bevor das Verlassen beim Server ankommt, und die Probe bewiese nichts.
     */
    scheideAus(): void {
      (h.runtime as unknown as { schedule(party: LiveParty): void }).schedule = () => undefined;
      if (party.timer) clearTimeout(party.timer);
      party.timer = null;
      party.state = AUSGESCHIEDEN[gameId](party.state, h.runtime.seatOf(party, accountId)!);
    },
    weiter(): void {
      Reflect.deleteProperty(h.runtime, 'schedule');
      (h.runtime as unknown as { schedule(party: LiveParty): void }).schedule(party);
    },
    async verlassen(body: object): Promise<void> {
      const antwort = await fetch(`${h.baseUrl}/api/tables/${id}/leave`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      assert.equal(antwort.status, 200, await antwort.text());
    },
    status: async () => (await h.ctx.db.select().from(s.gameTable).where(eq(s.gameTable.id, id)))[0]!.status,
    sitz: async () =>
      (await h.ctx.db.select().from(s.tableSeat).where(eq(s.tableSeat.tableId, id))).find((z) => z.accountId === accountId)!,
    pokale: () => h.ctx.db.select().from(s.cupPokal),
  };
}

for (const gameId of Object.keys(AUSGESCHIEDEN) as Spiel[]) {
  const fertig = gameId === 'dreckbro';
  for (const endgueltig of [false, true]) {
    test(`${gameId}: ${fertig ? 'als Erster fertig' : 'ausgeschieden'} und ${endgueltig ? 'über das X' : 'mit „Noch einmal"'} gegangen — die Bots spielen zu Ende, die Pokale kommen`, async (t) => {
      const x = await gegenBots(t, gameId);
      x.scheideAus();
      await x.verlassen(endgueltig ? { endgueltig } : {});
      assert.equal(await x.status(), 'running', 'nicht weggeworfen');
      assert.ok((await x.sitz()).verlassenAm, 'am Sitz vermerkt');
      assert.equal(await activeTableFor(x.h.ctx.db, x.accountId), null, 'kein „Weiterspielen"');

      x.weiter();
      const ende = Date.now() + 60_000;
      while (!x.party.finished || x.party.abrechnungLaeuft) {
        if (Date.now() > ende) throw new Error('Zeit abgelaufen: Bots spielen zu Ende');
        await new Promise((r) => setTimeout(r, 10));
      }
      assert.equal(await x.status(), 'finished');
      assert.deepEqual((await x.pokale()).map((z) => [z.accountId, z.platz]), [[x.accountId, fertig ? 1 : x.sitze]]);
      // Nicht als Aussteiger gebucht: keine Strafe fürs Verlassen.
      assert.equal(x.party.leftSeats.size, 0);
      assert.ok((await x.h.ctx.db.select().from(s.trophyLedger)).every((z) => z.delta !== -10));
    });
  }

  test(`${gameId}: wer noch im Spiel ist und geht, gibt auf — die Partie wird weggeworfen`, async (t) => {
    const x = await gegenBots(t, gameId);
    await x.verlassen({});
    assert.equal(await x.status(), 'abandoned');
    assert.equal(x.h.runtime.get(x.id), undefined);
    assert.deepEqual(await x.pokale(), []);
  });
}

test('Ein angehaltener Tisch wird auch nach dem Ausscheiden geschlossen: Fortsetzen könnte ihn niemand', async (t) => {
  const x = await gegenBots(t, 'brobluff');
  x.party.paused = true;
  x.scheideAus();
  await x.verlassen({});
  assert.equal(await x.status(), 'abandoned');
});
