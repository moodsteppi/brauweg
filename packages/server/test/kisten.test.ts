/**
 * Kisten (src/kisten.ts, src/kisten-dienst.ts).
 *
 * Geprüft wird, was beim Sammeln schiefgehen kann und niemand sofort sieht:
 * Teile über den Bedarf hinaus, eine fünfte Kiste im Regal, zwei Kisten, die
 * zugleich aufschließen, ein zweites Öffnen, eine Tageskiste ohne Aufgaben,
 * und dass eine alte Truhe und die neue Kiste derselben Stufe nicht beide
 * zahlen. Dazu die neue Trophäen-Regel und eine echte Partie bis zur
 * Sieges-Kiste.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { and, eq } from 'drizzle-orm';

import {
  abkuerzenPreis,
  auffuellenPreis,
  chancenListe,
  inhaltWuerfeln,
  KAUF_KISTEN,
  KISTEN,
  KISTEN_ARTEN,
  MUENZEN_JE_UEBRIGEM_TEIL,
  SIEG_VERTEILUNG,
  siegesKisteWuerfeln,
  type Sammelstand,
} from '../src/kisten.js';
import {
  jokerEinsetzen,
  kisteAbkuerzen,
  kisteAufschliessen,
  kisteKaufen,
  kisteOeffnen,
  kistenFuer,
  regalVon,
  siegesKisteVergeben,
  stufenKisteOeffnen,
  tagesKisteOeffnen,
  teileAuffuellen,
} from '../src/kisten-dienst.js';
import { AUFGABEN } from '../src/quests.js';
import { wegKisteHolen } from '../src/trophaeenweg.js';
import { heute, STUFEN_EDELSTEINE, truheOeffnen } from '../src/truhen.js';
import { punkteFuerStufe } from '../src/level.js';
import { gutschreiben, standVon } from '../src/waehrung.js';
import { countsForRanking, createTable, joinTable, zaehltFuerRangliste } from '../src/tables/service.js';
import { gastKonto } from '../src/auth/service.js';
import { type ServerMessage } from '../src/realtime/protocol.js';
import { createTestContext, createVerifiedAccount, schema, seedInvite, type TestContext } from './helpers.js';
import { CONFIG, startHarness, tableWithTwoHumans } from './harness.js';
import { TestClient } from './client.js';

async function konto(xp = 0): Promise<{ ctx: TestContext; accountId: string }> {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const { accountId } = await createVerifiedAccount(ctx, 'Anna');
  if (xp > 0) await ctx.db.update(schema.account).set({ xp }).where(eq(schema.account.id, accountId));
  return { ctx, accountId };
}

async function wirft(versprechen: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(versprechen, (fehler: unknown) => {
    assert.equal((fehler as { code?: string }).code, code);
    return true;
  });
}

const LEER: Sammelstand = { skins: [], emotes: [], tischware: [] };

/** Eine frische Sieg-Herkunft je Aufruf: jede steht für eine eigene Partie. */
let siegNr = 0;
function sieg(): string {
  siegNr += 1;
  return `sieg:test-${siegNr}:0`;
}

// --- Tabelle und Wurf --------------------------------------------------------

test('Die Münzen jeder Kiste bleiben in ihrer Spanne, beide Enden erreichbar', () => {
  for (const art of KISTEN_ARTEN) {
    const [von, bis] = KISTEN[art].muenzen;
    // Ohne Sammelziele werden fallende Teile zu Münzen. Gemessen wird deshalb
    // ohne die Teile, die der Wurf gemeldet hat.
    const unten = inhaltWuerfeln(art, LEER, () => 0);
    assert.equal(unten.muenzen - unten.uebrigeTeile * MUENZEN_JE_UEBRIGEM_TEIL, von, `${art} unten`);
    const oben = inhaltWuerfeln(art, LEER, () => 0.999_999);
    assert.equal(oben.muenzen - oben.uebrigeTeile * MUENZEN_JE_UEBRIGEM_TEIL, bis, `${art} oben`);
  }
});

test('Teile gehen nie über den Bedarf eines Skins hinaus', () => {
  const stand: Sammelstand = {
    skins: [{ id: 'skin-a', art: 'skin', stufe: 'selten', benoetigt: 10, hat: 9 }],
    emotes: [],
    tischware: [],
  };
  for (let i = 0; i < 300; i++) {
    const inhalt = inhaltWuerfeln('diamant', stand, Math.random);
    const fuerA = inhalt.teile.filter((t) => t.ziel === 'skin-a').reduce((a, t) => a + t.anzahl, 0);
    assert.ok(fuerA <= 1, `bekam ${fuerA} Teile für einen Skin, dem eines fehlt`);
    // Der Rest wurde zu Münzen, keines ging verloren.
    if (!inhalt.skin) assert.equal(fuerA + inhalt.uebrigeTeile, KISTEN.diamant.teile.anzahl);
  }
});

test('Fehlt kein Skin mehr, werden Teile zu Münzen statt zu einem Loch', () => {
  const inhalt = inhaltWuerfeln('silber', LEER, () => 0);
  assert.equal(inhalt.teile.length, 0);
  assert.equal(inhalt.uebrigeTeile, 2);
  assert.equal(inhalt.muenzen, KISTEN.silber.muenzen[0] + 2 * MUENZEN_JE_UEBRIGEM_TEIL);
});

test('Gold bringt mindestens ein episches Teil, wenn ein epischer Skin fehlt', () => {
  const stand: Sammelstand = {
    skins: [
      { id: 'skin-selten', art: 'skin', stufe: 'selten', benoetigt: 10, hat: 0 },
      { id: 'skin-episch', art: 'skin', stufe: 'episch', benoetigt: 20, hat: 0 },
    ],
    emotes: [],
    tischware: [],
  };
  for (let i = 0; i < 300; i++) {
    const inhalt = inhaltWuerfeln('gold', stand, Math.random);
    if (inhalt.skin === 'skin-episch') continue;
    assert.ok(inhalt.teile.some((t) => t.ziel === 'skin-episch'), 'kein episches Teil in der Goldkiste');
  }
});

test('Die Sieges-Verteilung summiert sich auf 100 und ist gegen Bots schlechter', () => {
  for (const verteilung of ['menschen', 'bots'] as const) {
    const summe = Object.values(SIEG_VERTEILUNG[verteilung]).reduce((a, b) => a + b, 0);
    assert.equal(summe, 100);
  }
  assert.ok(SIEG_VERTEILUNG.bots.gold < SIEG_VERTEILUNG.menschen.gold);
  assert.equal(siegesKisteWuerfeln('menschen', () => 0), 'holz');
  assert.equal(siegesKisteWuerfeln('menschen', () => 0.66), 'silber');
  assert.equal(siegesKisteWuerfeln('menschen', () => 0.93), 'gold');
  assert.equal(siegesKisteWuerfeln('bots', () => 0.97), 'silber');
  assert.equal(siegesKisteWuerfeln('bots', () => 0.99), 'gold');
});

test('Die angezeigten Chancen kommen aus derselben Tabelle wie der Wurf', () => {
  for (const zeile of chancenListe()) {
    const regel = KISTEN[zeile.art];
    assert.deepEqual(zeile.muenzen, regel.muenzen);
    assert.equal(zeile.joker, regel.joker);
    assert.equal(zeile.skin, regel.skin);
    assert.equal(zeile.preisEdelsteine, KAUF_KISTEN[zeile.art] ?? null);
    // Anteile wie jede andere Chance, keine Gewichte („6000 % selten").
    const { selten, episch, legendaer } = zeile.stufen;
    assert.ok(Math.abs(selten + episch + legendaer - 1) < 1e-9);
    assert.equal(selten, 0.6);
  }
});

test('Auffüllen kostet anteilig vom Direktpreis, Abkürzen je angefangene 10 Minuten', () => {
  assert.equal(auffuellenPreis(250, 10, 7), 75, 'das Beispiel Lea aus dem Artefakt');
  assert.equal(auffuellenPreis(300, 10, 0), 300);
  assert.equal(auffuellenPreis(450, 20, 19), 23, 'aufgerundet');
  assert.equal(abkuerzenPreis(1), 1);
  assert.equal(abkuerzenPreis(10 * 60_000), 1);
  assert.equal(abkuerzenPreis(10 * 60_000 + 1), 2);
  assert.equal(abkuerzenPreis(3 * 3_600_000), 18);
});

// --- Regal --------------------------------------------------------------------

test('Ein Sieg legt eine Kiste ins Regal, beim fünften ist es voll', async () => {
  const { ctx, accountId } = await konto();
  for (let i = 0; i < 4; i++) {
    const ergebnis = await siegesKisteVergeben(ctx.db, accountId, 'menschen', sieg(), () => 0);
    assert.deepEqual(ergebnis, { art: 'holz', platz: i });
  }
  assert.deepEqual(await siegesKisteVergeben(ctx.db, accountId, 'menschen', sieg()), { voll: true });
  const regal = await regalVon(ctx.db, accountId);
  assert.equal(regal.filter((k) => k !== null).length, 4);
});

test('Nur eine Kiste schließt zugleich auf; geöffnet wird erst, wenn sie fertig ist, und genau einmal', async () => {
  const { ctx, accountId } = await konto();
  await siegesKisteVergeben(ctx.db, accountId, 'menschen', sieg(), () => 0);
  await siegesKisteVergeben(ctx.db, accountId, 'menschen', sieg(), () => 0);
  const [erste, zweite] = (await regalVon(ctx.db, accountId)) as NonNullable<Awaited<ReturnType<typeof regalVon>>[number]>[];
  const start = new Date('2026-12-10T10:00:00Z');

  const regal = await kisteAufschliessen(ctx.db, accountId, erste!.id, start);
  assert.equal(regal[0]?.zustand, 'schliesst');
  await wirft(kisteAufschliessen(ctx.db, accountId, zweite!.id, start), 'kisteAndereSchliesst');
  await wirft(kisteOeffnen(ctx.db, accountId, erste!.id, start), 'kisteNochZu');

  const spaeter = new Date(start.getTime() + 3 * 3_600_000);
  const fund = await kisteOeffnen(ctx.db, accountId, erste!.id, spaeter);
  assert.equal(fund.art, 'holz');
  await wirft(kisteOeffnen(ctx.db, accountId, erste!.id, spaeter), 'chestAlreadyOpened');

  // Der Inhalt steht in der Zeile, und der Platz ist wieder frei.
  const [zeile] = await ctx.db.select().from(schema.kiste).where(eq(schema.kiste.id, erste!.id));
  assert.equal((zeile?.inhalt as { muenzen: number }).muenzen, fund.inhalt.muenzen);
  assert.equal((await regalVon(ctx.db, accountId, spaeter))[0], null);

  // Jetzt darf die nächste aufschließen.
  await kisteAufschliessen(ctx.db, accountId, zweite!.id, spaeter);
});

test('Abkürzen kostet Edelsteine und öffnet sofort; ohne Edelsteine geht es nicht', async () => {
  const { ctx, accountId } = await konto();
  await siegesKisteVergeben(ctx.db, accountId, 'menschen', sieg(), () => 0.999);
  const kiste = (await regalVon(ctx.db, accountId))[0]!;
  assert.equal(kiste.art, 'gold');
  assert.equal(kiste.abkuerzenPreis, 72, '12 h zu je 10 Minuten');
  await wirft(kisteAbkuerzen(ctx.db, accountId, kiste.id), 'gemsInsufficient');

  await gutschreiben(ctx.db, accountId, 'gems', 100);
  const fund = await kisteAbkuerzen(ctx.db, accountId, kiste.id);
  assert.equal(fund.art, 'gold');
  assert.equal(fund.stand.gems, 100 - 72 + fund.inhalt.edelsteine);
});

test('Abkürzen einer Kiste, die inzwischen fertig ist, öffnet sie ohne Edelsteine', async () => {
  // codex-Prüfung zu #710: Wer auf die Kontosperre wartet, während die Uhr
  // abläuft, zahlte sonst für Zeit, die schon vorbei war.
  const { ctx, accountId } = await konto();
  await siegesKisteVergeben(ctx.db, accountId, 'menschen', sieg(), () => 0);
  const kiste = (await regalVon(ctx.db, accountId))[0]!;
  const start = new Date('2026-12-10T10:00:00Z');
  await kisteAufschliessen(ctx.db, accountId, kiste.id, start);
  await gutschreiben(ctx.db, accountId, 'gems', 50);
  const fund = await kisteAbkuerzen(ctx.db, accountId, kiste.id, new Date(start.getTime() + 3 * 3_600_000));
  assert.equal(fund.stand.gems, 50 + fund.inhalt.edelsteine, 'nichts abgebucht');
});

test('Dieselbe Partie und derselbe Sitz bringen nur eine Kiste, auch bei zweiter Abrechnung', async () => {
  const { ctx, accountId } = await konto();
  const erste = await siegesKisteVergeben(ctx.db, accountId, 'menschen', 'sieg:partie-1:2', () => 0.999);
  const zweite = await siegesKisteVergeben(ctx.db, accountId, 'menschen', 'sieg:partie-1:2', () => 0);
  assert.deepEqual(zweite, erste, 'die zweite Abrechnung meldet dieselbe Kiste');
  assert.equal((await regalVon(ctx.db, accountId)).filter((k) => k !== null).length, 1);
  // Eine andere Partie bringt sehr wohl eine neue.
  await siegesKisteVergeben(ctx.db, accountId, 'menschen', 'sieg:partie-2:2', () => 0);
  assert.equal((await regalVon(ctx.db, accountId)).filter((k) => k !== null).length, 2);
});

// --- Tages-, Stufen- und Kauf-Kisten -------------------------------------------

test('Die Tageskiste gibt es erst ab 5 von 8 Aufgaben, einmal, und die alte Tagestruhe teilt die Sperre', async () => {
  const { ctx, accountId } = await konto();
  await wirft(tagesKisteOeffnen(ctx.db, accountId), 'kisteAufgabenFehlen');

  const tag = heute();
  for (const aufgabe of AUFGABEN.slice(0, 5)) {
    await ctx.db.insert(schema.questProgress).values({ accountId, questId: aufgabe.id, day: tag, progress: aufgabe.ziel });
  }
  const fund = await tagesKisteOeffnen(ctx.db, accountId);
  assert.equal(fund.art, 'tag');
  await wirft(tagesKisteOeffnen(ctx.db, accountId), 'chestAlreadyOpened');
  await wirft(truheOeffnen(ctx.db, accountId, `tag-${tag}`), 'chestAlreadyOpened');
});

test('Eine Stufenkiste braucht die Stufe, bringt die festen Edelsteine, und alte Truhe und Kiste zahlen nicht beide', async () => {
  const { ctx, accountId } = await konto();
  await wirft(stufenKisteOeffnen(ctx.db, accountId, 5), 'chestLocked');

  await ctx.db.update(schema.account).set({ xp: punkteFuerStufe(5) }).where(eq(schema.account.id, accountId));
  const vorher = await standVon(ctx.db, accountId);
  const fund = await stufenKisteOeffnen(ctx.db, accountId, 5);
  assert.equal(fund.art, 'silber', 'Bronze wird Silber');
  assert.equal(fund.extraEdelsteine, STUFEN_EDELSTEINE.bronze);
  const nachher = await standVon(ctx.db, accountId);
  assert.equal(nachher.gems - vorher.gems, STUFEN_EDELSTEINE.bronze + fund.inhalt.edelsteine);
  await wirft(truheOeffnen(ctx.db, accountId, 'stufe-5'), 'chestAlreadyOpened');

  await truheOeffnen(ctx.db, accountId, 'stufe-2');
  await wirft(stufenKisteOeffnen(ctx.db, accountId, 2), 'chestAlreadyOpened');
});

test('Eine Kauf-Kiste kostet ihren Preis in Edelsteinen und geht sofort auf', async () => {
  const { ctx, accountId } = await konto();
  await wirft(kisteKaufen(ctx.db, accountId, 'silber'), 'gemsInsufficient');
  await gutschreiben(ctx.db, accountId, 'gems', 30);
  const fund = await kisteKaufen(ctx.db, accountId, 'silber');
  assert.equal(fund.quelle, 'kauf');
  assert.equal(fund.stand.gems, 30 - KAUF_KISTEN.silber!);
  await wirft(kisteKaufen(ctx.db, accountId, 'holz'), 'chestUnknown');
  // Schlüssel aus dem Prototyp sind keine Kaufart (codex-Prüfung zu #710).
  await wirft(kisteKaufen(ctx.db, accountId, 'constructor'), 'chestUnknown');
  await wirft(kisteKaufen(ctx.db, accountId, 'toString'), 'chestUnknown');
});

test('Ein wiederholter Kauf mit derselben Anfrage bucht nicht doppelt ab', async () => {
  const { ctx, accountId } = await konto();
  await gutschreiben(ctx.db, accountId, 'gems', 100);
  const anfrage = '5f0c6a2e-8b1d-4c3e-9a7f-2d4b6e8f0a1c';
  const erster = await kisteKaufen(ctx.db, accountId, 'silber', () => 0.5, anfrage);
  const zweiter = await kisteKaufen(ctx.db, accountId, 'silber', () => 0.1, anfrage);
  assert.equal(zweiter.kisteId, erster.kisteId);
  assert.deepEqual(zweiter.inhalt.teile, erster.inhalt.teile, 'derselbe Inhalt, nicht neu gewürfelt');
  assert.equal(zweiter.stand.gems, erster.stand.gems, 'nur einmal abgebucht');
  // Eine neue Anfrage ist ein neuer Kauf.
  const dritter = await kisteKaufen(ctx.db, accountId, 'silber', () => 0.5, '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d');
  assert.notEqual(dritter.kisteId, erster.kisteId);
});

test('Eine Trophäenweg-Station bringt eine Kiste, ihren Gegenstand, und genau einmal', async () => {
  const { ctx, accountId } = await konto();
  await ctx.db.insert(schema.accountGameStat).values({ accountId, gameId: 'doppelkopf', trophies: 120 });
  const fund = await wegKisteHolen(ctx.db, accountId, 100);
  assert.equal(fund.kiste?.art, 'silber', 'Bronze wird Silber');
  assert.equal(fund.coins, fund.kiste!.inhalt.muenzen);
  assert.equal(fund.gegenstandNeu, true);
  assert.equal(fund.stand, (await standVon(ctx.db, accountId)).coins);
  await wirft(wegKisteHolen(ctx.db, accountId, 100), 'wegSchonGeholt');
  await wirft(wegKisteHolen(ctx.db, accountId, 250), 'wegNichtErreicht');
});

// --- Joker und Auffüllen ------------------------------------------------------

async function vorrat(ctx: TestContext, accountId: string, art: string, kennung: string, anzahl: number) {
  await ctx.db.insert(schema.kontoVorrat).values({ accountId, art, kennung, anzahl });
}

async function besitzt(ctx: TestContext, accountId: string, itemId: string): Promise<boolean> {
  const zeilen = await ctx.db
    .select()
    .from(schema.accountCosmetic)
    .where(and(eq(schema.accountCosmetic.accountId, accountId), eq(schema.accountCosmetic.itemId, itemId)));
  return zeilen.length > 0;
}

test('Joker füllen einen Skin ihrer Stufe auf, und überzählige bleiben übrig', async () => {
  const { ctx, accountId } = await konto();
  await vorrat(ctx, accountId, 'teil', 'skin-lebkuchen', 8);
  await vorrat(ctx, accountId, 'joker', 'selten', 3);

  await wirft(jokerEinsetzen(ctx.db, accountId, 'skin-astronaut', 1), 'jokerFehlen');
  const ergebnis = await jokerEinsetzen(ctx.db, accountId, 'skin-lebkuchen', 3);
  assert.deepEqual(ergebnis, { fertig: true, hat: 10, benoetigt: 10 });
  assert.ok(await besitzt(ctx, accountId, 'skin-lebkuchen'));

  const uebersicht = await kistenFuer(ctx.db, accountId);
  assert.equal(uebersicht.joker.selten, 1, 'nur zwei Joker verbraucht');
  assert.equal(uebersicht.sammlung.find((z) => z.id === 'skin-lebkuchen')?.besitzt, true);
});

test('Auffüllen kostet anteilig und schreibt den Skin gut', async () => {
  const { ctx, accountId } = await konto();
  await vorrat(ctx, accountId, 'teil', 'skin-lebkuchen', 7);
  const uebersicht = await kistenFuer(ctx.db, accountId);
  const zeile = uebersicht.sammlung.find((z) => z.id === 'skin-lebkuchen')!;
  assert.equal(zeile.auffuellenPreis, 90, '3 von 10 Teilen eines 300er-Skins');

  await gutschreiben(ctx.db, accountId, 'gems', 100);
  const { bezahlt, stand } = await teileAuffuellen(ctx.db, accountId, 'skin-lebkuchen');
  assert.equal(bezahlt, 90);
  assert.equal(stand.gems, 10);
  assert.ok(await besitzt(ctx, accountId, 'skin-lebkuchen'));
  await wirft(teileAuffuellen(ctx.db, accountId, 'skin-lebkuchen'), 'itemAlreadyOwned');
});

// --- Trophäen-Regel -------------------------------------------------------------

test('Neue Regel: Bot-Tisch zählt nicht, Gast zählt; alte Regel umgekehrt; Training nie', () => {
  const tisch = (botTisch: boolean, gast: boolean, training = false) => ({ botTisch, gast, training });
  assert.equal(zaehltFuerRangliste(tisch(true, false), true), false);
  assert.equal(zaehltFuerRangliste(tisch(false, true), true), true);
  assert.equal(zaehltFuerRangliste(tisch(true, false), false), true);
  assert.equal(zaehltFuerRangliste(tisch(false, true), false), false);
  assert.equal(zaehltFuerRangliste(tisch(false, false, true), true), false);
  assert.equal(zaehltFuerRangliste(tisch(false, false, true), false), false);
});

test('Ein Tisch mit `botTisch` zählt nicht, ein Gast am Tisch nur nach der alten Regel nicht', async () => {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const { accountId: wirt } = await createVerifiedAccount(ctx, 'Wirt');
  const bots = await createTable(ctx.db, { accountId: wirt, gameId: 'doppelkopf', seats: 4, rounds: 4, fillWithBots: true, botTisch: true });
  assert.equal(await countsForRanking(ctx.db, bots.id), false);

  const gast = await gastKonto(ctx.auth, 'Laufkunde');
  const mitGast = await createTable(ctx.db, { accountId: wirt, gameId: 'doppelkopf', seats: 4, rounds: 4 });
  await joinTable(ctx.db, mitGast.id, gast.accountId);
  assert.equal(await countsForRanking(ctx.db, mitGast.id), true, 'neue Regel: Gäste zählen');
  assert.equal(await countsForRanking(ctx.db, mitGast.id, false), false, 'alte Regel: ein Gast nimmt die Wertung');
});

test('Neue Tische tragen `botTisch` immer; alte ohne das Feld gelten mit Bots vorsichtig als Bot-Tisch', async () => {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const { accountId: wirt } = await createVerifiedAccount(ctx, 'Wirt');
  const normal = await createTable(ctx.db, { accountId: wirt, gameId: 'doppelkopf', seats: 4, rounds: 4 });
  const [zeile] = await ctx.db.select({ filters: schema.gameTable.filters }).from(schema.gameTable).where(eq(schema.gameTable.id, normal.id));
  assert.equal((zeile?.filters as { botTisch?: unknown }).botTisch, false, 'ausdrücklich false, nicht fehlend');

  // Ein Tisch von vor dem Update: Feld fehlt, mit Bots aufgefüllt (codex-Prüfung zu #710).
  const alt = await createTable(ctx.db, { accountId: wirt, gameId: 'doppelkopf', seats: 4, rounds: 4, fillWithBots: true });
  const ohneFeld = async (tischId: string) => {
    const [t] = await ctx.db.select({ filters: schema.gameTable.filters }).from(schema.gameTable).where(eq(schema.gameTable.id, tischId));
    const { botTisch: _weg, ...rest } = t!.filters as Record<string, unknown>;
    await ctx.db.update(schema.gameTable).set({ filters: rest }).where(eq(schema.gameTable.id, tischId));
  };
  await ohneFeld(alt.id);
  assert.equal(await countsForRanking(ctx.db, alt.id), false, 'alter Tisch, Bots füllen auf: zählt nicht');

  // Ein alter Tisch ohne Bots bleibt ein Menschentisch.
  const altOhneBots = await createTable(ctx.db, { accountId: wirt, gameId: 'doppelkopf', seats: 4, rounds: 4 });
  await ohneFeld(altOhneBots.id);
  assert.equal(await countsForRanking(ctx.db, altOhneBots.id), true);
});

// --- Eine echte Partie ----------------------------------------------------------

function schlussmeldung(client: TestClient): Extract<ServerMessage, { type: 'party' }> | null {
  const verlauf = client.verlauf;
  const ende = verlauf.findIndex((m) => m.type === 'view' && m.finished);
  if (ende < 0) return null;
  return (verlauf.slice(ende).find((m) => m.type === 'party') ?? null) as Extract<ServerMessage, { type: 'party' }> | null;
}

test('Am Partie-Ende bekommt jeder Mensch auf Platz 1 eine Sieges-Kiste, und die Nachricht sagt es', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const { anna, bert, table } = await tableWithTwoHumans(h);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId));
  a.join(table.id);
  b.join(table.id);
  await a.waitFor(() => schlussmeldung(a) !== null, 'Partie-Ende', 60_000);
  const schluss = schlussmeldung(a)!;
  assert.equal(schluss.gewertet, true, 'aufgefüllt, aber kein Bot-Tisch: gewertet');

  const standings = schluss.standings as { seat: number; place: number }[];
  const sitze = schluss.seats;
  const menschenSieger = standings
    .filter((st) => st.place === 1)
    .map((st) => sitze.find((p) => p.seat === st.seat))
    .filter((p) => p && p.accountId && !p.isBot);
  assert.equal(schluss.kisten.length, menschenSieger.length);

  const kisten = await h.ctx.db.select().from(schema.kiste);
  assert.equal(kisten.length, menschenSieger.length);
  for (const kiste of kisten) assert.equal(kiste.quelle, 'sieg');

  a.close();
  b.close();
});

test('Am Bot-Tisch gibt es keine Trophäen, keine Wertung, aber Kisten aus der Bot-Verteilung', async (t) => {
  const h = await startHarness();
  t.after(() => h.close());

  const anna = await createVerifiedAccount(h.ctx, 'Anna');
  const bert = await createVerifiedAccount(h.ctx, 'Bert');
  const table = await createTable(h.ctx.db, {
    accountId: anna.accountId,
    gameId: 'doppelkopf',
    config: CONFIG,
    seats: 4,
    rounds: 4,
    fillWithBots: true,
    botTisch: true,
  });
  await joinTable(h.ctx.db, table.id, bert.accountId);
  const a = await TestClient.connect(h.wsUrl, await h.cookieFor(anna.accountId));
  const b = await TestClient.connect(h.wsUrl, await h.cookieFor(bert.accountId));
  a.join(table.id);
  b.join(table.id);
  await a.waitFor(() => schlussmeldung(a) !== null, 'Partie-Ende', 60_000);
  const schluss = schlussmeldung(a)!;

  assert.equal(schluss.gewertet, false);
  assert.equal(schluss.trophies.length, 0, 'keine Trophäen am Bot-Tisch');
  assert.equal((await h.ctx.db.select().from(schema.trophyLedger)).length, 0);
  for (const kiste of await h.ctx.db.select().from(schema.kiste)) assert.equal(kiste.quelle, 'sieg-bots');

  a.close();
  b.close();
});
