/**
 * Die Sicht des Filler-Moduls, wie der Client sie liest.
 *
 * Sie stand bis zum 06.09.2026 in screens/Filler.tsx. Hier steht sie, weil
 * der Vertrag unter src/vertrag/ sie gegen die echte Modulsicht haelt
 * (packages/game-filler/src/sicht.ts) — und ein Import aus dem Bildschirm
 * zoege React samt aller Bauteile in einen Test, der nur Typen vergleichen
 * will.
 *
 * Zweitbeschreibung mit Absicht; warum, steht in src/vertrag/README.md.
 */

/**
 * Die beiden Spielarten. Muss zu FillerVariante in
 * packages/game-filler/src/regeln.ts passen.
 */
export type Variante = 'nebel' | 'klar' | 'build' | 'extreme';

/** Sicht des Moduls, siehe packages/game-filler/src/sicht.ts. */
export interface FillerSicht {
  ich: number | null;
  /** Spielart dieses Tisches. Der Kopf des Bretts schreibt sie hin. */
  variante: Variante;
  spalten: number;
  zeilen: number;
  farbzahl: number;
  /** Farbnummer je Platz, oder null solange das Feld im Nebel liegt. */
  feld: (number | null)[];
  /** Grauton je Platz — nur Zeichnung, verraet nichts. */
  grau: number[];
  besitzer: (number | null)[];
  farbe: Record<number, number>;
  punkte: Record<number, number>;
  /**
   * So viele Punkte bekommt der Nachziehende in der Wertung dazu (Normal: 2,
   * sonst 0). `punkte` bleibt das Brett, `sieger` rechnet den Zuschlag schon
   * ein — ohne ihn liest sich „Verloren" bei 28 zu 28 wie ein Fehler. Ein
   * Server von vor dem 07.11.2026 kennt das Feld nicht.
   */
  punkteZuschlagSitz1?: number;
  /** Wer den Zuschlag bekommt; trotz des Namens oben nicht immer Sitz 1. */
  nachziehender?: number;
  dran: number;
  zug: number;
  fertig: boolean;
  sieger: number | null;
  leftSeats: number[];
  zuschauer: boolean;
  /** Gesetzte Barrieren als Plaetzepaare. Leer ausser in der Spielart `build`. */
  barrieren: [number, number][];
  /** Wie viele Barrieren jedem Sitz noch bleiben. */
  barrierenUebrig: Record<number, number>;
  /**
   * Wohin ich gerade eine Barriere setzen darf. Fehlt, wenn ich nicht am Zug
   * bin oder keine mehr habe.
   *
   * Kommt fertig vom Server, weil die Einsperr-Regel eine REGEL ist — der
   * Client baut sie nicht nach (CLAUDE.md).
   */
  barrierenMoeglich?: [number, number][];
  /** Plaetze der Sternfelder. Leer ausser in der Spielart `extreme`. */
  sterne: number[];
  /** Noch mauerfreie Zuege der Eroeffnung; 0, sobald gebaut werden darf. */
  mauerSperre: number;
  /**
   * Wie viele Mauern ein Zug hoechstens setzen darf: 1, in Extreme 2, ohne
   * Mauern 0. Aus dem Regelsatz des TISCHES — ein Extreme-Tisch von vor dem
   * 05.11.2026 bleibt bei einer, und dann zeigt der Knopf auch nur eine.
   */
  mauernJeZug: number;
  /** Wie viele Mauern der Sitz am Zug in diesem Zug schon gesetzt hat. */
  mauernDiesenZug: number;
  /**
   * Sitze, die im naechsten bzw. laufenden Zug keine Mauer setzen duerfen,
   * weil sie im Zug davor die volle Zahl gebaut haben (Doppelmauer). Die
   * Regel rechnet das Modul; der Bildschirm sagt nur, WARUM der Knopf ruht.
   */
  mauerPause: number[];
  /**
   * Wer aufgegeben hat, oder null. Der Abschluss sagt dann "aufgegeben"
   * statt nur einen Punktestand, der zum Sieger nicht passt.
   */
  aufgegeben: number | null;
  /**
   * Wer zu viert aufgegeben hat und ausgeschieden ist, in der Reihenfolge des
   * Ausstiegs (seit dem 26.11.2026). Die Partie laeuft ohne diese Sitze
   * weiter; der Kopf streicht ihr Bild durch. Ein Server von vorher kennt
   * das Feld nicht — gelesen wird es deshalb mit `?? []`.
   */
  ausgeschieden?: number[];
  /**
   * Die Farben, die gerade niemand waehlen darf — vom Modul gerechnet, weil
   * ein Ausgeschiedener seine Farbe freigibt und "jede Gebietsfarbe" damit
   * nicht mehr stimmt. Ein Server von vorher kennt das Feld nicht; dann gilt
   * wie bisher jede Gebietsfarbe.
   */
  gesperrt?: number[];
  /**
   * Die Felder, die das automatische Ende verteilt hat, in Abspielreihenfolge
   * — nur in einer Partie, die so endete, und erst, wenn sie zu Ende IST.
   * Der Bildschirm spielt sie als Welle ab (siehe `useAutoEndeAbspiel` in
   * screens/Filler.tsx); welche Felder dazugehoeren, rechnet allein das Modul.
   */
  autoEnde?: AutoEndeFeld[];
}

/** Ein Feld, das das automatische Ende einem Sitz zugeschlagen hat. */
export interface AutoEndeFeld {
  platz: number;
  sitz: number;
  /**
   * Farbe des Feldes vor der Verteilung. Optional, weil eine Partie, die am
   * 23.11.2026 vor dem Abspielen endete, sie noch nicht mitschrieb — dann
   * zeigt der Bildschirm gleich den Endstand.
   */
  vorher?: number;
  /** Was das Feld seinem Sitz gebracht hat (mit Sternbonus). Optional wie `vorher`. */
  punkte?: number;
}

/**
 * Aufgeben (Spielkern seit dem 06.11.2026). Geht jederzeit, auch wenn der
 * Gegner am Zug ist, und steht bewusst NICHT in `legalActions` — daraus
 * waehlt der Bot, und der gibt nie auf. Der Bildschirm bietet den Knopf
 * deshalb von sich aus an; eine Regel baut er damit nicht nach, erlaubt ist
 * die Aktion immer, solange die Partie laeuft.
 *
 * `typ` und nicht `type` wie bei BroChess: Filler-Aktionen heissen so
 * (`faerben`, `barriere`). Der Vertrag haelt das gegen das Modul.
 */
export interface FillerAufgabe {
  typ: 'aufgeben';
}

/**
 * Faerben oder mauern, wie der Bildschirm es schickt: mit dem Stand, den man
 * beim Tippen sah. Kommt der Zug verspaetet an, zaehlt er so nicht auf einem
 * Brett, das niemand gesehen hat. Ein aelterer Server uebergeht `stand`.
 */
export type FillerZug = (
  | { typ: 'faerben'; farbe: number }
  | { typ: 'barriere'; von: number; nach: number }
) & { stand?: { zug: number; mauern: number } };
