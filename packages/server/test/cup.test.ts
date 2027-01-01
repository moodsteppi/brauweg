/**
 * BroweGGames-Cup (src/cup.ts, src/cup-dienst.ts): Formel, Boost-Plan,
 * Zeitfenster, Buchung und Rangliste.
 *
 * Die Formel wird an Zahlen geprüft, die man im Kopf nachrechnen kann — wer
 * eine Konstante ändert, soll hier sehen, was das für eine echte Runde heißt.
 */

import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';

import {
  BOOST_PLAN,
  CUP_ENDE,
  CUP_START,
  boostFaktor,
  cupHeute,
  cupPhase,
  cupTage,
  gegnerFaktor,
  platzAnteil,
  pokaleFuer,
  zaehlendeSumme,
} from '../src/cup.js';
import { cupBuchen, cupStand, cupVerlauf } from '../src/cup-dienst.js';
import { cupProbeLeeren } from '../src/cup-probe.js';
import {
  CUP_SPIELE,
  JE_TAKT,
  PROFILE,
  berlinerMitternacht,
  cupHausspielerAn,
  cupHausspielerSetzen,
  denkeRundeAus,
  pflegeCupHausspieler,
  tagesAnteil,
  tagesLaune,
} from '../src/cup-hausspieler.js';
import { APP_ORIGIN, buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { FREIGABE, requireModule } from '../src/games/registry.js';
import { createTable } from '../src/tables/service.js';
import { createTestContext, createVerifiedAccount, schema as s, seedInvite } from './helpers.js';
import { startHarness, tableWithTwoHumans } from './harness.js';
import { TestClient } from './client.js';

// ---------------------------------------------------------------------------
// Zeitfenster und Testschalter
// ---------------------------------------------------------------------------

test('Cup: Phasen nach Berliner Tag, Ende bis 11.01. sichtbar', () => {
  assert.equal(cupPhase('2026-12-31'), 'vorher');
  assert.equal(cupPhase('2027-01-01'), 'laeuft');
  assert.equal(cupPhase('2027-01-07'), 'laeuft');
  assert.equal(cupPhase('2027-01-08'), 'vorbei');
  assert.equal(cupPhase('2027-01-11'), 'vorbei');
  assert.equal(cupPhase('2027-01-12'), 'aus');
  // 31.12. 23:30 UTC ist in Berlin schon der 1.1.
  assert.equal(cupHeute(new Date('2026-12-31T23:30:00Z'), {}), '2027-01-01');
  assert.equal(cupHeute(new Date('2027-01-07T22:59:00Z'), {}), '2027-01-07');
  assert.equal(cupHeute(new Date('2027-01-07T23:00:00Z'), {}), '2027-01-08');
});

test('Cup: CUP_HEUTE stellt den Tag fest, Unsinn zählt nicht', () => {
  const jetzt = new Date('2026-12-20T09:00:00Z');
  assert.equal(cupHeute(jetzt, { CUP_HEUTE: '2027-01-03' }), '2027-01-03');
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
  // Türchen 1–23 der Produktion (docs/release/2026-12-07-update.md), ohne Poker (Tür 9, seit 27.12.2026 nur Webseite).
  const kalender = new Set(
    'doppelkopf,browort,skat,brochess,kartenmanufaktur,cambio,dreckbro,wizard,ice-clash,mememory,golf,tafelrunde,wuerfelglanz,schwimmen,eiland,brosiedler,filler,kegeln,building,brobluff,maumau,bauernskat'.split(','),
  );
  for (const boosts of Object.values(BOOST_PLAN)) {
    for (const { spiel } of boosts) {
      const freigabe = FREIGABE[spiel as keyof typeof FREIGABE];
      assert.equal(freigabe?.web, 'spielbar', `${spiel} im Web`);
      // Ein „Bald“ in der App hebt das offene Türchen auf (freigabeAuf, registry.ts) — so bei Mememory, Eiland. Poker gibt es in der App nicht.
      assert.ok(freigabe?.app === 'spielbar' || freigabe?.app === 'bald', `${spiel} in der App`);
      assert.ok(kalender.has(spiel), `${spiel} hinter einem Türchen`);
      assert.notEqual(spiel, 'wuerfelglanz', 'Würfelglanz gibt es nur in der App');
    }
  }
  assert.equal(boostFaktor('2027-01-01', 'doppelkopf'), 2);
  assert.equal(boostFaktor('2027-01-01', 'wizard'), 1.5);
  assert.equal(boostFaktor('2027-01-01', 'skat'), 1);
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

test('Wertung: je Spiel und Tag zählen die drei besten Runden', () => {
  assert.equal(zaehlendeSumme([]), 0);
  assert.equal(zaehlendeSumme([5]), 5);
  assert.equal(zaehlendeSumme([2, 9, 4, 7]), 20);
});

test('Formel: Beispielrunden zum Nachrechnen', () => {
  const runde = { plaetze: [1, 2, 3, 4], gegnerMenschen: 3, gegnerBots: 0, boost: 1 };
  // Doppelkopf zu viert unter Menschen: (2 + 8) · 2 · 1,5 = 30 für den Sieger, 2 · 2 · 1,5 = 6 für den Letzten.
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1 }), 30);
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 4 }), 6);
  // Mit Boost ×2 doppelt.
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1, boost: 2 }), 60);
  // Gegen drei Bots weniger: 10 · 1,25 · 1,5 · ½ (kein menschlicher Gegner) = 9,375 → 9.
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1, gegnerMenschen: 0, gegnerBots: 3 }), 9);
  // Ein Mensch und zwei Bots: kein Halbieren, 10 · 1,5 · 1,5 = 22,5 → 23 (gerundet wird halb auf).
  assert.equal(pokaleFuer({ ...runde, spiel: 'doppelkopf', platz: 1, gegnerMenschen: 1, gegnerBots: 2 }), 23);
  // Farbduell gegen einen Bot verloren: 2 · 0,75 · 0,5 · ½ = 0,375 → trotzdem 1.
  assert.equal(
    pokaleFuer({ spiel: 'filler', platz: 2, plaetze: [1, 2], gegnerMenschen: 0, gegnerBots: 1, boost: 1 }),
    1,
  );
  for (let platz = 1; platz <= 4; platz++) {
    const p = pokaleFuer({ spiel: 'filler', platz, plaetze: [1, 2, 3, 4], gegnerMenschen: 0, gegnerBots: 3, boost: 1 });
    assert.ok(p >= 1, 'nur Plus');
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

const AM_ERSTEN = new Date('2027-01-01T12:00:00Z');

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
    jetzt: AM_ERSTEN,
  };
  const gebucht = await cupBuchen(a.ctx.db, runde);
  // Doppelkopf ist am 1.1. ×2 geboostet. Gegner für Anna: Ben voll, Gustav
  // (Gast) und der Bot je halb = 2 → Faktor 1,5.
  // Anna: (2 + 8) · 1,5 · 1,5 · 2 = 45. Ben: (2 + 8 · 2/3) · 1,5 · 1,5 · 2 = 33.
  assert.deepEqual(gebucht, [
    { seat: 0, pokale: 45, boost: 2, plus: 45 },
    { seat: 1, pokale: 33, boost: 2, plus: 33 },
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
      jetzt: AM_ERSTEN,
    });
  await buche(a.anna, 'brochess', 1);
  await buche(a.anna, 'skat', 2);
  await buche(a.ben, 'brochess', 1);
  await buche(a.ben, 'brochess', 1);
  await buche(a.gast, 'brochess', 1);
  await buche(a.gast, 'brochess', 1);
  await buche(a.gast, 'brochess', 1);

  const stand = await cupStand(a.ctx.db, a.anna, AM_ERSTEN);
  assert.deepEqual(stand.rangliste.map((z) => z.name), ['Ben', 'Anna'], 'Gustav ist Gast');
  assert.equal(stand.rangliste[0]!.platz, 1);
  assert.equal(stand.ich.platz, 2);
  assert.equal(stand.ich.gast, false);
  assert.equal(stand.ich.runden, 2);
  assert.deepEqual(
    stand.ich.spiele.map((x) => `${x.spiel}:${x.platz}/${x.von}`),
    ['skat:1/1', 'brochess:2/2'],
  );

  const gast = await cupStand(a.ctx.db, a.gast, AM_ERSTEN);
  assert.equal(gast.ich.gast, true);
  assert.equal(gast.ich.platz, null);
  assert.equal(gast.ich.runden, 3, 'der Gast sieht, was er gesammelt hat');

  // Über die Route, mit Anmeldung.
  const antwort = await a.app.inject({ method: 'GET', url: '/api/cup', headers: await a.kopf(a.anna) });
  assert.equal(antwort.statusCode, 200, antwort.body);
  const json = antwort.json() as { plan: unknown[]; phase: string };
  assert.equal(json.plan.length, 7);
  assert.equal((await a.app.inject({ method: 'GET', url: '/api/cup' })).statusCode, 401);
});

test('Cup am Tisch: eine echte Partie bucht Pokale für beide Menschen', async (t) => {
  const vorher = process.env.CUP_HEUTE;
  process.env.CUP_HEUTE = '2027-01-02';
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
  assert.ok(zeilen.every((z) => z.pokale >= 1 && z.tag === '2027-01-02' && z.gameId === 'doppelkopf'));
  // Und die Geräte erfahren es mit der Schlussnachricht („+x Cup-Pokale").
  let schluss: { cupPokale?: { seat: number; pokale: number }[] } | undefined;
  for (let i = 0; i < 50 && !schluss; i++) {
    schluss = a.verlauf.find((m) => m.type === 'party' && (m as unknown as { cupPokale?: unknown[] }).cupPokale?.length) as typeof schluss;
    if (!schluss) await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok(schluss, 'Partie-Nachricht mit cupPokale');
  assert.deepEqual(
    schluss.cupPokale!.map((c) => c.pokale).sort(),
    zeilen.map((z) => z.pokale).sort(),
    'dieselben Zahlen wie gebucht',
  );
  a.close();
  b.close();
});

test('Cup-Buchung: ein Gast als Gegner zählt wie ein Bot, bucht selbst aber voll', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const gebucht = await cupBuchen(a.ctx.db, {
    partyId: '00000000-0000-4000-8000-000000000099',
    gameId: 'brochess',
    sitze: [
      { seat: 0, accountId: a.anna, bot: false },
      { seat: 1, accountId: a.gast, bot: false },
    ],
    standings: [
      { seat: 0, place: 1, left: false },
      { seat: 1, place: 2, left: false },
    ],
    jetzt: AM_ERSTEN,
  });
  // Anna gegen einen Gast: Gegner halb (0,75) und kein menschlicher Gegner (½):
  // 10 · 0,75 · 1 · ½ = 3,75 → 4. Gustav hatte Anna als echte Gegnerin: 2 · 1 · 1 = 2.
  assert.deepEqual(gebucht, [
    { seat: 0, pokale: 4, boost: 1, plus: 4 },
    { seat: 1, pokale: 2, boost: 1, plus: 2 },
  ]);
});

/** Anna gewinnt Schach gegen Ben, der seine Adresse nie bestätigt hat. */
const gegenUnbestaetigt = (a: { anna: string; ben: string }, partyId: string) => ({
  partyId,
  gameId: 'brochess' as const,
  sitze: [
    { seat: 0, accountId: a.anna, bot: false },
    { seat: 1, accountId: a.ben, bot: false },
  ],
  standings: [
    { seat: 0, place: 1, left: false },
    { seat: 1, place: 2, left: false },
  ],
  jetzt: AM_ERSTEN,
});

test('Cup-Buchung: ein Gegner ohne bestätigte Adresse zählt wie ein Gast, aber nur mit dem Schalter', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  await a.ctx.db.update(s.account).set({ emailVerifiedAt: null }).where(eq(s.account.id, a.ben));

  const mit = await cupBuchen(a.ctx.db, {
    ...gegenUnbestaetigt(a, '00000000-0000-4000-8000-000000000098'),
    unbestaetigteWieGaeste: true,
  });
  // Wie gegen den Gast oben: 3,75 → 4 für Anna; Ben hatte Anna als echte Gegnerin.
  assert.deepEqual(mit.map((g) => g.pokale), [4, 2]);

  const ohne = await cupBuchen(a.ctx.db, gegenUnbestaetigt(a, '00000000-0000-4000-8000-000000000097'));
  assert.deepEqual(ohne.map((g) => g.pokale), [10, 2]);
});

test('Cup-Buchung: die Laufzeit gibt die Bestätigungspflicht weiter, Vorgabe an', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const vorher = process.env.CUP_HEUTE;
  process.env.CUP_HEUTE = '2027-01-01';
  t.after(() => {
    if (vorher === undefined) delete process.env.CUP_HEUTE;
    else process.env.CUP_HEUTE = vorher;
  });
  await a.ctx.db.update(s.account).set({ emailVerifiedAt: null }).where(eq(s.account.id, a.ben));

  for (const [pflicht, partyId, erwartet] of [
    [undefined, '00000000-0000-4000-8000-000000000096', 4],
    [false, '00000000-0000-4000-8000-000000000095', 10],
  ] as const) {
    const laufzeit = new PartyRuntime(a.ctx.db);
    if (pflicht !== undefined) laufzeit.bestaetigungPflicht = pflicht;
    const { gameId, sitze, standings } = gegenUnbestaetigt(a, partyId);
    const party = {
      partyId,
      gameId,
      module: requireModule(gameId),
      tableId: partyId,
      seats: sitze.map((x) => ({ index: x.seat, accountId: x.accountId, permanentBot: x.bot })),
      leftSeats: new Set<number>(),
      uebung: false,
      training: false,
      cupPokale: [] as { seat: number; pokale: number }[],
    };
    await (
      laufzeit as unknown as { cupBuchen(p: unknown, st: unknown, ausgang: string): Promise<void> }
    ).cupBuchen(party, standings.map((st) => ({ ...st, points: 0 })), 'abgeschlossen');
    laufzeit.shutdown();
    assert.equal(party.cupPokale.find((c) => c.seat === 0)?.pokale, erwartet);
  }
});

// ---------------------------------------------------------------------------
// Drei beste Runden je Spiel und Tag
// ---------------------------------------------------------------------------

/**
 * Eine Zweierrunde Schach gegen einen Bot (kein Boost am 1. und 2.1.):
 * Sieg = 10 · 0,75 · ½ = 3,75 → 4, Niederlage = 2 · 0,75 · ½ = 0,75 → 1.
 * Gegen einen Menschen: Sieg 10, Niederlage 2.
 */
function buchen(a: Awaited<ReturnType<typeof aufbau>>) {
  return async (
    accountId: string,
    gameId: string,
    place: number,
    { jetzt = AM_ERSTEN, gegner = null as string | null } = {},
  ) =>
    (
      await cupBuchen(a.ctx.db, {
        partyId: randomUUID(),
        gameId,
        sitze: [
          { seat: 0, accountId, bot: false },
          { seat: 1, accountId: gegner, bot: !gegner },
        ],
        standings: [
          { seat: 0, place, left: false },
          { seat: 1, place: place === 1 ? 2 : 1, left: false },
        ],
        jetzt,
      })
    ).find((g) => g.seat === 0)!;
}

test('Cup-Wertung: die vierte Runde ersetzt die schwächste nur, wenn sie besser ist', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const buche = buchen(a);
  const gegenBen = { gegner: a.ben };
  assert.equal((await buche(a.anna, 'brochess', 1)).plus, 4);
  assert.equal((await buche(a.anna, 'brochess', 1)).plus, 4);
  assert.equal((await buche(a.anna, 'brochess', 2)).plus, 1);
  assert.equal((await buche(a.anna, 'brochess', 2)).plus, 0, 'gleich gut verdrängt nichts');
  assert.equal((await cupStand(a.ctx.db, a.anna, AM_ERSTEN)).ich.pokale, 9);
  assert.equal((await buche(a.anna, 'brochess', 1, gegenBen)).plus, 9, '10 statt der 1');

  const stand = await cupStand(a.ctx.db, a.anna, AM_ERSTEN);
  assert.equal(stand.ich.pokale, 18);
  assert.equal(stand.ich.heute, 18);
  assert.equal(stand.ich.runden, 5, 'gespielt sind alle');
  assert.equal(stand.rundenJeSpiel, 3);
  assert.deepEqual(
    stand.ich.heuteSpiele.map((x) => [x.spiel, x.pokale, x.runden.map((r) => r.pokale)]),
    [['brochess', 18, [10, 4, 4]]],
  );
  assert.equal(stand.rangliste.find((z) => z.accountId === a.anna)!.pokale, 18);
  assert.deepEqual(stand.ich.spiele.map((x) => x.pokale), [18]);
});

test('Cup-Wertung: Spiele zählen getrennt, der nächste Berliner Tag beginnt neu', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const buche = buchen(a);
  // 22:59 UTC ist 23:59 in Berlin, eine Minute später ist der 2.1.
  const spaet = new Date('2027-01-01T22:59:00Z');
  const nachts = new Date('2027-01-01T23:00:00Z');
  for (let i = 0; i < 4; i++) await buche(a.anna, 'brochess', 1, { jetzt: spaet });
  for (const spiel of ['cambio', 'eiland', 'dreckbro']) await buche(a.anna, spiel, 1, { jetzt: spaet });
  const erster = await cupStand(a.ctx.db, a.anna, spaet);
  assert.equal(erster.ich.heuteSpiele.length, 4, 'keine Grenze bei der Zahl der Spiele');
  assert.equal(erster.ich.heuteSpiele.find((x) => x.spiel === 'brochess')!.pokale, 12, 'vier Siege, drei zählen');
  assert.equal(erster.ich.pokale, erster.ich.heuteSpiele.reduce((n, x) => n + x.pokale, 0));

  assert.ok((await buche(a.anna, 'brochess', 1, { jetzt: nachts })).plus > 0, 'neuer Tag, neue drei Plätze');
  const zweiter = await cupStand(a.ctx.db, a.anna, nachts);
  assert.deepEqual(zweiter.ich.heuteSpiele.map((x) => x.spiel), ['brochess']);
  assert.equal(zweiter.ich.pokale, erster.ich.pokale + zweiter.ich.heute);
});

test('Cup-Wertung: Gleichstand teilt den Platz, die Reihenfolge ist fest', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const buche = buchen(a);
  await buche(a.ben, 'brochess', 1);
  await buche(a.anna, 'brochess', 1);
  // Ben spielt öfter Schlechtes dazu — ab der vierten Runde ohne Wirkung.
  for (let i = 0; i < 2; i++) {
    await buche(a.anna, 'brochess', 1);
    await buche(a.ben, 'brochess', 1);
  }
  await buche(a.ben, 'brochess', 2);
  const stand = await cupStand(a.ctx.db, a.ben, AM_ERSTEN);
  assert.deepEqual(
    stand.rangliste.map((z) => [z.name, z.platz, z.pokale]),
    [['Anna', 1, 12], ['Ben', 1, 12]],
  );
  assert.equal(stand.ich.spiele[0]!.platz, 1);
});

test('Cup-Spieleliste: in der App ohne Poker, Ungespieltes mit 0, volle Plätze nennen die Schwelle', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const buche = buchen(a);
  for (const place of [1, 1, 2]) await buche(a.anna, 'brochess', place);

  const stand = await cupStand(a.ctx.db, a.anna, AM_ERSTEN);
  const schach = stand.cupSpiele.find((x) => x.spiel === 'brochess')!;
  assert.deepEqual([schach.runden, schach.pokale, schach.zuSchlagen, schach.platz, schach.von], [3, 9, 1, 1, 1]);
  const skat = stand.cupSpiele.find((x) => x.spiel === 'skat')!;
  assert.deepEqual([skat.runden, skat.pokale, skat.zuSchlagen, skat.platz, skat.boost], [0, 0, null, null, 1]);
  assert.equal(stand.cupSpiele.find((x) => x.spiel === 'doppelkopf')!.boost, 2);

  // Über die Route entscheidet die Herkunft der Anfrage.
  const kopf = { ...(await a.kopf(a.anna)) };
  const liste = async (headers: Record<string, string>) =>
    ((await a.app.inject({ method: 'GET', url: '/api/cup', headers })).json() as { cupSpiele: { spiel: string }[] }).cupSpiele.map(
      (x) => x.spiel,
    );
  assert.ok((await liste(kopf)).includes('easypoker'));
  const app = await liste({ ...kopf, origin: APP_ORIGIN });
  assert.ok(!app.includes('easypoker'), 'kein Poker in der App');
  assert.ok(app.includes('skat'));
});

test('Cup-Verlauf: nur eigene Runden, seitenweise, Verdrängtes zählt nicht mehr', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const buche = buchen(a);
  const um = (minute: number) => ({ jetzt: AM_ERSTEN, gegner: minute > 0 ? a.ben : null });
  // Drei Runden gegen den Bot (1, 4, 4), dann eine bessere gegen Ben (10).
  await buche(a.anna, 'brochess', 2);
  await buche(a.anna, 'brochess', 1);
  await buche(a.anna, 'brochess', 1);
  await buche(a.anna, 'brochess', 1, um(1));

  const alles = await cupVerlauf(a.ctx.db, a.anna);
  assert.deepEqual(
    alles.runden.map((r) => [r.pokale, r.platz, r.zaehlt]),
    [[10, 1, true], [4, 1, true], [4, 1, true], [1, 2, false]],
  );
  assert.equal(alles.weiter, null);

  const erste = await cupVerlauf(a.ctx.db, a.anna, { anzahl: 3 });
  assert.equal(erste.runden.length, 3);
  const zweite = await cupVerlauf(a.ctx.db, a.anna, { anzahl: 3, vor: erste.weiter! });
  assert.deepEqual(zweite.runden.map((r) => r.pokale), [1]);

  // Ben sieht nur seine eine Runde; mit Annas Kennung als Blättermarke gar nichts.
  const benKopf = await a.kopf(a.ben);
  const holen = async (url: string) => (await a.app.inject({ method: 'GET', url, headers: benKopf })).json() as { runden: unknown[] };
  assert.equal((await holen('/api/cup/verlauf')).runden.length, 1);
  assert.equal((await holen(`/api/cup/verlauf?vor=${erste.weiter}`)).runden.length, 0);
  assert.equal((await holen(`/api/cup/verlauf?accountId=${a.anna}`)).runden.length, 1);
  assert.equal((await a.app.inject({ method: 'GET', url: '/api/cup/verlauf' })).statusCode, 401);
});

// ---------------------------------------------------------------------------
// Cup-Hausspieler
// ---------------------------------------------------------------------------

test('Cup-Hausspieler: Schalter wie die Tarnung — staging an, Produktion aus', () => {
  assert.equal(cupHausspielerAn('staging', {}), true);
  assert.equal(cupHausspielerAn('production', {}), false);
  assert.equal(cupHausspielerAn('production', { CUP_HAUSSPIELER: 'an' }), true);
  assert.equal(cupHausspielerAn('staging', { CUP_HAUSSPIELER: 'aus' }), false);
});

test('Cup-Hausspieler: Tageskurve und Berliner Mitternacht', () => {
  // 23:00 UTC am 31.12. ist Mitternacht in Berlin (Winterzeit, +1).
  assert.equal(tagesAnteil(new Date('2026-12-31T23:00:00Z')), 0);
  assert.ok(tagesAnteil(new Date('2027-01-01T11:00:00Z')) < tagesAnteil(new Date('2027-01-01T19:00:00Z')));
  assert.ok(tagesAnteil(new Date('2027-01-01T22:59:00Z')) > 0.97);
  assert.equal(berlinerMitternacht(new Date('2027-01-01T19:30:15Z')).toISOString(), '2026-12-31T23:00:00.000Z');
  for (const id of ['a', 'b', 'c']) {
    const laune = tagesLaune(id, '2027-01-01');
    assert.ok(laune >= 0.6 && laune <= 1.3);
  }
});

test('Cup-Hausspieler: ausgedachte Runden bleiben im Rahmen des Spiels', () => {
  let n = 0;
  const zufall = (grenze: number) => (n++ * 7919) % grenze;
  for (let konto = 0; konto < 28; konto++) {
    const r = denkeRundeAus(konto, '2027-01-01', zufall);
    assert.ok(CUP_SPIELE.includes(r.spiel), r.spiel);
    assert.ok(r.platz >= 1 && r.platz <= r.sitze);
    assert.ok(r.gegnerMenschen >= 0 && r.gegnerMenschen <= r.sitze - 1);
  }
});

test('Cup-Hausspieler: Takt bucht nach Profil, Rangliste zeigt sie nur mit Schalter', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const abends = new Date('2027-01-01T19:00:00Z'); // 20 Uhr in Berlin
  let n = 0;
  const zufall = (grenze: number) => (n++ * 104729) % grenze;

  assert.equal(await pflegeCupHausspieler(a.ctx.db, new Date('2026-12-20T19:00:00Z'), zufall), 0, 'vor dem Cup nichts');

  const erster = await pflegeCupHausspieler(a.ctx.db, abends, zufall);
  assert.ok(erster > 0, 'abends ist schon einiges nachzuholen');
  assert.ok(erster <= PROFILE.length * JE_TAKT, 'je Takt höchstens JE_TAKT Runden je Konto');
  const zeilen = await a.ctx.db.select().from(s.cupPokal);
  assert.equal(zeilen.length, erster);
  assert.ok(zeilen.every((z) => z.pokale >= 1 && z.tag === '2027-01-01'));

  // Ohne Schalter bleiben sie draußen, mit Schalter stehen sie drin.
  const ohne = await cupStand(a.ctx.db, a.anna, abends);
  assert.equal(ohne.teilnehmer, 0);
  const mit = await cupStand(a.ctx.db, a.anna, abends, { mitHausspielern: true });
  assert.ok(mit.teilnehmer > 10, `${mit.teilnehmer} Hausspieler in der Rangliste`);
  assert.ok(mit.rangliste.some((z) => z.skin), 'manche tragen einen Skin');

  // Weitere Takte holen auf, bis das Tagesziel erreicht ist — dann bucht keiner mehr.
  let takte = 0;
  while ((await pflegeCupHausspieler(a.ctx.db, abends, zufall)) > 0 && takte < 30) takte++;
  assert.ok(takte < 30, 'das Ziel ist endlich');
  assert.equal(await pflegeCupHausspieler(a.ctx.db, abends, zufall), 0);
  const gesamt = (await a.ctx.db.select().from(s.cupPokal)).length;
  assert.ok(gesamt <= PROFILE.reduce((x, y) => x + Math.floor(y * 1.3), 0), `${gesamt} Runden bis 20 Uhr`);
});

test('Cup-Hausspieler am Suchtisch: freie Plätze werden Hausspieler, als Bot und nie doppelt', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const tisch = async (gameId: 'skat' | 'golf', accountId: string, sitze: number) => {
    const modul = requireModule(gameId);
    return createTable(a.ctx.db, {
      accountId,
      gameId,
      config: modul.defaultConfig(),
      seats: sitze,
      rounds: modul.meta.suggestedRounds(sitze)[0]!,
      visibility: 'on_request',
      fillWithBots: true,
      botNamen: true,
    });
  };
  const sitzeVon = (tischId: string) =>
    a.ctx.db.select().from(s.tableSeat).where(eq(s.tableSeat.tableId, tischId));

  // Vor dem Cup bleibt alles den Bots.
  const vorher = await tisch('skat', a.anna, 3);
  assert.equal(await cupHausspielerSetzen(a.ctx.db, vorher.id, 'skat', new Date('2026-12-20T12:00:00Z')), 0);

  // Im Cup: Skat zu dritt, Anna sitzt, zwei Plätze gehen an Hausspieler.
  const skat = await tisch('skat', a.ben, 3);
  assert.equal(await cupHausspielerSetzen(a.ctx.db, skat.id, 'skat', AM_ERSTEN), 2);
  const sitze = await sitzeVon(skat.id);
  const haus = sitze.filter((x) => x.isBot && x.accountId);
  assert.equal(haus.length, 2, 'zwei Hausspieler als Bot mit Konto');
  const konten = await a.ctx.db.select().from(s.account).where(eq(s.account.hausspieler, true));
  assert.ok(haus.every((x) => konten.some((k) => k.id === x.accountId)));
  assert.equal(await cupHausspielerSetzen(a.ctx.db, skat.id, 'skat', AM_ERSTEN), 0, 'voll ist voll');

  // Wer schon an einem Tisch sitzt, kommt nicht an einen zweiten.
  const zweiter = await tisch('skat', a.anna, 3);
  await cupHausspielerSetzen(a.ctx.db, zweiter.id, 'skat', AM_ERSTEN);
  const ids = (await sitzeVon(zweiter.id)).filter((x) => x.isBot && x.accountId).map((x) => x.accountId);
  assert.ok(ids.every((id) => !haus.some((x) => x.accountId === id)), 'keiner sitzt doppelt');

  // Golf bleibt bei den Bots der Suche.
  const golf = await tisch('golf', a.gast, 2);
  assert.equal(await cupHausspielerSetzen(a.ctx.db, golf.id, 'golf', AM_ERSTEN), 0);
});

test('Cup-Dev-Bereich: nur außerhalb der Produktion, nur mit Kennwort, beliebiger Tag', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  // aufbau() baut ohne `stage`, also als Produktion: die Routen gibt es nicht.
  const kopf = await a.kopf(a.anna);
  assert.equal((await a.app.inject({ method: 'GET', url: '/api/cup/dev?tag=2027-01-04', headers: { ...kopf, 'x-dev-passwort': '420' } })).statusCode, 404);

  const runtime = new PartyRuntime(a.ctx.db, { botDelayMs: 0 });
  const staging = await buildApp({ db: a.ctx.db, runtime, auth: a.ctx.auth, cookieSecure: false, sessionTtlDays: 30, stage: 'staging' });
  t.after(async () => {
    runtime.shutdown();
    await staging.close();
  });
  const ohne = await staging.inject({ method: 'GET', url: '/api/cup/dev?tag=2027-01-04', headers: kopf });
  assert.equal(ohne.statusCode, 403, 'ohne Kennwort');
  const falsch = await staging.inject({ method: 'GET', url: '/api/cup/dev', headers: { ...kopf, 'x-dev-passwort': '419' } });
  assert.equal(falsch.statusCode, 403);

  const mit = await staging.inject({ method: 'GET', url: '/api/cup/dev?tag=2027-01-04', headers: { ...kopf, 'x-dev-passwort': '420' } });
  assert.equal(mit.statusCode, 200, mit.body);
  const stand = mit.json() as { heute: string; phase: string; probeTag: string };
  assert.equal(stand.heute, '2027-01-04');
  assert.equal(stand.phase, 'laeuft');
  assert.equal(stand.probeTag, '2027-01-04', 'der Bildschirm zeigt „Probebetrieb“');

  // Testrunde: Doppelkopf am 1.1. gegen Hausspieler, Platz 1 → wie unter Menschen, ×2.
  const runde = await staging.inject({
    method: 'POST',
    url: '/api/cup/dev/runde',
    headers: { ...kopf, 'x-dev-passwort': '420' },
    payload: { spiel: 'doppelkopf', platz: 1, gegner: 'menschen', tag: '2027-01-01' },
  });
  assert.equal(runde.statusCode, 200, runde.body);
  assert.deepEqual(runde.json(), { tag: '2027-01-01', boost: 2, pokale: 60, plus: 60, sitze: 4, platz: 1 });
  const zeilen = await a.ctx.db.select().from(s.cupPokal);
  assert.equal(zeilen.length, 4, 'Anna und drei Hausspieler gebucht');
});

test('Probe-Cup: für das eine Konto ist überall der gewählte Tag, für alle anderen nicht', async (t) => {
  const a = await aufbau();
  cupProbeLeeren();
  t.after(async () => {
    cupProbeLeeren();
    await a.close();
  });
  const runtime = new PartyRuntime(a.ctx.db, { botDelayMs: 0 });
  const staging = await buildApp({ db: a.ctx.db, runtime, auth: a.ctx.auth, cookieSecure: false, sessionTtlDays: 30, stage: 'staging' });
  t.after(async () => {
    runtime.shutdown();
    await staging.close();
  });
  const kopf = await a.kopf(a.anna);
  const an = await staging.inject({
    method: 'POST',
    url: '/api/cup/dev/probe',
    headers: { ...kopf, 'x-dev-passwort': '420' },
    payload: { tag: '2027-01-01' },
  });
  assert.equal(an.statusCode, 200, an.body);

  // Der normale Reiter (nicht der Dev-Stand) zeigt Anna den 1.1.
  const reiter = (await staging.inject({ method: 'GET', url: '/api/cup', headers: kopf })).json() as { heute: string; phase: string };
  assert.equal(reiter.heute, '2027-01-01');
  assert.equal(reiter.phase, 'laeuft');

  // Eine echte Partie am 28.12. bucht für Annas Tisch auf den 1.1. …
  const vorher = new Date('2026-12-28T12:00:00+01:00');
  const partie1 = randomUUID();
  const mit = await cupBuchen(a.ctx.db, {
    partyId: partie1,
    gameId: 'doppelkopf',
    jetzt: vorher,
    sitze: [{ seat: 0, accountId: a.anna, bot: false }, { seat: 1, accountId: null, bot: true }],
    standings: [{ seat: 0, place: 1, left: false }, { seat: 1, place: 2, left: false }],
  });
  assert.equal(mit.length, 1);
  const [zeile] = await a.ctx.db.select().from(s.cupPokal).where(eq(s.cupPokal.partyId, partie1));
  assert.equal(zeile?.tag, '2027-01-01');
  // … ein Tisch ohne sie nicht.
  const ohne = await cupBuchen(a.ctx.db, {
    partyId: randomUUID(),
    gameId: 'doppelkopf',
    jetzt: vorher,
    sitze: [{ seat: 0, accountId: a.ben, bot: false }, { seat: 1, accountId: null, bot: true }],
    standings: [{ seat: 0, place: 1, left: false }, { seat: 1, place: 2, left: false }],
  });
  assert.equal(ohne.length, 0);

  // Aus: wieder das echte Datum.
  await staging.inject({ method: 'POST', url: '/api/cup/dev/probe', headers: { ...kopf, 'x-dev-passwort': '420' }, payload: { tag: null } });
  const danach = (await staging.inject({ method: 'GET', url: '/api/cup', headers: kopf })).json() as { probeTag: string | null };
  assert.notEqual(danach.probeTag, '2027-01-01');
});

test('Cup-Dev: der Takt-Stand für den Countdown, nur mit Kennwort', async (t) => {
  const a = await aufbau();
  t.after(() => a.close());
  const runtime = new PartyRuntime(a.ctx.db, { botDelayMs: 0 });
  const staging = await buildApp({ db: a.ctx.db, runtime, auth: a.ctx.auth, cookieSecure: false, sessionTtlDays: 30, stage: 'staging' });
  t.after(async () => {
    runtime.shutdown();
    await staging.close();
  });
  const kopf = await a.kopf(a.anna);
  assert.equal((await staging.inject({ method: 'GET', url: '/api/cup/dev/takt', headers: kopf })).statusCode, 403);
  const r = await staging.inject({ method: 'GET', url: '/api/cup/dev/takt', headers: { ...kopf, 'x-dev-passwort': '420' } });
  assert.equal(r.statusCode, 200, r.body);
  const takt = r.json() as { taktMs: number; tag: string; an: boolean };
  assert.equal(takt.taktMs, 180_000);
  assert.match(takt.tag, /^\d{4}-\d{2}-\d{2}$/);
});
