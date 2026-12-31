/**
 * Welche Spiele einen Lernpfad haben (Robin, 03.12.2026: „auf Dauer für jedes
 * Spiel ein Tutorial"). Die Lektionen stehen im Modul, die Liste der Pfade im
 * Server (`PFADE` in lernpfad.ts) — hier steht nur, was der Bildschirm je
 * Spiel anders schreibt. Ein neues Spiel mit Lernpfad: ein Eintrag hier und
 * einer im Server.
 */

import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';

export type LernSpiel =
  | 'doppelkopf' | 'tafelrunde' | 'skat' | 'bauernskat' | 'easypoker'
  // Seit dem 06.12.2026 (Robin: Tutorials über Nacht) — Quizpfade wie Bauernskat und Poker.
  | 'wizard' | 'cambio' | 'maumau' | 'schwimmen' | 'golf' | 'kegeln';

/** Womit der Pfad endet: eine Runde oder ganze Partie am Tisch, sonst ein Quiz. */
type LernUebungsart = 'runde' | 'partie' | 'quiz';

export interface LernSpielInfo {
  readonly uebung: LernUebungsart;
}

/**
 * Hier stehen bewusst KEINE Texte: Eine Modulkonstante wird einmal beim Laden
 * gebaut, ein Name darin bliebe nach einem Sprachwechsel in der alten Sprache
 * stehen. Name, Titel und Übungstext holen die Funktionen darunter beim Zeichnen.
 */
export const LERN_SPIELE: Readonly<Record<LernSpiel, LernSpielInfo>> = {
  doppelkopf: { uebung: 'runde' },
  bauernskat: { uebung: 'quiz' },
  easypoker: { uebung: 'quiz' },
  wizard: { uebung: 'quiz' },
  cambio: { uebung: 'quiz' },
  maumau: { uebung: 'quiz' },
  schwimmen: { uebung: 'quiz' },
  golf: { uebung: 'quiz' },
  kegeln: { uebung: 'quiz' },
  tafelrunde: { uebung: 'partie' },
  skat: { uebung: 'runde' },
};

/** „Doppelkopf" */
export function lernName(spiel: LernSpiel): string {
  return t(`lernen.spiel.${spiel}`);
}

/** „Doppelkopf lernen" */
export function lernTitel(spiel: LernSpiel): string {
  return tf('lernen.titel', { spiel: lernName(spiel) });
}

/** Der Satz vor der Übung am Ende des Pfads. */
export function lernUebungText(spiel: LernSpiel): string {
  return t(`lernen.spiel.${spiel}.uebung`);
}

/**
 * Texte rund um die Übung, je Art ein ganzer Satz statt „Die ${uebung} am
 * Tisch …": Der Artikel hängt am Wort, das ging schon im Deutschen schief
 * („Die Abschlussquiz").
 */
export function lernUebung(spiel: LernSpiel, was: 'spielen' | 'starten' | 'keinTisch'): string {
  return t(`lernen.uebung.${LERN_SPIELE[spiel].uebung}.${was}`);
}

/** Tafelrunde gehört seit dem 06.12.2026 wieder dazu (Robin: die Ausnahme war alt). */
export function hatLernpfad(spiel: string): spiel is LernSpiel {
  return Object.hasOwn(LERN_SPIELE, spiel);
}

/** Die Doppelkopf-Wege gibt es seit Oktober; die App im Store kennt nur sie. */
export function lernWeg(spiel: LernSpiel): string {
  return spiel === 'doppelkopf' ? '/lernpfad' : `/lernpfad/spiel/${spiel}`;
}
