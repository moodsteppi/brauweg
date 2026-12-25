/**
 * Alle Spielzahlen der Fangjagd an EINER Stelle; die Maße des Hauses stehen in arena.ts. Wer eine Zahl in eine Regeldatei
 * schreibt, macht sie für das Ausbalancieren unsichtbar. Eingestellt sind sie mit Bots, noch
 * nicht mit Leuten: Menschen gewinnen dort 54 bis 63 %, je nach Besetzung. Wer hier dreht, misst vorher und nachher (test/jagd-ausgleich-simulation.ts).
 */
import type { DurchgangArt, Farbe, Form, Menschenzahl, Muster, SpielArt, Zahlen } from './typen.js';

/** Takte je Sekunde. Server, Vorhersage im Client und Tests rechnen mit genau diesem Schritt. */
export const TAKT = 20;
export const DT = 1 / TAKT;
/** So viele Ereignisse hält der Server für Leitungen vor, die gerade Bilder auslassen. */
export const EREIGNISSE_MERKEN = 200;

export const RUNDE = { dauer: 240, endspurt: 45 } as const;

export const JE_ZAHL: Record<Menschenzahl, Omit<Zahlen, 'menschen'>> = {
  1: { klemmt: 1 },
  2: { klemmt: 1.35 },
  3: { klemmt: 1.9 },
};
export const zahlenFuer = (menschen: Menschenzahl): Zahlen => ({ menschen, ...JE_ZAHL[menschen] });

// ---------------------------------------------------------------- Menschen

export const MENSCH = {
  radius: 0.25,
  hoehe: 1.1,
  /** Meter je Sekunde. */
  tempo: 4.2,
  /** Bis zu diesem Tempo hört einen niemand. Das ist etwas mehr als der halbe Weg am Stick. */
  leise: 2.4,
  schwerkraft: 22,
  sprung: 1.1,
  /** Anteil des Lauftempos, den man in der Luft noch lenkt; der Rest bleibt vom Anlauf. */
  luftSteuerung: 0.8,
  /** So früh vor der Landung bzw. so spät nach der Kante zählt der Sprungknopf noch. */
  vorlauf: 0.12,
  nachsicht: 0.1,
  /** Darunter gilt der Stick als losgelassen. */
  eingabeTot: 0.15,
  /** So hohe Absätze läuft man einfach hinauf, in der Luft weniger. */
  stufe: 0.3,
  stufeLuft: 0.12,
  /** Nach dem Befreien unangreifbar. */
  unangreifbar: 2,
} as const;

export const KANTE = {
  /** Höchste Kante über der Absprungfläche. */
  hoehe: 1.6,
  /** So weit über den Füßen fassen die Hände. */
  arme: 0.6,
  /** So nah muss man vor der Kante sein, gemessen vom Rand der Figur. */
  naehe: 0.12,
  dauer: 0.35,
  /** So weit hinter der Kante steht man danach. */
  dahinter: 0.3,
} as const;

// ---------------------------------------------------------------- Durchgänge

export const DURCHGANG = {
  /** Sekunden von einem Ende zum anderen. */
  dauer: { spalt: 1.1, loch: 1.4, brett: 4.6, klappe: 1.0, fenster: 1.2, luke: 1.8 } satisfies Record<DurchgangArt, number>,
  /** So nah muss man stehen, waagerecht und in der Höhe. */
  reichweite: 0.95,
  hoehe: 0.4,
  /** Wie viele Wege je Runde offen sind: aus dem Startraum und aus dem Haus. */
  offenStart: 2,
  offenHaus: 2,
  /**
   * So viele Sekunden drückt einer allein an einem klemmenden Ausgang, zusammengezählt: Was geschafft ist, bleibt. Länger, als das
   * Alien am Stück wegbleibt, sonst wäre die Runde nach seiner ersten Aufgabe vorbei. Die Klappe geht schneller, weil sie offen im
   * Flur liegt.
   */
  aufdruecken: { spalt: 0, loch: 0, brett: 0, klappe: 26, fenster: 33, luke: 32 } satisfies Record<DurchgangArt, number>,
  /** Jede weitere Person drückt so viel dazu. */
  helfer: 0.5,
} as const;

/** Was das Alien hört, wenn es jemanden nicht sieht. `weite`: So weit von seiner Hand; `alle`: höchstens so oft je Mensch. */
export const GERAEUSCH = {
  schritte: { weite: 9, alle: 1.3 },
  poltern: { weite: 9, alle: 0.6 },
  /** Die Tür knarrt durchs ganze Haus. */
  knarren: { weite: 99, alle: 0 },
  ruetteln: { weite: 13, alle: 2.6 },
  /** Fällt jemand tiefer, poltert es. */
  tief: 0.6,
  /** So weit liegt der gehörte Ort höchstens daneben. */
  streuung: 1.6,
} as const;

// ---------------------------------------------------------------- Alien

export const ALIEN = {
  handTempo: 12,
  /** Meter je Sekunde im Quadrat. Aus dem Stand braucht die Hand damit 0,2 s bis zum Höchsttempo. */
  handKraft: 60,
  /**
   * Erst wenn die Hand so nah am Finger ist, beginnt der Anlauf: Ein schneller Wisch greift nicht unterwegs. Folgt der Finger
   * einem Rennenden, hinkt die Hand mit handKraft 0,15 m nach; darunter griffe sie dabei nie.
   */
  angekommen: 0.3,
  /** Verzeihen beim Zielen: Wer in diesem Abstand vom Finger ist (bis zum Rand gemessen), gilt als gemeint. */
  umkreis: 0.8,
  /** So hoch schwebt die Hand über der obersten Fläche. */
  schweben: 1.6,
  /** Tiefer kommt sie keiner Fläche: Sonst zöge sie, wen sie trägt, durch die Wand. */
  luft: 0.7,
  /** So viele Sekunden vor einer höheren Kante beginnt sie zu steigen. */
  voraus: 0.5,
  anlauf: 0.45,
  /** Anlauf, wenn ein besetztes Glas näher als `lauerNaehe` ist. */
  anlaufLauern: 0.9,
  lauerNaehe: 3,
  griffWeite: 0.55,
  griffHoehe: 1.2,
  fehlgriffPause: 1.2,
  /** Nachdem ihr jemand entwischt ist. */
  entwischtPause: 1.2,
} as const;

/** Vom fernsten Ausgang bis zum Glas braucht die Hand zweieinhalb Sekunden: Wer dort fleißig zappelt, kommt gerade noch los. Aus dem Flur nicht mehr. */
export const TRAGEN = {
  hoechstens: 6,
  /** Fleißiges Tippen verkürzt bis hierher; jedes Tippen um `schritt` Sekunden. */
  mindestens: 2.2,
  schritt: 0.22,
} as const;

export const KLOPFEN = {
  anlauf: 0.3,
  umkreis: 2.5,
  benommen: 0.7,
  /** So lange schützt danach kein Versteck. */
  aufgescheucht: 2.5,
  pause: 7,
  /**
   * Zu Beginn: So lange ist der Tisch im Startraum sicher, bis das Alien das erste Mal gerufen wird. Ohne das saß fast die Hälfte
   * derer, die sich erst einmal umsehen, im Glas, bevor sie auch nur eine Gelegenheit zum Weglaufen hatten.
   */
  anfangs: 24,
} as const;

// ---------------------------------------------------------------- Das Alien muss weg

export const WEG = {
  /** Sekunden bis zum ersten Ruf und nach jeder Rückkehr bis zum nächsten. Der erste kommt früh, damit alle aus dem Startraum können. */
  ersterRuf: { von: 14, bis: 22 },
  naechsterRuf: { von: 38, bis: 52 },
  /** In so vielen letzten Sekunden der Runde ruft nichts mehr. */
  keinRufVorEnde: 40,
  dauer: { ruf: 4, geht: 2, kommt: 2.5 },
  mindestens: 5,
  hoechstens: 16,
  /** Unter so vielen Sekunden fertig: Die Klopfpause ist weg. */
  schnell: 8,
  /** So lange nimmt das Spiel nach einem Fehler nichts an. */
  sperre: 0.8,
  /** So viel Leitung rechnen Kessel, Fliege und Suppe zugunsten des Spielers. */
  leitung: 0.2,
} as const;

export const SPIELE: readonly SpielArt[] = ['kessel', 'fliege', 'suppe', 'kabel', 'socken'];
/**
 * `abstand`: So viele Sekunden liegen mindestens zwischen zwei guten Zügen, damit ein verändertes Gerät nicht in einem Takt
 * fertig ist. Er liegt weit unter dem, was ein Finger schafft, sonst träfe es auch Züge, die eine stockende Leitung bündelt.
 * Kessel und Suppe brauchen keinen: Einfüllen dauert, und zu schnelles Rühren spritzt.
 */
export const SPIEL = {
  kessel: { abstand: 0, becher: 3, /** Füllung je Sekunde. */ tempo: { von: 0.55, bis: 0.75 }, /** Untere Kante des grünen Felds. */ gruen: { von: 0.6, bis: 0.74 }, breite: 0.18 },
  fliege: {
    abstand: 0.25, treffer: 5, umkreis: 0.12,
    /** So weit fliegt sie von der Mitte des Felds weg. */
    ausschlag: 0.38,
    /** Schwingungen je Sekunde in der ersten Runde, und um wie viel jede weitere schneller ist. */
    tempo: { von: 0.11, bis: 0.15 }, schneller: 1.25,
  },
  suppe: {
    abstand: 0, runden: 6,
    /** Runden je Sekunde, die noch nicht spritzen, und so viele Runden Vorsprung verzeiht der Topf. */
    tempo: 1.3, vorsprung: 0.5,
    /** Weiter kann der Löffel zwischen zwei Zügen nicht gewandert sein (in Runden); dann wurde er neu angesetzt. */
    neuAngesetzt: 0.35,
  },
  kabel: { abstand: 0.25, farben: ['rot', 'blau', 'gelb', 'gruen'] as readonly Farbe[], formen: ['kreis', 'dreieck', 'quadrat', 'stern'] as readonly Form[] },
  socken: {
    abstand: 0.25, anzahl: 9,
    farben: ['rot', 'blau', 'gelb', 'gruen', 'lila'] as readonly Farbe[], muster: ['streifen', 'punkte', 'karo', 'sterne', 'ringel'] as readonly Muster[],
  },
} as const;

// ---------------------------------------------------------------- Glas

export const GLASWERTE = {
  /** Wird jemand so oft gefangen, hat das Alien gewonnen. */
  leben: 3,
  /** Nach so vielen Sekunden geht es von selbst auf; ist niemand mehr frei, der helfen könnte, schon nach `alleDrin`. */
  dauer: 25,
  alleDrin: 8,
  befreien: 3,
  helfer: 0.6,
  /** Tippen von innen spart höchstens so viele Sekunden, je Tippen `schritt`. */
  tippenHoechstens: 1,
  schritt: 0.08,
  reichweite: 0.8,
} as const;
