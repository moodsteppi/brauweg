/**
 * Brosiedler-Kern: der Spielstand und die Befehle.
 *
 * Der Spielstand ist ein schlichtes Objekt aus Zahlen, Texten und Feldern —
 * ohne Map, Set oder Klassen —, damit `speichern` ihn ohne Übersetzung als
 * JSON schreiben kann und ein später geladener Stand bitgleich weiterläuft.
 * Einzige Ausnahme ist `abgeleitet`: Das sind Zwischenergebnisse (Einfluss,
 * Straßenanschluss, Dienst-Abdeckung), die sich jederzeit aus dem Rest neu
 * rechnen lassen und deshalb nie gespeichert werden.
 */

import type {
  Botstaerke,
  Dienst,
  Fruchtbarkeit,
  GebaeudeId,
  Grund,
  Inselgroesse,
  Klima,
  Schiffsart,
  Stufe,
  Ware,
} from './katalog';

export type Lager = Record<Ware, number>;

export interface Einstellungen {
  saat: number;
  /** 0–3 Bot-Siedler. */
  bots: number;
  staerke: Botstaerke;
  kampf: boolean;
  spielerName?: string;
}

/**
 * Die Karte als flache, typisierte Felder (Index = y * breite + x). Bei
 * 256 × 256 Feldern wäre ein Objekt oder Text je Feld zehnmal so groß, und
 * jedes Durchlaufen ginge durch verstreuten Speicher.
 */
export interface Karte {
  breite: number;
  hoehe: number;
  /** Index in BOEDEN (0 Wasser … 4 Berg). */
  boden: Uint8Array;
  /** Terrassenstufe der Berge (0–4), sonst 0. */
  stufe: Uint8Array;
  /** Inselnummer je Feld, -1 für Wasser. */
  insel: Int16Array;
  /** 1 = Baum. */
  baum: Uint8Array;
  /** 1 = Straße. */
  strasse: Uint8Array;
  /** Id des Gebäudes auf dem Feld, sonst 0. */
  belegt: Int32Array;
}

export interface Insel {
  id: number;
  name: string;
  klima: Klima;
  groesse: Inselgroesse;
  fruchtbarkeiten: Fruchtbarkeit[];
  /** Begrenzungsrechteck (einschließlich). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  mitteX: number;
  mitteY: number;
  /** Zahl der Landfelder. */
  felder: number;
  startinsel: boolean;
  /** Spieler-Id oder -1. Eine Insel gehört genau einem Siedler, dem mit dem Kontor. */
  besitzer: number;
  lager: Lager;
  /** Takt, seit dem eine Endware fehlt (für die Mangel-Meldung), -1 = keine Lücke. */
  mangelSeit: Partial<Record<Ware, number>>;
  /** Takt der letzten Eroberung, -1 = nie. Bots lassen frisch eroberte Inseln eine Weile in Ruhe. */
  erobertAm: number;
}

export interface Haus {
  stufe: Stufe;
  zufriedenheit: number;
  /** Geglättete Versorgung (0–1), wie in der Probe. */
  versorgung: number;
  /** Sekunden voll versorgt, Richtung Aufstieg. */
  zaehler: number;
  /** Bit i: Bedürfnis i der Stufe (siehe `beduerfnisse`) war im letzten Takt nicht erfüllt. */
  mangel: number;
  /** Der Aufstieg zum Adel wartet auf Platz für das größere Haus. */
  wartetAufPlatz: boolean;
}

export interface Gebaeude {
  id: number;
  art: GebaeudeId;
  x: number;
  y: number;
  drehung: number;
  besitzer: number;
  insel: number;
  stillgelegt: boolean;
  /** Betriebe: arbeitet gerade an einer Einheit. */
  laeuft: boolean;
  fortschritt: number;
  /** Kontor und Werft: Wasserfeld, an dem Schiffe anlegen, sonst -1. */
  hafen: number;
  haus: Haus | null;
  /** Kontor: aufgelaufener Beschuss in Sekunden. */
  beschuss: number;
  /** Werft: Schiff im Bau. */
  bau: { art: Schiffsart; rest: number } | null;
  /** Takt der Errichtung, nur für die Anzeige. */
  seit: number;
  /** Holzfäller: Bäume in Reichweite beim letzten Arbeitsbeginn. */
  wald: number;
}

export interface Ladeauftrag {
  ware: Ware;
  /** Bis zu dieser Menge wird geladen. */
  menge: number;
}

export interface Halt {
  insel: number;
  laden: Ladeauftrag[];
  entladen: Ware[];
}

export interface Route {
  halte: Halt[];
}

export type Schiffszustand = 'liegt' | 'faehrt' | 'laedt';

export interface Schiff {
  id: number;
  art: Schiffsart;
  /** Spieler-Id; -1 Piraten, -2 fahrender Händler. */
  besitzer: number;
  name: string;
  x: number;
  y: number;
  /** Kurs in Grad: 0 = Osten (+x), 90 = Süden (+y). */
  kurs: number;
  zustand: Schiffszustand;
  /** Felder (Index) des aktuellen Weges, das Ziel zuletzt. */
  weg: number[];
  wegIndex: number;
  warten: number;
  ladung: Partial<Record<Ware, number>>;
  route: Route | null;
  /** Index des nächsten Halts der Route. */
  halt: number;
  lebenspunkte: number;
  /** Kriegsschiff: Id des angegriffenen Kontors, sonst -1. */
  angriff: number;
  /** Frei gesetztes Fahrziel (Feldindex) oder -1. */
  ziel: number;
  /** Piraten: Takt des Abzugs; Händler: nächster Halt. */
  merker: number;
  /** Piraten: Id des gejagten Schiffs oder -1. */
  beute: number;
  /**
   * Handelsschiff: angefangener Umlauf aus `nachrechnen` (Anteil 0–1) samt
   * der Haltfolge, für die er gilt. Fehlt in älteren Ständen.
   */
  nachUmlauf?: { schluessel: string; anteil: number };
}

export interface Botzustand {
  staerke: Botstaerke;
  naechsteHandlung: number;
  /** Frühester Takt für den nächsten Angriff. */
  naechsterAngriff: number;
}

/**
 * Stehender Auftrag an den fahrenden Händler, abgearbeitet, sobald er an
 * einem eigenen Kontor anlegt — mit dem Lager dieser Insel: kaufen, bis
 * `grenze` im Lager liegt; verkaufen, was über `grenze` liegt.
 */
export interface Handelsauftrag {
  ware: Ware;
  richtung: 'kaufen' | 'verkaufen';
  grenze: number;
}

export interface Spieler {
  id: number;
  name: string;
  farbe: number;
  bot: Botzustand | null;
  taler: number;
  /** Insel-Id der Heimat, -1 wenn verloren. */
  heimat: number;
  /** Höchste je erreichte Stufe (Index in STUFEN). */
  hoechsteStufe: number;
  /** Index = Zielstufe. Gesperrt heißt: nur noch die Vorhut steigt dorthin auf. */
  aufstiegSperre: boolean[];
  /** Ziel-Id → Takt, an dem es erreicht wurde. */
  ziele: Record<string, number>;
  /** Letzte Kassenrechnung je Minute. */
  steuer: number;
  unterhalt: number;
  /** Zähler für Ziele, die keine Zustandsgröße sind. */
  eroberungen: number;
  piratenVersenkt: number;
  handelsauftraege: Handelsauftrag[];
}

export type Ereignisart =
  | 'haus_aufgestiegen'
  | 'stufe_erreicht'
  | 'ziel_erreicht'
  | 'mangel'
  | 'schiff_fertig'
  | 'insel_gegruendet'
  | 'insel_erobert'
  | 'insel_verloren'
  | 'kontor_beschossen'
  | 'piraten_gesichtet'
  | 'piraten_ueberfall'
  | 'schiff_versenkt'
  | 'aufstieg_wartet_platz'
  | 'haendler_besuch';

export interface Ereignis {
  nr: number;
  takt: number;
  /** Für wen; -1 = für alle. */
  spieler: number;
  art: Ereignisart;
  daten: Record<string, string | number>;
}

export interface Haendler {
  vorrat: Lager;
  nachfrage: Lager;
}

/**
 * Zwischenergebnisse, die sich jederzeit aus dem Rest neu rechnen lassen und
 * deshalb nie gespeichert werden. Neu gerechnet wird nur, was sich geändert
 * hat: der Einfluss Gebäude für Gebäude (als Zähler je Feld, damit auch das
 * Abreißen ohne Neuaufbau geht), Straßennetz und Dienste Insel für Insel.
 */
export interface Abgeleitet {
  /** Je Spieler: wie viele eigene Einflussgebäude das Feld abdecken. */
  einfluss: Uint16Array[];
  /** Inseln, deren Straßennetz, Dienste und Lagerplatz neu zu rechnen sind. */
  schmutzig: Set<number>;
  /** Gebäude-Id → Weglänge zum Lager (-1 = nicht angeschlossen). */
  anschluss: Map<number, number>;
  /** Gebäude-Id → Bits der Dienste in Reichweite (nur Häuser). */
  dienste: Map<number, number>;
  nachId: Map<number, Gebaeude>;
  /** Je Insel: Lagerplatz je Ware. */
  lagerMax: number[];
  /** Je Insel: Häuser in Versorgungsreihenfolge (höhere Stufe zuerst, dann nach Id). */
  haeuser: Gebaeude[][];
  /** Wasserwege, Schlüssel start * Felder + ziel. Wasser ändert sich nie. */
  wege: Map<number, number[] | null>;
  /** Geänderte Felder (Straße, Baum) mit Kartenversion, für `sichtFuer(…, seit)`. */
  kartenLog: { version: number; feld: number }[];
  /** Älteste Version, ab der das Log lückenlos ist. */
  kartenLogAb: number;
  /**
   * Kennung dieses Aufbaus (neu bei jedem `neuAbleiten`, also nach jedem
   * Laden). Ein geladener Stand kann dieselbe Kartenversion tragen wie der
   * vorige, obwohl andere Straßen und Bäume darauf stehen; erst die Kennung
   * sagt, ob ein Delta-Cursor überhaupt zu diesem Stand gehört.
   */
  kennung: number;
}

export interface Spielstand {
  version: number;
  saat: number;
  takt: number;
  zufall: number;
  einstellungen: Einstellungen;
  karte: Karte;
  inseln: Insel[];
  spieler: Spieler[];
  gebaeude: Gebaeude[];
  schiffe: Schiff[];
  naechsteId: number;
  haendler: Haendler;
  naechsterPirat: number;
  ereignisse: Ereignis[];
  naechsteEreignisNr: number;
  /** Zählt hoch, sobald sich Bäume oder Straßen ändern. */
  kartenVersion: number;
  /** Zählt hoch, sobald Gebäude dazukommen, wegfallen, aufsteigen oder den Besitzer wechseln. */
  gebaeudeVersion: number;
  /**
   * Takt der letzten Eroberung durch irgendeinen Bot. Aus den Inselbesitzern
   * lässt er sich nicht zuverlässig ablesen, sobald eine Insel weiterwandert.
   * Fehlt in älteren Ständen (= nie).
   */
  letzteBotEroberung?: number;
  abgeleitet: Abgeleitet;
}

// ---------------------------------------------------------------------------
// Befehle
// ---------------------------------------------------------------------------

export type Befehl =
  | { art: 'bauen'; gebaeude: GebaeudeId; x: number; y: number; drehung?: number }
  | { art: 'abreissen'; id: number }
  | { art: 'strasse'; felder: [number, number][] }
  | { art: 'strasseEntfernen'; felder: [number, number][] }
  | { art: 'stilllegen'; id: number; still: boolean }
  | { art: 'aufstiegSperre'; stufe: Stufe; gesperrt: boolean }
  | { art: 'schiffBauen'; werft: number; schiff: Schiffsart }
  | { art: 'route'; schiff: number; route: Route | null }
  | { art: 'fahren'; schiff: number; x: number; y: number }
  | { art: 'handel'; insel: number; ware: Ware; menge: number }
  | { art: 'handelsauftraege'; auftraege: Handelsauftrag[] }
  | { art: 'aufforsten'; felder: [number, number][] }
  | { art: 'angriff'; schiff: number; ziel: number | null };

export type Ergebnis = { ok: true; id?: number } | { ok: false; grund: Grund };

export type { Dienst };
