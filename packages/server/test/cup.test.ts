/**
 * BroweGGames-Cup (src/cup.ts, src/cup-dienst.ts): Formel, Boost-Plan,
 * Zeitfenster, Buchung und Rangliste.
 *
 * Die Formel wird an Zahlen geprüft, die man im Kopf nachrechnen kann — wer
 * eine Konstante ändert, soll hier sehen, was das für eine echte Runde heißt.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';

import {
  BOOST_PLAN,
  CUP_ENDE,
  CUP_START,
  abnahmeFaktor,
  boostFaktor,
  cupHeute,
  cupPhase,
  cupTage,
  gegnerFaktor,
  platzAnteil,
  pokaleFuer,
} from '../src/cup.js';
import { cupBuchen, cupStand } from '../src/cup-dienst.js';
import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { FREIGABE } from '../src/games/registry.js';
import { createTestContext, createVerifiedAccount, schema as s, seedInvite } from './helpers.js';
import { startHarness, tableWithTwoHumans } from './harness.js';
import { TestClient } from './client.js';

// ---------------------------------------------------------------------------
// Zeitfenster und Testschalter
// ---------------------------------------------------------------------------

test('Cup: Phasen nach Berliner Tag, Ende bis 04.01. sichtbar', () => {
  assert.equal(cupPhase('2026-12-20'), 'vorher');
  assert.equal(cupPhase('2026-12-24'), 'laeuft');
  assert.equal(cupPhase('2026-12-31'), 'laeuft');
  assert.equal(cupPhase('2027-01-01'), 'vorbei');
  assert.equal(cupPhase('2027-01-04'), 'vorbei');
  assert.equal(cupPhase('2027-01-05'), 'aus');
  // 23.12. 23:30 UTC ist in Berlin schon der 24.12.
  assert.equal(cupHeute(new Date('2026-12-23T23:30:00Z'), {}), '2026-12-24');
  assert.equal(cupHeute(new Date('2026-12-31T22:59:00Z'), {}), '2026-12-31');
  assert.equal(cupHeute(new Date('2026-12-31T23:00:00Z'), {}), '2027-01-01');
});

test('Cup: CUP_HEUTE stellt den Tag fest, Unsinn zählt nicht', () => {
  const jetzt = new Date('2026-12-20T09:00:00Z');
  assert.equal(cupHeute(jetzt, { CUP_HEUTE: '2026-12-26' }), '2026-12-26');
  assert.equal(cupHeute(jetzt, { CUP_HEUTE: 'morgen' }), '2026-12-20');
  assert.equal(cupHeute(jetzt, { CUP_HEUTE: '' }), '2026-12-20');
});

// ---------------------------------------------------------------------------
// Boost-Plan
// ---------------------------------------------------------------------------

test('Boost-Plan: jeder Cup-Tag 2–3 Spiele, nur ×1,5 und ×2, beide jeden Tag', () => {
  assert.deepEqual(Object.keys(BOOST_PLAN).sort(), cupTage());
  assert.equal(cupTage()[0], CUP_START);
  assert.equal(cupTage().at(-1), CUP_ENDE);
  for (const [tag, boosts] of Object.entries(BOOST_PLAN)) {
    assert.ok(boosts.length >= 2 && boosts.length <= 3, `${tag}: ${boosts.length} Spiele`);
    const faktoren = new Set(boosts.map((b) => b.faktor));
    assert.ok(faktoren.has(1.5) && faktoren.has(2), `${tag}: beide Faktoren`);
    assert.equal(new Set(boosts.map((b) => b.spiel)).size, boosts.length, `${tag}: kein Spiel doppelt`);
  }
});

test('Boost-Plan: nur Spiele, die in App und Webseite spielbar sind und im Kalender stehen', () => {
  // Türchen 1–23 der Produktion (docs/release/2026-12-07-update.md).
  const kalender = new Set(
    'doppelkopf,browort,skat,brochess,kartenmanufaktur,cambio,dreckbro,wizard,easypoker,ice-clash,mememory,golf,tafelrunde,wuerfelglanz,schwimmen,eiland,brosiedler,filler,kegeln,building,brobluff,maumau,bauernskat'.split(','),
  );
  for (const boosts of Object.values(BOOST_PLAN)) {
    for (const { spiel } of boosts) {
      const freigabe = FREIGABE[spiel as keyof typeof FREIGABE];
      assert.equal(freigabe?.web, 'spielbar', `${spiel} im Web`);
      // Ein „Bald“ in der App hebt das offene Türchen auf (freigabeAuf, registry.ts) — so bei Mememory, Easy Poker, Eiland.
      assert.ok(freigabe?.app === 'spielbar' || freigabe?.app === 'bald', `${spiel} in der App`);
      assert.ok(kalender.has(spiel), `${spiel} hinter einem Türchen`);
      assert.notEqual(spiel, 'wuerfelglanz', 'Würfelglanz gibt es nur in der App');
    }
  }
  assert.equal(boostFaktor('2026-12-24', 'doppelkopf'), 2);
  assert.equal(boostFaktor('2026-12-24', 'wizard'), 1.5);
  assert.equal(boostFaktor('2026-12-24', 'skat'), 1);
  assert.equal(boostFaktor('2026-12-20', 'doppelkopf'), 1, 'vor dem Cup kein Boost');
});

// ---------------------------------------------------------------------------
// Formel
// ---------------------------------------------------------------------------

test('Formel: Platzanteil mit Gleichstand wie bei den Trophäen', () => {
  assert.equal(platzAnteil(1, [1, 2, 3, 4]), 1);
  assert.equal(platzAnteil(4, [1, 2, 3, 4]), 0);
  assert.equal(platzAnteil(2, [1, 2, 2, 4]), 0.5);
  // BroCooked: alle auf Platz 1 → Mittelwert, nicht der Siegerwert.
  assert.equal(platzAnteil(1, [1, 1, 1, 1]), 0.5);
  assert.equal(platzAnteil(1, [1]), 1);
});

test('Formel: Gegner — Menschen voll, Bots halb, gedeckelt', () => {
  assert.equal(gegnerFaktor(1, 0), 1);
  assert.equal(gegnerFaktor(0, 1), 0.75);
  assert.equal(gegnerFaktor(3, 0), 2);
  assert.equal(gegnerFaktor(0, 3), 1.25);
  assert.equal(gegnerFaktor(11, 0), 3);
  assert.equal(gegnerFaktor(0, 0), 0.5);
});

test('Formel: abnehmender Ertrag je Spiel und Tag', () => {
  assert.equal(abnahmeFaktor(1), 1);
  assert.equal(abnahmeFaktor(10), 1);
  assert.equal(abnahmeFaktor(11), 0.5);
  assert.equal(abnahmeFaktor(21), 0.25);
});

test('Formel: Beispielrunden zum Nachrechnen', () => {
  const runde = { plaetze: [1, 2, 3, 4], gegnerMenschen: 3, gegnerBots: 0, rundeHeute: 1, boost: 1 };
  // Doppelkopf zu viert unter Menschen: (2 + 8) · 2 · 1,5 = 30 für den Sieger, 2 · 2 · 1,5 = 6 für den Letzten.
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1 }), 30);
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 4 }), 6);
  // Mit Boost ×2 doppelt.
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1, boost: 2 }), 60);
  // Gegen drei Bots weniger: 10 · 1,25 · 1,5 = 18,75 → 19.
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1, gegnerMenschen: 0, gegnerBots: 3 }), 19);
  // Farbduell gegen einen Bot verloren: 2 · 0,75 · 0,5 = 0,75 → trotzdem 1.
  assert.equal(
    pokaleFuer({ spiel: 'filler', platz: 2, plaetze: [1, 2], gegnerMenschen: 0, gegnerBots: 1, rundeHeute: 1, boost: 1 }),
    1,
  );
  // Ab der 11. Runde des Tages halb, ab der 21. ein Viertel — nie unter 1.
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1, rundeHeute: 11 }), 15);
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 4, rundeHeute: 25 }), 2);
  for (let platz = 1; platz <= 4; platz++) {
    for (let rundeHeute = 1; rundeHeute <= 40; rundeHeute += 13) {
      const p = pokaleFuer({ spiel: 'filler', platz, plaetze: [1, 2, 3, 4], gegnerMenschen: 0, gegnerBots: 3, rundeHeute, boost: 1 });
      assert.ok(p >= 1, 'nur Plus');
    }
  }
});

// ---------------------------------------------------------------------------
// Buchung und Rangliste
// ---------------------------------------------------------------------------

async function aufbau() {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({ db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  const anna = await createVerifiedAccount(ctx, 'Anna');
  const ben = await createVerifiedAccount(ctx, 'Ben');
  const gast = await createVerifiedAccount(ctx, 'Gustav');
  await ctx.db.update(s.account).set({ gastSeit: new Date() }).where(eq(s.account.id, gast.accountId));
  const kopf = async (id: string) => ({ authorization: `Bearer ${await createSession(ctx.auth, id)}` });
  return {
    ctx,
    app,
    anna: anna.accountId,
    ben: ben.accountId,
    gast: gast.accountId,
    kopf,
    async close() {
      runtime.shutdown();
      await app.close();
      await ctx.close();
    },
  };
}

const AM_24 = new Date('2026-12-24T12:00:00Z');

test('Cup-Buchung: nur Plus, Bots und Verlassene ohne Pokale, doppelt gebucht zählt einmal', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const partyId = '00000000-0000-4000-8000-000000000001';
  const runde = {
    partyId,
    gameId: 'doppelkopf',
    sitze: [
      { seat: 0, accountId: a.anna, bot: false },
      { seat: 1, accountId: a.ben, bot: false },
      { seat: 2, accountId: a.gast, bot: false },
      { seat: 3, accountId: null, bot: true },
    ],
    standings: [
      { seat: 0, place: 1, left: false },
      { seat: 1, place: 2, left: false },
      { seat: 2, place: 3, left: true },
      { seat: 3, place: 4, left: false },
    ],
    jetzt: AM_24,
  };
  const gebucht = await cupBuchen(a.ctx.db, runde);
  // Doppelkopf ist am 24.12. ×2 geboostet; Gegner: 2 Menschen + 1 Bot = 2,5 → Faktor 1,75.
  // Anna: (2 + 8) · 1,75 · 1,5 · 2 = 52,5 → 53. Ben: (2 + 8 · 2/3) · 1,75 · 1,5 · 2 = 38,5 → 39.
  assert.deepEqual(gebucht, [
    { seat: 0, pokale: 53, boost: 2 },
    { seat: 1, pokale: 39, boost: 2 },
  ]);
  assert.deepEqual(await cupBuchen(a.ctx.db, runde), [], 'dieselbe Partie bucht kein zweites Mal');

  // Vor dem Cup passiert nichts.
  assert.deepEqual(
    await cupBuchen(a.ctx.db, { ...runde, partyId: '00000000-0000-4000-8000-000000000002', jetzt: new Date('2026-12-20T12:00:00Z') }),
    [],
  );
});

test('Cup-Rangliste: Gäste nicht drin, eigener Platz und Platz je Spiel', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  let n = 10;
  const buche = (accountId: string, gameId: string, place: number) =>
    cupBuchen(a.ctx.db, {
      partyId: `00000000-0000-4000-8000-0000000000${n++}`,
      gameId,
      sitze: [
        { seat: 0, accountId, bot: false },
        { seat: 1, accountId: null, bot: true },
      ],
      standings: [
        { seat: 0, place, left: false },
        { seat: 1, place: place === 1 ? 2 : 1, left: false },
      ],
      jetzt: AM_24,
    });
  await buche(a.anna, 'brochess', 1);
  await buche(a.anna, 'skat', 2);
  await buche(a.ben, 'brochess', 1);
  await buche(a.ben, 'brochess', 1);
  await buche(a.gast, 'brochess', 1);
  await buche(a.gast, 'brochess', 1);
  await buche(a.gast, 'brochess', 1);

  const stand = await cupStand(a.ctx.db, a.anna, AM_24);
  assert.deepEqual(stand.rangliste.map((z) => z.name), ['Ben', 'Anna'], 'Gustav ist Gast');
  assert.equal(stand.rangliste[0]!.platz, 1);
  assert.equal(stand.ich.platz, 2);
  assert.equal(stand.ich.gast, false);
  assert.equal(stand.ich.runden, 2);
  assert.deepEqual(
    stand.ich.spiele.map((x) => `${x.spiel}:${x.platz}/${x.von}`),
    ['skat:1/1', 'brochess:2/2'],
  );

  const gast = await cupStand(a.ctx.db, a.gast, AM_24);
  assert.equal(gast.ich.gast, true);
  assert.equal(gast.ich.platz, null);
  assert.equal(gast.ich.runden, 3, 'der Gast sieht, was er gesammelt hat');

  // Über die Route, mit Anmeldung.
  const antwort = await a.app.inject({ method: 'GET', url: '/api/cup', headers: await a.kopf(a.anna) });
  assert.equal(antwort.statusCode, 200, antwort.body);
  const json = antwort.json() as { plan: unknown[]; phase: string };
  assert.equal(json.plan.length, 8);
  assert.equal((await a.app.inject({ method: 'GET', url: '/api/cup' })).statusCode, 401);
});

test('Cup am Tisch: eine echte Partie bucht Pokale für beide Menschen', async (t) => {
  const vorher = process.env.CUP_HEUTE;
  process.env.CUP_HEUTE = '2026-12-25';
  t.after(() => {
    if (vorher === undefined) delete process.env.CUP_HEUTE;
    else process.env.CUP_HEUTE = vorher;
  });
  const h = await startHarness();
  t.after(() => h.close());

  const { anna, bert, table } = await tableWithTwoHumans(h);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId));
  a.join(table.id);
  b.join(table.id);
  await a.waitFor(() => a.verlauf.some((m) => m.type === 'view' && m.finished), 'Partie-Ende', 60_000);
  // Die Buchung läuft im Partie-Ende vor dem Rundruf; kurz nachfassen, falls der Rahmen früher kam.
  let zeilen: (typeof s.cupPokal.$inferSelect)[] = [];
  for (let i = 0; i < 50 && zeilen.length < 2; i++) {
    zeilen = await h.ctx.db.select().from(s.cupPokal);
    if (zeilen.length < 2) await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(zeilen.length, 2, 'je eine Zeile für Anna und Bert');
  assert.ok(zeilen.every((z) => z.pokale >= 1 && z.tag === '2026-12-25' && z.gameId === 'doppelkopf'));
  a.close();
  b.close();
});
