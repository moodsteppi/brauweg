/**
 * Wo in der Garage der Weg nach oben und das Papierflugzeug sind: der Käfig mit der Hakenkanone, der Ring an der Decke, das Seil, das Brett mit dem Flugzeug, gegenüber das
 * Steigrohr mit seinem Brett, das Rolltor mit dem Loch und wie weit das Grundstück für jemanden reicht, der darüber hinwegfliegt.
 *
 * Nur Maße, damit Regeln, Bots und Bild dieselben nehmen. Höhen zählen vom Boden der Garage; im Bild liegt sie tiefer als das Haus (GARAGENTIEFE in grund.ts). Was hier
 * im Weg steht, stellt arena.ts zu FEST. Zahlen zum Klettern und Fliegen stehen in werte.ts (KANONE, SEIL, FLUG, BRETT, STURZ).
 */
import { GARAGE, GARAGENTIEFE, GRUND } from './grund.js';
import type { Flaeche, Punkt, Punkt3, Rechteck } from './typen.js';
import { KANONE } from './werte.js';

const PI = Math.PI;

/** Ein Gitterkäfig an der Westwand, mit Platz zur Rutsche hin: Dort steht eine Schachtel, sonst wäre die Ecke dahinter eine Falle ohne Versteck. Darin steht die Hakenkanone; aufgeschlossen wird vorn, zur Garage hin. */
export const KAEFIG: Rechteck & { hoehe: number } = { x: 37.55, z: 59.1, b: 3.1, t: 3, hoehe: 4.4 };
/** Hier steht, wer ihn aufschließt, und danach, wer mit der Kanone zielt. */
export const KANONENPLATZ: Punkt3 = { x: 39.65, y: 0, z: 59.1 };

/** Der eiserne Ring an der Decke, auf den man zielt. Daran hängt danach das Seil bis zum Boden. */
export const DECKENRING: Punkt3 = { x: 40.7, y: 12.7, z: 58.4 };

/** So hoch über dem Boden hängt man mindestens am Seil. */
export const SEILENDE = 0.3;

/** Das Brett unter dem Dach, auf dem das Papierflugzeug wartet. `steig`: Hier steht, wer sich vom Seil hinaufgezogen hat. */
export const FLUGBRETT = { x: 37.95, z: 60.1, b: 3.9, t: 5.4, y: 10.6, dicke: 0.25, steig: { x: 39.4, y: 10.6, z: 58.4 } as Punkt3 } as const;
/** Hier steht das Flugzeug, und dorthin schaut seine Nase: quer durch die Garage. */
export const FLUGZEUGPLATZ: Punkt3 & { winkel: number } = { x: 38.1, y: FLUGBRETT.y, z: 61, winkel: PI / 2 };

/** Das Rohr in der anderen Ecke: unten hinein, oben heraus. Beide Öffnungen zeigen nach Norden (-z). */
export const STEIGROHR = { x: 63.3, z: 63.3, radius: 0.62, hoehe: 12.4, unten: { x: 63.3, y: 0, z: 62.25 } as Punkt3, oben: { x: 63.3, y: 10.4, z: 62.15 } as Punkt3 } as const;
/** Das kleine Brett davor. Von hier sieht man das Flugzeug drüben, kommt aber nicht hin. */
export const STEIGBRETT = { x: 62.85, z: 61.25, b: 2.3, t: 3.3, y: 10.4, dicke: 0.25 } as const;

/** Beide Bretter. `weg`: In diese Richtung (x) rutscht hinunter, wer zu lange darauf sitzt. */
export const BRETTER: readonly (Rechteck & { nr: number; name: 'flugbrett' | 'steigbrett'; y: number; dicke: number; weg: -1 | 1 })[] = [
  { nr: 0, name: 'flugbrett', x: FLUGBRETT.x, z: FLUGBRETT.z, b: FLUGBRETT.b, t: FLUGBRETT.t, y: FLUGBRETT.y, dicke: FLUGBRETT.dicke, weg: 1 },
  { nr: 1, name: 'steigbrett', x: STEIGBRETT.x, z: STEIGBRETT.z, b: STEIGBRETT.b, t: STEIGBRETT.t, y: STEIGBRETT.y, dicke: STEIGBRETT.dicke, weg: -1 },
];
/** Auf welchem der beiden Bretter jemand steht. */
export const brettUnter = ({ x, y, z }: Punkt3): number | null =>
  BRETTER.find((b) => Math.abs(y - b.y) < 0.3 && Math.abs(x - b.x) <= b.b / 2 && Math.abs(z - b.z) <= b.t / 2)?.nr ?? null;

/**
 * Das große Rolltor in der Ostwand, vom Weg draußen (GARAGENTIEFE über dem Boden der Garage) bis fast unters Dach. Es geht nicht auf: Davor stehen Waschmaschine und
 * Werkbank. Für die Regeln ist es ein Stück Wand.
 */
export const ROLLTOR = { x: GARAGE.x1, z0: 47.7, z1: 54.7, unten: GARAGENTIEFE, oben: 11.4 } as const;
/**
 * Das Loch, das das Raumschiff beim Fehlstart ins Rolltor reißt: ein liegendes Ei, so hoch, dass niemand hineinspringt, und so breit, dass man es im Flug auch trifft. Im
 * Bild ist es ein wenig größer und hat die Form der Untertasse. `wand`: diese Außenwand in grund.ts.
 */
export const LOCH = { wand: 'aussen-6', x: ROLLTOR.x, y: 8.3, z: (ROLLTOR.z0 + ROLLTOR.z1) / 2, hoch: 2.2, breit: 2.6 } as const;
/** Liegt diese Stelle des Tors im Loch? `rand`: so weit bleibt man von seinem Rand weg. */
export const imLoch = (y: number, z: number, rand = 0): boolean => ((z - LOCH.z) / (LOCH.breit - rand)) ** 2 + ((y - LOCH.y) / (LOCH.hoch - rand)) ** 2 <= 1;

/**
 * Wohin die Hakenkanone schießt, wenn das Fadenkreuz so weit neben der Mitte steht: auf den Ring an der Decke, oder mit `gummi` auf das verstopfte Loch. Dort zeigt x nach rechts, wenn
 * man davorsteht, und z nach unten.
 */
export const zielstelle = ({ x, z }: Punkt, gummi: boolean): Punkt3 => (gummi ? { x: LOCH.x - 0.3, y: LOCH.y - z * KANONE.gummi, z: LOCH.z + x * KANONE.gummi } : { x: DECKENRING.x + x, y: DECKENRING.y, z: DECKENRING.z + z });

/**
 * Bis hierher reicht das Grundstück aus der Luft. Im Garten ist es der Zaun. Links und rechts der Garage steht keiner, dort gehört der Streifen Wiese neben ihr dazu, sonst
 * wäre der Flug gleich hinter dem Loch vorbei. Im Bild zeigen ihn kleine Pflöcke.
 */
export const FLUGGRENZE = { x0: GRUND.x0, x1: GRUND.x1, z0: GRUND.z0, z1: 70 } as const;
export const ueberDerGrenze = ({ x, z }: Punkt): boolean => x < FLUGGRENZE.x0 || x > FLUGGRENZE.x1 || z < FLUGGRENZE.z0 || z > FLUGGRENZE.z1;
/** Neben oder hinter der Garage: Hier läuft niemand, auch das Alien reicht nicht hin. Wer hier aufkommt, ist frei. */
export const nebenDerGarage = ({ x, z }: Punkt): boolean => z > GRUND.z1 && (x < GARAGE.x0 || x > GARAGE.x1 || z > GARAGE.z1);

const quader = (id: string, r: Rechteck, y: number, dicke: number): Flaeche => ({ id, x: r.x, z: r.z, b: r.b, t: r.t, y, dicke });
/** Was davon im Weg steht. Der Käfig bleibt auch offen, wo er ist: Man geht nicht hinein, die Kanone schaut heraus. */
export const FLIEGERTEILE: readonly Flaeche[] = [
  { ...quader('kaefig', KAEFIG, KAEFIG.hoehe, KAEFIG.hoehe), spitz: true },
  ...BRETTER.map((b) => quader(b.name, b, b.y, b.dicke)),
  { id: 'steigrohr', x: STEIGROHR.x, z: STEIGROHR.z, b: 2 * STEIGROHR.radius, t: 2 * STEIGROHR.radius, y: STEIGROHR.hoehe, dicke: STEIGROHR.hoehe, rund: true, spitz: true },
];
