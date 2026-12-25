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
/** Himmelsrichtung wie ein Winkel in Vierteln: 0 schaut nach +z (zum Alien), 1 nach +x, 2 nach -z, 3 nach -x. */
export type Viertel = 0 | 1 | 2 | 3;

/**
 * Ein fester Körper mit einer Oberseite, auf der man stehen kann: Plattform, Möbel, Wagen, Bauwerk. Von der Seite und von
 * unten hält er auf. Alles, woran man in der Arena stößt, ist so ein Körper.
 */
export interface Flaeche extends Rechteck {
  id: string;
  /** Höhe der Oberseite; bei einer Schräge die am kleineren x bzw. z. */
  y: number;
  /** So weit reicht der Körper unter die Oberseite, bei einer Schräge unter ihr tieferes Ende. */
  dicke: number;
  /** Runder Grundriss mit dem Halbmesser b / 2 (Glas, Garnrolle). */
  rund?: boolean;
  /** Rampe: Die Oberseite steigt oder fällt längs der Achse gleichmäßig von y bis y1 (am größeren x bzw. z). */
  schraege?: { achse: 'x' | 'z'; y1: number };
  /** Wer darunter steht, ist vor dem Griff sicher und für das Alien unsichtbar. */
  deckt: boolean;
  /** Tempo eines bewegten Körpers; wer darauf steht, fährt mit. Lage und Tempo gelten für denselben Takt. */
  vx?: number;
  vz?: number;
  /** Weiter als das von ihrer Mitte weg bleibt niemand stehen, der mitfährt. Fehlt, wo jeder Platz recht ist. */
  spielraum?: number;
  /** Sprungfeder: So hoch schleudert sie, wer sie betritt. Fehlt in ihrer Pause. */
  feder?: number;
  /** Nummer des Bauwerks, zu dem die Fläche gehört. */
  bauwerk?: number;
}

export type KletterArt = 'leiter' | 'netz' | 'seil';
/** Woran man hochklettert. x und z sind die Ebene der Sprossen, geklettert wird davor. */
export interface Kletterstelle extends Punkt {
  id: string;
  art: KletterArt;
  /** Dorthin schaut, wer klettert; dort liegt oben die Fläche, auf die man steigt. */
  viertel: Viertel;
  breite: number;
  /** Fuß und oberes Ende. */
  y0: number;
  y1: number;
  /** So viele klettern zugleich. */
  platz: number;
  bauwerk?: number;
}

/** Was ein Bauwerk zur Arena beisteuert, siehe beitragVon() in bauwerke.ts. */
export interface Beitrag { flaechen: readonly Flaeche[]; kletterstellen: readonly Kletterstelle[] }

/**
 * Alles Bewegliche, was menschSchritt() über die Welt wissen muss: Wagen und Bauwerke. Das Feste kennt die Bewegung selbst
 * (FEST und KLETTERSTELLEN in arena.ts). Baut umfeldFuer() in bewegung.ts, für Server und Gerät gleich.
 */
export interface Umfeld extends Beitrag {
  /** Kletterstellen, an denen schon genug andere hängen. */
  voll: readonly string[];
  /** Das Alien schüttelt gerade: Klettern löst sich, Springen geht nicht. */
  schuettelt: boolean;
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

// ---------------------------------------------------------------- Teile

export type KleinTeil = 'schnur' | 'klammer' | 'feder' | 'haken' | 'klebeband' | 'batterie';
export type GrossTeil = 'brett' | 'ballon';
export type TeilArt = KleinTeil | GrossTeil | 'knopf';
export type NachschubWeg = 'klappe' | 'zug' | 'automat' | 'tasche';

/** Ein loses Teil in der Arena. Was jemand trägt, steht am Menschen und nicht hier. */
export interface Teil {
  id: number;
  art: TeilArt;
  /** y ist die Unterkante. */
  x: number;
  y: number;
  z: number;
  /** Fällt es noch? Schreibt lager.ts. */
  vy: number;
  liegt: boolean;
  /** Seitdem liegt es unberührt; daraus folgen Blinken und Verschwinden. */
  seit: number;
  /** Fährt auf diesem Wagen mit, dann führt zug.ts x, y und z. Sonst null. */
  wagen: number | null;
}

// ---------------------------------------------------------------- Bauen

export type BauwerkArt = 'leiter' | 'hakenseil' | 'sprungfeder' | 'rampe' | 'ballonkorb' | 'blinklampe' | 'pappdach';

/**
 * Wo ein Bauwerk steht. x, y, z ist die Mitte seines Fußes. Bei allem, was hochführt, liegt der Fuß unter der Kante, zu der es
 * führt, und `viertel` zeigt auf sie; die Rampe reicht von dort rückwärts.
 */
export interface BauOrt extends Punkt3 {
  viertel: Viertel;
  /** Höhenunterschied bis zur Kante oben; bei Sprungfeder, Lampe und Dach 0. */
  hoehe: number;
}

export type Teilzahl = Partial<Record<TeilArt, number>>;

export interface Baustelle {
  id: number;
  art: BauwerkArt;
  ort: BauOrt;
  /** Wer sie gesetzt hat. */
  von: MenschId;
  /** Schon eingelegte Teile. */
  drin: Teilzahl;
  /** Wer in diesem Takt daran baut. */
  baut: MenschId[];
  /** 0 bis 1. */
  fortschritt: number;
  seit: number;
}

export interface Bauwerk {
  id: number;
  art: BauwerkArt;
  ort: BauOrt;
  seit: number;
  /** Wie weit das Alien es schon abgerissen hat, 0 bis 1. Schreibt alien-hand.ts. */
  wackelt: number;
  /** Sprungfeder: bis dahin schleudert sie nicht. */
  pauseBis: number;
  /** Ballonkorb: so weit ist er schon über seinem Fuß. */
  hub: number;
}
/** Was beitragVon() von einem Bauwerk braucht; Welt und Sicht liefern es beide. */
export type BauwerkLage = Pick<Bauwerk, 'id' | 'art' | 'ort' | 'pauseBis' | 'hub'>;

// ---------------------------------------------------------------- Menschen

/** Zugleich die Zustandsnamen für das Modell. */
export type MenschZustand =
  // Schreibt die Bewegung.
  | 'steht' | 'laeuft' | 'traegt' | 'springt' | 'faellt' | 'zieht_hoch' | 'klettert' | 'benommen'
  // Schreiben Regelteile. Wer dabei losläuft oder springt, bricht ab: Die Bewegung setzt den Zustand dann zurück.
  | 'baut' | 'befreit' | 'steigt_aus'
  // Schreiben Regelteile. Die Bewegung rührt die Figur nicht an, bis der Zustand ein anderer ist.
  | 'gehoben' | 'zappelt' | 'im_glas' | 'jubelt';

export type Zeichen = 'hierher' | 'achtung' | 'hilfe' | 'bauen' | 'teil' | 'ja' | 'nein' | 'danke';

/** Eine Eingabe für einen Takt. `springen` heißt: Der Knopf ist unten. Ein Sprung beginnt nur beim Herunterdrücken. */
export interface Eingabe extends Punkt { springen: boolean }

/**
 * Der Teil eines Menschen, den menschSchritt() liest und schreibt. Er geht ungerundet an das eigene Gerät (Sicht.ich.figur),
 * damit dessen Vorhersage auf dasselbe Ergebnis kommt. Alle Zeiten sind Restsekunden.
 */
export interface Lauffigur extends Punkt3 {
  /** Schwung, der in der Luft bleibt: ein Rest vom Anlauf und das volle Tempo des Zuges. */
  vx: number;
  vz: number;
  vy: number;
  /** Blickrichtung in Bogenmaß: 0 schaut nach +z, positiv nach +x. */
  winkel: number;
  /** Eigenes Tempo im letzten Takt, ohne Mitfahren; beim Klettern das Klettertempo. */
  tempo: number;
  amBoden: boolean;
  zustand: MenschZustand;
  /** Kletterstelle.id oder null. */
  klettertAn: string | null;
  /** 1: Zur Wand hin geht es hoch. -1: Wer von hinten kam, läuft einfach weiter und klettert damit ebenfalls hoch. */
  kletterSinn: 1 | -1;
  /** Bis dahin fasst die Figur nichts an, sonst hinge sie nach dem Abspringen gleich wieder dran. */
  kletterPause: number;
  /** Höhe, von der sie zuletzt losging; daran misst sich der Fall. */
  absprungY: number;
  /** Höchste Kante, die sie in diesem Flug noch greifen darf. */
  kanteBis: number;
  hochzug: { von: Punkt3; nach: Punkt3; rest: number; dauer: number; /** Flaeche.id, auf die es geht. */ auf: string } | null;
  /** Vorlauf: Der Sprung ist gewünscht. Nachsicht: Der Boden ist gerade erst weg. */
  sprungWunsch: number;
  nachsicht: number;
  sprungUnten: boolean;
  benommen: number;
  haende: GrossTeil | null;
}

/**
 * Woran jemand gerade mit gehaltenem Knopf arbeitet. Setzt der Regelteil, der in handeln() `true` liefert; nur er arbeitet
 * dann in schritt() weiter. runde.ts löscht es beim Loslassen, loesen() in welt.ts, wenn das Alien dazwischenkommt.
 */
export type TunZiel =
  | { art: 'klappe'; nr: number }
  | { art: 'baustelle'; id: number }
  | { art: 'glas'; nr: GlasNr }
  | { art: 'rand' };

export interface Mensch extends Lauffigur {
  id: MenschId;
  sitz: number;
  /** 'frei' = über den Rand entkommen. */
  ort: 'arena' | 'frei';
  /** Knopf „Tun“ ist unten. Schreibt runde.ts. */
  tut: boolean;
  tutAn: TunZiel | null;
  /** Fortschritt beim Aussteigen, 0 bis 1. */
  fortschritt: number;
  /** GEHEIM vor dem Alien. */
  tasche: KleinTeil[];
  /** GEHEIM vor dem Alien. */
  knoepfe: number;
  /** Wie oft schon ins Glas gesteckt. */
  faenge: number;
  /** Nach dem letzten Fang: bleibt bis zum Ende im Glas. */
  endgueltig: boolean;
  imGlas: GlasNr | null;
  imGlasSeit: number;
  /** Fortschritt beim Zappeln in der Hand oder im Glas, 0 bis 1. */
  zappeln: number;
  /** Nach dem Befreien blinkt die Figur, das Alien greift durch sie hindurch. */
  unangreifbarBis: number;
  /** Steht unter etwas Deckendem. Setzt runde.ts in jedem Takt; das Alien bekommt die Figur dann gar nicht. */
  verdeckt: boolean;
  zeichen: { art: Zeichen; bis: number } | null;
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
  | 'ruhig' | 'greifen' | 'tragen' | 'klopfen' | 'abreissen' | 'schuetteln' | 'geblendet' | 'fehlgriff'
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
  traegt: { art: 'mensch'; id: MenschId; seit: number } | { art: 'wagen'; nr: number; seit: number } | null;
  /** Bauwerk, an dem die Hand gerade zerrt. */
  reisst: { bauwerk: number; seit: number } | null;
  klopft: (Punkt3 & { seit: number }) | null;
  schuettelt: { stufe: 'ankuendigung' | 'laeuft'; seit: number } | null;
  /** Restsekunden bis zum nächsten Griff, Klopfen, Schütteln. */
  griffPause: number;
  klopfPause: number;
  schuettelPause: number;
  fehlgriffBis: number;
  geblendetBis: number;
  /** Was als Nächstes herausfällt. Führt tasche.ts. */
  tasche: TeilArt[];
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

// ---------------------------------------------------------------- Nachschub

/** Gedächtnis des Lagers für die Sicherungen: nichts zweimal hintereinander je Weg, niemand wartet zu lange. */
export interface Lager {
  zuletzt: Partial<Record<NachschubWeg, TeilArt>>;
  /** Wann jede Art zuletzt kam. */
  gekommenUm: Partial<Record<TeilArt, number>>;
}
export interface Klappe {
  nr: number;
  zustand: 'zu' | 'angekuendigt' | 'voll';
  seit: number;
  /** Inhalt des Päckchens. GEHEIM, bis es offen ist, für beide Seiten. */
  teile: TeilArt[];
  /** Fortschritt beim Öffnen, 0 bis 1. */
  fortschritt: number;
}
export interface Wagen { /** Teil.id oder null. */ teil: number | null; /** In der Hand des Alien, dann ist dort nichts zum Draufstehen. */ gehoben: boolean }
export interface Zug {
  /** Meter auf dem Gleis ab dem Bahnhof, Spitze des ersten Wagens; wächst immer weiter. gleisOrt() rechnet daraus den Ort. */
  strecke: number;
  /** `strecke` vor diesem Takt. Daraus folgt das Tempo für alle, die mitfahren. */
  vorher: number;
  zustand: 'faehrt' | 'haelt' | 'gestoppt';
  /** Dann ändert sich der Zustand. */
  bis: number;
  wagen: Wagen[];
}
export interface Automat {
  angebot: TeilArt[];
  arbeitet: { mensch: MenschId; teil: TeilArt; seit: number } | null;
}
/** Zustand je Weg. Der vierte Weg, die Tasche, steht in Alien.tasche. */
export interface Nachschub { lager: Lager; klappen: Klappe[]; /** Dann kündigt sich die nächste Klappe an. */ klappeUm: number; zug: Zug; automat: Automat }

// ---------------------------------------------------------------- Ausgang

export type Endgrund = 'entkommen' | 'zeitUm' | 'alleImGlas' | 'zuWenigUebrig' | 'abgebrochen';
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
  teile: Teil[];
  baustellen: Baustelle[];
  bauwerke: Bauwerk[];
  glaeser: Glas[];
  nachschub: Nachschub;
  /** Eine Zählung für Teile, Baustellen und Bauwerke. */
  naechsteId: number;
  /** Sobald es steht, ist die Runde nach diesem Takt zu Ende. */
  ergebnis: Ergebnis | null;
}

// ---------------------------------------------------------------- Aktionen

export type MenschAktion =
  /**
   * Laufrichtung, Länge höchstens 1, und ob der Sprungknopf unten ist. Mit `folge` (Geräte): genau ein Takt Weg je
   * Nachricht, bestätigt über Sicht.ich.ack. Ohne `folge` (Bots): gilt bis zur nächsten.
   */
  | { art: 'laufen'; x: number; z: number; springen: boolean; folge?: number }
  /** Knopf gedrückt (an) oder losgelassen: aufheben, einlegen, bauen, befreien, öffnen, aussteigen, ablegen. */
  | { art: 'tun'; an: boolean }
  /** Baustelle setzen; der Ort kommt vom Geistbild und wird vom Server geprüft. */
  | { art: 'bauen'; bauwerk: BauwerkArt; ort: BauOrt }
  /** Eins der angebotenen Teile am Automaten. */
  | { art: 'kaufen'; teil: TeilArt }
  | { art: 'zappeln' }
  | { art: 'zeichen'; zeichen: Zeichen };

export type AlienAktion =
  /** Wohin die Hand soll und ob sie zugreift. Halten trägt oder reißt ab, Loslassen lässt fallen. */
  | { art: 'hand'; x: number; z: number; greift: boolean }
  /** Dort, wo die Hand gerade ist. */
  | { art: 'klopfen' }
  | { art: 'schuetteln' }
  /** Ein Zug im Minispiel. `nr` zählt das Gerät hoch, je Spiel ab 1 (Sicht: pflicht.eigen.nr); jede Nummer gilt nur einmal. */
  | { art: 'spiel'; nr: number; zug: SpielZug };

export type Aktion = MenschAktion | AlienAktion;

// ---------------------------------------------------------------- Ereignisse

/**
 * Einmalige Vorfälle für Klang, Anzeige und Bewegung. Wer welches bekommt, steht NICHT hier und nicht beim Melden, sondern
 * allein in sicht.ts (EREIGNIS_FUER).
 */
export type EreignisInhalt =
  | ({ art: 'nachschubAngekuendigt'; weg: NachschubWeg } & Punkt3)
  | ({ art: 'nachschubDa'; weg: NachschubWeg } & Punkt3)
  | ({ art: 'teilGenommen'; mensch: MenschId; teil: TeilArt } & Punkt3)
  | ({ art: 'teilAbgelegt'; teil: TeilArt } & Punkt3)
  | ({ art: 'baustelle'; id: number; bauwerk: BauwerkArt } & Punkt3)
  | ({ art: 'teilEingelegt'; id: number; mensch: MenschId; teil: TeilArt } & Punkt3)
  | ({ art: 'bauwerkFertig'; id: number; bauwerk: BauwerkArt } & Punkt3)
  | ({ art: 'bauwerkBenutzt'; id: number; mensch: MenschId } & Punkt3)
  | ({ art: 'bauwerkWackelt'; id: number } & Punkt3)
  | ({ art: 'bauwerkAbgerissen'; id: number; bauwerk: BauwerkArt } & Punkt3)
  | ({ art: 'griffAnlauf'; dauer: number } & Punkt3)
  | ({ art: 'fehlgriff' } & Punkt3)
  | ({ art: 'gegriffen'; mensch: MenschId } & Punkt3)
  | ({ art: 'entwischt'; mensch: MenschId; grund: 'gezappelt' | 'geblendet' | 'losgelassen' } & Punkt3)
  | { art: 'imGlas'; mensch: MenschId; glas: GlasNr; faenge: number }
  /** `von` ist leer, wenn die Zeit um war und das Glas von selbst aufging. */
  | { art: 'befreit'; mensch: MenschId; glas: GlasNr; von: MenschId[] }
  | { art: 'endgueltig'; mensch: MenschId }
  | ({ art: 'geklopft' } & Punkt3)
  | { art: 'schuettelnAngekuendigt' }
  | { art: 'geschuettelt' }
  | ({ art: 'geblendet' } & Punkt3)
  | ({ art: 'sprung'; mensch: MenschId } & Punkt3)
  /** `hoehe`: So tief ging es, gemessen vom Absprung. */
  | ({ art: 'landung'; mensch: MenschId; hoehe: number } & Punkt3)
  | { art: 'entkommen'; mensch: MenschId }
  /** Etwas im Haus ruft: Gleich muss das Alien weg. */
  | { art: 'alienRuf'; spiel: SpielArt }
  | { art: 'alienGeht' }
  | { art: 'alienKommt' }
  /** Es sitzt wieder da und sieht alles. */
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
  klettertAn: string | null;
  haende: GrossTeil | null;
  imGlas: GlasNr | null;
  zappeln: number;
  fortschritt: number;
  /** Gerade befreit und unangreifbar. */
  blinkt: boolean;
  zeichen: Zeichen | null;
  /** Nur für Menschen, beim Alien fehlt das Feld. */
  geheim?: { tasche: KleinTeil[]; knoepfe: number; verdeckt: boolean };
}

/** Was beide Seiten über jeden Menschen wissen, auch wenn das Alien ihn gerade nicht sieht. */
export interface MenschStand { id: MenschId; lage: 'arena' | 'glas' | 'endgueltig' | 'frei'; faenge: number }

export interface TeilSicht extends Punkt3 {
  id: number;
  art: TeilArt;
  wagen: number | null;
  /** Verschwindet bald. */
  blinkt: boolean;
  /** Nur für Menschen und nur, solange es noch fällt: Bis es liegt, hebt es niemand auf. */
  faellt?: true;
}

export interface BaustelleSicht {
  id: number;
  art: BauwerkArt;
  ort: BauOrt;
  drin: Teilzahl;
  fortschritt: number;
  /** Nur für Menschen. */
  baut?: MenschId[];
}
export interface BauwerkSicht extends BauwerkLage { wackelt: number }

export interface GlasSicht extends Punkt { nr: GlasNr; insassen: MenschId[]; fortschritt: number }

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
  reisst: Alien['reisst'];
  klopft: Alien['klopft'];
  schuettelt: Alien['schuettelt'];
  geblendet: boolean;
  pflicht: PflichtSicht | null;
  /** Wie viele Teile es noch verlieren kann; welche, weiß nur es selbst. */
  tascheZahl: number;
  /** Nur für das Alien selbst. */
  eigen?: { tasche: TeilArt[]; griffPause: number; klopfPause: number; schuettelPause: number };
}

export interface NachschubSicht {
  klappen: { nr: number; zustand: Klappe['zustand']; fortschritt: number }[];
  zug: Zug;
  automat: { arbeitet: boolean; /** Nur für Menschen. */ angebot?: TeilArt[] };
}

export interface Sicht {
  takt: number;
  zeit: number;
  uhr: { phase: Phase; rest: number; dauer: number };
  /** `figur`: die eigene Figur für die Vorhersage, ungerundet; beim Alien und nach dem Entkommen null. */
  ich: { sitz: number; rolle: Rolle; mensch: MenschId | null; ack: number; figur: Lauffigur | null };
  sitze: Sitz[];
  /**
   * Ohne Entkommene; beim Alien auch ohne Verdeckte und leer, solange es geblendet ist. Solange es weg ist (istWeg), sind bei
   * ihm Menschen, Teile, Baustellen, Bauwerke und Zusätze leer, Gläser und Nachschub in Ruhe und `stand` von vorhin.
   */
  menschen: MenschSicht[];
  stand: MenschStand[];
  /** Beim Alien ohne alles, was unter einer Plattform liegt. */
  teile: TeilSicht[];
  baustellen: BaustelleSicht[];
  bauwerke: BauwerkSicht[];
  glaeser: GlasSicht[];
  alien: AlienSicht;
  nachschub: NachschubSicht;
  entkommen: number;
  muessenEntkommen: number;
  /** Was seit der letzten Sicht geschah; jedes kommt genau einmal. */
  ereignisse: EreignisSicht[];
  ergebnis: Ergebnis | null;
  /** Zusätze der Regelteile unter ihrem Namen (Regelteil.sicht). */
  zusatz: Record<string, { [schluessel: string]: Json }>;
}

/** Was umfeldFuer() braucht. Welt und Sicht passen beide darauf. */
export interface Umfeldlage {
  zeit: number;
  bauwerke: readonly BauwerkLage[];
  nachschub: { zug: Zug };
  menschen: readonly { id: MenschId; klettertAn: string | null }[];
  alien: { schuettelt: Alien['schuettelt'] };
}

// ---------------------------------------------------------------- Vertrag der Regelteile

/** Was von der Zahl der Menschen abhängt (werte.ts, zahlenFuer). */
export interface Zahlen {
  menschen: Menschenzahl;
  muessenEntkommen: number;
  /** Nach so vielen Sekunden geht das Glas von selbst auf. */
  glasDauer: number;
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
  /** So hört ein Regelteil auf einen anderen (tasche.ts auf `fehlgriff`), ohne dass beide sich kennen. */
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
   * Teile nicht mehr. `tun` kommt hier nur beim Drücken an, das Loslassen erledigt runde.ts.
   */
  handeln(k: K, sitz: number, aktion: Aktion): boolean;
  /** Zusatz für die Anzeige oder null. Darf nichts verändern: Er läuft je Sitz und Takt. */
  sicht(k: K): Teilsicht | null;
}
export type RegelteilFabrik<K = Kontext> = () => Regelteil<K>;
