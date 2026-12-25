/**
 * Die zwei Kameras der Fangjagd. Nur Rechnen: kein three.js, kein Browser, damit jede Regel hier geprüft werden kann.
 *
 * Mensch: schräg von hinten und frei drehbar, sie schwenkt beim Laufen sanft nach. Wände halten sie nicht auf: Was zwischen ihr und
 * der Figur steht, nimmt `freiblick.ts` weg. In Räumen von fünf Metern stünde sie sonst ständig an einer Wand und kröche der Figur in
 * den Nacken.
 * Alien: folgt der Hand; wie breit ihr Bild ist, hängt am Seitenverhältnis. Herausgezoomt zeigt sie das ganze Haus.
 */
import { FEST, flaecheUnter, INNEN, klemme, liegtUeber, TISCH, WAENDE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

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

/** Was die Kamera von der eigenen Figur wissen muss. */
export interface Figurenlage extends Punkt3 { winkel: number; tempo: number }

const ABSTAND = 4.3;
/** Hochkant ist das Bild schmal; aus größerer Entfernung sieht man links und rechts genug. */
const ABSTAND_HOCHKANT = 5.4;
const AUGE = 1.1;
const NEIGUNG = 0.46;
/** Hochkant ist über und unter der Figur viel Platz: steiler, damit der Boden ihn füllt und nicht die Wand. */
const NEIGUNG_HOCHKANT = 0.64;
/** Gegen diese Lage zählt das senkrechte Wischen: hinab fast senkrecht, hinauf bis knapp über den Fußboden. */
const WISCHEN_VON = -0.55, WISCHEN_BIS = 0.7;
const JE_PX = 0.0058;
/** Nach dem Wischen bleibt der Blick erst einmal, wo man ihn hingestellt hat. */
const RUHE = 0.9;
/** Bogenmaß je Sekunde. Mehr, und wer nur zur Seite ausweicht, läuft im Kreis. */
const NACHSCHWENKEN = 1.05;
/** Tiefer als so viele Meter über dem Boden steht sie nie, sonst schaute sie von unten durch die Dielen. */
const LUFT = 0.45;
const OEFFNUNG = 60;
/** So breit (Grad) soll das Bild mindestens sein, und so weit darf es dafür senkrecht aufgehen. */
const MINDESTBREITE = 46, OEFFNUNG_HOECHSTENS = 80;
/** Näher am Kopf füllte die eigene Figur das Bild. */
export const FIGUR_VERBERGEN = 0.8;

const GRAD = Math.PI / 180;
/** 0 quer, 1 hochkant. Dazwischen (Tablet) gleitet es, sonst spränge das Bild beim Verkleinern eines Fensters. */
export const hochkant = (seiten: number): number => klemme((1.25 - seiten) / 0.6, 0, 1);

export class Menschkamera {
  /** Wohin der Spieler schaut; danach richtet sich auch der Stick. */
  gier = 0;
  /** Um so viel steiler oder flacher als von selbst. */
  private gewischt = 0;
  private ruhe = 1;
  private blick: Punkt3 | null = null;

  /** Neue Runde, oder die Figur steht plötzlich woanders. */
  neu(gier?: number): void {
    this.blick = null;
    this.ruhe = 1;
    this.gewischt = 0;
    if (gier !== undefined) this.gier = gier;
  }

  /** Wischen oder ziehen, in Bildpunkten. */
  drehe(dx: number, dy: number): void {
    this.gier = kurz(this.gier - dx * JE_PX);
    this.gewischt = klemme(this.gewischt + dy * JE_PX, WISCHEN_VON, WISCHEN_BIS);
    this.ruhe = 0;
  }

  /** `seiten`: Breite durch Höhe des Bilds. */
  bild(dt: number, f: Figurenlage, seiten = 2): Kameralage & { figurZeigen: boolean } {
    this.ruhe += dt;
    // Es fängt weich an, sonst risse es den Blick genau in dem Moment herum, in dem man ihn hingestellt hat.
    const frei = klemme((this.ruhe - RUHE) / 0.6, 0, 1), hoch = hochkant(seiten);
    // Der Sinus lässt sie in Ruhe, wenn man auf sie zuläuft: Sonst drehte sie sich mit, und aus Umkehren würde ein Kreis.
    if (f.tempo > 0.5) this.gier = kurz(this.gier + Math.sin(f.winkel - this.gier) * klemme(f.tempo / MENSCH.tempo, 0, 1) * NACHSCHWENKEN * frei * dt);

    // Im Kriechgang bleibt sie über den Dielen; der Boden davor löst sich auf.
    const soll = { x: f.x, y: Math.max(f.y, 0) + AUGE, z: f.z }, b = this.blick;
    if (!b || Math.hypot(soll.x - b.x, soll.y - b.y, soll.z - b.z) > 4) this.blick = soll; else {
      b.x = naehere(b.x, soll.x, 18, dt);
      b.z = naehere(b.z, soll.z, 18, dt);
      // Die Höhe folgt träger: Beim Hüpfen soll die Figur springen und nicht das Zimmer.
      b.y = naehere(b.y, soll.y, 9, dt);
    }
    const auge = this.blick!, l = ABSTAND + (ABSTAND_HOCHKANT - ABSTAND) * hoch;
    const neigung = klemme(NEIGUNG + (NEIGUNG_HOCHKANT - NEIGUNG) * hoch + this.gewischt, -0.1, 1.3), r = richtungAus(this.gier, neigung);
    const ort = { x: auge.x - r.x * l, y: Math.max(LUFT, auge.y - r.y * l), z: auge.z - r.z * l };
    const oeffnung = klemme((2 * Math.atan(Math.tan((MINDESTBREITE * GRAD) / 2) / seiten)) / GRAD, OEFFNUNG, OEFFNUNG_HOECHSTENS);
    return {
      ort, gier: this.gier, oeffnung,
      neigung: Math.atan2(ort.y - auge.y, Math.hypot(auge.x - ort.x, auge.z - ort.z)),
      figurZeigen: Math.hypot(ort.x - f.x, ort.y - f.y - 0.6, ort.z - f.z) > FIGUR_VERBERGEN,
    };
  }
}

// ---------------------------------------------------------------- Alien

const ALIEN_NEIGUNG = 0.98;
/** Eng und dafür weit weg: Die Hand ist fünf Meter hoch und füllte aus der Nähe das halbe Bild. */
const ALIEN_OEFFNUNG = 22;
/** So viele Meter ist das Bild breit. Hochkant weniger, sonst wären die Figuren kaum größer als ein Reiskorn. */
export const bildbreite = (seiten: number): number => klemme(9 + 4.2 * seiten, 11.5, 18);
/** Auf dieser Höhe gilt die Breite: Möbelhöhe, dort wird am meisten gegriffen. */
const ZIELHOEHE = 0.8;
/** So hoch wie die abgeschnittenen Wände, und etwas Garten darüber. */
const OBERKANTE = 1.2;
/** In diesem Teil des Bildes zieht die Hand die Kamera nicht mit. Ohne ihn liefe das Bild bei jedem Zucken los. */
const RUHEFELD = 0.42;
/** Senkrecht nach oben enger als nach unten: Die Hand schwebt über der Stelle, auf die sie zeigt, und soll mit ins Bild. */
const RUHE_OBEN = 0.2, RUHE_UNTEN = 0.5;
const HALB = Math.tan((ALIEN_OEFFNUNG * Math.PI) / 360);
/** Weiter weg steht sie auch in der Übersicht nicht, sonst stünde sie hinter der Zimmerwand. Hochkant geht dafür das Bild weiter auf. */
const WEITWEG = 60;
const MITTE = { x: (INNEN.x0 + INNEN.x1) / 2, z: (INNEN.z0 + INNEN.z1) / 2 } as const;

export class Alienkamera {
  uebersicht = false;
  private x: number = MITTE.x;
  private z: number = MITTE.z;
  private weite = 0;
  private gestellt = false;

  private haelt = false;

  neu(): void { this.gestellt = this.haelt = false; this.uebersicht = false; this.weite = 0; }
  /**
   * Bleibt stehen, bis die Hand wieder in ihrem Bild ist. Nach der Rückkehr liegt sie über dem Startraum, geschaut hat man aber
   * zuletzt woandershin.
   */
  halte(): void { this.haelt = this.gestellt; }

  bild(dt: number, hand: Punkt, seiten: number): Kameralage {
    const breit = bildbreite(seiten), hoch = breit / seiten, s = Math.sin(ALIEN_NEIGUNG), c = Math.cos(ALIEN_NEIGUNG);
    const halbB = (breit / 2) * RUHEFELD, halbT = hoch / 2 / s;
    let x = klemme(this.x, hand.x - halbB, hand.x + halbB), z = klemme(this.z, hand.z - halbT * RUHE_UNTEN, hand.z + halbT * RUHE_OBEN);
    if (this.haelt && x === this.x && z === this.z) this.haelt = false;
    if (this.haelt) { x = this.x; z = this.z; }
    // Der Rand hält sie an: Ein Streifen Garten bleibt sichtbar, mehr nicht.
    x = zwischen(x, INNEN.x0 - 0.8 + breit / 2, INNEN.x1 + 0.8 - breit / 2);
    z = zwischen(z, INNEN.z0 + (hoch / 2 - (OBERKANTE + 1.2 - ZIELHOEHE) * c) / s, INNEN.z1 + 0.6 - (hoch / 2 - ZIELHOEHE * c) / s);
    const folge = this.gestellt ? 3.2 : Infinity;
    this.x = folge === Infinity ? x : naehere(this.x, x, folge, dt);
    this.z = folge === Infinity ? z : naehere(this.z, z, folge, dt);
    this.gestellt = true;
    this.weite = naehere(this.weite, this.uebersicht ? 1 : 0, 6, dt);

    const w = this.weite, breitAlles = INNEN.x1 - INNEN.x0 + 2, hochAlles = (INNEN.z1 - INNEN.z0 + 2.6) * s + OBERKANTE * c;
    const nah = breit / (2 * HALB * seiten), alles = Math.max(breitAlles / seiten, hochAlles), fern = klemme(alles / (2 * HALB) + 2, nah, WEITWEG);
    const d = nah + (fern - nah) * w, halb = HALB + (Math.max(HALB, alles / (2 * (fern - 2))) - HALB) * w;
    const zx = this.x + (MITTE.x - this.x) * w, zz = this.z + (MITTE.z - 0.3 - this.z) * w;
    return { ort: { x: zx, y: ZIELHOEHE + d * s, z: zz + d * c }, gier: Math.PI, neigung: ALIEN_NEIGUNG, oeffnung: Math.atan(halb) / (GRAD / 2) };
  }
}
/** Passt der Bereich nicht hinein, gilt seine Mitte. */
const zwischen = (w: number, a: number, b: number): number => (a > b ? (a + b) / 2 : klemme(w, a, b));

/** Die Wände sind für das Alien abgeschnitten: Weder zeigt es auf ihre Oberkante, noch liegt die Hand darauf. */
const GREIFBAR = FEST.filter((f) => !WAENDE.includes(f));
const HOEHEN = [...new Set(GREIFBAR.map((f) => f.y))].sort((a, b) => b - a);
/** Worüber die Hand an dieser Stelle schwebt: Tisch, Schrank oder Boden, nie eine Wand. */
export const hoeheUnter = (p: Punkt): number => flaecheUnter(p.x, p.z, Infinity, GREIFBAR)?.y ?? 0;
/**
 * Worauf ein Sehstrahl zuerst trifft, als Ort für die Hand. Von oben nach unten: Wer auf den Tisch zeigt, meint den Tisch und nicht den
 * Boden dahinter, den eine einzige Ebene bei y = 0 träfe.
 */
export function strahlAufArena(ort: Punkt3, r: Punkt3): Punkt | null {
  if (r.y > -1e-3) return null;
  let boden: Punkt | null = null;
  for (const h of HOEHEN) {
    const t = (h - ort.y) / r.y;
    if (t <= 0) continue;
    const x = ort.x + r.x * t, z = ort.z + r.z * t;
    if (h > 0 && GREIFBAR.some((f) => f.y === h && liegtUeber(f, x, z))) return { x, z };
    boden = { x, z };
  }
  return boden && { x: klemme(boden.x, TISCH.x0, TISCH.x1), z: klemme(boden.z, TISCH.z0, TISCH.z1) };
}
