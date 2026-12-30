/**
 * Die acht Figuren. Maße in Hausmetern, Farben aus der gemeinsamen Farbreihe.
 *
 * Man soll sie auch ohne Farbe auseinanderhalten: 0 ist lang und dünn mit hoher Haartolle, 1 ist klein und
 * rund mit zwei Haarknoten, 2 steckt in einem glockigen Mantel unter einer großen Zipfelmütze, 3 trägt
 * Regenmantel und Südwester, 4 ist zierlich unter einer dicken Lockenwolke mit Haarband, 5 ist ein Pinguin im
 * Frack, mit Fliege und dicken Ohrenschützern, 6 steckt in einem Dino-Kostüm mit Zacken und dickem Schwanz, 7 kocht, mit
 * Halstuch, Schürze und hoher, bauschiger Mütze. Von oben, wie das Alien sie sieht, zählen vor allem Tolle, Knoten, Mütze,
 * die hinten lange Krempe, die Locken, zwischen den Ohrenschützern der Schnabel, die Zackenreihe, die in den Schwanz
 * übergeht, und das große weiße Rund der Kochmütze.
 *
 * Die Leitfarben folgen SKINFARBE im Client: 0 Blaugrau, 1 Terrakotta, 2 Blattgrün, 3 Senf, 4 Flieder, 5 Rosa,
 * 6 Türkis, 7 Königsblau.
 */
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

export type FigurNummer = SkinId;
export type Kopfschmuck = 'tolle' | 'knoten' | 'muetze' | 'suedwester' | 'locken' | 'pinguin' | 'dino' | 'kochmuetze';

export interface Koerperbau {
  /** Höhe der Hüfte über der Sohle. */
  bein: number;
  /** Abstand der Beine von der Mitte. */
  huefte: number;
  beinDicke: number;
  schuh: readonly [breit: number, hoch: number, lang: number];
  /** Länge vom Becken bis zu den Schultern. */
  rumpf: number;
  /** Radius über die Länge des Rumpfs: `[anteil, radius]`. */
  profil: readonly (readonly [number, number])[];
  /** Tiefe des Rumpfs im Verhältnis zur Breite. */
  tiefe: number;
  /** Wie weit der Rumpf unter die Hüfte reicht, in Metern. */
  boden: number;
  hals: number;
  schulter: number;
  arm: number;
  armDicke: number;
  hand: number;
  kopf: readonly [number, number, number];
  schmuck: Kopfschmuck;
  farben: {
    haut: string; hautDunkel: string; wange: string; haar: string;
    oben: string; saum: string; hose: string; schuh: string; akzent: string;
  };
  /** Eigenart: wie stark sie wippt, wie schnell sie atmet und schaut. */
  schwung: number;
  takt: number;
  /** Wie weit sie sich bei jedem Schritt zur Seite wiegt, in Bogenmaß. Dazu hält sie die Arme ab. */
  watschelt?: number;
}

/** Höhe des Knöchels über der Sohle; dort endet der Beinschlauch. */
export const knoechel = (bau: Koerperbau): number => bau.schuh[1] * 1.25;
/** Länge des Beinschlauchs von der Hüfte bis zum Knöchel. */
export const beinlaenge = (bau: Koerperbau): number => bau.bein * 0.985 - knoechel(bau);

export const FIGUREN: Record<FigurNummer, Koerperbau> = {
  0: {
    bein: 0.39, huefte: 0.055, beinDicke: 0.036, schuh: [0.05, 0.042, 0.092],
    rumpf: 0.24, profil: [[0, 0.092], [0.3, 0.086], [0.75, 0.1], [0.95, 0.078], [1, 0.05]], tiefe: 0.8, boden: 0.05,
    hals: 0.055, schulter: 0.092, arm: 0.36, armDicke: 0.032, hand: 0.05,
    kopf: [0.152, 0.186, 0.158], schmuck: 'tolle',
    farben: {
      haut: '#f2cda6', hautDunkel: '#dba67c', wange: '#e79a83', haar: '#5b3a2c',
      oben: '#5f97a8', saum: '#5f97a8', hose: '#2d3a4a', schuh: '#fbf7ec', akzent: '#dba63c',
    },
    schwung: 0.85, takt: 0.9,
  },
  1: {
    bein: 0.205, huefte: 0.088, beinDicke: 0.047, schuh: [0.062, 0.05, 0.095],
    rumpf: 0.27, profil: [[0, 0.17], [0.22, 0.222], [0.5, 0.232], [0.78, 0.185], [1, 0.1]], tiefe: 0.94, boden: 0.085,
    hals: 0, schulter: 0.165, arm: 0.27, armDicke: 0.042, hand: 0.056,
    kopf: [0.218, 0.186, 0.2], schmuck: 'knoten',
    farben: {
      haut: '#c98f66', hautDunkel: '#a96f4a', wange: '#c2604f', haar: '#3a2233',
      oben: '#c2604f', saum: '#fbf7ec', hose: '#7a3358', schuh: '#dba63c', akzent: '#fbf7ec',
    },
    schwung: 1.3, takt: 1.15,
  },
  2: {
    bein: 0.25, huefte: 0.07, beinDicke: 0.04, schuh: [0.056, 0.046, 0.094],
    rumpf: 0.28, profil: [[0, 0.198], [0.12, 0.196], [0.5, 0.15], [0.85, 0.108], [1, 0.07]], tiefe: 0.9, boden: 0.04,
    hals: 0.015, schulter: 0.105, arm: 0.3, armDicke: 0.044, hand: 0.052,
    kopf: [0.188, 0.178, 0.182], schmuck: 'muetze',
    farben: {
      haut: '#f0c39c', hautDunkel: '#d79a73', wange: '#e08f7c', haar: '#c2703a',
      oben: '#6f9c62', saum: '#fbf7ec', hose: '#4a3a34', schuh: '#7a3358', akzent: '#a9cf8f',
    },
    schwung: 1, takt: 1,
  },
  3: {
    bein: 0.29, huefte: 0.078, beinDicke: 0.045, schuh: [0.06, 0.05, 0.098],
    rumpf: 0.285, profil: [[0, 0.196], [0.15, 0.194], [0.5, 0.18], [0.82, 0.146], [1, 0.085]], tiefe: 0.88, boden: 0.045,
    hals: 0.005, schulter: 0.135, arm: 0.31, armDicke: 0.046, hand: 0.053,
    kopf: [0.186, 0.18, 0.18], schmuck: 'suedwester',
    farben: {
      haut: '#e6b387', hautDunkel: '#c78c60', wange: '#d9806a', haar: '#4a3230',
      oben: '#dba63c', saum: '#b57a1f', hose: '#3a4a58', schuh: '#3f6b78', akzent: '#3f6b78',
    },
    schwung: 1.1, takt: 0.95,
  },
  4: {
    bein: 0.31, huefte: 0.058, beinDicke: 0.041, schuh: [0.05, 0.043, 0.088],
    rumpf: 0.22, profil: [[0, 0.112], [0.3, 0.106], [0.75, 0.1], [0.95, 0.078], [1, 0.05]], tiefe: 0.84, boden: 0.055,
    hals: 0.02, schulter: 0.092, arm: 0.295, armDicke: 0.034, hand: 0.048,
    kopf: [0.17, 0.17, 0.166], schmuck: 'locken',
    farben: {
      haut: '#ab7350', hautDunkel: '#8a5638', wange: '#c2604f', haar: '#4d3034',
      oben: '#fbf7ec', saum: '#fbf7ec', hose: '#9385d6', schuh: '#c2604f', akzent: '#b3a4f5',
    },
    schwung: 0.95, takt: 1.1,
  },
  5: {
    bein: 0.215, huefte: 0.085, beinDicke: 0.036, schuh: [0.066, 0.036, 0.086],
    rumpf: 0.33, profil: [[0, 0.19], [0.2, 0.218], [0.5, 0.206], [0.8, 0.16], [1, 0.12]], tiefe: 0.92, boden: 0.08,
    hals: -0.02, schulter: 0.14, arm: 0.28, armDicke: 0.056, hand: 0.045,
    kopf: [0.186, 0.176, 0.184], schmuck: 'pinguin',
    farben: {
      haut: '#fbf7ec', hautDunkel: '#f08a24', wange: '#f291b2', haar: '#4e5a78',
      oben: '#4e5a78', saum: '#fbf7ec', hose: '#f08a24', schuh: '#f08a24', akzent: '#f07ba6',
    },
    schwung: 1.2, takt: 1.05, watschelt: 0.17,
  },
  6: {
    bein: 0.225, huefte: 0.084, beinDicke: 0.052, schuh: [0.065, 0.05, 0.088],
    rumpf: 0.285, profil: [[0, 0.162], [0.22, 0.19], [0.5, 0.18], [0.8, 0.138], [1, 0.1]], tiefe: 0.94, boden: 0.075,
    hals: -0.005, schulter: 0.13, arm: 0.275, armDicke: 0.045, hand: 0.05,
    kopf: [0.188, 0.178, 0.18], schmuck: 'dino',
    farben: {
      haut: '#f4d0ac', hautDunkel: '#dda981', wange: '#ea9684', haar: '#8a5230',
      oben: '#34c3ae', saum: '#f6efc4', hose: '#34c3ae', schuh: '#1f9786', akzent: '#ffc94d',
    },
    schwung: 1.25, takt: 1.1,
  },
  7: {
    bein: 0.27, huefte: 0.074, beinDicke: 0.043, schuh: [0.056, 0.046, 0.094],
    rumpf: 0.265, profil: [[0, 0.16], [0.2, 0.172], [0.5, 0.162], [0.82, 0.128], [1, 0.08]], tiefe: 0.9, boden: 0.06,
    hals: 0.005, schulter: 0.122, arm: 0.295, armDicke: 0.042, hand: 0.051,
    kopf: [0.18, 0.172, 0.174], schmuck: 'kochmuetze',
    farben: {
      haut: '#a26b48', hautDunkel: '#824e31', wange: '#c2604f', haar: '#33232a',
      oben: '#fbf7ec', saum: '#fbf7ec', hose: '#3b4353', schuh: '#c2604f', akzent: '#3651c4',
    },
    schwung: 1.05, takt: 1,
  },
};
