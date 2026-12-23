/**
 * Alle Spielzahlen an EINER Stelle. Wer eine Zahl in einer Regeldatei schreibt, macht sie für das
 * Ausbalancieren unsichtbar; deshalb gehört auch eine Zahl, die nur ein Teil braucht, hierher.
 *
 * Die Zahlen sind erste Schätzungen aus dem Konzept. Mit Bots gemessen und danach eingestellt sind sechs: MENSCH.tempoTisch,
 * ALIEN.wachDauer, TURM.wandAbstand, TUNNEL.lautstaerke, PAKET_WEG.schuettelSperre, WECKWERT.schwelle
 * (test/ausgleich-simulation.ts, Zahlen in docs/SCHUHKARTON.md). Mit Menschen erprobt ist noch keine.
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
  /** Langsamer als im Haus: Sonst ist die Kante erreicht, bevor der Becher ein zweites Mal fällt. */
  tempoTisch: 1.6,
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
  wachDauer: 8,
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

// ---------------------------------------------------------------- Ablauf der Runde: phasen, wuensche, geschenke, wertung

export const UEBERGANG = {
  /** So lange nach jedem Wechsel gilt der Übergang (Dämmerung, Morgen); er liegt IN der Phase und kostet keine Zeit. */
  dauer: 3,
  /** Nach dem letzten Gong bekommt höchstens so lange Aufschub, wer schon klettert oder gerade geprüft wird. */
  nachlauf: 4,
} as const;

/** Nutzen eines Geschenks im Haus. Was er bewirkt, steht in handeln-mensch.ts und moebel.ts. */
export type HausNutzen =
  | 'sichtschutz' | 'ausruhen' | 'kraft' | 'ueberdecktLaerm' | 'laermAnderswo' | 'leiseZiehen' | 'klingeln' | 'dekoration';
/** Nutzen für die Flucht. Seil, Feder und Löffel sind zugleich Material, `stufe` steht auch in MOEBEL. */
export type FluchtNutzen = 'seil' | 'feder' | 'loeffel' | 'stufe' | 'verdecktTunnel' | 'wecktAnderswo' | 'attrappe';

/** Alle acht Geschenke mit beiden Nutzen. Dem Ball fehlt der zweite mit Absicht. */
export const GESCHENKE: Record<GeschenkArt, { haus: HausNutzen; flucht: readonly FluchtNutzen[] }> = {
  decke: { haus: 'sichtschutz', flucht: ['seil'] },
  sofa: { haus: 'ausruhen', flucht: ['feder', 'stufe'] },
  suppe: { haus: 'kraft', flucht: ['loeffel'] },
  fernseher: { haus: 'ueberdecktLaerm', flucht: ['stufe'] },
  ball: { haus: 'laermAnderswo', flucht: [] },
  teppich: { haus: 'leiseZiehen', flucht: ['verdecktTunnel'] },
  wecker: { haus: 'klingeln', flucht: ['wecktAnderswo'] },
  pappfigur: { haus: 'dekoration', flucht: ['attrappe'] },
};

export const LIEFERUNG = {
  /** Alles ab dieser Größe kommt in einer Kiste, die leer stehen bleibt. */
  mitKiste: ['mittel', 'schwer'] as readonly Gewicht[],
  /** So viel Platz bleibt vor und hinter jeder Tür frei, damit ein Sofa kein Zimmer abriegelt. */
  tuerFrei: 0.7,
  /** Schrittweite der Suche nach einem freien Platz. */
  raster: 0.1,
} as const;

export const AUSZEICHNUNG = {
  /** Ab so vielen Sekunden am Loch zählt jemand als Gräber. */
  grabenAb: 5,
  /** So nah muss jemand am geprüften Möbel stehen, damit der Bluff ihm gehört. */
  bluffWeite: 1.5,
  /** Ab so vielen Sekunden im Versteck. */
  versteckAb: 5,
  /** Ab so vielen gezogenen oder getragenen Metern. */
  schleppenAb: 5,
  /** Ab so vielen erfüllten Wünschen gilt das Alien als großzügig. */
  grosszuegigAb: 4,
  /** So heißen sie auf der Ergebnisseite. Ohne Anrede, damit sie auf alle passen. */
  titel: {
    leisesterGraeber: { de: 'Leisestes Graben', en: 'Quietest digging' },
    besterBluff: { de: 'Bester Bluff', en: 'Best bluff' },
    bestesVersteck: { de: 'Bestes Versteck', en: 'Best hiding place' },
    fleissigsterSchlepper: { de: 'Fleißigstes Schleppen', en: 'Hardest hauling' },
    ersterUeberDerKante: { de: 'Zuerst über der Kante', en: 'First over the edge' },
    grosszuegigesAlien: { de: 'Großzügiges Alien', en: 'Generous alien' },
    spuernase: { de: 'Spürnase', en: 'Best nose' },
  },
} as const;

/** Wem die Pappfigur gleicht: So ist sie im Client gemalt, und unter dieser Kennung sieht das Alien sie. */
export const PAPPFIGUR = { gleicht: 0 } as const;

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

/** `wandAbstand`: Die Bots schieben bis auf 0,35 heran (bots/werte.ts). Darunter bauen sie kaum noch einen Turm. */
export const TURM = { stufen: 3, wandAbstand: 0.37, kletterZeit: 3 } as const;
export const TUNNEL = { reichweite: 0.7, lautstaerke: 0.27 } as const;
export const PAKET = { abNacht: 1 as Tag, abholzeit: 12 } as const;

// ---- Die drei Wege und die Tischflucht: was turm.ts, tunnel.ts, paket.ts und tischflucht.ts zusätzlich brauchen

export const TURM_WEG = {
  /** Um so viel darf ein Möbel des Turms verrutschen, bevor alles fällt. */
  spiel: 0.05,
  /** Loslassen beim Klettern: So viel schneller geht es wieder hinunter. */
  abFaktor: 2,
  /** Klettern ist alle so viele Sekunden zu hören, und so laut. */
  laermTakt: 1,
  laermKlettern: 0.3,
  laermFallen: 0.8,
  /** So weit vor der Wand steht man draußen. */
  hinaus: 1,
  /** Nach dem Sturz so lange benommen (Sekunden). */
  benommen: 1.5,
} as const;

export const TUNNEL_WEG = {
  /** Höchstens dieser Anteil der Grabzeit geht in einer Nacht; deshalb braucht jeder Tunnel zwei. */
  jeNacht: 0.6,
  /** Jede weitere Figur gräbt so viel Tempo dazu … */
  helferTempo: 0.6,
  /** … und so viel Lautstärke. Mehr als beim Tempo, sonst wäre allein graben immer falsch. */
  helferLaerm: 0.8,
  /** Nach je so viel Grabzeit ist es einmal zu hören. */
  laermTakt: 1.5,
  /** Das Loch liegt mindestens so weit unter dem Rand von Bett oder Teppich. */
  einrueckung: 0.3,
  hinaus: 1,
  /** Das Alien drückt ein entdecktes, offenes Loch mit der Hand zu: Dauer, Abstand, Höhe der Hand. */
  zudruecken: 1.5,
  handAbstand: 0.8,
  handHoehe: 1.2,
} as const;

export const PAKET_WEG = {
  schuettelDauer: 1.5,
  /** So kurz vor dem Abholen wird nicht mehr geschüttelt: das Fenster für einen mutigen Einstieg. */
  schuettelSperre: 1.2,
  /** Am letzten Tag kommt kein Morgen mehr; dann geht die Kiste so lange nach der Lieferung hinaus. */
  fristLetzterTag: 30,
  laermSchuetteln: 0.5,
  benommen: 1.5,
  /** Hier stellt das Alien die Kiste auf dem Schreibtisch ab. Links, weil das Haus nach rechts wächst. */
  ablage: { x: -2, z: 1 },
} as const;

export const TISCHFLUCHT = {
  /** Meter je Sekunde, mit denen der schwebende Becher seinem Ziel folgt; so schnell wie die Hand. */
  becherTempo: 12,
  /** So lange ist der Schatten zu sehen, bevor der Becher aufschlägt. Sein Ort steht dann schon fest. */
  anlauf: 0.5,
  /** Berührt der Becher mit diesem Halbmesser hohe Deckung, prallt er ab. Größer als becherRadius + Figur. */
  becherRand: 0.9,
  /** So lange nach der letzten Bewegung stellt das Alien den Becher weg. */
  weglegen: 3,
  /** Ab dieser Stärke lenkt ein Geräusch aus dem Haus ab, so lange, und frühestens nach dieser Pause wieder. */
  ablenkenAb: 0.5,
  schreck: 0.8,
  schreckPause: 5,
  /** Zeichen geben, während der Becher unterwegs ist, heißt stampfen. */
  laermStampfen: 0.6,
  /** Rennen auf der Tischplatte. */
  schrittTakt: 0.5,
  laermSchritt: 0.22,
} as const;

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
  schritt: 0.1,
  schrittWeg: 0.9,
  /** Leiseres entsteht gar nicht erst: So schleicht man. */
  schrittAb: 0.04,
} as const;

/** Wie ein Geräusch auf den Weckwert (LAERM, laerm.pegel) wirkt. Er zählt nur nachts. */
export const WECKWERT = {
  /** Über 0,5: Ein einzelnes Geräusch dieser Stärke soll noch nicht wecken. */
  schwelle: 0.55,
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

// ---------------------------------------------------------------- Alien: Hand, Blick, Prüfen, Hochheben, Kippen
// Gehört zu alien-hand.ts, alien-blick.ts, pruefen.ts, hochheben.ts und kippen.ts. Tempo und Dauer, die auch
// der Client kennt, stehen oben in ALIEN.

/** Die Hand: Trägheit, Anlauf und wie großzügig ein Griff ist. */
export const GRIFF = {
  /** Meter je Sekunde im Quadrat. Aus dem Stand braucht die Hand damit 0,2 s bis zum Höchsttempo. */
  beschleunigung: 60,
  /** So viel vom Tempo bleibt mit etwas in der Hand. */
  last: { mensch: 0.7, klein: 1, mittel: 0.75, schwer: 0.5 },
  /** So lange senkt sich die Hand sichtbar, bevor sie zupackt. Sie bleibt dabei über derselben Stelle. */
  anlauf: 0.7,
  /** Erst wenn die Hand so nah am Finger ist, beginnt der Anlauf: Ein schneller Wisch greift nicht unterwegs. */
  angekommen: 0.3,
  /** Verzeihen: Das Nächste in diesem Abstand (bis zum Rand gemessen) gilt als gemeint. */
  umkreis: 0.8,
  /** Steht ein Mensch neben einem Möbel, ist er bis zu diesem Vorsprung gemeint. */
  vorzugMensch: 0.2,
  /** Schließt sich die Hand, muss der Mensch noch so nah sein (Mitte zu Mitte). Wer ausweicht, entkommt. */
  zugriff: 0.5,
  /** Höhe der zupackenden Hand über dem Tisch. */
  hoehe: 0.9,
  /** Lautstärke, wenn die Hand ein Möbel absetzt. */
  absetzen: { klein: 0.2, mittel: 0.4, schwer: 0.6 },
} as const;

/** Was das Alien sieht. */
export const BLICK = {
  /** Wo sein Auge steht, wie in kamera.ts: Neigung nach unten in Bogenmaß, Höhe des Punktes, auf den es zielt, und
   *  Abstand dazu je Zimmerzahl. */
  auge: { neigung: 0.98, ziel: 1, abstand: { 1: 12, 2: 14, 3: 18 } },
  /** Durch eine abgehobene Wand schaut es flacher herein und so hinter Schrank und Vorhang. */
  wandAuge: { abstand: 6, hoehe: 3 },
  /** Ab diesem Anteil gilt eine abgehobene Wand als offen. */
  wandOffen: 0.9,
  /** Höhe über dem Boden, an der eine Figur gesehen wird. */
  sichthoehe: 0.6,
  /** So viel bleibt vom scharfen Bereich, wenn die Hand greift oder etwas hält. */
  beimGreifen: 0.85,
  beimHalten: 0.7,
  /** Halbmesser, den die Hand selbst verdeckt: offen, geschlossen, mit etwas darin. */
  hand: { offen: 0.35, zu: 0.6, voll: 0.8 },
  /** Ab diesem Tempo fällt eine Figur außerhalb des scharfen Bereichs als Fleck auf, und so lange danach noch. */
  fleckTempo: 0.4,
  fleckNachhall: 0.5,
  /** So lange hält eine Miene an. */
  miene: 3,
} as const;

/** Prüfen: ein Möbel anheben. */
export const PRUEFUNG = {
  /** So nah (bis zum Rand) muss die Hand am Möbel sein. */
  reichweite: 2,
  /** So hoch hebt sie es. */
  hub: 0.7,
  /** So lange sind die Menschen nach einer falschen Prüfung sichtbar beleidigt. */
  beleidigt: 3,
} as const;

/** Hochheben: Die Füße hängen so weit unter der Hand, und schneller als alle `zappelPause` zählt kein Tippen. */
export const HEBEN = { unterHand: 0.9, zappelPause: 0.3 } as const;

/** Kippen: Vorwarnung und Rutschtempo (Meter je Sekunde bei voller Neigung). Wie lange es rutscht: ALIEN.kippenDauer. */
export const KIPPEN = {
  ankuendigung: 1.5,
  /** So weit neigt sich das Haus schon in der Ankündigung. */
  vorneigung: 0.15,
  /** Sekunden bis zur vollen Neigung und am Ende wieder zurück. */
  rampe: 0.4,
  rutschen: { klein: 3.5, mittel: 2.6, schwer: 1.8 },
  mensch: 1.8,
  lautstaerke: 0.9,
} as const;
