/**
 * Wo das Alien sitzt und wie groß es dort ist.
 *
 * Kopf, Hals und Rumpf sind so groß, dass sie zu einem Haus von 48 × 30 m mit 3,2 m hohen Wänden passen. Die HAND wächst NICHT mit:
 * Eine größere verdeckte dem Alien, wonach es greift, und dem Menschen, wo genau sie zupackt.
 */

/** Vorderwand, über die der Greifarm hinweg muss. */
export interface Kante {
  /** Innen- und Außenseite. */
  innen: number;
  aussen: number;
  hoehe: number;
}

/** Innenraum, in den die Hand greift: Dicht an einer Wand kippt sie von ihr weg. */
export interface Feld {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

interface Ort {
  y: number;
  z: number;
}

export interface Sitz {
  /** Vergrößerung von Kopf, Hals und Rumpf. */
  groesse: number;
  /** Mitte des Spielfelds; von dort rutscht es höchstens `rutschen` zur Seite, um den Anteil `folgen`. */
  mitte: number;
  folgen: number;
  rutschen: number;
  tempo: number;
  /** Kopfmitte wach und vor dem ersten Bild. */
  kopf: Ort;
  beginn: Ort;
  rumpf: number;
  hals: { unten: Ort; mitte: Ort; laenge: number };
  /** `x` zählt ab der Körpermitte, zu beiden Seiten gleich. */
  schulter: Ort & { x: number };
  /** Hand auf dem Tisch, und die Faust beim Jubeln. */
  ruhe: Ort & { x: number };
  jubel: Ort & { x: number };
  /** Erster Blick, solange niemand etwas anderes sagt. */
  blick: { x: number; y: number; z: number };
  /** Eine Vorderwand, die höher ist als die Schulter. */
  kante: Kante;
  feld: Feld;
}

/** Die Maße von `kante` und `feld` sind die aus jagd/arena.ts im Kern. */
export const SITZ_ARENA: Sitz = {
  groesse: 1.7,
  mitte: 24,
  folgen: 0.62,
  rutschen: 16,
  tempo: 2.6,
  // So hoch, dass man auch ganz hinten in der Küche beide Augen über den Möbeln sieht.
  kopf: { y: 16.4, z: 40.6 },
  beginn: { y: -9, z: 53 },
  rumpf: 49.4,
  hals: { unten: { y: 3.2, z: 47.4 }, mitte: { y: 8.6, z: 47 }, laenge: 15.4 },
  schulter: { x: 7.4, y: 4, z: 46.6 },
  ruhe: { x: 9.4, y: -1.1, z: 35.4 },
  jubel: { x: 10.4, y: 19.6, z: 38.6 },
  blick: { x: 24, y: 0.8, z: 15 },
  kante: { innen: 30, aussen: 30.4, hoehe: 3.2 },
  feld: { x0: 0, x1: 48, z0: 0, z1: 30 },
};
