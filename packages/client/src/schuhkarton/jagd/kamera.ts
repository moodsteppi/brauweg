/**
 * Die zwei Kameras der Fangjagd. Nur Rechnen: kein three.js, kein Browser, damit jede Regel hier geprüft werden kann.
 *
 * Mensch: schräg von hinten und frei drehbar, sie schwenkt beim Laufen sanft nach. Vor Möbeln und Wänden hält sie an und rückt dafür näher an die
 * Figur (kameraarm.ts), aber nicht bis in den Nacken: Was dann noch zwischen ihr und der Figur steht, nimmt `freiblick.ts` weg.
 * Kommt das Alien nahe, zieht es den Blick sacht zu sich hin; wer selbst dreht, hat Vorrang, und solange sein Finger liegt, ganz allein.
 * Wer im Schuhkarton auf einer der Sachen steht, dem zeigt sie von selbst die nächste, auf die er springen muss.
 * Alien: folgt der Hand; wie breit ihr Bild ist, hängt am Seitenverhältnis. Herausgezoomt zeigt sie alle vier Zimmer.
 * Wackeln: Erschütterungen legen sich über beide.
 */
import { dingFlaeche, FEST, GRUND, HOCHPLATTEN, imKarton, INNEN, KARTONSACHEN, KARTONWAENDE, klemme, liegtUeber, obersteFlaeche } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingStand, Durchgang, Flaeche, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, FLITZER, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { freierArm } from './kameraarm';
import { KARTONSCHNITT } from './modelle/karton';

export interface Kameralage {
  ort: Punkt3;
  /** Blickrichtung wie bei den Figuren: 0 schaut nach +z, positiv nach +x. */
  gier: number;
  /** Bogenmaß, positiv schaut hinab. */
  neigung: number;
  /** Senkrechter Bildwinkel in Grad. */
  oeffnung: number;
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
export interface Figurenlage extends Punkt3 { winkel: number; tempo: number; faehrt?: boolean }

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
/** Tiefer als so viele Meter über dem Boden steht sie nie, sonst schaute sie von unten durch die Dielen. */
const LUFT = 0.45;
/** Unten im Tunnel schaut sie steil in den aufgeschnittenen Gang, sonst verdeckte dessen vordere Wand die Figur, und von weiter weg: Man läuft doppelt so schnell. */
const TUNNEL = { abstand: 8.2, hochkant: 9.4, neigung: 1.02, auge: 0.6 } as const, TUNNELWISCHEN = [-0.14, 0.4] as const;
/** Im Kleiderschrank schaut sie so steil in den Gang, dass sie über die Wäschestapel hinwegsieht: Man sieht, wo es weitergeht. `rate`: so schnell steht sie dort. */
const IRRGANG = { abstand: 5, hochkant: 6.2, neigung: 0.98, wischen: [-0.5, 0.35], rate: 5 } as const;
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
  /** Wohin der Spieler schaut; danach richtet sich auch der Stick. */
  gier = 0;
  /** So viel vom Bild ist links frei, 0 bis 1: Quer liegt beim Knacken rechts die Karte, und die Figur stünde genau dahinter. */
  platz = 1;
  private schwenk = 0;
  private zug = 0;
  /** Um so viel steiler oder flacher als von selbst. */
  private gewischt = 0;
  private ruhe = LANGE;
  private gehalten = false;
  private blick: Punkt3 | null = null;

  /** Neue Runde, oder die Figur steht plötzlich woanders. */
  neu(gier?: number): void {
    this.blick = null;
    this.ruhe = LANGE;
    this.gewischt = 0;
    this.schwenk = this.zug = 0;
    this.arm = null;
    this.ziel = null;
    if (gier !== undefined) this.gier = gier;
  }

  /** Wischen oder ziehen, in Bildpunkten. */
  drehe(dx: number, dy: number): void {
    // Was das Alien gedreht hat, gehört ab jetzt dem Finger: So springt nichts zurück, wenn er übernimmt.
    this.gier = kurz(this.gier + this.zug - dx * JE_PX);
    this.zug = 0;
    this.gewischt = klemme(this.gewischt + dy * JE_PX, WISCHEN_VON, WISCHEN_BIS);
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
  /** Wie schnell sie gerade fährt, geglättet, 0 bis 1. */
  private fahrt = 0;
  /** Die Sache im Schuhkarton, zu der es als Nächstes geht, und in welcher Richtung sie liegt. */
  private ziel: { ort: Punkt; gier: number } | null = null;

  /** Dreht zum nächsten Sprung. Steht man auf einer neuen Sache, gilt, was man auf der letzten gewischt hat, nicht mehr. */
  private zumSprung(dt: number, f: Figurenlage, sprung: Punkt | 'flug' | null): boolean {
    if (sprung === null) this.ziel = null; else if (sprung !== 'flug') {
      const weit = Math.hypot(sprung.x - f.x, sprung.z - f.z);
      if (sprung !== this.ziel?.ort && !this.gehalten) this.ruhe = LANGE;
      this.ziel = { ort: sprung, gier: weit > SPRUNG.nah ? Math.atan2(sprung.x - f.x, sprung.z - f.z) : this.ziel?.gier ?? this.gier };
    }
    if (!this.ziel) return false;
    const frei = klemme((this.ruhe - RUHE) / 0.6, 0, 1), rest = kurz(this.ziel.gier - this.gier);
    this.gier = kurz(this.gier + klemme(rest * (1 - Math.exp(-SPRUNG.straff * dt)), -SPRUNG.tempo * dt, SPRUNG.tempo * dt) * frei);
    this.gewischt = naehere(this.gewischt, SPRUNG.steiler, SPRUNG.straff * frei, dt);
    return true;
  }

  /** `seiten`: Breite durch Höhe des Bilds. `unten`: Die Figur ist im Tunnel. `fang`: das Alien in der Nähe. `sprung`: siehe `sprungziel`. `irrt`: Sie ist im Kleiderschrank. */
  bild(dt: number, f: Figurenlage, seiten = 2, unten = false, fang: Blickfang | null = null, sprung: Punkt | 'flug' | null = null, irrt = false): Kameralage & { figurZeigen: boolean } {
    this.ruhe = this.gehalten ? 0 : this.ruhe + dt;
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

    // Unter der Kellerluke bleibt sie über den Dielen, der Boden davor löst sich auf. Im Tunnel gibt es darüber nichts mehr.
    this.tief = this.blick ? naehere(this.tief, unten ? 1 : 0, 9, dt) : unten ? 1 : 0;
    this.irrt = this.blick ? naehere(this.irrt, irrt ? 1 : 0, IRRGANG.rate, dt) : irrt ? 1 : 0;
    const soll = { x: f.x, y: unten ? f.y + TUNNEL.auge : Math.max(f.y, 0) + AUGE, z: f.z }, b = this.blick;
    if (!b || Math.hypot(soll.x - b.x, soll.y - b.y, soll.z - b.z) > 4) this.blick = soll; else {
      b.x = naehere(b.x, soll.x, 18, dt);
      b.z = naehere(b.z, soll.z, 18, dt);
      // Die Höhe folgt träger: Beim Hüpfen soll die Figur springen und nicht das Zimmer.
      b.y = naehere(b.y, soll.y, 9, dt);
    }
    const auge = this.blick!, je = (oben: number, tief: number): number => oben + (tief - oben) * this.tief;
    const eng = (sonst: number, darin: number): number => sonst + (darin - sonst) * this.irrt;
    const weit = je(eng(ABSTAND + (ABSTAND_HOCHKANT - ABSTAND) * hoch + FAHRT.weiter * this.fahrt, IRRGANG.abstand + (IRRGANG.hochkant - IRRGANG.abstand) * hoch), TUNNEL.abstand + (TUNNEL.hochkant - TUNNEL.abstand) * hoch);
    const sonst = je(eng(NEIGUNG + (NEIGUNG_HOCHKANT - NEIGUNG) * hoch + this.gewischt, IRRGANG.neigung + klemme(this.gewischt, ...IRRGANG.wischen)), TUNNEL.neigung + klemme(this.gewischt, ...TUNNELWISCHEN)), gier = this.gier + this.zug;
    const nah = HERAN.nah + (HERAN.hochkant - HERAN.nah) * hoch, steil = (l: number): number => sonst + HERAN.steiler * (1 - klemme((l - nah) / (weit - nah), 0, 1));
    const bei = (l: number, neigung: number): Punkt3 => { const r = richtungAus(gier, neigung); return { x: auge.x - r.x * l, y: Math.max(LUFT, auge.y - r.y * l), z: auge.z - r.z * l }; };
    // Näher heran schaut sie steiler hinab, und dort kann wieder etwas anderes im Weg sein: Also noch einmal, bis es passt.
    let dahin = weit;
    for (let mal = 0; mal < 4; mal++) { const s = weit * freierArm(auge, bei(weit, steil(dahin))); if (s >= dahin) break; dahin = s; }
    // Im Tunnel und im Kleiderschrank schaut sie von oben hinein.
    const soweit = Math.max(nah, dahin + (weit - dahin) * Math.max(this.tief, this.irrt));
    this.arm = this.arm === null || !b ? soweit : naehere(this.arm, soweit, soweit < this.arm ? HERAN.hinein : HERAN.hinaus, dt);
    const neigung = steil(this.arm), ort = bei(this.arm, neigung);
    const oeffnung = menschOeffnung(seiten);
    // Nur der Blick schwenkt, die Kamera bleibt stehen: Was zwischen ihr und der Figur steht, ändert sich dadurch nicht. Der Stick auch nicht.
    const mitte = Math.min(0.5, this.platz - NEBEN_DER_KARTE / seiten);
    this.schwenk = naehere(this.schwenk, Math.atan((1 - 2 * mitte) * Math.tan((oeffnung * GRAD) / 2) * seiten), 7, dt);
    return {
      // Steht sie schon dicht über den Dielen, schaut sie trotzdem weiter hinauf: Das Alien ist elf Meter hoch.
      ort, gier: kurz(gier - this.schwenk), neigung, oeffnung,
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
/** Hochkant schaut die Übersicht steiler hinab: So wird das Haus im hohen Bild größer, und über dem Garten steht kein leerer Himmel. */
const STEIL = 1.28;
const MITTE = { x: (INNEN.x0 + INNEN.x1) / 2, z: (INNEN.z0 + INNEN.z1) / 2 } as const;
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
    z = zwischen(z, feld.z0 - bisZumRand(hoch, OBERKANTE + 1.2, 1), INNEN.z1 + 0.6 - bisZumRand(hoch, 0, -1));
    const folge = !this.gestellt ? Infinity : this.eng ? STICKFOLGE : 3.2;
    this.x = folge === Infinity ? x : naehere(this.x, x, folge, dt);
    this.z = folge === Infinity ? z : naehere(this.z, z, folge, dt);
    this.gestellt = true;
    this.weite = naehere(this.weite, this.uebersicht ? 1 : 0, 6, dt);

    const w = this.weite, steil = ALIEN_NEIGUNG + (STEIL - ALIEN_NEIGUNG) * hochkant(seiten), neigung = ALIEN_NEIGUNG + (steil - ALIEN_NEIGUNG) * w;
    const breitAlles = INNEN.x1 - INNEN.x0 + 2, hochAlles = (INNEN.z1 - INNEN.z0 + 2.6) * Math.sin(steil) + OBERKANTE * Math.cos(steil);
    const nah = breit / (2 * HALB * seiten), alles = Math.max(breitAlles / seiten, hochAlles), fern = klemme(alles / (2 * HALB) + 2, nah, WEITWEG);
    const d = nah + (fern - nah) * w, halb = HALB + (Math.max(HALB, oeffnungFuer(fern, seiten, steil)) - HALB) * w;
    const zx = this.x + (MITTE.x - this.x) * w, zz = this.z + (UEBERSICHT_Z - this.z) * w;
    return { ort: { x: zx, y: ZIELHOEHE + d * Math.sin(neigung), z: zz + d * Math.cos(neigung) }, gier: Math.PI, neigung, oeffnung: Math.atan(halb) / (GRAD / 2) };
  }
}
/** Wie weit der Rand des Bilds hinausdarf: Je näher die Hand einer Außenwand kommt, desto mehr vom Garten dahinter. */
function randUm(hand: Punkt): { x0: number; x1: number; z0: number } {
  const auf = (weg: number): number => klemme((RANDNAH - weg) / RANDNAH, 0, 1), je = (innen: number, aussen: number, weg: number): number => innen + (aussen - innen) * auf(weg);
  return { x0: je(INNEN.x0, GRUND.x0, hand.x - INNEN.x0), x1: je(INNEN.x1, GRUND.x1, INNEN.x1 - hand.x), z0: je(INNEN.z0, GRUND.z0, hand.z - INNEN.z0) };
}
/** Die vier Ecken des Hauses, wie sie aus der Übersicht gerade noch hineinmüssen. Vorn ist es der Kamera näher und deshalb breiter. */
function oeffnungFuer(d: number, seiten: number, neigung: number): number {
  const s = Math.sin(neigung), c = Math.cos(neigung);
  return Math.max(...[[0, INNEN.z1], [OBERKANTE, INNEN.z0]].map(([y, z]) => {
    const auf = y! - ZIELHOEHE, vor = z! - UEBERSICHT_Z, tief = d - auf * s - vor * c;
    return (Math.max(Math.abs(auf * c - vor * s), (INNEN.x1 - INNEN.x0) / 2 / seiten) * RAND) / tief;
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
/** Worüber die Hand an dieser Stelle schwebt: Tisch, Schrank oder Boden, nie eine Wand. */
export const hoeheUnter = (p: Punkt, flaechen: readonly Flaeche[]): number => obersteFlaeche(p.x, p.z, flaechen, Infinity)?.y ?? 0;
/**
 * Worauf ein Sehstrahl zuerst trifft, als Ort für die Hand. Wer auf den Tisch zeigt, meint den Tisch und nicht den Boden dahinter,
 * den eine einzige Ebene bei y = 0 träfe.
 */
export function strahlAufArena(ort: Punkt3, r: Punkt3, flaechen: readonly Flaeche[]): Punkt | null {
  if (r.y > -1e-3) return null;
  const auf = (h: number): { t: number; x: number; z: number } => { const t = (h - ort.y) / r.y; return { t, x: ort.x + r.x * t, z: ort.z + r.z * t }; };
  let best = auf(0);
  if (best.t <= 0) return null;
  for (const f of flaechen) {
    const p = auf(f.y);
    if (p.t > 0 && p.t < best.t && liegtUeber(f, p.x, p.z)) best = p;
  }
  return { x: klemme(best.x, GRUND.x0, GRUND.x1), z: klemme(best.z, GRUND.z0, GRUND.z1) };
}
