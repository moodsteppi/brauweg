/**
 * Die Sicht des Bauernskat-Moduls, wie der Client sie liest.
 *
 * Steht hier und nicht im Bildschirm, weil der Vertrag unter src/vertrag/
 * sie gegen die echte Modulsicht hält (packages/game-bauernskat/src/sicht.ts)
 * — ein Import aus einer .tsx zöge React in einen Test, der nur Typen
 * vergleichen will.
 *
 * Zweitbeschreibung mit Absicht; warum, steht in src/vertrag/README.md.
 */

export type Farbe = 'C' | 'S' | 'H' | 'D';
export type Spielart = Farbe | 'grand';

export interface Karte {
  suit: Farbe;
  rank: '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A';
  id: number;
}

export interface StapelSicht {
  oben: Karte | null;
  unten: Karte | null;
  verdeckt: boolean;
  ungeteilt: boolean;
}

export interface GelegtSicht {
  sitz: number;
  karte: Karte;
}

export interface RundenErgebnis {
  runde: number;
  spielart: Spielart;
  ansager: number;
  augen: number[];
  stiche: number[];
  gewinner: number;
  schneider: boolean;
  schwarz: boolean;
  grundwert: number;
  wert: number;
}

export interface BauernskatSicht {
  ich: number | null;
  phase: 'ansage' | 'spiel' | 'ende' | null;
  spielart: Spielart | null;
  geber: number;
  vorhand: number;
  amZug: number | null;
  stapel: StapelSicht[][];
  stich: GelegtSicht[];
  letzterStich: { karten: GelegtSicht[]; gewinner: number } | null;
  gespielt: number[];
  augen: number[];
  stiche: number[];
  legal: number[];
  ansagen: Spielart[];
  runde: number;
  runden: number;
  punkte: number[];
  verlauf: RundenErgebnis[];
  ergebnis: RundenErgebnis | null;
  pause: boolean;
  weiterOffen: number[];
  schneiderSchwarz: boolean;
  botSitze: number[];
  verlassen: number[];
  fertig: boolean;
  zuschauer: boolean;
}

/** Ein Eintrag aus `legalActions` — der Bildschirm schickt ihn unverändert zurück. */
export type BauernskatZug =
  | { type: 'ansage'; spiel: Spielart }
  | { type: 'karte'; karte: number }
  | { type: 'weiter' };

