/**
 * Klang der Fangjagd. Die Szene ruft drei Dinge auf:
 *
 *     const klang = klangJagd(pult, { rolle: 'mensch' });
 *     klang.ereignis(e, { x, y, z });              // e aus der Sicht des Servers, Ort in Arenametern
 *     klang.lage({ naehe, imGlas, endspurt, ohr }); // jedes Bild erlaubt
 *     klang.entsorgen();                           // danach für die nächste Runde neu bauen
 *
 * Was andauert, hat kein Ereignis. Dafür nimmt `ereignis` auch den Namen eines Klangs, und die Szene ruft ihn
 * jedes Bild, solange der Zustand gilt; die Klänge reihen sich von selbst aneinander:
 * `zug_rattert` (Zug fährt), `haemmern` (Zustand baut), `aufschrauben` (befreit), `leiter` und `seil` (klettert),
 * `wackeln` (Alien reißt ab), `zappeln` (je Tippen).
 *
 * Das Pult bringt der Aufrufer mit, samt Regler, Kontext und Wecken nach der ersten Berührung. Es bleibt nach
 * `entsorgen()` heil. Kein Aufruf wirft.
 *
 * Der Anlauf der Hand hat Vorfahrt, denn wer ihn überhört, wird gefangen: Er verdrängt jeden anderen Klang, läuft
 * an der Absenkung vorbei, und solange er steigt, treten Musik, Geräusche und die Stimme des Aliens zurück.
 */
import { holeEinstellungen } from '../../klang';
import { STIMME_DB } from '../klang/aussteuerung';
import type { Lauf, Pult } from '../klang/pult';
import { dbFaktor, laenge, zufallAus, type Zufall } from '../klang/schicht';
import { stimmeRezept } from '../klang/stimme';
import { KLANG_DB } from './klang/aussteuerung';
import { JagdMusik, Stufenwahl, type Musikstufe, type Wechsel } from './klang/musik';
import { KLAENGE, type Klangname } from './klang/rezepte';
import { AUSGLEICH_DB, baueWeg, hatRichtung, ladeOhrmuschel, lageZu, naeheFaktor, OHR_MITTE, type Ohr, type Ort, type Richtungsweg } from './klang/richtung';
import { EREIGNISARTEN, klangZu, STIMME_ZU, type Ereignisart, type JagdEreignis, type Rolle } from './klang/zuordnung';

export type { Klangname } from './klang/rezepte';
export type { Ohr, Ort } from './klang/richtung';
export type { JagdEreignis } from './klang/zuordnung';

export interface JagdLage {
  /** Wie nah die Hand der eigenen Figur ist: 0 weit weg, 1 direkt über ihr. */
  naehe: number;
  /** Sitzt jemand im Glas? Eine Zahl zählt die Gefangenen. */
  imGlas: boolean | number;
  endspurt: boolean;
  /** Wo man hinhört: die Kamera oder die eigene Figur. Ohne Angabe bleibt das letzte, anfangs die Mitte der Arena. */
  ohr?: Ohr;
}

export interface JagdKlang {
  ereignis(e: JagdEreignis | Ereignisart | Klangname, ort?: Ort): void;
  lage(l: JagdLage): void;
  entsorgen(): void;
}

export interface JagdKlangWahl {
  /** Entscheidet nur, ob das Ende als Sieg oder Niederlage klingt und wie das Alien spricht. Vorgabe: mensch. */
  rolle?: Rolle;
  /** Startwert der Klangstreuung, für Probe und Test. */
  zufall?: number;
}

/** So weit wird die Musik vorausgeplant (s) und so oft nachgesehen (ms). Muss einen Ruckler im Bild überstehen. */
const VORAUS = 0.2;
const TAKT_MS = 50;
/** So weit treten Geräusche und Musik beim Anlauf zurück (10 und 12 dB). */
const ZURUECK = 0.32;
const MUSIK_ZURUECK = 0.25;
/** Am anderen Ende der Arena halb so laut. Der Anlauf verliert kaum etwas: Auch die ferne Hand ist eine Nachricht. */
const VERLUST = 0.5;
const VERLUST_ANLAUF = 0.15;

const klemme = (w: number): number => (Number.isFinite(w) ? Math.min(1, Math.max(0, w)) : 0);

export function klangJagd(pult: Pult, wahl: JagdKlangWahl = {}): JagdKlang {
  return new Jagdklang(pult, wahl);
}

/** Ausgeführt nur für Probe und Test; das Spiel nimmt `klangJagd`. */
export class Jagdklang implements JagdKlang {
  /** Alles außer dem Anlauf. */
  readonly rest: GainNode;
  /** Nur der Anlauf. */
  readonly vorn: GainNode;
  /** Die Musik vor dem Zurücktreten. */
  readonly musikweg: GainNode;
  private readonly musik: JagdMusik;
  private readonly rolle: Rolle;
  private readonly zufall: Zufall;
  private readonly wahl = new Stufenwahl();
  /** Ein Kontext zum Aufnehmen hat keine laufende Uhr; dort treibt `lage()` oder `takt()` die Musik. */
  private readonly aufnahme: boolean;
  private uhr: ReturnType<typeof setInterval> | null = null;
  private ohr: Ohr = OHR_MITTE;
  private wege: { weg: Richtungsweg; lauf: Lauf }[] = [];
  private zuletzt = new Map<Klangname, number>();
  private anlaufBis = -Infinity;
  private vorbei = false;
  private zu = false;

  constructor(private readonly pult: Pult, wahl: JagdKlangWahl) {
    const k = pult.ktx;
    this.rolle = wahl.rolle ?? 'mensch';
    this.zufall = zufallAus(wahl.zufall ?? Math.floor(Math.random() * 2 ** 31));
    this.aufnahme = 'startRendering' in k;
    this.rest = k.createGain();
    this.vorn = k.createGain();
    this.musikweg = k.createGain();
    this.rest.connect(pult.toene);
    this.vorn.connect(pult.toene);
    this.musikweg.connect(pult.musik);
    this.musik = new JagdMusik(pult, this.musikweg);
    ladeOhrmuschel(k);
    if (!this.aufnahme) this.uhr = setInterval(() => this.takt(), TAKT_MS);
  }

  ereignis(e: JagdEreignis | Ereignisart | Klangname, ort?: Ort): void {
    if (this.zu) return;
    if (typeof e === 'string' && Object.hasOwn(KLAENGE, e)) {
      this.spiele(e as Klangname, ort);
      return;
    }
    const v: JagdEreignis = typeof e === 'string' ? { art: e as Ereignisart } : e;
    // Ein neuerer Server darf Vorfälle melden, die dieses Gerät nicht kennt.
    if (!EREIGNISARTEN.includes(v.art)) return;
    // Auch bei stummen Tönen: Die Musik hat ihren eigenen Regler und soll trotzdem enden.
    if (v.art === 'ende') { this.vorbei = true; this.musik.halt(); }
    const name = klangZu(v, this.rolle);
    if (name) this.spiele(name, ort, v.dauer);
    const laut = STIMME_ZU[v.art];
    if (laut) this.sprich(laut);
  }

  lage(l: JagdLage): void {
    if (this.zu) return;
    if (l.ohr && [l.ohr.x, l.ohr.y, l.ohr.z, l.ohr.blick.x, l.ohr.blick.z].every(Number.isFinite)) this.ohr = l.ohr;
    if (this.vorbei) return;
    this.musik.wuensche(this.wahl.waehle(klemme(l.naehe), Number(l.imGlas) > 0, l.endspurt, this.pult.ktx.currentTime));
    if (this.aufnahme) this.takt();
  }

  entsorgen(): void {
    if (this.zu) return;
    this.zu = true;
    if (this.uhr !== null) clearInterval(this.uhr);
    this.uhr = null;
    const t = this.pult.ktx.currentTime;
    this.musik.halt(0.1);
    const eigene = new Set(this.wege.map((w) => w.lauf));
    this.pult.beende((l) => eigene.has(l) || l.gruppe === 'ereignis' || l.gruppe === 'stimme', t, 0.1);
    // Erst verklingen lassen, dann trennen: Ein gekappter Ton knackt.
    const trenne = (): void => {
      for (const w of this.wege) w.weg.trenne();
      this.wege = [];
      for (const g of [this.rest, this.vorn, this.musikweg]) g.disconnect();
    };
    if (this.aufnahme) trenne(); else setTimeout(trenne, 200);
  }

  /** Ein Schritt des Zeitgebers. Im Spiel läuft er von selbst. */
  takt(): void {
    if (this.zu) return;
    const t = this.pult.ktx.currentTime;
    this.raeume(t);
    if (this.schlaeft()) return;
    this.musik.planeBis(t + VORAUS, holeEinstellungen().musik > 0);
  }

  /** Für Probe und Test. */
  stand(): { stufe: Musikstufe | null; wechsel: readonly Wechsel[]; wege: number } {
    return { stufe: this.musik.laeuft, wechsel: this.musik.wechsel, wege: this.wege.length };
  }

  private spiele(name: Klangname, ort?: Ort, dauer?: number): void {
    if (this.schlaeft() || holeEinstellungen().sounds === 0) return;
    const klang = KLAENGE[name];
    const k = this.pult.ktx;
    const t = k.currentTime;
    if (t - (this.zuletzt.get(name) ?? -Infinity) < klang.pause) return;
    const anlauf = name === 'griff_anlauf';
    const rezept = klang.baue(this.zufall, Number.isFinite(dauer) ? dauer : undefined);

    let laut = dbFaktor(KLANG_DB[name] ?? 0);
    const bus = anlauf ? this.vorn : this.rest;
    let weg: Richtungsweg | null = null;
    if (ort && !klang.mitte) {
      const l = lageZu(ort, this.ohr, klang.hoehe);
      if (hatRichtung(l)) {
        laut *= dbFaktor(AUSGLEICH_DB) * naeheFaktor(l, anlauf ? VERLUST_ANLAUF : VERLUST);
        weg = baueWeg(k, l, bus);
      }
    }
    const lauf = this.pult.spiele(rezept, { gruppe: 'ereignis', ziel: weg?.eingang ?? bus, um: t, laut, wichtig: klang.wichtig });
    if (!lauf) { weg?.trenne(); return; }
    if (weg) this.wege.push({ weg, lauf });
    this.zuletzt.set(name, t);
    if (anlauf) this.trittZurueck(t, laenge(rezept));
  }

  /** Macht dem Anlauf Platz: Alles andere sinkt in 20 ms ab und kommt mit dem Zupacken zurück. */
  private trittZurueck(t: number, dauer: number): void {
    this.anlaufBis = t + dauer;
    for (const [bus, tiefe] of [[this.rest, ZURUECK], [this.musikweg, MUSIK_ZURUECK]] as const) {
      const g = bus.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(tiefe, t, 0.007);
      // Der Griff selbst soll wieder voll klingen, die Musik darf sich Zeit lassen.
      g.setTargetAtTime(1, t + dauer - 0.02, bus === this.rest ? 0.01 : 0.15);
    }
    this.pult.beende((l) => l.gruppe === 'stimme', t, 0.04);
  }

  private sprich(stimmung: Parameters<typeof stimmeRezept>[0]): void {
    const t = this.pult.ktx.currentTime;
    if (this.schlaeft() || holeEinstellungen().sounds === 0 || t < this.anlaufBis) return;
    this.pult.beende((l) => l.gruppe === 'stimme', t, 0.05);
    // Etwas später als das Geräusch, das sie auslöst: erst passiert es, dann merkt es das Alien.
    this.pult.spiele(stimmeRezept(stimmung, this.zufall), {
      gruppe: 'stimme', ziel: this.pult.stimme, um: t + 0.25, laut: dbFaktor(STIMME_DB[this.rolle][stimmung] ?? 0), wichtig: 3,
    });
  }

  /** Ein angehaltener Kontext friert seine Uhr ein. Was man jetzt plante, platzte beim Wecken auf einmal heraus. */
  private schlaeft(): boolean {
    return !this.aufnahme && this.pult.ktx.state !== 'running';
  }

  private raeume(t: number): void {
    // Die Ohrmuschel klingt ein paar Millisekunden nach.
    this.wege = this.wege.filter((w) => { if (w.lauf.bis + 0.1 > t) return true; w.weg.trenne(); return false; });
  }
}
