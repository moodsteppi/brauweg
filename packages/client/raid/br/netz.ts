// Verbindung zur Battle-Royale-Runde: online über /ws/royale oder offline mit einem eigenen BrRaum (derselbe Code wie der Server).
// Anders als im Raid gibt es einen Warteraum und mehrere Runden hintereinander auf derselben Verbindung — deshalb meldet die
// Sitzung jeden Rundenstart über `aufStart`, statt nur einmal `bereit` aufzulösen.
import { BrRaum } from '../../../royale-kern/src/raum.ts';
import { sicht, type BrInventarSicht } from '../../../royale-kern/src/inventar.ts';
import type { AnClient, AnServer, RundenStart } from '../../../royale-kern/src/protokoll.ts';
import type { Eingabe, SpielerZeile, Steckbrief } from '../../../raid-kern/src/protokoll.ts';

export interface BrStand {
  tick: number; ack: number; s: SpielerZeile[]; e?: (string | number)[][]; inv?: BrInventarSicht;
  /** Empfangszeit (performance.now) für das Glätten der anderen Figuren */
  zeit: number;
  /** Rundenzeit in Sekunden */
  rzeit: number; flug: number[]; lebend: number;
}

export interface BrSitzung {
  ichId: number;
  steckbriefe: Map<number, Steckbrief>;
  online: boolean;
  senden(e: Eingabe): void;
  takt(): void;
  nochmal(): void;
  los(): void;
  aufStand: (s: BrStand) => void;
  aufStart: (r: RundenStart) => void;
  aufWarten: (rest: number, menschen: string[]) => void;
  aufAenderung: () => void;
  aufFehler: (text: string) => void;
}

export class OfflineBrSitzung implements BrSitzung {
  ichId = -1; online = false;
  steckbriefe = new Map<number, Steckbrief>();
  raum!: BrRaum;
  private invVersion = -1;
  aufStand: (s: BrStand) => void = () => {};
  aufStart: (r: RundenStart) => void = () => {};
  aufWarten: (rest: number, menschen: string[]) => void = () => {};
  aufAenderung: () => void = () => {};
  aufFehler: (text: string) => void = () => {};

  constructor(private neuerRaum: () => BrRaum, private name: string, private skin: string) {}

  /** Runde anlegen und melden (offline gibt es keinen Warteraum) */
  starten() {
    this.raum = this.neuerRaum();
    const t = this.raum.beitreten(this.name, this.skin)!;
    this.raum.auffuellen();
    this.ichId = t.id; this.invVersion = -1;
    this.steckbriefe.clear();
    for (const s of this.raum.steckbriefe()) this.steckbriefe.set(s.id, s);
    this.aufStart({ id: t.id, spieler: this.raum.steckbriefe(), dinge: this.raum.dingZeilen(), ablauf: this.raum.ablauf, eimer: [] });
  }
  senden(e: Eingabe) { this.raum?.eingabe(this.ichId, [e]); }
  nochmal() { this.starten(); }
  los() {}
  takt() {
    const r = this.raum;
    if (!r) return;
    r.schritt();
    const ich = r.teilnehmer.get(this.ichId);
    const inv = ich && ich.inv.version !== this.invVersion ? ((this.invVersion = ich.inv.version), sicht(ich.inv)) : undefined;
    this.aufStand({ tick: r.tick, ack: ich?.ack ?? 0, s: r.zeilen(), e: r.ereignisse, inv, zeit: performance.now(), rzeit: r.zeit, flug: r.imFlugzeug(), lebend: r.lebend });
  }
}

export class OnlineBrSitzung implements BrSitzung {
  ichId = -1; online = true;
  steckbriefe = new Map<number, Steckbrief>();
  aufStand: (s: BrStand) => void = () => {};
  aufStart: (r: RundenStart) => void = () => {};
  aufWarten: (rest: number, menschen: string[]) => void = () => {};
  aufAenderung: () => void = () => {};
  aufFehler: (text: string) => void = () => {};
  private ws: WebSocket;
  private puffer: Eingabe[] = [];

  constructor(url: string, name: string, skin: string, gruppe: string) {
    this.ws = new WebSocket(url);
    this.ws.onopen = () => this.schicke({ t: 'hallo', name, skin, gruppe });
    this.ws.onerror = () => this.aufFehler('Server nicht erreichbar');
    this.ws.onclose = (e) => this.aufFehler(e.code === 4000 ? 'Die Runde ist voll' : 'Verbindung getrennt');
    this.ws.onmessage = (m) => {
      const n = JSON.parse(m.data as string) as AnClient;
      if (n.t === 'warten') { this.ichId = -1; this.aufWarten(n.rest, n.menschen); }
      else if (n.t === 'start') {
        this.ichId = n.id; this.puffer = [];
        this.steckbriefe.clear();
        for (const s of n.spieler) this.steckbriefe.set(s.id, s);
        this.aufStart(n);
      } else if (n.t === 'dazu') { this.steckbriefe.set(n.s.id, n.s); this.aufAenderung(); }
      else if (n.t === 'weg') { this.steckbriefe.delete(n.id); this.aufAenderung(); }
      else if (n.t === 'stand') this.aufStand({ tick: n.tick, ack: n.ack, s: n.s, e: n.ereignisse as (string | number)[][] | undefined, inv: n.inv, zeit: performance.now(), rzeit: n.zeit, flug: n.flug, lebend: n.lebend });
    };
  }
  private schicke(n: AnServer) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(n)); }
  senden(e: Eingabe) { if (this.ichId >= 0) this.puffer.push(e); }
  nochmal() { this.schicke({ t: 'nochmal' }); }
  los() { this.schicke({ t: 'los' }); }
  takt() {
    if (this.puffer.length) { this.schicke({ t: 'ein', e: this.puffer }); this.puffer = []; }
  }
}
