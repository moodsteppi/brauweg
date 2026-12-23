// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/netz.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Verbindung zur Runde: online über WebSocket oder offline mit lokalem Raum (gleicher Code wie der Server).
import { Raum } from '../../../raid-kern/src/raum.ts';
import { NETZ_FASSUNG } from '../../../raid-kern/src/protokoll.ts';
import type { AnClient, AnServer, Eingabe, Modus, RundeInfo, SpielerZeile, Steckbrief, BarrikadeZeile, VersteckZeile, ZombieZeile } from '../../../raid-kern/src/protokoll.ts';
import { sicht, type DingZeile, type InventarSicht } from '../../../raid-kern/src/kampf.ts';
import type { FahrzeugZeile } from '../../../raid-kern/src/fahrzeuge.ts';
import { ZombieEmpfang, ZOMBIE_VOLL } from '../../../raid-kern/src/zombies.ts';
import { SpielerEmpfang, SPIELER_VOLL } from '../../../raid-kern/src/spielerdaten.ts';

export interface Stand { tick: number; ack: number; s: SpielerZeile[]; z: ZombieZeile[]; e?: (string | number)[][]; inv?: InventarSicht; zeit: number; r?: (number | string)[]; v?: VersteckZeile[]; b?: BarrikadeZeile[]; f?: FahrzeugZeile[] }

export interface Sitzung {
  ichId: number;
  team: number;
  steckbriefe: Map<number, Steckbrief>;
  /** Straßenmöbel, das vor dem Beitritt schon umgefahren war */
  umgerissen: number[];
  /** Gegenstände in der Welt beim Beitreten */
  dinge: DingZeile[];
  /** Ablauf der Runde (null = freies Spiel) */
  runde: RundeInfo | null;
  /** eine Eingabe je Takt */
  senden(e: Eingabe): void;
  /** offline: Raum einen Takt weiterrechnen */
  takt(): void;
  aufStand: (s: Stand) => void;
  /** 20.12.: nur Spielerzeilen zwischen zwei Ständen (online) */
  aufZwischen?: (s: Stand) => void;
  online: boolean;
  bereit: Promise<void>;
}

export class OfflineSitzung implements Sitzung {
  ichId = 0; team = 0; online = false;
  steckbriefe = new Map<number, Steckbrief>(); umgerissen: number[] = [];
  dinge: DingZeile[] = [];
  runde: RundeInfo | null = null;
  private invVersion = -1;
  private vVersion = -1;
  aufStand: (s: Stand) => void = () => {};
  aufZwischen: (s: Stand) => void = () => {};
  bereit: Promise<void>;
  constructor(readonly raum: Raum, name: string, skin: string, bots = true) {
    const ich = raum.beitreten(name, skin)!;
    this.ichId = ich.id; this.team = ich.team;
    if (bots) raum.auffuellen();
    for (const s of raum.steckbriefe()) this.steckbriefe.set(s.id, s);
    this.dinge = raum.dingZeilen();
    this.runde = raum.rundeInfo();
    this.bereit = Promise.resolve();
  }
  senden(e: Eingabe) { this.raum.eingabe(this.ichId, [e]); }
  takt() {
    this.raum.schritt();
    const ich = this.raum.teilnehmer.get(this.ichId);
    const inv = ich && ich.inv.version !== this.invVersion ? ((this.invVersion = ich.inv.version), { ...sicht(ich.inv), lager: this.raum.lagerVon(ich.team), fach: this.raum.fachVon(ich.team) }) : undefined;
    const vneu = this.vVersion !== this.raum.versteckVersion;
    this.vVersion = this.raum.versteckVersion;
    this.aufStand({ tick: this.raum.tick, ack: ich?.ack ?? 0, s: this.raum.zeilen(), z: this.raum.zombieZeilen(this.ichId), e: this.raum.ereignisse, inv, zeit: performance.now(), r: this.raum.rundeZeile(),
      v: vneu ? this.raum.versteckZeilen(this.team) : undefined, b: vneu ? this.raum.barrikaden() : undefined, f: this.raum.fahrzeugZeilen() });
  }
}

export class OnlineSitzung implements Sitzung {
  ichId = -1; team = 0; online = true;
  steckbriefe = new Map<number, Steckbrief>(); umgerissen: number[] = [];
  dinge: DingZeile[] = [];
  runde: RundeInfo | null = null;
  aufStand: (s: Stand) => void = () => {};
  aufZwischen: (s: Stand) => void = () => {};
  aufAenderung: () => void = () => {};
  /** Server hat eine neue Runde begonnen */
  aufNeu: () => void = () => {};
  /** 21.12.: Verbindung weg (Server neu gestartet, Netz weg) – vorher fror das Spiel still ein */
  aufAbbruch: (ersetzt: boolean) => void = () => {};
  private begruesst = false;
  bereit: Promise<void>;
  private ws: WebSocket;
  private puffer: Eingabe[] = [];

  constructor(url: string, name: string, skin: string, modus: Modus, gruppe?: string, platz?: string) {
    this.ws = new WebSocket(url);
    this.bereit = new Promise((ok, fehl) => {
      this.ws.onopen = () => this.schicke({ t: 'hallo', fassung: NETZ_FASSUNG, name, skin, modus, ...(gruppe ? { gruppe } : {}), ...(platz ? { platz } : {}) });
      this.ws.onerror = () => fehl(new Error('Server nicht erreichbar'));
      this.ws.onclose = (e) => { if (this.begruesst) this.aufAbbruch(e.code === 4002); else fehl(new Error(e.code === 4000 ? 'Die Runde ist voll' : e.reason || 'Server nicht erreichbar')); };
      this.ws.onmessage = (m) => {
        const n = JSON.parse(m.data as string) as AnClient;
        if (n.t === 'willkommen') {
          this.zEmpfang.neu(); this.sEmpfang.neu();
          if (this.begruesst) { this.aufNeu(); return; }
          this.begruesst = true;
          this.runde = n.runde ?? null;
          this.ichId = n.id; this.team = n.team;
          for (const s of n.spieler) this.steckbriefe.set(s.id, s);
          this.dinge = n.dinge; this.umgerissen = n.umgerissen ?? [];
          ok();
        } else if (n.t === 'dazu') { this.steckbriefe.set(n.s.id, n.s); this.aufAenderung(); }
        else if (n.t === 'weg') { this.steckbriefe.delete(n.id); this.aufAenderung(); }
        else if (n.t === 'zw') { // 23.12.: nach einer Lücke keinen veralteten Zwischenstand weiterreichen
          const s = this.sEmpfang.stand(n.tick, n);
          if (!this.sEmpfang.wartet) this.aufZwischen({ tick: n.tick, ack: 0, s, z: [], zeit: performance.now() });
        } else if (n.t === 'stand') this.aufStand({ tick: n.tick, ack: n.ack, s: this.sEmpfang.stand(n.tick, n), z: this.zEmpfang.stand(n.tick, n), e: n.ereignisse as (string | number)[][] | undefined, inv: n.inv, zeit: performance.now(), r: n.r, v: n.v, b: n.b, f: this.fahrzeuge(n.f) });
      };
    });
  }
  /** 23.12.: der Server schickt von den Zombies nur Geändertes (Horde.zeilenNeu) – hier wieder zum ganzen Stand; nach einer Lücke um den ganzen bitten */
  private zEmpfang = new ZombieEmpfang(() => this.schicke({ t: ZOMBIE_VOLL }));
  /** 23.12.: dasselbe für die Spielerzeilen (SpielerSender schickt nur die Änderung zum vorigen Takt, „stand“ und „zw“ als eine Kette) */
  private sEmpfang = new SpielerEmpfang(() => this.schicke({ t: SPIELER_VOLL }));
  private autos = new Map<number, FahrzeugZeile>(); private autoListe: FahrzeugZeile[] | undefined;
  /** Der Server schickt nur geänderte Autos (Raum.fahrzeugNeues) – hier wieder zur ganzen Liste */
  private fahrzeuge(f?: FahrzeugZeile[]) {
    if (f) { for (const z of f) this.autos.set(z[0], z); this.autoListe = [...this.autos.values()]; }
    return this.autoListe;
  }
  private schicke(n: AnServer) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(n)); }
  senden(e: Eingabe) { this.puffer.push(e); }
  /** 20.12.: Ladebildschirm weg (verlängert die Warte-Lobby) */
  geladen() { this.schicke({ t: 'geladen' }); }
  /** bewusst gehen: Figur nicht für die Rückkehr aufheben */
  tschuess() { this.schicke({ t: 'tschuess' }); }
  takt() {
    if (this.puffer.length) { this.schicke({ t: 'ein', e: this.puffer }); this.puffer = []; }
  }
}
