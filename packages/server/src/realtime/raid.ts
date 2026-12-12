import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, Server } from 'node:http';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import { WebSocketServer, WebSocket } from 'ws';
import { Raum } from '@brauweg/raid-kern/raum';
import { TAKT, type AnClient, type AnServer } from '@brauweg/raid-kern/protokoll';
import { Wegenetz, type Strasse } from '@brauweg/raid-kern/wegnetz';
import { SPIELGEBIET, type Gelaende } from '@brauweg/raid-kern/welt';
import { sicht, type Ort } from '@brauweg/raid-kern/kampf';
import { weltAus } from '@brauweg/raid-kern/weltLaden';
import type { Stufe } from '@brauweg/raid-kern/stufen';
import { herkunftErlaubt } from './ws-herkunft.js';

/**
 * Göttingen Raid (nur staging, Prototyp): EINE öffentliche Runde mit 24 Plätzen, die der Server rechnet —
 * 30 Takte je Sekunde, Stand mit 15 Hz an alle. Wer allein ist, spielt mit Bots; Menschen ersetzen Bots.
 *
 * Anders als Kart und BroLegends (der Gastgeber rechnet, der Server funkt nur) liegt hier die ganze Welt beim
 * Server: Zombies, Beute und Treffer müssen für 24 Leute gleich sein, und am Handy reicht die Rechenzeit nicht.
 * Deshalb ein eigenes Gateway nach dem Muster von `tanks-online.ts`.
 *
 * Die Weltdaten (Grundrisse, Straßen, Gelände) liest der Server aus denselben Dateien, die der Client lädt
 * (`client/dist/raid/welt`, in der Entwicklung `client/public/raid/welt`) — beide müssen dieselbe Kollision haben,
 * sonst laufen Vorhersage und Server auseinander. Geladen wird erst bei der ersten Verbindung (rund 1 s und
 * einige 100 MB weniger, solange niemand spielt), und ohne Menschen steht der Takt nach einer Minute still.
 */
type Welt = ReturnType<typeof weltAus> & { wege: Wegenetz; orte: Ort[] };

export class RaidGateway {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  private welt: Welt | null = null;
  private raum: Raum | null = null;
  private readonly verbindungen = new Map<WebSocket, number>();
  private readonly wer = new Map<WebSocket, { name: string; skin: string; gruppe?: string }>();
  private readonly jeIp = new Map<string, number>();
  private naechster = 0;
  private laeuft: ReturnType<typeof setTimeout> | null = null;
  private leerSeit = 0;
  private endeSeit = 0;
  private sammel: unknown[] = [];
  private readonly invVersion = new Map<number, number>();
  private readonly versteckGesendet = new Map<number, number>();

  constructor(
    server: Server,
    private readonly origins: readonly string[],
    private readonly datenOrdner: readonly string[],
  ) {
    server.on('upgrade', this.upgrade);
  }

  private upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    if (req.url?.split('?')[0] !== '/ws/raid') return;
    if (!herkunftErlaubt(req.headers.origin, req, this.origins)) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    const ip = req.socket.remoteAddress ?? '';
    if (this.verbindungen.size >= 48 || (this.jeIp.get(ip) ?? 0) >= 8) {
      socket.end('HTTP/1.1 429 Too Many Requests\r\n\r\n');
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.verbinden(ws, ip));
  };

  /** Weltdaten einmalig laden; fehlen sie (Bau ohne Raid-Daten), bleibt das Gateway stumm statt abzustürzen. */
  private weltLaden(): Welt | null {
    if (this.welt) return this.welt;
    const ordner = this.datenOrdner.find((o) => existsSync(join(o, 'welt', 'grundrisse.grk')));
    if (!ordner) return null;
    const lies = (p: string) => readFileSync(join(ordner, p));
    let grk = lies('welt/grundrisse.grk');
    // vorgepackt (gzip), weil der Server ohne Kompression ausliefert — siehe nach_broweg.py
    if (grk[0] === 0x1f && grk[1] === 0x8b) grk = gunzipSync(grk);
    const json = <T>(p: string, sonst?: T): T => {
      try { return JSON.parse(lies(p).toString()) as T; } catch (e) { if (sonst !== undefined) return sonst; throw e; }
    };
    const gel = json<Gelaende>('welt/gelaende.json');
    const stufen = json<Stufe[]>('welt/stufen.json', []);
    const puffer = grk.buffer.slice(grk.byteOffset, grk.byteOffset + grk.byteLength) as ArrayBuffer;
    const w = weltAus(puffer, gel, stufen);
    this.welt = { ...w, wege: new Wegenetz(json<Strasse[]>('welt/strassen.json'), SPIELGEBIET), orte: json<Ort[]>('welt/orte.json') };
    return this.welt;
  }

  private neuerRaum(): Raum {
    const w = this.welt!;
    const r = new Raum('squad', w.welt, w.hoehe, w.wege, undefined, 600, w.orte, w.haeuser);
    r.rundeStarten(1);
    r.auffuellen();
    return r;
  }

  private senden(ws: WebSocket, n: AnClient): void {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 512 * 1024) { ws.close(1013); return; }
    ws.send(JSON.stringify(n));
  }
  private anAlle(n: AnClient): void {
    const s = JSON.stringify(n);
    for (const ws of this.verbindungen.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(s);
  }

  private verbinden(ws: WebSocket, ip: string): void {
    this.jeIp.set(ip, (this.jeIp.get(ip) ?? 0) + 1);
    ws.on('message', (roh) => {
      let n: AnServer;
      try { n = JSON.parse(roh.toString()) as AnServer; } catch { return; }
      if (n.t === 'hallo' && !this.verbindungen.has(ws)) {
        if (!this.weltLaden()) { ws.close(4001, 'keine Weltdaten'); return; }
        if (!this.raum) this.raum = this.neuerRaum();
        const raum = this.raum;
        const vorher = new Set(raum.teilnehmer.keys());
        // Gruppe aus der Broweg-Lobby (/raid/?gruppe=…): alle mit derselben Kennung im selben Team
        const gruppe = typeof n.gruppe === 'string' && n.gruppe ? n.gruppe.slice(0, 40) : undefined;
        const t = raum.beitreten(String(n.name ?? '').slice(0, 20) || 'Bro', String(n.skin ?? 'kuh'), false, gruppe);
        if (!t) { ws.close(4000, 'voll'); return; }
        for (const id of vorher) if (!raum.teilnehmer.has(id)) this.anAlle({ t: 'weg', id });
        this.verbindungen.set(ws, t.id);
        this.wer.set(ws, { name: t.name, skin: t.skin, gruppe });
        this.senden(ws, { t: 'willkommen', id: t.id, team: t.team, modus: raum.modus, spieler: raum.steckbriefe(), dinge: raum.dingZeilen(), runde: raum.rundeInfo() });
        this.anAlle({ t: 'dazu', s: { id: t.id, name: t.name, skin: t.skin, team: t.team, bot: false } });
        this.starten();
      } else if (n.t === 'ein') {
        const id = this.verbindungen.get(ws);
        if (id !== undefined && this.raum && Array.isArray(n.e)) this.raum.eingabe(id, n.e.slice(0, 10));
      }
    });
    ws.on('close', () => {
      const rest = (this.jeIp.get(ip) ?? 1) - 1;
      if (rest > 0) this.jeIp.set(ip, rest); else this.jeIp.delete(ip);
      const id = this.verbindungen.get(ws);
      this.verbindungen.delete(ws);
      this.wer.delete(ws);
      const raum = this.raum;
      if (id === undefined || !raum) return;
      raum.verlassen(id);
      this.anAlle({ t: 'weg', id });
      const vorher = new Set(raum.teilnehmer.keys());
      raum.auffuellen();
      for (const t of raum.teilnehmer.values())
        if (!vorher.has(t.id)) this.anAlle({ t: 'dazu', s: { id: t.id, name: t.name, skin: t.skin, team: t.team, bot: t.bot } });
    });
  }

  private neueRunde(): void {
    const raum = (this.raum = this.neuerRaum());
    for (const [ws, info] of this.wer) {
      const t = raum.beitreten(info.name, info.skin, false, info.gruppe);
      if (t) this.verbindungen.set(ws, t.id);
    }
    raum.auffuellen();
    for (const [ws, id] of this.verbindungen) {
      const t = raum.teilnehmer.get(id);
      if (t) this.senden(ws, { t: 'willkommen', id, team: t.team, modus: raum.modus, spieler: raum.steckbriefe(), dinge: raum.dingZeilen(), runde: raum.rundeInfo() });
    }
    this.invVersion.clear();
    this.versteckGesendet.clear();
  }

  private starten(): void {
    this.leerSeit = 0;
    if (this.laeuft) return;
    this.naechster = performance.now();
    this.takt();
  }

  private takt = (): void => {
    this.laeuft = null;
    const raum = this.raum;
    if (!raum) return;
    const jetzt = performance.now();
    // ohne Menschen nach einer Minute anhalten und die Runde verwerfen (die Welt bleibt geladen)
    if (this.verbindungen.size === 0) {
      this.leerSeit ||= jetzt;
      if (jetzt - this.leerSeit > 60_000) { this.raum = null; this.sammel = []; return; }
    } else this.leerSeit = 0;
    let n = 0;
    while (this.naechster <= jetzt && n < 5) {
      raum.schritt();
      this.naechster += 1000 / TAKT;
      n++;
      this.sammel.push(...raum.ereignisse);
      if (raum.tick % 2 === 0) this.verteilen(raum);
      // nach dem Ende 25 s Wertung zeigen, dann neue Runde mit allen, die noch da sind
      if (raum.ende && !this.endeSeit) this.endeSeit = jetzt;
      if (this.endeSeit && jetzt - this.endeSeit > 25_000) { this.endeSeit = 0; this.neueRunde(); break; }
    }
    if (this.naechster < jetzt - 1000) this.naechster = jetzt;
    this.laeuft = setTimeout(this.takt, Math.max(0, this.naechster - performance.now()));
    this.laeuft.unref();
  };

  private verteilen(raum: Raum): void {
    const s = raum.zeilen();
    const r = raum.rundeZeile();
    const ereignisse = this.sammel.length ? this.sammel.splice(0) : undefined;
    for (const [ws, id] of this.verbindungen) {
      const t = raum.teilnehmer.get(id);
      const inv = t && this.invVersion.get(id) !== t.inv.version
        ? (this.invVersion.set(id, t.inv.version), { ...sicht(t.inv), lager: raum.lagerVon(t.team) })
        : undefined;
      const vneu = this.versteckGesendet.get(id) !== raum.versteckVersion || raum.tick % 60 === 0;
      if (vneu) this.versteckGesendet.set(id, raum.versteckVersion);
      this.senden(ws, { t: 'stand', tick: raum.tick, ack: t?.ack ?? 0, s, z: raum.zombieZeilen(id), ereignisse, inv, r, v: vneu && t ? raum.versteckZeilen(t.team) : undefined, b: vneu ? raum.barrikaden() : undefined });
    }
  }
}
