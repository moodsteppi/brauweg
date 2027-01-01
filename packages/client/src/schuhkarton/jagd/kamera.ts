/**
 * Die zwei Kameras der Fangjagd. Nur Rechnen: kein three.js, kein Browser, damit jede Regel hier geprüft werden kann.
 *
 * Mensch: schräg von hinten und frei drehbar, sie schwenkt beim Laufen sanft nach. Vor Möbeln und Wänden hält sie an und rückt dafür näher an die
 * Figur (kameraarm.ts), aber nicht bis in den Nacken: Was dann noch zwischen ihr und der Figur steht, nimmt `freiblick.ts` weg.
 * Kommt das Alien nahe, zieht es den Blick sacht zu sich hin; wer selbst dreht, hat Vorrang, und solange sein Finger liegt, ganz allein.
 * Wer im Schuhkarton auf einer der Sachen steht, dem zeigt sie von selbst die nächste, auf die er springen muss. Ebenso den Riesenbaum hinauf (baumblick.ts).
 * Nach Tropfstadt läuft sie durch die fehlende Fliese mit hinein und bleibt dort unter dem Becken, dicht hinter der Figur (stadtblick.ts).
 * Im Gang durch eine dicke Hecke fährt sie bis dicht hinter den Kopf, unter das Laub: So eng ist es dort. In Gras und Busch rückt sie nur ein wenig heran.
 * Im Wildgarten steht sie je nach Ort weiter weg, flacher oder steiler (wildkamera.ts); im hohlen Baum schaut sie hinunter wie im Kleiderschrank.
 * Alien: folgt der Hand; wie breit ihr Bild ist, hängt am Seitenverhältnis. Herausgezoomt zeigt sie alle vier Zimmer, Bad, Garage und Wildgarten.
 * Wackeln: Erschütterungen legen sich über beide.
 * Alle Höhen gelten im Bild (ebene.ts): In der Garage geht die Kamera mit hinunter. Was mit einem Stück Kern verglichen wird, geht dafür an Ort und Stelle zurück.
 */
import { dingFlaeche, FEST, GRUND, HOCHPLATTEN, imKarton, INNEN, KARTONSACHEN, KARTONWAENDE, klemme, liegtUeber, obersteFlaeche, RAUMSCHIFF, RUTSCHBAHN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { aufsGelaende, AUSSENWAND, GARAGE, GARAGENTIEFE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { gruenBei } from '@brauweg/schuhkarton-kern/jagd/gruen';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { DingStand, Durchgang, Flaeche, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { imBaum, WILDGARTEN, WILDHECKE } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import { ALIEN, FLITZER, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { bodenhoehe, insBild, tiefe } from './ebene';
import { engeBei, gangplatz, unterDecke, type Enge } from './gangkamera';
import { freierArm, GANGDECKE } from './kameraarm';
import { augenhoehe, hierHaelt, nimmtStadt, sacht, STADTKAMERA, zurOeffnung } from './stadtblick';
import { KARTONSCHNITT } from './modelle/karton';
import { wildblick, WILDRATE } from './wildkamera';

export interface Kameralage {
  ort: Punkt3;
  /** Blickrichtung wie bei den Figuren: 0 schaut nach +z, positiv nach +x. */
  gier: number;
  /** Bogenmaß, positiv schaut hinab. */
  neigung: number;
  /** Senkrechter Bildwinkel in Grad. */
  oeffnung: number;
  /** Zur Seite gelegt, wie im Papierflugzeug in der Kurve; positiv kippt sie nach links. */
  kippen?: number;
}

/** Auf ±π, damit ein Vergleich zweier Richtungen immer den kurzen Weg nimmt. */
export const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));
const naehere = (von: number, nach: number, rate: number, dt: number): number => von + (nach - von) * (1 - Math.exp(-rate * dt));
export const richtungAus = (gier: number, neigung: number): Punkt3 =>
  ({ x: Math.sin(gier) * Math.cos(neigung), y: -Math.sin(neigung), z: Math.cos(gier) * Math.cos(neigung) });

/** Stick oder Tasten in Weltrichtung, höchstens Länge 1. Wer nach +z schaut, hat rechts von sich -x. */
export function stickZuWelt(rechts: number, vor: number, gier: number): Punkt {
  const l = Math.max(1, Math.hypot(rechts, vor)), s = Math.sin(gier), c = Math.cos(gier);
  return { x: (vor * s - rechts * c) / l + 0, z: (vor * c + rechts * s) / l + 0 };
}

// ---------------------------------------------------------------- Mensch

/** Wohin es den Blick zieht, und wie sehr, 0 bis 1. */
export interface Blickfang extends Punkt { kraft: number }

/** Was die Kamera von der eigenen Figur wissen muss. */
export interface Figurenlage extends Punkt3 { winkel: number; tempo: number; faehrt?: boolean; /** Sie ist in Tropfstadt. */ stadt?: boolean;
  /** Sie steckt im Lasernetz und will in diese Richtung. `los`: Der Stick ist gerade losgelassen. */
  netz?: { hin: 1 | -1; los: boolean } | null }

/** Tiefer steht man im Schuhkarton auf keiner der Sachen. */
export const SPRUNGHOEHE = 0.7;
/**
 * Wohin man im Schuhkarton als Nächstes springt: von der Sache unter den Füßen zur nächsten auf dem Weg, und von der letzten hinaus. Die Sachen stehen in
 * KARTONSACHEN schon der Reihe nach. `flug`: Er springt gerade, dann gilt das Ziel von eben. `null`: Er steht auf dem Boden oder ist gar nicht im Karton.
 */
export function sprungziel(f: Punkt3, weg: Durchgang | undefined): Punkt | 'flug' | null {
  if (!weg || !imKarton(f) || f.y < SPRUNGHOEHE) return null;
  const auf = KARTONSACHEN.findIndex((m) => liegtUeber(m, f.x, f.z) && Math.abs(f.y - m.y) < 0.03);
  if (auf < 0) return 'flug';
  const letzte = KARTONSACHEN.findIndex((m) => liegtUeber(m, weg.a.x, weg.a.z));
  return auf === letzte ? weg.b : KARTONSACHEN[auf + Math.sign(letzte - auf)]!;
}
/** `bahn`: Nicht zu einer Stelle, sondern die Rutsche entlang (`rutschgier`). */
export interface Blickziel extends Punkt { steiler?: number; bahn?: boolean }
/** Auf der Rutsche: so steil, dass sie über das Stück hinwegsieht, das hinter ihm noch schräg nach oben geht. */
const RUTSCHBLICK: Blickziel = { ...RUTSCHBAHN[RUTSCHBAHN.length - 1]!, steiler: 0.3, bahn: true };
/** So viele Meter voraus schaut man auf ihr, so straff folgt der Blick, und schneller dreht er sich nicht: Es geht mehr als einmal ganz herum, da würde einem schwindlig. Was dann fehlt, holt er unten nach. */
const RUTSCHKURVE = { voraus: 2.4, straff: 7, tempo: 3.5 } as const;
const BAHN = RUTSCHBAHN.map(insBild);
/** Wohin die Rutsche ein Stück vor ihm führt. */
export function rutschgier(f: Punkt3): number {
  let i = 0, nah = Infinity;
  for (const [j, p] of BAHN.entries()) { const w = Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z); if (w < nah) { nah = w; i = j; } }
  for (let weit = 0; i + 1 < RUTSCHBAHN.length && weit < RUTSCHKURVE.voraus; i++) weit += Math.hypot(RUTSCHBAHN[i + 1]!.x - RUTSCHBAHN[i]!.x, RUTSCHBAHN[i + 1]!.z - RUTSCHBAHN[i]!.z);
  return kurz(RUTSCHBAHN[i]!.winkel);
}
export const rutschziel = (art: Durchgang['art'] | undefined, rueck = false): Blickziel | null => (rueck ? null : art === 'rutsche' ? RUTSCHBLICK : null);
/**
 * Der Blick zum nächsten Sprung. `straff` und `tempo` (Bogenmaß je Sekunde): In gut einer halben Sekunde
 * ist die nächste Sache in der Mitte, auch um die Ecke. `nah`: Liegt das Ziel fast unter einem, bleibt die Richtung, sonst kreiselte das Bild. `steiler`: So viel mehr
 * schaut sie hinab, damit man sieht, wo man landet, und nichts von hinten im Bild steht.
 */
const SPRUNG = { straff: 6, tempo: 3.4, nah: 0.7, steiler: 0.16 } as const;

const ABSTAND = 4.3;
/** Hochkant ist das Bild schmal; aus größerer Entfernung sieht man links und rechts genug. */
const ABSTAND_HOCHKANT = 5.4;
/**
 * Näher als `nah` (quer, hochkant) rückt sie nicht heran. `steiler`: So viel mehr schaut sie dabei hinab, damit die Figur nicht den Weg verdeckt. Heran geht es
 * schnell, sonst steckte sie so lange im Möbel; zurück gemächlich, sonst zuckte das Bild an jeder Lücke.
 */
const HERAN = { nah: 2.1, hochkant: 2.6, steiler: 0.2, hinein: 16, hinaus: 2.6 } as const;
const AUGE = 1.1;
/** Flach genug, dass der Boden vor der Figur und darüber noch ein Stück vom Alien im Bild ist. Steiler sähe man nur seine Füße. */
const NEIGUNG = 0.33;
/** Hochkant ist über und unter der Figur viel Platz: steiler, damit der Boden ihn füllt und nicht die Wand. */
const NEIGUNG_HOCHKANT = 0.5;
/** Gegen diese Lage zählt das senkrechte Wischen: hinab fast senkrecht, hinauf bis knapp über den Fußboden. */
const WISCHEN_VON = -0.62, WISCHEN_BIS = 0.85;
const JE_PX = 0.0058;
/** Nach dem Wischen bleibt der Blick erst einmal, wo man ihn hingestellt hat. */
const RUHE = 0.9;
/** Noch niemand hat gewischt. */
const LANGE = 60;
/** Bogenmaß je Sekunde. Mehr, und wer nur zur Seite ausweicht, läuft im Kreis. */
const NACHSCHWENKEN = 1.05;
/**
 * Im Auto gehört beides zusammen: Wer den Stick zur Seite hält, fährt eine Kurve, und die Kamera bleibt hinter dem Heck. `schwenkt`: so viel rascher als zu Fuß.
 * `weiter`: so viel (m) weiter weg steht sie bei voller Fahrt, damit man sieht, worauf man zurast.
 */
const FAHRT = { schwenkt: 1.9, weiter: 1.1, rate: 2.5 } as const;
/**
 * Das nahe Alien zieht den Blick zu sich. `blick`: höchstens so weit (Bogenmaß) kreist die Kamera dafür um die Figur, während man läuft. Der
 * Stick bleibt dabei, wo er ist: Sonst liefe man im Bogen auf es zu. `drehen`: Wer steht, dessen Blick folgt ihm auch ganz herum, so schnell
 * höchstens (Bogenmaß je Sekunde). `ruhe`: So lange, nachdem der Finger weg ist, zieht es gar nicht. Wer den Blick wegdreht, meint das so.
 */
const ZUG = { blick: 0.34, drehen: 1.1, straff: 2.6, ruhe: 4 } as const;
/**
 * Beim Laufen schaut sie ein Stück dorthin, wohin es geht: So sieht man, was von der Seite kommt, ohne zu wischen. Der Stick merkt davon nichts, sonst liefe man im Bogen.
 * `blick`: höchstens so weit (Bogenmaß), wenn es quer zum Bild geht. Bleibt man stehen, bleibt auch das Bild, wo es ist.
 */
const LEHNEN = { blick: 0.24, straff: 2.4 } as const;
/** Tiefer als so viele Meter über dem Boden steht sie nie, sonst schaute sie von unten durch die Dielen. */
const LUFT = 0.45;
/** Unten im Tunnel schaut sie steil in den aufgeschnittenen Gang, sonst verdeckte dessen vordere Wand die Figur, und von weiter weg: Man läuft doppelt so schnell. */
const TUNNEL = { abstand: 8.2, hochkant: 9.4, neigung: 1.02, auge: 0.6 } as const, TUNNELWISCHEN = [-0.14, 0.4] as const;
/** Im Kleiderschrank schaut sie so steil in den Gang, dass sie über die Wäschestapel hinwegsieht: Man sieht, wo es weitergeht. `rate`: so schnell steht sie dort. */
const IRRGANG = { abstand: 5, hochkant: 6.2, neigung: 0.98, wischen: [-0.5, 0.35], rate: 5 } as const;
/**
 * Unter dem Raumschiff duckt sie sich mit: Sie steht fast waagerecht hinter ihm, tiefer als die Unterseite, sonst steckte sie im Rumpf, und niemand sähe den Lichtspalt an der
 * Luke. `rand`: So weit vor dem Schiff fängt sie damit an.
 */
const GEDUCKT = { neigung: 0.03, wischen: [-0.3, 0.05], rand: 0.5, rate: 6 } as const;
/**
 * Im Heckengang und im Spinnentunnel steht sie flach und dicht hinter dem Kopf, sonst steckte sie im Laub oder in den Ziegeln: Beide sind kaum höher als er. Wo genau, sagt
 * gangkamera.ts. `nah`: so nah darf sie dort. `offener`: so viel Grad mehr sieht man, damit links, rechts und oben etwas vom Gang im Bild ist. `rand`: So weit vor dem Ende fängt
 * sie damit an, und so weit dahinter hört sie auf. `rate`: so straff folgt sie dem. `laengs`: So straff dreht sich der Blick in den Gang. `auge`, `hoechstens`: so hoch über seinen
 * Füßen und über dem Boden schaut sie hin, auch wenn er springt. `sanft`: Wer weniger Bewegung will, dem kommt sie früher und langsamer nach.
 */
const HECKENGANG = { abstand: 1.2, neigung: 0.11, wischen: [-0.22, 0.06], auge: 1.22, hoechstens: 1.36, nah: 0.5, offener: 12, rand: 2, rate: 14, laengs: 2.4, sanft: { rand: 4.8, rate: 4, laengs: 0.8 } } as const;
/**
 * Im Lasernetz steht sie weiter weg, höher und schaut ein wenig hinab, damit man über die Hocke hinweg die nächste Lücke sieht. `dreht`: So straff schaut sie in die Richtung, in die es geht.
 * Kehrt er um, kommt sie erst herum, wenn der Stick losgelassen ist: Vorher hieße er mit dem neuen Bild das Gegenteil, und er liefe hin und her.
 */
const LASERNETZ = { abstand: 2.3, auge: 1.1, neigung: 0.09, rate: 4, dreht: 4.2 } as const;
/** So straff folgt sie dort dem Finger, und so schnell kommt sie auf die andere Seite von ihm. */
const GANGRATE = 13;
/** In hohem Gras und im Busch: So viel vom Abstand bleibt. */
const IM_GRUENEN = { abstand: 0.82, rate: 3 } as const;
const OEFFNUNG = 60;
/** So breit (Grad) soll das Bild mindestens sein, und so weit darf es dafür senkrecht aufgehen. */
const MINDESTBREITE = 46, OEFFNUNG_HOECHSTENS = 80;
/** Liegt rechts eine Karte im Bild, steht die Figur so weit links von ihr, als Anteil der Bildhöhe. */
const NEBEN_DER_KARTE = 0.2;
/** Näher am Kopf füllte die eigene Figur das Bild. */
export const FIGUR_VERBERGEN = 0.8;

const GRAD = Math.PI / 180;
/** 0 quer, 1 hochkant. Dazwischen (Tablet) gleitet es, sonst spränge das Bild beim Verkleinern eines Fensters. */
export const hochkant = (seiten: number): number => klemme((1.25 - seiten) / 0.6, 0, 1);
/** Senkrechter Bildwinkel in Grad; hochkant offener, sonst sähe man links und rechts zu wenig. */
export const menschOeffnung = (seiten: number): number => klemme((2 * Math.atan(Math.tan((MINDESTBREITE * GRAD) / 2) / seiten)) / GRAD, OEFFNUNG, OEFFNUNG_HOECHSTENS);

export class Menschkamera {
  /** Wohin der Spieler schaut. Der Stick richtet sich nach `blickgier`. */
  gier = 0;
  /** So viel vom Bild ist links frei, 0 bis 1: Quer liegt beim Knacken rechts die Karte, und die Figur stünde genau dahinter. */
  platz = 1;
  private schwenk = 0;
  private zug = 0;
  /** So weit schaut sie gerade in die Laufrichtung hinüber. */
  private lehnt = 0;
  /** Um so viel steiler oder flacher als von selbst. */
  private gewischt = 0;
  private ruhe = LANGE;
  private gehalten = false;
  private blick: Punkt3 | null = null;

  /** `sanft`: weniger Bewegung. */
  constructor(private readonly sanft = false) {}

  /** Neue Runde, oder die Figur steht plötzlich woanders. */
  neu(gier?: number): void {
    this.blick = null;
    this.ruhe = LANGE;
    this.gewischt = 0;
    this.schwenk = this.zug = this.lehnt = 0;
    this.arm = null;
    this.ziel = null;
    this.davor = null;
    this.hockt = this.hinter = 0;
    this.unterm = this.neben = this.enge = this.gangarm = null;
    this.heckt = this.gangseite = this.gangdreh = this.vorbei = 0;
    if (gier !== undefined) this.gier = gier;
  }

  /** Wischen oder ziehen, in Bildpunkten. */
  drehe(dx: number, dy: number): void {
    // Was das Alien gedreht hat, gehört ab jetzt dem Finger: So springt nichts zurück, wenn er übernimmt.
    this.gier = kurz(this.gier + this.zug + this.lehnt - dx * JE_PX);
    this.zug = this.lehnt = 0;
    this.gewischt = klemme(this.gewischt + dy * JE_PX, WISCHEN_VON, WISCHEN_BIS);
    this.hub += dy * JE_PX;
    this.ruhe = 0;
  }

  /** Ein Finger liegt zum Umsehen auf. Hält er still, bleibt auch der Blick stehen: Weder schwenkt die Kamera nach, noch zieht das Alien sie zu sich. */
  halte(an: boolean): void {
    if (an) this.drehe(0, 0);
    this.gehalten = an;
  }

  /** So viele Meter steht sie gerade hinter der Figur. */
  private arm: number | null = null;
  private tief = 0;
  /** Wie weit sie schon steht, wie sie im Kleiderschrank soll, 0 bis 1. */
  private irrt = 0;
  /** Wie weit sie sich schon unter das Raumschiff duckt, 0 bis 1. */
  private duckt = 0;
  /** Wie weit sie schon im Heckengang steckt, und wie weit in Gras oder Busch, 0 bis 1. */
  private heckt = 0;
  private gruent = 0;
  /** In welchem Gang, wo sie darin von seinen Augen aus steht und auf welcher Seite von ihm. */
  private enge: Enge | null = null;
  private gangarm: Punkt3 | null = null;
  private gangseite: -1 | 0 | 1 = 0;
  private gangdreh = 0;
  /** Wohin das Bild schaut. Im Gang ist das nicht ganz, wohin der Spieler dreht: Quer ist dort kein Platz. Danach richtet sich der Stick, sonst liefe er schräg zum Bild. */
  get blickgier(): number { return kurz(this.gier + this.gangdreh + this.vorbei); }
  /** Um so viel schaut eine andere Kamera, die gerade gilt, daran vorbei (wasserkamera.ts). */
  vorbei = 0;
  /** So weit hat der Finger sie seit Beginn steiler gestellt, ohne Anschlag. Die Kamera unter Wasser hat ihre eigenen Grenzen und fragt nur, was dazukam. */
  hub = 0;
  /** Und wie weit im Lasernetz. */
  private spinnt = 0;
  /** Wie weit sie schon steht, wie sie in Tropfstadt soll, 0 bis 1; wo sie dort zuletzt war, solange dessen Wände für sie gelten; und wo sie war, gemessen von der Figur. */
  private hockt = 0;
  private hinter = 0;
  private unterm: Punkt3 | null = null;
  private neben: Punkt3 | null = null;
  /** Sie ist noch nicht ganz dort, wo sie nach der Stadt wieder hingehört. */
  private holtNach = false;
  /** Für die Kamera gelten gerade die Wände von Tropfstadt und nicht die vom Bad: Sie ist darin oder folgt eben hinein. */
  get imStadtbild(): boolean { return this.unterm !== null; }
  /** Wie sehr sie schon in der Stadt ist, 0 bis 1: Danach richtet sich auch das Licht. */
  get stadtnaehe(): number { return this.hockt; }
  /** Wie sie im Wildgarten gerade steht, geglättet. */
  private readonly wild = { weit: 1, steiler: 0 };
  /** Wie schnell sie gerade fährt, geglättet, 0 bis 1. */
  private fahrt = 0;
  /** Die Sache im Schuhkarton, zu der es als Nächstes geht, und in welcher Richtung sie liegt. */
  private ziel: { ort: Blickziel; gier: number } | null = null;
  /** So stand der Blick vor der Rutsche oder vor dem ersten Baumpilz. Danach geht er dorthin zurück, sonst schaute man dauernd steil hinab. */
  private davor: number | null = null;

  /** Dreht zum nächsten Sprung. Steht man auf einer neuen Sache, gilt, was man auf der letzten gewischt hat, nicht mehr. */
  private zumSprung(dt: number, f: Figurenlage, sprung: Blickziel | 'flug' | null): boolean {
    if (this.ruhe === 0) this.davor = null;
    if (sprung === null) {
      this.ziel = null;
      if (this.davor !== null) { this.gewischt = naehere(this.gewischt, this.davor, SPRUNG.straff, dt); if (Math.abs(this.gewischt - this.davor) < 0.005) this.davor = null; }
    } else if (sprung !== 'flug') {
      const weit = Math.hypot(sprung.x - f.x, sprung.z - f.z);
      if (sprung !== this.ziel?.ort && !this.gehalten) { this.ruhe = LANGE; if (sprung.steiler !== undefined) this.davor ??= this.gewischt; }
      this.ziel = { ort: sprung, gier: sprung.bahn ? rutschgier(f) : weit > SPRUNG.nah ? Math.atan2(sprung.x - f.x, sprung.z - f.z) : this.ziel?.gier ?? this.gier };
    }
    if (!this.ziel) return false;
    const frei = klemme((this.ruhe - RUHE) / 0.6, 0, 1), rest = kurz(this.ziel.gier - this.gier), { straff, tempo } = this.ziel.ort.bahn ? RUTSCHKURVE : SPRUNG;
    this.gier = kurz(this.gier + klemme(rest * (1 - Math.exp(-straff * dt)), -tempo * dt, tempo * dt) * frei);
    this.gewischt = naehere(this.gewischt, this.ziel.ort.steiler ?? SPRUNG.steiler, SPRUNG.straff * frei, dt);
    return true;
  }

  /** `seiten`: Breite durch Höhe des Bilds. `unten`: Die Figur ist im Tunnel. `fang`: das Alien in der Nähe. `sprung`: siehe `sprungziel`, `rutschziel`, `baumziel` und `Steigblick`. `irrt`: Sie ist im Kleiderschrank oder unter dem Bett oder in der Höhle. */
  bild(dt: number, f: Figurenlage, seiten = 2, unten = false, fang: Blickfang | null = null, sprung: Blickziel | 'flug' | null = null, irrt = false): Kameralage & { figurZeigen: boolean } {
    this.ruhe = this.gehalten ? 0 : this.ruhe + dt;
    // Im hohlen Baum schaut sie von oben hinein, wie im Schrank.
    irrt ||= imBaum(f);
    const wild = wildblick(f), gleitet = this.blick ? 1 - Math.exp(-WILDRATE * dt) : 1;
    this.wild.weit += (wild.weit - this.wild.weit) * gleitet; this.wild.steiler += (wild.steiler - this.wild.steiler) * gleitet;
    // Beim Springen zählt nur der nächste Sprung: Weder schwenkt sie dem Lauf nach, noch zieht das Alien.
    const springt = this.zumSprung(dt, f, sprung);
    if (springt) fang = null;
    // Es fängt weich an, sonst risse es den Blick genau in dem Moment herum, in dem man ihn hingestellt hat.
    const frei = klemme((this.ruhe - RUHE) / 0.6, 0, 1), hoch = hochkant(seiten);
    // Der Sinus lässt sie in Ruhe, wenn man auf sie zuläuft: Sonst drehte sie sich mit, und aus Umkehren würde ein Kreis.
    if (f.tempo > 0.5 && !springt) this.gier = kurz(this.gier + Math.sin(f.winkel - this.gier) * klemme(f.tempo / MENSCH.tempo, 0, 1) * NACHSCHWENKEN * (f.faehrt ? FAHRT.schwenkt : 1) * frei * dt);
    this.fahrt = naehere(this.fahrt, f.faehrt ? klemme(f.tempo / FLITZER.tempo, 0, 1) : 0, FAHRT.rate, dt);
    // Auch hier der Sinus: Ist es schon im Bild, lässt der Zug nach, und läuft es genau hinter einem her, pendelt der Blick nicht hin und her.
    const zu = fang ? kurz(Math.atan2(fang.x - f.x, fang.z - f.z) - this.gier) : 0, kraft = (fang?.kraft ?? 0) * klemme((this.ruhe - ZUG.ruhe) / 1.2, 0, 1), steht = f.tempo <= 0.5;
    if (steht) this.gier = kurz(this.gier + (Math.abs(zu) < Math.PI / 2 ? Math.sin(zu) : Math.sign(zu)) * kraft * ZUG.drehen * dt);
    this.zug = naehere(this.zug, steht ? 0 : Math.sin(zu) * kraft * ZUG.blick, ZUG.straff, dt);
    if (steht || springt) { this.gier = kurz(this.gier + this.lehnt); this.lehnt = 0; }
    else this.lehnt = naehere(this.lehnt, Math.sin(f.winkel - this.gier) * klemme(f.tempo / MENSCH.tempo, 0, 1) * LEHNEN.blick * frei, LEHNEN.straff, dt);

    // Unter der Kellerluke bleibt sie über den Dielen, der Boden davor löst sich auf. Im Tunnel gibt es darüber nichts mehr.
    this.tief = this.blick ? naehere(this.tief, unten ? 1 : 0, 9, dt) : unten ? 1 : 0;
    this.irrt = this.blick ? naehere(this.irrt, irrt ? 1 : 0, IRRGANG.rate, dt) : irrt ? 1 : 0;
    const { rand, rate, laengs } = this.sanft ? HECKENGANG.sanft : HECKENGANG, gang = engeBei({ x: f.x, y: f.y + tiefe(f), z: f.z }, rand, this.enge), hecke = gang?.enge ?? null, gruen = hecke === null && gruenBei(f) !== null;
    this.heckt = this.blick ? naehere(this.heckt, gang?.drin ?? 0, rate, dt) : gang?.drin ?? 0;
    if (this.heckt < 1e-3) { this.heckt = 0; this.gangarm = null; this.gangseite = 0; }
    this.enge = hecke ?? (this.heckt > 0 ? this.enge : null);
    this.gruent = this.blick ? naehere(this.gruent, gruen ? 1 : 0, IM_GRUENEN.rate, dt) : gruen ? 1 : 0;
    this.spinnt = this.blick ? naehere(this.spinnt, f.netz ? 1 : 0, LASERNETZ.rate, dt) : f.netz ? 1 : 0;
    if (f.netz) { const q = kurz((f.netz.hin * Math.PI) / 2 - this.gier); if (f.netz.los || Math.abs(q) < 1.6) this.gier = kurz(this.gier + q * (1 - Math.exp(-LASERNETZ.dreht * dt)) * frei); }
    const imNetz = (sonst: number, darin: number): number => sonst + (darin - sonst) * this.spinnt;
    // Der Blick in den Gang hinein, zu dem Ende, das ohnehin vorn liegt. Wer selbst dreht, hat auch hier Vorrang.
    if (hecke && f.tempo > 0.5) { const quer = kurz((hecke.achse === 'x' ? Math.PI / 2 : 0) - this.gier); this.gier = kurz(this.gier + (Math.sin(2 * quer) / 2) * laengs * this.heckt * frei * dt); }
    // Dasselbe vor der Öffnung nach Tropfstadt, hinein wie heraus: So geht der Blick hindurch und nicht auf die Fliesen daneben.
    const loch = f.tempo > 0.5 && !unten ? zurOeffnung(f) : 0;
    if (loch > 0) this.gier = kurz(this.gier + (Math.sin(2 * kurz(-this.gier)) / 2) * STADTKAMERA.laengs * loch * klemme(Math.abs(Math.cos(f.winkel)) * 2 - 1, 0, 1) * frei * dt);
    const imStadt = !unten && nimmtStadt(f, f.stadt === true, this.gier, this.unterm);
    this.hinter = this.blick ? klemme(this.hinter + (imStadt ? dt : -dt) / STADTKAMERA.dauer, 0, 1) : imStadt ? 1 : 0;
    this.hockt = this.hinter * this.hinter * (3 - 2 * this.hinter);
    const soll = { x: f.x, y: unten ? f.y + TUNNEL.auge : (f.stadt ? f.y : Math.max(f.y, bodenhoehe(f))) + AUGE + (imNetz(HECKENGANG.auge, LASERNETZ.auge) - AUGE) * this.heckt, z: f.z }, b = this.blick;
    if (f.stadt) soll.y = augenhoehe(f, soll.y);
    soll.y += (Math.min(soll.y, bodenhoehe(f) + HECKENGANG.hoechstens) - soll.y) * this.heckt;
    if (!b || Math.hypot(soll.x - b.x, soll.y - b.y, soll.z - b.z) > 4) this.blick = soll; else {
      b.x = naehere(b.x, soll.x, 18, dt);
      b.z = naehere(b.z, soll.z, 18, dt);
      // Die Höhe folgt träger: Beim Hüpfen soll die Figur springen und nicht das Zimmer.
      b.y = naehere(b.y, soll.y, 9, dt);
    }
    const im = f.y + tiefe(f), unterm = !f.stadt && im > -1e-6 && im < RAUMSCHIFF.unten && Math.hypot(f.x - RAUMSCHIFF.x, f.z - RAUMSCHIFF.z) < RAUMSCHIFF.radius + GEDUCKT.rand ? 1 : 0;
    this.duckt = b ? naehere(this.duckt, unterm, GEDUCKT.rate, dt) : unterm;
    const auge = this.blick!, je = (oben: number, tief: number): number => oben + (tief - oben) * this.tief;
    const eng = (sonst: number, darin: number): number => sonst + (darin - sonst) * this.irrt;
    const hinein = (sonst: number, darin: number): number => sonst + (darin - sonst) * this.hockt;
    const heran = (sonst: number, darin: number): number => sonst + (darin - sonst) * this.heckt;
    const weit = this.wild.weit * je(eng(heran(hinein((ABSTAND + (ABSTAND_HOCHKANT - ABSTAND) * hoch) * (1 + (IM_GRUENEN.abstand - 1) * this.gruent) + FAHRT.weiter * this.fahrt, STADTKAMERA.abstand + (STADTKAMERA.hochkant - STADTKAMERA.abstand) * hoch), imNetz(HECKENGANG.abstand, LASERNETZ.abstand)), IRRGANG.abstand + (IRRGANG.hochkant - IRRGANG.abstand) * hoch), TUNNEL.abstand + (TUNNEL.hochkant - TUNNEL.abstand) * hoch);
    const normal = heran(hinein(NEIGUNG + (NEIGUNG_HOCHKANT - NEIGUNG) * hoch + this.gewischt, STADTKAMERA.neigung + (STADTKAMERA.neigungHochkant - STADTKAMERA.neigung) * hoch + klemme(this.gewischt, ...STADTKAMERA.wischen)), imNetz(HECKENGANG.neigung, LASERNETZ.neigung) + klemme(this.gewischt, ...HECKENGANG.wischen)) + this.wild.steiler, geduckt = GEDUCKT.neigung + klemme(this.gewischt, ...GEDUCKT.wischen);
    const sonst = je(eng(normal + (geduckt - normal) * this.duckt, IRRGANG.neigung + klemme(this.gewischt, ...IRRGANG.wischen)), TUNNEL.neigung + klemme(this.gewischt, ...TUNNELWISCHEN)), gier = this.gier + this.zug + this.lehnt;
    const nah = heran(hinein(HERAN.nah + (HERAN.hochkant - HERAN.nah) * hoch, STADTKAMERA.nah), HECKENGANG.nah), steil = (l: number): number => sonst + HERAN.steiler * (1 - this.duckt) * (1 - this.heckt) * (1 - this.hockt) * (1 - klemme((l - nah) / (weit - nah), 0, 1));
    const bei = (l: number, neigung: number): Punkt3 => { const r = richtungAus(gier, neigung); const x = auge.x - r.x * l, z = auge.z - r.z * l; return { x, y: imStadt ? auge.y - r.y * l : Math.max(bodenhoehe({ x, z }) + LUFT, auge.y - r.y * l), z }; };
    // Näher heran schaut sie steiler hinab, und dort kann wieder etwas anderes im Weg sein: Also noch einmal, bis es passt.
    let dahin = weit;
    // Was sie aufhält, steht im Kern. Ihr Weg wird dafür um so viel gehoben, wie das Bild dort, wo die Figur ist, darunterliegt. Nur die Decke im Spinnentunnel fällt schräg und steht schon in Bildhöhen da.
    const auf = tiefe(auge), gehoben = (p: Punkt3): Punkt3 => ({ x: p.x, y: p.y + auf, z: p.z });
    if (!imStadt) for (let mal = 0; mal < 4; mal++) { const nach = bei(weit, steil(dahin)), s = weit * Math.min(freierArm(gehoben(auge), gehoben(nach)), freierArm(auge, nach, GANGDECKE)); if (s >= dahin) break; dahin = s; }
    // Im Tunnel und im Kleiderschrank schaut sie von oben hinein.
    const soweit = Math.max(nah, dahin + (weit - dahin) * Math.max(this.tief, this.irrt));
    this.arm = this.arm === null || !b ? soweit : naehere(this.arm, soweit, soweit < this.arm ? HERAN.hinein : HERAN.hinaus, dt);
    let neigung = steil(this.arm), ort = bei(this.arm, neigung), wohin = gier;
    // In Tropfstadt hält sie, was dort steht. Rückt es sie zur Seite, schaut sie um so viel anders, dass die Figur an ihrer Stelle im Bild bleibt.
    const winkelZu = (p: Punkt3): readonly [number, number] => [Math.atan2(auge.x - p.x, auge.z - p.z), Math.atan2(p.y - auge.y, Math.hypot(p.x - auge.x, p.z - auge.z))];
    this.gangdreh = 0;
    if (this.heckt > 0 && this.enge) {
      const war = winkelZu(ort), h = this.heckt, flach = imNetz(HECKENGANG.neigung, LASERNETZ.neigung) + klemme(this.gewischt, ...HECKENGANG.wischen);
      const p = gangplatz(this.enge, auge, { x: -Math.sin(gier), z: -Math.cos(gier) }, flach, imNetz(HECKENGANG.abstand, LASERNETZ.abstand), this.gangseite), a = this.gangarm;
      this.gangseite = p.seite;
      this.gangarm = a && b ? { x: naehere(a.x, p.x, GANGRATE, dt), y: naehere(a.y, p.y, GANGRATE, dt), z: naehere(a.z, p.z, GANGRATE, dt) } : { x: p.x, y: p.y, z: p.z };
      const g = this.gangarm, misch = (o: Punkt3, n: Punkt3, t: number): Punkt3 => ({ x: o.x + (n.x - o.x) * t, y: o.y + (n.y - o.y) * t, z: o.z + (n.z - o.z) * t });
      ort = misch(ort, { x: auge.x + g.x, y: Math.max(bodenhoehe(auge) + LUFT, auge.y + g.y), z: auge.z + g.z }, h);
      ort = misch(ort, unterDecke(this.enge, ort), h);
      // Am Ende des Gangs steht neben der Öffnung die Wand vom Zimmer: Davor hält sie in jedem Fall. Ist er schon weiter, gilt es nicht mehr, sonst zuckte sie am nächsten Zaun.
      ort = misch(ort, misch(auge, ort, freierArm(gehoben(auge), gehoben(ort))), Math.min(h, gang?.drin ?? 0));
      const ist = winkelZu(ort);
      this.gangdreh = kurz(ist[0] - war[0]); wohin = kurz(gier + this.gangdreh); neigung += ist[1] - war[1];
    }
    if (imStadt || this.unterm || this.hockt > 0 || this.holtNach) {
      const war = ort;
      if (imStadt) ort = hierHaelt(ort, auge);
      if (this.neben && b) { const d = sacht(this.neben, { x: ort.x - f.x, y: ort.y - f.y, z: ort.z - f.z }, dt); ort = { x: f.x + d.x, y: f.y + d.y, z: f.z + d.z }; const h = imStadt ? hierHaelt(ort, auge) : ort; if (Math.hypot(h.x - ort.x, h.y - ort.y, h.z - ort.z) < STADTKAMERA.eilt * dt) ort = h; }
      const [g0, n0] = winkelZu(war), [g1, n1] = winkelZu(ort);
      wohin = kurz(wohin + kurz(g1 - g0)); neigung += n1 - n0;
      this.unterm = imStadt ? ort : null; this.holtNach = !imStadt && b !== null && Math.hypot(ort.x - war.x, ort.y - war.y, ort.z - war.z) > 0.01;
    }
    this.neben = { x: ort.x - f.x, y: ort.y - f.y, z: ort.z - f.z };
    const oeffnung = Math.min(OEFFNUNG_HOECHSTENS + HECKENGANG.offener / 2, menschOeffnung(seiten) + HECKENGANG.offener * this.heckt + STADTKAMERA.offener * this.hockt);
    // Nur der Blick schwenkt, die Kamera bleibt stehen: Was zwischen ihr und der Figur steht, ändert sich dadurch nicht. Der Stick auch nicht.
    const mitte = Math.min(0.5, this.platz - NEBEN_DER_KARTE / seiten);
    this.schwenk = naehere(this.schwenk, Math.atan((1 - 2 * mitte) * Math.tan((oeffnung * GRAD) / 2) * seiten), 7, dt);
    return {
      // Steht sie schon dicht über den Dielen, schaut sie trotzdem weiter hinauf: Das Alien ist elf Meter hoch.
      ort, gier: kurz(wohin - this.schwenk), neigung, oeffnung,
      figurZeigen: Math.hypot(ort.x - f.x, ort.y - f.y - 0.6, ort.z - f.z) > FIGUR_VERBERGEN,
    };
  }
}

// ---------------------------------------------------------------- Wackeln

/** Weiches Rauschen von −1 bis 1. Anders als ein Sinus wiederholt es sich nicht, und das Auge erkennt keinen Takt darin. */
function rauschen(t: number, reihe: number): number {
  const wert = (n: number): number => { const s = Math.sin(n * 127.1 + reihe * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const n = Math.floor(t), f = t - n;
  return wert(n) + (wert(n + 1) - wert(n)) * f * f * (3 - 2 * f);
}

/** Ausschlag bei voller Kraft, als Anteil der Bildhöhe; das Kippen in Bogenmaß. */
const AUSSCHLAG = { seite: 0.045, hoch: 0.055, kippen: 0.05, ruck: 0.07 } as const;
/** So viele Stöße je Sekunde stecken im Rauschen, und so viel Kraft verliert es je Sekunde. */
const ZITTERN = 17, ABKLINGEN = 1.7;
/** Wer am Gerät weniger Bewegung eingestellt hat, spürt nur diesen Teil. */
const WENIGER = 0.15;

export interface Wackelbild { gier: number; neigung: number; kippen: number }
/**
 * Erschütterung der Kamera. Jeder Stoß lädt eine Kraft auf, die gleichmäßig abfließt; zu sehen ist ihr Quadrat: Ein schwacher Stoß ist
 * kaum zu merken, ein starker reißt am Bild, und das Ende läuft weich aus. Dazu ein Ruck nach unten, damit man den Schlag spürt, bevor es
 * zittert. Gerechnet in Anteilen des Bilds: So wackelt es für beide Rollen gleich stark, ob die Kamera drei Meter weg steht oder fünfzig.
 */
export class Wackeln {
  private kraft = 0;
  private ruck = 0;
  private uhr = 0;
  private readonly mass: number;
  constructor(ruhig = false) { this.mass = ruhig ? WENIGER : 1; }

  /** `staerke` 0 bis 1. Mehrere Stöße zugleich werden nicht beliebig stark. */
  stoss(staerke: number): void {
    const s = klemme(staerke, 0, 1);
    this.kraft = Math.min(1, Math.max(this.kraft, s) + 0.3 * Math.min(this.kraft, s));
    this.ruck = Math.max(this.ruck, s * s);
  }
  neu(): void { this.kraft = this.ruck = 0; }

  bild(dt: number): Wackelbild {
    this.uhr += dt;
    this.kraft = Math.max(0, this.kraft - ABKLINGEN * dt);
    this.ruck *= Math.exp(-13 * dt);
    const k = this.kraft * this.kraft * this.mass, t = this.uhr * ZITTERN;
    return {
      gier: k * AUSSCHLAG.seite * rauschen(t, 1),
      neigung: k * AUSSCHLAG.hoch * rauschen(t, 2) - this.ruck * AUSSCHLAG.ruck * this.mass,
      kippen: k * AUSSCHLAG.kippen * rauschen(t * 0.8, 3),
    };
  }
}
/** Wie viel von einem Stoß aus dieser Entfernung noch ankommt: in der Nähe alles, ab `weit` nichts. */
export const ausDerFerne = (entfernung: number, nah: number, weit: number): number => klemme((weit - entfernung) / (weit - nah), 0, 1);

// ---------------------------------------------------------------- Alien

const ALIEN_NEIGUNG = 0.98;
/** Eng und dafür weit weg: Die Hand ist fünf Meter hoch und füllte aus der Nähe das halbe Bild. */
const ALIEN_OEFFNUNG = 22;
/** So viele Meter ist das Bild breit: quer der ganze Lichtkreis. Hochkant weniger, sonst wären die Figuren kaum größer als ein Reiskorn. */
export const bildbreite = (seiten: number): number => klemme(11 + 5 * seiten, 13.5, 22);
/** Auf dieser Höhe gilt die Breite: Möbelhöhe, dort wird am meisten gegriffen. */
const ZIELHOEHE = 0.8;
/** So hoch wie die abgeschnittenen Wände, und etwas Garten darüber. */
const OBERKANTE = 1.2;
/** In diesem Teil des Bildes zieht die Hand die Kamera nicht mit. Ohne ihn liefe das Bild bei jedem Zucken los. */
const RUHEFELD = 0.42;
/** Senkrecht nach oben enger als nach unten: Die Hand schwebt über der Stelle, auf die sie zeigt, und soll mit ins Bild. */
const RUHE_OBEN = 0.2, RUHE_UNTEN = 0.5;
const HALB = Math.tan((ALIEN_OEFFNUNG * Math.PI) / 360);
/** Weiter weg steht sie auch in der Übersicht nicht; hochkant geht dafür das Bild etwas weiter auf. */
const WEITWEG = 130;
/** Hochkant schaut die Übersicht steiler hinab: So wird das Haus im hohen Bild größer, und über dem Garten steht kein leerer Himmel. Noch steiler stünde sie vor der Hecke des Wildgartens, und der Flug dorthin begänne hinter ihrem Rücken. */
const STEIL = 1.24;
/** So weit nach rechts reicht es: Die Garage steht neben der Küche und gehört mit ins Bild. */
const OSTRAND = GARAGE.x1 + AUSSENWAND;
const MITTE = { x: (WILDGARTEN.x0 + OSTRAND) / 2, z: (INNEN.z0 + WILDGARTEN.z1) / 2 } as const;
/** Darauf schaut die Übersicht, und so viel Luft bleibt ringsum. */
const UEBERSICHT_Z = MITTE.z + 1.1, RAND = 1.03;

/** Schiebt der Stick die Hand, begrenzt kein Finger sie auf das Bild: Dann bleibt sie nah an der Mitte, sonst liefe sie hochkant hinaus. */
const STICKFELD = 0.15, STICKFOLGE = 9;

export class Alienkamera {
  uebersicht = false;
  /** Die Kamera bleibt dicht an der Hand. */
  eng = false;
  private x: number = MITTE.x;
  private z: number = MITTE.z;
  /** So hoch ist der Boden, auf den sie schaut: Über der Garage sinkt sie mit. */
  private boden = 0;
  private weite = 0;
  private gestellt = false;

  neu(): void { this.gestellt = false; this.uebersicht = false; this.weite = 0; }
  /** Steht im nächsten Bild sofort bei der Hand: Nach einer Reparatur ist die an der Station, oft drei Zimmer weiter. */
  springe(): void { this.gestellt = false; }

  bild(dt: number, hand: Punkt, seiten: number): Kameralage {
    const breit = bildbreite(seiten), hoch = breit / seiten, s = Math.sin(ALIEN_NEIGUNG), c = Math.cos(ALIEN_NEIGUNG);
    const feste = this.eng ? STICKFELD : 1, halbB = (breit / 2) * RUHEFELD * feste, halbT = (hoch / 2 / s) * feste;
    if (!this.gestellt) { this.x = hand.x; this.z = hand.z; }
    let x = klemme(this.x, hand.x - halbB, hand.x + halbB), z = klemme(this.z, hand.z - halbT * RUHE_UNTEN, hand.z + halbT * RUHE_OBEN);
    // Der Rand hält sie an: drinnen am Haus, mit einem Streifen Garten, und draußen am Zaun. Dazwischen gleitet sie, sonst spränge das Bild in der Tür.
    const feld = randUm(hand);
    x = zwischen(x, feld.x0 - 0.8 + breit / 2, feld.x1 + 0.8 - breit / 2);
    z = zwischen(z, feld.z0 - bisZumRand(hoch, OBERKANTE + 1.2, 1), feld.z1 + 0.6 - bisZumRand(hoch, 0, -1));
    const folge = !this.gestellt ? Infinity : this.eng ? STICKFOLGE : 3.2;
    this.x = folge === Infinity ? x : naehere(this.x, x, folge, dt);
    this.z = folge === Infinity ? z : naehere(this.z, z, folge, dt);
    this.boden = this.gestellt ? naehere(this.boden, bodenhoehe(hand), 3.2, dt) : bodenhoehe(hand);
    this.gestellt = true;
    this.weite = naehere(this.weite, this.uebersicht ? 1 : 0, 6, dt);

    const w = this.weite, steil = ALIEN_NEIGUNG + (STEIL - ALIEN_NEIGUNG) * hochkant(seiten), neigung = ALIEN_NEIGUNG + (steil - ALIEN_NEIGUNG) * w;
    const breitAlles = OSTRAND - WILDGARTEN.x0 + 2, hochAlles = (WILDGARTEN.z1 - INNEN.z0 + 2.6) * Math.sin(steil) + OBERKANTE * Math.cos(steil);
    const nah = breit / (2 * HALB * seiten), alles = Math.max(breitAlles / seiten, hochAlles), fern = klemme(alles / (2 * HALB) + 2, nah, WEITWEG);
    const d = nah + (fern - nah) * w, halb = HALB + (Math.max(HALB, oeffnungFuer(fern, seiten, steil)) - HALB) * w;
    const zx = this.x + (MITTE.x - this.x) * w, zz = this.z + (UEBERSICHT_Z - this.z) * w;
    return { ort: { x: zx, y: ZIELHOEHE + this.boden * (1 - w) + d * Math.sin(neigung), z: zz + d * Math.cos(neigung) }, gier: Math.PI, neigung, oeffnung: Math.atan(halb) / (GRAD / 2) };
  }
}
/** Wie weit der Rand des Bilds hinausdarf: Je näher die Hand einer Außenwand kommt, desto mehr vom Garten dahinter, rechts von der Garage und vorn von den Terrarien. */
function randUm(hand: Punkt): { x0: number; x1: number; z0: number; z1: number } {
  const auf = (weg: number): number => klemme((RANDNAH - weg) / RANDNAH, 0, 1), je = (innen: number, aussen: number, weg: number): number => innen + (aussen - innen) * auf(weg);
  // In den Wildgarten öffnet es sich ebenso, bis an seine Hecken.
  const W = WILDGARTEN, d = WILDHECKE.dick, wild = Math.hypot(Math.max(0, W.x0 - hand.x, hand.x - W.x1), Math.max(0, W.z0 - hand.z, hand.z - W.z1)) + Math.max(0, Math.min(hand.x - BAD.x0, BAD.x1 - hand.x, BAD.z1 - hand.z)), haus = randUmHaus(hand, je);
  return { x0: je(haus.x0, Math.min(haus.x0, W.x0), wild), x1: haus.x1, z0: haus.z0, z1: je(haus.z1, W.z1 + d, wild) };
}
function randUmHaus(hand: Punkt, je: (innen: number, aussen: number, weg: number) => number): { x0: number; x1: number; z0: number; z1: number } {
  // Die Garage reicht weiter nach rechts als der Zaun: Ist die Hand bei ihr, muss ihre hintere Wand noch ins Bild. Nach vorn ragt sie ebenso ein Stück über die Küche hinaus.
  const garage = Math.hypot(Math.max(0, INNEN.x1 - hand.x), Math.max(0, GARAGE.z0 - hand.z, hand.z - GARAGE.z1));
  return { x0: je(INNEN.x0, GRUND.x0, hand.x - INNEN.x0), x1: je(je(INNEN.x1, GRUND.x1, INNEN.x1 - hand.x), OSTRAND, garage), z0: je(INNEN.z0, GRUND.z0, hand.z - INNEN.z0),
    z1: Math.max(je(INNEN.z1, TERRARIENRAUM.z1 + AUSSENWAND, Math.min(...[TERRARIENRAUM, BAD, HEIZRAUM].map((r) => Math.hypot(Math.max(0, INNEN.z1 - hand.z), Math.max(0, r.x0 - hand.x, hand.x - r.x1))))), je(INNEN.z1, GARAGE.z1 + AUSSENWAND, garage)) };
}
/** Die vier Ecken von Haus und Wildgarten, wie sie aus der Übersicht gerade noch hineinmüssen. Vorn ist es der Kamera näher und deshalb breiter. */
function oeffnungFuer(d: number, seiten: number, neigung: number): number {
  const s = Math.sin(neigung), c = Math.cos(neigung);
  return Math.max(...[[0, WILDGARTEN.z1 + 0.5], [OBERKANTE, INNEN.z0]].map(([y, z]) => {
    const auf = y! - ZIELHOEHE, vor = z! - UEBERSICHT_Z, tief = d - auf * s - vor * c;
    return (Math.max(Math.abs(auf * c - vor * s), (OSTRAND - WILDGARTEN.x0) / 2 / seiten) * RAND) / tief;
  }));
}
/** Wie weit vor (+) oder hinter (−) der Bildmitte etwas auf Höhe `y` liegt, das gerade den oberen (1) oder unteren (−1) Bildrand berührt. */
function bisZumRand(hoch: number, y: number, rand: 1 | -1): number {
  const s = Math.sin(ALIEN_NEIGUNG), c = Math.cos(ALIEN_NEIGUNG), auf = y - ZIELHOEHE;
  return (auf * c - rand * (hoch / 2 - HALB * auf * s)) / (s - rand * HALB * c);
}
/** So nah (m) an der Außenwand fängt das Bild an, sich zum Garten hin zu öffnen. */
const RANDNAH = 4;
/** Passt der Bereich nicht hinein, gilt seine Mitte. */
const zwischen = (w: number, a: number, b: number): number => (a > b ? (a + b) / 2 : klemme(w, a, b));

/**
 * Nur, worüber die Hand auch schwebt. Mauern und alles Hohe sind für das Alien abgeschnitten, und durch Tischplatten schaut es hindurch: Auf
 * die zeigt es erst, wenn oben jemand steht (`plattenUnter`).
 */
const MOEBELOBEN = FEST.filter((f) => obersteFlaeche(f.x, f.z, [f]) !== null);
/** Die Pappe des Schuhkartons nur so hoch, wie das Alien sie sieht. Sonst träfe sein Finger auf dem Boden dahinter einen Rand, der gar nicht zu sehen ist, und die Hand spränge dorthin. */
const MIT_SCHNITT: readonly Flaeche[] = MOEBELOBEN.map((f) => (KARTONWAENDE.includes(f) ? { ...f, y: KARTONSCHNITT, dicke: KARTONSCHNITT } : f));
/**
 * Worauf das Alien zeigen kann: Möbel und alles, was gerade steht. Anders als beim Stoßen (`festmacher`) zählen auch Büsche und
 * Kartons, sonst griffe die Hand hinter ihnen auf den Boden. Für die Menschen (`ganz`) ist der Schuhkarton so hoch, wie er ist: Dort muss die Hand
 * über den Rand. Je Gerät einmal: Gemerkt wird die Liste zum letzten Stand.
 */
export function zeigeflaechen(ganz = false): (dinge: readonly DingStand[], menschen: readonly Punkt3[]) => readonly Flaeche[] {
  const fest = ganz ? MOEBELOBEN : MIT_SCHNITT;
  let da: readonly DingStand[] | null = null, liste = fest;
  return (dinge, menschen) => {
    if (dinge !== da) { da = dinge; liste = [...fest, ...dinge.filter((d) => d.lage === 'steht').map((d) => dingFlaeche(d.nr, d))]; }
    const oben = plattenUnter(menschen);
    return oben.length ? [...liste, ...oben] : liste;
  };
}
/** Auf eine Tischplatte zeigt nur, wer dort oben jemanden sieht, und nur in seiner Nähe (`ALIEN.umschau`, wie die Hand selbst). Sonst käme sie nie darunter. */
function plattenUnter(menschen: readonly Punkt3[]): Flaeche[] {
  return menschen.filter((m) => m.y > 1).flatMap((m) => HOCHPLATTEN.flatMap((p): Flaeche[] => {
    if (Math.abs(m.y - p.y) > KNAPP) return [];
    const [x0, x1] = [Math.max(p.x - p.b / 2, m.x - ALIEN.umschau), Math.min(p.x + p.b / 2, m.x + ALIEN.umschau)], [z0, z1] = [Math.max(p.z - p.t / 2, m.z - ALIEN.umschau), Math.min(p.z + p.t / 2, m.z + ALIEN.umschau)];
    return x0 < x1 && z0 < z1 ? [{ ...p, x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 }] : [];
  }));
}
/** Wer gerade springt, steht noch auf dem Tisch. */
const KNAPP = 1.5;
/** Worüber die Hand an dieser Stelle schwebt: Tisch, Schrank oder Boden, nie eine Wand. Die Flächen kommen aus dem Kern, die Höhe gilt im Bild. */
export const hoeheUnter = (p: Punkt, flaechen: readonly Flaeche[]): number => (obersteFlaeche(p.x, p.z, flaechen, Infinity)?.y ?? 0) - tiefe(p);
/**
 * Worauf ein Sehstrahl zuerst trifft, als Ort für die Hand. Wer auf den Tisch zeigt, meint den Tisch und nicht den Boden dahinter,
 * den eine einzige Ebene bei y = 0 träfe. In der Garage ist der Boden tiefer; dazwischen geht es in der Mauer schräg hinab, das trifft ein Halbieren genau genug.
 */
export function strahlAufArena(ort: Punkt3, r: Punkt3, flaechen: readonly Flaeche[]): Punkt | null {
  if (r.y > -1e-3) return null;
  const auf = (h: number): { t: number; x: number; z: number } => { const t = (h - ort.y) / r.y; return { t, x: ort.x + r.x * t, z: ort.z + r.z * t }; };
  let best = auf(0);
  if (best.t <= 0) return null;
  const unten = auf(-GARAGENTIEFE);
  if (tiefe(unten) > 0) {
    let [ueber, unter] = [best.t, unten.t];
    for (let i = 0; i < 14; i++) { const t = (ueber + unter) / 2, y = ort.y + r.y * t; if (y > -tiefe({ x: ort.x + r.x * t, z: ort.z + r.z * t })) ueber = t; else unter = t; }
    best = { t: unter, x: ort.x + r.x * unter, z: ort.z + r.z * unter };
  }
  for (const f of flaechen) {
    // Der Boden steht schon fest. Der vom Grundstück reicht im Kern unter der Garage hindurch: Zählte er, zeigte der Finger dort anderthalb Meter zu hoch.
    if (f.y <= 0) continue;
    const p = auf(f.y - tiefe(f));
    if (p.t > 0 && p.t < best.t && liegtUeber(f, p.x, p.z)) best = p;
  }
  return aufsGelaende(best);
}
