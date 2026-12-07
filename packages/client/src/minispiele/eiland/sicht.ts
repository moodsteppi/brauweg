/**
 * Die Sicht des Eiland-Moduls, wie der Client sie liest.
 *
 * Sie stand bis zum 06.09.2026 in screens/Eiland.tsx. Hier steht sie, weil
 * der Vertrag unter src/vertrag/ sie gegen die echte Modulsicht haelt
 * (packages/game-eiland/src/sicht.ts) — und ein Import aus dem Bildschirm
 * zoege React samt aller Bauteile in einen Test, der nur Typen vergleichen
 * will.
 *
 * Zweitbeschreibung mit Absicht; warum, steht in src/vertrag/README.md.
 *
 * Seit dem 06.12.2026 (E1, nur noch die offene Karte) liest der Client
 * `variante` nicht mehr. Dass das Modul es weiter schickt (die Spielart-
 * Mechanik der Plattform verlangt `config.variante`), stoert den Vertrag
 * nicht: Er verlangt nur, dass jedes Client-Feld im Modul steht.
 */

/** Sicht des Moduls, siehe packages/game-eiland/src/sicht.ts. */
export interface EilandSicht {
  ich: number | null;
  spalten: number;
  zeilen: number;
  /**
   * 0 Gras, 1 Wasser, 2 Berg, 3 Fluss. Ohne Nebel (seit dem 06.12.2026) nie
   * null; der Typ laesst null zu, damit die Zeichnung fuer alte Daten
   * weiter greift.
   */
  gelaende: (number | null)[];
  /**
   * Flussband je Platz als Bitmaske: 1 oben, 2 rechts, 4 unten, 8 links,
   * 0 ohne Fluss. Ein Bit ueber den Rand oder auf einen See ist eine
   * Muendung. Siehe packages/game-eiland/src/sicht.ts.
   */
  flussRichtungen: number[];
  ornament: (number | null)[];
  /** Eingesammelte Ornamente, die als Bauwerk stehen geblieben sind. */
  bauwerk: (number | null)[];
  besitzer: (number | null)[];
  /** 0 frei, 1 eingenommen, 2 verstaerkt (fuer immer eigen). Seit 06.12.2026. */
  stufe: number[];
  /** Frei, aber halb/halb: das letzte Gebot ging unentschieden aus. */
  umkaempft: boolean[];
  /** Eingenommenes Flussfeld. Nie verstaerkbar, kein Eigenwiderstand. */
  bruecke: boolean[];
  /** Halbe Bruecke: der Sitz mit Baufortschritt auf diesem Fluss, sonst null. */
  bau: (number | null)[];
  punkte: Record<number, number>;
  gesammelt: Record<number, number>;
  kontingent: Record<number, number>;
  bereit: Record<number, boolean>;
  wahl: number[];
  /** Einnehmen: freie oder umkaempfte Felder am eigenen Rand. */
  waehlbar: number[];
  /** Erobern: gegnerische Stufe-1-Felder am eigenen Rand. */
  angreifbar: number[];
  /** Eigene Stufe-1-Felder: verteidigen, ab zwei Kacheln verstaerken (Bruecke nur halten). */
  verstaerkbar: number[];
  /** Kettenfelder und die vorderen Felder, an denen sie haengen (siehe zettel.ts). */
  kette: Record<number, number[]>;
  /** Kacheln ohne Gegenwehr je Platz (Einnehmen 1, Fluss 2, Erobern 2, Bruecke 1, Verstaerken 2), sonst 0. */
  preis: number[];
  runde: number;
  letzte: {
    runde: number;
    /**
     * Jedes Feld, auf das jemand gesetzt hat (aufsteigend): Kacheln je Sitz,
     * Ergebnis, Zustand vorher und nachher — fuer die Kampfanimation.
     */
    felder: {
      platz: number;
      gebote: Record<number, number>;
      ergebnis: EilandErgebnis;
      vorher: { besitzer: number | null; stufe: number; umkaempft: boolean };
      nachher: { besitzer: number | null; stufe: number; umkaempft: boolean };
      kettenbruch: number[];
    }[];
    /** Felder mit mehreren Bietern und einem Sieger; `einsatz` = Sitze, die gesetzt haben. */
    kaempfe: { platz: number; sieger: number; einsatz: number[] }[];
    reserve: Record<number, number>;
    genommen: Record<number, number[]>;
    verfallen: Record<number, number[]>;
    ornamente: Record<number, number>;
  } | null;
  fertig: boolean;
  sieger: number | null;
  leftSeats: number[];
  /** Was das automatische Ende verteilt hat (Welle ab 1), sonst null. */
  autoEnde: { platz: number; sitz: number; welle: number }[] | null;
  /** Freie Felder, die nach dem automatischen Ende niemandem gehoeren, sonst null. */
  autoEndeNeutral: number[] | null;
  zuschauer: boolean;
}

/** Wie ein Feld in der Rundenaufloesung ausging, siehe packages/game-eiland/src/partie.ts. */
export type EilandErgebnis =
  | 'gebaut'
  | 'eingenommen'
  | 'umkaempft'
  | 'erobert'
  | 'gehalten'
  | 'verstaerkt'
  | 'gebrochen'
  | 'nichts';
