/**
 * Die Sicht des BroLegends-Moduls, wie der Client sie kennt — Spiegel von
 * `BroLegendsView` in `packages/game-brolegends/src/adapter.ts`. Hier und
 * nicht im Bildschirm, damit ein späterer Vertragstest (`src/vertrag/`) sie
 * ohne React importieren kann (CLAUDE.md).
 */

export interface BroLegendsAusgang {
  /** Sitz des Siegers; `null` = ohne Sieger abgeschlossen. */
  readonly sieger: number | null;
  readonly kills: readonly number[];
  readonly grund: 'nexus' | 'kills' | 'aufgabe' | 'frist';
}

export interface BroLegendsSicht {
  readonly saat: number;
  readonly sitze: number;
  readonly botSitze: readonly number[];
  readonly killZiel: number;
  /** Menschliche Sitze, die „bereit" gemeldet haben. */
  readonly bereit: readonly number[];
  /** Der gewählte Champion je Sitz (Nummer in `kern/champions.ts`), −1 = keiner gemeldet (Bots, Säumige). */
  readonly champions: readonly number[];
  readonly gestartet: boolean;
  readonly ausstiege: readonly number[];
  readonly ausgang: BroLegendsAusgang | null;
}
