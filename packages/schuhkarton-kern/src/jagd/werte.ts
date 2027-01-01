/**
 * Alle Spielzahlen der Fangjagd an EINER Stelle; die Maße des Hauses stehen in arena.ts. Wer eine Zahl in eine Regeldatei
 * schreibt, macht sie für das Ausbalancieren unsichtbar. Eingestellt sind sie mit Bots, noch nicht mit Leuten; wie oft wer
 * gewinnt, steht in docs/SCHUHKARTON.md unter „Messwerkzeuge“. Wer hier dreht, misst vorher und nachher
 * (test/jagd-ausgleich-simulation.ts).
 */
import { KNACKZAHLEN } from './knack/zahlen.js';
import type { KrachArt, DurchgangArt, Farbe, Form, KnackArt, Menschenzahl, Muster, Pannenart, SpielArt, Stoerung, WaffenArt, TerrariumArt, Zahlen } from './typen.js';

/** Takte je Sekunde. Server, Vorhersage im Client und Tests rechnen mit genau diesem Schritt. */
export const TAKT = 20;
export const DT = 1 / TAKT;
/** So viele Ereignisse hält der Server für Leitungen vor, die gerade Bilder auslassen. */
export const EREIGNISSE_MERKEN = 200;

/** Fünf Minuten: Wer das Haus noch nicht kennt, sucht Ausgang und Werkzeug lange. Danach drei Minuten Verlängerung, in denen jeder Fang der letzte ist. */
export const RUNDE = { dauer: 300, endspurt: 45, verlaengerung: 180 } as const;

/**
 * Zu mehreren knackt es sich schneller, und das Alien hat nur eine Hand: Darum wächst die Arbeit etwas stärker als die Zahl der Menschen.
 * An jedem Kästchen hängen drei oder vier Riegel: Wer es in einem Zug schafft, muss Glück haben, denn dazwischen horcht das Alien, und dann
 * heißt es abbrechen und danach weitermachen.
 */
export const JE_ZAHL: Record<Menschenzahl, Omit<Zahlen, 'menschen'>> = {
  1: { kaesten: 6, schluessel: 3, kastenRiegel: 3, riegel: 1 },
  2: { kaesten: 7, schluessel: 5, kastenRiegel: 3, riegel: 2 },
  3: { kaesten: 9, schluessel: 7, kastenRiegel: 3, riegel: 3 },
  // Mehr Kästchen werden es nicht, ein Platz bleibt immer leer; ab hier hat jedes mehr Riegel, und an einem dürfen mehrere zugleich arbeiten.
  4: { kaesten: 9, schluessel: 7, kastenRiegel: 4, riegel: 4 },
  // Ab fünf Menschen jagen zwei Aliens: Wer dauernd wegrennen muss, kommt seltener zum Arbeiten.
  5: { kaesten: 9, schluessel: 7, kastenRiegel: 3, riegel: 4 },
  6: { kaesten: 9, schluessel: 7, kastenRiegel: 4, riegel: 5 },
};
/** Vier Menschen gibt es gegen ein Alien und gegen zwei. Gegen zwei brauchen sie weniger, sonst entkäme kaum noch jemand. */
const VIER_GEGEN_ZWEI: Omit<Zahlen, 'menschen'> = { kaesten: 9, schluessel: 5, kastenRiegel: 3, riegel: 3 };
/** So viele Sitze hat eine Runde höchstens, und ab so vielen jagen zwei Aliens statt eines. */
export const SITZE = { hoechstens: 8, zweiAliens: 6, aliens: 2 } as const;
export const aliensFuer = (sitze: number): number => (sitze >= SITZE.zweiAliens ? SITZE.aliens : 1);
export const zahlenFuer = (menschen: Menschenzahl, aliens = 1): Zahlen => ({ menschen, ...(menschen === 4 && aliens > 1 ? VIER_GEGEN_ZWEI : JE_ZAHL[menschen]) });

// ---------------------------------------------------------------- Menschen

export const MENSCH = {
  radius: 0.25,
  hoehe: 1.1,
  /** Meter je Sekunde. */
  tempo: 4.8,
  /** Bis zu diesem Tempo findet einen die Schallwelle nicht. Das ist etwas mehr als der halbe Weg am Stick. */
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
  /** So lange greift die Hand durch den hindurch, der eben aus dem Schuhkarton kam. */
  unangreifbar: 2,
  /** Umgeworfen rutscht man noch: So schnell klingt das Tempo am Boden ab (je Sekunde). */
  reibung: 7,
} as const;

/**
 * Hinein in ein Versteck und wieder heraus (schluepfen.ts): zwei Zehntelsekunden, in denen man nicht lenkt. Kürzer sähe man den Satz nicht, länger fühlte
 * es sich an, als bliebe man hängen.
 */
export const SCHLUPF = {
  dauer: 0.2,
  /** So weit hinter dem Rand kommt sie an (Meter), drinnen und draußen. */
  hinein: 0.5,
  hinaus: 0.45,
  /** Wer ohne Satz so tief hineingerät, gilt auch als drin. */
  mitten: 0.4,
  /** Weicht der Weg hinein stärker von der Laufrichtung ab (Kosinus), streift sie nur eine Ecke. */
  gerade: 0.75,
  /** So dicht wird der Weg auf Hindernisse geprüft. */
  probe: 0.1,
  /** Höher steht sie auf etwas und nicht davor. */
  boden: 0.05,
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

/**
 * An Hecke, Efeu und Holzstoß im Garten. Langsam, und nur hinauf: Wer dabei die Hand kommen sieht, kann bloß noch loslassen.
 *
 * Schneller geht es mit dem Knopf: Jeder Druck ist ein Zug mit den Armen. Im Takt gedrückt bringt er am meisten, wildes Hämmern
 * auch etwas. Die Hecke kostet dann statt 2,7 Sekunden gut anderthalb oder zwei.
 */
export const KLETTERN = {
  /** Meter je Sekunde nach oben. Eine Hecke kostet damit knapp drei Sekunden; wer sie anspringt, spart sich das erste Stück. */
  hinauf: 0.9,
  /** Zur Seite, gerade genug, um sich zurechtzurücken. */
  seite: 0.7,
  /** Bis zu dieser Höhe heißt Springen noch: hinauf. */
  ganzUnten: 0.5,
  /** So gerade muss man auf die Wand zulaufen, um sich festzuhalten (Kosinus). An Möbeln gerader: An denen rennt man auch entlang. */
  gerade: 0.5,
  geradeImHaus: 0.82,
  /** So viel schneller geht es an Möbeln, Tischbeinen und Tischtüchern hinauf: Sie sind mehr als doppelt so hoch wie die Hecken. */
  imHaus: 2,
  /** Und am Spalier, das höher ist als alles andere: Es dauert auch so noch gut vier Sekunden. */
  spalier: 1.5,
  zug: {
    /** So lange nach dem letzten Zug sitzt der nächste: von, bis (Sekunden). */
    takt: { von: 0.4, bis: 0.65 },
    /** So lange danach zählt ein Druck noch als zu spät; dann beginnt der Takt von selbst wieder, und der Ring läuft weiter, auch wenn niemand drückt. */
    nach: 0.15,
    /** So viele Meter bringt ein Zug im Takt und einer daneben. */
    gut: 0.28,
    sonst: 0.045,
    /** Dichter hintereinander zählt keiner: So schnell hämmert kein Daumen. */
    pause: 0.12,
    /** Meter je Sekunde, mit denen er sie hinaufbringt, zusätzlich zum Klettern. */
    tempo: 1.4,
  },
  /** So gerade muss man von der Wand weg laufen, um loszulassen (Kosinus). Ein schräger Daumen lässt sie weiter hängen. */
  weg: 0.7,
  /** So schnell stößt man sich beim Loslassen von der Wand ab. */
  abstoss: 2.4,
  /** Oben sucht man sich seinen Platz: geradeaus oder so weit daneben. */
  daneben: [0, 0.35, -0.35, 0.7, -0.7] as readonly number[],
} as const;

// ---------------------------------------------------------------- Schuhkarton

export const KARTONWERTE = {
  /** Wer so oft gefangen wurde, ist raus: Das Alien behält ihn (im Einmachglas). Die anderen spielen weiter. */
  leben: 3,
  /**
   * Sekunden vom Fuß der Leiter bis nach draußen, ganz ohne Können und ohne einen Druck. Wer gut springt, ist in der Hälfte der Zeit draußen, sonst lohnte sich das Springen nicht;
   * wer dreimal danebentritt, ist mit ihr schneller.
   */
  leiter: 15,
  /** So weit (m) neben der Mitte eines Lochs oder Seils nimmt es einen mit, und so weit davor schon: Wer oben ist, läuft einfach hinein. */
  hinein: 0.55, davor: 0.15,
  /** So viele Sprossen, und nach jeder verschnauft sie so viel (Anteil der Zeit je Sprosse). */
  sprossen: 9, verschnaufen: 0.35,
  /**
   * Wer auf der Leiter im Takt zieht (KLETTERN.zug.takt), spart mit jedem Zug so viele Sekunden, daneben fast nichts; `tempo`: so viele davon je Sekunde.
   * Sitzt jeder, dauert sie statt 15 rund 9 s. Kürzer darf es nicht werden, sonst springt niemand mehr. Verlieren kann man hier nichts.
   */
  zug: { gut: 0.45, sonst: 0.02, tempo: 2 },
} as const;

// ---------------------------------------------------------------- Durchgänge

export const DURCHGANG = {
  /** Sekunden von einem Ende zum anderen; beim Brett von oben nach unten oder zurück. Der Sprung von der Kante gehört dazu. */
  dauer: { brett: 0.6, klappe: 0.8, fenster: 1.3, luke: 1.5, gitter: 1.0, mauerloch: 0.9, oberlicht: 2.1, abfluss: 1.1, grabung: 1.9, rohrloch: 0.5, bodenloch: 1, wandloch: 1.2, seil: 2.1, startloch: 0.35, leiter: KARTONWERTE.leiter, bretterloch: 1.4, rutsche: 3.1, schiffsluke: 1.1, toilette: 3, kippfenster: 0.8, eichhorn: 3.2, maeher: 2.6, papierboot: 3, filter: 2.6, wurmloch: 1.6,
    // Durch den Käfig geht niemand hindurch. Im Steigrohr klettert man hinauf; hinunter rutscht man (`rutscht`).
    flieger: 0, steigrohr: 4.6,
    // Vom Rohr in der Wand auf das Brett mit dem Farbeimer (eimerplatz.ts); hinunter rutscht man auch hier (`rutscht` in FARBEIMER).
    farbrohr: 2.4 } satisfies Record<DurchgangArt, number>,
  /** Im Steigrohr von oben nach unten. */
  rutscht: 1.8,
  /** So hoch (m) springt man von einer Kante ab, bevor es hinuntergeht. */
  absprung: 0.4,
  /** So nah muss man stehen, waagerecht und in der Höhe. */
  reichweite: 0.95,
  /**
   * Ein offenes Loch im Boden, von seiner Mitte aus (m): Bis `rand` steht niemand, denn dort ist kein Boden. Wer läuft, kommt daran vorbei, wer im Sprung näher als `faellt`
   * herunterkommt, fällt hinein. Von `reichweite` aus springt man hinein, so hoch über den Rand (`satz`), und wer herauskommt, landet bei `daneben`.
   */
  loch: { rand: 0.85, faellt: 0.7, /** Sekunden bis unten, wenn man hineinfällt. */ fall: 0.35, reichweite: 1.25, satz: 0.35, daneben: 1.1 },
  hoehe: 0.4,
  /** Wie viele der acht Ausgänge im Haus sich diese Runde öffnen lassen. Die Grabung kommt immer dazu. */
  offenHaus: 3,
  /** So viel mal so viele Schlösser hat die Grabung: Dort unten greift einen niemand, dafür dauert es. */
  grabung: 2,
  /** So viele der möglichen Ausgänge liegen im Wildgarten: immer einer, und mit dieser Wahrscheinlichkeit zwei. Nie alle drei. */
  zweiWilde: 0.3,
  /** So viele Spiele, bis die Bretter vor dem Loch zur Garage weg sind. Einen Schlüssel oder Werkzeug braucht es dafür nicht. */
  bretter: 2,
  /** Liegt etwas Schweres auf einem Loch im Boden, stemmt man es von unten weg: So viele Knackspiele braucht das. */
  deckel: 1,
} as const;
/** Was die Menschen erst herausfinden müssen (erkunden.ts), in Metern. Es zählt allein der Umkreis, auch durch eine Mauer hindurch: Niemand muss hinsehen. */
export const ERKUNDEN = {
  /** So nah weiß man, ob ein Ausgang vernagelt ist. */
  ausgang: 9,
  /** So weit spürt man ein Werkzeug auf. Danach steht es bei allen auf der Karte. */
  werkzeug: 14,
  /** So nah geht man daran vorbei und hat es. */
  greifen: 1.1,
  /** Mindestens so weit vom Wurmloch liegt der Sternring. */
  ringWeit: 42,
} as const;

// ---------------------------------------------------------------- Der Weg durch die Luft (flieger.ts, luftweg.ts)

/** Der Weg in jeder Runde und der schwerste: Schlüssel, Schuss, Seil, zweimal der Motor, dann durch das Loch. */
export const FLIEGER = {
  /** So viele Schlösser hat der Käfig mehr als ein gewöhnlicher Ausgang. Dafür braucht er kein Werkzeug. */
  riegelMehr: 1,
  /** Beim wievielten Mal in einer Runde der Motor das ganze Schiff mitnimmt: ins Rolltor (fehlstart.ts). */
  fehlstarts: 2,
  /** So lange nach dem Abflug hängt wieder ein Papierflugzeug da. */
  neues: 40,
  /** So nah muss man an Seil und Flugzeug sein. */
  reichweite: 1.1,
  /** Und so nah, damit er beim Hinlaufen von selbst zugreift (greiftZu in fliegerlage.ts). */
  greift: 0.9,
  /** Höher als das greift und schlägt keine Hand mehr hin. */
  hoch: 8,
} as const;
/**
 * Der Fehlstart (fehlstart.ts), Sekunden ab dem Augenblick, in dem der Motor zum zweiten Mal anspringt: Es stottert, zündet und hebt ab, schießt los, kracht ins Rolltor
 * und liegt danach wieder auf seinem Platz. Nach denselben Zahlen bewegt der Client das Schiff.
 */
export const FEHLSTART = {
  zuendet: 1.1, schiesst: 2.1, kracht: 2.8, liegt: 4.4,
  /** So fegt es jemanden fort (m/s); mehrere fliegen so weit auseinander (Bogenmaß). */
  wurf: { tempo: 6, hoch: 3.2, liegen: 1.9, faecher: 0.4 },
  /** So nah an der Bahn und ab dieser Höhe (Füße) erwischt es einen auf dem Weg zum Tor. */
  bahn: { breit: 4.6, unten: 4.5 },
} as const;
/** Die Hakenkanone: Das Fadenkreuz treibt, der Stick hält dagegen. Meter an der Decke, gemessen vom Ring. */
export const KANONE = {
  /** So weit daneben beginnt es, und weiter als `weit` kommt es nie. */
  beginn: 2.2, weit: 3,
  /** So schnell schiebt es der Stick, und so schnell treibt es von allein (m/s). */
  tempo: 2.6, schwankt: 1.2,
  trifft: 0.55,
  /** So lange lädt sie nach einem Fehlschuss nach. */
  laedt: 1.4,
  /** Der Kaugummi im Loch ist viel größer als der Ring: Dort zählt derselbe Ausschlag so oft. */
  gummi: 2.2,
} as const;
/**
 * Am Seil: dasselbe Spiel wie beim Zappeln in der Hand. Fehlerfrei sind es gut 15 Sekunden bis nach oben, mit manchem Fehler bis 25. Wer gar nicht drückt, rutscht mit
 * jedem dritten ausgelassenen Takt ein Stück hinunter, dem Alien entgegen.
 */
export const SEIL = {
  takt: { sonst: { von: 0.55, bis: 1.1 }, schnell: { von: 0.4, bis: 0.48, anteil: 0.3 }, abstand: 0.1 },
  fenster: 0.4,
  zuSpaet: 1 / 3,
  /** So viele Meter bringt ein Zug, und so schnell geht es damit hinauf (m/s). */
  zug: 0.46, tempo: 1.6,
  /** Beim wievielten Verfehlen es Krach macht; so weit rutscht man dann, und so schnell. */
  patzer: 3, rutscht: 0.3, faellt: 2.5,
  /** So weit unter dem Brett fassen die Arme schon die Kante. */
  arme: 1,
  /** Bis hierher (Füße) zieht das Alien einen vom Seil. */
  greifbar: 4,
} as const;
/** Das Papierflugzeug. Winkel in Bogenmaß, alles andere in Metern und Sekunden. */
export const FLUG = {
  /** So hoch hebt es sich beim Abstoßen vom Brett, und so schnell ist es dann. */
  hebt: 0.4, beginnt: 5.4,
  /** Ohne Stick zeigt die Nase so weit nach unten; ganz hoch und ganz runter kommt dazu. */
  gleitet: 0.13, hoch: 0.34, runter: 0.42,
  /** So schnell folgen Nase und Flügel dem Stick (je Sekunde), und so schnell dreht es sich ganz auf der Seite (Bogenmaß je Sekunde). */
  traege: 4.5, kurve: 1.35,
  /** Damit kostet Höhe, was Tempo bringt: Neigung mal `schwerkraft` gegen den Luftwiderstand. In der Kurve bremst es mehr. */
  schwerkraft: 10, bremst: 0.036, kurveBremst: 0.7,
  langsam: 2.6, schnell: 10,
  /** Langsamer als das trägt die Luft es nicht mehr: So stark sackt dann die Nase weg (Bogenmaß je fehlendem m/s). */
  traegt: 4, sackt: 0.36,
  /** Schon ab `zaeh` schleppt es sich nur noch: Wer die Nase oben lässt, bleibt nicht länger in der Luft, er kommt nur nicht so weit. */
  zaeh: 5.2, schleppt: 0.9,
  /** Unter dem Dach kommt es nicht höher. */
  decke: 11.4,
  /** So breit stößt es an; die Flügelspitzen biegen sich. `mitte` über den Füßen, und so weit muss sie vom Rand des Lochs weg sein. */
  radius: 0.55, mitte: 0.5, eng: 0.4,
  /** Tiefer als das (Füße) greift und schlägt das Alien wieder hin. */
  greifbar: 3,
} as const;
/** Die beiden Bretter unter dem Dach: Dort oben ist man sicher, aber nicht ewig. Nach `geduld` Sekunden kippt es, `knarrt` Sekunden vorher hört und sieht man es kommen. */
export const BRETT = { geduld: [45, 20] as readonly number[], knarrt: 6, /** So lange hängt es schief. */ schief: 2.5, /** So schnell rutscht man hinunter (m/s). */ schubst: 7 } as const;
/** Aus großer Höhe schlägt man auf wie einer, den das Alien geschleudert hat. Regal und Werkbank sind nicht hoch genug. */
export const STURZ = { ab: 7, /** So lange liegt man danach, mit schnellem Drücken nur so lange. */ liegen: 3.4, schnellstens: 1.6,
  /** Mit dem Flugzeug gegen die Wand: So prallt man ab, zurück und nach oben (m/s). */
  prallt: 2.6, hoch: 1.5 } as const;

/** Unter dem Boden (tunnel.ts). */
export const TUNNELWERTE = {
  /** So weit kommt man von der Mitte zur Seite. Gezeichnet ist der Tunnel um den Halbmesser der Figur breiter. */
  halb: 0.6,
  /** Mal so schnell wie oben. */
  schnell: 2,
  /** So nah unter einem Loch kommt man hinauf. Weiter als oben: Bei dem Tempo ist man schnell daran vorbei. */
  reichweite: 1.4,
} as const;

/** In den Wänden (rohre.ts). */
/** Offene Durchgänge, in die man einfach hineinläuft (einstieg.ts). Wie fest und wie gerade man dafür laufen muss, steht bei den Rohren (ROHRWERTE). Strecken in Metern, Zeiten in Sekunden. */
export const EINSTIEG = {
  /** So weit neben der Mitte einer Öffnung in der Wand kommt man noch hinein, so weit davor beginnt sie, und weiter als `weit` ist niemand mehr davor. */
  breit: 0.75, davor: 0.3, weit: 1,
  /** So weit darf man an der Mitte eines Lochs vorbeizielen. Wer weiter daneben läuft, kommt am Rand vorbei. */
  loch: 0.45,
  /** So lange läuft man gegen eine Öffnung, ehe es losgeht: Wer an der Wand entlang flieht und nur kurz aneckt, rennt weiter. Die Leiter hält einen lange fest, sie wartet etwas länger. */
  drang: 0.1, leiter: 0.25,
  /**
   * Unter einem Loch: So nah muss es sein. Gegen die Erde läuft, wer auf `probe` Meter weniger als den Anteil `rest` vorankommt. `ende`: am Ende eines Gangs, `sonst`: wo der Gang
   * unter dem Loch weiterführt, oft um eine Ecke.
   */
  unten: { nah: 1.2, probe: 0.3, rest: 0.25, ende: 0.15, sonst: 0.25 },
} as const;
export const ROHRWERTE = {
  /** So weit kommt man von der Mitte zur Seite: Enger als ein Tunnel, denn das Rohr muss in die Mauer passen. */
  halb: 0.35,
  /** Mal so schnell wie im Zimmer. Die Tunnel sind schneller, dafür führen sie nur ein Zimmer weiter. */
  schnell: 1.4,
  /** So dicht vor der Öffnung ist man darin, wenn man weiter auf sie zuläuft, und so weit daneben zählt es noch. */
  heran: 0.45,
  daneben: 0.45,
  /** So fest muss man dafür laufen (0 bis 1) und so gerade auf sie zu (Kosinus): An der Wand entlang kommt man vorbei. */
  will: 0.35,
  geradezu: 0.8,
  /** So weit hinter der Öffnung kommt man an und so weit davor wieder heraus. */
  hinter: 0.5,
  davor: 0.8,
  /** So weit vor der Mitte eines verstopften Stücks endet die Leitung. Was darin steckt, ist kürzer: Man läuft dagegen und steht nicht darin. */
  stopfen: 1.25,
  /** Langsamer (m/s) steht er still, und das Blech schweigt. */
  steht: 0.05,
} as const;

/** Vor dem Haus (grund.ts). */
export const GARTENWERTE = {
  /** Im Bach kommt man nur noch so schnell voran. */
  waten: 0.42,
  /** Durchs hohe Gras und geduckt durch den Gang in der Hecke. Gerannt wird darin trotzdem: Die Schallwelle hört es. */
  gras: 0.7, heckengang: 0.7,
  /** So viele Sekunden zeigt es dem Alien, wo gerade jemand ausbricht. Danach muss es selbst hinsehen. */
  meldung: 2,
  /** Wer so lange in derselben Deckung bleibt, raschelt, und dann immer wieder. */
  raschelt: 6,
  /** Wer beim Abpfiff schon draußen ist, hat noch so viele Sekunden bis zum Tor. Das reicht von jedem Ausgang, auch mit einem Sturz von der Hecke. */
  nachspiel: 24,
} as const;

export const KASTEN = {
  /** So nah am Rand muss man stehen. */
  reichweite: 0.75,
} as const;

/** Die Karte, auf der geknackt wird: In diesem Feld stehen alle Orte auf ihr, auf dem Handy rund ein Pixel je Einheit. */
export const KNACKFELD = { b: 360, h: 140 } as const;
/** Dasselbe für die drei Spiele am Terrarium. Es passt hochkant wie quer auf den Bildschirm. */
export const TERRARIUMFELD = { b: 400, h: 280 } as const;
/** Der Reihe nach: Loch in die Scheibe, durch das Loch den Riegel ziehen, Deckel anheben. */
export const TERRARIUMSPIELE: readonly TerrariumArt[] = ['schnitt', 'haken', 'gloeckchen'];
/** Was an Kästchen und Ausgängen vorkommt. Am selben bekommt niemand eines zweimal. */
export const KNACKSPIELE: readonly KnackArt[] = ['schloss', 'wischen', 'latten', 'draht', 'tresor', 'merken', 'wippe', 'trennen', 'knoten', 'welle', 'kippkasten', 'echo', 'halbieren', 'schatten', 'kaefer'];
/** Knackspiele. Eines dauert einen geübten Menschen zwei bis viereinhalb Sekunden: Länger ist niemand vor der Hand sicher. */
export const KNACK = {
  schloss: { treffer: 3, /** Wie oft je Sekunde der Zeiger hinüberpendelt. */ tempo: { von: 0.75, bis: 1.05 }, breite: 0.2 },
  /** Der Lappen ist ein Kreis mit diesem Halbmesser; sind so viele Schichten ab, gilt die Klappe als sauber. `schritt`: so fein wird ein Strich gerechnet. */
  wischen: { spalten: 12, zeilen: 4, schichten: 2, lappen: 22, sauber: 0.9, schritt: 10 },
  latten: { breite: 38, /** So weit daneben zählt ein Tipp noch. */ rand: 6 },
  /** Der Schlitz läuft von rechts nach links im Zickzack; rechts davon bleibt Platz für den Finger. `ziel`: so kurz vor dem Ende ist man durch. */
  draht: { start: 220, ende: 20, boegen: 3, ausschlag: 37, streut: 5, schlitz: 40, spitze: 4, schritt: 3, ziel: 12, /** So weit rechts von der Spitze muss ein Finger ansetzen, damit er sie nicht verdeckt. */ griffAb: 60 },
  /** `ort`: so weit ist die Stelle vom Anfang des Reglers weg. `striche`: ab diesem Abstand leuchtet der erste bis fünfte; der fünfte ist genau die Zone. */
  tresor: { ort: { von: 0.25, bis: 0.85 }, striche: [0.48, 0.34, 0.23, 0.14, 0.07], halten: 0.35 },
  merken: { klappen: 8, raeder: 3, zeigen: 0.9 },
  /**
   * Ohne Drücken ist der Schlüssel in weniger als einer Sekunde unten. Wer blind hin und her drückt, bekommt den Riegel auch nicht auf: Das
   * prüft jagd-knackspiele.test.ts, und wer hier dreht, sieht dort nach. `verliert`: So viele gehaltene Sekunden kostet ein Sturz.
   */
  wippe: {
    jeSekunde: 40, mitte: 1 / 3, halten: 2, verliert: 2, kippt: 8, kraft: 10, bremst: 0.8,
    anfang: { lage: 0.12, schwung: 0.36 }, stoesse: 7, stossAb: 0.3, stossAlle: 0.6, stoss: { von: 0.3, bis: 0.6 },
  },
  /**
   * Maße im Feld von -1 bis 1. Die Punkte liegen auf einem lockeren Raster, `auseinander` voneinander und mindestens `luft` neben der Linie, die sie
   * trennt; von jeder Sorte einer höchstens `davor` weiter weg. Näher als `nah` an der Linie zählt nicht. Unter `flach` zählt keine Richtung mehr richtig, dann entscheidet der Schub.
   */
  trennen: {
    jeSorte: 3, raster: 7, rand: 0.76, streut: 0.05, auseinander: 0.42, luft: 0.22, davor: 0.14, nah: 0.07, flach: 0.08,
    /** Die gesuchte Linie: so lang sind ihre Gewichte, so weit neben der Mitte liegt sie höchstens. */
    lang: 0.7, schub: 0.3,
    /** Am Anfang ist sie um so viel verdreht (Bogenmaß) und so weit verschoben, und ein Regler allein genügt nie; `probe`: in diesen Schritten nachgesehen. */
    verdreht: { von: 0.9, bis: 1.9 }, anfang: 0.35, versuche: 60, probe: 0.05,
    halten: 0.35,
  },
  /** `reihen`: In dieser Folge läuft die Schnur durch die Knöpfe im Oval, jede kreuzt sich mindestens dreimal und ist mit höchstens drei Knöpfen zu entwirren (prüft der Test). `luft`: So nah darf ein fremder Faden an einen Knopf. */
  knoten: {
    knoepfe: 6, reihen: [[0, 1, 4, 5, 2, 3], [0, 1, 4, 3, 5, 2], [0, 1, 3, 5, 2, 4]], oval: { b: 134, h: 43 }, streut: 6, rand: 20, luft: 18, halten: 0.35,
  },
  /** `genau`: So viel darf fehlen, dann liegt sie in der Rille. `weg`: So viel fehlt am Anfang, in beidem. */
  welle: { wellen: { von: 1.5, bis: 4, genau: 0.13, weg: { von: 0.7, bis: 1.2 } }, hoehe: { von: 14, bis: 52, genau: 5, weg: { von: 12, bis: 19 } }, halten: 0.35 },
  ...KNACKZAHLEN,
  /**
   * Am Damm, in Umdrehungen und Umdrehungen je Sekunde. Ein Druck auf den Knopf dreht um `tipp`; fünf bis sechs in der Sekunde oder ein flott kreisender Finger brauchen sechs bis
   * acht Sekunden. Mehr als `hoechstens` zählt nicht, `vorrat` davon darf auf einmal kommen: So viel bringt ein Zug mit, der unterwegs warten musste.
   * Unter `langsam` quietscht es, frühestens `anlauf` Sekunden nach der ersten Drehung und höchstens alle `pause`; unter `warnt` zittert die Anzeige schon. `glatt`: So schnell (je
   * Sekunde) vergisst das Tempo, was war.
   */
  kurbeln: { umdrehungen: 12, tipp: 0.34, hoechstens: 2.6, vorrat: 0.6, langsam: 0.85, warnt: 1.3, anlauf: 1.2, pause: 2.5, glatt: 1.6 },
  /**
   * Am Wurmloch, im Bogenmaß. `bild`: So weit liegen die drei Sterne auseinander, ungleich, damit es nur eine Stellung gibt. `tempo`: So schnell kreisen sie vor jedem Treffer. Liegt der Ring höchstens
   * `genau` daneben, sitzt er. `pause`: So lange danach zählt noch nichts, damit ein zitternder Finger nicht zweimal loslässt.
   */
  marken: { bild: [0, 1.85, 3.9], tempo: [0.7, 0.95, 1.25], genau: 0.2, pause: 0.45 },
  /**
   * Die drei am Terrarium, im Feld TERRARIUMFELD. Jedes dauert ohne Fehler vier bis sieben Sekunden und verzeiht viel: Die Kreatur zu befreien soll ein Spaß sein und keine Prüfung. Ein Fehler macht Lärm,
   * kostet aber nur ein Stück: Der Schnitt bleibt stehen, der Haken geht an die letzte Ecke zurück, und vom Halten bleibt ein Teil (`bleibt`).
   *
   * Schnitt: `beulen` sind [so oft je Umlauf, so tief]. `daneben`: So weit neben der Linie quietscht es, `hast`: und wenn man so viele Einheiten mehr geschnitten hat, als `tempo`
   * je Sekunde erlaubt. `fenster`: So weit vor und hinter dem Schnitt wird die Linie gesucht. `sprung`: Weiter kommt kein Finger in einem Stück.
   */
  schnitt: { radius: { x: 128, y: 92 }, beulen: [[2, 0.05], [3, 0.06]], punkte: 48, daneben: 20, tempo: 190, hast: 90, schritt: 3, ziel: 14, fenster: 40, sprung: 60 },
  /** `zieht` und `bremst`: Feder und Dämpfung zwischen Finger und Haken; er schwingt nur noch wenig über das Ziel hinaus. `stift`: Halbmesser. In jeder Spalte geht es von einer Reihe zur nächsten, dann hinüber. */
  haken: {
    jeSekunde: 40, zieht: 90, bremst: 13, pendelt: { weit: 1.5, jeSekunde: 0.7 }, rinne: 64, stift: 8, ziel: 14,
    spalten: [70, 200, 330], reihen: [200, 76, 204, 76], streut: { x: 8, y: 10 },
  },
  /** `rollt`: So stark zieht es die Kugel von der Mitte weg, `kraft`: so stark lenkt der ganz gekippte Deckel. `anfang`: So weit neben der Mitte liegt sie. `bleibt`: So viel vom Halten zählt nach einem Fehler noch. */
  gloeckchen: { jeSekunde: 40, halten: 4.5, bleibt: 0.6, rollt: 2, kraft: 4.5, bremst: 1.1, anfang: 0.12, stoesse: 6, stossAlle: 1.3, stoss: { von: 0.22, bis: 0.36 } },
} as const;
export const KNACKEN = {
  /** So lange nimmt das Spiel nach einem Fehler nichts an. */
  sperre: 0.7,
  /** Älter darf das Bild nicht sein, nach dem jemand getippt hat. Darin stecken Hin- und Rückweg und das Gleiten im Gerät. Immer kürzer als `sperre`. */
  leitung: 0.45,
  /** Schneller geht kein Riegel auf, auch nicht mit einem veränderten Gerät. Weit unter dem, was ein Finger schafft. */
  mindestens: 0.8,
} as const;

/** Das Terrarium im Schlafzimmer (terrarium.ts). */
export const TERRARIUMWERTE = {
  /** So nah muss man vor der Scheibe stehen. */
  reichweite: 1.3,
  /** So oft kommt die Kreatur je Runde höchstens frei, und so lange ist nach ihrer Heimkehr Ruhe. */
  jeRunde: 2,
  pause: 45,
  /** So lange findet einen die Schallwelle, nachdem es quietschte, auch wenn man die Finger davon lässt. */
  laut: 1.5,
} as const;
/** Die Kreatur, wenn sie draußen ist (kreatur.ts). Tempo in m/s, Zeiten in Sekunden. */
export const KREATUR = {
  /** Vom offenen Deckel über den Felsen bis vor die große Klappe. So lange hört sie niemand. */
  raus: 4.8,
  /** Dann sitzt sie so lange davor auf dem Tisch. Das reicht, um aus der Höhle zu ihr zu laufen und aufzusteigen. */
  wartet: 8,
  /** Schneller als ein Mensch, langsamer als die Hand. Kommt die ihr so nah (`erschrickt`), rennt sie `sprintet` lang; danach ist sie so lange außer Atem (`schnauft`). */
  trippelt: 5.2, rennt: 8.8, keucht: 3.6,
  erschrickt: 4.6, sprintet: 1.1, schnauft: 1.5,
  /** Ab und zu bleibt sie sitzen und schaut: im Schnitt nach so vielen Stellen ihres Wegs, und so lange. */
  sitzt: { nach: 5, von: 0.7, bis: 1.5 },
  /** So oft trippelt oder fiept sie laut genug, dass das Alien die Stelle hört. */
  laut: 1.3,
  /** So lange zappelt sie in der Hand, bevor die sie loslässt, und so schnell flattert sie heim. */
  hand: 1.4, fliegt: 15, flug: { von: 2.4, bis: 4.6 },
} as const;

/**
 * Auf der Kreatur reiten (ritt.ts, reiten.ts). Meter, Sekunden, m/s, m/s². Schneller als zu Fuß (4,8) und langsamer als die Hand (9,4): Wer geradeaus flieht, wird eingeholt, wer Haken schlägt und die
 * Wände nimmt, nicht.
 */
export const RITT = {
  /** So breit und hoch ist sie mit jemandem darauf. */
  radius: 0.45, hoehe: 1.5,
  /** So nah muss man sein, um aufzuspringen, und so viel höher oder tiefer darf man stehen. */
  reichweite: 2.5, hoch: 1.2,
  /** Der Satz auf ihren Rücken; diesen Anteil davon duckt sie sich erst, und er holt aus. */
  steigt: 0.75, duckt: 0.3,
  tempo: 7.2, gas: 26, bremse: 34, /** Bogenmaß je Sekunde. */ dreht: 12,
  /** An der Wand, in jede Richtung. */
  wand: 5,
  /** So niedrig, dass sie einfach weiterläuft, und bis hierher springt sie mit einem Satz hinauf oder darüber. Alles Höhere klettert sie hoch. */
  stufe: 0.35, huepft: 2.1, /** So viel höher als nötig. */ luft: 0.3, schwerkraft: 24, /** So viele Sekunden vorher springt sie ab. */ voraus: 0.26,
  /** Höher als das reichen ihre Füße nie: Darüber ist die Decke. */
  decke: 9.7,
  /** Die Schwelle in den Türen des Alien zu Garage und Bad. */
  schwelle: 0.9,
  /** So lange braucht sie über eine Kante, und so weit dahinter steht sie. */
  kante: 0.3, dahinter: 0.15,
  /** Unter einem Brett, das so weit (m) aus der Wand ragt, läuft sie nach vorn und darum herum. */
  ueberhang: 3.2,
  /** So viel Platz (m) ist an der Wand für den Reiter hinter ihr. */
  davor: 0.6,
  /** Wer den Stick weniger weit drückt, klettert über die Kante hinab, statt darüber hinauszusegeln. */
  gemaechlich: 0.8,
  /** Mit offenen Flügeln: so schnell voran und hinunter, so eng die Kurven (Bogenmaß je Sekunde). Fällt sie nach einem Sprung so tief, spannt sie sie von selbst auf. */
  segelt: 6.2, sinkt: 2.8, kurve: 3.6, flattertAb: 0.9,
  /** So schnell stößt sie sich von der Wand ab, von ihr weg und hinauf. */
  stoesst: 4.5, hochAb: 3,
  /** Vor einem Ausgang: So weit darf sie davon weg sein, geradeaus und zur Seite, und so weit unter seinem Rand. */
  ausgang: { weit: 2, seite: 0.7, tiefer: 1.4 },
  /** Kommt die Hand dem Reiter so nah, hat sie genau ihn. Weiter daneben erwischt sie nur die Kreatur, und die ist größer. */
  genau: 0.8,
  /** Abgeworfen: so fliegt er weg, und so lange liegt er. */
  wirftAb: { vor: 4.2, hoch: 4.8, liegen: 1.7 },
  /** Ist ein Mensch so nah, wird sie langsam, setzt sich und schaut ihn an, höchstens so lange. Danach läuft sie eine Weile weiter, sonst käme sie nie vom Fleck. */
  neugier: { weit: 3.6, setztSich: 2.4, schleicht: 1.7, dauer: 3.2, satt: 5 },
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
  /** So nah (m) an einem Loch im Boden losgelassen, legt sich etwas Schweres genau darauf. */
  aufsLoch: 1.8,
} as const;

/** Das Spielzeugauto zum Mitfahren. */
export const FLITZER = {
  /** Meter je Sekunde: Zu Fuß sind es 4.8, die Hand schafft 9.4. Dafür hört man es weithin, und unter Schuhen und in Mauselöchern hat es nichts verloren. */
  tempo: 7.6,
  /** So schnell wird es schneller, bremst beim Gegenlenken und rollt aus, wenn niemand lenkt (m/s²). */
  gas: 9, bremse: 14, rollt: 6,
  /** Bogenmaß je Sekunde, um die sich die Schnauze zum Stick hindreht. In einer engen Kurve bleibt vom Tempo nur der Anteil `eng`. */
  dreh: 3.8, eng: 0.35,
  /** Es stößt mit einem Kreis an, weil es sich auf der Stelle drehen können muss, auch in einer Ecke. */
  radius: 0.55, hoehe: 0.5,
  /** So nah muss man stehen, um einzusteigen, und so viel höher oder tiefer darf man dabei sein. */
  reichweite: 1.35, hoch: 0.8,
  /** Verliert der Fahrer so viele m/s auf einmal, hat es gerummst; darunter schrammt er nur entlang. */
  rumms: 3,
  /** So kräftig drückt der Motor gegen das, was im Weg steht (m/s). */
  schiebt: 2,
  /** Ohne Fahrer: So schnell klingt das Tempo am Boden ab (je Sekunde), und so viel davon wirft eine Wand zurück. Langsamer als `ruht` steht es. */
  reibung: 1.7, abprall: 0.4, ruht: 0.25,
  /** Schneller als das wirft es um, wem es ohne Fahrer dabei zu nahe kommt (m). */
  reisst: 3, trifft: 1.2,
  /** Beim Aufprall wirft es seinen Fahrer in Flugrichtung hinaus (m/s). */
  auswurf: { vor: 4.5, hoch: 5.5 },
  /** Von der Faust bekommt es einen Stoß, dicht daran und am Rand der Welle. */
  stoss: { nah: 9, fern: 4, hoch: 4 },
  /** Hier steht es am Anfang, je Runde woanders: So weit rundherum ist frei, und so weit sind Löcher und alles mit einem eigenen Knopf weg. */
  start: { frei: 0.9, loch: 1.9, knopf: 2.6, karton: 3 },
  /**
   * Im Garten rollt es schwerer als auf Dielen (autostrecke.ts): So viel bleibt vom Tempo auf dem Rasen, mitten durch einen Busch, auf den Ästen und in der Pfütze. Im hohen Gras und im Bach gilt
   * dasselbe wie zu Fuß (GARTENWERTE), wenn das weniger ist. Auf Brettern rollt es wie im Haus.
   */
  rasen: 0.66, busch: 0.55, holpern: 0.42, matsch: 0.25,
  /** Über die Kante der Schanze: dieser Anteil vom Tempo geht nach oben. Mit Anlauf reicht es über die ganze Pfütze, getrödelt nicht. */
  schanze: 0.36,
  /** So viele Sekunden braucht die Schranke am Ende, bis sie oben ist. */
  schranke: 2,
  /** Draußen gegen etwas gefahren, schlingert es: so viele Sekunden, so kräftig schwenkt die Schnauze (Bogenmaß je Sekunde), und so viel bleibt dabei vom Tempo. */
  schlingern: { dauer: 0.7, weit: 7, tempo: 0.55 },
  /** Steht es im Garten so lange herum (Sekunden), kommt es an seinen Platz im Haus zurück, und nach einer Flucht auch; dort ist dann so viel frei, und so weit sind alle weg. */
  heim: { leer: 30, flucht: 20, frei: 0.6, leute: 2 },
} as const;

/** Jeder Tritt am Boden bleibt eine Weile stehen, in der Farbe dessen, der lief. */
export const SPUR = {
  /** Reicht für fünf, die gut die Hälfte der Zeit rennen; danach überschreibt der neue den ältesten. */
  plaetze: 600,
  /** Meter zwischen zwei Tritten. */
  schritt: 1,
  /** So weit neben der Mitte sitzt ein Fuß. */
  breite: 0.16,
  /** Sekunden, bis ein Abdruck weg ist, und wie lange einer im Schnee oder aus Farbe bleibt. */
  dauer: 40,
  satt: 80,
  /** So viele Tritte lang ist nach einer Lache jeder satt. */
  tritte: 16,
  /** So viele sind aus der Pfütze im Bad zu sehen, und so schnell trocknen sie. */
  nass: 5,
  trocknet: 14,
} as const;

/**
 * Horchen: Das Alien klopft auf den Boden, und eine Schallwelle läuft durchs ganze Haus, auch durch Mauern. Sie verrät, wer sich in dem
 * Augenblick bewegt, in dem sie bei ihm ankommt. Wer stillhält, schleicht oder in einem Versteck steckt, bleibt verborgen. Unter dem Boden
 * hilft nichts davon: Dort spürt es jeden Schritt und jeden Atemzug. In den Rohren hilft nur stillzustehen: Blech dröhnt, auch unter leisen Füßen.
 */
export const HORCHEN = {
  /** Alle 8 s war zu oft: Man stand mehr still, als man lief. */
  pause: 14,
  /** Zwei Aliens klopfen jedes für sich. Damit man nicht doppelt so oft stillsteht, wartet jedes so viel länger. */
  zuZweit: 1.7,
  /**
   * Vom Klopfen, bis die Welle losläuft. Beim Klopfen läuft eine kleine Welle voraus, die niemanden findet: Wer sie sieht, hat noch Zeit,
   * stehen zu bleiben. Für jeden kommt die große genau so viel später an als die kleine.
   */
  anlauf: 0.52,
  /** Meter je Sekunde. Bis in die letzte Ecke braucht sie knapp vier Sekunden. */
  tempo: 24,
  /** Weiter läuft sie nicht: Das ist der Weg aus der hintersten Ecke vom Flur bis in die vom Wildgarten. */
  weite: 122,
  /** So lange, nachdem man sie über sich laufen sah, zählt Stillhalten noch. Darin stecken Leitung und Daumen. */
  nachsicht: 0.2,
} as const;

// ---------------------------------------------------------------- Krachmacher

export const KRACH = {
  /** So lange findet einen danach die Schallwelle, auch wenn man stehen bleibt. */
  laut: 1.5,
  /** Langsamer bewegt sich niemand: Wer auf der Folie steht, lässt sie nicht platzen. */
  ruht: 0.4,
  /** So weit (Bogenmaß) verwackelt die Richtung, bevor sie auf eine von acht gerundet wird. */
  wackelt: 0.3,
  /** Solange der Fernseher oder der Motor läuft, hört das Alien so oft (s), aus welcher Richtung, und sonst nichts. Näher als `daneben` weiß es ohnehin Bescheid. */
  droehnt: { alle: 2.5, daneben: 6 },
} as const;
/** Diese Pannen übertönen jeden Krachmacher. */
export const DROEHNT: ReadonlySet<SpielArt> = new Set(['fernseher', 'motor']);
/**
 * `wann`: Bei `schnell` kommt man schleichend darüber, bei `immer` nur mit einem Sprung oder außen herum. `hoch`: So hoch muss der Fuß dabei
 * sein. `pause`: So lange danach ist es still.
 */
export const KRACHARTEN: Record<KrachArt, { wann: 'immer' | 'schnell'; hoch: number; pause: number }> = {
  ente: { wann: 'immer', hoch: 0.3, pause: 2.5 }, folie: { wann: 'immer', hoch: 0.15, pause: 0.9 }, glocke: { wann: 'immer', hoch: 0.35, pause: 2.5 },
  dosen: { wann: 'immer', hoch: 0.9, pause: 4 }, klavier: { wann: 'immer', hoch: 0.15, pause: 0.6 }, murmeln: { wann: 'immer', hoch: 0.2, pause: 3 },
  diele: { wann: 'schnell', hoch: 0.15, pause: 1.5 }, kruemel: { wann: 'schnell', hoch: 0.15, pause: 1 },
};

// ---------------------------------------------------------------- Alien

export const ALIEN = {
  /** Halbmesser des Lichtkreises um die Hand. Nur darin, und nur im selben Zimmer oder durch eine Tür, sieht es Menschen, Spuren und wie weit ein Ausgang ist. */
  licht: 9.5,
  /** Knapp doppelt so schnell wie ein Mensch. Schneller war sie in einem Zimmer überall zugleich. */
  handTempo: 9.4,
  /** Meter je Sekunde im Quadrat. Aus dem Stand braucht die Hand damit 0,2 s bis zum Höchsttempo. */
  handKraft: 50,
  /** Auf einen Griff hin schießt sie so viel schneller los: Wer getippt hat, will nicht zusehen, wie sie hinterherkommt. */
  sprint: 2.2,
  /**
   * Durch Wände geht es wie ein Geist, und so viel langsamer ist die Hand, solange sie darin steckt. Hinter einer Mauer hat man damit einen Augenblick, in dem man
   * sie kommen sieht, und durch die Tür ist es schneller da. Im Kleiderschrank wühlt sie sich genauso langsam durch die Mäntel.
   */
  geistern: 0.42,
  /**
   * Halbmesser des Fangkreises um die Hand, gemessen bis zur Mitte eines Menschen: Wer beim Zupacken darin zu sehen ist, wird gepackt. Genau so groß
   * wird er gezeichnet. Aus der Mitte kommt in der Zeit des Anlaufs niemand mehr heraus, vom Rand schon.
   */
  griffWeite: 1.9,
  /** So nah am Gemeinten legt sie den Kreis hin. Kleiner als der Kreis, aber nicht viel: Wer von ihr wegläuft, ist dann schon fast am Rand. */
  angekommen: 1.2,
  /** Kommt sie so lange nicht hin, verfällt der Griff. */
  griffFrist: 2.5,
  /** So hoch schwebt die Hand über der obersten Fläche. */
  schweben: 1.6,
  /** So weit um sich sieht sie nach, ob jemand oben auf dem Tisch steht oder darunter. */
  umschau: 4,
  /** Tiefer kommt sie keiner Fläche: Sonst zöge sie, wen sie trägt, durch die Wand. */
  luft: 0.7,
  /** So viele Sekunden vor einer höheren Kante beginnt sie zu steigen. */
  voraus: 0.5,
  /**
   * So lange liegt der Kreis fest auf dem Boden, für alle zu sehen, bis die Hand unten ist. Kurz genug, dass es sich nach Zupacken anfühlt, und lang
   * genug für einen Satz zur Seite.
   */
  anlauf: 0.2,
  /** Wer klettert, hält sich fest: So lange braucht sie, um ihn abzupflücken, und so lange hat er Zeit, loszulassen. */
  anlaufKlettern: 0.95,
  /** So viel höher oder tiefer darf er am Ende des Anlaufs sein. Ein Sprung reicht nicht, um ihr zu entgehen, ein Sturz von der Hecke schon. */
  griffHoehe: 1.3,
  /** Zusammen mit dem Anlauf so lang wie zwei Sätze eines Menschen: Wer danebengreift, soll ihn neu suchen müssen und nicht nur noch einmal drücken. */
  fehlgriffPause: 1.1,
  /** Greift sie an der Hecke daneben, hängt sie so lange in den Ranken. Fast so lange, wie man braucht, um doch noch hinüberzukommen. */
  rankenPause: 3.6,
  /** Nachdem ihr jemand entwischt ist. */
  entwischtPause: 1.2,
  /** Kam sie jemandem auf der Flucht so nah, war es knapp (wertung.ts). */
  knapp: 3,
  /** So nah an der Ablage lässt sie los. */
  ablegen: 0.5,
  ablageFrist: 5,
} as const;

/**
 * Der Faustschlag: Er wirft um, wer in der Nähe ist, auch im Versteck, und zertrümmert, was direkt darunter ist. Danach kann die Hand fast
 * sofort wieder greifen, aber lange nicht wieder schlagen.
 */
/** Halbe Deckung hinter hohen Möbeln und im Kleiderschrank (deckung.ts). */
export const DECKUNG = {
  /** So nah an der Hand sieht sie einen auch dort. Größer als der Fangkreis: Wen sie packen könnte, den sieht sie auch, und niemand steht unangreifbar im Spalt. */
  nah: 2.4,
  /** Höchstens so weit hinter dem Möbel steht man in seiner Deckung. Die Gänge dahinter sind 1,2 bis 1,5 m breit. */
  dicht: 1.6,
} as const;

export const SCHLAG = {
  /** So lange holt sie sichtbar aus: Wer aufpasst, ist dann schon im Mauseloch oder weg. */
  anlauf: 0.45,
  umkreis: 5.5,
  /** Schwung vom Einschlag weg: dicht daran und am Rand der Welle. */
  wurf: { nah: 7, fern: 4.5, hoch: 4.6 },
  /** So lange liegt man; das meiste davon ist Flug und Rutschen. */
  liegen: 1.25,
  /** So weit neben der Faust geht ein Ding noch kaputt. */
  bruch: 1.1,
  /**
   * Auf ein Loch im Boden: So nah (m) muss die Faust ihm kommen, damit der Schlag bis in den Tunnel geht. Wer dort höchstens `darunter` von der Mitte weg ist, fliegt
   * heraus, mit `weit` m/s zur Seite und `hoch` nach oben, und liegt so lange, dass die Hand ihn holen kann, wenn sie gleich zugreift. Wer nur in der Nähe ist
   * (`nah`), prallt gegen die Erdwand und sieht `sterne` Sekunden lang Sterne.
   */
  loch: { trifft: 1.6, darunter: 1.4, hinaus: { weit: 4, hoch: 7.5 }, liegen: 2.6, nah: 5, stoss: { nah: 11, fern: 8 }, sterne: 1.5 },
  griffPause: 0.4,
  pause: 9,
  /** So lange liegt die Faust noch da. */
  geste: 0.35,
} as const;

/** Einen Menschen aus der Hand schleudern: Damit hält das Alien am Ausgang mehrere zugleich auf. */
export const WURF = {
  /** Meter je Sekunde nach vorn, wenn es auf niemanden zielt, und nach oben. */
  tempo: 11, hoch: 5.5,
  /** So viel höher als die Hand in den Regeln beginnt der Flug: Im Bild trägt sie ihn dort oben. */
  ab: 1.6,
  /** Auf wen es höchstens so weit weg noch zielt, und wie viele Meter je Sekunde es dafür schnell sein darf. */
  weite: 9, schnellstens: 14, langsamstens: 5,
  /**
   * In den Schuhkarton: So nah (m) muss er an der Pappe sein, und so weit darf die Richtung an ihm vorbeigehen. Der Flug beginnt dann steiler, höchstens mit
   * `steil`, damit er um `ueber` Meter über den Rand kommt.
   */
  karton: { weite: 8, daneben: 1.2, steil: 14, ueber: 0.6 },
  /** Ab so vielen Metern je Sekunde zählt, wohin die Hand gerade gleitet, als Richtung für den Wurf aus dem Stand. */
  gelaufen: 1.5,
  /** So lange liegt er, vom Abwurf an, wenn er nichts tut. */
  liegen: 7,
  /**
   * Mit schnellem Drücken steht er früher auf, aber nie früher als `schnellstens` nach dem Abwurf. Jeder Druck spart `je` Sekunden, zwei in weniger
   * als `abstand` Sekunden zählen als einer. Für das Beste reichen damit 15 Drücke, knapp vier je Sekunde: Das schafft jeder Daumen.
   */
  aufrappeln: { schnellstens: 4, je: 0.2, abstand: 0.07 },
  /** So nah (m) muss er jemandem im Flug kommen, um ihn mitzureißen. Der liegt dann wie am Rand des Faustschlags. */
  trifft: 1.1, wucht: 0.3,
  /** Frühestens so lange nach dem Zupacken: Sonst wirft ein Doppeltipp ihn gleich wieder weg. */
  fruehestens: 0.4,
  /** So lange greift die Hand danach nicht, und so lange schwingt sie dabei aus. */
  pause: 0.5, geste: 0.45,
  /** Packt es ihn so bald wieder, zählt sein Zappeln weiter. Sonst käme nie frei, wen es immer wieder wirft. */
  merkt: 8,
  /** Gegen eine Wand (wandkleben.ts): So viele Sekunden klebt er daran, so lange kippt er herunter, und so lange liegt er dann noch, wovon sich `spart` durch Drücken sparen lassen. */
  klebt: 3, loest: 1.2, danach: 1.6, spart: 1,
  /** So schnell (m/s) muss er sie treffen, zwischen diesen Höhen hängen seine Füße, und so weit davor kommt er unten auf. */
  klebtAb: 6, haengt: { von: 0.7, bis: 1.9 }, faellt: 0.95,
  /** Höchstens so viele Dellen bleiben bis zum Ende der Runde. Näher als `eigen` Meter bei einer alten ersetzt eine neue sie. */
  dellen: 6, eigen: 1.6,
} as const;

/**
 * Aus der Hand kommt, wer im Takt zappelt. Der erste beginnt mit dem Zupacken; am Ende eines jeden ist ein kurzer Augenblick, in dem ein Druck sitzt. Jeder
 * Takt ist anders lang (zappeltakt in tun.ts), damit niemand blind mitzählen kann. Wer nie danebenliegt, ist im Mittel nach 4,3 s frei, neun von zehn Malen
 * nach 3,7 bis 5 s: So lange hat das Alien Zeit. Aus fast jeder Ecke des Hauses schafft es die Hand damit bis zum Schuhkarton, wenn sie nicht trödelt, aus
 * dem Garten nicht mehr.
 */
export const TRAGEN = {
  /**
   * Sekunden von einem Mal zum nächsten, je Takt neu gewürfelt. Es soll sich nach Strampeln anfühlen: lieber oft und jedes Mal ein kleines Stück als selten ein
   * großes. `anteil`: So oft folgt auf einen gewöhnlichen ein schneller, nie zwei nacheinander; damit ist es ungefähr jeder fünfte. Zwei Takte hintereinander sind
   * mindestens um `abstand` verschieden lang. Zusammen dauert es im Mittel so lange wie mit lauter Takten von 0,75 s; wer hier etwas ändert, misst das nach
   * (jagd-zappeln.test.ts).
   */
  takt: { sonst: { von: 0.55, bis: 1.1 }, schnell: { von: 0.4, bis: 0.48, anteil: 0.3 }, abstand: 0.1 },
  /** So viel vom Takt, an seinem Ende, sitzt ein Druck. Beim schnellsten bleiben 0,16 s: Kürzer träfe es auf einem Handy niemand mehr mit Absicht. */
  fenster: 0.4,
  /** So oft muss er sitzen. */
  treffer: 6,
  /** So viel vom Takt, an seinem Anfang, zählt ein Druck gar nicht: Er war für den letzten gemeint und verdürbe sonst den nächsten. */
  zuSpaet: 1 / 3,
  /** So lange hält sie höchstens; dann ermüdet sie von allein. */
  hoechstens: 12,
} as const;

// ---------------------------------------------------------------- Pannen und Reparieren

export const WEG = {
  /** Beim Anpfiff repariert es schon etwas, mindestens so lange: der Vorsprung, um aus dem Schuhkarton und ins erste Versteck zu kommen. */
  vorsprung: 8,
  /** Und höchstens so lange. Wer das Minispiel zum ersten Mal sieht, soll nicht in ein Haus zurückkommen, in dem schon alles aufgeschlossen ist. */
  vorsprungHoechstens: 12,
  /** So nah muss die Hand an dem sein, was kaputt ist. Hinlaufen muss es selbst. */
  reichweite: 3.2,
  /**
   * Hinhocken und sich wieder umdrehen. So lange braucht auch das Bild des Alien (client `jagd/anflug.ts`, FLUG): Erst fliegt seine Kamera zu dem, was
   * kaputt ist, dann geht dort die Karte auf, und zurück erst die Karte zu und dann der Flug. Hin kürzer, und das Spiel liefe schon, ehe man es sieht.
   * Zurück geht es so schnell, wie man dem Bild noch folgen kann: Wer fertig ist, will weiterspielen.
   */
  dauer: { geht: 1.5, kommt: 1.25 },
  /** Aufhören kann es erst nach so vielen Sekunden, und beim Vorsprung gar nicht. */
  aufhoeren: 1.5,
  /** Weg ist es aber immer ein paar Sekunden, auch wenn es sofort fertig ist: So lange haben die Menschen freie Bahn. */
  mindestens: 2.5,
  /** Länger dauert keine Aufgabe: Danach gilt sie als geschafft, auch wenn sie es nicht ist. Wer das Alien spielt, soll jagen und nicht in einem Minispiel festsitzen. */
  hoechstens: 12,
  /** Unter so vielen Sekunden fertig: Beim Zurückkommen kann es sofort horchen. */
  schnell: 8,
  /** So lange nimmt das Spiel nach einem Fehler nichts an. */
  sperre: 0.8,
  /** So viel Leitung rechnen Kessel, Fliege und Suppe zugunsten des Spielers. Spiele, deren Züge ein `um` haben, nehmen KNACKEN.leitung. */
  leitung: 0.2,
  /** Schneller ist keines fertig, auch nicht mit einem veränderten Gerät. */
  schnellstens: 2,
  /** Nur der Fernseher: Ein Druck genügt, und so lange danach dreht es sich schon um. Man soll noch sehen, wie das Bild ausgeht. */
  knopf: 0.5,
} as const;

/**
 * Pannen: Hin und wieder geht im Haus etwas kaputt und stört das Alien, die Menschen nie. Es darf damit weiterspielen, aber von allein wird
 * nichts wieder heil. Selten, und nie zwei auf einmal: Wer das Alien spielt, will jagen und nicht von einem Minispiel ins nächste laufen.
 */
export const PANNE = {
  /** Sekunden bis zur ersten, nachdem es zum ersten Mal da ist, und von einer zur nächsten. */
  erste: { von: 30, bis: 40 },
  /** Gezählt ab dem Zurückkommen, auch nach einem Streich: Der zählt also statt einer von allein. */
  naechste: { von: 65, bis: 85 },
  /** So lange hat es nach jeder Rückkehr sicher Ruhe, auch vor den Streichen der Menschen. */
  ruhe: 25,
  /** In so vielen letzten Sekunden der Runde geht nichts mehr kaputt. */
  keineVorEnde: 30,
  /** Ein Spiel kommt erst wieder, wenn so viele andere dran waren. */
  andereDazwischen: 5,
  /** dunkel: Nur noch so viel vom Lichtkreis bleibt. Suppe: Im Rauch sieht es auch weniger weit. */
  dunkel: 0.5,
  rauch: 0.75,
  /** zaeh: Jede Pause der Hand dauert so viel länger. */
  zaeh: 1.6,
  /** langsam: Nur noch so schnell ist die Hand. */
  langsam: 0.68,
  // spurlos, taub und faustlos brauchen keine Zahl: Dann geht es gar nicht.
} as const;
/** Was die Menschen selbst anstellen (streich.ts): am Riesenlaser abdrücken, das Aufziehauto loslassen, den Fernseher anmachen, den Motor vom Raumschiff anwerfen, Dominosteine umstoßen. */
export const STREICH = {
  /** So nah muss man an der Stelle stehen. */
  reichweite: 1.1,
  /** So oft gehen der Fernseher und der Motor je Runde an. Auto und Laser gehen nur einmal; dazwischen liegt jedes Mal PANNE.ruhe. */
  fernseher: 3,
  motor: 2,
  /** So oft lässt sich der Hahn der Badewanne aufdrehen, und so oft das Ventil am Kessel. */
  wanne: 2,
  heizung: 2,
  /** Und so oft eine Inkursion über dem kleinen Planeten. */
  planet: 2,
  /** Die Dominosteine gehen, sooft sie stehen: So lange liegen sie nach dem Krach, und so lange brauchen sie, bis alle wieder aufrecht sind. */
  domino: { liegt: 22, stehtAuf: 2.2 },
  /**
   * Es knarzt, schabt oder ratscht: So lange ist man ab dem Ansetzen für die Schallwelle zu hören. Horcht das Alien in dem Moment, soll die Welle
   * einen noch finden, auch zwei Zimmer weiter.
   */
  laut: 3,
  /** In so kurzer Zeit steht, wer drückt, an der Maschine, egal wo in Reichweite er war. */
  hin: 0.25,
  /**
   * Je Stelle, in Sekunden ab dem Druck: Bis `los` ist gebunden, wer es tut; so lange kann ihn das Alien noch davon abhalten. Dann läuft es von allein, bei `trifft` ist
   * es kaputt, und bis `ende` schaut seine Kamera zu. Nach denselben Zahlen bewegt der Client alles (jagd/modelle/sabotage).
   * Bei den Dominosteinen gehört ihm das Bild gleich wieder: Bis der große kracht, bleiben ihm sieben Sekunden, um woanders zu sein.
   */
  ablauf: [
    { los: 1.3, trifft: 3.1, ende: 4.3 },
    { los: 0.9, trifft: 8, ende: 1.5 },
    { los: 1.0, trifft: 2.7, ende: 4.1 },
    { los: 0.7, trifft: 1.0, ende: 2.6 },
    // Zweimal am Seil gezogen, beim dritten Mal springt er an.
    { los: 1.5, trifft: 1.9, ende: 4.4 },
    // Zweimal herumgedreht, dann schießt das Wasser heraus.
    { los: 1.2, trifft: 1.6, ende: 4.2 },
    // Am Ventil vom Kessel: Der Zeiger wandert ins Rote, es gluckert, dann fliegt das Überdruckventil auf, und es klopft in jedem Rohr.
    { los: 1.2, trifft: 2.6, ende: 4.4 },
    // Der Hebel am Planetentisch: Der Riss geht auf, Raketen fliegen hin und her, bei `trifft` stoßen die beiden zusammen.
    { los: 1.4, trifft: 9.2, ende: 14.8 },
  ] as readonly { los: number; trifft: number; ende: number }[],
} as const;
/** Schwimmen im großen Aquarium (tauchen.ts) und was darin lebt (beckenleben.ts). Alle Tempi in m/s. */
export const TAUCHEN = {
  /** Mitte der Figur über ihren Füßen: Von hier misst, was sie greift und was sie berührt. */
  mitte: 0.55,
  /** Waagerecht, hinauf mit gehaltenem Knopf, von selbst hinab, und zu Fuß auf Kies, Sims und Höhlenboden. */
  tempo: 3, steigt: 2.7, sinkt: 0.8, geht: 2,
  /** So träge ist das Wasser: So viel vom Unterschied zum gewollten Tempo bleibt nach einer Sekunde. */
  traege: 0.02,
  /** So lange (s) bildet sich die Luftblase um den Kopf. */
  blase: 0.35,
  /** Wer den Knopf kürzer als so lange (s) drückt, hat getippt: Am Fisch lässt er los. */
  tippt: 0.22,
  /** `reichweite`: von Mitte zu Mitte. `gleitet`: dieser Teil vom Tempo ohne Stick. `zurueck`: so schnell schwimmt er danach zu seiner Runde, in den Grenzen von `dauer`. */
  fisch: { reichweite: 1.7, tempo: 6.6, steigt: 4.2, sinkt: 1.6, gleitet: 0.35, traege: 0.05, zurueck: 2.6, dauer: { von: 1.2, bis: 6 } },
  /** Berührt, wer mit der Mitte näher ist. Danach zuckt er `zuckt` Sekunden und ist `ruhe` Sekunden sicher vor der nächsten. */
  qualle: { radius: 0.75, zuckt: 1, ruhe: 0.8, /** So schnell stößt sie ihn weg. */ stoss: 2.5 },
  /** Die Faust an der Scheibe (bis `scheibe` davor) oder im Wasser: Wer näher als `umkreis` ist, treibt mit `nah` bis `fern` m/s davon und kann so lange nichts tun. */
  welle: { umkreis: 9, nah: 7, fern: 2.5, hilflos: 0.9, scheibe: 1.6 },
  /** So viel von ihrem Tempo bleibt der Hand des Alien im Wasser, waagerecht wie senkrecht. */
  hand: 0.5,
  /** Langsamer als so (m/s) hört die Schallwelle einen Schwimmer nicht. Treiben und Sinken ist lautlos. */
  leise: 2.2,
} as const;
/** Schwimmen in der Badewanne (schwimmen.ts). Der Takt ist der vom Klettern. */
export const SCHWIMMEN = {
  /** Meter je Sekunde, wenn man nur paddelt. */
  tempo: 1.5,
  /** So viele Meter bringt ein Zug im Takt und einer daneben, und so schnell gleitet man ihn ab. */
  zug: { gut: 0.85, sonst: 0.12, tempo: 3 },
  /** So weit über den Füßen fassen die Hände: auf ein Boot, nicht bis an den Rand. */
  arme: 1.1,
  /** So schnell kommt man nach dem Eintauchen hoch, in m/s. */
  auftrieb: 2,
  /** Wer so tief fällt, bis unter die Wasseroberfläche gemessen, dessen Bauchklatscher hört man im ganzen Haus. Vom Rand aus ist es weniger. */
  lautAb: 2.8,
  /** So lange ist danach Ruhe, ehe das Alien denselben noch einmal hört. */
  pause: 0.8,
} as const;
/** Die Badewanne läuft über (bad.ts, wanne.ts). */
export const UEBERLAUF = {
  /** Sekunden, bis alles unter Wasser steht, und bis danach alles wieder trocken ist. */
  dauer: 22,
  trocknet: 30,
  /** Ab diesem Anteil steht das Wasser am Rand und läuft auf den Boden. */
  rand: 0.2,
} as const;

/** Das Dach der Garage (dach.ts). */
export const DACH = {
  /** So lange brauchen die Klappen von zu bis offen, und so lange danach rührt sich der Knopf noch nicht: Sonst zappelten sie bei jedem Tippen hin und her. */
  dauer: 5, sperre: 1,
  /** So nah muss ein Mensch an der Mitte vom Pult stehen, und so nah daran muss die Hand zufassen. */
  reichweite: 1.5, hand: 1.6,
  /** Danach hat sie nur kurz Pause: Danebengegriffen hat sie ja nicht. */
  griffPause: 0.5,
} as const;
/** Wie jede Panne stört. Sechs Arten für vierzehn Spiele: Sonst müsste man für jede eine neue Regel lernen. */
export const STOERT: Record<Pannenart, Stoerung> = {
  // Das Licht ist aus.
  kabel: 'dunkel', lampe: 'dunkel', schalter: 'dunkel',
  // Rauch über dem Boden, und Wasser, das alles wegspült.
  suppe: 'spurlos', rohr: 'spurlos',
  // Es pfeift und klirrt, Fernseher und Motor übertönen alles, und ist überheizt, klopft es in jedem Rohr im Haus.
  kessel: 'taub', teller: 'taub', fernseher: 'taub', motor: 'taub', heizung: 'taub',
  // Die Fliege kitzelt, der Müll klebt an den Fingern.
  fliege: 'zaeh', muell: 'zaeh',
  // Kalte Füße, und eine Katze am Bein.
  socken: 'langsam', katze: 'langsam',
  // Mit nassen Fingern rutscht man überall ab.
  wanne: 'langsam',
  // Die Zeit hakt. Eine eigene siebte Störung gibt es bewusst nicht.
  planet: 'langsam',
  // Noch ein Schlag, und das ganze Regal kommt herunter.
  buecher: 'faustlos',
};
/** Der Lichtkreis bei diesen Pannen. */
export const lichtWeite = (pannen: readonly { spiel: Pannenart }[]): number =>
  pannen.reduce<number>((w, { spiel }) => w * (STOERT[spiel] === 'dunkel' ? PANNE.dunkel : spiel === 'suppe' ? PANNE.rauch : 1), ALIEN.licht);

/** Womit das Alien Ausgänge wieder zumacht (waffen.ts). */
export const WAFFE = {
  /** So weit neben ihrer Mitte darf der Griff liegen. Sie ist gut anderthalb Meter lang. */
  umkreis: 1.2,
  /** So viel langsamer ist die Hand damit. Sie soll ankommen, solange noch jemand im Haus ist, aber man soll sie kommen sehen.
   *  Dieser Wert, `wieder` und `morsch` halten die Waffen im Zaum: Mit 0,8, 6 s und einem Riegel gewann das Alien fast jede zweite Runde und die Menschen nur jede dritte. */
  tempo: 0.7,
  /** Nach dem Ablegen greift sie so lange nicht: weniger als nach einem Ding, denn darunter versteckt sich niemand. */
  ablegen: 0.5,
  /** So nah muss die Hand dem Ausgang sein oder der Stelle davor (STATIONEN). */
  reichweite: 3.4,
  /** Wer nach so vielen Sekunden noch zielt, hat getroffen: Länger soll keine Aufgabe das Alien aufhalten, diese nicht und keine andere. */
  hoechstens: WEG.hoechstens,
  /** Schneller als so ist keiner zu, wie gut auch immer man schießt. */
  mindestens: 2.5,
  /** So lange sieht es noch zu, wie der Ausgang zuschnappt. */
  danach: 0.8,
  /** Frühestens so lange nach dem Zumachen kommt die nächste Waffe für denselben Ausgang. */
  wieder: 20,
  /** Beim zweiten Mal ist das Holz schon morsch: So viele Schlösser weniger hat er danach, mindestens bleibt eines. */
  morsch: 2,
} as const;
export const WAFFENSPIELE: readonly WaffenArt[] = ['magnet', 'frost', 'nagler', 'schweiss', 'schaum', 'netz', 'pfropfen', 'schwerkraft', 'harpune', 'kaugummi', 'harz', 'dornen', 'biber', 'algen', 'faden'];
export const istWaffenspiel = (spiel: SpielArt): spiel is WaffenArt => (WAFFENSPIELE as readonly SpielArt[]).includes(spiel);
/** Die Spiele dazu (spiele/waffen/). Alle Längen sind Anteile des Felds, auf das man zielt, alle Zeiten Sekunden. `trifft`: So weit daneben zählt noch. */
const WAFFENSPIEL = {
  /** Die Platte schwingt um die Stelle, auf die man zielt, `versatz` daneben. */
  magnet: { abstand: 0.3, platten: 3, ausschlag: 0.26, takt: { von: 1.7, bis: 2.1 }, versatz: { von: 0.14, bis: 0.24 }, trifft: 0.1 },
  /** `strahl`: Halbmesser, so groß, dass eine Bahn zwei Reihen auch dann nimmt, wenn der Daumen um 20 Bildpunkte schwankt. `tempo`: So schnell läuft er dem Finger höchstens nach. Nach `absetzen` ohne Strahl fängt er neu an, und nach `taut` ist ein Feld wieder frei. */
  frost: { abstand: 0, spalten: 5, zeilen: 4, strahl: 0.2, tempo: 0.8, absetzen: 0.25, taut: 7 },
  /** `ecke`: So weit liegt jede von der Mitte. `wackelt`: Bogenmaß, solange kein Nagel steckt. */
  nagler: { abstand: 0.25, ecke: 0.29, wackelt: 0.42, takt: 2.4, trifft: 0.115 },
  /** Der Brenner fährt von selbst (`tempo` in Nähten je Sekunde), man führt ihn nur auf und ab. Weiter als `daneben` spritzt es. */
  schweiss: { abstand: 0, tempo: 0.3, trifft: 0.11, daneben: 0.27, absetzen: 0.25, hub: [0.19, 0.08], wellen: [1.1, 2.3] },
  /** `alle`: So lange nach dem einen bricht das nächste auf. `weg`: So weit liegen zwei mindestens auseinander. */
  schaum: { abstand: 0.15, loecher: 5, grosse: 2, alle: 0.5, rand: 0.15, weg: 0.3, trifft: 0.13 },
  /** Der Faden sinkt mit dem Quadrat des Wegs und treibt im Wind. `ab`: Dort steht die Waffe. */
  netz: { abstand: 0.35, haken: { x: 0.31, y: 0.26 }, ab: { x: 0.5, y: 1.15 }, sinkt: 0.15, wind: { von: 0.05, bis: 0.13 }, trifft: 0.11 },
  /** `strom`: So weit drückt ihn das Wasser zur Seite; mit jedem, der steckt, wird es weniger. */
  pfropfen: { abstand: 0.35, anzahl: 3, strom: 0.3, weniger: 0.22, takt: 3, trifft: 0.11 },
  /** Die Brocken ziehen auf einer Bahn um das Loch. `haelt`: So lange muss einer am Strahl hängen, bis er loslässt, wo man will. */
  schwerkraft: { abstand: 0, brocken: 4, bahn: 0.37, takt: 8, greift: 0.13, loch: 0.15, haelt: 0.15 },
  /**
   * Der Deckel ist je Wurf `luft` Sekunden oben und liegt danach `liegt`. `flug`: So lange braucht der Saugnapf; klafft der Deckel bei seiner Ankunft höchstens noch um `drueckt`, haftet
   * er. `haelt`: So viel niedriger fliegt er mit jedem, der klebt. `breit` und `tief`: Dort liegen die Stellen, jede wenigstens `weg` neben den anderen.
   */
  harpune: { abstand: 0.35, naepfe: 3, flug: 0.35, luft: { von: 0.85, bis: 1.2 }, liegt: 0.45, wuerfe: 7, drueckt: 0.22, haelt: 0.22, breit: { von: 0.16, bis: 0.72 }, tief: { von: 0.3, bis: 0.75 }, weg: 0.27, trifft: 0.12 },
  /**
   * Halbmesser: Die Blase fängt mit `beginnt` an, wächst um `waechst` je Sekunde und platzt von allein bei `platzt`: Bis dahin ist auch über eine träge Leitung angekommen, wer rechtzeitig losließ. So viel mehr oder weniger als das Loch `passt` noch. `orte`: Dort
   * ist das Blech aufgerissen, ein wenig verschoben (`rueckt`), und jede der drei Größen (`gross`) kommt einmal vor.
   */
  kaugummi: {
    abstand: 0, beginnt: 0.03, waechst: 0.17, platzt: 0.3, passt: 0.03, trifft: 0.1, rueckt: 0.03,
    orte: [{ x: 0.27, y: 0.3 }, { x: 0.72, y: 0.36 }, { x: 0.46, y: 0.74 }], gross: [{ von: 0.1, bis: 0.12 }, { von: 0.135, bis: 0.155 }, { von: 0.175, bis: 0.195 }],
  },
  /** Vier Stellen am Rand des Astlochs, `rand` von der Mitte. In jedem Takt schaut das Eichhörnchen so lange heraus (`guckt`, Anteil). */
  harz: { abstand: 0.3, stellen: 4, rand: 0.27, takt: 1.7, guckt: 0.45, trifft: 0.12 },
  /** Eine Ranke reicht `weit` und wenigstens `nah`; hat ihre Spitze `drueben` erreicht, ist die Schneise zu. `glut`: Auf ihr verbrennt jeder Samen, `tief`: so weit liegt sie über oder unter der Mitte. */
  dornen: { abstand: 0.3, anfang: 0.06, drueben: 0.92, weit: 0.27, nah: 0.08, glut: { orte: [0.3, 0.55, 0.79], r: 0.16, tief: { von: 0.18, bis: 0.24 } } },
  /** Reihe für Reihe von unten (`hoch`) treibt die Lücke `ausschlag` weit um die Mitte. Der Stamm fliegt `flug` Sekunden: Man zielt dorthin, wo sie dann ist. */
  biber: { abstand: 0.4, hoch: [0.78, 0.56, 0.34], ausschlag: 0.3, takt: { von: 2.6, bis: 3.4 }, flug: 0.45, trifft: 0.11 },
  /**
   * `schlitze`: dort sitzen sie nebeneinander. Darunter steigt je eine Blase von `unten` nach `oben` und `eiert` dabei; nur solange sie dazwischen ist (`gilt`, Anteil des Wegs), nimmt sie eine Spore mit. Die
   * ist `flug` Sekunden unterwegs und wird dabei bis zu `drift` zur Seite getrieben, in `stromtakt` Sekunden einmal hin und her. `steigt`: So lange braucht sie mit der Blase höchstens hinauf.
   */
  algen: { abstand: 0.45, schlitze: [0.22, 0.5, 0.78], unten: 0.95, oben: 0.17, eiert: 0.035, takt: { von: 2.3, bis: 2.9 }, gilt: { von: 0.1, bis: 0.86 }, flug: 0.4, drift: 0.13, stromtakt: 4.6, steigt: 0.7, trifft: 0.105 },
  /** `oesen`: so viele sitzen gleichmäßig am Rand, `radius` von der Mitte, und laufen in `takt` Sekunden einmal herum. Die Nadel fliegt `flug` Sekunden: Man zielt dorthin, wo die Öse dann ist. */
  faden: { abstand: 0.4, oesen: 5, radius: 0.33, takt: { von: 7, bis: 9 }, flug: 0.35, trifft: 0.11 },
} as const;

export const SPIELE: readonly Pannenart[] = ['kessel', 'fliege', 'suppe', 'kabel', 'socken', 'rohr', 'muell', 'katze', 'teller', 'buecher', 'lampe', 'schalter', 'fernseher', 'motor', 'wanne', 'heizung', 'planet'];
/** Schalter, Fernseher, Motor, Wanne, Heizung und die Inkursion am Planeten macht nur ein Mensch an oder aus; alles andere geht auch von allein kaputt. */
export const VON_ALLEIN: readonly Pannenart[] = SPIELE.filter((s) => s !== 'schalter' && s !== 'fernseher' && s !== 'motor' && s !== 'wanne' && s !== 'heizung' && s !== 'planet');
/**
 * `abstand`: So viele Sekunden liegen mindestens zwischen zwei guten Zügen, damit ein verändertes Gerät nicht in einem Takt
 * fertig ist. Er liegt weit unter dem, was ein Finger schafft, sonst träfe es auch Züge, die eine stockende Leitung bündelt.
 * Kessel und Suppe brauchen keinen: Einfüllen dauert, und zu schnelles Rühren spritzt. Teller und Bücher dauern so lange, wie sie dauern.
 */
export const SPIEL = {
  ...WAFFENSPIEL,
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
  /** `drehungen`: so viele Vierteldrehungen fehlen am Anfang zusammen. */
  rohr: { abstand: 0, drehungen: { von: 8, bis: 10 } },
  muell: { abstand: 0, stuecke: 8, /** Nach so vielen tauschen die Tonnen, und so lange dauert das. */ tauschNach: 4, tausch: 0.5, /** Mehr vom selben kommt nie hintereinander. */ gleich: 3 },
  katze: {
    abstand: 0.15, treffer: 3,
    /** So weit neben „geradeaus“ steht der Napf höchstens und so weit mindestens vom letzten weg (Bogenmaß); so weit daneben zählt ein Schuss noch. */
    streut: 0.36, weg: 0.24, trifft: 0.125, weite: { von: 0.78, bis: 1 },
    /** So lange fliegt das Fischchen; gewertet wird schon beim Schuss. */
    flug: 0.35,
  },
  teller: {
    abstand: 0, anzahl: 4, /** Sekunden durchhalten, und so viel mehr, wenn einer fällt. */ halten: 7, dazu: 1.5,
    /** So lange wackelt einer, bevor er fällt, und so lange hält ein neuer Stoß. */
    wackelt: 1.6, schwung: { von: 3, bis: 4 },
    /** Wann der erste zu wackeln beginnt, und wie lange nach ihm jeder weitere. */
    erster: 0.4, danach: 0.95,
  },
  buecher: {
    abstand: 0, anzahl: 8, /** Von einem Buch zum nächsten, und wie lange eines fällt. */ alle: 0.65, faellt: 1.1, /** Vor dem ersten: hinsehen. */ vorlauf: 0.4,
    /** Alles in Anteilen der Breite: wo Bücher fallen, wie weit das nächste höchstens weg ist, wie breit der Korb ist und wie viel mehr noch zählt. */
    rand: 0.14, sprung: 0.45, korb: 0.28, nachsicht: 0.02,
  },
  schalter: { abstand: 0.12, anzahl: 4 },
  fernseher: { abstand: 0 },
  /** `funkt`: Anteil des Takts, in dem ein Stecker Funken sprüht. Gleich am Anfang funkt mindestens die Hälfte, damit man sieht, worum es geht. */
  /** Nach `laengstens` Sekunden gilt sie als zu, auch wenn niemand dreht. */
  wanne: { abstand: 0.18, drehungen: 6, laengstens: 12 },
  /** Vier Steigrohre, in jedem ist Platz für `voll` Stücke, und am Ende steht in allen `soll`. Dahin braucht es mindestens so viele Drehungen. */
  heizung: { abstand: 0.12, rohre: 4, voll: 6, soll: 3, drehungen: { von: 5, bis: 7 } },
  /**
   * `umdrehungen` gegen den Uhrzeigersinn. Schneller als `tempo` je Sekunde zählt nicht, `vorrat` fängt gebündelte Züge einer stockenden Leitung auf. Ging es `pause`
   * Sekunden lang nicht rückwärts, läuft die Zeit mit `vor` je Sekunde wieder vor. Ein Sprung des Fingers um mehr als `neuAngesetzt` ist neu angesetzt.
   */
  planet: { abstand: 0, umdrehungen: 3, tempo: 1.1, vorrat: 0.35, pause: 0.3, vor: 0.3, neuAngesetzt: 0.35 },
  motor: { abstand: 0.2, stecker: 5, takt: { von: 1.5, bis: 2.3 }, funkt: 0.55 },
  /** Anteile der langen und der kurzen Bildseite. Je eine Sicherung in jedem Drittel der langen, die mittlere nicht im Licht, das am Anfang in der Mitte steht. `licht`: Halbmesser, Anteil der kurzen Seite. */
  lampe: { abstand: 0.15, licht: 0.2, drittel: [{ von: 0.1, bis: 0.27 }, { von: 0.4, bis: 0.6 }, { von: 0.7, bis: 0.84 }], kurz: { von: 0.15, bis: 0.84 }, mitteFrei: 0.3 },
} as const;

/**
 * Die Blätter an der Liane neben der Badewanne (blattsprung.ts). Alle Längen in Metern, alle Zeiten in Sekunden. Von Blatt zu Blatt dauert es rund eine Sekunde: ein halber für den Flug, vier
 * Zehntel, bis das Blatt unten ist, und eines hinauf. Das Fenster ist so lang wie das beim Klettern (KLETTERN.zug.takt), nach vier Treffern so lang wie ein mittleres beim Zappeln.
 */
export const BLATT = {
  /** So viele sind es, so hoch hängt das unterste, und so viel höher jedes weitere. */
  anzahl: 6, erstes: 0.6, stufe: 0.62,
  /** So weit links und rechts der Liane, und so weit von der Wanne weg, mal nah, mal fern. */
  seite: 0.8, nah: 0.7, fern: 1.8,
  /** So weit um seine Mitte trägt ein Blatt, und so nah muss man am untersten stehen, um hineinzuspringen. */
  halb: 0.45, ansprung: 1.5,
  /**
   * Das Blatt mit jemandem darauf: `schnell` und `daempft` wie bei jeder gedämpften Schwingung (je Sekunde), `sack`: so tief drückt ihn das Gewicht allein, `nimmt`: Anteil vom Tempo der
   * Landung, der ins Blatt geht. Mit jedem Treffer hintereinander wird es um `straffer` schneller, höchstens `folge` Mal.
   */
  feder: { schnell: 3.4, daempft: 1.2, sack: 0.08, nimmt: 0.47, straffer: 0.07, folge: 4 },
  /** Und ohne jemanden: Es schnellt nach und zittert aus. Nur fürs Bild (jagd/modelle/lianenleben.ts im Client), hier rechnet niemand damit. */
  leer: { schnell: 13, daempft: 3.2, nimmt: 0.42 },
  /** Ein Druck sitzt um den Augenblick, in dem es umkehrt: `von` und `bis` als Vielfaches der Zeit bis dahin, `genau`: So dicht daran überspringt man ein Blatt. Bis `spaet` Sekunden danach war es zu spät, dann ruht es. */
  fenster: { von: 0.68, bis: 1.3, genau: 0.045, spaet: 0.3 },
  /** So bald nach der Landung zählt noch kein Druck: Er war für den Sprung davor. */
  pause: 0.12,
  /** So weit geht es über das Ziel hinaus: nach einem Treffer (und mit jedem weiteren um `mehr`), beim Schwungholen, daneben, vom Boden aus, beim Abrutschen. */
  bogen: { gut: 0.45, mehr: 0.07, ansatz: 0.3, daneben: 0.12, hinein: 0.35, rutscht: 0.12 },
  /** So oft hintereinander daneben, dann rutscht man ab. */
  daneben: 2,
  /** Wer von oben hineinfällt, den bremst es höchstens aus diesem Tempo (m/s). */
  fangtempo: 5.6,
  /** So schnell (m/s) springt man ab und rutscht man vom untersten herunter. */
  ab: 2.4, hinunter: 1.3,
  /** So sehr schaut man dabei zur Liane, so schnell dreht man sich, und so schnell rutscht man in die Mitte des Blatts (je Sekunde). */
  blick: 1.5, dreht: 9, heran: 12,
  /** So lange ist nach einem Klatscher Ruhe, ehe das Alien denselben noch einmal hört. */
  krachPause: 0.8,
} as const;

/**
 * Das Lasernetz im Spinnentunnel (lasernetz.ts). Alle Längen in Metern, alle Zeiten in Sekunden. Wer jedes Mal trifft, ist in rund fünf Sekunden hindurch, so lange wie die Liane hinauf:
 * je Ebene vier Zehntel, bis die Lücke offen ist, und sechs hindurch.
 */
export const NETZ = {
  /** So viele Ebenen, der erste Platz liegt bei diesem x, und so weit ist es von Platz zu Platz. Davor bleiben das Bad und die Luke zum Heizraum frei. */
  ebenen: 5, erster: 31.35, abstand: 0.8,
  /** So lange nach dem Hinstellen ist die Lücke zum ersten Mal am weitesten, danach immer wieder in diesem Takt. */
  erst: 0.42, takt: 1,
  /** So weit neben diesem Augenblick sitzt ein Druck noch, und so dicht daran geht es gleich durch zwei. */
  fenster: { gut: 0.15, genau: 0.045 },
  /** So bald nach dem Landen zählt noch kein Druck: Er war für die Ebene davor. */
  pause: 0.12,
  /** So lange dauert es hindurch; dieser Anteil davon ist am Anfang und am Ende Ausholen und Landen. */
  hindurch: 0.64, holtAus: 0.14,
  /** Mit jedem Treffer hintereinander geht alles um so viel schneller, höchstens `folge` Mal. */
  flotter: 0.06, folge: 4,
  /** So lange zuckt man am Faden, und so lange wirft es einen zurück, wenn es so oft hintereinander danebenging. */
  zuckt: 0.5, zurueck: 0.62, daneben: 2,
  /** So weit muss der Stick längs des Gangs liegen, damit er etwas heißt. */
  lenkt: 0.3,
  /** So schnell gleitet man auf seinen Platz und dreht sich dorthin, wohin es geht (je Sekunde). */
  heran: 14, dreht: 12,
  /** So lange ist nach einem Zischen Ruhe, ehe das Alien dasselbe noch einmal hört. */
  krachPause: 0.8,
  /** So schnell rechnet das Wegenetz damit (m/s). */
  wegtempo: 0.72,
} as const;

/** Der große Farbeimer auf dem Brett in der Garage (eimer.ts). Alle Zeiten in Sekunden, `pause` und was davor steht ab dem Druck. */
export const FARBEIMER = {
  /** So nah muss man am Platz dahinter stehen. */
  reichweite: 1.15,
  /** Er stemmt sich dagegen, der Eimer kippt über die Kante, und dann fällt er. Bis er kippt, kann ihn das Alien noch davon abhalten. */
  hin: 0.25, kippt: 0.65, faellt: 0.6,
  /** Danach tritt er an die Kante und schaut ihm nach, bis so lange nach dem Knall. */
  staunt: 0.5,
  /** So lange nach dem Druck steht der nächste oben. Am Ende davon zieht ihn die Winde hinauf: Haken senken, aufrichten, heben, zurückrollen, absetzen. */
  pause: 38, winde: { haken: 2.4, richtet: 0.9, hebt: 6, rollt: 1.7, setzt: 0.6 },
  /** So nah (m) am Aufschlag trifft er eine Hand und einen Menschen, und der darf nicht höher stehen als `hoch`. */
  hand: 2.2, mensch: 1.5, hoch: 2,
  /** Die getroffene Hand lässt los und tut so lange nichts; so lange klebt ihrem Alien die Farbe am Rand der Augen. */
  benommen: 1.5, geblendet: 2.5,
  /** So lange bleibt, wen er trifft, danach bunt. */
  bunt: 12,
  /** So lange liegt die Farbe auf dem Boden, so viele Tritte weit trägt man sie, und so lange sieht man die. */
  klecks: 25, tritte: 18, spur: 30,
  /** In der Farbe rutscht man: So schnell (je Sekunde) greifen die Sohlen noch, und so lange klebt sie danach daran. */
  griff: 4.2, glatt: 0.3,
  /** So lange läuft man im Rohr an der Abzweigung gegen das Blech, bis es hinaufgeht, und so schnell geht es hinunter. */
  drang: 0.3, rutscht: 1.1,
  /** So lange ist, wer ihn kippte, noch zu hören, wenn das Alien horcht. */
  laut: 3,
} as const;
