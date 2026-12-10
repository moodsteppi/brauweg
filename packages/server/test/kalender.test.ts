/**
 * Der Dezember-Kalender (`UMFANG_KALENDER`, src/kalender.ts): jeden Tag ein
 * Spiel mehr in der App.
 *
 * Geprueft werden das Lesen der Variable (Reihenfolge = Tag, `5:spiel`
 * setzt einen Tag), die Oeffnung um Mitternacht Berliner Zeit, die Wirkung
 * auf die Freigabe — nur in der App, ueber `UMFANG` und „Bald" hinweg — und
 * die Route, die spaetere Tuerchen nicht verraten darf.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { APP_ORIGIN, buildApp } from '../src/http/app.js';
import { abstimmModiFuer, freigabeAuf, spieleFuer } from '../src/games/registry.js';
import { PartyRuntime } from '../src/runtime/party.js';
import {
  berlinerDatum,
  kalenderAusUmgebung,
  kalenderErlaubt,
  kalenderFrei,
  kalenderGilt,
  kalenderSicht,
  kalenderTag,
  tuerZustand,
  type Kalender,
} from '../src/kalender.js';
import { ALLES, umfangAusUmgebung, type Umfang } from '../src/umfang.js';
import { eq } from 'drizzle-orm';

import * as schema from '../src/db/schema.js';
import { createSession } from '../src/auth/service.js';
import { KALENDER_BELOHNUNG, siegMerker } from '../src/kalender-belohnung.js';
import { KATALOG } from '../src/kosmetik.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

const LISTE = 'golf,cambio,mememory';

function kalenderAm(roh: string, heute: string): Kalender {
  const { kalender } = kalenderAusUmgebung(roh, heute);
  assert.ok(kalender);
  return kalender;
}

test('Kalender: ohne Variable kein Kalender, Reihenfolge ist der Tag, 5:spiel setzt ihn', () => {
  assert.equal(kalenderAusUmgebung(undefined).kalender, undefined);
  assert.equal(kalenderAusUmgebung('  ').kalender, undefined);

  const { kalender, fehler } = kalenderAusUmgebung('golf, Cambio ,5:mememory,wizard');
  assert.deepEqual(fehler, []);
  assert.deepEqual(kalender?.tueren, [
    { tag: 1, spiel: 'golf' },
    { tag: 2, spiel: 'cambio' },
    { tag: 5, spiel: 'mememory' },
    { tag: 6, spiel: 'wizard' },
  ]);
});

test('Kalender: doppelte Tage und Spiele und Tage ausserhalb des Dezembers fallen heraus', () => {
  const { kalender, fehler } = kalenderAusUmgebung('golf,1:cambio,golf,32:wizard,mememory');
  assert.deepEqual(kalender?.tueren, [{ tag: 1, spiel: 'golf' }]);
  // Tag 1 doppelt, golf doppelt, Tag 32 — und `mememory` zaehlt danach als Tag 33.
  assert.equal(fehler.length, 4);
});

test('Kalender: Tag 0 vor dem Dezember, danach alles offen — auch im Januar', () => {
  assert.equal(kalenderTag({ jahr: 2026, monat: 11, tag: 30 }), 0);
  assert.equal(kalenderTag({ jahr: 2026, monat: 12, tag: 1 }), 1);
  assert.equal(kalenderTag({ jahr: 2026, monat: 12, tag: 24 }), 24);
  assert.equal(kalenderTag({ jahr: 2027, monat: 1, tag: 9 }), 32);
  assert.equal(kalenderTag({ jahr: 2027, monat: 11, tag: 1 }), 32);
});

test('Kalender: das Tuerchen oeffnet um Mitternacht in Berlin, nicht in UTC', () => {
  // 30.11. 23:30 UTC ist in Berlin schon der 1.12., 0:30 Uhr.
  assert.deepEqual(berlinerDatum(new Date('2026-11-30T23:30:00Z')), { jahr: 2026, monat: 12, tag: 1 });
  const { kalender } = kalenderAusUmgebung(LISTE, undefined, () => new Date('2026-11-30T22:59:00Z'));
  assert.equal(tuerZustand(kalender, 'golf'), 'zu');
  const { kalender: spaeter } = kalenderAusUmgebung(LISTE, undefined, () => new Date('2026-11-30T23:00:00Z'));
  assert.equal(tuerZustand(spaeter, 'golf'), 'offen');
  assert.equal(tuerZustand(spaeter, 'cambio'), 'zu');
  assert.equal(tuerZustand(spaeter, 'doppelkopf'), null);
});

test('Kalender: in der App gibt es NUR, was hinter offenen Tuerchen steht (Tom, 01.12.2026)', () => {
  const kalender = kalenderAm(LISTE, '2026-12-02');
  const mitListe: Umfang = { ...umfangAusUmgebung('doppelkopf,skat', ['doppelkopf', 'skat', 'golf']).umfang, kalender };

  // Offen: Golf (Tag 1) und Cambio (Tag 2) — in der App sonst „Bald", hier spielbar,
  // obwohl die UMFANG-Zeile sie nicht nennt.
  assert.equal(freigabeAuf('golf', 'app', mitListe), 'spielbar');
  assert.equal(freigabeAuf('cambio', 'android', mitListe), 'spielbar');
  // Zu: Mememory (Tag 3) ist weg — und alles ohne Tuerchen auch, selbst Doppelkopf aus UMFANG.
  assert.equal(freigabeAuf('mememory', 'app', mitListe), 'aus');
  assert.equal(freigabeAuf('doppelkopf', 'app', mitListe), 'aus');
  assert.equal(freigabeAuf('wizard', 'app', mitListe), 'aus');

  // Die Webseite merkt nichts: dort gilt der Umfang wie vorher.
  assert.equal(freigabeAuf('golf', 'web', mitListe), 'aus');
  assert.equal(freigabeAuf('doppelkopf', 'web', mitListe), 'spielbar');
  const ohneListe: Umfang = { ...ALLES, kalender };
  assert.equal(freigabeAuf('mememory', 'web', ohneListe), 'spielbar');
  assert.equal(freigabeAuf('mememory', 'app', ohneListe), 'aus');

  // Die Spielauswahl der App: genau die offenen Tuerchen, keine Vorschau, keine Abstimmung.
  assert.deepEqual(spieleFuer('app', ohneListe).map((s) => s.meta.id).sort(), ['cambio', 'golf']);
  assert.deepEqual(abstimmModiFuer('app', ohneListe), []);
});

test('Kalender: am 1.12. nur Doppelkopf, Solo-Spiele erst mit ihrem Tuerchen', () => {
  const liste = 'doppelkopf,browort,skat,brochess,kartenmanufaktur';
  const vorher = kalenderAm(liste, '2026-11-30');
  assert.equal(freigabeAuf('doppelkopf', 'app', { ...ALLES, kalender: vorher }), 'aus');
  const erster = kalenderAm(liste, '2026-12-01');
  assert.equal(freigabeAuf('doppelkopf', 'app', { ...ALLES, kalender: erster }), 'spielbar');
  assert.equal(freigabeAuf('skat', 'app', { ...ALLES, kalender: erster }), 'aus');
  assert.equal(kalenderErlaubt(erster, true, 'browort', false), false);
  assert.equal(kalenderErlaubt(kalenderAm(liste, '2026-12-02'), true, 'browort', false), true);
  // Was kein Spiel ist, fragt den Kalender nicht.
  assert.equal(kalenderErlaubt(erster, true, 'shop', false), true);
  assert.equal(kalenderErlaubt(erster, false, 'browort', false), true);
  assert.deepEqual([...kalenderFrei(erster, true)!], ['doppelkopf']);
});

test('Kalender: ein offenes Tuerchen hebt kein „aus" und kein nurIos auf', () => {
  const kalender = kalenderAm('werwolf,wuerfelglanz', '2026-12-24');
  const umfang: Umfang = { ...ALLES, kalender };
  assert.equal(freigabeAuf('werwolf', 'app', umfang), 'aus');
  // nurIos gilt seit dem 05.12.2026 fuer beide Apps; die Webseite bleibt
  // aussen vor (ohne Kalender, der nur in der App gilt).
  assert.equal(freigabeAuf('wuerfelglanz', 'android', umfang), 'spielbar');
  assert.equal(freigabeAuf('wuerfelglanz', 'app', umfang), 'spielbar');
  assert.equal(freigabeAuf('wuerfelglanz', 'web', umfang), 'aus');
});

test('Kalender: die Sicht verraet nur offene Tuerchen und das naechste', () => {
  const kalender = kalenderAm('golf,cambio,mememory,5:kommtnoch,6:wizard', '2026-12-02');
  const bekannt = (spiel: string) => spiel !== 'kommtnoch';
  assert.deepEqual(kalenderSicht(kalender, false, bekannt), { aktiv: false, tag: 0, jahr: 0, tueren: [] });
  const sicht = kalenderSicht(kalender, true, bekannt);
  assert.equal(sicht.aktiv, true);
  assert.equal(sicht.tag, 2);
  // Immer 24 Tuerchen (Robin, 01.12.2026) — Tage ohne Spiel sind Ueberraschungen.
  assert.equal(sicht.tueren.length, 24);
  assert.deepEqual(sicht.tueren.slice(0, 6), [
    { tag: 1, zustand: 'offen', spiel: 'golf' },
    { tag: 2, zustand: 'heute', spiel: 'cambio' },
    { tag: 3, zustand: 'morgen', spiel: 'mememory' },
    { tag: 4, zustand: 'zu' },
    { tag: 5, zustand: 'zu' },
    { tag: 6, zustand: 'zu' },
  ]);
  assert.deepEqual(sicht.tueren[23], { tag: 24, zustand: 'zu' });
  // Ein Spiel, das es auf dem Server noch nicht gibt, bleibt auch offen geheim.
  const spaeter = kalenderSicht(kalenderAm('golf,cambio,mememory,5:kommtnoch,6:wizard', '2026-12-05'), true, bekannt);
  assert.deepEqual(spaeter.tueren[4], { tag: 5, zustand: 'heute' });
  // Morgen ohne Eintrag: trotzdem „morgen", nur ohne Spiel.
  assert.deepEqual(spaeter.tueren[3], { tag: 4, zustand: 'offen' });
});

test('Kalender: /api/kalender ist fuer die App aktiv, fuer die Webseite nicht', async () => {
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const kalender = kalenderAm(`${LISTE},5:browort`, '2026-12-01');
  const app = await buildApp({
    db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30,
    umfang: { ...ALLES, kalender },
  });
  try {
    const web = await app.inject({ method: 'GET', url: '/api/kalender' });
    assert.equal(web.statusCode, 200);
    assert.equal(web.json().aktiv, false);
    const ausApp = await app.inject({ method: 'GET', url: '/api/kalender', headers: { origin: APP_ORIGIN } });
    assert.equal(ausApp.statusCode, 200);
    const sicht = ausApp.json();
    assert.equal(sicht.aktiv, true);
    assert.deepEqual(sicht.tueren.map((t: { zustand: string }) => t.zustand).slice(0, 5), ['heute', 'morgen', 'zu', 'zu', 'zu']);
    assert.equal(sicht.tueren.length, 24);
    assert.equal(sicht.tueren[2].spiel, undefined);

    // Gesperrt auch per direktem Aufruf: Spielauswahl und Solo-Route der App.
    const spiele = await app.inject({ method: 'GET', url: '/api/games', headers: { origin: APP_ORIGIN } });
    assert.deepEqual(spiele.json().map((g: { id: string }) => g.id), ['golf']);
    const browortApp = await app.inject({ method: 'GET', url: '/api/browort', headers: { origin: APP_ORIGIN } });
    assert.equal(browortApp.statusCode, 404);
    const browortWeb = await app.inject({ method: 'GET', url: '/api/browort' });
    assert.notEqual(browortWeb.statusCode, 404);
  } finally {
    await app.close();
    await ctx.close();
  }
});

test('Kalender: Ice Clash und Building Battle zeigen ihr offenes Tuerchen mit Spiel', async () => {
  // Ohne Spielmodul und ohne Funktion im Umfang standen Tuer 10 und 20 offen, aber leer da.
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const kalender = kalenderAm('ice-clash,building,unbekannt', '2026-12-03');
  const app = await buildApp({
    db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30,
    umfang: { ...ALLES, kalender },
  });
  try {
    const sicht = (await app.inject({ method: 'GET', url: '/api/kalender', headers: { origin: APP_ORIGIN } })).json();
    assert.deepEqual(sicht.tueren.slice(0, 3).map((t: { spiel?: string }) => t.spiel), ['ice-clash', 'building', undefined]);
  } finally {
    await app.close();
    await ctx.close();
  }
});

test('Kalender-Belohnung: Sieg hinter offenem Tuerchen → abholen → Stueck im Besitz, nur einmal', async () => {
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  await seedInvite(ctx.db);
  const kalender = kalenderAm('doppelkopf,browort', '2026-12-01');
  runtime.beiSieg = siegMerker(ctx.db, kalender);
  const app = await buildApp({
    db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30,
    umfang: { ...ALLES, kalender },
  });
  try {
    const anna = await createVerifiedAccount(ctx, 'Anna');
    const token = await createSession(ctx.auth, anna.accountId);
    const kopf = { origin: APP_ORIGIN, authorization: `Bearer ${token}` };
    const tuer = async () => (await app.inject({ method: 'GET', url: '/api/kalender', headers: kopf })).json().tueren[0];

    assert.deepEqual((await tuer()).belohnung, { stueck: 'hut-doktorhut', zustand: 'offen' });
    // Ohne Sieg gibt es nichts.
    const zuFrueh = await app.inject({ method: 'POST', url: '/api/kalender/belohnung/doppelkopf', headers: kopf });
    assert.equal(zuFrueh.statusCode, 409);

    // Ein Sieg (so meldet ihn die Laufzeit) — Browort bleibt unberührt, sein Türchen ist zu.
    await runtime.beiSieg!(anna.accountId, 'doppelkopf');
    assert.equal((await tuer()).belohnung.zustand, 'gewonnen');

    const abgeholt = await app.inject({ method: 'POST', url: '/api/kalender/belohnung/doppelkopf', headers: kopf });
    assert.equal(abgeholt.statusCode, 200, abgeholt.body);
    assert.equal(abgeholt.json().tueren[0].belohnung.zustand, 'abgeholt');
    const besitz = await ctx.db.select().from(schema.accountCosmetic).where(eq(schema.accountCosmetic.accountId, anna.accountId));
    assert.ok(besitz.some((z) => z.itemId === 'hut-doktorhut'));

    // Nochmal abholen schenkt nichts Neues und schlägt nicht fehl.
    const nochmal = await app.inject({ method: 'POST', url: '/api/kalender/belohnung/doppelkopf', headers: kopf });
    assert.equal(nochmal.statusCode, 200);
  } finally {
    await app.close();
    await ctx.close();
  }
});

test('Kalender: mit UMFANG_KALENDER_WEB=an gilt er auch auf der Webseite (Robin, 02.12.2026)', () => {
  const kalender = { ...kalenderAm(LISTE, '2026-12-02'), auchWeb: true };
  const mitListe: Umfang = { ...umfangAusUmgebung('doppelkopf,skat', ['doppelkopf', 'skat', 'golf']).umfang, kalender };
  assert.equal(kalenderGilt(kalender, 'web'), true);
  assert.equal(kalenderGilt({ ...kalender, auchWeb: false }, 'web'), false);
  assert.equal(kalenderGilt(kalender, 'app'), true);
  assert.equal(kalenderGilt(undefined, 'app'), false);
  // Web wie App: offene Tuerchen spielbar, alles andere weg, keine Abstimmung.
  assert.equal(freigabeAuf('golf', 'web', mitListe), 'spielbar');
  assert.equal(freigabeAuf('cambio', 'web', mitListe), 'spielbar');
  assert.equal(freigabeAuf('mememory', 'web', mitListe), 'aus');
  assert.equal(freigabeAuf('doppelkopf', 'web', mitListe), 'aus');
  assert.deepEqual(abstimmModiFuer('web', { ...ALLES, kalender }), []);
  assert.deepEqual([...(kalenderFrei(kalender, kalenderGilt(kalender, 'web')) ?? [])].sort(), ['cambio', 'golf']);
  assert.equal(kalenderSicht(kalender, kalenderGilt(kalender, 'web'), () => true).aktiv, true);
});

test('Kalender-Probetag: auf Staging je Anfrage waehlbar, in der Produktion wirkungslos', async () => {
  // Tom, 10.12.2026: jedes Tuerchen an einem Tag aufnehmen, je Geraet statt fuer alle.
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  await seedInvite(ctx.db);
  const kalender = kalenderAm('doppelkopf,browort,skat', '2026-12-01');
  runtime.beiSieg = siegMerker(ctx.db, kalender);
  const basis = { db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30, umfang: { ...ALLES, kalender } };
  const staging = await buildApp({ ...basis, stage: 'staging' });
  const produktion = await buildApp(basis);
  try {
    const anna = await createVerifiedAccount(ctx, 'Anna');
    const token = await createSession(ctx.auth, anna.accountId);
    const kopf = { origin: APP_ORIGIN, authorization: `Bearer ${token}` };
    const probe = { ...kopf, 'x-kalender-probe': '3' };
    const zustaende = async (app: typeof staging, headers: Record<string, string>) =>
      (await app.inject({ method: 'GET', url: '/api/kalender', headers })).json().tueren.slice(0, 3).map((t: { zustand: string }) => t.zustand);

    assert.deepEqual(await zustaende(staging, kopf), ['heute', 'morgen', 'zu']);
    assert.deepEqual(await zustaende(staging, probe), ['offen', 'offen', 'heute']);
    assert.deepEqual(await zustaende(produktion, probe), ['heute', 'morgen', 'zu'], 'Produktion wertet die Kopfzeile nicht aus');
    // Unsinn in der Kopfzeile zaehlt nicht.
    assert.deepEqual(await zustaende(staging, { ...kopf, 'x-kalender-probe': '99' }), ['heute', 'morgen', 'zu']);

    // Die Freigabe folgt dem Probetag — auch die Spielliste.
    const spiele = async (headers: Record<string, string>) =>
      (await staging.inject({ method: 'GET', url: '/api/games', headers })).json().map((g: { id: string }) => g.id);
    assert.ok(!(await spiele(kopf)).includes('skat'));
    assert.ok((await spiele(probe)).includes('skat'));

    // Der Sieg kommt aus der Laufzeit, ohne Anfrage: Er zaehlt, weil der Abruf oben den Tag am Konto gemerkt hat.
    await zustaende(staging, probe);
    await runtime.beiSieg!(anna.accountId, 'skat');
    const abgeholt = await staging.inject({ method: 'POST', url: '/api/kalender/belohnung/skat', headers: probe });
    assert.equal(abgeholt.statusCode, 200, abgeholt.body);
    assert.equal(abgeholt.json().tueren[2].belohnung.zustand, 'abgeholt');

    // Zurueck aufs echte Datum: Der Abruf ohne Kopfzeile vergisst den Tag wieder.
    await zustaende(staging, kopf);
    const ben = await createVerifiedAccount(ctx, 'Ben');
    await runtime.beiSieg!(ben.accountId, 'skat');
    const benKopf = { origin: APP_ORIGIN, authorization: `Bearer ${await createSession(ctx.auth, ben.accountId)}`, 'x-kalender-probe': '3' };
    // Ben hatte beim Sieg keinen Probetag: Tuerchen 3 war fuer ihn zu, also nichts gewonnen.
    const benTuer = (await staging.inject({ method: 'GET', url: '/api/kalender', headers: benKopf })).json().tueren[2];
    assert.equal(benTuer.belohnung.zustand, 'offen');
  } finally {
    await staging.close();
    await produktion.close();
    await ctx.close();
  }
});

test('Kalender-Belohnung: jedes der 24 Tuerchen hat ein eigenes Stueck aus dem Katalog (Tom, 10.12.2026)', () => {
  // Die Reihenfolge auf staging vom 10.12.2026. Ein Tuerchen ohne Eintrag zeigte
  // keine Belohnung an — genau das war ab Tuerchen 8 der Fall.
  const spiele = [
    'doppelkopf', 'browort', 'skat', 'brochess', 'kartenmanufaktur', 'cambio', 'dreckbro', 'wizard',
    'easypoker', 'ice-clash', 'mememory', 'golf', 'tafelrunde', 'wuerfelglanz', 'schwimmen', 'eiland',
    'brosiedler', 'filler', 'kegeln', 'building', 'brobluff', 'maumau', 'bauernskat', 'partykiste',
  ];
  const stuecke = spiele.map((spiel) => KALENDER_BELOHNUNG[spiel]);
  assert.deepEqual(spiele.filter((_, i) => !stuecke[i]), [], 'Tuerchen ohne Belohnung');
  assert.equal(new Set(stuecke).size, spiele.length, 'ein Stueck doppelt vergeben');
  for (const stueck of stuecke) {
    const eintrag = KATALOG.find((k) => k.id === stueck);
    assert.ok(eintrag, `${stueck} steht nicht im Katalog`);
    // Ein Stueck zum Preis 0 gehoert schon allen — das waere keine Belohnung.
    assert.ok(eintrag.herkunft === 'geschenk' || eintrag.preis.coins > 0, `${stueck} gehoert allen`);
  }
});

test('Kalender-Belohnung: Ice Clash zaehlt nur, wenn die Arena den Sieg bestaetigt; Building und Brosiedler aus ihren Tabellen', async () => {
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  await seedInvite(ctx.db);
  const kalender = kalenderAm('ice-clash,building,brosiedler', '2026-12-03');
  const app = await buildApp({
    db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30,
    umfang: { ...ALLES, kalender },
    arenaSieg: (code, token) => code === 'RAUM1234' && token === 'siegersitz',
  });
  try {
    const anna = await createVerifiedAccount(ctx, 'Anna');
    const kopf = { origin: APP_ORIGIN, authorization: `Bearer ${await createSession(ctx.auth, anna.accountId)}` };
    const zustand = async () =>
      (await app.inject({ method: 'GET', url: '/api/kalender', headers: kopf })).json().tueren
        .slice(0, 3).map((t: { belohnung?: { zustand: string } }) => t.belohnung?.zustand);
    assert.deepEqual(await zustand(), ['offen', 'offen', 'offen']);

    // Ein fremder Schluessel ist kein Sieg — die Antwort bleibt 200, gemerkt wird nichts.
    const falsch = await app.inject({ method: 'POST', url: '/api/kalender/arena-sieg', headers: kopf, payload: { code: 'RAUM1234', token: 'verlierer' } });
    assert.deepEqual([falsch.statusCode, falsch.json().gemerkt], [200, false]);
    assert.deepEqual(await zustand(), ['offen', 'offen', 'offen']);
    const richtig = await app.inject({ method: 'POST', url: '/api/kalender/arena-sieg', headers: kopf, payload: { code: 'RAUM1234', token: 'siegersitz' } });
    assert.equal(richtig.json().gemerkt, true);
    assert.deepEqual(await zustand(), ['gewonnen', 'offen', 'offen']);

    // Building: eine verlorene Runde zaehlt nicht, eine gewonnene vor dem Tuerchen auch nicht.
    const ergebnis = { modus: 'rennen' as const, hoehe: 16, gebaut: 20, verloren: 0, leben: 3, platz: 1, gewonnen: true, aufgegeben: false, dauer: 60, spielerzahl: 1 };
    const runde = (partie: string, ende: string, gewonnen: boolean) => ({
      accountId: anna.accountId, partie, modus: 'rennen', start: new Date(ende), ende: new Date(ende), tag: ende.slice(0, 10),
      ergebnis: { ...ergebnis, gewonnen },
    });
    await ctx.db.insert(schema.buildingRunde).values([
      runde('verloren', '2026-12-02T12:00:00+01:00', false),
      runde('zu-frueh', '2026-12-01T12:00:00+01:00', true),
    ]);
    assert.deepEqual(await zustand(), ['gewonnen', 'offen', 'offen']);
    await ctx.db.insert(schema.buildingRunde).values(runde('sieg', '2026-12-02T12:00:00+01:00', true));
    assert.deepEqual(await zustand(), ['gewonnen', 'gewonnen', 'offen']);

    // Brosiedler: ein geloeschter Platz (kopf null) ist keine Siedlung.
    await ctx.db.insert(schema.siedlungStand).values({ accountId: anna.accountId, platz: 1, kopf: null, daten: null, gespeichert: 1, aktualisiert: new Date('2026-12-03T10:00:00+01:00') });
    assert.deepEqual(await zustand(), ['gewonnen', 'gewonnen', 'offen']);
    await ctx.db.insert(schema.siedlungStand).values({ accountId: anna.accountId, platz: 2, kopf: { name: 'Hafen' }, daten: 'x', gespeichert: 2, aktualisiert: new Date('2026-12-03T10:00:00+01:00') });
    assert.deepEqual(await zustand(), ['gewonnen', 'gewonnen', 'gewonnen']);

    const abgeholt = await app.inject({ method: 'POST', url: '/api/kalender/belohnung/ice-clash', headers: kopf });
    assert.equal(abgeholt.statusCode, 200, abgeholt.body);
    const besitz = await ctx.db.select().from(schema.accountCosmetic).where(eq(schema.accountCosmetic.accountId, anna.accountId));
    assert.ok(besitz.some((z) => z.itemId === 'schuhe-schlittschuhe'));
  } finally {
    await app.close();
    await ctx.close();
  }
});
