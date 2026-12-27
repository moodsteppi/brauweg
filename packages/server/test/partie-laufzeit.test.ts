/**
 * Fristen und Ausstiege der Laufzeit (27.12.2026, vor dem Cup-Update).
 *
 * Fünf Fälle, in denen eine Partie zu früh oder falsch endete: Golf nach sechs
 * Minuten mitten im Spiel, Kegeln und Würfelglanz als „abgebrochen", sobald
 * jemand im eigenen Zug wegblieb, und Tabro bei Ausstieg, stillem Mitraten und
 * einer Partie ohne einen gespielten Zug.
 */

import { test, type TestContext as Lauf } from 'node:test';
import assert from 'node:assert/strict';

import type { TabroPartie } from '@brauweg/game-tabro';

import { requireModule } from '../src/games/registry.js';
import { createTable, joinTable } from '../src/tables/service.js';
import type { LiveParty, RuntimeOptions } from '../src/runtime/party.js';
import { createVerifiedAccount, schema as s } from './helpers.js';
import { startHarness, type Harness } from './harness.js';

/** Was die Proben von der Laufzeit brauchen und sonst niemand ruft. */
interface Innen {
  opts: { turnTimeoutMs: number };
  schedule(party: LiveParty): void;
  advancePhase(party: LiveParty, actor: number): Promise<void>;
  onTimeout(party: LiveParty, seat: number): Promise<void>;
  finish(party: LiveParty, ausgang: string): Promise<void>;
}

interface Tisch {
  readonly h: Harness;
  readonly id: string;
  readonly konten: readonly string[];
  readonly party: LiveParty;
  readonly innen: Innen;
  /** Mit welchem Ausgang die Laufzeit das Ende gemeldet hat. */
  readonly ausgaenge: string[];
}

const NAMEN = ['Anna', 'Bert', 'Cara', 'Dirk', 'Emil', 'Fred'];

async function tisch(
  t: Lauf,
  gameId: 'golf' | 'kegeln' | 'wuerfelglanz' | 'tabro' | 'eiland',
  menschen: number,
  o: { sitze?: number; runden?: number; optionen?: RuntimeOptions } = {},
): Promise<Tisch> {
  // Mitten im Cup, damit gebuchte und nicht gebuchte Pokale zu sehen sind.
  const vorher = process.env.CUP_HEUTE;
  process.env.CUP_HEUTE = '2027-01-02';
  t.after(() => {
    if (vorher === undefined) delete process.env.CUP_HEUTE;
    else process.env.CUP_HEUTE = vorher;
  });
  const h = await startHarness(o.optionen);
  t.after(() => h.close());

  const modul = requireModule(gameId);
  const sitze = o.sitze ?? menschen;
  const konten: string[] = [];
  for (const n of NAMEN.slice(0, menschen)) konten.push((await createVerifiedAccount(h.ctx, n)).accountId);
  const { id } = await createTable(h.ctx.db, {
    accountId: konten[0]!, gameId, config: modul.defaultConfig(), seats: sitze,
    rounds: o.runden ?? modul.meta.suggestedRounds(sitze)[0]!, fillWithBots: sitze > menschen,
  });
  for (const k of konten.slice(1)) await joinTable(h.ctx.db, id, k);

  const innen = h.runtime as unknown as Innen;
  const ausgaenge: string[] = [];
  const echt = innen.finish.bind(h.runtime);
  innen.finish = (party, ausgang) => {
    if (!party.finished) ausgaenge.push(ausgang);
    return echt(party, ausgang);
  };
  const party = await h.runtime.start(id);
  return { h, id, konten, party, innen, ausgaenge };
}

async function bis(was: () => boolean, text: string, ms = 30_000): Promise<void> {
  const ende = Date.now() + ms;
  while (!was()) {
    if (Date.now() > ende) throw new Error(`Zeit abgelaufen: ${text}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

const vorbei = (x: Tisch): boolean => x.party.finished && !x.party.abrechnungLaeuft;

/** Sitz → Konto; die Sitzreihenfolge legt der Tisch fest, nicht die Probe. */
const kontoVon = (x: Tisch, sitz: number): string => x.party.seats.find((p) => p.index === sitz)!.accountId!;

async function pokalKonten(x: Tisch): Promise<string[]> {
  return (await x.h.ctx.db.select().from(s.cupPokal)).map((z) => z.accountId).sort();
}

// --- 1. Golf ----------------------------------------------------------------

test('Golf: laufende Schläge halten die Partie über die Frist hinaus offen, Stillstand schließt sie', async (t) => {
  const FRIST = 1_500;
  const x = await tisch(t, 'golf', 2, { optionen: { interludeMaxMs: FRIST } });
  const beginn = Date.now();
  let takt = 0;
  while (Date.now() - beginn < 2 * FRIST) {
    takt += 1;
    await x.h.runtime.act(x.id, kontoVon(x, takt % 2), {
      art: 'zug', zug: { takt, nr: 0, rx: 1, ry: 0, kraft: 0.5 },
    });
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.equal(x.party.finished, false, 'doppelt so lange gespielt wie die Frist, und noch offen');

  await bis(() => vorbei(x), 'Stillstand schließt Golf');
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
});

// --- 2. Ausfall im eigenen Zug ----------------------------------------------

for (const gameId of ['kegeln', 'wuerfelglanz'] as const) {
  test(`${gameId}: fällt ein Sitz im eigenen Zug aus, spielen die anderen bis zum regulären Ende`, async (t) => {
    const x = await tisch(t, gameId, 3, { optionen: { turnTimeoutMs: 60, absenceMs: 40 } });
    const weg = x.party.module.currentActor(x.party.state)!;
    // Kegeln verlängert die Zugzeit auf 90 Sekunden; die Probe misst den echten Timer, nur kürzer.
    const { zugzeitMs: _zugzeit, ...meta } = x.party.module.meta;
    (x.party as { module: unknown }).module = { ...x.party.module, meta };
    for (const k of x.konten) x.h.runtime.setPresence(x.id, k, k !== kontoVon(x, weg));
    x.innen.schedule(x.party);

    await bis(() => x.party.leftSeats.has(weg), 'Sitz gilt als ausgestiegen');
    // Ab hier spielen die beiden anderen von Hand; ihre Zugzeit soll nicht dazwischenfunken.
    x.innen.opts.turnTimeoutMs = 60_000;
    x.innen.schedule(x.party);
    assert.equal(x.party.finished, false, 'zu zweit geht es weiter');

    for (let i = 0; i < 600 && !x.party.finished; i++) {
      const sitz = x.party.module.currentActor(x.party.state);
      assert.ok(sitz !== null && sitz !== weg, 'am Zug ist jemand, der noch da ist');
      const sicht = x.party.module.viewFor(x.party.state, sitz);
      await x.h.runtime.act(x.id, kontoVon(x, sitz), x.party.module.botAction(sicht, 'anfaenger'));
    }
    await bis(() => vorbei(x), 'Partie-Ende');
    assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
    const geblieben = x.konten.filter((k) => k !== kontoVon(x, weg)).sort();
    assert.deepEqual(await pokalKonten(x), geblieben, 'Pokale für die beiden, die geblieben sind');
  });
}

test('Würfelglanz: zu zweit beendet der Ausfall die Partie regulär, der andere bekommt Pokale', async (t) => {
  // Kegeln steht hier nicht: Dort wirft der Letzte seinen Bogen allein zu Ende.
  const x = await tisch(t, 'wuerfelglanz', 2, { optionen: { absenceMs: 0 } });
  const weg = x.party.module.currentActor(x.party.state)!;
  await x.innen.onTimeout(x.party, weg);
  assert.ok(vorbei(x));
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
  assert.deepEqual(await pokalKonten(x), [kontoVon(x, 1 - weg)]);
});

// --- 3. bis 6. Tabro ----------------------------------------------------------

const stand = (x: Tisch): TabroPartie => x.party.state as TabroPartie;

/** Der Tischöffner schickt los; danach wartet der Tisch auf den ersten Erklärer. */
async function aufgestellt(x: Tisch): Promise<void> {
  await x.h.runtime.act(x.id, kontoVon(x, x.party.module.currentActor(x.party.state)!), { art: 'los' });
  assert.equal(stand(x).phase, 'bereit');
}

/** Zug um Zug erklären bis zum Ende; die Minute läuft im Prüfstand in Millisekunden ab. */
async function spieleZuEnde(x: Tisch): Promise<void> {
  while (!x.party.finished) {
    await x.h.runtime.act(x.id, kontoVon(x, stand(x).erklaerer!), { art: 'los' });
    await bis(() => x.party.finished || stand(x).phase === 'bereit', 'der Zug endet');
  }
  await bis(() => vorbei(x), 'Abrechnung');
}

/** Jemand, der gerade nicht erklärt, damit der Ausstieg keinen Zug abbricht. */
const mitspieler = (x: Tisch): number => stand(x).teams.findIndex((_, i) => i !== stand(x).erklaerer);

test('Tabro: steigt der Erklärer beim Fristablauf aus, erklärt der Nächste und wird nicht mit übersprungen', async (t) => {
  const x = await tisch(t, 'tabro', 6, { optionen: { absenceMs: 0 } });
  await aufgestellt(x);
  const { erklaerer, amTeam } = stand(x);
  for (const k of x.konten) x.h.runtime.setPresence(x.id, k, k !== kontoVon(x, erklaerer!));

  await x.innen.advancePhase(x.party, erklaerer!);
  assert.ok(x.party.leftSeats.has(erklaerer!));
  assert.equal(stand(x).amTeam, amTeam);
  assert.notEqual(stand(x).erklaerer, erklaerer);
  assert.deepEqual(stand(x).ausgelassen, [], 'der Nachfolger wurde nicht übersprungen');
  assert.ok(x.party.phaseDeadline! > Date.now(), 'und hat seine eigene Frist');
});

test('Tabro zu sechst ohne Bots: einer geht, die Partie zählt für die anderen fünf', async (t) => {
  const x = await tisch(t, 'tabro', 6, { runden: 2, optionen: { interludeMaxMs: 20 } });
  await aufgestellt(x);
  const weg = kontoVon(x, mitspieler(x));
  await x.h.runtime.verlasseLaufendenTisch(x.id, weg);
  await spieleZuEnde(x);
  assert.equal(stand(x).verlauf.length, 4, 'zwei volle Runden');
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
  assert.deepEqual(await pokalKonten(x), x.konten.filter((k) => k !== weg).sort());
});

test('Tabro zu viert ohne Bots: einer geht, nach dem nächsten Zug ist die Partie abgebrochen', async (t) => {
  const x = await tisch(t, 'tabro', 4, { runden: 2, optionen: { interludeMaxMs: 20 } });
  await aufgestellt(x);
  await x.h.runtime.verlasseLaufendenTisch(x.id, kontoVon(x, mitspieler(x)));
  await spieleZuEnde(x);
  assert.equal(stand(x).verlauf.length, 1);
  assert.deepEqual(x.ausgaenge, ['abgebrochen']);
  assert.deepEqual(await pokalKonten(x), []);
});

test('Tabro: verpasste Fristen machen niemanden abwesend, ein Verbindungsverlust schon', async (t) => {
  const x = await tisch(t, 'tabro', 6, { optionen: { absenceMs: 0 } });
  // Auch die abgelaufene Aufstellung stellt keine Abwesenheitsuhr.
  await x.innen.onTimeout(x.party, x.party.module.currentActor(x.party.state)!);
  assert.equal(stand(x).phase, 'bereit');
  for (let i = 0; i < 4; i++) await x.innen.advancePhase(x.party, stand(x).erklaerer!);
  assert.equal(x.party.leftSeats.size, 0);
  assert.equal(x.party.absentSince.size, 0);

  const weg = stand(x).erklaerer!;
  for (const k of x.konten) x.h.runtime.setPresence(x.id, k, k !== kontoVon(x, weg));
  await x.innen.advancePhase(x.party, weg);
  assert.deepEqual([...x.party.leftSeats], [weg]);
});

test('Eiland: dort zählt die verpasste Frist weiter als Abwesenheit, und die Runde geht trotzdem weiter', async (t) => {
  const x = await tisch(t, 'eiland', 2, { optionen: { absenceMs: 0 } });
  const runde = x.party.module.phaseKey!(x.party.state);
  const sitz = x.party.module.currentActor(x.party.state)!;
  await x.innen.advancePhase(x.party, sitz);
  assert.ok(x.party.leftSeats.has(sitz));
  assert.notEqual(x.party.module.phaseKey!(x.party.state), runde, 'advancePhase lief');
});

for (const gespielt of [false, true]) {
  test(`Tabro allein mit Bots, ${gespielt ? 'einmal erklärt: zählt wie bisher' : 'nur abgegeben: gewinnt nichts'}`, async (t) => {
    const x = await tisch(t, 'tabro', 1, { sitze: 4, runden: 1, optionen: { interludeMaxMs: 20 } });
    const siege: string[] = [];
    x.h.runtime.beiSieg = async (konto) => { siege.push(konto); };
    await aufgestellt(x);
    if (gespielt) await spieleZuEnde(x);
    else while (!x.party.finished) await x.h.runtime.act(x.id, x.konten[0]!, { art: 'auslassen' });
    await bis(() => vorbei(x), 'Abrechnung');
    assert.equal(stand(x).verlauf.length, gespielt ? 1 : 0);

    const zaehler = await x.h.ctx.db.select().from(s.statCounter);
    const aufgaben = await x.h.ctx.db.select().from(s.questProgress);
    assert.deepEqual(
      {
        partien: zaehler.find((z) => z.key === 'parties')?.value ?? 0,
        siege: zaehler.find((z) => z.key === 'wins')?.value ?? 0,
        kalender: siege.length,
        aufgabe: aufgaben.some((a) => a.questId === 'partie-gewinnen'),
        kisten: (await x.h.ctx.db.select().from(s.kiste)).length,
        pokale: (await pokalKonten(x)).length,
      },
      gespielt
        ? { partien: 1, siege: 1, kalender: 1, aufgabe: true, kisten: 1, pokale: 1 }
        : { partien: 1, siege: 0, kalender: 0, aufgabe: false, kisten: 0, pokale: 0 },
    );
  });
}
