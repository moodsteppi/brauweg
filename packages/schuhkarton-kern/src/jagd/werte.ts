/**
 * Alle Spielzahlen der Fangjagd an EINER Stelle; die Maße des Hauses stehen in arena.ts. Wer eine Zahl in eine Regeldatei
 * schreibt, macht sie für das Ausbalancieren unsichtbar. Eingestellt sind sie mit Bots, noch nicht mit Leuten: Allein gewinnen
 * Menschen dort 68 %, zu zweit 57 %, zu dritt 59 % (je 80 Runden). Wer hier dreht, misst vorher und nachher
 * (test/jagd-ausgleich-simulation.ts).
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
  2: { kaesten: 6, schluessel: 4, kastenRiegel: 2, riegel: 3 },
  3: { kaesten: 9, schluessel: 7, kastenRiegel: 2, riegel: 4 },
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
  /** Umgeworfen rutscht man noch: So schnell klingt das Tempo am Boden ab (je Sekunde). */
  reibung: 7,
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
  jeMeter: 0.1,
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
  abstellen: 0.7,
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

/** Was das Alien hört, wenn es jemanden nicht sieht. `weite`: So weit von seiner Hand, auch durch Mauern; `alle`: höchstens so oft je Mensch. */
export const GERAEUSCH = {
  schritte: { weite: 17, alle: 1.3 },
  poltern: { weite: 18, alle: 0.6 },
  ruetteln: { weite: 16, alle: 2.4 },
  /** Ein Fehler beim Knacken und ein aufspringender Riegel hallen durchs halbe Haus. */
  scheppern: { weite: 34, alle: 0.5 },
  knacken: { weite: 30, alle: 0 },
  fluestern: { weite: 99, alle: 0 },
  /** Fällt jemand tiefer, poltert es. */
  tief: 0.6,
  /** So weit liegt der gehörte Ort höchstens daneben. */
  streuung: 1.8,
} as const;

// ---------------------------------------------------------------- Alien

export const ALIEN = {
  /** Halbmesser des Lichtkreises um die Hand. Nur darin, und nur im selben Zimmer oder durch eine Tür, sieht es Menschen, Spuren und wie weit ein Ausgang ist. */
  licht: 9.5,
  handTempo: 13,
  /** Meter je Sekunde im Quadrat. Aus dem Stand braucht die Hand damit 0,2 s bis zum Höchsttempo. */
  handKraft: 70,
  /** Auf einen Griff hin schießt sie so viel schneller los: Wer getippt hat, will nicht zusehen, wie sie hinterherkommt. */
  sprint: 2.2,
  /** Verzeihen beim Zielen: Wer in diesem Abstand vom Finger ist (bis zum Rand gemessen), gilt als gemeint. Auf dem Handy ist das gut eine Fingerbreite. */
  umkreis: 1.7,
  /** So nah an der Stelle beginnt der Anlauf; den Rest legt sie darin zurück. */
  angekommen: 0.9,
  /** Kommt sie so lange nicht hin, verfällt der Griff. */
  griffFrist: 2.5,
  /** So hoch schwebt die Hand über der obersten Fläche. */
  schweben: 1.6,
  /** Tiefer kommt sie keiner Fläche: Sonst zöge sie, wen sie trägt, durch die Wand. */
  luft: 0.7,
  /** So viele Sekunden vor einer höheren Kante beginnt sie zu steigen. */
  voraus: 0.5,
  /**
   * Gezielt wird dorthin, wo der Gemeinte am Ende des Anlaufs wäre, liefe er so weiter; dort liegt auch der Schatten. Wer steht oder
   * geradeaus rennt, hängt also in der Hand. Entkommen kann, wer beim Schatten sofort einen Haken schlägt oder verschwindet: Bricht er
   * aus, rückt die Stelle ihm nur so schnell nach.
   */
  anlauf: 0.45,
  nachlauf: 1.5,
  /** Anlauf, wenn ein besetztes Glas näher als `lauerNaehe` ist. */
  anlaufLauern: 0.9,
  lauerNaehe: 3,
  griffWeite: 0.9,
  fehlgriffPause: 0.8,
  /** Nachdem ihr jemand entwischt ist. */
  entwischtPause: 1.2,
  /** So nah an der Ablage lässt sie los. */
  ablegen: 0.5,
  ablageFrist: 5,
} as const;

/**
 * Der Faustschlag: Er wirft um, wer in der Nähe ist, auch im Versteck, und zertrümmert, was direkt darunter ist. Danach kann die Hand fast
 * sofort wieder greifen, aber lange nicht wieder schlagen.
 */
export const SCHLAG = {
  /** So lange holt sie sichtbar aus: Wer aufpasst, ist dann schon im Mauseloch oder weg. */
  anlauf: 0.45,
  umkreis: 5.5,
  /** Schwung vom Einschlag weg: dicht daran und am Rand der Welle. */
  wurf: { nah: 7, fern: 4.5, hoch: 4.6 },
  /** So lange liegt man; das meiste davon ist Flug und Rutschen. */
  liegen: 1.25,
  /** So weit neben der Faust geht ein Ding oder ein Stück Wand noch kaputt. */
  bruch: 1.1,
  griffPause: 0.4,
  pause: 9,
  /** So lange liegt die Faust noch da. */
  geste: 0.35,
} as const;

/** Vom fernsten Ausgang bis zum Glas braucht die Hand gut zwei Sekunden: Wer dort fleißig zappelt, kommt gerade noch los. */
export const TRAGEN = {
  hoechstens: 6,
  /** Fleißiges Tippen verkürzt bis hierher; jedes Tippen um `schritt` Sekunden. */
  mindestens: 2.2,
  schritt: 0.22,
} as const;

// ---------------------------------------------------------------- Pannen und Reparieren

export const WEG = {
  /** Beim Anpfiff repariert es schon etwas, mindestens so lange: der Vorsprung, um aus dem kleinen Haus und ins erste Versteck zu kommen. */
  vorsprung: 9,
  /** Und höchstens so lange. Wer das Minispiel zum ersten Mal sieht, soll nicht in ein Haus zurückkommen, in dem schon alles aufgeschlossen ist. */
  vorsprungHoechstens: 14,
  dauer: { geht: 2, kommt: 1.5 },
  mindestens: 4,
  /** Länger bleibt es nicht: Dann ist es zurück, und die Panne ist noch da. */
  hoechstens: 22,
  /** Unter so vielen Sekunden fertig: Es hört beim Zurückkommen, wo ungefähr jemand ist. */
  schnell: 8,
  /** So lange nimmt das Spiel nach einem Fehler nichts an. */
  sperre: 0.8,
  /** So viel Leitung rechnen Kessel, Fliege und Suppe zugunsten des Spielers. */
  leitung: 0.2,
} as const;

/**
 * Pannen: Immer wieder geht im Haus etwas kaputt und stört das Alien, die Menschen nie. Es darf damit weiterspielen, aber von allein wird
 * nichts wieder heil.
 */
export const PANNE = {
  /** Sekunden bis zur ersten, nachdem es zum ersten Mal da ist, und von einer zur nächsten. */
  erste: { von: 10, bis: 16 },
  naechste: { von: 30, bis: 42 },
  /** Mehr auf einmal gibt es nicht; die nächste wartet dann. */
  hoechstens: 2,
  /** In so vielen letzten Sekunden der Runde geht nichts mehr kaputt. */
  keineVorEnde: 20,
  /** Kabel: Das Licht ist aus. Nur noch so viel vom Lichtkreis bleibt. */
  dunkel: 0.5,
  /** Suppe: Rauch. Es sieht weniger weit und keine Spuren. */
  rauch: 0.75,
  /** Fliege: Sie kitzelt. Jede Pause der Hand dauert so viel länger. */
  kitzeln: 1.6,
  /** Socken: kalte Füße. Nur noch so schnell ist es. */
  kalt: 0.68,
  // Kessel: Er pfeift so laut, dass es nichts mehr hört. Dafür braucht es keine Zahl.
} as const;
/** Der Lichtkreis bei diesen Pannen. */
export const lichtWeite = (pannen: readonly { spiel: SpielArt }[]): number =>
  pannen.reduce<number>((w, { spiel }) => w * (spiel === 'kabel' ? PANNE.dunkel : spiel === 'suppe' ? PANNE.rauch : 1), ALIEN.licht);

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
