/**
 * Klang der Fangjagd. Die Szene nimmt `verbindeJagdKlang` aus klang/anschluss.ts, das alles hier schon verdrahtet
 * und auch das Pult beschafft. Darunter liegt:
 *
 *     const klang = klangJagd(pult, { rolle: 'mensch' });
 *     klang.sicht(s);                              // jede neue Sicht, VOR ihren Ereignissen
 *     klang.ereignis(e);                           // e aus der Sicht des Servers; Ort in Hausmetern, falls es keinen nennt
 *     klang.lage({ naehe, gefangen, endspurt, ohr }); // jedes Bild erlaubt
 *     klang.entsorgen();                           // danach für die nächste Runde neu bauen
 *
 * Was andauert, hat kein Ereignis. Dafür nimmt `ereignis` auch den Namen eines Klangs, und die Szene ruft ihn
 * jedes Bild, solange der Zustand gilt; die Klänge reihen sich von selbst aneinander:
 * `nesteln` (Zustand knackt), `zappeln` (je Tippen), `kessel_pfeift` (solange der Kessel kaputt ist).
 * Das Tanzlied des Churros ist dafür zu lang und muss zum Bild passen: `tanz(lage)`, ebenfalls jedes Mal gerufen.
 * Die Schritte des Alien meldet die Szene mit `schritt`, denn wann ein Fuß aufsetzt, weiß nur sie. Alles andere, was am
 * Bild hängt und nicht am Server (Schritte und Griffe der Menschen, die Sabotagefilme), kommt über `klinge`.
 *
 * Das Pult bringt der Aufrufer mit, samt Regler, Kontext und Wecken nach der ersten Berührung. Es bleibt nach
 * `entsorgen()` heil. Kein Aufruf wirft.
 *
 * Der Anlauf der Hand hat Vorfahrt, denn wer ihn überhört, wird gefangen: Er verdrängt jeden anderen Klang, läuft
 * an der Absenkung vorbei, und solange er steigt, treten Musik, Geräusche und die Stimme des Aliens zurück.
 *
 * Solange das Alien etwas repariert, ist sein Gerät für das Haus TAUB: Zu hören ist nur, was im Rezept
 * `imHaus` trägt, dazu das Bett seines Minispiels. Der Server schickt ihm so lange ohnehin nichts; hier steht es noch
 * einmal, weil auch ein schon klingendes Nesteln und die Dauerklänge der Szene verstummen müssen.
 */
import type { PflichtSicht, Punkt3, StreichSicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { holeEinstellungen } from '../../klang';
import { STIMME_DB } from '../klang/aussteuerung';
import type { Lauf, Pult, Spur } from '../klang/pult';
import { dbFaktor, laenge, versetzt, zufallAus, type Zufall } from '../klang/schicht';
import { stimmeRezept } from '../klang/stimme';
import { ECHT_DB, KLANG_DB } from './klang/aussteuerung';
import { echtesRezept, greifer, type Nimm } from './klang/echt';
import { landestaerke } from './klang/bildklang';
import { Inkursionsklang, type Inkursionsbaender, type Inkursionsmelder } from './klang/inkursionsklang';
import { bettZu, JagdMusik, Stufenwahl, type Musikstufe, type Wechsel } from './klang/musik';
import { KLAENGE, type Klangname } from './klang/rezepte';
import { AUSGLEICH_DB, baueWeg, hatRichtung, ladeOhrmuschel, lageZu, naeheFaktor, OHR_MITTE, reichFaktor, type Ohr, type Ort, type Richtungsweg } from './klang/richtung';
import { Tanzklang, type Tanzlage } from './klang/tanzklang';
import { ebenSabotiert, GEISTERT, klaengeZu, KLEIN, STIMME_ZU, VON_MENSCHEN, type JagdEreignis, type Rolle, type SpielArt } from './klang/zuordnung';

export type { Klangname } from './klang/rezepte';
export type { Ohr, Ort } from './klang/richtung';
export type { JagdEreignis } from './klang/zuordnung';

export interface JagdLage {
  /** Wie nah die Hand der eigenen Figur ist: 0 weit weg, 1 direkt über ihr. */
  naehe: number;
  /** So viele hat das Alien gefangen und in den Schuhkarton gesteckt. */
  gefangen: number;
  endspurt: boolean;
  /** Man selbst schwimmt im Aquarium: Haus und Musik klingen nur noch dumpf. */
  unterWasser?: boolean;
  /** Wo man hinhört: die Kamera, die eigene Figur oder die Hand. Ohne Angabe bleibt das letzte, anfangs die Mitte des Hauses. */
  ohr?: Ohr;
}

/** Was der Klang aus der Sicht braucht. Eine ganze Sicht passt darauf. */
export interface JagdKlangSicht {
  /** Beim Menschen erst, wenn alle Aliens weg sind (`pflichtFuer`). */
  alien: { pflicht: Pick<PflichtSicht, 'stufe' | 'spiel'> | null };
  /** Was die Sabotagen gerade machen; ohne die beiden ist keine im Gang. */
  zeit?: number;
  streiche?: readonly Pick<StreichSicht, 'nr' | 'stufe' | 'seit'>[];
}

export interface JagdKlang {
  sicht(s: JagdKlangSicht): void;
  /** `ort` zählt nur, wenn das Ereignis selbst keinen nennt. */
  ereignis(e: JagdEreignis | Klangname, ort?: Ort): void;
  /** Ein Fuß des Alien setzt auf, `staerke` 0 bis 1; darüber landet es nach einem Satz mit beiden. Menschen hören, wo; das Alien selbst hört seine Füße nur dumpf. */
  schritt(ort: Ort, staerke: number): void;
  /** Was die Szene im Bild sieht und kein Ereignis meldet. */
  readonly klinge: Klangmelder;
  lage(l: JagdLage): void;
  /** Jemand tanzt, jeden Augenblick gerufen. `aus`: Er hat aufgehört, dann kommt der Schluss. `null`: Hier ist keiner zu hören. */
  tanz(l: Tanzlage | 'aus' | null): void;
  /** Die Inkursion am kleinen Planeten, jedes Bild gerufen: wie weit sie ist (0 bis 1, `null`: vorbei) und ob die Zeit vorwärts (1) oder rückwärts (-1) läuft oder steht (0). */
  readonly inkursion: Inkursionsmelder;
  entsorgen(): void;
}

/**
 * Die Szene meldet einen Klang in dem Bild, in dem man ihn sieht. `ort` in Hausmetern; `staerke` 0 bis 1, für Wucht auch etwas darüber.
 * `hoehe`: so viel höher als sonst, für Tasten und für Großes, das tiefer klingt als Kleines.
 * Darf jedes Bild gerufen werden: Wie dicht derselbe Klang aufeinander folgen darf, steht im Rezept (`pause`).
 */
export type Klangmelder = (name: Klangname, ort: Punkt3, staerke?: number, hoehe?: number) => void;

export interface JagdKlangWahl {
  /** Entscheidet, ob das Ende als Sieg klingt, wie das Alien spricht und was man hört, während es weg ist. Vorgabe: mensch. */
  rolle?: Rolle;
  /** Die Tonspur mit den Aufnahmen, sobald sie da ist (klang/spur.ts). Ohne sie klingt alles gerechnet. */
  spur?: () => Spur | null;
  /** Das Tanzlied, sobald es gerechnet ist (klang/tanzklang.ts). Ohne es tanzt man still. */
  lied?: () => Spur | null;
  /** Die Töne der Inkursion, sobald sie gerechnet sind (klang/inkursionsklang.ts). */
  baender?: () => Inkursionsbaender | null;
  /** Startwert der Klangstreuung, für Probe und Test. */
  zufall?: number;
}

/** So weit wird die Musik vorausgeplant (s) und so oft nachgesehen (ms). Muss einen Ruckler im Bild überstehen. */
const VORAUS = 0.2;
const TAKT_MS = 50;
/** So weit treten Geräusche und Musik beim Anlauf zurück (10 und 12 dB). */
const ZURUECK = 0.32;
const MUSIK_ZURUECK = 0.25;
/** Und so weit die Musik für einen geholten Schlüssel (8 dB). */
const MUSIK_PLATZ = 0.4;
/** Vom Spiel bleibt beim Tanzen nur eine Ahnung (26 dB): Zwei Stücke in zwei Tempi vertragen sich nicht. Aus der Ferne entsprechend mehr. */
const MUSIK_TANZ = 0.05;
/** So schnell (s) macht sie dem Tanz Platz, und so kommt sie wieder. */
const TANZ_IN = 0.12, TANZ_AUS = 0.7;
/** Am anderen Ende des Hauses halb so laut. Der Anlauf verliert kaum etwas: Auch die ferne Hand ist eine Nachricht. */
const VERLUST = 0.5;
const VERLUST_ANLAUF = 0.15;
/** So schnell (s) verstummt für das Alien das Haus, wenn es geht. */
const TAUB_IN = 0.3;

/** Unter Wasser kommt von den Geräuschen und von der Musik nur an, was tiefer ist als das (Hz). Der Anlauf der Hand bleibt, wie er ist: Wer ihn überhört, wird gefangen. */
const DUMPF_HZ = [620, 480] as const, OFFEN_HZ = 20000;
/** So schnell (s) geht das Wasser über den Ohren zu und wieder auf. */
const TAUCHT_EIN = 0.07, TAUCHT_AUF = 0.16;

/** Mehr Wucht als das gibt kein Aufrufer einem Klang: Darüber griffe der Begrenzer. */
const HOECHSTENS = 1.5;

const klemme = (w: number): number => (Number.isFinite(w) ? Math.min(1, Math.max(0, w)) : 0);

export function klangJagd(pult: Pult, wahl: JagdKlangWahl = {}): JagdKlang {
  return new Jagdklang(pult, wahl);
}

/** Ausgeführt nur für Probe und Test; das Spiel nimmt `klangJagd`. */
export class Jagdklang implements JagdKlang {
  /** Alles außer dem Anlauf. */
  readonly rest: GainNode;
  /** Dahinter: was das Wasser davon durchlässt. Einer für die Geräusche, einer für die Musik. */
  private readonly wasser: readonly [BiquadFilterNode, BiquadFilterNode];
  private nass = false;
  /** Nur der Anlauf. */
  readonly vorn: GainNode;
  /** Was unter Wasser geschieht, geht an der Dämpfung vorbei. */
  readonly klar: GainNode;
  /** Die Musik vor dem Zurücktreten. */
  readonly musikweg: GainNode;
  /** Dahinter: wie viel von der Musik neben dem Tanzlied übrig bleibt. */
  readonly tanzplatz: GainNode;
  private readonly musik: JagdMusik;
  private readonly tanzlied: Tanzklang;
  private readonly welten: Inkursionsklang;
  /** Die Inkursion läuft an allem vorbei, was sich für sie zurückhält; nur für den Anlauf der Hand wird auch sie leiser. */
  private readonly weltweg: GainNode;
  /** Wie laut das Tanzlied beim letzten Blick hier war. */
  private getanzt = 0;
  private readonly rolle: Rolle;
  private readonly zufall: Zufall;
  private readonly spur: () => Spur | null;
  private readonly nimm: Nimm;
  private readonly wahl = new Stufenwahl();
  /** Ein Kontext zum Aufnehmen hat keine laufende Uhr; dort treibt `lage()` oder `takt()` die Musik. */
  private readonly aufnahme: boolean;
  private uhr: ReturnType<typeof setInterval> | null = null;
  private ohr: Ohr = OHR_MITTE;
  private wege: { weg: Richtungsweg; lauf: Lauf }[] = [];
  private zuletzt = new Map<Klangname, number>();
  private pflicht: JagdKlangSicht['alien']['pflicht'] = null;
  private sabotiert: SpielArt | null = null;
  /** Laufende Klänge aus dem Haus, also alle ohne `imHaus`. */
  private arena = new Set<Lauf>();
  private anlaufBis = -Infinity;
  private vorbei = false;
  private zu = false;

  constructor(private readonly pult: Pult, wahl: JagdKlangWahl) {
    const k = pult.ktx;
    this.rolle = wahl.rolle ?? 'mensch';
    this.zufall = zufallAus(wahl.zufall ?? Math.floor(Math.random() * 2 ** 31));
    this.spur = wahl.spur ?? ((): null => null);
    this.nimm = greifer(this.zufall);
    this.aufnahme = 'startRendering' in k;
    this.rest = k.createGain();
    this.klar = k.createGain();
    this.klar.connect(pult.toene);
    this.vorn = k.createGain();
    this.musikweg = k.createGain();
    this.wasser = [k.createBiquadFilter(), k.createBiquadFilter()];
    for (const f of this.wasser) { f.type = 'lowpass'; f.Q.value = 0.7; f.frequency.value = OFFEN_HZ; }
    this.rest.connect(this.wasser[0]);
    this.wasser[0].connect(pult.toene);
    this.vorn.connect(pult.toene);
    this.tanzplatz = k.createGain();
    this.musikweg.connect(this.tanzplatz);
    this.tanzplatz.connect(this.wasser[1]);
    this.wasser[1].connect(pult.musik);
    this.tanzlied = new Tanzklang(pult, this.rest, wahl.lied ?? ((): null => null));
    this.weltweg = k.createGain();
    this.weltweg.connect(pult.toene);
    this.welten = new Inkursionsklang(k, this.weltweg, wahl.baender ?? ((): null => null), (...p) => this.trittBeiseite(...p));
    this.musik = new JagdMusik(pult, this.musikweg);
    ladeOhrmuschel(k);
    if (!this.aufnahme) this.uhr = setInterval(() => this.takt(), TAKT_MS);
  }

  sicht(s: JagdKlangSicht): void {
    if (this.zu) return;
    const vorher = this.taub;
    this.pflicht = s.alien.pflicht;
    this.sabotiert = ebenSabotiert(s);
    if (!this.taub || vorher) return;
    this.tanz(null);
    const { arena } = this;
    this.pult.beende((l) => arena.has(l) || l.gruppe === 'stimme', this.pult.ktx.currentTime, TAUB_IN);
    arena.clear();
  }

  ereignis(e: JagdEreignis | Klangname, ort?: Ort): void {
    if (this.zu) return;
    if (typeof e === 'string') {
      if (Object.hasOwn(KLAENGE, e)) this.spiele(e, ort);
      return;
    }
    // Auch bei stummen Tönen: Die Musik hat ihren eigenen Regler und soll trotzdem enden.
    if (e.art === 'ende') { this.vorbei = true; this.musik.halt(); }
    const wo = 'x' in e ? { x: e.x, y: 'y' in e ? e.y : 0, z: e.z } : ort;
    for (const name of klaengeZu(e, { rolle: this.rolle, sabotiert: this.sabotiert })) this.spiele(name, wo, e.art === 'griffAnlauf' ? e.dauer : undefined, e.art === 'landung' ? landestaerke(e.hoehe) : 1);
    const laut = STIMME_ZU[e.art];
    if (laut) this.sprich(laut);
  }

  schritt(ort: Ort, staerke: number): void {
    if (this.zu) return;
    const name = staerke >= GEISTERT ? 'alien_geist' : this.rolle === 'alien' ? 'alien_schritt_selbst' : 'alien_schritt';
    this.spiele(name, ort, undefined, klemme(staerke));
  }

  readonly klinge: Klangmelder = (name, ort, staerke = 1, hoehe = 1) => {
    if (this.zu || !Object.hasOwn(KLAENGE, name) || !Number.isFinite(staerke) || !(hoehe > 0 && hoehe < Infinity)) return;
    this.spiele(name, ort, undefined, Math.min(HOECHSTENS, Math.max(0, staerke)), hoehe);
  };

  lage(l: JagdLage): void {
    if (this.zu) return;
    if (l.ohr && [l.ohr.x, l.ohr.y, l.ohr.z, l.ohr.blick.x, l.ohr.blick.z].every(Number.isFinite)) this.ohr = l.ohr;
    this.tauche(l.unterWasser === true);
    if (this.vorbei) return;
    this.musik.wuensche(this.stufe(this.wahl.waehle(klemme(l.naehe), l.gefangen > 0, l.endspurt, this.pult.ktx.currentTime)));
    if (this.aufnahme) this.takt();
  }

  /** Nur beim Wechsel, sonst sammelte der Filter zwanzigmal je Sekunde neue Anweisungen. */
  private tauche(an: boolean): void {
    if (an === this.nass) return;
    this.nass = an;
    const t = this.pult.ktx.currentTime;
    this.wasser.forEach((f, i) => f.frequency.setTargetAtTime(an ? DUMPF_HZ[i]! : OFFEN_HZ, t, an ? TAUCHT_EIN : TAUCHT_AUF));
  }

  tanz(l: Tanzlage | 'aus' | null): void {
    if (this.zu || this.schlaeft()) return;
    const hoert = !this.taub && holeEinstellungen().sounds > 0;
    let anteil = 0;
    if (hoert && l !== null && l !== 'aus') anteil = this.tanzlied.spiele(l, this.ohr); else this.tanzlied.still(TAUB_IN);
    // Nur, wenn sich etwas ändert: Der Weg der Musik soll nicht zwanzigmal je Sekunde neue Anweisungen sammeln.
    if (Math.abs(anteil - this.getanzt) < 0.02 && (anteil > 0) === (this.getanzt > 0)) return;
    this.tanzplatz.gain.setTargetAtTime(1 - (1 - MUSIK_TANZ) * anteil, this.pult.ktx.currentTime, anteil > this.getanzt ? TANZ_IN : TANZ_AUS);
    this.getanzt = anteil;
  }

  // Auch für das Alien, während es repariert: Genau daran dreht es dann ja.
  readonly inkursion: Inkursionsmelder = (u, richtung, ort, unten) => {
    if (this.zu || this.schlaeft()) return;
    this.welten.stelle(holeEinstellungen().sounds > 0 ? u : null, richtung, ort, this.ohr, unten);
  };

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
      this.tanzlied.entsorgen();
      this.welten.entsorgen();
      for (const g of [this.rest, this.klar, this.vorn, this.musikweg, this.tanzplatz, this.weltweg, ...this.wasser]) g.disconnect();
    };
    if (this.aufnahme) trenne(); else setTimeout(trenne, 200);
  }

  /** Ein Schritt des Zeitgebers. Im Spiel läuft er von selbst. */
  takt(): void {
    if (this.zu) return;
    const t = this.pult.ktx.currentTime;
    this.raeume(t);
    if (this.schlaeft()) return;
    this.welten.wache();
    this.musik.planeBis(t + VORAUS, holeEinstellungen().musik > 0);
  }

  /** Für Probe und Test. */
  stand(): { stufe: Musikstufe | null; wechsel: readonly Wechsel[]; wege: number } {
    return { stufe: this.musik.laeuft, wechsel: this.musik.wechsel, wege: this.wege.length };
  }

  /** Das Alien repariert und hört nichts aus dem Haus. */
  private get taub(): boolean { return this.rolle === 'alien' && this.pflicht !== null; }

  /** `sonst` ist die Musik, die ohne das Weggehen liefe. */
  private stufe(sonst: Musikstufe): Musikstufe {
    const p = this.pflicht;
    if (!p) return sonst;
    if (this.rolle === 'mensch') return p.stufe === 'kommt' ? sonst : 'frei';
    if (p.stufe !== 'kommt') return bettZu(p.spiel);
    // Auf dem Rückweg weiß das Alien noch nichts, also darf auch die Musik keine Jagd ankündigen. Die Uhr kennt es.
    return sonst === 'endspurt' ? sonst : 'ruhig';
  }

  private spiele(name: Klangname, ort?: Ort, dauer?: number, staerke = 1, hoehe = 1): void {
    if (this.schlaeft() || holeEinstellungen().sounds === 0) return;
    const klang = KLAENGE[name];
    if (this.taub && !klang.imHaus) return;
    const k = this.pult.ktx;
    const t = k.currentTime;
    if (t - (this.zuletzt.get(name) ?? -Infinity) < klang.pause) return;
    const anlauf = name === 'griff_anlauf';
    // Beide Fassungen sind gleich laut und sitzen auf demselben Bild; welche klingt, hängt nur daran, ob die Tonspur schon da ist.
    const spur = this.spur(), echt = spur && echtesRezept(name);
    const um = hoehe * (this.rolle === 'alien' && VON_MENSCHEN.has(name) ? KLEIN : 1);
    const rezept = versetzt(echt ? echt(this.zufall, this.nimm) : klang.baue(this.zufall, Number.isFinite(dauer) ? dauer : undefined), um);

    let laut = staerke * dbFaktor((echt ? ECHT_DB : KLANG_DB)[name] ?? 0);
    if (laut === 0) return;
    const bus = anlauf ? this.vorn : klang.klar ? this.klar : this.rest;
    let weg: Richtungsweg | null = null;
    if (ort && !klang.mitte) {
      const l = lageZu(ort, this.ohr, klang.hoehe);
      if (hatRichtung(l)) {
        if (klang.reicht !== undefined) laut *= reichFaktor(l, klang.reicht);
        // Vor dem Merken der Uhrzeit: Ein Klick am anderen Ende des Hauses darf den eigenen nicht verschlucken.
        if (laut === 0) return;
        laut *= dbFaktor(AUSGLEICH_DB) * naeheFaktor(l, anlauf ? VERLUST_ANLAUF : VERLUST);
        weg = baueWeg(k, l, bus);
      }
    }
    const lauf = this.pult.spiele(rezept, { gruppe: 'ereignis', ziel: weg?.eingang ?? bus, um: t, laut, wichtig: klang.wichtig, spur });
    if (!lauf) { weg?.trenne(); return; }
    if (weg) this.wege.push({ weg, lauf });
    if (!klang.imHaus) this.arena.add(lauf);
    this.zuletzt.set(name, t);
    if (anlauf) this.trittZurueck(t, laenge(rezept)); else if (klang.platz && t >= this.anlaufBis) this.machePlatz(t, laenge(rezept));
  }

  /** Macht dem Anlauf Platz: Alles andere sinkt in 20 ms ab und kommt mit dem Zupacken zurück. */
  private trittZurueck(t: number, dauer: number): void {
    this.anlaufBis = t + dauer;
    for (const [bus, tiefe] of [[this.rest, ZURUECK], [this.klar, ZURUECK], [this.musikweg, MUSIK_ZURUECK], [this.weltweg, ZURUECK]] as const) {
      const g = bus.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(tiefe, t, 0.007);
      // Der Griff selbst soll wieder voll klingen, die Musik darf sich Zeit lassen.
      g.setTargetAtTime(1, t + dauer - 0.02, bus === this.musikweg ? 0.15 : 0.01);
    }
    this.pult.beende((l) => l.gruppe === 'stimme', t, 0.04);
  }

  /** Für die beiden größten Schläge der Inkursion. Der Anlauf der Hand hat Vorfahrt: Solange er steigt, bleibt es bei seiner Absenkung. */
  private trittBeiseite(dauer: number, musik: number, rest: number): void {
    const t = this.pult.ktx.currentTime;
    if (t < this.anlaufBis) return;
    for (const [bus, tiefe] of [[this.musikweg, musik], [this.rest, rest]] as const) { bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(tiefe, t, 0.03); bus.gain.setTargetAtTime(1, t + dauer, 0.5); }
  }

  /** Nur die Musik, und nicht so tief: Der Schlüssel ist geholt, das soll man im größten Trubel hören. */
  private machePlatz(t: number, dauer: number): void {
    const g = this.musikweg.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(MUSIK_PLATZ, t, 0.05);
    g.setTargetAtTime(1, t + dauer * 0.8, 0.2);
  }

  private sprich(stimmung: Parameters<typeof stimmeRezept>[0]): void {
    const t = this.pult.ktx.currentTime;
    if (this.taub || this.schlaeft() || holeEinstellungen().sounds === 0 || t < this.anlaufBis) return;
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
    for (const l of this.arena) if (l.bis <= t) this.arena.delete(l);
    // Die Ohrmuschel klingt ein paar Millisekunden nach.
    this.wege = this.wege.filter((w) => { if (w.lauf.bis + 0.1 > t) return true; w.weg.trenne(); return false; });
  }
}
