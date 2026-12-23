/**
 * Wo das Alien sitzt und wie groß es dort ist.
 *
 * Zwei Plätze: hinter dem Puppenhaus (altes Spiel) und hinter der Arena der
 * Fangjagd, die mit 24 × 12 × 7,5 m gut dreimal so groß ist. Kopf, Hals und Rumpf
 * wachsen dort mit, die HAND NICHT: Sie greift weiter dieselben Menschen, und
 * eine größere Hand verdeckte dem Alien, wonach es greift, und dem Menschen, wo
 * genau sie zupackt.
 *
 * Die Zahlen von HAUS sind die alten; das alte Spiel sieht Bild für Bild aus
 * wie vorher.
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
  /** Kopfmitte wach, schlafend und vor dem ersten Bild. */
  kopf: Ort;
  liegen: Ort;
  beginn: Ort;
  rumpf: number;
  hals: { unten: Ort; mitte: Ort; laenge: number };
  /** `x` zählt ab der Körpermitte, zu beiden Seiten gleich. */
  schulter: Ort & { x: number };
  /** Hand auf dem Tisch, im Schlaf, auf der Hauswand und beim Winken. */
  ruhe: Ort & { x: number };
  schlafhand: { x: number; z: number };
  wand: Ort;
  winken: Ort & { x: number };
  /** Erster Blick, solange niemand etwas anderes sagt. */
  blick: { x: number; y: number; z: number };
  /** Nur die Arena: eine Vorderwand, die höher ist als die Schulter. */
  kante: Kante | null;
  feld: Feld | null;
}

export const SITZ_HAUS: Sitz = {
  groesse: 1,
  mitte: 9,
  folgen: 0.75,
  rutschen: 11,
  tempo: 1.8,
  kopf: { y: 8.6, z: 11.95 },
  liegen: { y: 2.6, z: 9.7 },
  beginn: { y: -6, z: 21 },
  rumpf: 19.6,
  hals: { unten: { y: 2.6, z: 18.4 }, mitte: { y: 5.4, z: 17.2 }, laenge: 9 },
  schulter: { x: 4.5, y: 2.6, z: 18.2 },
  ruhe: { x: 6.8, y: 0.4, z: 10.2 },
  schlafhand: { x: 3.7, z: 8.6 },
  wand: { y: 3.28, z: 4.95 },
  winken: { x: 6.3, y: 12, z: 12.3 },
  blick: { x: 9, y: 0.8, z: 2.5 },
  kante: null,
  feld: null,
};

/**
 * Maße der Arena aus dem Regelwerk der Fangjagd, Abschnitt 3. Sobald
 * `jagd/arena.ts` im Kern steht, soll der Aufrufer sie von dort nehmen und
 * diesen Platz damit überschreiben: `baueAlien({ guete, sitz: { ...SITZ_ARENA, … } })`.
 */
export const SITZ_ARENA: Sitz = {
  groesse: 1.5,
  mitte: 12,
  folgen: 0.62,
  rutschen: 9,
  tempo: 2.6,
  // So hoch, dass man von E0 aus bis etwa z = 5 beide Augen über der Vorderwand sieht.
  kopf: { y: 15.6, z: 21.8 },
  liegen: { y: 3.9, z: 20.6 },
  beginn: { y: -9, z: 33 },
  rumpf: 29.4,
  hals: { unten: { y: 3.9, z: 27.8 }, mitte: { y: 8.6, z: 27.4 }, laenge: 14 },
  schulter: { x: 6.7, y: 4.4, z: 27.4 },
  ruhe: { x: 9.4, y: 0.4, z: 15.6 },
  schlafhand: { x: 6, z: 17 },
  wand: { y: 7.62, z: 12.1 },
  winken: { x: 9.6, y: 20, z: 20 },
  blick: { x: 12, y: 0.8, z: 6 },
  kante: { innen: 12, aussen: 12.35, hoehe: 7.5 },
  feld: { x0: 0, x1: 24, z0: 0, z1: 12 },
};
