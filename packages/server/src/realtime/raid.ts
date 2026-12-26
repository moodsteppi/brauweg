import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, Server } from 'node:http';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import { Raum } from '@brauweg/raid-kern/raum';
import { NETZ_FASSUNG, TAKT, TEAMGROESSE, type AnClient, type AnServer, type Modus, type SpielerTeil } from '@brauweg/raid-kern/protokoll';
import { Wegenetz, type Strasse } from '@brauweg/raid-kern/wegnetz';
import { SPIELGEBIET, type Gelaende } from '@brauweg/raid-kern/welt';
import { sicht, type Ort } from '@brauweg/raid-kern/kampf';
import { weltAus } from '@brauweg/raid-kern/weltLaden';
import type { Stufe } from '@brauweg/raid-kern/stufen';
import { SpielerSender, SPIELER_VOLL } from '@brauweg/raid-kern/spielerdaten';
import { ZombieGedaechtnis, ZOMBIE_VOLL } from '@brauweg/raid-kern/zombies';
import { Fehlerprotokoll } from './fehlerprotokoll.js';
import { eingabeLesen } from './raid-eingabe.js';
import { herkunftErlaubt } from './ws-herkunft.js';

/**
 * Göttingen Raid (nur staging, Prototyp): je Teamgröße (Solo/Duo/Trio/Squad) EINE öffentliche Runde mit 24 Plätzen,
 * die der Server rechnet — 30 Takte je Sekunde, Stand mit 15 Hz an alle. Wer allein ist, spielt mit Bots; Menschen
 * ersetzen Bots. Seit 12.12. (Robin nach dem ersten Test: „kommen noch andere Teamgrößen als Squad?“) wählt der Client
 * die Größe über `modus` im Hallo; vorher gab es nur eine feste Squad-Runde und `modus` wurde überhört.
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
const MODI = Object.keys(TEAMGROESSE) as Modus[];

/** Eine laufende Runde einer Teamgröße mit ihren Verbindungen und ihrem eigenen Takt. */
class Runde {
  raum: Raum;
  readonly verbindungen = new Map<WebSocket, number>();
  readonly wer = new Map<WebSocket, { name: string; skin: string; gruppe?: string; platz?: string }>();
  private naechster = 0;
  private laeuft: ReturnType<typeof setTimeout> | null = null;
  private leerSeit = 0;
  private endeSeit = 0;
  private sammel: unknown[] = [];
  private readonly invVersion = new Map<number, number>();
  private readonly versteckGesendet = new Map<number, number>();
  /** 23.12.: je Verbindung, welche Zombies sie schon kennt (nur Geändertes schicken; neue Verbindung = alles) */
  private readonly zGedaechtnis = new Map<WebSocket, ZombieGedaechtnis>();
  /** 23.12.: Spielerzeilen sind für alle gleich – ein Sender je Runde; sKennt = Verbindungen, die den vorigen Takt haben (sonst ganz) */
  private readonly sSender = new SpielerSender();
  private readonly sKennt = new Set<WebSocket>();
  /** 23.12.: zuletzt verteilte Ping-Fassung je Team */
  private readonly pingStand = new Map<number, number>();

  constructor(
    readonly modus: Modus,
    private readonly welt: Welt,
    private readonly senden: (ws: WebSocket, n: AnClient) => void,
    /** ohne Menschen nach einer Minute: Runde verwerfen (Gateway trägt sie aus) */
    private readonly verwaist: (r: Runde) => void,
  ) {
    this.raum = this.neuerRaum();
  }

  private neuerRaum(): Raum {
    const w = this.welt;
    const r = new Raum(this.modus, w.welt, w.hoehe, w.wege, undefined, 600, w.orte, w.haeuser);
    r.rundeStarten(1);
    // 20.12. Warte-Lobby (Robin: wie Fortnite – Waffen, Zombies zum Einschießen, kein Spielerschaden; alle laden vor, dann Absprung)
    r.warteStarten(60);
    r.auffuellen();
    return r;
  }

  private anAlle(n: AnClient): void {
    const s = JSON.stringify(n);
    for (const ws of this.verbindungen.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(s);
  }

  /** Gibt false zurück, wenn die Runde voll ist */
  beitreten(ws: WebSocket, name: string, skin: string, gruppe?: string, platz?: string): boolean {
    const raum = this.raum;
    const vorher = new Set(raum.teilnehmer.keys());
    // 21.12.: nach einem Verbindungsabbruch dieselbe Figur zurück (Raum.trennen/wiederkommen); hängt die alte Verbindung noch, wird sie ersetzt
    const alt = platz ? raum.wiederkommen(platz) : null;
    if (alt) {
      for (const [w, id] of this.verbindungen) if (id === alt.id) { this.verbindungen.delete(w); this.wer.delete(w); w.close(4002, 'ersetzt'); }
      this.invVersion.delete(alt.id); this.versteckGesendet.delete(alt.id); raum.fahrzeugeVergessen(alt.id);
    }
    const t = alt ?? raum.beitreten(name, skin, false, gruppe);
    if (!t) return false;
    t.platz = platz;
    for (const id of vorher) if (!raum.teilnehmer.has(id)) this.anAlle({ t: 'weg', id });
    this.verbindungen.set(ws, t.id);
    this.wer.set(ws, { name: t.name, skin: t.skin, gruppe, platz });
    this.senden(ws, { t: 'willkommen', id: t.id, team: t.team, modus: raum.modus, spieler: raum.steckbriefe(), dinge: raum.dingZeilen(), runde: raum.rundeInfo(), umgerissen: [...raum.umgerissen] });
    // Nur wirklich Neue melden: Ein Wiederkehrer steht bei den anderen noch, `wiederkommen` kann aber auch eine schon ausgeschiedene
    // (und den anderen abgemeldete) Figur neu in die Runde setzen – die müssen sie wieder kennenlernen, sonst hat sie weder Name noch Team.
    if (!vorher.has(t.id)) this.anAlle({ t: 'dazu', s: { id: t.id, name: t.name, skin: t.skin, team: t.team, bot: false } });
    this.senden(ws, { t: 'pings', p: raum.pings.fuerTeam(t.team, raum.tick / TAKT) }); // Wiederkehrer sehen die Pings ihres Teams gleich
    this.starten();
    return true;
  }

  /** 20.12.: Spieler hat fertig geladen – Warte-Lobby läuft für ihn noch mindestens 20 s (höchstens 120 s gesamt, Raum.geladenMelden) */
  geladen(ws: WebSocket): void {
    const id = this.verbindungen.get(ws);
    if (id !== undefined) this.raum.geladenMelden(id);
  }

  eingabe(ws: WebSocket, e: Parameters<Raum['eingabe']>[1]): void {
    const id = this.verbindungen.get(ws);
    if (id !== undefined) this.raum.eingabe(id, e.slice(0, 10).map(eingabeLesen).filter((x) => x !== null));
  }

  /** Regeln und Grenzen stehen in pings.ts (Raum.ping), hier nur weiterreichen */
  ping(ws: WebSocket, n: Extract<AnServer, { t: 'ping' }>): void {
    const id = this.verbindungen.get(ws);
    if (id !== undefined) this.raum.ping(id, n);
  }

  /** Empfänger hat eine Meldung verpasst: nächster Stand für ihn wieder ganz */
  zombiesGanz(ws: WebSocket): void { this.zGedaechtnis.get(ws)?.vergessen(); }
  spielerGanz(ws: WebSocket): void { this.sKennt.delete(ws); }

  /** bewusst gegangen („Zur Lobby“): Figur nicht aufheben */
  tschuess(ws: WebSocket): void {
    const id = this.verbindungen.get(ws), t = id === undefined ? undefined : this.raum.teilnehmer.get(id);
    if (t) t.platz = undefined;
  }

  verlassen(ws: WebSocket): void {
    const id = this.verbindungen.get(ws);
    this.verbindungen.delete(ws);
    this.wer.delete(ws);
    this.zGedaechtnis.delete(ws);
    this.sKennt.delete(ws);
    if (id === undefined || this.raum.trennen(id)) return;
    this.abmelden(id);
  }

  /** Figur ist weg: allen melden, mit Bots auffüllen */
  private abmelden(id: number): void {
    const raum = this.raum;
    this.anAlle({ t: 'weg', id });
    const vorher = new Set(raum.teilnehmer.keys());
    raum.auffuellen();
    for (const t of raum.teilnehmer.values())
      if (!vorher.has(t.id)) this.anAlle({ t: 'dazu', s: { id: t.id, name: t.name, skin: t.skin, team: t.team, bot: t.bot } });
  }

  private neueRunde(): void {
    const raum = (this.raum = this.neuerRaum());
    for (const [ws, info] of this.wer) {
      const t = raum.beitreten(info.name, info.skin, false, info.gruppe);
      if (t) { this.verbindungen.set(ws, t.id); t.platz = info.platz; }
    }
    raum.auffuellen();
    for (const [ws, id] of this.verbindungen) {
      const t = raum.teilnehmer.get(id);
      if (t) this.senden(ws, { t: 'willkommen', id, team: t.team, modus: raum.modus, spieler: raum.steckbriefe(), dinge: raum.dingZeilen(), runde: raum.rundeInfo(), umgerissen: [...raum.umgerissen] });
    }
    this.invVersion.clear();
    this.versteckGesendet.clear();
    // neue Horde, neue Figuren: die Nummern fangen von vorn an, also nirgends auf dem alten Stand aufbauen
    this.pingStand.clear();
    for (const g of this.zGedaechtnis.values()) g.vergessen();
    this.sSender.vergessen();
    this.sKennt.clear();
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
    const jetzt = performance.now();
    // ohne Menschen nach einer Minute anhalten und die Runde verwerfen (die Welt bleibt geladen)
    if (this.verbindungen.size === 0) {
      this.leerSeit ||= jetzt;
      if (jetzt - this.leerSeit > 60_000) { this.sammel = []; this.verwaist(this); return; }
    } else this.leerSeit = 0;
    let n = 0;
    while (this.naechster <= jetzt && n < 5) {
      raum.schritt();
      this.naechster += 1000 / TAKT;
      n++;
      this.sammel.push(...raum.ereignisse);
      for (const id of raum.abgelaufen.splice(0)) this.abmelden(id);
      if (this.verbindungen.size) this.takten(raum);
      // nach dem Ende 25 s Wertung zeigen, dann neue Runde mit allen, die noch da sind
      if (raum.ende && !this.endeSeit) this.endeSeit = jetzt;
      if (this.endeSeit && jetzt - this.endeSeit > 25_000) { this.endeSeit = 0; this.neueRunde(); break; }
    }
    if (this.naechster < jetzt - 1000) this.naechster = jetzt;
    this.laeuft = setTimeout(this.takt, Math.max(0, this.naechster - performance.now()));
    this.laeuft.unref();
  };

  /**
   * Einen Takt verteilen: gerade Takte der ganze Stand, ungerade nur die Spielerzeilen (20.12.: andere Spieler kommen so mit
   * 30/s statt 15/s an). Seit 23.12. gehen die Spielerzeilen nur als Änderung zum vorigen Takt hinaus. Beide Meldungen bilden
   * EINE Kette, deshalb muss der Sender jeden Takt sehen; wer den vorigen Takt nicht hat, bekommt alles.
   */
  private takten(raum: Raum): void {
    this.pingsVerteilen(raum);
    const sp = this.sSender.takt(raum.tick, raum.zeilen());
    const teilFuer = (ws: WebSocket): SpielerTeil => {
      if (sp.neu && this.sKennt.has(ws)) return sp.neu;
      this.sKennt.add(ws);
      return sp.voll;
    };
    if (raum.tick % 2 === 0) { this.verteilen(raum, teilFuer); return; }
    let voll: string | undefined, neu: string | undefined; // je Fassung nur einmal in JSON wandeln
    for (const ws of this.verbindungen.keys()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const teil = teilFuer(ws);
      ws.send(teil === sp.voll
        ? (voll ??= JSON.stringify({ t: 'zw', tick: raum.tick, ...teil }))
        : (neu ??= JSON.stringify({ t: 'zw', tick: raum.tick, ...teil })));
    }
  }

  /** 23.12.: Pings nur ans eigene Team – bei jeder Änderung und alle 2 s, solange das Team welche hat (verpasste Meldung) */
  private pingsVerteilen(raum: Raum): void {
    const nachsenden = raum.tick % 60 === 0 ? raum.pings.teams() : null;
    const fertig = new Map<number, string>();
    for (const [ws, id] of this.verbindungen) {
      const team = raum.teilnehmer.get(id)?.team;
      if (team === undefined || ws.readyState !== WebSocket.OPEN) continue;
      let text = fertig.get(team);
      if (text === undefined) {
        const v = raum.pings.version(team);
        if (this.pingStand.get(team) === v && !nachsenden?.has(team)) continue;
        text = JSON.stringify({ t: 'pings', p: raum.pings.fuerTeam(team, raum.tick / TAKT) } satisfies AnClient);
        fertig.set(team, text);
        this.pingStand.set(team, v);
      }
      ws.send(text);
    }
  }

  private verteilen(raum: Raum, teilFuer: (ws: WebSocket) => SpielerTeil): void {
    const r = raum.rundeZeile();
    const ereignisse = this.sammel.length ? this.sammel.splice(0) : undefined;
    for (const [ws, id] of this.verbindungen) {
      const t = raum.teilnehmer.get(id);
      const inv = t && this.invVersion.get(id) !== t.inv.version
        ? (this.invVersion.set(id, t.inv.version), { ...sicht(t.inv), lager: raum.lagerVon(t.team), fach: raum.fachVon(t.team) })
        : undefined;
      const vneu = this.versteckGesendet.get(id) !== raum.versteckVersion || raum.tick % 60 === 0;
      if (vneu) this.versteckGesendet.set(id, raum.versteckVersion);
      let g = this.zGedaechtnis.get(ws);
      if (!g) this.zGedaechtnis.set(ws, (g = new ZombieGedaechtnis()));
      this.senden(ws, { t: 'stand', tick: raum.tick, ack: t?.ack ?? 0, ...teilFuer(ws), ...raum.zombieNeues(id, g), ereignisse, inv, r, v: vneu && t ? raum.versteckZeilen(t.team) : undefined, b: vneu ? raum.barrikaden() : undefined, f: raum.fahrzeugNeues(id) });
    }
  }
}

/**
 * Tote Leitungen finden: Reißt am Handy das Netz ab, merkt der Server ohne Nachfrage lange nichts davon – die Figur stünde weiter
 * als „verbunden“ in der Runde und hielte ihren Platz. Deshalb Ping an alle; wer mehrere Runden lang weder antwortet noch etwas
 * schickt, wird getrennt und kann über seinen Platz zurückkommen. Gezählt werden Runden statt Sekunden: Steht der Server selbst
 * eine Weile still (Weltdaten laden), fallen auch die Runden aus, und niemand fliegt für dessen Pause hinaus.
 * Vorlage: goettingen-raid, src/server/sicher.ts.
 */
export class Lebenszeichen {
  static readonly PAUSE_MS = 5000;
  static readonly STUMM = 6;
  private readonly stumm = new Map<WebSocket, number>();

  dazu(ws: WebSocket): void {
    this.stumm.set(ws, 0);
    const da = () => { if (this.stumm.has(ws)) this.stumm.set(ws, 0); };
    ws.on('pong', da);
    ws.on('message', da);
    ws.on('close', () => this.stumm.delete(ws));
  }

  runde(): void {
    for (const [ws, n] of this.stumm) {
      if (n >= Lebenszeichen.STUMM) { this.stumm.delete(ws); ws.terminate(); continue; }
      this.stumm.set(ws, n + 1);
      if (ws.readyState === WebSocket.OPEN) ws.ping();
    }
  }
}

export class RaidGateway {
  // 20.12.: Stände (~5 KB JSON) gepackt – Faktor 2,3, ~0,1 ms je Nachricht; Einstellungen wie im Haupt-Gateway (ohne Übertrag, Grenze 10)
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 1 }, serverNoContextTakeover: true, clientNoContextTakeover: true, concurrencyLimit: 10 } });
  private welt: Welt | null = null;
  private readonly runden = new Map<Modus, Runde>();
  private readonly fehler = new Fehlerprotokoll('Raid');
  private readonly lebenszeichen = new Lebenszeichen();
  /** Verbindung → ihre Runde (eine Verbindung spielt genau eine Teamgröße; Wechsel = neu verbinden) */
  private readonly runde = new Map<WebSocket, Runde>();
  private readonly jeIp = new Map<string, number>();
  /** Tabs, die wegen einer alten Fassung schon einmal neu laden sollten (siehe `veraltet`) */
  private readonly neuGeladen = new Set<string>();

  constructor(
    server: Server,
    private readonly origins: readonly string[],
    private readonly datenOrdner: readonly string[],
  ) {
    server.on('upgrade', this.upgrade);
    setInterval(() => this.lebenszeichen.runde(), Lebenszeichen.PAUSE_MS).unref(); // hält den Prozess nicht am Leben
  }

  private upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    if (req.url?.split('?')[0] !== '/ws/raid') return;
    if (!herkunftErlaubt(req.headers.origin, req, this.origins)) {
      this.abweisen(socket, '403 Forbidden');
      return;
    }
    // Hinter Railways Proxy ist die echte Adresse die erste in x-forwarded-for (wie http/app.ts) – sonst zählten alle Spieler als eine Adresse
    const kette = [req.headers['x-forwarded-for']].flat()[0];
    const ip = kette?.split(',')[0]?.trim() || req.socket.remoteAddress || '';
    if (this.wss.clients.size >= 48 || (this.jeIp.get(ip) ?? 0) >= 8) {
      this.abweisen(socket, '429 Too Many Requests');
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.verbinden(ws, ip));
  };

  /**
   * Hier gibt es noch kein ws, und Node nimmt dem Socket beim Upgrade seinen eigenen 'error'-Zuhörer ab: Bricht die Gegenstelle
   * nach der Absage hart ab (ECONNRESET), endete daran der ganze Prozess. Angenommene Sockets versorgt ws selbst.
   */
  private abweisen(socket: Duplex, status: string): void {
    socket.on('error', () => socket.destroy());
    socket.end(`HTTP/1.1 ${status}\r\n\r\n`);
  }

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
    const strassen = json<Strasse[]>('welt/strassen.json');
    const w = weltAus(puffer, gel, stufen, strassen); // mit Feuertonnen als feste Kästen (gleiche Plätze wie im Client)
    this.welt = { ...w, wege: new Wegenetz(strassen, SPIELGEBIET), orte: json<Ort[]>('welt/orte.json') };
    return this.welt;
  }

  private senden = (ws: WebSocket, n: AnClient): void => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 512 * 1024) { ws.close(1013); return; }
    ws.send(JSON.stringify(n));
  };

  /**
   * 23.12.: Client einer anderen Protokollfassung (Tab von vor dem Deploy). Er könnte die Änderungsmeldungen nicht lesen und liefe
   * ohne Zombies durch eine Stadt, deren Kacheln es nicht mehr gibt. Auch der alte Client lädt die Seite neu, sobald nach der
   * Begrüßung ein zweites „willkommen“ kommt (so beginnt bei ihm eine neue Runde) – das nutzen wir hier, ohne ihn in eine Runde
   * zu setzen. Kommt derselbe Tab danach immer noch alt zurück, hilft Neuladen nicht: dann nur noch der Hinweis mit Knopf,
   * sonst lüde er endlos.
   */
  private veraltet(ws: WebSocket, platz: unknown): void {
    if (typeof platz === 'string' && /^[0-9a-f]{32}$/.test(platz) && !this.neuGeladen.has(platz)) {
      if (this.neuGeladen.size >= 1000) this.neuGeladen.clear(); // Kennungen kommen vom Client: nicht unbegrenzt sammeln
      this.neuGeladen.add(platz);
      const leer: AnClient = { t: 'willkommen', id: -1, team: 0, modus: 'squad', spieler: [], dinge: [] };
      this.senden(ws, leer);
      this.senden(ws, leer);
      return;
    }
    ws.close(4003, 'Neue Version – bitte neu laden');
  }

  private verbinden(ws: WebSocket, ip: string): void {
    this.jeIp.set(ip, (this.jeIp.get(ip) ?? 0) + 1);
    // ws meldet kaputte Rahmen als 'error'; ohne Zuhörer beendet Node daran den ganzen Prozess
    ws.on('error', (e) => { this.fehler.melden('Verbindung', e); ws.terminate(); });
    this.lebenszeichen.dazu(ws);
    const nachricht = (roh: RawData) => {
      let n: AnServer;
      try { n = JSON.parse(roh.toString()) as AnServer; } catch { return; }
      if (!n || typeof n !== 'object') return; // `null` ist gültiges JSON – ohne die Prüfung riss eine einzige Nachricht den ganzen Server mit
      if (n.t === 'hallo' && !this.runde.has(ws)) {
        if (n.fassung !== NETZ_FASSUNG) { this.veraltet(ws, n.platz); return; }
        const welt = this.weltLaden();
        if (!welt) { ws.close(4001, 'keine Weltdaten'); return; }
        // unbekannte oder fehlende Teamgröße → Squad (alte Clients schicken immer 'squad')
        const modus: Modus = MODI.includes(n.modus) ? n.modus : 'squad';
        let r = this.runden.get(modus);
        if (!r) { r = new Runde(modus, welt, this.senden, (alt) => { if (this.runden.get(alt.modus) === alt) this.runden.delete(alt.modus); }); this.runden.set(modus, r); }
        // Gruppe aus der Broweg-Lobby (/raid/?gruppe=…): alle mit derselben Kennung im selben Team
        const gruppe = typeof n.gruppe === 'string' && n.gruppe ? n.gruppe.slice(0, 40) : undefined;
        const platz = typeof n.platz === 'string' && /^[0-9a-f]{32}$/.test(n.platz) ? n.platz : undefined;
        if (!r.beitreten(ws, String(n.name ?? '').slice(0, 20) || 'Bro', String(n.skin ?? 'kuh'), gruppe, platz)) { ws.close(4000, 'voll'); return; }
        this.runde.set(ws, r);
      } else if (n.t === ZOMBIE_VOLL) {
        this.runde.get(ws)?.zombiesGanz(ws);
      } else if (n.t === SPIELER_VOLL) {
        this.runde.get(ws)?.spielerGanz(ws);
      } else if (n.t === 'ping') {
        this.runde.get(ws)?.ping(ws, n);
      } else if (n.t === 'tschuess') {
        this.runde.get(ws)?.tschuess(ws);
      } else if (n.t === 'geladen') {
        this.runde.get(ws)?.geladen(ws);
      } else if (n.t === 'ein') {
        if (Array.isArray(n.e)) this.runde.get(ws)?.eingabe(ws, n.e);
      }
    };
    // Gültiges JSON mit Feldern falscher Art (ein Objekt als Name) wirft beim Umwandeln: Das trifft nur den Absender, nicht alle Runden
    ws.on('message', (roh) => {
      try { nachricht(roh); } catch (e) { this.fehler.melden('Nachricht', e); ws.terminate(); }
    });
    ws.on('close', () => {
      const rest = (this.jeIp.get(ip) ?? 1) - 1;
      if (rest > 0) this.jeIp.set(ip, rest); else this.jeIp.delete(ip);
      const r = this.runde.get(ws);
      this.runde.delete(ws);
      r?.verlassen(ws);
    });
  }
}
