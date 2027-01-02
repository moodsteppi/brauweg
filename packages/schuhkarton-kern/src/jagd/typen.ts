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
import type { KnackaufgabeMehr, KnackZugMehr } from './knack/aufgaben.js';
import type { PostStand } from './briefschlitz.js';
import type { Rittwas } from './ritt.js';
import type { GiessAufgabe, PflanzeStand } from './fensterplatz.js';

// ---------------------------------------------------------------- Orte

export interface Punkt { x: number; z: number }
export interface Punkt3 { x: number; y: number; z: number }
/** Achsenparalleles Rechteck. x und z sind die MITTE, b die Breite (x), t die Tiefe (z). */
export interface Rechteck { x: number; z: number; b: number; t: number }

/** Die vier Zimmer des Alien, seine Garage, sein Bad, der Heizraum daneben, der Raum mit den Terrarien und der Wildgarten, ein Zimmer unter freiem Himmel (wildgarten.ts). Die Mauern dazwischen halten Blick, Hand und Faustschlag auf, die Türen nicht. */
export type Raum = 'wohnzimmer' | 'kueche' | 'schlafzimmer' | 'flur' | 'garage' | 'badezimmer' | 'heizraum' | 'terrarien' | 'wildgarten';

/** Ein fester Körper mit einer Oberseite, auf der man stehen kann: Boden, Wand, Möbel. Von der Seite und von unten hält er auf. */
export interface Flaeche extends Rechteck {
  id: string;
  /** Höhe der Oberseite. */
  y: number;
  /** So weit reicht der Körper unter die Oberseite. */
  dicke: number;
  /** Runder Grundriss mit dem Halbmesser b / 2 (Topf, Garnrolle, Tischbein). */
  rund?: boolean;
  /** Daran klettert man hinauf, auch wenn die Kante zu hoch zum Greifen ist: Hecke, Efeu und Holzstoß im Garten (1), im Haus Tischbeine und Möbel. Die Zahl sagt, wievielmal so schnell wie an der Hecke. */
  griffig?: number;
  /** Oben spitz wie der Zaun: Hier zieht sich niemand hinauf. */
  spitz?: boolean;
}

// ---------------------------------------------------------------- Dinge

/** Was das Alien bewegen kann und worunter oder worin man sich versteckt. Maße und Weise stehen in arena.ts (DINGMASS). */
export type DingArt = 'hocker' | 'bank' | 'tablett' | 'karton' | 'schuh' | 'stiefel' | 'pantoffel' | 'tasse' | 'topf' | 'kissen' | 'tasche' | 'korb'
  | 'busch' | 'papier' | 'zeitung' | 'buch' | 'socke' | 'muetze' | 'schachtel' | 'klorolle' | 'strauch' | 'poststapel';
/** `gehoben`: hängt an der Hand und verbirgt niemanden. `fliegt`: weggeweht, noch in der Luft. `kaputt`: Trümmer, und das bleiben sie. `fehlt`: noch gar nicht da, sein Platz bleibt frei (die Briefe in post.ts). */
export type DingLage = 'steht' | 'gehoben' | 'fliegt' | 'kaputt' | 'fehlt';
export interface DingStand extends Punkt {
  /** Stelle in DINGE. */
  nr: number;
  lage: DingLage;
  /** Hier war es vorher: Beim Fliegen und Abstellen gleitet das Bild von dort nach (x, z). */
  von: Punkt;
  /** Beginn der jetzigen Lage. */
  seit: number;
}

/** Was sich am Haus ändert und wovon abhängt, woran man stößt (festmacher in arena.ts). */
export interface Hausstand {
  dinge: readonly DingStand[];
  /** Das Aufziehauto (STREICHE in arena.ts) steht erst da, fährt dann los und liegt am Ende an der Wand. */
  streiche?: readonly Pick<StreichStand, 'nr' | 'stufe'>[];
  /** Nur geparkt steht es im Weg. */
  flitzer?: (Punkt3 & Pick<Flitzer, 'lage'>) | null;
  /** Erst wenn sie gewachsen ist, hängt ihre Ranke bis zum Boden (fensterplatz.ts). */
  pflanze?: Pick<PflanzeStand, 'stufe'>;
  /** Die große Klappe vom Terrarium steht offen. */
  terrarium?: { offen: boolean };
  /** Oben auf dem Brett oder unten auf dem Boden steht er im Weg (eimerplatz.ts). */
  eimer?: Pick<EimerStand, 'lage'>;
  /** Durch die offene Katzenklappe passt auch der Flitzer (autostrecke.ts). */
  durchgaenge?: readonly { zustand: DurchgangZustand | 'unbekannt' }[];
}
/** `steht`: geparkt. `faehrt`: Jemand sitzt darin und lenkt. `hand`: Ein Alien hat es, mit oder ohne Fahrer. `rollt`: Niemand lenkt; es fliegt, rutscht oder rollt aus. */
export type FlitzerLage = 'steht' | 'faehrt' | 'hand' | 'rollt';
/**
 * Das Spielzeugauto, mit dem Menschen fahren (flitzer.ts). Es bewegt sich nach denselben Regeln wie eine Figur, deshalb ist es eine: Solange jemand
 * lenkt, macht es ihm alles nach, sonst fliegt und rutscht es wie ein Geschleuderter.
 */
export interface Flitzer extends Lauffigur { lage: FlitzerLage; /** Wer darin sitzt, auch in der Hand und im Flug. */ fahrer: MenschId | null }
/**
 * `setztAn`: Er zieht, schiebt oder kurbelt noch und ist so lange gebunden; packt ihn in dieser Zeit jemand, war nichts. `laeuft`: Jetzt macht die Maschine von allein
 * weiter, er ist frei. `vorbei`: Es ist kaputt, und was davon übrig ist, bleibt bis zum Ende der Runde liegen; nur die Dominosteine stehen wieder auf.
 */
export type StreichStufe = 'setztAn' | 'laeuft' | 'vorbei';
/** Eine Sabotage, die in dieser Runde jemand angefangen hat. `seit`: wann er ansetzte; wie weit alles danach ist, folgt allein daraus (STREICH.ablauf). */
/** Das Dach der Garage: Wohin die Klappen gehen oder gegangen sind, und seit wann. Wie weit sie sind, rechnet dachweite() in tun.ts. */
export interface Dachstand { auf: boolean; seit: number }
export interface StreichStand { nr: number; stufe: StreichStufe; seit: number; mensch: MenschId }
/**
 * Das Terrarium mit dem Haustier des Alien (terrarium.ts). Es hat drei Riegel: die Scheibe, den Riegelstift und den Deckel mit dem Glöckchen. `male`: So oft kam die Kreatur in dieser
 * Runde schon frei. `wieder`: Vorher lässt es sich nicht noch einmal öffnen. `offen`: Die große Klappe im Glas steht offen, solange sie draußen ist (biosphaere.ts).
 */
export interface TerrariumStand extends Riegelstand { male: number; wieder: number; offen: boolean }
/**
 * `drin`: im Terrarium. `raus`: Der Deckel ist eben auf, sie klettert leise hinaus. `frei`: Sie läuft durchs Haus, und das Alien hört nur noch sie, bis es sie fängt.
 * `wartet`: Sie sitzt vor der Klappe auf dem Tisch, still und für keine Hand zu fassen; aufsteigen kann man schon. `hand`: Ein Alien hat sie. `heim`: Sie flattert zurück ins Terrarium, und der Deckel fällt zu.
 */
export type KreaturLage = 'drin' | 'raus' | 'wartet' | 'frei' | 'hand' | 'heim';
/** Halb Spinne, halb Fledermaus (kreatur.ts). `seit`: Beginn der Lage. `von`: Von hier flattert sie los (`raus`, `heim`). `dauer`: So lange ist sie dabei unterwegs. */
export interface Kreatur extends Punkt3 { lage: KreaturLage; seit: number; winkel: number; tempo: number; von: Punkt3; dauer: number; /** Eine Hand ist ihr zu nah: Sie rennt. */ flitzt: boolean; /** Wer auf ihr sitzt (reiten.ts). Sie ist dabei immer `frei`. */ reiter: MenschId | null; /** `heim`: Sie hat jemanden hinausgebracht und fliegt aus eigener Kraft, nicht in der Blase. */ flattert: boolean }
/** Hier schlug die Faust ein. Bleibt bis zum Ende der Runde; `y` ist die Höhe der Fläche. */
export interface Krater extends Punkt3 { um: number }

/** Ein Fußabdruck in der Farbe dessen, der dort lief. Er verblasst nach der Zeit in werte.ts (SPUR) und ändert sich bis dahin nie. */
export interface Spur extends Punkt {
  winkel: number;
  links: boolean;
  wer: MenschId;
  /** Tief in den Schnee getreten oder mit Farbe an der Sohle: größer, kräftiger und viel länger zu sehen. */
  satt: boolean;
  um: number;
  /** Nur Wasser: blass, und schnell wieder trocken. */
  nass?: true;
  /** Farbe aus dem Eimer in der Garage, ab 1 (EIMERFARBEN in eimerplatz.ts). */
  bunt?: number;
}

// ---------------------------------------------------------------- Durchgänge

/**
 * Womit man hinauskommt: die Katzenklappe, das Fenster im Flur, die Kellerluke, das Lüftungsgitter, ein Loch in der Wand voller Trümmer, ein Fenster hoch oben und ein Abflussrohr.
 * Dazu die Grabung: Sie beginnt unten im Tunnel, geht in jeder Runde und dauert doppelt so lange. Und das Klo im Bad: Wer den Deckel aufbekommt, springt hinein. Und der Filter oben im großen Aquarium, durch den man gleich ganz hinauskommt.
 */
export type AusgangArt = 'klappe' | 'fenster' | 'luke' | 'gitter' | 'mauerloch' | 'oberlicht' | 'abfluss' | 'grabung' | 'toilette' | 'filter' | 'wurmloch' | WildfluchtArt;
/** Die drei aus dem Wildgarten: auf dem Eichhörnchen, mit dem Rasenmäher und im Papierboot. Sie führen nicht in den Garten, sondern gleich ganz in die Freiheit. */
export type WildfluchtArt = 'eichhorn' | 'maeher' | 'papierboot';
/**
 * Womit man aus dem Schuhkarton kommt: ein Loch im Boden hinunter in die Tunnel, ein Loch in der Pappe oder ein Seil über den Rand. Beim Anpfiff steht stattdessen
 * unten in der Pappe das Startloch offen, bis alle hinausgelaufen sind.
 */
export type KartonwegArt = 'bodenloch' | 'wandloch' | 'seil' | 'startloch';
/** Auch aus dem Schuhkarton, aber ohne Springen: Sie steht immer da und braucht ihre Zeit. */
export type LeiterArt = 'leiter';
/** Ein loses Bodenbrett führt hinunter in die Tunnel (tunnel.ts) und wieder herauf, ein Rohrloch in die Rohre in den Wänden (rohre.ts), ein Ausgang hinaus in den Garten. */
/** In die Garage: ein vernageltes Loch hinter dem Vorratsschrank, das ohne Schlüssel aufgeht und dann in beide Richtungen, und eine Rutsche, die nur hinunterführt. Und von dort weiter: die Luke unter dem Raumschiff, hinauf wie hinunter. */
export type GaragenwegArt = 'bretterloch' | 'rutsche' | 'schiffsluke';
/**
 * Der Weg durch die Luft (flieger.ts). `flieger`: der Käfig mit der Hakenkanone; er zählt als Ausgang und geht mit denselben Schlüsseln auf, aber hindurch geht dort niemand,
 * dahinter fängt der Weg erst an. `steigrohr`: in der anderen Ecke der Garage hinauf unter die Decke und wieder herunter.
 */
export type LuftwegArt = 'flieger' | 'steigrohr';
/** Aus dem Rohr in der Wand der Garage hinauf auf das Brett mit dem Farbeimer und wieder hinein (eimerplatz.ts). */
export type EimerwegArt = 'farbrohr';
/** `kippfenster`: vom Bad in den Wildgarten und zurück, immer offen. */
export type DurchgangArt = 'brett' | 'rohrloch' | 'kippfenster' | LuftwegArt | EimerwegArt | GaragenwegArt | KartonwegArt | LeiterArt | AusgangArt;
/** Zu jedem Ausgang gehört eines (WERKZEUG_FUER in arena.ts). */
export type WerkzeugArt = 'schraubenzieher' | 'brechstange' | 'bolzenschneider' | 'saege' | 'spitzhacke' | 'greifhaken' | 'poempel' | 'schaufel' | 'klobuerste' | 'nuss' | 'laserzelle' | 'kurbel' | 'kiesel' | 'sternring';
export interface Durchgang {
  /** Stelle in DURCHGAENGE. */
  nr: number;
  art: DurchgangArt;
  /** Die beiden Enden; an ihnen stehen die Füße. Bei einem Ausgang liegt `b` im Garten, beim Karton draußen, bei einem Rohrloch im Rohr dahinter, bei einem Brett genau darunter im Tunnel: `a` ist dort die Mitte vom Loch, und stehen kann man nur an seinem Rand (`ankunft` in arena.ts). */
  a: Punkt3;
  b: Punkt3;
  /** Führt aus dem Haus in den Garten. Frei ist man erst hinter einem Gartentor (grund.ts). */
  hinaus: boolean;
  /** Führt aus dem Schuhkarton, und nur in diese Richtung (karton.ts). */
  karton: boolean;
  /** Geht unter dem Boden entlang oder in die Wand. Dort greift und sieht niemand. */
  unten: boolean;
}
/** Was man aufbekommt, ein Ausgang oder ein Kästchen: so weit ist es. */
export interface Riegelstand {
  nr: number;
  /** So viele Riegel hat es, so viele sind auf. Jeder ist ein eigenes kleines Spiel. */
  riegel: number;
  auf: number;
  /** Wie weit der jetzige Riegel ist, 0 bis 1. Bleibt stehen, wenn jemand aufhört. */
  fortschritt: number;
  /** Wer in diesem Takt daran arbeitet. */
  knackt: MenschId[];
}
/**
 * `zu`: diese Runde geht hier nichts. `verriegelt`: Es fehlt noch etwas, die Schlösser oder das Werkzeug, in beliebiger Reihenfolge. Ein offener Ausgang bleibt
 * offen. Von den Wegen aus dem Karton steht immer einer offen (karton.ts).
 */
export type DurchgangZustand = 'zu' | 'verriegelt' | 'offen';
/** Welche Farbe ein Ausgang diese Runde hat; die 3 gehört immer der Grabung, die 4 dem Papierflugzeug und die 5 dem Wurmloch. Sein Werkzeug hat dieselbe. Was für Farben das sind, entscheidet das Bild. */
export type Ausgangfarbe = 0 | 1 | 2 | 3 | 4 | 5;
/**
 * `entdeckt`: Die Menschen wissen, ob es hier hinausgeht (erkunden.ts). Bretter kennen sie von Anfang an. `farbe`: nur an den Ausgängen, die diese
 * Runde gehen. `drin`: Sein Werkzeug steckt schon; die Schlösser (`auf`) gehen davon nicht auf.
 */
export interface DurchgangStand extends Riegelstand { zustand: DurchgangZustand; entdeckt: boolean; farbe: Ausgangfarbe | null; drin: boolean; /** Das Alien hat ihn schon einmal mit seiner Waffe zugemacht. Solange er zu ist, klebt sie noch daran. */ geflickt?: true; /** Gerade rührt sich hier gar nichts, ob offen oder zu (wurmloch.ts). */ gesperrt?: true }
/** Ein Werkzeug irgendwo im Haus. `gesehen`: Einer der Menschen hat es entdeckt. `da`: Sie haben es, und zwar alle, wie die Schlüssel. `farbe`: die seines Ausgangs. */
export interface WerkzeugStand extends Punkt3 { art: WerkzeugArt; farbe: Ausgangfarbe; gesehen: boolean; da: boolean }
/** Eine Waffe des Alien: Solange ihr Ausgang offen ist, liegt sie am anderen Ende des Hauses oder ist in einer Hand. `seit`: seitdem ist sie dort. */
export interface WaffeStand extends Punkt { art: WaffenArt; durchgang: number; lage: 'liegt' | 'hand'; seit: number }
/** `leer`: steht schon beim Anpfiff offen, darin war nie etwas. */
export type KastenZustand = 'leer' | 'zu' | 'offen';
/** Ein Kästchen mit einem Schlüssel darin. Sind genug gesammelt, lassen sich die Ausgänge knacken. */
export interface KastenStand extends Riegelstand { zustand: KastenZustand }
export interface Schluessel { da: number; noetig: number }
/** `zu`: Davor staut sich der Fluss. `kurbelt`: Jemand dreht gerade. `offen`: Das Wasser schießt hindurch, und davor sinkt der Pegel. */
export type Dammlage = 'zu' | 'kurbelt' | 'offen';
/** Der Damm im Wildgarten (damm.ts). `weit`: So weit ist der Schieber oben, 0 bis 1; er bleibt, wo er ist, wenn jemand aufhört. `seit`: Beginn der Lage. `quietschUm`: wann die Kurbel zuletzt quietschte. */
export interface Dammstand { lage: Dammlage; seit: number; weit: number; quietschUm: number | null }

// ---------------------------------------------------------------- Knackspiele

/**
 * Kurze Geschicklichkeitsspiele, jedes mit eigener Mechanik, an Kästchen und Ausgängen. Jede
 * Person hat ihre eigene Aufgabe, alle zählen zusammen. Die Aufgabe steht von Anfang an fest und geht ganz ans Gerät: Es rechnet mit
 * denselben Regeln (knack/) und zeigt jeden Zug und jeden Fehler sofort.
 */
export type KnackArt = 'schloss' | 'wischen' | 'latten' | 'draht' | 'tresor' | 'merken' | 'wippe' | 'trennen' | 'knoten' | 'welle' | 'giessen' | 'kurbeln' | 'marken' | KnackaufgabeMehr['art'] | TerrariumArt;
/** Die drei am Terrarium, in dieser Reihenfolge. Sie kommen nur dort vor, und ein Fehler darin macht Lärm und wirft an den Anfang zurück (terrarium.ts). */
export type TerrariumArt = 'schnitt' | 'haken' | 'gloeckchen';
export type Seite = 'links' | 'rechts';
/** Eine Stelle auf der Karte, im Feld KNACKFELD (werte.ts). */
export type Stelle = [x: number, y: number];
/** Der Zeiger pendelt zwischen 0 und 1 (zeigerOrt); im Grünen tippen. `felder`: linke Kante der grünen Felder, eines nach dem anderen. */
export interface SchlossAufgabe { art: 'schloss'; seit: number; tempo: number; felder: number[]; treffer: number }
/** Staub von der Klappe wischen. `staub`: Schichten je Feld, zeilenweise. `letzte`: Dort war der Lappen eben, null = abgehoben. */
export interface WischAufgabe { art: 'wischen'; staub: number[]; letzte: Stelle | null }
/** Ein Brett mit Mitte, Winkel (Bogenmaß) und Länge. */
export interface Latte { x: number; y: number; winkel: number; lang: number }
/** Bretter wegnehmen, auf denen nichts mehr liegt. Weiter hinten in der Liste heißt weiter oben auf dem Stapel. */
export interface LattenAufgabe { art: 'latten'; bretter: Latte[]; weg: boolean[] }
/** Den Dietrich durch einen Schlitz ziehen. `bahn`: Mitte des Schlitzes, Anfang, Bögen, Ende. `weit`: so weit war die Spitze schon, 0 bis 1. */
export interface DrahtAufgabe { art: 'draht'; bahn: Stelle[]; spitze: Stelle; weit: number; /** Nach einem Fehler geht es an dieser Stelle der Bahn weiter. */ bogen: number }
/** Den Regler auf die verborgene Stelle schieben und dort bleiben. Beides 0 bis 1. */
export interface TresorAufgabe { art: 'tresor'; ort: number; stand: number; drinSeit: number | null; offen: boolean }
/** Acht Klappen, hinter dreien ein Zahnrad. Bis `zeigtBis` stehen sie offen, dann muss man es noch wissen. */
export interface MerkAufgabe { art: 'merken'; ziele: number[]; gefunden: number[]; zeigtBis: number }
/**
 * Der Schlüssel rutscht auf einem Brett, das immer kippen will. `lage` -1 bis 1, außerhalb fällt er. Gerechnet wird in festen Schritten
 * seit `seit`, damit Gerät und Server dasselbe herausbekommen: `schritt` ist der letzte, den es schon gibt.
 */
export interface WippeAufgabe {
  art: 'wippe'; seit: number; schritt: number; lage: number; schwung: number;
  /** Diese Seite des Bretts drückt gerade ein Daumen nach unten; dorthin rutscht der Schlüssel. */
  druck: Seite | null;
  /** So lange lag er schon in der Mitte. */
  gehalten: number;
  /** Zu welcher Seite er am Anfang rutscht, -1 oder 1. */
  hin: number;
  stoesse: { schritt: number; kraft: number }[];
}
/** Ein Punkt im Koordinatenfeld, x nach rechts und y nach oben, beide -1 bis 1: ein Stern oder eine Kugel. */
export interface Trennpunkt { x: number; y: number; stern: boolean }
/** Wie bei einem Perzeptron: So sehr zählt x, so sehr zählt y, und so viel kommt immer dazu. Jedes -1 bis 1. */
export type Gewichte = [x: number, y: number, schub: number];
/** Sterne und Kugeln mit einer Linie trennen. Sie läuft, wo x, y und Schub zusammen 0 ergeben; die Sterne gehören dorthin, wo es mehr ist. */
export interface TrennAufgabe { art: 'trennen'; punkte: Trennpunkt[]; gewichte: Gewichte; drinSeit: number | null; offen: boolean }
/** Eine Schnur, die sich kreuzt, entwirren. `knoepfe`: wo sie liegen, in der Reihenfolge, in der die Schnur hindurchläuft; vom letzten geht sie zum ersten. */
export interface KnotenAufgabe { art: 'knoten'; knoepfe: Stelle[]; drinSeit: number | null; offen: boolean }
/** `wellen`: So viele passen auf die Karte. `hoehe`: von der Mitte bis zum Berg, in Einheiten der Karte. */
export interface Wellenform { wellen: number; hoehe: number }
/** Eine Schnur in Wellen in ihre Rille legen. */
export interface WelleAufgabe { art: 'welle'; ziel: Wellenform; hier: Wellenform; drinSeit: number | null; offen: boolean }
/**
 * Einen Kreis mit Beulen aus der Scheibe schneiden, im Feld TERRARIUMFELD. `linie`: die Bahn, geschlossen, Anfang und Ende sind dieselbe Stelle. `weit`: so weit ist geschnitten,
 * in Einheiten der Bahn. `hast` füllt sich mit dem Weg und leert sich mit der Zeit, Stand von `hastUm`: Ist es voll, quietscht das Glas.
 */
export interface SchnittAufgabe { art: 'schnitt'; linie: Stelle[]; spitze: Stelle; weit: number; hast: number; hastUm: number }
/**
 * Die zwei anderen gehen von allein weiter. Gerechnet wird in festen Schritten seit `ab`, dem ersten Griff: Vorher hängt der Haken still und liegt die Kugel still, und nach
 * einem Fehler auch. `schritt` ist der letzte, den es schon gibt. `patzerUm`: wann der letzte Fehler geschah.
 */
interface Laufend { ab: number | null; schritt: number; patzerUm: number }
/** Den Riegelstift an einem Haken durch eine verwinkelte Rinne ziehen, ohne ihre Wände zu berühren. Er hängt am Finger wie an einem Gummi und schwingt nach. `ziel`: wohin der Finger ihn zieht. */
export interface HakenAufgabe extends Laufend { art: 'haken'; bahn: Stelle[]; ort: Stelle; schwung: Stelle; ziel: Stelle; weit: number }
/**
 * Den Deckel anheben, auf dem eine Glöckchenkugel rollt. `ort` im Kreis mit dem Halbmesser 1: Am Rand klingelt sie. `neigung`: wohin er gerade kippt, höchstens 1 weit.
 * `gehalten`: so viele Sekunden schon. `stoesse`: So stupst die Kreatur von unten dagegen.
 */
export interface GloeckchenAufgabe extends Laufend { art: 'gloeckchen'; ort: Stelle; schwung: Stelle; neigung: Stelle; gehalten: number; stoesse: { schritt: number; stoss: Stelle }[] }
/**
 * Den Damm aufkurbeln (knack/kurbeln.ts), in Umdrehungen. `stand`: was das Gerät zuletzt meldete, `geschafft`: was davon zählt. `um`, `tempo` und `vorrat` gelten für den letzten Zug.
 * `ab`: Anfang vom Anlauf, `null`, solange sie stillsteht. `quietschUm`: wann es zuletzt quietschte, `gehoertUm`: und wann ein Alien es dabei hörte.
 */
export interface KurbelAufgabe { art: 'kurbeln'; stand: number; geschafft: number; um: number; vorrat: number; tempo: number; ab: number | null; quietschUm: number | null; gehoertUm: number | null }
/**
 * Den Sternring in der Scheibe stellen (knack/marken.ts). Drei Sterne kreisen miteinander um ihn, in festem Abstand. `winkel`: wie weit sie um `ab` waren, `tempo`: Bogenmaß je Sekunde. Mit jedem Treffer
 * kehren sie um und werden schneller. `summtUm`: wann der Ring zuletzt summte, `gehoertUm`: und wann ein Alien es dabei hörte.
 */
export interface MarkenAufgabe { art: 'marken'; ab: number; winkel: number; tempo: number; treffer: number; summtUm: number | null; gehoertUm: number | null }
export type Knackaufgabe =
  | MarkenAufgabe
  | KurbelAufgabe
  | SchnittAufgabe | HakenAufgabe | GloeckchenAufgabe
  | SchlossAufgabe | WischAufgabe | LattenAufgabe | DrahtAufgabe | TresorAufgabe | MerkAufgabe | WippeAufgabe | TrennAufgabe | KnotenAufgabe | WelleAufgabe | GiessAufgabe | KnackaufgabeMehr;
/**
 * Ein Zug. `um`: So stand die Serverzeit auf dem Bildschirm, als der Finger kam. Gewertet wird, was man sah, höchstens KNACKEN.leitung
 * zurück; ohne das träfe man mit einer langsamen Leitung nie ins Grüne. `punkte`: der Weg seit dem letzten Zug, x und y abwechselnd.
 */
export type KnackZug = { um: number } & (
  | { spiel: 'schloss' }
  /** `neu`: Der Lappen setzt frisch auf. */
  | { spiel: 'wischen'; punkte: number[]; neu: boolean }
  | { spiel: 'latten'; nr: number }
  | { spiel: 'draht'; punkte: number[] }
  /** Auch ohne Bewegung ein paarmal je Sekunde: Dann klickt es, ohne dass der Server erst auf eine langsame Leitung warten muss. */
  | { spiel: 'tresor'; stand: number }
  | { spiel: 'merken'; feld: number }
  | { spiel: 'wippe'; druck: Seite | null }
  /** Auch diese drei melden sich wie der Tresor, solange es stimmt: immer der ganze Stand, nicht das Stück seit eben. */
  | { spiel: 'trennen'; gewichte: Gewichte }
  | { spiel: 'knoten'; nr: number; ort: Stelle }
  | ({ spiel: 'welle' } & Wellenform)
  /** Kippt er die Kanne gerade? */
  | { spiel: 'giessen'; giesst: boolean }
  /** So viele Umdrehungen sind es bisher, auch das immer der ganze Stand. */
  | { spiel: 'kurbeln'; stand: number }
  /** So steht der Ring, wenn der Finger ihn loslässt. */
  | { spiel: 'marken'; winkel: number }
  | KnackZugMehr
  /** Das Stück Weg des Glasschneiders seit dem letzten Zug. */
  | { spiel: 'schnitt'; punkte: number[] }
  /** Wohin der Finger den Haken zieht, und wie er den Deckel kippt. Beides gilt, bis es sich ändert. */
  | { spiel: 'haken'; ziel: Stelle }
  | { spiel: 'gloeckchen'; neigung: Stelle }
);
export interface Knack {
  aufgabe: Knackaufgabe;
  /** Höchste verbrauchte Zugnummer. */
  nr: number;
  /** Nach einem Fehler nimmt das Spiel bis dahin nichts an. */
  gesperrtBis: number;
  /** Zu welchem Riegel die Aufgabe gehört; hat ihn jemand anders geöffnet, kommt die nächste. */
  riegel: number;
  seit: number;
  /** So viel davon steckt schon im Fortschritt des Riegels, 0 bis 1. */
  gezaehlt: number;
}

// ---------------------------------------------------------------- Sitze

export type Rolle = 'alien' | 'mensch';
/** Nummer des Menschen in der Runde, in der Reihenfolge der Sitze. Wie er aussieht, sagt sein Skin. */
export type MenschId = 0 | 1 | 2 | 3 | 4 | 5;
/** Aussehen und Leitfarbe eines Menschen (skins.ts). Nur Ansicht: Keine Regel fragt danach. */
export type SkinId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
export type Menschenzahl = 1 | 2 | 3 | 4 | 5 | 6;

/** Ohne `skin` bekommt der Sitz die nächste freie Figur. */
export interface SitzVorgabe { rolle: Rolle; name: string; bot: boolean; skin?: SkinId }
export interface Sitz {
  /** Stelle in der Sitzliste; damit ruft der Server handeln() und sichtFuer() auf. */
  nr: number;
  rolle: Rolle;
  /** Welchen Menschen der Sitz spielt und welche Figur der trägt, beim Alien beides null. */
  mensch: MenschId | null;
  skin: SkinId | null;
  name: string;
  /** Wird dieser Sitz gerade von einem Bot gespielt? Kann in der Runde wechseln. */
  bot: boolean;
}

// ---------------------------------------------------------------- Uhr

export type Phase = 'spiel' | 'endspurt' | 'verlaengerung' | 'ende';
/** Stellt allein runde.ts, gerechnet wird in uhr.ts. */
export interface Uhr {
  phase: Phase;
  /** Restsekunden der Spielzeit, danach die der Verlängerung. */
  rest: number;
  /** So lang ist die Spielzeit, und so lang danach die Verlängerung. */
  dauer: number;
  verlaengerung: number;
  /** Genau im ersten Takt einer Phase wahr, auch im allerersten der Runde. */
  frisch: boolean;
}

// ---------------------------------------------------------------- Menschen

/** Zugleich die Zustandsnamen für das Modell. */
export type MenschZustand =
  // Schreibt die Bewegung. `quetscht` durch das Lüftungsgitter, `kriecht` durch jeden anderen Durchgang, `rutscht` in die Garage, `schluepft` in ein Versteck oder heraus.
  | 'steht' | 'laeuft' | 'springt' | 'faellt' | 'zieht_hoch' | 'klettert' | 'quetscht' | 'kriecht' | 'rutscht' | 'schluepft'
  // In der Badewanne. Auch das schreibt die Bewegung.
  | 'schwimmt'
  // Im großen Aquarium: schwimmt in alle Richtungen, hängt an einem Fisch, zuckt nach dem Stromschlag einer Qualle (tauchen.ts). Auf dem Kies `laeuft` und `steht` er.
  | 'taucht' | 'haengt_am_fisch' | 'elektrisiert'
  // An der Liane neben der Wanne: auf einem federnden Blatt, und in der Luft zum nächsten (blattsprung.ts).
  | 'federt' | 'schnellt'
  // Im Lasernetz: duckt sich vor der nächsten Ebene, huscht hindurch, zuckt am Faden (lasernetz.ts).
  | 'duckt' | 'huscht' | 'zuckt'
  // Schreiben Regelteile. Wer dabei losläuft oder springt, bricht ab: Die Bewegung setzt den Zustand dann zurück.
  | 'knackt'
  // Von der Schockwelle umgeworfen: fliegt, rutscht und liegt, bis `liegt` abgelaufen ist. So lange zählt keine Eingabe.
  | 'geworfen'
  // Sitzt im Flitzer und lenkt ihn.
  | 'faehrt'
  // Sitzt auf der Kreatur (ritt.ts).
  | 'reitet'
  // An der Hakenkanone, am Seil unter der Decke, im Papierflugzeug (luftweg.ts).
  | 'zielt' | 'hangelt' | 'fliegt'
  // Schreiben Regelteile. Die Bewegung rührt die Figur nicht an, bis der Zustand ein anderer ist. `sabotiert`: am Abzug, am Dominostein, am Schlüssel des Autos.
  | 'zappelt' | 'jubelt' | 'sabotiert';

/**
 * Eine Eingabe für einen Takt. `springen` heißt: Der Knopf ist unten. Ein Sprung beginnt nur beim Herunterdrücken. `zieht`: In genau diesem
 * Takt kam ein Druck auf den großen Knopf; er zählt nur beim Klettern (KLETTERN.zug), auf der Leiter (KARTONWERTE.zug), an der Hakenkanone und am Seil (luftweg.ts).
 * Unter Wasser im Aquarium heißt `springen` gehalten: hinauf, und losgelassen: langsam sinken (tauchen.ts); ein eigenes Feld braucht es dafür nicht.
 * Beim Zielen und Fliegen sind x und z der Stick, wie er auf dem Bildschirm steht, und keine Richtung im Haus.
 */
export interface Eingabe extends Punkt { springen: boolean; zieht?: boolean }

/** Wie es mit dem Ziehen im Takt steht, an einer Wand oder auf der Leiter. */
export interface Armzug {
  /** Sekunden seit dem letzten Zug oder seit sie sich festhält. */
  seit: number;
  /** So viel bringt der letzte Zug sie noch voran: an der Wand Meter, auf der Leiter Sekunden. */
  schwung: number;
  /** So viele Züge saßen hintereinander im Takt. */
  folge: number;
  /** So oft ging es schon daneben, und ob das letzte Mal zu spät war, sonst zu früh. Danach ruft das Gerät es aus. */
  patzer: number;
  spaet: boolean;
}
/** Hängt an einer griffigen Wand; die Richtung zeigt zu ihr hin (Länge 1). */
export interface Kletterhalt extends Punkt, Armzug {}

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
  /** Nur auf den Sprossen der Leiter: Im Takt gezogen geht es schneller. Sonst null, auch schon oben am Rand. */
  zug: Armzug | null;
}

/**
 * Der Teil eines Menschen, den menschSchritt() liest und schreibt. Er geht ungerundet an das eigene Gerät (Sicht.ich.figur),
 * damit dessen Vorhersage auf dasselbe Ergebnis kommt. Alle Zeiten sind Restsekunden.
 */
/**
 * Reitet auf der Kreatur (ritt.ts). `steigt`: springt gerade auf. `boden`: rennt oder steht. `springt`: über etwas hinweg. `wand`: klettert; `nx`, `nz` zeigen von der Wand weg (Länge 1). `kante`: hinauf auf einen
 * Schrank oder von oben an seine Wand. `segelt`: mit offenen Flügeln. `hinaus`: Sie springt eben durch den Ausgang `ausgang` (RITTAUSGAENGE), im nächsten Takt sind sie draußen. `rest` von `dauer`, `von` und
 * `nach` gelten bei `steigt` und `kante`.
 */
export interface Ritt { lage: 'steigt' | 'boden' | 'springt' | 'wand' | 'kante' | 'segelt' | 'hinaus'; rest: number; dauer: number; nx: number; nz: number; tempo: number; ausgang: number | null; von: Punkt3 | null; nach: Punkt3 | null }

/** Mit einem Satz über den Rand eines Verstecks (schluepfen.ts). `tempo`: So schnell kam sie an. */
export interface Schlupf { ding: number; raus: boolean; von: Punkt; nach: Punkt; tempo: number; rest: number; dauer: number }
/** Unterwegs im Flitzer. `tempo`: so schnell dreht der Motor ihn gerade, in m/s. `schlingert`: noch so viele Sekunden, weil er draußen eben anstieß; das Vorzeichen sagt, wohin er zuerst schwenkt. `wartet`: so viele Sekunden steht
 * er schon vor der Schranke der Autostrecke. Beides fehlt, solange es nichts zu sagen gibt. */
export interface Fahrt { tempo: number; schlingert?: number; wartet?: number }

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
  /** Hängt an einer griffigen Wand. Von hier geht es nur hinauf, oder man lässt los. */
  klettert: Kletterhalt | null;
  gang: Gang | null;
  schlupf: Schlupf | null;
  /** In diesem Ding steckt sie; null = in keinem. */
  drin: number | null;
  /** Sitzt im Flitzer, auch wenn ihn gerade eine Hand hält oder er durch die Luft fliegt. */
  fahrt: Fahrt | null;
  /** Sitzt auf der Kreatur. Der Ort ist dann der von ihr. */
  ritt: Ritt | null;
  /** Vorlauf: Der Sprung ist gewünscht. Nachsicht: Der Boden ist gerade erst weg. */
  sprungWunsch: number;
  nachsicht: number;
  sprungUnten: boolean;
  /** So lange liegt sie noch, nachdem eine Schockwelle sie umgeworfen oder das Alien sie geschleudert hat. */
  liegt: number;
  /**
   * Wer aus der Hand geschleudert wurde, kommt durch schnelles Drücken früher hoch (`rappleAuf`). `rest`: So viele Sekunden lassen sich noch
   * sparen. `um`: von wann der letzte Druck ist, der zählte. `null` = hier hilft kein Drücken.
   */
  aufrappeln: { rest: number; um: number; /** So viele waren es am Anfang; fehlt beim Wurf aus der Hand, dort gilt WURF. */ ganz?: number } | null;
  /** Schwimmt in der Badewanne: Mit dem großen Knopf zieht sie durch, im Takt wie beim Klettern. */
  schwimmt: Armzug | null;
  /** Unter Wasser im großen Aquarium (tauchen.ts). Nur `null`, wer draußen ist. */
  taucht: Tauchgang | null;
  /** Unterwegs nach oben oder hinaus (luftweg.ts). */
  luftweg: Luftweg | null;
  /** Auf den Blättern der Liane (blattsprung.ts). */
  blatt: Blattsprung | null;
  /** Zwischen den Ebenen des Lasernetzes (lasernetz.ts). */
  netz: Netzgang | null;
  /** Eben aus der Hand geschleudert und noch nirgends aufgekommen: Nur dann bleibt er an einer Wand kleben. */
  wurf: boolean;
  /** Hier hängt er an der Wand, kippt herunter und liegt danach davor, bis er wieder steht (wandkleben.ts). */
  klebt: Wandhalt | null;
  /** So lange klebt noch frische Farbe an den Sohlen: Damit rutscht man (eimer.ts). */
  glatt: number;
  /** So lange läuft sie schon gegen eine Öffnung, die nicht sofort zählt: eine in der Wand, die Erde unter einem Loch (einstieg.ts) oder im Rohr das Blech, wo es zum Farbeimer hinaufgeht. */
  drang: number;
  /**
   * Durch diesen Durchgang kam sie eben, und in diese Richtung (wie `winkel`) hält sie den Stick seitdem. Solange das so bleibt, geht sie dort nicht gleich wieder hinein, und am Kippfenster
   * bleibt sie stehen, statt vom Brett zu laufen. null: losgelassen oder umgelenkt.
   */
  haelt: { nr: number; winkel: number } | null;
}

/** Wie jemand im großen Aquarium unterwegs ist. */
export interface Tauchgang {
  /** So weit hat sich die Luftblase um den Kopf gebildet, 0 bis 1. */
  blase: number;
  /** An diesem großen Fisch hält er sich fest; dann ist der Fisch genau dort, wo er ist. */
  fisch: number | null;
  /** So lange (s) ist der große Knopf schon unten, 0: gar nicht. Wer ihn am Fisch nur kurz antippt, lässt los. Mehr als TAUCHEN.tippt wird nicht gezählt. */
  druck: number;
  /** So lange (s) zuckt er noch vom Stromschlag einer Qualle. */
  zuckt: number;
}
/** Ein großer Fisch im Aquarium. Ohne `reiter` und `los` zieht er seine Runde, und die rechnet jeder selbst (beckenleben.ts). `los`: von hier schwimmt er in `dauer` Sekunden zu ihr zurück. */
export interface FischStand { nr: number; reiter: MenschId | null; los: (Punkt3 & { seit: number; dauer: number }) | null }

/** `streift`: danebengedrückt, der Laser erwischt ihn. `zurueck`: zweimal hintereinander, es wirft ihn eine Ebene zurück. */
export type Netzwas = 'huscht' | 'streift' | 'zurueck';
/** Wo im Lasernetz jemand ist. Alle Zeiten in Sekunden. */
export interface Netzgang {
  /** Auf diesem Platz steht er oder von ihm kommt er; 0 ist der auf der Seite des Bads. */
  platz: number;
  /** Dorthin will er: 1 vom Bad weg, -1 zum Bad hin. */
  hin: 1 | -1;
  /** `steht`: wartet auf die Lücke. `huscht`: hindurch. `zuckt`: am Faden. `zurueck`: wird eine Ebene zurückgeworfen. */
  lage: 'steht' | 'huscht' | 'zuckt' | 'zurueck';
  /** Seit wann, und bei allem außer `steht`, wie lange es dauert. */
  seit: number;
  dauer: number;
  /** Danach geht es ohne Halt gleich durch die nächste. */
  weiter: boolean;
  /** So viele Treffer hintereinander; so oft ging es im Ganzen und so oft hintereinander daneben, und ob zuletzt zu spät statt zu früh. */
  folge: number;
  patzer: number;
  daneben: number;
  spaet: boolean;
}

/** `hopst`: aus der Ruhe Schwung geholt. `landet`: mit den Füßen im Blatt. */
export type Blattwas = 'landet' | 'schnellt' | 'hopst' | 'daneben' | 'rutscht';
/** Wo zwischen den Blättern jemand ist und wie sein Blatt gerade schwingt. Alle Zeiten in Sekunden. */
export interface Blattsprung {
  /** Auf diesem steht er oder zu diesem fliegt er; eins nach dem letzten ist der Wannenrand. */
  nr: number;
  /** `federt`: im Blatt. `schnellt`: Es wirft ihn gerade hinauf. `fliegt`, `rutscht`: in der Luft, zum nächsten oder eines tiefer. */
  lage: 'federt' | 'schnellt' | 'fliegt' | 'rutscht';
  /** Seit wann, und bei allem außer `federt`, wie lange es dauert. */
  seit: number;
  dauer: number;
  /** Beim Federn: so weit schwingt es (m), und wie schnell (je Sekunde). Beim Hinaufschnellen: von so tief unten. */
  wucht: number;
  schnell: number;
  /** Der Flug: von hier, mit so viel m/s hinauf; `ueber`: So weit geht er über das Ziel hinaus. */
  von: Punkt3;
  hoch: number;
  ueber: number;
  /** Schon gedrückt: Dorthin wirft es ihn, sobald es umkehrt. */
  hin: number | null;
  /** So viele Treffer hintereinander; so oft ging es im Ganzen und so oft hintereinander daneben, und ob zuletzt zu spät statt zu früh. */
  folge: number;
  patzer: number;
  daneben: number;
  spaet: boolean;
}
/** Eine Stelle an einer Wand: `x`, `z` auf ihrer Fläche, `y` so hoch wie seine Füße, `nx`, `nz` die Richtung in den Raum, ein Schritt lang. `pappe`: am Schuhkarton. */
export interface Wandhalt extends Punkt3 { nx: number; nz: number; pappe?: true }
/** Was ein Einschlag in der Wand hinterlässt, bis zum Ende der Runde. */
export interface Delle extends Wandhalt { um: number }

/**
 * Wo auf dem Weg durch die Luft jemand ist. `keim`: Daraus folgt alles, was zufällig aussieht, für Server und Gerät gleich.
 * `zielt`: Fadenkreuz `x`, `z` in Metern vom Ring, nach `laedt` Sekunden schießt sie wieder. Mit `gummi` zielt sie auf den Kaugummi im Loch (zielstelle in fliegerplatz.ts). `seil`: der `nr`-te Takt, `im` von `lang` Sekunden sind um, `druck` sagt, was
 * der Druck darin war, `patzer` zählt bis SEIL.patzer, `folge` die Treffer hintereinander, und `schwung` Meter bringt der letzte Zug noch (unter 0: Es rutscht).
 * `flug`: `nase` und `rollt` von -1 bis 1 (hoch, rechts), `draussen` schon durch das Loch; `loch`: Es ist da.
 */
export type Luftweg =
  | { art: 'zielt'; keim: number; seit: number; x: number; z: number; laedt: number; gummi?: true }
  | { art: 'seil'; keim: number; nr: number; im: number; lang: number; druck: 'sitzt' | 'daneben' | null; patzer: number; folge: number; schwung: number }
  | { art: 'flug'; seit: number; tempo: number; nase: number; rollt: number; draussen: boolean; loch: boolean };
/** Was von diesem Weg die ganze Runde betrifft; jeder sieht es. Zeiten in Sekunden seit Rundenbeginn. */
export interface Fliegerstand {
  /** Seit wann das Seil hängt; null: Es hat noch niemand getroffen. */
  seil: number | null;
  /** Ab wann wieder ein Papierflugzeug auf dem Brett steht; 0: Es stand immer da. */
  flugzeug: number;
  /** So oft lief der Motor vom Raumschiff schon. */
  fehlstarts: number;
  /** Seit wann das Schiff verrücktspielt: beim zweiten Mal hebt es ab (fehlstart.ts). Wo es wann ist, folgt allein aus dieser Zeit. */
  start: number | null;
  /** Seit wann das Loch im Rolltor ist. */
  loch: number | null;
  /** Seit wann es das Alien mit Kaugummi verstopft hat (waffen.ts); null: Es ist frei. */
  gummi: number | null;
  /** Je Brett (BRETTER): seit wann es knarrt und seit wann es kippt. */
  bretter: { knarrt: number | null; kippt: number | null }[];
}

/**
 * Der große Farbeimer in der Garage (eimer.ts). `steht`: oben auf dem Brett, bereit. `kippt`: Jemand hat ihn angestoßen, er kippt oder fällt. `liegt`: unten, in seiner Farbe. `winde`: Die Seilwinde
 * zieht den nächsten hinauf. `seit`: wann der letzte angestoßen wurde; daraus rechnen alle, wo er gerade ist. `mal`: der wievielte, davon hängt seine Farbe ab.
 */
export interface EimerStand { lage: 'steht' | 'kippt' | 'liegt' | 'winde'; seit: number | null; mal: number }

/** Die Badewanne: Wie weit ist sie übergelaufen (0 bis 1), und läuft der Hahn noch? Daraus folgen Wasserstand und Pfütze (wanne.ts). */
export interface Wannenstand { ueber: number; auf: boolean }
/** Was die Bewegung vom Bad wissen muss: wie hoch das Wasser steht, und wo gerade welches Boot treibt. */
export interface Badlage { pegel: number; boote: readonly (Flaeche & { treibt?: Punkt })[] }

/** Woran jemand gerade arbeitet. Ein Druck genügt; es endet, wenn er losläuft, fertig ist oder das Alien dazwischenkommt. */
export type TunZiel = { art: 'kasten'; nr: number } | { art: 'ausgang'; nr: number } | { art: 'pflanze'; nr: number } | { art: 'terrarium'; nr: 0 };

export interface Mensch extends Lauffigur {
  id: MenschId;
  sitz: number;
  /** 'frei' = hinter dem Gartentor, 'raus' = so oft gefangen, dass das Alien ihn in einem Einmachglas behält. Beide spielen nicht mehr mit. Im Garten zählt noch 'haus'. */
  ort: 'haus' | 'frei' | 'raus';
  tutAn: TunZiel | null;
  knack: Knack | null;
  /** Wie oft schon zurück in den Karton gesteckt. */
  faenge: number;
  /** So weit hat er sich aus der Hand schon losgezappelt, 0 bis 1. */
  zappeln: number;
  /** Wer eben aus dem Karton kam, blinkt: Das Alien greift durch ihn hindurch. */
  unangreifbarBis: number;
  /** Seit wann etwas über ihm ist, null = nichts. */
  deckungSeit: number | null;
  /** Lange genug in Deckung (MENSCH.untertauchen) oder unter dem Boden. Setzt runde.ts in jedem Takt; das Alien bekommt die Figur dann gar nicht. */
  verdeckt: boolean;
  /** In eine Lache getreten: So viele Tritte sind noch satt, 0 = sauber. */
  sohle: number;
  /** Nasse Füße, aus der Pfütze oder der Wanne: So viele Tritte sind noch zu sehen. */
  nass: number;
  /** Farbe aus dem Eimer an den Sohlen: so viele Tritte noch, und welche. */
  farbtritte: number;
  farbe: number;
  /** Der Eimer traf ihn: Bis dahin ist er selbst bunt (in `farbe`). */
  buntBis: number;
  /** So lange klingt nach, was er angestellt hat (Streich, Krachmacher): Eine Schallwelle findet ihn dann, auch wenn er steht. */
  lautBis: number;
  /** Seit er durch einen Ausgang die Hauswand hinter sich ließ; null = er ist drinnen. Setzt runde.ts, und eine kurze Weile danach weiß das Alien, wo er ist (GARTENWERTE.meldung). */
  draussenSeit: number | null;
  /** Seit wann er tanzt (tanz.ts). */
  tanzt: number | null;
}

// ---------------------------------------------------------------- Alien

export type AlienGeste =
  // `heben`: Es hält ein Ding hoch. `wehen`: Es hat eben etwas weggeweht. `schlagen`: Die Faust holt aus, saust herunter und liegt noch kurz da. `werfen`: Es hat eben einen Menschen geschleudert.
  | 'ruhig' | 'greifen' | 'tragen' | 'heben' | 'wehen' | 'fehlgriff' | 'schlagen' | 'werfen'
  // Es repariert etwas und ist so lange nicht da.
  | PflichtStufe;

/** Ein Tippen auf eine Stelle: Die Hand schießt hin und packt zu. */
export interface Griff extends Punkt {
  /** Stand beim Tippen jemand Sichtbares dicht dabei, gilt der Griff ihm, und die Hand läuft ihm nach. */
  mensch: MenschId | null;
  /** Oder er gilt der ausgebüxten Kreatur. */
  kreatur?: boolean;
  seit: number;
}

/** So weit ist sie: wellenweite() in horchen.ts. */
export interface Welle extends Punkt { seit: number }

export interface Alien {
  /** Das wievielte, ab 0. Ab sechs Plätzen sind es zwei (aliensFuer in werte.ts). */
  nr: number;
  sitz: number;
  hand: Punkt3;
  /** Wohin der Spieler zeigt. Die Höhe bestimmt alien-hand.ts aus der Fläche darunter. Schreibt runde.ts. */
  handZiel: Punkt;
  /** Bestellt, aber die Hand ist noch unterwegs. */
  griff: Griff | null;
  /** Dort soll sie abstellen oder loslassen, was sie gerade hält. */
  ablage: (Punkt & { seit: number }) | null;
  /** Die Hand senkt sich, zugepackt ist noch nichts. Gilt es einem Menschen, wandert die Stelle ihm ein Stück nach. `ding`: Das will sie bewegen. */
  anlauf: (Punkt3 & { seit: number; dauer: number; ding: number | null; mensch: MenschId | null }) | null;
  traegt: { id: MenschId; seit: number } | null;
  /** Das Ding in der Hand. Bis es abgestellt ist, fängt sie niemanden. */
  haelt: { nr: number; seit: number } | null;
  /** Der Flitzer in der Hand. Sitzt jemand darin, steht der zugleich in `traegt`. */
  flitzer: { seit: number } | null;
  /** Die Waffe in der Hand (waffen.ts). Auch damit fängt sie niemanden, und sie behält sie, während sie damit zumacht. */
  waffe: { art: WaffenArt; seit: number } | null;
  /** Die ausgebüxte Kreatur zappelt in der Hand (kreatur.ts). */
  kreatur: { seit: number } | null;
  /** Die Faust holt aus; am Ende von `dauer` schlägt sie genau hier ein. */
  schlag: (Punkt3 & { seit: number; dauer: number }) | null;
  /** Restsekunden bis zum nächsten Griff, bis zum nächsten Schlag und bis zum nächsten Horchen. */
  griffPause: number;
  schlagPause: number;
  horchPause: number;
  /** Eine Schallwelle läuft über den Boden, seit `seit` von hier aus; kurz nach dem Klopfen liegt das noch in der Zukunft. */
  horcht: Welle | null;
  fehlgriffBis: number;
  /** Der Farbeimer traf seine Hand: So lange klebt ihm noch Farbe am Rand der Augen. */
  bekleckst: { seit: number; farbe: number } | null;
  wehtBis: number;
  /** Der letzte Wurf und seine Richtung (Länge 1). */
  wurf: (Punkt & { seit: number }) | null;
  /** So lange liegt die Faust nach dem Schlag noch da. */
  schlagBis: number;
  /** Es ist beim Reparieren; null, solange es im Haus unterwegs ist. Schreibt allein pflicht.ts, gefragt wird über istWeg(). */
  pflicht: Pflicht | null;
}

// ---------------------------------------------------------------- Pannen

/** Womit das Alien einen offenen Ausgang wieder zumacht, je Ausgang eine (WAFFE_FUER in arena.ts). Auch das ist ein Minispiel, aber keine Panne. */
export type WaffenArt = 'magnet' | 'frost' | 'nagler' | 'schweiss' | 'schaum' | 'netz' | 'pfropfen' | 'schwerkraft' | 'harpune' | 'kaugummi' | 'harz' | 'dornen' | 'biber' | 'algen' | 'faden';
/** Jede Panne hat ihr eigenes Minispiel. Wie sie stört, steht in werte.ts (STOERT, PANNE). */
export type Pannenart = 'kessel' | 'fliege' | 'suppe' | 'kabel' | 'socken' | 'rohr' | 'muell' | 'katze' | 'teller' | 'buecher' | 'lampe' | 'schalter' | 'fernseher' | 'motor' | 'wanne' | 'heizung' | 'planet';
export type SpielArt = Pannenart | WaffenArt;
/** Was Töne macht, wenn man darauftritt (krach.ts). */
export type KrachArt = 'ente' | 'diele' | 'glocke' | 'folie' | 'kruemel' | 'dosen' | 'klavier' | 'murmeln';
/**
 * dunkel: kleiner Lichtkreis · spurlos: keine Fußspuren · taub: kein Horchen · zaeh: jede Pause der Hand dauert länger · langsam: Die Hand
 * kommt schlecht voran · faustlos: kein Schlag.
 */
export type Stoerung = 'dunkel' | 'spurlos' | 'taub' | 'zaeh' | 'langsam' | 'faustlos';
export interface Panne { spiel: Pannenart; seit: number }
/** Das Alien geht hin, repariert (Minispiel) und kommt wieder. Wann es losgeht, entscheidet es selbst. */
export type PflichtStufe = 'geht' | 'weg' | 'kommt';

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
  /** Was das Alien beim Weggehen über die Menschen wusste. */
  stand: MenschStand[];
  /** War das Loch vom Anfang beim Weggehen noch offen? Ob es inzwischen zu ist, sieht es erst, wenn es zurück ist. */
  startloch: boolean;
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
/** Himmelsrichtung im Rohrfeld: 0 oben, 1 rechts, 2 unten, 3 links. */
export type Himmel = 0 | 1 | 2 | 3;
/** Ein Rohrstück im 3 × 3 Felder großen Kasten. Richtig verbindet es `ein` mit `aus`; `dreh`: So viele Vierteldrehungen im Uhrzeigersinn steht es daneben. */
export interface Rohrstueck { spalte: number; zeile: number; ein: Himmel; aus: Himmel; dreh: number }
/** Der Reihe nach vom Hahn bis zum Ausguss. `voll`: So viele Stücke sind schon verbunden; darin läuft Wasser, und sie drehen sich nicht mehr. */
export interface RohrAufgabe { art: 'rohr'; teile: Rohrstueck[]; voll: number }
export type Sorte = 'glas' | 'papier';
export interface Abfall { sorte: Sorte; /** Aussehen, 0 bis 2. */ form: number }
/** `glasLinks`: So stehen die Tonnen jetzt. Bis `tauschtBis` wechseln sie die Plätze. */
export interface MuellAufgabe { art: 'muell'; stuecke: Abfall[]; getan: number; glasLinks: boolean; tauschtBis: number }
/** Wo der Napf steht: Winkel neben „geradeaus“ in Bogenmaß, und wie weit weg (0 bis 1, nur fürs Bild). */
export interface Napf { winkel: number; weite: number }
export interface KatzeAufgabe { art: 'katze'; naepfe: Napf[]; treffer: number }
/**
 * Teller auf Stäben. Gerechnet wird in Spielzeit, die nach einem Fehler stillsteht: `stand` war sie zur Serverzeit `ab`, ab dann läuft sie.
 * `faellt`: in Spielzeit, je Teller. `schwung`: So lange hält der nächste Stoß, der Reihe nach. `ziel`: So lange muss man durchhalten.
 */
export interface TellerAufgabe { art: 'teller'; ab: number; stand: number; ziel: number; faellt: number[]; schwung: number[]; gestossen: number }
/** `x`: Mitte, 0 bis 1 der Breite. `landet`: Serverzeit. */
export interface Buch { x: number; landet: number }
/** `korb`: die letzten Stellungen des Korbs, jeweils [Serverzeit, x]. Verpasste Bücher kommen hinten noch einmal. */
export interface BuecherAufgabe { art: 'buecher'; plan: Buch[]; dran: number; gefangen: number; korb: [um: number, x: number][]; /** Bis dahin hängt nach einem verpassten alles still in der Luft. */ steht: number }
/** Wo die Sicherungen im Dunkeln liegen, 0 bis 1: `lang` entlang der langen Seite des Bildes, `kurz` entlang der kurzen. */
/** Vier Schalter; jeder legt seine Nachbarn mit um. */
export interface SchalterAufgabe { art: 'schalter'; an: boolean[] }
/** Jemand hat den Fernseher angemacht: ein Druck auf den Ausknopf, mehr nicht. */
export interface FernseherAufgabe { art: 'fernseher'; an: boolean }
/**
 * Der Motor vom Raumschiff läuft: Seine Stecker müssen heraus, jeder aber nur, während er nicht funkt. Jeder funkt in seinem eigenen Takt (Sekunden); `start` ist
 * der Anteil davon, bei dem er zur Serverzeit `ab` stand.
 */
export interface MotorAufgabe { art: 'motor'; ab: number; stecker: { takt: number; start: number }[]; raus: boolean[] }
/** Die Badewanne läuft über. `plan`: der Reihe nach, an welchem Griff man drehen muss, 0 links, 1 rechts; `dran`: So viele sind schon zu. `ab`: Serverzeit, zu der es anfing. */
export interface WanneAufgabe { art: 'wanne'; ab: number; plan: number[]; dran: number }
/** Der Kessel überheizt das Haus. `rohre`: So hoch steht das Wasser in jedem Steigrohr, von links nach rechts; zwischen je zweien sitzt ein Ventil. */
export interface HeizungAufgabe { art: 'heizung'; rohre: number[] }
/**
 * Die Inkursion über dem kleinen Planeten: Die Zeit muss zurück. `weit`: so viele Umdrehungen sind zurückgedreht, `stand`: bis zu dieser Serverzeit ist gerechnet, `gut`: Da ging es
 * zuletzt rückwärts. `winkel`: Dort war der Finger zuletzt, im Uhrzeigersinn gemessen. `frei`: so viele Umdrehungen werden gerade höchstens noch angenommen, `um`: seit wann.
 */
export interface PlanetAufgabe { art: 'planet'; weit: number; stand: number; gut: number; winkel: number | null; frei: number; um: number }
/**
 * Die Waffen. Alle Stellen liegen in einem Feld von 0 bis 1, x nach rechts und y nach unten; gezielt wird immer auf eine Stelle darin. Was sich bewegt, ist aus `ab`
 * und der Serverzeit zu rechnen, `start` ist der Anteil seines Takts zu Beginn. Wie jede spielt, steht in spiele/waffen/.
 */
export interface MagnetAufgabe { art: 'magnet'; ab: number; platten: { versatz: number; takt: number; start: number }[]; treffer: number }
/** `eis`: je Feld der Scheibe, seit wann es gefroren ist. `strahl`: Dort traf er zuletzt auf. */
export interface FrostAufgabe { art: 'frost'; eis: (number | null)[]; strahl: { x: number; y: number; um: number } | null }
/** `reihe`: In dieser Folge kommen die Ecken dran. */
export interface NaglerAufgabe { art: 'nagler'; ab: number; start: number; reihe: number[]; drin: number }
/** `bogen`: Phasen der Naht. `weit`: Anteil, der schon dicht ist. */
export interface SchweissAufgabe { art: 'schweiss'; bogen: number[]; weit: number; um: number | null }
/** `auf`: So lange nach `ab` bricht es auf. `gross`: So viele Kleckse braucht es. */
export interface SchaumAufgabe { art: 'schaum'; ab: number; loecher: { x: number; y: number; auf: number; gross: number }[]; voll: number[] }
/** `reihe`: Nummern der Haken, je zwei hintereinander halten einen Faden. */
export interface NetzAufgabe { art: 'netz'; wind: number; reihe: number[]; fest: number }
export interface PfropfenAufgabe { art: 'pfropfen'; ab: number; start: number; drin: number }
export interface SchwerkraftAufgabe { art: 'schwerkraft'; ab: number; start: number; weg: boolean[]; haelt: { nr: number; um: number } | null }
/** `takte`: So lange ist der Deckel bei jedem Wurf in der Luft, danach geht es von vorn los. `stellen`: Dorthin sollen die Saugnäpfe, der Reihe nach. `landet`: Dann ist der letzte da, der traf. */
export interface HarpuneAufgabe { art: 'harpune'; ab: number; takte: number[]; stellen: { x: number; y: number }[]; fest: number; landet: number | null }
/**
 * `loecher`: Halbmesser `r`, und `voll`, welche schon zu sind. `seit`: Seitdem bläst er. `letzte`: was aus der letzten Blase wurde: Sie sitzt, fällt hindurch, platzt oder prallt
 * neben dem Loch ab. `geplatzt`: So viele platzten von allein, weil niemand losließ.
 */
export interface KaugummiAufgabe {
  art: 'kaugummi'; loecher: { x: number; y: number; r: number }[]; voll: boolean[]; seit: number | null; geplatzt: number;
  letzte: { x: number; y: number; r: number; um: number; wie: 'sitzt' | 'durch' | 'platzt' | 'daneben' } | null;
}
/** Die Harzspritze am Astloch: `reihe`: In dieser Folge kommen die Stellen am Rand dran. Dazwischen schaut das Eichhörnchen heraus und leckt frisches Harz gleich wieder ab. */
export interface HarzAufgabe { art: 'harz'; ab: number; start: number; reihe: number[]; drin: number }
/** Der Dornenwerfer an der Schneise. `ranken`: Knoten für Knoten von links nach rechts, der letzte ist die Spitze; der nächste muss in ihrer Reichweite liegen und nicht in der `glut`. */
export interface DornenAufgabe { art: 'dornen'; glut: { x: number; y: number; r: number }[]; ranken: { x: number; y: number }[] }
/** Die Stammkanone am Damm. Je Reihe treibt eine Lücke hin und her, von unten nach oben zu füllen. `landet`: Dann ist der letzte Stamm da, der traf. */
export interface BiberAufgabe { art: 'biber'; ab: number; reihen: { takt: number; start: number }[]; fest: number; landet: number | null }
/** Der Algenwerfer am Filter. `saeulen`: So steigen die Blasen unter jedem Schlitz. `strom`: wo die Strömung in ihrem Hin und Her anfing. `zu`: welche Schlitze zuwachsen. `landet`: Dann ist die letzte Spore oben. */
export interface AlgenAufgabe { art: 'algen'; ab: number; saeulen: { takt: number; start: number }[]; strom: number; zu: boolean[]; landet: number | null }
/** Fünf Ösen kreisen am Rand vom Wurmloch, genäht wird immer in die übernächste: Am Ende ist der Faden ein Stern. `naht`: so viele Stiche sitzen. */
export interface FadenAufgabe { art: 'faden'; ab: number; takt: number; start: number; naht: number; landet: number | null }
export type Waffenaufgabe = FadenAufgabe | AlgenAufgabe | HarzAufgabe | DornenAufgabe | BiberAufgabe | MagnetAufgabe | FrostAufgabe | NaglerAufgabe | SchweissAufgabe | SchaumAufgabe | NetzAufgabe | PfropfenAufgabe | SchwerkraftAufgabe | HarpuneAufgabe | KaugummiAufgabe;
export interface LampeAufgabe { art: 'lampe'; sicherungen: { lang: number; kurz: number }[]; drin: boolean[] }
/** Diese Aufgaben gehen ganz ans Gerät; es rechnet mit denselben Regeln voraus. Bei den fünf alten sieht es nur, was `SpielSicht` nennt. */
export type OffeneAufgabe = RohrAufgabe | MuellAufgabe | KatzeAufgabe | TellerAufgabe | BuecherAufgabe | LampeAufgabe | SchalterAufgabe | FernseherAufgabe | MotorAufgabe | WanneAufgabe | HeizungAufgabe | PlanetAufgabe | Waffenaufgabe;
export type Spielaufgabe = KesselAufgabe | FliegeAufgabe | SuppeAufgabe | KabelAufgabe | SockenAufgabe | OffeneAufgabe;

/** Alle Waffen bedient man gleich: dorthin gezielt und geschossen. Wer einen Strahl führt, schickt so einen Zug nach dem anderen, solange der Finger unten ist; wer etwas festhält oder aufbläst, einen beim Drücken und einen beim Loslassen. */
export type Waffenzug = { [W in WaffenArt]: { spiel: W; x: number; y: number; um: number } }[WaffenArt];
/**
 * Ein Zug im Minispiel. Das Spiel steht dabei, damit ein Nachzügler nicht im nächsten Spiel landet. `um`, wo es auf den Augenblick ankommt:
 * die Serverzeit auf dem Bildschirm, wie bei KnackZug.
 */
export type SpielZug =
  | Waffenzug
  /** Finger auf dem Kessel (es fließt) oder losgelassen. */
  | { spiel: 'kessel'; haelt: boolean }
  /** Dorthin geschlagen, im Feld von 0 bis 1. */
  | { spiel: 'fliege'; x: number; y: number }
  /** Stellung des Löffels in Bogenmaß, -PI bis PI, etwa 10- bis 20-mal je Sekunde. */
  | { spiel: 'suppe'; winkel: number }
  | { spiel: 'kabel'; kabel: number; stecker: number }
  /** Zwei Stellen in der Liste der Socken. */
  | { spiel: 'socken'; a: number; b: number }
  /** Dieses Stück eine Vierteldrehung im Uhrzeigersinn. */
  | { spiel: 'rohr'; teil: number }
  | { spiel: 'muell'; seite: Seite; um: number }
  /** Dorthin geschossen, Bogenmaß neben „geradeaus“, rechts ist positiv. */
  | { spiel: 'katze'; winkel: number }
  | { spiel: 'teller'; teller: number; um: number }
  /** Mitte des Korbs, 0 bis 1. */
  | { spiel: 'buecher'; x: number; um: number }
  /** Diese Sicherung gedrückt, während das Licht hier lag. */
  | { spiel: 'lampe'; nr: number; lang: number; kurz: number }
  | { spiel: 'schalter'; nr: number }
  /** Auf den Ausknopf. */
  | { spiel: 'fernseher' }
  /** An diesem Stecker gezogen. */
  | { spiel: 'motor'; stecker: number; um: number }
  /** An diesem Griff gedreht, 0 links, 1 rechts. */
  | { spiel: 'wanne'; griff: number }
  /** Dieses Ventil aufgedreht, das zwischen dem Rohr mit derselben Nummer und dem nächsten. */
  | { spiel: 'heizung'; ventil: number }
  /** Wo der Finger am Zeitring liegt, Bogenmaß -PI bis PI, im Uhrzeigersinn wie auf dem Bildschirm; etwa 10- bis 20-mal je Sekunde, solange er liegt. */
  | { spiel: 'planet'; winkel: number };

// ---------------------------------------------------------------- Ausgang

/** `geteilt`: Die einen sind entkommen, die anderen hat das Alien behalten. */
export type Endgrund = 'entkommen' | 'zeitUm' | 'dreimalGefangen' | 'geteilt' | 'abgebrochen';
/** `unentschieden`: Genau die Hälfte ist frei. `null` heißt abgebrochen. */
export interface Ergebnis { sieger: 'menschen' | 'alien' | 'unentschieden' | null; grund: Endgrund }

// ---------------------------------------------------------------- Welt

/** Der ganze Zustand einer Runde. Verlässt den Server NIE; hinaus geht nur, was sicht.ts daraus macht. */
export interface Welt {
  takt: number;
  /** Sekunden seit Rundenbeginn. */
  zeit: number;
  uhr: Uhr;
  menschen: Mensch[];
  aliens: Alien[];
  /**
   * Das, um das es gerade geht: Jeder Regelteil, der ein Alien führt, läuft einmal je Alien, und runde.ts stellt es vorher hier ein. So muss keiner von ihnen
   * wissen, wie viele es sind. Wer nach allen fragt, nimmt `aliens`. Zwischen den Aufrufen steht hier das erste.
   */
  alien: Alien;
  /** Was im Haus gerade nicht geht. Stört nur die Aliens, alle zugleich, und bleibt, bis eines hingeht. Schreiben pflicht.ts und streich.ts. */
  pannen: Panne[];
  /** Je Eintrag in DURCHGAENGE, KAESTEN und DINGE einer, in derselben Reihenfolge. */
  durchgaenge: DurchgangStand[];
  kaesten: KastenStand[];
  schluessel: Schluessel;
  /** Für jeden Ausgang, der diese Runde aufgeht, eines. */
  werkzeuge: WerkzeugStand[];
  dinge: DingStand[];
  /** Je offenem Ausgang eine, womit das Alien ihn wieder zumacht. */
  waffen: WaffeStand[];
  /** null: In dieser Runde gibt es keinen, etwa beim Üben. */
  flitzer: Flitzer | null;
  /** In der Reihenfolge, in der sie jemand begann. */
  streiche: StreichStand[];
  dach: Dachstand;
  wanne: Wannenstand;
  eimer: EimerStand;
  pflanze: PflanzeStand;
  post: PostStand;
  flieger: Fliegerstand;
  damm: Dammstand;
  terrarium: TerrariumStand;
  kreatur: Kreatur;
  /** Die großen Fische im Aquarium, je einer, in der Reihenfolge ihrer Nummern. */
  fische: FischStand[];
  /** In der Reihenfolge der Schläge. */
  krater: Krater[];
  /** In der Reihenfolge der Einschläge, höchstens WURF.dellen. */
  dellen: Delle[];
  /** Feste Zahl von Plätzen (SPUR.plaetze), der älteste Abdruck wird überschrieben. */
  spuren: (Spur | null)[];
  /** Sobald es steht, ist die Runde nach diesem Takt zu Ende. */
  ergebnis: Ergebnis | null;
}

// ---------------------------------------------------------------- Aktionen

export type MenschAktion =
  /**
   * Laufrichtung, Länge höchstens 1, und ob der Sprungknopf unten ist. Halb gedrückt ist geschlichen. Mit `folge` (Geräte):
   * genau ein Takt Weg je Nachricht, bestätigt über Sicht.ich.ack. Ohne `folge` (Bots): gilt bis zur nächsten.
   */
  | { art: 'laufen'; x: number; z: number; springen: boolean; zieht?: boolean; folge?: number }
  /** Der große Knopf: knacken, hindurch, etwas anstellen, in den Flitzer steigen und wieder heraus. Ein Druck genügt. */
  | { art: 'tun' }
  /** Vom Riegel ablassen, ohne einen Schritt zu tun. Ab da ist man still; was geschafft ist, bleibt. */
  | { art: 'lassen' }
  /** In der Hand im Takt gedrückt (tun.ts, zappeltakt). `um` wie bei KnackZug: Gewertet wird, was man sah. */
  | { art: 'zappeln'; um: number }
  /** Lostanzen, und noch einmal: aufhören (tanz.ts). Dabei schaut er in die Richtung `winkel`: zu dem, der ihn spielt, denn von hinten sähe man es kaum. */
  | { art: 'tanzen'; winkel: number }
  /** Ein Zug im Knackspiel. `nr` zählt das Gerät hoch (Sicht: ich.knack.nr); jede Nummer gilt nur einmal. */
  | { art: 'knack'; nr: number; zug: KnackZug };

export type AlienAktion =
  /** Wohin die Hand soll. */
  | { art: 'hand'; x: number; z: number }
  /**
   * Einmal tippen genügt, gehalten wird nichts. Mit leerer Hand: dorthin und zupacken. Mit voller Hand: dorthin und loslassen; über dem
   * Schuhkarton lässt sie einen Menschen von allein los.
   */
  | { art: 'greifen'; x: number; z: number }
  /** Mit der Faust auf den Boden, dort, wo die Hand gerade ist. */
  | { art: 'schlag' }
  /** Wen sie trägt, schleudert sie weg, und den Flitzer auch: auf den nächsten anderen, den sie sieht, sonst dorthin, wohin sie gerade will. */
  | { art: 'werfen' }
  /** Auf den Boden klopfen und lauschen, wer sich verrät. Geht auch mit voller Hand. */
  | { art: 'horchen' }
  /** Hingehen und diese Panne beheben. */
  | { art: 'reparieren'; spiel: Pannenart }
  /** Mit der Waffe in der Hand vor ihrem offenen Ausgang: anlegen. */
  | { art: 'zumachen' }
  /** Mitten im Reparieren aufhören und zurück ins Haus. Die Panne bleibt. */
  | { art: 'aufhoeren' }
  /** Ein Zug im Minispiel. `nr` zählt das Gerät hoch, je Spiel ab 1 (Sicht: pflicht.eigen.nr); jede Nummer gilt nur einmal. */
  | { art: 'spiel'; nr: number; zug: SpielZug };

export type Aktion = MenschAktion | AlienAktion;

// ---------------------------------------------------------------- Ereignisse

/**
 * Einmalige Vorfälle für Klang, Anzeige und Bewegung. Wer welches bekommt, steht NICHT hier und nicht beim Melden, sondern
 * allein in sicht.ts (EREIGNIS_FUER).
 */
export type EreignisInhalt =
  | ({ art: 'griffAnlauf'; dauer: number } & Punkt3)
  /** `ranken`: Sie hat in eine Hecke gegriffen und hängt darin fest. */
  | ({ art: 'fehlgriff'; ranken: boolean } & Punkt3)
  | ({ art: 'gegriffen'; mensch: MenschId } & Punkt3)
  | ({ art: 'entwischt'; mensch: MenschId; grund: 'gezappelt' | 'losgelassen' } & Punkt3)
  /** Zurück im Karton. `zugeklebt`: Ab jetzt gilt ein anderer Weg hinaus. */
  | { art: 'imKarton'; mensch: MenschId; faenge: number; zugeklebt: boolean }
  /** Zum letzten Mal gefangen: Das Alien behält ihn. Kommt gleich nach seinem `imKarton`. */
  | { art: 'behalten'; mensch: MenschId }
  /** Hochgehoben, abgestellt, weggeweht. Der Ort ist bei `dingHin`, wo es jetzt steht, sonst, wo es war. */
  | ({ art: 'dingHoch'; ding: number } & Punkt3)
  | ({ art: 'dingHin'; ding: number } & Punkt3)
  | ({ art: 'dingWeg'; ding: number } & Punkt3)
  | ({ art: 'sprung'; mensch: MenschId } & Punkt3)
  /** `hoehe`: So tief ging es, gemessen vom Absprung. `wucht` und `wand` nur bei einem, den das Alien schlug oder schleuderte (Aufprall in bewegung.ts). */
  | ({ art: 'landung'; mensch: MenschId; hoehe: number; wucht?: number; wand?: Punkt } & Punkt3)
  /** Jemand schlüpft in ein Versteck oder heraus. Der Ort liegt immer davor, dort sieht ihn das Alien. */
  | ({ art: 'schlupf'; mensch: MenschId; ding: number; raus: boolean } & Punkt3)
  /** Jemand geht hindurch. `gelaufen`: Er lief einfach hinein, das weiß sein Gerät schon vorher. Fehlt es, hat ein Regelteil ihn losgeschickt, etwa weil der Ausgang eben aufging. */
  | ({ art: 'durchgang'; mensch: MenschId; durchgang: number; rueck: boolean; gelaufen?: true } & Punkt3)
  /** Ein guter oder falscher Zug im Knackspiel. */
  | ({ art: 'knackZug'; mensch: MenschId; gut: boolean } & Punkt3)
  /** Ein Riegel ist auf; `rest` sind an diesem Kästchen oder Ausgang noch zu. */
  | ({ art: 'riegel'; mensch: MenschId; rest: number } & Punkt3)
  /** Ein Kästchen ist offen; `fehlen` sind noch zu holen. Unter 0: einer mehr als nötig. */
  | ({ art: 'schluessel'; mensch: MenschId; kasten: number; fehlen: number } & Punkt3)
  /** Jemand hat das Werkzeug an seinem Ausgang angesetzt. */
  | ({ art: 'angesetzt'; mensch: MenschId; durchgang: number } & Punkt3)
  | ({ art: 'ausgangOffen'; durchgang: number } & Punkt3)
  /** Nur für die Menschen: Einer hat nachgesehen, ob es hier diese Runde hinausgeht. */
  | ({ art: 'entdeckt'; mensch: MenschId; durchgang: number; moeglich: boolean } & Punkt3)
  /** Nur für die Menschen: Da liegt ein Werkzeug. */
  | ({ art: 'werkzeugGesehen'; mensch: MenschId; werkzeug: WerkzeugArt } & Punkt3)
  /** Mitgenommen. Ab jetzt haben es alle. */
  | ({ art: 'werkzeug'; mensch: MenschId; werkzeug: WerkzeugArt } & Punkt3)
  /** In eine Lache getreten: Ab jetzt sind die Abdrücke satt. */
  | ({ art: 'bekleckst'; mensch: MenschId; farbe: number } & Punkt3)
  /** Es klopft auf den Boden; gleich läuft von hier eine Schallwelle los. */
  | ({ art: 'horchen' } & Punkt3)
  /** Die Welle fand jemanden, der sich gerade bewegte oder Lärm machte. `unten`: Er steckt im Tunnel, der Boden bebt über ihm. */
  | ({ art: 'echo'; mensch: MenschId; unten: boolean } & Punkt3)
  /** Jemand stemmte von unten weg, was auf einem Loch im Boden lag. Das hört jeder, und jeder weiß, wo. */
  | ({ art: 'aufgestemmt'; mensch: MenschId; durchgang: number } & Punkt3)
  /** Alle sind aus dem Schuhkarton gelaufen: Das Startloch ist zu. */
  | ({ art: 'zugeklebt' } & Punkt3)
  /** Jemand ist auf etwas getreten, das Töne macht. `stelle`: seine Nummer in KRACHMACHER. */
  | ({ art: 'krach'; stelle: number; mensch: MenschId } & Punkt3)
  /** Er steckt schon zu lange im selben Gras, Busch oder Heckengang. */
  | ({ art: 'raschelt'; mensch: MenschId } & Punkt3)
  /** Nur für das Alien: Aus dieser von acht Richtungen kam es, gemessen von seiner Hand. Mehr hört es nicht heraus. */
  | { art: 'laerm'; richtung: number }
  /** Nur für das Alien und ohne Ort: Irgendwo ging am Schloss etwas schief. Ein guter Augenblick zum Horchen. */
  | { art: 'scheppern' }
  /** Jemand hat eben die Hauswand hinter sich gelassen. Das hört jeder, je Ausbruch einmal. */
  | ({ art: 'ausbruch'; mensch: MenschId; durchgang: number; mitMomo?: true } & Punkt3)
  /** Durch dieses Gartentor, und damit frei. -1 (DARUEBER): im Papierflugzeug über den Zaun oder auf einem der drei Wege aus dem Wildgarten; welcher es war, sagt der `ausbruch` davor. Kleiner: auf der Kreatur aus dieser Öffnung (rittausgangVon in ritt.ts). */
  | { art: 'entkommen'; mensch: MenschId; tor: number; /** Auf dem Rücken der Kreatur. */ mitMomo?: true }
  /** Die Hakenkanone hat geschossen; der Ort ist der Einschlag an der Decke. Trifft sie, hängt dort ab jetzt das Seil. `gummi`: am Rolltor, auf den Kaugummi. */
  | ({ art: 'haken'; mensch: MenschId; trifft: boolean; gummi?: true } & Punkt3)
  /** Der Haken hat den Kaugummi im Loch getroffen, und er platzt: Der Weg durch die Luft ist wieder frei. */
  | ({ art: 'geplatzt' } & Punkt3)
  /** Am Seil zum dritten Mal verfehlt. Das hört jeder, und das Alien weiß, wo. */
  | ({ art: 'seilkrach'; mensch: MenschId } & Punkt3)
  /** Das Papierflugzeug hebt ab. Das erfährt jeder, aber nur dieses eine Mal, wo. */
  | ({ art: 'abflug'; mensch: MenschId } & Punkt3)
  /** Gegen Wand oder Möbel geflogen; das Flugzeug ist hin. `wand`: von dort weg, ein Schritt lang. */
  | ({ art: 'absturz'; mensch: MenschId; wucht: number; wand: Punkt } & Punkt3)
  /** Weich aufgekommen. Zu Fuß geht es weiter. */
  | ({ art: 'gelandet'; mensch: MenschId } & Punkt3)
  /** Das Raumschiff spielt verrückt, gleich hebt es ab. Und jetzt ist es ins Rolltor gekracht: Der Ort ist die Mitte vom Loch. */
  | ({ art: 'fehlstart' } & Punkt3)
  | ({ art: 'loch' } & Punkt3)
  /** Eines der Bretter unter dem Dach (BRETTER) gibt gleich nach, und jetzt kippt es. */
  | ({ art: 'knarrt'; brett: number } & Punkt3)
  | ({ art: 'kippt'; brett: number } & Punkt3)
  /** Die Faust holt aus, und sie schlägt ein. `dinge`: Das ging dabei kaputt. */
  | ({ art: 'schlagAnlauf'; dauer: number } & Punkt3)
  | ({ art: 'schlag'; dinge: number[] } & Punkt3)
  /** Das Alien schleudert ihn aus der Hand. Wen er dabei umreißt, sagt danach `geworfen`. */
  | ({ art: 'geschleudert'; mensch: MenschId } & Punkt3)
  /** Die Schockwelle oder jemand, der angeflogen kommt, wirft ihn um. */
  | ({ art: 'geworfen'; mensch: MenschId } & Punkt3)
  /** Jemand steigt in den Flitzer oder heraus. */
  | ({ art: 'einsteigen'; mensch: MenschId } & Punkt3)
  | ({ art: 'aussteigen'; mensch: MenschId } & Punkt3)
  /** Der Fahrer ist gegen etwas gefahren und hat dabei so viele m/s verloren. */
  | ({ art: 'rumms'; mensch: MenschId; wucht: number } & Punkt3)
  /** Eine Hand hat den Flitzer hochgehoben oder schleudert ihn weg. Wer darin sitzt, ist mit dabei. */
  | ({ art: 'flitzerHoch'; mensch: MenschId | null } & Punkt3)
  | ({ art: 'flitzerWurf'; mensch: MenschId | null } & Punkt3)
  /** Ohne jemanden am Steuer kommt er auf oder prallt irgendwo dagegen. `mensch`: Den wirft es dabei heraus. */
  | ({ art: 'flitzerKracht'; mensch: MenschId | null; wucht: number } & Punkt3)
  /** Draußen brauchte es keiner mehr, oder jemand ist damit entkommen: Jetzt steht es wieder an seinem Platz im Haus. */
  | ({ art: 'flitzerHeim' } & Punkt3)
  /** Am Terrarium ging etwas daneben: Es quietscht, schabt oder klingelt, und die Aufgabe fängt von vorn an. `was`: welche. Die Richtung hört jedes Alien (`laerm`). */
  | ({ art: 'terrariumLaerm'; mensch: MenschId; was: TerrariumArt } & Punkt3)
  /** Nur für die Menschen: Der Deckel ist auf, und das Alien weiß von nichts. */
  | ({ art: 'befreit'; mensch: MenschId } & Punkt3)
  /** Jetzt trippelt sie durchs Haus. Ab hier hört das Alien nur noch sie. */
  | ({ art: 'kreaturLos' } & Punkt3)
  /** Ein Geräusch an ihrer Stelle, solange sie frei ist, immer wieder. `flitzt`: Sie erschrickt und rennt. */
  | ({ art: 'kreaturLaut'; flitzt: boolean } & Punkt3)
  | ({ art: 'kreaturGefangen' } & Punkt3)
  /** Jemand reitet auf ihr. `auf`: springt auf, `ab`: steigt ab, `wirft`: Hand oder Faust haben ihn heruntergeholt. Der Rest kommt von ihrem Weg (Rittwas in ritt.ts). */
  | ({ art: 'ritt'; was: 'auf' | 'ab' | 'wirft' | Rittwas; mensch: MenschId; wucht: number } & Punkt3)
  /** Zurück im Terrarium, der Deckel ist zu. */
  | { art: 'kreaturDaheim' }
  /** Ein Mensch macht sich an einer Sabotage zu schaffen; die `panne` dazu kommt erst mit dem Einschlag (STREICH.ablauf). `stelle`: ihre Nummer in STREICHE. */
  | ({ art: 'streich'; stelle: number; mensch: MenschId } & Punkt3)
  /** In die Badewanne gefallen (`hinein`) oder beim Schwimmen aus dem Takt gekommen. */
  | ({ art: 'platsch'; mensch: MenschId; laut: boolean; hinein: boolean } & Punkt3)
  /** Auf den Blättern der Liane. `schnellt`: getroffen, das `folge`-te Mal hintereinander, `genau`: so gut, dass es eines überspringt. `daneben` klatscht laut, `rutscht`: zweimal daneben. */
  | ({ art: 'blatt'; was: Blattwas; mensch: MenschId; nr: number; folge: number; genau: boolean } & Punkt3)
  /** Im Lasernetz, `nr`: an welcher Ebene, `hin`: in welche Richtung. `huscht`: getroffen, das `folge`-te Mal hintereinander, `genau`: so gut, dass es gleich durch zwei geht. Die anderen beiden zischen laut. */
  | ({ art: 'netz'; was: Netzwas; mensch: MenschId; nr: number; hin: 1 | -1; folge: number; genau: boolean } & Punkt3)
  /** Der Knopf für das Dach der Garage ist gedrückt; `auf`: Es geht jetzt auf. `mensch`: null, wenn es ein Alien war. */
  | ({ art: 'dach'; auf: boolean; mensch: MenschId | null } & Punkt3)
  /** In Tropfstadt (stadtleben.ts): Die Käfer tuscheln, dass dieser Gast gehen soll, sie läuten seinetwegen die Glocke, oder er hat dort etwas gefunden oder getauscht. */
  | ({ art: 'stadt'; was: 'warnt' | 'laeutet' | 'gefunden' | 'getauscht'; mensch: MenschId } & Punkt3)
  /** Die Pflanze auf der Fensterbank hat genug Wasser und wächst. */
  | ({ art: 'gegossen'; mensch: MenschId } & Punkt3)
  /** Das Alien greift in ihre Blätter: Eine Weile verstecken sie niemanden. */
  | ({ art: 'blaetter' } & Punkt3)
  /** Der Briefschlitz klappert, gleich fallen Briefe. `lieferung`: die wievielte. */
  | ({ art: 'post'; lieferung: number } & Punkt3)
  /** Nur für die Menschen: In einem Umschlag steckt dieses Werkzeug. */
  /** Durch eine Wasserhaut ins große Aquarium (`hinein`) oder wieder heraus. */
  | ({ art: 'wasserhaut'; mensch: MenschId; hinein: boolean } & Punkt3)
  /** An einem großen Fisch: festgehalten, losgelassen, oder ein Stromschlag oder die Hand riss ihn davon weg. */
  | ({ art: 'fisch'; was: 'auf' | 'ab' | 'weg'; mensch: MenschId; fisch: number } & Punkt3)
  /** Eine Qualle berührt. Das Alien hört es. */
  | ({ art: 'stromschlag'; mensch: MenschId; qualle: number } & Punkt3)
  /** Die Faust traf die Scheibe vom Aquarium: Eine Druckwelle läuft durchs Wasser. */
  | ({ art: 'druckwelle' } & Punkt3)
  | ({ art: 'postfund'; werkzeug: WerkzeugArt } & Punkt3)
  /** Nur für das Alien: Ein Ausgang ist offen, und hier liegt, womit es ihn wieder zumacht. */
  | ({ art: 'waffeDa'; waffe: WaffenArt } & Punkt3)
  | ({ art: 'waffeHoch'; waffe: WaffenArt } & Punkt3)
  | ({ art: 'waffeHin'; waffe: WaffenArt } & Punkt3)
  /** Es legt auf diesen Ausgang an, und er ist zu. Der Ort ist der Ausgang. */
  | ({ art: 'zumachen'; durchgang: number } & Punkt3)
  | ({ art: 'ausgangZu'; durchgang: number } & Punkt3)
  /** Im Haus geht etwas kaputt, und es ist wieder heil. */
  | { art: 'panne'; spiel: Pannenart }
  | { art: 'behoben'; spiel: Pannenart }
  | { art: 'alienGeht' }
  | { art: 'alienKommt' }
  /** Es ist wieder da, mit der Hand dort, wo es repariert hat. */
  | { art: 'alienDa' }
  /** Nur für das Alien: ein Schritt geschafft oder ein Fehler. */
  /** `waffe`: mit ihr geschossen, nicht repariert; so klingt es auch. */
  | { art: 'spielZug'; gut: boolean; waffe?: true }
  /** Nur für das Alien. `schnell`: Zur Belohnung kann es beim Zurückkommen sofort horchen. */
  | { art: 'spielFertig'; schnell: boolean }
  | { art: 'endspurt' }
  /** Ab jetzt ist jeder Fang der letzte. Wer in diesem Augenblick nicht frei war, für den folgt `behalten`. */
  | { art: 'verlaengerung' }
  | { art: 'ende'; ergebnis: Ergebnis | null }
  /** Er bleibt an der Wand kleben, gegen die ihn das Alien schleuderte, und löst sich wieder davon. Dass er dagegenflog, sagt vorher `landung`, dass er unten ist, danach noch eine. */
  | ({ art: 'klebt'; mensch: MenschId; wucht: number; pappe: boolean } & Punkt3)
  | ({ art: 'pelltAb'; mensch: MenschId; pappe: boolean } & Punkt3)
  /** Jemand stemmt sich gegen den großen Farbeimer in der Garage, und er kippt. */
  | ({ art: 'eimerKippt'; mensch: MenschId } & Punkt3)
  /** Er schlägt unten auf. `hand`: Er traf ein Alien. `menschen`: Und diese. */
  | ({ art: 'eimerKnallt'; mensch: MenschId | null; farbe: number; hand: boolean; menschen: MenschId[] } & Punkt3)
  /** Die Winde zieht an, und danach steht der nächste oben. */
  | ({ art: 'eimerWinde'; oben: boolean } & Punkt3);

/** `alien`: Dieses war es, oder nur dieses geht es etwas an. Fehlt, solange es bloß eines gibt oder es keinem gehört. */
export type Ereignis = EreignisInhalt & { nr: number; um: number; alien?: number };
/** Ohne `nr`: Eine Lücke in der Zählung würde dem Alien verraten, dass gerade etwas Verdecktes geschah. */
export type EreignisSicht = EreignisInhalt & { um: number; alien?: number };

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
  /** In dieses Versteck schlüpft er gerade, oder daraus heraus. */
  schlupf: Pick<Schlupf, 'ding' | 'raus'> | null;
  zappeln: number;
  /** Eben erst aus dem Karton und unangreifbar. */
  blinkt: boolean;
  /** Nur für Menschen, beim Alien fehlt das Feld. `verdeckt`: im Versteck, `gedeckt`: gerade nur hinter einem Möbel oder im Kleiderschrank (deckung.ts). */
  geheim?: { verdeckt: boolean; gedeckt: boolean };
  /** Nur, solange er umgeworfen ist: So viele Sekunden noch, bis er wieder steht. */
  liegt?: number;
  /** Nur, solange er tanzt: seit wann. */
  tanzt?: number;
  /** Nur auf den Blättern der Liane: welches, und was es gerade mit ihm macht. Wie tief es hängt, sieht man an seinen Füßen. */
  blatt?: Pick<Blattsprung, 'nr' | 'lage' | 'dauer'>;
  /** Nur unter Wasser im Aquarium: an welchem Fisch er hängt, und ob er vom Stromschlag zuckt. */
  taucht?: { fisch: number | null; zuckt: boolean };
  /** Nur im Lasernetz. */
  netz?: Pick<Netzgang, 'platz' | 'hin' | 'lage' | 'dauer' | 'folge'>;
  /** Nur, solange er reitet: Daraus folgt auch, wie sie unter ihm liegt. */
  ritt?: Pick<Ritt, 'lage' | 'nx' | 'nz' | 'ausgang' | 'nach'> & { rest: number; dauer: number };
  /** Nur, solange er an einer Wand klebt, herunterkippt oder davor liegt. */
  klebt?: Wandhalt;
  /** Nur, solange er voll Farbe ist: welche, ab 1. */
  bunt?: number;
}

/** Was beide Seiten über jeden Menschen wissen, auch wenn das Alien ihn gerade nicht sieht. */
export interface MenschStand { id: MenschId; lage: 'haus' | 'karton' | 'frei' | 'raus'; faenge: number }

/** `unbekannt`: Diesen Ausgang hat noch kein Mensch angesehen. Das steht nur bei ihnen; das Alien kennt sein Haus. */
export interface DurchgangSicht extends Omit<DurchgangStand, 'knackt' | 'entdeckt' | 'zustand'> { zustand: DurchgangZustand | 'unbekannt' }
export type WerkzeugSicht = Omit<WerkzeugStand, 'gesehen'>;
export type KastenSicht = Omit<KastenStand, 'knackt'>;
/** `giesst`: Gerade kippt jemand die Kanne; nicht schon, wer nur davorsteht und spielt. */
export interface PflanzeSicht extends Omit<PflanzeStand, 'knackt'> { giesst: boolean }
/** Wann die nächste kommt und ob etwas darin steckt, erfährt niemand. */
export type PostSicht = Pick<PostStand, 'lieferung' | 'seit' | 'faellt'>;
export type FlitzerSicht = Pick<Flitzer, 'x' | 'y' | 'z' | 'winkel' | 'tempo' | 'lage' | 'fahrer'>;
/** `besetzt`: Jemand arbeitet gerade daran. `vorbei`: In dieser Runde geht es nicht mehr. `wieder`: um diese Zeit wieder, null: jetzt, oder niemand weiß es, solange sie noch draußen ist. Beim Alien immer dieselben: Es soll nicht mitzählen können. */
export interface TerrariumSicht extends Pick<TerrariumStand, 'riegel' | 'auf' | 'fortschritt' | 'offen'> { bereit: boolean; besetzt: boolean; vorbei: boolean; wieder: number | null }
export type KreaturSicht = Kreatur;
export interface StreichSicht extends Omit<StreichStand, 'mensch'> { mensch: MenschId | null }
/** Das eigene Knackspiel. `ziel`: woran. */
export interface KnackSicht { ziel: TunZiel; aufgabe: Knackaufgabe; nr: number; gesperrtBis: number }

/** Was das Alien von seinem Minispiel sieht: nur, was man zum Spielen sehen muss. */
export type SpielSicht =
  /** Nur der Becher, der gerade dran ist. Füllstand = (jetzt - haeltSeit) * tempo; das Gerät rechnet ab dem eigenen Druck. */
  | { art: 'kessel'; becher: Becher | null; voll: number; anzahl: number; haeltSeit: number | null }
  /** Wo sie gerade ist, ohne wohin sie fliegt. `runde` springt mit jedem Treffer, dann nicht zwischen den Orten gleiten. */
  | { art: 'fliege'; x: number; y: number; runde: number; anzahl: number; umkreis: number }
  /** `hast` 0 bis 1: bei 1 spritzt es. */
  | { art: 'suppe'; runden: number; anzahl: number; hast: number }
  | { art: 'kabel'; kabel: Kabelende[]; stecker: Kabelende[]; verbunden: (number | null)[] }
  | { art: 'socken'; socken: (Socke & { weg: boolean })[] }
  | OffeneAufgabe;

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
  /** Alien.nr */
  nr: number;
  hand: Punkt3;
  /** Aus dem Zustand abgeleitet, fürs Modell. */
  geste: AlienGeste;
  /** Sieht jeder, vom Tippen bis zum Zupacken: So lange ist der Fangkreis (ALIEN.griffWeite) auch für die Menschen da, erst unter der Hand, im Anlauf fest an seiner Stelle. */
  greift: boolean;
  anlauf: Alien['anlauf'];
  traegt: Alien['traegt'];
  haelt: Alien['haelt'];
  flitzer: Alien['flitzer'];
  waffe: Alien['waffe'];
  kreatur: Alien['kreatur'];
  /** Nur bei der Geste `werfen`: in welche Richtung. */
  wurf?: Punkt;
  schlag: Alien['schlag'];
  /** Sieht jeder: Wer die Welle kommen sieht, hält still. */
  horcht: Welle | null;
  /** Sieht jeder: Die Menschen sollen wissen, dass es gerade schlecht sieht. */
  pannen: Panne[];
  pflicht: PflichtSicht | null;
  /** Nur für das Alien selbst. */
  eigen?: { griffPause: number; schlagPause: number; horchPause: number; bekleckst?: { seit: number; farbe: number } };
}

/** Wer gerade ausbricht. `seit`: Da ließ er die Hauswand hinter sich. */
export interface AusbrecherSicht extends Punkt3 { mensch: MenschId; seit: number }

export interface Sicht {
  takt: number;
  zeit: number;
  uhr: { phase: Phase; rest: number; dauer: number; verlaengerung: number };
  /** `figur`: die eigene Figur für die Vorhersage, ungerundet; beim Alien und nach dem Entkommen null. */
  ich: { sitz: number; rolle: Rolle; mensch: MenschId | null; ack: number; figur: Lauffigur | null; knack: KnackSicht | null };
  sitze: Sitz[];
  /**
   * Ohne Entkommene; beim Alien nur, wer im Lichtkreis um seine Hand zu sehen ist, dazu, wer im Schuhkarton sitzt oder im Garten offen läuft. Solange es weg ist (istWeg),
   * sind bei ihm Menschen, Spuren und Zusätze leer und `stand` von vorhin.
   */
  menschen: MenschSicht[];
  /** Nur beim Alien, und nur GARTENWERTE.meldung Sekunden lang: wo gerade ist, wer eben ausbrach. Auch wenn er da schon in Deckung ist und in `menschen` fehlt, und auch, solange es weg ist. */
  ausbrecher: AusbrecherSicht[];
  stand: MenschStand[];
  /** Das Alien erfährt nur im Lichtkreis, wie weit ein Ausgang oder ein Kästchen ist, aber immer, wie viele Schlüssel fehlen. */
  durchgaenge: DurchgangSicht[];
  kaesten: KastenSicht[];
  schluessel: Schluessel;
  /** Nur, was dieser Sitz davon weiß: die Menschen, was sie gefunden haben, das Alien, was in seinem Licht liegt und was sie schon haben. */
  werkzeuge: WerkzeugSicht[];
  dinge: DingStand[];
  /** Das Alien kennt jede, solange es im Haus ist: Es sind ja seine. Ein Mensch sieht, was in seinem Zimmer liegt oder in einer Hand ist. */
  waffen: WaffeStand[];
  /** null: Es gibt keinen, oder das Alien sieht ihn gerade nicht. */
  flitzer: FlitzerSicht | null;
  /** Solange jemand erst ansetzt, erfährt das Alien nur davon, wenn es die Stelle sieht, und wer es war, auch danach nur dann. Was von selbst läuft, hört und sieht jeder. */
  /** So weit ist die Zeit am kleinen Planeten zurückgedreht, 0 bis 1. Er steht im Zimmer: Das sieht jeder, auch wenn er sonst vom Minispiel nichts erfährt. */
  planet: { zurueck: number };
  streiche: StreichSicht[];
  /** Das Dach der Garage sieht jeder, auch wer später dazukommt. */
  dach: Dachstand;
  /** Läuft das Bad über? Sieht jeder, der hinschaut; das Alien weiß es ohnehin von der Panne. */
  wanne: Wannenstand;
  /** Der Farbeimer in der Garage: Er steht, fällt oder hängt an der Winde. Sieht jeder, der hinschaut. */
  eimer: EimerStand;
  /** Wie weit sie gewachsen ist, sieht jeder; ob jemand gießt, das Alien nur in seinem Licht. */
  pflanze: PflanzeSicht;
  post: PostSicht;
  flieger: Fliegerstand;
  /** Sieht jeder; dass gerade gekurbelt wird, das Alien nur, wenn es hinschaut. */
  damm: Dammstand;
  terrarium: TerrariumSicht;
  /** Wo die Kreatur ist. null: Das Alien sieht sie gerade nicht. Dass sie frei ist, weiß es trotzdem (`nurKreatur`). */
  kreatur: KreaturSicht | null;
  /** Die großen Fische im Aquarium. Auf welchem jemand sitzt, weiß das Alien nur, wenn es den sieht. */
  fische: FischStand[];
  /** Solange sie frei ist, übertönt sie für das Alien alles andere. */
  nurKreatur: boolean;
  /** Wo die Faust einschlug, weiß jeder: Man sieht es noch im Dunkeln. */
  krater: Krater[];
  /** Und wo jemand gegen eine Wand flog. */
  dellen: Delle[];
  /** Feste Plätze wie in der Welt; was das Alien nicht sieht, ist bei ihm null. */
  spuren: (Spur | null)[];
  /** Beim Alien es selbst, bei den Menschen das erste. */
  alien: AlienSicht;
  /** Die übrigen; leer, solange es nur eines gibt. Ein Alien sieht vom anderen, was auch die Menschen sehen. */
  weitere: AlienSicht[];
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
  /** So viele Kästchen sind zu, und so viele Schlüssel braucht es davon. */
  kaesten: number;
  schluessel: number;
  /** So viele Riegel hat jedes Kästchen und jeder Ausgang. */
  kastenRiegel: number;
  riegel: number;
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
  /** `alien`: nur, wenn es ein anderes betrifft als das, für das der Regelteil gerade läuft. */
  melde(ereignis: EreignisInhalt, alien?: number): void;
  /** Nummer des jüngsten Ereignisses; wer später fragen will, was neu ist, merkt sie sich. */
  readonly letztesEreignis: number;
  /** So hört ein Regelteil auf einen anderen (alien-hand.ts auf `entwischt`), ohne dass beide sich kennen. Wer für ein Alien läuft, hört nichts von dem, was das andere tat. */
  ereignisseSeit(nr: number): readonly Ereignis[];
  /** Woran man in diesem Augenblick stößt: das Haus und die Dinge, die gerade stehen. */
  readonly fest: readonly Flaeche[];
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
/** Läuft einmal je Alien. Der äußere Aufruf legt an, was sich alle teilen, der innere, was jedes für sich hat. */
export type AlienteilFabrik = () => RegelteilFabrik;
