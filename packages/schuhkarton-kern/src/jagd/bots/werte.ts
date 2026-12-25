/**
 * Zahlen der Bots: wie schnell sie reagieren, wie genau sie zielen, wovor sie weglaufen.
 *
 * Getrennt von ../werte.ts, damit sich die Stärke der Bots ändern lässt, ohne das Spiel zu verändern. Zeiten in Sekunden,
 *   Weiten in Metern. Keine Zahl wächst mit der Dauer der Runde: Der Bot soll am Ende nicht besser sein als am Anfang.
 */
export const STAERKEN = ['leicht', 'mittel', 'schwer'] as const;
export type Staerke = (typeof STAERKEN)[number];
export type Spanne = readonly [von: number, bis: number];

/** So oft sieht ein Bot hin (Takte). Menschen klettern und bauen auf den Takt genau, dem Alien genügt jeder zweite. */
export const BLICK = { mensch: 1, alien: 2 } as const;

export interface MenschStaerke {
  /** Vom Schatten bis zur Flucht, je Gefahr neu gezogen. */
  reaktion: Spanne;
  /** So weit läuft er an Wegpunkten vorbei. */
  ungenau: number;
  /** Pause zwischen zwei Vorhaben. */
  denken: Spanne;
  /** Ab diesem Abstand der Hand unterbricht er, was er gerade tut. */
  angst: number;
  /** Anteil der Gefahren, die er zu spät bemerkt; dann gilt `reaktion` doppelt. */
  uebersieht: number;
}
export const MENSCHEN: Record<Staerke, MenschStaerke> = {
  leicht: { reaktion: [0.4, 0.5], ungenau: 0.22, denken: [0.4, 1.2], angst: 1.6, uebersieht: 0.35 },
  mittel: { reaktion: [0.3, 0.45], ungenau: 0.14, denken: [0.2, 0.7], angst: 2.2, uebersieht: 0.18 },
  schwer: { reaktion: [0.25, 0.32], ungenau: 0.06, denken: [0.05, 0.25], angst: 2.6, uebersieht: 0.05 },
};

export interface AlienStaerke {
  /** Vom Entschluss bis zum Druck. */
  reaktion: Spanne;
  /** So viel vom Laufweg des Opfers rechnet er voraus; 1 wäre genau. */
  vorhalt: Spanne;
  /**
   * Halbmesser, in dem der Griff danebenliegt; auf ein stehendes Ziel wirkt nur ein Teil davon. Deshalb trifft es Läufer oft
   * nicht, wohl aber jeden, der stehen bleibt oder baut. Zielt es besser, muss es für dieselbe Gewinnquote länger ruhen, und
   * dann hängt die Hand gegen einen Einzelnen fast nur noch herum (mit 0.5 kam nur alle 15 s ein Griff).
   */
  streuung: number;
  /** Atempause nach einem Griff, zusätzlich zur Pause der Hand. */
  verschnaufen: Spanne;
  /** So lange ist ein Minispiel ohne Fehler geplant. Die Regeln verlangen mindestens 5 s. */
  minispiel: Spanne;
  /** Wahrscheinlichkeit, in einem Minispiel einen Zug zu verpatzen. */
  patzer: number;
}
export const ALIENS: Record<Staerke, AlienStaerke> = {
  leicht: { reaktion: [0.6, 1.1], vorhalt: [-0.4, 0.6], streuung: 1.7, verschnaufen: [2.2, 3.6], minispiel: [9.2, 10.4], patzer: 0.5 },
  mittel: { reaktion: [0.35, 0.7], vorhalt: [0, 0.8], streuung: 1.3, verschnaufen: [1.1, 2.2], minispiel: [8, 9.2], patzer: 0.3 },
  schwer: { reaktion: [0.25, 0.5], vorhalt: [0, 0.8], streuung: 1.15, verschnaufen: [1.2, 2.2], minispiel: [7.2, 8.6], patzer: 0.15 },
};

/** Das Wegenetz: Raster und was ein Weg kostet. */
export const WEGE = {
  raster: 0.5,
  /** Wo die Hand hinkommt, zählt ein Meter so viel. Der Bot läuft lieber unter Pappe entlang. */
  offen: 1.35,
  /** Zuschlag je Übergang: erst ausrichten, dann klettern oder springen. */
  klettern: 0.3, springen: 0.45, fallen: 0.15,
  /** Fällt er tiefer als MENSCH.fallHart, ist er benommen; das macht er nur, wenn es sonst weit wäre. */
  hart: 2.5,
  /** So viele Rasterschritte weit wird ein Sprung versucht. */
  sprungweite: 5,
  /** Neu suchen, spätestens nach dieser Zeit. */
  neu: 1.2,
  /** Ein Übergang, der nicht klappte, bleibt so lange außen vor. */
  sperre: 6,
  /** Kommt er so lange nicht voran, springt er; nach dieser Zeit sucht er neu. */
  steckt: 0.4, aufgeben: 1.6,
} as const;

export const SAMMELN = {
  /**
   * Zeit, die ein Teil kostet, das noch nirgends liegt. Der Haken kommt erst nach Minuten: Mit 14 wartete er von Anfang an auf
   * ihn, statt die Leiter aus dem zu bauen, was schon dalag.
   */
  unbekannt: 30,
  /** So viel besser muss ein anderes Ziel sein, bevor er umschwenkt. */
  treue: 10,
  /** So weit geht er höchstens, um Überschüssiges in eine Baustelle zu tragen. */
  leeren: 9,
  /**
   * So viele Baustellen derselben Art fängt er höchstens an, nur um die Tasche leer zu bekommen. Mit zwei belegten halbe
   * Lampen die sechs Plätze.
   */
  jeArt: 1,
  /** Je Runde bis zu so viele Sekunden Vorliebe je Bauwerk, damit nicht jede Runde gleich verläuft und nicht immer das Seil gewinnt. */
  laune: 40,
  /** Unter mehreren Plätzen für dasselbe Bauwerk zählt jeder Meter, den er höher liegt, so viel: Er fängt unten an. */
  jeHoehe: 1.6,
  /** Für jedes, das schon stand und wieder weg ist. */
  schonGehabt: 12,
} as const;

/** Wann sich ein Umweg lohnt, siehe mensch.ts. */
export const VORHABEN = {
  /** Geht das Glas ohnehin so bald auf, lässt er den Gefangenen drin. */
  glasGleichAuf: 4,
  /** Hängt die Hand so nah am Glas, holt er dort niemanden heraus. */
  glasBewacht: 3.2,
  /** Länger wartet niemand an einer Stelle, dann sucht er sich etwas anderes. */
  warten: 2.6,
  /** So lange steht er höchstens untätig, auch wenn er sich erst duckt und dann wartet. */
  stehen: 3.6,
  /** Danach ist klar, dass sich an dieser Baustelle nichts einlegen lässt. */
  einlegen: 3,
  /** Und so lange versucht er es an einem Teil. */
  greifen: 1.2,
  tippen: 0.16,
} as const;

export const FLUCHT = {
  /** Ein Anlauf, der so nah liegt, gilt ihm. */
  anlauf: 1.7,
  /** So lange läuft er quer, bevor er neu entscheidet. */
  dauer: [0.55, 0.95] as Spanne,
  /** Deckung, die näher liegt, nimmt er statt des Haken. */
  deckung: 3.2,
  /** Kaum weiter als dies von der Hand weg, bleibt er in der Deckung. Aber nie länger als `hoechstens`. */
  wartet: 2.4, hoechstens: 3,
} as const;

/** Womit das Alien seine Zeit verbringt. */
export const JAGD = {
  /** Auf ein Ziel, das es nicht mehr sieht, wartet es so lange. */
  gedaechtnis: 6,
  /** Verschiebt die Wahl: Wer oben ist oder baut, zählt so viele Meter näher. */
  naeherJeEbene: 3, baut: 4, aufRand: 12, bauwerk: 6,
  /** Dazu bis zu so viel, je weiter die Baustelle ist, an der er steht. `amBau`: So nah gehört er dazu. */
  weiterBau: 4, amBau: 2,
  /** Wen es eben gefangen hat, lässt es nach dem Freikommen so lange in Ruhe. */
  schonzeit: 6,
  /** Um ein volles Glas macht es einen Bogen: höchstens so lange am Stück näher als `glasnah`. */
  bewachen: 3, glasnah: 4, abstandDanach: 6,
  /** Länger hängt es nicht über demselben Opfer, ohne zuzupacken. */
  geduld: 5,
  /** So lange sieht es niemanden, bevor es klopft, und so oft ist ihm danach. */
  klopftNach: 2.5, klopftOft: 0.6,
  /** Schütteln: wenn mindestens so viele klettern oder oben stehen. */
  schuetteltAb: 1, schuetteltOft: 0.35,
  streife: [1.2, 2.6] as Spanne,
  /** So lange nach dem Start greift es nicht: Alle fallen erst in den Karton und sehen sich um. */
  anfang: 8,
  /**
   * Die Atempause mal so viel bei 1, 2, 3 Menschen. Einem Einzelnen gilt jeder Griff, der käme sonst nie zum Bauen. Mit dieser
   * Zahl stellt man ein, wie oft die Menschen gewinnen. Über 4 geht sie für einen Einzelnen nicht, und dort steht sie: Bei 7.8 stimmte die Quote
   * auch, aber das Alien griff nur alle 15 s zu statt alle 9 s und hing fast nur über dem Karton. Gewinnt er dann immer noch
   * zu selten, liegt es an etwas anderem, zuerst an LAGER.stufen.
   */
  atem: [4, 2, 1.5] as readonly number[],
} as const;

/** Minispiele: So viele gute Züge braucht jedes, daraus wird das Tempo gerechnet. */
export const MINISPIEL = {
  /** Vor dem ersten Zug: hinsehen, was zu tun ist. */
  ansehen: [0.7, 1.2] as Spanne,
  /** Höchstes Rührtempo in Runden je Sekunde; darüber zählt es als Hast. */
  ruehren: 1.2,
  /** Nach einem Fehler nimmt das Spiel 0.8 s nichts an; so lange wartet er dazu. */
  schreck: 0.25,
} as const;
