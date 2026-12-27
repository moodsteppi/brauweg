/**
 * Die Sicht von Tabro, wie der Bildschirm sie liest. Zweite Beschreibung neben
 * `packages/game-tabro/src/sicht.ts`; `vertrag/tabro.test.ts` hält beide
 * zusammen.
 */

export type Team = 0 | 1;
export type KartenArt = 'erraten' | 'weiter' | 'verboten';

export interface GespielteKarte {
  begriff: string;
  art: KartenArt | 'offen';
  wert: number;
}

export interface ZugErgebnis {
  runde: number;
  team: Team;
  erklaerer: number;
  punkte: number;
  karten: GespielteKarte[];
}

export interface TabroSicht {
  ich: number | null;
  sitze: number;
  phase: 'aufstellung' | 'bereit' | 'erklaeren' | 'ende';
  runde: number;
  runden: number;
  zug: number;
  teams: Team[];
  punkte: [number, number];
  amTeam: Team;
  erklaerer: number | null;
  rolle: 'erklaerer' | 'waechter' | 'rater' | 'zuschauer';
  leiter: number;
  karteNr: number;
  /** Nur beim Erklärer und beim Team, das zuhört — sonst null, der Server schickt sie nicht. */
  karte: { begriff: string; verboten: string[] } | null;
  weiterFrei: number;
  zugPunkte: number;
  letzte: { art: KartenArt; wert: number } | null;
  letzterZug: ZugErgebnis | null;
  zuWenige: [boolean, boolean];
  botSitze: number[];
  ausgestiegen: number[];
  sieger: Team | null;
  fertig: boolean;
}

export type TabroZug =
  | { art: 'mischen' }
  | { art: 'wechsel'; sitz: number }
  | { art: 'los' }
  | { art: 'auslassen' }
  | { art: KartenArt; karte: number };
