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
