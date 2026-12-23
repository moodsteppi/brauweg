/**
 * Grundriss, Kollision Kreis gegen Rechteck und Sichtlinie. Reine Rechnung; der Client benutzt dieselben
 * Funktionen für die Vorhersage der eigenen Figur.
 *
 * Zimmer 1 liegt bei x 0 bis 6, Zimmer 2 bei 6 bis 12, Zimmer 3 bei 12 bis 18, z jeweils 0 bis 5.
 * Außenwände stehen außerhalb dieser Fläche, Zwischenwände mittig auf x = 6 und x = 12.
 */
import type { Aufenthalt, MenschId, MoebelArt, Punkt, Rechteck, Viertel, Zimmer } from './typen.js';
import { MOEBEL } from './werte.js';

export const HAUS = {
  zimmerBreite: 6, tiefe: 5, wandHoehe: 3, wandStaerke: 0.15, boden: 0.2,
  /** Öffnung in jeder Zwischenwand: von z bis z, und ihre Höhe. */
  tuer: { von: 1.9, bis: 3.1, h: 2.1 },
} as const;

/** Schreibtischfläche, Höhe 0. */
export const TISCH = { x0: -11, x1: 29, z0: -8, z1: 16 } as const;

export interface Grenzen { x0: number; x1: number; z0: number; z1: number }
/** Ein Rechteck, das im Weg steht. `id` nennt das Möbel, sonst ist es Wand oder Deckung. */
export interface Hindernis extends Rechteck { h: number; id?: number }
export interface Umfeld { grenzen: Grenzen; hindernisse: Hindernis[] }

/**
 * Deckung auf dem Schreibtisch (Tasse, Bücher, Lampe, Radiergummi, Stifte). baueTisch gibt genau diese
 * Liste als `deckung` zurück, damit Anblick und Kollision nicht auseinanderlaufen.
 */
export const DECKUNG: readonly (Hindernis & { art: string })[] = [
  { art: 'tasse', x: -5, z: 5.5, b: 2.4, t: 2.4, h: 2.6 },
  { art: 'buecher', x: 23.5, z: 4, b: 4, t: 3, h: 1.6 },
  { art: 'lampe', x: -7, z: -3, b: 2.6, t: 2.6, h: 6 },
  { art: 'radiergummi', x: 4, z: 9.5, b: 2.2, t: 1.1, h: 0.8 },
  { art: 'stifte', x: 14.5, z: 11, b: 4.5, t: 0.8, h: 0.6 },
  { art: 'notizblock', x: 21, z: 12, b: 3, t: 3, h: 0.7 },
];

export const zimmerBei = (x: number): Zimmer => (x < HAUS.zimmerBreite ? 1 : x < 2 * HAUS.zimmerBreite ? 2 : 3);
export const zimmerMitte = (z: Zimmer): Punkt => ({ x: (z - 0.5) * HAUS.zimmerBreite, z: HAUS.tiefe / 2 });
export const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** Grundfläche eines Möbels samt Drehung. */
export function grundflaeche(moebel: { art: MoebelArt; x: number; z: number; viertel: Viertel }): Rechteck {
  const w = MOEBEL[moebel.art];
  return moebel.viertel % 2 === 1
    ? { x: moebel.x, z: moebel.z, b: w.t, t: w.b }
    : { x: moebel.x, z: moebel.z, b: w.b, t: w.t };
}

export const hausGrenzen = (zimmer: Zimmer): Grenzen => ({ x0: 0, x1: zimmer * HAUS.zimmerBreite, z0: 0, z1: HAUS.tiefe });

/** Zwischenwände der offenen Zimmer, jeweils mit Tür in der Mitte. */
export function innenwaende(zimmer: Zimmer): Hindernis[] {
  const { von, bis } = HAUS.tuer;
  const waende: Hindernis[] = [];
  for (let i = 1; i < zimmer; i++) {
    const x = i * HAUS.zimmerBreite;
    waende.push({ x, z: von / 2, b: HAUS.wandStaerke, t: von, h: HAUS.wandHoehe });
    waende.push({ x, z: (bis + HAUS.tiefe) / 2, b: HAUS.wandStaerke, t: HAUS.tiefe - bis, h: HAUS.wandHoehe });
  }
  return waende;
}

/** Das Mindeste, was ein Möbel für die Kollision haben muss; Moebel und MoebelSicht erfüllen es beide. */
export interface Koerper {
  id: number; art: MoebelArt; x: number; y: number; z: number; viertel: Viertel;
  getragenVon: MenschId | null; inDerHand: boolean;
}

export function moebelHindernisse(moebel: readonly Koerper[], ohne: number | null = null): Hindernis[] {
  return moebel
    // Gestapeltes steht auf einem anderen Möbel, das schon im Weg ist.
    .filter((k) => MOEBEL[k.art].fest && k.id !== ohne && k.getragenVon === null && !k.inDerHand && k.y < 0.05)
    .map((k) => ({ ...grundflaeche(k), h: MOEBEL[k.art].h, id: k.id }));
}

/** Alles, was einer Figur an ihrem Aufenthaltsort im Weg steht. `ohne`: das Möbel, das sie selbst zieht. */
export function umfeldFuer(ort: Aufenthalt, zimmer: Zimmer, moebel: readonly Koerper[], ohne: number | null = null): Umfeld {
  if (ort === 'haus') {
    return { grenzen: hausGrenzen(zimmer), hindernisse: [...innenwaende(zimmer), ...moebelHindernisse(moebel, ohne)] };
  }
  const breite = zimmer * HAUS.zimmerBreite + 2 * HAUS.wandStaerke;
  const haus: Hindernis = { x: (zimmer * HAUS.zimmerBreite) / 2, z: HAUS.tiefe / 2, b: breite, t: HAUS.tiefe + 2 * HAUS.wandStaerke, h: HAUS.wandHoehe };
  return { grenzen: { ...TISCH }, hindernisse: [haus, ...DECKUNG] };
}

/**
 * Schiebt einen Kreis aus einem Rechteck heraus. null = berührt es nicht. Liegt die Mitte schon darin
 * (ein Geschenk fiel der Figur auf den Kopf) oder genau auf der Kante, geht es über die nächste Kante hinaus.
 * Die Kante gehört mit zum Innen: Von dort hat der Weg nach außen keine Länge, und durch null geteilt käme NaN heraus.
 */
export function kreisGegenRechteck(x: number, z: number, r: number, k: Rechteck): Punkt | null {
  const x0 = k.x - k.b / 2, x1 = k.x + k.b / 2, z0 = k.z - k.t / 2, z1 = k.z + k.t / 2;
  if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
    const wege = [x - x0, x1 - x, z - z0, z1 - z];
    const i = wege.indexOf(Math.min(...wege));
    return i === 0 ? { x: x0 - r, z } : i === 1 ? { x: x1 + r, z } : i === 2 ? { x, z: z0 - r } : { x, z: z1 + r };
  }
  const nx = klemme(x, x0, x1), nz = klemme(z, z0, z1);
  const dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
  if (d >= r) return null;
  return { x: nx + (dx / d) * r, z: nz + (dz / d) * r };
}

export const beruehrt = (x: number, z: number, r: number, k: Rechteck): boolean => {
  const p = kreisGegenRechteck(x, z, r, k);
  // Ein Tausendstel Spiel, sonst gilt eine gerade herausgeschobene Figur durch Rundung weiter als drin.
  return p !== null && Math.hypot(p.x - x, p.z - z) > 1e-3;
};

export const ueberlappen = (a: Rechteck, b: Rechteck): boolean =>
  Math.abs(a.x - b.x) < (a.b + b.b) / 2 - 1e-6 && Math.abs(a.z - b.z) < (a.t + b.t) / 2 - 1e-6;

/** Schneidet die Strecke a–b das Rechteck? (Verfahren nach Liang und Barsky) */
export function streckeTrifft(a: Punkt, b: Punkt, k: Rechteck): boolean {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dz = b.z - a.z;
  const kanten: [number, number][] = [
    [-dx, a.x - (k.x - k.b / 2)], [dx, k.x + k.b / 2 - a.x],
    [-dz, a.z - (k.z - k.t / 2)], [dz, k.z + k.t / 2 - a.z],
  ];
  for (const [p, q] of kanten) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}

/** Freie Sicht zwischen zwei Punkten in Augenhöhe: Nur was höher als `augen` ist, verdeckt. */
export const sichtFrei = (a: Punkt, b: Punkt, hindernisse: readonly Hindernis[], augen = 0.9): boolean =>
  !hindernisse.some((k) => k.h > augen && streckeTrifft(a, b, k));
