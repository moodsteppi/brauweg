/**
 * Sonderangebote (angebote.ts) und die neuen Wege zu Edelsteinen.
 *
 * Die Wirtschaftsregeln sind der Kern: Ein Paket gegen Muenzen bringt nie
 * Edelsteine oder Muenzen, ein Paket ist billiger als einzeln, schon
 * Besessenes wird abgezogen, und gekauft wird genau einmal.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';

import {
  DEAL_KANDIDATEN,
  DEAL_RABATT,
  EDELSTEIN_PAKETE,
  STARTGESCHENK_EDELSTEINE,
  WOCHEN_PAKETE,
  angebotKaufen,
  angeboteFuer,
  dealHeute,
  paketWert,
  paketeHeute,
  preisFuer,
  startgeschenkHolen,
  wochenPaket,
} from '../src/angebote.js';
import { stueckMit } from '../src/kosmetik.js';
import { kaufen } from '../src/shop.js';
import { wareMit } from '../src/tischware.js';
import { STUFEN_EDELSTEINE, heute, stufenTruheId, tagesTruheId, truheOeffnen } from '../src/truhen.js';
import { punkteFuerStufe } from '../src/level.js';
import { gutschreiben, standVon } from '../src/waehrung.js';
import { AppError } from '../src/errors.js';
import { APP_ORIGIN, SESSION_COOKIE, buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { eq } from 'drizzle-orm';
import { createTestContext, createVerifiedAccount, schema, seedInvite, type TestContext } from './helpers.js';

/** Mitten im Winterpaket, mittags Berliner Zeit. */
const ADVENT = new Date('2026-12-10T11:00:00Z');

async function konto(xp = 0): Promise<{ ctx: TestContext; accountId: string }> {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const { accountId } = await createVerifiedAccount(ctx, 'Anna');
  if (xp > 0) await ctx.db.update(schema.account).set({ xp }).where(eq(schema.account.id, accountId));
  return { ctx, accountId };
}

const fehler = (code: string) => (err: unknown) => err instanceof AppError && err.code === code;

// --- Katalog ----------------------------------------------------------------

test('Jedes Paketstueck steht im Katalog und ist kaufbar', () => {
  for (const paket of [...EDELSTEIN_PAKETE, ...WOCHEN_PAKETE]) {
    for (const id of paket.stuecke) {
      const stueck = stueckMit(id);
      const ware = wareMit(id);
      assert.ok(stueck || ware, `${paket.id}: ${id} gibt es nicht`);
      if (stueck) assert.equal(stueck.herkunft, 'shop', `${id} ist ein Geschenk und gehoert in kein Paket`);
      if (ware) assert.ok(!ware.nurErspielt, `${id} ist nur erspielbar`);
      assert.ok((stueck ?? ware)!.preis.coins > 0, `${id} ist gratis`);
    }
  }
});

test('Ein Paket gegen Muenzen bringt weder Muenzen noch Edelsteine und keinen Skin', () => {
  for (const paket of WOCHEN_PAKETE) {
    assert.equal(paket.waehrung, 'coins');
    assert.equal(paket.muenzen, 0, `${paket.id}: Muenzen gegen Muenzen waeren ein Umtausch`);
    for (const id of paket.stuecke) assert.notEqual(stueckMit(id)?.slot, 'skin', 'Skins gibt es nur gegen Edelsteine');
  }
});

test('Jedes Paket ist deutlich billiger als einzeln, aber nicht geschenkt', () => {
  for (const paket of [...EDELSTEIN_PAKETE, ...WOCHEN_PAKETE]) {
    const wert = paketWert(paket);
    assert.ok(paket.preis <= wert * 0.75, `${paket.id}: ${paket.preis} von ${wert} ist kaum ein Angebot`);
    assert.ok(paket.preis >= wert * 0.4, `${paket.id}: ${paket.preis} von ${wert} ist zu billig`);
  }
});

test('Das Paket der Woche wechselt montags und endet am Sonntag', () => {
  // 7.12.2026 ist ein Montag.
  const sonntag = wochenPaket(new Date('2026-12-06T11:00:00Z'));
  const montag = wochenPaket(new Date('2026-12-07T11:00:00Z'));
  const freitag = wochenPaket(new Date('2026-12-11T11:00:00Z'));
  assert.equal(sonntag.bisTag, '2026-12-06');
  assert.equal(montag.bisTag, '2026-12-13');
  assert.equal(freitag.paket.id, montag.paket.id);
  assert.notEqual(sonntag.paket.id, montag.paket.id);
});

test('Das Winterpaket laeuft nur im Advent und bis Dreikoenig', () => {
  const ids = (zeit: string) => paketeHeute(new Date(zeit)).map((p) => p.id);
  assert.ok(ids('2026-12-10T11:00:00Z').includes('paket-winter'));
  assert.ok(ids('2027-01-06T11:00:00Z').includes('paket-winter'));
  assert.ok(!ids('2027-01-07T11:00:00Z').includes('paket-winter'));
  assert.ok(ids('2027-01-07T11:00:00Z').includes('paket-start'), 'das Startpaket bleibt');
});

test('Der Tages-Deal ist fuer alle gleich, ein Viertel billiger und wechselt mit dem Tag', () => {
  const a = dealHeute(ADVENT);
  assert.deepEqual(dealHeute(new Date('2026-12-10T22:00:00Z')).stueck.id, a.stueck.id, 'derselbe Berliner Tag');
  assert.ok(DEAL_KANDIDATEN.includes(a.stueck));
  assert.equal(a.preis, Math.floor((a.stueck.preis.gems * (100 - DEAL_RABATT)) / 100));
  const woche = new Set(Array.from({ length: 14 }, (_, i) => dealHeute(new Date(Date.UTC(2026, 11, 1 + i, 11))).stueck.id));
  // Seit dem 07.12.2026 gibt es nur zwei Skins zu kaufen (Lebkuchen, Astronaut) — beide muessen drankommen.
  assert.equal(woche.size, DEAL_KANDIDATEN.length, 'zwei Wochen lang fast immer dasselbe Stueck');
});

test('Was schon gehoert, wird anteilig abgezogen', () => {
  const start = EDELSTEIN_PAKETE.find((p) => p.id === 'paket-start')!;
  assert.equal(preisFuer(start, new Set()), 199);
  // Der Lebkuchen-Bro (300) gehoert schon: es bleiben die Muenzen, 100 von 400 Edelsteinen Wert.
  assert.equal(preisFuer(start, new Set(['skin-lebkuchen'])), Math.ceil((199 * 100) / 400));
  const woche = WOCHEN_PAKETE[0]!;
  assert.equal(preisFuer(woche, new Set(woche.stuecke)), null, 'ganz besessen ohne Muenzen: nichts mehr zu holen');
});

// --- Kauf -------------------------------------------------------------------

test('Das Startpaket kostet Edelsteine, bringt Skin und Muenzen und geht nur einmal', async () => {
  const { ctx, accountId } = await konto();
  try {
    await assert.rejects(() => angebotKaufen(ctx.db, accountId, 'paket-start', ADVENT), fehler('gemsInsufficient'));
    // Die gescheiterte Abbuchung darf die Marke nicht stehen lassen.
    await gutschreiben(ctx.db, accountId, 'gems', 250);
    const kauf = await angebotKaufen(ctx.db, accountId, 'paket-start', ADVENT);
    assert.equal(kauf.bezahlt, 199);
    assert.deepEqual(kauf.stuecke, ['skin-lebkuchen']);
    assert.deepEqual(kauf.stand, { coins: 1_500, gems: 51, broJetons: 1000 });

    const ansicht = await angeboteFuer(ctx.db, accountId, ADVENT);
    const start = ansicht.pakete.find((p) => p.id === 'paket-start')!;
    assert.equal(start.gekauft, true);
    assert.equal(start.preis, null);

    await gutschreiben(ctx.db, accountId, 'gems', 500);
    await assert.rejects(() => angebotKaufen(ctx.db, accountId, 'paket-start', ADVENT), fehler('angebotSchonGekauft'));
    assert.equal((await standVon(ctx.db, accountId)).gems, 551);
  } finally {
    await ctx.close();
  }
});

test('Das Paket der Woche gibt es gegen Muenzen, eine andere Woche nicht', async () => {
  const { ctx, accountId } = await konto();
  try {
    const { paket } = wochenPaket(ADVENT);
    await gutschreiben(ctx.db, accountId, 'coins', paket.preis);
    const kauf = await angebotKaufen(ctx.db, accountId, paket.id, ADVENT);
    assert.equal(kauf.waehrung, 'coins');
    assert.equal(kauf.stand.coins, 0);
    assert.deepEqual([...kauf.stuecke].sort(), [...paket.stuecke].sort());

    const andere = WOCHEN_PAKETE.find((p) => p.id !== paket.id)!;
    await assert.rejects(() => angebotKaufen(ctx.db, accountId, andere.id, ADVENT), fehler('angebotAbgelaufen'));
    await assert.rejects(() => angebotKaufen(ctx.db, accountId, 'paket-gibtsnicht', ADVENT), fehler('angebotUnbekannt'));
  } finally {
    await ctx.close();
  }
});

test('Der Tages-Deal gilt beim Kauf in Edelsteinen, nicht in Muenzen', async () => {
  const { ctx, accountId } = await konto();
  try {
    const deal = dealHeute(ADVENT);
    await gutschreiben(ctx.db, accountId, 'gems', deal.preis);
    const kauf = await kaufen(ctx.db, accountId, deal.stueck.id, 'gems', ADVENT);
    assert.equal(kauf.bezahlt, deal.preis);
    assert.equal(kauf.stand, 0);
  } finally {
    await ctx.close();
  }
});

test('Das Startgeschenk gibt es genau einmal', async () => {
  const { ctx, accountId } = await konto();
  try {
    const erst = await startgeschenkHolen(ctx.db, accountId);
    assert.equal(erst.stand.gems, STARTGESCHENK_EDELSTEINE);
    await assert.rejects(() => startgeschenkHolen(ctx.db, accountId), fehler('startgeschenkSchonGeholt'));
    assert.equal((await angeboteFuer(ctx.db, accountId)).startgeschenk.geholt, true);
  } finally {
    await ctx.close();
  }
});

test('Stufentruhen bringen feste Edelsteine, die Tagestruhe keine', async () => {
  const { ctx, accountId } = await konto(punkteFuerStufe(5));
  try {
    const tag = await truheOeffnen(ctx.db, accountId, tagesTruheId(heute()));
    assert.equal(tag.gems, 0);
    const holz = await truheOeffnen(ctx.db, accountId, stufenTruheId(2));
    assert.equal(holz.gems, 0);
    const bronze = await truheOeffnen(ctx.db, accountId, stufenTruheId(5));
    assert.equal(bronze.gems, STUFEN_EDELSTEINE.bronze);
    assert.equal((await standVon(ctx.db, accountId)).gems, STUFEN_EDELSTEINE.bronze);
  } finally {
    await ctx.close();
  }
});

// --- Ueber die Leitung -------------------------------------------------------

async function leitung(): Promise<{ ctx: TestContext; app: FastifyInstance; accountId: string; cookies: Record<string, string> }> {
  const { ctx, accountId } = await konto();
  const app = await buildApp({ db: ctx.db, runtime: new PartyRuntime(ctx.db), auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  const token = await createSession(ctx.auth, accountId);
  return { ctx, app, accountId, cookies: { [SESSION_COOKIE]: token } };
}

test('Mit Edelsteinen ist jedes Stueck kaufbar, nicht nur der Tagesmarkt', async () => {
  const a = await leitung();
  try {
    await gutschreiben(a.ctx.db, a.accountId, 'gems', 200);
    for (const id of ['hut-zylinder', 'szene-marmor', 'blatt-rubin']) {
      const antwort = await a.app.inject({ method: 'POST', url: `/api/shop/${id}/buy`, cookies: a.cookies, payload: { waehrung: 'gems' } });
      assert.equal(antwort.statusCode, 200, `${id}: ${antwort.body}`);
    }
    // Mit Muenzen bleibt es beim Tagesmarkt — und Huete liegen dort seit dem
    // 05.12.2026 gar nicht mehr (nur noch Skins und Emotes, Robin). Der
    // Markt kennt den Hut also nicht: `itemUnknown`, nie kaufbar.
    await gutschreiben(a.ctx.db, a.accountId, 'coins', 10_000);
    const muenzen = await a.app.inject({ method: 'POST', url: '/api/shop/hut-bergsteiger/buy', cookies: a.cookies, payload: { waehrung: 'coins' } });
    assert.equal(muenzen.statusCode, 404, muenzen.body);
    assert.equal(muenzen.json().code, 'itemUnknown');
  } finally {
    await a.app.close();
    await a.ctx.close();
  }
});

test('Edelstein-Angebote und Startgeschenk nicht aus der App, das Muenz-Paket schon', async () => {
  const a = await leitung();
  try {
    await gutschreiben(a.ctx.db, a.accountId, 'gems', 500);
    await gutschreiben(a.ctx.db, a.accountId, 'coins', 5_000);
    const app = { origin: APP_ORIGIN };
    const paket = await a.app.inject({ method: 'POST', url: '/api/shop/angebote/paket-start/buy', cookies: a.cookies, headers: app });
    assert.equal(paket.statusCode, 403);
    const geschenk = await a.app.inject({ method: 'POST', url: '/api/shop/startgeschenk', cookies: a.cookies, headers: app });
    assert.equal(geschenk.statusCode, 403);
    const { paket: woche } = wochenPaket();
    const muenzen = await a.app.inject({ method: 'POST', url: `/api/shop/angebote/${woche.id}/buy`, cookies: a.cookies, headers: app });
    assert.equal(muenzen.statusCode, 200, muenzen.body);

    const shop = (await a.app.inject({ method: 'GET', url: '/api/shop', cookies: a.cookies })).json();
    assert.ok(shop.angebote.pakete.length >= 2);
    assert.equal(typeof shop.angebote.deal.preis, 'number');
  } finally {
    await a.app.close();
    await a.ctx.close();
  }
});
