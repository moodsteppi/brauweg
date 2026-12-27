/**
 * Der Umfang (`UMFANG`, src/umfang.ts): welche Spiele und Funktionen eine
 * Ausgabe ueberhaupt anbietet.
 *
 * Geprueft werden drei Dinge. Das Lesen der Variable — vor allem, dass eine
 * fehlende oder leere Variable ALLES anlaesst, denn ein geleertes Feld im
 * Dashboard darf die Produktion nicht leerraeumen. Die Auslieferung an den
 * Client (`/api/me`, `/api/games`). Und die Sperre im Server: Was nicht im
 * Umfang steht, ist auch per direktem Aufruf zu — Tisch anlegen, Beitritt per
 * Link, Mitspielersuche, die Routen der Funktionen.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { eq } from 'drizzle-orm';

import { APP_ORIGIN, FUNKTION_ZU_ROUTE, SPIEL_ZU_ROUTE, buildApp } from '../src/http/app.js';
import * as schema from '../src/db/schema.js';
import { freigabeAuf, registry, umfangKennungen } from '../src/games/registry.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { ALLES, FUNKTIONEN, umfangAusUmgebung, umfangZeile, type Umfang } from '../src/umfang.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

const SPIELE = registry.all().map((meta) => meta.id as string);
const lies = (roh: string | undefined) => umfangAusUmgebung(roh, SPIELE);

/**
 * Zwei Server auf DERSELBEN Datenbank: einer ohne Umfang (wie `staging`), einer
 * mit. So laesst sich ein Tisch anlegen, den es auf der eingeschraenkten
 * Ausgabe gar nicht geben duerfte — genau der Fall des alten Einladungslinks.
 */
async function setup(roh: string | undefined) {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const basis = { db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 };
  const offen = await buildApp(basis);
  const app = await buildApp({ ...basis, umfang: lies(roh).umfang });
  const anna = await createVerifiedAccount(ctx, 'Anna');
  const ben = await createVerifiedAccount(ctx, 'Ben');
  const annaToken = await createSession(ctx.auth, anna.accountId);
  const benToken = await createSession(ctx.auth, ben.accountId);
  const kopf = (token: string, plattform: 'web' | 'app') => ({
    authorization: `Bearer ${token}`,
    ...(plattform === 'app' ? { origin: APP_ORIGIN } : {}),
  });
  return {
    app,
    offen,
    db: ctx.db,
    annaId: anna.accountId,
    anna: (plattform: 'web' | 'app' = 'web') => kopf(annaToken, plattform),
    ben: (plattform: 'web' | 'app' = 'web') => kopf(benToken, plattform),
    async close() {
      runtime.shutdown();
      await app.close();
      await offen.close();
      await ctx.close();
    },
  };
}

// ---------------------------------------------------------------------------
// Die Variable
// ---------------------------------------------------------------------------

test('ohne UMFANG ist alles an — fehlend, leer oder nur Kommas', () => {
  for (const roh of [undefined, '', '   ', ' , ,']) {
    const { umfang, unbekannt } = lies(roh);
    assert.equal(umfang.alles, true, JSON.stringify(roh));
    assert.deepEqual(unbekannt, []);
  }
});

test('UMFANG wird ohne Ruecksicht auf Gross- und Leerschreibung gelesen, Unbekanntes gemeldet', () => {
  const { umfang, unbekannt } = lies(' Doppelkopf , SKAT,browort,mau-mau ');
  assert.equal(umfang.alles, false);
  assert.deepEqual([...umfang.frei].sort(), ['browort', 'doppelkopf', 'mau-mau', 'skat']);
  assert.deepEqual(unbekannt, ['mau-mau']);
});

test('jede Funktion hat ihre Routen — und keine Route zeigt auf eine unbekannte Funktion', () => {
  const mitRoute = new Set(FUNKTION_ZU_ROUTE.map(([funktion]) => funktion));
  assert.deepEqual([...mitRoute].sort(), [...FUNKTIONEN].sort());
  // Keine Funktion darf heissen wie ein Spiel: Eine Kennung im Umfang muss
  // genau eines meinen.
  assert.deepEqual(FUNKTIONEN.filter((f) => SPIELE.includes(f)), []);
  // Und jede Spiel-Nebenroute zeigt auf ein Spiel der Registry.
  for (const [spiel] of SPIEL_ZU_ROUTE) assert.ok(SPIELE.includes(spiel), spiel);
});

test('ausserhalb des Umfangs ist ein Spiel auf beiden Plattformen aus, innerhalb gilt FREIGABE', () => {
  const nurDoko: Umfang = lies('doppelkopf').umfang;
  assert.equal(freigabeAuf('skat', 'web', nurDoko), 'aus');
  assert.equal(freigabeAuf('skat', 'app', nurDoko), 'aus');
  assert.equal(freigabeAuf('doppelkopf', 'web', nurDoko), freigabeAuf('doppelkopf', 'web', ALLES));
  // Der Umfang nimmt nur weg: Eiland steht in der App auf bald und bleibt
  // es, auch wenn es im Umfang steht. (Bis zum 23.10.2026 stand hier BroChess
  // auf der Webseite, bis zum 04.12.2026 Zauberer in der App — beide sind
  // dort seitdem spielbar.)
  const mitEiland = lies('eiland').umfang;
  assert.equal(freigabeAuf('eiland', 'app', mitEiland), 'bald');
  assert.equal(freigabeAuf('eiland', 'app', mitEiland), freigabeAuf('eiland', 'app', ALLES));
});

// ---------------------------------------------------------------------------
// Auslieferung
// ---------------------------------------------------------------------------

test('/api/me liefert den Umfang: null ohne Variable, sonst die Liste', async (t) => {
  const s = await setup('skat,doppelkopf,browort');
  t.after(() => s.close());

  const ohne = await s.offen.inject({ method: 'GET', url: '/api/me', headers: s.anna() });
  assert.equal(ohne.statusCode, 200);
  assert.equal(ohne.json().umfang, null);

  for (const plattform of ['web', 'app'] as const) {
    const mit = await s.app.inject({ method: 'GET', url: '/api/me', headers: s.anna(plattform) });
    assert.equal(mit.statusCode, 200);
    assert.deepEqual(mit.json().umfang, ['browort', 'doppelkopf', 'skat'], plattform);
  }
});

test('/api/games zeigt auf Webseite und App nur, was im Umfang steht — auch keine Vorschau', async (t) => {
  const s = await setup('doppelkopf,skat');
  t.after(() => s.close());

  for (const plattform of ['web', 'app'] as const) {
    const res = await s.app.inject({ method: 'GET', url: '/api/games', headers: s.anna(plattform) });
    assert.equal(res.statusCode, 200);
    const ids = (res.json() as { id: string }[]).map((g) => g.id).sort();
    assert.deepEqual(ids, ['doppelkopf', 'skat'], plattform);
  }

  // Ohne Umfang wie bisher: alles, was FREIGABE zeigt.
  const offen = await s.offen.inject({ method: 'GET', url: '/api/games', headers: s.anna('web') });
  assert.ok((offen.json() as { id: string }[]).length > 2);
});

// ---------------------------------------------------------------------------
// Die Sperre: Spiele
// ---------------------------------------------------------------------------

test('gesperrtes Spiel: anlegen, Tischliste, Mitspielersuche und Abstimmung werden abgewiesen', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());

  const anfragen = [
    { method: 'POST', url: '/api/tables', payload: { gameId: 'skat', seats: 3, rounds: 3 } },
    { method: 'GET', url: '/api/tables?game=skat' },
    { method: 'POST', url: '/api/suche/skat' },
    { method: 'POST', url: '/api/games/werwolf/vote' },
  ] as const;
  for (const plattform of ['web', 'app'] as const) {
    for (const anfrage of anfragen) {
      const res = await s.app.inject({ ...anfrage, headers: s.anna(plattform) });
      assert.equal(res.statusCode, 404, `${anfrage.method} ${anfrage.url} (${plattform})`);
      assert.equal(res.json().code, 'gameNotPlayable', `${anfrage.method} ${anfrage.url}`);
    }
  }

  // Was drinsteht, geht wie bisher.
  const doko = await s.app.inject({
    method: 'POST',
    url: '/api/tables',
    headers: s.anna(),
    payload: { gameId: 'doppelkopf', seats: 4, rounds: 4 },
  });
  assert.equal(doko.statusCode, 201, doko.body);
});

test('gesperrtes Spiel: kein Beitritt per Einladungslink, wer schon sitzt, kommt zurueck', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());

  // Anna legt den Skattisch dort an, wo Skat noch angeboten wird.
  const anlegen = await s.offen.inject({
    method: 'POST',
    url: '/api/tables',
    headers: s.anna(),
    payload: { gameId: 'skat', seats: 3, rounds: 3 },
  });
  assert.equal(anlegen.statusCode, 201, anlegen.body);
  const tisch = anlegen.json() as { id: string; joinCode: string };

  for (const anfrage of [
    { method: 'GET', url: `/api/tables/code/${tisch.joinCode}` },
    { method: 'POST', url: `/api/tables/code/${tisch.joinCode}/join` },
    { method: 'POST', url: `/api/tables/${tisch.id}/join` },
  ] as const) {
    const res = await s.app.inject({ ...anfrage, headers: s.ben() });
    assert.equal(res.statusCode, 404, `${anfrage.method} ${anfrage.url}`);
    assert.equal(res.json().code, 'gameNotPlayable');
  }

  // Eine laufende Partie stirbt nicht am Umfang: Anna sitzt schon.
  const zurueck = await s.app.inject({ method: 'POST', url: `/api/tables/${tisch.id}/join`, headers: s.anna() });
  assert.equal(zurueck.statusCode, 200, zurueck.body);
});

// ---------------------------------------------------------------------------
// Die Sperre: Funktionen
// ---------------------------------------------------------------------------

/** Je Funktion ein Aufruf, der ohne Sperre beim Handler ankaeme. */
const AUFRUFE: readonly { funktion: string; method: 'GET' | 'POST' | 'PATCH'; url: string; payload?: object }[] = [
  { funktion: 'kartenmanufaktur', method: 'GET', url: '/api/manufaktur' },
  { funktion: 'kisten', method: 'GET', url: '/api/kisten' },
  { funktion: 'kisten', method: 'POST', url: '/api/kisten/kauf/silber' },
  { funktion: 'kartenmanufaktur', method: 'POST', url: '/api/manufaktur/aktion', payload: { typ: 'boost' } },
  { funktion: 'browort', method: 'GET', url: '/api/browort' },
  { funktion: 'browort', method: 'POST', url: '/api/browort/versuch', payload: { wort: 'haus' } },
  { funktion: 'clanwort', method: 'GET', url: '/api/clanwort' },
  { funktion: 'clanwort', method: 'POST', url: '/api/clanwort/versuch', payload: { wort: 'haus' } },
  { funktion: 'lernpfad', method: 'GET', url: '/api/lernpfad' },
  { funktion: 'lernpfad', method: 'POST', url: '/api/lernpfad/uebung' },
  { funktion: 'prosubway', method: 'GET', url: '/api/runner/today' },
  { funktion: 'prosubway', method: 'POST', url: '/api/runner/lauf', payload: { muenzen: 5, punkte: 1, meter: 1 } },
  { funktion: 'flyingbro', method: 'GET', url: '/api/flyingbro' },
  { funktion: 'flyingbro', method: 'POST', url: '/api/flyingbro/start', payload: { levelId: 'w1-01' } },
  { funktion: 'flyingbro', method: 'POST', url: '/api/flyingbro/kauf', payload: { id: 'fernrohr' } },
  // Die Ergebnis-Route traegt die Muenzen und Meilen — ihre Sperre darf nicht ungeprueft bleiben.
  { funktion: 'flyingbro', method: 'POST', url: '/api/flyingbro/ergebnis', payload: { levelId: 'w1-01', geschafft: true, punkte: 1000, verschossen: 1 } },
  { funktion: 'brosiedler', method: 'GET', url: '/api/brosiedler' },
  { funktion: 'brosiedler', method: 'POST', url: '/api/brosiedler/platz/0', payload: { kopf: { name: 'a', takt: 0, gespeichert: 1, bewohner: 0, stufe: 0, saat: 1 }, daten: 'eA==' } },
  { funktion: 'clankrieg', method: 'GET', url: '/api/clubs/00000000-0000-0000-0000-000000000000/war' },
  { funktion: 'clankrieg', method: 'POST', url: '/api/clubs/00000000-0000-0000-0000-000000000000/war/search' },
  { funktion: 'clanchat', method: 'GET', url: '/api/clubs/00000000-0000-0000-0000-000000000000/messages' },
  {
    funktion: 'clanchat',
    method: 'POST',
    url: '/api/clubs/00000000-0000-0000-0000-000000000000/messages',
    payload: { text: 'hallo' },
  },
  { funktion: 'shop', method: 'POST', url: '/api/shop/pakete/muenzen-klein/buy' },
  { funktion: 'shop', method: 'POST', url: '/api/shop/truhen/truhe-silber/buy' },
  // Bezahlen mit Edelsteinen sperrt der Kaufweg selbst (dieselbe Route wie Muenzen).
  { funktion: 'shop', method: 'POST', url: '/api/shop/irgendwas/buy', payload: { waehrung: 'gems' } },
  { funktion: 'abstimmung', method: 'POST', url: '/api/games/doppelkopf/vote' },
  { funktion: 'profilbild', method: 'PATCH', url: '/api/me', payload: { avatar: null } },
  { funktion: 'figur', method: 'PATCH', url: '/api/me/figur', payload: {} },
  { funktion: 'geburtstag', method: 'POST', url: '/api/me/birthday-reward' },
  { funktion: 'startseite-gruppe', method: 'GET', url: '/api/gruppe' },
  { funktion: 'startseite-gruppe', method: 'POST', url: '/api/gruppe/start' },
];

test('jede Funktion hat hier mindestens einen Aufruf', () => {
  assert.deepEqual([...new Set(AUFRUFE.map((a) => a.funktion))].sort(), [...FUNKTIONEN].sort());
});

test('Funktionen ausserhalb des Umfangs: jeder direkte Aufruf wird abgewiesen, auf Webseite und App', async (t) => {
  // Nur Spiele im Umfang, keine einzige Funktion.
  const s = await setup('doppelkopf,skat');
  t.after(() => s.close());

  for (const plattform of ['web', 'app'] as const) {
    for (const { funktion, ...anfrage } of AUFRUFE) {
      const res = await s.app.inject({ ...anfrage, headers: s.anna(plattform) });
      assert.equal(res.statusCode, 404, `${funktion}: ${anfrage.method} ${anfrage.url} (${plattform})`);
      assert.equal(res.json().code, 'nichtImUmfang', `${funktion}: ${anfrage.url}`);
    }
  }
});

test('Funktionen im Umfang: die Sperre greift nicht, die Routen antworten wie ohne Umfang', async (t) => {
  const s = await setup(['doppelkopf', ...FUNKTIONEN].join(','));
  t.after(() => s.close());

  for (const { funktion, ...anfrage } of AUFRUFE) {
    const mit = await s.app.inject({ ...anfrage, headers: s.anna('web') });
    assert.notEqual(mit.json()?.code, 'nichtImUmfang', `${funktion}: ${anfrage.url}`);
  }
  for (const url of ['/api/browort', '/api/lernpfad', '/api/manufaktur', '/api/runner/today', '/api/clanwort', '/api/flyingbro']) {
    const res = await s.app.inject({ method: 'GET', url, headers: s.anna('web') });
    assert.equal(res.statusCode, 200, `${url}: ${res.body}`);
  }
});

test('eine Funktion fuer sich: Browort an, Clanwort aus', async (t) => {
  const s = await setup('doppelkopf,browort');
  t.after(() => s.close());

  const browort = await s.app.inject({ method: 'GET', url: '/api/browort', headers: s.anna() });
  const clanwort = await s.app.inject({ method: 'GET', url: '/api/clanwort', headers: s.anna() });
  assert.equal(browort.statusCode, 200, browort.body);
  assert.equal(clanwort.statusCode, 404);
  assert.equal(clanwort.json().code, 'nichtImUmfang');
});

test('ohne Umfang bleibt alles offen — keine Route meldet nichtImUmfang', async (t) => {
  const s = await setup(undefined);
  t.after(() => s.close());

  for (const { funktion, ...anfrage } of AUFRUFE) {
    const res = await s.app.inject({ ...anfrage, headers: s.anna('web') });
    assert.notEqual(res.json()?.code, 'nichtImUmfang', `${funktion}: ${anfrage.url}`);
  }
});

// ---------------------------------------------------------------------------
// Die Sperre: Funktionen, die sich eine Route mit Erlaubtem teilen
// ---------------------------------------------------------------------------

test('ohne Profilbild bleibt /api/me lesbar — gesperrt ist nur das Hochladen', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());

  const me = await s.app.inject({ method: 'GET', url: '/api/me', headers: s.anna() });
  assert.equal(me.statusCode, 200, me.body);
  const hoch = await s.app.inject({ method: 'PATCH', url: '/api/me', headers: s.anna(), payload: { avatar: null } });
  assert.equal(hoch.statusCode, 404);
  assert.equal(hoch.json().code, 'nichtImUmfang');
});

test('ohne Profilbild laesst sich die Sprache trotzdem speichern', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());
  const patch = (payload: object) =>
    s.app.inject({ method: 'PATCH', url: '/api/me', headers: s.anna('app'), payload });

  const sprache = await patch({ sprache: 'en' });
  assert.equal(sprache.statusCode, 200, sprache.body);
  // Zusammen mit einem Bild bleibt es zu, und zwar ganz.
  const beides = await patch({ sprache: 'de', avatar: null });
  assert.equal(beides.statusCode, 404);
  assert.equal(beides.json().code, 'nichtImUmfang');

  const [konto] = await s.db
    .select({ sprache: schema.account.sprache })
    .from(schema.account)
    .where(eq(schema.account.id, s.annaId));
  assert.equal(konto?.sprache, 'en');
});

test('ohne Shop wird mit Muenzen weiter gekauft (Kleiderschrank), nur nicht mit Edelsteinen', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());

  // Der Katalog bleibt lesbar: Kleiderschrank und Sammlung holen ihre Regale dort.
  const regal = await s.app.inject({ method: 'GET', url: '/api/shop', headers: s.anna() });
  assert.equal(regal.statusCode, 200, regal.body);
  for (const plattform of ['web', 'app'] as const) {
    const muenzen = await s.app.inject({
      method: 'POST',
      url: '/api/shop/irgendwas/buy',
      headers: s.anna(plattform),
      payload: { waehrung: 'coins' },
    });
    assert.notEqual(muenzen.json()?.code, 'nichtImUmfang', plattform);
  }
});

test('ohne Geburtstag liegt kein Geschenk bereit, auch nicht am Geburtstag', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());

  // Heute, nur im Jahr 2000 (ein Schaltjahr — auch am 29. Februar gueltig).
  const heute = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
  await s.db
    .update(schema.account)
    .set({ birthday: `2000${heute.slice(4)}` })
    .where(eq(schema.account.id, s.annaId));

  const ohne = await s.app.inject({ method: 'GET', url: '/api/me', headers: s.anna() });
  assert.equal(ohne.json().birthdayRewardClaimable, false);
  const offen = await s.offen.inject({ method: 'GET', url: '/api/me', headers: s.anna() });
  assert.equal(offen.json().birthdayRewardClaimable, true);
});

// ---------------------------------------------------------------------------
// Die Sperre: Nebenrouten der Spiele
// ---------------------------------------------------------------------------

test('ausgeblendetes Spiel: Rangliste, Bestleistungen, Vorgaben, Aussehen und Mememory sind zu', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());

  const anfragen = [
    { method: 'GET', url: '/api/rankings/skat' },
    { method: 'GET', url: '/api/me/bestleistungen/golf' },
    { method: 'GET', url: '/api/games/golf/bestleistungen/bahn-1' },
    { method: 'GET', url: '/api/games/skat/defaults' },
    { method: 'GET', url: '/api/games/skat/aktiv' },
    { method: 'PATCH', url: '/api/me/themes/skat', payload: { cardDeck: 'text' } },
    { method: 'GET', url: '/api/mememory/motive' },
    { method: 'GET', url: '/api/mememory/sammlung' },
    { method: 'GET', url: '/api/mememory/vorschlaege/anzahl' },
  ] as const;
  for (const plattform of ['web', 'app'] as const) {
    for (const anfrage of anfragen) {
      const res = await s.app.inject({ ...anfrage, headers: s.anna(plattform) });
      assert.equal(res.statusCode, 404, `${anfrage.method} ${anfrage.url} (${plattform}): ${res.body}`);
      assert.equal(res.json().code, 'gameNotPlayable', `${anfrage.method} ${anfrage.url}`);
    }
  }

  // Was im Umfang steht, antwortet wie bisher — und ohne Umfang alles.
  const doko = await s.app.inject({ method: 'GET', url: '/api/rankings/doppelkopf', headers: s.anna() });
  assert.equal(doko.statusCode, 200, doko.body);
  const mememory = await s.offen.inject({ method: 'GET', url: '/api/mememory/motive', headers: s.anna() });
  assert.equal(mememory.statusCode, 200, mememory.body);
});

test('die Uebungsrunde des Lernpfads haengt an Doppelkopf, nicht am Lernpfad allein', async (t) => {
  const ohne = await setup('lernpfad,skat');
  t.after(() => ohne.close());
  const zu = await ohne.app.inject({ method: 'POST', url: '/api/lernpfad/uebung', headers: ohne.anna() });
  assert.equal(zu.statusCode, 404, zu.body);
  assert.equal(zu.json().code, 'gameNotPlayable');
  // Die Lektionen selbst bleiben.
  const pfad = await ohne.app.inject({ method: 'GET', url: '/api/lernpfad', headers: ohne.anna() });
  assert.equal(pfad.statusCode, 200, pfad.body);

  const mit = await setup('lernpfad,doppelkopf');
  t.after(() => mit.close());
  const auf = await mit.app.inject({ method: 'POST', url: '/api/lernpfad/uebung', headers: mit.anna() });
  assert.equal(auf.statusCode, 200, auf.body);
  assert.equal(typeof auf.json().tableId, 'string');
});

test('Profilstatistiken zeigen je Spiel nur den Umfang, die Summen bleiben ueber alle', async (t) => {
  const s = await setup('doppelkopf');
  t.after(() => s.close());

  await s.db.insert(schema.accountGameStat).values([
    { accountId: s.annaId, gameId: 'doppelkopf', trophies: 30, parties: 3, wins: 1 },
    { accountId: s.annaId, gameId: 'wizard', trophies: 12, parties: 2, wins: 2 },
  ]);

  const me = await s.app.inject({ method: 'GET', url: '/api/me', headers: s.anna() });
  assert.deepEqual((me.json().stats as { gameId: string }[]).map((z) => z.gameId), ['doppelkopf']);

  const profil = await s.app.inject({ method: 'GET', url: `/api/players/${s.annaId}`, headers: s.ben() });
  assert.equal(profil.statusCode, 200, profil.body);
  assert.deepEqual((profil.json().ranking as { gameId: string }[]).map((z) => z.gameId), ['doppelkopf']);
  // Erspielt ist erspielt: Die Summe rechnet Zauberer mit.
  assert.equal(profil.json().totals.trophies, 42);

  // Ohne Umfang wie bisher.
  const offen = await s.offen.inject({ method: 'GET', url: '/api/me', headers: s.anna() });
  assert.equal((offen.json().stats as unknown[]).length, 2);
});


// ---------------------------------------------------------------------------
// Die Sperre: welche Routen sie ueberhaupt trifft
// ---------------------------------------------------------------------------

/**
 * Alle Routen des Servers als `METHODE muster`, gelesen aus `printRoutes`.
 * Fastify druckt einen Baum, dessen Knoten nur das Stueck NACH dem Elternteil
 * tragen (`/api/auth/reset` und darunter `-request`); hier wird er wieder zu
 * vollen Mustern zusammengesetzt. Jede Stufe ist vier Zeichen breit.
 */
function alleRouten(app: { printRoutes(o: { commonPrefix: boolean }): string }): string[] {
  const pfad: string[] = [];
  const routen: string[] = [];
  for (const zeile of app.printRoutes({ commonPrefix: false }).split('\n')) {
    const treffer = /^((?:[│ ] {3})*)[├└]── (.*?)(?: \(([^)]*)\))?$/.exec(zeile);
    if (!treffer) continue;
    const tiefe = treffer[1]!.length / 4;
    pfad.length = tiefe;
    pfad.push(treffer[2]!);
    for (const methode of (treffer[3] ?? '').split(', ').filter((m) => m && m !== 'HEAD')) {
      routen.push(`${methode} ${pfad.join('')}`);
    }
  }
  return routen;
}

test('die Spielsperre trifft genau diese Routen mit :gameId — eine neue muss hier bewusst dazu', async (t) => {
  /*
   * Der Haken sperrt JEDE Route, deren Muster ein `:gameId` traegt, sobald das
   * Spiel nicht im Umfang steht. Das ist gewollt (Ranglisten, Bestleistungen
   * … eines ausgeblendeten Spiels), trifft aber auch eine kuenftige Route, die
   * ihren Parameter nur zufaellig so nennt. Diese Liste zwingt dazu, bei einer
   * neuen Route einmal hinzusehen, statt es erst auf der Produktion zu merken.
   */
  const s = await setup('doppelkopf');
  t.after(() => s.close());
  const routen = alleRouten(s.app);
  // Erst pruefen, dass das Lesen ueberhaupt etwas findet — sonst waere die
  // Liste unten auch dann „gleich", wenn sich das Druckformat aendert.
  assert.ok(routen.includes('GET /api/me'), routen.slice(0, 20).join('\n'));
  assert.ok(routen.length > 100, String(routen.length));

  assert.deepEqual(routen.filter((r) => r.includes(':gameId')).sort(), [
    'GET /api/games/:gameId/aktiv',
    'GET /api/games/:gameId/bestleistungen/:inhaltId',
    'GET /api/games/:gameId/defaults',
    // Die Spielarten eines ausgeblendeten Spiels braucht niemand.
    'GET /api/games/:gameId/spielarten',
    'GET /api/me/bestleistungen/:gameId',
    'GET /api/rankings/:gameId',
    // Die Suche haengt ohnehin am Spiel (requireSpielbar). Das Abbrechen geht
    // mit zu: Wer beim Deploy gerade sucht, sitzt an einem wartenden Tisch
    // (suche/vermittlung.ts) und verlaesst ihn ueber die Tischrouten, die
    // keine Spielkennung tragen.
    'GET /api/suche/:gameId',
    'PATCH /api/me/themes/:gameId',
    'POST /api/games/:gameId/vote',
    'POST /api/suche/:gameId',
    'POST /api/suche/:gameId/abbrechen',
  ]);
});

test('ohne Profilbild bleiben die anderen Wege an /api/me offen — Konto loeschen eingeschlossen', async (t) => {
  /*
   * `profilbild` sperrt nur `PATCH /api/me`. An demselben Muster haengt auch
   * `DELETE /api/me` (Konto loeschen, Pflicht in beiden Stores): Faellt die
   * Methodenangabe in FUNKTION_ZU_ROUTE einmal weg, waere es mitgesperrt.
   */
  const s = await setup('doppelkopf');
  t.after(() => s.close());
  assert.ok(alleRouten(s.app).includes('DELETE /api/me'));
  const loeschen = await s.app.inject({ method: 'DELETE', url: '/api/me', headers: s.anna(), payload: {} });
  assert.notEqual(loeschen.json()?.code, 'nichtImUmfang', loeschen.body);
});

// ---------------------------------------------------------------------------
// Die Zeile fuer den Release (docs/APP-RELEASE.md)
// ---------------------------------------------------------------------------

/** Genau die Zeile aus docs/APP-RELEASE.md — aendert sie sich dort, hier mit. */
const RELEASE =
  'doppelkopf,skat,filler,brochess,kartenmanufaktur,browort,clanwort,lernpfad,abstimmung,mehrkampf,' +
  'schafkopf,romme,maumau,schwimmen,backgammon,bauernskat,phase10,dreckbro';
/**
 * Die angekuendigten Titel der Zeile — alle mit Stimme unter „Kommt bald".
 * Ohne `mehrkampf` seit dem 28.11.2026: Er ist als BroweG-Bock spielbar
 * (src/bock/) und steht nicht mehr in der Spielliste.
 */
const RELEASE_BALD = ['backgammon', 'phase10', 'romme', 'schafkopf'];

test('die Release-Zeile kennt der Start ganz — keine Kennung wird als unbekannt gemeldet', () => {
  /*
   * Mit denselben Kennungen wie index.ts. Bis zum 27.10.2026 meldete der Start
   * `mehrkampf` als unbekannt: Der Modus haengte allein an `abstimmung`.
   */
  const { umfang, unbekannt } = umfangAusUmgebung(RELEASE, umfangKennungen());
  assert.deepEqual(unbekannt, []);
  assert.equal(umfang.frei.size, 18);
  assert.match(umfangZeile(umfang, unbekannt), /^Umfang \(18\): abstimmung, backgammon, /);
  assert.equal(umfangZeile(ALLES, []), 'Umfang: alles an (UMFANG nicht gesetzt, wie staging)');
  assert.match(umfangZeile(lies('skat,mau-mau').umfang, ['mau-mau']), /; UMFANG unbekannt: mau-mau$/);
});

test('mit der Release-Zeile: acht Spiele spielbar, vier Titel mit Stimme — auf Webseite und App', async (t) => {
  const s = await setup(RELEASE);
  t.after(() => s.close());

  for (const plattform of ['web', 'app'] as const) {
    const liste = (await s.app.inject({ method: 'GET', url: '/api/games', headers: s.anna(plattform) })).json() as {
      id: string; availability: string; abstimmbar: boolean;
    }[];
    const spielbar = liste.filter((g) => g.availability === 'playable').map((g) => g.id).sort();
    assert.deepEqual(spielbar, ['bauernskat', 'brochess', 'doppelkopf', 'dreckbro', 'filler', 'maumau', 'schwimmen', 'skat'], plattform);
    const bald = liste.filter((g) => g.availability === 'preview');
    assert.deepEqual(bald.map((g) => g.id).sort(), RELEASE_BALD, plattform);
    for (const titel of bald) {
      assert.equal(titel.abstimmbar, true, `${titel.id} (${plattform})`);
      const res = await s.app.inject({ method: 'POST', url: `/api/games/${titel.id}/vote`, headers: s.anna(plattform) });
      assert.equal(res.statusCode, 200, `${titel.id} (${plattform}): ${res.body}`);
    }
    // Was nicht in der Zeile steht, ist weg — auch die Stimme dafuer.
    for (const id of ['werwolf', 'prosubway', 'wizard']) {
      const res = await s.app.inject({ method: 'POST', url: `/api/games/${id}/vote`, headers: s.anna(plattform) });
      assert.equal(res.statusCode, 404, `${id} (${plattform})`);
    }
  }
});

test('die Release-Zeile ohne `abstimmung`: keine Stimme, kein Mehrkampf', async (t) => {
  const ohne = RELEASE.split(',').filter((k) => k !== 'abstimmung').join(',');
  const s = await setup(ohne);
  t.after(() => s.close());

  for (const plattform of ['web', 'app'] as const) {
    const liste = (await s.app.inject({ method: 'GET', url: '/api/games', headers: s.anna(plattform) })).json() as { id: string }[];
    assert.equal(liste.find((g) => g.id === 'mehrkampf'), undefined, plattform);
    for (const id of ['schafkopf', 'mehrkampf']) {
      const res = await s.app.inject({ method: 'POST', url: `/api/games/${id}/vote`, headers: s.anna(plattform) });
      assert.equal(res.statusCode, 404, `${id} (${plattform})`);
      assert.equal(res.json().code, 'nichtImUmfang', `${id} (${plattform})`);
    }
  }
});

test('der Mehrkampf braucht seine eigene Kennung — `abstimmung` allein reicht nicht', async (t) => {
  const s = await setup('doppelkopf,abstimmung');
  t.after(() => s.close());
  const liste = (await s.app.inject({ method: 'GET', url: '/api/games', headers: s.anna('web') })).json() as { id: string }[];
  assert.equal(liste.find((g) => g.id === 'mehrkampf'), undefined);
  const res = await s.app.inject({ method: 'POST', url: '/api/games/mehrkampf/vote', headers: s.anna('web') });
  assert.equal(res.statusCode, 404);
  assert.equal(res.json().code, 'gameNotPlayable');
});
