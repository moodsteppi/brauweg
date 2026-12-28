/**
 * Wer am Tisch verbunden ist — über echte Leitungen (27.12.2026).
 *
 * Nach dem Start aus dem Wartebereich wusste die Laufzeit von niemandem, dass
 * er da ist: Trennte sich EINER, endete die Partie nach der Frist für alle.
 * Und starb eine von zwei Leitungen desselben Kontos (Netzwechsel am Handy),
 * galt es als weg, obwohl die andere stand.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { VERBINDUNGEN_JE_KONTO } from '../src/realtime/gateway.js';
import type { LiveParty } from '../src/runtime/party.js';
import { createTable, joinTable } from '../src/tables/service.js';
import { TestClient } from './client.js';
import { createVerifiedAccount } from './helpers.js';
import { CONFIG, startHarness, tableWithFourHumans, waitingTable, type Harness } from './harness.js';

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function verbinde(h: Harness, konto: string, tischId: string): Promise<TestClient> {
  const c = await TestClient.connect(h.wsUrl, await h.cookieFor(konto));
  c.passive = true;
  c.join(tischId);
  await c.waitFor(() => c.lastTable !== null, 'Tischzustand');
  return c;
}

test('Start aus dem Wartebereich: trennt sich einer, läuft die Partie weiter; trennen sich alle, endet sie', async (t) => {
  const FRIST = 400;
  const h = await startHarness({ absenceMs: FRIST });
  t.after(() => h.close());
  const ausgaenge: string[] = [];
  const innen = h.runtime as unknown as { finish(party: LiveParty, ausgang: string): Promise<void> };
  const echt = innen.finish.bind(h.runtime);
  innen.finish = (party, ausgang) => {
    ausgaenge.push(ausgang);
    return echt(party, ausgang);
  };

  const { anna, table } = await waitingTable(h);
  const clients = [await verbinde(h, anna.accountId, table.id)];
  // Alle sitzen und warten verbunden; erst das `join` des Letzten startet den Tisch.
  for (const name of ['Bert', 'Cara', 'Dora']) {
    assert.equal(h.runtime.get(table.id), undefined);
    const { accountId } = await createVerifiedAccount(h.ctx, name);
    await joinTable(h.ctx.db, table.id, accountId);
    clients.push(await verbinde(h, accountId, table.id));
  }
  const party = h.runtime.get(table.id)!;
  assert.equal(party.online.size, 4);

  clients[0]!.close();
  await clients[1]!.waitFor(() => party.online.size === 3, 'der Verlust kommt an');
  await pause(3 * FRIST);
  assert.equal(party.finished, false, 'die drei anderen spielen weiter');

  for (const c of clients.slice(1)) c.close();
  await clients[1]!.waitFor(() => party.finished && !party.abrechnungLaeuft, 'niemand mehr da');
  assert.deepEqual(ausgaenge, ['verbindung_verloren']);
});

for (const weg of ['Leitung stirbt', 'verlassen', 'Tischwechsel'] as const) {
  test(`zwei Leitungen eines Kontos, ${weg}: weg ist es erst mit der zweiten`, async (t) => {
    const h = await startHarness();
    t.after(() => h.close());
    const { accounts, table } = await tableWithFourHumans(h);
    // Ein öffentlicher Tisch zum Hinwechseln; dort schaut das Konto nur zu.
    const anderer = await createTable(h.ctx.db, {
      accountId: (await createVerifiedAccount(h.ctx, 'Emil')).accountId,
      gameId: 'doppelkopf', config: CONFIG, seats: 4, rounds: 4,
    });
    const [konto, zeuge] = [accounts[0]!.accountId, accounts[1]!.accountId];
    const alt = await verbinde(h, konto, table.id);
    const neu = await verbinde(h, konto, table.id);
    const z = await verbinde(h, zeuge, table.id);
    const party = h.runtime.get(table.id)!;
    const sitz = (id: string): number => party.seats.find((s) => s.accountId === id)!.index;

    const geh = (c: TestClient): void => {
      if (weg === 'Leitung stirbt') c.close();
      else if (weg === 'verlassen') c.roh({ game: 'doppelkopf', type: 'leave', tableId: table.id });
      else c.join(anderer.id);
    };
    geh(alt);
    // Der Zeuge geht danach denselben Weg: Kam seine Meldung an, dann die erste auch.
    geh(z);
    await neu.waitFor(() => !party.online.has(sitz(zeuge)), 'der Zeuge ist weg');
    await pause(100);
    assert.ok(party.online.has(sitz(konto)), 'die zweite Leitung hält das Konto am Tisch');
    assert.equal(party.absentSince.has(sitz(konto)), false);

    geh(neu);
    await neu.waitFor(() => !party.online.has(sitz(konto)), 'jetzt ist das Konto weg');
    assert.ok(party.absentSince.has(sitz(konto)));
    for (const c of [alt, neu, z]) c.close();
  });
}

/** Ein laufender Tisch, an dem nur der Zeuge verbunden ist; um `konto` geht es. */
async function nurZeugeVerbunden(h: Harness) {
  const { accounts, table } = await tableWithFourHumans(h);
  const [konto, zeuge] = [accounts[0]!.accountId, accounts[1]!.accountId];
  const z = await verbinde(h, zeuge, table.id);
  const party = h.runtime.get(table.id)!;
  const online = (id: string): boolean => party.online.has(party.seats.find((s) => s.accountId === id)!.index);
  return { tischId: table.id, konto, zeuge, z, online };
}

test('Leitung stirbt während der Sitzungsprüfung: das Konto gilt nicht als verbunden, und keine tote Leitung zählt mit', async (t) => {
  // Die verzögerte Sitzungsprüfung weitet die Lücke, in der `close` vor der Verbindung kommt.
  const h = await startHarness({}, 200);
  t.after(() => h.close());
  const { tischId, konto, zeuge, z, online } = await nurZeugeVerbunden(h);

  // So viele, wie ein Konto offen haben darf: Zählte jede tote weiter mit, käme keine lebende mehr durch.
  for (let i = 0; i < VERBINDUNGEN_JE_KONTO; i++) {
    const c = await TestClient.connect(h.wsUrl, await h.cookieFor(konto));
    c.passive = true;
    c.join(tischId);
    c.close();
  }
  await pause(800);
  assert.equal(online(konto), false);
  assert.ok(online(zeuge));

  const wieder = await verbinde(h, konto, tischId);
  assert.ok(online(konto), 'die nächste Leitung wird angenommen');
  for (const c of [wieder, z]) c.close();
});

test('Leitung stirbt während des Beitritts: das Konto gilt danach nicht als verbunden', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());
  const { tischId, konto, zeuge, z, online } = await nurZeugeVerbunden(h);
  // Die Leitung steht schon: Das Konto schaut an einem anderen Tisch zu.
  const anderer = await createTable(h.ctx.db, {
    accountId: (await createVerifiedAccount(h.ctx, 'Emil')).accountId,
    gameId: 'doppelkopf', config: CONFIG, seats: 4, rounds: 4,
  });
  const c = await verbinde(h, konto, anderer.id);

  // Die Testdatenbank antwortet sonst, bevor der Abriss beim Server ankommt. Solange diese
  // Transaktion offen ist, warten die Abfragen des Beitritts, und der Abgang ist zuerst da.
  await h.ctx.db.transaction(async () => {
    c.join(tischId);
    c.close();
    await pause(300);
  });
  await pause(300);
  assert.equal(online(konto), false);
  assert.ok(online(zeuge));
  z.close();
});
