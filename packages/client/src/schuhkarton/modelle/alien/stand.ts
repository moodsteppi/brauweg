/**
 * Wie groß das Alien ist und wo an ihm was sitzt. Es steht auf dem Boden des Hauses und reicht fast bis an die Oberkante der Mauern:
 * Von unten sieht man zuerst die Füße, dann lange nichts, dann ein Gesicht.
 *
 * Alles im Raum des Körpers: Ursprung zwischen den Füßen am Boden, Blick nach −z, `x` zählt zu beiden Seiten gleich.
 * Die HAND hat eigene Maße (arm.ts) und wächst nicht mit: Eine größere verdeckte dem Alien, wonach es greift.
 */
export const STAND = {
  /** Vergrößerung des Kopfs; sechs Meter breit passt er durch die acht Meter breiten Türen. */
  groesse: 0.86,
  huefte: { x: 1.02, y: 4.2 },
  /** Vom Becken bis zum Halsansatz. */
  rumpf: 3.2,
  /** Halsansatz bis Kopfmitte. */
  hals: 1.95,
  /** Schulter: seitlich, und so hoch am Rumpf (Anteil). */
  schulter: { x: 1.75, hoch: 0.84 },
  /** Mitte jedes Fußes neben der Körpermitte. */
  fuss: 1.35,
  /** Die Hand, die nichts tut: hängt an der Seite. */
  ruhe: { x: 2.9, y: 1.7, z: 0.1 },
} as const;

/** Höhe des Scheitels, wenn es aufrecht steht. */
export const HOEHE = STAND.huefte.y + STAND.rumpf + STAND.hals + 2.4 * STAND.groesse;
