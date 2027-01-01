/** Maße im Spacarium. Wo es steht, sagt der Kern; hier steht, was innen Platz hat. Gerechnet wird darin örtlich, von der Mitte des Beckens aus. Kein three.js. */
import { SPACARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

/** Unten die Wanne mit der Technik, oben die Leisten, an den Ecken Pfosten; so weit hinter der Kante liegt das Glas. Das Weltall reicht bis `GRUND` in die Wanne hinunter: Endete es an ihrem Rand, sähe man hinten eine Kante und damit eine Wand. */
export const WANNE = 0.3, LEISTE = 0.13, PFOSTEN = 0.12, GLASTIEF = 0.075, GRUND = 0.1;
const S = SPACARIUM;
export const MITTE = { x: (S.x0 + S.x1) / 2, y: (S.boden + GRUND + S.hoehe - 0.04) / 2, z: (S.z0 + S.z1) / 2 } as const;
/** Halbe Breite, Höhe und Tiefe vom Inneren. */
export const HALB = { x: (S.x1 - S.x0) / 2 - GLASTIEF, y: (S.hoehe - 0.04 - S.boden - GRUND) / 2, z: (S.z1 - S.z0) / 2 - GLASTIEF } as const;
/** Der kleine Planet schwebt wirklich darin, mit seinem Ring. Die Wesen machen einen Bogen um ihn. */
export const PLANET = { x: 1.72, y: 0.3, z: 0.12, r: 0.36, ring: 0.66 } as const;
/** Höchstens so viele Wesen; bei Güte niedrig weniger. */
export const WESEN = { hoch: 7, niedrig: 5 } as const;
/** So schnell (m/s) läuft ein Impuls durch Arme und Fäden. */
export const IMPULS = 1.5;
