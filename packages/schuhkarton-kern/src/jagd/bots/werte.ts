/**
 * Zahlen der Bots: wie schnell sie reagieren, wie genau sie zielen, wovor sie weglaufen.
 *
 * Getrennt von ../werte.ts, damit sich die Stärke der Bots ändern lässt, ohne das Spiel zu verändern. Zeiten in Sekunden,
 *   Weiten in Metern. Keine Zahl wächst mit der Dauer der Runde: Der Bot soll am Ende nicht besser sein als am Anfang.
 */
import type { Menschenzahl } from '../typen.js';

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
  /** Pause zwischen zwei Vorhaben: So lange sieht er sich um, bevor er zu einem neuen Ziel losläuft. */
  denken: Spanne;
  /** So oft hält er still, wenn eine Schallwelle auf ihn zuläuft. */
  haeltStill: number;
  /** Anteil der Gefahren, die er zu spät bemerkt; dann gilt `reaktion` doppelt. */
  uebersieht: number;
  /** Knackspiele: So lange sieht er sich ein neues an; Pause zwischen zwei Tippern; und wie oft ein Zug danebengeht. */
  ansehen: Spanne;
  zug: Spanne;
  verzieht: number;
  /** Tempo beim Wischen und am Draht (Einheiten der Karte je Sekunde), am Tresor (ganze Leiste je Sekunde), und wie oft er an der Wippe nachdrückt. */
  wischt: number;
  zieht: number;
  sucht: number;
  kippt: Spanne;
  /** Tempo am Drehregler (Gewicht je Sekunde), mit einem Knopf der Schnur (Einheiten der Karte je Sekunde) und an der Welle (Wellen je Sekunde). */
  dreht: number;
  schiebt: number;
  dehnt: number;
  /** Am Damm: So schnell kurbelt er (Umdrehungen je Sekunde), und so oft gerät er dabei eine Weile ins Stocken. */
  kurbelt: Spanne;
  stockt: number;
  /** An der Hecke: So lange nach dem letzten Zug zieht er sich wieder ein Stück hinauf. Im Takt liegt nur ein Teil davon (KLETTERN.zug). */
  zugtakt: Spanne;
  /** In der Hand: So oft trifft er den schnellsten Takt und so oft den längsten, dazwischen entsprechend (TRAGEN.takt). */
  zappelt: Spanne;
  /** Geschleudert auf dem Boden: So viele der Drücke, mit denen er am schnellsten aufstünde, bringt er zustande. */
  rappelt: number;
}
/** Mittel denkt so lange nach wie jemand, der die Runde zum zweiten Mal spielt: Schneller war er gegen ein Alien, das noch übt, nach 45 s draußen. */
export const MENSCHEN: Record<Staerke, MenschStaerke> = {
  leicht: { reaktion: [0.4, 0.5], ungenau: 0.22, denken: [0.4, 1.2], haeltStill: 0.35, uebersieht: 0.3, ansehen: [0.5, 0.9], zug: [0.45, 0.8], verzieht: 0.2, wischt: 650, zieht: 120, sucht: 0.4, kippt: [0.16, 0.26], dreht: 1, schiebt: 260, dehnt: 0.7, kurbelt: [1.2, 1.7], stockt: 0.3, zugtakt: [0.3, 1.1], zappelt: [0.42, 0.75], rappelt: 0.45 },
  mittel: { reaktion: [0.3, 0.45], ungenau: 0.14, denken: [0.7, 2], haeltStill: 0.45, uebersieht: 0.18, ansehen: [0.6, 1], zug: [0.35, 0.65], verzieht: 0.12, wischt: 850, zieht: 150, sucht: 0.5, kippt: [0.12, 0.2], dreht: 1.3, schiebt: 330, dehnt: 0.9, kurbelt: [1.45, 2], stockt: 0.18, zugtakt: [0.35, 0.85], zappelt: [0.52, 0.88], rappelt: 0.65 },
  schwer: { reaktion: [0.25, 0.32], ungenau: 0.06, denken: [0.05, 0.25], haeltStill: 0.9, uebersieht: 0.05, ansehen: [0.25, 0.4], zug: [0.28, 0.45], verzieht: 0.05, wischt: 1100, zieht: 200, sucht: 0.7, kippt: [0.08, 0.14], dreht: 1.8, schiebt: 480, dehnt: 1.2, kurbelt: [1.8, 2.4], stockt: 0.05, zugtakt: [0.42, 0.62], zappelt: [0.78, 0.96], rappelt: 0.9 },
};

/** Was das Wesen eines Bots ausmacht (wesen.ts), jeweils an den Enden der Spanne. In der Mitte gilt die Stärkestufe, wie sie dasteht. */
export const WESEN = {
  /**
   * Geschick: So viel mal so schnell knackt der Geschickteste, so viel mal langsamer der Ungeschickteste. Fehler macht er ebenso viel seltener oder öfter, höchstens so oft.
   * Und so viele Sekunden früher geht er lieber an ein Kästchen, als Werkzeug oder einen Ausgang zu suchen; der Ungeschickte überlässt sie eher den anderen.
   */
  geschick: 2.6, verziehtBis: 0.35, kasten: 12,
  /** Und so viel mal so oft traut er sich ans Terrarium: Dort hört das Alien jeden Fehler. Damit er trotzdem mehr Schlüssel holt als die anderen, geht ihm ein Kästchen vor (`befreien` in `mensch.ts`). */
  zutrauen: 1.5,
  /** Mut: So viele Meter näher am Licht arbeitet er noch weiter, so viel mal kürzer bleibt er im Versteck, und so viel früher lohnt es sich ihm, den letzten Riegel trotz Licht fertig zu machen. */
  vorsicht: 1, nachwarten: 2, gleichOffen: 0.25,
  /** Neugier: So viel mal so oft hat er Lust auf einen Streich oder auf das Terrarium, und so viel mal so weit geht er dafür; so viel mal mehr zählt, wonach ihm gerade ist, statt was am nächsten liegt. */
  unfug: 4, umweg: 2.2, laune: 2,
  /** Ab so viel Neugier geht er auch einmal übers Klavier oder tritt auf eine Quietscheente: so oft wie einen Streich spielen, und weiter als so viele Sekunden läuft er dafür nicht. */
  klimpertAb: 0.2, klimpertWeit: 8,
  /** Teamgeist: So viele Sekunden weniger stört es ihn, dass an einem Kästchen schon jemand sitzt. */
  dazu: 7,
  /** So oft springt er aus dem Schuhkarton, statt die Leiter zu nehmen, und so viel öfter, je geschickter und je mutiger er ist. Ist er nach so vielen Sekunden noch drin, ist ihm jeder Weg recht. */
  springt: 0.5, springtEher: 0.2, springtBis: 12,
  /** Aliens, in kleinerer Spanne: So viel mal öfter horchen sie, so viel mal länger bleiben sie dran, so viel mal genauer und schneller packen sie zu. */
  ohr: 1.5, zaeh: 1.35, griff: 1.2,
  /** Und zu den Waffen: So viel eher holt es eine (als Hochzahl, damit aus selten nie immer wird), und so viel mal weiter läuft es dafür. */
  riegelt: 1.6, riegeltWeit: 1.3,
} as const;

/** Knackspiele, gleich für alle Stärken. */
export const KNACKEN_BOT = {
  /** So oft schickt er den Weg des Fingers, wie ein Gerät. */
  alle: 0.1,
  /** Nach einem Fehler braucht er einen Augenblick länger als die Sperre. */
  schreck: 0.2,
  /** Kurbel: So oft (s) meldet er seinen Stand, wie ein Gerät, so lange bleibt er bei einem Tempo, und so langsam ist er, wenn er stockt. */
  kurbeln: { alle: 0.15, bleibt: [0.9, 1.6], stockt: 0.45 },
  /** Wippe: So weit denkt er voraus, und so nah an der Mitte lässt er los. */
  voraus: 0.3, ruhig: 0.1,
  /** Echo: Ein Schritt braucht nur einen Teil der Pause zwischen zwei Tippern. Halbieren: So weit neben dem Schwerpunkt schneidet er, wenn es danebengeht (Einheiten der Karte). */
  schrittweise: 0.62, schief: 17,
  /** Schatten: So viel langsamer als einen Knopf zieht er die Dinge, denn er schaut dabei auf die Wand. */
  schattenhand: 0.55,
  /** Käfer: So oft sieht er nach ihm. Feilen fängt er schneller wieder an, als er sonst reagiert, und die Blase bemerkt er mit diesem Anteil seiner Reaktionszeit. */
  takt: 0.05, schnarchtWieder: 0.6, siehtBlase: 0.8,
  /** Terrarium: So schnell führt er den Glasschneider und den Haken (Einheiten je Sekunde), und so stark hält er am Deckel gegen Ort und Schwung der Kugel. Rutscht er ab, lässt er so lange los. */
  schneidet: 84, hakt: 78, gegen: { ort: 2.6, schwung: 1.5 }, abgerutscht: 1.6,
} as const;
/** Eine Schallwelle: So lange vorher bleibt er stehen, und so lange danach rührt er sich noch nicht. */
export const STILL = { vorher: 0.35, nachher: 0.3 } as const;

export interface AlienStaerke {
  /** Vom Entschluss bis zum Druck. */
  reaktion: Spanne;
  /** So oft tippt es auf einen Laufenden daneben; auf einen, der steht oder liegt, nie. Beim Zielen selbst hilft ihm die Hand wie jedem. */
  daneben: number;
  /** So oft nimmt es die Faust, wenn sie frei ist und jemand nah genug steht, und so oft auf ein Versteck, in dem es jemanden vermutet. */
  faust: number;
  faustVersteck: number;
  /** So lange, nachdem es wieder könnte, horcht es, wenn niemand zu sehen ist. */
  horcht: Spanne;
  /** So oft geht es nachsehen, wenn es irgendwo quietscht oder klirrt. */
  hoertHin: number;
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
  leicht: { reaktion: [0.6, 1.1], daneben: 0.6, faust: 0.3, faustVersteck: 0.2, horcht: [2, 7], hoertHin: 0.15, repariert: [4, 10], verschnaufen: [2.2, 3.6], minispiel: [9.2, 10.4], patzer: 0.5 },
  mittel: { reaktion: [0.45, 0.85], daneben: 0.4, faust: 0.5, faustVersteck: 0.4, horcht: [0.4, 2], hoertHin: 0.3, repariert: [2, 7], verschnaufen: [2, 3.4], minispiel: [8.5, 10.5], patzer: 0.3 },
  schwer: { reaktion: [0.25, 0.5], daneben: 0.25, faust: 0.75, faustVersteck: 0.6, horcht: [0.2, 1], hoertHin: 0.6, repariert: [1, 4], verschnaufen: [0.8, 1.6], minispiel: [7.2, 8.6], patzer: 0.15 },
};

/** Das Wegenetz: Raster und was ein Weg kostet. */
export const WEGE = {
  raster: 0.5,
  /** Zuschlag je Übergang: erst ausrichten, dann springen, fallen oder hindurch. */
  springen: 0.45, fallen: 0.15, gang: 0.4,
  /** Im Licht der Hand zählt ein offener Meter so viel; näher als `handnah` an ihr noch mehr. */
  gesehen: 2, unterHand: 5, handnah: 3,
  /** So viel kostet ihn ein Schritt auf etwas, das Töne macht. */
  krach: 1.5,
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
  /** Hat er es so lange über die Blätter der Liane versucht, nimmt er einen anderen Weg. */
  blaetter: 25,
} as const;

/** Was die Menschen vorhaben, siehe mensch.ts. */
export const VORHABEN = {
  /** Im Aquarium: So oft lässt er sich auf einem Weg von einem Fisch ziehen, wenn es noch so weit (m) ist, und so weit vor dem Ziel lässt er los. */
  fischt: 0.35, fischWeit: 6, fischLos: 2.2,
  /** So viele Sekunden mehr zählt ein Kästchen, ein Ausgang, an dem er erst nachsehen muss, und eine Stelle, an der vielleicht Werkzeug liegt. */
  schluessel: 4, hinsehen: 2, suchen: 5,
  /** So viele Sekunden weniger zählt der Weg zum Sternring. Er liegt immer weit weg, und mit irgendeinem fertigen Ausgang sucht niemand weiter: Ohne das floh kaum je einer durch das Wurmloch. */
  ring: 10,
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
  /** So oft hat er Lust auf einen Streich, und weiter läuft er dafür nicht (Sekunden). */
  streich: [25, 60] as Spanne, streichWeit: 6,
  /** Dasselbe für die Dominosteine, die das Alien nur weglocken: Da geht er nur vorbei, wenn er ohnehin danebensteht. */
  koeder: [35, 90] as Spanne, koederWeit: 2.5,
  /** Dasselbe für das Terrarium. Nach so vielen Fehlern an einem Stück lässt er es bleiben: Das Alien ist dann ohnehin unterwegs. */
  terrarium: [45, 110] as Spanne, terrariumWeit: 10, terrariumFehler: 3,
  /** Dasselbe für den Farbeimer in der Garage: nur, wenn dort gerade eine Hand so nah (m) an seinem Aufschlag herumsucht. Oben wartet er so lange (ab dem Entschluss), bis sie `eimerNah` darunter ist. */
  eimer: [30, 90] as Spanne, eimerWeit: 11, eimerHand: 11, eimerNah: 2.6, eimerWartet: 22,
  /** So viel näher muss ein anderes Gartentor sein, bevor er unterwegs umkehrt. */
  tortreue: 2.5,
  /** So viele von hundert nehmen sich den Weg durch die Luft vor: Er ist lang und geht meistens schief. Oben warten sie so lange (s) auf das Loch im Tor, und nach dieser Zeit lassen sie es ganz. */
  flieger: 0.03, fliegerWartet: 30, fliegerVersucht: 110,
  /** So weit (m) zielt und lenkt er daneben. */
  fliegerSchief: 0.6,
  /** So viele von hundert springen auf die Kreatur, wenn sie frei in ihrer Nähe herumläuft (m), und so viel mal so viele, wenn sie sie selbst befreit haben. */
  reiten: 0.35, reitenBefreit: 1.6, reitenNah: 8,
  /** Kommt er auf ihr so lange (s) nicht voran, oder dauert es im Ganzen so lange, steigt er wieder ab. */
  reitetFest: 5, reitet: 40,
} as const;

export const FLUCHT = {
  /** Liegt er im Fangkreis oder so knapp daneben, gilt er ihm. */
  daneben: 0.3,
  /** Schießt die Hand erst heran, erschrickt er, sobald sie so nah ist: Im Anlauf selbst reicht die Zeit für niemanden. */
  heran: 5,
  /** So viele Meter vor dem Rand des Lichts lässt er alles fallen. */
  vorsicht: 1,
  /** So lange läuft er quer, bevor er neu entscheidet. */
  dauer: [0.55, 0.95] as Spanne,
  /** Ein Versteck, das so viel näher ist (Sekunden), nimmt er lieber als das Dunkel. */
  liebsterTisch: 1.6,
  /** So nah an der Hand versteckt er sich nur, wenn es nichts anderes gibt: Das Versteck kostet so viele Sekunden mehr. */
  handnah: 3, handnahKostet: 2,
  /** Im Garten: So nah an ihm zählt die Hand für den Weg nicht mehr. */
  klebt: 6,
  /** So lange nach der Hand wartet er noch, bevor er herauskommt. */
  nachwarten: [0.4, 1.6] as Spanne,
  /** Im Grünen im Garten: Ist die Hand so nah, hält er dort inne, so weit vom Rand und höchstens so lange. Dann rennt er weiter: Drinnen sitzen zu bleiben hülfe nur dem Alien. */
  lauert: 7, lauertTief: 0.7, lauertBis: [0.8, 2.4] as Spanne,
} as const;

/** Womit das Alien seine Zeit verbringt. */
export const JAGD = {
  /** Auf ein Ziel, das es nicht mehr sieht, wartet es so lange; einem Echo und einer Spur geht es so lange nach. */
  gedaechtnis: 6, gehoert: 5, spur: 7,
  /** So lange geht es einem Krachmacher nach, und so weit hinter dem Rand seines Lichts sieht es dann nach. */
  laerm: 3, laermWeit: [2, 9] as Spanne,
  /** Kam das Echo von unter dem Boden, lauert es so lange am nächsten Loch. */
  amLoch: [1.4, 2.8] as Spanne,
  /** Wer im Garten ist, gleich ist er weg: Er zählt so viele Meter näher. Greifen lohnt sich erst so nah. */
  draussen: 25, greifnah: 6,
  /** Verschwindet jemand so nah (Meter) an Gras, Busch oder Hecke, vermutet es ihn darin. So oft greift es dort auf gut Glück hinein, und am anderen Ende eines Heckengangs lauert es so lange. */
  imGruenen: 3, greiftInsGruene: 0.35, amGang: [1.6, 3] as Spanne,
  /** Hat es nach seiner Kreatur gegriffen, wartet es so lange, bevor es noch einmal zupackt: Sie ist ja eben weggeflitzt. */
  tierPause: 0.5,
  /** Echos in diesem Abstand gehören zur selben Welle. */
  echoFolge: 3.5,
  /** Wer gerade knackt, zählt so viele Meter näher. */
  knackt: 4,
  /** Wen es eben gefangen hat, lässt es nach dem Freikommen so lange in Ruhe. */
  schonzeit: 6,
  /** Trägt es einen und läuft ein anderer schon durch den Garten davon, wirft es ihn nach ihm, sobald er so nah ist. */
  wirftBis: 7,
  /** Um den Schuhkarton macht es einen Bogen, solange jemand darin sitzt: höchstens so lange am Stück näher als `kartonnah`. */
  bewachen: 3, kartonnah: 4, abstandDanach: 6,
  /** Länger hängt es nicht über demselben Opfer, ohne zuzupacken. */
  geduld: 5,
  /** So lange sieht es sich an einer Stelle um, bevor es weiterzieht. */
  umsehen: [0.8, 1.8] as Spanne,
  /** Wo es zuletzt war, merkt es sich so viele Sekunden. Kürzer, und es übersieht in vier Zimmern ganze Ecken. */
  lange: 90,
  /** Hinter die Möbel und in den Kleiderschrank steckt es die Hand seltener: So viele Sekunden mehr müssen seit dem letzten Mal vergangen sein. */
  eng: 8,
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
  /** Die Atempause mal so viel, je nachdem, wie viele Menschen noch im Spiel sind. Mit dieser Zahl stellt man ein, wie oft die Menschen gewinnen. */
  atem: { 1: 5.8, 2: 5.1, 3: 2.6, 4: 2.3, 5: 1.7, 6: 1.7 } as Readonly<Record<Menschenzahl, number>>,
  /** Zu zweit ruht jedes so viel länger: Sonst käme niemand mehr hinaus. */
  atemZuZweit: 3.2,
  /** Wen das andere Alien näher hat, den überlässt es ihm: So viele Meter weiter weg zählt er. */
  ueberlaesst: 8,
  /** Auf seiner Runde bleibt es dem anderen so weit fern, damit beide zusammen mehr sehen. */
  verteilt: 22,
  /** Und das Kaputte überlässt es dem, das näher daran ist; bleibt der weg, geht es nach so vielen Sekunden doch. */
  wartetAufAnderes: 8,
  /** Raschelt es im Wildgarten, sucht es im Grünen, das höchstens so weit (Bogenmaß) neben der gehörten Richtung liegt: eine von acht, und sie wackelt. */
  raschelwinkel: 0.7,
} as const;

/** Minispiele: Aus der geplanten Dauer und der Zahl der guten Züge wird das Tempo gerechnet. */
export const MINISPIEL = {
  /** Vor dem ersten Zug: hinsehen, was zu tun ist. */
  ansehen: [0.7, 1.2] as Spanne,
  /** Höchstes Rührtempo in Runden je Sekunde; darüber zählt es als Hast. */
  ruehren: 1.2,
  /** So viele Umdrehungen je Sekunde dreht es höchstens am Zeitring. */
  zeitring: 0.85,
  /** Nach einem Fehler nimmt das Spiel 0.8 s nichts an; so lange wartet er dazu. */
  schreck: 0.25,
  /** Etwa so viele Stöße brauchen die Teller. */
  stoesse: 7,
  /** So schnell schiebt er den Korb (Breiten je Sekunde), und so sehr muss ein Teller wackeln, bis er es merkt. */
  korb: 1.6, merkt: 0.25,
  /** So lange (s) muss ein Stecker noch Ruhe geben, damit es an ihm zieht. */
  stecker: 0.15,
} as const;

/** Offene Ausgänge wieder zumachen, siehe waffen.ts. */
export const WAFFENBOT = {
  /** So oft kümmert er sich überhaupt um einen offenen Ausgang; sein Wesen verschiebt es (WESEN.riegelt). */
  nutzt: { leicht: 0.45, mittel: 0.65, schwer: 0.85 } as Readonly<Record<Staerke, number>>,
  /** So lange plant er dafür, ohne Fehler: wie jemand, der es ein paarmal gemacht hat. */
  spiel: { leicht: [7, 10], mittel: [5, 8], schwer: [3.6, 5.5] } as Readonly<Record<Staerke, Spanne>>,
  /** Weiter läuft er nicht, um eine zu holen; wie weit genau, macht auch sein Wesen aus. Kommt er später näher vorbei, nimmt er sie dann mit. */
  weit: 45,
  /** Läuft jemand so nah an der vollen Hand vorbei, lässt er sie fallen und greift zu; wer schon draußen ist, zählt aus größerer Entfernung. */
  laesst: 7, laesstDraussen: 16,
  /** Froststrahler: So viele Scheibenbreiten fährt er insgesamt ab. Schwerkraftkanone: So lange trägt er einen Brocken bis zum Loch. */
  bahn: 4, haelt: 0.6,
  /** Dornenwerfer: So viele Samen braucht er ungefähr bis hinüber. */
  samen: 7,
} as const;
