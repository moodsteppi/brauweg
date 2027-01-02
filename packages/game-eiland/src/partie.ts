/**
 * Spielzustand und Regeln von Eiland.
 *
 * Reine Logik: kein Netz, keine Datenbank, keine Uhr, kein Zufall ausser dem
 * uebergebenen Seed (game-api, Grundsatz 1).
 *
 * Das Spiel: Zwei Spieler, eine Karte aus Gras, Fluessen, Seen und Bergen.
 * Jeder startet auf einer Ecke und verteilt je Runde KACHELN (sein
 * Kontingent: zwei, plus eine je Haus auf eigenem Land) auf Felder an seinem
 * Rand. Seit dem 06.12.2026 ist das ein Bietspiel und kein Wettlauf mehr
 * (Gebote-Modell, abgestimmt mit Niklas, docs/EILAND-UEBERARBEITUNG-2026-12-06.md
 * Abschnitt E4). Vorher entschied an zwei Stellen das Glueck — der Muenzwurf
 * um Streitfelder und das "nicht gesetzt ist Einsatz" —, und das machte
 * Eiland zu einem zweiten Filler mit Wuerfel. Jetzt gilt:
 *
 *   - FREIES oder UMKAEMPFTES Feld: Wer mehr setzt, nimmt es (Stufe 1).
 *     Gleichstand, auch 0:0 auf einem umkaempften, laesst es umkaempft —
 *     halb/halb, niemandes Feld. Auf einem Fluss ohne Bruecke kostet das
 *     Einnehmen eine Kachel mehr; danach steht dort eine Bruecke.
 *   - GEGNERISCHES Feld Stufe 1: Widerstand ist 1 plus das, was der Besitzer
 *     diese Runde selbst draufgelegt hat. Wer mehr setzt, erobert. Eine
 *     Bruecke hat keinen Eigenwiderstand (1 statt 2 unverteidigt) — sie ist
 *     die Schwachstelle, die ein Fluss in eine Front reisst.
 *   - EIGENES Feld Stufe 1: Mindestens zwei Kacheln und kein Angriff machen
 *     es zu Stufe 2 — fuer immer eigen. Wird es angegriffen und gehalten,
 *     bricht die Verstaerkung, das Feld bleibt Stufe 1. Bruecken nie.
 *   - HAEUSER wechseln mit dem Feld den Besitzer und mit ihnen das Einkommen.
 *
 * Nicht gesetzte Kacheln verfallen. Geboten werden darf am eigenen Rand, so
 * wie er zu RUNDENBEGINN war — und seit der zweiten Regelrunde (06.12.2026,
 * abends, mit Niklas) ein Feld dahinter: KETTE. Ein freies Feld, das an ein
 * Randziel desselben Zettels grenzt, darf mitgeboten werden; es zaehlt nur,
 * wenn das vordere Feld in dieser Runde wirklich an den Bieter geht. Sonst
 * verfallen seine Kacheln dort. Weiter als zwei Felder in die Tiefe geht es
 * nicht. Kreuzen sich zwei Ketten, werden sie vor allen Feldern geklaert
 * (`klaereKetten`).
 *
 * Ebenfalls seit der zweiten Regelrunde:
 *   - UEBERSCHUSS: Mehr Kacheln auf einem freien Feld als noetig, und der
 *     Gegner bietet dort gar nicht — dann ist es sofort Stufe 2.
 *   - BRUECKENBAU: Eine einzelne Kachel auf einem Fluss verfaellt nicht mehr,
 *     sie bleibt als Baufortschritt liegen (`bau`). Dann reicht beim
 *     naechsten Mal eine Kachel fuer die fertige Bruecke.
 *
 * Gleichzeitig ziehen beide nach wie vor: Beide fuellen ihren Zettel, ohne den
 * des anderen zu sehen; erst wenn beide abgegeben haben, wird aufgeloest.
 *
 * Die Karte ist eine FAIRE ZUFALLSKARTE: Das Gelaende wird frei gewuerfelt und
 * danach vermessen (fairness.ts); Haeuser liegen nur dort, wo beide Gebiete
 * gleich weit hinkommen. Den Nebel gibt es seit dem 06.12.2026 nicht mehr —
 * beide sehen die ganze Karte.
 *
 * Warum `currentActor` trotz Gleichzeitigkeit einen Sitz nennt (siehe amZug):
 * Die Plattform haengt Zugzeit, Bot-Uebernahme und die Verlassen-Regel daran.
 * Ein Modul, das dauerhaft `null` meldet, bekommt von ihr keinen einzigen
 * Timer — es waere ein Echtzeitspiel wie Feldherr und muesste seine Uhr selbst
 * mitbringen. Der Server prueft `currentActor` beim Handeln NICHT; wer an der
 * Reihe ist, entscheidet allein dieses Modul, und hier darf jeder handeln,
 * solange sein Zettel noch nicht abgegeben ist.
 */

import { baueFaireKarte, gebietsKosten, hausDifferenz } from './fairness.js';
import {
  BERG,
  FLUSS,
  GRAS,
  ORNAMENTARTEN,
  type Saat,
  WASSER,
  abstand,
  baueZufall,
  istBegehbar,
  mischeplaetze,
  nachbarn,
  startEcke,
} from './karte.js';
import type { EilandRegeln } from './regeln.js';

export { BERG, FLUSS, GRAS, WASSER, nachbarn, startEcke };

/**
 * Notbremse gegen eine Partie, die sich nicht selbst beendet.
 *
 * Mit dem Gebote-Modell gibt es Kaempfe, die nie entschieden werden: Eine
 * Bruecke laesst sich nicht verstaerken und fuer eine Kachel erobern, und
 * zwei Spieler koennen sie sich Runde um Runde abnehmen. Auf den Flusskarten
 * vom 06.12.2026 liegen oft ganze Fronten aus Bruecken; in der Simulation
 * (Bot gegen Bot) liefen so 5 von 500 Partien ueber 500 Runden. Das
 * automatische Ende greift dort nicht, weil die Gebiete sich ueber die
 * Bruecken beruehren.
 *
 * Gezaehlt werden deshalb Runden OHNE FORTSCHRITT: kein freies Feld
 * eingenommen oder umkaempft geworden, nichts verstaerkt, kein Nicht-
 * Brueckenfeld erobert. Ein Brueckenwechsel ist kein Fortschritt, er ist
 * morgen wieder rueckgaengig. Vier solche Runden in Folge beenden die
 * Partie. Wer noch freies Land vor sich hat, kommt nicht dahin — eine
 * Kachel ins Freie ist Fortschritt.
 */
export const LEERRUNDEN_MAX = 4;

/**
 * Und der Deckel darueber: Nach so vielen Runden ist Schluss, egal was
 * geschieht. 100 Felder, und eine Partie braucht im Mittel 25 bis 45 Runden
 * (werkzeug/eiland-simulation.mjs); bei 60 Sekunden je Runde waeren 100
 * Runden ueber anderthalb Stunden — wer bis dahin nicht fertig ist, spielt
 * Pingpong. Ohne Deckel haette eine Partie, in der jede Runde irgendein
 * Feld hin und her wechselt, kein Ende.
 */
export const RUNDEN_MAX = 100;

/**
 * Kacheln je Runde ohne ein einziges Haus.
 *
 * Zwei und nicht eins, wie es bis zum 06.12.2026 hiess: Seit ein Fluss zwei
 * Kacheln kostet, saesse ein Spieler ohne Haus hinter einem Fluss fest — er
 * koennte ihn nie ueberqueren, waehrend der andere mit seinen Haeusern
 * alles einsammelt. In der Simulation (Bot gegen Bot) endete so jede dritte
 * Partie mit einem Spieler, der ab Runde zehn kein Feld mehr bekam; der
 * mittlere Abstand am Ende lag bei 48 Feldern.
 */
export const GRUNDKONTINGENT = 2;

// ---------------------------------------------------------------------------
// Zustand
// ---------------------------------------------------------------------------

/**
 * Wie ein Feld in der Aufloesung ausging.
 *
 * - `eingenommen`: freies oder umkaempftes Feld, einer hat mehr gesetzt.
 * - `umkaempft`: Gleichstand mit mindestens einer wirksamen Kachel — das Feld
 *   ist (oder bleibt) halb/halb.
 * - `erobert`: gegnerisches Stufe-1-Feld, der Angriff war groesser als der
 *   Widerstand.
 * - `gehalten`: angegriffen, aber nicht erobert.
 * - `verstaerkt`: eigenes Feld, mindestens zwei Kacheln, kein Angriff —
 *   jetzt Stufe 2.
 * - `gebrochen`: eigenes Feld, mindestens zwei Kacheln zum Verstaerken, aber
 *   angegriffen. Gehalten, doch die Verstaerkung bricht (E7 zeigt das).
 * - `gebaut`: eine einzelne Kachel auf einem Fluss ohne Bruecke, und sonst
 *   niemand dort — sie bleibt als Baufortschritt liegen (seit dem 06.12.2026,
 *   zweite Regelrunde; vorher war das `nichts`).
 * - `nichts`: Kacheln lagen dort, bewirkt haben sie nichts (eine auf dem
 *   eigenen Feld, je eine auf demselben Fluss, ein Kettenfeld, dessen
 *   vorderes Feld nicht genommen wurde, ...).
 *
 * Ein freies Feld, das mit Ueberschuss und ohne Gegengebot genommen wurde,
 * heisst weiter `eingenommen` — dass es gleich Stufe 2 ist, steht in
 * `nachher.stufe`.
 */
export type EilandErgebnis =
  | 'gebaut'
  | 'eingenommen'
  | 'umkaempft'
  | 'erobert'
  | 'gehalten'
  | 'verstaerkt'
  | 'gebrochen'
  | 'nichts';

/** Ein Feld, auf das in der Runde jemand gesetzt hat — fuer die Kampfanimation (E7). */
export interface EilandFeldAusgang {
  readonly platz: number;
  /** Kacheln je Sitz. Nur Sitze, die gesetzt haben. */
  readonly gebote: Readonly<Record<number, number>>;
  readonly ergebnis: EilandErgebnis;
  /** Besitzer, Stufe und Umkaempft VOR der Aufloesung. */
  readonly vorher: {
    readonly besitzer: number | null;
    readonly stufe: number;
    readonly umkaempft: boolean;
  };
  /** Besitzer, Stufe und Umkaempft DANACH. */
  readonly nachher: {
    readonly besitzer: number | null;
    readonly stufe: number;
    readonly umkaempft: boolean;
  };
  /**
   * Sitze, deren Kacheln hier als KETTE lagen und nichts zaehlten, weil das
   * vordere Feld nicht an sie ging (seit dem 06.12.2026, zweite
   * Regelrunde). Ihre Kacheln stehen trotzdem in `gebote` — geflogen sind
   * sie. Meist leer.
   */
  readonly kettenbruch: readonly number[];
}

/** Was in einer Runde geschehen ist. Der Client zeichnet es nach. */
export interface EilandAusgang {
  readonly runde: number;
  /**
   * Jedes Feld, auf das jemand gesetzt hat, aufsteigend nach Platz.
   *
   * Seit dem 06.12.2026 die eigentliche Rundenmeldung. Die Gebote sind
   * nach der Aufloesung kein Geheimnis mehr — wer gesetzt hat, sieht man ab
   * jetzt ohnehin am Brett —, und die Animation (alle Felder kaempfen
   * gleichzeitig, Kacheln fliegen vom Zaehler aufs Feld) braucht sie.
   */
  readonly felder: readonly EilandFeldAusgang[];
  /**
   * Felder, auf die mehr als ein Sitz gesetzt hat und die danach jemandem
   * gehoeren, samt diesem `sieger`. Aus der Zeit des Muenzwurfs (bis
   * 06.12.2026) stehen geblieben, weil der bisherige Bildschirm daran die
   * Kampfanimation haengt; `einsatz` sind die Sitze, die gesetzt haben. Ein
   * Feld, das umkaempft bleibt, steht hier NICHT — es hat keinen Sieger.
   */
  readonly kaempfe: readonly {
    readonly platz: number;
    readonly sieger: number;
    readonly einsatz: readonly number[];
  }[];
  /** Kacheln je Sitz, die nicht gesetzt wurden und verfallen sind. */
  readonly reserve: Readonly<Record<number, number>>;
  /** Felder, die jeder Sitz in dieser Runde dazugewonnen hat (eingenommen oder erobert). */
  readonly genommen: Readonly<Record<number, readonly number[]>>;
  /** Felder, um die ein Sitz geboten hat (einnehmen/erobern) und die er nicht bekam. */
  readonly verfallen: Readonly<Record<number, readonly number[]>>;
  /** In dieser Runde gewonnene Haeuser je Sitz (eingesammelt oder erobert). */
  readonly ornamente: Readonly<Record<number, number>>;
}

/** Ein Feld, das das automatische Ende einem Sitz zugeschlagen hat. */
export interface EilandAutoEndeFeld {
  readonly platz: number;
  readonly sitz: number;
  /**
   * Schritte vom bisherigen Gebiet dieses Sitzes aus, ab 1. Der Bildschirm
   * laesst die Welle danach laufen (wie Filler) — ohne die Zahl muesste er
   * den Abstand selbst ausrechnen, und das ist eine Regel im Client.
   */
  readonly welle: number;
}

export interface EilandPartie {
  readonly regeln: EilandRegeln;
  /** Gelaende je Platz: GRAS, WASSER, BERG oder FLUSS (karte.ts). */
  readonly gelaende: readonly number[];
  /**
   * Richtungsbits je Flussfeld (OBEN 1, RECHTS 2, UNTEN 4, LINKS 8 aus
   * karte.ts), 0 sonst. Reine Zeichnung — wohin das Band weiterlaeuft —,
   * aber im Zustand und nicht in der Sicht errechnet: Aus dem Gelaende allein
   * liesse sich nicht sagen, ob zwei benachbarte Flussfelder zu EINEM Fluss
   * gehoeren oder wo ein Fluss in den Rand muendet.
   */
  readonly flussRichtungen: readonly number[];
  /** Wem ein Platz gehoert, sonst null. */
  readonly besitzer: readonly (number | null)[];
  /**
   * Stufe je Platz: 0 frei, 1 eingenommen, 2 verstaerkt (fuer immer eigen).
   * Seit dem 06.12.2026. Ein Feld mit Besitzer hat immer Stufe 1 oder 2.
   */
  readonly stufe: readonly number[];
  /**
   * Umkaempft: frei, aber halb/halb, weil das letzte Gebot unentschieden
   * ausging. Ersetzt den Muenzwurf. Nur fuer freie Felder je wahr.
   */
  readonly umkaempft: readonly boolean[];
  /**
   * Bruecke: ein Flussfeld, das jemand eingenommen hat. Bleibt beim Erobern
   * stehen — die Bruecke gehoert dem Feld, nicht dem Erbauer.
   */
  readonly bruecke: readonly boolean[];
  /**
   * Baufortschritt je Flussfeld ohne Bruecke: der Sitz, der dort schon eine
   * Kachel liegen hat, sonst null (seit dem 06.12.2026, zweite Regelrunde).
   *
   * Die halbe Bruecke gehoert dem BAUHERRN, nicht dem Feld: Nur fuer ihn
   * entfaellt der Zoll. Sonst koennte der Gegner fuer eine einzige Kachel die
   * Arbeit des anderen uebernehmen — wer zuerst baut, waere der Dumme.
   *
   * Sie verfaellt, sobald das Feld jemandem gehoert (dann steht die Bruecke)
   * oder nicht mehr am Gebiet des Bauherrn liegt (siehe `pflegeBau`).
   *
   * Optional, weil ein Snapshot von vorher das Feld nicht kennt; fehlt es,
   * baut niemand (`bauVon`).
   */
  readonly bau?: readonly (number | null)[];
  /** Ornamentart je Platz (0 Stadt, 1 Brunnen), sonst null. */
  readonly ornament: readonly (number | null)[];
  /**
   * Bauwerk je Platz: die Art des Hauses, das hier eingesammelt wurde,
   * sonst null.
   *
   * Seit dem 06.12.2026 ist ein Bauwerk mehr als Zeichnung: Es ist das
   * Einkommen. Wer das Feld haelt, bekommt die Kachel — und wer es erobert,
   * nimmt sie mit (siehe `kontingent`). Ein ausliegendes Haus (`ornament`)
   * zaehlt dagegen fuer niemanden.
   */
  readonly bauwerk: readonly (number | null)[];
  /**
   * Gemischte Plaetze, aus denen nachrueckende Ornamente gezogen werden, und
   * der Zeiger darauf. Beides bleibt im Zustand und geht nie in eine Sicht —
   * wer die Liste haette, wuesste, wo das naechste Ornament erscheint. Welche
   * Plaetze ueberhaupt in Frage kommen, entscheidet die Wegfairness (siehe
   * `legeEines`); die Liste bestimmt nur die Reihenfolge darunter.
   */
  readonly nachschub: readonly number[];
  readonly nachschubZeiger: number;
  /**
   * Die laufende, noch geheime Auswahl je Sitz — als MULTIMENGE von Plaetzen:
   * Ein Platz, der dreimal darin steht, traegt drei Kacheln.
   */
  readonly wahl: Readonly<Record<number, readonly number[]>>;
  /** Wer seinen Zettel abgegeben hat. */
  readonly bereit: Readonly<Record<number, boolean>>;
  /**
   * Haeuser je Sitz auf eigenem Land. Jedes ist eine Kachel mehr je Runde.
   * Wird nach jeder Runde neu gezaehlt, weil Haeuser seit dem 06.12.2026 den
   * Besitzer wechseln koennen.
   */
  readonly gesammelt: Readonly<Record<number, number>>;
  /** Gehaltene Felder je Sitz. Zugleich die Punktzahl. */
  readonly punkte: Readonly<Record<number, number>>;
  readonly runde: number;
  /** Runden in Folge ohne Fortschritt (siehe LEERRUNDEN_MAX). */
  readonly leerrunden: number;
  /** Ausgang der letzten Runde, fuer die Anzeige. */
  readonly letzte: EilandAusgang | null;
  /**
   * Was das automatische Ende verteilt hat — nur in einer Partie, die so zu
   * Ende ging (E2). Optional aus demselben Grund wie bei Filler: Fehlt es,
   * gab es kein automatisches Ende; ein `[]` hiesse "Ende ohne Verteilung".
   */
  readonly autoEnde?: readonly EilandAutoEndeFeld[];
  /**
   * Freie Felder, die nach dem automatischen Ende niemandem gehoeren — von
   * beiden erreichbar (Sieg stand vorher fest) oder von keinem. Aufsteigend.
   */
  readonly autoEndeNeutral?: readonly number[];
  readonly leftSeats: readonly number[];
  /**
   * Plaetze, die von Anfang an ein Bot spielt (`botSeats` der Plattform).
   *
   * Nur `amZug` liest das Feld. Ohne Bot am Tisch fehlt es, ebenso in
   * Snapshots aus der Zeit vor dem 02.01.2027; dann gilt die reine
   * Sitzreihenfolge. In die Sicht geht es nicht.
   */
  readonly botSitze?: readonly number[];
  readonly fertig: boolean;
}

/**
 * Die einzige Aktion: der ausgefuellte Zettel.
 *
 * `felder` ist eine Multimenge: Jeder Eintrag ist EINE Kachel auf diesem
 * Platz, `[12, 12, 30]` legt zwei Kacheln auf 12 und eine auf 30. So blieb die
 * Form des Zettels von vor dem 06.12.2026 erhalten — ein Zettel aus lauter
 * verschiedenen Feldern ist weiter gueltig und heisst jetzt "je eine Kachel"
 * —, und die Oberflaeche muss beim Antippen nur anhaengen.
 *
 * Ein Umlauf je Runde, egal wie gross das Kontingent ist. Eine leere Liste ist
 * das Passen.
 *
 * `runde` ist die Runde, fuer die der Zettel ausgefuellt wurde. Kommt er erst
 * an, wenn die Frist sie schon aufgeloest hat, gilt er nicht — sonst stuende er
 * ungewollt in der naechsten. Aeltere Apps und der Bot schicken sie nicht
 * mit; ihr Zettel gilt dann fuer die laufende Runde.
 */
export type EilandAktion = {
  readonly typ: 'plan';
  readonly felder: readonly number[];
  readonly runde?: number;
};

/**
 * Einnehmbares Land: Gras und Fluss. Dieselbe Frage wie `istBegehbar` in
 * karte.ts — hier unter dem Namen, den die Regeln benutzen, und mit genau
 * einer Antwort, damit Karte und Regeln nie verschieden zaehlen.
 */
export const istLand = istBegehbar;

// ---------------------------------------------------------------------------
// Aufbau
// ---------------------------------------------------------------------------

export function erstellePartie(
  regeln: EilandRegeln,
  sitze: readonly number[],
  saat: Saat,
  botSitze?: readonly number[],
): EilandPartie {
  const zufall = baueZufall(saat);
  const { spalten, zeilen } = regeln;
  const felder = spalten * zeilen;

  /*
   * Die Karte zieht genau vier Zahlen aus `zufall` (die Basis ihrer
   * abgeleiteten Saaten), egal wie oft sie neu wuerfelt — siehe
   * baueFaireKarte. Der Nachschub haengt damit nicht an der Karte.
   */
  const { gelaende, flussRichtungen } = baueFaireKarte(regeln, zufall);
  const nachschub = mischeplaetze(felder, zufall);

  const besitzer: (number | null)[] = new Array(felder).fill(null);
  const stufe: number[] = new Array(felder).fill(0);
  const ornament: (number | null)[] = new Array(felder).fill(null);
  const bauwerk: (number | null)[] = new Array(felder).fill(null);
  const punkte: Record<number, number> = {};
  const gesammelt: Record<number, number> = {};
  const wahl: Record<number, readonly number[]> = {};
  const bereit: Record<number, boolean> = {};

  for (const sitz of sitze) {
    const ecke = startEcke(sitz, spalten, zeilen);
    besitzer[ecke] = sitz;
    /*
     * Die Startecke ist Stufe 2: Sonst liesse sie sich in der ersten
     * Begegnung erobern, und wer seine Ecke verliert, verliert mit ihr den
     * Grund, warum das Gebiet dort angefangen hat — ein Spieler ohne ein
     * einziges sicheres Feld kann rechnerisch auf null fallen.
     */
    stufe[ecke] = 2;
    punkte[sitz] = 1;
    gesammelt[sitz] = 0;
    wahl[sitz] = [];
    bereit[sitz] = false;
  }

  /*
   * Die ersten Haeuser: jedes gleich weit von beiden Startecken (±1 Schritt),
   * und die kleinen Abweichungen gleichen sich aus — liegt eines einen
   * Schritt naeher an Sitz 0, darf das naechste nicht noch einmal naeher an
   * Sitz 0 liegen (`schieflage`). Bis zum 06.12.2026 lagen sie paarweise
   * gespiegelt; das ging nur, solange die Karte selbst gespiegelt war.
   */
  let zeiger = 0;
  let schieflage = 0;
  for (let i = 0; i < regeln.ornamente; i++) {
    const gelegt = legeEines(gelaende, ornament, besitzer, nachschub, zeiger, regeln, sitze, schieflage);
    if (gelegt === null) break;
    zeiger = gelegt.zeiger;
    schieflage += gelegt.differenz;
  }

  return {
    /*
     * Die Spielart wird HIER festgeschrieben: Es gibt nur noch `klar`. Ein
     * Regelsatz ohne sie (erste Fassung) oder mit `nebel` (App von vor dem
     * 06.12.2026) wird offen gespielt — ohne diese Zeile stuende im Snapshot
     * eine Spielart, die es nicht mehr gibt.
     */
    regeln: regeln.variante === 'klar' ? regeln : { ...regeln, variante: 'klar' },
    gelaende,
    flussRichtungen,
    besitzer,
    stufe,
    umkaempft: new Array(felder).fill(false),
    bruecke: new Array(felder).fill(false),
    bau: new Array(felder).fill(null),
    ornament,
    bauwerk,
    nachschub,
    nachschubZeiger: zeiger,
    wahl,
    bereit,
    gesammelt,
    punkte,
    runde: 1,
    leerrunden: 0,
    letzte: null,
    leftSeats: [],
    ...(botSitze && botSitze.length > 0 ? { botSitze: [...botSitze] } : {}),
    fertig: false,
  };
}

/**
 * Darf hier ein Ornament liegen?
 *
 * Nur auf Gras — nicht auf Wasser, Berg oder Fluss (ein Haus auf einer
 * Bruecke saehe aus wie ein Zeichenfehler) —, nicht auf besetztem Land,
 * nicht auf einem Feld, das schon eines traegt, und nicht direkt neben einem
 * Gebiet. Ein Ornament, das unmittelbar neben mir auftaucht, ist ein Geschenk
 * und keine Entscheidung. Mit einem Feld Abstand muss wenigstens jemand
 * hinlaufen.
 */
function taugtFuerOrnament(
  gelaende: readonly number[],
  ornament: readonly (number | null)[],
  besitzer: readonly (number | null)[],
  platz: number,
  regeln: EilandRegeln,
): boolean {
  if (gelaende[platz] !== GRAS) return false;
  if (besitzer[platz] !== null) return false;
  if (ornament[platz] !== null) return false;
  const { spalten, zeilen } = regeln;
  if (nachbarn(platz, spalten, zeilen).some((n) => besitzer[n] !== null)) return false;
  /*
   * Zu Beginn gibt es noch fast keinen Besitz, wohl aber zwei Startecken. Ein
   * Ornament in Reichweite des ersten Zuges waere dasselbe Geschenk wie oben,
   * nur eine Runde frueher — deshalb zaehlt hier zusaetzlich der blanke
   * Abstand zu den Ecken.
   */
  for (const sitz of [0, 1]) {
    if (abstand(platz, startEcke(sitz, spalten, zeilen), spalten) < 2) return false;
  }
  return true;
}

/**
 * Ein Ornament (Haus) legen — und zwar FAIR.
 *
 * Bis zum 06.12.2026 kam das naechste Haus einfach vom Stapel (`nachschub`):
 * Wer Glueck hatte, bekam es vor die Tuer. Jetzt kommt nur ein Feld in
 * Frage, das von beiden GEBIETEN (nicht Startecken: nachgerueckt wird mitten
 * in der Partie) hoechstens einen Schritt verschieden weit entfernt ist —
 * gemessen in Wegkosten, Fluss doppelt, durch gegnerisches Land kein Weg
 * (fairness.ts). Der Stapel bestimmt nur noch, welches der fairen Felder es
 * wird, damit die Haeuser nicht immer auf derselben Mittellinie liegen.
 *
 * `schieflage` ist die Summe der Abweichungen der schon gelegten Haeuser
 * (nur beim Aufbau, sonst 0). Ein Feld, das sie ueber ±1 hinaus triebe, wird
 * uebergangen — sonst laegen zu Beginn alle vier Haeuser je einen Schritt
 * naeher an demselben Spieler.
 *
 * Findet sich kein Feld mit ±1: das naechstbeste (kleinste Abweichung, bei
 * Gleichstand das erste im Stapel). Ein Feld, das einer gar nicht erreicht,
 * bekommt nie ein Haus — es waere ein Geschenk an den anderen.
 *
 * Gibt den neuen Zeigerstand und die Abweichung zurueck, oder null, wenn
 * kein Platz mehr taugt.
 */
function legeEines(
  gelaende: readonly number[],
  ornament: (number | null)[],
  besitzer: readonly (number | null)[],
  nachschub: readonly number[],
  zeiger: number,
  regeln: EilandRegeln,
  sitze: readonly number[],
  schieflage = 0,
): { zeiger: number; differenz: number } | null {
  /*
   * Die Quellen sind die Gebiete. Zu Beginn sind das die beiden Startecken;
   * ein Sitz ohne Feld (kann es nicht geben, aber ein Test baut so etwas)
   * hat keine Quelle und erreicht dann nichts — dann gibt es eben kein Haus.
   */
  const kosten = gebietsKosten(gelaende, besitzer, sitze, regeln);
  let bester: { stelle: number; differenz: number; mass: number } | null = null;
  for (let i = 0; i < nachschub.length; i++) {
    const stelle = (zeiger + i) % nachschub.length;
    const platz = nachschub[stelle]!;
    if (!taugtFuerOrnament(gelaende, ornament, besitzer, platz, regeln)) continue;
    const differenz = sitze.length === 2 ? hausDifferenz(kosten, platz) : 0;
    if (differenz === Infinity) continue;
    // Das Mass: zuerst die eigene Abweichung ueber ±1 hinaus (die Regel),
    // dann, wie weit die Schieflage danach ueber ±1 hinausginge (der
    // Ausgleich unter gleich guten Feldern). 0 heisst: genau richtig.
    const mass =
      Math.max(0, Math.abs(differenz) - 1) * 100 + Math.max(0, Math.abs(schieflage + differenz) - 1);
    if (bester === null || mass < bester.mass) {
      bester = { stelle, differenz, mass };
      if (mass === 0) break;
    }
  }
  // Kein Platz mehr frei genug: Dann liegen eben weniger Ornamente auf der
  // Karte. Gegen Ende ist das der Normalfall und kein Fehler.
  if (bester === null) return null;
  const platz = nachschub[bester.stelle]!;
  // Die Art ist reine Zeichnung — Stadt oder Brunnen aendern nichts an der
  // Wirkung. Aus dem Platz abgeleitet und nicht gewuerfelt, damit das
  // Nachlegen ohne einen zweiten Zufallsstrom auskommt.
  ornament[platz] = platz % ORNAMENTARTEN;
  return { zeiger: (bester.stelle + 1) % nachschub.length, differenz: bester.differenz };
}

// ---------------------------------------------------------------------------
// Auskunft
// ---------------------------------------------------------------------------

/** Die Sitze dieser Partie, aufsteigend. */
export function sitzeVon(partie: EilandPartie): number[] {
  return Object.keys(partie.punkte)
    .map(Number)
    .sort((a, b) => a - b);
}

/**
 * Wie viele Kacheln dieser Sitz in dieser Runde setzen darf: GRUNDKONTINGENT,
 * plus eine je Haus auf eigenem Land, hoechstens `kontingentMax`.
 */
export function kontingent(partie: EilandPartie, sitz: number): number {
  const haeuser = partie.gesammelt[sitz] ?? 0;
  return Math.min(GRUNDKONTINGENT + haeuser, partie.regeln.kontingentMax);
}

/** Wer auf diesem Flussfeld schon eine Kachel Baufortschritt liegen hat. */
export function bauVon(partie: EilandPartie, platz: number): number | null {
  return partie.bau?.[platz] ?? null;
}

/**
 * Kostet das Einnehmen dieses Feldes DIESEN Sitz den Brueckenzoll? Wer dort
 * schon gebaut hat, hat ihn bezahlt.
 */
function zoll(partie: EilandPartie, platz: number, sitz: number): number {
  if (partie.gelaende[platz] !== FLUSS || partie.bruecke[platz]) return 0;
  return bauVon(partie, platz) === sitz ? 0 : 1;
}

/** Plaetze, die an das Gebiet dieses Sitzes grenzen (ohne das Gebiet selbst). */
function randVon(partie: EilandPartie, sitz: number): Set<number> {
  const { spalten, zeilen } = partie.regeln;
  const rand = new Set<number>();
  for (let platz = 0; platz < partie.besitzer.length; platz++) {
    if (partie.besitzer[platz] !== sitz) continue;
    for (const n of nachbarn(platz, spalten, zeilen)) {
      if (partie.besitzer[n] !== sitz) rand.add(n);
    }
  }
  return rand;
}

/** Wohin dieser Sitz in dieser Runde Kacheln legen darf, nach Absicht getrennt. */
export interface EilandZiele {
  /** Freie oder umkaempfte Felder am eigenen Rand. */
  readonly einnehmen: readonly number[];
  /** Gegnerische Stufe-1-Felder am eigenen Rand (Bruecken eingeschlossen). */
  readonly angreifen: readonly number[];
  /** Eigene Stufe-1-Felder: verstaerken (keine Bruecke) oder verteidigen. */
  readonly eigene: readonly number[];
  /**
   * KETTE: freies Land eine Reihe hinter dem Rand, je Feld die Randziele
   * (`einnehmen` oder `angreifen`), an denen es haengt. Erlaubt ist ein
   * Kettenfeld nur, wenn mindestens eines davon auf demselben Zettel steht,
   * und es zaehlt nur, wenn eines davon in der Runde an den Bieter geht.
   *
   * Als Zuordnung und nicht als Liste, damit der Bildschirm beim Wischen
   * nachschlagen kann, ob das hintere Feld jetzt dran ist — ohne selbst
   * Nachbarn zu zaehlen (CLAUDE.md: der Client bildet keine Regel nach).
   */
  readonly kette: Readonly<Record<number, readonly number[]>>;
}

/**
 * Alle Ziele eines Sitzes fuer DIESE Runde.
 *
 * Gemessen am Brett zu Rundenbeginn und unabhaengig vom eigenen Zettel: Ein
 * Feld, das man in dieser Runde erst nimmt, ist noch kein Rand. Das ist der
 * Grund, warum die Liste nicht wie frueher mit jeder Wahl waechst.
 *
 * Was die Wahl des GEGNERS angeht, ist sie absichtlich blind — daraus
 * entstehen Gleichstaende und Kaempfe.
 */
export function ziele(partie: EilandPartie, sitz: number): EilandZiele {
  if (partie.fertig || partie.punkte[sitz] === undefined) {
    return { einnehmen: [], angreifen: [], eigene: [], kette: {} };
  }
  const einnehmen: number[] = [];
  const angreifen: number[] = [];
  const eigene: number[] = [];
  for (const platz of randVon(partie, sitz)) {
    if (!istLand(partie.gelaende[platz])) continue;
    const wem = partie.besitzer[platz];
    if (wem === null || wem === undefined) einnehmen.push(platz);
    else if (partie.stufe[platz] === 1) angreifen.push(platz);
  }
  for (let platz = 0; platz < partie.besitzer.length; platz++) {
    if (partie.besitzer[platz] === sitz && partie.stufe[platz] === 1) eigene.push(platz);
  }
  const auf = (a: number, b: number): number => a - b;
  einnehmen.sort(auf);
  angreifen.sort(auf);

  /*
   * Kettenfelder: frei, Land, nicht selbst am Rand — sonst waeren sie ein
   * gewoehnliches Ziel — und neben einem Randziel. Nur EINE Reihe tief:
   * "zwei Felder hintereinander", wie mit Niklas besprochen. Tiefer hiesse
   * mit sechs Kacheln sechs Felder in einer Runde, und der Gegner saehe eine
   * Front, die es zu Rundenbeginn noch gar nicht gab.
   */
  const { spalten, zeilen } = partie.regeln;
  const randZiele = new Set<number>([...einnehmen, ...angreifen]);
  const anker = new Map<number, number[]>();
  for (const vorne of [...einnehmen, ...angreifen]) {
    for (const n of nachbarn(vorne, spalten, zeilen)) {
      if (randZiele.has(n) || !istLand(partie.gelaende[n])) continue;
      if (partie.besitzer[n] !== null && partie.besitzer[n] !== undefined) continue;
      const liste = anker.get(n) ?? [];
      liste.push(vorne);
      anker.set(n, liste);
    }
  }
  const kette: Record<number, readonly number[]> = {};
  for (const platz of [...anker.keys()].sort(auf)) kette[platz] = anker.get(platz)!.sort(auf);

  return {
    einnehmen,
    angreifen,
    eigene: eigene.sort(auf),
    kette,
  };
}

/**
 * Freie Felder am eigenen Rand, die man JETZT noch einnehmen koennte.
 *
 * Der Name stammt aus der Zeit, in der das die einzige Art zu ziehen war, und
 * er bleibt, weil der Bildschirm das Wischen daran haengt (E4: Wischen legt
 * eine Kachel je ueberstrichenem Feld, also Einnehmen). Leer, sobald der
 * Zettel abgegeben ist.
 */
export function waehlbare(partie: EilandPartie, sitz: number): number[] {
  if (partie.bereit[sitz]) return [];
  return [...ziele(partie, sitz).einnehmen];
}

/**
 * Was ein Feld diesen Sitz OHNE Gegenwehr kostet, damit etwas geschieht:
 * Einnehmen 1 (Fluss ohne Bruecke 2, mit eigenem Baufortschritt wieder 1),
 * Erobern 2 (Bruecke 1), Verstaerken 2.
 * 0, wo dieser Sitz nichts bewirken kann (eigene Bruecke, Stufe 2, Wasser).
 *
 * Steht in der Sicht, damit Oberflaeche und Bot die Preise nicht nachbauen.
 */
export function preis(partie: EilandPartie, sitz: number, platz: number): number {
  if (!istLand(partie.gelaende[platz])) return 0;
  const wem = partie.besitzer[platz];
  if (wem === null || wem === undefined) return 1 + zoll(partie, platz, sitz);
  if (partie.stufe[platz] !== 1) return 0;
  if (wem === sitz) return partie.bruecke[platz] ? 0 : 2;
  return partie.bruecke[platz] ? 1 : 2;
}

/**
 * Hat dieser Sitz seinen Zettel abgegeben?
 *
 * Zwei Wege fuehren dahin: Er hat abgegeben, oder es gibt fuer ihn nichts
 * mehr zu tun. Der zweite ist der wichtige — ohne ihn bliebe ein Spieler, dem
 * nur noch Stufe-2-Felder ohne Rand gehoeren, ewig "am Zug", und die Partie
 * stuende still.
 */
export function istBereit(partie: EilandPartie, sitz: number): boolean {
  if (partie.bereit[sitz]) return true;
  const z = ziele(partie, sitz);
  return z.einnehmen.length + z.angreifen.length + z.eigene.length === 0;
}

/**
 * Wer noch handeln muss.
 *
 * Trotz Gleichzeitigkeit ein einzelner Sitz, der noch nicht abgegeben hat:
 * Daran haengen bei der Plattform die Zugzeit, die Bot-Uebernahme nach einem
 * Zeitablauf und die Verlassen-Regel (siehe runtime/party.ts). Dass der andere
 * in derselben Zeit ebenfalls handeln darf, stoert sie nicht — sie prueft beim
 * Handeln nur, dass jemand fuer den eigenen Sitz zieht, und den Rest
 * ueberlaesst sie diesem Modul.
 *
 * ZUERST, WEN EIN BOT SPIELT — Auffuell-Bots und Plaetze, deren Mensch
 * gegangen ist —, dann die Menschen, jeweils der kleinste offene Sitz. Die
 * Plattform plant Botzuege nur fuer den genannten Sitz. Bis zum 02.01.2027 galt
 * die reine Sitzreihenfolge: Ein Bot auf Sitz 1 kam erst dran, wenn der Mensch
 * auf Sitz 0 abgegeben hatte, und ging leer aus, wenn vorher die Rundenfrist
 * ablief. Den Menschen kostet der Vortritt nichts, er darf die ganze Zeit
 * abgeben, und was im Zettel des Bots steht, sieht er nicht.
 *
 * Die verdeckte Vertretung der Plattform (`party.vertreten`) kennt das Modul
 * nicht. Ein vertretener Platz kommt deshalb in der Sitzreihenfolge dran.
 */
export function amZug(partie: EilandPartie): number | null {
  if (partie.fertig) return null;
  const offen = sitzeVon(partie).filter((s) => !istBereit(partie, s));
  const vomBot = offen.find((s) => partie.botSitze?.includes(s) || partie.leftSeats.includes(s));
  return vomBot ?? offen[0] ?? null;
}

/**
 * Immer leer — und das ist eine Aussage, kein Versehen.
 *
 * Eine Aktion ist hier eine Verteilung von Kacheln auf Felder; sie
 * aufzuzaehlen hiesse, alle Verteilungen des Kontingents auf alle Ziele
 * aufzuzaehlen. Der Bildschirm baut die Aktion deshalb selbst aus der Sicht —
 * derselbe Weg, den Skat (Druecken, Ansage) und der Doppelkopf (Armut) schon
 * gehen, und derselbe Grund. Was anwaehlbar ist, muss er trotzdem nicht
 * raten: Es steht als `waehlbar`, `angreifbar`, `verstaerkbar` und `preis` in
 * der Sicht, und `fuehreAus` prueft den fertigen Zettel ohnehin noch einmal.
 *
 * Die Plattform kennt diesen Fall (`clientBautAktion` in
 * plattform-invarianten.test.ts): Bei leerer Liste darf auch der Bot eine
 * Aktion liefern, die nicht darin steht.
 */
export function erlaubteZuege(_partie: EilandPartie, _sitz: number): EilandAktion[] {
  return [];
}

// ---------------------------------------------------------------------------
// Ablauf
// ---------------------------------------------------------------------------

/** Multimenge in Kacheln je Platz. */
function zaehle(felder: readonly number[]): Map<number, number> {
  const raus = new Map<number, number>();
  for (const platz of felder) raus.set(platz, (raus.get(platz) ?? 0) + 1);
  return raus;
}

/**
 * Prueft einen vollstaendigen Zettel: Kontingent, und jede Kachel auf einem
 * erlaubten Ziel (Rand zu Rundenbeginn, eigenes Stufe-1-Feld).
 *
 * Eine Stufe-2-Kachel wird abgewiesen und nicht still geschluckt: Sie waere
 * eine verschenkte Kachel, und ein Bildschirm, der sie zulaesst, hat eine
 * Regel falsch verstanden — das soll hier auffallen, nicht erst am Ergebnis.
 */
function pruefeWahl(partie: EilandPartie, sitz: number, felder: readonly number[]): void {
  if (felder.length > kontingent(partie, sitz)) throw new Error('Zu viele Kacheln');
  for (const platz of felder) {
    if (!Number.isInteger(platz) || platz < 0 || platz >= partie.gelaende.length) {
      throw new Error('Feld gibt es nicht');
    }
  }
  const z = ziele(partie, sitz);
  const erlaubt = new Set<number>([...z.einnehmen, ...z.angreifen, ...z.eigene]);
  const gewaehlt = new Set(felder);
  for (const platz of felder) {
    if (erlaubt.has(platz)) continue;
    // Kettenfeld: nur mit seinem vorderen Feld auf demselben Zettel.
    if (z.kette[platz]?.some((vorne) => gewaehlt.has(vorne))) continue;
    if (!istLand(partie.gelaende[platz])) throw new Error('Kein Land');
    if (partie.stufe[platz] === 2) throw new Error('Feld ist verstaerkt');
    throw new Error('Feld liegt nicht am eigenen Rand');
  }
}

export function fuehreAus(
  partie: EilandPartie,
  sitz: number,
  aktion: EilandAktion,
): EilandPartie {
  if (partie.fertig) throw new Error('Partie ist zu Ende');
  if (partie.punkte[sitz] === undefined) throw new Error('Sitz gibt es nicht');
  /*
   * Ein zweiter Zettel ist keine Regelverletzung, sondern ein doppelter Tipp
   * oder eine Nachricht, die sich mit der Aufloesung ueberholt hat. Denselben
   * Zustand zurueckzugeben ist genau richtig: Die Plattform verbucht eine
   * wirkungslose Aktion nicht (siehe act in runtime/party.ts) und schickt
   * keinen Rundruf, der bei allen wie eine Aenderung aussaehe.
   */
  if (istBereit(partie, sitz)) return partie;

  if (aktion.typ !== 'plan') throw new Error('Unbekannte Aktion');
  // Ein Zettel fuer eine andere Runde kam zu spaet: wirkungslos, wie oben.
  if (aktion.runde !== undefined && aktion.runde !== partie.runde) return partie;
  if (!Array.isArray(aktion.felder)) throw new Error('Zettel ohne Felder');
  const neueWahl = [...aktion.felder];
  pruefeWahl(partie, sitz, neueWahl);

  const naechste: EilandPartie = {
    ...partie,
    wahl: { ...partie.wahl, [sitz]: neueWahl.sort((a, b) => a - b) },
    bereit: { ...partie.bereit, [sitz]: true },
  };

  const alleFertig = sitzeVon(naechste).every((s) => istBereit(naechste, s));
  return alleFertig ? loeseAuf(naechste) : naechste;
}

/**
 * Die Rundenfrist ist um: Wer nicht abgegeben hat, hat abgegeben, was er hat.
 *
 * Aufgerufen von der Plattform nach `regeln.rundenMs` (siehe `phaseMs` in
 * game-api); dieses Paket misst die Zeit nicht.
 *
 * Ein offener Zettel ist LEER, denn eine Auswahl entsteht hier erst mit der
 * Abgabe — angetippte Felder stehen nur im Bildschirm des Spielers. Ein
 * Tisch, an dem niemand mehr da ist, kommt ueber LEERRUNDEN_MAX von selbst
 * zum Ende.
 */
export function fristAbgelaufen(partie: EilandPartie): EilandPartie {
  if (partie.fertig) return partie;
  const bereit: Record<number, boolean> = { ...partie.bereit };
  for (const sitz of sitzeVon(partie)) bereit[sitz] = true;
  return loeseAuf({ ...partie, bereit });
}

/**
 * Ein Feld entscheiden. Reine Funktion des Bretts zu Rundenbeginn und der
 * Gebote auf GENAU diesem Feld. Ob ein Kettengebot dazugehoert, steht fest,
 * bevor hier entschieden wird (`klaereKetten`); deshalb spielt die
 * Reihenfolge der Felder keine Rolle.
 */
function entscheide(
  partie: EilandPartie,
  platz: number,
  gebote: ReadonlyMap<number, number>,
): {
  ergebnis: EilandErgebnis;
  besitzer: number | null;
  stufe: number;
  umkaempft: boolean;
  bau: number | null;
} {
  const wem = partie.besitzer[platz] ?? null;
  const stufe = partie.stufe[platz] ?? 0;
  const umkaempft = partie.umkaempft[platz] ?? false;
  const bauJetzt = bauVon(partie, platz);
  const unveraendert = { besitzer: wem, stufe, umkaempft, bau: bauJetzt };

  /** Der Sitz mit dem eindeutig hoechsten Wert, oder null bei Gleichstand. */
  const allein = (werte: [number, number][]): { sitz: number | null; hoch: number } => {
    let hoch = 0;
    let sitz: number | null = null;
    for (const [s, w] of werte) {
      if (w > hoch) {
        hoch = w;
        sitz = s;
      } else if (w === hoch) {
        sitz = null;
      }
    }
    return { sitz, hoch };
  };

  if (wem === null) {
    /*
     * Freies oder umkaempftes Feld. Auf einem Fluss ohne Bruecke zahlt jeder
     * Bieter den Zoll: Wirksam ist, was nach der Bruecke uebrig bleibt — nur
     * wer dort schon Baufortschritt hat, hat ihn bezahlt. Zwei, die je eine
     * Kachel auf einen Fluss legen, bewirken darum beide nichts — und nicht
     * etwa ein Unentschieden.
     */
    const wirksam: [number, number][] = [...gebote].map(([s, n]) => [
      s,
      Math.max(0, n - zoll(partie, platz, s)),
    ]);
    const { sitz, hoch } = allein(wirksam);
    const fluss = partie.gelaende[platz] === FLUSS && !partie.bruecke[platz];
    if (hoch === 0) {
      /*
       * BRUECKE ANFANGEN: Genau ein Sitz hat hier gelegt, und noch baut
       * niemand. Dann bleibt seine Kachel liegen. Haben beide gelegt, baut
       * keiner — wem gehoerte sonst die halbe Bruecke? Und auf eine halbe
       * Bruecke des anderen legt man keine eigene dazu: Die Kachel des
       * Gegners ist dort ein Gebot ohne Wirkung, kein zweiter Bau.
       */
      const bieter = [...gebote].filter(([, n]) => n > 0).map(([s]) => s);
      if (fluss && bauJetzt === null && bieter.length === 1) {
        return { ergebnis: 'gebaut', ...unveraendert, bau: bieter[0]! };
      }
      return { ergebnis: 'nichts', ...unveraendert };
    }
    if (sitz === null) {
      // Gleichstand: umkaempft. Ein Baufortschritt bleibt, wem er gehoert.
      return { ergebnis: 'umkaempft', besitzer: null, stufe: 0, umkaempft: true, bau: bauJetzt };
    }
    /*
     * UEBERSCHUSS: Mehr als die eine noetige Kachel, und der Gegner hat hier
     * gar nichts gelegt — dann ist das Feld sofort Stufe 2, als haette man es
     * in derselben Runde schon verstaerkt. Bietet er (auch nur eine Kachel),
     * zaehlt alles als Gebot im Kampf, und das Feld ist Stufe 1. Nie auf
     * einem Fluss: Eine Bruecke laesst sich nicht verstaerken.
     */
    const alleinGeboten = [...gebote].every(([s, n]) => s === sitz || n === 0);
    const befestigt = hoch >= 2 && alleinGeboten && partie.gelaende[platz] !== FLUSS;
    return {
      ergebnis: 'eingenommen',
      besitzer: sitz,
      stufe: befestigt ? 2 : 1,
      umkaempft: false,
      bau: null,
    };
  }

  const eigen = gebote.get(wem) ?? 0;
  const angriffe: [number, number][] = [...gebote].filter(([s]) => s !== wem);
  const angegriffen = angriffe.some(([, n]) => n > 0);
  const bruecke = partie.bruecke[platz] ?? false;

  if (stufe === 2) return { ergebnis: 'nichts', ...unveraendert };

  if (angegriffen) {
    const widerstand = (bruecke ? 0 : 1) + eigen;
    const { sitz, hoch } = allein(angriffe);
    if (sitz !== null && hoch > widerstand) {
      return { ergebnis: 'erobert', besitzer: sitz, stufe: 1, umkaempft: false, bau: null };
    }
    // Angegriffen und gehalten: Wer verstaerken wollte, hat verteidigt.
    const ergebnis: EilandErgebnis = eigen >= 2 && !bruecke ? 'gebrochen' : 'gehalten';
    return { ergebnis, ...unveraendert };
  }
  if (eigen >= 2 && !bruecke) {
    return { ergebnis: 'verstaerkt', besitzer: wem, stufe: 2, umkaempft: false, bau: null };
  }
  return { ergebnis: 'nichts', ...unveraendert };
}

/** Kacheln auf einem Kettenfeld, mit den Randzielen, an denen es haengt. */
interface Kettengebot {
  readonly platz: number;
  readonly sitz: number;
  readonly n: number;
  readonly anker: readonly number[];
}

/**
 * Der Kreis, in dem sich offene Ketten gegenseitig blockieren: alle, die von
 * jeder Kette, auf die sie warten, auch selbst wieder erwartet werden. Was nur
 * an einem Kreis haengt, gehoert nicht dazu.
 */
function imKreis(
  offen: readonly Kettengebot[],
  wartetAuf: (kette: Kettengebot) => readonly Kettengebot[],
): Kettengebot[] {
  const erreicht = (start: Kettengebot): ReadonlySet<Kettengebot> => {
    const gesehen = new Set<Kettengebot>();
    const stapel = [start];
    for (let k = stapel.pop(); k !== undefined; k = stapel.pop()) {
      for (const naechste of wartetAuf(k)) {
        if (gesehen.has(naechste)) continue;
        gesehen.add(naechste);
        stapel.push(naechste);
      }
    }
    return gesehen;
  };
  return offen.filter((k) => [...erreicht(k)].every((j) => erreicht(j).has(k)));
}

/**
 * Welche Ketten zaehlen? `gebote` sind die Randgebote, sie stehen fest.
 *
 * Eine Kette zaehlt, wenn ihr vorderes Feld an den Bieter geht. Auf genau
 * diesem Feld kann aber die Kette des Gegners liegen, und die haengt
 * vielleicht selbst an einem umstrittenen Feld. Gerechnet wird deshalb in
 * Runden: Wer vorne auch GEGEN alle noch offenen Ketten gewinnt, dessen Kette
 * zaehlt; wer vorne selbst OHNE sie nicht gewinnt, dessen Kette ist gebrochen.
 * Mit jeder geklaerten Kette wird die naechste entscheidbar. Geht es so nicht
 * weiter, haengen Ketten im Kreis aneinander — jede zaehlte nur, wenn die
 * andere nicht zaehlt. Dann zaehlt keine davon: Jede andere Wahl bevorzugte
 * einen Sitz. Gebrochen wird nur der Kreis (`imKreis`), danach geht es weiter:
 * Eine Kette, die bloss an ihm hing, hat ihr vorderes Feld jetzt vielleicht
 * sicher.
 *
 * Geaendert wird erst, wenn eine Runde ganz durchgerechnet ist, sonst haenge
 * das Ergebnis an der Reihenfolge der Sitze.
 */
function klaereKetten(
  partie: EilandPartie,
  gebote: ReadonlyMap<number, ReadonlyMap<number, number>>,
  ketten: readonly Kettengebot[],
): { gueltig: Kettengebot[]; gebrochen: Kettengebot[] } {
  const gueltig: Kettengebot[] = [];
  const gebrochen: Kettengebot[] = [];
  let offen = [...ketten];

  /** Die vorderen Felder, die an den Bieter gingen, wenn neben den sicheren Geboten `dazu` zaehlte. */
  const gewonnen = (kette: Kettengebot, dazu: readonly Kettengebot[]): number[] =>
    kette.anker.filter((vorne) => {
      const feld = new Map(gebote.get(vorne));
      for (const k of [...gueltig, ...dazu]) if (k.platz === vorne) feld.set(k.sitz, k.n);
      return entscheide(partie, vorne, feld).besitzer === kette.sitz;
    });

  while (offen.length > 0) {
    const sicher = offen.filter((k) => gewonnen(k, offen).length > 0);
    const verloren = offen.filter((k) => gewonnen(k, []).length === 0);
    if (sicher.length + verloren.length === 0) {
      // Jede offene Kette gewinnt vorne, solange dort keine andere offene
      // zaehlt. Auf die wartet sie, also gibt es immer einen Kreis.
      const warten = new Map<Kettengebot, readonly Kettengebot[]>();
      for (const k of offen) {
        const vorne = gewonnen(k, []);
        warten.set(k, offen.filter((j) => vorne.includes(j.platz)));
      }
      verloren.push(...imKreis(offen, (k) => warten.get(k) ?? []));
    }
    gueltig.push(...sicher);
    gebrochen.push(...verloren);
    offen = offen.filter((k) => !sicher.includes(k) && !verloren.includes(k));
  }
  return { gueltig, gebrochen };
}

/**
 * Die Runde aufloesen: jedes Feld entscheiden, Haeuser zaehlen, nachlegen,
 * Ende pruefen.
 */
function loeseAuf(partie: EilandPartie): EilandPartie {
  const sitze = sitzeVon(partie);

  /*
   * Gebote getrennt nach Rand und Kette. Ein Randgebot steht fest; ein
   * Kettengebot gilt nur, wenn sein vorderes Feld an den Bieter geht
   * (`klaereKetten`). Dasselbe Feld kann fuer den einen Rand und fuer den
   * anderen Kette sein — getrennt wird je Sitz, nicht je Feld.
   */
  const gebote = new Map<number, Map<number, number>>();
  const kettenGebote: Kettengebot[] = [];
  const reserve: Record<number, number> = {};
  const biete = (platz: number, sitz: number, n: number): void => {
    let feld = gebote.get(platz);
    if (!feld) {
      feld = new Map();
      gebote.set(platz, feld);
    }
    feld.set(sitz, n);
  };
  for (const sitz of sitze) {
    const wahl = partie.wahl[sitz] ?? [];
    reserve[sitz] = Math.max(0, kontingent(partie, sitz) - wahl.length);
    const z = ziele(partie, sitz);
    const rand = new Set<number>([...z.einnehmen, ...z.angreifen, ...z.eigene]);
    for (const [platz, n] of zaehle(wahl)) {
      const anker = z.kette[platz];
      if (!rand.has(platz) && anker) kettenGebote.push({ platz, sitz, n, anker });
      else biete(platz, sitz, n);
    }
  }

  const besitzer = [...partie.besitzer];
  const stufe = [...partie.stufe];
  const umkaempft = [...partie.umkaempft];
  const bruecke = [...partie.bruecke];
  const bau: (number | null)[] = partie.bau ? [...partie.bau] : partie.besitzer.map(() => null);
  const ornament = [...partie.ornament];
  const bauwerk = [...partie.bauwerk];
  const genommen: Record<number, number[]> = {};
  const verfallen: Record<number, number[]> = {};
  const ornamenteRunde: Record<number, number> = {};
  for (const sitz of sitze) {
    genommen[sitz] = [];
    verfallen[sitz] = [];
    ornamenteRunde[sitz] = 0;
  }
  const felder: EilandFeldAusgang[] = [];
  const kaempfe: { platz: number; sieger: number; einsatz: number[] }[] = [];
  let wechsel = 0;

  /** Kacheln, die auf einem Kettenfeld ohne Wirkung blieben, je Platz und Sitz. */
  const kettenbruch = new Map<number, Map<number, number>>();

  const entscheideFeld = (platz: number): void => {
    const feld = gebote.get(platz) ?? new Map<number, number>();
    const vorher = {
      besitzer: partie.besitzer[platz] ?? null,
      stufe: partie.stufe[platz] ?? 0,
      umkaempft: partie.umkaempft[platz] ?? false,
    };
    const nach = entscheide(partie, platz, feld);
    const nachher = { besitzer: nach.besitzer, stufe: nach.stufe, umkaempft: nach.umkaempft };
    /*
     * In der Meldung stehen ALLE gelegten Kacheln, auch die einer
     * gescheiterten Kette — sie sind ja geflogen. Welche davon nicht
     * zaehlten, sagt `kettenbruch`.
     */
    const bruch = kettenbruch.get(platz) ?? new Map<number, number>();
    const gebotsliste: Record<number, number> = {};
    const alle = new Map(feld);
    for (const [s, n] of bruch) alle.set(s, (alle.get(s) ?? 0) + n);
    for (const [s, n] of [...alle].sort((a, b) => a[0] - b[0])) gebotsliste[s] = n;
    felder.push({
      platz,
      gebote: gebotsliste,
      ergebnis: nach.ergebnis,
      vorher,
      nachher,
      kettenbruch: [...bruch.keys()].sort((a, b) => a - b),
    });

    // Fortschritt im Sinne von LEERRUNDEN_MAX: alles ausser dem Hin und Her
    // um eine Bruecke und dem, was ohnehin nichts aendert.
    const fortschritt =
      nach.ergebnis === 'eingenommen' ||
      nach.ergebnis === 'verstaerkt' ||
      (nach.ergebnis === 'umkaempft' && !vorher.umkaempft) ||
      nach.ergebnis === 'gebaut' ||
      (nach.ergebnis === 'erobert' && !partie.bruecke[platz]);
    if (fortschritt) wechsel++;
    besitzer[platz] = nach.besitzer;
    stufe[platz] = nach.stufe;
    umkaempft[platz] = nach.umkaempft;
    bau[platz] = nach.bau;

    const bieter = [...feld.keys()].sort((a, b) => a - b);
    if (bieter.length > 1 && nach.besitzer !== null) {
      kaempfe.push({ platz, sieger: nach.besitzer, einsatz: bieter });
    }
    const gewinner =
      nach.ergebnis === 'eingenommen' || nach.ergebnis === 'erobert' ? nach.besitzer : null;
    for (const s of bieter) {
      if (s === vorher.besitzer) continue; // Verteidigung/Verstaerkung ist kein Gewinnversuch.
      if (s === gewinner) genommen[s]!.push(platz);
      // Ein angefangener Brueckenbau ist nicht verloren, er liegt noch da.
      else if (nach.bau !== s) verfallen[s]!.push(platz);
    }
    for (const s of bruch.keys()) if (!verfallen[s]!.includes(platz)) verfallen[s]!.push(platz);
    if (gewinner === null) return;

    // Eine Bruecke entsteht, wo ein Fluss eingenommen wird, und bleibt stehen.
    if (partie.gelaende[platz] === FLUSS) bruecke[platz] = true;
    const zier = ornament[platz];
    if (zier !== null && zier !== undefined) {
      // Von der einen Liste in die andere: Das Haus ist eingesammelt und
      // bringt ab der naechsten Runde eine Kachel.
      ornament[platz] = null;
      bauwerk[platz] = zier;
      ornamenteRunde[gewinner] = (ornamenteRunde[gewinner] ?? 0) + 1;
    } else if (bauwerk[platz] !== null && bauwerk[platz] !== undefined) {
      // Erobertes Haus: Es wechselt mit dem Feld, samt Einkommen.
      ornamenteRunde[gewinner] = (ornamenteRunde[gewinner] ?? 0) + 1;
    }
  };

  /*
   * Erst die Ketten, dann die Felder. Bis zum 02.01.2027 wurde eine Kette am
   * Besitzer ihres vorderen Feldes gemessen, bevor dieses entschieden war:
   * Lag dort eine Kette des Gegners, brach sie immer, auch wenn das vordere
   * Feld danach gewonnen wurde.
   */
  const ketten = klaereKetten(partie, gebote, kettenGebote);
  for (const k of ketten.gueltig) biete(k.platz, k.sitz, k.n);
  for (const k of ketten.gebrochen) {
    // Die Kacheln hier sind weg.
    const bruch = kettenbruch.get(k.platz) ?? new Map<number, number>();
    bruch.set(k.sitz, k.n);
    kettenbruch.set(k.platz, bruch);
  }
  const plaetze = new Set([...gebote.keys(), ...kettenbruch.keys()]);
  for (const platz of [...plaetze].sort((a, b) => a - b)) entscheideFeld(platz);

  pflegeBau(partie, bau, besitzer);

  // Nachlegen, bis das Soll wieder steht. Was eingesammelt wurde, ist damit
  // ersetzt — die Karte traegt in jeder Runde gleich viele Ziele.
  // Gemessen wird gegen die Gebiete NACH dieser Runde (`besitzer`), denn
  // von dort laufen beide zum neuen Haus los.
  let zeiger = partie.nachschubZeiger;
  let liegen = ornament.filter((o) => o !== null).length;
  while (liegen < partie.regeln.ornamente) {
    const gelegt = legeEines(
      partie.gelaende,
      ornament,
      besitzer,
      partie.nachschub,
      zeiger,
      partie.regeln,
      sitze,
    );
    // Kein Platz mehr frei genug: aufhoeren, sonst liefe die Schleife endlos.
    if (gelegt === null) break;
    zeiger = gelegt.zeiger;
    liegen++;
  }

  const wahl: Record<number, readonly number[]> = {};
  const bereit: Record<number, boolean> = {};
  for (const sitz of sitze) {
    wahl[sitz] = [];
    bereit[sitz] = false;
  }

  const leerrunden = wechsel > 0 ? 0 : partie.leerrunden + 1;

  const naechste: EilandPartie = {
    ...partie,
    besitzer,
    stufe,
    umkaempft,
    bruecke,
    bau,
    ornament,
    bauwerk,
    ...zaehleStand(sitze, besitzer, bauwerk),
    nachschubZeiger: zeiger,
    wahl,
    bereit,
    runde: partie.runde + 1,
    leerrunden,
    letzte: {
      runde: partie.runde,
      felder,
      kaempfe,
      reserve,
      genommen,
      verfallen,
      ornamente: ornamenteRunde,
    },
  };

  /*
   * Auch die Notbremse verteilt: Was nur einer erreicht, bekommt er — sonst
   * entschiede ein Brueckenpatt darueber, ob ein Spieler sein freies
   * Hinterland noch abholen darf. Was beide erreichen, bleibt neutral, wie
   * beim vorzeitigen Ende.
   */
  const deckel = leerrunden >= LEERRUNDEN_MAX || naechste.runde > RUNDEN_MAX;
  return pruefeEnde(naechste, deckel) ?? naechste;
}

/**
 * Baufortschritt aufraeumen, nachdem die Runde entschieden ist.
 *
 * Eine halbe Bruecke verfaellt, wenn
 *   - das Feld jetzt jemandem gehoert (dann steht dort eine ganze Bruecke,
 *     oder der Gegner hat den Fluss mit vollem Zoll genommen), oder
 *   - das Feld nicht mehr an das Gebiet des Bauherrn grenzt — er hat das
 *     Feld davor verloren, oder es war ein Kettenfeld, dessen vorderes Feld
 *     nicht an ihn ging. Ein Bau, an den man nicht mehr herankommt, waere
 *     eine Kachel, die als Versprechen auf der Karte liegt und nie eingeloest
 *     werden kann.
 *
 * Nimmt der Gegner nur ein NACHBARFELD, bleibt der Bau, solange der
 * Bauherr selbst noch angrenzt — das ist der einfache, faire Fall: Der Bau
 * haengt am eigenen Zugang, nicht daran, was der andere ringsum tut.
 */
function pflegeBau(
  partie: EilandPartie,
  bau: (number | null)[],
  besitzer: readonly (number | null)[],
): void {
  const { spalten, zeilen } = partie.regeln;
  for (let platz = 0; platz < bau.length; platz++) {
    const wer = bau[platz];
    if (wer === null || wer === undefined) continue;
    const zugang = nachbarn(platz, spalten, zeilen).some((n) => besitzer[n] === wer);
    if (besitzer[platz] !== null || partie.bruecke[platz] || !zugang) bau[platz] = null;
  }
}

/** Punkte (Felder) und Haeuser je Sitz, frisch gezaehlt. */
function zaehleStand(
  sitze: readonly number[],
  besitzer: readonly (number | null)[],
  bauwerk: readonly (number | null)[],
): { punkte: Record<number, number>; gesammelt: Record<number, number> } {
  const punkte: Record<number, number> = {};
  const gesammelt: Record<number, number> = {};
  for (const sitz of sitze) {
    punkte[sitz] = 0;
    gesammelt[sitz] = 0;
  }
  for (let platz = 0; platz < besitzer.length; platz++) {
    const wem = besitzer[platz];
    if (wem === null || wem === undefined || punkte[wem] === undefined) continue;
    punkte[wem]!++;
    if (bauwerk[platz] !== null && bauwerk[platz] !== undefined) gesammelt[wem]!++;
  }
  return { punkte, gesammelt };
}

// ---------------------------------------------------------------------------
// Ende (E2)
// ---------------------------------------------------------------------------

/**
 * Alles, was dieser Sitz von jetzt an noch bekommen KOENNTE — samt dem, was
 * er schon hat.
 *
 * Eine Flutung vom eigenen Gebiet aus ueber freies Land (auch umkaempftes)
 * und ueber gegnerische Stufe-1-Felder: Die lassen sich erobern, und hinter
 * ihnen geht es weiter. Halt machen Wasser, Berg und gegnerische Stufe-2-
 * Felder — die bekommt er nie.
 */
export function reichweite(partie: EilandPartie, sitz: number): Set<number> {
  const { spalten, zeilen } = partie.regeln;
  const erreicht = new Set<number>();
  const rand: number[] = [];
  for (let platz = 0; platz < partie.besitzer.length; platz++) {
    if (partie.besitzer[platz] === sitz) {
      erreicht.add(platz);
      rand.push(platz);
    }
  }
  while (rand.length > 0) {
    const platz = rand.pop()!;
    for (const n of nachbarn(platz, spalten, zeilen)) {
      if (erreicht.has(n) || !istLand(partie.gelaende[n])) continue;
      const wem = partie.besitzer[n];
      if (wem !== null && wem !== undefined && partie.stufe[n] !== 1) continue;
      erreicht.add(n);
      rand.push(n);
    }
  }
  return erreicht;
}

/**
 * Steht der Sieger schon fest?
 *
 * Ja, wenn ein Sitz mehr Felder hat, als jeder andere haette, bekaeme der
 * ALLES freie Land, das er noch erreichen kann (auch umkaempftes und Fluesse
 * mit oder ohne halbe Bruecke).
 *
 * BIS ZUR ZWEITEN REGELRUNDE (06.12.2026) stand hier eine strengere Rechnung:
 * Jedes gegnerische Stufe-1-Feld zaehlte als "kann er noch bekommen", und
 * die Flutung lief durch sie hindurch ins Hinterland. Damit zaehlte praktisch
 * das ganze Gebiet des Fuehrenden als moeglicher Besitz des anderen — sicher
 * war nur, was verstaerkt war. Auf Staging stand so eine Partie bei 25 zu 52,
 * mit ein paar Randfeldern Rest, und lief weiter, weil der Bot wenig
 * verstaerkt: 52 Felder, aber kaum Stufe 2, gegen 25 plus "alles Eroberbare".
 *
 * Eroberungen zaehlen deshalb nicht mehr mit. Das ist eine Entscheidung und
 * kein Versehen: Erobern ist ein Tausch an der Front, kein Landgewinn, den
 * man vorausberechnen kann — und wer ihn einrechnet, bekommt nie ein Ende,
 * solange irgendwo ein Stufe-1-Feld steht. Rechnerisch fest heisst: Selbst
 * wenn das ganze uebrige Land an den Hinteren ginge, reichte es nicht.
 *
 * Der Sieger bleibt bei der Verteilung danach Sieger: Er behaelt seine
 * Felder und bekommt Freies dazu, der andere bekommt hoechstens sein
 * erreichbares freies Land — und das reicht nach Voraussetzung nicht.
 */
export function siegStehtFest(
  partie: EilandPartie,
  reich: ReadonlyMap<number, ReadonlySet<number>> = new Map(
    sitzeVon(partie).map((s) => [s, reichweite(partie, s)]),
  ),
): boolean {
  const sitze = sitzeVon(partie);
  if (sitze.length < 2) return false;
  const freiErreichbar = (t: number): number => {
    let n = 0;
    for (const p of reich.get(t) ?? []) if (partie.besitzer[p] === null) n++;
    return n;
  };
  return sitze.some((s) =>
    sitze
      .filter((t) => t !== s)
      .every((t) => (partie.punkte[s] ?? 0) > (partie.punkte[t] ?? 0) + freiErreichbar(t)),
  );
}

/**
 * Das automatische Ende, wenn es eines gibt — sonst null.
 *
 * Zwei Faelle, beide wie bei Filler (E2):
 *
 *   1. KEINE BERUEHRUNG MEHR: Kein Feld ist von zwei Sitzen aus erreichbar.
 *      Dann steht jedes Ergebnis fest — jeder bekommt, was nur er erreicht,
 *      und es gibt nichts mehr zu entscheiden, nur noch abzuholen.
 *   2. SIEG STEHT FEST (`siegStehtFest`): Der Fuehrende hat mehr Felder, als
 *      jeder andere mit allem noch erreichbaren freien Land haette. Dann wird
 *      ebenso verteilt;
 *      was mehrere erreichen, bleibt neutral (umkaempfte Restfelder
 *      eingeschlossen). Der Sieger bleibt dabei Sieger: Er bekommt
 *      mindestens sein Sicheres, die anderen hoechstens ihr Hoechstens.
 *
 * Und ein dritter, wenn `erzwingen` gesetzt ist: die Notbremse
 * (LEERRUNDEN_MAX, RUNDEN_MAX). Sie verteilt genauso wie Fall 2.
 *
 * Mit Erobern zaehlt als erreichbar auch ein gegnerisches Stufe-1-Feld —
 * deshalb endet eine Partie mit offener Front erst, wenn sie entschieden ist.
 */
function pruefeEnde(partie: EilandPartie, erzwingen = false): EilandPartie | null {
  const sitze = sitzeVon(partie);
  const reich = new Map(sitze.map((s) => [s, reichweite(partie, s)]));
  const wieOft = new Map<number, number>();
  for (const r of reich.values()) for (const p of r) wieOft.set(p, (wieOft.get(p) ?? 0) + 1);

  const beruehrung = [...wieOft.values()].some((n) => n > 1);
  const steht = siegStehtFest(partie, reich);
  if (beruehrung && !steht && !erzwingen) return null;

  const { spalten, zeilen } = partie.regeln;
  const besitzer = [...partie.besitzer];
  const stufe = [...partie.stufe];
  const umkaempft = [...partie.umkaempft];
  const bruecke = [...partie.bruecke];
  const ornament = [...partie.ornament];
  const bauwerk = [...partie.bauwerk];
  const autoEnde: EilandAutoEndeFeld[] = [];

  for (const s of sitze) {
    /*
     * Welle: Breitensuche vom bisherigen Gebiet aus, nur ueber die Felder, die
     * allein dieser Sitz erreicht. Mehr braucht es nicht — ein Feld, das nur
     * er erreicht, haengt immer ueber ebensolche Felder an seinem Gebiet:
     * Laege ein fremd erreichbares dazwischen, waere es selbst fremd
     * erreichbar.
     */
    const meins = (p: number): boolean =>
      partie.besitzer[p] === null && wieOft.get(p) === 1 && reich.get(s)!.has(p);
    let rand: number[] = [];
    for (let p = 0; p < partie.besitzer.length; p++) if (partie.besitzer[p] === s) rand.push(p);
    const gesehen = new Set<number>(rand);
    for (let welle = 1; rand.length > 0; welle++) {
      const naechster: number[] = [];
      for (const platz of rand) {
        for (const n of nachbarn(platz, spalten, zeilen)) {
          if (gesehen.has(n) || !meins(n)) continue;
          gesehen.add(n);
          naechster.push(n);
          autoEnde.push({ platz: n, sitz: s, welle });
          besitzer[n] = s;
          stufe[n] = 1;
          umkaempft[n] = false;
          if (partie.gelaende[n] === FLUSS) bruecke[n] = true;
          const zier = ornament[n];
          if (zier !== null && zier !== undefined) {
            ornament[n] = null;
            bauwerk[n] = zier;
          }
        }
      }
      rand = naechster;
    }
  }
  autoEnde.sort((a, b) => a.welle - b.welle || a.platz - b.platz);

  const autoEndeNeutral: number[] = [];
  for (let p = 0; p < besitzer.length; p++) {
    if (besitzer[p] !== null || !istLand(partie.gelaende[p])) continue;
    autoEndeNeutral.push(p);
    // Neutral heisst grau, nicht halb/halb: Es wird nicht mehr gekaempft.
    umkaempft[p] = false;
  }

  return {
    ...partie,
    besitzer,
    stufe,
    umkaempft,
    bruecke,
    ornament,
    bauwerk,
    ...zaehleStand(sitze, besitzer, bauwerk),
    // Halbe Bruecken haben nach dem Ende keine Bedeutung mehr.
    bau: besitzer.map(() => null),
    autoEnde,
    autoEndeNeutral,
    fertig: true,
  };
}

export function markiereVerlassen(partie: EilandPartie, sitz: number): EilandPartie {
  if (partie.leftSeats.includes(sitz)) return partie;
  return { ...partie, leftSeats: [...partie.leftSeats, sitz] };
}

// ---------------------------------------------------------------------------
// Wertung
// ---------------------------------------------------------------------------

/**
 * Platzierungen.
 *
 * Gleichstand ergibt zweimal Platz 1. Anders als bei einem Kartenspiel ist das
 * hier ein realistischer Ausgang: Auf einer fair vermessenen Karte koennen
 * zwei gleich gute Spieler tatsaechlich gleich viel Land halten.
 */
export function platzierungen(
  partie: EilandPartie,
): { seat: number; points: number; place: number; left: boolean }[] {
  const reihe = sitzeVon(partie)
    .map((seat) => ({
      seat,
      points: partie.punkte[seat] ?? 0,
      left: partie.leftSeats.includes(seat),
    }))
    .sort((a, b) => b.points - a.points);

  let platz = 0;
  let letztePunkte: number | null = null;
  return reihe.map((eintrag, index) => {
    if (letztePunkte === null || eintrag.points !== letztePunkte) {
      platz = index + 1;
      letztePunkte = eintrag.points;
    }
    return { ...eintrag, place: platz };
  });
}

/** Sieger, oder null bei Gleichstand bzw. laufender Partie. */
export function sieger(partie: EilandPartie): number | null {
  if (!partie.fertig) return null;
  const [erster, zweiter] = platzierungen(partie);
  if (!erster || !zweiter) return null;
  return erster.points === zweiter.points ? null : erster.seat;
}
