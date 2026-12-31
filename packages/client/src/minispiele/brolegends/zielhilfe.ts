/**
 * BroLegends: die Zielhilfe — was der Daumen gerade zielt. Der Bildschirm
 * schreibt sie, die Bühne zeichnet sie (Reichweitenring, Richtung, Feld,
 * antippbare Gegner). Ein Ref und kein React-Zustand: Sie ändert sich mit
 * jedem Bild des Ziehens.
 */

import type { Zielart } from './kern/faehigkeiten';

export interface Zielhilfe {
  aktiv: boolean;
  platz: number;
  zielart: Zielart;
  reichweite: number;
  radius: number;
  /** Fähigkeitskennung — die Bühne zeichnet Mauer und Lawine anders als den Rest. */
  id: string;
  /** Zielpunkt in Weltachsen. */
  x: number;
  z: number;
  /** Gewählte Einheit bei `einheit`, −1 = keine. */
  ziel: number;
  /** Hat der Daumen schon gezielt (ziehen), oder steht nur der Ring? */
  gezielt: boolean;
}

export const leereZielhilfe = (): Zielhilfe => ({ aktiv: false, platz: 0, zielart: 'sofort', reichweite: 0, radius: 0, id: '', x: 0, z: 0, ziel: -1, gezielt: false });

export const TEAMFARBE = ['#3d8bff', '#ff5a4a'] as const;

/**
 * Maus am Rechner (Tom, 09.12.2026): Rechtsklick schickt den Pinguin an einen Ort, ein Klick auf einen Gegner
 * hängt ihn an dessen Fersen. Der Bildschirm schreibt den Befehl und setzt ihn in Laufrichtung um; die Bühne
 * zeichnet die Marke am Boden und schreibt, wo der Mauszeiger gerade auf die Welt trifft.
 */
export interface Mausbefehl {
  art: 'kein' | 'ort' | 'ziel';
  x: number;
  z: number;
  /** Einheit, der der Pinguin folgt (bei `ziel`). */
  id: number;
  /** Zählt mit jedem neuen Befehl hoch: Die Marke am Boden blitzt dann neu auf. */
  nr: number;
  /** Steht in Reichweite und greift an — bleibt stehen, bis das Ziel wirklich wegläuft. */
  steht: boolean;
  /** Seit wann es nicht mehr vorangeht (Sekunden) und von wo aus gemessen wird. */
  fest: number;
  lx: number;
  lz: number;
  /** Mauszeiger auf dem Boden, in Weltachsen; `da` erst, wenn die Maus sich über dem Feld bewegt hat. */
  mx: number;
  mz: number;
  da: boolean;
}

export const leererMausbefehl = (): Mausbefehl => ({ art: 'kein', x: 0, z: 0, id: -1, nr: 0, steht: false, fest: 0, lx: 0, lz: 0, mx: 0, mz: 0, da: false });
