/**
 * SchuhkartonKlang: Regler, Kontext und Wecken für alles, was man in Schuhkarton hört.
 *
 *     const klang = new SchuhkartonKlang({ sicht: 'mensch' });
 *     const ab = klang.beiPult((pult) => { …; return () => { … }; });
 *     klang.start();                                // ab der ersten Berührung gibt es ein Pult
 *     ab(); klang.entsorgen();
 *
 * Kein Aufruf wirft, und vor `start()` bleibt alles still. Was klingt, steht in jagd/klang.ts; hier liegen die
 * Bausteine: schicht.ts (Datenform), pult.ts (Mischung, 16 Stimmen, Begrenzer), stimme.ts, musik.ts (Notenschrift
 * und Instrumente), aussteuerung.ts (gemessene Pegel der Stimme), messen.ts (nur für Probe und Test).
 *
 * Es gelten die Regeln der Plattform (klang.ts, docs/KLANG.md): Töne und Stimme folgen dem Regler „Töne“, die Musik
 * dem Regler „Musik“, beide quadratisch und sofort. Stehen beide auf 0, entsteht gar kein AudioContext. Die
 * Hintergrundmusik der Plattform schweigt, solange dieses Spiel klingt.
 * `navigator.audioSession` bleibt auf `ambient`, sonst hielte iOS die Musik anderer Apps an.
 */
import { abonniere, holeEinstellungen, musikAn } from '../../klang';
import { Pult, type Sicht } from './pult';
import { zufallAus, type Zufall } from './schicht';

export type { Pult, Sicht } from './pult';

export interface KlangOptionen {
  /** Aus wessen Augen gespielt wird. Bestimmt, wie nah das Alien klingt. Vorgabe: mensch. */
  sicht?: Sicht;
  /** Startwert für die Klangstreuung. */
  zufall?: number;
}

/** Regler auf Verstärkung, quadratisch wie in klang.ts: Das Ohr hört Lautstärke etwa logarithmisch. */
const quadrat = (anteil: number): number => anteil * anteil;

export class SchuhkartonKlang {
  private readonly sicht: Sicht;
  private readonly zufall: Zufall;
  private ktx: AudioContext | null = null;
  private pult: Pult | null = null;
  private abmelden: (() => void)[] = [];
  private gestartet = false;
  private anPult: { baue: (pult: Pult) => () => void; ab: (() => void) | null }[] = [];

  constructor(optionen: KlangOptionen = {}) {
    this.sicht = optionen.sicht ?? 'mensch';
    this.zufall = zufallAus(optionen.zufall ?? Math.floor(Math.random() * 2 ** 31));
  }

  /** Aus einer Berührung heraus rufen: iOS und Chrome lassen den Ton sonst angehalten. Mehrfach erlaubt. */
  start(): void {
    if (!this.gestartet) {
      this.gestartet = true;
      musikAn(false);
      this.horche();
    }
    this.wecke();
  }

  /**
   * Leiht das Pult her, damit ein anderer Klangkörper (jagd/klang.ts) dieselben Regler, denselben Kontext und
   * dasselbe Wecken benutzt. Das Pult selbst bleibt privat, denn es kommt und geht: Es entsteht erst mit der ersten
   * Berührung, und schließt der Browser den Kontext, gibt es danach ein neues. `baue` läuft bei jedem Pult, seine
   * Rückgabe räumt auf, solange der Kontext noch lebt. Der Rückgabewert meldet ab.
   */
  beiPult(baue: (pult: Pult) => () => void): () => void {
    const a = { baue, ab: this.pult && baue(this.pult) };
    this.anPult.push(a);
    return () => {
      this.anPult = this.anPult.filter((b) => b !== a);
      a.ab?.();
      a.ab = null;
    };
  }

  /** Alles anhalten und freigeben. Danach darf `start()` neu beginnen. */
  entsorgen(): void {
    if (!this.gestartet) return;
    this.gestartet = false;
    for (const ab of this.abmelden) ab();
    this.abmelden = [];
    this.baueAb();
    // Der Hub bekommt seine Musik zurück.
    musikAn(true);
  }

  // -------------------------------------------------------------- Kontext

  private wecke(): void {
    if (!this.gestartet) return;
    const e = holeEinstellungen();
    if (this.ktx && this.ktx.state === 'closed') this.baueAb();
    if (!this.ktx) {
      if (!e.sounds && !e.musik) return;
      this.baueAuf();
    }
    const k = this.ktx;
    if (k && k.state !== 'running' && !document.hidden) void k.resume().catch(() => undefined);
  }

  private baueAuf(): void {
    meldeTonsitzungAn();
    const Bau = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Bau) return;
    let k: AudioContext;
    try {
      k = new Bau({ latencyHint: 'interactive' });
    } catch {
      // Kein Ton möglich, das Spiel läuft trotzdem.
      return;
    }
    this.ktx = k;
    this.pult = new Pult(k, this.sicht, this.zufall);
    this.pult.regelnSofort(...this.pegel());
    for (const a of this.anPult) a.ab = a.baue(this.pult);
  }

  private baueAb(): void {
    for (const a of this.anPult) { a.ab?.(); a.ab = null; }
    const k = this.ktx;
    this.ktx = null;
    this.pult = null;
    // Browser erlauben nur wenige Kontexte zugleich, deshalb wirklich schließen.
    if (k && k.state !== 'closed') void k.close().catch(() => undefined);
  }

  private pegel(): [number, number] {
    const e = holeEinstellungen();
    return [quadrat(e.sounds / 100), quadrat(e.musik / 100)];
  }

  private regle(): void {
    if (this.pult) this.pult.regeln(...this.pegel());
  }

  private horche(): void {
    // Regler im laufenden Spiel: sofort nachziehen, und beim Hochdrehen von 0 den Ton überhaupt erst bauen.
    this.abmelden.push(abonniere(() => {
      this.regle();
      this.wecke();
    }));
    if (typeof window === 'undefined') return;
    // Nach Anruf oder Bildschirmsperre hält iOS den Kontext an; die nächste Berührung holt ihn zurück.
    const wecken = (): void => {
      if (!this.ktx || this.ktx.state !== 'running') this.wecke();
    };
    const arten = ['pointerdown', 'touchend', 'keydown', 'click'] as const;
    for (const a of arten) window.addEventListener(a, wecken, { capture: true, passive: true });
    this.abmelden.push(() => {
      for (const a of arten) window.removeEventListener(a, wecken, { capture: true });
    });
    // Im Hintergrund loslassen: Ein laufender Kontext hält auf Android den Tonfokus fest.
    const sichtbar = (): void => {
      if (!document.hidden) this.wecke();
      else if (this.ktx?.state === 'running') void this.ktx.suspend().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', sichtbar);
    this.abmelden.push(() => document.removeEventListener('visibilitychange', sichtbar));
  }
}

/** Wie in klang.ts, dort nicht ausgeführt: Wir mischen uns unter, wir verdrängen nichts. */
function meldeTonsitzungAn(): void {
  try {
    const sitzung = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (sitzung) sitzung.type = 'ambient';
  } catch {
    /* Kennt der Browser nicht. */
  }
}
