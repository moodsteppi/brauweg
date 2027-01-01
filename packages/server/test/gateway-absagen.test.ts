/**
 * Absagen der Gateways (src/realtime/abweisen.ts): Die Antwort stimmt je Stelle Zeichen fuer Zeichen,
 * und ein Verbindungsfehler danach bleibt bei dieser Leitung. Den Raid prueft raid-kaputte-nachrichten.test.ts.
 */
import assert from 'node:assert/strict';
import { errorMonitor } from 'node:events';
import { createServer, type Server } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { test, type TestContext } from 'node:test';

import { WebSocket } from 'ws';

import { BroRemoteGateway } from '../src/realtime/broremote.js';
import { IceGateway } from '../src/realtime/ice.js';
import { SchuhkartonGateway } from '../src/realtime/schuhkarton.js';
import { TanksOnlineGateway } from '../src/realtime/tanks-online.js';
import { umfangGatewaysAnmelden } from '../src/realtime/umfang-gateways.js';
import { geoeffnet, keinAbsturz } from './kaputt.js';

const EIGENE = 'http://probe.local';
const FREMDE = 'http://fremd.example';
const ZU = 'Connection: close\r\n';

interface Fall {
  readonly was: string;
  readonly anmelden: (server: Server) => { close(): Promise<void> };
  /** Hier wird abgewiesen … */
  readonly pfad: string;
  /** … und hier geht es danach fuer alle anderen weiter. */
  readonly offen: string;
  readonly herkunft: string;
  /** So viele Leitungen vorher oeffnen, damit die Grenze des Gateways erreicht ist. */
  readonly vorher: number;
  /** null: Der Server legt ohne Antwort auf. */
  readonly antwort: string | null;
}

const ice = { anmelden: (s: Server) => new IceGateway(s, [EIGENE]), pfad: '/ws/ice', offen: '/ws/ice' };
const broremote = { anmelden: (s: Server) => new BroRemoteGateway(s, [EIGENE]), pfad: '/ws/broremote', offen: '/ws/broremote' };
const schuhkarton = { anmelden: (s: Server) => new SchuhkartonGateway(s, [EIGENE]), pfad: '/ws/schuhkarton', offen: '/ws/schuhkarton' };
const tanks = { anmelden: (s: Server) => new TanksOnlineGateway(s, [EIGENE]), pfad: '/ws/tanks-online', offen: '/ws/tanks-online' };
const umfang = {
  anmelden: (s: Server) => umfangGatewaysAnmelden(s, { alles: false, frei: new Set(['schuhkarton']) }, [EIGENE], []).schuhkarton!,
  pfad: '/ws/gibtsnicht', offen: '/ws/schuhkarton',
};

const FAELLE: readonly Fall[] = [
  { was: 'umfang-gateways, unbekannter Pfad', ...umfang, herkunft: EIGENE, vorher: 0, antwort: `HTTP/1.1 404 Not Found\r\n${ZU}\r\n` },
  { was: 'broremote, fremde Herkunft', ...broremote, herkunft: FREMDE, vorher: 0, antwort: `HTTP/1.1 403 Forbidden\r\n${ZU}\r\n` },
  { was: 'broremote, zu viele Leitungen', ...broremote, herkunft: EIGENE, vorher: 80, antwort: `HTTP/1.1 429 Too Many Requests\r\n${ZU}\r\n` },
  { was: 'ice, fremde Herkunft', ...ice, herkunft: FREMDE, vorher: 0, antwort: 'HTTP/1.1 403 Forbidden\r\n\r\n' },
  { was: 'ice, zu viele Leitungen', ...ice, herkunft: EIGENE, vorher: 400, antwort: null },
  { was: 'schuhkarton, fremde Herkunft', ...schuhkarton, herkunft: FREMDE, vorher: 0, antwort: `HTTP/1.1 403 Forbidden\r\n${ZU}\r\n` },
  { was: 'schuhkarton, zu viele Leitungen', ...schuhkarton, herkunft: EIGENE, vorher: 20, antwort: `HTTP/1.1 429 Too Many Requests\r\n${ZU}\r\n` },
  { was: 'tanks-online, fremde Herkunft', ...tanks, herkunft: FREMDE, vorher: 0, antwort: 'HTTP/1.1 403 Forbidden\r\n\r\n' },
  { was: 'tanks-online, zu viele Leitungen', ...tanks, herkunft: EIGENE, vorher: 20, antwort: 'HTTP/1.1 429 Too Many Requests\r\n\r\n' },
];

async function aufbau(t: TestContext, fall: Fall) {
  const server = createServer();
  // Nach dem Upgrade fuehrt der Server seine Sockets nicht mehr selbst: von Hand beenden, sonst wartet
  // server.close() nach einer gescheiterten Probe fuer immer.
  const sockets = new Set<Socket>();
  server.on('connection', (s) => { sockets.add(s); });
  const gateway = fall.anmelden(server);
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
  const { port } = server.address() as AddressInfo;
  const leitungen: WebSocket[] = [];
  t.after(async () => {
    for (const ws of leitungen) ws.terminate();
    await gateway.close();
    for (const s of sockets) s.destroy();
    await new Promise<void>((r) => { server.close(() => r()); });
  });
  const verbinden = async (): Promise<WebSocket> => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${fall.offen}`, { origin: EIGENE });
    leitungen.push(ws);
    await geoeffnet(ws);
    return ws;
  };
  /** Rohe Leitung fuer die Anfrage, die abgewiesen wird. */
  const rohVerbinden = (): Socket => {
    const leitung = connect({ port, host: '127.0.0.1', allowHalfOpen: true });
    leitung.on('error', () => {});
    sockets.add(leitung);
    return leitung;
  };
  return { server, verbinden, rohVerbinden };
}

for (const fall of FAELLE) {
  test(`abgewiesen und abgebrochen (${fall.was}): die anderen bleiben verbunden`, { timeout: 30_000 }, async (t) => {
    const { server, verbinden, rohVerbinden } = await aufbau(t, fall);
    const ehrliche: WebSocket[] = [];
    // In Stoessen: 400 auf einmal passen nicht in die Warteschlange des Betriebssystems (ECONNREFUSED).
    while (ehrliche.length < Math.max(1, fall.vorher)) {
      const stoss = Math.min(40, Math.max(1, fall.vorher) - ehrliche.length);
      ehrliche.push(...await Promise.all(Array.from({ length: stoss }, verbinden)));
    }

    // errorMonitor sieht den Fehler, zaehlt fuer Node aber nicht als Zuhoerer: Die Probe rettet den Server nicht selbst.
    let fehler: NodeJS.ErrnoException | null = null;
    const zu = new Promise<void>((r) => {
      server.once('upgrade', (_anfrage, socket) => {
        socket.once(errorMonitor, (e) => { fehler = e; });
        socket.once('close', () => r());
      });
    });

    const leitung = rohVerbinden();
    const gelesen = new Promise<string>((r) => {
      leitung.once('data', (d) => { leitung.resetAndDestroy(); r(d.toString()); });
      leitung.once('close', () => r(''));
    });
    leitung.write(`GET ${fall.pfad} HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nOrigin: ${fall.herkunft}\r\n\r\n`);
    if (fall.antwort === null) leitung.once('end', () => leitung.resetAndDestroy());

    assert.equal(await gelesen, fall.antwort ?? '');
    await zu;
    keinAbsturz();
    // Ohne Antwort ist der Socket schon zerstoert, ehe die Gegenstelle etwas tun kann: Dort kommt kein Fehler mehr.
    assert.equal((fehler as NodeJS.ErrnoException | null)?.code, fall.antwort === null ? undefined : 'ECONNRESET');
    for (const ws of ehrliche) assert.equal(ws.readyState, WebSocket.OPEN);
    if (fall.vorher === 0) await verbinden();
  });
}
