/**
 * Die Sicht des Kartrennen-Moduls, wie der Client sie kennt — Spiegel von
 * `KartView` in `packages/game-kart/src/adapter.ts`. Hier und nicht im
 * Bildschirm, damit ein späterer Vertragstest (`src/vertrag/`) sie ohne
 * React importieren kann (CLAUDE.md).
 */

export interface KartZiel {
  /** Gesamtzeit in Sekunden ab dem Startschuss. */
  readonly zeit: number;
  readonly runden: readonly number[];
}

export interface KartSicht {
  readonly saat: number;
  readonly sitze: number;
  readonly botSitze: readonly number[];
  readonly botStufe: string;
  readonly strecke: string;
  readonly runden: number;
  /** Menschliche Sitze, die „bereit" gemeldet haben. */
  readonly bereit: readonly number[];
  /** Ab der ersten Sicht mit `true` läuft auf jedem Gerät die Ampel. */
  readonly gestartet: boolean;
  readonly ziele: Readonly<Record<number, KartZiel>>;
  readonly ausstiege: readonly number[];
  /** Endstand: Sitze von Platz 1 abwärts. */
  readonly ausgang: { readonly folge: readonly number[] } | null;
}

/** Kartfarben je Sitz — kräftig und weit auseinander, damit man sich auf der Mini-Karte findet. */
export const KART_FARBEN = ['#3d9a4a', '#d9342b', '#2f6fd0', '#8e44c9', '#e08a1e', '#16a3a3', '#d94a8c', '#5b5f66'] as const;
