/**
 * Schuhkarton: alle Typen des Spiels an einer Stelle.
 *
 * Diese Datei ist der Vertrag zwischen den Regelteilen, dem Server und dem Client. Sie enthält keine
 * Zahlen (die stehen in werte.ts) und keine Rechnung. Wer ein Feld braucht, das hier fehlt, meldet es,
 * statt es an der Seite anzubauen: Zwei Regelteile, die denselben Zustand verschieden nennen, fallen
 * erst im gemeinsamen Lauf auf.
 *
 * Maße: 1 Einheit = 1 Hausmeter, y nach oben. Zeiten sind Sekunden seit Rundenbeginn, außer es steht
 * etwas anderes dabei.
 */

// ---------------------------------------------------------------- Orte

export interface Punkt { x: number; z: number }
export interface Punkt3 { x: number; y: number; z: number }

/** Achsenparalleles Rechteck auf dem Boden. x und z sind die MITTE, b die Breite (x), t die Tiefe (z). */
export interface Rechteck { x: number; z: number; b: number; t: number }

export type Zimmer = 1 | 2 | 3;
/** Die Wände, die das Alien abheben kann. Die Rückwand (z = 0) bleibt immer stehen. */
export type Wand = 'vorn' | 'links' | 'rechts';

// ---------------------------------------------------------------- Sitze

export type Rolle = 'alien' | 'mensch';
/** Nummer der Figur, zugleich ihre Farbe (baueMensch({farbe})). */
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

export type Phase = 'tag' | 'nacht' | 'tischflucht' | 'ende';
export type Tag = 1 | 2 | 3 | 4;

export interface Uhr {
  phase: Phase;
  /** Der laufende Tag; nachts der Tag, der gerade zu Ende ging. */
  tag: Tag;
  /** Sekunden, die diese Phase schon läuft. */
  seit: number;
  /** Sekunden, die diese Phase insgesamt dauert (Ende: 0). */
  dauer: number;
  /**
   * Genau im ersten Takt einer Phase wahr, auch im allerersten der Runde. Hier hängen die Regelteile
   * alles auf, was „morgens“ oder „bei Einbruch der Nacht“ geschieht, statt selbst Zeiten zu vergleichen.
   */
  frisch: boolean;
}

// ---------------------------------------------------------------- Wünsche und Geschenke

export type GeschenkArt =
  | 'decke' | 'sofa' | 'suppe' | 'fernseher' | 'ball' | 'teppich' | 'wecker' | 'pappfigur';

export type WunschArt =
  | 'weich' | 'spielen' | 'warm' | 'geraeusch' | 'sitzen' | 'staerkung' | 'schoen';

export interface Wuensche {
  /** Die vier Wünsche dieses Tages. GEHEIM: Das Alien erfährt nur `gewaehlt`. */
  angebot: WunschArt[];
  /** Stimme je Figur: bis zu zwei Wünsche. GEHEIM. */
  stimmen: Partial<Record<MenschId, WunschArt[]>>;
  /** Die zwei Wünsche, die gelten; leer, solange nicht entschieden ist. */
  gewaehlt: WunschArt[];
  /** Gleich lang wie `gewaehlt`. */
  erfuellt: boolean[];
}

/** Was das Alien am offenen Regal sieht: je gewähltem Wunsch drei Dinge, brav bis gefährlich. */
export interface Regal {
  offen: boolean;
  /** Bis dahin schaut das Alien weg (0 = schaut nicht weg). */
  wegBis: number;
  auswahl: { wunsch: WunschArt; dinge: GeschenkArt[] }[];
}

// ---------------------------------------------------------------- Möbel und Material

/** Was im Haus stehen kann. Alle Geschenke sind zugleich Möbel, dazu die Grundeinrichtung. */
export type MoebelArt =
  | GeschenkArt
  | 'bett' | 'tisch' | 'stuhl' | 'schrank' | 'kommode' | 'hocker' | 'vorhang' | 'kiste';

/** Die Namen, die baueMoebel(...).zustand() kennt. */
export type MoebelZustand = 'normal' | 'gezogen' | 'verdeckt' | 'offen' | 'wackelt';
export type Gewicht = 'klein' | 'mittel' | 'schwer';
/** Vierteldrehungen gegen den Uhrzeigersinn; bei 1 und 3 sind Breite und Tiefe vertauscht. */
export type Viertel = 0 | 1 | 2 | 3;

/** Was Menschen aus Geschenken gewinnen. GEHEIM, solange es nicht offen herumliegt. */
export type Material = 'seil' | 'feder' | 'loeffel';

export interface Moebel {
  id: number;
  art: MoebelArt;
  /** Mitte auf dem Boden; y ist die Höhe der Unterkante über dem Hausboden (gestapelt: > 0). */
  x: number;
  y: number;
  z: number;
  viertel: Viertel;
  zustand: MoebelZustand;
  /** Wer daran zieht. Ein Sofa braucht zwei (oder einen Teppich darunter). */
  gezogenVon: MenschId[];
  /** Kleines wird getragen, dann folgt es der Figur und steht niemandem im Weg. */
  getragenVon: MenschId | null;
  /** Vom Alien gegriffen: ebenfalls nicht im Weg. */
  inDerHand: boolean;
  /** Steht auf diesem Möbel (Turm), sonst null. */
  auf: number | null;
  /** Welche Decke darüber liegt, sonst null. */
  verdecktVon: number | null;
  /** Was sich hier noch gewinnen lässt (Feder im Sofa, Löffel in der Suppe). GEHEIM. */
  material: Material[];
  /** Läuft gerade: Ton des Fernsehers, Klingeln des Weckers. */
  an: boolean;
  /** Kam als Geschenk und an welchem Tag; Grundeinrichtung: null. */
  geschenktAm: Tag | null;
  /** Wecker: Dann klingelt er (Sekunden seit Rundenbeginn). GEHEIM, bis es so weit ist. */
  klingeltUm?: number | null;
  /**
   * Nur Pappfigur, GEHEIM: was sonst an einem Menschen hängt. Sieht das Alien sie gerade nicht, und bis wann „schmollt“ sie
   * mit den anderen? sicht.ts gibt sie dem Alien als Menschen aus, siehe stehendePappe() in welt.ts.
   */
  attrappe?: { verdeckt: boolean; beleidigtBis: number };
  /** Ball: wohin er gerade rollt, in Metern je Sekunde. */
  rollt?: Punkt | null;
}

// ---------------------------------------------------------------- Menschen

/** Wo eine Figur ist. 'frei' = über die Tischkante, zählt als entkommen. */
export type Aufenthalt = 'haus' | 'tisch' | 'frei';

/** Zugleich die Zustandsnamen für baueMensch(...).zustand(name, tempo). */
export type MenschZustand =
  | 'steht' | 'laeuft' | 'zieht' | 'traegt' | 'benutzt' | 'graebt' | 'klettert' | 'versteckt'
  | 'gehoben' | 'zappelt' | 'gefangen' | 'ruht' | 'jubelt' | 'beleidigt';

/** Zeichen an das Team. Alle, die die Figur scharf sehen, sehen auch das Zeichen. */
export type Zeichen = 'hierher' | 'achtung' | 'leise' | 'graben' | 'ziehen' | 'ja' | 'nein' | 'danke';

export interface Mensch {
  id: MenschId;
  sitz: number;
  ort: Aufenthalt;
  /** y ist die Höhe der Füße über der Fläche, auf der die Figur steht. */
  x: number;
  y: number;
  z: number;
  /** Blickrichtung in Bogenmaß: 0 schaut nach +z (zum Alien), positiv nach +x. */
  winkel: number;
  /** Tatsächliches Tempo im letzten Takt, für die Laufbewegung. */
  tempo: number;
  zustand: MenschZustand;
  /** Bis dahin läuft die Handlung, die `zustand` nennt (0 = ohne Ende). */
  zustandBis: number;
  /** Hält der Spieler den Knopf gerade fest (ziehen, graben, klettern)? Schreibt runde.ts. */
  haelt: boolean;
  /** Möbel, an dem gezogen bzw. das getragen wird. */
  zieht: number | null;
  traegt: number | null;
  /** Möbel, in oder unter dem die Figur steckt. GEHEIM: Das Alien bekommt sie dann gar nicht. */
  versteckIn: number | null;
  /**
   * Dem Alien ist die Sicht auf diese Figur versperrt (Vorhang, Schrank, Decke). Setzt alien-blick.ts in
   * jedem Takt; die Figur fehlt dem Alien dann genauso wie eine versteckte. GEHEIM.
   */
  verdeckt: boolean;
  /** Gesammeltes Material. GEHEIM. */
  material: Material[];
  /** Kraft aus Suppe oder Sofa: schnelles Ziehen bis zu diesem Zeitpunkt. */
  kraftBis: number;
  zeichen: { art: Zeichen; bis: number } | null;
  /** Fortschritt beim Freizappeln, 0 bis 1. */
  zappeln: number;
  /**
   * Worüber die Figur gerade hinausgekommen ist, solange sie auf dem Tisch ist. GEHEIM: Wird sie gefangen,
   * schließt tischflucht.ts genau diesen Weg.
   */
  weg?: Fluchtweg | null;
}

export interface Fluchtweg { art: 'turm' | 'tunnel' | 'paket'; /** Nummer des Tunnels, sonst null. */ tunnel: number | null }

// ---------------------------------------------------------------- Alien

/** Zugleich die Namen für baueAlien(...).stimmung(name). */
export type AlienStimmung = 'ruhig' | 'froh' | 'suchend' | 'erschrocken' | 'traurig' | 'schlaeft';

export type Griff =
  | { art: 'mensch'; id: MenschId; seit: number }
  | { art: 'moebel'; id: number; seit: number }
  | { art: 'geschenk'; ding: GeschenkArt; wunsch: WunschArt }
  | { art: 'becher' };

/**
 * Der sichtbare Anlauf vor jedem Griff: Die Hand senkt sich, zugepackt ist noch nichts. Schreiben
 * alien-hand.ts (Möbel, Mensch, Wand) und pruefen.ts. Zu sehen über den Zusatz sicht().teile['alien-hand'].
 */
export interface Anlauf {
  art: 'moebel' | 'mensch' | 'wand' | 'pruefen';
  /** Möbel oder Figur; bei einer Wand 0. */
  id: number;
  wand: Wand | null;
  /** Hier bleibt die Hand, solange der Anlauf läuft. */
  x: number;
  z: number;
  seit: number;
}

export interface Alien {
  sitz: number;
  /** Wo die Hand ist und wohin sie soll; bewegung.ts zieht sie mit begrenztem Tempo nach. */
  hand: Punkt3;
  handZiel: Punkt3;
  /** Spieler drückt zu. Schreibt runde.ts. */
  greift: boolean;
  haelt: Griff | null;
  /** Läuft gerade ein Anlauf? Fehlt, solange noch nie gegriffen wurde. */
  anlauf?: Anlauf | null;
  /** Mitte des scharfen Bereichs und wohin sie soll. */
  blick: Punkt;
  blickZiel: Punkt;
  /** Halbmesser des scharfen Bereichs; alien-blick.ts verkleinert ihn (Lampe, Hand davor). */
  scharfRadius: number;
  /** Drehung des Hauses vor dem Alien in Bogenmaß, −π bis π. Nur Ansicht, die Welt dreht sich nicht. */
  drehung: number;
  /** Nachts wahr. Setzt phasen.ts. */
  schlaeft: boolean;
  /** Geweckt: bis dahin wach mit Taschenlampe, obwohl `schlaeft` gilt. Setzt laerm.ts. */
  wachBis: number;
  /** Wie weit jede Wand angehoben ist, 0 bis 1. */
  waende: Record<Wand, number>;
  regal: Regal;
  pruefungenHeute: number;
  /** Möbel, das gerade zur Prüfung angehoben ist. */
  prueft: { moebel: number; seit: number } | null;
  /** Wen es heute schon hochgehoben hat. */
  gehobenHeute: MenschId[];
  gekippt: boolean;
  /** Läuft gerade ein Kippen? */
  kippt: { richtung: -1 | 1; seit: number } | null;
  /** Neigung des Hauses für die Anzeige, −1 bis 1. */
  neigung: number;
  becher: { x: number; z: number; unten: boolean } | null;
  stimmung: AlienStimmung;
}

// ---------------------------------------------------------------- Wege nach draußen

export interface Turm {
  /** Möbel von unten nach oben. */
  stufen: number[];
  /** Wo er steht, sobald es eine erste Stufe gibt. */
  ort: Punkt | null;
  wand: Wand;
  seil: boolean;
  fertig: boolean;
}

export interface Tunnel {
  /** Eigene Zählung ab 0, NICHT aus naechsteId: Eine Lücke in den Möbelnummern würde den Tunnel verraten. */
  id: number;
  x: number;
  z: number;
  /** Gegrabene Sekunden; fertig bei Zahlen.grabzeit. GEHEIM bis `entdeckt`. */
  gegraben: number;
  fertig: boolean;
  /** Bett oder Teppich darüber, sonst null. */
  verdecktVon: number | null;
  entdeckt: boolean;
  /** Vom Alien geschlossen oder nach einer Gefangennahme verbraucht. */
  zu: boolean;
}

export interface Paket {
  /** Die leere Lieferkiste, sonst null. */
  kiste: number | null;
  /** Wer darin sitzt. GEHEIM. */
  insasse: MenschId | null;
  /** Wann das Alien sie wegräumt (0 = steht noch nicht fest). */
  abholungUm: number;
  geschuettelt: boolean;
}

export interface Wege { turm: Turm; tunnel: Tunnel[]; paket: Paket }

// ---------------------------------------------------------------- Lärm

export type GeraeuschArt =
  | 'schritte' | 'ziehen' | 'graben' | 'fallen' | 'ball' | 'wecker' | 'fernseher' | 'klettern' | 'rutschen';

/** Ein Geräusch mit genauem Ort. GEHEIM: Das Alien bekommt nur Zimmer und grobe Stärke. */
export interface Geraeusch {
  id: number;
  art: GeraeuschArt;
  x: number;
  z: number;
  /** 0 (unhörbar) bis 1 (weckt sofort). */
  staerke: number;
  um: number;
  von: MenschId | null;
}

export interface Laerm {
  /** Die Geräusche der letzten Sekunden; runde.ts trägt ein und räumt auf, laerm.ts wertet aus. */
  geraeusche: Geraeusch[];
  /** Angesammelter Lärm, 0 bis 1; bei 1 wacht das Alien auf. */
  pegel: number;
}

// ---------------------------------------------------------------- Ausgang

export type Endgrund = 'entkommen' | 'zuWenigHerzen' | 'alleVersorgt' | 'abgebrochen';
export interface Ergebnis { sieger: 'menschen' | 'alien' | null; grund: Endgrund }

// ---------------------------------------------------------------- Welt

/** Der ganze Zustand einer Runde. Verlässt den Server NIE; hinaus geht nur, was sicht.ts daraus macht. */
export interface Welt {
  takt: number;
  /** Sekunden seit Rundenbeginn. */
  zeit: number;
  uhr: Uhr;
  /** So viele Zimmer sind offen. Setzt phasen.ts. */
  zimmer: Zimmer;
  menschen: Mensch[];
  moebel: Moebel[];
  naechsteId: number;
  alien: Alien;
  wuensche: Wuensche;
  wege: Wege;
  laerm: Laerm;
  herzen: number;
  ergebnis: Ergebnis | null;
}

// ---------------------------------------------------------------- Aktionen

export type MenschAktion =
  /**
   * Laufrichtung, Länge höchstens 1. Mit `folge` (Geräte): genau ein Takt Weg je Nachricht, bestätigt
   * über Sicht.ich.ack, Grundlage der Vorhersage. Ohne `folge` (Bots): gilt bis zur nächsten.
   */
  | { art: 'laufen'; x: number; z: number; folge?: number }
  /** Knopf getippt: benutzt, was in Reichweite passt. `ziel` ist ein Möbel, wenn der Spieler eines meint. */
  | { art: 'benutzen'; ziel?: number }
  /** Knopf gehalten (an) oder losgelassen: ziehen, graben, klettern. */
  | { art: 'halten'; an: boolean; ziel?: number }
  | { art: 'zappeln' }
  | { art: 'zeichen'; zeichen: Zeichen }
  | { art: 'wunsch'; wunsch: WunschArt };

export type AlienAktion =
  | { art: 'hand'; x: number; y: number; z: number; greift: boolean }
  | { art: 'blick'; x: number; z: number }
  | { art: 'drehen'; winkel: number }
  | { art: 'wand'; wand: Wand; hoch: boolean }
  /** Knopf „Geschenk“: Regal auf oder zu. */
  | { art: 'regal'; auf: boolean }
  | { art: 'schenken'; wunsch: WunschArt; ding: GeschenkArt }
  /** Knopf „Prüfen“. */
  | { art: 'pruefen'; moebel: number }
  | { art: 'schuetteln'; moebel: number }
  | { art: 'kippen'; richtung: -1 | 1 }
  | { art: 'becher'; x: number; z: number; unten: boolean };

export type Aktion = MenschAktion | AlienAktion;

// ---------------------------------------------------------------- Ereignisse

/**
 * Einmalige Vorfälle für Klang, Anzeige und Bewegung. Wer welches bekommt, steht NICHT hier und nicht
 * beim Melden, sondern allein in sicht.ts (EREIGNIS_FUER).
 */
export type EreignisInhalt =
  | { art: 'phase'; phase: Phase; tag: Tag }
  | { art: 'zimmerOffen'; zimmer: Zimmer }
  | { art: 'wunschGewaehlt'; wuensche: WunschArt[] }
  | { art: 'wunschErfuellt'; wunsch: WunschArt; ding: GeschenkArt }
  | { art: 'geschenk'; ding: GeschenkArt; moebel: number; x: number; z: number }
  | { art: 'regal'; auf: boolean }
  | { art: 'herz'; aenderung: 1 | -1; herzen: number }
  | { art: 'material'; mensch: MenschId; material: Material }
  | { art: 'versteckt'; mensch: MenschId; moebel: number }
  | { art: 'geraeusch'; geraeusch: GeraeuschArt; x: number; z: number; staerke: number }
  | { art: 'geweckt'; zimmer: Zimmer }
  | { art: 'geprueft'; moebel: number; gefunden: boolean }
  | { art: 'gehoben'; mensch: MenschId }
  | { art: 'abgesetzt'; mensch: MenschId; frei: boolean }
  | { art: 'kippen'; richtung: -1 | 1 }
  | { art: 'turmStufe'; stufen: number }
  | { art: 'turmFertig' }
  | { art: 'turmFaellt' }
  | { art: 'gegraben'; tunnel: number; fertig: boolean }
  | { art: 'tunnelEntdeckt'; tunnel: number; x: number; z: number }
  | { art: 'kisteBestiegen'; mensch: MenschId }
  | { art: 'kisteGeschuettelt'; moebel: number; gefunden: boolean }
  | { art: 'kisteAbgeholt'; moebel: number }
  | { art: 'draussen'; mensch: MenschId; weg: 'turm' | 'tunnel' | 'paket' }
  | { art: 'gefangen'; mensch: MenschId }
  | { art: 'entkommen'; mensch: MenschId }
  | { art: 'ende'; ergebnis: Ergebnis | null }
  /**
   * Ausweg für Regelteile, denen eine Art fehlt. Geht nur an Menschen, außer `offen` ist wahr, damit
   * ein vergessenes Feld nichts verrät.
   */
  | { art: 'teil'; teil: string; name: string; offen: boolean; x?: number; z?: number };

export type Ereignis = EreignisInhalt & { nr: number; um: number };
/** Ohne `nr`: Eine Lücke in der Zählung würde dem Alien verraten, dass gerade etwas Geheimes geschah. */
export type EreignisSicht = EreignisInhalt & { um: number };

// ---------------------------------------------------------------- Sicht (was über die Leitung geht)

export type Json = null | boolean | number | string | Json[] | { [schluessel: string]: Json };

export interface MenschSicht {
  id: MenschId;
  ort: Aufenthalt;
  x: number;
  y: number;
  z: number;
  winkel: number;
  tempo: number;
  zustand: MenschZustand;
  zeichen: Zeichen | null;
  traegt: number | null;
  zieht: number | null;
  zappeln: number;
  /**
   * Nur beim Alien möglich: Figur außerhalb des scharfen Bereichs. Dann ist der Ort auf ganze Meter
   * gerundet und der Zustand immer 'steht'; mehr darf das Gerät nicht wissen.
   */
  unscharf: boolean;
  /** Nur für Menschen, beim Alien fehlt das Feld. */
  geheim?: { versteckIn: number | null; material: Material[]; kraftBis: number };
}

export interface MoebelSicht {
  id: number;
  art: MoebelArt;
  x: number;
  y: number;
  z: number;
  viertel: Viertel;
  zustand: MoebelZustand;
  getragenVon: MenschId | null;
  inDerHand: boolean;
  auf: number | null;
  verdecktVon: number | null;
  an: boolean;
  /** Nur für Menschen: Was hier noch zu holen ist. */
  material?: Material[];
}

export interface AlienSicht {
  hand: Punkt3;
  greift: boolean;
  haelt: Griff | null;
  blick: Punkt;
  scharfRadius: number;
  drehung: number;
  /** Wach heißt: Augen offen. Nachts nur kurz nach dem Wecken. */
  wach: boolean;
  lampe: boolean;
  /** Schaut gerade weg (Griff ins Regal). */
  schautWeg: boolean;
  waende: Record<Wand, number>;
  prueft: number | null;
  neigung: number;
  becher: { x: number; z: number; unten: boolean } | null;
  stimmung: AlienStimmung;
  /** Nur für das Alien selbst. */
  eigen?: { regal: Regal; pruefungenRest: number; gehobenHeute: MenschId[]; kippenFrei: boolean };
}

export interface WunschSicht {
  gewaehlt: WunschArt[];
  erfuellt: boolean[];
  /** Nur für Menschen. */
  geheim?: { angebot: WunschArt[]; stimmen: Partial<Record<MenschId, WunschArt[]>> };
}

export interface WegeSicht {
  /** Der Turm ist für alle zu sehen, aber nicht, solange das Alien nichts sieht (dann null). */
  turm: Turm | null;
  /** Für das Alien nur die entdeckten. */
  tunnel: Tunnel[];
  paket: { kiste: number | null; abholungUm: number; insasse?: MenschId | null };
}

export interface LaermSicht {
  pegel: number;
  /** Für das Alien: aus welchem Zimmer es kam und wie laut (1 leise bis 3 laut). Nie der genaue Ort. */
  grob: { zimmer: Zimmer; stufe: 1 | 2 | 3; um: number }[];
}

export interface Sicht {
  takt: number;
  zeit: number;
  uhr: { phase: Phase; tag: Tag; rest: number; dauer: number };
  ich: { sitz: number; rolle: Rolle; mensch: MenschId | null; ack: number };
  sitze: Sitz[];
  zimmer: Zimmer;
  menschen: MenschSicht[];
  moebel: MoebelSicht[];
  alien: AlienSicht;
  wuensche: WunschSicht;
  wege: WegeSicht;
  laerm: LaermSicht;
  herzen: number;
  brauchtHerzen: number;
  entkommen: number;
  muessenEntkommen: number;
  /**
   * Das Alien sieht gerade nichts (schläft oder schaut weg): `menschen` und `moebel` sind dann leer,
   * weil sie nicht gesendet werden. Das Gerät zeigt den letzten Stand abgedunkelt weiter.
   */
  blind: boolean;
  /** Was seit der letzten Sicht geschah; jedes kommt genau einmal. */
  ereignisse: EreignisSicht[];
  ergebnis: Ergebnis | null;
  /** Zusätze der Regelteile unter ihrem Namen (Regelteil.sicht). */
  teile: Record<string, { [schluessel: string]: Json }>;
}

// ---------------------------------------------------------------- Vertrag der Regelteile

/** Sprünge und Folgen, die für eine Menschenzahl gelten (werte.ts, zahlenFuer). */
export interface Zahlen {
  menschen: Menschenzahl;
  pruefungenJeTag: number;
  grabzeit: number;
  muessenEntkommen: number;
  brauchtHerzen: number;
}

/** Was ein Bot darf: seine eigene Sicht lesen und handeln wie ein Gerät. Mehr bekommt er nicht. */
export interface BotKontext {
  readonly takt: number;
  readonly zeit: number;
  readonly zahlen: Zahlen;
  /** Die Sitze dieser Rolle, die gerade ein Bot spielt. */
  botSitze(rolle: Rolle): readonly number[];
  /** Zufall aus dem Startwert, je Regelteil eine eigene Folge. */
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
  /**
   * Zufall aus dem Startwert, 0 bis unter 1. Jeder Regelteil hat eine eigene Folge: Würfelt ein Teil
   * künftig öfter, bleiben die anderen Verläufe gleich.
   */
  zufall(): number;
  melde(ereignis: EreignisInhalt): void;
  /**
   * Was seit diesem Ereignis gemeldet wurde, zum Zählen (wertung.ts). Fehlt in von Hand gebauten Kontexten.
   * Nur für den Kern: Was davon ein Gerät erfährt, entscheidet weiterhin allein sicht.ts.
   */
  ereignisseSeit?(nr: number): readonly Ereignis[];
  /** Lärm machen. Einziger Weg dafür, laerm.ts wertet aus. */
  geraeusch(art: GeraeuschArt, x: number, z: number, staerke: number, von?: MenschId | null): void;
}

/**
 * Was ein Regelteil zur Sicht beisteuert, sortiert nach Empfänger. Das Aussortieren macht sicht.ts;
 * ein Regelteil kann also nichts versehentlich an das Alien schicken, solange er es unter
 * `nurMenschen` ablegt.
 */
export interface Teilsicht {
  alle?: { [schluessel: string]: Json };
  nurMenschen?: { [schluessel: string]: Json };
  nurAlien?: { [schluessel: string]: Json };
}

/**
 * Der Vertrag. Jede Regeldatei liefert über ihre Fabrik genau so ein Objekt; runde.ts ruft alle in
 * fester Reihenfolge auf. Eigener Zustand gehört in `welt`; was nur dieser Teil braucht, darf in der
 * Fabrik liegen (dann ist es je Runde neu).
 */
export interface Regelteil<K = Kontext> {
  readonly name: string;
  /** Einmal vor dem ersten Takt. */
  start(k: K): void;
  /** In jedem Takt; dt in Sekunden. */
  schritt(k: K, dt: number): void;
  /**
   * Eine geprüfte Aktion eines Sitzes; die Rolle passt schon zur Aktion. true = hat gewirkt, dann
   * fragt runde.ts die späteren Teile nicht mehr.
   */
  handeln(k: K, sitz: number, aktion: Aktion): boolean;
  /** Zusatz für die Anzeige oder null. Darf nichts verändern: Er läuft je Sitz und Takt. */
  sicht(k: K): Teilsicht | null;
}

export type RegelteilFabrik<K = Kontext> = () => Regelteil<K>;
