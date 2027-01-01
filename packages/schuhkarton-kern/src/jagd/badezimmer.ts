/**
 * Das Badezimmer: Maße und Orte, sonst nichts. Es hängt südlich am Wohnzimmer, und sein Boden liegt überall auf 0.
 *
 *          x 4              17,4  21,8          27,7 28,9  32,9 35,4
 *   z 46   ─┴────────────────[ Tür ]──────────────┬──[ Tür ]───┬─     Wohnzimmer
 *   z 47,2 +──────────────────────────────────────+            |
 *          |Wasch-                                |  Heizraum  |
 *          |becken                        Hei-    |     Kessel |
 *          |mit Spiegel        ( Teppich ) zung   +──  ────────+
 *          |                                        Spinnentunnel    zu den Terrarien
 *          |Topf  Ranke  Loch     Handtuch Vorhang+────────────+
 *   z 57,5 +──────+──────────────────────+            |
 *          |Sims  |  Wanne mit Booten    |Ranke  Klo  |
 *   z 64   +──────+──────────────────────+────────────+
 *
 * Durch die beiden Türen kommt nur das Alien. Menschen nehmen das Loch, das unten in jeder der beiden ist; dort ist man zu sehen. Die Heizung steht ein Stück vor der Wand,
 * und dahinter fängt der Spinnentunnel an (VERBINDUNG in grund.ts): klein, rund und für die Hand zu eng. Er führt zu den Terrarien und hat unterwegs eine Luke in den Heizraum.
 */
import type { Rechteck } from './typen.js';

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });

/** Innen gemessen. Die Wand zum Wohnzimmer ist so dick wie alle, hinter denen noch ein Raum liegt. */
export const BAD = { x0: 4, x1: 32, z0: 47.2, z1: 64 } as const;
/** Nur für das Alien: Für Menschen ist sie zu schwer. `seite`: In diese Richtung geht es aus dem Haus. */
export const BADTUER = { achse: 'z', bei: 46, seite: 1, von: 17.4, bis: 21.8 } as const;
/** Hier kommt hindurch, wer klein ist, von links nach rechts: unten durch die Tür zum Bad, durch die zum Heizraum und durch die zu den Terrarien. */
export const BADLOECHER = [{ von: 18.2, bis: 19.5 }, { von: 29.4, bis: 30.7 }] as const;
export const BADLOCHHOEHE = 1.6;

/**
 * Der Heizraum, innen gemessen: Er nimmt dem Bad die rechte obere Ecke und reicht bis an den Raum mit den Terrarien. Darin steht der Kessel, der das ganze Haus heizt. Das Alien kommt durch seine
 * große Tür vom Wohnzimmer hinein (HEIZTUER), Menschen durch das Loch unten darin oder durch die Luke im Spinnentunnel.
 */
export const HEIZRAUM = { x0: 28.3, x1: 35.4, z0: 47.2, z1: 51.95 } as const;
export const HEIZTUER = { achse: 'z', bei: 46, seite: 1, von: 28.9, bis: 32.9 } as const;

/** Die eingemauerte Wanne samt Rand, außen gemessen. `rand`: so hoch liegt er. */
export const WANNE = { x0: 8, x1: 22, z0: 57.5, z1: 64, rand: 4.2 } as const;
/** Unten in ihrer Front fehlt eine Kachel. */
export const KACHELLOCH = { x: 10.5, b: 1.3, h: 1.6, z: WANNE.z0 } as const;

/** Grundriss der Türen in der Wand, etwa für die Türblätter im Bild. */
export const BADTUERFELD: Rechteck = von(BADTUER.von, BADTUER.bis, BADTUER.bei, BAD.z0), HEIZTUERFELD: Rechteck = von(HEIZTUER.von, HEIZTUER.bis, HEIZTUER.bei, BAD.z0);
