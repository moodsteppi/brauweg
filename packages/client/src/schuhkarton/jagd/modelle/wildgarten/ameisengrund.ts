/**
 * Der Grundriss der Ameisenstadt unter dem Harzboden, sonst nichts: Kammern, Gänge, der Harzstrom und wie hoch es wo ist. Bild (ameisenbau.ts) und Schwarm
 * (schwarm.ts) lesen beide von hier; so läuft nie eine Ameise durch eine Wand, die man sieht.
 *
 * Örtlich gezählt: die Mitte des Harzbodens ist 0, y = 0 seine Oberseite. +z zeigt zum Eingangsloch, dort steht, wer hereinkommt, und schaut nach −z. Alles ist auf
 * diesen Blick hin gelegt: vorn der Strom, in der Mitte der Platz mit der Statue, dahinter steigt die Stadt an wie ein Theater, ganz oben der Thronsaal.
 *
 *            Thronsaal
 *     Brut               Pilze
 *  W-Nische   PLATZ (Statue)   O-Nische
 *     Werkstatt          Reaktor
 *  ~~~~=~~~~~~~~~:~~~~~~~~~~=~~~~   Harzstrom, = Brücke, : Lücke für die lebende Brücke
 *     Müll     Wiese       Tor
 */
import { HARZBODEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

export type Ortname = 'platz' | 'reaktor' | 'pilz' | 'thron' | 'brut' | 'werkstatt' | 'muell' | 'wiese' | 'tor' | 'west' | 'ost';
export interface Kammer { name: Ortname; x: number; z: number; r: number; y: number }
const TIEF = -HARZBODEN.tief;
export const KAMMERN: readonly Kammer[] = [
  { name: 'platz', x: 0, z: -1.55, r: 1.42, y: TIEF + 0.3 },
  { name: 'reaktor', x: 2.85, z: -0.75, r: 0.92, y: TIEF + 0.95 },
  { name: 'pilz', x: 2.45, z: -3.15, r: 0.95, y: TIEF + 1.35 },
  { name: 'thron', x: 0, z: -4.2, r: 0.88, y: TIEF + 1.75 },
  { name: 'brut', x: -2.45, z: -3.1, r: 0.92, y: TIEF + 1.35 },
  { name: 'werkstatt', x: -2.9, z: -0.75, r: 0.88, y: TIEF + 0.95 },
  { name: 'muell', x: -2.9, z: 2.55, r: 0.76, y: TIEF + 1.1 },
  { name: 'wiese', x: 0.05, z: 2.5, r: 0.98, y: TIEF + 0.75 },
  { name: 'tor', x: 2.95, z: 2.5, r: 0.78, y: TIEF + 1.2 },
  { name: 'west', x: -4.35, z: -1.95, r: 0.44, y: TIEF + 2 },
  { name: 'ost', x: 4.35, z: -2.05, r: 0.44, y: TIEF + 2 },
];
export const kammer = (name: Ortname): Kammer => KAMMERN.find((k) => k.name === name)!;

type Zug = readonly (readonly [x: number, z: number])[];
interface Gang { r: number; zug: Zug }
/** Gänge: Punktreihen, halb so breit. Sie hören in den Kammern auf. */
export const GAENGE: readonly Gang[] = [
  { r: 0.26, zug: [[1.1, -1.2], [1.6, -0.85], [2.2, -0.75]] },
  { r: 0.24, zug: [[1, -2.3], [1.5, -2.55], [1.8, -2.9]] },
  { r: 0.24, zug: [[-0.85, -2.6], [-0.95, -3.15], [-0.5, -3.65]] }, { r: 0.24, zug: [[0.85, -2.6], [0.95, -3.15], [0.5, -3.65]] },
  { r: 0.24, zug: [[-1, -2.3], [-1.5, -2.55], [-1.8, -2.8]] },
  { r: 0.26, zug: [[-1.1, -1.2], [-1.6, -0.85], [-2.2, -0.75]] },
  { r: 0.19, zug: [[2.85, -1.5], [3.15, -1.95], [2.8, -2.4]] }, { r: 0.19, zug: [[-2.9, -1.5], [-3.2, -1.95], [-2.8, -2.4]] },
  { r: 0.18, zug: [[1.8, -3.7], [1.3, -4.15], [0.7, -4.25]] }, { r: 0.18, zug: [[-1.8, -3.7], [-1.3, -4.15], [-0.7, -4.25]] },
  { r: 0.17, zug: [[-3.1, -2.6], [-3.7, -2.45], [-4.2, -2.1]] }, { r: 0.17, zug: [[3.1, -2.65], [3.7, -2.5], [4.2, -2.2]] },
  { r: 0.17, zug: [[-3.4, -1.2], [-3.95, -1.3], [-4.3, -1.7]] }, { r: 0.17, zug: [[3.45, -1.2], [3.95, -1.35], [4.3, -1.8]] },
  // Über die festen Brücken und zum Kai der Wiese.
  { r: 0.22, zug: [[-2.75, 0], [-2.55, 0.5], [-2.55, 1.35], [-2.8, 2]] }, { r: 0.22, zug: [[3.05, 0], [3.2, 0.5], [3.2, 1.4], [3, 2]] },
  { r: 0.2, zug: [[-2.3, 2.6], [-1.6, 2.75], [-0.8, 2.6]] },
  { r: 0.34, zug: [[0, 1.75], [0, 1.02]] }, { r: 0.34, zug: [[0, -0.3], [0, 0]] },
];
/** Der Harzstrom, quer durch die Stadt; an beiden Enden verschwindet er im Fels. */
export const STROM = { r: 0.35, spiegel: TIEF + 0.12, zug: [[-5.7, 1.5], [-4.2, 1.15], [-2.55, 0.92], [-1.1, 0.6], [0, 0.5], [1.3, 0.62], [3.2, 0.95], [4.4, 1.25], [5.7, 1.5]] as Zug } as const;
/** Hier fehlt eine Brücke; baut keine Ameise eine, geht es nur weit außen herum. Von Ufer zu Ufer, längs z. */
export const LUECKE = { x: 0, b: 0.36, z0: 0.12, z1: 0.9 } as const;
/** Die beiden festen: je ein flacher Bogen. */
export const BRUECKEN = [{ x: -2.55, z: 0.92, l: 0.95, b: 0.4 }, { x: 3.2, z: 0.95, l: 0.95, b: 0.4 }] as const;
/** Worum man herumlaufen muss. */
export const STATUE = { x: 0, z: -1.7, r: 0.5 } as const;
export const FEST: readonly { x: number; z: number; r: number }[] = [
  STATUE, { x: 2.95, z: -0.85, r: 0.36 }, { x: 0, z: -4.45, r: 0.4 }, { x: -3.15, z: -0.85, r: 0.25 }, { x: 3.2, z: 2.85, r: 0.16 },
  { x: 2.35, z: -3.45, r: 0.2 }, { x: 2.9, z: -3.05, r: 0.17 }, { x: 2.1, z: -2.85, r: 0.15 }, { x: -3.1, z: 2.75, r: 0.26 },
];
/** Der Tautropfen fährt vom Tor bis unter den Rand des Harzes. */
export const AUFZUG = { x: 3.2, z: 2.85, unten: TIEF + 1.35, oben: -0.55, halt: 2.2, faehrt: 3.2 } as const;
/** Glasröhren, in denen sie sausen: vom Reaktor zur Brut mit Honig, aus der Werkstatt zum Thron. */
export const ROEHREN: readonly { von: Ortname; nach: Ortname; dauer: number; punkte: readonly (readonly [number, number, number])[] }[] = [
  { von: 'reaktor', nach: 'brut', dauer: 3.6, punkte: [[3.45, -3.5, -0.35], [3.75, -2.6, -0.8], [3.95, -1.75, -2.2], [3.1, -1.2, -4], [1.2, -0.95, -5], [-1.2, -0.95, -5], [-2.7, -1.3, -4.3], [-3.1, -2.2, -3.75], [-2.95, -3.15, -3.55]] },
];
/** Hier taucht Futter auf. */
export const FUTTERSTELLEN: readonly { x: number; z: number }[] = [{ x: 0.42, z: 2.85 }, { x: -4.4, z: -1.95 }, { x: 4.4, z: -2.05 }, { x: -0.4, z: 2.95 }, { x: 4.4, z: -2.05 }, { x: -4.4, z: -1.95 }];
/** Weiter als bis hier reicht der Hohlraum nicht. */
export const HOEHLE = { r: 5.25, decke: -0.34 } as const;

// ---------------------------------------------------------------- Rechnen

const zurStrecke = (x: number, z: number, a: readonly [number, number], b: readonly [number, number]): readonly [abstand: number, t: number] => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
};
const zumZug = (x: number, z: number, zug: Zug): number => { let d = Infinity; for (let i = 1; i < zug.length; i++) d = Math.min(d, zurStrecke(x, z, zug[i - 1]!, zug[i]!)[0]); return d; };
/** Weiche Vereinigung: Gang und Kammer gehen ineinander über, wie gegraben. */
const weich = (a: number, b: number, k: number): number => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - (h * h * k) / 4; };
/** Von Hand gegraben, nicht gezirkelt. */
const krumm = (x: number, z: number): number => 0.035 * Math.sin(x * 3.7 + z * 1.9) + 0.025 * Math.sin(z * 5.3 - x * 2.6 + 1.3);
/** Unter 0: Hier ist ausgegraben, ohne den Strom. */
export function grabung(x: number, z: number): number {
  let d = Infinity;
  for (const k of KAMMERN) d = weich(d, Math.hypot(x - k.x, z - k.z) - k.r, 0.16);
  for (const g of GAENGE) d = weich(d, zumZug(x, z, g.zug) - g.r, 0.16);
  return d + krumm(x, z);
}
export const imStrom = (x: number, z: number): number => zumZug(x, z, STROM.zug) - STROM.r + krumm(z * 1.3, x) * 0.7;
/** Unter 0: ausgegraben, der Strom gehört dazu. */
export const hohl = (x: number, z: number): number => Math.min(grabung(x, z), imStrom(x, z));

/** Die Höhen der Gänge ergeben sich aus den Kammern, die sie verbinden: Das Nähere zählt mehr. */
const STUETZEN: readonly { x: number; z: number; y: number; r: number }[] = [
  ...KAMMERN, { x: 0, z: 0, y: TIEF + 0.32, r: 0.4 }, { x: 0, z: 1.05, y: TIEF + 0.36, r: 0.35 },
  ...BRUECKEN.flatMap(({ x, z }) => [{ x, z: z - 0.55, y: TIEF + 0.62, r: 0.2 }, { x, z: z + 0.55, y: TIEF + 0.62, r: 0.2 }]),
];
export function boden(x: number, z: number): number {
  let s = 0, w = 0;
  for (const k of STUETZEN) { const d = Math.max(0, Math.hypot(x - k.x, z - k.z) - k.r * 0.8); if (d === 0) return k.y; const g = 1 / (d * d * d); s += k.y * g; w += g; }
  return s / w;
}
/** Oberkante der Erde zwischen den Kammern: Sie steigt nach außen an. */
export const erde = (x: number, z: number): number => { const q = x * x + (z + 0.6) * (z + 0.6); return TIEF + 0.98 + q * 0.062 + krumm(x * 0.7, z * 0.8) * 1.6; };
/** Worauf eine Ameise hier steht. Auf den festen Brücken ist das der Bogen. */
export function trittHoehe(x: number, z: number): number {
  for (const b of BRUECKEN) { const t = (z - b.z) / (b.l / 2); if (Math.abs(x - b.x) < b.b / 2 + 0.05 && Math.abs(t) < 1) { const rand = boden(b.x, b.z + (t < 0 ? -1 : 1) * b.l / 2); return rand + 0.16 * (1 - t * t); } }
  if (Math.abs(x - LUECKE.x) < LUECKE.b / 2 + 0.05 && z > LUECKE.z0 && z < LUECKE.z1) { const t = (z - LUECKE.z0) / (LUECKE.z1 - LUECKE.z0); return TIEF + 0.33 - 0.09 * 4 * t * (1 - t); }
  return boden(x, z);
}
