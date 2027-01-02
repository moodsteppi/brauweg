/**
 * Gegenstueck zum Serverprotokoll.
 *
 * Bewusst als eigene Datei und nicht aus dem Serverpaket importiert: Der
 * Client soll genau die Felder kennen, die er benutzt, und beim Deploy nicht
 * zufaellig mit einer neueren Serverfassung mitwandern. Die Version steht
 * deshalb hier ausgeschrieben.
 */

export const ENVELOPE_VERSION = 1;

/**
 * Protokollversion je Spielmodul, die dieser Client beherrscht. Steigt sie
 * serverseitig um mehr als eine Stufe, weist der Server den Beitritt ab — beim
 * Beitritt, nie mitten in der Partie.
 *
 * Jedes Modul hat seine eigene Version: Ein Zauberer-Update darf einen
 * Doppelkopf-Tisch nicht aussperren.
 */
export const DOPPELKOPF_MODULE_VERSION = 1;
export const WIZARD_MODULE_VERSION = 1;
/**
 * 2 seit dem 9. August 2026: Dieser Client versteht die Zugliste als
 * Ausschnitt ab `abIndex`. Wer die 1 meldet, bekommt vom Server weiter die
 * ganze Liste. Das ist der Grund, warum ein Geraet, das ueber einen Deploy
 * hinweg offen bleibt, nicht auseinanderlaeuft — der Server richtet sich
 * nach dem, was der Client gemeldet hat, nicht nach dem, was er selbst kann.
 */
export const FELDHERR_MODULE_VERSION = 2;

/**
 * 2 seit dem 22. August 2026: Dieser Client versteht Reaktionen (Emojis, die
 * ueber den Tisch fliegen). Der Server schickt sie NUR an Verbindungen, die
 * mindestens die 2 gemeldet haben — eine unbekannte Nachricht landet sonst im
 * Sicht-Zweig und leert das Brett. Ein Geraet, das ueber den Deploy hinweg
 * offen bleibt, meldet die 1 und spielt einfach ohne Reaktionen weiter.
 *
 * 4 seit dem 27. August 2026: Dieser Client kennt den Nachschubstapel, den
 * Mischzaehler und die Schaupause `mischen` — also alles, was ein Tisch zu
 * dritt oder zu viert braucht. Ein Client der 3 kommt damit nicht
 * durcheinander, er zeigt den Stapel nur nicht und mischt ohne Bewegung.
 */
export const MEMEMORY_MODULE_VERSION = 4;

/**
 * 2 seit dem 27. August 2026: Sicht und Zustand kennen bis zu sechs Sitze
 * (fremde Karten je Sitz, imSpiel, Nebentoepfe). Wer die 1 meldet, darf noch
 * beitreten — die neuen Felder sind zusaetzlich, `gegnerKarten` bleibt fuer
 * den Zweier-Bildschirm stehen.
 */
export const EASYPOKER_MODULE_VERSION = 2;

/**
 * 4 seit dem 1. September 2026: Dieser Client kennt die Spielart `build` samt
 * Mauern — und dass eine Mauer den Zug NICHT beendet. Der Sprung von 1 auf 4
 * holt nach, was am Modul laengst stand (2 Spielart, 3 Barrieren, 4 Mauer je
 * Zug); gemeldet hatte der Client bis eben die 1.
 *
 * 6 seit dem 06.11.2026: Dieser Client zeigt die Doppelmauer in Extreme an
 * (`mauernJeZug`, `mauernDiesenZug`, `mauerPause`) und zeichnet das grosse
 * 12 x 11-Brett mit eigenen Trefferflaechen. Ein Client der 5 spielt dort
 * richtig weiter, erklaert nur die Mauerpause nicht — deshalb darf er noch
 * beitreten (SUPPORTED_MODULE_VERSIONS im Server).
 */
export const FILLER_MODULE_VERSION = 6;

/**
 * 2 seit dem 1. September 2026, wenige Stunden nach der 1. Dieser Client
 * schickt den ganzen Zug als EINEN Zettel (`plan`) statt Feld fuer Feld, und
 * er kennt die Spielart in der Sicht. Wer die 1 meldet, wird beim Beitritt
 * abgewiesen — seine Aktionen gibt es nicht mehr.
 */
export const EILAND_MODULE_VERSION = 2;

/**
 * 1 seit dem 4. September 2026 — die erste Fassung ueberhaupt. Tafelrunde ist
 * das neunte Spiel und hat noch keine Protokollgeschichte; die Zeile steht
 * trotzdem ausgeschrieben da, damit die naechste Aenderung eine Zahl zum
 * Hochsetzen findet und nicht die stille 1 aus `moduleVersionFor`.
 */
export const TAFELRUNDE_MODULE_VERSION = 1;

/**
 * 1 seit dem 6. September 2026 — die erste Fassung. Golf ist wie Feldherr
 * Echtzeit im Gleichschritt (siehe SPEZIFIKATION-GOLF.md): Ueber die Leitung
 * gehen nur Schlaege, die eigentliche Ballphysik rechnet jedes Geraet selbst.
 *
 * 2 seit dem 06.09.2026 abends (Physik: Geistphase, gemeinsamer Abschlag),
 * 3 seit dem 21.09.2026 (Bots: Sand und Eis, Portalpaare, Tempo ins Portal).
 * Die Bots laufen auf jedem Geraet — mit verschiedenem Bot laufen zwei Geraete
 * aus derselben Zugliste auseinander, genau wie bei der Physik.
 *
 * 4 seit dem 22.09.2026: Die Sicht traegt die Bahnfolge als Kennungen
 * (`bahnen`), das Modul zieht sie einmal beim Start. Ein Client von davor
 * zoege sie weiter selbst aus seinem Katalog und liefe mit der ersten neuen
 * Bahn still auseinander.
 *
 * 5 seit dem 22.09.2026 nachts: Die Bots proben Beschleuniger, Drehkreuze,
 * Strudel und Sprungfelder mit der echten Physik, Bumper versperren Sicht
 * und Wegfeld. Ein alter und ein neuer Bot spielen aus derselben Saat
 * verschiedene Schlaege.
 *
 * 6 seit dem 23.09.2026: Fun-Modus. Die Sicht traegt `modus`, und im
 * Fun-Modus zieht jedes Geraet je Loch einen Modifikator (Wind, Regen,
 * Riesenball …), den Physik und Bots mitrechnen. Ein Client von davor
 * spielte einen Fun-Tisch klassisch.
 *
 * 7 seit dem 23.09.2026: Strudel halten keinen Ball mehr auf einer Dauerbahn
 * fest (Drall lenkt nur, Energiebilanz im Trichter, Rasenreibung im
 * Strudel, Auswurf legt den Ball ab). Dieselbe Zugliste rollt anders.
 *
 * 8 seit dem 23.09.2026: Power-ups im Fun-Modus (Turbo, Magnet, Geist,
 * Schild). Felder je Loch aus Saat und Bahn, Einsammeln und Wirkung in der
 * Physik, Bots planen damit. Ein Client von davor rechnete ein Fun-Loch
 * ohne Felder — eine andere Partie aus derselben Zugliste.
 *
 * 9 seit dem 23.09.2026: Störschläge im Fun-Modus (Bombe, Klebefeld,
 * Tausch). Die Zugliste kennt einen zweiten Zugtyp (`art: 'ausloesen'`),
 * die Felder eines Fun-Lochs werden aus sieben statt vier Arten gezogen, und
 * die Bots lösen aus. Ein Client von davor läse einen Auslöse-Zug als Schlag.
 *
 * 10 seit dem 23.09.2026: Die Bots holen Störfelder auch mit einem kleinen
 * Umweg, zielen Bombe und Klebefeld anders und warten auf einen rollenden
 * Führenden (bot-stoer.ts). Dieselbe Zugliste spielt am Bot-Tisch anders.
 */
export const GOLF_MODULE_VERSION = 10;

/**
 * 1 seit dem 18. September 2026 — die erste Fassung. Die Partykiste ist das
 * zwoelfte Spiel: Partyminispiele als ein Turnier (sechs zum Start, neun seit
 * dem 19.09.2026), 4 bis 12 Sitze.
 * Steht ausgeschrieben da, damit die naechste Aenderung eine Zahl zum
 * Hochsetzen findet und nicht die stille 1 aus `moduleVersionFor`.
 *
 * 2 seit dem 22.09.2026: Kategorien-Battle, Mehrheitsraten und Regel-Karte,
 * dazu `regelKarte` in jeder Sicht. Ein Client der Fassung 1 kennt die
 * neuen Runden nicht — die Weiche in Runden.tsx liefe ins Leere.
 *
 * 3 seit dem 22.09.2026: die Spielmodi — Aufstellung des Team-Abends
 * (Aktion `lagerwechsel`), dazu `modus`, `paket`, `eskalation`, `lager`,
 * `lagerTabelle`, `aufstellung` in der Sicht. Ein Client der Fassung 2
 * zeigte im Team-Abend die erste Runde, die noch nichts annimmt.
 *
 * 4 seit dem 23.09.2026: Bombe, 10 Sekunden und Koenigsbecher mit ihren
 * Aktionen. Ein Client der Fassung 3 kennt die Runden nicht.
 *
 * 5 seit dem 06.12.2026: Wellenlaenge und Zeitstrahl, „Kenn ich nicht"
 * (`kennIchNicht`), `finale` und `werBinIchThemen` in der Sicht. Ein Client
 * der Fassung 4 kennt die zwei Runden nicht.
 */
export const PARTYKISTE_MODULE_VERSION = 5;

/**
 * 1 seit dem 22. September 2026 — die erste Fassung. BroCooked ist wie Golf
 * Echtzeit im Gleichschritt: Ueber die Leitung gehen nur Eingaben, die Kueche
 * rechnet jedes Geraet selbst (docs/SPEZIFIKATION-BROCOOKED.md). Wer die
 * Kuechenrechnung aendert, setzt diese Zahl hoch — zwei Geraete mit
 * verschiedener Kueche rechnen aus derselben Eingabeliste verschiedene
 * Partien, und genau das haelt die Versionsgrenze des Gateways auseinander.
 */
export const BROCOOKED_MODULE_VERSION = 1;

/**
 * 1 seit dem 25. September 2026 — die erste Fassung. Klassisches Schach zu
 * zweit; die Zuege kommen vollstaendig als `legalActions`.
 *
 * 2 seit dem 22.10.2026: Schachuhr, Zugliste, geschlagene Figuren und
 * Vorab-Ziele in der Sicht, dazu die Aktion `aufgeben`. Ein Client der
 * Fassung 1 zeigte an einem Tisch mit Uhr keine Zeit und verloere still.
 */
export const BROCHESS_MODULE_VERSION = 2;

/**
 * 1 seit dem 4. November 2026 — die erste Fassung. Pinguine einsauen, die
 * Zuege kommen vollstaendig als `legalActions`.
 */
export const DRECKBRO_MODULE_VERSION = 1;

const MODULE_VERSIONS: Record<string, number> = {
  doppelkopf: DOPPELKOPF_MODULE_VERSION,
  wizard: WIZARD_MODULE_VERSION,
  feldherr: FELDHERR_MODULE_VERSION,
  mememory: MEMEMORY_MODULE_VERSION,
  easypoker: EASYPOKER_MODULE_VERSION,
  filler: FILLER_MODULE_VERSION,
  eiland: EILAND_MODULE_VERSION,
  tafelrunde: TAFELRUNDE_MODULE_VERSION,
  golf: GOLF_MODULE_VERSION,
  partykiste: PARTYKISTE_MODULE_VERSION,
  brocooked: BROCOOKED_MODULE_VERSION,
  brochess: BROCHESS_MODULE_VERSION,
  dreckbro: DRECKBRO_MODULE_VERSION,
  wuerfelglanz: 1,
  brobluff: 1,
  kegeln: 1,
  kart: 1,
  brolegends: 12,
  bauernskat: 1,
  maumau: 1,
  schwimmen: 1,
  tabro: 1,
};

/** Version fuer den Beitritt. Unbekannte Spiele bekommen die 1. */
export function moduleVersionFor(gameId: string): number {
  return MODULE_VERSIONS[gameId] ?? 1;
}

export interface Card {
  id: number;
  suit: string;
  rank: string;
}

export interface PlayedCard {
  seat: number;
  card: Card;
}

export interface RoundSpecialPoint {
  kind: 'fuchs' | 'karlchen' | 'doppelkopf' | 'charlie' | 'herzdurchlauf';
  party: 're' | 'kontra';
  trickIndex: number;
}

/** Abrechnung einer Doppelkopf-Runde (kommt aus der Engine, wird nur gezeigt). */
export interface RoundResult {
  rePoints: number;
  kontraPoints: number;
  winner: 're' | 'kontra' | null;
  value: number;
  specials: RoundSpecialPoint[];
  scores: Record<number, number>;
  isSolo: boolean;
  soloSeat: number | null;
  /**
   * Der Sieg ist wegen zu niedriger Ansage gedreht worden (Hausregel Feigling).
   * `winner` ist dann NICHT die Partei mit den meisten Augen — ohne diesen
   * Hinweis sieht die Abrechnung wie ein Rechenfehler aus.
   */
  feigling?: boolean;
}

export interface RoundView {
  seat: number;
  phase: string;
  hand: Card[];
  legal: Card[];
  handCounts: Record<number, number>;
  currentTrick: PlayedCard[];
  /** Feldnamen wie in der Engine: `played` und `winnerSeat`. */
  lastTrick: { winnerSeat: number; played: PlayedCard[] } | null;
  turn: number;
  announcements: { re: boolean; kontra: boolean; reAbsage: number; kontraAbsage: number };
  /**
   * Wer was gesagt hat. Beides öffentlich und am Tisch zu hören — die
   * `announcements` oben halten nur fest, OB Re gefallen ist, nicht von wem.
   * `vorbehalte` führt auch das „gesund" mit `kind: null`.
   *
   * Solange die Abfrage läuft, steht bei fremden Sitzen `'geheim'`: Alle
   * erklären gleichzeitig, also sieht man nur, DASS jemand geantwortet hat.
   * Mit dem Ende der Phase liegt alles offen.
   */
  vorbehalte: { seat: number; kind: string | null; solo?: string }[];
  ansagen: { seat: number; level: number }[];
  myParty: string | null;
  /** Öffentlich bekannte Parteizugehörigkeit, im Solo verrät sie den Solisten. */
  knownParties: Record<number, string>;
  /** Was gespielt wird: Normalspiel, Hochzeit, Armut oder ein Solo. */
  gameType: { kind: string; solo?: string };
  /**
   * Rangfolge der Karten. `trumps` enthält die Trumpfkarten als `Farbe+Wert`.
   * Der Client rechnet daraus nichts aus, er liest nur ab, was Trumpf ist —
   * welche Karte Trumpf ist, entscheidet allein das Spielmodul.
   */
  order: { trumps: string[]; fehl?: Record<string, string[]> };
  standings: Record<number, number>;
  /** Gewonnene Stiche je Sitz, immer gefuellt. */
  trickCounts?: Record<number, number>;
  /**
   * `reason` benennt den Anlass: `trick`, `hochzeit`, `armut` oder `schweine`.
   * Ohne ihn stand im Blatt immer "Der erste Stich hatte N Augen" — bei einer
   * Hochzeit ist es der Klaerungsstich, und bei Schweinen oder Armut gibt es
   * ueberhaupt keinen Stich.
   */
  pendingPflichtansage: {
    seat: number;
    trickPoints: number;
    canDecline: boolean;
    reason?: string;
  } | null;
  /**
   * Sitze, die die Schweine halten. Nur gefuellt, wenn der Schweine-Ausloeser
   * aktiv ist — sonst waere es Geheimwissen, das der Server nicht herausgibt.
   */
  schweineSeats?: number[];
  /**
   * Kartenordnung je waehlbarem Solo, nur in der Vorbehaltsabfrage.
   *
   * Damit sortiert der Client die Hand vorab um, wenn ein Solo angetippt aber
   * noch nicht bestaetigt ist. Die Ordnung kommt vom Server — welche Karte
   * Trumpf ist, rechnet der Client nie selbst aus.
   */
  soloVorschau?: Record<string, { trumps: string[]; fehl?: Record<string, string[]> }>;
  /** Sitze mit noch offenem Pflichtsolo. Leer, wenn die Regel aus ist. */
  pflichtsoloOffen?: number[];
  result: RoundResult | null;
  isMyTurn: boolean;
  /** Dieser Sitz schuldet seine Vorbehaltsantwort noch (gleichzeitige Abfrage). */
  vorbehaltOffen?: boolean;
  armut: { role: string | null; awaiting: string | null; handoverSize: number };
  /** Wer die Armut spielt. Fehlt bei einem aelteren Server. */
  armutSitz?: number | null;
  /** Angesagte Ruecktruempfe der Armut; null ohne die Regel oder vor dem Tausch. */
  ruecktruempfe?: number | null;
}

/** Was jede Partiesicht hat, egal welches Spiel. */
export interface BaseGameView {
  roundIndex: number;
  totalRounds: number;
  scores: Record<number, number>;
  finished: boolean;
  spectator: boolean;
}

export interface GameView extends BaseGameView {
  round: RoundView | null;
  nextMultiplier: number;
  /**
   * Anlauf innerhalb derselben Runde: Ein Schmeissen gibt neu, ohne dass
   * `roundIndex` steigt. Fehlt bei einem aelteren Server.
   */
  attempt?: number;
}

// ---------------------------------------------------------------------------
// Zauberer
// ---------------------------------------------------------------------------

export interface WizardRoundView {
  seat: number | null;
  /** 'trump' | 'bidding' | 'playing' | 'finished' */
  phase: string;
  roundNumber: number;
  handSize: number;
  seats: number[];
  dealer: number;
  hand: Card[];
  legal: Card[];
  legalBids: number[];
  /** Blinde erste Runde: fremde Karten sichtbar, die eigene nicht. */
  blind: boolean;
  blindHands: Record<number, Card[]> | null;
  handCounts: Record<number, number>;
  /** Solange verdeckt angesagt wird, steht hier höchstens die eigene Ansage. */
  bids: Record<number, number>;
  bidsRevealed: boolean;
  /** Summe aller Ansagen — null, solange verdeckt. */
  bidTotal: number | null;
  tricks: Record<number, number>;
  currentTrick: PlayedCard[];
  lastTrick: { winnerSeat: number; played: PlayedCard[] } | null;
  turn: number;
  isMyTurn: boolean;
  /** Aufgedeckte Karte des Rests. Null heißt: kein Trumpf. */
  upcard: Card | null;
  trump: string | null;
  /** Sitz, der gerade die Trumpffarbe nennen muss. */
  awaitingTrump: number | null;
  order: { trumps: string[]; fehl?: Record<string, string[]> };
  result: {
    bids: Record<number, number>;
    tricks: Record<number, number>;
    scores: Record<number, number>;
  } | null;
}

/** Eine abgerechnete Runde, wie sie in der Punktetafel steht. */
export interface WizardRoundSummary {
  roundIndex: number;
  roundNumber: number;
  dealer: number;
  upcard: Card | null;
  trump: string | null;
  bids: Record<number, number>;
  tricks: Record<number, number>;
  scores: Record<number, number>;
  totals: Record<number, number>;
  /**
   * Der letzte Stich der Runde. Die Sicht zeigt nach der letzten Karte schon
   * die neue Runde (`lastTrick: null`) — ohne dieses Feld bekäme niemand die
   * letzte Karte zu sehen. Fehlt bei Partien von vor dem 04.12.2026.
   */
  letzterStich?: { winnerSeat: number; played: PlayedCard[] } | null;
}

export interface WizardGameView extends BaseGameView {
  round: WizardRoundView | null;
  history: WizardRoundSummary[];
}

// ---------------------------------------------------------------------------
// Cambio
// ---------------------------------------------------------------------------

/**
 * Ein Platz in einer Hand, so wie ihn dieser Betrachter sieht.
 *
 * `card: null` heißt verdeckt — für ihn. Der Client blendet nichts selbst
 * aus: Was hier steht, hat der Server bereits gefiltert.
 */
export interface CambioSlot {
  index: number;
  card: Card | null;
}

/** Ein Platz als Ziel einer Aktion. */
export interface CambioTarget {
  seat: number;
  index: number;
}

export interface CambioMove {
  nr: number;
  seat: number;
  from: 'stock' | 'discard' | 'drawn' | CambioTarget;
  to: 'discard' | 'drawn' | CambioTarget;
}

export interface CambioRoundView {
  lastMove?: CambioMove;
  readonly inspection?: 'opening' | 'peek';
  drawnEffect?: 'peekOwn' | 'peekOther' | 'blindSwap' | 'lookAndSwap' | null;
  seat: number | null;
  /** 'turn' | 'decide' | 'action' | 'finished' */
  phase: string;
  seats: number[];
  dealer: number;
  /** Der Regelsatz — der Tisch zeigt an, welche Aktionskarten gelten. */
  rs: Record<string, unknown>;
  /** Alle Hände, je Karte nur sichtbar, wenn dieser Sitz sie kennt. */
  hands: Record<number, CambioSlot[]>;
  stockCount: number;
  topDiscard: Card;
  /** Gezogene Karte — nur für den, der sie gerade hält. */
  drawn: Card | null;
  /** 'peekOwn' | 'peekOther' | 'blindSwap' | 'lookAndSwap' */
  pendingAction: string | null;
  /** Bei der Dame: der bereits angesehene Platz. */
  lookedAt: CambioTarget | null;
  turn: number;
  isMyTurn: boolean;
  legal: Action[];
  caller: number | null;
  afterCall: number[];
  result: {
    raw: Record<number, number>;
    scores: Record<number, number>;
    caller: number | null;
    callSucceeded: boolean | null;
    hands: Record<number, Card[]>;
  } | null;
}

/** Eine abgerechnete Runde, wie sie in der Punktetafel steht. */
export interface CambioRoundSummary {
  roundIndex: number;
  dealer: number;
  caller: number | null;
  callSucceeded: boolean | null;
  raw: Record<number, number>;
  scores: Record<number, number>;
  totals: Record<number, number>;
}

export interface CambioGameView extends BaseGameView {
  round: CambioRoundView | null;
  history: CambioRoundSummary[];
}

// ---------------------------------------------------------------------------
// Skat
// ---------------------------------------------------------------------------

/** Abrechnung einer Skat-Gabe (kommt aus der Engine, wird nur gezeigt). */
export interface SkatResult {
  gameType: { kind: string; trump?: string };
  declarer: number | null;
  reizWert: number;
  spielwert: number;
  gewonnen: boolean;
  ueberreizt: boolean;
  schneider: boolean;
  schwarz: boolean;
  declarerAugen: number;
  punkte: Record<number, number>;
  durchmarsch: number | null;
  /** Ramsch: Sitze ohne einen einzigen Stich. */
  jungfrauen: number[];
  /** Angesagte Patrouillen, die in den Spielwert eingingen. */
  patrouillen: number;
}

/** Eine Zeile des Reizrechners. Alles darin hat der Server gerechnet. */
export interface SkatReizZeile {
  /** 'C' | 'S' | 'H' | 'D' | 'grand' | 'saechsisch' | 'null' */
  spiel: string;
  grundwert: number;
  spitzen: number;
  mit: boolean;
  maxWert: number;
}

export interface SkatRoundView {
  seat: number;
  /** 'reizen' | 'schieben' | 'skat' | 'druecken' | 'ansage' | 'stich' | 'vorbei' */
  phase: string;
  dealer: number;
  hand: Card[];
  legal: Card[];
  handCounts: Record<number, number>;
  trick: PlayedCard[];
  lastTrick: { winner: number; played: PlayedCard[] } | null;
  turn: number | null;
  gameType: { kind: string; trump?: string } | null;
  /** Trumpfkarten als `Farbe+Wert`, absteigend. Der Client rechnet nichts aus. */
  trumpfKeys: string[];
  reiz: {
    wert: number;
    gebot: number | null;
    amZug: number | null;
    rolle: string | null;
    /** Werte, die jetzt gesagt werden dürfen — die Leiter des Rechners. */
    stufen: number[];
  };
  /** Was die eigene Hand je Spielart hergibt. Nur während des Reizens gefüllt. */
  reizHilfe: SkatReizZeile[];
  declarer: number | null;
  reizWert: number;
  handSpiel: boolean;
  ouvert: boolean;
  schneiderAngesagt: boolean;
  schwarzAngesagt: boolean;
  kontra: boolean;
  re: boolean;
  hirsch: boolean;
  /** Angesagte Patrouillen des Alleinspielers ('schwarz' | 'rot'). */
  patrouillen: string[];
  /** Patrouillen, die man selbst gerade ansagen könnte (nur in der Ansage). */
  meinePatrouillen: string[];
  /** Schieberamsch: wer schiebt, ob er aufnahm, wie oft schon verdoppelt wurde. */
  schiebenSitz: number | null;
  schiebenAufgenommen: boolean;
  ramschFaktor: number;
  trickCounts: Record<number, number>;
  augen: Record<number, number>;
  /** Offene Hand des Alleinspielers bei Ouvert, sonst null. */
  ouvertHand: Card[] | null;
  result: SkatResult | null;
  isMyTurn: boolean;
  neuGeben: boolean;
  ramschAn: boolean;
  /** Tischvarianten, aus denen der Client seine Ansage-Kacheln baut. */
  saechsischAn: boolean;
  patrouillenAn: boolean;
  /** Nicht-Karten-Aktionen dieses Sitzes als Typen ('reizWeiter', 'kontra', …). */
  aktionen: string[];
}

export interface SkatGameView extends BaseGameView {
  round: SkatRoundView | null;
  /** Bock-Faktor der laufenden Gabe. */
  bock: number;
  /**
   * Die Gabe, deren Abrechnung gerade liegt (nur in der Zwischenpause), mit den
   * Punkten samt Bock. `roundIndex` und `bock` zaehlen dann schon die naechste.
   * Fehlt bei aelteren Servern.
   */
  beendet?: { nummer: number; bock: number; punkte: Record<number, number> } | null;
}

export interface Action {
  type: string;
  seat: number;
  [key: string]: unknown;
}

/**
 * Der Typparameter ist die Sicht des jeweiligen Spiels. Vorgabe ist die des
 * Doppelkopfs, damit bestehender Code unveraendert bleibt; der Zauberer-Tisch
 * setzt `ViewMessage<WizardGameView>` ein.
 */
export interface ViewMessage<V = GameView> {
  v: number;
  game: string;
  type: 'view';
  tableId: string;
  revision: number;
  seat: number | null;
  view: V;
  legalActions: Action[];
  currentActor: number | null;
  turnDeadline: number | null;
  /** Frist einer Schaupause (Abrechnung, gleichzeitige Vorbehaltsabfrage). */
  interludeDeadline: number | null;
  /**
   * Frist der laufenden PHASE — anders als die Schaupause laeuft sie, waehrend
   * noch gehandelt werden darf. Heute setzt sie nur Tafelrunde: Dort ruesten
   * alle gleichzeitig, und `turnDeadline` faellt bei jeder Aktion irgendeines
   * Sitzes auf den vollen Wert zurueck.
   */
  phaseDeadline: number | null;
  botSeats: number[];
  leftSeats: number[];
  finished: boolean;
  ruleSetVersion: number;
}

export interface SeatInfo {
  seat: number;
  displayName: string | null;
  /** Kennung für den Sprung zum Profil. Null bei freien Plätzen und Bots. */
  accountId: string | null;
  isBot: boolean;
  /** Profilbild-URL oder null. */
  avatarUrl: string | null;
  /**
   * Farbwunsch dieses Sitzes (Platz in der Farbtabelle des Spiels) oder null.
   *
   * Nur ein WUNSCH: Der Server prüft ihn nicht gegen die anderen Sitze.
   * Doppelfrei wird er erst im Spiel — bei Golf durch `farbtafel`, dieselbe
   * reine Funktion auf jedem Gerät. Ältere Server schicken das Feld nicht,
   * deshalb optional.
   */
  farbe?: number | null;
  /**
   * Ob dieser Sitz ein Gastkonto ist — kein Ergebnis daraus zaehlt fuer die
   * Rangliste, und die Anzeige darf ihn dezent kennzeichnen. Aeltere Server
   * schicken das Feld nicht, deshalb optional wie `farbe`.
   */
  gast?: boolean;
  /**
   * Getragener Skin (`skin-<figur>`, siehe `spind/skin.ts`) oder null — damit
   * der Kartentisch jeden als seinen Pinguin zeigt. Aeltere Server schicken
   * das Feld nicht; dann sitzt dort der Start-Pinguin.
   */
  skin?: string | null;
}

/** Spielstärke der Bots eines Tisches. Spiegelbild von game-api BotLevel. */
export type BotLevel = 'anfaenger' | 'standard' | 'experte' | 'genie';

export interface TableMessage {
  v: number;
  game: string;
  type: 'table';
  tableId: string;
  status: 'waiting' | 'running' | 'finished' | 'abandoned';
  seats: SeatInfo[];
  missing: number;
  rounds: number;
  visibility: 'public' | 'on_request' | 'club_only';
  /** Clantisch bewusst angehalten. */
  paused: boolean;
  /** Eingestellte Bot-Spielstärke (derzeit nur beim Doppelkopf ausgewertet). */
  botLevel: BotLevel;
  /**
   * Kennung und Version des Regelsatzes (seit dem 22.09.2026). Ändert Sitz 0
   * ihn in der Lobby (`setRules`), ändert sich dieser Wert, und der
   * Bildschirm holt den Regelsatz neu. Fehlt bei älteren Servern.
   */
  regelstand?: string;
  /**
   * Übungstisch aus dem Lernpfad (seit dem 17.10.2026): Der Doppelkopftisch
   * zeigt dann Tipps und „Übungsrunde". Kommt vom Server, damit es auf jedem
   * Gerät gilt und nicht nur auf dem, das den Tisch angelegt hat. Fehlt bei
   * älteren Servern — dann eben ein gewöhnlicher Tisch.
   */
  uebung?: boolean;
}

export interface PartyMessage {
  v: number;
  game: string;
  type: 'party';
  tableId: string;
  standings: { seat: number; points: number; place: number; left: boolean }[];
  seats: SeatInfo[];
  /** Gebuchte Trophäen je Sitz, gefüllt erst nach Partie-Ende. */
  trophies?: { seat: number; delta: number; reason: string }[];
  /** Zählt die Partie für die Rangliste? Fehlt bei älteren Servern. */
  gewertet?: boolean;
  /** Sieges-Kisten nach Partie-Ende je Sitz: Art oder `voll` (Regal hatte keinen Platz). */
  kisten?: { seat: number; art?: string; voll?: boolean }[];
  /** Cup-Pokale nach Partie-Ende je Sitz (BroweGGames-Cup). Fehlt bei älteren Servern. */
  cupPokale?: { seat: number; pokale: number; boost: number; plus?: number }[];
}

export interface ErrorMessage {
  v: number;
  type: 'error';
  code: string;
  messageKey: string;
}

/**
 * Ein Zuruf vom Tisch. Traegt keine Revision — ein Zuruf ist ein Moment,
 * kein Zustand, und wer ihn verpasst, hat nichts zu holen.
 */
export interface EmoteMessage {
  v: number;
  game: string;
  type: 'emote';
  tableId: string;
  seat: number;
  emote: string;
}

/**
 * Takt-Herzschlag eines Echtzeitspiels (Feldherr), weitergereicht wie ein
 * Zuruf: keine Revision, kein Zustand. Wer einen verpasst, bekommt in 200 ms
 * den naechsten.
 */
/**
 * Kartfunk des Pinguin-Kartrennens: der Stand der Karts eines anderen
 * Geräts, vom Gateway nur weitergereicht (minispiele/kart/funk.ts).
 */
export interface KartfunkMessage {
  readonly v: number;
  readonly game: string;
  readonly type: 'kartfunk';
  readonly tableId: string;
  /** Sitz des Absenders — vom Server gestempelt. */
  readonly seat: number;
  readonly zeit: number;
  readonly d: readonly number[];
  readonly e?: readonly (readonly number[])[];
  /** Laufzeit des Absenders zum Server in ms (halber Ping), seit dem 08.12.2026; ältere Clients senden sie nicht. */
  readonly l?: number;
}

/** Antwort des Servers auf einen Kartfunk mit `echo` (nur an den Absender): daran misst das Gerät seinen Ping. */
export interface KartechoMessage {
  readonly v: number;
  readonly game: string;
  readonly type: 'kartecho';
  readonly tableId: string;
  readonly echo: number;
}

export interface TaktMessage {
  v: number;
  game: string;
  type: 'takt';
  tableId: string;
  /** Sitz des Absenders, vom Server gestempelt. */
  seat: number;
  /** Takt, bis zu dem das andere Geraet gerechnet hat. */
  takt: number;
  /** 40er-Taktgrenze, zu der die Pruefsumme gehoert. */
  grenzTakt: number;
  pruef: string;
  /**
   * Wie viele Zuege der Absender aus der Serverliste schon hat. Damit weiss
   * die Gegenseite, ob IHR letzter Zug drueben angekommen ist — der
   * Gleichschritt haengt daran. Fehlt das Feld, spricht ein aelterer
   * Client; dann gilt die alte Regel.
   */
  zuege?: number;
}

/**
 * Eine Reaktion vom Tisch: ein Emoji, das der Gegner abgeschickt hat.
 *
 * Traegt nur die Nummer im Zeichenvorrat, nicht das Zeichen selbst — der
 * Server kennt den Vorrat nicht und soll ihn nicht kennen. Wie ein Zuruf
 * ohne Revision: ein Moment, kein Zustand.
 */
export interface ReaktionMessage {
  v: number;
  game: string;
  type: 'reaktion';
  tableId: string;
  seat: number;
  zeichen: number;
  /** Statt des Emojis ein gesammeltes Motiv (Mememory). */
  motiv?: string;
}

export type ServerMessage<V = GameView> =
  | ViewMessage<V>
  | PartyMessage
  | TableMessage
  | EmoteMessage
  | TaktMessage
  | KartfunkMessage
  | KartechoMessage
  | ReaktionMessage
  | ErrorMessage;
