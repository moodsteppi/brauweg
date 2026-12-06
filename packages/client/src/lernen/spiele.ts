/**
 * Welche Spiele einen Lernpfad haben (Robin, 03.12.2026: „auf Dauer für jedes
 * Spiel ein Tutorial"). Die Lektionen stehen im Modul, die Liste der Pfade im
 * Server (`PFADE` in lernpfad.ts) — hier steht nur, was der Bildschirm je
 * Spiel anders schreibt. Ein neues Spiel mit Lernpfad: ein Eintrag hier und
 * einer im Server.
 */

export type LernSpiel = 'doppelkopf' | 'tafelrunde' | 'skat' | 'bauernskat' | 'easypoker';

export interface LernSpielInfo {
  /** „Doppelkopf lernen" */
  readonly titel: string;
  readonly quizAbschluss?: true;
  /** Wie die Uebung am Tisch heisst — Doppelkopf spielt eine Runde, Tafelrunde eine ganze Partie. */
  readonly uebung: string;
  readonly uebungText: string;
}

export const LERN_SPIELE: Readonly<Record<LernSpiel, LernSpielInfo>> = {
  doppelkopf: {
    titel: 'Doppelkopf lernen',
    uebung: 'Übungsrunde',
    uebungText: 'Eine Runde, drei Bots, und unten stehen Tipps. Wenn die Runde abgerechnet ist, zählt sie für deine Serie.',
  },
  bauernskat: { titel: 'Bauernskat lernen', quizAbschluss: true, uebung: 'Abschlussquiz', uebungText: 'Spiele den letzten Stich noch einmal.' },
  easypoker: { titel: 'Poker lernen', quizAbschluss: true, uebung: 'Abschlussquiz', uebungText: 'Erkenne die stärkste Pokerhand.' },
  tafelrunde: {
    titel: 'Tafelrunde lernen',
    uebung: 'Übungspartie',
    uebungText: 'Eine Partie gegen drei leichte Bots, mit mehr Zeit zum Rüsten. Wenn sie vorbei ist, zählt sie für deine Serie.',
  },
  skat: {
    titel: 'Skat lernen',
    uebung: 'Übungsrunde',
    uebungText: 'Ein Spiel gegen zwei leichte Bots, ohne Kontra. Wenn es abgerechnet ist, zählt es für deine Serie.',
  },
};

/** Tafelrunde gehört seit dem 06.12.2026 wieder dazu (Robin: die Ausnahme war alt). */
export function hatLernpfad(spiel: string): spiel is LernSpiel {
  return Object.hasOwn(LERN_SPIELE, spiel);
}

/** Die Doppelkopf-Wege gibt es seit Oktober; die App im Store kennt nur sie. */
export function lernWeg(spiel: LernSpiel): string {
  return spiel === 'doppelkopf' ? '/lernpfad' : `/lernpfad/spiel/${spiel}`;
}
