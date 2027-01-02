/**
 * Die App ist jugendfrei, die Webseite ab 18 (Tom, 27.12.2026).
 *
 * In der App zählt die Partykiste Strafpunkte statt Schlücke und nimmt nur
 * harmlose Texte, Poker gibt es dort nicht. Geprüft wird jeder Weg an einen
 * Tisch: selbst aufmachen, beitreten, Mitspielersuche und Gruppe — und dass
 * auf der Webseite alles bleibt, wie es ist.
 *
 * Bis zum 27.12.2026 stand hier der „Rückweg“ über zwei Railway-Variablen,
 * Vorgabe aus. Die Altersfreigabe im Store hängt daran, deshalb gilt es fest.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { GameId } from '@brauweg/game-api';

import { PROTOKOLL } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { APP_ORIGIN, buildApp } from '../src/http/app.js';
import { appRegeln, freigabeAuf, taugtFuerApp } from '../src/games/registry.js';
import { tableRules } from '../src/tables/service.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { ECHTZEITSPIELE, umfangAusUmgebung, type Umfang } from '../src/umfang.js';
import * as schema from '../src/db/schema.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

const PARTY = 'partykiste' as GameId;
const POKER = 'easypoker' as GameId;

test('Strafpunkte statt Schlücke, nur harmlose Texte, der Rest bleibt', () => {
  const r = appRegeln(PARTY, { trinkmodus: true, inhaltsHaerte: 3, schluckFaktor: 2 });
  assert.deepEqual(r, { trinkmodus: false, inhaltsHaerte: 1, schluckFaktor: 2 });

  // Ohne Regelsatz gilt die Vorgabe des Moduls — die mit Trinkmodus.
  const vorgabe = appRegeln(PARTY, undefined) as Record<string, unknown>;
  assert.equal(vorgabe.trinkmodus, false);
  assert.equal(vorgabe.inhaltsHaerte, 1);

  // Die Eskalation endet immer bei „derb“, egal welche Stufe eingestellt ist.
  assert.deepEqual(
    appRegeln(PARTY, { trinkmodus: false, inhaltsHaerte: 1, modus: 'eskalation', variante: 'eskalation' }),
    { trinkmodus: false, inhaltsHaerte: 1, modus: 'turnier', variante: 'turnier' },
  );

  // Andere Spiele haben nichts zu zähmen.
  const doko = { irgendwas: 1 };
  assert.equal(appRegeln('doppelkopf' as GameId, doko), doko);

  assert.ok(!taugtFuerApp(PARTY, { trinkmodus: true, inhaltsHaerte: 1 }));
  assert.ok(!taugtFuerApp(PARTY, { trinkmodus: false, inhaltsHaerte: 2 }));
  assert.ok(taugtFuerApp(PARTY, { trinkmodus: false, inhaltsHaerte: 1 }));
});

test('Poker: auf der Webseite spielbar, in keiner App — auch nicht hinter einem offenen Türchen', () => {
  const umfang = {
    alles: true,
    frei: new Set<string>(),
    kalender: { tueren: [{ tag: 9, spiel: 'easypoker' }], auchWeb: true, heute: () => '2027-01-02' },
  } as unknown as Parameters<typeof freigabeAuf>[2];
  assert.equal(freigabeAuf(POKER, 'web'), 'spielbar');
  assert.equal(freigabeAuf(POKER, 'web', umfang), 'spielbar');
  for (const plattform of ['app', 'android'] as const) {
    assert.equal(freigabeAuf(POKER, plattform), 'aus');
    assert.equal(freigabeAuf(POKER, plattform, umfang), 'aus');
  }
});

async function setup(umfang?: Umfang) {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({
    db: ctx.db,
    runtime,
    auth: ctx.auth,
    cookieSecure: false,
    ...(umfang ? { umfang } : {}),
    sessionTtlDays: 30,
  });
  const anna = await createVerifiedAccount(ctx, 'Anna');
  const ben = await createVerifiedAccount(ctx, 'Ben');
  const kopf = async (accountId: string, ausApp: boolean) => ({
    authorization: `Bearer ${await createSession(ctx.auth, accountId)}`,
    ...(ausApp ? { origin: APP_ORIGIN } : {}),
  });
  return {
    ctx,
    app,
    anna: (ausApp: boolean) => kopf(anna.accountId, ausApp),
    ben: (ausApp: boolean) => kopf(ben.accountId, ausApp),
    async close() {
      runtime.shutdown();
      await app.close();
      await ctx.close();
    },
  };
}

async function partyTisch(
  s: Awaited<ReturnType<typeof setup>>,
  ausApp: boolean,
  wer: 'anna' | 'ben' = 'anna',
) {
  const res = await s.app.inject({
    method: 'POST',
    url: '/api/tables',
    headers: await s[wer](ausApp),
    payload: { gameId: 'partykiste', seats: 4, rounds: 3 },
  });
  assert.equal(res.statusCode, 201, res.body);
  return res.json() as { id: string; joinCode: string };
}

test('ein Tisch aus der App zaehlt Strafpunkte, einer von der Webseite nicht', async (t) => {
  const s = await setup();
  t.after(() => s.close());

  const ausApp = await partyTisch(s, true);
  const ausWeb = await partyTisch(s, false, 'ben');
  assert.equal((await tableRules(s.ctx.db, ausApp.id)).trinkmodus, false);
  assert.equal((await tableRules(s.ctx.db, ausWeb.id)).trinkmodus, true);
});

test('an den Trinktisch der Webseite kommt aus der App niemand', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const tisch = await partyTisch(s, false);

  const ausApp = await s.app.inject({
    method: 'POST',
    url: `/api/tables/code/${tisch.joinCode}/join`,
    headers: await s.ben(true),
  });
  assert.equal(ausApp.statusCode, 409);
  assert.equal(ausApp.json().code, 'tischNichtInDerApp');

  const ausWeb = await s.app.inject({
    method: 'POST',
    url: `/api/tables/${tisch.id}/join`,
    headers: await s.ben(false),
  });
  assert.equal(ausWeb.statusCode, 200);
});

test('Gruppe: führt die Webseite und sitzt einer in der App, startet die jugendfreie Fassung', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const ruf = async (wer: 'anna' | 'ben', ausApp: boolean, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
    const res = await s.app.inject({ method, url, headers: await s[wer](ausApp), ...(payload ? { payload } : {}) });
    assert.equal(res.statusCode, 200, `${url}: ${res.body}`);
    return res.json();
  };
  const { code } = await ruf('anna', false, 'POST', '/api/gruppe/code');
  await ruf('ben', true, 'POST', `/api/gruppe/beitreten/${code}`);
  // Erst wählen, dann zusagen: Ein Spielwechsel hebt jede Zusage auf.
  await ruf('anna', false, 'PUT', '/api/gruppe/modus', { spiel: 'partykiste', auffuellen: 'bots' });
  await ruf('ben', true, 'POST', '/api/gruppe/bereit', { bereit: true });
  await ruf('anna', false, 'POST', '/api/gruppe/start', { spiel: 'partykiste', auffuellen: 'bots' });
  const stand = await ruf('anna', false, 'GET', '/api/gruppe');
  const regeln = await tableRules(s.ctx.db, stand.gruppe.tisch.id);
  assert.equal(regeln.trinkmodus, false);
  assert.equal(regeln.inhaltsHaerte, 1);

  // Poker geht in dieser Gruppe gar nicht, statt Ben an einen Tisch zu schicken, der ihn abweist.
  await ruf('ben', true, 'POST', '/api/gruppe/bereit', { bereit: true });
  const poker = await s.app.inject({
    method: 'POST', url: '/api/gruppe/start', headers: await s.anna(false), payload: { spiel: 'easypoker', auffuellen: 'bots' },
  });
  assert.equal(poker.statusCode, 404, poker.body);
});

test('/api/me nennt der App, was es dort nicht gibt', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const me = async (ausApp: boolean) =>
    (await s.app.inject({ method: 'GET', url: '/api/me', headers: await s.anna(ausApp) })).json() as { nichtHier: string[] };
  assert.ok((await me(true)).nichtHier.includes('easypoker'));
  assert.ok(!(await me(false)).nichtHier.includes('easypoker'));
  assert.ok(!(await me(true)).nichtHier.includes('partykiste'));
});

test('Schuhkarton: in der Produktion nur auf der Webseite, auf staging auch in der App', async (t) => {
  assert.ok(ECHTZEITSPIELE.includes('schuhkarton'));
  const nichtHier = async (umfang: Umfang | undefined, ausApp: boolean, origin?: string): Promise<string[]> => {
    const s = await setup(umfang);
    t.after(() => s.close());
    const kopf = { ...(await s.anna(ausApp)), ...(origin ? { origin } : {}) };
    return ((await s.app.inject({ method: 'GET', url: '/api/me', headers: kopf })).json() as { nichtHier: string[] }).nichtHier;
  };
  const { umfang } = umfangAusUmgebung('doppelkopf,schuhkarton', ['doppelkopf']);
  assert.ok((await nichtHier(umfang, true)).includes('schuhkarton'));
  assert.ok((await nichtHier(umfang, true, 'https://appassets.androidplatform.net')).includes('schuhkarton'));
  assert.ok(!(await nichtHier(umfang, false)).includes('schuhkarton'));
  assert.ok(!(await nichtHier(undefined, true)).includes('schuhkarton'));
});

test('Schuhkarton: /api/me nennt die Fassung, die der Server hereinlässt', async (t) => {
  const { umfang } = umfangAusUmgebung('doppelkopf,schuhkarton', ['doppelkopf']);
  const s = await setup(umfang);
  t.after(() => s.close());
  for (const ausApp of [true, false]) {
    const me = (await s.app.inject({ method: 'GET', url: '/api/me', headers: await s.anna(ausApp) })).json() as { schuhkartonFassung?: number };
    assert.equal(me.schuhkartonFassung, PROTOKOLL);
  }
});

test('Kart-Teile: in der App weder im Regal noch zu kaufen, auf der Webseite wie bisher', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const web = await s.anna(false);
  const teile = async (headers: Record<string, string>) =>
    ((await s.app.inject({ method: 'GET', url: '/api/shop', headers })).json() as { tischware: { id: string; art: string }[] })
      .tischware.filter((w) => w.art === 'kartteil')
      .map((w) => w.id);
  const kaufen = (headers: Record<string, string>) =>
    s.app.inject({ method: 'POST', url: '/api/shop/kartteil-goldfelge/buy', headers });
  const muenzen = async () =>
    ((await s.app.inject({ method: 'GET', url: '/api/me', headers: web })).json() as { coins: number }).coins;

  await s.ctx.db.update(schema.account).set({ coins: 500 });
  for (const origin of [APP_ORIGIN, 'https://appassets.androidplatform.net']) {
    const kopf = { ...(await s.anna(true)), origin };
    assert.deepEqual(await teile(kopf), [], origin);
    const antwort = await kaufen(kopf);
    assert.equal(antwort.statusCode, 404, antwort.body);
  }
  assert.equal(await muenzen(), 500);

  assert.ok((await teile(web)).includes('kartteil-goldfelge'));
  const gekauft = await kaufen(web);
  assert.equal(gekauft.statusCode, 200, gekauft.body);
  assert.equal(await muenzen(), 50);
});

test('BroJetons: in der App weder im Regal noch zu kaufen, auf der Webseite wie bisher', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const APPS = [APP_ORIGIN, 'https://appassets.androidplatform.net'];
  const web = await s.anna(false);
  const stand = async () => {
    const me = await s.app.inject({ method: 'GET', url: '/api/me', headers: web });
    const { coins, broJetons } = me.json() as { coins: number; broJetons: number };
    return { coins, broJetons };
  };
  const kaufen = (headers: Record<string, string>) =>
    s.app.inject({ method: 'POST', url: '/api/shop/pakete/brojetons-klein/buy', headers });
  const regal = async (headers: Record<string, string>) =>
    ((await s.app.inject({ method: 'GET', url: '/api/shop', headers })).json() as { jetonpakete: unknown[] }).jetonpakete.length;

  // Genug Münzen auf dem Konto, sonst scheiterte der Kauf schon am Preis.
  await s.ctx.db.update(schema.account).set({ coins: 100 });
  const vorher = await stand();
  for (const origin of APPS) {
    const kopf = { ...(await s.anna(true)), origin };
    assert.equal(await regal(kopf), 0, origin);
    const antwort = await kaufen(kopf);
    assert.equal(antwort.statusCode, 404, antwort.body);
  }
  // Weder Münzen abgebucht noch das vorhandene Guthaben angefasst.
  assert.deepEqual(await stand(), vorher);

  assert.ok((await regal(web)) >= 3);
  const gekauft = await kaufen(web);
  assert.equal(gekauft.statusCode, 200, gekauft.body);
  assert.equal((await stand()).broJetons, vorher.broJetons + 500);
});
