/**
 * Die Gruppe der neuen Startseite (src/gruppe/): einladen (nur Freunde),
 * per Code beitreten (auch ohne Freundschaft), bereit, Emotes, Modus und der
 * gemeinsame Start an EINEM Tisch — über die echten Endpunkte.
 */

import { test } from 'node:test';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { IceGateway } from '../src/realtime/ice.js';
import { TanksOnlineGateway } from '../src/realtime/tanks-online.js';
import type { ArenaReservieren } from '../src/gruppe/dienst.js';
import assert from 'node:assert/strict';

import { rundenWahl } from '../src/suche/vermittlung.js';
import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { createSession } from '../src/auth/service.js';
import { ABGANG_MS, GruppenDienst, type Abruf, type GruppenSicht } from '../src/gruppe/dienst.js';
import { tableBotLevel, tableWithSeats, tableRules } from '../src/tables/service.js';
import { Vermittlung } from '../src/suche/vermittlung.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';
import * as schema from '../src/db/schema.js';
import { tarnungSetzen } from '../src/tarnname.js';

async function setup(arenaReservieren?: ArenaReservieren) {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0, interludeMaxMs: 0, phaseMaxMs: 5 });
  let zeit = Date.now();
  const vermittlung = new Vermittlung(ctx.db, runtime, { jetzt: () => zeit });
  const gruppe = new GruppenDienst(ctx.db, runtime, { jetzt: () => zeit, vermittlung, arenaReservieren });
  const app = await buildApp({ db: ctx.db, runtime, gruppe, vermittlung, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30 });
  const konten: { id: string; kopf: Record<string, string> }[] = [];
  for (const name of ['Anna', 'Bert', 'Cara']) {
    const { accountId } = await createVerifiedAccount(ctx, name);
    const token = await createSession(ctx.auth, accountId);
    konten.push({ id: accountId, kopf: { authorization: `Bearer ${token}` } });
  }
  const [anna, bert, cara] = konten as [(typeof konten)[number], (typeof konten)[number], (typeof konten)[number]];
  const rufe = async (wer: { kopf: Record<string, string> }, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: wer.kopf, ...(payload ? { payload } : {}) });
  return {
    ctx,
    app,
    vermittlung,
    anna,
    bert,
    cara,
    rufe,
    spule: (ms: number) => {
      zeit += ms;
    },
    close: async () => {
      await app.close();
      runtime.shutdown?.();
    },
  };
}

async function befreunden(a: Awaited<ReturnType<typeof setup>>, x: { id: string; kopf: Record<string, string> }, y: { id: string; kopf: Record<string, string> }) {
  assert.equal((await a.rufe(x, 'POST', `/api/friends/${y.id}/request`)).statusCode, 200);
  assert.equal((await a.rufe(y, 'POST', `/api/friends/${x.id}/accept`)).statusCode, 200);
}

test('einladen, annehmen, bereit, Emote — und nur Freunde lassen sich einladen', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await befreunden(a, a.anna, a.bert);

  // Allein: keine Gruppe, aber Bert steht online in der Freundesliste, sobald er nachfragt.
  await a.rufe(a.bert, 'GET', '/api/gruppe');
  const allein = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(allein.gruppe, null);
  assert.deepEqual(allein.freunde.map((f) => [f.name, f.online]), [['Bert', true]]);

  // Cara ist keine Freundin: abgewiesen.
  assert.equal((await a.rufe(a.anna, 'POST', `/api/gruppe/einladen/${a.cara.id}`)).statusCode, 403);

  const nachEinladen = (await a.rufe(a.anna, 'POST', `/api/gruppe/einladen/${a.bert.id}`)).json() as Abruf;
  assert.equal(nachEinladen.gruppe?.fuehrt, a.anna.id, 'wer einlädt, führt');

  const beiBert = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(beiBert.einladungen.length, 1);
  assert.equal(beiBert.einladungen[0]!.von.name, 'Anna');

  const drin = (await a.rufe(a.bert, 'POST', `/api/gruppe/einladung/${beiBert.einladungen[0]!.id}/annehmen`)).json() as Abruf;
  assert.deepEqual(drin.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Bert']);
  assert.equal(drin.gruppe?.mitglieder[1]!.bereit, false, 'wer beitritt, ist noch nicht bereit');

  const bereit = (await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true })).json() as GruppenSicht;
  assert.equal(bereit.mitglieder[1]!.bereit, true);

  const emote = (await a.rufe(a.bert, 'POST', '/api/gruppe/emote', { emote: 'tanzen' })).json() as GruppenSicht;
  const beiAnna = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(beiAnna.gruppe?.mitglieder[1]!.emote, emote.mitglieder[1]!.emote, 'Anna sieht Berts Emote');
  assert.equal(beiAnna.gruppe?.mitglieder[1]!.emote?.art, 'tanzen');
});

test('per Code beitreten geht auch ohne Freundschaft; wer führt, geht weiter an den Nächsten', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  assert.match(code, /^[A-Z0-9]{5}$/);

  const drin = (await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code.toLowerCase()}`)).json() as Abruf;
  assert.deepEqual(drin.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Cara']);

  // Nur wer führt, wählt den Modus.
  assert.equal((await a.rufe(a.cara, 'PUT', '/api/gruppe/modus', { spiel: 'skat' })).statusCode, 403);

  assert.equal((await a.rufe(a.anna, 'POST', '/api/gruppe/verlassen')).statusCode, 200);
  // Allein übrig: Cara steht wieder ohne Gruppe da.
  const cara = (await a.rufe(a.cara, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(cara.gruppe, null);
});

test('Göttingen Raid als Gruppenwahl: alle sehen das Ziel, der Start schickt alle hin', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  // Nur wer führt, wählt und startet.
  assert.equal((await a.rufe(a.bert, 'PUT', '/api/gruppe/ziel', { ziel: 'raid' })).statusCode, 403);
  const gewaehlt = (await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'raid', teamgroesse: 'duo' })).json() as GruppenSicht;
  assert.equal(gewaehlt.ziel, 'raid');
  assert.equal(gewaehlt.teamgroesse, 'duo', 'die Teamgröße steht in der Gruppenwahl');
  assert.equal(gewaehlt.ausflug, undefined, 'Wählen allein schickt niemanden los');
  const beiBert = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(beiBert.gruppe?.ziel, 'raid', 'Bert sieht den Raid als Gruppenwahl');
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  const los = (await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'raid', los: true })).json() as GruppenSicht;
  assert.equal(los.ausflug?.ziel, 'raid');
  assert.equal(los.ausflug?.teamgroesse, 'duo', 'ohne neue Angabe gilt die gewählte Größe');
  assert.equal((await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'raid', teamgroesse: 'quartett' })).statusCode, 400);
  const bertLos = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(bertLos.gruppe?.ausflug?.nr, los.ausflug?.nr, 'Bert bekommt denselben Start');
  assert.equal(bertLos.gruppe?.ausflug?.teamgroesse, 'duo', 'Bert geht mit derselben Teamgröße');
  // Ein anderes Spiel hebt die Raid-Wahl auf.
  const skat = (await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' })).json() as GruppenSicht;
  assert.equal(skat.ziel, undefined);
});

test('Schuhkarton als Gruppenwahl: Die Gruppe bleibt nicht auf Golf stehen, und der Start schickt alle hin (26.12.2026)', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  assert.equal((await a.rufe(a.bert, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' })).statusCode, 403);
  // Eine alte Raid-Wahl hängt dem Schuhkarton keine Teamgröße an.
  await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'raid', teamgroesse: 'duo' });
  const gewaehlt = (await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' })).json() as GruppenSicht;
  assert.deepEqual([gewaehlt.ziel, gewaehlt.teamgroesse, gewaehlt.ausflug], ['schuhkarton', undefined, undefined]);
  assert.equal(((await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf).gruppe?.ziel, 'schuhkarton');

  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  const los = (await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton', los: true })).json() as GruppenSicht;
  const beiBert = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(los.ausflug?.ziel, 'schuhkarton');
  assert.deepEqual(beiBert.gruppe?.ausflug, los.ausflug, 'Bert bekommt denselben Start');
});

test('Schuhkarton hat acht Plätze: zu neunt lehnt der Server ihn ab, statt einen vor der Tür zu lassen', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  for (const wer of [a.bert, a.cara]) await a.rufe(wer, 'POST', `/api/gruppe/beitreten/${code}`);
  const dazu = async (name: string) => {
    const { accountId } = await createVerifiedAccount(a.ctx, name);
    const token = await createSession(a.ctx.auth, accountId);
    assert.equal((await a.rufe({ kopf: { authorization: `Bearer ${token}` } }, 'POST', `/api/gruppe/beitreten/${code}`)).statusCode, 200);
  };
  for (const name of ['Dora', 'Emil', 'Fred', 'Gina', 'Hugo']) await dazu(name);
  assert.equal((await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' })).statusCode, 200);
  await dazu('Ina');
  const los = await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton', los: true });
  assert.equal(los.statusCode, 400);
  assert.match(los.body, /gruppeZuGross/);
});

test('Die Einladung nennt das Spiel mit eigener Seite, nicht die Golf-Vorgabe dahinter', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await befreunden(a, a.anna, a.bert);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' });
  assert.equal((await a.rufe(a.anna, 'POST', `/api/gruppe/einladen/${a.bert.id}`)).statusCode, 200);
  assert.equal(((await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf).einladungen[0]?.modus, 'schuhkarton');
});

test('Wer mit der Gruppe auf der Spielseite ist, fragt dort nicht nach und bleibt trotzdem in der Gruppe', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton' });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  await a.rufe(a.anna, 'PUT', '/api/gruppe/ziel', { ziel: 'schuhkarton', los: true });
  // Cara kommt erst danach dazu und ist nicht mitgegangen: Für sie gilt die Schonfrist nicht.
  a.spule(61_000);
  await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`);
  a.spule(ABGANG_MS + 1_000);
  const stand = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(stand.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Bert']);
});

test('wer lange nicht nachfragt, fällt aus der Gruppe', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`);
  a.spule(ABGANG_MS / 2);
  await a.rufe(a.anna, 'GET', '/api/gruppe');
  await a.rufe(a.bert, 'GET', '/api/gruppe');
  a.spule(ABGANG_MS / 2 + 1_000);
  const stand = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(stand.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Bert'], 'Cara hat seit dem Beitritt nicht mehr nachgefragt');
});

test('Einladender teilt den Code über eine andere App: eine Minute Stille wirft ihn nicht raus, wenn jemand beitritt (06.12.2026)', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  // Anna ist zum Teilen in WhatsApp, ihr Start-Reiter fragt nicht nach.
  a.spule(90_000);
  assert.equal((await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`)).statusCode, 200);
  a.spule(10_000);
  const beiBert = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(beiBert.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Bert'], 'Anna ist noch da, die Gruppe besteht');
});

test('Während die Gruppe online sucht, kommt niemand mehr herein — sonst bliebe er beim fertigen Tisch zurück', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  assert.equal((await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', auffuellen: 'online' })).statusCode, 200);
  const beitritt = await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`);
  assert.equal(beitritt.statusCode, 409);
  assert.match(beitritt.body, /startLaeuft/);
});

test('Start: ein Tisch für die ganze Gruppe, freie Plätze spielen Bots, alle sehen den Tisch', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);

  const modus = await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  assert.equal(modus.statusCode, 200, modus.body);
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  // Nur wer führt, startet.
  assert.equal((await a.rufe(a.bert, 'POST', '/api/gruppe/start')).statusCode, 403);

  const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start');
  assert.equal(start.statusCode, 200, start.body);
  const sicht = start.json() as GruppenSicht;
  assert.equal(sicht.tisch?.gameId, 'skat');

  const { table, seats } = await tableWithSeats(a.ctx.db, sicht.tisch!.id);
  assert.equal(table.seats, 3, 'zu zweit: Skat zu dritt, einer ist Bot');
  // Die Startseite fragt keine Stufe ab: Bots spielen dann wie gute Spieler
  // (Robin, 04.12.2026) — bis dahin fiel der Gruppentisch auf `standard`.
  assert.equal(tableBotLevel(table.filters), 'genie');
  assert.deepEqual(seats.filter((x) => x.accountId).map((x) => x.accountId).sort(), [a.anna.id, a.bert.id].sort());

  const beiBert = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(beiBert.gruppe?.tisch?.id, sicht.tisch!.id, 'Bert sieht denselben Tisch und geht hin');
  assert.deepEqual([...beiBert.gruppe!.tisch!.teilnehmer].sort(), [a.anna.id, a.bert.id].sort());

  // Wer am Gruppentisch sitzt, fällt nicht aus der Gruppe, auch wenn die Startseite lange nicht fragt.
  a.spule(ABGANG_MS * 3);
  const spaeter = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(spaeter.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Bert']);
});

test('Nur wir: Poker zu zweit ohne Bots, genau zwei Plätze; passt die Größe nicht, kein stiller Bot', async (t) => {
  // Tom, 05.12.2026: „Bei Poker muss auch möglich sein nur mit Freunden zu spielen,
  // auch mit 2-6 Freunden ohne Bots". Mit `bots` bekäme die Gruppe vier Plätze (suchSitze).
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });

  // Skat gibt es nur zu dritt: zu zweit „nur wir“ wird abgelehnt statt mit einem Bot aufgefüllt.
  const skat = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', art: null, auffuellen: 'keine' });
  assert.equal(skat.statusCode, 400, skat.body);
  assert.match(skat.body, /gruppePasstNicht/);

  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'easypoker', art: 'fuenf-locker' });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'easypoker', art: 'fuenf-locker', auffuellen: 'keine' });
  assert.equal(start.statusCode, 200, start.body);
  const { table, seats } = await tableWithSeats(a.ctx.db, (start.json() as GruppenSicht).tisch!.id);
  assert.equal(table.seats, 2);
  assert.deepEqual(seats.map((x) => x.accountId).sort(), [a.anna.id, a.bert.id].sort(), 'kein Bot am Tisch');
});

test('Mau-Mau mit Bots: die gewählte Tischgröße gilt, ohne Wahl die Suchgröße vier', async (t) => {
  // Tom, 05.12.2026: „bei den Einstellungen auswählen, wie viele Bots man mit dabei haben möchte“.
  const a = await setup();
  t.after(() => a.close());
  const drei = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'maumau', art: null, auffuellen: 'bots', sitze: 3 });
  assert.equal(drei.statusCode, 200, drei.body);
  assert.equal((await tableWithSeats(a.ctx.db, (drei.json() as GruppenSicht).tisch!.id)).table.seats, 3);
  const vier = await a.rufe(a.bert, 'POST', '/api/gruppe/start', { spiel: 'maumau', art: null, auffuellen: 'bots' });
  assert.equal(vier.statusCode, 200, vier.body);
  assert.equal((await tableWithSeats(a.ctx.db, (vier.json() as GruppenSicht).tisch!.id)).table.seats, 4);
});

test('Farbduell „Zu viert": Extreme mit vier Sitzen über die Gruppe, andere Spielarten nicht', async (t) => {
  // Niklas, 06.12.2026: eigener fünfter Knopf im Modus-Dialog. Vier steht bei
  // Filler nicht in `seatCounts`, sondern in `sitzeNurMitRegelsatz`.
  const a = await setup();
  t.after(() => a.close());
  const arten = (await a.rufe(a.anna, 'GET', '/api/games/filler/spielarten')).json() as {
    spielarten: { id: string; config: unknown }[];
  };
  const extreme = arten.spielarten.find((x) => x.id === 'extreme')!;
  const vier = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'filler', art: 'extreme', config: extreme.config, auffuellen: 'bots', sitze: 4 });
  assert.equal(vier.statusCode, 200, vier.body);
  assert.equal((await tableWithSeats(a.ctx.db, (vier.json() as GruppenSicht).tisch!.id)).table.seats, 4);
  // Nebel trägt keine vier Sitze — der Tischbau weist es ab, statt still zu zweit zu bauen.
  const nebel = arten.spielarten.find((x) => x.id === 'nebel')!;
  const falsch = await a.rufe(a.bert, 'POST', '/api/gruppe/start', { spiel: 'filler', art: 'nebel', config: nebel.config, auffuellen: 'bots', sitze: 4 });
  assert.notEqual(falsch.statusCode, 200, falsch.body);
});

test('Rundenzahl wählbar: Doppelkopf zu acht Runden, eine unpassende Zahl fällt auf die Vorgabe', async (t) => {
  // Tom, 05.12.2026: „bei Doppelkopf … kann man nicht einstellen, wie viele Runden man spielen möchte“.
  assert.deepEqual(rundenWahl('doppelkopf', 4), [4, 8, 12, 16, 20]);
  assert.deepEqual(rundenWahl('skat', 3), [3, 6, 9, 12, 15, 18]);
  assert.deepEqual(rundenWahl('brochess', 2), [], 'eine Partie ist ein Spiel');
  assert.deepEqual(rundenWahl('golf', 4), [], 'Golf: der Kurs legt die Bahnen fest');
  const a = await setup();
  t.after(() => a.close());
  const acht = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'doppelkopf', art: null, auffuellen: 'bots', runden: 8 });
  assert.equal(acht.statusCode, 200, acht.body);
  assert.equal((await tableWithSeats(a.ctx.db, (acht.json() as GruppenSicht).tisch!.id)).table.maxRounds, 8);
  const krumm = await a.rufe(a.bert, 'POST', '/api/gruppe/start', { spiel: 'doppelkopf', art: null, auffuellen: 'bots', runden: 7 });
  assert.equal(krumm.statusCode, 200, krumm.body);
  assert.equal((await tableWithSeats(a.ctx.db, (krumm.json() as GruppenSicht).tisch!.id)).table.maxRounds, 4);
});

test('Tafelrunde allein mit Bots: vier Plätze wie die Suche, nicht ein einziger Gegner', async (t) => {
  // Robin, 04.12.2026: „Spiel ich gegen nur einen?" — der Bot-Start nahm den
  // kleinsten Tisch (zwei), die Suche dagegen `suchSitze` (vier).
  const a = await setup();
  t.after(() => a.close());
  const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'tafelrunde', art: null, auffuellen: 'bots' });
  assert.equal(start.statusCode, 200, start.body);
  const sicht = start.json() as GruppenSicht;
  const { table } = await tableWithSeats(a.ctx.db, sicht.tisch!.id);
  assert.equal(table.seats, 4);

  // Ohne Suchgröße bleibt es beim kleinsten Tisch: Skat allein zu dritt.
  const skat = await a.rufe(a.bert, 'POST', '/api/gruppe/start', { spiel: 'skat', art: null, auffuellen: 'bots' });
  assert.equal(skat.statusCode, 200, skat.body);
  const skatTisch = await tableWithSeats(a.ctx.db, (skat.json() as GruppenSicht).tisch!.id);
  assert.equal(skatTisch.table.seats, 3);
});

test('Golf in der Gruppe spielt alle Bahnen des Kurses, nicht zwei Löcher', async (t) => {
  // Robin, 29.11.2026: „Eisberg kam mir sehr kurz vor" — der Gruppenstart nahm
  // `suggestedRounds(sitze)[0]`, bei Golf LOECHER_MIN = 2.
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  const arten = (await a.rufe(a.anna, 'GET', '/api/games/golf/spielarten')).json() as {
    spielarten: { id: string; config: unknown; runden?: number }[];
  };
  const eisberg = arten.spielarten.find((x) => x.id === 'eisberg');
  assert.ok(eisberg, 'die Spielart Eisberg gibt es');
  assert.equal(eisberg.runden, 6);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'golf', art: 'eisberg', config: eisberg.config });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'golf', art: 'eisberg', config: eisberg.config, auffuellen: 'bots' });
  assert.equal(start.statusCode, 200, start.body);
  // Die Rundenzahl steht an der Partie, nicht am Tisch.
  const tischId = (start.json() as GruppenSicht).tisch!.id;
  const partien = (await a.ctx.db.select().from(schema.party)).filter((p) => p.tableId === tischId);
  assert.equal(partien.length, 1);
  assert.equal(partien[0]!.rounds, 6);
});

test('Start mit Modus im selben Aufruf; Einladung verfällt, wenn der Absender geht', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await befreunden(a, a.anna, a.cara);
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.anna, 'POST', `/api/gruppe/einladen/${a.cara.id}`);
  // Anna geht — ihre Einladung an Cara gilt danach nicht mehr (der Absender ist weg).
  const einladung = ((await a.rufe(a.cara, 'GET', '/api/gruppe')).json() as Abruf).einladungen[0]!;
  await a.rufe(a.anna, 'POST', '/api/gruppe/verlassen');
  assert.equal((await a.rufe(a.cara, 'POST', `/api/gruppe/einladung/${einladung.id}/annehmen`)).statusCode, 404);

  // Neue Gruppe: Bert macht auf, Cara kommt per Code, Bert startet Skat in EINEM Aufruf.
  const neu = (await a.rufe(a.bert, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${neu.code}`);
  await a.rufe(a.bert, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  await a.rufe(a.cara, 'POST', '/api/gruppe/bereit', { bereit: true });
  const start = await a.rufe(a.bert, 'POST', '/api/gruppe/start', { spiel: 'skat' });
  assert.equal(start.statusCode, 200, start.body);
  assert.equal((start.json() as GruppenSicht).tisch?.gameId, 'skat');
});

test('freie Plätze online: die Gruppe sucht gemeinsam, ein Fremder kommt dazu, alle sitzen am selben Tisch', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });

  const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', auffuellen: 'online' });
  assert.equal(start.statusCode, 200, start.body);
  const suchend = start.json() as GruppenSicht;
  assert.equal(suchend.tisch, null, 'erst suchen, noch kein Tisch');
  assert.equal(suchend.suche?.gameId, 'skat');

  // Cara sucht allein Skat — Skat ist zu dritt, das Fenster ist damit voll.
  await a.vermittlung.betritt('skat', a.cara.id);
  const beiAnna = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  const tisch = beiAnna.gruppe?.tisch;
  assert.ok(tisch, 'der Tisch steht');
  assert.equal(beiAnna.gruppe?.suche, null);
  assert.deepEqual([...tisch!.teilnehmer].sort(), [a.anna.id, a.bert.id].sort());
  const { seats } = await tableWithSeats(a.ctx.db, tisch!.id);
  assert.deepEqual(seats.filter((x) => x.accountId).map((x) => x.accountId).sort(), [a.anna.id, a.bert.id, a.cara.id].sort());

  // Abbrechen ohne laufende Suche schadet nicht; nur wer führt, darf.
  assert.equal((await a.rufe(a.bert, 'POST', '/api/gruppe/suche/abbrechen')).statusCode, 403);
});

test('Sofort mit Bots beendet die laufende Suche im selben Aufruf; ein zweiter Online-Start wird abgewiesen', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  assert.equal((await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', auffuellen: 'online' })).statusCode, 200);
  assert.equal((await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', auffuellen: 'online' })).statusCode, 409);

  const bots = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', auffuellen: 'bots' });
  assert.equal(bots.statusCode, 200, bots.body);
  const sicht = bots.json() as GruppenSicht;
  assert.equal(sicht.suche, null);
  assert.equal(sicht.tisch?.gameId, 'skat');
  // Niemand aus der Gruppe sucht mehr — sonst bekaeme er gleich einen zweiten Tisch.
  assert.equal(a.vermittlung.stand('skat', a.anna.id).sucht, false);
  assert.equal(a.vermittlung.stand('skat', a.bert.id).sucht, false);
});

test('jedes Mitglied bringt seinen getragenen Skin mit — ohne Skin der Start-Pinguin', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  // Direkt in account_avatar: Kaufen und Anziehen prüfen die Skin-Tests, hier zählt nur der Weg auf die Bühne.
  await a.ctx.db.insert(schema.accountAvatar).values({ accountId: a.cara.id, slot: 'skin', itemId: 'skin-mia' });
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  assert.equal((await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`)).statusCode, 200);
  // Schon das Beitreten bringt Caras Skin mit — nicht erst ihr nächster Abruf.
  const beiAnna = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(
    beiAnna.gruppe?.mitglieder.map((m) => [m.name, m.skin]),
    [
      ['Anna', null],
      ['Cara', 'skin-mia'],
    ],
  );
});

test('Kappe, Brille und Münze kommen mit — bei Mitgliedern und Freunden (Robin, 30.11.2026)', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await befreunden(a, a.anna, a.bert);
  await a.ctx.db.insert(schema.accountAvatar).values([
    { accountId: a.cara.id, slot: 'hut', itemId: 'hut-bg-kappe' },
    { accountId: a.cara.id, slot: 'oberteil', itemId: 'oberteil-bg-muenze' },
    { accountId: a.cara.id, slot: 'skin', itemId: 'skin-basis' },
    // „Keine Brille“ ist ein Stück, aber nichts zum Zeigen.
    { accountId: a.bert.id, slot: 'brille', itemId: 'brille-keine' },
    { accountId: a.bert.id, slot: 'hut', itemId: 'hut-bg-kappe' },
  ]);
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  assert.equal((await a.rufe(a.cara, 'POST', `/api/gruppe/beitreten/${code}`)).statusCode, 200);
  const beiAnna = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(
    beiAnna.gruppe?.mitglieder.map((m) => [m.name, m.skin, m.zubehoer]),
    [
      ['Anna', null, []],
      ['Cara', 'skin-basis', ['hut-bg-kappe', 'oberteil-bg-muenze']],
    ],
  );
  assert.deepEqual(beiAnna.freunde.map((f) => [f.name, f.zubehoer]), [['Bert', ['hut-bg-kappe']]]);
});

test('Lobby-Emotes aus dem Shop nur mit Besitz; Freunde zeigen ihren Skin', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await befreunden(a, a.anna, a.bert);
  await a.ctx.db.insert(schema.accountAvatar).values({ accountId: a.bert.id, slot: 'skin', itemId: 'skin-jonas' });
  // Auch ein Freund, der gerade nicht nachfragt, steht mit seinem Skin in der Liste.
  const liste = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(liste.freunde.map((f) => [f.name, f.skin]), [['Bert', 'skin-jonas']]);

  await a.rufe(a.anna, 'POST', '/api/gruppe/code');
  // Freie Emotes gehen immer, der Schneeball erst nach dem Kauf.
  assert.equal((await a.rufe(a.anna, 'POST', '/api/gruppe/emote', { emote: 'tanzen' })).statusCode, 200);
  const ohne = await a.rufe(a.anna, 'POST', '/api/gruppe/emote', { emote: 'schneeball' });
  assert.equal(ohne.statusCode, 403);
  assert.equal((ohne.json() as { code: string }).code, 'emoteNichtGekauft');
  await a.ctx.db.insert(schema.accountCosmetic).values({ accountId: a.anna.id, itemId: 'lobbyemote-schneeball' });
  assert.equal((await a.rufe(a.anna, 'POST', '/api/gruppe/emote', { emote: 'schneeball' })).statusCode, 200);
});

test('Clan-Mitglieder stehen im Abruf und lassen sich ohne Freundschaft einladen', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const [clan] = await a.ctx.db.insert(schema.club).values({ name: 'Eisbrecher', adminAccountId: a.anna.id }).returning({ id: schema.club.id });
  await a.ctx.db.insert(schema.clubMember).values([
    { clubId: clan!.id, accountId: a.anna.id, role: 'admin' },
    { clubId: clan!.id, accountId: a.cara.id },
  ]);
  const abruf = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf;
  assert.equal(abruf.clan?.name, 'Eisbrecher');
  assert.deepEqual(abruf.clan?.mitglieder.map((m) => m.name), ['Cara']);

  // Cara ist keine Freundin, aber im Clan: Einladen und Annehmen gehen. Bert (weder noch) bleibt draußen.
  assert.equal((await a.rufe(a.anna, 'POST', `/api/gruppe/einladen/${a.bert.id}`)).statusCode, 403);
  assert.equal((await a.rufe(a.anna, 'POST', `/api/gruppe/einladen/${a.cara.id}`)).statusCode, 200);
  const beiCara = (await a.rufe(a.cara, 'GET', '/api/gruppe')).json() as Abruf;
  const drin = (await a.rufe(a.cara, 'POST', `/api/gruppe/einladung/${beiCara.einladungen[0]!.id}/annehmen`)).json() as Abruf;
  assert.deepEqual(drin.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Cara']);
});

test('Drei Konten bestätigen dieselbe Spielwahl und starten nach abbrechbarem Countdown gemeinsam', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  for (const gast of [a.bert, a.cara]) {
    await befreunden(a, a.anna, gast);
    await a.rufe(a.anna, 'POST', '/api/gruppe/einladen/' + gast.id);
    const einladung = (await a.rufe(gast, 'GET', '/api/gruppe')).json().einladungen[0];
    assert.equal((await a.rufe(gast, 'POST', '/api/gruppe/einladung/' + einladung.id + '/annehmen')).statusCode, 200);
  }
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  await a.rufe(a.cara, 'POST', '/api/gruppe/bereit', { bereit: true });
  const start = () => a.rufe(a.anna, 'POST', '/api/gruppe/start', { countdown: true });
  assert.equal((await start()).json().countdownRest, 5000);
  assert.equal((await a.rufe(a.bert, 'POST', '/api/gruppe/countdown/abbrechen')).statusCode, 403);
  assert.equal((await a.rufe(a.cara, 'GET', '/api/gruppe')).json().gruppe.countdownRest, 5000);
  await a.rufe(a.anna, 'POST', '/api/gruppe/countdown/abbrechen');
  a.spule(6000);
  assert.equal((await a.rufe(a.bert, 'GET', '/api/gruppe')).json().gruppe.tisch, null);
  await start();
  a.spule(4999);
  assert.equal((await a.rufe(a.cara, 'GET', '/api/gruppe')).json().gruppe.countdownRest, 1);
  a.spule(1);
  const { tisch } = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json().gruppe;
  assert.equal(tisch.gameId, 'skat');
  const { seats } = await tableWithSeats(a.ctx.db, tisch.id);
  assert.deepEqual(seats.map(s => s.accountId).sort(), [a.anna.id, a.bert.id, a.cara.id].sort());
  assert.equal((await a.rufe(a.cara, 'GET', '/api/gruppe')).json().gruppe.tisch.id, tisch.id);
});

for (const arena of ['ice-clash', 'tanks-online'] as const) {
  test(arena + ': zwei Home-Gruppen suchen 30 Sekunden und starten gemeinsam mit Bots', {timeout: 12000}, async t => {
    const a = await setup((_, namen, online) => gateway.heimrunde(namen, online));
    const gateway = arena === 'ice-clash' ? new IceGateway(a.app.server) : new TanksOnlineGateway(a.app.server);
    const url = await a.app.listen({host: '127.0.0.1', port: 0});
    t.after(async () => { await gateway.close(); await a.close(); });
    const wahl = await a.rufe(a.anna, 'PUT', '/api/gruppe/arena', {spiel:arena, auffuellen:'online'});
    assert.equal(wahl.statusCode, 200);
    const beitritt = await a.rufe(a.bert, 'PUT', '/api/gruppe/arena', {spiel:arena, auffuellen:'online'});
    assert.equal(beitritt.statusCode, 200, beitritt.body);
    const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start', {countdown:true, auffuellen:'online'});
    assert.equal(start.json().countdownRest, 5000, start.body);
    await a.rufe(a.bert, 'POST', '/api/gruppe/start', {countdown:true, auffuellen:'online'});
    a.spule(5000);
    for (const konto of [a.anna, a.bert]) {
      const sicht = (await a.rufe(konto, 'GET', '/api/gruppe')).json().gruppe;
      assert.equal(sicht.arenaSitz, undefined);
      assert.equal(sicht.suche.restMs, 30_000);
    }
    a.spule(29_999);
    const suche = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json().gruppe.suche;
    assert.equal(suche.suchende, 2);
    assert.equal(suche.restMs, 1);
    a.spule(1);
    const sitze = [];
    for (const konto of [a.anna, a.bert]) {
      const sicht = (await a.rufe(konto, 'GET', '/api/gruppe')).json().gruppe;
      assert.ok(sicht.arenaSitz, JSON.stringify(sicht));
      assert.equal(sicht.arenaSitz.spiel, arena);
      sitze.push(sicht.arenaSitz);
    }
    assert.equal(sitze[0].code, sitze[1].code);
    assert.notEqual(sitze[0].token, sitze[1].token);
    const runden = await Promise.all(sitze.map(async sitz => {
      const ws = new WebSocket(url.replace('http:', 'ws:') + (arena === 'ice-clash' ? '/ws/ice' : '/ws/tanks-online'));
      await once(ws,'open');
      const runde = new Promise<string[]>((resolve,reject) => {
        ws.on('error',reject);
        ws.on('message', raw => {
          const n = JSON.parse(raw.toString());
          if (n.art === 'fehler') reject(new Error(n.text));
          if (n.art === 'stand' && (n.partie || n.phase === 'planung')) resolve(n.spieler.map((p: {name:string}) => p.name));
        });
      });
      ws.send(JSON.stringify({...sitz, art:'weiter', version: arena === 'ice-clash' ? 2 : 1}));
      try { return await runde; } finally { ws.close(); }
    }));
    assert.deepEqual(runden[0],runden[1]);
    assert.equal(runden[0]?.length, 4);
    assert.ok(runden[0]?.includes('Anna') && runden[0]?.includes('Bert'));
  });
}

test('Doppelkopf übernimmt die vom Host gespeicherten Hausregeln bis an den Tisch', async t => {
  const a = await setup();
  t.after(() => a.close());
  const arten = (await a.rufe(a.anna, 'GET', '/api/games/doppelkopf/spielarten')).json().spielarten;
  const standard = arten[0];
  const config = { ...standard.config, countPoints: !standard.config.countPoints };
  const wahl = await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'doppelkopf', art: standard.id, config, auffuellen: 'bots' });
  assert.equal(wahl.statusCode, 200, wahl.body);
  const beiBert = (await a.rufe(a.bert, 'POST', '/api/gruppe/beitreten/' + wahl.json().code)).json();
  await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true });
  assert.equal(beiBert.gruppe.modus.config.countPoints, config.countPoints);
  await a.rufe(a.anna, 'POST', '/api/gruppe/start', { countdown: true });
  a.spule(5000);
  const { tisch } = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json().gruppe;
  assert.equal((await tableRules(a.ctx.db, tisch.id)).countPoints, config.countPoints);
});

test('Home startet die eingestellten Varianten nach fünf Sekunden an einem laufenden Tisch', async t => {
  const a = await setup();
  t.after(() => a.close());
  for (const [spiel, art] of [
    ['doppelkopf', 'normal'], ['wizard', 'profi'], ['cambio', 'hart'], ['feldherr', null],
    ['skat', 'klassisch'], ['mememory', null], ['tafelrunde', null], ['partykiste', 'turnier'],
    ['brobluff', null], ['dreckbro', null], ['golf', 'piratenbucht'], ['filler', 'extreme'], ['eiland', 'klar'],
    ['easypoker', 'abend'], ['brochess', 'blitz'], ['kegeln', 'kurz'],
  ] as const) {
    await t.test(spiel, async () => {
      const arten = (await a.rufe(a.anna, 'GET', `/api/games/${spiel}/spielarten`)).json().spielarten;
      const config = art ? arten.find((variante: { id: string }) => variante.id === art).config
        : (await a.rufe(a.anna, 'GET', `/api/games/${spiel}/defaults`)).json().config;
      if (spiel === 'golf') config.modus = 'klassisch';
      const wahl = await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel, art, config, auffuellen: 'bots' });
      assert.equal(wahl.statusCode, 200, wahl.body);
      const start = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { countdown: true, auffuellen: 'bots' });
      assert.equal(start.json().countdownRest, 5000, start.body);
      a.spule(5000);
      const gruppe = (await a.rufe(a.anna, 'GET', '/api/gruppe')).json().gruppe;
      assert.equal(gruppe.tisch?.gameId, spiel, gruppe.startFehler);
      assert.equal((await tableWithSeats(a.ctx.db, gruppe.tisch.id)).table.status, 'running');
      assert.deepEqual(await tableRules(a.ctx.db, gruppe.tisch.id), config);
    });
  }
});

test('Gruppenchef startet erst, wenn alle bereit sind — auch die Suche nicht (Robin, 10.12.2026)', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  const { code } = (await a.rufe(a.anna, 'POST', '/api/gruppe/code')).json() as { code: string };
  await a.rufe(a.bert, 'POST', `/api/gruppe/beitreten/${code}`);
  await a.rufe(a.anna, 'PUT', '/api/gruppe/modus', { spiel: 'skat' });
  // Seit dem 27.12.2026 kein Fehler mehr: Der Aufruf ist die Zusage der Führung, gestartet wird erst mit allen.
  for (const auffuellen of ['bots', 'online'] as const) {
    const wartet = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', auffuellen });
    assert.equal(wartet.statusCode, 200, wartet.body);
    const sicht = wartet.json() as GruppenSicht;
    assert.deepEqual([sicht.tisch, sicht.suche, sicht.countdownRest], [null, null, null]);
  }
  const alle = (await a.rufe(a.bert, 'POST', '/api/gruppe/bereit', { bereit: true })).json() as GruppenSicht;
  assert.equal(alle.countdownRest, 5000);
  a.spule(5000);
  assert.equal(((await a.rufe(a.anna, 'GET', '/api/gruppe')).json() as Abruf).gruppe?.suche?.gameId, 'skat');
  // Nach dem Suchstart sind die Häkchen zurückgesetzt — „Sofort mit Bots“ geht trotzdem.
  const bots = await a.rufe(a.anna, 'POST', '/api/gruppe/start', { spiel: 'skat', auffuellen: 'bots' });
  assert.equal(bots.statusCode, 200, bots.body);
});

test('Tarnname gilt in der Lobby der Freunde sofort: Freundesliste, Einladung und Gruppe', async (t) => {
  const a = await setup();
  t.after(() => a.close());
  await befreunden(a, a.anna, a.bert);
  await a.rufe(a.anna, 'POST', `/api/gruppe/einladen/${a.bert.id}`);

  // Anna tarnt sich und fragt danach nicht mehr ab (Einstellungen offen, Tisch, Handy weg).
  await tarnungSetzen(a.ctx.db, a.anna.id, true, ['Lotte']);
  const beiBert = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(beiBert.freunde.map((f) => f.name), ['Lotte']);
  assert.equal(beiBert.einladungen[0]!.von.name, 'Lotte', 'die Einladung trägt den Namen von jetzt, nicht den beim Einladen');

  const drin = (await a.rufe(a.bert, 'POST', `/api/gruppe/einladung/${beiBert.einladungen[0]!.id}/annehmen`)).json() as Abruf;
  assert.deepEqual(drin.gruppe?.mitglieder.map((m) => m.name), ['Lotte', 'Bert']);

  // Häkchen wieder aus: Bert sieht beim nächsten Abruf den echten Namen, ohne dass Anna abfragt.
  await tarnungSetzen(a.ctx.db, a.anna.id, false, ['Lotte']);
  const wieder = (await a.rufe(a.bert, 'GET', '/api/gruppe')).json() as Abruf;
  assert.deepEqual(wieder.gruppe?.mitglieder.map((m) => m.name), ['Anna', 'Bert']);
  assert.deepEqual(wieder.freunde.map((f) => f.name), ['Anna']);
});
