/**
 * Die Technik unter dem Planeten: ein silberner Block voller Knöpfe und Lampen, und die Kabel, die von ihm aus durch den ganzen Terrarienraum laufen. Nur Maße und Orte; was davon ein
 * Hindernis ist, steht in arena.ts, das Bild in modelle/planet/.
 *
 * Die Kabel sind nur Bild: Man läuft darüber hinweg. Eines nicht, das dicke am Aquarium (`KLETTERKABEL`): Daran klettert man hinauf auf seinen Deckel.
 */
import { BECKEN, DECKEL } from './aquarium.js';
import { BECKENTISCH, FUTTERTISCH, MOMOTISCH, PLANETARIUM, SPACARIUM, TERRARIENRAUM, TISCHBEIN } from './terrarienraum.js';
import type { Punkt3 } from './typen.js';

/** `halb`: halbe Breite. Er reicht vom Boden bis unter die Tischplatte; die Bücherstufe davor bleibt frei. */
export const KONSOLE = { x: PLANETARIUM.x, z: PLANETARIUM.z, halb: 1.3, hoehe: PLANETARIUM.boden - PLANETARIUM.platte } as const;
const WEST = KONSOLE.x - KONSOLE.halb, OST = KONSOLE.x + KONSOLE.halb, NORD = KONSOLE.z - KONSOLE.halb, SUED = KONSOLE.z + KONSOLE.halb;

/** `punkte`: die Mitte des Kabels, von der Konsole bis ans Ziel. An den Ecken darf das Bild es biegen; dazwischen liegt es gerade und steckt in nichts. */
export interface Kabelweg { id: string; radius: number; punkte: readonly Punkt3[] }
/** `start`: wo es aus der Konsole kommt. Davor fällt es auf den Boden und läuft dort die Punkte `boden` entlang, danach die Punkte `weiter`, mit ihrer eigenen Höhe. */
function kabel(id: string, radius: number, start: readonly [x: number, y: number, z: number], boden: readonly (readonly [x: number, z: number])[], weiter: readonly (readonly [x: number, y: number, z: number])[] = []): Kabelweg {
  return { id, radius, punkte: [start, ...boden.map(([x, z]) => [x, radius, z] as const), ...weiter].map(([x, y, z]) => ({ x, y, z })) };
}
const BEIN = TISCHBEIN / 2, GLAS = BECKEN.z0, WAND = TERRARIENRAUM;

/** Keine zwei kreuzen sich, und kein Kabel läuft durch ein Tischbein oder einen Stapel (jagd-technik.test.ts). */
export const KABEL: readonly Kabelweg[] = [
  // Zu Momos Terrarium: am Tischbein hinauf und über die Platte bis ans Glas, oben und unten an ihrer Klappe vorbei.
  kabel('momo-nord', 0.1, [WEST, 0.6, 51.3], [[55.9, 51.3], [54.9, 50.3], [54.35, 47.9]], [[54.35, MOMOTISCH.hoehe + 0.1, 47.9], [50.7, MOMOTISCH.hoehe + 0.1, 48.4]]),
  kabel('momo-sued', 0.07, [WEST, 0.4, 53.3], [[55.9, 53.3], [52.9, 53.9], [52.9, 56.92], [53.8, MOMOTISCH.z1 + BEIN + 0.07]], [[53.8, MOMOTISCH.hoehe + 0.07, MOMOTISCH.z1 + BEIN + 0.07], [50.67, MOMOTISCH.hoehe + 0.07, 55.4]]),
  // Zu den drei kleinen Welten, je eines.
  kabel('duenen', 0.06, [OST, 0.35, 51.5], [[59.2, 51.5], [60.2, 49.9], [BECKENTISCH.x0 - BEIN - 0.06, 47.9]], [[BECKENTISCH.x0 - BEIN - 0.06, BECKENTISCH.hoehe + 0.06, 47.9], [62.34, BECKENTISCH.hoehe + 0.06, 48.6]]),
  kabel('kristalle', 0.09, [OST, 0.6, 52.3], [[59.2, 52.3], [BECKENTISCH.x0 - BEIN - 0.09, 52.3]], [[BECKENTISCH.x0 - BEIN - 0.09, BECKENTISCH.hoehe + 0.09, 52.3], [62.31, BECKENTISCH.hoehe + 0.09, 51.8]]),
  kabel('pilzwald', 0.06, [OST, 0.35, 53.2], [[59.2, 53.2], [59.5, 56], [BECKENTISCH.x0 - BEIN - 0.06, 56.9]], [[BECKENTISCH.x0 - BEIN - 0.06, BECKENTISCH.hoehe + 0.06, 56.9], [62.34, BECKENTISCH.hoehe + 0.06, 56.3]]),
  // Unter Momos Tisch hindurch zum Spacarium.
  kabel('spacarium', 0.11, [WEST, 0.8, 52.6], [[55.9, 52.6], [48, 54.3], [47.5, 57.1], [45.4, 57.4], [45.4, FUTTERTISCH.z0 - 0.61]], [[45.4, FUTTERTISCH.hoehe + 0.11, FUTTERTISCH.z0 - 0.61], [45, FUTTERTISCH.hoehe + 0.11, SPACARIUM.z0 - 0.11]]),
  // Ans Aquarium, neben die untere Wasserhaut, und daneben hinauf und über den Deckel bis an die Wand über dem Filter.
  kabel('aquarium', 0.09, [58, 0.5, SUED], [[58, 54], [58.3, 56], [58.8, GLAS - 0.09]], [[58.8, 3.2, GLAS - 0.09]]),
  kabel('filter', 0.12, [58.5, 0.8, SUED], [[58.5, 54], [59, 56], [59.3, GLAS - 0.12]], [[59.3, DECKEL.hoehe + 0.12, GLAS - 0.12], [62.3, DECKEL.hoehe + 0.12, 60.5], [62.3, DECKEL.hoehe + 0.12, WAND.z1 - 0.12]]),
  // An beiden Wänden hinauf zur Decke, und hinaus durch die Tür.
  kabel('decke-ost', 0.1, [58.7, 0.5, NORD], [[58.7, 50.8], [59.9, 48.9], [60.65, WAND.z0 + 0.1]], [[60.65, 11.9, WAND.z0 + 0.1]]),
  kabel('decke-west', 0.08, [WEST, 0.3, 51.9], [[55.9, 51.9], [47, 51.2], [WAND.x0 + 0.08, 50.6]], [[WAND.x0 + 0.08, 11.92, 50.6]]),
  kabel('tuer', 0.08, [56.5, 0.4, NORD], [[56.5, 50.8], [56.2, 48.6], [56, 46.2]]),
];

/** Das dicke: an der Nordscheibe senkrecht hinauf, zwischen den beiden Wasserhäuten und mit Platz zu den Büchern davor. Oben läuft es über die Kante und verschwindet im Rahmen. */
export const KLETTERKABEL = kabel('klettern', 0.16, [57.5, 1, SUED], [[57.5, 54.1], [57.4, 56.6], [56.6, 57.2], [55.2, GLAS - 0.16]], [[55.2, DECKEL.hoehe + 0.16, GLAS - 0.16], [55.2, DECKEL.hoehe + 0.16, GLAS + 0.4]]);
/** Hier klettert man daran: die Mitte des senkrechten Stücks. */
export const KLETTERSTELLE = { x: 55.2, z: GLAS - KLETTERKABEL.radius } as const;
