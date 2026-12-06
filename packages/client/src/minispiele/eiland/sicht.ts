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
 * `variante`, `sichtweite` und `grau` nicht mehr. Dass das Modul sie bis zum
 * Umbau noch schickt, stoert den Vertrag nicht: Er verlangt nur, dass jedes
 * Client-Feld im Modul steht, nicht umgekehrt.
 */

/** Sicht des Moduls, siehe packages/game-eiland/src/sicht.ts. */
export interface EilandSicht {
  ich: number | null;
  spalten: number;
  zeilen: number;
  /** 0 Gras, 1 Wasser, 2 Berg (3 Fluss, siehe `gelaendeart.ts`). `null` nur noch von alten Tischen. */
  gelaende: (number | null)[];
  ornament: (number | null)[];
  /** Eingesammelte Ornamente, die als Bauwerk stehen geblieben sind. */
  bauwerk: (number | null)[];
  besitzer: (number | null)[];
  punkte: Record<number, number>;
  gesammelt: Record<number, number>;
  kontingent: Record<number, number>;
  bereit: Record<number, boolean>;
  wahl: number[];
  waehlbar: number[];
  runde: number;
  letzte: {
    runde: number;
    /** In Entscheidungsreihenfolge; `einsatz` = Sitze, die ein Feld darauf gesetzt haben. */
    kaempfe: { platz: number; sieger: number; einsatz: number[] }[];
    reserve: Record<number, number>;
    genommen: Record<number, number[]>;
    verfallen: Record<number, number[]>;
    ornamente: Record<number, number>;
  } | null;
  fertig: boolean;
  sieger: number | null;
  leftSeats: number[];
  zuschauer: boolean;
}

/**
 * Was die Ueberarbeitung vom 06.12.2026 der Sicht hinzufuegt (E2, E4, E5) —
 * Namen nach dem Vertrag in docs/EILAND-UEBERARBEITUNG-2026-12-06.md.
 *
 * Absichtlich NICHT in `EilandSicht`: Der Vertrag (`vertrag/eiland.test.ts`)
 * laesst kein Feld zu, das das Modul noch nicht liefert, und die
 * Modul-Pakete bauen parallel. Der Bildschirm liest die Felder deshalb
 * duldsam ueber `neueFelder` — fehlt eines, bleibt es beim alten Bild.
 * Sobald das Modul sie liefert, wandern sie nach oben in `EilandSicht` und
 * in die Feldliste des Vertrags.
 */
export interface EilandSichtNeu {
  /** E5: je Platz die Richtungen, in die das Flussband weiterlaeuft (oben 1, rechts 2, unten 4, links 8). */
  flussRichtungen?: readonly number[];
  /** E5: auf diesem Flussfeld steht eine Bruecke. */
  bruecke?: readonly boolean[];
  /** E4: 0 frei, 1 eingenommen, 2 verstaerkt. */
  stufe?: readonly number[];
  /** E4: halb/halb in beiden Farben. */
  umkaempft?: readonly boolean[];
  /** E2: automatisch verteilte Restfelder, in der Reihenfolge der Welle. */
  autoEnde?: readonly number[];
  /** E2: freie Felder, die nach dem automatischen Ende niemandem gehoeren. */
  autoEndeNeutral?: readonly number[];
}

export function neueFelder(sicht: EilandSicht): EilandSichtNeu {
  return sicht as unknown as EilandSichtNeu;
}
