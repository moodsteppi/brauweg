/**
 * Ausbau der Tagesstatistik (05.12.2026): Besuch, geoeffnetes Spiel und
 * Kalendertuer vom Client (http/statistik-routen.ts) und Team-Konten, die
 * nirgends mitzaehlen (src/teamkonten.ts).
 *
 * Festgehalten, weil jede dieser Zusagen lautlos bricht:
 *
 *   1. Der Client kann nur Konstanten in die Spalten bringen: unbekannte
 *      Spiele, Plattformen und Tage zaehlen nichts — und die Antwort verraet
 *      das nicht.
 *   2. Ein Team-Konto zaehlt weder als aktives Konto noch beim Besuch noch
 *      an einem Tisch, an dem nur Team sitzt.
 *   3. Das Merkmal setzt nur, wer den Team-Schluessel hat.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSession, sessionFromToken } from '../src/auth/service.js';
import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { partieBeginnZaehlen, pufferStand, statistikSchreiben } from '../src/statistik.js';
import { istTeam, nurTeam, teamKontenLaden, teamKontenVergessen } from '../src/teamkonten.js';
import type { Db } from '../src/db/types.js';
import { createTestContext, createVerifiedAccount, schema as s, seedInvite } from './helpers.js';

const TEAM = 'team-schluessel-lang-genug-1234';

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
    teamSchluessel: TEAM,
  });
  t.after(() => app.close());
  return { ctx, app };
}

test('Ereignisse: nur Bekanntes zaehlt, die Antwort ist immer ok', async (t) => {
  const { ctx, app } = await aufbau(t);
  await frisch();

  const senden = async (payload: unknown) => {
    const antwort = await app.inject({ method: 'POST', url: '/api/statistik/ereignis', payload: payload as object });
    assert.equal(antwort.statusCode, 200);
    assert.deepEqual(antwort.json(), { ok: true });
  };

  await senden({ art: 'besuch', plattform: 'web' });
  await senden({ art: 'besuch', plattform: 'web' });
  await senden({ art: 'besuch', plattform: 'android' });
  await senden({ art: 'besuch', plattform: 'windows' });
  await senden({ art: 'spiel', spiel: 'wizard' });
  await senden({ art: 'spiel', spiel: 'brosiedler' });
  await senden({ art: 'spiel', spiel: 'pk-busfahrer' });
  await senden({ art: 'spiel', spiel: 'gibts-nicht' });
  await senden({ art: 'spiel', spiel: 'Mit Leerzeichen <b>' });
  await senden({ art: 'kalender', tag: 5 });
  await senden({ art: 'kalender', tag: 25 });
  await senden({ art: 'unsinn' });
  await senden('kein objekt');

  assert.deepEqual(await stand(ctx.db), [
    'besuch||android|=1',
    'besuch||web|=2',
    'kalender_tuer|||5=1',
    'spiel_geoeffnet|brosiedler||=1',
    'spiel_geoeffnet|partykiste||=1',
    'spiel_geoeffnet|wizard||=1',
  ]);
});

test('Team-Konto: kein aktives Konto, kein Besuch, kein Tisch nur mit Team', async (t) => {
  const { ctx, app } = await aufbau(t);
  const robin = await createVerifiedAccount(ctx, 'Robin');
  const gast = await createVerifiedAccount(ctx, 'Fremd');
  const token = await createSession(ctx.auth, robin.accountId);

  // Ohne Schluessel gibt es die Route nicht.
  const ohne = await app.inject({ method: 'POST', url: '/api/team/teamkonten', payload: { name: 'Robin', team: true } });
  assert.equal(ohne.statusCode, 404);

  const setzen = await app.inject({
    method: 'POST',
    url: '/api/team/teamkonten',
    headers: { 'x-team-schluessel': TEAM },
    payload: { name: 'robin', team: true },
  });
  assert.equal(setzen.statusCode, 200);
  assert.equal(setzen.json().konto.name, 'Robin');
  assert.ok(istTeam(robin.accountId), 'greift sofort, ohne Neuladen');

  const unbekannt = await app.inject({
    method: 'POST',
    url: '/api/team/teamkonten',
    headers: { 'x-team-schluessel': TEAM },
    payload: { name: 'Niemand', team: true },
  });
  assert.equal(unbekannt.statusCode, 400);

  const liste = await app.inject({ method: 'GET', url: '/api/team/teamkonten', headers: { 'x-team-schluessel': TEAM } });
  assert.deepEqual(
    liste.json().konten.map((k: { name: string }) => k.name),
    ['Robin'],
  );

  await frisch();
  // Angemeldet als Team: Anfrage zaehlt weder aktiv noch als Besuch.
  await sessionFromToken(ctx.db, token);
  await app.inject({
    method: 'POST',
    url: '/api/statistik/ereignis',
    headers: { authorization: `Bearer ${token}` },
    payload: { art: 'besuch', plattform: 'ios' },
  });
  // Ein Tisch nur mit Robin zaehlt nicht, einer mit einem Fremden schon — mit einem Menschen.
  partieBeginnZaehlen({ spiel: 'wizard', tischart: 'mit_bots', konten: [robin.accountId], botStufe: null, config: {}, vorgabe: {} });
  partieBeginnZaehlen({
    spiel: 'wizard',
    tischart: 'privat',
    konten: [robin.accountId, gast.accountId],
    botStufe: null,
    config: {},
    vorgabe: {},
  });
  assert.deepEqual(await stand(ctx.db), [
    'online_runde_gestartet|wizard|privat|=1',
    'online_spieler|wizard|privat|=1',
  ]);

  // Nach einem Neustart kommt der Satz aus der Datenbank.
  teamKontenVergessen();
  assert.equal(istTeam(robin.accountId), false);
  await teamKontenLaden(ctx.db);
  assert.ok(istTeam(robin.accountId));
  assert.equal(nurTeam([]), false, 'ein Tisch ohne Menschen ist kein Team-Tisch');

  // Und wieder herausnehmen.
  await app.inject({
    method: 'POST',
    url: '/api/team/teamkonten',
    headers: { 'x-team-schluessel': TEAM },
    payload: { name: 'Robin', team: false },
  });
  assert.equal(istTeam(robin.accountId), false);
});
