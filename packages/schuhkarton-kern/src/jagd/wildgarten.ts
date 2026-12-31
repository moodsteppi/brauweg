/**
 * Der Wildgarten: Maße und Orte, sonst nichts. Ein abgeschlossener Raum unter freiem Himmel, der sich im Westen und Süden um das Bad legt. Ringsum steht eine Hecke, so
 * hoch und dicht, dass niemand hinüberkommt. Hinein und wieder heraus kommen Menschen nur durch das gekippte Fenster oben im Bad: innen hinauf, außen an der Hauswand
 * hinunter und umgekehrt. Das Alien geht wie überall durch die Wand.
 *
 *         x -15                3.4                      32.6 34
 *  z 47.4  +====================+
 *          |~Quelle    Farn     |        Bad
 *          |   ~~~     Kiste    |
 *          |  Gras ~~           |
 *          |        ~~   Stamm  |
 *  z 64.6  |  Pilze  ~~         +------[Fenster]--------------+
 *          |          ~~~~   Laub        Efeu      Gras    Kiste |
 *          |  (BAUM)     ~~~~~~~~                      MÄHER    |
 *          |  Loch      Busch   ~~~~~  Blumen           |       |
 *          |  Kiste                  ~~ Steg   Farn     |       |
 *  z 82    +========================[Bogen]=========[Schneise]===+
 *
 * Drei Wege führen hinaus, und jeder gleich ganz in die Freiheit: oben vom Baum auf dem Eichhörnchen, mit dem Rasenmäher durch die Hecke und im Papierboot den Fluss
 * hinunter. Im Baum unten ist ein Loch: Er ist hohl, und durch seinen Boden aus klarem Harz sieht man die Ameisenstadt darunter.
 */
import type { Punkt, Punkt3, Rechteck } from './typen.js';

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });

/** Bis zu den Hecken, innen gemessen. Die Nordostecke davon ist das Bad. */
export const WILDGARTEN = { x0: -15, x1: 34, z0: 47.4, z1: 82 } as const;
/** Hier beginnt außen die Wand vom Bad: links von `x` und unter `z` ist Garten. */
export const BADECKE = { x: 3.4, z: 64.6 } as const;
/** Der Garten besteht aus zwei Streifen: links vom Bad und unter ihm. Sie überdecken sich nicht. */
export const WILDSTREIFEN: readonly Rechteck[] = [von(WILDGARTEN.x0, BADECKE.x, WILDGARTEN.z0, WILDGARTEN.z1), von(BADECKE.x, WILDGARTEN.x1, BADECKE.z, WILDGARTEN.z1)];
export const imWildgarten = ({ x, z }: Punkt): boolean => WILDSTREIFEN.some((r) => Math.abs(x - r.x) <= r.b / 2 && Math.abs(z - r.z) <= r.t / 2);
/** Die Hecke ringsum: so hoch, und so dick nach außen. */
export const WILDHECKE = { hoch: 5.2, dick: 1.4 } as const;

/** Das schiefe Fenster oben im Bad steht gekippt offen. `sims`: So hoch liegt das Brett, innen wie außen, und durch einen Spalt von `b` mal `h` darüber passt ein Mensch. */
export const KIPPFENSTER = { x: 13.4, sims: 8, b: 2.4, h: 1.6, innen: 64, aussen: BADECKE.z } as const;
/** Außen führt ein Spalier mit Efeu hinauf, von unten bis ans Fensterbrett. Daran klettert man im Takt wie an einer Hecke. */
export const SPALIER = { x: KIPPFENSTER.x, b: 2.6, z: BADECKE.z, oben: KIPPFENSTER.sims } as const;

/** Der Riesenbaum. `r`: so dick ist er unten, `wurzel`: so weit reichen die Wurzeln, `hohl`: so weit ist er innen, bis `decke` hoch. */
export const RIESENBAUM = { x: -7, z: 73.6, r: 3.3, wurzel: 5.2, hohl: 2.3, decke: 3.2, hoch: 17, krone: 9.5 } as const;
/** Das Loch zwischen zwei Wurzeln, zum Fenster hin. `w`: Winkel von der Mitte aus, 0 ist +x, PI / 2 ist +z. */
export const BAUMLOCH = { w: -0.55, b: 1.4, h: 1.7 } as const;
/** Der Boden im Baum ist ein Stück klares Harz: Hier steht man, und darunter bis `tief` liegt die Ameisenstadt. Sie ist nur zu sehen, hinunter kommt niemand. */
export const HARZBODEN = { r: 2, tief: 4.6 } as const;
/** Baumpilze wie eine Wendeltreppe um den Stamm, immer einen Sprung auseinander, von unten nach oben. */
export const BAUMPILZE: readonly Punkt3[] = Array.from({ length: 12 }, (_, i) => {
  const w = 0.5 + i * 0.53, ab = RIESENBAUM.r + 0.55;
  return { x: RIESENBAUM.x + Math.cos(w) * ab, y: Math.round((0.85 + i * 0.86) * 100) / 100, z: RIESENBAUM.z + Math.sin(w) * ab };
});
export const PILZMASS = { b: 1.7, dick: 0.35 } as const;
/** Der letzte Pilz führt auf einen breiten Ast. An seinem Ende sitzt das Eichhörnchen. */
export const EICHHORNAST = { von: { x: -4.1, y: 11.1, z: 75.5 }, bis: { x: 0.2, y: 11.1, z: 78.3 }, b: 1.5 } as const;

/** Der Fluss: von der Quelle links oben bis zum Bogen in der Hecke. Man watet wie im Bach, nur trägt die Strömung einen sacht mit. */
export const FLUSS: readonly Punkt[] = [[-15, 51], [-10.5, 52.2], [-6.2, 55.6], [-3.6, 60.2], [-0.4, 65], [5, 68.6], [11, 70.2], [15.6, 73], [18, 77], [18.5, 82]].map(([x, z]) => ({ x: x!, z: z! }));
export const FLUSSBREITE = 2.8;
/** Trockenen Fußes hinüber geht es auf zwei Reihen Steinen und auf dem umgestürzten Stamm. */
export const FLUSSSTEINE: readonly Punkt[] = [[-8.9, 52], [-8.2, 53.9], [-7.2, 55.7], [7.4, 68], [8, 69.6], [8.6, 71.2]].map(([x, z]) => ({ x: x!, z: z! }));
export const FLUSSSTAMM = { a: { x: -5.4, z: 62.6 }, b: { x: 1.4, z: 61 }, r: 0.55, y: 0.95 } as const;
/** Am Steg liegt das Papierboot, und durch den Bogen fährt es hinaus. */
export const STEG = { x: 16, z: 77.4, b: 1.8, t: 1.4, y: 0.35 } as const;
export const FLUSSBOGEN = { x: 18.5, z: WILDGARTEN.z1, b: 3, h: 2.2 } as const;

/** Der Rasenmäher mit den Lasern steht mit der Nase zur Hecke; dort brennt er sich hindurch. */
export const MAEHER = { x: 28, z: 73.4, b: 2.6, t: 3.6, h: 1.5 } as const;
export const SCHNEISE = { x: MAEHER.x, z: WILDGARTEN.z1, b: 3.2 } as const;

/** Worin man verschwindet. */
export const WILDGRUEN: readonly (Rechteck & { art: 'gras' | 'busch' | 'farn' | 'laub'; rund?: true })[] = [
  { ...von(-14.2, -9.4, 56.4, 63.6), art: 'gras' }, { ...von(20.6, 25.4, 65.2, 69.4), art: 'gras' }, { ...von(8.4, 14, 74.6, 80.6), art: 'gras' },
  { x: -0.6, z: 50.6, b: 3.8, t: 3.8, art: 'farn', rund: true }, { x: 22.8, z: 78.4, b: 3.8, t: 3.8, art: 'farn', rund: true }, { x: -12.6, z: 67, b: 3, t: 3, art: 'busch', rund: true },
  { x: 2.6, z: 76.6, b: 3.6, t: 3.6, art: 'busch', rund: true }, { x: 0.8, z: 57, b: 3, t: 3, art: 'busch', rund: true }, { x: 7, z: 66.2, b: 2.6, t: 2.6, art: 'laub', rund: true }, { x: 31.4, z: 79.4, b: 3, t: 3, art: 'laub', rund: true },
];
/** Hier können Kästchen stehen: am Fluss, hinter dem Baum und beim Mäher. */
export const WILDKAESTEN: readonly Punkt3[] = [{ x: -12.8, y: 0, z: 54.2 }, { x: -13, y: 0, z: 79.6 }, { x: 31.8, y: 0, z: 67.4 }];

/** Die drei Wege hinaus. `davor`: Hier steht man, wenn man ihn aufmacht. */
export const WILDFLUCHTEN = {
  /** Mit einer Nuss lockt man das Eichhörnchen, und es trägt einen durch die Wipfel davon. */
  eichhorn: { davor: { x: -0.9, y: 11.1, z: 77.6 }, werkzeug: 'nuss' },
  /** Mit der Zelle springt der Mäher an und brennt eine Schneise in die Hecke. */
  maeher: { davor: { x: 28, y: 0, z: 70.9 }, werkzeug: 'laserzelle' },
  /** Aus der Zeitung faltet man ein Boot. */
  papierboot: { davor: { x: 16, y: 0.35, z: 77.4 }, werkzeug: 'zeitung' },
} as const;
