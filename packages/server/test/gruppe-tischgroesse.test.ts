/**
 * Der Regelsatz einer Gruppe wird mit der Tischgröße geprüft, die der Start
 * wirklich baut (02.01.2027). Vorher galt der kleinste erlaubte Tisch: Sieben
 * Startkarten bei Mau-Mau gingen durch, und der Vierertisch der Suche
 * scheiterte erst nach dem Countdown.
 */

import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';

import { STANDARD_REGELN } from '@brauweg/game-maumau';

import { createSession } from '../src/auth/service.js';
import { GruppenDienst, type Abruf, type GruppenSicht } from '../src/gruppe/dienst.js';
import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { Vermittlung } from '../src/suche/vermittlung.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

type Konto = { authorization: string };

async function setup(t: TestContext) {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0, interludeMaxMs: 0, phaseMaxMs: 5 });
  const vermittlung = new Vermittlung(ctx.db, runtime);
  const gruppe = new GruppenDienst(ctx.db, runtime, { vermittlung });
  const app = await buildApp({ db: ctx.db, runtime, gruppe, vermittlung, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  t.after(async () => {
    await app.close();
    runtime.shutdown?.();
  });
  const konten: Konto[] = [];
  for (const name of ['Anna', 'Bert', 'Cara', 'Dora']) {
    const { accountId } = await createVerifiedAccount(ctx, name);
    konten.push({ authorization: `Bearer ${await createSession(ctx.auth, accountId)}` });
  }
  const [anna, bert, cara, dora] = konten as [Konto, Konto, Konto, Konto];
  const rufe = (wer: Konto, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: wer, ...(payload ? { payload } : {}) });
  const waehle = (startKarten: number, auffuellen?: 'bots' | 'online' | 'keine', sitze?: number) =>
    rufe(anna, 'PUT', '/api/gruppe/modus', { spiel: 'maumau', art: null, config: { ...STANDARD_REGELN, startKarten }, ...(auffuellen ? { auffuellen } : {}), ...(sitze ? { sitze } : {}) });
  const beitreten = async (...wer: Konto[]) => {
    const { code } = (await rufe(anna, 'POST', '/api/gruppe/code')).json() as { code: string };
    for (const k of wer) assert.equal((await rufe(k, 'POST', `/api/gruppe/beitreten/${code}`)).statusCode, 200);
  };
  const stand = async () => ((await rufe(anna, 'GET', '/api/gruppe')).json() as Abruf).gruppe;
  return { rufe, waehle, beitreten, stand, anna, bert, cara, dora };
}

function abgelehnt(antwort: { statusCode: number; body: string }): void {
  assert.equal(antwort.statusCode, 400, antwort.body);
  assert.match(antwort.body, /ruleSetInvalid/);
}

test('online allein: geprüft wird der Vierertisch der Suche', async (t) => {
  const a = await setup(t);
  abgelehnt(await a.waehle(7, 'online'));
  const ok = await a.waehle(6, 'online');
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(((ok.json() as GruppenSicht).modus.config as { startKarten: number }).startKarten, 6);
  // Gewählte Plätze gelten nur mit Bots, die Suche kennt sie nicht.
  abgelehnt(await a.waehle(7, 'online', 2));
});

test('mit Bots zählen die gewählten Plätze, ohne Wahl der Vierertisch', async (t) => {
  const a = await setup(t);
  assert.equal((await a.waehle(7, 'bots', 2)).statusCode, 200);
  abgelehnt(await a.waehle(7, 'bots', 4));
  abgelehnt(await a.waehle(6, 'bots', 5));
  assert.equal((await a.waehle(5, 'bots', 5)).statusCode, 200);
  abgelehnt(await a.waehle(7, 'bots'));
});

test('„Nur wir“ zählt die Gruppe, und ohne Angabe bleibt es beim kleinsten Tisch', async (t) => {
  const a = await setup(t);
  await a.beitreten(a.bert, a.cara);
  assert.equal((await a.waehle(7, 'keine')).statusCode, 200);
  assert.equal((await a.waehle(7)).statusCode, 200);
  abgelehnt(await a.waehle(7, 'online'));
});

test('der Start lehnt vor dem Countdown ab, wenn das Auffüllen seit der Wahl gewechselt hat', async (t) => {
  const a = await setup(t);
  await a.beitreten(a.bert);
  assert.equal((await a.waehle(7, 'keine')).statusCode, 200);
  assert.equal((await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true })).statusCode, 200);
  abgelehnt(await a.rufe(a.anna, 'POST', '/api/gruppe/start', { auffuellen: 'online', countdown: true }));
  const danach = await a.stand();
  assert.equal(danach?.countdownRest ?? null, null, 'kein Countdown');
  assert.equal(danach?.suche ?? null, null, 'keine Suche');

  const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { auffuellen: 'keine' });
  assert.equal(start.statusCode, 200, start.body);
  assert.ok((start.json() as GruppenSicht).tisch, 'zu zweit mit sieben Karten geht');
});

test('sind alle bereit, läuft kein Countdown an, wenn die Gruppe seit der Wahl zu groß geworden ist', async (t) => {
  const a = await setup(t);
  const bereit = async (wer: Konto) => (await a.rufe(wer, 'POST', '/api/gruppe/bereit', { bereit: true })).json() as GruppenSicht;
  await a.beitreten(a.bert, a.cara);
  assert.equal((await a.waehle(7, 'keine')).statusCode, 200);
  await a.beitreten(a.dora);
  for (const wer of [a.anna, a.bert, a.cara]) await bereit(wer);
  const danach = await bereit(a.dora);
  assert.equal(danach.countdownRest, null, '4 × 7 Karten gibt es nicht');
  assert.ok(danach.startFehler, 'die Gruppe erfährt den Grund gleich');
  assert.ok(danach.mitglieder.every((m) => !m.bereit), 'die Zusagen sind verfallen');

  // Mit sechs Karten geht derselbe Tisch.
  assert.equal((await a.waehle(6, 'keine')).statusCode, 200);
  for (const wer of [a.anna, a.bert, a.cara]) await bereit(wer);
  assert.equal((await bereit(a.dora)).countdownRest! > 0, true);
});
