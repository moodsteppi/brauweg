/**
 * Das Badezimmer: Maße und Orte, sonst nichts. Es hängt südlich am Wohnzimmer, gebaut wie die Garage, nur ohne Treppe: Der Boden liegt überall auf 0.
 *
 *          x 4              17,4  21,8        30 31,3 32
 *   z 46   ─┴────────────────[ Tür ]────────────[Loch]┴─     Wohnzimmer
 *   z 47,2 +──────────────────────────────────────────+
 *          |Wasch-                                    |
 *          |becken                              Heizung
 *          |mit Spiegel        ( Teppich )            |
 *          |                                          |
 *          |Topf  Ranke  Loch     Handtuch Vorhang    ─── Gang in
 *   z 57,5 +──────+──────────────────────+            ─── die Garage
 *          |Sims  |  Wanne mit Booten    |Ranke  Klo  |
 *   z 64   +──────+──────────────────────+────────────+
 *
 * Durch die Tür kommt nur das Alien. Menschen nehmen das Mauseloch neben dem Sessel oder das Loch, das unten in der Tür selbst ist. Dort ist man, anders
 * als im Mauseloch, zu sehen. Rechts hinter der Heizung führt ein offener Gang in die Garage (VERBINDUNG in grund.ts): Dort läuft man einfach hindurch.
 */
import type { Rechteck } from './typen.js';

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });

/** Innen gemessen. Die Wand zum Wohnzimmer ist so dick wie die zur Garage. */
export const BAD = { x0: 4, x1: 32, z0: 47.2, z1: 64 } as const;
/** Nur für das Alien: Für Menschen ist sie zu schwer. `seite`: In diese Richtung geht es aus dem Haus. */
export const BADTUER = { achse: 'z', bei: 46, seite: 1, von: 17.4, bis: 21.8 } as const;
/** Hier kommt hindurch, wer klein ist, von links nach rechts: unten durch die Tür und durch das Mauseloch. `gedeckt`: Darin sieht und greift einen niemand. */
export const BADLOECHER = [{ von: 18.2, bis: 19.5, gedeckt: false }, { von: 30, bis: 31.3, gedeckt: true }] as const;
export const BADLOCHHOEHE = 1.6;

export const inBadwand = (x: number, z: number): boolean => z > BADTUER.bei && z < BAD.z0 && BADLOECHER.some((l) => l.gedeckt && x > l.von && x < l.bis);

/** Die eingemauerte Wanne samt Rand, außen gemessen. `rand`: so hoch liegt er. */
export const WANNE = { x0: 8, x1: 22, z0: 57.5, z1: 64, rand: 4.2 } as const;
/** Unten in ihrer Front fehlt eine Kachel. */
export const KACHELLOCH = { x: 10.5, b: 1.3, h: 1.6, z: WANNE.z0 } as const;

/** Grundriss der Tür in der Wand, etwa für das Türblatt im Bild. */
export const BADTUERFELD: Rechteck = von(BADTUER.von, BADTUER.bis, BADTUER.bei, BAD.z0);
