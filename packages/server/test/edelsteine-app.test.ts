/**
 * Alle Wege, die Edelsteine ausgeben — und keiner davon geht aus der App.
 *
 * In der App wird nur mit Muenzen bezahlt (Emile, 22.10.2026). Die Sperre
 * steht an jeder Route einzeln, und genau so ist sie zweimal vergessen worden:
 * bei den Kisten und, bis zum 24.12.2026, bei Kauftruhen und Muenzpaketen.
 * Deshalb hier EINE Liste statt eines Tests je Weg.
 *
 * Wer eine Kaufroute ergaenzt, traegt sie unten ein: in `EDELSTEIN_WEGE`, wenn
 * sie Edelsteine abbucht, sonst in `OHNE_EDELSTEINE`. Vergisst man es, wird
 * der letzte Test dieser Datei rot. Er sieht nur Routen in app.ts unter den
 * Pfaden in `KAUFPFADE`; ein Edelstein-Weg an anderer Stelle faellt ihm nicht auf.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';

import { createSession } from '../src/auth/service.js';
import { APP_ORIGINS, buildApp } from '../src/http/app.js';
import { KAUF_KISTEN } from '../src/kisten.js';
import { regalVon, siegesKisteVergeben } from '../src/kisten-dienst.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { JETONPAKETE, MUENZPAKETE } from '../src/shop.js';
import { KAUFTRUHEN } from '../src/truhen.js';
import { gutschreiben, standVon } from '../src/waehrung.js';
import { createTestContext, createVerifiedAccount, schema, seedInvite } from './helpers.js';

const WEB = 'https://www.brauweg-spielen.de';
const GUTHABEN = 5_000;

async function setup() {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const app = await buildApp({ db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  const { accountId } = await createVerifiedAccount(ctx, 'Anna');
  const token = await createSession(ctx.auth, accountId);
  await gutschreiben(ctx.db, accountId, 'gems', GUTHABEN);
  await gutschreiben(ctx.db, accountId, 'coins', GUTHABEN);

  return {
    ctx,
    accountId,
    stand: () => standVon(ctx.db, accountId),
    /** Alles, was ein Kauf anfassen koennte. */
    zustand: async () => ({
      stand: await standVon(ctx.db, accountId),
      kisten: await ctx.db.select().from(schema.kiste).where(eq(schema.kiste.accountId, accountId)),
      vorrat: await ctx.db.select().from(schema.kontoVorrat).where(eq(schema.kontoVorrat.accountId, accountId)),
      besitz: await ctx.db.select().from(schema.accountCosmetic).where(eq(schema.accountCosmetic.accountId, accountId)),
      truhen: await ctx.db.select().from(schema.chestClaim).where(eq(schema.chestClaim.accountId, accountId)),
    }),
    post: (url: string, origin: string, payload: object = {}) =>
      app.inject({ method: 'POST', url, headers: { authorization: `Bearer ${token}`, origin }, payload }),
    async close() {
      runtime.shutdown();
      await app.close();
      await ctx.close();
    },
  };
}
type Aufbau = Awaited<ReturnType<typeof setup>>;

interface Weg {
  /** Die Route, wie sie in app.ts steht. */
  readonly route: string;
  /** Die Adressen, die geprueft werden — wo es einen Katalog gibt, alle daraus. */
  readonly urls: readonly string[] | ((s: Aufbau) => Promise<readonly string[]>);
  readonly payload?: object;
}

/** Jeder Weg, der Edelsteine ausgibt. */
const EDELSTEIN_WEGE: readonly Weg[] = [
  { route: '/api/shop/:itemId/buy', urls: ['/api/shop/hut-krone/buy'], payload: { waehrung: 'gems' } },
  { route: '/api/shop/angebote/:angebotId/buy', urls: ['/api/shop/angebote/paket-start/buy'] },
  { route: '/api/shop/pakete/:paketId/buy', urls: MUENZPAKETE.map((p) => `/api/shop/pakete/${p.id}/buy`) },
  { route: '/api/shop/truhen/:truheId/buy', urls: KAUFTRUHEN.map((k) => `/api/shop/truhen/${k.id}/buy`) },
  {
    route: '/api/kisten/:kisteId/abkuerzen',
    urls: async (s) => {
      await siegesKisteVergeben(s.ctx.db, s.accountId, 'menschen', 'sieg:edelsteine-app:0', () => 0.999);
      return [`/api/kisten/${(await regalVon(s.ctx.db, s.accountId))[0]!.id}/abkuerzen`];
    },
  },
  { route: '/api/kisten/kauf/:art', urls: Object.keys(KAUF_KISTEN).map((art) => `/api/kisten/kauf/${art}`) },
  { route: '/api/kisten/auffuellen', urls: ['/api/kisten/auffuellen'], payload: { ziel: 'skin-lebkuchen' } },
];

/** Schreibende Routen unter denselben Pfaden, die keine Edelsteine abbuchen. */
const OHNE_EDELSTEINE: readonly string[] = [
  // Schenkt Edelsteine, statt sie auszugeben (aus der App trotzdem zu, angebote.test.ts).
  '/api/shop/startgeschenk',
  '/api/kisten/:kisteId/aufschliessen',
  '/api/kisten/:kisteId/oeffnen',
  '/api/kisten/tag/oeffnen',
  '/api/kisten/stufe/:stufe/oeffnen',
  '/api/kisten/boost/:art/einsetzen',
  '/api/kisten/joker',
  // Der Tagesmarkt nimmt nur Muenzen.
  '/api/tagesmarkt/:angebotId/aufdecken',
  '/api/tagesmarkt/gratis',
  // Oeffnet verdiente Truhen; gekauft wird unter /api/shop/truhen.
  '/api/chests/:chestId/open',
];

for (const weg of EDELSTEIN_WEGE) {
  test(`Edelsteine ausgeben: ${weg.route} — aus der App abgewiesen, von der Webseite wie bisher`, async (t) => {
    const s = await setup();
    t.after(() => s.close());
    const urls = typeof weg.urls === 'function' ? await weg.urls(s) : weg.urls;
    assert.ok(urls.length > 0);

    for (const url of urls) {
      const vorher = await s.zustand();
      for (const origin of APP_ORIGINS) {
        const res = await s.post(url, origin, weg.payload);
        assert.equal(res.statusCode, 403, `${origin} ${url}: ${res.body}`);
        assert.equal(res.json().code, 'nurMuenzenInApp', `${origin} ${url}`);
      }
      assert.deepEqual(await s.zustand(), vorher, `${url}: nichts abgebucht, nichts gutgeschrieben`);

      // Gegenprobe: Der Weg geht sonst durch und kostet wirklich Edelsteine —
      // sonst bestuende auch einer, der aus anderem Grund scheitert.
      const web = await s.post(url, WEB, weg.payload);
      assert.equal(web.statusCode, 200, `${url}: ${web.body}`);
      // In einer Kiste koennen selbst Edelsteine liegen; die zaehlen nicht gegen den Preis.
      const gefunden: number = web.json().inhalt?.edelsteine ?? 0;
      assert.ok((await s.stand()).gems - gefunden < vorher.stand.gems, `${url}: kostet Edelsteine`);
    }
  });
}

test('BroJeton-Pakete kosten Muenzen: auf der Webseite wie bisher, aus der App abgewiesen', async (t) => {
  // Tom, 27.12.2026: Die App ist jugendfrei und hat kein Poker, die Webseite ist
  // ab 18. BroJetons taugen nur fuer den Pokertisch, deshalb verkauft die App
  // sie nicht mehr — auch nicht an eine aeltere Fassung, die das Regal noch
  // zeigt. Muenzen als Waehrung bleiben erlaubt; die Ablehnung kommt nicht von
  // der Edelstein-Sperre, sondern davon, dass Poker hier nicht zum Umfang zaehlt.
  const s = await setup();
  t.after(() => s.close());
  assert.ok(JETONPAKETE.length > 0);
  for (const paket of JETONPAKETE) {
    const url = `/api/shop/pakete/${paket.id}/buy`;
    const vorher = await s.zustand();
    for (const origin of APP_ORIGINS) {
      const res = await s.post(url, origin);
      assert.equal(res.statusCode, 404, `${origin} ${paket.id}: ${res.body}`);
      assert.equal(res.json().code, 'nichtImUmfang', `${origin} ${paket.id}`);
    }
    assert.deepEqual(await s.zustand(), vorher, `${paket.id}: nichts abgebucht, nichts gutgeschrieben`);

    const web = await s.post(url, WEB);
    assert.equal(web.statusCode, 200, `${paket.id}: ${web.body}`);
    assert.deepEqual(await s.stand(), {
      coins: vorher.stand.coins - paket.coins!,
      gems: vorher.stand.gems,
      broJetons: vorher.stand.broJetons + paket.gibt!.betrag,
    });
  }
});

test('Jede Kaufroute steht in einer der beiden Listen', async () => {
  // Aus dem Quelltext, weil Fastify seine Routen nur als Baum zum Ansehen
  // hergibt. Der Test laeuft aus dist/test, deshalb zwei Ebenen hinauf.
  const KAUFPFADE = /app\.(?:post|put|patch|delete)\(\s*'(\/api\/(?:shop|kisten|tagesmarkt|chests)\/[^']*)'/g;
  const quelle = await readFile(fileURLToPath(new URL('../../src/http/app.ts', import.meta.url)), 'utf8');
  const gefunden = [...quelle.matchAll(KAUFPFADE)].map((m) => m[1]!).sort();
  assert.deepEqual(gefunden, [...EDELSTEIN_WEGE.map((w) => w.route), ...OHNE_EDELSTEINE].sort());
});
