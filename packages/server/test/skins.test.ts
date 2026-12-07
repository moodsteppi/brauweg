/**
 * Pinguin-Skins (Robin, 29.11.2026): ein 3D-Pinguin je Spieler, `basis`
 * gratis, die anderen gegen Edelsteine (seit dem 07.12.2026: Lebkuchen und Astronaut).
 *
 * Skins sind der Platz `skin` im Kosmetik-Katalog. Geprueft wird hier, was
 * daran neu ist: Preise und Seltenheit, dass der Tagesmarkt sie nicht fuehrt,
 * und der ganze Weg Kaufen → Anziehen → `/api/me` ueber die Leitung — denn
 * genau das liest jedes Geraet, um den getragenen Pinguin zu zeigen.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';

import { dealPreis } from '../src/angebote.js';
import { SESSION_COOKIE, buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { KATALOG, SLOTS, requireStueck } from '../src/kosmetik.js';
import { MARKT_ARTIKEL } from '../src/tagesmarkt.js';
import { MUENZEN_JE_EDELSTEIN, gutschreiben, standVon } from '../src/waehrung.js';
import { createTestContext, createVerifiedAccount, seedInvite, type TestContext } from './helpers.js';

/** Die Figuren des Clients (`startseite/lobby.ts`, `FIGUREN`). */
const FIGUREN = ['basis', 'lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'];

interface Aufbau {
  readonly ctx: TestContext;
  readonly app: FastifyInstance;
  readonly accountId: string;
  readonly cookie: Record<string, string>;
}

async function aufbau(): Promise<Aufbau> {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const { accountId } = await createVerifiedAccount(ctx, 'Anna');
  const app = await buildApp({
    db: ctx.db,
    runtime: new PartyRuntime(ctx.db),
    auth: ctx.auth,
    cookieSecure: false,
    sessionTtlDays: 30,
  });
  const token = await createSession(ctx.auth, accountId);
  return { ctx, app, accountId, cookie: { [SESSION_COOKIE]: token } };
}

async function abbauen({ ctx, app }: Aufbau): Promise<void> {
  await app.close();
  await ctx.close();
}

test('Jede Figur hat genau einen Skin, basis ist frei, der Rest kostet 250–600 Edelsteine', () => {
  assert.ok((SLOTS as readonly string[]).includes('skin'));
  const skins = KATALOG.filter((stueck) => stueck.slot === 'skin');
  assert.deepEqual(
    skins.map((stueck) => stueck.id.replace(/^skin-/, '')).sort(),
    [...FIGUREN].sort(),
  );

  const basis = requireStueck('skin-basis');
  assert.deepEqual(basis.preis, { coins: 0, gems: 0 });
  assert.equal(basis.herkunft, 'shop');

  for (const skin of skins) {
    if (skin.id === 'skin-basis') continue;
    assert.equal(skin.herkunft, 'shop', `${skin.id} muss kaufbar sein`);
    assert.ok(skin.preis.gems >= 250 && skin.preis.gems <= 600, `${skin.id}: ${skin.preis.gems} Edelsteine`);
    assert.equal(skin.preis.coins, skin.preis.gems * MUENZEN_JE_EDELSTEIN);
    assert.notEqual(skin.seltenheit, 'gewoehnlich', `${skin.id}: ein kaufbarer Skin ist mindestens selten`);
  }
  // Teurer heisst seltener: Kein episches Stueck darf billiger sein als ein seltenes.
  const rang = ['gewoehnlich', 'selten', 'episch', 'legendaer'];
  const sortiert = [...skins].sort((a, b) => a.preis.gems - b.preis.gems);
  for (let i = 1; i < sortiert.length; i++) {
    assert.ok(
      rang.indexOf(sortiert[i]!.seltenheit) >= rang.indexOf(sortiert[i - 1]!.seltenheit),
      `${sortiert[i]!.id} ist teurer als ${sortiert[i - 1]!.id}, aber weniger selten`,
    );
  }
});

test('Der Tagesmarkt fuehrt keine Skins', () => {
  assert.equal(
    MARKT_ARTIKEL.some((artikel) => artikel.id.startsWith('skin-')),
    false,
  );
});

test('Skin kaufen, anziehen und auf /api/me sehen — ueber die Leitung', async () => {
  const a = await aufbau();
  try {
    // Ohne Anziehen traegt niemand einen Skin; der Client zeigt dann basis.
    const vorher = (await a.app.inject({ method: 'GET', url: '/api/me', cookies: a.cookie })).json();
    assert.equal(vorher.avatar.skin, undefined);

    // Nicht besessen: anziehen geht nicht.
    const zuFrueh = await a.app.inject({
      method: 'PATCH',
      url: '/api/me/avatar',
      cookies: a.cookie,
      payload: { slot: 'skin', itemId: 'skin-astronaut' },
    });
    assert.equal(zuFrueh.statusCode, 403);
    assert.equal(zuFrueh.json().code, 'itemNotOwned');

    // Zu wenig Edelsteine: nichts passiert.
    await gutschreiben(a.ctx.db, a.accountId, 'gems', 100);
    const arm = await a.app.inject({
      method: 'POST',
      url: '/api/shop/skin-astronaut/buy',
      cookies: a.cookie,
      payload: { waehrung: 'gems' },
    });
    assert.equal(arm.statusCode, 409);
    assert.equal(arm.json().code, 'gemsInsufficient');
    assert.equal((await standVon(a.ctx.db, a.accountId)).gems, 100);

    // Genug Edelsteine: kaufen bucht genau den Katalogpreis ab — oder den
    // Tages-Deal, falls der Astronaut heute der Deal ist (angebote.ts).
    const preis = dealPreis('skin-astronaut') ?? 450;
    await gutschreiben(a.ctx.db, a.accountId, 'gems', preis);
    const kauf = await a.app.inject({
      method: 'POST',
      url: '/api/shop/skin-astronaut/buy',
      cookies: a.cookie,
      payload: { waehrung: 'gems' },
    });
    assert.equal(kauf.statusCode, 200);
    assert.equal(kauf.json().bezahlt, preis);
    assert.equal(kauf.json().stand, 100);

    // Der Shop zeigt ihn jetzt als besessen, basis immer.
    const shop = (await a.app.inject({ method: 'GET', url: '/api/shop', cookies: a.cookie })).json();
    const regal = shop.regale.find((r: { slot: string }) => r.slot === 'skin');
    const besessen = (id: string): boolean =>
      regal.stuecke.find((s: { id: string }) => s.id === id).besessen;
    assert.equal(besessen('skin-astronaut'), true);
    assert.equal(besessen('skin-basis'), true);
    assert.equal(besessen('skin-lebkuchen'), false);

    // Anziehen, und die anderen Plaetze bleiben, wie sie sind.
    await a.app.inject({
      method: 'PATCH',
      url: '/api/me/avatar',
      cookies: a.cookie,
      payload: { slot: 'hut', itemId: 'hut-wollmuetze' },
    });
    const an = await a.app.inject({
      method: 'PATCH',
      url: '/api/me/avatar',
      cookies: a.cookie,
      payload: { slot: 'skin', itemId: 'skin-astronaut' },
    });
    assert.equal(an.statusCode, 200);
    assert.deepEqual(an.json().avatar, { hut: 'hut-wollmuetze', skin: 'skin-astronaut' });

    const me = (await a.app.inject({ method: 'GET', url: '/api/me', cookies: a.cookie })).json();
    assert.equal(me.avatar.skin, 'skin-astronaut');
    assert.equal(me.gems, 100);

    // Zurueck zum freien Start-Pinguin geht ohne Kauf.
    const zurueck = await a.app.inject({
      method: 'PATCH',
      url: '/api/me/avatar',
      cookies: a.cookie,
      payload: { slot: 'skin', itemId: 'skin-basis' },
    });
    assert.equal(zurueck.statusCode, 200);
    assert.equal(zurueck.json().avatar.skin, 'skin-basis');

    // Ein Hut passt nicht auf den Skin-Platz.
    const falsch = await a.app.inject({
      method: 'PATCH',
      url: '/api/me/avatar',
      cookies: a.cookie,
      payload: { slot: 'skin', itemId: 'hut-wollmuetze' },
    });
    assert.equal(falsch.statusCode, 409);
    assert.equal(falsch.json().code, 'itemWrongSlot');

    // Ein zweiter Kauf zahlt nicht noch einmal.
    const nochmal = await a.app.inject({
      method: 'POST',
      url: '/api/shop/skin-astronaut/buy',
      cookies: a.cookie,
      payload: { waehrung: 'gems' },
    });
    assert.equal(nochmal.statusCode, 409);
    assert.equal(nochmal.json().code, 'itemAlreadyOwned');
    assert.equal((await standVon(a.ctx.db, a.accountId)).gems, 100);
  } finally {
    await abbauen(a);
  }
});
