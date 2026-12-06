/**
 * Statistiken und Trophaeen aus Sicht der Spieler.
 *
 * Zwei Zahlenwelten mit Absicht: Die Rangliste zaehlt nur Tische ohne Bots,
 * das Profil jede beendete Partie. Beides wird hier ueber echte Partien
 * geprueft, nicht ueber direkt geschriebene Zeilen.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { and, eq, isNull } from 'drizzle-orm';

import { type ServerMessage } from '../src/realtime/protocol.js';
import { playerProfile } from '../src/social/service.js';
import { createTable } from '../src/tables/service.js';
import { createVerifiedAccount, schema } from './helpers.js';
import { startHarness, tableWithFourHumans, tableWithTwoHumans } from './harness.js';
import { TestClient } from './client.js';

/**
 * Die Partienachricht aus dem ABSCHLIESSENDEN Rundruf — die, welche die
 * gebuchten Trophaeen traegt. Null, solange sie nicht da ist.
 *
 * Ein Rundruf schickt je Verbindung erst die Sicht und DANACH die
 * Partienachricht (`sendState` in gateway.ts), also zwei getrennte
 * WebSocket-Rahmen. Der Empfaenger verarbeitet sie in zwei Ereignissen, und
 * dazwischen kann jeder Timer laufen — auch die 10-ms-Abfrage von `waitFor`.
 * Wer auf `lastView.finished` wartet und dann `messages('party').at(-1)`
 * liest, greift in genau diesem Spalt die VORIGE Partienachricht ab: die aus
 * der letzten Rundenpause, mit leerer Trophaeenliste. Unter der Last des
 * vollen Laufs trifft das regelmaessig — auf `staging` wie im Pull Request
 * (CI, 19./20.09.2026, "0 !== 4"); oertlich kommen beide Rahmen fast immer im
 * selben Durchlauf an, und der Test ist gruen.
 *
 * Gewartet wird deshalb auf die Nachricht selbst und nicht auf ein Merkmal,
 * von dem sie nur meistens begleitet wird. Gesucht wird sie ueber den
 * Verlauf: die erste Partienachricht ab der Sicht, die das Partie-Ende
 * meldet. Ausdruecklich NICHT "die erste mit Trophaeen" — das waere die
 * Zusicherung selbst, und ein Tisch, der gar nichts bucht, liefe dann in
 * einen Zeitablauf statt in einen sprechenden Fehler.
 */
function schlussmeldung(client: TestClient): Extract<ServerMessage, { type: 'party' }> | null {
  const verlauf = client.verlauf;
  const ende = verlauf.findIndex((m) => m.type === 'view' && m.finished);
  if (ende < 0) return null;
  return (verlauf.slice(ende).find((m) => m.type === 'party') ??
    null) as Extract<ServerMessage, { type: 'party' }> | null;
}

test('eine Partie mit Bots fuellt Profil und Rangliste', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const { anna, bert, table } = await tableWithTwoHumans(h);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId));
  a.join(table.id);
  b.join(table.id);
  await a.waitFor(() => schlussmeldung(a) !== null, 'Partie-Ende', 60_000);
  const schluss = schlussmeldung(a)!;

  const profil = await playerProfile(h.ctx.db, anna.accountId, anna.accountId);
  assert.equal(profil.totals.parties, 1, 'die Partie zaehlt im Profil');

  // Genau einer der Sitze hat gewonnen; wins muss zur Platzierung passen.
  const standings = schluss.standings as { place: number }[];
  assert.ok(standings.filter((s) => s.place === 1).length >= 1);

  // Bots schliessen die Wertung nicht mehr aus: gebucht wird auf die beiden
  // Konten-Sitze. Nullsummig ist das nicht - die Botplaetze bekommen ihren
  // Anteil schlicht nicht gutgeschrieben.
  const gemeldet = schluss.trophies!;
  assert.equal(gemeldet.length, 2, 'je eine Buchung fuer Anna und Bert');
  const buchungen = await h.ctx.db.select().from(schema.trophyLedger);
  assert.equal(buchungen.length, 2);

  a.close();
  b.close();
});

test('eine gewertete Partie bucht Trophaeen und meldet sie am Partie-Ende', async (t) => {
  const h = await startHarness({ turnTimeoutMs: 30_000 });
  t.after(() => h.close());

  const { accounts, table } = await tableWithFourHumans(h);
  const clients: TestClient[] = [];
  for (const account of accounts) {
    clients.push(await TestClient.connect(h.wsUrl, await h.cookieFor(account.accountId)));
  }
  for (const client of clients) client.join(table.id);

  await clients[0]!.waitFor(
    () => schlussmeldung(clients[0]!) !== null,
    'Partie-Ende',
    120_000,
  );
  const schluss = schlussmeldung(clients[0]!)!;

  // Die Partie-Nachricht traegt die Buchungen: vier Sitze, Summe null.
  const gemeldet = schluss.trophies!;
  assert.equal(gemeldet.length, 4);
  assert.equal(
    gemeldet.reduce((sum, a) => sum + a.delta, 0),
    0,
    'die Grundverteilung ist nullsummig',
  );

  // Das Hauptbuch stimmt mit der Meldung ueberein.
  const buchungen = await h.ctx.db.select().from(schema.trophyLedger);
  assert.equal(buchungen.length, 4);

  // Und das Profil des Bestplatzierten zeigt beides: Wertung und Zaehler.
  const bester = gemeldet.reduce((a, b) => (b.delta > a.delta ? b : a));
  const konto = schluss.seats.find((s) => s.seat === bester.seat)!.accountId!;
  const profil = await playerProfile(h.ctx.db, konto, konto);

  assert.equal(profil.ranking.length, 1);
  assert.equal(profil.ranking[0]!.gameId, 'doppelkopf');
  assert.equal(profil.ranking[0]!.trophies, Math.max(0, bester.delta));
  assert.equal(profil.ranking[0]!.parties, 1);
  assert.equal(profil.totals.parties, 1);

  for (const client of clients) client.close();
});

test('die Sitze der Tischnachricht tragen die Konto-Kennung fuers Profil', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const { anna, table } = await tableWithTwoHumans(h);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  a.passive = true;
  a.join(table.id);
  await a.waitFor(() => a.lastTable !== null, 'Tischzustand');

  const sitz = a.lastTable!.seats.find((s) => s.displayName === 'Anna');
  assert.ok(sitz);
  assert.equal(sitz.accountId, anna.accountId);

  // Plaetze ohne Konto haben keine Kennung - dort gibt es kein Profil. Und
  // an einem Tisch, der nicht aus der Mitspielersuche kommt, auch keinen
  // Namen: Der Client zeigt dort „Bot N" (siehe den Test darunter).
  const ohneKonto = a.lastTable!.seats.filter((s) => s.accountId === null);
  assert.ok(ohneKonto.length > 0);
  for (const platz of ohneKonto) assert.equal(platz.displayName, null);

  a.close();
});

/**
 * Robin, 04.12.2026: Wer bewusst mit Bots spielt, sieht „Bot 1, 2, 3"; wer
 * online sucht und am Ende Bots bekommt, sieht Namen wie von Menschen. Das
 * Merkmal setzt die Vermittlung beim Bauen (`botNamen`), der Rundruf liest es.
 */
test('Bots heissen nur an Tischen aus der Mitspielersuche wie Menschen', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const sitzeDerBots = async (botNamen: boolean) => {
    const tisch = await createTable(h.ctx.db, {
      accountId: anna.accountId,
      gameId: 'doppelkopf',
      seats: 4,
      rounds: 4,
      fillWithBots: true,
      botNamen,
    });
    await h.ctx.db
      .update(schema.tableSeat)
      .set({ isBot: true })
      .where(and(eq(schema.tableSeat.tableId, tisch.id), isNull(schema.tableSeat.accountId)));
    const c = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
    c.passive = true;
    c.join(tisch.id);
    await c.waitFor(() => c.lastTable?.tableId === tisch.id, 'Tischzustand');
    const bots = c.lastTable!.seats.filter((s) => s.isBot && s.accountId === null);
    c.close();
    return bots;
  };

  const ausSuche = await sitzeDerBots(true);
  assert.equal(ausSuche.length, 3);
  const namen = ausSuche.map((s) => s.displayName);
  for (const name of namen) {
    assert.equal(typeof name, 'string');
    assert.notEqual(name, 'Anna');
  }
  assert.equal(new Set(namen).size, 3, 'kein Name doppelt am Tisch');

  const mitBots = await sitzeDerBots(false);
  assert.equal(mitBots.length, 3);
  for (const s of mitBots) assert.equal(s.displayName, null, 'der Client zeigt „Bot N"');
});

/**
 * Mememory (06.12.2026): Dort spielt man meist allein gegen einen Bot, und an
 * der Ecke stand „KI". Das Modul setzt `meta.botsMitNamen`, also tragen seine
 * Bots auch ohne Mitspielersuche einen Namen.
 */
test('Mememory-Bots heissen immer wie Menschen', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const { mememory } = await import('@brauweg/game-mememory');
  const tisch = await createTable(h.ctx.db, {
    accountId: anna.accountId,
    gameId: 'mememory',
    config: mememory.defaultConfig(),
    seats: 2,
    rounds: 1,
    fillWithBots: true,
  });
  await h.ctx.db
    .update(schema.tableSeat)
    .set({ isBot: true })
    .where(and(eq(schema.tableSeat.tableId, tisch.id), isNull(schema.tableSeat.accountId)));
  const c = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  c.passive = true;
  c.join(tisch.id);
  await c.waitFor(() => c.lastTable?.tableId === tisch.id, 'Tischzustand');
  const bots = c.lastTable!.seats.filter((s) => s.isBot && s.accountId === null);
  c.close();
  assert.equal(bots.length, 1);
  assert.equal(typeof bots[0]!.displayName, 'string');
});

test('stat_counter summiert ueber mehrere Partien', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const { anna, bert, table } = await tableWithTwoHumans(h);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId));
  a.join(table.id);
  b.join(table.id);
  await a.waitFor(() => a.lastView?.finished === true, 'erste Partie', 60_000);
  a.close();
  b.close();

  // Zweite Partie an einem frischen Tisch.
  const { createTable, joinTable } = await import('../src/tables/service.js');
  const { doppelkopf } = await import('@brauweg/game-doppelkopf');
  const zweiter = await createTable(h.ctx.db, {
    accountId: anna.accountId,
    gameId: 'doppelkopf',
    config: doppelkopf.defaultConfig(),
    seats: 4,
    rounds: 4,
    fillWithBots: true,
  });
  await joinTable(h.ctx.db, zweiter.id, bert.accountId);

  const a2 = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  const b2 = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId));
  a2.join(zweiter.id);
  b2.join(zweiter.id);
  await a2.waitFor(() => a2.lastView?.finished === true, 'zweite Partie', 60_000);

  const zaehler = await h.ctx.db
    .select()
    .from(schema.statCounter)
    .where(eq(schema.statCounter.accountId, anna.accountId));
  const partien = zaehler.find((row) => row.key === 'parties');
  assert.equal(partien?.value, 2, 'eine Zeile, hochgezaehlt - keine zwei Zeilen');

  a2.close();
  b2.close();
});
