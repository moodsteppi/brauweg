/**
 * Misst, was ein Schuhkarton-Takt den Server kostet, wenn auf allen Sitzen Bots spielen.
 *
 * Es läuft das echte Gateway mit einer echten Leitung: Eine Person öffnet den Raum, dann übernehmen Bots auch ihren
 * Sitz, und sie bekommt weiter jeden Takt ihre Sicht. Nur die Uhr ist angehalten: Das Skript ruft `ticken` selbst auf,
 * genau ein Takt je Aufruf, so schnell es geht. Darin steckt alles: Regeln, Bots, Sicht, Packen, Senden.
 *
 * Als Programm: node dist/test/schuhkarton-rechenzeit.js [Runden = 6] [Plätze = 6]. Dauert unter einer Minute. Letzte Zeile: JSON.
 * Die Prozessorzeit zählt nur diesen Prozess und bleibt auch auf einem beschäftigten Rechner brauchbar; die Wanduhr
 * (median, p95 …) wächst dort mit. Die Prozessorzeit enthält auch den Empfänger, der im selben Prozess sitzt.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { loadavg } from 'node:os';
import { WebSocket } from 'ws';
import { PFAD, PROTOKOLL, type AnClient } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import type { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';
import { SchuhkartonGateway } from '../src/realtime/schuhkarton.js';

const TAKT_MS = 1000 / TAKT;
/** So viele Takte, dann darf die Leitung leerlaufen. Mehr, und das Gateway ließe wegen Staus Sichten aus. */
const BLOCK = 4;
interface Innen { ticken(): void; uhr: NodeJS.Timeout; zuletzt: number; offen: number; raeume: Map<string, { runde: Runde | null; leute: Map<string, { ws: WebSocket | null }> }> }

const runden = Number(process.argv[2] ?? 6), plaetze = Number(process.argv[3] ?? 6), server = createServer();
const gateway = new SchuhkartonGateway(server, ['http://probe.local']), innen = gateway as unknown as Innen;
clearInterval(innen.uhr);
await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
const adresse = `ws://127.0.0.1:${(server.address() as AddressInfo).port}${PFAD}`;

const zeiten: number[] = [];
let cpu = 0, spielzeit = 0, bytes = 0, sichten = 0;
for (let i = 0; i < runden; i++) {
  const ws = new WebSocket(adresse, { origin: 'http://probe.local' });
  let zugang: Extract<AnClient, { t: 'zugang' }> | null = null;
  ws.on('message', (roh) => {
    bytes += (roh as Buffer).length;
    const n = JSON.parse(String(roh)) as AnClient;
    if (n.t === 'zugang') zugang = n;
    if (n.t === 'sicht') sichten++;
  });
  await new Promise<void>((r, f) => { ws.once('open', () => r()); ws.once('error', f); });
  const sende = (n: object): void => ws.send(JSON.stringify(n));
  // Abwechselnd sieht die Leitung als Mensch und als Alien zu.
  sende({ t: 'neu', v: PROTOKOLL, name: 'Mess', plaetze });
  while (!zugang) await new Promise((r) => { setTimeout(r, 5); });
  const { ich, code } = zugang as Extract<AnClient, { t: 'zugang' }>;
  sende({ t: 'aliens', wer: [i % 2 ? ich : 'bot'] });
  sende({ t: 'start' });
  const raum = innen.raeume.get(code)!;
  while (!raum.runde) await new Promise((r) => { setTimeout(r, 5); });
  const r = raum.runde, leitung = raum.leute.get(ich)!.ws!;
  for (const s of r.sitze) r.setzeBot(s.nr, true);
  // Reißt die Leitung, käme unten nie ein Pong, und die Messung stünde für immer.
  ws.once('close', () => { throw new Error('Der Server hat die Leitung mitten in der Messung geschlossen.'); });
  let gemeldet = -Infinity;
  while (!r.vorbei) {
    // Wer lange schweigt, dem macht der Server zu; auch das Spiel meldet sich so. Nach der Uhr, denn wie lange ein Takt dauert, hängt am Rechner.
    if (performance.now() - gemeldet > 2000) { sende({ t: 'ping', z: 0 }); gemeldet = performance.now(); }
    const vorher = process.cpuUsage();
    for (let n = 0; n < BLOCK && !r.vorbei; n++) {
      innen.offen = 0;
      innen.zuletzt = performance.now() - TAKT_MS - 0.01;
      const takt = r.welt.takt, von = performance.now();
      innen.ticken();
      zeiten.push(performance.now() - von);
      if (r.welt.takt !== takt + 1) throw new Error(`${r.welt.takt - takt} Takte statt einem`);
    }
    await new Promise((f) => { setImmediate(f); });
    const nachher = process.cpuUsage(vorher);
    cpu += (nachher.user + nachher.system) / 1000;
    while (leitung.bufferedAmount > 0) await new Promise((f) => { setImmediate(f); });
  }
  spielzeit += r.welt.zeit;
  // Alles Gesendete abwarten, damit die gezählten Sichten stimmen.
  await new Promise<void>((f) => { ws.once('pong', () => f()); ws.ping(); });
  ws.removeAllListeners('close');
  ws.close();
}
await gateway.close();
server.close();

if (sichten < zeiten.length * 0.98) throw new Error(`Nur ${sichten} Sichten in ${zeiten.length} Takten: Die Messung wäre zu günstig.`);
zeiten.sort((a, b) => a - b);
const teil = (p: number): number => Number(zeiten[Math.min(zeiten.length - 1, Math.floor(p * zeiten.length))]!.toFixed(3));
const mittel = zeiten.reduce((a, b) => a + b, 0) / zeiten.length;
console.log(JSON.stringify({
  runden, plaetze, takte: zeiten.length, sichten, spielminuten: Number((spielzeit / 60).toFixed(1)),
  wanduhrMs: { mittel: Number(mittel.toFixed(3)), median: teil(0.5), p95: teil(0.95), p99: teil(0.99), max: teil(1) },
  prozessorMsJeTakt: Number((cpu / zeiten.length).toFixed(3)), anteilEinesKerns: `${((cpu / zeiten.length / TAKT_MS) * 100).toFixed(1)} %`,
  kbJeSekundeUndLeitung: Number((bytes / spielzeit / 1024).toFixed(1)), last: loadavg()[0],
}));
process.exit(0);
