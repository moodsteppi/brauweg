/**
 * Alle Spielzahlen der Fangjagd an EINER Stelle; die Maße der Arena stehen in arena.ts. Wer eine Zahl in eine Regeldatei
 * schreibt, macht sie für das Ausbalancieren unsichtbar. Eingestellt sind sie mit Bots, noch
 * nicht mit Leuten: Menschen gewinnen dort 44 bis 56 %, je nach Besetzung. Wer hier dreht, misst vorher und nachher (test/jagd-ausgleich-simulation.ts).
 */
import type { BauwerkArt, Farbe, Form, GrossTeil, KleinTeil, Menschenzahl, Muster, SpielArt, TeilArt, Teilzahl, Zahlen } from './typen.js';

/** Takte je Sekunde. Server, Vorhersage im Client und Tests rechnen mit genau diesem Schritt. */
export const TAKT = 20;
export const DT = 1 / TAKT;
/** So viele Ereignisse hält der Server für Leitungen vor, die gerade Bilder auslassen. */
export const EREIGNISSE_MERKEN = 200;

export const RUNDE = { dauer: 360, endspurt: 60, /** Nachschub im Endspurt so viel schneller. */ endspurtFaktor: 2 } as const;

/** Je Besetzung. Exportiert, damit das Messwerkzeug auch diese Zahlen für einen Lauf umstellen kann. */
export const JE_ZAHL: Record<Menschenzahl, Omit<Zahlen, 'menschen'>> = {
  1: { muessenEntkommen: 1, glasDauer: 12 },
  2: { muessenEntkommen: 1, glasDauer: 25 },
  3: { muessenEntkommen: 2, glasDauer: 25 },
};
export const zahlenFuer = (menschen: Menschenzahl): Zahlen => ({ menschen, ...JE_ZAHL[menschen] });

// ---------------------------------------------------------------- Menschen

export const MENSCH = {
  radius: 0.25,
  hoehe: 1.1,
  /** Meter je Sekunde. */
  tempo: 4.2,
  tempoGross: 3.4,
  schwerkraft: 22,
  sprung: 1.1,
  sprungBallon: 1.8,
  /** Mit Ballon fällt man höchstens so schnell. */
  fallBallon: 3,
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
  /** Fällt man tiefer, ist man benommen. */
  fallHart: 3,
  fallBenommen: 0.8,
  /** Nach dem Befreien unangreifbar. */
  unangreifbar: 2,
  zeichenDauer: 2.5,
} as const;

export const KANTE = {
  /** Höchste Kante über der Absprungfläche. */
  hoehe: 1.6,
  hoeheBallon: 2.3,
  /** So weit über den Füßen fassen die Hände. */
  arme: 0.6,
  /** So nah muss man vor der Kante sein, gemessen vom Rand der Figur. */
  naehe: 0.12,
  dauer: 0.35,
  /** So weit hinter der Kante steht man danach. */
  dahinter: 0.3,
} as const;

export const KLETTERN = {
  tempo: { leiter: 2.8, netz: 2.8, seil: 2.2 },
  /**
   * Mit Brett oder Ballon im Arm; 0 = geht nicht. Das Regelwerk nennt keine Zahl. Ganz verbieten ginge nicht: Auf E2 kommt
   * kein Nachschub an, ein Brett für die letzte Leiter käme sonst nur über eine Rampe aus drei Brettern hinauf.
   */
  tempoGross: { leiter: 1.4, netz: 1.4, seil: 0 },
  /** So nah muss man an den Sprossen sein. */
  naehe: 0.45,
  /** Abstand der Figur von den Sprossen. */
  abstand: 0.15,
  /** Oben: So weit hinter den Sprossen steht man, und so lange dauert der letzte Schritt. */
  dahinter: 0.55,
  aussteigen: 0.15,
  abstoss: 1.5,
  pause: 0.3,
} as const;

/** Auf dem Sims Tun halten. */
export const AUSSTEIGEN = { dauer: 1.0 } as const;

// ---------------------------------------------------------------- Teile und Nachschub

export const KLEIN: readonly KleinTeil[] = ['schnur', 'klammer', 'feder', 'haken', 'klebeband', 'batterie'];
export const GROSS: readonly GrossTeil[] = ['brett', 'ballon'];
export const TEILE: readonly TeilArt[] = [...KLEIN, ...GROSS, 'knopf'];
export const istKlein = (art: TeilArt): art is KleinTeil => (KLEIN as readonly TeilArt[]).includes(art);
export const istGross = (art: TeilArt): art is GrossTeil => (GROSS as readonly TeilArt[]).includes(art);

export const TEIL = {
  taschenplaetze: 4,
  hoechstensKnoepfe: 9,
  /** Waagerechter Abstand zum Aufheben und erlaubter Höhenunterschied. */
  reichweite: 0.6,
  reichweiteTun: 1.0,
  reichweiteHoehe: 0.8,
  hoechstensLose: 24,
  verschwindetNach: 60,
  /** So lange vorher blinkt es. */
  blinken: 8,
} as const;

export const LAGER = {
  /**
   * Ab dieser Sekunde kommen diese Arten dazu. Am Anfang nur vier, damit die erste Leiter nach 30 bis 50 s möglich ist. Feder
   * und Ballon folgen bald, damit es neben ihr weitere Wege nach oben gibt. Der Haken kommt spät, denn das Hakenseil ist der
   * kürzeste Weg hinaus: Bei 75 s hing es zu zweit an vier von fünf Fluchten, bei 125 s zu dritt noch an zwei von dreien.
   * Viel später darf er nicht kommen: Bei 200 s war ein einzelner Bot bis dahin mit voller Tasche und sechs halben Baustellen
   * festgefahren und kam auch ohne Alien nur in jeder dritten Runde hinaus.
   */
  stufen: [
    { ab: 0, teile: ['brett', 'schnur', 'klammer', 'klebeband'] },
    { ab: 40, teile: ['feder', 'ballon'] },
    { ab: 140, teile: ['haken', 'batterie'] },
  ] as readonly { ab: number; teile: readonly TeilArt[] }[],
  /** Auf diese Arten wartet niemand länger. */
  dringend: ['brett', 'schnur'] as readonly TeilArt[],
  hoechstensWarten: 45,
  /** Fehlt einer Baustelle genau ein Teil, kommt es so viel leichter. */
  vorausschau: 3,
} as const;

export const KLAPPE = { alle: 16, ankuendigung: 4, teile: 2, oeffnen: 0.8, reichweite: 1.0 } as const;
export const ZUG = { tempo: 3, wagen: 3, haltAlle: 40, haltDauer: 5, gestoppt: 8 } as const;
export const AUTOMATWERTE = {
  knoepfe: 8, preis: 3, auswahl: 3, dauer: 2, reichweite: 1.2,
  /** Ein geholter Knopf wächst nach. */
  knopfNach: 12,
  /** So lange steht ein Angebot, das niemand kauft. */
  angebotSteht: 30,
} as const;
export const TASCHE = {
  fuellung: 3, jeFehlgriff: 1, jeBefreiung: 1,
  /** Alle so viele Sekunden kommt eins nach, bis so viele darin sind. */
  nachfuellen: { alle: 20, hoechstens: 4 },
} as const;

// ---------------------------------------------------------------- Bauen

export const BAUEN = {
  hoechstens: 6,
  /** Jede weitere Person baut so viel dazu. */
  helfer: 0.6,
  reichweite: 1.6,
  /** Anteil der Teile, der beim Abreißen zurückkommt, aufgerundet. */
  zurueck: 0.5,
  /** So weit vor der Figur rastet das Geistbild ein. */
  suchweite: 2.5,
  /** Abstand der Plätze, die entlang einer Kante versucht werden. Feiner als die Lücken der Arena: Die engste lässt nur einen Platz. */
  raster: 0.05,
  /** So lange nach dem Setzen bricht dieselbe Aktion nichts ab, sonst risse ein doppelter Druck die Baustelle gleich wieder weg. */
  doppeldruck: 1,
} as const;

/**
 * Teile, Bauzeit und wie lange das Alien zum Abreißen braucht. Am Seil hängt gut die Hälfte aller Fluchten, zu dritt mehr.
 * Deshalb baut man es länger als die Leiter.
 */
export const BAUWERK: Record<BauwerkArt, { teile: Teilzahl; bauzeit: number; abreissen: number }> = {
  leiter: { teile: { brett: 2, schnur: 1 }, bauzeit: 4, abreissen: 1.5 },
  hakenseil: { teile: { haken: 1, schnur: 2 }, bauzeit: 5.5, abreissen: 0.8 },
  sprungfeder: { teile: { feder: 1, klebeband: 1 }, bauzeit: 2, abreissen: 0.8 },
  rampe: { teile: { brett: 3, klammer: 2 }, bauzeit: 6, abreissen: 2.5 },
  ballonkorb: { teile: { ballon: 2, schnur: 1 }, bauzeit: 5, abreissen: 0.6 },
  blinklampe: { teile: { batterie: 1, klammer: 1 }, bauzeit: 2, abreissen: 0.8 },
  pappdach: { teile: { brett: 1, klebeband: 1 }, bauzeit: 3, abreissen: 1.0 },
};
/** In der Reihenfolge des Baurads, Ziffern 1 bis 7. */
export const BAUWERKE = Object.keys(BAUWERK) as readonly BauwerkArt[];

export const WIRKUNG = {
  leiter: { platz: 2 },
  hakenseil: { platz: 1 },
  sprungfeder: { hoehe: 3.4, pause: 1.5 },
  ballonkorb: { tempo: 1.4, platz: 2 },
  blinklampe: { naehe: 3, dauer: 2.5 },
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
  /** Verzeihen beim Zielen: Wer oder was in diesem Abstand vom Finger ist (bis zum Rand gemessen), gilt als gemeint. */
  umkreis: 0.8,
  /** So hoch schwebt die Hand über der obersten Fläche. */
  schweben: 1.6,
  /** Tiefer kommt sie keiner Fläche: Sonst zöge sie, wen sie trägt, durch die Pappe. */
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

export const TRAGEN = {
  hoechstens: 4,
  /** Fleißiges Tippen verkürzt bis hierher; jedes Tippen um `schritt` Sekunden. */
  mindestens: 2,
  schritt: 0.15,
} as const;

export const KLOPFEN = {
  anlauf: 0.3,
  umkreis: 2.5,
  /** So hoch über der Ebene spürt man den Schlag noch: auf jedem Möbel, aber nicht im Ballonkorb. */
  hoehe: 1.5,
  benommen: 1.0,
  pause: 9,
} as const;
export const SCHUETTELN = { pause: 60, ankuendigung: 1.5, dauer: 2 } as const;

// ---------------------------------------------------------------- Das Alien muss weg

export const WEG = {
  /** Sekunden bis zum ersten Ruf und nach jeder Rückkehr bis zum nächsten. */
  ersterRuf: { von: 50, bis: 65 },
  /** Mit 45 bis 60 fiel über die Hälfte der Fluchten in die Zeit ohne Alien. Seltener weg heißt mehr Fluchten unter seinen Augen. */
  naechsterRuf: { von: 55, bis: 75 },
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
  leben: 3,
  befreien: 3,
  helfer: 0.6,
  /** Tippen von innen spart höchstens so viele Sekunden, je Tippen `schritt`. */
  tippenHoechstens: 1,
  schritt: 0.08,
  reichweite: 0.8,
} as const;
