/** Wo am Ende des Asts der Kobel vom Eichhörnchen sitzt und wohin sein Törchen schaut. Nur Zahlen: Modell (kobel.ts) und Werkfeld (werkfeld/lage.ts) müssen dasselbe meinen. */
import { EICHHORNAST } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

const { von, bis } = EICHHORNAST, lang = Math.hypot(bis.x - von.x, bis.z - von.z);
/** So läuft der Ast nach außen. */
export const ASTRICHTUNG = { x: (bis.x - von.x) / lang, z: (bis.z - von.z) / lang } as const;
export const KOBEL = { x: bis.x + ASTRICHTUNG.x * 1.35, y: bis.y + 1.12, z: bis.z + ASTRICHTUNG.z * 1.35, r: 1.25, tor: 0.58 } as const;
/** Das Törchen schaut schräg zum Baum zurück: So sieht man es vom Ast aus, und das Alien kommt von unten heran. `gier`: Wer davorsteht, schaut dorthin. */
export const KOBELTOR = { x: KOBEL.x - 0.6 * KOBEL.r * 0.97, y: KOBEL.y, z: KOBEL.z - 0.8 * KOBEL.r * 0.97, gier: Math.atan2(0.6, 0.8) } as const;
