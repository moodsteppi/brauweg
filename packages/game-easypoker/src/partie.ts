/**
 * Spielzustand und Regeln von Easy Poker.
 *
 * Texas Hold'em fuer zwei bis sechs Sitze, auf das Noetigste eingedampft:
 * zwei Handkarten, fuenf Gemeinschaftskarten, vier Setzrunden — und genau
 * VIER Schaltflaechen, weil eine Setzleiste mit Schieberegler auf einem Handy
 * niemand bedient. Wie viel ein Erhoehen kostet, rechnet deshalb dieses
 * Modul aus und schickt den Betrag mit der erlaubten Aktion mit (siehe
 * `erlaubteZuege`).
 *
 * Reine Logik: kein Netz, keine Datenbank, keine Uhr, kein Zufall ausser dem
 * uebergebenen Seed (game-api, Grundsatz 1). Auch die Pause zwischen zwei
 * Haenden misst dieses Modul NICHT selbst — es meldet nur ihre Dauer, und die
 * Plattform ruft danach `beendePause` (wie bei Mememory).
 */

import {
  type Bewertung,
  type Karte,
  besteHand,
  erstelleBlatt,
  vergleicheHaende,
} from './karten.js';
import { type BlackjackWert, blackjackWert, vergleicheBlackjack } from './blackjack.js';
import { type EasyPokerRegeln, type PokerModus, TAUSCH_MAX, modusVon } from './regeln.js';

// ---------------------------------------------------------------------------
// Zufall
// ---------------------------------------------------------------------------

/**
 * Der Zufallsgenerator steht hier noch einmal, obwohl die anderen Spielmodule
 * denselben haben. Aus demselben Grund wie dort: Ein Spielmodul ist eine
 * eigenstaendige Bibliothek. Wanderte der Generator in ein gemeinsames Paket,
 * aenderte eine Verbesserung dort jede gespeicherte Partie.
 */
export type Saat = number | string;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sfc32(a: number, b: number, c: number, d: number): () => number {
  return function () {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

function worte(hex: string): [number, number, number, number] {
  const sauber = hex.replace(/[^0-9a-f]/gi, '').padEnd(32, '0').slice(0, 32);
  return [
    Number.parseInt(sauber.slice(0, 8), 16) >>> 0,
    Number.parseInt(sauber.slice(8, 16), 16) >>> 0,
    Number.parseInt(sauber.slice(16, 24), 16) >>> 0,
    Number.parseInt(sauber.slice(24, 32), 16) >>> 0,
  ];
}

/**
 * Eine Zahl ist ein 32-Bit-Seed: gut fuer Tests, zu klein fuer den Ernstfall.
 * Wer seine eigenen Karten sieht, koennte 2^32 Seeds durchprobieren und
 * danach jede Karte des Gegners kennen. Im Betrieb kommt deshalb die Hexkette
 * vom Server.
 */
export function baueZufall(saat: Saat): () => number {
  if (typeof saat === 'number') return mulberry32(saat);
  const [a, b, c, d] = worte(saat);
  const zufall = sfc32(a, b, c, d);
  for (let i = 0; i < 12; i++) zufall();
  return zufall;
}

/**
 * Der Zufall EINER Hand.
 *
 * Anders als beim Memory wird hier mehrfach gegeben, und jede Gabe braucht
 * ihren eigenen Strom. Die Handnummer steht dabei VORNE: `worte()` liest die
 * ersten 32 Hexzeichen, eine hinten angehaengte Nummer fiele bei einer langen
 * Basis stillschweigend heraus — und dann bekaeme jede Hand dieselben Karten.
 */
function handZufall(saat: Saat, handNr: number): () => number {
  if (typeof saat === 'number') return mulberry32((saat + Math.imul(handNr, 0x9e3779b1)) >>> 0);
  return baueZufall(handNr.toString(16).padStart(8, '0') + saat);
}

/**
 * Fisher-Yates, von hinten nach vorne.
 *
 * Ausgeschrieben und nicht ueber `sort(() => zufall() - 0.5)`: Ein
 * Vergleichszufall mischt nicht gleichverteilt, und das Ergebnis haengt an
 * der Sortierung der Laufzeitumgebung.
 */
function mische<T>(liste: readonly T[], zufall: () => number): T[] {
  const kopie = [...liste];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    const merk = kopie[i]!;
    kopie[i] = kopie[j]!;
    kopie[j] = merk;
  }
  return kopie;
}

// ---------------------------------------------------------------------------
// Zustand
// ---------------------------------------------------------------------------

/**
 * Abschnitte einer Hand. Five Card Draw nutzt `preflop` fuer die erste
 * Setzrunde (dort heisst sie nur anders — Blinds und Reihenfolge sind
 * dieselben), danach `tausch` (keine Setzrunde: jeder tauscht einmal) und
 * `nachTausch` fuer die zweite Setzrunde.
 */
export type Strasse = 'preflop' | 'flop' | 'turn' | 'river' | 'tausch' | 'nachTausch' | 'ziehen' | 'nachfrage' | 'mischen';

/** Reihenfolge der Abschnitte je Modus. Eine Stelle, damit nichts auseinanderlaeuft. */
const STRASSEN: Readonly<Record<PokerModus, readonly Strasse[]>> = {
  holdem: ['preflop', 'flop', 'turn', 'river'],
  fuenf: ['preflop', 'tausch', 'nachTausch'],
  // Die Ziehphase steht nicht in der Reihe: Sie schiebt sich zwischen das
  // Aufdecken des Flops und dessen Setzrunde (siehe `schliesseStrasse`).
  blackjack: ['preflop', 'flop', 'turn', 'river'],
  ghost: ['preflop', 'flop', 'turn', 'river'],
  // Das Mischen kommt vor der ersten Setzrunde und steht deshalb nicht in der Reihe (siehe `gibHand`).
  shuffle: ['preflop', 'flop', 'turn', 'river'],
};

/** Wie viele Karten am Anfang einer Strasse aufgedeckt werden. */
const NEUE_BRETTKARTEN: Readonly<Record<Strasse, number>> = {
  preflop: 0,
  flop: 3,
  turn: 1,
  river: 1,
  tausch: 0,
  nachTausch: 0,
  ziehen: 0,
  nachfrage: 0,
  mischen: 0,
};

/** Handkarten je Modus. */
const HANDKARTEN: Readonly<Record<PokerModus, number>> = { holdem: 2, fuenf: 5, blackjack: 2, ghost: 2, shuffle: 2 };

export type Aktionsart = 'passen' | 'schieben' | 'mitgehen' | 'setzen' | 'tauschen' | 'ziehen' | 'stehen' | 'nochEine' | 'weiter';

/**
 * Was ein Spieler tun kann.
 *
 * `betrag` ist immer das, was den eigenen Stapel VERLAESST — nicht der
 * Zieleinsatz. Der Bildschirm kann ihn damit ohne Rechnung auf den Knopf
 * schreiben ("Call 12"), und weil er mit der Aktion zurueckkommt, prueft der
 * Server ihn gegen seine eigene Rechnung: Ein manipulierter Client erhoeht
 * nicht um einen Betrag seiner Wahl.
 */
export type EasyPokerAktion =
  | { readonly typ: 'passen' }
  | { readonly typ: 'schieben' }
  | { readonly typ: 'mitgehen'; readonly betrag: number }
  /**
   * `betrag` ist der Vorschlag des Servers; `min`/`max` stecken die Spanne
   * ab, in der der Spieler den Betrag selbst waehlen darf (Mindest-Erhoehung
   * bis all-in). Beide stehen nur in `legalActions` — die zurueckkommende
   * Aktion traegt allein den gewaehlten `betrag`, und der wird gegen die
   * Spanne geprueft.
   */
  | { readonly typ: 'setzen'; readonly betrag: number; readonly min?: number; readonly max?: number }
  /**
   * Five Card Draw: diese Karten (Kennungen aus der eigenen Hand) abwerfen und
   * ebenso viele neue ziehen. Leer heisst "keine tauschen". `legalActions`
   * zaehlt alle erlaubten Auswahlen auf (hoechstens 26 bei fuenf Karten und
   * drei Tauschkarten) — der Bildschirm stellt die Auswahl trotzdem selbst
   * zusammen, geprueft wird sie hier.
   */
  | { readonly typ: 'tauschen'; readonly karten: readonly number[] }
  /**
   * Blackjack-Poker, Ziehphase nach dem Flop: eine verdeckte Karte ziehen
   * bzw. stehen bleiben. Alle ziehen GLEICHZEITIG — erlaubt ist das jedem,
   * der noch in der Hand ist und nicht steht, nicht nur `currentActor`
   * (dieselbe Lage wie bei Eiland, siehe CLAUDE.md).
   */
  | { readonly typ: 'ziehen' }
  | { readonly typ: 'stehen' }
  /**
   * Ghost Hold'em, Partie-Ende mit liegendem Geisterpot: „Noch eine Runde?"
   * Alle Sitze mit Jetons antworten gleichzeitig.
   */
  | { readonly typ: 'nochEine'; readonly ja: boolean }
  /**
   * Shuffle-Poker: „Weiter" — ich habe meine Karten gesehen. Sind alle
   * weiter (oder ist die Frist um), wird gemischt.
   */
  | { readonly typ: 'weiter' }
  /**
   * Anzeigename fuer dieses Spiel. Kein Spielzug: steht nicht in
   * `legalActions`, aendert weder Zugrecht noch Jetons und ist deshalb auch
   * waehrend der Schaupause erlaubt.
   */
  | { readonly typ: 'name'; readonly name: string };

export const NAME_MAX = 16;

/**
 * Saeubert einen selbstgewaehlten Namen.
 *
 * Er wird dem Gegner angezeigt, kommt also aus einem fremden Browser.
 * Steuerzeichen und Laenge werden hier begrenzt und nicht erst im Client: Ein
 * zweiter Client (oder ein Skript) haelt sich nicht an die Feldlaenge.
 */
export function saeubereName(roh: string): string {
  const sichtbar = [...roh].filter((zeichen) => {
    const code = zeichen.codePointAt(0) ?? 0;
    // Ausgeschriebene Bereiche statt einer Zeichenklasse: Steuerzeichen in
    // einem Quelltext zu SCHREIBEN ist genau der Fehler, den diese Funktion
    // verhindern soll.
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return false;
    // Nullbreiten- und Richtungszeichen: ein Name aus lauter davon sieht aus
    // wie ein leerer Platz, und ein Umbruch zerlegt die Anzeige.
    if (code >= 0x200b && code <= 0x200f) return false;
    if (code >= 0x2028 && code <= 0x202e) return false;
    return code !== 0xfeff;
  });
  // Ueber Codepunkte schneiden, nicht ueber UTF-16-Einheiten: Ein halbiertes
  // Emoji ist ein kaputtes Zeichen.
  return sichtbar.slice(0, NAME_MAX).join('').trim();
}

/** Was zuletzt am Tisch passiert ist — nur zur Anzeige. */
export interface LetzteAktion {
  readonly sitz: number;
  readonly art: Aktionsart;
  /** Was den Stapel verlassen hat. Bei `schieben`, `passen` und `tauschen` null. */
  readonly betrag: number | null;
  /** Nur bei `tauschen`: wie viele Karten. Die Zahl sieht jeder, die Karten nicht. */
  readonly anzahl?: number;
}

/** Ausgang einer Hand. Liegt waehrend der Schaupause an der Partie. */
export interface HandErgebnis {
  /**
   * Sitze, die mindestens einen umkaempften Topf gewonnen haben.
   * Bei geteiltem Topf mehrere; wer nur ungerufene Jetons zurueckbekommt,
   * steht nicht hier.
   */
  readonly gewinner: readonly number[];
  /** Alle bis auf einen haben aufgegeben — dann werden keine Karten gezeigt. */
  readonly durchAufgabe: boolean;
  readonly topf: number;
  /** Handkarten, die offen gezeigt werden. Bei Aufgabe leer. */
  readonly gezeigt: Readonly<Record<number, readonly Karte[]>>;
  /** Die gewertete Fuenferkombination je Sitz. Bei Aufgabe leer. */
  readonly bewertung: Readonly<Record<number, Bewertung>>;
  /** Was diese Hand je Sitz eingebracht hat, Einsaetze schon abgezogen. */
  readonly gewinn: Readonly<Record<number, number>>;
  /**
   * Blackjack-Poker beim Zeigen: Wert je Sitz (mit den gezogenen Karten, die
   * jetzt offen liegen) und wer welche Haelfte gewonnen hat. Fehlt bei den
   * anderen Modi und bei einer Aufgabe.
   */
  readonly blackjack?: {
    readonly werte: Readonly<Record<number, BlackjackWert>>;
    readonly gezogen: Readonly<Record<number, readonly Karte[]>>;
    readonly pokerSieger: readonly number[];
    readonly blackjackSieger: readonly number[];
  };
  /**
   * Ghost Hold'em: das Duell des Gewinners gegen den Geist. `ausgang` gilt
   * fuer den Haupttopf; bei Nebentoepfen duelliert sich deren Gewinner
   * genauso, die Summe steht in `uebertragNeu`.
   */
  readonly geist?: {
    readonly karten: readonly Karte[];
    readonly bewertung: Bewertung;
    /** Wer gegen den Geist angetreten ist (Gewinner des Haupttopfs). */
    readonly gegen: readonly number[];
    readonly ausgang: 'spieler' | 'geist' | 'gleich';
    /** Was aus der vorigen Hand im Topf lag. */
    readonly uebertragVorher: number;
    /** Was jetzt in die naechste Hand wandert. */
    readonly uebertragNeu: number;
  };
}

export interface EasyPokerPartie {
  readonly regeln: EasyPokerRegeln;
  /**
   * Zufallsbasis. Verlaesst dieses Modul NIE — wer sie hat, kennt jede
   * kuenftige Hand. Deshalb steht sie in keiner Sicht (siehe sicht.ts).
   */
  readonly saat: Saat;
  readonly handMax: number;
  /** Laufende Hand, ab 1. */
  readonly handNr: number;
  /** Abgeschlossene Haende — Grundlage der Erfahrungspunkte. */
  readonly abgeschlossen: number;
  /** Sitz mit dem Knopf. Zu dritt und mehr zahlt LINKS davon den kleinen Blind. */
  readonly geber: number;
  /** Wer in DIESER Hand den kleinen Blind gestellt hat. */
  readonly kleinerSitz: number;
  /** Wer in DIESER Hand den grossen Blind gestellt hat. */
  readonly grosserSitz: number;
  /** Jetons HINTER dem laufenden Einsatz. */
  readonly jetons: Readonly<Record<number, number>>;
  readonly hand: Readonly<Record<number, readonly Karte[]>>;
  readonly brett: readonly Karte[];
  /** Rest des Gebens. Daraus kommen Flop, Turn und River. */
  readonly reststapel: readonly Karte[];
  readonly strasse: Strasse;
  /** Einsatz in DIESER Strasse. Am Strassenende wandert er in den Topf. */
  readonly einsatz: Readonly<Record<number, number>>;
  /**
   * Was jeder Sitz in DIESER Hand insgesamt in den Topf gelegt hat
   * (abgeschlossene Strassen). Grundlage der Nebentoepfe.
   */
  readonly beitrag: Readonly<Record<number, number>>;
  readonly topf: number;
  readonly dran: number | null;
  /** Wer seit der letzten Erhoehung schon gehandelt hat. */
  readonly gehandelt: readonly number[];
  /** Betrag der letzten Erhoehung — Untergrenze fuer die naechste. */
  readonly letzteErhoehung: number;
  readonly letzteAktion: LetzteAktion | null;
  /** Sitze, die in dieser Hand noch dabei sind (nicht gepasst). */
  readonly imSpiel: readonly number[];
  /** Waehrend der Schaupause gesetzt, sonst null. */
  readonly ergebnis: HandErgebnis | null;
  readonly namen: Readonly<Record<number, string>>;
  readonly leftSeats: readonly number[];
  readonly fertig: boolean;
  /**
   * Five Card Draw: wie viele Karten jeder Sitz in dieser Hand getauscht hat.
   * Wer hier steht, hat getauscht (auch 0). Am echten Tisch sieht man die
   * Zahl, deshalb steht sie in jeder Sicht. Optional fuer Partien von vor
   * dem 04.12.2026.
   */
  readonly getauscht?: Readonly<Record<number, number>>;
  /**
   * Blackjack-Poker: in der Ziehphase gezogene Karten je Sitz. Verdeckt —
   * die Sicht zeigt anderen nur die Anzahl. Zaehlen nur fuer Blackjack, nie
   * fuer die Pokerhand.
   */
  readonly gezogen?: Readonly<Record<number, readonly Karte[]>>;
  /** Wer in der Ziehphase fertig ist (steht oder ueber 21). */
  readonly fertigGezogen?: readonly number[];
  /** Wer sich in dieser Hand ueberkauft hat — zaehlt wie Passen. */
  readonly ueberkauft?: readonly number[];
  /** Ghost Hold'em: die zwei verdeckten Karten des Geists. Verlassen das Modul erst beim Duell. */
  readonly geist?: readonly Karte[];
  /**
   * Ghost Hold'em: Jetons, die der Geist gewonnen hat und die in der
   * naechsten Hand zum Haupttopf kommen. Liegen AUSSERHALB von `topf` —
   * sie gehoeren gerade niemandem.
   */
  readonly uebertrag?: number;
  /** Ghost Hold'em: Antworten auf „Noch eine Runde?" am Partie-Ende. */
  readonly nachfrage?: Readonly<Record<number, boolean>>;
  /** Ghost Hold'em: Am Ende lag noch ein Pot, und keine Runde mehr — er ist verfallen. */
  readonly verfallen?: number;
  /** Shuffle-Poker: wer in dieser Hand schon „Weiter" getippt hat. */
  readonly weiter?: readonly number[];
  /** Shuffle-Poker: In dieser Hand wurde schon gemischt (fuer die Animation). */
  readonly gemischt?: boolean;
}

export function modusDer(partie: EasyPokerPartie): PokerModus {
  return modusVon(partie.regeln);
}

// ---------------------------------------------------------------------------
// Kleine Helfer
// ---------------------------------------------------------------------------

export function sitzeVon(partie: EasyPokerPartie): number[] {
  return Object.keys(partie.jetons).map(Number).sort((a, b) => a - b);
}

/** Sitze, die noch Jetons haben — nur die bekommen die naechste Hand. */
export function lebendeSitze(partie: EasyPokerPartie): number[] {
  return sitzeVon(partie).filter((sitz) => (partie.jetons[sitz] ?? 0) > 0);
}

/**
 * Der Sitz links vom angegebenen, in Sitzreihenfolge.
 *
 * "Links" ist die naechste hoehere Nummer, am Ende zurueck auf den ersten —
 * dieselbe Umlaufordnung wie am echten Tisch.
 */
export function linksVon(sitz: number, sitze: readonly number[]): number {
  const geordnet = [...sitze].sort((a, b) => a - b);
  const stelle = geordnet.indexOf(sitz);
  if (stelle < 0) return geordnet[0] ?? sitz;
  return geordnet[(stelle + 1) % geordnet.length]!;
}

/** Sitze im Umlauf, beginnend links vom angegebenen. */
function reihumLinksVon(sitz: number, sitze: readonly number[]): number[] {
  const geordnet = [...sitze].sort((a, b) => a - b);
  if (geordnet.length === 0) return [];
  const start = linksVon(sitz, geordnet);
  const stelle = geordnet.indexOf(start);
  if (stelle < 0) return geordnet;
  return [...geordnet.slice(stelle), ...geordnet.slice(0, stelle)];
}

/**
 * Der andere Sitz. Zu dritt und mehr der naechste in der Nummerierung —
 * bewusst kein "der Gegner", nur ein bequemer Alias fuer die alten Tests
 * zu zweit.
 */
export function gegnerVon(partie: EasyPokerPartie, sitz: number): number {
  return sitzeVon(partie).find((s) => s !== sitz) ?? sitz;
}

function hoechsterEinsatz(partie: EasyPokerPartie): number {
  return Math.max(0, ...sitzeVon(partie).map((s) => partie.einsatz[s] ?? 0));
}

/** Der ganze Topf inklusive der laufenden Strasse — die Zahl auf dem Tisch. */
export function topfGesamt(partie: EasyPokerPartie): number {
  return partie.topf + sitzeVon(partie).reduce((summe, s) => summe + (partie.einsatz[s] ?? 0), 0);
}

/** Was dieser Sitz zahlen muesste, um mitzugehen. Nie mehr als sein Stapel. */
export function zuZahlen(partie: EasyPokerPartie, sitz: number): number {
  const fehlt = hoechsterEinsatz(partie) - (partie.einsatz[sitz] ?? 0);
  return Math.max(0, Math.min(fehlt, partie.jetons[sitz] ?? 0));
}

function leereZahl(sitze: readonly number[], wert = 0): Record<number, number> {
  return Object.fromEntries(sitze.map((s) => [s, wert]));
}

/**
 * Kann dieser Sitz in der laufenden Strasse noch handeln?
 *
 * Drei Faelle, und der dritte ist der, an dem eine selbstgebaute Setzrunde
 * fast immer haengt: Vor dem Flop hat der grosse Blind das Recht zu erhoehen,
 * auch wenn bisher nur mitgegangen wurde — die Einsaetze sind dann gleich,
 * gehandelt hat er aber noch nicht.
 */
function kannHandeln(partie: EasyPokerPartie, sitz: number): boolean {
  if (!partie.imSpiel.includes(sitz)) return false;
  if ((partie.jetons[sitz] ?? 0) <= 0) return false;
  if (!partie.gehandelt.includes(sitz)) return true;
  return (partie.einsatz[sitz] ?? 0) < hoechsterEinsatz(partie);
}

function gegebeneSitze(partie: EasyPokerPartie): number[] {
  return sitzeVon(partie).filter((sitz) => (partie.hand[sitz] ?? []).length > 0);
}

/** Kleiner Blind: zu zweit der Knopf, sonst links vom Knopf. */
export function kleinerBlindVon(geber: number, gegeben: readonly number[]): number {
  if (gegeben.length <= 2) return geber;
  return linksVon(geber, gegeben);
}

/** Grosser Blind: links vom kleinen. */
export function grosserBlindVon(geber: number, gegeben: readonly number[]): number {
  return linksVon(kleinerBlindVon(geber, gegeben), gegeben);
}

// ---------------------------------------------------------------------------
// Geben
// ---------------------------------------------------------------------------

/**
 * Setzt eine neue Hand auf: mischen, geben, Blinds stellen.
 *
 * Nur Sitze mit Jetons bekommen Karten. Die Blinds werden auf den Stapel
 * gedeckelt: Wer weniger hat als der grosse Blind, geht mit dem Setzen
 * all-in — und darf trotzdem noch gewinnen.
 */
function gibHand(partie: EasyPokerPartie): EasyPokerPartie {
  const alle = sitzeVon(partie);
  const lebende = alle.filter((sitz) => (partie.jetons[sitz] ?? 0) > 0);
  const geber = lebende.includes(partie.geber)
    ? partie.geber
    : (reihumLinksVon(partie.geber, alle).find((sitz) => lebende.includes(sitz)) ?? lebende[0] ?? 0);

  const zufall = handZufall(partie.saat, partie.handNr);
  const blatt = mische(erstelleBlatt(), zufall);

  const hand: Record<number, readonly Karte[]> = {};
  for (const sitz of alle) hand[sitz] = [];
  let naechste = 0;
  // Reihum geben, beginnend links vom Geber — wie am echten Tisch.
  const anzahl = HANDKARTEN[modusVon(partie.regeln)];
  for (const sitz of reihumLinksVon(geber, lebende)) {
    const karten: Karte[] = [];
    for (let i = 0; i < anzahl; i++) karten.push(blatt[naechste++]!);
    hand[sitz] = karten;
  }

  // Ghost Hold'em: Der Geist bekommt zwei Karten nach den Spielern.
  const geist = modusVon(partie.regeln) === 'ghost' ? [blatt[naechste++]!, blatt[naechste++]!] : [];

  const kleinerSitz = kleinerBlindVon(geber, lebende);
  const grosserSitz = grosserBlindVon(geber, lebende);
  const kleinerBetrag = Math.min(partie.regeln.kleinerBlind, partie.jetons[kleinerSitz] ?? 0);
  const grosserBetrag = Math.min(partie.regeln.grosserBlind, partie.jetons[grosserSitz] ?? 0);

  const jetons: Record<number, number> = { ...partie.jetons };
  jetons[kleinerSitz] = (jetons[kleinerSitz] ?? 0) - kleinerBetrag;
  jetons[grosserSitz] = (jetons[grosserSitz] ?? 0) - grosserBetrag;

  const einsatz = leereZahl(alle);
  einsatz[kleinerSitz] = kleinerBetrag;
  einsatz[grosserSitz] = grosserBetrag;

  const gegeben: EasyPokerPartie = {
    ...partie,
    geber,
    kleinerSitz,
    grosserSitz,
    hand,
    brett: [],
    reststapel: blatt.slice(naechste),
    strasse: 'preflop',
    jetons,
    einsatz,
    beitrag: leereZahl(alle),
    topf: 0,
    // Blinds sind kein Handeln: Wer den grossen Blind gestellt hat, darf
    // spaeter trotzdem noch erhoehen.
    gehandelt: [],
    letzteErhoehung: partie.regeln.grosserBlind,
    letzteAktion: null,
    imSpiel: [...lebende],
    ergebnis: null,
    dran: null,
    getauscht: {},
    gezogen: {},
    fertigGezogen: [],
    ueberkauft: [],
    geist,
    weiter: [],
    gemischt: false,
  };

  // Shuffle-Poker: erst ansehen, mischen, neu verteilen — gesetzt wird erst danach.
  // Die Blinds liegen schon; sie sind Pflicht, kein Setzen.
  if (modusVon(partie.regeln) === 'shuffle') return { ...gegeben, strasse: 'mischen', dran: null };
  return starteStrasse(gegeben, 'preflop');
}

/**
 * Beginn einer Setzrunde: Wer zuerst handelt, und ob ueberhaupt jemand kann.
 *
 * Vor dem Flop handelt links vom grossen Blind zuerst (zu zweit also der
 * Knopf). Danach handelt links vom Knopf zuerst. Diese Umkehr ist der
 * Positionsvorteil des Spiels und deshalb die einzige Stelle, an der die
 * Reihenfolge steht.
 */
function starteStrasse(partie: EasyPokerPartie, strasse: Strasse): EasyPokerPartie {
  const mitStrasse: EasyPokerPartie = { ...partie, strasse };
  const referenz = strasse === 'preflop' ? partie.grosserSitz : partie.geber;
  const dran = reihumLinksVon(referenz, sitzeVon(mitStrasse)).find((sitz) =>
    kannHandeln(mitStrasse, sitz),
  );
  if (dran === undefined) return schliesseStrasse(mitStrasse);
  return { ...mitStrasse, dran };
}

/**
 * Five Card Draw: Tauschrunde. Jeder, der noch in der Hand ist, tauscht genau
 * einmal — auch wer all-in ist, denn seine Hand zaehlt am Ende genauso.
 * Reihenfolge wie nach dem Flop: links vom Knopf zuerst.
 */
function naechsterTauscher(partie: EasyPokerPartie, ab: number): number | undefined {
  const getauscht = partie.getauscht ?? {};
  return reihumLinksVon(ab, sitzeVon(partie)).find(
    (sitz) => partie.imSpiel.includes(sitz) && getauscht[sitz] === undefined,
  );
}

function starteTausch(partie: EasyPokerPartie): EasyPokerPartie {
  const mitTausch: EasyPokerPartie = { ...partie, strasse: 'tausch', getauscht: {} };
  const dran = naechsterTauscher(mitTausch, partie.geber);
  if (dran === undefined) return schliesseTausch(mitTausch);
  return { ...mitTausch, dran };
}

/** Nach dem Tausch: zweite Setzrunde, oder gleich aufdecken, wenn keiner mehr setzen kann. */
function schliesseTausch(partie: EasyPokerPartie): EasyPokerPartie {
  const koennenNoch = partie.imSpiel.filter((sitz) => (partie.jetons[sitz] ?? 0) > 0);
  if (koennenNoch.length <= 1) return zahleAus({ ...partie, dran: null }, false);
  return starteStrasse({ ...partie, dran: null }, 'nachTausch');
}

/** Alle Auswahlen von hoechstens `TAUSCH_MAX` Karten aus der Hand, kleinste zuerst. */
function tauschAuswahlen(hand: readonly Karte[]): number[][] {
  const ids = hand.map((k) => k.id);
  const alle: number[][] = [[]];
  for (const id of ids) {
    for (const bisher of [...alle]) {
      if (bisher.length < TAUSCH_MAX) alle.push([...bisher, id]);
    }
  }
  return alle.sort((a, b) => a.length - b.length);
}

function tausche(partie: EasyPokerPartie, sitz: number, karten: readonly number[]): EasyPokerPartie {
  const weg = new Set(karten);
  let rest = partie.reststapel;
  // An derselben Stelle ersetzen, damit die Hand am Bildschirm nicht springt.
  const hand = (partie.hand[sitz] ?? []).map((karte) => {
    if (!weg.has(karte.id)) return karte;
    const neu = rest[0]!;
    rest = rest.slice(1);
    return neu;
  });
  const weiter: EasyPokerPartie = {
    ...partie,
    hand: { ...partie.hand, [sitz]: hand },
    reststapel: rest,
    getauscht: { ...(partie.getauscht ?? {}), [sitz]: karten.length },
    letzteAktion: { sitz, art: 'tauschen', betrag: null, anzahl: karten.length },
  };
  const dran = naechsterTauscher(weiter, sitz);
  if (dran !== undefined) return { ...weiter, dran };
  return schliesseTausch(weiter);
}

/**
 * Blackjack-Poker: Ziehphase. Alle, die noch in der Hand sind, ziehen
 * gleichzeitig; `dran` nennt nur den ersten, der noch nicht fertig ist, damit
 * die Plattform Zugzeit und Bot-Uebernahme an einem Sitz festmachen kann.
 */
function ziehenDran(partie: EasyPokerPartie): number | undefined {
  const fertig = partie.fertigGezogen ?? [];
  return reihumLinksVon(partie.geber, sitzeVon(partie)).find(
    (sitz) => partie.imSpiel.includes(sitz) && !fertig.includes(sitz),
  );
}

function starteZiehen(partie: EasyPokerPartie): EasyPokerPartie {
  const mitZiehen: EasyPokerPartie = { ...partie, strasse: 'ziehen', gezogen: {}, fertigGezogen: [] };
  const dran = ziehenDran(mitZiehen);
  if (dran === undefined) return schliesseZiehen(mitZiehen);
  return { ...mitZiehen, dran };
}

/** Ziehphase vorbei: Setzrunde des Flops — oder gleich aufdecken, wenn keiner mehr setzen kann. */
function schliesseZiehen(partie: EasyPokerPartie): EasyPokerPartie {
  const koennenNoch = partie.imSpiel.filter((sitz) => (partie.jetons[sitz] ?? 0) > 0);
  if (koennenNoch.length <= 1) return zahleAus(deckeRestlichesBrettAuf({ ...partie, dran: null }), false);
  return starteStrasse({ ...partie, dran: null }, 'flop');
}

/**
 * Turn und River muessen nach dem Ziehen noch kommen: Zwei Karten bleiben
 * immer im Stapel. Zu sechst liegen nach dem Flop 15 Karten aus, es bleiben
 * also 35 zum Ziehen — gebraucht wird das nur in einem Albtraum aus Assen.
 */
const RESERVE_NACH_ZIEHEN = 2;

function kannZiehen(partie: EasyPokerPartie, sitz: number): boolean {
  return (
    partie.strasse === 'ziehen' &&
    !partie.fertig &&
    partie.ergebnis === null &&
    partie.imSpiel.includes(sitz) &&
    !(partie.fertigGezogen ?? []).includes(sitz)
  );
}

function zieheOderStehe(partie: EasyPokerPartie, sitz: number, ziehen: boolean): EasyPokerPartie {
  let weiter: EasyPokerPartie;
  if (ziehen) {
    const karte = partie.reststapel[0]!;
    const gezogen = [...(partie.gezogen?.[sitz] ?? []), karte];
    const wert = blackjackWert(partie.hand[sitz] ?? [], gezogen);
    weiter = {
      ...partie,
      reststapel: partie.reststapel.slice(1),
      gezogen: { ...(partie.gezogen ?? {}), [sitz]: gezogen },
      letzteAktion: { sitz, art: 'ziehen', betrag: null, anzahl: gezogen.length },
    };
    if (wert.bust) {
      // Ueberkauft heisst gepasst: raus aus der Hand, der Einsatz bleibt im Topf.
      weiter = {
        ...weiter,
        imSpiel: weiter.imSpiel.filter((s) => s !== sitz),
        fertigGezogen: [...(weiter.fertigGezogen ?? []), sitz],
        ueberkauft: [...(weiter.ueberkauft ?? []), sitz],
      };
      if (weiter.imSpiel.length <= 1) return beendeDurchAufgabe(weiter);
    }
  } else {
    weiter = {
      ...partie,
      fertigGezogen: [...(partie.fertigGezogen ?? []), sitz],
      letzteAktion: { sitz, art: 'stehen', betrag: null, anzahl: (partie.gezogen?.[sitz] ?? []).length },
    };
  }
  const dran = ziehenDran(weiter);
  if (dran !== undefined) return { ...weiter, dran };
  return schliesseZiehen(weiter);
}

// ---------------------------------------------------------------------------
// Zuege
// ---------------------------------------------------------------------------

export function amZug(partie: EasyPokerPartie): number | null {
  if (partie.fertig || partie.ergebnis !== null) return null;
  return partie.dran;
}

/**
 * Was ein Erhoehen kostet, oder null wenn keins moeglich ist.
 *
 * Ein einziger Knopf, also eine einzige Groesse: der halbe Topf, mindestens
 * aber ein grosser Blind und mindestens so viel wie die letzte Erhoehung
 * (sonst waere es nach den Regeln gar keine). Nach oben deckeln zwei Dinge —
 * der eigene Stapel und das, was der reichste noch aktive Gegner ueberhaupt
 * bezahlen kann. Ohne den zweiten Deckel setzte man Jetons in einen Topf,
 * den niemand mehr mitgehen kann, und bekaeme sie am Ende zurueck: eine
 * Erhoehung, die keine ist.
 */
export function setzKosten(partie: EasyPokerPartie, sitz: number): number | null {
  const eigen = partie.jetons[sitz] ?? 0;
  if (eigen <= 0) return null;

  const gegner = partie.imSpiel.filter((s) => s !== sitz);
  if (gegner.length === 0) return null;

  const bisDeckel = Math.max(
    0,
    ...gegner.map(
      (g) => (partie.einsatz[g] ?? 0) + (partie.jetons[g] ?? 0) - (partie.einsatz[sitz] ?? 0),
    ),
  );

  const fehlt = zuZahlen(partie, sitz);
  if (bisDeckel <= fehlt) return null;

  const topfNachMitgehen = topfGesamt(partie) + fehlt;
  const erhoehung = Math.max(
    partie.regeln.grosserBlind,
    partie.letzteErhoehung,
    Math.round(topfNachMitgehen / 2),
  );

  const kosten = Math.min(fehlt + erhoehung, eigen, bisDeckel);
  return kosten > fehlt ? kosten : null;
}

/**
 * Die Spanne, in der ein Spieler den Setzbetrag selbst waehlen darf.
 *
 * `min` ist Mitgehen plus Mindest-Erhoehung (grosser Blind bzw. die letzte
 * Erhoehung — die uebliche No-Limit-Regel), `max` der eigene Stapel, beides
 * gedeckelt auf das, was die Gegner ueberhaupt noch stellen koennen (die
 * Begruendung steht an `setzKosten`). Reicht der Stapel nicht bis zur
 * Mindest-Erhoehung, ist all-in trotzdem erlaubt: min faellt dann auf max.
 *
 * null unter denselben Bedingungen, unter denen es kein `setzen` gibt.
 */
export function setzSpanne(
  partie: EasyPokerPartie,
  sitz: number,
): { min: number; max: number } | null {
  const eigen = partie.jetons[sitz] ?? 0;
  if (eigen <= 0) return null;

  const gegner = partie.imSpiel.filter((s) => s !== sitz);
  if (gegner.length === 0) return null;

  const bisDeckel = Math.max(
    0,
    ...gegner.map(
      (g) => (partie.einsatz[g] ?? 0) + (partie.jetons[g] ?? 0) - (partie.einsatz[sitz] ?? 0),
    ),
  );

  const fehlt = zuZahlen(partie, sitz);
  if (bisDeckel <= fehlt) return null;

  const max = Math.min(eigen, bisDeckel);
  const mindest = fehlt + Math.max(partie.regeln.grosserBlind, partie.letzteErhoehung);
  const min = Math.min(mindest, max);
  return max > fehlt ? { min, max } : null;
}

export function erlaubteZuege(partie: EasyPokerPartie, sitz: number): EasyPokerAktion[] {
  if (partie.strasse === 'mischen') {
    const bereit = partie.weiter ?? [];
    return !partie.fertig && partie.imSpiel.includes(sitz) && !bereit.includes(sitz) ? [{ typ: 'weiter' }] : [];
  }
  if (partie.strasse === 'nachfrage') {
    return kannAntworten(partie, sitz) ? [{ typ: 'nochEine', ja: true }, { typ: 'nochEine', ja: false }] : [];
  }
  // Ziehphase VOR der Zugpruefung: Hier ist jeder dran, der noch nicht fertig ist.
  if (partie.strasse === 'ziehen') {
    if (!kannZiehen(partie, sitz)) return [];
    return partie.reststapel.length > RESERVE_NACH_ZIEHEN
      ? [{ typ: 'ziehen' }, { typ: 'stehen' }]
      : [{ typ: 'stehen' }];
  }
  if (amZug(partie) !== sitz) return [];
  if (partie.strasse === 'tausch') {
    return tauschAuswahlen(partie.hand[sitz] ?? []).map((karten) => ({ typ: 'tauschen', karten }));
  }

  const zuege: EasyPokerAktion[] = [];
  const fehlt = zuZahlen(partie, sitz);

  if (fehlt > 0) {
    // Passen nur, wenn es etwas zu bezahlen gibt. Ohne Einsatz waere es ein
    // Knopf, der die Hand verschenkt, obwohl Schieben nichts kostet — genau
    // der Fehlgriff, den DESIGN-DOKO an anderer Stelle "eine Runde
    // entscheiden" nennt.
    zuege.push({ typ: 'passen' });
    zuege.push({ typ: 'mitgehen', betrag: fehlt });
  } else {
    zuege.push({ typ: 'schieben' });
  }

  const kosten = setzKosten(partie, sitz);
  const spanne = setzSpanne(partie, sitz);
  if (kosten !== null && spanne !== null) {
    zuege.push({ typ: 'setzen', betrag: kosten, min: spanne.min, max: spanne.max });
  }

  return zuege;
}

function istErlaubt(partie: EasyPokerPartie, sitz: number, aktion: EasyPokerAktion): boolean {
  if (aktion.typ === 'tauschen' || partie.strasse === 'tausch') {
    if (aktion.typ !== 'tauschen' || partie.strasse !== 'tausch' || amZug(partie) !== sitz) return false;
    if (!Array.isArray(aktion.karten) || aktion.karten.length > TAUSCH_MAX) return false;
    const eigene = new Set((partie.hand[sitz] ?? []).map((k) => k.id));
    return (
      new Set(aktion.karten).size === aktion.karten.length &&
      aktion.karten.every((id) => eigene.has(id))
    );
  }
  // Setzen prueft gegen die Spanne, nicht gegen den einen Vorschlag: Der
  // Spieler darf den Betrag selbst waehlen. Ganzzahlig muss er sein — ein
  // halber Jeton existiert nicht.
  if (aktion.typ === 'setzen') {
    const spanne = setzSpanne(partie, sitz);
    return (
      amZug(partie) === sitz &&
      spanne !== null &&
      Number.isInteger(aktion.betrag) &&
      aktion.betrag >= spanne.min &&
      aktion.betrag <= spanne.max
    );
  }
  return erlaubteZuege(partie, sitz).some(
    (zug) =>
      zug.typ === aktion.typ &&
      (zug.typ === 'passen' ||
        zug.typ === 'schieben' ||
        ('betrag' in aktion && 'betrag' in zug && zug.betrag === aktion.betrag)),
  );
}

export function fuehreAus(
  partie: EasyPokerPartie,
  sitz: number,
  aktion: EasyPokerAktion,
): EasyPokerPartie {
  if (aktion.typ === 'name') {
    return { ...partie, namen: { ...partie.namen, [sitz]: saeubereName(aktion.name) } };
  }

  if (partie.fertig) throw new Error('Partie ist zu Ende');
  if (partie.ergebnis !== null) throw new Error('Schaupause laeuft');
  if (partie.strasse === 'mischen' || aktion.typ === 'weiter') {
    if (aktion.typ !== 'weiter' || !erlaubteZuege(partie, sitz).length) throw new Error(`Zug nicht erlaubt: ${aktion.typ}`);
    const weiter = [...(partie.weiter ?? []), sitz];
    const mitWeiter: EasyPokerPartie = { ...partie, weiter, letzteAktion: { sitz, art: 'weiter', betrag: null } };
    return partie.imSpiel.every((s) => weiter.includes(s)) ? mischeHandkarten(mitWeiter) : mitWeiter;
  }
  if (partie.strasse === 'nachfrage' || aktion.typ === 'nochEine') {
    if (aktion.typ !== 'nochEine' || !kannAntworten(partie, sitz)) throw new Error(`Zug nicht erlaubt: ${aktion.typ}`);
    return beantworte(partie, sitz, aktion.ja === true);
  }
  if (partie.strasse === 'ziehen' || aktion.typ === 'ziehen' || aktion.typ === 'stehen') {
    const erlaubt = erlaubteZuege(partie, sitz).some((zug) => zug.typ === aktion.typ);
    if (!erlaubt) throw new Error(`Zug nicht erlaubt: ${aktion.typ}`);
    return zieheOderStehe(partie, sitz, aktion.typ === 'ziehen');
  }
  if (partie.dran !== sitz) throw new Error('Nicht am Zug');
  if (!istErlaubt(partie, sitz, aktion)) throw new Error(`Zug nicht erlaubt: ${aktion.typ}`);

  if (aktion.typ === 'tauschen') return tausche(partie, sitz, aktion.karten);

  if (aktion.typ === 'passen') {
    const imSpiel = partie.imSpiel.filter((s) => s !== sitz);
    const weiter: EasyPokerPartie = {
      ...partie,
      imSpiel,
      letzteAktion: { sitz, art: 'passen', betrag: null },
    };
    if (imSpiel.length <= 1) return beendeDurchAufgabe(weiter);
    return naechsterSchritt(weiter);
  }

  if (aktion.typ === 'schieben') {
    const weiter: EasyPokerPartie = {
      ...partie,
      gehandelt: [...partie.gehandelt, sitz],
      letzteAktion: { sitz, art: 'schieben', betrag: null },
    };
    return naechsterSchritt(weiter);
  }

  const betrag = aktion.betrag;
  const vorher = hoechsterEinsatz(partie);
  const neuerEinsatz = (partie.einsatz[sitz] ?? 0) + betrag;

  const weiter: EasyPokerPartie = {
    ...partie,
    jetons: { ...partie.jetons, [sitz]: (partie.jetons[sitz] ?? 0) - betrag },
    einsatz: { ...partie.einsatz, [sitz]: neuerEinsatz },
    // Ein Erhoehen setzt die Runde zurueck: Jeder andere muss noch einmal ran.
    gehandelt: aktion.typ === 'setzen' ? [sitz] : [...partie.gehandelt, sitz],
    letzteErhoehung:
      aktion.typ === 'setzen' && neuerEinsatz > vorher
        ? neuerEinsatz - vorher
        : partie.letzteErhoehung,
    letzteAktion: { sitz, art: aktion.typ, betrag },
  };

  return naechsterSchritt(weiter);
}

/**
 * Nach jedem Zug: naechster Sitz dran, oder Strasse zu Ende.
 *
 * Die Suche laeuft linksherum und ueberspringt, wer nicht mehr handeln kann
 * (gepasst, all-in, oder schon gehandelt bei gleichem Einsatz).
 */
function naechsterSchritt(partie: EasyPokerPartie): EasyPokerPartie {
  const akt = partie.dran ?? 0;
  const dran = reihumLinksVon(akt, sitzeVon(partie)).find((sitz) => kannHandeln(partie, sitz));
  if (dran !== undefined) return { ...partie, dran };
  return schliesseStrasse(partie);
}

/**
 * Strassenende: Einsaetze in den Topf, dann die naechste Karte — oder das
 * Zeigen.
 *
 * Anders als zu zweit gibt es hier KEINE Rueckgabe "des ueberzaehligen
 * Teils" an dieser Stelle. Wer mehr gesetzt hat, als ein anderer stellen
 * konnte, landet in einem Nebentopf, und den loest `zahleAus` am Handende.
 */
function schliesseStrasse(partie: EasyPokerPartie): EasyPokerPartie {
  const gesammelt = sammleEinsaetze(partie);

  const koennenNoch = gesammelt.imSpiel.filter((sitz) => (gesammelt.jetons[sitz] ?? 0) > 0);
  const reihe = STRASSEN[modusDer(gesammelt)];
  const naechste = reihe[reihe.indexOf(gesammelt.strasse) + 1];

  // Getauscht wird auch, wenn niemand mehr setzen kann: Die Hand eines
  // All-in-Spielers zaehlt am Ende, und tauschen gehoert zu ihr.
  if (naechste === 'tausch' && gesammelt.imSpiel.length >= 2) return starteTausch(gesammelt);
  // Blackjack-Poker: Flop aufdecken, dann ziehen alle — VOR der Setzrunde des
  // Flops und auch, wenn schon jemand all-in ist (sein Blackjack zaehlt ja).
  if (modusDer(gesammelt) === 'blackjack' && naechste === 'flop' && gesammelt.imSpiel.length >= 2) {
    return starteZiehen(deckeAuf(gesammelt, NEUE_BRETTKARTEN.flop));
  }

  if (koennenNoch.length <= 1 || naechste === undefined) {
    return zahleAus(deckeRestlichesBrettAuf(gesammelt), false);
  }

  const mitKarten = deckeAuf(gesammelt, NEUE_BRETTKARTEN[naechste]);
  return starteStrasse(mitKarten, naechste);
}

function sammleEinsaetze(partie: EasyPokerPartie): EasyPokerPartie {
  const sitze = sitzeVon(partie);
  const beitrag: Record<number, number> = { ...partie.beitrag };
  let topf = partie.topf;
  for (const sitz of sitze) {
    const gesetzt = partie.einsatz[sitz] ?? 0;
    beitrag[sitz] = (beitrag[sitz] ?? 0) + gesetzt;
    topf += gesetzt;
  }
  return {
    ...partie,
    beitrag,
    topf,
    einsatz: leereZahl(sitze),
    gehandelt: [],
    letzteErhoehung: partie.regeln.grosserBlind,
    letzteAktion: null,
    dran: null,
  };
}

function deckeAuf(partie: EasyPokerPartie, anzahl: number): EasyPokerPartie {
  if (anzahl <= 0) return partie;
  return {
    ...partie,
    brett: [...partie.brett, ...partie.reststapel.slice(0, anzahl)],
    reststapel: partie.reststapel.slice(anzahl),
  };
}

/** Fuellt das Brett auf fuenf Karten auf — fuer den All-in-Fall. Five Card Draw hat kein Brett. */
function deckeRestlichesBrettAuf(partie: EasyPokerPartie): EasyPokerPartie {
  if (modusDer(partie) === 'fuenf') return partie;
  return deckeAuf(partie, 5 - partie.brett.length);
}

// ---------------------------------------------------------------------------
// Handende
// ---------------------------------------------------------------------------

/**
 * Alle bis auf einen haben aufgegeben.
 *
 * Karten werden dabei NICHT gezeigt. Das ist keine Kosmetik: Wer sieht, mit
 * welchen Blaettern die anderen setzen, spielt danach ein anderes Spiel.
 */
function beendeDurchAufgabe(partie: EasyPokerPartie): EasyPokerPartie {
  return zahleAus(sammleEinsaetze(partie), true);
}

function besteSitze(
  kandidaten: readonly number[],
  bewertung: Readonly<Record<number, Bewertung>>,
): number[] {
  const erster = kandidaten[0];
  if (erster === undefined) return [];
  let beste: number[] = [erster];
  for (const sitz of kandidaten.slice(1)) {
    const vergleich = vergleicheHaende(bewertung[sitz]!, bewertung[beste[0]!]!);
    if (vergleich > 0) beste = [sitz];
    else if (vergleich === 0) beste.push(sitz);
  }
  return beste;
}

/**
 * Toepfe bauen und auszahlen.
 *
 * Ein Topf je Einsatzstufe: Wer all-in weniger setzen konnte als die anderen,
 * spielt nur um den Topf bis zu seinem Beitrag mit. Der Rest ist ein
 * Nebentopf unter denen, die weitergesetzt haben. Ungerufene Jetons — der
 * einzige "Sieger" einer Stufe — kommen an den Sitz zurueck und zaehlen
 * nicht als Gewinn der Hand.
 *
 * Ungerade Jetons in einem geteilten Topf gehen an den Sitz, der links vom
 * Knopf als Erstes unter den Gewinnern sitzt. Zu zweit ist das der Sitz
 * ohne Knopf — dieselbe Regel wie zuvor.
 */
function zahleAus(vorher_: EasyPokerPartie, durchAufgabe: boolean): EasyPokerPartie {
  const ghostModus = modusDer(vorher_) === 'ghost';
  // Ghost Hold'em: Auch nach einer Aufgabe tritt der Gewinner gegen den Geist
  // an — dafuer braucht es das ganze Brett.
  const partie = ghostModus ? deckeRestlichesBrettAuf(vorher_) : vorher_;
  const sitze = sitzeVon(partie);
  const berechtigt = partie.imSpiel;

  const bewertung: Record<number, Bewertung> = {};
  const gezeigt: Record<number, readonly Karte[]> = {};
  if (ghostModus && durchAufgabe) {
    // Der Letzte zeigt — nur ihm gegenueber, dem Geist. Die anderen haben gepasst und zeigen nichts.
    for (const sitz of berechtigt) {
      const eigene = partie.hand[sitz] ?? [];
      bewertung[sitz] = besteHand([...eigene, ...partie.brett]);
      gezeigt[sitz] = eigene;
    }
  }
  if (!durchAufgabe) {
    for (const sitz of berechtigt) {
      const eigene = partie.hand[sitz] ?? [];
      bewertung[sitz] = besteHand([...eigene, ...partie.brett]);
      gezeigt[sitz] = eigene;
    }
  }

  const blackjackModus = modusDer(partie) === 'blackjack';
  const bjWerte: Record<number, BlackjackWert> = {};
  const bjGezogen: Record<number, readonly Karte[]> = {};
  if (blackjackModus && !durchAufgabe) {
    for (const sitz of berechtigt) {
      bjGezogen[sitz] = partie.gezogen?.[sitz] ?? [];
      bjWerte[sitz] = blackjackWert(partie.hand[sitz] ?? [], bjGezogen[sitz]);
    }
  }
  const pokerSieger: number[] = [];
  const blackjackSieger: number[] = [];

  const geistKarten = partie.geist ?? [];
  const geistBewertung = ghostModus && geistKarten.length === 2 ? besteHand([...geistKarten, ...partie.brett]) : null;
  let uebertragOffen = ghostModus ? (partie.uebertrag ?? 0) : 0;
  const uebertragVorher = uebertragOffen;
  let uebertragNeu = 0;
  let geistAusgang: 'spieler' | 'geist' | 'gleich' | null = null;
  let geistGegen: number[] = [];

  const stufen = [...new Set(sitze.map((s) => partie.beitrag[s] ?? 0).filter((v) => v > 0))].sort(
    (a, b) => a - b,
  );

  const jetons: Record<number, number> = { ...partie.jetons };
  const erhalten = leereZahl(sitze);
  const gewinner: number[] = [];

  let vorher = 0;
  for (const stufe of stufen) {
    const zahler = sitze.filter((s) => (partie.beitrag[s] ?? 0) >= stufe);
    let amount = (stufe - vorher) * zahler.length;
    vorher = stufe;
    const kandidaten = zahler.filter((s) => berechtigt.includes(s));
    if (kandidaten.length === 0 || amount <= 0) continue;
    // Der Geisterpot der vorigen Hand liegt im Haupttopf (der ersten Stufe, um die gespielt wird).
    if (uebertragOffen > 0 && zahler.length >= 2) {
      amount += uebertragOffen;
      uebertragOffen = 0;
    }

    const siegerSitze =
      durchAufgabe || kandidaten.length === 1
        ? [...kandidaten]
        : besteSitze(kandidaten, bewertung);

    /*
     * Blackjack-Poker: halbe-halbe. Die (aufgerundete) Haelfte an die beste
     * Pokerhand, die andere an den besten Blackjack-Wert. Gewinnt derselbe
     * beides, bekommt er so den ganzen Topf — ohne eigene Regel dafuer.
     */
    const halbe = blackjackModus && !durchAufgabe && kandidaten.length >= 2;
    const bjSieger = halbe ? besteBlackjack(kandidaten, bjWerte, bewertung) : [];

    if (kandidaten.length >= 2 || durchAufgabe) {
      for (const sitz of [...siegerSitze, ...bjSieger]) {
        if (!gewinner.includes(sitz)) gewinner.push(sitz);
      }
    }
    if (halbe) {
      for (const s of siegerSitze) if (!pokerSieger.includes(s)) pokerSieger.push(s);
      for (const s of bjSieger) if (!blackjackSieger.includes(s)) blackjackSieger.push(s);
    }

    const verteile = (sieger: readonly number[], betrag: number): void => {
      const anteil = Math.floor(betrag / sieger.length);
      let rest = betrag - anteil * sieger.length;
      const reihenfolge = reihumLinksVon(partie.geber, sitze).filter((s) => sieger.includes(s));
      for (const sitz of reihenfolge) {
        const extra = rest > 0 ? 1 : 0;
        if (rest > 0) rest -= 1;
        const teil = anteil + extra;
        jetons[sitz] = (jetons[sitz] ?? 0) + teil;
        erhalten[sitz] = (erhalten[sitz] ?? 0) + teil;
      }
    };
    if (halbe) {
      const pokerTeil = Math.ceil(amount / 2);
      verteile(siegerSitze, pokerTeil);
      verteile(bjSieger, amount - pokerTeil);
    } else if (ghostModus && geistBewertung && zahler.length >= 2) {
      /*
       * Ghost Hold'em: Der Gewinner dieses Topfs muss noch den Geist
       * schlagen. Ungerufene Jetons (nur einer hat sie gezahlt) gehen ohne
       * Duell zurueck — um die wurde nicht gespielt.
       */
      const spieler = bewertung[siegerSitze[0]!]!;
      const v = vergleicheHaende(spieler, geistBewertung);
      const ausgang = v > 0 ? 'spieler' : v < 0 ? 'geist' : 'gleich';
      if (geistAusgang === null) {
        geistAusgang = ausgang;
        geistGegen = [...siegerSitze];
      }
      if (ausgang === 'spieler') verteile(siegerSitze, amount);
      else if (ausgang === 'geist') uebertragNeu += amount;
      else {
        const spielerTeil = Math.ceil(amount / 2);
        verteile(siegerSitze, spielerTeil);
        uebertragNeu += amount - spielerTeil;
      }
    } else {
      verteile(siegerSitze, amount);
    }
  }
  // Ohne umkaempften Topf (kann bei Ghost nur theoretisch passieren) bleibt der alte Pot liegen.
  uebertragNeu += uebertragOffen;

  const gewinn = leereZahl(sitze);
  for (const sitz of sitze) {
    gewinn[sitz] = (erhalten[sitz] ?? 0) - (partie.beitrag[sitz] ?? 0);
  }

  return {
    ...partie,
    jetons,
    ...(ghostModus ? { uebertrag: uebertragNeu } : {}),
    // Ausgezahlt, also leer — dieselben Jetons duerfen nicht noch einmal im
    // Topf stehen, sonst zaehlte die Summe sie doppelt.
    topf: 0,
    einsatz: leereZahl(sitze),
    dran: null,
    gehandelt: [],
    ergebnis: {
      gewinner,
      durchAufgabe,
      topf: sitze.reduce((summe, s) => summe + (partie.beitrag[s] ?? 0), 0),
      gezeigt,
      bewertung,
      gewinn,
      ...(blackjackModus && !durchAufgabe
        ? { blackjack: { werte: bjWerte, gezogen: bjGezogen, pokerSieger, blackjackSieger } }
        : {}),
      ...(ghostModus && geistBewertung && geistAusgang
        ? {
            geist: {
              karten: geistKarten,
              bewertung: geistBewertung,
              gegen: geistGegen,
              ausgang: geistAusgang,
              uebertragVorher,
              uebertragNeu,
            },
          }
        : {}),
    },
  };
}

/**
 * Bester Blackjack-Wert unter den Kandidaten. Gleichstand entscheidet die
 * Pokerhand (Tom: „bei Blackjack-Gleichstand gewinnt die bessere Pokerhand
 * diese Haelfte"); erst wenn auch die gleich ist, wird geteilt.
 */
function besteBlackjack(
  kandidaten: readonly number[],
  werte: Readonly<Record<number, BlackjackWert>>,
  bewertung: Readonly<Record<number, Bewertung>>,
): number[] {
  let beste: number[] = [];
  for (const sitz of kandidaten) {
    const wert = werte[sitz];
    if (!wert) continue;
    const erster = beste[0];
    const v = erster === undefined ? 1 : vergleicheBlackjack(wert, werte[erster]!);
    if (v > 0) beste = [sitz];
    else if (v === 0) beste.push(sitz);
  }
  return beste.length > 1 ? besteSitze(beste, bewertung) : beste;
}

/**
 * Dauer der Schaupause zwischen zwei Haenden, oder null.
 *
 * Zwei Laengen, und der Unterschied ist keine Kosmetik: Bei einer Aufgabe
 * gibt es nichts zu lesen, es geht sofort weiter. Beim Zeigen liegen fremde
 * Blaetter auf dem Tisch, und wer sie nicht sieht, versteht nicht, warum
 * sein Stapel kleiner geworden ist.
 */
/**
 * Shuffle-Poker: Wie lange man seine Karten ansehen darf, bevor gemischt
 * wird (Tom: „nach höchstens 10 Sekunden geht es automatisch weiter").
 * Gemessen wird von der Plattform als Schaupause — das Modul hat keine Uhr.
 */
export const MISCHEN_MS = 10_000;

/**
 * Shuffle-Poker: alle Handkarten in die Mitte, mischen, je zwei zurueck.
 * Eigener Zufallsstrom (Handnummer weit verschoben), damit das Mischen nicht
 * vom Geben abhaengt und trotzdem aus der Saat folgt.
 */
function mischeHandkarten(partie: EasyPokerPartie): EasyPokerPartie {
  const reihe = reihumLinksVon(partie.geber, sitzeVon(partie)).filter((s) => partie.imSpiel.includes(s));
  const mitte = reihe.flatMap((s) => partie.hand[s] ?? []);
  const gemischt = mische(mitte, handZufall(partie.saat, partie.handNr + 0x40000000));
  const hand: Record<number, readonly Karte[]> = { ...partie.hand };
  reihe.forEach((s, i) => {
    hand[s] = gemischt.slice(i * 2, i * 2 + 2);
  });
  return starteStrasse({ ...partie, hand, gemischt: true, weiter: [], letzteAktion: null }, 'preflop');
}

export function pauseDauerMs(partie: EasyPokerPartie): number | null {
  if (!partie.fertig && partie.strasse === 'mischen') return MISCHEN_MS;
  if (partie.fertig || partie.ergebnis === null) return null;
  const e = partie.ergebnis;
  if (e.durchAufgabe) {
    // Ghost Hold'em: Auch nach einer Aufgabe dreht der Geist um und es gibt ein Duell.
    return e.geist ? AUSWERTUNG_MS.geistNachAufgabe : AUSWERTUNG_MS.aufgabe;
  }
  if (e.blackjack) return AUSWERTUNG_MS.blackjack;
  if (e.geist) return AUSWERTUNG_MS.geist;
  return AUSWERTUNG_MS.zeigen;
}

/**
 * Wie lange die Auswertung einer Hand stehen bleibt (Tom, 05.12.2026: „das
 * finale Zeigen der Karten muss noch länger sein … auch die Auswertung beim
 * Blackjack und Ghost soll extra Animationen bekommen und länger dauern").
 * Bis dahin 3,4 s fuer das Zeigen — zu kurz, um fremde Blaetter zu lesen.
 * Die Zahlen gehoeren zu den Animationen in EasyPoker.tsx (`Auswertung`):
 * Blackjack dreht erst die gezogenen Karten um und zaehlt hoch, dann kommt
 * die Teilung; der Geist dreht um, dann das Duell.
 */
export const AUSWERTUNG_MS = {
  aufgabe: 1600,
  zeigen: 6500,
  blackjack: 10_000,
  geist: 9500,
  geistNachAufgabe: 6500,
} as const;

/**
 * Ende der Schaupause: entweder die naechste Hand oder das Ende der Partie.
 *
 * Der letzte Ausgang bleibt dabei stehen. Wer die entscheidende Hand verliert,
 * soll auf dem Abschlussblatt noch sehen, woran es lag.
 *
 * Vorbei ist die Partie, wenn weniger als zwei Sitze noch Jetons haben —
 * nicht schon, wenn der Erste pleite ist. Sonst waere ein Sechser-Tisch nach
 * der ersten Pleite zu Ende.
 */
export function beendePause(partie: EasyPokerPartie): EasyPokerPartie {
  // Shuffle-Poker: Frist um — gemischt wird auch ohne „Weiter" von allen.
  if (!partie.fertig && partie.strasse === 'mischen') return mischeHandkarten(partie);
  if (partie.ergebnis === null || partie.fertig) return partie;

  const abgeschlossen = partie.abgeschlossen + 1;
  const nachher: EasyPokerPartie = { ...partie, abgeschlossen, ergebnis: partie.ergebnis };
  const lebende = lebendeSitze(nachher);

  if (lebende.length < 2 || partie.handNr >= partie.handMax) {
    const liegt = nachher.uebertrag ?? 0;
    // Ghost Hold'em: Liegt noch ein Geisterpot, fragt der Tisch „Noch eine
    // Runde?" — allein (nur einer hat Jetons) gibt es keine Runde mehr.
    if (liegt > 0 && lebende.length >= 2) return starteNachfrage(nachher);
    return { ...nachher, fertig: true, dran: null, ...(liegt > 0 ? { uebertrag: 0, verfallen: liegt } : {}) };
  }

  const naechsterGeber =
    reihumLinksVon(partie.geber, sitzeVon(partie)).find((sitz) => lebende.includes(sitz)) ??
    lebende[0]!;

  return gibHand({
    ...nachher,
    handNr: partie.handNr + 1,
    geber: naechsterGeber,
    ergebnis: null,
  });
}

// ---------------------------------------------------------------------------
// Ghost Hold'em: „Noch eine Runde? Es liegt noch ein Pot."
// ---------------------------------------------------------------------------

/** Wer gefragt wird: alle mit Jetons. Wer schon gegangen ist, zaehlt nicht. */
function gefragte(partie: EasyPokerPartie): number[] {
  return lebendeSitze(partie).filter((s) => !partie.leftSeats.includes(s));
}

function kannAntworten(partie: EasyPokerPartie, sitz: number): boolean {
  return (
    partie.strasse === 'nachfrage' &&
    !partie.fertig &&
    gefragte(partie).includes(sitz) &&
    (partie.nachfrage ?? {})[sitz] === undefined
  );
}

function nachfrageDran(partie: EasyPokerPartie): number | undefined {
  return gefragte(partie).find((s) => (partie.nachfrage ?? {})[s] === undefined);
}

function starteNachfrage(partie: EasyPokerPartie): EasyPokerPartie {
  const gefragt: EasyPokerPartie = { ...partie, strasse: 'nachfrage', nachfrage: {}, ergebnis: null, letzteAktion: null };
  const dran = nachfrageDran(gefragt);
  // Ist niemand mehr zu fragen (alle gegangen), verfaellt der Pot.
  if (dran === undefined) return { ...gefragt, fertig: true, dran: null, uebertrag: 0, verfallen: partie.uebertrag ?? 0 };
  return { ...gefragt, dran };
}

/**
 * Ein Nein reicht: Wer nicht mehr will, muss nicht — dann verfaellt der Pot
 * (Tom: „wenn nicht, ist der Pot weg"). Sagen alle ja, kommt genau eine
 * weitere Hand; liegt danach wieder ein Pot, wird wieder gefragt.
 */
function beantworte(partie: EasyPokerPartie, sitz: number, ja: boolean): EasyPokerPartie {
  const nachfrage = { ...(partie.nachfrage ?? {}), [sitz]: ja };
  const weiter: EasyPokerPartie = {
    ...partie,
    nachfrage,
    letzteAktion: { sitz, art: 'nochEine', betrag: null, anzahl: ja ? 1 : 0 },
  };
  if (!ja) return { ...weiter, fertig: true, dran: null, uebertrag: 0, verfallen: partie.uebertrag ?? 0 };
  const dran = nachfrageDran(weiter);
  if (dran !== undefined) return { ...weiter, dran };
  const lebende = lebendeSitze(weiter);
  const naechsterGeber =
    reihumLinksVon(weiter.geber, sitzeVon(weiter)).find((s) => lebende.includes(s)) ?? lebende[0]!;
  return gibHand({
    ...weiter,
    handMax: weiter.handMax + 1,
    handNr: weiter.handNr + 1,
    geber: naechsterGeber,
    nachfrage: {},
    ergebnis: null,
  });
}

// ---------------------------------------------------------------------------
// Aufbau
// ---------------------------------------------------------------------------

export function erstellePartie(
  regeln: EasyPokerRegeln,
  sitze: readonly number[],
  saat: Saat,
  handMax: number,
): EasyPokerPartie {
  const geordnet = [...sitze].sort((a, b) => a - b);
  // Wer den ersten Knopf hat, entscheidet der Seed und nicht die
  // Sitzreihenfolge — sonst faenge der Gastgeber jede Partie in Position an.
  const zufall = handZufall(saat, 0);
  const geber = geordnet[Math.floor(zufall() * geordnet.length)] ?? 0;

  const grundstellung: EasyPokerPartie = {
    regeln,
    saat,
    handMax,
    handNr: 1,
    abgeschlossen: 0,
    geber,
    kleinerSitz: geber,
    grosserSitz: geber,
    jetons: Object.fromEntries(geordnet.map((s) => [s, regeln.startJetons])),
    hand: {},
    brett: [],
    reststapel: [],
    strasse: 'preflop',
    einsatz: leereZahl(geordnet),
    beitrag: leereZahl(geordnet),
    topf: 0,
    dran: null,
    gehandelt: [],
    letzteErhoehung: regeln.grosserBlind,
    letzteAktion: null,
    imSpiel: [...geordnet],
    ergebnis: null,
    namen: Object.fromEntries(geordnet.map((s) => [s, ''])),
    leftSeats: [],
    fertig: false,
    getauscht: {},
    uebertrag: 0,
  };

  return gibHand(grundstellung);
}

export function markiereVerlassen(partie: EasyPokerPartie, sitz: number): EasyPokerPartie {
  if (partie.leftSeats.includes(sitz)) return partie;
  return { ...partie, leftSeats: [...partie.leftSeats, sitz] };
}

/**
 * Platzierungen. Gewertet wird der Jetonstand. Gleichstand ergibt denselben
 * Platz mehrfach.
 */
export function platzierungen(
  partie: EasyPokerPartie,
): { seat: number; points: number; place: number; left: boolean }[] {
  const reihe = sitzeVon(partie)
    .map((seat) => ({
      seat,
      points: partie.jetons[seat] ?? 0,
      left: partie.leftSeats.includes(seat),
    }))
    .sort((a, b) => b.points - a.points);

  let platz = 0;
  let letztePunkte: number | null = null;
  return reihe.map((eintrag, index) => {
    if (letztePunkte === null || eintrag.points !== letztePunkte) {
      platz = index + 1;
      letztePunkte = eintrag.points;
    }
    return { ...eintrag, place: platz };
  });
}

/** Sieger der Partie, oder null bei Gleichstand auf Platz eins bzw. laufender Partie. */
export function sieger(partie: EasyPokerPartie): number | null {
  if (!partie.fertig) return null;
  const [erster, zweiter] = platzierungen(partie);
  if (!erster) return null;
  if (!zweiter) return erster.seat;
  return erster.points === zweiter.points ? null : erster.seat;
}
