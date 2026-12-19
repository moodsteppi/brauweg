import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, Server } from 'node:http';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import { WebSocketServer, WebSocket } from 'ws';
import { TAKT, type Eingabe } from '@brauweg/raid-kern/protokoll';
import { Wegenetz, type Strasse } from '@brauweg/raid-kern/wegnetz';
import { SPIELGEBIET, type Gelaende } from '@brauweg/raid-kern/welt';
import { weltAus } from '@brauweg/raid-kern/weltLaden';
import type { Stufe } from '@brauweg/raid-kern/stufen';
import { BrRaum } from '@brauweg/royale-kern/raum';
import { sicht } from '@brauweg/royale-kern/inventar';
import { ENDE_PAUSE, WARTEN } from '@brauweg/royale-kern/regeln';
import type { AnClient, AnServer } from '@brauweg/royale-kern/protokoll';
import { herkunftErlaubt } from './ws-herkunft.js';

/**
 * Göttingen Battle Royale (nur staging, 19.12.2026): dieselbe Stadt wie Göttingen Raid, aber jeder gegen jeden — zehn Plätze,
 * Abflug, lila Zone. Gerechnet wird wie beim Raid ganz auf dem Server (Treffer und Beute müssen für alle gleich sein).
 *
 * Eine Runde gehört zu einer Gruppenkennung (`gruppe` im Hallo, steht im Link): Wer denselben Link öffnet, landet in derselben
 * Runde — so kommt ein Freund dazu („1 gegen 9 Bots, oder mit einem Kumpel 2 gegen 8“, Tom). Vor dem Start gibt es einen
 * Warteraum (`WARTEN` s ab dem ersten Menschen, „los“ startet sofort); wer kommt, solange das Flugzeug noch fliegt, ersetzt einen
 * Bot im Flugzeug, wer später kommt, schaut bis zur nächsten Runde zu.
 */
type Welt = ReturnType<typeof weltAus> & { wege: Wegenetz; eimer: [number, number, number][] };

interface Spieler { name: string; skin: string; id: number }

class Spielraum {
  raum: BrRaum | null = null;
  zustand: 'warten' | 'laeuft' = 'warten';
  startAm = 0;
  readonly spieler = new Map<WebSocket, Spieler>();
  private laeuft: ReturnType<typeof setTimeout> | null = null;
  private naechster = 0;
  private endeSeit = 0;
  private sammel: unknown[] = [];
  private readonly invVersion = new Map<number, number>();
  private leerSeit = 0;

  constructor(
    readonly gruppe: string,
    private readonly welt: Welt,
    private readonly senden: (ws: WebSocket, n: AnClient) => void,
    private readonly verwaist: (r: Spielraum) => void,
  ) {}

  private anAlle(n: AnClient): void {
    const s = JSON.stringify(n);
    for (const ws of this.spieler.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(s);
  }

  beitreten(ws: WebSocket, name: string, skin: string): void {
    this.spieler.set(ws, { name, skin, id: -1 });
    const r = this.raum;
    // Flugzeug noch unterwegs: einen Bot ersetzen und mitfliegen
    if (this.zustand === 'laeuft' && r && !r.ende && r.zeit < r.ablauf.flug.dauer - 3) {
      const vorher = new Set(r.teilnehmer.keys());
      const t = r.beitreten(name, skin);
      if (t) {
        this.spieler.get(ws)!.id = t.id;
        for (const id of vorher) if (!r.teilnehmer.has(id)) this.anAlle({ t: 'weg', id });
        this.anAlle({ t: 'dazu', s: { id: t.id, name: t.name, skin: t.skin, team: t.team, bot: false } });
        this.senden(ws, { t: 'start', id: t.id, spieler: r.steckbriefe(), dinge: r.dingZeilen(), ablauf: r.ablauf, eimer: [...r.eimerDurchsucht] });
      }
    }
    // zu spät für das Flugzeug: bis zur nächsten Runde warten (rest −1 = „Runde läuft noch“)
    if (this.zustand === 'laeuft' && this.spieler.get(ws)!.id < 0) this.senden(ws, { t: 'warten', rest: -1, menschen: [...this.spieler.values()].map((s) => s.name) });
    if (this.zustand === 'warten' && !this.startAm) this.startAm = performance.now() + WARTEN * 1000;
    this.wartenMelden();
    this.takten();
  }

  verlassen(ws: WebSocket): void {
    const s = this.spieler.get(ws);
    this.spieler.delete(ws);
    if (s && s.id >= 0 && this.raum) {
      this.raum.verlassen(s.id);
      this.anAlle({ t: 'weg', id: s.id });
    }
    this.wartenMelden();
  }

  eingabe(ws: WebSocket, e: Eingabe[]): void {
    const s = this.spieler.get(ws);
    if (s && s.id >= 0) this.raum?.eingabe(s.id, e.slice(0, 10));
  }

  /** „Los“ im Warteraum: sofort starten */
  los(): void { if (this.zustand === 'warten' && this.spieler.size) this.startAm = performance.now(); }

  /** „Nochmal“: nur wenn kein Mensch mehr im Spiel ist (sonst spielt der Freund noch) */
  nochmal(): void {
    const r = this.raum;
    if (this.zustand !== 'laeuft' || !r) return;
    const menschLebt = [...this.spieler.values()].some((s) => s.id >= 0 && r.teilnehmer.get(s.id)?.platz === 0);
    if (!menschLebt) this.zurWarte(4);
  }

  private zurWarte(sekunden: number) {
    this.zustand = 'warten';
    this.raum = null;
    this.endeSeit = 0;
    this.startAm = performance.now() + sekunden * 1000;
    for (const s of this.spieler.values()) s.id = -1;
    this.wartenMelden();
  }

  private wartenMelden() {
    if (this.zustand !== 'warten') return;
    const rest = Math.max(0, Math.ceil((this.startAm - performance.now()) / 1000));
    this.anAlle({ t: 'warten', rest, menschen: [...this.spieler.values()].map((s) => s.name) });
  }

  private starten() {
    const w = this.welt;
    const r = (this.raum = new BrRaum(w.welt, w.hoehe, w.wege, w.haeuser, w.eimer));
    for (const s of this.spieler.values()) { const t = r.beitreten(s.name, s.skin); s.id = t ? t.id : -1; }
    r.auffuellen();
    this.zustand = 'laeuft';
    this.invVersion.clear();
    this.sammel = [];
    const spieler = r.steckbriefe(), dinge = r.dingZeilen();
    for (const [ws, s] of this.spieler) this.senden(ws, { t: 'start', id: s.id, spieler, dinge, ablauf: r.ablauf, eimer: [] });
    this.naechster = performance.now();
  }

  private takten(): void {
    this.leerSeit = 0;
    if (this.laeuft) return;
    this.naechster = performance.now();
    this.takt();
  }

  private takt = (): void => {
    this.laeuft = null;
    const jetzt = performance.now();
    if (this.spieler.size === 0) {
      this.leerSeit ||= jetzt;
      if (jetzt - this.leerSeit > 30_000) { this.verwaist(this); return; }
    } else this.leerSeit = 0;
    if (this.zustand === 'warten') {
      if (this.spieler.size && jetzt >= this.startAm) this.starten();
      else {
        if (Math.floor(jetzt / 1000) !== Math.floor((jetzt - 100) / 1000)) this.wartenMelden();
        this.laeuft = setTimeout(this.takt, 100); this.laeuft.unref();
        return;
      }
    }
    const raum = this.raum!;
    let n = 0;
    while (this.naechster <= jetzt && n < 5) {
      raum.schritt();
      this.naechster += 1000 / TAKT;
      n++;
      this.sammel.push(...raum.ereignisse);
      if (raum.tick % 2 === 0) this.verteilen(raum);
      if (raum.ende && !this.endeSeit) this.endeSeit = jetzt;
      if (this.endeSeit && jetzt - this.endeSeit > ENDE_PAUSE * 1000) { this.verteilen(raum); this.zurWarte(8); break; }
    }
    if (this.naechster < jetzt - 1000) this.naechster = jetzt;
    this.laeuft = setTimeout(this.takt, this.zustand === 'warten' ? 100 : Math.max(0, this.naechster - performance.now()));
    this.laeuft.unref();
  };

  private verteilen(raum: BrRaum): void {
    const s = raum.zeilen(), flug = raum.imFlugzeug(), lebend = raum.lebend, zeit = Math.round(raum.zeit * 100) / 100;
    const ereignisse = this.sammel.length ? this.sammel.splice(0) : undefined;
    for (const [ws, sp] of this.spieler) {
      const t = sp.id >= 0 ? raum.teilnehmer.get(sp.id) : undefined;
      const inv = t && this.invVersion.get(sp.id) !== t.inv.version ? (this.invVersion.set(sp.id, t.inv.version), sicht(t.inv)) : undefined;
      this.senden(ws, { t: 'stand', tick: raum.tick, ack: t?.ack ?? 0, zeit, s, flug, lebend, ereignisse, inv });
    }
  }
}

export class RoyaleGateway {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  private welt: Welt | null = null;
  private readonly raeume = new Map<string, Spielraum>();
  private readonly raumVon = new Map<WebSocket, Spielraum>();
  private readonly jeIp = new Map<string, number>();

  constructor(
    server: Server,
    private readonly origins: readonly string[],
    private readonly datenOrdner: readonly string[],
  ) {
    server.on('upgrade', this.upgrade);
  }

  private upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    if (req.url?.split('?')[0] !== '/ws/royale') return;
    if (!herkunftErlaubt(req.headers.origin, req, this.origins)) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const ip = req.socket.remoteAddress ?? '';
    // höchstens 6 Runden zu je 10 Plätzen gleichzeitig (Rechenzeit), je Adresse 8 Verbindungen
    if (this.wss.clients.size >= 40 || (this.jeIp.get(ip) ?? 0) >= 8) { socket.end('HTTP/1.1 429 Too Many Requests\r\n\r\n'); return; }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.verbinden(ws, ip));
  };

  /** Weltdaten einmalig laden (dieselben Dateien wie der Raid); fehlen sie, bleibt das Gateway stumm */
  private weltLaden(): Welt | null {
    if (this.welt) return this.welt;
    const ordner = this.datenOrdner.find((o) => existsSync(join(o, 'welt', 'grundrisse.grk')));
    if (!ordner) return null;
    const lies = (p: string) => readFileSync(join(ordner, p));
    let grk = lies('welt/grundrisse.grk');
    if (grk[0] === 0x1f && grk[1] === 0x8b) grk = gunzipSync(grk);
    const json = <T>(p: string, sonst?: T): T => {
      try { return JSON.parse(lies(p).toString()) as T; } catch (e) { if (sonst !== undefined) return sonst; throw e; }
    };
    const strassen = json<Strasse[]>('welt/strassen.json');
    const puffer = grk.buffer.slice(grk.byteOffset, grk.byteOffset + grk.byteLength) as ArrayBuffer;
    const w = weltAus(puffer, json<Gelaende>('welt/gelaende.json'), json<Stufe[]>('welt/stufen.json', []), strassen);
    this.welt = { ...w, wege: new Wegenetz(strassen, SPIELGEBIET), eimer: json<[number, number, number][]>('welt/muelleimer.json', []) };
    return this.welt;
  }

  private senden = (ws: WebSocket, n: AnClient): void => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 1024 * 1024) { ws.close(1013); return; }
    ws.send(JSON.stringify(n));
  };

  private verbinden(ws: WebSocket, ip: string): void {
    this.jeIp.set(ip, (this.jeIp.get(ip) ?? 0) + 1);
    ws.on('message', (roh) => {
      let n: AnServer;
      try { n = JSON.parse(roh.toString()) as AnServer; } catch { return; }
      if (n.t === 'hallo' && !this.raumVon.has(ws)) {
        const welt = this.weltLaden();
        if (!welt) { ws.close(4001, 'keine Weltdaten'); return; }
        const gruppe = typeof n.gruppe === 'string' && n.gruppe ? n.gruppe.slice(0, 40) : `einzeln-${Math.random().toString(36).slice(2)}`;
        let r = this.raeume.get(gruppe);
        if (!r) {
          if (this.raeume.size >= 6) { ws.close(4000, 'voll'); return; }
          r = new Spielraum(gruppe, welt, this.senden, (alt) => { if (this.raeume.get(alt.gruppe) === alt) this.raeume.delete(alt.gruppe); });
          this.raeume.set(gruppe, r);
        }
        if (r.spieler.size >= 10) { ws.close(4000, 'voll'); return; }
        this.raumVon.set(ws, r);
        r.beitreten(ws, String(n.name ?? '').slice(0, 20) || 'Bro', String(n.skin ?? 'kuh'));
      } else if (n.t === 'ein') {
        if (Array.isArray(n.e)) this.raumVon.get(ws)?.eingabe(ws, n.e);
      } else if (n.t === 'los') this.raumVon.get(ws)?.los();
      else if (n.t === 'nochmal') this.raumVon.get(ws)?.nochmal();
    });
    ws.on('close', () => {
      const rest = (this.jeIp.get(ip) ?? 1) - 1;
      if (rest > 0) this.jeIp.set(ip, rest); else this.jeIp.delete(ip);
      const r = this.raumVon.get(ws);
      this.raumVon.delete(ws);
      r?.verlassen(ws);
    });
  }
}
