/**
 * Fangjagd: alle Typen des Spiels an einer Stelle.
 *
 * Diese Datei ist der Vertrag zwischen den Regelteilen, dem Server und dem Client. Sie enthält keine Zahlen (die stehen in
 * werte.ts und arena.ts) und keine Rechnung. Wer ein Feld braucht, das hier fehlt, meldet es, statt es an der Seite
 * anzubauen: Zwei Regelteile, die denselben Zustand verschieden nennen, fallen erst im gemeinsamen Lauf auf.
 *
 * Maße: Meter, y nach oben, x nach rechts, z zum Alien hin. Zwei Arten von Zeiten, am Namen zu erkennen:
 *  - `seit`, `um` und alles auf `Bis` sind Zeitpunkte in Sekunden seit Rundenbeginn;
 *  - `rest`, `...Pause` und die Zeiten in `Lauffigur` sind Restsekunden, die herunterzählen. Die Bewegung kennt nur solche,
 *    denn der Client rechnet sie voraus und hat dabei keine Serverzeit.
 */

// ---------------------------------------------------------------- Orte

export interface Punkt { x: number; z: number }
export interface Punkt3 { x: number; y: number; z: number }
/** Achsenparalleles Rechteck. x und z sind die MITTE, b die Breite (x), t die Tiefe (z). */
export interface Rechteck { x: number; z: number; b: number; t: number }

/** Die Zimmer des Hauses. Das Alien sieht immer nur das, über dem seine Hand gerade ist. */
export type Raum = 'start' | 'kinder' | 'flur' | 'kueche' | 'wohn';

/** Ein fester Körper mit einer Oberseite, auf der man stehen kann: Boden, Wand, Möbel. Von der Seite und von unten hält er auf. */
export interface Flaeche extends Rechteck {
  id: string;
  /** Höhe der Oberseite. */
  y: number;
  /** So weit reicht der Körper unter die Oberseite. */
  dicke: number;
  /** Runder Grundriss mit dem Halbmesser b / 2 (Glas, Garnrolle, Tischbein). */
  rund?: boolean;
  /** Wer darunter steht, ist vor dem Griff sicher und für das Alien unsichtbar. */
  deckt: boolean;
}

/**
 * Wege durch Wand und Boden, die niemand einfach durchläuft: Türspalt, Loch in der Wand und loses Bodenbrett führen aus dem
 * Startraum, Katzenklappe, Fenster und Kellerluke aus dem Haus.
 */
export type DurchgangArt = 'spalt' | 'loch' | 'brett' | 'klappe' | 'fenster' | 'luke';
export interface Durchgang {
  /** Stelle in DURCHGAENGE. */
  nr: number;
  art: DurchgangArt;
  /** Die beiden Enden; an ihnen stehen die Füße. Bei einem Ausgang liegt `b` im Garten. */
  a: Punkt3;
  b: Punkt3;
  /** Führt aus dem Haus: Wer am anderen Ende ankommt, ist entkommen. */
  hinaus: boolean;
  /** Geht unter dem Boden entlang. Dort greift und sieht niemand. */
  unten: boolean;
}
/** `zu`: diese Runde versperrt. `klemmt`: erst aufdrücken. Was offen ist, bleibt es. */
export type DurchgangZustand = 'zu' | 'klemmt' | 'offen';
export interface DurchgangStand {
  nr: number;
  zustand: DurchgangZustand;
  /** Wie weit er schon aufgedrückt ist, 0 bis 1. Bleibt stehen, wenn jemand aufhört. */
  fortschritt: number;
  /** Wer in diesem Takt daran drückt. */
  drueckt: MenschId[];
}

// ---------------------------------------------------------------- Sitze

export type Rolle = 'alien' | 'mensch';
/** Nummer der Figur, zugleich ihre Farbe. */
export type MenschId = 0 | 1 | 2;
export type Menschenzahl = 1 | 2 | 3;

export interface SitzVorgabe { rolle: Rolle; name: string; bot: boolean }
export interface Sitz {
  /** Stelle in der Sitzliste; damit ruft der Server handeln() und sichtFuer() auf. */
  nr: number;
  rolle: Rolle;
  /** Welche Figur der Sitz spielt, beim Alien null. */
  mensch: MenschId | null;
  name: string;
  /** Wird dieser Sitz gerade von einem Bot gespielt? Kann in der Runde wechseln. */
  bot: boolean;
}

// ---------------------------------------------------------------- Uhr

export type Phase = 'spiel' | 'endspurt' | 'ende';
/** Stellt allein runde.ts. */
export interface Uhr {
  phase: Phase;
  /** Restsekunden der ganzen Runde. */
  rest: number;
  dauer: number;
  /** Genau im ersten Takt einer Phase wahr, auch im allerersten der Runde. */
  frisch: boolean;
}

// ---------------------------------------------------------------- Menschen

/** Zugleich die Zustandsnamen für das Modell. */
export type MenschZustand =
  // Schreibt die Bewegung. `quetscht` durch den Türspalt, `kriecht` durch jeden anderen Durchgang.
  | 'steht' | 'laeuft' | 'springt' | 'faellt' | 'zieht_hoch' | 'quetscht' | 'kriecht' | 'benommen'
  // Schreiben Regelteile. Wer dabei losläuft oder springt, bricht ab: Die Bewegung setzt den Zustand dann zurück.
  | 'befreit' | 'drueckt'
  // Schreiben Regelteile. Die Bewegung rührt die Figur nicht an, bis der Zustand ein anderer ist.
  | 'zappelt' | 'im_glas' | 'jubelt';

/** Eine Eingabe für einen Takt. `springen` heißt: Der Knopf ist unten. Ein Sprung beginnt nur beim Herunterdrücken. */
export interface Eingabe extends Punkt { springen: boolean }

/** Unterwegs durch einen Durchgang. Der Weg liegt fest, gangOrt() in arena.ts rechnet aus dem Rest den Ort. */
export interface Gang {
  /** Durchgang.nr */
  nr: number;
  /** Von b nach a. */
  rueck: boolean;
  /** Hier stand sie beim Losgehen. */
  von: Punkt3;
  rest: number;
  dauer: number;
}

/**
 * Der Teil eines Menschen, den menschSchritt() liest und schreibt. Er geht ungerundet an das eigene Gerät (Sicht.ich.figur),
 * damit dessen Vorhersage auf dasselbe Ergebnis kommt. Alle Zeiten sind Restsekunden.
 */
export interface Lauffigur extends Punkt3 {
  /** Schwung, der in der Luft bleibt: ein Rest vom Anlauf. */
  vx: number;
  vz: number;
  vy: number;
  /** Blickrichtung in Bogenmaß: 0 schaut nach +z, positiv nach +x. */
  winkel: number;
  /** Tempo im letzten Takt. */
  tempo: number;
  amBoden: boolean;
  zustand: MenschZustand;
  /** Höhe, von der sie zuletzt losging; daran misst sich der Fall. */
  absprungY: number;
  /** Höchste Kante, die sie in diesem Flug noch greifen darf. */
  kanteBis: number;
  hochzug: { von: Punkt3; nach: Punkt3; rest: number; dauer: number } | null;
  gang: Gang | null;
  /** Vorlauf: Der Sprung ist gewünscht. Nachsicht: Der Boden ist gerade erst weg. */
  sprungWunsch: number;
  nachsicht: number;
  sprungUnten: boolean;
  benommen: number;
}

/** Woran jemand gerade arbeitet. Ein Druck genügt; es endet, wenn er losläuft, fertig ist oder das Alien dazwischenkommt. */
export type TunZiel = { art: 'glas'; nr: GlasNr } | { art: 'ausgang'; nr: number };

export interface Mensch extends Lauffigur {
  id: MenschId;
  sitz: number;
  /** 'frei' = im Garten. */
  ort: 'haus' | 'frei';
  tutAn: TunZiel | null;
  /** Wie oft schon ins Glas gesteckt. */
  faenge: number;
  imGlas: GlasNr | null;
  imGlasSeit: number;
  /** Fortschritt beim Zappeln in der Hand oder im Glas, 0 bis 1. */
  zappeln: number;
  /** Nach dem Befreien blinkt die Figur, das Alien greift durch sie hindurch. */
  unangreifbarBis: number;
  /** Aufgescheucht (Klopfen): Bis dahin hilft kein Versteck. */
  aufgescheuchtBis: number;
  /** Unter etwas Deckendem oder unter dem Boden. Setzt runde.ts in jedem Takt; das Alien bekommt die Figur dann gar nicht. */
  verdeckt: boolean;
}

// ---------------------------------------------------------------- Glas

export type GlasNr = 0 | 1;
export interface Glas extends Punkt {
  nr: GlasNr;
  insassen: MenschId[];
  /** Wer in diesem Takt am Glas arbeitet. */
  befreier: MenschId[];
  /** 0 bis 1. */
  fortschritt: number;
}

// ---------------------------------------------------------------- Alien

export type AlienGeste =
  | 'ruhig' | 'greifen' | 'tragen' | 'klopfen' | 'fehlgriff'
  // Es muss weg: `ruf` nur, solange die Hand sonst nichts tut, die anderen drei immer.
  | PflichtStufe;

export interface Alien {
  sitz: number;
  hand: Punkt3;
  /** Wohin der Spieler zeigt. Die Höhe bestimmt alien-hand.ts aus der Fläche darunter. Schreibt runde.ts. */
  handZiel: Punkt;
  /** Spieler drückt zu. Schreibt runde.ts. */
  greift: boolean;
  /** Die Hand senkt sich, zugepackt ist noch nichts. Die Stelle bleibt, der Schatten zeigt sie. */
  anlauf: (Punkt3 & { seit: number; dauer: number }) | null;
  traegt: { id: MenschId; seit: number } | null;
  klopft: (Punkt3 & { seit: number }) | null;
  /** Restsekunden bis zum nächsten Griff, bis zum nächsten Klopfen. */
  griffPause: number;
  klopfPause: number;
  fehlgriffBis: number;
  /** Es wird im Haus gebraucht; null, solange es einfach dasitzt. Schreibt allein pflicht.ts, gefragt wird über istWeg(). */
  pflicht: Pflicht | null;
}

// ---------------------------------------------------------------- Das Alien muss weg

export type PflichtStufe = 'ruf' | 'geht' | 'weg' | 'kommt';
export type SpielArt = 'kessel' | 'fliege' | 'suppe' | 'kabel' | 'socken';

export interface Pflicht {
  stufe: PflichtStufe;
  spiel: SpielArt;
  /** Beginn der Stufe. GEHEIM vor den Menschen, wie alles hier außer `stufe` und `spiel`. */
  seit: number;
  /** Nur in der Stufe `weg`. */
  aufgabe: Spielaufgabe | null;
  /** Höchste Zugnummer, die schon verbraucht ist. */
  nr: number;
  /** Letzter guter Zug, zu Beginn der Spielanfang; daran misst sich, ob der nächste zu schnell kommt. */
  zugUm: number;
  /** Nach einem Fehler nimmt das Spiel bis dahin nichts an. */
  gesperrtBis: number;
  fertigUm: number | null;
  /** Was das Alien beim Weggehen über die Menschen wusste; ab `geht`, vorher leer. */
  stand: MenschStand[];
}

export type Farbe = 'rot' | 'blau' | 'gelb' | 'gruen' | 'lila';
export type Form = 'kreis' | 'dreieck' | 'quadrat' | 'stern';
export type Muster = 'streifen' | 'punkte' | 'karo' | 'sterne' | 'ringel';

/** Ein Becher: Bei `von` bis `bis` ist er richtig voll, 1 ist der Rand. `tempo` ist Füllung je Sekunde. */
export interface Becher { von: number; bis: number; tempo: number }
export interface KesselAufgabe { art: 'kessel'; becher: Becher[]; voll: number; /** Seitdem fließt es. */ haeltSeit: number | null }
/** Eine Runde der Fliege: Sie schwingt in x und y verschieden schnell um die Mitte. `tempo` in Schwingungen je Sekunde. */
export interface Flug { tempoX: number; tempoY: number; startX: number; startY: number }
export interface FliegeAufgabe { art: 'fliege'; fluege: Flug[]; treffer: number; /** Seitdem fliegt die jetzige Runde. */ seit: number }
export interface SuppeAufgabe {
  art: 'suppe';
  /** Gerührte Runden mit Vorzeichen; hin und her hebt sich auf. */
  gedreht: number;
  /** Runden, die über das erlaubte Tempo hinaus gerührt sind, Stand von `hastUm`. */
  hast: number;
  hastUm: number;
  /** Letzte Stellung des Löffels, null = er ist nicht im Topf. */
  winkel: number | null;
}
export interface Kabelende { farbe: Farbe; form: Form }
export interface KabelAufgabe { art: 'kabel'; kabel: Kabelende[]; stecker: Kabelende[]; /** Je Kabel der Stecker, in dem es steckt. */ verbunden: (number | null)[] }
export interface Socke { farbe: Farbe; muster: Muster }
export interface SockenAufgabe { art: 'socken'; socken: Socke[]; /** Schon zusammengelegt? Je Socke. */ weg: boolean[] }
export type Spielaufgabe = KesselAufgabe | FliegeAufgabe | SuppeAufgabe | KabelAufgabe | SockenAufgabe;

/** Ein Zug im Minispiel. Das Spiel steht dabei, damit ein Nachzügler nicht im nächsten Spiel landet. */
export type SpielZug =
  /** Finger auf dem Kessel (es fließt) oder losgelassen. */
  | { spiel: 'kessel'; haelt: boolean }
  /** Dorthin geschlagen, im Feld von 0 bis 1. */
  | { spiel: 'fliege'; x: number; y: number }
  /** Stellung des Löffels in Bogenmaß, -PI bis PI, etwa 10- bis 20-mal je Sekunde. */
  | { spiel: 'suppe'; winkel: number }
  | { spiel: 'kabel'; kabel: number; stecker: number }
  /** Zwei Stellen in der Liste der Socken. */
  | { spiel: 'socken'; a: number; b: number };

// ---------------------------------------------------------------- Ausgang

export type Endgrund = 'entkommen' | 'zeitUm' | 'dreimalGefangen' | 'abgebrochen';
export interface Ergebnis { sieger: 'menschen' | 'alien' | null; grund: Endgrund }

// ---------------------------------------------------------------- Welt

/** Der ganze Zustand einer Runde. Verlässt den Server NIE; hinaus geht nur, was sicht.ts daraus macht. */
export interface Welt {
  takt: number;
  /** Sekunden seit Rundenbeginn. */
  zeit: number;
  uhr: Uhr;
  menschen: Mensch[];
  alien: Alien;
  glaeser: Glas[];
  /** Je Eintrag in DURCHGAENGE einer, in derselben Reihenfolge. */
  durchgaenge: DurchgangStand[];
  /** Sobald es steht, ist die Runde nach diesem Takt zu Ende. */
  ergebnis: Ergebnis | null;
}

// ---------------------------------------------------------------- Aktionen

export type MenschAktion =
  /**
   * Laufrichtung, Länge höchstens 1, und ob der Sprungknopf unten ist. Halb gedrückt ist geschlichen. Mit `folge` (Geräte):
   * genau ein Takt Weg je Nachricht, bestätigt über Sicht.ich.ack. Ohne `folge` (Bots): gilt bis zur nächsten.
   */
  | { art: 'laufen'; x: number; z: number; springen: boolean; folge?: number }
  /** Der große Knopf: befreien, aufdrücken, hindurch. Ein Druck genügt. */
  | { art: 'tun' }
  | { art: 'zappeln' };

export type AlienAktion =
  /** Wohin die Hand soll und ob sie zugreift. Halten trägt, Loslassen lässt fallen. */
  | { art: 'hand'; x: number; z: number; greift: boolean }
  /** Dort, wo die Hand gerade ist. */
  | { art: 'klopfen' }
  /** Ein Zug im Minispiel. `nr` zählt das Gerät hoch, je Spiel ab 1 (Sicht: pflicht.eigen.nr); jede Nummer gilt nur einmal. */
  | { art: 'spiel'; nr: number; zug: SpielZug };

export type Aktion = MenschAktion | AlienAktion;

// ---------------------------------------------------------------- Ereignisse

/** Was das Alien hört: schnelle Schritte, die knarrende Tür, ein Aufprall, das Rütteln an einem Ausgang. */
export type Geraeusch = 'schritte' | 'knarren' | 'poltern' | 'ruetteln';

/**
 * Einmalige Vorfälle für Klang, Anzeige und Bewegung. Wer welches bekommt, steht NICHT hier und nicht beim Melden, sondern
 * allein in sicht.ts (EREIGNIS_FUER).
 */
export type EreignisInhalt =
  | ({ art: 'griffAnlauf'; dauer: number } & Punkt3)
  | ({ art: 'fehlgriff' } & Punkt3)
  | ({ art: 'gegriffen'; mensch: MenschId } & Punkt3)
  | ({ art: 'entwischt'; mensch: MenschId; grund: 'gezappelt' | 'losgelassen' } & Punkt3)
  | { art: 'imGlas'; mensch: MenschId; glas: GlasNr; faenge: number }
  /** `von` ist leer, wenn die Zeit um war und das Glas von selbst aufging. */
  | { art: 'befreit'; mensch: MenschId; glas: GlasNr; von: MenschId[] }
  | ({ art: 'geklopft' } & Punkt3)
  | ({ art: 'sprung'; mensch: MenschId } & Punkt3)
  /** `hoehe`: So tief ging es, gemessen vom Absprung. */
  | ({ art: 'landung'; mensch: MenschId; hoehe: number } & Punkt3)
  /** Jemand geht hindurch. */
  | ({ art: 'durchgang'; mensch: MenschId; durchgang: number; rueck: boolean } & Punkt3)
  /** Ein Ausgang ist aufgedrückt. */
  | ({ art: 'ausgangOffen'; durchgang: number } & Punkt3)
  /** Nur für das Alien und nur ungefähr: Der Ort ist verwackelt. */
  | ({ art: 'geraeusch'; quelle: Geraeusch } & Punkt)
  | { art: 'entkommen'; mensch: MenschId }
  /** Etwas im Haus ruft: Gleich muss das Alien weg. */
  | { art: 'alienRuf'; spiel: SpielArt }
  | { art: 'alienGeht' }
  | { art: 'alienKommt' }
  /** Es sitzt wieder da, mit der Hand über dem Startraum. */
  | { art: 'alienDa' }
  /** Nur für das Alien: ein Schritt geschafft oder ein Fehler. */
  | { art: 'spielZug'; gut: boolean }
  /** Nur für das Alien. `schnell`: Die Klopfpause ist damit weg. */
  | { art: 'spielFertig'; schnell: boolean }
  | { art: 'endspurt' }
  | { art: 'ende'; ergebnis: Ergebnis | null };

export type Ereignis = EreignisInhalt & { nr: number; um: number };
/** Ohne `nr`: Eine Lücke in der Zählung würde dem Alien verraten, dass gerade etwas Verdecktes geschah. */
export type EreignisSicht = EreignisInhalt & { um: number };

// ---------------------------------------------------------------- Sicht (was über die Leitung geht)

export type Json = null | boolean | number | string | Json[] | { [schluessel: string]: Json };

export interface MenschSicht extends Punkt3 {
  id: MenschId;
  winkel: number;
  tempo: number;
  vy: number;
  amBoden: boolean;
  zustand: MenschZustand;
  /** In diesem Durchgang steckt er gerade. */
  gang: number | null;
  imGlas: GlasNr | null;
  zappeln: number;
  /** Gerade befreit und unangreifbar. */
  blinkt: boolean;
  /** Nur für Menschen, beim Alien fehlt das Feld. */
  geheim?: { verdeckt: boolean };
}

/** Was beide Seiten über jeden Menschen wissen, auch wenn das Alien ihn gerade nicht sieht. */
export interface MenschStand { id: MenschId; lage: 'haus' | 'glas' | 'frei'; faenge: number }

export interface GlasSicht extends Punkt { nr: GlasNr; insassen: MenschId[]; fortschritt: number }
export interface DurchgangSicht { nr: number; zustand: DurchgangZustand; fortschritt: number }

/** Was das Alien von seinem Minispiel sieht: nur, was man zum Spielen sehen muss. */
export type SpielSicht =
  /** Nur der Becher, der gerade dran ist. Füllstand = (jetzt - haeltSeit) * tempo; das Gerät rechnet ab dem eigenen Druck. */
  | { art: 'kessel'; becher: Becher | null; voll: number; anzahl: number; haeltSeit: number | null }
  /** Wo sie gerade ist, ohne wohin sie fliegt. `runde` springt mit jedem Treffer, dann nicht zwischen den Orten gleiten. */
  | { art: 'fliege'; x: number; y: number; runde: number; anzahl: number; umkreis: number }
  /** `hast` 0 bis 1: bei 1 spritzt es. */
  | { art: 'suppe'; runden: number; anzahl: number; hast: number }
  | { art: 'kabel'; kabel: Kabelende[]; stecker: Kabelende[]; verbunden: (number | null)[] }
  | { art: 'socken'; socken: (Socke & { weg: boolean })[] };

export interface PflichtSicht {
  stufe: PflichtStufe;
  spiel: SpielArt;
  /** Nur für das Alien. Die Menschen sollen nicht ausrechnen können, wie lange es noch dauert. */
  eigen?: {
    seit: number;
    /** Zuletzt verbrauchte Zugnummer; der nächste Zug braucht eine höhere. */
    nr: number;
    /** Restsekunden, in denen das Spiel nach einem Fehler nichts annimmt. */
    sperre: number;
    fertig: boolean;
    /** Nur in der Stufe `weg`. */
    aufgabe: SpielSicht | null;
  };
}

export interface AlienSicht {
  hand: Punkt3;
  greift: boolean;
  /** Aus dem Zustand abgeleitet, fürs Modell. */
  geste: AlienGeste;
  anlauf: Alien['anlauf'];
  traegt: Alien['traegt'];
  klopft: Alien['klopft'];
  pflicht: PflichtSicht | null;
  /** Nur für das Alien selbst. */
  eigen?: { griffPause: number; klopfPause: number };
}

export interface Sicht {
  takt: number;
  zeit: number;
  uhr: { phase: Phase; rest: number; dauer: number };
  /** `figur`: die eigene Figur für die Vorhersage, ungerundet; beim Alien und nach dem Entkommen null. */
  ich: { sitz: number; rolle: Rolle; mensch: MenschId | null; ack: number; figur: Lauffigur | null };
  sitze: Sitz[];
  /**
   * Ohne Entkommene; beim Alien nur, wer im Raum unter seiner Hand zu sehen ist, dazu Gefangene. Solange es weg ist (istWeg),
   * sind bei ihm Menschen und Zusätze leer, die Gläser in Ruhe und `stand` von vorhin.
   */
  menschen: MenschSicht[];
  stand: MenschStand[];
  glaeser: GlasSicht[];
  /** Das Alien erfährt nur aus dem Raum unter seiner Hand, wie weit ein klemmender Ausgang schon ist. */
  durchgaenge: DurchgangSicht[];
  alien: AlienSicht;
  /** Was seit der letzten Sicht geschah; jedes kommt genau einmal. */
  ereignisse: EreignisSicht[];
  ergebnis: Ergebnis | null;
  /** Zusätze der Regelteile unter ihrem Namen (Regelteil.sicht). */
  zusatz: Record<string, { [schluessel: string]: Json }>;
}

// ---------------------------------------------------------------- Vertrag der Regelteile

/** Was von der Zahl der Menschen abhängt (werte.ts, zahlenFuer). */
export interface Zahlen {
  menschen: Menschenzahl;
  /** So viel mal länger klemmt ein Ausgang als für einen allein. */
  klemmt: number;
}

/** Was ein Bot darf: seine eigene Sicht lesen und handeln wie ein Gerät. Mehr bekommt er nicht. */
export interface BotKontext {
  readonly takt: number;
  readonly zeit: number;
  readonly zahlen: Zahlen;
  /** Die Sitze dieser Rolle, die gerade ein Bot spielt. */
  botSitze(rolle: Rolle): readonly number[];
  zufall(): number;
  /** Nur für Sitze, die ein Bot spielt. Ereignisse kommen je Sitz einmal, seit dem letzten Aufruf. */
  sichtFuer(sitz: number): Sicht;
  handeln(sitz: number, aktion: Aktion): boolean;
}

/** Was ein Regelteil in jedem Aufruf bekommt. */
export interface Kontext {
  /** Der ganze Zustand; Regelteile ändern ihn unmittelbar. */
  readonly welt: Welt;
  readonly zahlen: Zahlen;
  readonly sitze: readonly Sitz[];
  /** Zufall aus dem Startwert, 0 bis unter 1. Jeder Regelteil hat eine eigene Folge. */
  zufall(): number;
  melde(ereignis: EreignisInhalt): void;
  /** Nummer des jüngsten Ereignisses; wer später fragen will, was neu ist, merkt sie sich. */
  readonly letztesEreignis: number;
  /** So hört ein Regelteil auf einen anderen (alien-hand.ts auf `entwischt`), ohne dass beide sich kennen. */
  ereignisseSeit(nr: number): readonly Ereignis[];
}

/** Was ein Regelteil zur Sicht beisteuert, sortiert nach Empfänger. Das Aussortieren macht sicht.ts. */
export interface Teilsicht {
  alle?: { [schluessel: string]: Json };
  nurMenschen?: { [schluessel: string]: Json };
  nurAlien?: { [schluessel: string]: Json };
}

/**
 * Der Vertrag. Jede Regeldatei liefert über ihre Fabrik genau so ein Objekt; runde.ts ruft alle in fester Reihenfolge auf.
 * Zustand gehört in `k.welt`, private Merker in die Fabrik (dann sind sie je Runde neu), nie auf die Modulebene.
 */
export interface Regelteil<K = Kontext> {
  readonly name: string;
  /** Einmal vor dem ersten Takt. */
  start(k: K): void;
  /** In jedem Takt; dt in Sekunden. */
  schritt(k: K, dt: number): void;
  /**
   * Eine geprüfte Aktion eines Sitzes; die Rolle passt schon zur Aktion. true = hat gewirkt, dann fragt runde.ts die späteren
   * Teile nicht mehr.
   */
  handeln(k: K, sitz: number, aktion: Aktion): boolean;
  /** Zusatz für die Anzeige oder null. Darf nichts verändern: Er läuft je Sitz und Takt. */
  sicht(k: K): Teilsicht | null;
}
export type RegelteilFabrik<K = Kontext> = () => Regelteil<K>;
