/**
 * Upgrade-Antwort je Pfad mit und ohne Freischaltung (src/realtime/umfang-gateways.ts):
 * Mit dem Spiel im Umfang wird verbunden (101), ohne endet die Anfrage mit 404 — und bleibt
 * vor allem nicht unbeantwortet offen, wie es Raid und Royale in der Produktion taten.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { test, type TestContext } from 'node:test';

import { WebSocket } from 'ws';

import { umfangGatewaysAnmelden } from '../src/realtime/umfang-gateways.js';
import { umfangKennungen } from '../src/games/registry.js';
import { ALLES, ECHTZEITSPIELE, imUmfang, umfangAusUmgebung, type Umfang } from '../src/umfang.js';

const nur = (...frei: string[]): Umfang => ({ alles: false, frei: new Set(frei) });

async function aufbau(t: TestContext, umfang: Umfang) {
  const server = createServer();
  // Unbeantwortete Upgrades liest niemand mehr aus, der Server merkt ihr Ende also nie: von Hand beenden,
  // sonst wartet server.close() für immer.
  const leitungen = new Set<Socket>();
  server.on('connection', (s) => { leitungen.add(s); });
  const { schuhkarton } = umfangGatewaysAnmelden(server, umfang, [], []);
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
  t.after(async () => {
    await schuhkarton?.close();
    for (const s of leitungen) s.destroy();
    await new Promise<void>((r) => { server.close(() => r()); });
  });
  const { port } = server.address() as AddressInfo;
  /** HTTP-Status des Handshakes, oder 'offen', wenn niemand antwortet. */
  return (pfad: string) => new Promise<number | 'offen'>((fertig, fehler) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${pfad}`);
    const frist = setTimeout(() => { fertig('offen'); ws.terminate(); }, 1000);
    const ende = (antwort: number) => { clearTimeout(frist); fertig(antwort); ws.terminate(); };
    ws.on('open', () => ende(101));
    ws.on('unexpected-response', (_anfrage, antwort) => ende(antwort.statusCode ?? 0));
    // terminate() während des Handshakes meldet ebenfalls einen Fehler; dann ist die Antwort schon da.
    ws.on('error', (e) => { clearTimeout(frist); fehler(e); });
  });
}

const SPIELE = ['raid', 'royale', 'schuhkarton'];

for (const spiel of SPIELE) {
  test(`/ws/${spiel}: freigeschaltet verbindet, die anderen Spiele enden mit 404`, async (t) => {
    const antwort = await aufbau(t, nur(spiel));
    for (const s of SPIELE) assert.equal(await antwort(`/ws/${s}`), s === spiel ? 101 : 404, s);
  });
}

test('Ohne diese Spiele im Umfang endet jeder ihrer Pfade mit 404, auch mit Parametern', async (t) => {
  const antwort = await aufbau(t, nur('skat'));
  for (const s of SPIELE) assert.equal(await antwort(`/ws/${s}?x=1`), 404, s);
});

test('Ohne UMFANG (staging) verbinden alle drei, Unbekanntes endet mit 404', async (t) => {
  const antwort = await aufbau(t, ALLES);
  for (const s of SPIELE) assert.equal(await antwort(`/ws/${s}`), 101, s);
  assert.equal(await antwort('/ws/gibtsnicht'), 404);
});

test('Die immer laufenden Gateways weist die Liste nicht ab', async (t) => {
  // Ihre Gateways meldet index.ts an, hier fehlen sie: Unbeantwortet heißt, die 404-Prüfung hat sie durchgelassen.
  const antwort = await aufbau(t, nur('skat'));
  const pfade = ['/ws', '/ws/broremote', '/ws/ice', '/ws/tanks-online'];
  assert.deepEqual(await Promise.all(pfade.map(antwort)), pfade.map(() => 'offen'));
});

test('Jede Kennung, die ein Gateway abfragt, kennt der Start: keine wird als unbekannt gemeldet', async (t) => {
  // Mitgeschrieben statt aufgezählt: Ein neues Gateway fällt hier auf, ohne dass jemand diese Probe anfasst.
  // Einmal alles zu und einmal alles frei, damit auch eine Abfrage hinter einer anderen drankommt.
  const gefragt = new Set<string>();
  for (const antwort of [false, true]) {
    class Mitschrift extends Set<string> {
      override has(kennung: string): boolean {
        gefragt.add(kennung);
        return antwort;
      }
    }
    await aufbau(t, { alles: false, frei: new Mitschrift() });
  }
  // Mit denselben Kennungen wie index.ts.
  assert.deepEqual(umfangAusUmgebung([...gefragt].join(','), umfangKennungen()).unbekannt, []);
  // Und umgekehrt: Was in der Liste steht, fragt auch ein Gateway ab. Das hält zugleich fest, dass überhaupt mitgeschrieben wurde.
  assert.deepEqual(ECHTZEITSPIELE.filter((s) => !gefragt.has(s)), []);
});

test('Bekannt heißt nicht frei: ohne UMFANG sind alle Echtzeitspiele an, mit Liste nur die genannten', () => {
  const lies = (roh: string | undefined) => umfangAusUmgebung(roh, umfangKennungen());
  const frei = (roh: string | undefined) => ECHTZEITSPIELE.filter((s) => imUmfang(lies(roh).umfang, s));
  assert.deepEqual(frei(undefined), [...ECHTZEITSPIELE]);
  assert.deepEqual(frei('skat,doppelkopf'), []);
  for (const s of ECHTZEITSPIELE) {
    assert.deepEqual(frei(`skat,${s}`), [s]);
    assert.deepEqual(lies(`skat,${s}`).unbekannt, [], s);
  }
  // Ein echter Tippfehler wird weiter gemeldet.
  assert.deepEqual(lies('raid,royal').unbekannt, ['royal']);
});
