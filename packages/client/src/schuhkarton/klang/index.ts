/**
 * SchuhkartonKlang: alles, was man in Schuhkarton hört, gerechnet statt geladen.
 *
 *     const klang = new SchuhkartonKlang({ sicht: 'mensch' });
 *     knopf.onclick = () => klang.start();          // erst nach einer Berührung
 *     klang.phase('nacht');
 *     klang.ereignis('ziehen_holz', { x: 7.5 });
 *     klang.stimme('neugierig');
 *     klang.blickNah(0.8);                          // jedes Bild erlaubt
 *     klang.entsorgen();
 *
 * Kein Aufruf wirft, und vor `start()` bleibt alles still. Aufteilung: schicht.ts (Datenform), pult.ts
 * (Mischung, 16 Stimmen, Begrenzer), ereignisse.ts, stimme.ts, musik.ts, aussteuerung.ts (gemessene
 * Pegel), messen.ts (nur für Probe und Test).
 *
 * Es gelten die Regeln der Plattform (klang.ts, docs/KLANG.md): Töne, Stimme und Herzklopfen folgen dem
 * Regler „Töne“, die Musik dem Regler „Musik“, beide quadratisch und sofort. Stehen beide auf 0, entsteht
 * gar kein AudioContext. Die Hintergrundmusik der Plattform schweigt, solange dieses Spiel klingt.
 * `navigator.audioSession` bleibt auf `ambient`, sonst hielte iOS die Musik anderer Apps an.
 */
import { abonniere, holeEinstellungen, musikAn } from '../../klang';
import { EREIGNIS_DB, HERZ_DB, STIMME_DB } from './aussteuerung';
import { KLAENGE, type Ereignisname } from './ereignisse';
import { Spielwerk, type Stueckname } from './musik';
import { Pult, type Sicht } from './pult';
import { dbFaktor, perk, zufallAus, type Rezept, type Zufall } from './schicht';
import { stimmeRezept, stimmungAus } from './stimme';

export { EREIGNISSE, type Ereignisname } from './ereignisse';
export { STIMMUNGEN, type Stimmung } from './stimme';
export type { Pult, Sicht } from './pult';

export type Phase = Stueckname;

export interface KlangOptionen {
  /** Aus wessen Augen gespielt wird. Bestimmt, wie nah das Alien klingt. Vorgabe: mensch. */
  sicht?: Sicht;
  /** Nur für Probe und Test: fertiger Kontext (etwa OfflineAudioContext). Dann läuft kein Zeitgeber. */
  kontext?: BaseAudioContext;
  /** Startwert für die Klangstreuung. */
  zufall?: number;
}

export interface EreignisLage {
  /** Ort in Hausmetern (Haus 0 bis 18, Tisch -11 bis 29). Ohne Angabe: Mitte. */
  x?: number;
  /**
   * 0 bis 1, Anteil an der eigenen Lautheit des Klangs. NICHT die Lärmstärke aus dem Regelkern: Wie laut
   * ein Wecker gegen einen Schritt ist, steckt schon im Klang. Gedacht für „derselbe Ball, sanfter“.
   */
  laut?: number;
}

/** So weit wird vorausgeplant (s) und so oft nachgesehen (ms). Muss einen Ruckler im Bild überstehen. */
const VORAUS = 0.2;
const TAKT_MS = 50;
/** Hausmitte: Dort steht das Ohr, solange niemand etwas anderes sagt. */
const MITTE = 9;
/** Ab hier beginnt das Herz zu klopfen. */
const HERZ_AB = 0.12;

/** Regler auf Verstärkung, quadratisch wie in klang.ts: Das Ohr hört Lautstärke etwa logarithmisch. */
const quadrat = (anteil: number): number => anteil * anteil;
const klemme = (w: number, von: number, bis: number): number => (Number.isFinite(w) ? Math.min(bis, Math.max(von, w)) : von);

export class SchuhkartonKlang {
  private readonly sicht: Sicht;
  private readonly fremd: BaseAudioContext | null;
  private readonly zufall: Zufall;
  private ktx: BaseAudioContext | null = null;
  private pult: Pult | null = null;
  private werk: Spielwerk | null = null;
  private uhr: ReturnType<typeof setInterval> | null = null;
  private abmelden: (() => void)[] = [];
  private gestartet = false;
  private istStumm = false;
  private haupt = 1;
  private gewuenscht: Phase | null = null;
  private ohr = MITTE;
  private nahZiel = 0;
  private nah = 0;
  private herzUm = 0;
  private taktUm = 0;
  private zuletzt = new Map<string, number>();
  private anPult: { baue: (pult: Pult) => () => void; ab: (() => void) | null }[] = [];

  constructor(optionen: KlangOptionen = {}) {
    this.sicht = optionen.sicht ?? 'mensch';
    this.fremd = optionen.kontext ?? null;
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

  stumm(an: boolean): void {
    this.istStumm = an;
    this.regle();
  }

  /** Eigener Regler des Spiels, 0 bis 1; wirkt zusätzlich zu den Reglern der Plattform. */
  laut(anteil: number): void {
    this.haupt = klemme(anteil, 0, 1);
    this.regle();
  }

  /** Wo das Ohr ist: bei Menschen die eigene Figur. Bestimmt links, rechts und Entfernung. */
  ort(x: number): void {
    this.ohr = Number.isFinite(x) ? x : MITTE;
  }

  ereignis(name: Ereignisname, lage: EreignisLage = {}): void {
    const k = KLAENGE[name];
    const pult = this.bereit();
    if (!k || !pult || holeEinstellungen().sounds === 0) return;
    const t = pult.ktx.currentTime;
    // Dauermeldungen (Ziehen, Graben) kommen jeden Takt; sie sollen aneinanderreihen, nicht stapeln.
    if (t - (this.zuletzt.get(name) ?? -Infinity) < k.pause) return;

    const wo = k.familie === 'signal' || lage.x === undefined || !Number.isFinite(lage.x) ? null : lage.x - this.ohr;
    const breite = this.sicht === 'alien' ? 11 : 7;
    const seite = wo === null ? 0 : klemme(wo / breite, -1, 1) * 0.75;
    // Entferntes wird höchstens halb so laut. Mehr nicht: Lärm verrät auch drei Zimmer weiter.
    const naehe = wo === null || this.sicht === 'alien' ? 1 : 1 / (1 + Math.min(1, Math.abs(wo) / 14));
    const laut = klemme(lage.laut ?? 1, 0, 1) * naehe * dbFaktor(EREIGNIS_DB[name] ?? 0);
    if (!pult.spiele(k.baue(this.zufall), { gruppe: 'ereignis', ziel: pult.toene, um: t, laut, wichtig: k.wichtig, seite })) return;
    this.zuletzt.set(name, t);
    if (name === 'sieg_mensch' || name === 'sieg_alien') pult.ducken(2.6);
  }

  /**
   * Ein Laut des Aliens. Nimmt die Namen aus Regelkern und Kopfmodell (auch „suchend“, „schlafend“,
   * „müde“); Unbekanntes bleibt still. Es spricht immer nur ein Laut zugleich.
   */
  stimme(stimmung: string): void {
    const s = stimmungAus(stimmung);
    const pult = this.bereit();
    if (!s || !pult || holeEinstellungen().sounds === 0) return;
    const t = pult.ktx.currentTime;
    pult.beende((l) => l.gruppe === 'stimme', t, 0.05);
    pult.spiele(stimmeRezept(s, this.zufall), {
      gruppe: 'stimme', ziel: pult.stimme, um: t + 0.05, laut: dbFaktor(STIMME_DB[this.sicht][s] ?? 0), wichtig: 4,
    });
  }

  /** Musik zur Phase. Gleiches noch einmal melden ist harmlos; der Wechsel kommt im Takt. */
  phase(name: Phase): void {
    this.gewuenscht = name;
    this.werk?.wuensche(name);
  }

  /** Wie nah der Blick des Aliens ist: 0 weit weg, 1 trifft gleich. Das Herz schlägt lauter und schneller. */
  blickNah(anteil: number): void {
    this.nahZiel = klemme(anteil, 0, 1);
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

  /**
   * Ein Schritt des Zeitgebers: plant Musik und Herzschlag voraus. Im Spiel läuft das von selbst; Probe
   * und Test rufen es beim Aufnehmen selbst.
   */
  takt(): void {
    const pult = this.bereit();
    if (!pult) return;
    const t = pult.ktx.currentTime;
    this.werk!.planeBis(t + VORAUS, !this.istStumm && this.haupt > 0 && holeEinstellungen().musik > 0);
    this.klopfe(pult, t);
  }

  /** Zählwerk für Probe und Test. */
  stand(): { stimmen: number; verworfen: number; verworfeneNoten: number; verdraengt: number; wechsel: Spielwerk['wechsel'] } {
    const p = this.pult;
    return {
      stimmen: p?.belegt() ?? 0, verworfen: p?.verworfen ?? 0, verworfeneNoten: p?.verworfeneNoten ?? 0, verdraengt: p?.verdraengt ?? 0,
      wechsel: this.werk?.wechsel ?? [],
    };
  }

  // -------------------------------------------------------------- Herz

  private klopfe(pult: Pult, t: number): void {
    const dt = Math.min(0.2, Math.max(0, t - this.taktUm));
    this.taktUm = t;
    // Schnell da, langsam weg: Der Schreck sitzt noch, wenn der Blick schon weiter ist.
    this.nah += (this.nahZiel - this.nah) * (1 - Math.exp(-dt / (this.nahZiel > this.nah ? 0.2 : 0.9)));
    if (this.nah < HERZ_AB || this.istStumm || holeEinstellungen().sounds === 0) {
      this.herzUm = 0;
      return;
    }
    if (this.herzUm < t) this.herzUm = t + 0.02;
    // Nur einen Schlag im Voraus: Tempo und Stärke sollen dem Blick folgen.
    if (this.herzUm > t + 0.1) return;
    const kraft = (this.nah - HERZ_AB) / (1 - HERZ_AB);
    pult.spiele(herzRezept(kraft), {
      gruppe: 'herz', ziel: pult.toene, um: this.herzUm, laut: dbFaktor(HERZ_DB) * (0.12 + 0.88 * kraft ** 1.4), wichtig: 3,
    });
    this.herzUm += 60 / (68 + 74 * kraft);
  }

  // -------------------------------------------------------------- Kontext

  private bereit(): Pult | null {
    if (!this.pult || this.istStumm || this.haupt === 0) return null;
    // Ein angehaltener Kontext friert seine Uhr ein. Was man jetzt plante, platzte beim Wecken alles auf einmal heraus.
    if (!this.fremd && this.ktx!.state !== 'running') return null;
    return this.pult;
  }

  private wecke(): void {
    if (!this.gestartet) return;
    const e = holeEinstellungen();
    if (this.ktx && this.ktx.state === 'closed') this.baueAb();
    if (!this.ktx) {
      if (!e.sounds && !e.musik) return;
      this.baueAuf();
    }
    const k = this.ktx;
    if (k && !this.fremd && k.state !== 'running' && !document.hidden) void (k as AudioContext).resume().catch(() => undefined);
  }

  private baueAuf(): void {
    let k = this.fremd;
    if (!k) {
      meldeTonsitzungAn();
      const Bau = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Bau) return;
      try {
        k = new Bau({ latencyHint: 'interactive' });
      } catch {
        // Kein Ton möglich, das Spiel läuft trotzdem.
        return;
      }
    }
    this.ktx = k;
    this.pult = new Pult(k, this.sicht, this.zufall);
    this.werk = new Spielwerk(this.pult);
    if (this.gewuenscht) this.werk.wuensche(this.gewuenscht);
    this.zuletzt.clear();
    this.taktUm = k.currentTime;
    const [toene, musik, haupt] = this.pegel();
    this.pult.regelnSofort(toene, musik, haupt);
    if (!this.fremd) this.uhr = setInterval(() => this.takt(), TAKT_MS);
    for (const a of this.anPult) a.ab = a.baue(this.pult);
  }

  private baueAb(): void {
    if (this.uhr !== null) clearInterval(this.uhr);
    this.uhr = null;
    for (const a of this.anPult) { a.ab?.(); a.ab = null; }
    const k = this.ktx;
    this.ktx = null;
    this.pult = null;
    this.werk = null;
    this.nah = 0;
    this.nahZiel = 0;
    this.herzUm = 0;
    // Browser erlauben nur wenige Kontexte zugleich, deshalb wirklich schließen.
    if (k && !this.fremd && k.state !== 'closed') void (k as AudioContext).close().catch(() => undefined);
  }

  private pegel(): [number, number, number] {
    const e = holeEinstellungen();
    return [quadrat(e.sounds / 100), quadrat(e.musik / 100), this.istStumm ? 0 : quadrat(this.haupt)];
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
    if (this.fremd || typeof window === 'undefined') return;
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
      else if (this.ktx?.state === 'running') void (this.ktx as AudioContext).suspend().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', sichtbar);
    this.abmelden.push(() => document.removeEventListener('visibilitychange', sichtbar));
  }
}

/**
 * Ein Herzschlag, zwei Schläge nacheinander. Sägezahn statt Sinus: Unter 350 Hz gibt ein Handy kaum etwas
 * wieder, der Schlag muss dort an seinen Obertönen zu erkennen sein. Der Tiefpass hält ihn trotzdem dumpf.
 */
export function herzRezept(kraft: number): Rezept {
  const h = 1 + kraft * 0.15;
  const dumpf = { art: 'lowpass' as const, q: 1.4, bahn: [[0, 1000], [0.15, 420]] as const };
  return [perk('sawtooth', 190 * h, 62 * h, 0.15, 1, 0, dumpf), perk('sawtooth', 165 * h, 55 * h, 0.17, 0.7, 0.2 - kraft * 0.04, dumpf)];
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
