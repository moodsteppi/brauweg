/**
 * News-Fenster (src/news.ts, http/news-routen.ts, docs/TEAM-SCHNITTSTELLE.md).
 *
 * Die Zusagen: Team-Routen nur mit Schluessel (sonst 404); gezeigt wird nur,
 * was an ist, im Zeitraum liegt und zur Plattform passt; jede News sieht ein
 * Konto genau einmal; ein Knopf fuehrt nie an ein Ziel, das es hier nicht
 * gibt; das Bild ist wirklich ein Bild und laedt auch in der App.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { eq } from 'drizzle-orm';

import { anonymizeAccount, createSession } from '../src/auth/service.js';
import { APP_ORIGIN, APP_ORIGIN_ANDROID, buildApp } from '../src/http/app.js';
import { umfangKennungen } from '../src/games/registry.js';
import { MAX_NEWS_ZUGLEICH } from '../src/news.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { umfangAusUmgebung } from '../src/umfang.js';
import { createTestContext, schema } from './helpers.js';

const SCHLUESSEL = 'team-schluessel-mindestens-20';
const TEAM = { 'x-team-schluessel': SCHLUESSEL };
/** Ein Punkt als PNG: klein, aber ein echtes Bild. */
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TAG = 24 * 60 * 60 * 1000;

async function setup(umfangText?: string) {
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({
    db: ctx.db,
    runtime,
    auth: ctx.auth,
    cookieSecure: false,
    sessionTtlDays: 30,
    teamSchluessel: SCHLUESSEL,
    ...(umfangText ? { umfang: umfangAusUmgebung(umfangText, umfangKennungen()).umfang } : {}),
  });
  const gast = async (name: string) => {
    const [z] = await ctx.db.insert(schema.account).values({ displayName: name, gastSeit: new Date() }).returning();
    return { id: z!.id, kopf: { authorization: `Bearer ${await createSession(ctx.auth, z!.id)}` } };
  };
  const anlegen = async (mehr: Record<string, unknown> = {}) => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/team/news',
      headers: TEAM,
      payload: { titel: 'Neu: Kartrennen', text: 'Ab heute fahrt ihr um die Wette.', aktiv: true, ...mehr },
    });
    assert.equal(r.statusCode, 201, r.body);
    return r.json().news as { id: string };
  };
  const sehen = async (wer: { kopf: Record<string, string> }, origin?: string) => {
    const r = await app.inject({ url: '/api/news', headers: { ...wer.kopf, ...(origin ? { origin } : {}) } });
    assert.equal(r.statusCode, 200, r.body);
    return r.json().news as { id: string; de: { titel: string; text: string; knopf: string | null }; en: unknown; ziel: string | null; bild: string | null }[];
  };
  return {
    ctx,
    app,
    gast,
    anlegen,
    sehen,
    async close() {
      runtime.shutdown();
      await app.close();
      await ctx.close();
    },
  };
}

test('News: Team-Routen ohne Schluessel 404, Abruf ohne Konto 401', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  assert.equal((await s.app.inject({ url: '/api/team/news' })).statusCode, 404);
  assert.equal((await s.app.inject({ method: 'POST', url: '/api/team/news', payload: { titel: 'x', text: 'y' } })).statusCode, 404);
  assert.equal((await s.app.inject({ url: '/api/news' })).statusCode, 401);
});

test('News: Entwurf bleibt verborgen, eingeschaltet sieht sie jeder genau einmal', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const anna = await s.gast('Anna');
  const ben = await s.gast('Ben');

  const n = await s.anlegen({ aktiv: false });
  assert.deepEqual(await s.sehen(anna), [], 'ein Entwurf geht niemanden etwas an');

  const an = await s.app.inject({ method: 'POST', url: `/api/team/news/${n.id}/aktiv`, headers: TEAM, payload: { aktiv: true } });
  assert.equal(an.statusCode, 200, an.body);
  const [zeige] = await s.sehen(anna);
  assert.equal(zeige!.de.titel, 'Neu: Kartrennen');
  assert.equal(zeige!.en, null);

  for (let i = 0; i < 2; i++) {
    const r = await s.app.inject({ method: 'POST', url: `/api/news/${n.id}/gesehen`, headers: anna.kopf, payload: {} });
    assert.equal(r.statusCode, 200, r.body);
  }
  assert.deepEqual(await s.sehen(anna), []);
  assert.equal((await s.sehen(ben)).length, 1, 'was Anna gesehen hat, nimmt Ben nichts weg');
});

test('News: Zeitraum, Plattform und Hoechstzahl', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const anna = await s.gast('Anna');
  const in_ = (ms: number) => new Date(Date.now() + ms).toISOString();

  await s.anlegen({ titel: 'morgen', von: in_(TAG) });
  await s.anlegen({ titel: 'vorbei', von: in_(-2 * TAG), bis: in_(-TAG) });
  await s.anlegen({ titel: 'nur iOS', plattformen: ['ios'] });
  await s.anlegen({ titel: 'nur Web', plattformen: ['web'], von: in_(-TAG), bis: in_(TAG) });
  await s.anlegen({ titel: 'nur Android', plattformen: ['android'] });

  const titel = async (origin?: string) => (await s.sehen(anna, origin)).map((n) => n.de.titel);
  assert.deepEqual(await titel(), ['nur Web']);
  assert.deepEqual(await titel(APP_ORIGIN), ['nur iOS']);
  assert.deepEqual(await titel(APP_ORIGIN_ANDROID), ['nur Android']);

  for (let i = 0; i < MAX_NEWS_ZUGLEICH + 2; i++) await s.anlegen({ titel: `Nr. ${i}` });
  const viele = await titel();
  assert.equal(viele.length, MAX_NEWS_ZUGLEICH);
  assert.equal(viele[0], `Nr. ${MAX_NEWS_ZUGLEICH + 1}`, 'die neueste zuerst');
});

test('News: Knopf fuehrt nur an Ziele, die es gibt', async (t) => {
  // In dieser Produktion gibt es Skat, aber weder Golf noch die Manufaktur.
  const s = await setup('skat');
  t.after(() => s.close());
  const anna = await s.gast('Anna');

  await s.anlegen({ titel: 'golf', knopf: 'Spielen', ziel: 'spiel:golf' });
  await s.anlegen({ titel: 'skat', knopf: 'Spielen', ziel: 'spiel:skat' });
  await s.anlegen({ titel: 'web', knopf: 'Lesen', ziel: 'https://www.brauweg-spielen.de/neu' });
  const ziele = Object.fromEntries((await s.sehen(anna)).map((n) => [n.de.titel, n.ziel]));
  assert.deepEqual(ziele, { golf: null, skat: 'spiel:skat', web: 'https://www.brauweg-spielen.de/neu' });

  for (const ziel of ['http://unsicher.de', 'javascript:alert(1)', 'spiel:gibtesnicht', 'reiter:keller', 'https://']) {
    const r = await s.app.inject({ method: 'POST', url: '/api/team/news', headers: TEAM, payload: { titel: 'a', text: 'b', knopf: 'c', ziel } });
    assert.equal(r.statusCode, 400, ziel);
    assert.equal(r.json().code, 'newsZiel', ziel);
  }
});

test('News: Bild wird geprueft, ausgeliefert und laesst sich behalten oder entfernen', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const anna = await s.gast('Anna');

  const falsch = await s.app.inject({
    method: 'POST',
    url: '/api/team/news',
    headers: TEAM,
    payload: { titel: 'a', text: 'b', bild: `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}` },
  });
  assert.equal(falsch.statusCode, 400);
  assert.equal(falsch.json().code, 'newsBild');

  const n = await s.anlegen({ bild: PNG });
  const adresse = (await s.sehen(anna))[0]!.bild!;
  assert.match(adresse, new RegExp(`^/api/news/${n.id}/bild\\?v=`));
  const bild = await s.app.inject({ url: adresse });
  assert.equal(bild.statusCode, 200);
  assert.equal(bild.headers['content-type'], 'image/png');
  // Ohne diese Kopfzeile verwirft WebKit das Bild in der App stumm.
  assert.equal(bild.headers['cross-origin-resource-policy'], 'cross-origin');

  const aendern = (payload: Record<string, unknown>) =>
    s.app.inject({ method: 'POST', url: `/api/team/news/${n.id}`, headers: TEAM, payload: { titel: 'neu', text: 'b', aktiv: true, ...payload } });
  assert.equal((await aendern({})).json().news.hatBild, true, 'ohne Angabe bleibt das Bild');
  assert.equal((await aendern({ bild: null })).json().news.hatBild, false);
  assert.equal((await s.sehen(anna))[0]!.bild, null);
  assert.equal((await s.sehen(anna))[0]!.de.titel, 'neu');
  assert.equal((await s.app.inject({ url: adresse })).statusCode, 404);
});

test('News: Entwuerfe verraten auch ihr Bild nicht', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const n = await s.anlegen({ bild: PNG, aktiv: false });
  assert.equal((await s.app.inject({ url: `/api/news/${n.id}/bild` })).statusCode, 404);
  // Das brotool braucht es trotzdem, fuer die Vorschau beim Bearbeiten.
  const vomTeam = await s.app.inject({ url: `/api/team/news/${n.id}/bild`, headers: TEAM });
  assert.equal(vomTeam.json().bild, PNG);
});

test('News: Liste mit Zaehlern ohne Team-Konten, Loeschen, Kontoloeschung', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const n = await s.anlegen({ titelEn: 'New: kart racing', textEn: 'Race each other.' });
  const [anna, ben, tom] = [await s.gast('Anna'), await s.gast('Ben'), await s.gast('Tom')];
  await s.ctx.db.update(schema.account).set({ team: true }).where(eq(schema.account.id, tom.id));
  assert.deepEqual((await s.sehen(anna))[0]!.en, { titel: 'New: kart racing', text: 'Race each other.', knopf: null });

  for (const [wer, geklickt] of [[anna, true], [ben, false], [tom, true]] as const) {
    await s.app.inject({ method: 'POST', url: `/api/news/${n.id}/gesehen`, headers: wer.kopf, payload: { geklickt } });
  }
  const liste = (await s.app.inject({ url: '/api/team/news', headers: TEAM })).json();
  assert.equal(liste.news[0].gesehen, 2);
  assert.equal(liste.news[0].geklickt, 1);
  assert.ok(liste.spiele.includes('skat'));

  await anonymizeAccount(s.ctx.db, anna.id);
  assert.equal((await s.ctx.db.select().from(schema.newsGesehen).where(eq(schema.newsGesehen.accountId, anna.id))).length, 0);

  const weg = await s.app.inject({ method: 'POST', url: `/api/team/news/${n.id}/loeschen`, headers: TEAM });
  assert.equal(weg.statusCode, 200, weg.body);
  assert.equal((await s.ctx.db.select().from(schema.newsGesehen)).length, 0);
  // Der Spieler, der sie gerade offen hat, schliesst sie danach: kein Fehler.
  assert.equal((await s.app.inject({ method: 'POST', url: `/api/news/${n.id}/gesehen`, headers: ben.kopf, payload: {} })).statusCode, 200);
});

test('News: Unsinn wird abgelehnt', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const jetzt = new Date().toISOString();
  const frueher = new Date(Date.now() - TAG).toISOString();
  for (const payload of [
    { titel: '  ', text: 'b' },
    { titel: 'a', text: '' },
    { titel: 'a'.repeat(81), text: 'b' },
    { titel: 'a', text: 'b', plattformen: [] },
    { titel: 'a', text: 'b', von: jetzt, bis: frueher },
  ]) {
    const r = await s.app.inject({ method: 'POST', url: '/api/team/news', headers: TEAM, payload });
    assert.equal(r.statusCode, 400, JSON.stringify(payload));
  }
  // 400 statt 404: 404 hiesse im bro-server „Schluessel falsch".
  const fremd = await s.app.inject({ method: 'POST', url: '/api/team/news/00000000-0000-4000-8000-000000000000/loeschen', headers: TEAM });
  assert.equal(fremd.statusCode, 400);
  assert.equal(fremd.json().code, 'newsUnbekannt');
});
