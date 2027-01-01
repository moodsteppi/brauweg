/**
 * Schuhkarton: private Räume mit Code, oder für eine Gruppe der Startseite, unter /ws/schuhkarton. Hier
 * rechnet allein der Server; die Geräte schicken Knopfdrücke und bekommen die gefilterte Sicht ihres Sitzes
 * (packages/schuhkarton-kern), und davon nur, was sie sich nicht selbst ausrechnen können (jagd/sichtpost.ts).
 *
 * Zwei Kennungen je Person: `id` kennt jeder im Raum (Lobby), der `schluessel` nur ihr Gerät. Nur der
 * Schlüssel führt auf den Platz zurück. Welcher Sitz handelt, bestimmt die Leitung, nie die Nachricht.
 *
 * Trennung: Die Figur bleibt stehen, nach WIEDERKOMMEN übernimmt ein Bot. Der Platz selbst bleibt der
 * Person, solange die Runde läuft; kommt sie später zurück, gibt der Bot ihn wieder her.
 */
import { randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import {
  CODE_LAENGE, CODE_MUSTER, CODE_ZEICHEN, ERSETZT, GRUPPE_MUSTER, NAME_LAENGE, PFAD, PLAETZE, PLAETZE_VORGABE, PROTOKOLL, SCHLUESSEL_MUSTER,
  Sichtsender, leseAktion, passtAlienWahl, type AlienWahl, type AnClient, type Fehlergrund, type Lobby, type Plaetze,
} from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { netzWeiter } from '@brauweg/schuhkarton-kern/jagd/bots/gemeinsam';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { istSkin, verteileSkins } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { SitzVorgabe, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { TAKT, aliensFuer } from '@brauweg/schuhkarton-kern/jagd/werte';
import { abweisen } from './abweisen.js';
import { herkunftErlaubt } from './ws-herkunft.js';

const GRENZEN = {
  leitungen: 240, leitungenJeIp: 20, raeume: 60, raeumeJeIp: 10,
  nachrichtenJeSekunde: 80, bytesJeNachricht: 1024,
  /** Ab hier lässt der Server Bilder aus, ab dem zweiten Wert gilt die Leitung als tot. */
  stau: 48 * 1024, stauTot: 512 * 1024,
} as const;
const STUMM_MS = 15_000;
const LEERER_RAUM_MS = 75_000;
const AELTESTER_RAUM_MS = 3 * 3_600_000;
const TAKT_MS = 1000 / TAKT;
/** Nach einem Hänger höchstens so viele Takte nachholen, sonst zieht einer den nächsten nach sich. */
const HOECHSTENS_NACHHOLEN = 5;

interface Person {
  id: string;
  name: string;
  schluessel: string;
  ws: WebSocket | null;
  sender: Sichtsender;
  letztesEreignis: number;
  /** Seit wann die Leitung fehlt (0 = ist da). */
  wegSeit: number;
  sitz: number | null;
  /** Ihre Figur, im Raum nur einmal. Sie behält sie über Runden und Abrisse hinweg, auch solange sie das Alien ist. */
  skin: SkinId;
}
interface Raum {
  code: string;
  /** Für welchen Start welcher Gruppe der Raum da ist; ihre Mitglieder kommen ohne Code herein. */
  gruppe: string | null;
  ip: string;
  seit: number;
  leerSeit: number;
  gastgeber: string;
  plaetze: Plaetze;
  aliens: readonly AlienWahl[];
  leute: Map<string, Person>;
  runde: Runde | null;
}

class Absage extends Error {
  constructor(readonly grund: Fehlergrund) { super(grund); }
}

/** Was die Leute ausgesucht haben, bleibt; jeder freie Platz, also jeder Bot, bekommt von dem, was übrig ist. */
const botSkins = (raum: Raum): SkinId[] => {
  const eigene = [...raum.leute.values()].map((p) => p.skin);
  return verteileSkins([...eigene, ...Array.from({ length: raum.plaetze - eigene.length }, () => null)]).slice(eigene.length);
};

/** Die Wahl geht nur noch zum Teil auf: Was nicht mehr in den Raum passt, fällt weg und wird ausgelost. */
const stutzeAliens = (raum: Raum): void => {
  const leute = [...raum.leute.values()];
  raum.aliens = raum.aliens.reduce<AlienWahl[]>((bisher, w) => (passtAlienWahl([...bisher, w], leute, raum.plaetze) ? [...bisher, w] : bisher), []);
};

const istPlaetze = (v: unknown): v is Plaetze => PLAETZE.some((n) => n === v);
/** Ohne Steuerzeichen und Spitzklammern; Richtungszeichen könnten die Anzeige anderer umdrehen. */
const saubererName = (roh: unknown): string =>
  [...String(typeof roh === 'string' ? roh : '').normalize('NFC').replace(/[\p{C}<>&"]/gu, '').trim()].slice(0, NAME_LAENGE).join('') || 'Bro';

export class SchuhkartonGateway {
  private readonly wss = new WebSocketServer({
    noServer: true,
    maxPayload: GRENZEN.bytesJeNachricht,
    // Wie beim Raid: nur volle Sichten und größere Nachrichten lohnen das Packen.
    perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 1 }, serverNoContextTakeover: true, clientNoContextTakeover: true, concurrencyLimit: 10 },
  });
  private readonly raeume = new Map<string, Raum>();
  private readonly jeIp = new Map<string, number>();
  private readonly uhr: ReturnType<typeof setInterval>;
  private readonly wartung: ReturnType<typeof setInterval>;
  private zuletzt = performance.now();
  private offen = 0;
  private readonly wiederkommen: number;
  private vorarbeit: ReturnType<typeof setImmediate> | null = null;

  constructor(
    private readonly server: Server,
    private readonly origins: readonly string[] = [],
    { wiederkommen = 45_000 }: { wiederkommen?: number } = {},
  ) {
    this.wiederkommen = wiederkommen;
    server.on('upgrade', this.upgrade);
    // Öfter wecken als rechnen und die Zeit mitzählen: Unter Windows kommt ein 50-ms-Wecker alle 62 ms,
    // die Uhr der Runde ginge dann ein Fünftel nach.
    this.uhr = setInterval(this.ticken, TAKT_MS / 2);
    this.uhr.unref();
    this.wartung = setInterval(() => this.warten(Date.now()), Math.min(1000, wiederkommen / 4));
    this.wartung.unref();
    this.vorrechnen();
  }

  /**
   * Die Bots brauchen ein Wegenetz, das eine halbe Sekunde Rechenzeit kostet. Am Stück, zu Beginn der ersten Runde, stünde so lange jedes
   * Spiel auf diesem Server still. Darum gleich nach dem Start und in kurzen Stücken; dazwischen kommt alles andere dran.
   */
  private readonly vorrechnen = (): void => {
    this.vorarbeit = netzWeiter() ? null : setImmediate(this.vorrechnen);
    this.vorarbeit?.unref();
  };

  // ------------------------------------------------------------ Takt

  private readonly ticken = (): void => {
    const jetzt = performance.now();
    this.offen += jetzt - this.zuletzt;
    this.zuletzt = jetzt;
    const schritte = Math.min(HOECHSTENS_NACHHOLEN, Math.floor(this.offen / TAKT_MS));
    if (schritte === 0) return;
    this.offen = schritte === HOECHSTENS_NACHHOLEN ? 0 : this.offen - schritte * TAKT_MS;
    for (const raum of this.raeume.values()) {
      if (!raum.runde || raum.runde.vorbei) continue;
      try {
        for (let i = 0; i < schritte; i++) raum.runde.schritt();
        for (const p of raum.leute.values()) this.sichtSenden(raum, p);
      } catch (fehler) {
        // Ein Fehler in einer Regel beendet diese Runde, nicht den Server mit allen anderen Spielen.
        this.melden('Takt', fehler);
        this.raumSchliessen(raum);
      }
    }
  };

  private warten(jetzt: number): void {
    for (const raum of [...this.raeume.values()]) {
      let geaendert = false;
      for (const p of [...raum.leute.values()]) {
        if (!p.wegSeit || jetzt - p.wegSeit < this.wiederkommen) continue;
        if (raum.runde && !raum.runde.vorbei && p.sitz !== null) {
          if (!raum.runde.sitze[p.sitz]!.bot) raum.runde.setzeBot(p.sitz, true);
        } else { this.entfernen(raum, p); geaendert = true; }
      }
      if ([...raum.leute.values()].some((p) => p.ws)) raum.leerSeit = jetzt;
      if (raum.leute.size === 0 || jetzt - raum.leerSeit > LEERER_RAUM_MS || jetzt - raum.seit > AELTESTER_RAUM_MS) this.raumSchliessen(raum);
      else if (geaendert) this.lobbySenden(raum);
    }
  }

  // ------------------------------------------------------------ Verbindung

  private readonly upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    if (req.url?.split('?')[0] !== PFAD) return;
    if (!herkunftErlaubt(req.headers.origin, req, this.origins)) {
      abweisen(socket, '403 Forbidden', 'Connection: close');
      return;
    }
    // Hinter dem Proxy zählten sonst alle Spieler als eine Adresse (wie raid.ts und http/app.ts).
    const kette = [req.headers['x-forwarded-for']].flat()[0];
    const ip = kette?.split(',')[0]?.trim() || req.socket.remoteAddress || '';
    if (this.wss.clients.size >= GRENZEN.leitungen || (this.jeIp.get(ip) ?? 0) >= GRENZEN.leitungenJeIp) {
      abweisen(socket, '429 Too Many Requests', 'Connection: close');
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => this.verbinden(ws, ip));
  };

  private verbinden(ws: WebSocket, ip: string): void {
    this.jeIp.set(ip, (this.jeIp.get(ip) ?? 0) + 1);
    let raum: Raum | null = null, person: Person | null = null;
    let zuletzt = Date.now(), fenster = zuletzt, anzahl = 0;
    const wacht = setInterval(() => {
      if (Date.now() - zuletzt > STUMM_MS) ws.terminate();
    }, STUMM_MS / 3);
    wacht.unref();
    ws.on('error', () => ws.terminate());
    ws.on('message', (roh, binaer) => {
      zuletzt = Date.now();
      if (zuletzt - fenster >= 1000) { fenster = zuletzt; anzahl = 0; }
      if (binaer || ++anzahl > GRENZEN.nachrichtenJeSekunde) { ws.close(1008); return; }
      // Eine ersetzte Leitung darf weder den Sitz steuern noch den Raum verlassen.
      if (person && person.ws !== ws) return;
      try {
        let n: Record<string, unknown>;
        try { n = JSON.parse(roh.toString()) as Record<string, unknown>; } catch { throw new Absage('ungueltig'); }
        if (!n || typeof n !== 'object' || Array.isArray(n)) throw new Absage('ungueltig');
        if (n.t === 'ping') {
          if (typeof n.z === 'number') this.senden(ws, { t: 'pong', z: n.z });
        } else if (!raum || !person) [raum, person] = this.eintreten(ws, ip, n);
        else this.nachricht(raum, person, n);
      } catch (fehler) {
        if (!(fehler instanceof Absage)) this.melden('Nachricht', fehler);
        const draussen = person === null;
        this.senden(ws, { t: 'fehler', grund: fehler instanceof Absage ? fehler.grund : 'ungueltig', fatal: draussen });
        if (draussen) ws.close(1008);
      }
    });
    ws.on('close', () => {
      clearInterval(wacht);
      const rest = (this.jeIp.get(ip) ?? 1) - 1;
      if (rest > 0) this.jeIp.set(ip, rest); else this.jeIp.delete(ip);
      if (!raum || !person || person.ws !== ws) return;
      person.ws = null;
      person.wegSeit = Date.now();
      if (raum.runde && person.sitz !== null) raum.runde.ruhen(person.sitz);
      this.gastgeberPruefen(raum);
      this.lobbySenden(raum);
    });
  }

  private eintreten(ws: WebSocket, ip: string, n: Record<string, unknown>): [Raum, Person] {
    if (n.v !== PROTOKOLL) throw new Absage('version');
    const code = String(n.code ?? '').toUpperCase();
    let raum: Raum | undefined, person: Person | undefined;
    if (n.t === 'neu') {
      raum = this.neuerRaum(ip, istPlaetze(n.plaetze) ? n.plaetze : PLAETZE_VORGABE);
    } else if (n.t === 'beitreten' || n.t === 'weiter') {
      raum = CODE_MUSTER.test(code) ? this.raeume.get(code) : undefined;
      if (!raum) throw new Absage(n.t === 'weiter' ? 'platzWeg' : 'raumFehlt');
    } else if (n.t === 'gruppe') {
      const { gruppe } = n;
      if (typeof gruppe !== 'string' || !GRUPPE_MUSTER.test(gruppe)) throw new Absage('ungueltig');
      raum = [...this.raeume.values()].find((r) => r.gruppe === gruppe) ?? this.neuerRaum(ip, PLAETZE_VORGABE, gruppe);
      // Der Raum wächst mit: Aus der Gruppe soll niemand vor der Tür stehen, weil ein Platz zu wenig eingestellt ist.
      if (!raum.runde && raum.leute.size === raum.plaetze && raum.plaetze < PLAETZE.at(-1)!) raum.plaetze = (raum.plaetze + 1) as Plaetze;
    } else throw new Absage('ungueltig');

    if (n.t === 'weiter') {
      const schluessel = typeof n.schluessel === 'string' && SCHLUESSEL_MUSTER.test(n.schluessel) ? n.schluessel : null;
      person = [...raum.leute.values()].find((p) => p.schluessel === schluessel);
      if (!person) throw new Absage('platzWeg');
      person.ws?.close(ERSETZT, 'ersetzt');
    } else {
      if (raum.runde) throw new Absage('laeuftSchon');
      if (raum.leute.size >= raum.plaetze) throw new Absage('voll');
      person = {
        id: randomBytes(6).toString('hex'), name: saubererName(n.name), schluessel: randomBytes(24).toString('hex'),
        ws: null, sender: new Sichtsender(), letztesEreignis: 0, wegSeit: 0, sitz: null,
        // Wer schon da ist, behält seine Figur; der gemerkte Wunsch gilt nur, wenn sie noch frei ist.
        skin: verteileSkins([...[...raum.leute.values()].map((p) => p.skin), istSkin(n.skin) ? n.skin : null]).at(-1)!,
      };
      raum.leute.set(person.id, person);
      if (n.t === 'gruppe' && n.chef === true) raum.gastgeber = person.id; else raum.gastgeber ||= person.id;
      // Ein Bot als Alien braucht einen freien Platz.
      stutzeAliens(raum);
    }
    person.ws = ws;
    person.wegSeit = 0;
    person.sender = new Sichtsender();
    raum.leerSeit = Date.now();
    this.gastgeberPruefen(raum);
    this.senden(ws, { t: 'zugang', code: raum.code, schluessel: person.schluessel, ich: person.id });
    this.lobbySenden(raum);
    if (raum.runde && person.sitz !== null) {
      // Das Gerät zählt seine Schritte wieder ab 1, und Ereignisse von vorhin sollen nicht noch einmal klingen.
      if (raum.runde.sitze[person.sitz]!.bot) raum.runde.setzeBot(person.sitz, false); else raum.runde.ruhen(person.sitz);
      person.letztesEreignis = raum.runde.letztesEreignis;
      this.sichtSenden(raum, person);
    }
    return [raum, person];
  }

  private nachricht(raum: Raum, person: Person, n: Record<string, unknown>): void {
    if (n.t === 'tun') {
      const aktion = leseAktion(n.a);
      if (aktion && raum.runde && person.sitz !== null) raum.runde.handeln(person.sitz, aktion);
      return;
    }
    if (n.t === 'verlassen') {
      const { ws } = person;
      this.entfernen(raum, person);
      ws?.close(1000);
      if (raum.leute.size === 0) this.raumSchliessen(raum); else this.lobbySenden(raum);
      return;
    }
    if (n.t === 'skin') {
      const { skin } = n;
      if (!istSkin(skin)) throw new Absage('ungueltig');
      // In der Runde steht fest, wer wie aussieht.
      if (raum.runde) return;
      if ([...raum.leute.values()].some((p) => p !== person && p.skin === skin)) throw new Absage('skinVergeben');
      person.skin = skin;
      this.lobbySenden(raum);
      return;
    }
    if (!['plaetze', 'aliens', 'start', 'nochmal'].includes(n.t as string)) throw new Absage('ungueltig');
    if (raum.gastgeber !== person.id) throw new Absage('nurGastgeber');
    if (n.t === 'nochmal') {
      if (!raum.runde?.vorbei) return;
      raum.runde = null;
      for (const p of [...raum.leute.values()]) { p.sitz = null; }
    } else {
      if (raum.runde) return;
      if (n.t === 'plaetze') {
        if (!istPlaetze(n.plaetze)) throw new Absage('ungueltig');
        if (n.plaetze < raum.leute.size) throw new Absage('zuVieleLeute');
        raum.plaetze = n.plaetze;
        stutzeAliens(raum);
      } else if (n.t === 'aliens') {
        const { wer } = n;
        if (!Array.isArray(wer) || !wer.every((w): w is string => typeof w === 'string')) throw new Absage('ungueltig');
        if (!passtAlienWahl(wer, [...raum.leute.values()], raum.plaetze)) throw new Absage(wer.includes('bot') && raum.leute.size === raum.plaetze ? 'voll' : 'ungueltig');
        raum.aliens = [...wer];
      } else this.starten(raum);
    }
    this.lobbySenden(raum);
  }

  // ------------------------------------------------------------ Räume

  private neuerRaum(ip: string, plaetze: Plaetze, gruppe: string | null = null): Raum {
    const eigene = [...this.raeume.values()].filter((r) => r.ip === ip).length;
    if (this.raeume.size >= GRENZEN.raeume || eigene >= GRENZEN.raeumeJeIp) throw new Absage('besetzt');
    let code: string;
    do code = Array.from({ length: CODE_LAENGE }, () => CODE_ZEICHEN[randomInt(CODE_ZEICHEN.length)]).join('');
    while (this.raeume.has(code));
    const jetzt = Date.now();
    const raum: Raum = { code, gruppe, ip, seit: jetzt, leerSeit: jetzt, gastgeber: '', plaetze, aliens: [], leute: new Map(), runde: null };
    this.raeume.set(code, raum);
    return raum;
  }

  /** Freie Plätze füllen Bots. Wer Alien wird, ohne dass es jemand aussuchte, lost der Zufall unter allen übrigen Plätzen aus, auch denen der Bots. */
  private starten(raum: Raum): void {
    const leute: (Person | null)[] = [...raum.leute.values()];
    while (leute.length < raum.plaetze) leute.push(null);
    const aliens = new Set<number>();
    // Mehrere Bots: der erste freie Platz, dann der nächste.
    for (const w of raum.aliens) aliens.add(leute.findIndex((p, i) => (w === 'bot' ? p === null && !aliens.has(i) : p?.id === w)));
    const uebrige = leute.map((_, i) => i).filter((i) => !aliens.has(i));
    while (aliens.size < aliensFuer(leute.length)) aliens.add(uebrige.splice(randomInt(uebrige.length), 1)[0]!);
    const uebrig = botSkins(raum);
    let bots = 0;
    const sitze: SitzVorgabe[] = leute.map((p, i) => {
      if (p) { p.sitz = i; p.letztesEreignis = 0; p.sender = new Sichtsender(); }
      return { rolle: aliens.has(i) ? 'alien' : 'mensch', name: p?.name ?? `Bot ${++bots}`, bot: p === null, skin: p?.skin ?? uebrig[bots - 1]! };
    });
    raum.runde = new Runde({ startwert: randomInt(2 ** 32), sitze });
  }

  private entfernen(raum: Raum, person: Person): void {
    if (raum.runde && !raum.runde.vorbei && person.sitz !== null) raum.runde.setzeBot(person.sitz, true);
    raum.leute.delete(person.id);
    person.ws = null;
    raum.aliens = raum.aliens.filter((w) => w !== person.id);
    this.gastgeberPruefen(raum);
  }

  /** Ist der Gastgeber weg, geht das Recht an jemanden, der da ist; sonst stünde die Lobby still. */
  private gastgeberPruefen(raum: Raum): void {
    if (raum.leute.get(raum.gastgeber)?.ws) return;
    const leute = [...raum.leute.values()];
    raum.gastgeber = (leute.find((p) => p.ws) ?? leute.find((p) => p.id === raum.gastgeber) ?? leute[0])?.id ?? '';
  }

  private raumSchliessen(raum: Raum): void {
    this.raeume.delete(raum.code);
    for (const p of raum.leute.values()) {
      if (!p.ws) continue;
      this.senden(p.ws, { t: 'fehler', grund: 'geschlossen', fatal: true });
      p.ws.close(1000);
      p.ws = null;
    }
    raum.leute.clear();
  }

  // ------------------------------------------------------------ Senden

  private roh(ws: WebSocket, text: string): void {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > GRENZEN.stauTot) { ws.terminate(); return; }
    ws.send(text);
  }
  private senden(ws: WebSocket, n: AnClient): void { this.roh(ws, JSON.stringify(n)); }

  private sichtSenden(raum: Raum, p: Person): void {
    if (!p.ws || p.sitz === null || !raum.runde) return;
    // Ein langsames Gerät bekommt weniger Bilder statt immer ältere; Ereignisse kommen mit dem nächsten nach.
    if (p.ws.bufferedAmount > GRENZEN.stau && !raum.runde.vorbei) return;
    const sicht = raum.runde.sichtFuer(p.sitz, p.letztesEreignis);
    p.letztesEreignis = raum.runde.letztesEreignis;
    this.roh(p.ws, p.sender.nachricht(sicht));
  }

  private lobbySenden(raum: Raum): void {
    const leute = [...raum.leute.values()].map((p) => ({ id: p.id, name: p.name, da: p.ws !== null, skin: p.skin })), bots = botSkins(raum);
    for (const p of raum.leute.values()) {
      if (!p.ws) continue;
      const lobby: Lobby = {
        code: raum.code, ich: p.id, gastgeber: raum.gastgeber, plaetze: raum.plaetze, aliens: raum.aliens, leute, bots, laeuft: raum.runde !== null,
      };
      this.senden(p.ws, { t: 'lobby', lobby });
    }
  }

  private melden(wo: string, fehler: unknown): void {
    // eslint-disable-next-line no-console
    console.error(`Schuhkarton (${wo}):`, fehler);
  }

  async close(): Promise<void> {
    clearInterval(this.uhr);
    clearInterval(this.wartung);
    if (this.vorarbeit) clearImmediate(this.vorarbeit);
    this.server.off('upgrade', this.upgrade);
    this.raeume.clear();
    for (const ws of this.wss.clients) ws.terminate();
    await new Promise<void>((fertig) => this.wss.close(() => fertig()));
  }
}
