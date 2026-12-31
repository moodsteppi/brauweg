/**
 * BroLegends: die Fähigkeiten.
 *
 * Seit dem 14.12.2026 gibt es keine Champions mehr (Tom: Fähigkeiten-Draft mit Elementen, kern/elemente.ts): Jeder
 * Platz (Q, E, F, R = Ult) bietet fünf Fähigkeiten, eine je Element, und wer den Platz zum ersten Mal lernt, wählt
 * aus drei davon. Diese Datei ist der Katalog — jede Fähigkeit einmal, unter ihrer Kennung. Welche Fähigkeit auf
 * welchem Platz und in welchem Element liegt, steht in `VORRAT` (kern/elemente.ts). Was dort nicht steht (Eiswand,
 * Spiegeleis, Kaiserpinguin …), bleibt als Reserve im Katalog: samt Bild, Wirkung und Test, mit einer Zeile wieder
 * in einem Platz.
 *
 * Neun Stufen, neun Punkte, vier Fähigkeiten mit je drei Rängen: Alles ausbauen geht nicht — was man stärkt,
 * entscheidet jeder selbst. Die Ult gibt es ab Stufe 5, ihre Ränge 2 und 3 ab Stufe 7 und 9.
 */

import { t } from '../../../i18n';
import { einsetzen, tf } from '../../../i18n/einsetzen';
import { BEGLEITER, BISS_HEILT } from './begleiter';
import { type Zahlen, mitTexten, mitTextenJe, ziffern } from './texte';

/** Wie eine Fähigkeit gezielt wird. */
export type Zielart = 'richtung' | 'einheit' | 'punkt' | 'sofort';

export interface Faehigkeit {
  readonly id: string;
  readonly name: string;
  readonly zielart: Zielart;
  /** Reichweite in Metern (bei `sofort` 0). */
  readonly reichweite: number;
  /**
   * So weit kommt der Pinguin höchstens, wo die `reichweite` nur die Länge der Zielhilfe ist (Bauchrutscher: Der
   * Pfeil ist 10 m lang, die Rutsche bis zu 42 m). Nur für die Anzeige. Als Zahl geschrieben, weil kern/welt.ts diese
   * Datei holt und ein Rückweg ein Kreis wäre; `sprache.test.ts` rechnet sie nach.
   */
  readonly weg?: number;
  /** Radius des Wirkfelds am Ziel (für die Zielhilfe), 0 = keiner. */
  readonly radius: number;
  /**
   * Wirkzeit in Sekunden (Tom, 18.12.2026: „Die dürfen nicht alle instant sein … erst eine Animation, ein Kreis,
   * der sich bildet, und dann kommt der Schaden"). So lange holt der Pinguin aus, bevor die Fähigkeit wirkt; Ziel
   * oder Richtung stehen ab dem ersten Moment fest, der Gegner sieht die Ansage am Boden und kann ausweichen.
   * 0 = sofort (Schilde, Sprünge, Verwandlungen, zweite Tipps). Die Regeln stehen in kern/welt.ts (`WIRK`), die
   * Tabelle mit allen Begründungen in docs/BROLEGENDS.md.
   */
  readonly wirkzeit: number;
  /** Der Pinguin darf während der Wirkzeit weiterlaufen (Rundumschläge, die an ihm hängen). Sonst steht er. */
  readonly imLauf?: boolean;
  /** Abklingzeit je Rang in Sekunden. */
  readonly abkling: readonly [number, number, number];
  /** Schaden je Rang (0, wo die Fähigkeit keinen macht). */
  readonly schaden: readonly [number, number, number];
  /** Zweiter Wert je Rang: Betäubung, Heilung, Dauer oder Schild — je Fähigkeit, siehe `text`. */
  readonly wert: readonly [number, number, number];
  /** Kurzer Text für den Pfad (aus dem Wörterbuch); `{s}` wird der Schaden, `{w}` der zweite Wert. */
  readonly text: string;
  /**
   * Die festen Zahlen im Satz, auf jedem Rang gleich. Gerechnet wird mit ihnen nicht, das macht kern/welt.ts — wer
   * dort eine ändert, ändert sie auch hier (`sprache.test.ts` vergleicht, wo die Zahl zu haben ist).
   */
  readonly zahlen?: Zahlen;
  /** Farbe des Zeichens und des Knopfs. Das Zeichen selbst ist eine Zeichnung unter der Kennung (`Zeichen.tsx`) — keine Emojis. */
  readonly farbe: string;
  /** Welche Zustände die Fähigkeit auslöst (Kennungen aus `ZUSTAENDE`) — für Pfad und Infokarte. */
  readonly setzt: readonly Zustand[];
}

/**
 * Zustände (Tom, 08.12.2026: „wenn ich zappe, muss da stehen stunned"). Jeder steht als Wort über dem Pinguin,
 * solange er wirkt. Die Reihenfolge ist die der Anzeige: das Schlimmste zuerst.
 */
const ZUSTAND_DATEN = {
  schutzengel: { farbe: '#fff1b8' },
  betaeubt: { farbe: '#ffe94d' },
  stumm: { farbe: '#d59bff' },
  wurzel: { farbe: '#7fe3ff' },
  langsam: { farbe: '#9ad0ff', zahlen: { prozent: 40 } },
  unterkuehlt: { farbe: '#b8e6ff' },
  schwach: { farbe: '#c9a27a', zahlen: { prozent: 30 } },
  wund: { farbe: '#ff7a9a', zahlen: { prozent: 25 } },
  brennt: { farbe: '#ff8a3d' },
  geladen: { farbe: '#fff27a' },
  gefroren: { farbe: '#bfe9ff' },
  bann: { farbe: '#e8f7ff' },
  frosthand: { farbe: '#9fe3ff' },
  unsichtbar: { farbe: '#b99cff' },
  steinform: { farbe: '#d6b48a', zahlen: { prozent: 40 } },
} as const satisfies Record<string, { farbe: string; zahlen?: Zahlen }>;
export type Zustand = keyof typeof ZUSTAND_DATEN;
export interface Zustandsinfo {
  /** Das Schild über dem Pinguin. */
  readonly wort: string;
  readonly farbe: string;
  readonly text: string;
}
export const ZUSTAENDE: Readonly<Record<Zustand, Zustandsinfo>> = mitTextenJe<Zustand, { farbe: string; zahlen?: Zahlen }, 'wort' | 'text'>(ZUSTAND_DATEN, 'zustand', ['wort', 'text']);
export const ZUSTAND_REIHE = Object.keys(ZUSTAND_DATEN) as readonly Zustand[];

/**
 * Der Katalog. Herkunft: Zap und Blitz, das Glutfeld (Phoenix), die Eiswand zum Kaputtmachen (Sage) und das Eisloch
 * zum Zurückspringen (Chamber) aus der zweiten Fassung (08.12.2026), Schneeball bis Eiswirbel aus der dritten,
 * Bauchrutscher, Kopfnuss und Stampfer von Tom, der Rest aus der Zeit der Champions (12.12.2026). Seit den Elementen
 * (14.12.2026) neu: Feuerball, Flammensprung, Blitzsprung (Toms Idee: „ein Zap, bei dem man sich dorthin
 * teleportiert"); umgebaut: Felsspalt (war Bambushieb), Wurzelgriff (Zange), Steinhaut (Krabbenpanzer), Treibsand
 * (Mahlstrom), Meteor (Riesenbrocken), Donnerspeer (Eisharpune).
 *
 * **Kombos** sind Marken, die eine Fähigkeit setzt und eine andere ausnutzt (kern/welt.ts, `KOMBO`):
 * Zap lädt auf → der Blitz trifft Aufgeladene härter. Frostschock friert ein → Meteor und Lawine
 * treffen Gefrorene härter. Das Glutfeld setzt in Brand → Grundangriffe treffen Brennende härter.
 *
 * Name und Text stehen je Sprache in `i18n/<sprache>/brolegends-kern.ts` unter der Kennung.
 */
const KATALOG: readonly Omit<Faehigkeit, 'name' | 'text'>[] = [
  { id: 'zap', zielart: 'punkt', reichweite: 6.5, radius: 2.6, wirkzeit: 0.4, abkling: [9, 8.5, 8], schaden: [40, 58, 76], wert: [5, 5, 5], zahlen: { stun: 0.5 }, farbe: '#ffe94d', setzt: ['betaeubt', 'geladen'] },
  { id: 'feuerfeld', zielart: 'punkt', reichweite: 7, radius: 3.2, wirkzeit: 0.5, abkling: [14, 13, 12], schaden: [20, 28, 36], wert: [8, 12, 16], zahlen: { dauer: 4 }, farbe: '#ff8a3d', setzt: ['brennt'] },
  { id: 'eisloch', zielart: 'punkt', reichweite: 8, radius: 0, wirkzeit: 0, abkling: [10, 9, 8], schaden: [150, 210, 270], wert: [25, 30, 35], farbe: '#6fd0ff', setzt: [] },
  { id: 'feuerball', zielart: 'richtung', reichweite: 12, radius: 0, wirkzeit: 0.25, abkling: [6, 5.5, 5], schaden: [105, 150, 195], wert: [3, 3, 3], farbe: '#ff7a3d', setzt: ['brennt'] },
  { id: 'blitzsprung', zielart: 'punkt', reichweite: 9.5, radius: 2.4, wirkzeit: 0, abkling: [16, 15, 14], schaden: [50, 75, 100], wert: [5, 5, 5], farbe: '#ffe94d', setzt: ['betaeubt', 'geladen'] },
  { id: 'schneeball', zielart: 'richtung', reichweite: 14, radius: 0, wirkzeit: 0.25, abkling: [5.5, 5, 4.5], schaden: [120, 165, 210], wert: [2, 2.5, 3], farbe: '#dff3ff', setzt: ['langsam'] },
  { id: 'flossenhieb', zielart: 'sofort', reichweite: 0, radius: 4.5, wirkzeit: 0.25, imLauf: true, abkling: [7, 6.5, 6], schaden: [90, 130, 170], wert: [3, 3.5, 4], farbe: '#c9a27a', setzt: ['schwach'] },
  { id: 'blitz', zielart: 'richtung', reichweite: 13, radius: 0, wirkzeit: 0.4, abkling: [9, 8.5, 8], schaden: [90, 130, 170], wert: [60, 60, 60], farbe: '#fff27a', setzt: [] },
  { id: 'eiswand', zielart: 'punkt', reichweite: 8, radius: 3, wirkzeit: 0.5, abkling: [18, 16, 14], schaden: [0, 0, 0], wert: [400, 550, 700], zahlen: { dauer: 30 }, farbe: '#c9e9ff', setzt: [] },
  { id: 'frostschock', zielart: 'einheit', reichweite: 7, radius: 0, wirkzeit: 0.4, abkling: [12, 11, 10], schaden: [115, 160, 205], wert: [1.0, 1.3, 1.6], farbe: '#8fb8ff', setzt: ['betaeubt', 'gefroren'] },
  { id: 'maulsperre', zielart: 'punkt', reichweite: 9.5, radius: 3, wirkzeit: 0.5, abkling: [15, 14, 13], schaden: [50, 75, 100], wert: [1.8, 2.2, 2.6], farbe: '#d59bff', setzt: ['stumm'] },
  { id: 'spiegeleis', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [18, 16, 14], schaden: [60, 90, 120], wert: [3, 3.5, 4], farbe: '#e8f7ff', setzt: ['bann'] },
  { id: 'rutscher', zielart: 'richtung', reichweite: 10, weg: 42, radius: 0, wirkzeit: 0, abkling: [16, 15, 14], schaden: [90, 130, 170], wert: [0.6, 0.8, 1], zahlen: { dauer: 4 }, farbe: '#9ad0ff', setzt: ['betaeubt'] },
  { id: 'meteor', zielart: 'punkt', reichweite: 12, radius: 4.5, wirkzeit: 0.5, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [0.6, 0.6, 0.6], zahlen: { brand: 3, mehr: 35 }, farbe: '#ff6a3d', setzt: ['betaeubt', 'brennt'] },
  { id: 'lawine', zielart: 'richtung', reichweite: 16, radius: 0, wirkzeit: 0.6, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [4, 4, 4], zahlen: { mehr: 35 }, farbe: '#ffffff', setzt: [] },
  { id: 'kaiser', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [60, 55, 50], schaden: [0, 0, 0], wert: [250, 400, 550], zahlen: { dauer: 8 }, farbe: '#ffe27a', setzt: [] },
  { id: 'donnerspeer', zielart: 'richtung', reichweite: 22, radius: 0, wirkzeit: 0.6, abkling: [50, 45, 40], schaden: [200, 280, 360], wert: [1.5, 1.8, 2.1], zahlen: { wund: 5 }, farbe: '#fff27a', setzt: ['wurzel', 'wund'] },
  { id: 'wirbel', zielart: 'sofort', reichweite: 0, radius: 5.5, wirkzeit: 0.5, imLauf: true, abkling: [50, 45, 40], schaden: [125, 175, 225], wert: [5, 5, 5], farbe: '#a9e4ff', setzt: ['langsam'] },
  // ---- Aus der Zeit der Champions (12.12.2026). Kopfnuss und Stampfer hat Tom für die Giraffe genannt, den Haken für
  //      die Krabbe; seit den Elementen gehören Kopfnuss und Stampfer zum Element Tier. ----
  { id: 'kopfnuss', zielart: 'richtung', reichweite: 11, radius: 0, wirkzeit: 0.3, abkling: [9, 8.5, 8], schaden: [80, 115, 150], wert: [0.7, 0.9, 1.1], farbe: '#f2c14e', setzt: ['betaeubt'] },
  { id: 'halsschwung', zielart: 'richtung', reichweite: 6, radius: 0, wirkzeit: 0.3, abkling: [10, 9, 8], schaden: [80, 115, 150], wert: [3, 3.5, 4], zahlen: { langsam: 1.5 }, farbe: '#e0a03a', setzt: ['langsam'] },
  { id: 'galopp', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [14, 13, 12], schaden: [40, 60, 80], wert: [3, 3.5, 4], zahlen: { mehr: 40, langsam: 1.5 }, farbe: '#ffd98a', setzt: ['langsam'] },
  { id: 'stampfer', zielart: 'sofort', reichweite: 0, radius: 8, wirkzeit: 0.9, abkling: [55, 50, 45], schaden: [200, 280, 360], wert: [1, 1.25, 1.5], farbe: '#ffb14a', setzt: ['betaeubt'] },
  { id: 'felsspalt', zielart: 'richtung', reichweite: 9, radius: 0, wirkzeit: 0.35, abkling: [7, 6.5, 6], schaden: [75, 110, 145], wert: [1.5, 1.75, 2], farbe: '#c49a6c', setzt: ['langsam'] },
  { id: 'flammensprung', zielart: 'punkt', reichweite: 8, radius: 3, wirkzeit: 0, abkling: [13, 12, 11], schaden: [70, 100, 130], wert: [3, 3, 3], farbe: '#ff9a4a', setzt: ['brennt'] },
  { id: 'bambussnack', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [16, 15, 14], schaden: [70, 100, 130], wert: [60, 90, 120], zahlen: { dauer: 4 }, farbe: '#6fbf73', setzt: [] },
  { id: 'riesenpanda', zielart: 'sofort', reichweite: 0, radius: 5, wirkzeit: 0.4, abkling: [55, 50, 45], schaden: [90, 130, 170], wert: [200, 320, 440], zahlen: { dauer: 8, langsam: 2 }, farbe: '#ffe27a', setzt: ['langsam'] },
  { id: 'haken', zielart: 'richtung', reichweite: 12, radius: 0, wirkzeit: 0.35, abkling: [10, 9, 8], schaden: [80, 115, 150], wert: [0.4, 0.5, 0.6], farbe: '#d6a46a', setzt: ['betaeubt'] },
  { id: 'wurzelgriff', zielart: 'einheit', reichweite: 6, radius: 0, wirkzeit: 0.4, abkling: [11, 10, 9], schaden: [70, 105, 140], wert: [1, 1.3, 1.6], zahlen: { schwach: 3 }, farbe: '#8fbf5a', setzt: ['wurzel', 'schwach'] },
  // ---- Seit Toms Wunsch nach mehr Abwechslung (14.12.2026): Entzünden („etwas in Richtung Ignite") und der
  //      Wirbelsturm (sein Strudel, der alles auf einen Fleck zieht). ----
  { id: 'entzuenden', zielart: 'einheit', reichweite: 6.5, radius: 0, wirkzeit: 0.25, abkling: [12, 11, 10], schaden: [150, 210, 270], wert: [5, 5, 5], farbe: '#ff5a1f', setzt: ['brennt'] },
  { id: 'wirbelsturm', zielart: 'punkt', reichweite: 10, radius: 5.5, wirkzeit: 0.8, abkling: [55, 50, 45], schaden: [150, 220, 290], wert: [1, 1.25, 1.5], zahlen: { sog: 1.2 }, farbe: '#d9e36a', setzt: ['betaeubt'] },
  { id: 'steinhaut', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [18, 16, 14], schaden: [80, 120, 160], wert: [3, 3.5, 4], farbe: '#d8b98a', setzt: ['bann'] },
  { id: 'treibsand', zielart: 'punkt', reichweite: 9, radius: 5, wirkzeit: 0.7, abkling: [55, 50, 45], schaden: [65, 95, 125], wert: [4, 4, 4], farbe: '#d9b26a', setzt: ['langsam'] },
  // ---- Dunkel, das sechste Element (Toms neunte Runde, 14.12.2026: „dunkle Magie … Leben ziehen. So ein Strahl,
  //      den man Point-and-Click auf den Gegner machen kann … wie so ein Dementor"). ----
  { id: 'seelenstrahl', zielart: 'einheit', reichweite: 8, radius: 0, wirkzeit: 0.25, abkling: [7, 6.5, 6], schaden: [155, 220, 285], wert: [2, 2, 2], zahlen: { weit: 11 }, farbe: '#a77bff', setzt: [] },
  { id: 'fluch', zielart: 'einheit', reichweite: 8, radius: 0, wirkzeit: 0.3, abkling: [11, 10, 9], schaden: [105, 150, 195], wert: [2.5, 3, 3.5], farbe: '#8a5cff', setzt: ['wund', 'schwach'] },
  { id: 'schattenschritt', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [14, 13, 12], schaden: [0, 0, 0], wert: [1.5, 2, 2.5], farbe: '#7d6bb0', setzt: ['unsichtbar'] },
  { id: 'seelenernte', zielart: 'einheit', reichweite: 7, radius: 0, wirkzeit: 0.5, abkling: [50, 45, 40], schaden: [320, 450, 580], wert: [1.5, 1.5, 1.5], farbe: '#c49bff', setzt: ['wurzel'] },
  // ---- Begleiter (Tom, 19.12.2026: „verrücktere Sachen … kleine Minions … Dinge mit Tieren, dass man Dinge spawnen
  //      kann"). Die Zahlen der Begleiter selbst stehen in kern/begleiter.ts. ----
  { id: 'wurzelbrut', zielart: 'punkt', reichweite: 8, radius: 3, wirkzeit: 0.6, abkling: [18, 17, 16], schaden: [45, 70, 95], wert: [1, 1.2, 1.4], zahlen: { dauer: BEGLEITER.krabbe.dauer }, farbe: '#8fbf5a', setzt: ['wurzel'] },
  { id: 'moewen', zielart: 'sofort', reichweite: 0, radius: 6, wirkzeit: 0.3, imLauf: true, abkling: [18, 17, 16], schaden: [22, 31, 40], wert: [BEGLEITER.moewe.dauer, BEGLEITER.moewe.dauer, BEGLEITER.moewe.dauer], farbe: '#c9a27a', setzt: [] },
  { id: 'schneemann', zielart: 'punkt', reichweite: 6, radius: 0, wirkzeit: 0.5, abkling: [20, 19, 18], schaden: [24, 34, 44], wert: [BEGLEITER.schneemann.dauer, BEGLEITER.schneemann.dauer, BEGLEITER.schneemann.dauer], farbe: '#6fd0ff', setzt: ['langsam'] },
  { id: 'irrlichter', zielart: 'sofort', reichweite: 0, radius: 4.5, wirkzeit: 0.3, imLauf: true, abkling: [16, 15, 14], schaden: [55, 80, 105], wert: [BEGLEITER.irrlicht.dauer, BEGLEITER.irrlicht.dauer, BEGLEITER.irrlicht.dauer], zahlen: { brand: BEGLEITER.irrlicht.brand }, farbe: '#ff8a3d', setzt: ['brennt'] },
  { id: 'fledermaeuse', zielart: 'richtung', reichweite: 9, radius: 0, wirkzeit: 0.3, abkling: [9, 8.5, 8], schaden: [70, 100, 130], wert: [BISS_HEILT * 100, BISS_HEILT * 100, BISS_HEILT * 100], farbe: '#a77bff', setzt: [] },
];
export const FAEHIGKEITEN: readonly Faehigkeit[] = KATALOG.map((f) => mitTexten(f, `faehigkeit.${f.id}`, ['name', 'text'], f.zahlen));

const NACH_ID = new Map(FAEHIGKEITEN.map((f, i) => [f.id, i] as const));

/** Die Fähigkeit unter einer Kennung. */
export function faehigkeitPer(id: string | undefined): Faehigkeit | null {
  return FAEHIGKEITEN[NACH_ID.get(id ?? '') ?? -1] ?? null;
}

/** Nummer einer Fähigkeit im Katalog — so reist sie durch Ereignisse und Funk. */
export const faehigkeitNr = (id: string): number => NACH_ID.get(id) ?? -1;

/** Die Fähigkeit auf einem Platz (0–3) — `kit` hält je Platz die Kennung, `''` = noch nicht gewählt. */
export function faehigkeit(h: { readonly kit: readonly string[] }, platz: number): Faehigkeit | null {
  return faehigkeitPer(h.kit[platz]);
}

/** Vier Plätze: Q, E, F und die Ult auf R. */
export const PLAETZE = 4;
export const PLATZ_ULT = 3;
/** Ab welcher Stufe ein Platz zu haben ist. */
export const PLATZ_AB = [1, 1, 1, 5] as const;
/** Die Ult: Rang 1, 2 und 3 gibt es ab diesen Stufen. */
export const ULT_AB = [5, 7, 9] as const;
/** Die Tasten am Rechner. W gehört zum Laufen (WASD), darum F statt W; R ist die Ult wie beim Vorbild. */
export const PLATZ_TASTE = ['Q', 'E', 'F', 'R'] as const;
/** Getter statt fester Wörter: Der Name folgt der Sprache, auch wenn sie im Spiel wechselt. */
export const PLATZ_NAMEN: Readonly<Record<number, string>> = {
  get 0() {
    return t('brolegends.kern.platz.1');
  },
  get 1() {
    return t('brolegends.kern.platz.2');
  },
  get 2() {
    return t('brolegends.kern.platz.3');
  },
  get 3() {
    return t('brolegends.kern.platz.4');
  },
};
export const RANG_MAX = 3;

/** Ab welcher Stufe der nächste Rang eines Platzes zu haben ist (der Rang, den man schon hat, zählt mit). */
export function rangAb(platz: number, rang: number): number {
  return platz === PLATZ_ULT ? (ULT_AB[rang] ?? 99) : PLATZ_AB[platz] ?? 99;
}

/** Die Meter, die als Reichweite angezeigt werden: der Weg, sonst der Umkreis (`sofort`), sonst die Reichweite. */
export const angezeigteWeite = (f: Pick<Faehigkeit, 'weg' | 'zielart' | 'radius' | 'reichweite'>): number => f.weg ?? (f.zielart === 'sofort' ? f.radius : f.reichweite);

/** Reichweite in Worten — Tom, 08.12.2026: „manche weiter, manche nur kürzer". */
export function reichweiteWort(f: Faehigkeit): string {
  const r = angezeigteWeite(f);
  if (r <= 0) return t('brolegends.kern.weite.selbst');
  const n = ziffern(r);
  if (r < 6) return tf('brolegends.kern.weite.nah', { n });
  if (r < 9) return tf('brolegends.kern.weite.kurz', { n });
  if (r < 13.5) return tf('brolegends.kern.weite.mittel', { n });
  if (r < 18) return tf('brolegends.kern.weite.weit', { n });
  return tf('brolegends.kern.weite.sehrWeit', { n });
}

/** Die Wirkzeit in Worten — für die Karten neben Reichweite und Abklingzeit: „sofort" oder „0,4 s Wirkzeit". */
export function wirkzeitWort(f: Faehigkeit): string {
  return f.wirkzeit <= 0 ? t('brolegends.kern.sofort') : tf('brolegends.kern.wirkzeit', { n: ziffern(f.wirkzeit) });
}

/** Der Text einer Fähigkeit mit den Zahlen eines Rangs (1–3). */
export function beschreibe(f: Faehigkeit, rang: number): string {
  const i = Math.min(RANG_MAX, Math.max(1, rang)) - 1;
  return einsetzen(f.text, { s: ziffern(f.schaden[i]!), w: ziffern(f.wert[i]!) });
}
