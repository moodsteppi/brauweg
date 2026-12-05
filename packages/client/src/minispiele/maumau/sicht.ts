/**
 * Die Sicht des Mau-Mau-Moduls, wie der Client sie liest.
 *
 * Steht hier und nicht im Bildschirm, weil der Vertrag unter src/vertrag/
 * sie gegen die echte Modulsicht hält (packages/game-maumau/src/sicht.ts).
 * Zweitbeschreibung mit Absicht; warum, steht in src/vertrag/README.md.
 */

export type Farbe = 'C' | 'S' | 'H' | 'D';

export interface Karte {
  suit: Farbe;
  rank: '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A';
  id: number;
}

export type LetzterZug =
  | { sitz: number; art: 'karte'; karte: number; wunsch: Farbe | null }
  | { sitz: number; art: 'ziehen'; anzahl: number }
  | { sitz: number; art: 'passen' };

export interface RundenErgebnis {
  runde: number;
  gewinner: number | null;
  strafe: number[];
  reste: number[][];
}

export interface ErgebnisSicht {
  runde: number;
  gewinner: number | null;
  strafe: number[];
  reste: Karte[][];
}

export interface MauMauSicht {
  ich: number | null;
  sitze: number;
  hand: Karte[];
  anzahl: number[];
  oben: Karte | null;
  wunsch: Farbe | null;
  ziehen: number;
  stapel: number;
  geber: number;
  amZug: number | null;
  legal: number[];
  kannZiehen: boolean;
  kannPassen: boolean;
  gezogen: Karte | null;
  letzterZug: LetzterZug | null;
  runde: number;
  runden: number;
  punkte: number[];
  verlauf: RundenErgebnis[];
  ergebnis: ErgebnisSicht | null;
  pause: boolean;
  weiterOffen: number[];
  siebenStapeln: boolean;
  botSitze: number[];
  verlassen: number[];
  fertig: boolean;
  zuschauer: boolean;
}

export type MauMauZug =
  | { type: 'karte'; karte: number; wunsch?: Farbe }
  | { type: 'ziehen' }
  | { type: 'passen' }
  | { type: 'weiter' };
