/**
 * Wo das Alien sitzt und wie groß es dort ist.
 *
 * Kopf, Hals und Rumpf sind so groß, dass sie zu einer Arena von 24 × 12 × 7,5 m passen. Die HAND wächst NICHT mit:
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
  groesse: 1.5,
  mitte: 12,
  folgen: 0.62,
  rutschen: 9,
  tempo: 2.6,
  // So hoch, dass man von E0 aus bis etwa z = 5 beide Augen über der Vorderwand sieht.
  kopf: { y: 15.6, z: 21.8 },
  beginn: { y: -9, z: 33 },
  rumpf: 29.4,
  hals: { unten: { y: 3.9, z: 27.8 }, mitte: { y: 8.6, z: 27.4 }, laenge: 14 },
  schulter: { x: 6.7, y: 4.4, z: 27.4 },
  ruhe: { x: 9.4, y: 0.4, z: 15.6 },
  jubel: { x: 9.6, y: 18.4, z: 20 },
  blick: { x: 12, y: 0.8, z: 6 },
  kante: { innen: 12, aussen: 12.35, hoehe: 7.5 },
  feld: { x0: 0, x1: 24, z0: 0, z1: 12 },
};
