/**
 * Der Terrarienraum: Maße und Orte, sonst nichts. Er hängt südlich an der Küche, wo früher die Garage war, und sein Boden liegt wie im Bad überall auf 0.
 *
 *        x 36    39,6                 50,6    54,4      60,4   64
 * z 46   ─┴───────────────────────────────────[   offen   ]─────┴─     Küche
 *   47,5  |       +--------------------+                        |
 *         |       |                    |                        |
 *         |       |   Biosphäre der    ==  große Klappe   +-----|  50,4
 *   52    =       |   Kreatur          ==                 |Dünen|
 *         = Spinnen|  (biosphaere.ts)  |       ___        +-----|  54,4
 *         | tunnel|                    |      /   \  Quallen    |
 *   55,9  |       +--------------( )---+      \___/       |Krist|
 *         |          Futterstelle                         +-----|  58,4
 *         |     +-------------+                           |Pilz-|
 *         |     | Futtertisch |           +---------------+ wald|  60,7
 *   64    +-----+-------------+-----------+---Aquarium----+-----+
 *
 * Durch die offene Tür laufen alle, auch die Kreatur, wenn sie los ist. Links kommt der Spinnentunnel aus dem Bad an. Die drei Becken rechts sind jedes höher als das davor: Über sie
 * steigt man bis auf den Deckel vom Aquarium. Was darin lebt, ist nur Bild.
 */
/** Innen gemessen. Die Mauer zur Küche ist so dick wie die zum Bad. */
export const TERRARIENRAUM = { x0: 36, x1: 64, z0: 47.2, z1: 64 } as const;
/** Steht immer offen. `seite`: In diese Richtung geht es aus der Küche. */
export const TERRARIENTUER = { achse: 'z', bei: 46, seite: 1, von: 54.4, bis: 60.4 } as const;

/** Die Becken mit je einer eigenen kleinen Welt, das niedrigste zuerst. */
export type Welt = 'duenen' | 'kristalle' | 'pilzwald';
export const WELTBECKEN: readonly { welt: Welt; x0: number; x1: number; z0: number; z1: number; hoehe: number }[] = [
  { welt: 'duenen', x0: 61.6, x1: 64, z0: 50.4, z1: 54.4, hoehe: 1.5 }, { welt: 'kristalle', x0: 61.6, x1: 64, z0: 54.4, z1: 58.4, hoehe: 2.9 }, { welt: 'pilzwald', x0: 61.6, x1: 64, z0: 58.4, z1: 64, hoehe: 4.2 },
];
export const AQUARIUM = { x0: 51.4, x1: 61.6, z0: 60.7, z1: 64, hoehe: 5.2 } as const;
/** Eine Glaskugel auf einem Sockel, darin schweben Quallen. */
export const QUALLENKUGEL = { x: 56.8, z: 56.2, r: 1.4, hoehe: 3.6 } as const;
/** Auf vier Beinen, man läuft darunter hindurch. */
export const FUTTERTISCH = { x0: 38.4, x1: 45.4, z0: 59.4, z1: 62.5, hoehe: 3 } as const;

/**
 * Die Terrarien stehen auf Tischen: Man läuft darunter hindurch und steigt hinauf. Auf dem großen ist neben Momos Glashaus Platz, dort setzt sie sich hin, wenn sie eben frei ist.
 */
export const MOMOTISCH = { x0: 39.2, x1: 53.8, z0: 47.4, z1: 56.4, hoehe: 2.4, platte: 0.4 } as const;
/** An der rechten Wand, darauf die drei kleinen Welten. */
export const BECKENTISCH = { x0: 61.4, x1: 64, z0: 47.6, z1: 57, hoehe: 2.4, platte: 0.3 } as const;
/** Auf dem Futtertisch: ein Becken mit einem Stück Weltall. Davor bleibt ein Rand, auf dem man steht. */
export const SPACARIUM = { x0: 38.6, x1: 45.2, z0: 60.3, z1: 62.4, boden: FUTTERTISCH.hoehe, hoehe: FUTTERTISCH.hoehe + 3.4 } as const;
/**
 * Mitten im Raum, auf einem eigenen Tisch mit einem dicken Fuß: ein Glaskasten, in dem ein kleiner Planet schwebt. `tisch` und `glas` sind halbe Breiten: Um das Glas herum bleibt ein
 * Rand, auf dem man steht. Alles bleibt niedriger, als die Hand schwebt.
 */
export const PLANETARIUM = { x: 57.6, z: 52.4, tisch: 1.9, platte: 0.3, fuss: 0.6, glas: 1.35, boden: 2.4, hoehe: 5.4, planet: 1.05,
  /** Der Messinghebel am Sockel, auf der Seite zur Tür neben den Büchern: Drehpunkt ohne Höhe des Bocks (`y` ist die Tischplatte), `winkel` der ganze Ausschlag im Bogenmaß zwischen Stellung 0 und 1. */
  hebel: { x: 58.55, y: 2.4, z: 50.96, winkel: 1.4 } } as const;
/** Davor ein Stapel dicker Bücher: die Stufe hinauf auf den Tisch des Planeten, auf der Seite zur Tür. Er schließt an die Tischkante an. */
export const PLANETENSTUFE = { x: PLANETARIUM.x, z: PLANETARIUM.z - PLANETARIUM.tisch - 0.6, b: 1.8, t: 1.2, hoehe: 0.9 } as const;
