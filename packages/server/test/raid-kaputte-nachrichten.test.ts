/**
 * Eine kaputte Nachricht trifft nur ihre eigene Verbindung (src/realtime/raid.ts).
 *
 * Zwei Wege fuehrten vom Netz in einen Prozessabsturz: Protokollfehler, die ws als 'error' meldet,
 * und gueltiges JSON mit Feldern falscher Art. `{valueOf:1,toString:1}` wirft bei jeder Umwandlung
 * in Text oder Zahl — im Namen sofort, in einer Eingabe erst im Takt, wo kein Schutz um die Nachricht
 * mehr greift. Danach muss eine zweite, ehrliche Verbindung in derselben Runde weiterspielen.
 */
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { WebSocket } from 'ws';

import { NETZ_FASSUNG } from '@brauweg/raid-kern/protokoll';

import { RaidGateway } from '../src/realtime/raid.js';
import { geoeffnet, geschlossen, kaputteRahmen, keinAbsturz } from './kaputt.js';

/** maxPayload des Gateways */
const GRENZE = 8192;
// aus dist/test gesehen: packages/client/public/raid
const WELT = fileURLToPath(new URL('../../../client/public/raid', import.meta.url));
const EIGENE = 'https://www.brauweg-spielen.de';
const GIFT = { valueOf: 1, toString: 1 };

let server: Server;
let adresse: string;
let ehrlich: Spieler;
/** Alle Verbindungen, auch die einer gescheiterten Probe: Eine offene liesse den Server nie enden. */
const leitungen: WebSocket[] = [];

class Spieler {
  id = -1;
  ack = 0;
  private seq = 0;
  private constructor(readonly ws: WebSocket) {
    ws.on('error', () => {});
    ws.on('message', (roh) => {
      const n = JSON.parse(roh.toString()) as { t: string; id?: number; ack?: number };
      if (n.t === 'willkommen') this.id = n.id!;
      if (n.t === 'stand') this.ack = n.ack!;
    });
  }
  static async verbinden(): Promise<Spieler> {
    const ws = new WebSocket(adresse, { origin: EIGENE });
    leitungen.push(ws);
    await geoeffnet(ws);
    return new Spieler(ws);
  }
  async hallo(name = 'Bro'): Promise<void> {
    this.senden({ t: 'hallo', fassung: NETZ_FASSUNG, name, skin: 'kuh', modus: 'squad' });
    await this.warten(() => this.id >= 0, 'Begruessung');
  }
  senden(n: unknown): void { this.ws.send(JSON.stringify(n)); }
  /** Eine Eingabe schicken, wie der Client sie baut; `extra` legt Felder darueber. */
  eingabe(extra: object = {}): number {
    this.senden({ t: 'ein', e: [{ seq: ++this.seq, vor: 1, seit: 0, blick: 0.5, rennen: false, springen: false, ...extra }] });
    return this.seq;
  }
  /** Der Server hat diese Eingabe in einem Takt verrechnet. */
  async verrechnet(seq: number): Promise<void> { await this.warten(() => this.ack >= seq, `Eingabe ${seq}`); }
  private async warten(wahr: () => boolean, was: string): Promise<void> {
    const bis = Date.now() + 8000;
    while (!wahr()) {
      if (Date.now() > bis) throw new Error(`Zeit abgelaufen beim Warten auf: ${was}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
}

before(async () => {
  server = createServer();
  // Mit Herkunftsliste wie im Betrieb: Nur so gibt es unten eine fremde Herkunft abzuweisen.
  new RaidGateway(server, [EIGENE], [WELT]);
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
  adresse = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws/raid`;
  ehrlich = await Spieler.verbinden();
  await ehrlich.hallo('Ehrlich');
});
after(async () => {
  for (const ws of leitungen) ws.terminate();
  await new Promise<void>((r) => { server.close(() => r()); });
});

for (const [was, senden] of kaputteRahmen(GRENZE)) {
  test(`${was}: Verbindung zu, die Runde laeuft weiter`, async () => {
    const boese = await Spieler.verbinden();
    await boese.hallo();
    const zu = geschlossen(boese.ws);
    senden(boese.ws);
    await zu;
    await ehrlich.verrechnet(ehrlich.eingabe());
    keinAbsturz();
  });
}

for (const feld of ['name', 'skin']) {
  test(`Hallo mit einem Objekt als ${feld}: Verbindung zu, die Runde laeuft weiter`, async () => {
    const boese = await Spieler.verbinden();
    const zu = geschlossen(boese.ws);
    boese.senden({ t: 'hallo', fassung: NETZ_FASSUNG, name: 'Bro', skin: 'kuh', modus: 'squad', [feld]: GIFT });
    await zu;
    await ehrlich.verrechnet(ehrlich.eingabe());
    keinAbsturz();
  });
}

for (const [feld, wert] of Object.entries({
  platz: GIFT, bauen: GIFT, ablegen: [1, GIFT, 1], lagern: [1, 1, GIFT, 1, 0],
})) {
  test(`Eingabe mit einem Objekt in ${feld}: Feld zaehlt nicht, die Runde laeuft weiter`, async () => {
    const boese = await Spieler.verbinden();
    await boese.hallo();
    await boese.verrechnet(boese.eingabe({ [feld]: wert }));
    await ehrlich.verrechnet(ehrlich.eingabe());
    keinAbsturz();
    // Die Eingabe selbst bleibt gueltig, nur das falsche Feld faellt weg: Der Absender spielt weiter.
    assert.equal(boese.ws.readyState, WebSocket.OPEN);
  });
}

/**
 * Vor `verbinden()` gibt es noch kein ws, nur den rohen Socket — und dem nimmt Node beim Upgrade
 * seinen eigenen 'error'-Zuhoerer ab. Wer nach der Absage hart abbricht, traf damit alle.
 */
for (const [was, kopf, antwort] of [
  ['fremde Herkunft', 'Origin: https://boese.example\r\n', /^HTTP\/1\.1 403 /],
  ['zu viele Verbindungen', `Origin: ${EIGENE}\r\nX-Forwarded-For: 203.0.113.9\r\n`, /^HTTP\/1\.1 429 /],
] as const) {
  test(`abgewiesen (${was}) und hart abgebrochen: die Runde laeuft weiter`, async () => {
    if (was === 'zu viele Verbindungen') {
      for (let i = 0; i < 8; i++) {
        const ws = new WebSocket(adresse, { origin: EIGENE, headers: { 'x-forwarded-for': '203.0.113.9' } });
        leitungen.push(ws);
        await geoeffnet(ws);
      }
    }
    const serverseitig = new Promise<void>((r) => {
      server.once('upgrade', (_anfrage, socket) => { socket.once('close', () => r()); });
    });
    const leitung = connect((server.address() as AddressInfo).port, '127.0.0.1');
    leitung.on('error', () => {});
    leitung.write(`GET /ws/raid HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n${kopf}\r\n`);
    const gelesen = await new Promise<string>((r) => { leitung.once('data', (d) => r(d.toString())); });
    assert.match(gelesen, antwort);
    leitung.resetAndDestroy();
    await serverseitig;
    await ehrlich.verrechnet(ehrlich.eingabe());
    keinAbsturz();
  });
}
