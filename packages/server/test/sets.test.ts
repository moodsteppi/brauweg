/**
 * Sets statt Skins (Robin, 05.12.2026): Ein Skin ist ein Set aus Teilen fuer
 * Kopf, Hals, Brille und Oberteil. Wer das Set hat, hat alle Teile; jedes Teil
 * ist auch einzeln kaeuflich und mit Teilen anderer Sets kombinierbar.
 *
 * Geprueft wird, was daran Regel ist: dass ein gekauftes Set die Teile ohne
 * eigene Zeile freischaltet, dass ein Teil einzeln geht, dass die Teile
 * einzeln zusammen teurer sind als das Set, und dass die alten gezeichneten
 * Extras weder im Tagesmarkt noch im Tages-Deal auftauchen.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEAL_KANDIDATEN, dealPreis } from '../src/angebote.js';
import { SESSION_COOKIE, buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { KATALOG, SET_TEILE, SLOTS, requireStueck } from '../src/kosmetik.js';
import { MARKT_ARTIKEL } from '../src/tagesmarkt.js';
import { gutschreiben } from '../src/waehrung.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

test('Jedes Set hat Teile, und einzeln kosten sie mehr als das Set', () => {
  assert.ok((SLOTS as readonly string[]).includes('hals'));
  for (const skin of KATALOG.filter((stueck) => stueck.slot === 'skin')) {
    const teile = SET_TEILE[skin.id] ?? [];
    assert.ok(teile.length > 0, `${skin.id} hat keine Teile`);
    if (skin.id === 'skin-basis') continue;
    const summe = teile.reduce((n, id) => n + requireStueck(id).preis.gems, 0);
    if (teile.length === 1) assert.equal(summe, skin.preis.gems, `${skin.id}: ein Teil kostet wie das Set`);
    else assert.ok(summe > skin.preis.gems, `${skin.id}: ${summe} einzeln, ${skin.preis.gems} als Set`);
    for (const id of teile) {
      const teil = requireStueck(id);
      assert.equal(teil.set, skin.id);
      assert.ok(['hut', 'hals', 'brille', 'oberteil'].includes(teil.slot), `${id} liegt in ${teil.slot}`);
    }
  }
});

test('Tagesmarkt und Tages-Deal fuehren keine Pinguin-Stuecke mehr, nur Sets', () => {
  assert.equal(MARKT_ARTIKEL.filter((a) => a.art === 'pinguin').length, 0);
  assert.ok(DEAL_KANDIDATEN.length > 0);
  for (const stueck of DEAL_KANDIDATEN) assert.equal(stueck.slot, 'skin', stueck.id);
});

test('Set gekauft: alle Teile anziehbar, ohne eigene Besitzzeile; ein Teil geht auch einzeln', async () => {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const { accountId } = await createVerifiedAccount(ctx, 'Anna');
  const app = await buildApp({ db: ctx.db, runtime: new PartyRuntime(ctx.db), auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  const cookies = { [SESSION_COOKIE]: await createSession(ctx.auth, accountId) };
  const anziehen = (slot: string, itemId: string | null) =>
    app.inject({ method: 'PATCH', url: '/api/me/avatar', cookies, payload: { slot, itemId } });
  const kaufen = (id: string) => app.inject({ method: 'POST', url: `/api/shop/${id}/buy`, cookies, payload: { waehrung: 'gems' } });

  try {
    // Ohne Set: das Teil gehoert einem nicht.
    const zuFrueh = await anziehen('hut', 'hut-tom-fliegerhaube');
    assert.equal(zuFrueh.statusCode, 403);
    assert.equal(zuFrueh.json().code, 'itemNotOwned');

    // Set kaufen → Haube und Schal tragen, quer gemischt mit der Bro-Brille.
    await gutschreiben(ctx.db, accountId, 'gems', dealPreis('skin-tom') ?? 450);
    assert.equal((await kaufen('skin-tom')).statusCode, 200);
    assert.equal((await anziehen('hut', 'hut-tom-fliegerhaube')).statusCode, 200);
    assert.equal((await anziehen('hals', 'hals-tom-schal')).statusCode, 200);
    assert.equal((await anziehen('brille', 'brille-bg-rund')).statusCode, 200);
    // Ein Teil im falschen Platz bleibt verboten.
    assert.equal((await anziehen('hut', 'hals-tom-schal')).json().code, 'itemWrongSlot');
    // Teile des Sets sind schon besessen — ein zweiter Kauf waere doppelt bezahlt.
    assert.equal((await kaufen('hals-tom-schal')).json().code, 'itemAlreadyOwned');

    const me = (await app.inject({ method: 'GET', url: '/api/me', cookies })).json();
    assert.equal(me.avatar.hut, 'hut-tom-fliegerhaube');
    assert.equal(me.avatar.hals, 'hals-tom-schal');
    assert.equal(me.avatar.brille, 'brille-bg-rund');

    // Einzeln: die Bluete aus Annes Set, ohne das Set.
    await gutschreiben(ctx.db, accountId, 'gems', 160);
    assert.equal((await kaufen('hut-mia-bluete')).statusCode, 200);
    assert.equal((await anziehen('hut', 'hut-mia-bluete')).statusCode, 200);
    assert.equal((await anziehen('hals', 'hals-mia-schal')).statusCode, 403);

    const shop = (await app.inject({ method: 'GET', url: '/api/shop', cookies })).json();
    const hals = shop.regale.find((r: { slot: string }) => r.slot === 'hals');
    const besessen = (id: string): boolean => hals.stuecke.find((s: { id: string }) => s.id === id).besessen;
    assert.equal(besessen('hals-tom-schal'), true);
    assert.equal(besessen('hals-mia-schal'), false);
    assert.equal(hals.stuecke.find((s: { id: string }) => s.id === 'hals-tom-schal').set, 'skin-tom');
  } finally {
    await app.close();
    await ctx.close();
  }
});
