/**
 * Alle Spielzahlen an EINER Stelle. Wer eine Zahl in einer Regeldatei schreibt, macht sie für das
 * Ausbalancieren unsichtbar; deshalb gehört auch eine Zahl, die nur ein Teil braucht, hierher.
 *
 * Die Zahlen sind erste Schätzungen aus dem Konzept und noch nicht im Spiel erprobt.
 */
import type {
  GeschenkArt, Gewicht, Material, Menschenzahl, MoebelArt, Tag, Viertel, WunschArt, Zahlen, Zimmer,
} from './typen.js';

/** Takte je Sekunde. Server, Vorhersage im Client und Tests rechnen mit genau diesem Schritt. */
export const TAKT = 20;
export const DT = 1 / TAKT;

/** Längen der Phasen in Sekunden. 4 × 75 + 3 × 40 + 60 = 480, also acht Minuten. */
export const ZEITEN = { tag: 75, nacht: 40, tischflucht: 60, tage: 4 as Tag } as const;

/** So viele Zimmer sind an diesem Tag offen. */
export const ZIMMER_AM_TAG: Record<Tag, Zimmer> = { 1: 1, 2: 2, 3: 3, 4: 3 };

const JE_ZAHL: Record<Menschenzahl, Omit<Zahlen, 'menschen'>> = {
  1: { pruefungenJeTag: 1, grabzeit: 30, muessenEntkommen: 1, brauchtHerzen: 6 },
  2: { pruefungenJeTag: 2, grabzeit: 45, muessenEntkommen: 1, brauchtHerzen: 6 },
  3: { pruefungenJeTag: 2, grabzeit: 60, muessenEntkommen: 2, brauchtHerzen: 6 },
};
export const zahlenFuer = (menschen: Menschenzahl): Zahlen => ({ menschen, ...JE_ZAHL[menschen] });

export const MENSCH = {
  radius: 0.25,
  hoehe: 1.1,
  /** Meter je Sekunde. */
  tempo: 2.4,
  tempoTragen: 1.9,
  tempoZiehenMittel: 1.0,
  tempoZiehenSchwer: 0.7,
  tempoTisch: 3.2,
  /** Zusatz beim Ziehen nach Suppe oder Sofa. */
  kraftFaktor: 1.6,
  kraftDauer: 20,
  /** So weit reicht der Knopf. */
  reichweite: 0.9,
  zeichenDauer: 2.5,
  /** Jedes Zappeln verkürzt das Hochheben um diesen Anteil. */
  zappelSchritt: 0.08,
} as const;

export const ALIEN = {
  /** Die Hand folgt dem Finger mit höchstens diesem Tempo, damit die Menschen reagieren können. */
  handTempo: 12,
  blickTempo: 9,
  handHoeheMax: 7,
  scharfTag: 3.0,
  scharfLampe: 1.7,
  /** Griff ins Regal: so lange schaut es weg. */
  wegschauen: 4,
  /** Nach dem Wecken so lange wach. */
  wachDauer: 5,
  wandTempo: 1.6,
  hebenDauer: 6,
  pruefenDauer: 1.6,
  kippenDauer: 2.5,
  becherRadius: 0.6,
  becherPause: 1.5,
} as const;

export const HERZEN = { start: 0, erfuellt: 1, falschePruefung: -1 } as const;

export const WUNSCH = { angebot: 4, waehlen: 2, wahlzeit: 15 } as const;

/** Je Wunsch drei Dinge: brav, mittel, gefährlich. */
export const WUENSCHE: Record<WunschArt, { text: string; dinge: [GeschenkArt, GeschenkArt, GeschenkArt] }> = {
  weich: { text: 'etwas Weiches', dinge: ['teppich', 'decke', 'sofa'] },
  spielen: { text: 'etwas zum Spielen', dinge: ['pappfigur', 'ball', 'fernseher'] },
  warm: { text: 'etwas Warmes', dinge: ['teppich', 'suppe', 'decke'] },
  geraeusch: { text: 'etwas, das Geräusche macht', dinge: ['ball', 'fernseher', 'wecker'] },
  sitzen: { text: 'etwas zum Sitzen', dinge: ['teppich', 'ball', 'sofa'] },
  staerkung: { text: 'etwas zur Stärkung', dinge: ['ball', 'sofa', 'suppe'] },
  schoen: { text: 'etwas Schönes', dinge: ['pappfigur', 'teppich', 'fernseher'] },
};

export interface MoebelWerte {
  /** Breite (x), Tiefe (z), Höhe ohne Drehung. Die Modelle in modelle/ halten dieselben Maße ein. */
  b: number;
  t: number;
  h: number;
  gewicht: Gewicht;
  /** Steht im Weg. Teppich, Decke und Suppe nicht. */
  fest: boolean;
  /** Darin oder darunter kann sich eine Figur verstecken. */
  versteck: boolean;
  /** Taugt als Stufe für den Turm. */
  stufe: boolean;
  material: Material[];
}
const m = (
  b: number, t: number, h: number, gewicht: Gewicht,
  rest: Partial<Pick<MoebelWerte, 'fest' | 'versteck' | 'stufe' | 'material'>> = {},
): MoebelWerte => ({ b, t, h, gewicht, fest: true, versteck: false, stufe: false, material: [], ...rest });

export const MOEBEL: Record<MoebelArt, MoebelWerte> = {
  bett: m(1.2, 2.0, 0.6, 'schwer', { versteck: true }),
  tisch: m(1.4, 0.9, 0.75, 'mittel', { stufe: true }),
  stuhl: m(0.5, 0.5, 0.9, 'klein', { stufe: true }),
  schrank: m(1.2, 0.6, 1.9, 'schwer', { versteck: true }),
  kommode: m(1.0, 0.5, 0.8, 'mittel', { stufe: true }),
  hocker: m(0.45, 0.45, 0.45, 'klein', { stufe: true }),
  vorhang: m(1.4, 0.12, 2.0, 'klein', { fest: false }),
  kiste: m(1.0, 0.9, 0.8, 'mittel', { versteck: true, stufe: true }),
  decke: m(1.5, 1.2, 0.08, 'klein', { fest: false, material: ['seil'] }),
  sofa: m(2.0, 0.9, 0.85, 'schwer', { stufe: true, material: ['feder'] }),
  suppe: m(0.4, 0.4, 0.3, 'klein', { fest: false, material: ['loeffel'] }),
  fernseher: m(1.1, 0.5, 0.9, 'mittel', { stufe: true }),
  ball: m(0.5, 0.5, 0.5, 'klein', { fest: false }),
  teppich: m(2.2, 1.6, 0.04, 'mittel', { fest: false }),
  wecker: m(0.4, 0.3, 0.45, 'klein', { fest: false }),
  pappfigur: m(0.5, 0.2, 1.1, 'klein', { fest: false }),
};

/** Grundeinrichtung aller drei Zimmer. Was in einem geschlossenen Zimmer steht, sieht noch niemand. */
export const EINRICHTUNG: readonly { art: MoebelArt; x: number; z: number; viertel?: Viertel }[] = [
  { art: 'bett', x: 0.8, z: 1.2 },
  { art: 'schrank', x: 4.9, z: 0.4 },
  { art: 'tisch', x: 3.2, z: 3.6 },
  { art: 'stuhl', x: 2.1, z: 3.6 },
  { art: 'kommode', x: 8.2, z: 0.35 },
  { art: 'hocker', x: 10.6, z: 3.9 },
  { art: 'vorhang', x: 9.8, z: 0.2 },
  { art: 'tisch', x: 15.6, z: 1.2 },
  { art: 'hocker', x: 13.4, z: 4.2 },
  { art: 'kommode', x: 17.6, z: 3.4, viertel: 1 },
];

/** Hier stehen die Menschen zu Beginn, alle in Zimmer 1. */
export const STARTPLAETZE = [{ x: 2.6, z: 1.6 }, { x: 3.6, z: 1.8 }, { x: 4.6, z: 2.4 }] as const;

export const TURM = { stufen: 3, wandAbstand: 0.5, kletterZeit: 3 } as const;
export const TUNNEL = { reichweite: 0.7, lautstaerke: 0.35 } as const;
export const PAKET = { abNacht: 1 as Tag, abholzeit: 12 } as const;

export const LAERM = {
  /** Pegelabbau je Sekunde. */
  abklingen: 0.12,
  /** Auf dem Teppich zählt Ziehen nur so viel. */
  teppich: 0.35,
  /** Der Ton des Fernsehers schluckt so viel in seinem Zimmer. */
  fernseher: 0.6,
  /** Leiseres erfährt das Alien gar nicht, auch nicht das Zimmer. */
  hoerbar: 0.1,
  /** Solange merkt sich die Welt ein Geräusch (Sekunden). */
  merken: 3,
  /** Grenzen der drei groben Stufen, die das Alien sieht. */
  stufen: [0.33, 0.66],
} as const;

// ---- Möbel, Lärm und der Knopf der Menschen: was moebel.ts, laerm.ts und handeln-mensch.ts zusätzlich brauchen

export const ZIEHEN = {
  /** So viele Leute braucht Schweres ohne Teppich darunter. */
  leuteSchwer: 2,
  /** Weiter als das springt niemand in einem Takt: Dann hat jemand anders die Figur versetzt, und sie fasst neu an. */
  sprung: 0.3,
  /** Nach je so vielen Metern ist es einmal zu hören. Nach Weg, nicht nach Zeit: Kraft macht schneller, nicht leiser. */
  laermWeg: 0.4,
} as const;

export const TRAGEN = {
  /** Höhe der Unterkante, solange eine Figur etwas trägt. */
  hoehe: 0.5,
  /** Luft zwischen der Figur und dem, was sie vor sich absetzt. */
  spalt: 0.05,
  /** Ist davor kein Platz: so weit und in so feinen Ringen wird daneben gesucht. */
  suche: 2,
  suchschritt: 0.1,
} as const;

/** Eingesperrt ist, wer weniger Bodenfläche (m²) erreicht als das. Nach `dauer` Sekunden kommt er heraus. */
export const NOTAUSGANG = { dauer: 1, flaeche: 1.5, raster: 0.125, alleTakte: 5 } as const;

export const BALL = {
  /** Anstoß in Metern je Sekunde: losgerollt aus der Hand, oder als Vielfaches des Lauftempos beim Dagegenlaufen. */
  wurf: 4.5,
  tritt: 1.5,
  /** Abbremsen in Metern je Sekunde², und was nach dem Anstoßen übrig bleibt. */
  bremse: 1.4,
  abprall: 0.7,
} as const;

/** Vom Stellen bis zum Klingeln, wie lange es klingelt und wie oft es dabei zu hören ist (Sekunden). */
export const WECKER = { vorlauf: 8, dauer: 6, takt: 1 } as const;

/** Mitten der Fenster an Rück- und Vorderwand, wie sie das Haus-Modell zeigt. Dort lässt sich ein Vorhang aufhängen. */
export const FENSTER = {
  hinten: [2.95, 9.8, 15.05], vorn: [1.95, 8.95, 15.85],
  /** Abstand des Vorhangs von der Wand, und wie nah sein Träger am Fenster stehen muss. */
  abstand: 0.2, reichweite: 1.3,
} as const;

/** Stärke der Geräusche, 0 bis 1. */
export const LAUT = {
  ziehen: { klein: 0.15, mittel: 0.28, schwer: 0.45 } as Record<Gewicht, number>,
  absetzen: 0.15,
  stapeln: 0.25,
  /** Ball: bei vollem Tempo gegen die Wand. */
  ball: 0.5,
  wecker: 0.9,
  fernseher: 0.15,
  /** Der laufende Fernseher ist alle so viele Sekunden einmal zu hören. */
  fernsehTakt: 2,
  /** Schritte bei vollem Lauftempo; halbes Tempo ist nur ein Viertel so laut. */
  schritt: 0.13,
  schrittWeg: 0.9,
  /** Leiseres entsteht gar nicht erst: So schleicht man. */
  schrittAb: 0.04,
} as const;

/** Wie ein Geräusch auf den Weckwert (LAERM, laerm.pegel) wirkt. Er zählt nur nachts. */
export const WECKWERT = {
  schwelle: 1,
  /** Danach steht er hier: Gleich noch einmal weiterzulärmen weckt schneller. */
  nachWecken: 0.35,
  /** Das schlafende Alien liegt so weit vor der Hausmitte. */
  ohr: 3,
  /** Bis `nah` Meter zählt alles voll, nach weiteren `halb` Metern nur noch halb. */
  nah: 4,
  halb: 10,
  /** Jede Zwischenwand dazwischen lässt so viel durch. */
  wand: 0.7,
} as const;

export const KNOPF = {
  /** Halber Winkel (Bogenmaß), in dem ein Ziel als angeschaut gilt. */
  blick: 1,
  /** Das bisherige Ziel darf um so viel (Bogenmaß, Meter) schlechter sein, bevor der Knopf wechselt. */
  treueBlick: 0.25,
  treueWeg: 0.15,
  /** So viele passen in oder unter ein Möbel. */
  jeVersteck: 1,
  /** Wer sich bei Essen, Ausruhen oder Suchen so weit entfernt (Meter), bricht ab. */
  abbruch: 0.4,
  /** So weit unter dem Rand von Bett oder Teppich wird gegraben; sonst stünde „graben“ auf dem Knopf, wo tunnel.ts es ablehnt. */
  grabRand: 0.3,
} as const;

/** Wie lange eine Handlung dauert (Sekunden). */
export const TUN = { essen: 2, ausruhen: 3, feder: 2, seil: 3 } as const;

/** So viele Ereignisse hebt die Runde auf; bei 20 Takten reicht das weit über jede Sendelücke. */
export const EREIGNISSE_MERKEN = 200;
