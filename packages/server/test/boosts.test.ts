/**
 * Boost-Karten (src/boosts.ts, src/boosts-einsetzen.ts).
 *
 * Geprüft wird, was beim Einsetzen und Wirken schiefgehen kann und niemand
 * sofort sieht: doppelt abgebucht, zwei Uhren derselben Art, eine Karte, die
 * nach ihrer Zeit weiterwirkt, ein Lauf, der sich einen Boost anrechnet, den
 * das Konto nie hatte — und dass jede Wirkung nur das verändert, was sie
 * soll (keine Trophäen, nichts ohne Umfang `kisten`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { and, eq } from 'drizzle-orm';

import { LEVELS, MELDUNG } from '@brauweg/flyingbro-kern';
import { migriere, type ManufakturStand } from '@brauweg/manufaktur-kern';

import { BOOST_DAUER_MS, MINUTE_MS, aktiveBoosts, istBoostArt, xpMitBoost } from '../src/boosts.js';
import { boostEinsetzen } from '../src/boosts-einsetzen.js';
import { BOOST_ARTEN } from '../src/kisten.js';
import { kistenFuer } from '../src/kisten-dienst.js';
import { aufgabeAbholen, fortschreiben } from '../src/quests.js';
import { runnerCashout, runnerLauf, runnerRangliste, RUNNER_MAX_PRO_TAG } from '../src/runner.js';
import { flyingbroErgebnis, flyingbroStart } from '../src/flyingbro.js';
import { manufakturHeute } from '../src/manufaktur/dienst.js';
import { standVon } from '../src/waehrung.js';
import { AppError } from '../src/errors.js';
import { createTestContext, createVerifiedAccount, schema, seedInvite, type TestContext } from './helpers.js';

const T0 = Date.parse('2026-12-07T11:00:00Z');

async function konten(t: { after(f: () => Promise<void>): void }, namen = ['Anna']): Promise<{ c: TestContext; ids: string[] }> {
  const c = await createTestContext();
  t.after(() => c.close());
  await seedInvite(c.db);
  const ids: string[] = [];
  for (const n of namen) ids.push((await createVerifiedAccount(c, n)).accountId);
  return { c, ids };
}

async function vorratGeben(c: TestContext, id: string, art: string, anzahl: number) {
  await c.db.insert(schema.kontoVorrat).values({ accountId: id, art: 'boost', kennung: art, anzahl });
}

async function vorratVon(c: TestContext, id: string, art: string): Promise<number> {
  const [z] = await c.db
    .select({ anzahl: schema.kontoVorrat.anzahl })
    .from(schema.kontoVorrat)
    .where(and(eq(schema.kontoVorrat.accountId, id), eq(schema.kontoVorrat.art, 'boost'), eq(schema.kontoVorrat.kennung, art)));
  return z?.anzahl ?? 0;
}

/** Einen Boost ohne Umweg über den Vorrat aktiv setzen — für die Wirkungstests. */
async function aktivSetzen(c: TestContext, id: string, art: string, ab: number, bis: number | null) {
  await c.db
    .insert(schema.boostAktiv)
    .values({ accountId: id, art, eingesetztAm: new Date(ab), bis: bis === null ? null : new Date(bis) })
    .onConflictDoUpdate({
      target: [schema.boostAktiv.accountId, schema.boostAktiv.art],
      set: { eingesetztAm: new Date(ab), bis: bis === null ? null : new Date(bis) },
    });
}

const mitCode = (code: string, status?: number) => (err: unknown) =>
  err instanceof AppError && err.code === code && (status === undefined || err.status === status);

// --- Einsetzen ----------------------------------------------------------------

test('Einsetzen bucht genau eine Karte ab und startet die Uhr in Echtzeit', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await vorratGeben(c, id!, 'xp', 2);

  const r = await boostEinsetzen(c.db, id!, 'xp', new Date(T0));
  assert.equal(r.vorrat, 1);
  assert.deepEqual(r.aktiv, [{ art: 'xp', bis: new Date(T0 + 30 * MINUTE_MS).toISOString() }]);
  assert.equal(await vorratVon(c, id!, 'xp'), 1);
});

test('Ein zweites Einsetzen derselben Art während der Laufzeit wird abgelehnt, ohne abzubuchen', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await vorratGeben(c, id!, 'muenzen', 2);
  await boostEinsetzen(c.db, id!, 'muenzen', new Date(T0));

  await assert.rejects(() => boostEinsetzen(c.db, id!, 'muenzen', new Date(T0 + 10 * MINUTE_MS)), mitCode('boostLaeuftSchon', 409));
  assert.equal(await vorratVon(c, id!, 'muenzen'), 1, 'nichts abgebucht');

  // Nach Ablauf geht es wieder, und die Uhr startet neu.
  const spaeter = new Date(T0 + 31 * MINUTE_MS);
  assert.deepEqual(await aktiveBoosts(c.db, id!, spaeter), [], 'abgelaufen gilt als nicht aktiv');
  const r = await boostEinsetzen(c.db, id!, 'muenzen', spaeter);
  assert.equal(r.vorrat, 0);
  assert.equal(r.aktiv[0]!.bis, new Date(spaeter.getTime() + 30 * MINUTE_MS).toISOString());
});

test('Verschiedene Arten laufen nebeneinander', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await vorratGeben(c, id!, 'xp', 1);
  await vorratGeben(c, id!, 'siedler-eile', 1);
  await boostEinsetzen(c.db, id!, 'xp', new Date(T0));
  const r = await boostEinsetzen(c.db, id!, 'siedler-eile', new Date(T0));
  assert.deepEqual(r.aktiv.map((a) => a.art), ['xp', 'siedler-eile']);
  assert.equal(r.aktiv[1]!.bis, new Date(T0 + 15 * MINUTE_MS).toISOString());
});

test('Ohne Karte, mit erfundener Art oder mit Prototyp-Schlüssel passiert nichts', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await assert.rejects(() => boostEinsetzen(c.db, id!, 'xp', new Date(T0)), mitCode('boostNichtImVorrat', 409));
  for (const art of ['gold', '__proto__', 'constructor', 'toString', 'trophaeen']) {
    await assert.rejects(() => boostEinsetzen(c.db, id!, art, new Date(T0)), mitCode('boostUnbekannt', 400), art);
  }
  assert.equal(istBoostArt('hasOwnProperty'), false);
  assert.deepEqual(await aktiveBoosts(c.db, id!, new Date(T0)), []);
});

test('Zwei gleichzeitige Einsetzen buchen nur einmal ab', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await vorratGeben(c, id!, 'xp', 2);
  const erg = await Promise.allSettled([boostEinsetzen(c.db, id!, 'xp', new Date(T0)), boostEinsetzen(c.db, id!, 'xp', new Date(T0))]);
  assert.equal(erg.filter((e) => e.status === 'fulfilled').length, 1);
  assert.equal(await vorratVon(c, id!, 'xp'), 1);
});

test('Jede Art hat eine Dauer-Zeile, und die Ereignis-Karten warten bis zum Verbrauch', async (t) => {
  for (const art of BOOST_ARTEN) assert.ok(art in BOOST_DAUER_MS);
  const { c, ids: [id] } = await konten(t);
  await vorratGeben(c, id!, 'startschild', 1);
  const r = await boostEinsetzen(c.db, id!, 'startschild', new Date(T0));
  assert.deepEqual(r.aktiv, [{ art: 'startschild', bis: null }]);
  assert.equal((await aktiveBoosts(c.db, id!, new Date(T0 + 24 * 60 * MINUTE_MS))).length, 1, 'läuft nicht von selbst ab');
});

test('kistenFuer liefert nur die nicht abgelaufenen Boosts', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await aktivSetzen(c, id!, 'xp', T0, T0 + 30 * MINUTE_MS);
  await aktivSetzen(c, id!, 'muenzen', T0, T0 + 30 * MINUTE_MS);
  await aktivSetzen(c, id!, 'startschild', T0, null);
  const mitte = await kistenFuer(c.db, id!, new Date(T0 + MINUTE_MS));
  assert.deepEqual(mitte.aktiv.map((a) => a.art), ['xp', 'muenzen', 'startschild']);
  const spaet = await kistenFuer(c.db, id!, new Date(T0 + 40 * MINUTE_MS));
  assert.deepEqual(spaet.aktiv.map((a) => a.art), ['startschild']);
});

// --- XP -----------------------------------------------------------------------

test('XP-Boost verdoppelt die XP, aber nur solange er wirkt und mit Umfang kisten', async (t) => {
  const { c, ids: [id] } = await konten(t);
  const jetzt = new Date();
  assert.equal(await xpMitBoost(c.db, id!, 40, true, jetzt), 40, 'ohne Boost');
  await aktivSetzen(c, id!, 'xp', jetzt.getTime(), jetzt.getTime() + 30 * MINUTE_MS);
  assert.equal(await xpMitBoost(c.db, id!, 40, true, jetzt), 80);
  assert.equal(await xpMitBoost(c.db, id!, 40, false, jetzt), 40, 'ohne Umfang kisten');
  assert.equal(await xpMitBoost(c.db, id!, 40, true, new Date(jetzt.getTime() + 31 * MINUTE_MS)), 40, 'abgelaufen');
  assert.equal(await xpMitBoost(c.db, id!, 0, true, jetzt), 0);
});

// --- Münzen -------------------------------------------------------------------

test('Münz-Boost verdoppelt die Münzen einer Aufgabe, nicht die Edelsteine, nicht ohne Umfang', async (t) => {
  const { c, ids: [id] } = await konten(t);
  const jetzt = new Date();
  await aktivSetzen(c, id!, 'muenzen', jetzt.getTime(), jetzt.getTime() + 30 * MINUTE_MS);
  await fortschreiben(c.db, { accountId: id!, gameId: 'doppelkopf', platz: 1, karten: 10 });
  const r = await aufgabeAbholen(c.db, id!, 'partie-spielen', jetzt);
  assert.equal(r.betrag, 10, '5 Münzen, doppelt');
  assert.equal((await standVon(c.db, id!)).coins, 10);
  assert.equal(r.boost, 'muenzen');
});

test('Ohne Umfang kisten bleibt die Aufgabe bei ihrem Betrag, trotz aktivem Boost', async (t) => {
  const { c, ids: [id] } = await konten(t);
  const jetzt = new Date();
  await aktivSetzen(c, id!, 'muenzen', jetzt.getTime(), jetzt.getTime() + 30 * MINUTE_MS);
  await fortschreiben(c.db, { accountId: id!, gameId: 'doppelkopf', platz: 1, karten: 10 });
  const r = await aufgabeAbholen(c.db, id!, 'partie-spielen', jetzt, false);
  assert.equal(r.betrag, 5);
});

test('Runner: der Münz-Boost verdoppelt die Auszahlung, die Tageskappe zählt den Grundwert', async (t) => {
  const { c, ids: [id] } = await konten(t);
  const jetzt = new Date();
  await aktivSetzen(c, id!, 'muenzen', jetzt.getTime(), jetzt.getTime() + 30 * MINUTE_MS);
  const r = await runnerCashout(c.db, id!, 7, jetzt);
  assert.equal(r.gutgeschrieben, 14);
  assert.equal(r.restHeute, RUNNER_MAX_PRO_TAG - 7, 'Kappe rechnet mit 7, nicht mit 14');
  assert.equal((await standVon(c.db, id!)).coins, 14);
  const ohne = await runnerCashout(c.db, id!, 3, jetzt, false);
  assert.equal(ohne.gutgeschrieben, 3);
});

// --- Startschild (Runner) -------------------------------------------------------

test('Startschild: der Lauf verbraucht ihn, trägt das Zeichen, und es steht in der Rangliste', async (t) => {
  const { c, ids: [id] } = await konten(t);
  const jetzt = new Date();
  await aktivSetzen(c, id!, 'startschild', jetzt.getTime(), null);

  const lauf = await runnerLauf(c.db, id!, { muenzen: 5, punkte: 300, meter: 200, boost: 'startschild' }, jetzt);
  assert.equal(lauf.boost, 'startschild');
  assert.deepEqual(await aktiveBoosts(c.db, id!, jetzt), [], 'verbraucht');
  const liste = await runnerRangliste(c.db, id!, jetzt);
  assert.equal(liste.eintraege[0]!.boost, 'startschild');

  // Ein zweiter Lauf, der es erneut behauptet, hat keine Karte: zählt ohne Zeichen. Er ist schlechter, der Eintrag bleibt.
  const zweiter = await runnerLauf(c.db, id!, { muenzen: 1, punkte: 100, meter: 50, boost: 'startschild' }, jetzt);
  assert.equal(zweiter.boost, null);
  assert.equal((await runnerRangliste(c.db, id!, jetzt)).eintraege[0]!.boost, 'startschild');

  // Ein besserer Lauf ohne Boost ersetzt Punkte UND Zeichen.
  await runnerLauf(c.db, id!, { muenzen: 1, punkte: 900, meter: 600 }, jetzt);
  assert.equal((await runnerRangliste(c.db, id!, jetzt)).eintraege[0]!.boost, null);
});

test('Startschild: ohne aktive Karte oder ohne Umfang kisten bleibt das Zeichen weg und die Karte liegen', async (t) => {
  const { c, ids: [id] } = await konten(t);
  const jetzt = new Date();
  const ohneKarte = await runnerLauf(c.db, id!, { muenzen: 0, punkte: 10, meter: 10, boost: 'startschild' }, jetzt);
  assert.equal(ohneKarte.boost, null);

  await aktivSetzen(c, id!, 'startschild', jetzt.getTime(), null);
  const ohneUmfang = await runnerLauf(c.db, id!, { muenzen: 0, punkte: 20, meter: 10, boost: 'startschild' }, jetzt, false);
  assert.equal(ohneUmfang.boost, null);
  assert.equal((await aktiveBoosts(c.db, id!, jetzt)).length, 1, 'nicht verbraucht');
  // Fremde Boost-Namen im Lauf bedeuten nichts.
  const fremd = await runnerLauf(c.db, id!, { muenzen: 0, punkte: 30, meter: 10, boost: 'xp' }, jetzt);
  assert.equal(fremd.boost, null);
});

// --- Zweites Leben (Flying Bro) --------------------------------------------------

const L1 = LEVELS[0]!;

test('Zweites Leben: der Start verbraucht die Karte, der Bestwert trägt das Zeichen, ein besserer ohne Boost löst es ab', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await aktivSetzen(c, id!, 'zweites-leben', T0, null);

  const start = await flyingbroStart(c.db, id!, { levelId: L1.id, hilfsmittel: [], boost: 'zweites-leben' }, new Date(T0));
  assert.equal(start.boost, 'zweites-leben');
  assert.deepEqual(await aktiveBoosts(c.db, id!, new Date(T0)), []);

  // Ein „Nochmal" desselben Levels behält das Zeichen, ohne eine zweite Karte zu brauchen.
  const nochmal = await flyingbroStart(c.db, id!, { levelId: L1.id, hilfsmittel: [], boost: 'zweites-leben' }, new Date(T0 + 1000));
  assert.equal(nochmal.boost, 'zweites-leben');

  const ende = new Date(T0 + 1000 + MELDUNG.msJeBro);
  const a1 = await flyingbroErgebnis(c.db, id!, { levelId: L1.id, geschafft: true, punkte: 1000, verschossen: 1 }, ende);
  assert.equal(a1.boost, 'zweites-leben');
  assert.equal(a1.stand.level[L1.id]!.boost, 'zweites-leben');

  // Schlechterer Versuch ohne Boost: Bestwert und Zeichen bleiben.
  const t2 = T0 + 60_000;
  await flyingbroStart(c.db, id!, { levelId: L1.id, hilfsmittel: [] }, new Date(t2));
  const a2 = await flyingbroErgebnis(c.db, id!, { levelId: L1.id, geschafft: true, punkte: 500, verschossen: 1 }, new Date(t2 + MELDUNG.msJeBro));
  assert.equal(a2.boost, null);
  assert.equal(a2.stand.level[L1.id]!.boost, 'zweites-leben');

  // Besserer Versuch ohne Boost: das Zeichen geht mit den Bestpunkten.
  const t3 = T0 + 120_000;
  await flyingbroStart(c.db, id!, { levelId: L1.id, hilfsmittel: [] }, new Date(t3));
  const a3 = await flyingbroErgebnis(c.db, id!, { levelId: L1.id, geschafft: true, punkte: 1500, verschossen: 1 }, new Date(t3 + MELDUNG.msJeBro));
  assert.equal(a3.stand.level[L1.id]!.boost, null);
});

test('Zweites Leben: ohne aktive Karte zählt der Flug ohne Zeichen', async (t) => {
  const { c, ids: [id] } = await konten(t);
  const start = await flyingbroStart(c.db, id!, { levelId: L1.id, hilfsmittel: [], boost: 'zweites-leben' }, new Date(T0));
  assert.equal(start.boost, null);
});

test('Flying Bro: der Münz-Boost verdoppelt die Hub-Münzen der Meldung', async (t) => {
  const { c, ids: [a, b] } = await konten(t, ['Anna', 'Bert']);
  await aktivSetzen(c, a!, 'muenzen', T0, T0 + 30 * MINUTE_MS);
  const lauf = async (id: string) => {
    await flyingbroStart(c.db, id, { levelId: L1.id, hilfsmittel: [] }, new Date(T0));
    return flyingbroErgebnis(c.db, id, { levelId: L1.id, geschafft: true, punkte: 1000, verschossen: 1 }, new Date(T0 + MELDUNG.msJeBro));
  };
  const mit = await lauf(a!);
  const ohne = await lauf(b!);
  assert.ok(ohne.hubMuenzen > 0);
  assert.equal(mit.hubMuenzen, ohne.hubMuenzen * 2);
  assert.deepEqual(mit.muenzen, ohne.muenzen, 'die Kappen rechnen mit dem Grundwert');
});

// --- Manufaktur ------------------------------------------------------------------

async function werkstatt(c: TestContext, id: string): Promise<void> {
  await manufakturHeute(c.db, id, new Date(T0));
  const [zeile] = await c.db.select().from(schema.manufaktur).where(eq(schema.manufaktur.accountId, id));
  const stand: ManufakturStand = migriere(zeile!.stand);
  stand.pressen = Array.from({ length: 4 }, () => ({ ...stand.pressen[0]!, stufe: 30, meister: true }));
  stand.paternoster = { ...stand.paternoster, stufe: 30, meister: true };
  stand.versand = { ...stand.versand, stufe: 30, meister: true };
  await c.db.update(schema.manufaktur).set({ stand }).where(eq(schema.manufaktur.accountId, id));
}

test('Manufaktur-Schub: in seinem Fenster läuft die Produktion schneller', async (t) => {
  const { c, ids: [a, b] } = await konten(t, ['Anna', 'Bert']);
  await werkstatt(c, a!);
  await werkstatt(c, b!);
  await aktivSetzen(c, a!, 'manufaktur-schub', T0, T0 + 15 * MINUTE_MS);

  const mit = await manufakturHeute(c.db, a!, new Date(T0 + 10 * MINUTE_MS));
  const ohne = await manufakturHeute(c.db, b!, new Date(T0 + 10 * MINUTE_MS));
  assert.ok(ohne.stand.verdient > 0, 'ohne Boost läuft die Kette');
  assert.ok(mit.stand.verdient > ohne.stand.verdient * 1.2, `mit ${mit.stand.verdient} gegen ohne ${ohne.stand.verdient}`);

  // Ohne Umfang kisten rechnet der Server den Schub nicht.
  const aus = await manufakturHeute(c.db, a!, new Date(T0 + 10 * MINUTE_MS), false);
  assert.ok(aus.stand.verdient <= mit.stand.verdient);
});

test('Manufaktur-Ertrag: eine Stunde Produktion sofort, ohne die Uhr zu verstellen und ohne aktiven Boost', async (t) => {
  const { c, ids: [id] } = await konten(t);
  await werkstatt(c, id!);
  await manufakturHeute(c.db, id!, new Date(T0 + 1000));
  const [vorher] = await c.db.select().from(schema.manufaktur).where(eq(schema.manufaktur.accountId, id!));
  const standVorher = migriere(vorher!.stand);

  await vorratGeben(c, id!, 'manufaktur-ertrag', 1);
  const r = await boostEinsetzen(c.db, id!, 'manufaktur-ertrag', new Date(T0 + 1000));
  assert.equal(r.vorrat, 0);
  assert.deepEqual(r.aktiv, [], 'wirkt sofort, steht nicht als aktiv');
  assert.ok(r.ertrag && r.ertrag.produziert > 0 && r.ertrag.taler > 0, JSON.stringify(r.ertrag));

  const [nachher] = await c.db.select().from(schema.manufaktur).where(eq(schema.manufaktur.accountId, id!));
  const standNachher = migriere(nachher!.stand);
  assert.equal(standNachher.zeit, standVorher.zeit, 'die Uhr der Manufaktur bleibt bei jetzt');
  assert.ok(standNachher.verdient > standVorher.verdient);
});
