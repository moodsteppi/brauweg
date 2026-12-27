/**
 * Alle Spielzahlen der Fangjagd an EINER Stelle; die Maße des Hauses stehen in arena.ts. Wer eine Zahl in eine Regeldatei
 * schreibt, macht sie für das Ausbalancieren unsichtbar. Eingestellt sind sie mit Bots, noch
 * nicht mit Leuten: Allein gewinnen Menschen dort 61 %, zu zweit 67 %, zu dritt 66 % (je 120 Runden). Wer hier dreht, misst vorher und nachher (test/jagd-ausgleich-simulation.ts).
 */
import type { DurchgangArt, Farbe, Form, KnackArt, Menschenzahl, Muster, SpielArt, Zahlen } from './typen.js';

/** Takte je Sekunde. Server, Vorhersage im Client und Tests rechnen mit genau diesem Schritt. */
export const TAKT = 20;
export const DT = 1 / TAKT;
/** So viele Ereignisse hält der Server für Leitungen vor, die gerade Bilder auslassen. */
export const EREIGNISSE_MERKEN = 200;

export const RUNDE = { dauer: 210, endspurt: 45 } as const;

/** Zu mehreren knackt es sich schneller, und das Alien hat nur eine Hand: Darum wächst die Arbeit etwas stärker als die Zahl der Menschen. */
export const JE_ZAHL: Record<Menschenzahl, Omit<Zahlen, 'menschen'>> = {
  1: { kaesten: 5, schluessel: 3, kastenRiegel: 2, riegel: 2 },
  2: { kaesten: 7, schluessel: 6, kastenRiegel: 2, riegel: 3 },
  3: { kaesten: 9, schluessel: 8, kastenRiegel: 3, riegel: 4 },
};
export const zahlenFuer = (menschen: Menschenzahl): Zahlen => ({ menschen, ...JE_ZAHL[menschen] });

// ---------------------------------------------------------------- Menschen

export const MENSCH = {
  radius: 0.25,
  hoehe: 1.1,
  /** Meter je Sekunde. */
  tempo: 4.8,
  /** Bis zu diesem Tempo hört einen niemand. Das ist etwas mehr als der halbe Weg am Stick. */
  leise: 2.7,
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
  /** So lange sieht das Alien noch, wer eben in ein Versteck läuft. Ohne das wäre niemand zu fangen: Das nächste ist nie weit. */
  untertauchen: 0.8,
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
  /** Sekunden von einem Ende zum anderen; unter dem Boden kommt je Meter `jeMeter` dazu (gangDauer in arena.ts). */
  dauer: { brett: 0.8, klappe: 0.8, fenster: 1.0, luke: 1.1, gitter: 1.0 } satisfies Record<DurchgangArt, number>,
  jeMeter: 0.12,
  /** So nah muss man stehen, waagerecht und in der Höhe. */
  reichweite: 0.95,
  hoehe: 0.4,
  /** Wie viele der vier Ausgänge sich diese Runde öffnen lassen. */
  offenHaus: 3,
  /** Welches Spiel der erste, zweite, dritte ... Riegel ist; danach von vorn. An jedem Ausgang beginnt es mit seinem eigenen. */
  spiele: {
    brett: ['hebel'],
    klappe: ['schloss', 'pfeile', 'schraube', 'hebel'],
    fenster: ['hebel', 'schloss', 'pfeile', 'schraube'],
    luke: ['pfeile', 'schraube', 'hebel', 'schloss'],
    gitter: ['schraube', 'hebel', 'schloss', 'pfeile'],
  } satisfies Record<DurchgangArt, readonly KnackArt[]>,
} as const;

export const KASTEN = {
  /** So nah am Rand muss man stehen. */
  reichweite: 0.75,
  /** Das Spiel des ersten Riegels ist das der eigenen Nummer, dann geht es der Reihe nach weiter: Nebeneinander steht nie zweimal dasselbe. */
  spiele: ['schloss', 'pfeile', 'schraube', 'hebel'] as readonly KnackArt[],
} as const;

/**
 * Knackspiele. `schritte`: So viele gute Züge öffnen einen Riegel; einer dauert einen geübten Menschen drei bis vier Sekunden. `abstand`:
 * So viel liegt mindestens zwischen zwei guten Zügen, weit unter dem, was ein Finger schafft (siehe SPIEL).
 */
export const KNACK = {
  schloss: { schritte: 3, abstand: 0.25, puffer: 0, /** Wie oft je Sekunde der Zeiger hinüberpendelt. */ tempo: { von: 0.75, bis: 1.05 }, breite: 0.2 },
  hebel: { schritte: 12, abstand: 0.05, puffer: 0.3 },
  pfeile: { schritte: 5, abstand: 0.08, puffer: 0.3 },
  schraube: { schritte: 2, abstand: 0, puffer: 0, tempo: { von: 0.7, bis: 0.95 }, gruen: { von: 0.6, bis: 0.74 }, breite: 0.2 },
} as const;
export const KNACKEN = {
  /** So lange nimmt das Spiel nach einem Fehler nichts an. */
  sperre: 0.7,
  /** Älter darf das Bild nicht sein, nach dem jemand getippt hat. Darin stecken Hin- und Rückweg und das Gleiten im Gerät. */
  leitung: 0.35,
} as const;

// ---------------------------------------------------------------- Dinge und Spuren

export const DINGWERTE = {
  /** Ausholen, bevor die Hand ein Ding hebt oder wegweht. Kürzer als bei einem Menschen: Es läuft ja nicht weg. */
  anlauf: 0.35,
  /** Nach dem Abstellen greift sie so lange nicht. */
  abstellen: 0.35,
  /** Nach dem Wegwehen eine Sekunde, damit niemand im selben Zug gefangen wird. */
  wehen: 1,
  /** So lange ist es in der Luft, und so weit fliegt es. */
  flug: 0.7,
  weite: { von: 4, bis: 7 },
  /** So lange sieht man die Hand noch pusten. */
  geste: 0.5,
  /** Verzeihen beim Zielen auf ein Ding. */
  umkreis: 0.35,
} as const;

export const SPUR = {
  plaetze: 96,
  /** Meter zwischen zwei Tritten. */
  schritt: 0.6,
  /** So weit neben der Mitte sitzt ein Fuß. */
  breite: 0.11,
  /** Sekunden, bis ein Abdruck weg ist. */
  schnee: 25,
  farbe: 20,
  /** So viele Tritte färbt eine Sohle ab. */
  tritte: 14,
} as const;

/** Was das Alien hört, wenn es jemanden nicht sieht. `weite`: So weit von seiner Hand; `alle`: höchstens so oft je Mensch. */
export const GERAEUSCH = {
  schritte: { weite: 13, alle: 1.3 },
  poltern: { weite: 14, alle: 0.6 },
  ruetteln: { weite: 12, alle: 2.4 },
  /** Ein Fehler beim Knacken und ein aufspringender Riegel hallen durchs halbe Haus. */
  scheppern: { weite: 26, alle: 0.5 },
  knacken: { weite: 22, alle: 0 },
  fluestern: { weite: 99, alle: 0 },
  /** Fällt jemand tiefer, poltert es. */
  tief: 0.6,
  /** So weit liegt der gehörte Ort höchstens daneben. */
  streuung: 1.8,
} as const;

// ---------------------------------------------------------------- Alien

export const ALIEN = {
  /** Halbmesser des Lichtkreises um die Hand. Nur darin sieht es Menschen, Spuren und wie weit ein Ausgang ist. */
  licht: 8.5,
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
  anlauf: 0.4,
  /** Anlauf, wenn ein besetztes Glas näher als `lauerNaehe` ist. */
  anlaufLauern: 0.9,
  lauerNaehe: 3,
  griffWeite: 0.7,
  fehlgriffPause: 1.2,
  /** Nachdem ihr jemand entwischt ist. */
  entwischtPause: 1.2,
} as const;

/** Vom fernsten Ausgang bis zum Glas braucht die Hand gut zwei Sekunden: Wer dort fleißig zappelt, kommt gerade noch los. */
export const TRAGEN = {
  hoechstens: 6,
  /** Fleißiges Tippen verkürzt bis hierher; jedes Tippen um `schritt` Sekunden. */
  mindestens: 2.2,
  schritt: 0.22,
} as const;

// ---------------------------------------------------------------- Das Alien muss weg

export const WEG = {
  /** Beim Anpfiff ist es schon weg, mindestens so lange: der Vorsprung, um aus dem Karton und ins erste Versteck zu kommen. */
  vorsprung: 8,
  /** Sekunden nach jeder Rückkehr bis zum nächsten Ruf. */
  naechsterRuf: { von: 30, bis: 42 },
  /** In so vielen letzten Sekunden der Runde ruft nichts mehr. */
  keinRufVorEnde: 40,
  dauer: { ruf: 4, geht: 2, kommt: 2.5 },
  mindestens: 5,
  hoechstens: 16,
  /** Unter so vielen Sekunden fertig: Es hört beim Zurückkommen, wo ungefähr jemand ist. */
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
  /** So viele gute Züge am Hebel (KNACK.hebel) befreien, gleich von wie vielen Leuten. */
  zuege: 14,
  /** Tippen von innen übernimmt höchstens diesen Anteil, je Tippen `schritt`. */
  tippenHoechstens: 0.35,
  schritt: 0.03,
  reichweite: 0.8,
} as const;
