/**
 * Fristen und Ausstiege der Laufzeit (27.12.2026, vor dem Cup-Update).
 *
 * Fünf Fälle, in denen eine Partie zu früh oder falsch endete: Golf nach sechs
 * Minuten mitten im Spiel, Kegeln und Würfelglanz als „abgebrochen", sobald
 * jemand im eigenen Zug wegblieb, und Tabro bei Ausstieg, stillem Mitraten und
 * einer Partie ohne einen gespielten Zug. Dazu, wer beim Beginn als verbunden
 * gilt; die Proben mit echten Leitungen stehen in `verbindung-weg.test.ts`.
 */

import { test, type TestContext as Lauf } from 'node:test';
import assert from 'node:assert/strict';

import { eq } from 'drizzle-orm';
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
  advanceInterlude(party: LiveParty): Promise<void>;
  onTimeout(party: LiveParty, seat: number): Promise<void>;
  afterAction(party: LiveParty): Promise<void>;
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
  gameId:
    | 'golf'
    | 'brocooked'
    | 'kegeln'
    | 'wuerfelglanz'
    | 'tabro'
    | 'eiland'
    | 'bauernskat'
    | 'maumau'
    | 'wizard',
  menschen: number,
  /** `verbunden`: so viele Konten gelten beim Beginn als verbunden, sonst keines. */
  o: { sitze?: number; runden?: number; optionen?: RuntimeOptions; verbunden?: number } = {},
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
  h.runtime.onAnwesend(() => konten.slice(0, o.verbunden ?? 0));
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

// --- 1. Golf und BroCooked --------------------------------------------------

/** Beide sind eine einzige lange Schaupause: Niemand ist je am Zug. */
const LEBENSZEICHEN = {
  golf: (takt: number) => ({ art: 'zug', zug: { takt, nr: 0, rx: 1, ry: 0, kraft: 0.5 } }),
  brocooked: (takt: number) => ({ art: 'eingabe', eingabe: { takt, nr: takt, art: 'greifen' } }),
};

for (const gameId of ['golf', 'brocooked'] as const) {
  test(`${gameId}: wer spielt, hält die Partie über die Frist hinaus offen, Stillstand schließt sie`, async (t) => {
    const FRIST = 1_500;
    const x = await tisch(t, gameId, 2, { optionen: { interludeMaxMs: FRIST } });
    const beginn = Date.now();
    let takt = 0;
    while (Date.now() - beginn < 2 * FRIST) {
      takt += 1;
      await x.h.runtime.act(x.id, kontoVon(x, takt % 2), LEBENSZEICHEN[gameId](takt));
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal(x.party.finished, false, 'doppelt so lange gespielt wie die Frist, und noch offen');

    await bis(() => vorbei(x), 'Stillstand schließt die Partie');
    assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
  });
}

test('ein Lebenszeichen in letzter Sekunde: der alte Wecker schließt die Partie nicht mehr', async (t) => {
  const x = await tisch(t, 'golf', 2, { optionen: { interludeMaxMs: 60_000 } });
  // Der Schlag steht schon im Zustand, der Wecker der alten Frist läuft noch.
  x.party.state = x.party.module.act(x.party.state, 0, LEBENSZEICHEN.golf(1));
  const danach = x.party.state;
  const frist = x.party.interludeDeadline!;
  await new Promise((r) => setTimeout(r, 20));

  await x.innen.advanceInterlude(x.party);
  assert.equal(x.party.state, danach, 'die Partie wird nicht abgeschlossen');
  assert.ok(x.party.interludeDeadline! > frist, 'und hat eine neue Frist');
  assert.ok(x.party.timer, 'mit eigenem Wecker');

  // Kommt danach nichts mehr, schließt der nächste Wecker sie wie bisher.
  await x.innen.advanceInterlude(x.party);
  await bis(() => vorbei(x), 'Stillstand');
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
});

for (const gemeldet of [false, true]) {
  test(`Golf: gehen beide über den Zurück-Pfeil, ${gemeldet ? 'zählt das schon gemeldete Ergebnis' : 'ohne Ergebnis gewinnt niemand'}`, async (t) => {
    // Golf soll offen bleiben, bis beide gehen; der Prüfstand schließt Pausen sonst nach 250 ms.
    const x = await tisch(t, 'golf', 2, { optionen: { interludeMaxMs: 60_000 } });
    const siege: string[] = [];
    x.h.runtime.beiSieg = async (konto) => { siege.push(konto); };
    const tu = (sitz: number, aktion: unknown): Promise<void> => x.h.runtime.act(x.id, kontoVon(x, sitz), aktion);

    await tu(0, { art: 'zug', zug: { takt: 1, nr: 0, rx: 1, ry: 0, kraft: 0.5 } });
    if (gemeldet) await tu(0, { art: 'ergebnis', schlaege: [3, 5], pruef: 'x' });
    else await tu(0, { art: 'aufgabe' });
    await tu(1, { art: 'aufgabe' });
    await bis(() => vorbei(x), 'Abrechnung');

    const gewinner = gemeldet ? [kontoVon(x, 0)] : [];
    const zaehler = await x.h.ctx.db.select().from(s.statCounter);
    assert.equal(zaehler.filter((z) => z.key === 'parties').length, 2, 'gezählt wird die Partie so oder so');
    assert.deepEqual(zaehler.filter((z) => z.key === 'wins').map((z) => z.accountId), gewinner);
    assert.deepEqual(siege, gewinner);
    if (!gemeldet) assert.deepEqual(await pokalKonten(x), []);
  });
}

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

/** Zug um Zug erklären bis zum Ende, `siegerTeam` errät dabei je Zug eine Karte; die Minute läuft im Prüfstand in Millisekunden ab. */
async function spieleZuEnde(x: Tisch, siegerTeam?: number): Promise<void> {
  while (!x.party.finished) {
    const erklaerer = kontoVon(x, stand(x).erklaerer!);
    await x.h.runtime.act(x.id, erklaerer, { art: 'los' });
    if (stand(x).amTeam === siegerTeam) {
      await x.h.runtime.act(x.id, erklaerer, { art: 'erraten', karte: stand(x).karteNr });
    }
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

test('Tabro zu viert: gehen alle, wird trotz geteiltem Platz jedes Konto mit ganzen Trophäen abgerechnet', async (t) => {
  const x = await tisch(t, 'tabro', 4, { runden: 2 });
  await aufgestellt(x);
  // Ein Vorrat, sonst fiele jedes Minus auf die Null zurück und nichts wäre zu sehen.
  await x.h.ctx.db.insert(s.accountGameStat).values(
    x.konten.map((accountId) => ({ accountId, gameId: 'tabro' as const, trophies: 40 })),
  );
  for (const k of x.konten) await x.h.runtime.verlasseLaufendenTisch(x.id, k);
  await bis(() => vorbei(x), 'Abrechnung');

  // Alle vier teilen sich Platz 2: (3 − 3 − 9) / 4 = −2,25, gebucht wird −2, dazu −10 fürs Gehen.
  const zeilen = await x.h.ctx.db.select().from(s.accountGameStat);
  assert.deepEqual(
    zeilen.map((z) => [z.accountId, z.trophies, z.parties, z.wins]).sort(),
    x.konten.map((k) => [k, 28, 1, 0]).sort(),
  );
  const buch = await x.h.ctx.db.select().from(s.trophyLedger);
  for (const k of x.konten) {
    assert.deepEqual(buch.filter((z) => z.accountId === k).map((z) => z.delta).sort((a, b) => a - b), [-10, -2]);
  }
});

test('Tabro: verpasste Fristen machen niemanden abwesend, ein Verbindungsverlust schon', async (t) => {
  const x = await tisch(t, 'tabro', 6, { verbunden: 6, optionen: { absenceMs: 0 } });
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

test('Eiland: geben beide in letzter Sekunde ab, beginnt die nächste Runde mit ihrer ganzen Frist', async (t) => {
  const x = await tisch(t, 'eiland', 2, { verbunden: 2, optionen: { absenceMs: 0 } });
  const sitz = x.party.module.currentActor(x.party.state)!;
  const runde = x.party.module.phaseKey!(x.party.state);
  // Beide Zettel stehen schon im Zustand, der Wecker der alten Runde läuft noch.
  for (const s of [0, 1]) x.party.state = x.party.module.act(x.party.state, s, { typ: 'plan', felder: [] });
  const danach = x.party.state;
  assert.notEqual(x.party.module.phaseKey!(danach), runde, 'die nächste Runde läuft');

  await x.innen.advancePhase(x.party, sitz);
  assert.equal(x.party.state, danach, 'sie wird nicht leer aufgelöst');
  assert.equal(x.party.leftSeats.size, 0);
  assert.ok(x.party.phaseDeadline! > Date.now(), 'und hat ihre eigene Frist');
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

test('Tabro: wer beim Beginn nicht verbunden ist, gilt ab da als abwesend; anderswo zählt erst die Frist', async (t) => {
  const x = await tisch(t, 'tabro', 6, { verbunden: 5, optionen: { absenceMs: 0 } });
  const nieDa = x.party.seats.find((p) => p.accountId === x.konten[5])!.index;
  assert.deepEqual([...x.party.absentSince.keys()], [nieDa]);
  assert.equal(x.party.online.size, 5);
  await aufgestellt(x);
  for (let i = 0; i < 12 && x.party.leftSeats.size === 0; i++) await x.innen.advancePhase(x.party, stand(x).erklaerer!);
  assert.deepEqual([...x.party.leftSeats], [nieDa]);

  const y = await tisch(t, 'wuerfelglanz', 3, { verbunden: 2 });
  assert.equal(y.party.online.size, 2);
  assert.equal(y.party.absentSince.size, 0);
});

test('Tabro: wer aus dem späteren Siegerteam geht, bekommt keinen Sieg, die Gebliebenen schon', async (t) => {
  const x = await tisch(t, 'tabro', 6, { runden: 1, verbunden: 6, optionen: { interludeMaxMs: 300 } });
  await aufgestellt(x);
  const sitz = mitspieler(x);
  const weg = kontoVon(x, sitz);
  const team = stand(x).teams[sitz]!;
  const sieger = stand(x).teams.flatMap((t_, i) => (t_ === team && i !== sitz ? [kontoVon(x, i)] : [])).sort();
  await x.h.runtime.verlasseLaufendenTisch(x.id, weg);
  await spieleZuEnde(x, team);
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);

  const db = x.h.ctx.db;
  const zaehler = await db.select().from(s.statCounter);
  assert.deepEqual(zaehler.filter((z) => z.key === 'wins').map((z) => z.accountId).sort(), sieger);
  const aufgaben = await db.select().from(s.questProgress);
  assert.deepEqual(aufgaben.filter((a) => a.questId === 'partie-gewinnen').map((a) => a.accountId).sort(), sieger);
  const wertung = await db.select().from(s.accountGameStat);
  assert.deepEqual(wertung.filter((w) => w.wins > 0).map((w) => w.accountId).sort(), sieger);
  const seine = wertung.find((w) => w.accountId === weg);
  assert.deepEqual([seine?.wins ?? 0, seine?.trophies ?? 0], [0, 0]);
});

/** Ein Ausstieg in der Aufstellung, danach wechselt jemand aus `vonTeam` die Seite. */
async function ausstiegUndWechsel(x: Tisch, weg: number, vonTeam: number): Promise<void> {
  await x.h.runtime.verlasseLaufendenTisch(x.id, kontoVon(x, weg));
  const sitz = stand(x).teams.findIndex((team, i) => team === vonTeam && i !== weg);
  await x.h.runtime.act(x.id, kontoVon(x, sitz), { art: 'wechsel', sitz });
  await aufgestellt(x);
}

test('Tabro: 3:1 nach dem Ausstieg, vor dem Start auf 2:2 gemischt — die Partie läuft durch', async (t) => {
  const x = await tisch(t, 'tabro', 5, { runden: 2, verbunden: 5, optionen: { interludeMaxMs: 20 } });
  const klein = stand(x).teams.filter((team) => team === 0).length === 2 ? 0 : 1;
  await ausstiegUndWechsel(x, stand(x).teams.indexOf(klein), 1 - klein);
  await spieleZuEnde(x);
  assert.equal(stand(x).verlauf.length, 4);
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
});

test('Tabro: 3:3 mit Ausstieg, danach auf 4:1 gewechselt — die Partie endet nach dem Zug', async (t) => {
  const x = await tisch(t, 'tabro', 6, { runden: 2, verbunden: 6, optionen: { interludeMaxMs: 20 } });
  await ausstiegUndWechsel(x, stand(x).teams.indexOf(0), 0);
  await spieleZuEnde(x);
  assert.equal(stand(x).verlauf.length, 1);
  assert.deepEqual(x.ausgaenge, ['abgebrochen']);
});

test('Tabro als Übungsrunde endet nach einer Runde, auch wenn beide Teams komplett sind', async (t) => {
  const x = await tisch(t, 'tabro', 6, { runden: 2, verbunden: 6, optionen: { interludeMaxMs: 20 } });
  Object.assign(x.party, { uebung: true, endAfterRound: true });
  await aufgestellt(x);
  await spieleZuEnde(x);
  assert.equal(stand(x).verlauf.length, 1);
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
});

// --- Pause am Clantisch --------------------------------------------------------

test('Clantisch: nach einer langen Pause beginnen Frist und Abwesenheit neu', async (t) => {
  const x = await tisch(t, 'eiland', 2, { verbunden: 2 });
  await x.h.ctx.db.update(s.gameTable).set({ visibility: 'club_only' }).where(eq(s.gameTable.id, x.id));
  const runde = x.party.module.phaseKey!(x.party.state);
  await x.h.runtime.pause(x.id, x.konten[0]!);
  assert.equal(x.party.phaseDeadline, null, 'in der Pause läuft keine Frist');
  // Jemand ist weg, und die Pause dauert länger als die erlaubte Abwesenheit.
  x.party.absentSince.set(0, Date.now() - 3_600_000);

  await x.h.runtime.unpause(x.id, x.konten[0]!);
  const frist: number | null = (x.party as LiveParty).phaseDeadline;
  assert.ok(frist !== null && frist > Date.now(), 'die Runde hat wieder ihre Frist');
  assert.ok(Date.now() - x.party.absentSince.get(0)! < 60_000, 'die Pause zählt nicht als Abwesenheit');
  assert.equal(x.party.module.phaseKey!(x.party.state), runde);
});

// --- Zugfrist und Kontolöschung ----------------------------------------------

test('eine Zugfrist für einen Sitz, der nicht mehr am Zug ist, lässt keinen Bot ziehen', async (t) => {
  const x = await tisch(t, 'wuerfelglanz', 3, { verbunden: 3 });
  const vorher = x.party.state;
  const anderer = [0, 1, 2].find((i) => i !== x.party.module.currentActor(x.party.state))!;
  await x.innen.onTimeout(x.party, anderer);
  assert.equal(x.party.state, vorher);
  assert.deepEqual(x.ausgaenge, []);
  assert.equal(x.party.botControlled.size, 0);
  assert.ok(x.party.timer, 'der Tisch hat wieder einen Wecker');
});

test('zwei Abschlüsse derselben Runde nebeneinander legen sie nur einmal ab', async (t) => {
  const x = await tisch(t, 'tabro', 6, { runden: 2, verbunden: 6, optionen: { interludeMaxMs: 60_000 } });
  await aufgestellt(x);
  await x.h.runtime.act(x.id, kontoVon(x, stand(x).erklaerer!), { art: 'los' });
  x.party.state = x.party.module.advanceInterlude!(x.party.state);
  await Promise.all([x.innen.afterAction(x.party), x.innen.afterAction(x.party)]);
  assert.equal((await x.h.ctx.db.select().from(s.roundSummary)).length, 1);
});

test('Kontolöschung: der Nächste bekommt eine eigene Frist, ein zweiter Ruf ist folgenlos', async (t) => {
  const x = await tisch(t, 'tabro', 6, { verbunden: 6 });
  await aufgestellt(x);
  const { erklaerer } = stand(x);
  await x.h.runtime.markLeftByAccount(x.id, kontoVon(x, erklaerer!));
  assert.notEqual(stand(x).erklaerer, erklaerer);
  assert.equal(x.party.phaseMarke, x.party.module.phaseKey!(x.party.state));
  const revision = x.party.revision;
  await x.h.runtime.markLeftByAccount(x.id, kontoVon(x, erklaerer!));
  assert.equal(x.party.revision, revision);
});

test('Kontolöschung: beendet der Ausstieg die Partie, wird abgerechnet; ein Spielfehler wirft nicht', async (t) => {
  const x = await tisch(t, 'wuerfelglanz', 2, { verbunden: 2 });
  await x.h.runtime.markLeftByAccount(x.id, x.konten[0]!);
  assert.ok(vorbei(x));
  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);

  const y = await tisch(t, 'wuerfelglanz', 3, { verbunden: 3 });
  const kaputt = { ...y.party.module, markLeft: () => { throw new Error('Probe: kaputtes Spiel'); } };
  (y.party as { module: unknown }).module = kaputt;
  await assert.doesNotReject(y.h.runtime.markLeftByAccount(y.id, y.konten[0]!));
});

// --- Cup-Pokale nach einem Ausstieg -----------------------------------------

/** Die Gebliebenen ziehen von Hand; für den leeren Sitz spielt der Bot der Laufzeit. */
async function spieleOhneSitz(x: Tisch, weg: number): Promise<void> {
  const ende = Date.now() + 30_000;
  while (!x.party.finished) {
    if (Date.now() > ende) throw new Error('Zeit abgelaufen: Runde nach dem Ausstieg');
    const sitz = x.party.module.currentActor(x.party.state);
    if (sitz === null || sitz === weg) {
      await new Promise((r) => setTimeout(r, 2));
      continue;
    }
    const sicht = x.party.module.viewFor(x.party.state, sitz);
    await x.h.runtime.act(x.id, kontoVon(x, sitz), x.party.module.botAction(sicht, 'anfaenger'));
  }
  await bis(() => vorbei(x), 'Abrechnung');
}

test('Bauernskat: geht einer und die Hälfte der Runden ist gespielt, bekommt der andere Cup-Pokale für Platz 1', async (t) => {
  const x = await tisch(t, 'bauernskat', 2, { runden: 2 });
  await x.h.runtime.verlasseLaufendenTisch(x.id, kontoVon(x, 0));
  // Wer geht, liegt uneinholbar vorn — im Cup steht er trotzdem hinter dem, der geblieben ist.
  x.party.state = { ...(x.party.state as object), punkte: [10_000, 0] };
  await spieleOhneSitz(x, 0);

  assert.equal(x.party.segmentsWritten, 1, 'eine von zwei Runden');
  assert.equal(x.party.module.standings(x.party.state).find((st) => st.seat === 0)!.place, 1);
  // Ein menschlicher Gegner, kein Boost: (2 + 8) · 1 · 1 = 10.
  assert.deepEqual(
    (await x.h.ctx.db.select().from(s.cupPokal)).map((z) => [z.accountId, z.platz, z.pokale]),
    [[kontoVon(x, 1), 1, 10]],
  );
  assert.deepEqual(x.ausgaenge, ['abgebrochen'], 'für alles andere bleibt es ein Abbruch');
  assert.deepEqual(x.party.kisten, []);
});

test('Bauernskat: geht einer vor der Hälfte der Runden, gibt es keine Cup-Pokale', async (t) => {
  const x = await tisch(t, 'bauernskat', 2, { runden: 4 });
  await x.h.runtime.verlasseLaufendenTisch(x.id, kontoVon(x, 0));
  await spieleOhneSitz(x, 0);
  assert.equal(x.party.segmentsWritten, 1, 'eine von vier Runden');
  assert.deepEqual(x.ausgaenge, ['abgebrochen']);
  assert.deepEqual(await pokalKonten(x), []);
});

test('Zauberer: geht der Führende in der letzten Runde, rückt er im Cup trotzdem hinter die Gebliebenen', async (t) => {
  // Der Zauberer meldet mit der letzten Runde zugleich das Ende der Partie.
  const x = await tisch(t, 'wizard', 3, { runden: 1 });
  await x.h.runtime.verlasseLaufendenTisch(x.id, kontoVon(x, 0));
  x.party.state = { ...(x.party.state as object), scores: { 0: 10_000, 1: 0, 2: 0 } };
  await spieleOhneSitz(x, 0);

  assert.deepEqual(x.ausgaenge, ['abgeschlossen']);
  assert.equal(x.party.module.standings(x.party.state).find((st) => st.seat === 0)!.place, 1);
  assert.deepEqual(await pokalKonten(x), [kontoVon(x, 1), kontoVon(x, 2)].sort());
  const plaetze = (await x.h.ctx.db.select().from(s.cupPokal)).map((z) => z.platz);
  assert.ok(plaetze.includes(1) && plaetze.every((p) => p <= 2), `Plätze ${plaetze.join(', ')}`);
});

test('Mau-Mau zu dritt: geht einer nach der Hälfte, teilen sich die beiden anderen die vorderen Plätze', async (t) => {
  const x = await tisch(t, 'maumau', 3, { runden: 2 });
  await x.h.runtime.verlasseLaufendenTisch(x.id, kontoVon(x, 2));
  await spieleOhneSitz(x, 2);
  assert.deepEqual(x.ausgaenge, ['abgebrochen']);
  assert.deepEqual(await pokalKonten(x), [kontoVon(x, 0), kontoVon(x, 1)].sort());
  const plaetze = (await x.h.ctx.db.select().from(s.cupPokal)).map((z) => z.platz);
  assert.ok(plaetze.includes(1) && plaetze.every((p) => p <= 2), `Plätze ${plaetze.join(', ')}`);
});
