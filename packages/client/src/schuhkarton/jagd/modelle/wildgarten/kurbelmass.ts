/**
 * Maße der Kurbel am Damm. Nur Zahlen: Das Modell (damm.ts), die Kamera (kurbelblick.ts), die Figuren (figuren.ts) und ihre Haltung (modelle/mensch/jagdzustaende.ts) müssen dasselbe meinen.
 *
 * Sie ist so groß, wie sie für die sein muss, die daran drehen: Die Welle liegt auf Bauchhöhe, und der Griff läuft nur so weit herum, wie die kürzesten Arme reichen.
 */
import { DAMM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

/** So lang ist der Arm in der Form des Werkzeugs (werkzeuge.ts), dort sitzt der Griff, und von da bis da ist er blau. */
export const KURBELFORM = { arm: 0.58, griff: { von: 0.15, bis: 0.55 } } as const;
/** So viel kleiner steckt sie am Damm. */
export const KURBELGROESSE = 0.43;
/** Der Bock mit der Welle, vom Damm aus. */
export const BOCK = { x: DAMM.kurbel.x - DAMM.x, z: DAMM.kurbel.z - DAMM.z, welle: 0.5 } as const;
/** So weit außen läuft der Griff um die Welle, so weit vor dem Bock steckt sie, und so weit vor ihr ist die Mitte vom Griff. */
export const KURBELKREIS = { r: KURBELFORM.arm * KURBELGROESSE, vor: 0.26, griff: ((KURBELFORM.griff.von + KURBELFORM.griff.bis) / 2) * KURBELGROESSE } as const;
/** So weit vom Griff steht, wer kurbelt, und hier, mit dem Gesicht zum Damm (Winkel 0). */
export const GRIFFWEITE = 0.27;
export const KURBELPLATZ = { x: DAMM.kurbel.x, z: DAMM.kurbel.z - KURBELKREIS.vor - KURBELKREIS.griff - GRIFFWEITE } as const;
