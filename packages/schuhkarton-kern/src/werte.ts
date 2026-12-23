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

/** So viele Ereignisse hebt die Runde auf; bei 20 Takten reicht das weit über jede Sendelücke. */
export const EREIGNISSE_MERKEN = 200;
