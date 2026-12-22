// Gemeinsame Schnittstelle für alles, was die Stadt belebt: Gebüsch, Tiere, Apokalypse (Absprache: docs/RAID-UMWELT.md).
// Jeder Teil ist reines Bild – keine Kollision, keine Spielregel, nichts geht über das Netz. Deshalb müssen feste Plätze aus der
// Lage gerechnet werden (h2/rauschen unten, nie Math.random), sonst sehen zwei Spieler nebeneinander verschiedene Büsche.
import type * as THREE from 'three';
import type { Grundrisse } from '../../../../raid-kern/src/kollision.ts';

/** Daten-Koordinaten: x Ost, y Nord, Höhe in m. In three: (x, höhe, −y). */
export interface UmweltKontext {
  /** Bodenklasse (4/10 Gras, 1 Fahrbahn, 2 Gehweg, 7 Parkplatz, 11 Platz …), −1 solange die Kachel fehlt */
  klasse(x: number, y: number): number;
  /** Boden samt Treppen und Stufen */
  hoehe(x: number, y: number): number;
  /** hier soll nichts wachsen (Treppen, Freitreppen, Vorhallen, in und an Häusern) */
  frei(x: number, y: number): boolean;
  /** Hauswände (kanten, oben, boden), Sichtlinien, Dächer – nur lesen */
  welt: Grundrisse;
  handy: boolean;
  /** 0 Tag … 1 Nacht */
  nacht: { value: number };
  /** Baumstandorte [x, y] und Mülleimer [x, y, Höhe] */
  baeume: number[][];
  muelleimer: number[][];
}

export type StoererArt = 'ich' | 'spieler' | 'zombie' | 'auto';
export interface Stoerer { x: number; y: number; z: number; art: StoererArt; /** m/s, wo bekannt */ tempo?: number }

export interface UmweltBild {
  dt: number;
  /** laufende Sekunden (Wind, Flügelschlag); im Aufnahmemodus die angehaltene Uhr */
  zeit: number;
  kamera: THREE.PerspectiveCamera;
  /** Kamera in Daten-Koordinaten */
  kx: number; ky: number; kh: number;
  /** alles, was sich in der Nähe bewegt und Tiere aufscheucht */
  stoerer: Stoerer[];
  /** Schüsse (stärke 1) und Explosionen (stärke 3) seit dem letzten Bild */
  knalle: { x: number; y: number; staerke: number }[];
}

export interface UmweltTeil {
  readonly gruppe: THREE.Group;
  /** jedes Bild; teures Neusetzen selbst drosseln und über Bilder verteilen */
  aktualisieren(b: UmweltBild): void;
}

/** fester Zufall 0…1 aus der Lage, überall gleich */
export const h2 = (x: number, y: number) => { let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** weiches Wertrauschen 0…1 mit Maschenweite s in m */
export const rauschen = (x: number, y: number, s: number) => {
  const fx = x / s, fy = y / s, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
};
