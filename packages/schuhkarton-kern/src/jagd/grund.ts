/**
 * Der Grundriss von Haus und Garten: Außenwände, Gartentüren, Zaun, Tore und was zwischen Haus und Tor im Weg steht.
 *
 *          x -15   -0.6                                      68.6   83
 *   z -14   +-------------------[ Tor ]----------------------------------+
 *           |       HECKE           EFEU HOLZ Bach HECKE  HECKE Kasten EFEU | Tor
 *   z -0.6  |        +-----------------------------[ Tür ]--+         EFEU |
 *           | Luke [Tür]                                    |  HOLZ-Zaun   |
 *           | Hecke  |                Haus                [Tür] Bach       |
 *           | Gitter |                                      |  HECKE       |
 *           | HECKE  |                                      | Fenster      |
 *           | Bach   |                                      |              |
 *           | Zaun-HOLZ                                     |              |
 *       Tor | EFEU   |                                      |              |
 *   z 46.6  +--------+--------------------------------------+--------------+
 *
 * Wer aus einem Ausgang kommt, ist erst im Garten und noch nicht frei: Das ist er hinter einem der drei Tore. Auf jedem Weg dorthin muss er
 * dreimal klettern (GROSS geschrieben): Das dauert, und solange er hängt, kann er kaum ausweichen. Dazwischen liegen niedrige Hecken zum
 * Springen, ein Bach mit Trittsteinen und Blumenkästen. Draußen ist es hell, das Alien sieht jeden, außer wer in einem Strauch steckt (DINGE in
 * arena.ts) oder dicht hinter einem Baum steht (deckung.ts). Es kommt durch die drei Gartentüren hinterher, die für Menschen zu schwer sind. Wie lang ein Weg sein muss, sagt seine Hand: Auch von der anderen Seite des Hauses
 * soll sie noch rechtzeitig da sein. Das prüft jagd-garten.test.ts.
 */
import type { Flaeche, Punkt, Rechteck } from './typen.js';
import { MENSCH } from './werte.js';

export const INNEN = { x0: 0, x1: 68, z0: 0, z1: 46 } as const;
export const AUSSENWAND = 0.6;
/** Das Haus samt Wänden. */
export const UMRISS = { x0: INNEN.x0 - AUSSENWAND, x1: INNEN.x1 + AUSSENWAND, z0: INNEN.z0 - AUSSENWAND, z1: INNEN.z1 + AUSSENWAND } as const;
/** Alles, wo jemand sein kann, bis zum Zaun. Im Süden schließt er mit dem Haus ab. */
export const GRUND = { x0: -15, x1: 83, z0: -14, z1: UMRISS.z1 } as const;

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
const klotz = (id: string, y: number, r: Rechteck): Flaeche => ({ id, y, dicke: y, ...r });

/** Im Haus, die Außenwände nicht mitgezählt. */
export const drinnen = ({ x, z }: Punkt): boolean => x >= INNEN.x0 && x <= INNEN.x1 && z >= INNEN.z0 && z <= INNEN.z1;

// ---------------------------------------------------------------- Außenwände und Gartentüren

const HOCH = 12;
export const AUSSENWAENDE: readonly Flaeche[] = [
  von(UMRISS.x0, UMRISS.x1, UMRISS.z0, INNEN.z0), von(UMRISS.x0, UMRISS.x1, INNEN.z1, UMRISS.z1),
  von(UMRISS.x0, INNEN.x0, INNEN.z0, INNEN.z1), von(INNEN.x1, UMRISS.x1, INNEN.z0, INNEN.z1),
].map((r, i) => klotz(`aussen-${i}`, HOCH, r));

/** Eine Öffnung längs einer Linie: `achse` x heißt, sie steht bei x = `bei` und reicht in z von `von` bis `bis`. */
export interface Oeffnung { achse: 'x' | 'z'; bei: number; von: number; bis: number }
/** Nur für das Alien. `seite`: In diese Richtung geht es hinaus. */
export const GARTENTUEREN: readonly (Oeffnung & { seite: -1 | 1 })[] = [
  // Die Haustür, unten darin die Katzenklappe; die Balkontür im Schlafzimmer; die breite Seitentür im Flur.
  { achse: 'z', bei: INNEN.z0, seite: -1, von: 45, bis: 55 },
  { achse: 'x', bei: INNEN.x0, seite: -1, von: 14.8, bis: 22 },
  { achse: 'x', bei: INNEN.x1, seite: 1, von: 18, bis: 22.4 },
];
/** Woran die Hand draußen und drinnen entlanggleitet: die Außenwände ohne ihre Türen. */
export const HANDWAENDE: readonly Rechteck[] = [
  // Hinter der Südwand ist nichts mehr: Sie reicht für die Hand weiter hinaus, damit sie immer nach drinnen ausweicht.
  von(UMRISS.x0, UMRISS.x1, INNEN.z1, UMRISS.z1 + 4),
  ...GARTENTUEREN.flatMap((t) => {
    const aussen = t.bei + t.seite * AUSSENWAND, a = Math.min(t.bei, aussen), b = Math.max(t.bei, aussen), [l0, l1] = t.achse === 'x' ? [UMRISS.z0, UMRISS.z1] : [UMRISS.x0, UMRISS.x1];
    return [[l0, t.von], [t.bis, l1]].map(([u, v]) => (t.achse === 'x' ? von(a, b, u!, v!) : von(u!, v!, a, b)));
  }),
];

// ---------------------------------------------------------------- Der Garten

/** Hier ist man frei. */
export const GARTENTORE: readonly (Oeffnung & { nr: number })[] = [
  { achse: 'x' as const, bei: GRUND.x0, von: 42.2, bis: 45.2 }, { achse: 'z' as const, bei: GRUND.z0, von: 24.5, bis: 27.5 }, { achse: 'x' as const, bei: GRUND.x1, von: 2.5, bis: 5.5 },
].map((t, nr) => ({ ...t, nr }));
export const tormitte = (t: Oeffnung): Punkt => (t.achse === 'x' ? { x: t.bei, z: (t.von + t.bis) / 2 } : { x: (t.von + t.bis) / 2, z: t.bei });
/** So nah am Zaun ist man hindurch. */
const HINDURCH = MENSCH.radius + 0.35;
export const torBei = ({ x, z }: Punkt): number | null => GARTENTORE.find((t) => {
  const [quer, laengs] = t.achse === 'x' ? [x, z] : [z, x];
  return Math.abs(quer - t.bei) <= HINDURCH && laengs > t.von && laengs < t.bis;
})?.nr ?? null;

/**
 * Über die Hecke springt man, auf den Kasten zieht man sich hinauf, am Zaun kommt niemand vorbei. Der Stein ragt trocken aus dem Bach. An der
 * hohen Hecke, der Mauer mit Efeu und dem Holzstoß klettert man langsam hinauf (KLETTERN). Vom Baum zählt nur der Stamm: Man läuft unter der Krone
 * hindurch, und wer dicht dahinter steht, ist gedeckt.
 */
export type HindernisArt = 'baum' | 'hecke' | 'kasten' | 'zaun' | 'stein' | 'topf' | 'rankhecke' | 'efeumauer' | 'holzstoss';
export interface Hindernis extends Flaeche { art: HindernisArt }
/** Der Zaun ist so hoch, dass man auch von der Hecke daneben nicht hinaufspringt: Sonst balancierte man oben an allem vorbei. */
const HOEHE: Record<HindernisArt, number> = { baum: 4.6, hecke: 0.9, kasten: 1.3, zaun: 4.2, stein: 0.42, topf: 0.8, rankhecke: 3, efeumauer: 3, holzstoss: 2.3 };
/** Die Krone über dem Stamm. Daran stößt niemand, aber wer sie zeichnet und wer die Kamera führt, muss dasselbe meinen. */
export const KRONE = { radius: 2.9, unten: HOEHE.baum - 0.3, oben: HOEHE.baum + 3.9 } as const;
export const GRIFFIG: ReadonlySet<HindernisArt> = new Set(['rankhecke', 'efeumauer', 'holzstoss']);

/** Wasser, quer durch einen Streifen Garten: Darin watet man langsam. */
export const BAECHE: readonly Rechteck[] = [von(GRUND.x0, UMRISS.x0, 33.6, 37.6), von(36.6, 40.6, GRUND.z0, UMRISS.z0), von(UMRISS.x1, GRUND.x1, 14, 18)];
export const imWasser = (x: number, z: number): boolean => BAECHE.some((b) => Math.abs(x - b.x) < b.b / 2 && Math.abs(z - b.z) < b.t / 2);

/** So dick ist ein Stamm: Dahinter passt eine Figur, die stillsteht, zwei nicht. */
const STAMM = 1.3;
const STEIN = 1.3;
/** Zwei Reihen Trittsteine, versetzt, immer einen Sprung auseinander. */
const steine = (b: Rechteck): Rechteck[] => {
  const quer = b.b > b.t, breite = quer ? b.b : b.t, n = Math.floor((breite - STEIN - 1) / 2.3) + 1, ab = -((n - 1) * 2.3) / 2;
  return [0, 1].flatMap((reihe) => Array.from({ length: n - reihe }, (_, i): Rechteck => {
    const l = ab + (i + reihe / 2) * 2.3, q = reihe ? 1 : -1;
    return { x: b.x + (quer ? l : q), z: b.z + (quer ? q : l), b: STEIN, t: STEIN };
  }));
};
const RUND: ReadonlySet<HindernisArt> = new Set(['stein', 'topf', 'baum']);
export const HINDERNISSE: readonly Hindernis[] = ([
  // Links vom Haus, zum Tor unten. Es ist der kürzeste Weg, darum geht er hin und her.
  ['hecke', von(GRUND.x0, UMRISS.x0, 23.8, 24.7)], ['zaun', von(-10.6, UMRISS.x0, 31.9, 32.2)], ['rankhecke', von(GRUND.x0, -10.6, 31.4, 32.6)],
  ['zaun', von(GRUND.x0, -5, 39, 39.3)], ['holzstoss', von(-5, UMRISS.x0, 38.6, 39.7)], ['efeumauer', von(-8.8, -7.8, 39.3, GRUND.z1)], ['rankhecke', von(-13, -11.8, 39.3, GRUND.z1)],
  // Oben, von der Klappe nach links zum Tor; und von der anderen Seite, falls jemand außen herum kommt.
  ['kasten', von(46.2, 47.2, GRUND.z0, UMRISS.z0)], ['rankhecke', von(43, 44.2, GRUND.z0, UMRISS.z0)], ['zaun', von(33.1, 33.4, GRUND.z0, -5)], ['holzstoss', von(32.7, 33.8, -5, UMRISS.z0)], ['efeumauer', von(29.4, 30.4, GRUND.z0, UMRISS.z0)],
  ['rankhecke', von(8.4, 9.6, GRUND.z0, UMRISS.z0)], ['holzstoss', von(GRUND.x0, UMRISS.x0, 9.4, 10.5)],
  // Vom Mauerloch sind es nur ein paar Schritte bis zum Tor, darum geht es auch hier hin und her.
  ['zaun', von(17.8, 18.1, -11.6, UMRISS.z0)], ['rankhecke', von(17.4, 18.6, GRUND.z0, -11.6)], ['zaun', von(21.4, 21.7, GRUND.z0, -3.6)], ['efeumauer', von(21, 22.1, -3.6, UMRISS.z0)],
  // Oben, von der Klappe nach rechts.
  ['rankhecke', von(57, 58.2, GRUND.z0, UMRISS.z0)], ['zaun', von(64.2, 64.5, GRUND.z0, -5)], ['kasten', von(63.8, 64.9, -5, UMRISS.z0)], ['zaun', von(67.2, 67.5, -7, UMRISS.z0)], ['rankhecke', von(66.8, 68, GRUND.z0, -7)],
  // Rechts, vom Fenster hinauf zum Tor. Mauer und Hecke davor treffen auch, wer von oben kommt.
  ['rankhecke', von(UMRISS.x1, GRUND.x1, 22.8, 24)], ['zaun', von(73.4, GRUND.x1, 10.4, 10.7)], ['holzstoss', von(UMRISS.x1, 73.4, 10, 11.1)], ['efeumauer', von(75.6, 76.6, GRUND.z0, 10.4)], ['rankhecke', von(79.4, 80.6, GRUND.z0, 10.4)],
  ...[[-6, 27], [-11.6, 20.6], [-8, 6], [3, -8], [14, -5.6], [51.6, -9.6], [54.4, -5], [72, -9], [76.6, 26], [80, 31], [75, 38]].map(([x, z]): [HindernisArt, Rechteck] => ['topf', { x: x!, z: z!, b: 1.4, t: 1.4 }]),
  // Neben den Wegen, nie darauf: Ein Bogen zum Baum kostet Zeit, dafür schüttelt man dort die Hand ab.
  ...[[-11.8, 15.4], [-3.2, 23.2], [-12.4, 28.6], [-5, 42.4], [2.6, -4.2], [14.6, -10.4], [26.8, -8.4], [49.4, -11], [60.8, -10.8], [72.8, -11.4], [78, 12.8], [73.6, 20.4], [73, 33.6], [76.4, 43]].map(([x, z]): [HindernisArt, Rechteck] => ['baum', { x: x!, z: z!, b: STAMM, t: STAMM }]),
  ...BAECHE.flatMap(steine).map((r): [HindernisArt, Rechteck] => ['stein', r]),
] as [HindernisArt, Rechteck][]).map(([art, r], i) => ({ ...klotz(`garten-${i}`, HOEHE[art], r), art, ...(RUND.has(art) ? { rund: true } : {}), ...(GRIFFIG.has(art) ? { griffig: 1 } : {}), ...(art === 'zaun' || art === 'baum' ? { spitz: true } : {}) }));
