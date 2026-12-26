/**
 * Trennen und Wiederverbinden im Raid (src/realtime/raid.ts): Wer mit seiner Kennung zurueckkommt, ist
 * fuer die anderen derselbe — eine zweite Beitrittsmeldung legte dort eine doppelte Figur an. Und eine
 * tote Leitung muss der Server selbst bemerken, sonst haelt sie ihren Platz fuer immer.
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { WebSocket } from 'ws';

import { NETZ_FASSUNG } from '@brauweg/raid-kern/protokoll';
import type { Raum } from '@brauweg/raid-kern/raum';

import { Lebenszeichen, RaidGateway } from '../src/realtime/raid.js';
import { geoeffnet, geschlossen } from './kaputt.js';

// aus dist/test gesehen: packages/client/public/raid
const WELT = fileURLToPath(new URL('../../../client/public/raid', import.meta.url));
const EIGENE = 'https://www.brauweg-spielen.de';
const KENNUNG = 'a'.repeat(32);

type Meldung = { t: string; id?: number; s?: { id: number }; spieler?: { id: number }[] };

let server: Server;
let gateway: RaidGateway;
const leitungen: WebSocket[] = [];

/** Verbindet, gruesst und wartet auf das Willkommen; `gelesen` sammelt alles, was danach kommt. */
async function beitreten(name: string, platz?: string): Promise<{ ws: WebSocket; id: number; gelesen: Meldung[] }> {
  const ws = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws/raid`, { origin: EIGENE });
  leitungen.push(ws);
  const gelesen: Meldung[] = [];
  ws.on('error', () => {});
  ws.on('message', (roh) => { gelesen.push(JSON.parse(roh.toString()) as Meldung); });
  await geoeffnet(ws);
  ws.send(JSON.stringify({ t: 'hallo', fassung: NETZ_FASSUNG, name, skin: 'kuh', modus: 'squad', platz }));
  await warten(() => gelesen.some((n) => n.t === 'willkommen'), `Begruessung ${name}`);
  return { ws, id: gelesen.find((n) => n.t === 'willkommen')!.id!, gelesen };
}

async function warten(wahr: () => boolean, was: string): Promise<void> {
  const bis = Date.now() + 15_000;
  while (!wahr()) {
    if (Date.now() > bis) throw new Error(`Zeit abgelaufen beim Warten auf: ${was}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const dazu = (gelesen: Meldung[], id: number) => gelesen.filter((n) => n.t === 'dazu' && n.s?.id === id).length;
/** Zwei Staende spaeter ist alles angekommen, was der Server vorher verschickt hat (eine Leitung, feste Reihenfolge). */
async function abwarten(gelesen: Meldung[]): Promise<void> {
  const ab = gelesen.length;
  await warten(() => gelesen.slice(ab).filter((n) => n.t === 'stand').length >= 2, 'zwei Staende');
}

before(async () => {
  server = createServer();
  gateway = new RaidGateway(server, [EIGENE], [WELT]);
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
});
after(async () => {
  for (const ws of leitungen) ws.terminate();
  await new Promise<void>((r) => { server.close(() => r()); });
});

test('Wiederverbinden: dieselbe Figur, die anderen bekommen keine zweite Beitrittsmeldung', async () => {
  const zeuge = await beitreten('Zeuge');
  const erst = await beitreten('Funkloch', KENNUNG);
  await abwarten(zeuge.gelesen);
  assert.equal(dazu(zeuge.gelesen, erst.id), 1, 'der erste Beitritt wird gemeldet');

  erst.ws.terminate();
  await geschlossen(erst.ws);
  const wieder = await beitreten('Funkloch', KENNUNG);
  await abwarten(zeuge.gelesen);

  assert.equal(wieder.id, erst.id);
  assert.equal(dazu(zeuge.gelesen, erst.id), 1, 'die Rueckkehr wird nicht noch einmal gemeldet');
  assert.equal(zeuge.gelesen.filter((n) => n.t === 'weg' && n.id === erst.id).length, 0);
});

test('Ausgeschieden, abgemeldet und zurueck: die anderen lernen die Figur wieder kennen', async () => {
  const kennung = 'b'.repeat(32);
  const zeuge = await beitreten('Zeuge 2');
  const erst = await beitreten('Gerettet', kennung);
  // Der Weg bis zur Rettung dauert im Spiel Minuten; hier zaehlt nur, was das Gateway danach meldet.
  const raum = (gateway as unknown as { runden: Map<string, { raum: Raum }> }).runden.get('squad')!.raum;
  const t = raum.teilnehmer.get(erst.id)!;
  raum.warte = 0; // die Warte-Lobby kennt kein Ausscheiden
  t.draussen = true;
  t.kennung = kennung;
  erst.ws.send(JSON.stringify({ t: 'tschuess' })); // bewusst gegangen: Figur wird sofort abgemeldet
  erst.ws.close();
  await warten(() => zeuge.gelesen.some((n) => n.t === 'weg' && n.id === erst.id), 'Abmeldung');

  const wieder = await beitreten('Gerettet', kennung);
  await abwarten(zeuge.gelesen);
  assert.equal(wieder.id, erst.id);
  assert.equal(dazu(zeuge.gelesen, erst.id), 2, 'nach der Abmeldung kennt ihn sonst niemand mehr');
});

/** Leitung ohne Netz: zaehlt nur Pings und Abbruch. */
class Attrappe extends EventEmitter {
  readyState = WebSocket.OPEN;
  readonly OPEN = WebSocket.OPEN;
  pings = 0;
  weg = false;
  ping(): void { this.pings++; }
  terminate(): void { this.weg = true; this.emit('close'); }
}

test('Lebenszeichen: Wer stumm bleibt, wird getrennt; Pong oder Nachricht haelt die Leitung', () => {
  const zeichen = new Lebenszeichen();
  const [stumm, antwortet, spricht] = [new Attrappe(), new Attrappe(), new Attrappe()];
  for (const ws of [stumm, antwortet, spricht]) zeichen.dazu(ws as unknown as WebSocket);
  for (let i = 0; i < Lebenszeichen.STUMM; i++) {
    zeichen.runde();
    antwortet.emit('pong');
    spricht.emit('message', '{}');
  }
  assert.equal(stumm.weg, false, 'erst nach der vollen Frist');
  zeichen.runde();
  assert.equal(stumm.weg, true);
  assert.equal(antwortet.weg, false);
  assert.equal(spricht.weg, false);
  zeichen.runde();
  assert.equal(stumm.pings, Lebenszeichen.STUMM, 'nach dem Trennen ruehrt niemand die Leitung mehr an');
});
