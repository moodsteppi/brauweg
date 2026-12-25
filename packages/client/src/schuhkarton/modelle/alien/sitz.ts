/**
 * Wo das Alien sitzt und wie groß es dort ist.
 *
 * Kopf, Hals und Rumpf sind so groß, dass sie zu einem Haus von 30 × 18 m mit 3,2 m hohen Wänden passen. Die HAND wächst NICHT mit:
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
  mitte: 15,
  folgen: 0.62,
  rutschen: 11,
  tempo: 2.6,
  // So hoch, dass man auch in der Küche ganz hinten beide Augen über den Wänden sieht.
  kopf: { y: 16.4, z: 28.6 },
  beginn: { y: -9, z: 41 },
  rumpf: 37.4,
  hals: { unten: { y: 3.2, z: 35.4 }, mitte: { y: 8.6, z: 35 }, laenge: 15.4 },
  schulter: { x: 7.4, y: 4, z: 34.6 },
  ruhe: { x: 9.4, y: -1.1, z: 23.4 },
  jubel: { x: 10.4, y: 19.6, z: 26.6 },
  blick: { x: 15, y: 0.8, z: 9 },
  kante: { innen: 18, aussen: 18.4, hoehe: 3.2 },
  feld: { x0: 0, x1: 30, z0: 0, z1: 18 },
};
