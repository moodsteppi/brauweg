/**
 * Die Sicht des Poker-Moduls, wie der Client sie liest.
 *
 * Sie stand bis zum 06.09.2026 in screens/EasyPoker.tsx. Hier steht sie, weil
 * der Vertrag unter src/vertrag/ sie gegen die echte Modulsicht haelt
 * (packages/game-easypoker/src/sicht.ts) — und ein Import aus dem Bildschirm
 * zoege React samt aller Bauteile in einen Test, der nur Typen vergleichen
 * will.
 *
 * Zweitbeschreibung mit Absicht; warum, steht in src/vertrag/README.md.
 */

export interface Karte {
  farbe: string;
  wert: string;
  id: number;
}

export interface Bewertung {
  kategorie: number;
  werte: number[];
  karten: Karte[];
}

export type Aktionsart = 'passen' | 'schieben' | 'mitgehen' | 'setzen' | 'tauschen' | 'ziehen' | 'stehen' | 'nochEine' | 'weiter';

export interface LetzteAktion {
  sitz: number;
  art: Aktionsart;
  betrag: number | null;
  /** Nur bei `tauschen`: wie viele Karten. */
  anzahl?: number;
}

export interface HandErgebnis {
  gewinner: number[];
  durchAufgabe: boolean;
  topf: number;
  gezeigt: Record<number, Karte[]>;
  bewertung: Record<number, Bewertung>;
  gewinn: Record<number, number>;
  /** Blackjack-Poker beim Zeigen: Werte, offene gezogene Karten, Sieger je Hälfte. */
  blackjack?: {
    werte: Record<number, BlackjackWert>;
    gezogen: Record<number, Karte[]>;
    pokerSieger: number[];
    blackjackSieger: number[];
  };
  /** Ghost Hold'em: das Duell des Gewinners gegen den Geist. */
  geist?: {
    karten: Karte[];
    bewertung: Bewertung;
    gegen: number[];
    ausgang: 'spieler' | 'geist' | 'gleich';
    uebertragVorher: number;
    uebertragNeu: number;
  };
}

export interface BlackjackWert {
  wert: number;
  bust: boolean;
  natuerlich: boolean;
}

export interface EasyPokerSicht {
  /** Hold'em oder Five Card Draw (seit dem 04.12.2026). */
  modus: 'holdem' | 'fuenf' | 'blackjack' | 'ghost' | 'shuffle';
  /** Five Card Draw: getauschte Karten je Sitz in dieser Hand; fehlt = noch nicht getauscht. */
  getauscht: Record<number, number>;
  tauschMax: number;
  /** Blackjack-Poker (seit dem 05.12.2026): eigene gezogene Karten, eigener Wert, Zähler der anderen. */
  meineGezogen: Karte[];
  meinBlackjack: BlackjackWert | null;
  gezogenAnzahl: Record<number, number>;
  fertigGezogen: number[];
  ueberkauft: number[];
  /** Ghost Hold'em (seit dem 05.12.2026): Rückseiten des Geists, liegender Pot, Nachfrage am Ende. */
  geistVerdeckt: number;
  uebertrag: number;
  nachfrage: Record<number, boolean>;
  verfallen: number;
  /** Shuffle-Poker (seit dem 05.12.2026): wer „Weiter“ getippt hat; ob in dieser Hand gemischt wurde. */
  weiter: number[];
  gemischt: boolean;
  handNr: number;
  handMax: number;
  strasse: 'preflop' | 'flop' | 'turn' | 'river' | 'tausch' | 'nachTausch' | 'ziehen' | 'nachfrage' | 'mischen';
  brett: Karte[];
  meineKarten: Karte[];
  gegnerKarten: Karte[] | null;
  gegnerVerdeckt: number;
  fremdeKarten: Record<number, Karte[] | null>;
  fremdeVerdeckt: Record<number, number>;
  sitze: number[];
  imSpiel: number[];
  kleinerSitz: number;
  grosserSitz: number;
  meineStaerke: Bewertung | null;
  jetons: Record<number, number>;
  einsatz: Record<number, number>;
  topf: number;
  geber: number;
  dran: number | null;
  zuZahlen: number;
  setzKosten: number | null;
  letzteAktion: LetzteAktion | null;
  ergebnis: HandErgebnis | null;
  pauseMs: number | null;
  kleinerBlind: number;
  grosserBlind: number;
  startJetons: number;
  namen: Record<number, string>;
  fertig: boolean;
  sieger: number | null;
  leftSeats: number[];
  zuschauer: boolean;
}
