/**
 * Der Terrarienraum: Maße und Orte, sonst nichts. Er hängt südlich an der Küche, wo früher die Garage war, und sein Boden liegt wie im Bad überall auf 0.
 *
 *        x 36    39,2                 50,6  53,8    60,4   64
 * z 46   ─┴───────────────────────────────────[  offen  ]─────┴─     Küche
 *   47,4  |       O══════════O══════════+=====O         O─────|  47,6
 *         |       ║                    |       ║         ║Dünen|
 *         |       ║   Biosphäre der    ==  Momos        ║─────|
 *   52    =       ║   Kreatur          ==  Platz        O Krist|    O: Tischbeine, daran klettert man hinauf
 *         = Spinnen|  (biosphaere.ts)  |       ║         ║─────|
 *         | tunnel║                    |  Buch [B][S]  [B]Pilze|    [B] Bücher, [S] Sandsack: der bequeme Weg hinauf
 *   56,4  |       O══════════O═══( )═══+═════O          O─────|  57
 *         |     +-------------+ +---[Steg]--[Wasserhaut]------+  57,6
 *         |     | Futtertisch | |                             |
 *   64    +-----+-------------+-+-------- Aquarium -----------+
 *
 * Durch die offene Tür laufen alle, auch die Kreatur, wenn sie los ist. Links kommt der Spinnentunnel aus dem Bad an. Alle Terrarien stehen auf Tischen: Unten läuft man darunter
 * hindurch. Was in den kleinen lebt, ist nur Bild. Das Aquarium steht in aquarium.ts.
 */
/** Innen gemessen. Die Mauer zur Küche ist so dick wie die zum Bad. */
export const TERRARIENRAUM = { x0: 36, x1: 64, z0: 47.2, z1: 64 } as const;
/** Steht immer offen. `seite`: In diese Richtung geht es aus der Küche. */
export const TERRARIENTUER = { achse: 'z', bei: 46, seite: 1, von: 54.4, bis: 60.4 } as const;

/** Auf vier Beinen, man läuft darunter hindurch. */
export const FUTTERTISCH = { x0: 38.4, x1: 45.4, z0: 59.4, z1: 62.5, hoehe: 3 } as const;

/**
 * Die Terrarien stehen auf Tischen: Man läuft darunter hindurch und steigt hinauf. Auf dem großen ist neben Momos Glashaus Platz, dort setzt sie sich hin, wenn sie eben frei ist.
 */
export const MOMOTISCH = { x0: 39.2, x1: 53.8, z0: 47.4, z1: 56.4, hoehe: 2.4, platte: 0.4 } as const;
/** In der hinteren rechten Ecke, darauf die drei kleinen Welten. Er schließt dort an beide Wände: In einen Spalt daneben fiele jemand hinein. */
export const BECKENTISCH = { x0: 61.4, x1: 64, z0: 47.2, z1: 57, hoehe: 2.4, platte: 0.3 } as const;
/** Auf dem Futtertisch: ein Becken mit einem Stück Weltall. Davor bleibt ein Rand, auf dem man steht. */
export const SPACARIUM = { x0: 38.6, x1: 45.2, z0: 60.3, z1: 62.4, boden: FUTTERTISCH.hoehe, hoehe: FUTTERTISCH.hoehe + 3.4 } as const;
/**
 * Mitten im Raum, auf einem eigenen Tisch mit einem dicken Fuß: ein Glaskasten, in dem ein kleiner Planet schwebt. `tisch` und `glas` sind halbe Breiten: Um das Glas herum bleibt ein
 * Rand, auf dem man steht. Alles bleibt niedriger, als die Hand schwebt.
 */
export const PLANETARIUM = { x: 57.6, z: 52.4, tisch: 1.9, platte: 0.3, fuss: 0.6, glas: 1.35, boden: 2.4, hoehe: 5.4, planet: 1.05,
  /** Der Messinghebel am Sockel, auf der Seite zur Tür neben den Büchern: Drehpunkt ohne Höhe des Bocks (`y` ist die Tischplatte), `winkel` der ganze Ausschlag im Bogenmaß zwischen Stellung 0 und 1. */
  hebel: { x: 58.55, y: 2.4, z: 50.96, winkel: 1.4 } } as const;
/**
 * Das Wurmloch in der Scheibe zur Tür hin (wurmloch.ts): Mitte und Halbmesser vom Ring. Es sitzt links vom Hebel, damit man dort nicht aus Versehen hineinläuft. `davor`: Hier steht man auf dem Rand der Tischplatte.
 */
export const WURMLOCHRING = { x: 57.05, y: 3.75, z: PLANETARIUM.z - PLANETARIUM.glas, r: 0.72, davor: { x: 57.05, y: PLANETARIUM.boden, z: 50.77 } } as const;
/** Davor ein Stapel dicker Bücher: die Stufe hinauf auf den Tisch des Planeten, auf der Seite zur Tür. Er schließt an die Tischkante an. */
export const PLANETENSTUFE = { x: PLANETARIUM.x, z: PLANETARIUM.z - PLANETARIUM.tisch - 0.6, b: 1.8, t: 1.2, hoehe: 0.9 } as const;
/** So dick sind die Tischbeine. Man klettert daran hinauf. */
export const TISCHBEIN = 0.9;
/** Wo sie stehen, je Tisch die Mitte. Hinten lehnen beide an der Wand, dort sind keine: In die Ritze dahinter fiele jemand hinein. */
export const TISCHBEINE: readonly { tisch: 'momotisch' | 'beckentisch'; x: number; z: number }[] = [
  ...[MOMOTISCH.x0, 46.5, MOMOTISCH.x1].map((x) => ({ tisch: 'momotisch' as const, x, z: MOMOTISCH.z1 })), { tisch: 'momotisch', x: MOMOTISCH.x1, z: MOMOTISCH.z0 + 0.06 + TISCHBEIN / 2 },
  ...[BECKENTISCH.z0 + TISCHBEIN / 2, 52.3, BECKENTISCH.z1].map((z) => ({ tisch: 'beckentisch' as const, x: BECKENTISCH.x0, z })),
];

/** Die Becken mit je einer eigenen kleinen Welt. Sie stehen nebeneinander auf ihrem Tisch, jedes höher als das davor, dazwischen Luft und davor ein Rand zum Laufen. `hoehe`: ihre Oberkante. */
export type Welt = 'duenen' | 'kristalle' | 'pilzwald';
export const WELTBECKEN: readonly { welt: Welt; x0: number; x1: number; z0: number; z1: number; boden: number; hoehe: number }[] = ([
  ['duenen', 47.8, 50.3, 0.94], ['kristalle', 50.6, 53.1, 1.81], ['pilzwald', 53.4, 56.9, 2.62],
] as const).map(([welt, z0, z1, h]) => ({ welt, x0: 62.4, x1: 64, z0, z1, boden: BECKENTISCH.hoehe, hoehe: BECKENTISCH.hoehe + h }));
