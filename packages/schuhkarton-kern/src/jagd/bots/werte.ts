/**
 * Zahlen der Bots: wie schnell sie reagieren, wie genau sie zielen, wovor sie weglaufen.
 *
 * Getrennt von ../werte.ts, damit sich die Stärke der Bots ändern lässt, ohne das Spiel zu verändern. Zeiten in Sekunden,
 *   Weiten in Metern. Keine Zahl wächst mit der Dauer der Runde: Der Bot soll am Ende nicht besser sein als am Anfang.
 */
export const STAERKEN = ['leicht', 'mittel', 'schwer'] as const;
export type Staerke = (typeof STAERKEN)[number];
export type Spanne = readonly [von: number, bis: number];

/** So oft sieht ein Bot hin (Takte). Menschen laufen und springen auf den Takt genau, dem Alien genügt jeder zweite. */
export const BLICK = { mensch: 1, alien: 2 } as const;

export interface MenschStaerke {
  /** Vom Schatten bis zur Flucht, je Gefahr neu gezogen. */
  reaktion: Spanne;
  /** So weit läuft er an Wegpunkten vorbei. */
  ungenau: number;
  /** Pause zwischen zwei Vorhaben. */
  denken: Spanne;
  /** So oft denkt er daran zu schleichen, wenn die Hand in Hörweite ist. */
  schleicht: number;
  /** Anteil der Gefahren, die er zu spät bemerkt; dann gilt `reaktion` doppelt. */
  uebersieht: number;
  /** Pause zwischen zwei Zügen im Knackspiel, für die langsamen (Schloss, Schraube, Pfeile) und den Hebel; und wie oft ein Zug danebengeht. */
  zug: Spanne;
  hebel: Spanne;
  verzieht: number;
}
export const MENSCHEN: Record<Staerke, MenschStaerke> = {
  leicht: { reaktion: [0.4, 0.5], ungenau: 0.22, denken: [0.4, 1.2], schleicht: 0.5, uebersieht: 0.3, zug: [0.45, 0.8], hebel: [0.22, 0.34], verzieht: 0.2 },
  mittel: { reaktion: [0.3, 0.45], ungenau: 0.14, denken: [0.2, 0.7], schleicht: 0.7, uebersieht: 0.18, zug: [0.35, 0.65], hebel: [0.17, 0.28], verzieht: 0.12 },
  schwer: { reaktion: [0.25, 0.32], ungenau: 0.06, denken: [0.05, 0.25], schleicht: 0.95, uebersieht: 0.05, zug: [0.28, 0.45], hebel: [0.13, 0.2], verzieht: 0.05 },
};

export interface AlienStaerke {
  /** Vom Entschluss bis zum Druck. */
  reaktion: Spanne;
  /** So oft tippt es auf einen Laufenden daneben; auf einen, der steht oder liegt, nie. Beim Zielen selbst hilft ihm die Hand wie jedem. */
  daneben: number;
  /** So oft nimmt es die Faust, wenn sie frei ist und jemand nah genug steht, und so oft auf ein Versteck, in dem es jemanden vermutet. */
  faust: number;
  faustVersteck: number;
  /** So lange nach einer Panne geht es reparieren, sobald niemand zu sehen ist. */
  repariert: Spanne;
  /** Atempause nach einem Griff, zusätzlich zur Pause der Hand. */
  verschnaufen: Spanne;
  /** So lange ist ein Minispiel ohne Fehler geplant. Die Regeln verlangen mindestens 5 s. */
  minispiel: Spanne;
  /** Wahrscheinlichkeit, in einem Minispiel einen Zug zu verpatzen. */
  patzer: number;
}
export const ALIENS: Record<Staerke, AlienStaerke> = {
  leicht: { reaktion: [0.6, 1.1], daneben: 0.6, faust: 0.3, faustVersteck: 0.2, repariert: [6, 14], verschnaufen: [2.2, 3.6], minispiel: [9.2, 10.4], patzer: 0.5 },
  mittel: { reaktion: [0.35, 0.7], daneben: 0.4, faust: 0.5, faustVersteck: 0.4, repariert: [3, 9], verschnaufen: [1.1, 2.2], minispiel: [8.5, 10.5], patzer: 0.3 },
  schwer: { reaktion: [0.25, 0.5], daneben: 0.25, faust: 0.75, faustVersteck: 0.6, repariert: [1, 5], verschnaufen: [0.8, 1.6], minispiel: [7.2, 8.6], patzer: 0.15 },
};

/** Das Wegenetz: Raster und was ein Weg kostet. */
export const WEGE = {
  raster: 0.5,
  /** Zuschlag je Übergang: erst ausrichten, dann springen, fallen oder hindurch. */
  springen: 0.45, fallen: 0.15, gang: 0.4,
  /** Im Licht der Hand zählt ein offener Meter so viel; näher als `handnah` an ihr noch mehr. */
  gesehen: 2, unterHand: 5, handnah: 3,
  /** So viele Rasterschritte weit wird ein Sprung versucht. */
  sprungweite: 5,
  /** Neu suchen, spätestens nach dieser Zeit. */
  neu: 1,
  /** Im Licht entscheidet er neu, aber nicht in jedem Takt. */
  bedenken: 0.25,
  /** Ein Übergang, der nicht klappte, bleibt so lange außen vor. */
  sperre: 6,
  /** Kommt er so lange nicht voran, springt er; nach dieser Zeit sucht er neu. */
  steckt: 0.4, aufgeben: 1.6,
} as const;

/** Was die Menschen vorhaben, siehe mensch.ts. */
export const VORHABEN = {
  /** Geht das Glas ohnehin so bald auf, lässt er den Gefangenen drin. */
  glasGleichAuf: 4,
  /** Hängt die Hand so nah am Glas, versucht er es nicht. */
  glasBewacht: 9,
  /** So nah muss er heran, um zu sehen, ob ein Ausgang vernagelt ist; so viele Sekunden kostet einer, von dem er es nicht weiß. */
  erkennt: 9, ungewiss: 6,
  /** So lange rechnet er für einen Riegel. */
  riegel: 4,
  /** So viel mehr kostet ein Kästchen, an dem schon jemand sitzt. */
  besetzt: 6,
  /** Je Runde bis zu so viele Sekunden Vorliebe je Ausgang, damit nicht alle zum selben laufen. */
  laune: 7,
  /** So viel besser muss ein anderer Ausgang sein, bevor er umschwenkt. */
  treue: 3,
  /** Ist der letzte Riegel so weit, macht er fertig, auch wenn das Licht kommt. */
  gleichOffen: 0.6,
  tippen: 0.16,
} as const;

export const FLUCHT = {
  /** Ein Anlauf, der so nah liegt, gilt ihm. */
  anlauf: 1.7,
  /** So viele Meter vor dem Rand des Lichts lässt er alles fallen. */
  vorsicht: 1,
  /** So lange läuft er quer, bevor er neu entscheidet. */
  dauer: [0.55, 0.95] as Spanne,
  /** Ein Versteck, das so viel näher ist (Sekunden), nimmt er lieber als das Dunkel. */
  liebsterTisch: 1.6,
  /** So nah an der Hand versteckt er sich nur, wenn es nichts anderes gibt: Das Versteck kostet so viele Sekunden mehr. */
  handnah: 3, handnahKostet: 2,
  /** So lange nach der Hand wartet er noch, bevor er herauskommt. */
  nachwarten: [0.4, 1.6] as Spanne,
} as const;

/** Womit das Alien seine Zeit verbringt. */
export const JAGD = {
  /** Auf ein Ziel, das es nicht mehr sieht, wartet es so lange; einem Geräusch und einer Spur geht es so lange nach. */
  gedaechtnis: 6, gehoert: 5, spur: 7,
  /** Wer gerade knackt oder jemanden befreit, zählt so viele Meter näher. */
  knackt: 4,
  /** Wen es eben gefangen hat, lässt es nach dem Freikommen so lange in Ruhe. */
  schonzeit: 6,
  /** Um ein volles Glas macht es einen Bogen: höchstens so lange am Stück näher als `glasnah`. */
  bewachen: 3, glasnah: 4, abstandDanach: 6,
  /** Länger hängt es nicht über demselben Opfer, ohne zuzupacken. */
  geduld: 5,
  /** So lange sieht es sich an einer Stelle um, bevor es weiterzieht. */
  umsehen: [0.8, 1.8] as Spanne,
  /** Wo es zuletzt war, merkt es sich so viele Sekunden. Kürzer, und es übersieht in vier Zimmern ganze Ecken. */
  lange: 90,
  /** So oft sieht es unter einem Ding nach, wenn dort eben jemand verschwand, wenn es dort etwas hörte, und so oft auf Verdacht. */
  schautSicher: 0.85, schautGehoert: 0.6, schautVerdacht: 0.4,
  /** Verstecke in diesem Umkreis kommen dafür in Frage; dasselbe erst wieder nach so vielen Sekunden. */
  umkreis: 4, wieder: 25,
  /** Pause zwischen zwei Dingen. */
  dingRuhe: [0.5, 1.1] as Spanne,
  /** So nah holt es sich jemanden heran, bevor es zuschlägt. */
  faustNah: 3.5,
  /** So weit stellt es weg, was es gehoben hat. */
  wegstellen: 3.2,
  /** Die Atempause mal so viel bei 1, 2, 3 Menschen. Mit dieser Zahl stellt man ein, wie oft die Menschen gewinnen. */
  atem: [0.35, 1.4, 2] as readonly number[],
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
