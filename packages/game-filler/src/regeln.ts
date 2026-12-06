/**
 * Regelsatz von Filler.
 *
 * Drei Zahlen, mehr braucht ein Flaechenduell nicht. Was NICHT hierher
 * gehoert: Einsatz, Topf, Preise (game-api, Grundsatz 4).
 *
 * Und was ebenfalls nicht hierher gehoert: die GRAUTOENE der verdeckten
 * Felder. Sie stehen im Zustand und kommen aus der Saat — waeren sie eine
 * Einstellung, koennte ein selbstgebauter Tisch sie so waehlen, dass sie mit
 * den echten Farben korrelieren, und der ganze Nebel waere hin.
 */

export interface FillerRegeln {
  readonly spalten: number;
  readonly zeilen: number;
  /**
   * Wie viele Farben es gibt. Sechs wie im Vorbild, sieben in Extreme.
   *
   * Unter vier waere das Spiel kaputt: Bei zwei Sitzen sind zwei Farben immer
   * gesperrt (die eigene und die des Gegners), es blieben also nur zwei zur
   * Wahl — und ein Brett ohne gleichfarbige Nachbarn liesse sich mit drei
   * Farben zwar noch bauen, aber nicht mehr sinnvoll spielen.
   *
   * Im mitgeschickten Regelsatz DARF die Zahl fehlen, dann gilt die der
   * Spielart (siehe `farbzahl`). Seit dem 23.09.2026 ist das der Normalfall:
   * Die Vorgabe traegt keine mehr, weil EINE Zahl fuer alle Spielarten die
   * siebte Farbe von Extreme nicht ausdruecken konnte — der Bildschirm
   * ueberschrieb sie deshalb selbst, und diese Spielregel im Client machte
   * niemand rot. In der PARTIE steht sie immer (`FillerRegelnFest`).
   */
  readonly farben?: number;
  /**
   * Die Farbzahl je Spielart; gilt, wo `farben` fehlt.
   *
   * Steht in der Vorgabe, damit der Bildschirm sie schon VOR dem ersten Tisch
   * kennt (Farbtupfer und Vorschaubrett im Menue) und nicht abschreiben muss.
   * Fehlt auch sie, gilt `FARBEN_JE_SPIELART`.
   */
  readonly farbenJeSpielart?: Readonly<Record<FillerVariante, number>>;
  /**
   * Die Farbzahl je Spielart fuer einen Tisch ZU VIERT; gilt dort vor
   * `farbenJeSpielart` (seit dem 06.12.2026, Extreme: neun).
   *
   * Eine eigene Tabelle und keine Zahl je Sitz, weil die Farbzahl am Tisch
   * haengt und nicht an der Spielart allein: Zu viert sperrt jeder der vier
   * Sitze eine Farbe, mit sieben blieben drei zur Wahl — und an einem Rand,
   * der an drei Gegner grenzt, ist davon oft nur eine brauchbar. Steht in der
   * Vorgabe, damit der Bildschirm fuer den Knopf "Zu viert" die Zahl schon
   * vor dem ersten Tisch kennt. Fehlt sie, ist es ein Tisch von vorher, und
   * der spielt mit der Zahl aus `farbenJeSpielart` weiter.
   */
  readonly farbenZuViert?: Readonly<Partial<Record<FillerVariante, number>>>;
  /**
   * Spielart: mit Nebel oder offen.
   *
   * `nebel` ist die Abwandlung dieses Hauses (siehe sicht.ts), `klar` das
   * Vorbild mit offenem Brett. Sie steht im REGELSATZ und nicht als
   * Einstellung im Bildschirm, und das aus zwei Gruenden:
   *
   *   1. Sichtbarkeit entsteht in `viewFor` (game-api, Grundsatz 2). Waere die
   *      Spielart eine Client-Einstellung, muesste der Server das ganze Brett
   *      schicken und der Client es ausblenden — genau das soll nie passieren.
   *   2. Der Regelsatz eines Tisches steht seit dem Erstellen fest. Damit kann
   *      niemand mitten in der Partie den Nebel abschalten.
   *
   * Eine Zeichenkette und kein `nebel: boolean`: Der Tischliste haengt der
   * Server sie als `variante` an (siehe tables/service.ts), und dort ist ein
   * lesbares Wort mehr wert als ein Ja/Nein, das man erst deuten muss.
   */
  readonly variante: FillerVariante;
  /**
   * Wie viele Barrieren jeder Spieler mitbringt. Nur in der Spielart `build`.
   *
   * Im Regelsatz und nicht als Konstante, weil die Zahl der einzige Hebel
   * ist, an dem sich diese Spielart ueberhaupt drehen laesst — und weil ein
   * Tisch, der sie einmal gesetzt hat, sie behaelt.
   */
  readonly barrieren: number;
  /**
   * Brett, Mauervorrat, Mauern je Zug und Sternpaare je Spielart; wo eine
   * Spielart einen Eintrag hat, gilt er statt `spalten`, `zeilen` und
   * `barrieren` (siehe `aufbauFuer`).
   *
   * Eine Tabelle in der Vorgabe und keine Konstante, aus demselben Grund wie
   * bei `farbenJeSpielart`: Der Bildschirm schickt die Vorgabe als `config`
   * mit und legt nur die Spielart obendrauf. Stuende 12 x 11 als Konstante im
   * Modul, haette ein vor dem 05.11.2026 aufgemachter Extreme-Tisch beim
   * Anpfiff ein anderes Brett, als er beim Aufmachen zugesagt hat. Fehlt die
   * Tabelle, ist es genau so ein Tisch — er behaelt 8 x 7 und zehn Mauern.
   */
  readonly aufbauJeSpielart?: Readonly<Partial<Record<FillerVariante, SpielartAufbau>>>;
  /**
   * Wie viele Mauern hoechstens in einem Zug. Fehlt sie, gilt eine — so wurde
   * jede Partie bis zum 05.11.2026 gespielt, und deren Snapshot traegt die
   * Zahl nicht. Bei mehr als einer gilt die Pause `mauerPause` (partie.ts).
   */
  readonly mauernJeZug?: number;
  /**
   * Sterne als punktgespiegelte Paare. Fehlt die Zahl oder ist sie 0, zieht
   * Extreme wie bis zum 05.11.2026 STERNE_ANZAHL freie Sterne.
   */
  readonly sternPaare?: number;
  /**
   * Wie viele Zuege der Eroeffnung mauerfrei sind, ueber beide Sitze gezaehlt.
   * Fehlt die Zahl, gilt MAUERFREIE_ZUEGE (drei) — so wurde jede Partie bis
   * zum 06.11.2026 gespielt, und deren Snapshot traegt sie nicht.
   */
  readonly mauerfreieZuege?: number;
  /**
   * Wie viele Mauern ein Feld an seinen vier Kanten hoechstens tragen darf;
   * der Spielfeldrand zaehlt dabei als Mauer (Regel Niklas, 05.11.2026, nur
   * Extreme). Fehlt die Zahl oder ist sie 0, gibt es keine Grenze — so wurde
   * jede Partie bis zum 06.11.2026 gespielt, und deren Snapshot traegt sie
   * nicht. Siehe `mauernAmFeld` in partie.ts.
   */
  readonly mauernJeFeld?: number;
  /**
   * Startecken ohne zwei gleichfarbige Nachbarn (seit dem 06.11.2026, nur
   * Extreme). Fehlt es, baut `erstellePartie` das Brett wie bisher — ein
   * Tisch, der vorher aufgemacht wurde, bekommt das Brett, das er beim
   * Aufmachen zugesagt hat. Siehe `entzerreEcken` in partie.ts.
   */
  readonly faireEcken?: boolean;
  /**
   * So viele Mauern bringt Sitz 1 — der Nachziehende — MEHR mit als Sitz 0
   * (seit dem 07.11.2026, nur Spielarten mit Mauern). Ausgleich fuer den
   * Anzug: Wer anfaengt, hat meist auch den letzten Farbzug, und der
   * entscheidet in Build und Extreme fast immer die Partie
   * (`werkzeug/MESSUNG-2026-11-07-anzug.md`). Ein groesserer Vorrat ist ein
   * Ausgleich, den man am Zaehler sieht, statt einer Regel, die man lernen
   * muss.
   *
   * Fehlt die Zahl, ist sie 0 — so wurde jede Partie bis dahin gespielt, und
   * deren Snapshot traegt sie nicht. Fuer die Spielarten setzt sie
   * `ausgleichJeSpielart`.
   */
  readonly barrierenZuschlagSitz1?: number;
  /**
   * So viele Punkte bekommt Sitz 1 — der Nachziehende — in der Wertung dazu
   * (seit dem 07.11.2026, Klar). Klar hat keine Mauern, also bleibt als
   * Ausgleich nur die Wertung. Der Zuschlag zaehlt in `platzierungen`, nicht
   * auf dem Brett: `punkte` bleibt die Zahl der Felder (und Sterne), und die
   * Sicht nennt den Zuschlag daneben (`punkteZuschlagSitz1`), damit der
   * Bildschirm ihn zeigen KANN, statt ihn nachzurechnen.
   *
   * Gleichstand nach dem Zuschlag bleibt ein Unentschieden. Mit +2 steht
   * Klar bei 44,1 zu 42,4 (13,5 remis) statt 57,6 zu 29,4 (Saaten
   * 1000..1999, n = 1000, je ±1,6; MESSUNG-2026-11-07-ausgleich.md,
   * Abschnitt "Weg B"). Die Vorgaengerin "Gleichstand zaehlt fuer Sitz 1"
   * konnte nur die Remis umverteilen und blieb bei 57,6 zu 42,4. Eine
   * ungerade Zahl schafft die Remis ab, kippt aber: +1 wie der Gleichstand,
   * +3 ergibt 44,1 zu 55,9 — die Brettdifferenz ist fast immer gerade.
   *
   * Fehlt die Zahl, ist sie 0 — so wurde jede Partie bis dahin gewertet.
   */
  readonly punkteZuschlagSitz1?: number;
  /**
   * Der Ausgleich je Spielart; wo eine Spielart einen Eintrag hat, gilt er
   * statt der beiden Zuschlagsfelder oben (siehe `ausgleichFuer`).
   *
   * Eine Tabelle in der Vorgabe aus demselben Grund wie `aufbauJeSpielart`:
   * Ein Tisch, der vor dem 07.11.2026 aufgemacht wurde, traegt sie nicht und
   * spielt deshalb ohne Ausgleich zu Ende — so, wie er zugesagt wurde.
   */
  readonly ausgleichJeSpielart?: Readonly<Partial<Record<FillerVariante, SpielartAusgleich>>>;
  /**
   * Die gelockerte Mauerregel (seit dem 06.12.2026, Build und Extreme, siehe
   * `moeglicheBarrieren` in partie.ts). Kommt aus dem Aufbau der Spielart;
   * fehlt sie, gilt die strenge Regel von vorher — so wurde jede Partie bis
   * dahin gespielt, und deren Snapshot traegt das Feld nicht.
   */
  readonly lockereMauerregel?: boolean;
  /**
   * Die Partie endet, sobald der Sieg feststeht, nicht erst, wenn kein Feld
   * mehr umkaempft ist (seit dem 06.12.2026, alle Spielarten, siehe
   * `entschiedenVerteilung` in partie.ts). Fehlt es, ist es ein Tisch von
   * vorher; er endet, wie er zugesagt wurde.
   *
   * Bewusst ein Text und kein Ja/Nein: Die Schnellsuche trennt ihre Toepfe
   * nach jedem booleschen Feld des Regelsatzes (`schluessel` in
   * server/src/suche/schlange.ts). Ein `true` in der Vorgabe stellte jeden
   * Client ohne Regelsatz in einen eigenen Topf neben alle, die ihren
   * Regelsatz schicken — der Servertest „Ohne Regelsatz steht man im Topf der
   * Modulvorgabe" fiel genau daran.
   */
  readonly ende?: 'entschieden';
  /**
   * Der Nachziehende startet auf einem Sternfeld (seit dem 06.12.2026, nur
   * Build). Kommt aus dem Aufbau der Spielart; fehlt es, ist es ein Tisch von
   * vorher. Siehe `erstellePartie` in partie.ts.
   */
  readonly startSternSitz1?: boolean;
}

/**
 * Der Ausgleich fuer den Nachziehenden, den eine Spielart bekommt.
 *
 * Getrennt von `SpielartAufbau`, weil dort jede Zahl Pflicht ist und Klar
 * und Build keinen Aufbau haben — ein Eintrag dort schriebe ihnen Brett und
 * Mauerregeln neu in den Snapshot, nur um die Wertung zu verschieben.
 */
export interface SpielartAusgleich {
  readonly barrierenZuschlagSitz1?: number;
  readonly punkteZuschlagSitz1?: number;
}

/**
 * Der gemessene Ausgleich je Spielart (Weg B, Bot gegen Bot auf den Saaten
 * 1000..1999, n = 1000, Standardfehler je ±1,6; MESSUNG-2026-11-07-ausgleich.md):
 *
 *   Klar     +2 Punkte  44,1 zu 42,4 (vorher 57,6 zu 29,4)
 *   Build    +1 Mauer   47,2 zu 48,4 (vorher 51,9 zu 44,3) — bis zum 06.12.2026,
 *                       seitdem Startstern (AUFBAU_JE_SPIELART)
 *   Extreme  +2 Mauern  51,2 zu 47,9 (vorher 59,4 zu 39,5)
 *
 * Extreme +3 schoss auf denselben Saaten ueber (46,7 zu 52,6); die anderen
 * Nachbarwerte (Build +2: 42 zu 52, Extreme +1: 57 zu 41,5) stammen von
 * den 200 Saaten aus MESSUNG-2026-11-07-anzug.md. Nachrechnen mit
 * werkzeug/ausgleich-messung.mjs. Der Nebel steht bewusst nicht darin: Fuer
 * ihn gibt es keine Messung.
 */
export const AUSGLEICH_JE_SPIELART = {
  klar: { punkteZuschlagSitz1: 2 },
  /*
   * Build hat seit dem 06.12.2026 KEINEN Eintrag mehr: Der Ausgleich steckt
   * dort im Startstern des Nachziehenden (`startSternSitz1` im Aufbau, siehe
   * AUFBAU_JE_SPIELART) — eine Mauer und ein Punkt, die man auf dem Brett
   * sieht. Ein Build-Tisch von vorher traegt seine alte Tabelle mit der Mauer
   * im Regelsatz und behaelt sie.
   */
  extreme: { barrierenZuschlagSitz1: 2 },
} as const satisfies Partial<Record<FillerVariante, SpielartAusgleich>>;

/**
 * Der Regelsatz mit dem Ausgleich seiner Spielart. Ohne Eintrag kommt er
 * unveraendert zurueck — auch ohne neue Schluessel, damit eine Nebel-Partie
 * im Snapshot so aussieht wie vor dem 07.11.2026.
 */
export function ausgleichFuer<R extends FillerRegeln>(regeln: R): R {
  const variante = istVariante(regeln.variante) ? regeln.variante : 'nebel';
  const eintrag = regeln.ausgleichJeSpielart?.[variante];
  if (!eintrag) return regeln;
  return {
    ...regeln,
    ...(eintrag.barrierenZuschlagSitz1 !== undefined
      ? { barrierenZuschlagSitz1: eintrag.barrierenZuschlagSitz1 }
      : {}),
    ...(eintrag.punkteZuschlagSitz1 !== undefined
      ? { punkteZuschlagSitz1: eintrag.punkteZuschlagSitz1 }
      : {}),
  };
}

/** Mauerzuschlag fuer Sitz 1 eines Regelsatzes; fehlt die Zahl, ist es keiner. */
export function barrierenZuschlagSitz1(
  regeln: Pick<FillerRegeln, 'barrierenZuschlagSitz1'>,
): number {
  return typeof regeln.barrierenZuschlagSitz1 === 'number' ? regeln.barrierenZuschlagSitz1 : 0;
}

/** Punktzuschlag fuer Sitz 1 eines Regelsatzes; fehlt die Zahl, ist es keiner. */
export function punkteZuschlagSitz1(regeln: Pick<FillerRegeln, 'punkteZuschlagSitz1'>): number {
  return typeof regeln.punkteZuschlagSitz1 === 'number' ? regeln.punkteZuschlagSitz1 : 0;
}

/**
 * Was eine Spielart am Aufbau anders macht als die Vorgabe.
 *
 * Alles in EINEM Eintrag, weil die Zahlen zusammengehoeren: Zwanzig Mauern
 * auf 8 x 7 teilten das Brett, acht Sterne laegen dort fast nebeneinander.
 */
export interface SpielartAufbau {
  readonly spalten: number;
  readonly zeilen: number;
  readonly barrieren: number;
  readonly mauernJeZug: number;
  readonly sternPaare: number;
  readonly mauerfreieZuege: number;
  /*
   * Diese beiden sind wahlfrei und nicht Pflicht wie die Zahlen oben: Ein
   * Extreme-Tisch, der zwischen dem 05. und dem 06.11.2026 aufgemacht wurde,
   * traegt eine Aufbau-Tabelle OHNE sie. Waeren sie Pflicht, wiese
   * `pruefeRegeln` genau diese Tische ab.
   */
  readonly mauernJeFeld?: number;
  readonly faireEcken?: boolean;
  /*
   * Wahlfrei aus demselben Grund: Ein Extreme-Tisch von vor dem 06.12.2026
   * traegt einen Eintrag ohne sie und spielt mit der strengen Regel weiter.
   */
  readonly lockereMauerregel?: boolean;
  readonly startSternSitz1?: boolean;
}

/**
 * Der Aufbau je Spielart (Extreme seit dem 05.11.2026, Build seit dem
 * 06.12.2026).
 *
 * Build (Niklas, 06.12.2026): das Brett von immer, aber SECHS Mauern statt
 * zehn und eine mauerfreie Eroeffnung von NEUN Zuegen — fuenf eigene des
 * Anziehenden, vier des Nachziehenden, und der Nachziehende baut die erste
 * Mauer, wie mit den drei Zuegen vorher auch. Mit zehn Mauern war das
 * 8 x 7-Brett nach der Eroeffnung vor allem ein Gitter; gebaut wird jetzt
 * erst, wenn die Gebiete sich beruehren. Dazu die gelockerte Mauerregel wie
 * in Extreme. Ein Build-Tisch von vorher traegt keinen Eintrag und bleibt bei
 * zehn Mauern, drei freien Zuegen und der strengen Regel — deshalb ein
 * Eintrag hier und keine neue Zahl in `DEFAULT_REGELN.barrieren`.
 *
 * Der Ausgleich fuer den Anzug ist der STARTSTERN des Nachziehenden
 * (`startSternSitz1`, Niklas 06.12.2026: Bonus sichtbar machen): Seine
 * Startecke ist ein Sternfeld und bringt, wie jeder Stern, einen Punkt und
 * eine Mauer — also sieben Mauern gegen sechs und zwei Punkte gegen einen,
 * ab dem ersten Zug auf dem Brett zu sehen statt als Zahl im Regelsatz.
 *
 * Gemessen (Bot gegen Bot, Saaten saatHex(1000..1999), n = 1000, je etwa
 * ±1,6; werkzeug/regeln-messung.mjs, MESSUNG-2026-12-06-regeln.md):
 *
 *   9 freie Zuege, Startstern (gewaehlt)          48,8 zu 51,2, remis 0
 *   8 freie Zuege (beschlossen), +1 Mauer          64,2 zu 27,3, remis 8,5
 *   8 freie Zuege, +1 Mauer, +5 Punkte             54,5 zu 45,5
 *   vorher (10 Mauern, 3 freie Zuege, +1 Mauer)    47,2 zu 48,4
 *
 * Acht freie Zuege waren beschlossen und kippten Build zum Anziehenden: Bei
 * einer GERADEN Zahl setzt er die erste Mauer, und das entscheidet mehr als
 * jeder Vorrat (+0 bis +3 Mauern: 63 bis 66 fuer Sitz 0). Neun hat Niklas
 * nach der Messung gewaehlt.
 *
 * Extreme:
 *
 * 12 x 11, zwanzig Mauern, bis zu zwei je Zug, vier gespiegelte Sternpaare.
 * Seit dem 06.11.2026 dazu eine laengere mauerfreie Eroeffnung: drei Runden
 * JE SPIELER, also sechs Zuege — gebaut wird ab der vierten eigenen Runde.
 * Auf dem grossen Brett und mit zwei Mauern je Zug riegelte sonst der
 * Anfaenger schon im zweiten eigenen Zug eine Ecke ab, bevor sich die Gebiete
 * ueberhaupt beruehren.
 * Nebel und Klar stehen bewusst NICHT darin: Fuer sie bleibt alles, wie es
 * war, Saat fuer Saat.
 */
export const AUFBAU_JE_SPIELART = {
  extreme: {
    spalten: 12,
    zeilen: 11,
    barrieren: 20,
    mauernJeZug: 2,
    sternPaare: 4,
    mauerfreieZuege: 6,
    /*
     * Seit dem 06.11.2026: hoechstens zwei Mauern je Feld, der Rand zaehlt
     * mit (Niklas, 05.11.2026), und Startecken ohne zwei gleichfarbige
     * Nachbarn. Beides nur hier, Build bleibt ohne.
     */
    mauernJeFeld: 2,
    faireEcken: true,
    // Seit dem 06.12.2026, siehe `moeglicheBarrieren`.
    lockereMauerregel: true,
  },
  build: {
    spalten: 8,
    zeilen: 7,
    barrieren: 6,
    mauernJeZug: 1,
    sternPaare: 0,
    mauerfreieZuege: 9,
    lockereMauerregel: true,
    startSternSitz1: true,
  },
} as const satisfies Partial<Record<FillerVariante, SpielartAufbau>>;

/**
 * Der Regelsatz mit dem Aufbau seiner Spielart — an EINER Stelle, damit
 * Pruefung und Partie dasselbe Brett sehen.
 *
 * Ohne Eintrag fuer die Spielart kommt der Regelsatz unveraendert zurueck,
 * auch ohne neue Schluessel: Eine Nebel-Partie soll im Snapshot genau so
 * aussehen wie vor dem 05.11.2026.
 */
export function aufbauFuer<R extends FillerRegeln>(regeln: R): R {
  const variante = istVariante(regeln.variante) ? regeln.variante : 'nebel';
  const eintrag = regeln.aufbauJeSpielart?.[variante];
  if (!eintrag) return regeln;
  return {
    ...regeln,
    spalten: eintrag.spalten,
    zeilen: eintrag.zeilen,
    barrieren: eintrag.barrieren,
    mauernJeZug: eintrag.mauernJeZug,
    sternPaare: eintrag.sternPaare,
    mauerfreieZuege: eintrag.mauerfreieZuege,
    /*
     * Nur uebernehmen, was im Eintrag steht: Eine Tabelle von vor dem
     * 06.11.2026 kennt beide nicht, und ihr Tisch spielt ohne beide Regeln.
     */
    ...(eintrag.mauernJeFeld !== undefined ? { mauernJeFeld: eintrag.mauernJeFeld } : {}),
    ...(eintrag.faireEcken !== undefined ? { faireEcken: eintrag.faireEcken } : {}),
    ...(eintrag.lockereMauerregel !== undefined
      ? { lockereMauerregel: eintrag.lockereMauerregel }
      : {}),
    ...(eintrag.startSternSitz1 !== undefined ? { startSternSitz1: eintrag.startSternSitz1 } : {}),
  };
}

/** Mauern je Zug eines Regelsatzes; fehlt die Zahl, ist es eine. */
export function mauernJeZug(regeln: Pick<FillerRegeln, 'mauernJeZug'>): number {
  return typeof regeln.mauernJeZug === 'number' ? regeln.mauernJeZug : 1;
}

/** Der Regelsatz, wie er in der Partie steht: mit fester Farbzahl. */
export interface FillerRegelnFest extends FillerRegeln {
  readonly farben: number;
}

/**
 * Die beiden Spielarten.
 *
 * Ausgeschrieben und nicht `boolean`, damit eine dritte (etwa "nur der
 * eigene Rand, aber der Gegner ist sichtbar") dazukommen kann, ohne dass
 * irgendwo ein `!nebel` steht, das dann falsch waere.
 */
export type FillerVariante = 'nebel' | 'klar' | 'build' | 'extreme';

export const VARIANTEN: readonly FillerVariante[] = ['nebel', 'klar', 'build', 'extreme'];

/** Spielarten, in denen das ganze Brett offen liegt. */
export function liegtOffen(variante: FillerVariante): boolean {
  return variante !== 'nebel';
}

/** Spielarten, in denen es Barrieren gibt. */
export function mitBarrieren(variante: FillerVariante): boolean {
  return variante === 'build' || variante === 'extreme';
}

/**
 * Spielarten mit Sternfeldern.
 *
 * `extreme` (seit dem 06.09.2026) ist Build plus Sterne (drei, seit dem
 * 05.11.2026 acht auf dem grossen Brett, siehe AUFBAU_JE_SPIELART): Felder mit
 * normaler Farbe, aber einem weissen Stern darauf. Wer eines schluckt,
 * bekommt dafuer zwei Punkte statt einem und eine Mauer dazu. Gespielt wird
 * mit sieben Farben statt sechs — die Zahl steht in `FARBEN_JE_SPIELART`,
 * hier steht nur, ob es Sterne gibt.
 */
export function mitSternen(variante: FillerVariante): boolean {
  return variante === 'extreme';
}

export function istVariante(wert: unknown): wert is FillerVariante {
  return typeof wert === 'string' && (VARIANTEN as readonly string[]).includes(wert);
}

/**
 * Wie viele Farben der Bildschirm hoechstens zeichnen kann.
 *
 * Nicht Geschmack, sondern die Palette: FARBEN in
 * packages/client/src/minispiele/filler/farben.ts hat sieben Eintraege, und
 * eine achte Farbnummer zeichnete `farbeVon` still als Rot — zwei Farben
 * saehen gleich aus. Bis zum 23.09.2026 liess `pruefeRegeln` acht zu. Seit
 * dem 06.12.2026 neun, fuer Extreme zu viert (`FARBEN_ZU_VIERT`) — die
 * Palette bekommt dafuer Tuerkis und Pink. Der
 * Vertrag des Clients (src/vertrag/filler.test.ts) wird rot, sobald Palette
 * und diese Zahl auseinanderlaufen.
 */
export const FARBEN_HOECHSTENS = 9;

/**
 * Die Farbzahl je Spielart.
 *
 * Sechs wie im Vorbild; Extreme spielt mit einer siebten (Orange).
 * `satisfies` statt einer Typangabe am Namen: Kommt eine Spielart dazu, bricht
 * der Bau hier, statt dass sie stumm keine Zahl hat.
 */
export const FARBEN_JE_SPIELART = {
  nebel: 6,
  klar: 6,
  build: 6,
  extreme: 7,
} as const satisfies Record<FillerVariante, number>;

/**
 * Die Farbzahl zu viert je Spielart (Niklas, 06.12.2026): nur Extreme, neun.
 *
 * Mit sieben Farben blieben zu viert nach den vier Sperren nur drei zur
 * Wahl, und am Rand, der an drei Gegner grenzt, brachte davon oft nur eine
 * etwas — der Zug war keine Entscheidung mehr. Neun lassen fuenf. Mehr gibt
 * die Palette nicht her (FARBEN_HOECHSTENS).
 */
export const FARBEN_ZU_VIERT = {
  extreme: 9,
} as const satisfies Partial<Record<FillerVariante, number>>;

/**
 * Die Farbzahl eines Regelsatzes an einem Tisch mit `sitze` Sitzen — an
 * EINER Stelle, damit Pruefung, Aufbau und Bildschirmvorgabe dieselbe Zahl
 * sehen.
 *
 * Eine ausdrueckliche `farben` gewinnt: Jeder Tisch von vor dem 23.09.2026
 * traegt sie, und ein Tisch behaelt, womit er aufgemacht wurde. Zu viert
 * kommt danach `farbenZuViert` (seit dem 06.12.2026); ein Vierertisch von
 * vorher traegt die Tabelle nicht und bleibt bei sieben.
 */
export function farbzahl(
  regeln: Pick<FillerRegeln, 'farben' | 'farbenJeSpielart' | 'farbenZuViert' | 'variante'>,
  sitze = 2,
): number {
  if (typeof regeln.farben === 'number') return regeln.farben;
  const variante = istVariante(regeln.variante) ? regeln.variante : 'nebel';
  const zuViert = sitze === 4 ? regeln.farbenZuViert?.[variante] : undefined;
  if (typeof zuViert === 'number') return zuViert;
  return regeln.farbenJeSpielart?.[variante] ?? FARBEN_JE_SPIELART[variante];
}

/**
 * 8 x 7 = 56 Felder, die Farbzahl je Spielart.
 *
 * Genau das Brett aus dem Vorbild. Die SPALTENZAHL ist dabei die Groesse, die
 * am Handy zaehlt: Acht Spalten auf 360 px Breite sind 40 px je Feld, und
 * darunter trifft ein Daumen nicht mehr zuverlaessig. Mehr Zeilen waeren
 * moeglich, mehr Spalten nicht.
 */
export const DEFAULT_REGELN: FillerRegeln = {
  spalten: 8,
  zeilen: 7,
  /*
   * Keine `farben`: Der Bildschirm legt nur die Spielart obendrauf, und eine
   * Zahl hier gaelte fuer jede — Extreme haette dann sechs Farben.
   */
  farbenJeSpielart: FARBEN_JE_SPIELART,
  // Zu viert neun statt sieben (seit dem 06.12.2026, nur Extreme).
  farbenZuViert: FARBEN_ZU_VIERT,
  /*
   * Der Nebel ist die Vorgabe, nicht die Ausnahme. Er ist der Grund, warum es
   * dieses Modul ueberhaupt gibt; wer das Vorbild will, schaltet um.
   */
  variante: 'nebel',
  /*
   * Zehn je Spieler — seit dem 06.09.2026 auf Wunsch verdoppelt (vorher
   * fuenf). Gilt seit dem 06.12.2026 nur noch fuer Build-Tische von vorher:
   * Neue Build-Tische nehmen sechs aus AUFBAU_JE_SPIELART. Damit reicht der Vorrat bei acht Spalten, um eine Brettbreite
   * quer zuzumauern; die Einsperr-Regel in partie.ts verhindert aber
   * weiterhin, dass der Gegner dadurch komplett abgeschnitten wird.
   */
  barrieren: 10,
  /*
   * Extreme spielt auf 12 x 11 mit zwanzig Mauern (seit dem 05.11.2026). Die
   * drei Zahlen oben bleiben die der anderen Spielarten — und die jedes
   * Tisches, der ohne diese Tabelle aufgemacht wurde.
   */
  aufbauJeSpielart: AUFBAU_JE_SPIELART,
  /*
   * Der Ausgleich fuer den Nachziehenden (seit dem 07.11.2026). Die beiden
   * Einzelfelder stehen bewusst NICHT hier: Sie gaelten sonst fuer jede
   * Spielart, auch fuer den Nebel, fuer den es keine Messung gibt.
   */
  ausgleichJeSpielart: AUSGLEICH_JE_SPIELART,
  /*
   * Ende, sobald der Sieg feststeht (seit dem 06.12.2026). Hier oben und
   * nicht je Spielart, weil es fuer alle gilt; ein Tisch von vorher traegt
   * es nicht und spielt bis zum alten Ende.
   */
  ende: 'entschieden',
};

/**
 * Was die Plattform als Tischgroesse ANBIETET: zwei.
 *
 * `seatCounts` verspricht, dass die Vorgabe auf jeder genannten Zahl gilt
 * (game-api, GameMeta), und die Vorgabe ist der Nebel — zu viert gibt es den
 * nicht. Die Vier steht deshalb in `SITZE_NUR_MIT_REGELSATZ`, nicht hier. Am
 * 23.11.2026 stand sie einen Commit lang hier: Die Plattform-Invariante
 * ("vollstaendige Bot-Partien", spielt jede Zahl mit der Vorgabe durch) fiel
 * sofort, und die Suche haette ohne Sonderweg jede Filler-Suche an einen
 * Vierertisch gesetzt.
 */
export const SEAT_COUNTS: readonly number[] = [2];

/**
 * Tischgroessen, die nur mit passendem Regelsatz gehen: vier, nur in Extreme
 * (`SITZE_JE_SPIELART`). Der Tischbau nimmt sie an (`sitzeNurMitRegelsatz`),
 * ob der Regelsatz sie traegt, entscheidet `validateConfig`. So entstehen die
 * Vierertische des Bildschirms (Freunde- und Bot-Tisch); Suche und Lobby
 * sehen davon nichts.
 */
export const SITZE_NUR_MIT_REGELSATZ: readonly number[] = [4];

/**
 * Erlaubte Sitzzahlen je Spielart (Wunsch Niklas, 21.11.2026).
 *
 * Nur Extreme zu viert, jeder gegen jeden: Jeder Sitz sperrt eine Farbe, und
 * erst mit den sieben Farben von Extreme bleiben zu viert drei zur Wahl —
 * mit sechs waeren es zwei, und dann ist der Zug keine Entscheidung mehr.
 * Zu dritt NICHT: Drei Ecken von vieren sind nicht gleich, einer saesse
 * zwischen zwei Gegnern und einer neben der leeren Ecke. Freie Plaetze
 * eines Vierertisches fuellen Bots, nicht ein kleinerer Tisch.
 */
export const SITZE_JE_SPIELART = {
  nebel: [2],
  klar: [2],
  build: [2],
  extreme: [2, 4],
} as const satisfies Record<FillerVariante, readonly number[]>;

/** Die Sitzzahlen, die ein Regelsatz zulaesst; ohne Spielart gilt der Nebel. */
export function erlaubteSitze(regeln: Pick<FillerRegeln, 'variante'>): readonly number[] {
  const variante = istVariante(regeln.variante) ? regeln.variante : 'nebel';
  return SITZE_JE_SPIELART[variante];
}

/** Eine Partie ist ein Brett. Es gibt nichts zu rotieren. */
export function rotationSize(): number {
  return 1;
}

export function suggestedRounds(): readonly number[] {
  return [1];
}

/**
 * Erlaubte Bereiche der Aufbau-Zahlen. Brett und Mauern wie bei `spalten`,
 * `zeilen` und `barrieren`. Mehr als zwei Mauern je Zug hat niemand
 * durchgespielt, auch der Bot nicht; sechs Sternpaare passen auf ein
 * 12er-Brett noch mit Abstand drei.
 */
const GRENZEN = {
  spalten: [4, 12],
  zeilen: [4, 12],
  barrieren: [0, 20],
  mauernJeZug: [1, 2],
  sternPaare: [0, 6],
  mauerfreieZuege: [0, 12],
} as const satisfies Record<PflichtAufbau, readonly [number, number]>;

/** Die Zahlen, die jeder Aufbau-Eintrag tragen muss. */
type PflichtAufbau = Exclude<
  keyof SpielartAufbau,
  'mauernJeFeld' | 'faireEcken' | 'lockereMauerregel' | 'startSternSitz1'
>;

/**
 * Mauern je Feld: 0 heisst "keine Grenze", mehr als vier Kanten hat kein
 * Feld. Dazwischen ist jede Zahl ein spielbares Spiel, auch wenn nur die
 * Zwei gewollt ist.
 */
const MAUERN_JE_FELD_GRENZEN = [0, 4] as const;

/**
 * Mauerzuschlag fuer Sitz 1. Gemessen sind 0 bis 3 (Extreme 2 und 3 auch auf
 * den neuen Saaten 1000..1999); fuenf laesst Luft fuer einen Tisch, der mehr
 * probiert. Mehr hat niemand durchgespielt, und schon drei drehen Extreme
 * zum Nachzieher (46,7 zu 52,6), zwei Build (42 zu 52, alte 200 Saaten).
 */
const ZUSCHLAG_GRENZEN = [0, 5] as const;

/**
 * Punktzuschlag fuer Sitz 1, dieselben Grenzen wie beim Mauerzuschlag. Aus
 * den Punktdifferenzen von Klar (1000..1999) laesst sich jede Zahl ohne
 * neue Partien nachrechnen; schon drei kippen Klar zum Nachzieher (44,1 zu
 * 55,9), vier erst recht (32,1 zu 55,9). Fuenf laesst Luft fuer einen Tisch,
 * der mehr probiert — mehr als ein Zehntel der 56 Felder waere kein
 * Ausgleich mehr, sondern eine Vorgabe.
 */
const PUNKTE_ZUSCHLAG_GRENZEN = [0, 5] as const;

/** Prueft die beiden Ausgleichsfelder; `pfad` steht vor dem Feldnamen. */
function pruefeAusgleich(
  quelle: Record<string, unknown>,
  pfad: string,
  probleme: RegelProblem[],
): void {
  const zuschlag = quelle['barrierenZuschlagSitz1'];
  if (zuschlag !== undefined && zuschlag !== null && !ganzZwischen(zuschlag, ZUSCHLAG_GRENZEN)) {
    probleme.push({
      path: `${pfad}barrierenZuschlagSitz1`,
      messageKey: 'ruleset.fieldWrongType',
      severity: 'error',
    });
  }
  const punkte = quelle['punkteZuschlagSitz1'];
  if (punkte !== undefined && punkte !== null && !ganzZwischen(punkte, PUNKTE_ZUSCHLAG_GRENZEN)) {
    probleme.push({
      path: `${pfad}punkteZuschlagSitz1`,
      messageKey: 'ruleset.fieldWrongType',
      severity: 'error',
    });
  }
}

/** Prueft die wahlfreien Aufbau-Felder; `pfad` steht vor dem Feldnamen. */
function pruefeWahlfreie(
  quelle: Record<string, unknown>,
  pfad: string,
  probleme: RegelProblem[],
): void {
  const jeFeld = quelle['mauernJeFeld'];
  if (jeFeld !== undefined && jeFeld !== null && !ganzZwischen(jeFeld, MAUERN_JE_FELD_GRENZEN)) {
    probleme.push({
      path: `${pfad}mauernJeFeld`,
      messageKey: 'ruleset.fieldWrongType',
      severity: 'error',
    });
  }
  for (const feld of ['faireEcken', 'lockereMauerregel', 'startSternSitz1'] as const) {
    const wert = quelle[feld];
    if (wert !== undefined && wert !== null && typeof wert !== 'boolean') {
      probleme.push({
        path: `${pfad}${feld}`,
        messageKey: 'ruleset.fieldWrongType',
        severity: 'error',
      });
    }
  }
}

function ganzZwischen(wert: unknown, [von, bis]: readonly [number, number]): boolean {
  return typeof wert === 'number' && Number.isInteger(wert) && wert >= von && wert <= bis;
}

export interface RegelProblem {
  readonly path: string;
  readonly messageKey: string;
  readonly severity: 'error' | 'warning';
}

/**
 * Prueft den Regelsatz. Nimmt `unknown` entgegen, weil er als JSON von aussen
 * kommt — aus einem Formular oder aus der Datenbank (siehe validateConfig in
 * game-api).
 */
export function pruefeRegeln(config: unknown): RegelProblem[] {
  if (typeof config !== 'object' || config === null) {
    return [{ path: 'config', messageKey: 'ruleset.notAnObject', severity: 'error' }];
  }
  const gegeben = config as Record<string, unknown>;
  const probleme: RegelProblem[] = [];

  for (const feld of ['spalten', 'zeilen'] as const) {
    const wert = gegeben[feld];
    if (wert === undefined) {
      probleme.push({ path: feld, messageKey: 'ruleset.fieldMissing', severity: 'error' });
      continue;
    }
    if (typeof wert !== 'number' || !Number.isInteger(wert)) {
      probleme.push({ path: feld, messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    }
  }
  /*
   * `farben` darf fehlen (dann gilt die Spielart), `farbenJeSpielart` auch.
   * Steht eines da, muss es eine ganze Zahl sein — sonst rechnete `farbzahl`
   * mit Unsinn.
   */
  const farbenGegeben = gegeben['farben'];
  if (farbenGegeben !== undefined && farbenGegeben !== null) {
    if (typeof farbenGegeben !== 'number' || !Number.isInteger(farbenGegeben)) {
      probleme.push({ path: 'farben', messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    }
  }
  const jeSpielart = gegeben['farbenJeSpielart'];
  if (jeSpielart !== undefined && jeSpielart !== null) {
    if (typeof jeSpielart !== 'object') {
      probleme.push({
        path: 'farbenJeSpielart',
        messageKey: 'ruleset.fieldWrongType',
        severity: 'error',
      });
    } else {
      for (const v of VARIANTEN) {
        const wert = (jeSpielart as Record<string, unknown>)[v];
        if (wert === undefined) continue;
        const kaputt = typeof wert !== 'number' || !Number.isInteger(wert);
        if (kaputt || (wert as number) < 4 || (wert as number) > FARBEN_HOECHSTENS) {
          probleme.push({
            path: `farbenJeSpielart.${v}`,
            messageKey: kaputt ? 'ruleset.fieldWrongType' : 'ruleset.farbzahlAusserhalb',
            severity: 'error',
          });
        }
      }
    }
  }
  const zuViert = gegeben['farbenZuViert'];
  if (zuViert !== undefined && zuViert !== null) {
    if (typeof zuViert !== 'object' || Array.isArray(zuViert)) {
      probleme.push({ path: 'farbenZuViert', messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    } else {
      for (const v of VARIANTEN) {
        const wert = (zuViert as Record<string, unknown>)[v];
        if (wert === undefined) continue;
        const kaputt = typeof wert !== 'number' || !Number.isInteger(wert);
        if (kaputt || (wert as number) < 4 || (wert as number) > FARBEN_HOECHSTENS) {
          probleme.push({
            path: `farbenZuViert.${v}`,
            messageKey: kaputt ? 'ruleset.fieldWrongType' : 'ruleset.farbzahlAusserhalb',
            severity: 'error',
          });
        }
      }
    }
  }
  const ende = gegeben['ende'];
  if (ende !== undefined && ende !== null && ende !== 'entschieden') {
    probleme.push({ path: 'ende', messageKey: 'ruleset.fieldWrongType', severity: 'error' });
  }
  for (const feld of ['mauernJeZug', 'sternPaare', 'mauerfreieZuege'] as const) {
    const wert = gegeben[feld];
    if (wert !== undefined && wert !== null && !ganzZwischen(wert, GRENZEN[feld])) {
      probleme.push({ path: feld, messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    }
  }
  pruefeWahlfreie(gegeben, '', probleme);
  pruefeAusgleich(gegeben, '', probleme);
  const ausgleich = gegeben['ausgleichJeSpielart'];
  if (ausgleich !== undefined && ausgleich !== null) {
    if (typeof ausgleich !== 'object' || Array.isArray(ausgleich)) {
      probleme.push({
        path: 'ausgleichJeSpielart',
        messageKey: 'ruleset.fieldWrongType',
        severity: 'error',
      });
    } else {
      for (const v of VARIANTEN) {
        const eintrag = (ausgleich as Record<string, unknown>)[v];
        if (eintrag === undefined) continue;
        if (typeof eintrag !== 'object' || eintrag === null || Array.isArray(eintrag)) {
          probleme.push({
            path: `ausgleichJeSpielart.${v}`,
            messageKey: 'ruleset.fieldWrongType',
            severity: 'error',
          });
          continue;
        }
        pruefeAusgleich(eintrag as Record<string, unknown>, `ausgleichJeSpielart.${v}.`, probleme);
      }
    }
  }
  const aufbau = gegeben['aufbauJeSpielart'];
  if (aufbau !== undefined && aufbau !== null) {
    if (typeof aufbau !== 'object') {
      probleme.push({
        path: 'aufbauJeSpielart',
        messageKey: 'ruleset.fieldWrongType',
        severity: 'error',
      });
    } else {
      for (const v of VARIANTEN) {
        const eintrag = (aufbau as Record<string, unknown>)[v];
        if (eintrag === undefined) continue;
        for (const feld of Object.keys(GRENZEN) as (keyof typeof GRENZEN)[]) {
          const wert =
            typeof eintrag === 'object' && eintrag !== null
              ? (eintrag as Record<string, unknown>)[feld]
              : undefined;
          if (!ganzZwischen(wert, GRENZEN[feld])) {
            probleme.push({
              path: `aufbauJeSpielart.${v}.${feld}`,
              messageKey: 'ruleset.fieldWrongType',
              severity: 'error',
            });
          }
        }
        if (typeof eintrag === 'object' && eintrag !== null) {
          pruefeWahlfreie(eintrag as Record<string, unknown>, `aufbauJeSpielart.${v}.`, probleme);
        }
      }
    }
  }
  if (probleme.length > 0) return probleme;

  /*
   * Geprueft wird das Brett, auf dem wirklich gespielt wird — mit dem Aufbau
   * der Spielart, nicht die Zahlen, die er ueberstimmt.
   */
  const { spalten, zeilen } = aufbauFuer(gegeben as unknown as FillerRegeln);
  const farben = farbzahl(gegeben as unknown as FillerRegeln);

  if (spalten < 4 || spalten > 12) {
    probleme.push({ path: 'spalten', messageKey: 'ruleset.spaltenAusserhalb', severity: 'error' });
  }
  if (zeilen < 4 || zeilen > 12) {
    probleme.push({ path: 'zeilen', messageKey: 'ruleset.zeilenAusserhalb', severity: 'error' });
  }
  // Vier Farben sind die Untergrenze, nicht der Geschmack: siehe oben.
  if (farben < 4 || farben > FARBEN_HOECHSTENS) {
    probleme.push({ path: 'farben', messageKey: 'ruleset.farbzahlAusserhalb', severity: 'error' });
  }

  /*
   * Fehlt die Spielart, ist es ein Tisch von vor dem 31. August: Damals gab es
   * nur den Nebel. Ihn stillschweigend anzunehmen ist deshalb kein Raten,
   * sondern die einzige Lesart, die stimmt — und `erstellePartie` traegt ihn
   * dann auch ein, damit die Luecke nicht in den Snapshot wandert.
   */
  const variante = gegeben['variante'];
  if (variante !== undefined && variante !== null && !istVariante(variante)) {
    probleme.push({ path: 'variante', messageKey: 'ruleset.varianteUnbekannt', severity: 'error' });
  }

  /*
   * Wie `variante` darf auch die Barrierenzahl fehlen: Jeder Tisch von vor
   * dem 1. September kennt sie nicht, und ohne die Spielart `build` braucht
   * er sie auch nicht. `erstellePartie` traegt dann die Vorgabe ein.
   *
   * Die Obergrenze ist nicht Geschmack: Mit genug Barrieren laesst sich das
   * Brett in zwei Haelften teilen, und dann spielen beide allein vor sich hin.
   */
  const barrieren = gegeben['barrieren'];
  if (barrieren !== undefined && barrieren !== null) {
    const kaputt =
      typeof barrieren !== 'number' ||
      !Number.isInteger(barrieren) ||
      barrieren < 0 ||
      barrieren > 20;
    if (kaputt) {
      probleme.push({
        path: 'barrieren',
        messageKey: 'ruleset.barrierenzahlAusserhalb',
        severity: 'error',
      });
    }
  }

  return probleme;
}
