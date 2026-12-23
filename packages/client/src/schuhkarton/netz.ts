/**
 * Die Leitung zum Server: verbinden, wiederkommen, Nachrichten verteilen. Kein React; die Oberfläche
 * hört über `abonnieren` und `stand` mit. Zwanzig Sichten je Sekunde würden sie sonst ebenso oft neu
 * zeichnen, deshalb steht im Stand nur, was sich auf dem Bildschirm in Worten ändert (`Kopf`).
 */
import {
  CODE_MUSTER, ERSETZT, NAME_LAENGE, PFAD, PROTOKOLL, SCHLUESSEL_MUSTER, sichtErgaenzen,
  type AnClient, type AnServer, type Fehlergrund, type Lobby, type Plaetze,
} from '@brauweg/schuhkarton-kern/protokoll';
import type { EreignisSicht, Ergebnis, MenschId, Phase, Rolle, Sicht, Tag, WunschArt, Zimmer } from '@brauweg/schuhkarton-kern/typen';

import { wsUrl } from '../laufzeit';
import { Spielablauf } from './spielablauf';
import { eigeneFigur, festgehalten } from './vorhersage';

export type Lage = 'aus' | 'verbindet' | 'offen' | 'wiederkommen';
/** Dazu, was nur das Gerät feststellen kann. */
export type Grund = Fehlergrund | 'unerreichbar' | 'ersetzt';

/** Was die Oberfläche von einer Sicht braucht. */
export interface Kopf {
  phase: Phase;
  tag: Tag;
  /** Ganze Sekunden bis zum Ende der Phase. */
  rest: number;
  rolle: Rolle;
  mensch: MenschId | null;
  zimmer: Zimmer;
  herzen: number;
  brauchtHerzen: number;
  gewaehlt: WunschArt[];
  erfuellt: boolean[];
  /** Nur beim Alien: Regal offen, übrige Prüfungen. */
  regalOffen: boolean;
  pruefungenRest: number;
  blind: boolean;
  /** Das Alien hält die eigene Figur fest. */
  fest: boolean;
  entkommen: number;
  muessenEntkommen: number;
  ergebnis: Ergebnis | null;
}

export interface Stand {
  lage: Lage;
  lobby: Lobby | null;
  kopf: Kopf | null;
  /** Warum es nicht weitergeht. Steht am Eingang, bis man es noch einmal versucht. */
  grund: Grund | null;
  /** Kurze Absage im Raum, zum Beispiel „nur der Gastgeber“. Die Nummer unterscheidet zwei gleiche. */
  hinweis: { grund: Fehlergrund; nr: number } | null;
}

interface Zugang { code: string; schluessel: string }
const ABLAGE = 'schuhkarton';
const PING_MS = 3000;
/** Der Server schickt im Spiel zwanzigmal je Sekunde etwas und beantwortet jeden Ping. */
const STUMM_MS = 9000;
/** So lange versucht das Gerät es von selbst; der Server schließt einen leeren Raum nach 75 Sekunden. */
const AUFGEBEN_MS = 70_000;
const PAUSEN = [250, 600, 1200, 2500];

export function ladeZugang(): Zugang | null {
  try {
    const n = JSON.parse(sessionStorage.getItem(ABLAGE) ?? 'null') as Partial<Zugang> | null;
    return n && CODE_MUSTER.test(n.code ?? '') && SCHLUESSEL_MUSTER.test(n.schluessel ?? '') ? (n as Zugang) : null;
  } catch { return null; }
}
function merkeZugang(z: Zugang | null): void {
  // Im privaten Modus darf das scheitern: Dann fehlt nur das Wiederkommen nach dem Neuladen.
  try { if (z) sessionStorage.setItem(ABLAGE, JSON.stringify(z)); else sessionStorage.removeItem(ABLAGE); } catch { /* siehe oben */ }
}

export function kopfAus(s: Sicht): Kopf {
  return {
    phase: s.uhr.phase, tag: s.uhr.tag, rest: Math.max(0, Math.ceil(s.uhr.rest - 1e-6)),
    rolle: s.ich.rolle, mensch: s.ich.mensch, zimmer: s.zimmer, herzen: s.herzen, brauchtHerzen: s.brauchtHerzen,
    gewaehlt: s.wuensche.gewaehlt, erfuellt: s.wuensche.erfuellt,
    regalOffen: s.alien.eigen?.regal.offen ?? false, pruefungenRest: s.alien.eigen?.pruefungenRest ?? 0,
    blind: s.blind, fest: festgehalten(eigeneFigur(s)),
    entkommen: s.entkommen, muessenEntkommen: s.muessenEntkommen, ergebnis: s.ergebnis,
  };
}

const LEER: Stand = { lage: 'aus', lobby: null, kopf: null, grund: null, hinweis: null };

export class Netz {
  stand: Stand = LEER;
  readonly ablauf: Spielablauf;
  private readonly hoerer = new Set<() => void>();
  private readonly ereignisHoerer = new Set<(e: EreignisSicht) => void>();
  private ws: WebSocket | null = null;
  private zugang: Zugang | null = null;
  private eintritt: AnServer | null = null;
  private sicht: Sicht | null = null;
  private versuch = 0;
  private wegSeit = 0;
  private letzteNachricht = 0;
  private pause: ReturnType<typeof setTimeout> | undefined;
  private puls: ReturnType<typeof setInterval> | undefined;
  private hinweisNr = 0;

  constructor(private readonly oeffne: () => WebSocket = () => new WebSocket(wsUrl().replace(/\/ws$/, PFAD))) {
    this.ablauf = new Spielablauf((a) => this.senden({ t: 'tun', a }));
  }

  // ------------------------------------------------------------ Für die Oberfläche

  abonnieren = (f: () => void): (() => void) => { this.hoerer.add(f); return () => { this.hoerer.delete(f); }; };
  holeStand = (): Stand => this.stand;
  /** Jeder Vorfall kommt genau einmal, ohne die 100 ms Versatz des Bildes. Hier hängt sich der Klang ein. */
  beiEreignis(f: (e: EreignisSicht) => void): () => void { this.ereignisHoerer.add(f); return () => { this.ereignisHoerer.delete(f); }; }

  raumAufmachen(name: string, plaetze: Plaetze): void { this.betreten({ t: 'neu', v: PROTOKOLL, name: name.slice(0, NAME_LAENGE), plaetze }); }
  beitreten(name: string, code: string): void { this.betreten({ t: 'beitreten', v: PROTOKOLL, name: name.slice(0, NAME_LAENGE), code }); }

  /** Zurück auf den gemerkten Platz, etwa nach dem Neuladen. false = es gibt keinen. */
  weiterspielen(): boolean {
    this.zugang = ladeZugang();
    if (!this.zugang) return false;
    this.eintritt = null;
    this.beginnen();
    return true;
  }

  verlassen(): void {
    this.senden({ t: 'verlassen' });
    this.beenden(null);
  }

  senden(n: AnServer): void {
    if (this.ws?.readyState === 1 && (this.zugangDa || n.t === 'ping')) this.ws.send(JSON.stringify(n));
  }

  /** Nur Aufräumen; der Platz bleibt gemerkt. */
  schliessen(): void {
    this.trennen();
    this.setze({ lage: 'aus' });
  }

  // ------------------------------------------------------------ Verbindung

  /** Der Server hat diese Leitung einem Platz zugeordnet; vorher nähme er keine Aktion an. */
  private zugangDa = false;

  private betreten(n: AnServer): void {
    this.zugang = null;
    this.eintritt = n;
    this.beginnen();
  }

  private beginnen(): void {
    this.trennen();
    this.versuch = 0;
    this.wegSeit = Date.now();
    this.stand = LEER;
    this.setze({ lage: this.zugang ? 'wiederkommen' : 'verbindet' });
    globalThis.addEventListener?.('online', this.sofort);
    globalThis.document?.addEventListener('visibilitychange', this.sofort);
    this.verbinden();
  }

  private trennen(): void {
    clearTimeout(this.pause);
    clearInterval(this.puls);
    globalThis.removeEventListener?.('online', this.sofort);
    globalThis.document?.removeEventListener('visibilitychange', this.sofort);
    const { ws } = this;
    this.ws = null;
    this.zugangDa = false;
    this.sicht = null;
    this.ablauf.neu();
    ws?.close();
  }

  private beenden(grund: Grund | null): void {
    this.trennen();
    // „Ersetzt“ heißt: Der Platz gehört weiter dieser Person, nur auf einem anderen Gerät.
    if (grund !== 'unerreichbar' && grund !== 'ersetzt') { this.zugang = null; merkeZugang(null); }
    this.stand = LEER;
    this.setze({ grund });
  }

  /** Netz wieder da oder Reiter wieder vorn: nicht auf das Ende der Pause warten. */
  private readonly sofort = (): void => {
    if (this.stand.lage !== 'wiederkommen' || this.ws || globalThis.document?.visibilityState === 'hidden') return;
    clearTimeout(this.pause);
    this.verbinden();
  };

  private verbinden(): void {
    let ws: WebSocket;
    try { ws = this.oeffne(); } catch { this.verloren(); return; }
    this.ws = ws;
    this.zugangDa = false;
    this.letzteNachricht = Date.now();
    clearInterval(this.puls);
    this.puls = setInterval(() => {
      // Eine Leitung kann tot sein, ohne dass der Browser es meldet (Wechsel von WLAN zu Mobilfunk).
      if (Date.now() - this.letzteNachricht > STUMM_MS) { this.ws = null; ws.close(); this.verloren(); return; }
      this.senden({ t: 'ping', z: Date.now() });
    }, PING_MS);
    ws.onopen = () => {
      if (this.ws !== ws) { ws.close(); return; }
      ws.send(JSON.stringify(this.zugang ? { t: 'weiter', v: PROTOKOLL, ...this.zugang } satisfies AnServer : this.eintritt));
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      this.letzteNachricht = Date.now();
      let n: AnClient;
      try { n = JSON.parse(String(e.data)) as AnClient; } catch { return; }
      this.nachricht(n);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (e.code === ERSETZT) this.beenden('ersetzt'); else this.verloren();
    };
  }

  private verloren(): void {
    clearInterval(this.puls);
    this.zugangDa = false;
    if (this.stand.lage === 'offen') { this.wegSeit = Date.now(); this.versuch = 0; }
    // Ohne Zugang war noch kein Platz da: Zweimal probieren genügt, dann soll der Mensch es wissen.
    if (this.zugang ? Date.now() - this.wegSeit > AUFGEBEN_MS : this.versuch >= 1) { this.beenden('unerreichbar'); return; }
    this.setze({ lage: this.zugang ? 'wiederkommen' : 'verbindet' });
    clearTimeout(this.pause);
    this.pause = setTimeout(() => this.verbinden(), PAUSEN[Math.min(this.versuch++, PAUSEN.length - 1)]);
  }

  private nachricht(n: AnClient): void {
    switch (n.t) {
      case 'zugang':
        this.zugang = { code: n.code, schluessel: n.schluessel };
        merkeZugang(this.zugang);
        this.zugangDa = true;
        this.sicht = null;
        this.ablauf.neu();
        this.setze({ lage: 'offen', grund: null });
        return;
      case 'lobby':
        // Zurück in der Lobby: Das Bild der letzten Runde darf nicht stehen bleiben.
        if (!n.lobby.laeuft) { this.sicht = null; this.ablauf.neu(); }
        this.setze({ lobby: n.lobby, ...(n.lobby.laeuft ? {} : { kopf: null }) });
        return;
      case 'sicht': {
        const s = sichtErgaenzen(this.sicht, n);
        if (!s) return;
        this.sicht = s;
        this.ablauf.empfange(s, performance.now() / 1000);
        const kopf = kopfAus(s);
        if (JSON.stringify(kopf) !== JSON.stringify(this.stand.kopf)) this.setze({ kopf });
        if (n.s.ereignisse) for (const e of n.s.ereignisse) for (const f of this.ereignisHoerer) f(e);
        return;
      }
      case 'fehler':
        if (n.fatal) this.beenden(n.grund); else this.setze({ hinweis: { grund: n.grund, nr: ++this.hinweisNr } });
        return;
      case 'pong': return;
    }
  }

  private setze(teil: Partial<Stand>): void {
    this.stand = { ...this.stand, ...teil };
    for (const f of this.hoerer) f();
  }
}
