/**
 * Lobby (Tom, 27.12.2026): Alle melden sich bereit, auch wer führt; Vorschläge
 * der anderen; Freundescode. Über die echten Endpunkte.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { APP_ORIGIN, buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { GruppenDienst, type Abruf, type GruppenSicht } from '../src/gruppe/dienst.js';
import { Vermittlung } from '../src/suche/vermittlung.js';
import { ALLES, type Umfang } from '../src/umfang.js';
import { tableRules } from '../src/tables/service.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

type Konto = { id: string; kopf: Record<string, string> };

async function setup(umfang?: Umfang) {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0, interludeMaxMs: 0, phaseMaxMs: 5 });
  let zeit = Date.now();
  const vermittlung = new Vermittlung(ctx.db, runtime, { jetzt: () => zeit });
  const gruppe = new GruppenDienst(ctx.db, runtime, { jetzt: () => zeit, vermittlung });
  const app = await buildApp({ db: ctx.db, runtime, gruppe, vermittlung, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30, ...(umfang ? { umfang } : {}) });
  const konten: Konto[] = [];
  for (const name of ['Anna', 'Bert', 'Cara']) {
    const { accountId } = await createVerifiedAccount(ctx, name);
    konten.push({ id: accountId, kopf: { authorization: `Bearer ${await createSession(ctx.auth, accountId)}` } });
  }
  const [anna, bert, cara] = konten as [Konto, Konto, Konto];
  const rufe = (wer: Konto, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: wer.kopf, ...(payload ? { payload } : {}) });
  const stand = async (wer: Konto): Promise<GruppenSicht> => ((await rufe(wer, 'GET', '/api/gruppe')).json() as Abruf).gruppe!;
  const zusammen = async (...wer: Konto[]) => {
    const { code } = (await rufe(anna, 'POST', '/api/gruppe/code')).json() as { code: string };
    for (const k of wer) assert.equal((await rufe(k, 'POST', `/api/gruppe/beitreten/${code}`)).statusCode, 200);
    assert.equal((await rufe(anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat', auffuellen: 'bots' })).statusCode, 200);
    return code;
  };
  const bereit = async (wer: Konto, an = true) => (await rufe(wer, 'POST', '/api/gruppe/bereit', { bereit: an })).json() as GruppenSicht;
  return {
    ctx, anna, bert, cara, rufe, stand, zusammen, bereit,
    spule: (ms: number) => { zeit += ms; },
    close: async () => { await app.close(); runtime.shutdown?.(); },
  };
}

const zusagen = (s: GruppenSicht) => s.mitglieder.map((m) => m.bereit);

test('niemand ist von selbst bereit; sind alle bereit, läuft der Countdown und startet', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert);
  assert.deepEqual(zusagen(await a.stand(a.anna)), [false, false]);
  assert.equal((await a.bereit(a.anna)).countdownRest, null);
  assert.equal((await a.bereit(a.bert)).countdownRest, 5000);
  a.spule(5000);
  const s = await a.stand(a.bert);
  assert.equal(s.tisch?.gameId, 'skat');
  assert.deepEqual(zusagen(s), [false, false], 'nach dem Start fragt die nächste Runde neu');
});

test('Zurücknehmen und Abbrechen halten den Countdown an', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert);
  await a.bereit(a.anna);
  await a.bereit(a.bert);
  const weg = await a.bereit(a.bert, false);
  assert.equal(weg.countdownRest, null);
  assert.deepEqual(zusagen(weg), [true, false]);
  a.spule(10_000);
  assert.equal((await a.stand(a.anna)).tisch, null);
  await a.bereit(a.bert);
  const ab = (await a.rufe(a.anna, 'POST', '/api/gruppe/countdown/abbrechen')).json() as GruppenSicht;
  assert.deepEqual(zusagen(ab), [false, true]);
});

test('App 1.3: Der Start-Aufruf der Führung ist ihre Zusage und startet, wenn die anderen bereit sind', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert);
  const start = () => a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', art: null, auffuellen: 'bots', countdown: true });
  // Bert fehlt noch: nur gemerkt, ohne Fehler und ohne alten Tisch.
  const frueh = (await start()).json() as GruppenSicht;
  assert.equal(frueh.countdownRest, null);
  assert.equal(frueh.tisch, null);
  assert.equal((await a.bereit(a.bert)).countdownRest, 5000);
  a.spule(5000);
  assert.equal((await a.stand(a.anna)).tisch?.gameId, 'skat');
  // Nächste Runde in der anderen Reihenfolge: erst Bert, dann drückt die Führung „Spielen“.
  await a.bereit(a.bert);
  assert.equal(((await start()).json() as GruppenSicht).countdownRest, 5000);
});

test('Wechsel, Beitritt, Austritt und Chefwechsel lassen keine Runde loslaufen', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const code = await a.zusammen(a.bert);
  await a.bereit(a.bert);
  const gewechselt = (await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'doppelkopf', auffuellen: 'bots' })).json() as GruppenSicht;
  assert.deepEqual(zusagen(gewechselt), [false, false]);
  await a.bereit(a.bert);
  const gleich = (await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'doppelkopf', auffuellen: 'bots' })).json() as GruppenSicht;
  assert.deepEqual(zusagen(gleich), [false, true], 'dieselbe Wahl noch einmal ändert nichts');
  await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`);
  assert.equal((await a.bereit(a.anna)).countdownRest, null, 'die Neue ist nicht bereit');
  await a.rufe(a.cara, 'POST', '/api/gruppe/verlassen');
  assert.deepEqual(zusagen(await a.stand(a.anna)), [false, false]);
  await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.bereit(a.bert);
  await a.bereit(a.cara);
  await a.rufe(a.anna, 'POST', '/api/gruppe/verlassen');
  const neu = await a.stand(a.bert);
  assert.equal(neu.fuehrt, a.bert.id);
  assert.deepEqual(zusagen(neu), [false, false]);
  a.spule(10_000);
  assert.equal((await a.stand(a.bert)).tisch, null);
});

test('Vorschlag: nur die Führung übernimmt, die Einstellungen kommen vollständig an, die Zusagen verfallen erst dann', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert, a.cara);
  const arten = (await a.rufe(a.anna, 'GET', '/api/games/doppelkopf/spielarten')).json().spielarten;
  const config = { ...arten[0].config, countPoints: !arten[0].config.countPoints };
  await a.bereit(a.cara);
  const wunsch = { spiel: 'doppelkopf', art: arten[0].id, config, auffuellen: 'bots' };
  assert.equal((await a.rufe(a.anna, 'PUT', '/api/gruppe/vorschlag', wunsch)).statusCode, 400, 'die Führung wählt direkt');
  const s = (await a.rufe(a.bert, 'PUT', '/api/gruppe/vorschlag', wunsch)).json() as GruppenSicht;
  const v = s.mitglieder[1]!.vorschlag!;
  assert.equal(s.modus.spiel, 'skat', 'vorgeschlagen ist noch nicht gewählt');
  assert.deepEqual(zusagen(s), [false, false, true]);
  assert.equal((await a.rufe(a.cara, 'POST', `/api/gruppe/vorschlag/${a.bert.id}/uebernehmen`, { nr: v.nr })).statusCode, 403);
  const fremd = await a.rufe(a.anna, 'POST', `/api/gruppe/vorschlag/${a.bert.id}/uebernehmen`, { nr: v.nr + 1 });
  assert.equal(fremd.statusCode, 404);
  const ja = (await a.rufe(a.anna, 'POST', `/api/gruppe/vorschlag/${a.bert.id}/uebernehmen`, { nr: v.nr })).json() as GruppenSicht;
  assert.equal(ja.modus.spiel, 'doppelkopf');
  assert.equal(ja.modus.art, arten[0].id);
  assert.deepEqual(ja.modus.config, config);
  assert.equal(ja.mitglieder[1]!.vorschlag, undefined);
  assert.deepEqual(zusagen(ja), [false, false, false]);
  for (const k of [a.anna, a.bert, a.cara]) await a.bereit(k);
  a.spule(5000);
  assert.deepEqual(await tableRules(a.ctx.db, (await a.stand(a.anna)).tisch!.id), config);
});

test('Vorschlag verfällt bei Rücknahme, Ablehnung, Austritt und Rundenstart; Außenstehende dürfen nicht', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  assert.equal((await a.rufe(a.cara, 'PUT', '/api/gruppe/vorschlag', { spiel: 'skat' })).statusCode, 404);
  const code = await a.zusammen(a.bert, a.cara);
  const vor = async (k: Konto) => ((await a.rufe(k, 'PUT', '/api/gruppe/vorschlag', { spiel: 'doppelkopf' })).json() as GruppenSicht);
  await vor(a.bert);
  const weg = (await a.rufe(a.bert, 'POST', '/api/gruppe/vorschlag/zuruecknehmen')).json() as GruppenSicht;
  assert.equal(weg.mitglieder[1]!.vorschlag, undefined);
  const nr = (await vor(a.bert)).mitglieder[1]!.vorschlag!.nr;
  await a.rufe(a.anna, 'POST', `/api/gruppe/vorschlag/${a.bert.id}/ablehnen`, { nr });
  assert.equal((await a.stand(a.bert)).vorschlagAbgelehnt, nr);
  assert.equal((await a.stand(a.cara)).vorschlagAbgelehnt, undefined);
  await vor(a.cara);
  await a.rufe(a.cara, 'POST', '/api/gruppe/verlassen');
  await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`);
  assert.equal((await a.stand(a.cara)).mitglieder.some((m) => m.vorschlag), false);
  await vor(a.bert);
  for (const k of [a.anna, a.bert, a.cara]) await a.bereit(k);
  a.spule(5000);
  assert.equal((await a.stand(a.bert)).mitglieder.some((m) => m.vorschlag), false);
});

test('Vorschlag für ein zu kleines Spiel bleibt stehen und nennt den Grund', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert, a.cara);
  const nr = ((await a.rufe(a.bert, 'PUT', '/api/gruppe/vorschlag', { spiel: 'brochess' })).json() as GruppenSicht).mitglieder[1]!.vorschlag!.nr;
  const s = (await a.rufe(a.anna, 'POST', `/api/gruppe/vorschlag/${a.bert.id}/uebernehmen`, { nr })).json() as GruppenSicht;
  assert.equal(s.mitglieder[1]!.vorschlag?.hindernis, 'gruppeZuGross');
  assert.equal(s.modus.spiel, 'skat');
});

test('Freundescode: fest, ohne Kontokennung; Anfrage per Code, beidseitig sind sie Freunde; blockiert wie unbekannt', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const code = async (k: Konto) => ((await a.rufe(k, 'GET', '/api/friends/code')).json() as { code: string }).code;
  const anna = await code(a.anna);
  assert.match(anna, /^[A-HJ-KM-NP-Z2-9]{8}$/);
  assert.equal(await code(a.anna), anna);
  assert.ok(!a.anna.id.toUpperCase().replace(/-/g, '').includes(anna));
  const an = (k: Konto, c: string) => a.rufe(k, 'POST', '/api/friends/code', { code: c });
  const erst = await an(a.bert, ` ${anna.slice(0, 4).toLowerCase()}-${anna.slice(4)} `);
  assert.deepEqual(erst.json(), { status: 'pending', name: 'Anna' });
  assert.equal((await an(a.anna, await code(a.bert))).json().status, 'accepted');
  assert.equal((await an(a.anna, anna)).statusCode, 400);
  const unbekannt = await an(a.cara, 'ZZZZZZZZ');
  assert.equal((await a.rufe(a.anna, 'POST', `/api/players/${a.cara.id}/block`)).statusCode, 200);
  const blockiert = await an(a.cara, anna);
  assert.equal(blockiert.statusCode, unbekannt.statusCode);
  assert.deepEqual(blockiert.json(), unbekannt.json());
});

/** Dasselbe Konto, aber aus der App gerufen: Die Plattform hängt allein an der Herkunft. */
const inDerApp = (k: Konto): Konto => ({ ...k, kopf: { ...k.kopf, origin: APP_ORIGIN } });

test('Zusage aus der App: Ein Ziel zählt, nicht das gesperrte Spiel von davor', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert);
  const bert = inDerApp(a.bert);
  assert.equal((await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'easypoker', auffuellen: 'bots' })).statusCode, 200);
  assert.equal((await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' })).statusCode, 200);
  const zusage = await a.rufe(bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  assert.equal(zusage.statusCode, 200, zusage.body);
  assert.deepEqual(zusagen(await a.stand(a.anna)), [false, true]);
  // Und die Runde geht wirklich los: zum Schuhkarton, nicht an einen Pokertisch.
  assert.equal((await a.bereit(a.anna)).countdownRest, 5000);
  a.spule(5000);
  const los = await a.stand(bert);
  assert.equal(los.ausflug?.ziel, 'schuhkarton');
  assert.equal(los.tisch, null);
});

test('Zusage aus der App: Ohne Ziel bleibt ein gesperrtes Spiel gesperrt, auch nach abgewähltem Ziel', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert);
  const abgelehnt = async () => {
    const r = await a.rufe(inDerApp(a.bert), 'POST', '/api/gruppe/bereit', { bereit: true });
    assert.equal(r.statusCode, 404, r.body);
    assert.match(r.body, /gameNotPlayable/);
    assert.deepEqual(zusagen(await a.stand(a.anna)), [false, false]);
  };
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'easypoker', auffuellen: 'bots' });
  await abgelehnt();
  await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' });
  await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: null });
  await abgelehnt();
});

test('Start aus der App ohne Rumpf: Das gesperrte Spiel hinter dem Ziel bleibt gesperrt', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  // Allein in der Gruppe: Ohne die Freigabe stünde hier sofort ein Pokertisch.
  await a.zusammen();
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'easypoker', auffuellen: 'bots' });
  assert.equal((await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' })).statusCode, 200);
  const r = await a.rufe(inDerApp(a.anna), 'POST', '/api/gruppe/start');
  assert.equal(r.statusCode, 404, r.body);
  assert.match(r.body, /gameNotPlayable/);
  assert.equal((await a.stand(a.anna)).tisch, null);
});

/** Bert schlägt im Web vor, Anna führt und übernimmt von `anna` aus. */
async function uebernimm(a: Awaited<ReturnType<typeof setup>>, anna: Konto, spiel: string): Promise<GruppenSicht> {
  const vorschlag = await a.rufe(a.bert, 'PUT', '/api/gruppe/vorschlag', { spiel });
  assert.equal(vorschlag.statusCode, 200, vorschlag.body);
  const nr = (vorschlag.json() as GruppenSicht).mitglieder[1]!.vorschlag!.nr;
  return (await a.rufe(anna, 'POST', `/api/gruppe/vorschlag/${a.bert.id}/uebernehmen`, { nr })).json() as GruppenSicht;
}

test('Raid-Vorschlag aus dem Web: Die Führung in der App kann ihn nicht übernehmen, im Web schon', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await a.zusammen(a.bert);
  const inApp = await uebernimm(a, inDerApp(a.anna), 'raid');
  assert.equal(inApp.mitglieder[1]!.vorschlag?.hindernis, 'spielGesperrt');
  assert.equal(inApp.ziel ?? null, null);
  const imWeb = await uebernimm(a, a.anna, 'raid');
  assert.equal(imWeb.ziel, 'raid');
  assert.equal(imWeb.mitglieder[1]!.vorschlag, undefined);
  // Selbst vorschlagen geht aus der App auch nicht, wählen durch die Führung im Web dagegen weiter.
  const ausApp = await a.rufe(inDerApp(a.bert), 'PUT', '/api/gruppe/vorschlag', { spiel: 'raid' });
  assert.equal(ausApp.statusCode, 404, ausApp.body);
  assert.match(ausApp.body, /gameNotPlayable/);
  assert.equal((await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'raid' })).statusCode, 200);
});

test('Schuhkarton-Vorschlag: In der App erst mit offenem Türchen', async (t) => {
  let tag = 9;
  const kalender = { tueren: [{ tag: 1, spiel: 'skat' }, { tag: 10, spiel: 'schuhkarton' }], heute: () => ({ jahr: 2026, monat: 12, tag }) };
  const a = await setup({ ...ALLES, kalender });
  t.after(() => a.close());
  await a.zusammen(a.bert);
  const zu = await uebernimm(a, inDerApp(a.anna), 'schuhkarton');
  assert.equal(zu.mitglieder[1]!.vorschlag?.hindernis, 'spielGesperrt');
  assert.equal(zu.ziel ?? null, null);
  tag = 10;
  const offen = await uebernimm(a, inDerApp(a.anna), 'schuhkarton');
  assert.equal(offen.ziel, 'schuhkarton');
});
