/**
 * Grundmaße aller Arten in Hausmetern: b entlang x, t entlang z, h nach oben.
 *
 * Die ersten sechzehn müssen Zahl für Zahl `MOEBEL` in
 * packages/schuhkarton-kern/src/werte.ts entsprechen, sonst rennt man gegen
 * Unsichtbares oder gestapelte Möbel schweben. Beim Bau dieser Datei lag der
 * Kern noch nicht auf staging, deshalb steht hier eine Abschrift.
 */
export const MASSE = {
  bett: [1.2, 2.0, 0.6],
  tisch: [1.4, 0.9, 0.75],
  stuhl: [0.5, 0.5, 0.9],
  schrank: [1.2, 0.6, 1.9],
  kommode: [1.0, 0.5, 0.8],
  hocker: [0.45, 0.45, 0.45],
  vorhang: [1.4, 0.12, 2.0],
  kiste: [1.0, 0.9, 0.8],
  decke: [1.5, 1.2, 0.08],
  sofa: [2.0, 0.9, 0.85],
  suppe: [0.4, 0.4, 0.3],
  fernseher: [1.1, 0.5, 0.9],
  ball: [0.5, 0.5, 0.5],
  teppich: [2.2, 1.6, 0.04],
  wecker: [0.4, 0.3, 0.45],
  /** Kopf- und Schulterscheibe ragen vorn und hinten über diese Tiefe hinaus; sie ist der Fuß. */
  pappfigur: [0.5, 0.2, 1.1],

  lieferkiste: [1.0, 0.9, 0.8],
  lampe: [0.55, 0.55, 1.5],
  loeffel: [0.2, 0.62, 0.3],
  feder: [0.24, 0.6, 0.36],
  seil: [0.56, 0.5, 0.2],
  kissen: [0.6, 0.55, 0.24],
  buch: [0.7, 0.52, 0.16],
  bodenloch: [1.1, 0.9, 0.08],
  /** Hängt über der Wand: Ursprung auf dem Hausboden in der Wandachse, +z zeigt nach innen. */
  turmseil: [0.36, 0.5, 3.12],
} as const satisfies Record<string, readonly [b: number, t: number, h: number]>;

export type MoebelArt = keyof typeof MASSE;
export const MOEBELARTEN = Object.keys(MASSE) as MoebelArt[];
