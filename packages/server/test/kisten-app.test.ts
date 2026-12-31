/**
 * Kisten: Edelsteine ausgeben geht aus der App nicht (`nurMuenzenInApp`).
 *
 * In der App wird nur mit Muenzen bezahlt (Emile, 22.10.2026). Der Client
 * blendet Edelsteine dort aus, aber das allein ist keine Sperre: Bis zum
 * 24.12.2026 nahm der Server Abkuerzen, Kauf-Kiste und Auffuellen auch von der
 * App an — und genau darauf stuetzt sich die Antwort zu „Loot Boxes" in
 * docs/store/ALTERSFREIGABE.md.
 *
 * Geprueft wird ueber HTTP und nicht am Dienst, weil die Sperre an der Herkunft
 * der Anfrage haengt, und je Weg beides: Die App wird abgewiesen, ohne dass sich
 * etwas aendert — und dieselbe Anfrage geht von der Webseite danach durch. Ohne
 * die zweite Haelfte bestuende auch ein Weg, der aus anderem Grund scheitert.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';

import { createSession } from '../src/auth/service.js';
import { APP_ORIGINS, buildApp } from '../src/http/app.js';
import { KAUF_KISTEN } from '../src/kisten.js';
import { kisteAufschliessen, regalVon, siegesKisteVergeben } from '../src/kisten-dienst.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { gutschreiben, standVon } from '../src/waehrung.js';
import { createTestContext, createVerifiedAccount, schema, seedInvite } from './helpers.js';

const WEB = 'https://www.brauweg-spielen.de';
const GUTHABEN = 500;

async function setup() {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({ db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  const { accountId } = await createVerifiedAccount(ctx, 'Anna');
  const token = await createSession(ctx.auth, accountId);
  await gutschreiben(ctx.db, accountId, 'gems', GUTHABEN);

  /** Alles, was ein Kauf anfassen koennte. */
  const zustand = async () => ({
    stand: await standVon(ctx.db, accountId),
    kisten: await ctx.db.select().from(schema.kiste).where(eq(schema.kiste.accountId, accountId)),
    vorrat: await ctx.db.select().from(schema.kontoVorrat).where(eq(schema.kontoVorrat.accountId, accountId)),
    besitz: await ctx.db.select().from(schema.accountCosmetic).where(eq(schema.accountCosmetic.accountId, accountId)),
  });
  const post = (url: string, origin: string, payload: object = {}) =>
    app.inject({ method: 'POST', url, headers: { authorization: `Bearer ${token}`, origin }, payload });

  return {
    ctx,
    accountId,
    post,
    /** Beide Huellen (iOS und Android) werden abgewiesen, und nichts aendert sich. */
    async appAbgewiesen(url: string, payload: object = {}) {
      const vorher = await zustand();
      for (const origin of APP_ORIGINS) {
        const res = await post(url, origin, payload);
        assert.equal(res.statusCode, 403, `${origin}: ${res.body}`);
        assert.equal(res.json().code, 'nurMuenzenInApp', origin);
      }
      assert.deepEqual(await zustand(), vorher, 'nichts abgebucht, nichts geoeffnet');
    },
    async close() {
      runtime.shutdown();
      await app.close();
      await ctx.close();
    },
  };
}

test('Kiste abkuerzen: aus der App abgewiesen, von der Webseite wie bisher', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  await siegesKisteVergeben(s.ctx.db, s.accountId, 'menschen', 'sieg:app-1:0', () => 0.999);
  const kiste = (await regalVon(s.ctx.db, s.accountId))[0]!;
  const url = `/api/kisten/${kiste.id}/abkuerzen`;

  await s.appAbgewiesen(url);

  const web = await s.post(url, WEB);
  assert.equal(web.statusCode, 200, web.body);
  assert.equal(web.json().stand.gems, GUTHABEN - kiste.abkuerzenPreis + web.json().inhalt.edelsteine);
});

test('Eine fertige Kiste oeffnet die App weiter ohne Edelsteine', async (t) => {
  // Abkuerzen einer inzwischen fertigen Kiste kostet nichts, ist fuer die App
  // aber trotzdem zu — das darf ihr nichts nehmen: Der freie Weg bleibt offen.
  const s = await setup();
  t.after(() => s.close());
  await siegesKisteVergeben(s.ctx.db, s.accountId, 'menschen', 'sieg:app-2:0', () => 0);
  const kiste = (await regalVon(s.ctx.db, s.accountId))[0]!;
  await kisteAufschliessen(s.ctx.db, s.accountId, kiste.id, new Date(Date.now() - 24 * 3_600_000));

  await s.appAbgewiesen(`/api/kisten/${kiste.id}/abkuerzen`);

  const offen = await s.post(`/api/kisten/${kiste.id}/oeffnen`, APP_ORIGINS[0]!);
  assert.equal(offen.statusCode, 200, offen.body);
  assert.equal(offen.json().stand.gems, GUTHABEN + offen.json().inhalt.edelsteine);
});

test('Kauf-Kiste: jede Art aus der App abgewiesen, von der Webseite wie bisher', async (t) => {
  const s = await setup();
  t.after(() => s.close());

  for (const art of Object.keys(KAUF_KISTEN)) await s.appAbgewiesen(`/api/kisten/kauf/${art}`);

  const web = await s.post('/api/kisten/kauf/silber', WEB);
  assert.equal(web.statusCode, 200, web.body);
  assert.equal(web.json().stand.gems, GUTHABEN - KAUF_KISTEN.silber! + web.json().inhalt.edelsteine);
});

test('Teile auffuellen: aus der App abgewiesen, von der Webseite wie bisher', async (t) => {
  const s = await setup();
  t.after(() => s.close());
  const ziel = 'skin-lebkuchen';

  await s.appAbgewiesen('/api/kisten/auffuellen', { ziel });

  const web = await s.post('/api/kisten/auffuellen', WEB, { ziel });
  assert.equal(web.statusCode, 200, web.body);
  assert.ok(web.json().bezahlt > 0);
  assert.equal(web.json().stand.gems, GUTHABEN - web.json().bezahlt);
});
