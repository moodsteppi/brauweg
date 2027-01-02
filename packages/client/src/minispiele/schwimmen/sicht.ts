/**
 * Die Sicht des Schwimmen-Moduls am Tisch (game-schwimmen, seit dem
 * 05.12.2026), wie der Client sie liest. Der Vertrag (vertrag/schwimmen.test.ts)
 * hält sie gegen die echte Modulsicht. Das Spiel auf einem Gerät (spiel.ts)
 * hat seine eigenen Typen.
 */

export type Farbe = 'C' | 'S' | 'H' | 'D';

export interface Karte {
  suit: Farbe;
  rank: '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
  id: number;
}

export type Phase = 'geberwahl' | 'zug' | 'wertung' | 'ende';

export type LetzterZug = { sitz: number; art: 'tausch' | 'alle' | 'passen' | 'klopfen' | 'geberwahl' | 'frisch' };

export interface WertungSicht {
  runde: number;
  verluste: number[];
  haende: Karte[][];
  punkte: number[];
  grund: 'einunddreissig' | 'asse' | 'aufgedeckt';
  stechen: boolean;
}

export interface SchwimmenRegeln {
  asse: 'feuer' | 'verlust' | 'drilling';
  geberwahl: boolean;
}

export interface SchwimmenSicht {
  ich: number | null;
  sitze: number;
  phase: Phase;
  runde: number;
  geber: number;
  amZug: number | null;
  hand: Karte[];
  handPunkte: number;
  mitte: Karte[];
  mitteVerdeckt: number;
  leben: number[];
  klopfer: number | null;
  letzterZug: LetzterZug | null;
  zuege: number;
  dran: boolean;
  kannKlopfen: boolean;
  wertung: WertungSicht | null;
  weiterOffen: number[];
  regeln: SchwimmenRegeln;
  botSitze: number[];
  verlassen: number[];
  fertig: boolean;
  zuschauer: boolean;
}

export type SchwimmenZug =
  | { type: 'tausch'; eigen: number; mitte: number }
  | { type: 'alle' }
  | { type: 'passen' }
  | { type: 'klopfen' }
  | { type: 'geberwahl'; zweite: boolean }
  | { type: 'weiter'; runde?: number };
