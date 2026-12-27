/**
 * Trichter und Wege (11.12.2026, docs/TRACKING.md).
 *
 * Stufe 1 (statistik-routen.ts, app.ts `huerdeZaehlen`): zaehlt fuer alle,
 * ohne Kennung. Festgehalten wird, dass nur Konstanten in die Spalten kommen
 * — Herkunft als Topf, Klicks und Zeit als Stufe, Huerden als Fehlercode.
 *
 * Stufe 2 (analyse.ts, analyse-routen.ts): speichert Einzelwege nur, wenn das
 * Geraet sie schickt (der Client tut das erst nach „Zulassen“), loescht sie
 * beim Widerruf und zeigt sie nur der Aufsicht.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { createSession } from '../src/auth/service.js';
import { SESSION_COOKIE, buildApp } from '../src/http/app.js';
import { klickStufe, zeitStufe } from '../src/http/statistik-routen.js';
import { analyseAufraeumen, sitzungVerdichten } from '../src/analyse.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { pufferStand, statistikSchreiben } from '../src/statistik.js';
import { teamKontenVergessen } from '../src/teamkonten.js';
import type { Db } from '../src/db/types.js';
import { createTestContext, createVerifiedAccount, schema as s, seedInvite } from './helpers.js';

const schlucker = {
  insert: () => ({ values: () => ({ onConflictDoUpdate: async () => undefined }) }),
} as unknown as Db;

async function frisch() {
  await statistikSchreiben(schlucker);
  assert.equal(pufferStand().length, 0);
}

async function stand(db: Db) {
  await statistikSchreiben(db);
  const zeilen = await db.select().from(s.statsTag);
  return zeilen.map((z) => `${z.metrik}|${z.spiel}|${z.modus}|${z.ergebnis}=${z.wert}`).sort();
}

async function aufbau(t: { after(fn: () => unknown): void }) {
  teamKontenVergessen();
  const ctx = await createTestContext();
  t.after(() => ctx.close());
  await seedInvite(ctx.db);
  const app = await buildApp({
    db: ctx.db,
    runtime: new PartyRuntime(ctx.db),
    auth: ctx.auth,
    cookieSecure: false,
    sessionTtlDays: 30,
  });
  t.after(() => app.close());
  return { ctx, app };
}

test('die Gesundheitsprobe sagt der App, dass es die Nutzungsanalyse gibt', async (t) => {
  // Erst darauf zeigt die App das Banner (client/src/analyse.ts).
  const { app } = await aufbau(t);
  const antwort = await app.inject({ method: 'GET', url: '/api/health' });
  assert.deepEqual(antwort.json(), { ok: true, analyse: true });
});

test('Stufen: Klicks und Zeit nur als feste Stufe', () => {
  assert.equal(klickStufe(0), '1-2');
  assert.equal(klickStufe(2), '1-2');
  assert.equal(klickStufe(3), '3-5');
  assert.equal(klickStufe(10), '6-10');
  assert.equal(klickStufe(20), '11-20');
  assert.equal(klickStufe(21), '21+');
  assert.equal(zeitStufe(4), '0-10s');
  assert.equal(zeitStufe(45), '31-60s');
  assert.equal(zeitStufe(120), '1-3min');
  assert.equal(zeitStufe(99_999), '10min+');
});

test('Stufe 1: Herkunft, Schritt und Weg zaehlen nur Bekanntes', async (t) => {
  const { ctx, app } = await aufbau(t);
  await frisch();
  const senden = async (payload: unknown) => {
    const antwort = await app.inject({ method: 'POST', url: '/api/statistik/ereignis', payload: payload as object });
    assert.deepEqual(antwort.json(), { ok: true });
  };

  await senden({ art: 'besuch', plattform: 'web', quelle: 'google' });
  await senden({ art: 'besuch', plattform: 'android' }); // alter Client ohne Quelle
  await senden({ art: 'besuch', plattform: 'web', quelle: 'https://example.org/?q=geheim' });
  await senden({ art: 'schritt', schritt: 'anmeldung_gezeigt' });
  await senden({ art: 'schritt', schritt: 'registriert' });
  await senden({ art: 'schritt', schritt: 'erfunden' });
  await senden({ art: 'weg', spiel: 'wizard', klicks: 4, sekunden: 25 });
  await senden({ art: 'weg', spiel: 'gibts-nicht', klicks: 4, sekunden: 25 });
  await senden({ art: 'installation', plattform: 'ios' });
  await senden({ art: 'installation', plattform: 'web' }); // Webseite installiert nichts

  assert.deepEqual(await stand(ctx.db), [
    'app_installiert||ios|=1',
    'besuch||android|=1',
    'besuch||web|google=1',
    'trichter||anmeldung_gezeigt|=1',
    'trichter||registriert|=1',
    'weg_bis_spiel|wizard|3-5|11-30s=1',
  ]);
});

test('Stufe 1: abgelehnte Anmeldung zaehlt Vorgang und Code, ohne Adresse', async (t) => {
  const { ctx, app } = await aufbau(t);
  await createVerifiedAccount(ctx, 'Anna');
  await frisch();

  const falsch = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'anna@example.org', password: 'falsch-falsch-falsch' },
  });
  assert.equal(falsch.statusCode, 401);
  const kaputt = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { token: 'abc' } });
  assert.equal(kaputt.statusCode, 400);
  // Ausserhalb der Anmeldung zaehlt ein Fehler nicht als Huerde.
  await app.inject({ method: 'GET', url: '/api/me' });

  const zeilen = await stand(ctx.db);
  assert.equal(zeilen.length, 2, zeilen.join(', '));
  assert.ok(zeilen.some((z) => z.startsWith('anmelde_huerde||login|')));
  assert.ok(zeilen.includes('anmelde_huerde||bestaetigen|tokenInvalid=1'));
  assert.ok(!zeilen.some((z) => z.includes('@')), 'keine Adresse in der Statistik');
});

test('Stufe 2: Sendung speichern, Widerruf loescht alles zur Kennung', async (t) => {
  const { ctx, app } = await aufbau(t);
  const geraet = randomUUID();
  const sitzung = randomUUID();
  const jetzt = Date.now();

  const sendung = {
    geraet,
    sitzung,
    plattform: 'web',
    quelle: 'instagram',
    ereignisse: [
      { t: jetzt, art: 'ansicht', name: 'anmeldung' },
      { t: jetzt + 1000, art: 'klick', name: 'Als Gast spielen' },
      { t: jetzt + 2000, art: 'schritt', name: 'hub_erreicht' },
      { t: jetzt + 3000, art: 'klick', name: 'Doppelkopf' },
      { t: jetzt + 4000, art: 'spiel', name: 'doppelkopf' },
    ],
  };
  const ok = await app.inject({ method: 'POST', url: '/api/analyse/ereignisse', payload: sendung });
  assert.deepEqual(ok.json(), { ok: true });

  // Zu lange Namen sind kein Knopf, sondern Text — die ganze Sendung faellt weg.
  await app.inject({
    method: 'POST',
    url: '/api/analyse/ereignisse',
    payload: { ...sendung, ereignisse: [{ t: jetzt, art: 'klick', name: 'x'.repeat(61) }] },
  });
  // Unbekannte Art ebenso.
  await app.inject({
    method: 'POST',
    url: '/api/analyse/ereignisse',
    payload: { ...sendung, ereignisse: [{ t: jetzt, art: 'tastatur', name: 'a' }] },
  });

  const zeilen = await ctx.db.select().from(s.analyseEreignis);
  assert.equal(zeilen.length, 5);
  assert.ok(zeilen.every((z) => z.accountId === null && z.quelle === 'instagram'));

  await app.inject({ method: 'POST', url: '/api/analyse/widerruf', payload: { geraet } });
  assert.equal((await ctx.db.select().from(s.analyseEreignis)).length, 0);
});

test('Stufe 2: Auswertung nur fuer die Aufsicht, mit Klicks bis zum Spiel', async (t) => {
  const { ctx, app } = await aufbau(t);
  const anna = await createVerifiedAccount(ctx, 'Anna');
  const token = await createSession(ctx.auth, anna.accountId);

  const jetzt = Date.now();
  await app.inject({
    method: 'POST',
    url: '/api/analyse/ereignisse',
    payload: {
      geraet: randomUUID(),
      sitzung: randomUUID(),
      plattform: 'ios',
      ereignisse: [
        { t: jetzt, art: 'klick', name: 'A' },
        { t: jetzt + 1000, art: 'klick', name: 'B' },
        { t: jetzt + 9000, art: 'spiel', name: 'skat' },
      ],
    },
  });

  const verboten = await app.inject({ method: 'GET', url: '/api/analyse/uebersicht', cookies: { [SESSION_COOKIE]: token } });
  assert.equal(verboten.statusCode, 403);

  await ctx.db.update(s.account).set({ isStaff: true });
  const erlaubt = await app.inject({ method: 'GET', url: '/api/analyse/uebersicht?tage=7', cookies: { [SESSION_COOKIE]: token } });
  assert.equal(erlaubt.statusCode, 200);
  const { stufe1, stufe2 } = erlaubt.json();
  assert.ok(stufe1.werte, 'Stufe-1-Summen dabei');
  assert.equal(stufe2.sitzungen, 1);
  assert.equal(stufe2.klicksBisSpielMedian, 2);
  assert.equal(stufe2.sekundenBisSpielMedian, 9);

  const sitzung = stufe2.letzte[0].sitzung;
  const einzeln = await app.inject({ method: 'GET', url: `/api/analyse/sitzung/${sitzung}`, cookies: { [SESSION_COOKIE]: token } });
  assert.equal(einzeln.json().ereignisse.length, 3);
});

test('Stufe 2: Aufraeumen loescht nach 90 Tagen', async (t) => {
  const { ctx } = await aufbau(t);
  const alt = new Date(Date.now() - 91 * 86_400_000);
  const neu = new Date();
  for (const zeit of [alt, neu]) {
    await ctx.db.insert(s.analyseEreignis).values({
      geraet: randomUUID(),
      sitzung: randomUUID(),
      zeit,
      art: 'ansicht',
      name: 'hub',
      plattform: 'web',
    });
  }
  await analyseAufraeumen(ctx.db);
  const rest = await ctx.db.select().from(s.analyseEreignis);
  assert.equal(rest.length, 1);
  assert.equal(rest[0]!.zeit.getTime(), neu.getTime());
});

test('Verdichten: Schritte in Reihenfolge, ohne Spiel kein Wert', () => {
  const basis = { plattform: 'web', quelle: null, geraet: 'g', sitzung: 's', accountId: null };
  const t0 = new Date('2026-12-11T10:00:00Z');
  const z = sitzungVerdichten([
    { ...basis, zeit: t0, art: 'schritt', name: 'anmeldung_gezeigt' },
    { ...basis, zeit: new Date(t0.getTime() + 500), art: 'klick', name: 'Registrieren' },
    { ...basis, zeit: new Date(t0.getTime() + 900), art: 'schritt', name: 'registriert' },
    { ...basis, zeit: new Date(t0.getTime() + 950), art: 'schritt', name: 'anmeldung_gezeigt' },
  ]);
  assert.deepEqual(z?.schritte, ['anmeldung_gezeigt', 'registriert']);
  assert.equal(z?.klicksBisSpiel, null);
  assert.equal(z?.klicks, 1);
  assert.equal(sitzungVerdichten([]), null);
});
