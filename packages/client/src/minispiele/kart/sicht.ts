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
  /**
   * Teilewahl je Sitz aus dem Baukasten, mit „bereit“ gemeldet (seit 09.12.2026). Fehlt ein Sitz, fährt er
   * Standardteile; fehlt das Feld (älterer Server), alle. Geprüft wird es auf dem Gerät mit `wahlPruefen`.
   */
  readonly teile?: Readonly<Record<number, { readonly kart: string; readonly reifen: string; readonly gleiter: string }>>;
  /** Ab der ersten Sicht mit `true` läuft auf jedem Gerät die Ampel. */
  readonly gestartet: boolean;
  readonly ziele: Readonly<Record<number, KartZiel>>;
  readonly ausstiege: readonly number[];
  /** Endstand: Sitze von Platz 1 abwärts. Im Cup die Gesamtwertung nach dem letzten Rennen. */
  readonly ausgang: { readonly folge: readonly number[] } | null;
  /** Nur im Cup (seit 07.12.2026): Name, Strecken, laufendes Rennen (ab 0), Punkte je Sitz, Einlauf je gewertetem Rennen. */
  readonly cup: KartCup | null;
  /** Im Cup zwischen zwei Rennen: Die Zwischenwertung steht. */
  readonly zwischen: boolean;
  /** Wer in der Zwischenwertung schon „weiter“ getippt hat. */
  readonly weiter: readonly number[];
}

export interface KartCup {
  readonly name: string;
  readonly strecken: readonly string[];
  readonly nr: number;
  readonly punkte: readonly number[];
  readonly rennen: readonly (readonly number[])[];
  /** Punkte je Sitz aus dem zuletzt gewerteten Rennen (für das „+15“ vor dem Hochzählen; vom Server, nicht nachgerechnet). */
  readonly zuletzt: readonly number[];
}

/** Kartfarben je Sitz — kräftig und weit auseinander, damit man sich auf der Mini-Karte findet. */
export const KART_FARBEN = ['#3d9a4a', '#d9342b', '#2f6fd0', '#8e44c9', '#e08a1e', '#16a3a3', '#d94a8c', '#5b5f66'] as const;
