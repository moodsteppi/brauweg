/**
 * Wo in der Garage der Weg nach oben und das Papierflugzeug sind: der Käfig mit der Hakenkanone, der Ring an der Decke, das Seil, das Brett mit dem Flugzeug, gegenüber das
 * Steigrohr mit seinem Brett, das Rolltor mit dem Loch und wie weit das Grundstück für jemanden reicht, der darüber hinwegfliegt.
 *
 * Nur Maße, damit Regeln, Bots und Bild dieselben nehmen. Höhen zählen vom Boden der Garage; im Bild liegt sie tiefer als das Haus (GARAGENTIEFE in grund.ts). Was hier
 * im Weg steht, stellt arena.ts zu FEST. Was auf „_MASS“ endet, zählt im Bauplan der Garage (garagenplan.ts), danach baut das Bild; alles andere gilt im Haus. Zahlen zum Klettern und Fliegen stehen in werte.ts (KANONE, SEIL, FLUG, BRETT, STURZ).
 */
import { GARAGE_MASS, ortIn, rechteckIn, richtungIn, winkelIn } from './garagenplan.js';
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GRUND, UMRISS, drinnen } from './grund.js';
import type { Flaeche, Punkt, Punkt3, Rechteck } from './typen.js';
import { KANONE } from './werte.js';

const PI = Math.PI;

/** Ein Gitterkäfig gegenüber vom Rolltor, mit Platz zur Rutsche hin. Darin steht die Hakenkanone; aufgeschlossen wird vorn, zur Garage hin. */
export const KAEFIG_MASS: Rechteck & { hoehe: number } = { x: 37.55, z: 59.1, b: 3.1, t: 3, hoehe: 4.4 }, KAEFIG = rechteckIn(KAEFIG_MASS);
/** Hier steht, wer ihn aufschließt, und danach, wer mit der Kanone zielt. */
export const KANONENPLATZ_MASS: Punkt3 = { x: 39.65, y: 0, z: 59.1 }, KANONENPLATZ = ortIn(KANONENPLATZ_MASS);

/** Der eiserne Ring an der Decke, auf den man zielt. Daran hängt danach das Seil bis zum Boden. */
export const DECKENRING_MASS: Punkt3 = { x: 40.7, y: 12.7, z: 58.4 }, DECKENRING = ortIn(DECKENRING_MASS);

/** So hoch über dem Boden hängt man mindestens am Seil. */
export const SEILENDE = 0.3;

/** Das Brett unter dem Dach, auf dem das Papierflugzeug wartet. `steig`: Hier steht, wer sich vom Seil hinaufgezogen hat. */
export const FLUGBRETT_MASS = { x: 37.95, z: 60.1, b: 3.9, t: 5.4, y: 10.6, dicke: 0.25, steig: { x: 39.4, y: 10.6, z: 58.4 } as Punkt3 } as const;
export const FLUGBRETT = { ...rechteckIn<Rechteck>(FLUGBRETT_MASS), y: FLUGBRETT_MASS.y, dicke: FLUGBRETT_MASS.dicke, steig: ortIn(FLUGBRETT_MASS.steig) } as const;
/** Hier steht das Flugzeug, und dorthin schaut seine Nase: quer durch die Garage, zum Rolltor. */
export const FLUGZEUGPLATZ_MASS: Punkt3 & { winkel: number } = { x: 38.1, y: FLUGBRETT.y, z: 61, winkel: PI / 2 }, FLUGZEUGPLATZ = { ...ortIn(FLUGZEUGPLATZ_MASS), winkel: winkelIn(FLUGZEUGPLATZ_MASS.winkel) };

/** Das Rohr in der anderen Ecke: unten hinein, oben heraus. Beide Öffnungen zeigen im Plan nach oben (-z), im Haus also zur Küche hin. */
export const STEIGROHR_MASS = { x: 63.3, z: 63.3, radius: 0.62, hoehe: 12.4, unten: { x: 63.3, y: 0, z: 62.25 } as Punkt3, oben: { x: 63.3, y: 10.4, z: 62.15 } as Punkt3 } as const;
export const STEIGROHR = { ...ortIn<Punkt>(STEIGROHR_MASS), radius: STEIGROHR_MASS.radius, hoehe: STEIGROHR_MASS.hoehe, unten: ortIn(STEIGROHR_MASS.unten), oben: ortIn(STEIGROHR_MASS.oben) } as const;
/** Das kleine Brett davor. Von hier sieht man das Flugzeug drüben, kommt aber nicht hin. */
export const STEIGBRETT_MASS = { x: 62.85, z: 61.25, b: 2.3, t: 3.3, y: 10.4, dicke: 0.25 } as const, STEIGBRETT = rechteckIn<Rechteck & { y: number; dicke: number }>(STEIGBRETT_MASS);

interface Brett extends Rechteck { nr: number; name: 'flugbrett' | 'steigbrett'; y: number; dicke: number; weg: Punkt }
/** Beide Bretter. `weg`: In diese Richtung rutscht hinunter, wer zu lange darauf sitzt. */
export const BRETTER_MASS: readonly Brett[] = ([['flugbrett', FLUGBRETT_MASS, 1], ['steigbrett', STEIGBRETT_MASS, -1]] as const).map(([name, { x, z, b, t, y, dicke }, weg], nr) => ({ nr, name, x, z, b, t, y, dicke, weg: { x: weg, z: 0 } }));
export const BRETTER: readonly Brett[] = BRETTER_MASS.map((b) => ({ ...rechteckIn(b), weg: richtungIn(b.weg) }));
/** Auf welchem der beiden Bretter jemand steht. */
export const brettUnter = ({ x, y, z }: Punkt3): number | null =>
  BRETTER.find((b) => Math.abs(y - b.y) < 0.3 && Math.abs(x - b.x) <= b.b / 2 && Math.abs(z - b.z) <= b.t / 2)?.nr ?? null;

/**
 * Das große Rolltor zum Garten, vom Weg draußen (GARAGENTIEFE über dem Boden der Garage) bis fast unters Dach. Es geht nicht auf: Davor stehen Waschmaschine und
 * Werkbank. Für die Regeln ist es ein Stück Wand: bei z = `z`, von `x0` bis `x1`.
 */
export const ROLLTOR_MASS = { x: GARAGE_MASS.x1, z0: 47.7, z1: 54.7, unten: GARAGENTIEFE, oben: 11.4 } as const;
export const ROLLTOR = { z: GARAGE.z0, x0: ortIn({ x: 0, z: ROLLTOR_MASS.z0 }).x, x1: ortIn({ x: 0, z: ROLLTOR_MASS.z1 }).x, unten: GARAGENTIEFE, oben: ROLLTOR_MASS.oben } as const;
/**
 * Das Loch, das das Raumschiff beim Fehlstart ins Rolltor reißt: ein liegendes Ei, so hoch, dass niemand hineinspringt, und so breit, dass man es im Flug auch trifft. Im
 * Bild ist es ein wenig größer und hat die Form der Untertasse. Hinaus geht es nach -z. `wand`: diese Außenwand in grund.ts.
 */
export const LOCH_MASS = { x: ROLLTOR_MASS.x, y: 8.3, z: (ROLLTOR_MASS.z0 + ROLLTOR_MASS.z1) / 2, hoch: 2.2, breit: 2.6 } as const;
export const LOCH = { ...ortIn<Punkt>(LOCH_MASS), wand: 'aussen-25', y: LOCH_MASS.y, hoch: LOCH_MASS.hoch, breit: LOCH_MASS.breit } as const;
/** Liegt diese Stelle des Tors im Loch? `x` längs am Tor; `rand`: so weit bleibt man von seinem Rand weg. */
export const imLoch = (y: number, x: number, rand = 0): boolean => ((x - LOCH.x) / (LOCH.breit - rand)) ** 2 + ((y - LOCH.y) / (LOCH.hoch - rand)) ** 2 <= 1;

/**
 * Wohin die Hakenkanone schießt, wenn das Fadenkreuz so weit neben der Mitte steht: auf den Ring an der Decke, oder mit `gummi` auf das verstopfte Loch. Dort zeigt x nach rechts, wenn
 * man davorsteht, und z nach unten.
 */
export const zielstelle = ({ x, z }: Punkt, gummi: boolean): Punkt3 => (gummi ? { x: LOCH.x + x * KANONE.gummi, y: LOCH.y - z * KANONE.gummi, z: LOCH.z + 0.3 } : { x: DECKENRING.x + x, y: DECKENRING.y, z: DECKENRING.z + z });

/**
 * Bis hierher reicht das Grundstück aus der Luft. Im Garten ist es der Zaun, nur zur Straße hin nicht: Dorthin zeigt das Loch im Tor, und der Garten ist auf dieser Seite fast
 * doppelt so tief wie sonst. Wer über der Einfahrt ist und noch fliegt, den hält nichts mehr auf; sonst reichte auch ein guter Flug nicht bis zum Zaun. Rechts und hinter der Garage steht keiner, dort gehört der Streifen Wiese neben ihr dazu, sonst
 * wäre man schon drinnen darüber hinaus. Im Bild zeigen ihn kleine Pflöcke.
 */
export const FLUGGRENZE = { x0: GRUND.x0, x1: GRUND.x1, z0: GARAGE.z0 - 19, z1: 70, hinten: { x1: 92, z0: GARAGE.z0 - AUSSENWAND } } as const;
export const ueberDerGrenze = ({ x, z }: Punkt): boolean => x < FLUGGRENZE.x0 || x > (z < FLUGGRENZE.hinten.z0 ? FLUGGRENZE.x1 : FLUGGRENZE.hinten.x1) || z < FLUGGRENZE.z0 || z > FLUGGRENZE.z1;
/** Neben oder hinter der Garage: Hier läuft niemand, auch das Alien reicht nicht hin. Wer hier aufkommt, ist frei. Das Bad, die Terrarien und der Gang dazwischen gehören nicht dazu. */
export const nebenDerGarage = (p: Punkt): boolean => !drinnen(p) && (p.z > GRUND.z1 || (p.x > UMRISS.x1 && p.z > FLUGGRENZE.hinten.z0));

const quader = (id: string, r: Rechteck, y: number, dicke: number): Flaeche => ({ id, x: r.x, z: r.z, b: r.b, t: r.t, y, dicke });
/** Was davon im Weg steht. Der Käfig bleibt auch offen, wo er ist: Man geht nicht hinein, die Kanone schaut heraus. */
export const FLIEGERTEILE: readonly Flaeche[] = [
  { ...quader('kaefig', KAEFIG, KAEFIG.hoehe, KAEFIG.hoehe), spitz: true },
  ...BRETTER.map((b) => quader(b.name, b, b.y, b.dicke)),
  { id: 'steigrohr', x: STEIGROHR.x, z: STEIGROHR.z, b: 2 * STEIGROHR.radius, t: 2 * STEIGROHR.radius, y: STEIGROHR.hoehe, dicke: STEIGROHR.hoehe, rund: true, spitz: true },
];
