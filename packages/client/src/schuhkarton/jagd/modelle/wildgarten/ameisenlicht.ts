/**
 * Das Licht der Ameisenstadt, einmal beim Bauen ausgerechnet wie in Tropfstadt (stadt/licht.ts): Ein Raumgitter hält je Zelle, wie viel Lampenlicht dort ankommt. Darin
 * getrennt liegt das Gold der Krone (vierter Wert), denn das pulsiert und wird bei Alarm heller, während die Lampen bleiben.
 */
import { Data3DTexture, LinearFilter, RGBAFormat, type Texture } from 'three';

import { AUFZUG, boden, BRUECKEN, erde, hohl, STATUE, trittHoehe } from './ameisengrund';

type Ton = readonly [number, number, number];
export const TON = {
  gold: [1, 0.74, 0.3], bernstein: [1, 0.62, 0.22], cyan: [0.25, 0.95, 1], violett: [0.72, 0.38, 1], rosa: [1, 0.4, 0.75], waerme: [1, 0.45, 0.16], blau: [0.3, 0.58, 1], gruen: [0.55, 1, 0.3], rot: [1, 0.26, 0.2], mond: [0.62, 0.74, 1],
} as const satisfies Record<string, Ton>;
/** `art`: wie sie aussieht (ameisenbau.ts); ohne steht dort etwas anderes, das leuchtet. `h`: so hoch über dem Boden. */
export interface Leuchte { x: number; z: number; h: number; ton: keyof typeof TON; kraft: number; weite: number; art?: 'stiel' | 'waerme' | 'wuchs' }
export const LEUCHTEN: readonly Leuchte[] = [
  // Der Platz: vier Laternen, sonst gehört er der Krone.
  ...[[0.92, -0.72], [0.84, -2.42], [-0.86, -2.4], [-1, -1.5]].map(([x, z]): Leuchte => ({ x: x!, z: z!, h: 0.46, ton: 'mond', kraft: 0.34, weite: 1.2, art: 'stiel' })),
  // Reaktor.
  { x: 2.42, z: -0.85, h: 0.45, ton: 'bernstein', kraft: 1.25, weite: 2.4 }, { x: 1.8, z: -0.25, h: 0.4, ton: 'cyan', kraft: 0.3, weite: 0.9, art: 'stiel' },
  // Pilze.
  { x: 1.72, z: -3.3, h: 0.72, ton: 'violett', kraft: 0.42, weite: 1.7, art: 'wuchs' }, { x: 2.34, z: -3.5, h: 0.72, ton: 'violett', kraft: 0.42, weite: 1.7, art: 'wuchs' }, { x: 2.25, z: -2.65, h: 0.68, ton: 'rosa', kraft: 0.4, weite: 1.5, art: 'wuchs' },
  // Thron.
  { x: -0.51, z: -4.35, h: 0.6, ton: 'gold', kraft: 0.6, weite: 1.6, art: 'stiel' }, { x: 0.51, z: -4.35, h: 0.6, ton: 'gold', kraft: 0.6, weite: 1.6, art: 'stiel' }, { x: 0, z: -4.75, h: 0.9, ton: 'rosa', kraft: 0.6, weite: 1.8 },
  // Brut.
  { x: -1.72, z: -3.45, h: 0.62, ton: 'waerme', kraft: 0.62, weite: 1.6, art: 'waerme' }, { x: -2.34, z: -3.35, h: 0.62, ton: 'waerme', kraft: 0.62, weite: 1.6, art: 'waerme' }, { x: -2.05, z: -2.7, h: 0.62, ton: 'waerme', kraft: 0.5, weite: 1.5, art: 'waerme' },
  // Werkstatt.
  { x: -2.71, z: -0.95, h: 0.7, ton: 'blau', kraft: 1.1, weite: 2 }, { x: -1.93, z: -0.35, h: 0.45, ton: 'cyan', kraft: 0.45, weite: 1.2, art: 'stiel' },
  // Müll, Wiese, Tor.
  { x: -2.54, z: 2.75, h: 0.4, ton: 'gruen', kraft: 1, weite: 1.7 }, { x: -1.97, z: 2.1, h: 0.4, ton: 'gruen', kraft: 0.3, weite: 1, art: 'stiel' },
  { x: 0.61, z: 2.3, h: 0.45, ton: 'mond', kraft: 0.6, weite: 1.7, art: 'stiel' }, { x: -0.57, z: 2.75, h: 0.45, ton: 'mond', kraft: 0.6, weite: 1.7, art: 'stiel' },
  { x: 2.01, z: 2.2, h: 0.45, ton: 'rot', kraft: 0.7, weite: 1.4, art: 'stiel' }, { x: 2.13, z: 3, h: 0.45, ton: 'rot', kraft: 0.6, weite: 1.4, art: 'stiel' }, { x: AUFZUG.x, z: AUFZUG.z, h: 0.4, ton: 'cyan', kraft: 0.7, weite: 1.5 },
  // Nischen und Gänge.
  { x: -3.69, z: -1.75, h: 0.35, ton: 'cyan', kraft: 0.6, weite: 1.2, art: 'stiel' }, { x: 3.69, z: -1.85, h: 0.35, ton: 'cyan', kraft: 0.6, weite: 1.2, art: 'stiel' },
  ...[[-1.27, -0.62], [1.23, -0.62], [1.16, -2.75], [-1.16, -2.75], [-1.27, 2.95], [2.71, -1.95], [-2.75, -1.95]].map(([x, z]): Leuchte => ({ x: x!, z: z!, h: 0.3, ton: 'bernstein', kraft: 0.42, weite: 1.1 })),
  ...BRUECKEN.map(({ x, z }): Leuchte => ({ x, z, h: 0.3, ton: 'cyan', kraft: 0.4, weite: 1 })),
  // Der Harzstrom glüht von unten.
  ...[[-3.53, 1.15], [-2.71, 1], [-1.48, 0.76], [-0.74, 0.58], [0.66, 0.56], [1.48, 0.7], [2.05, 0.82], [3.44, 1.2]].map(([x, z]): Leuchte => ({ x: x!, z: z!, h: 0.12, ton: 'bernstein', kraft: 0.6, weite: 1.25 })),
];
/** Wo die Krone leuchtet. */
export const KRONENLICHT = { x: STATUE.x, y: -1.05, z: STATUE.z + 0.1 } as const;

const ZELLE = 0.25;
export const LICHTAB = [-5.75, -4.95, -5.75] as const;
const ZAHL = [46, 20, 46] as const;
export const LICHTMASS = ZAHL.map((n) => n * ZELLE) as [number, number, number];
/** Heller geht nicht hinein. */
export const LICHTSPITZE = 2.4;

export interface Lichtraum { bild: Texture; /** Lampenlicht und Gold an einer Stelle, für das, was die Grafikkarte nicht selbst nachsieht. */ bei(x: number, y: number, z: number, ziel: Float32Array | number[], ab: number): void }
export function backeLicht(): Lichtraum {
  const [nx, ny, nz] = ZAHL, roh = new Float32Array(nx * ny * nz * 4), fein = 2, hx = nx * fein, hz = nz * fein, hoehe = new Float32Array(hx * hz);
  for (let k = 0; k < hz; k++) for (let i = 0; i < hx; i++) { const x = LICHTAB[0] + ((i + 0.5) * ZELLE) / fein, z = LICHTAB[2] + ((k + 0.5) * ZELLE) / fein; hoehe[k * hx + i] = hohl(x, z) < 0 ? boden(x, z) : erde(x, z); }
  const fest = (x: number, y: number, z: number): boolean => { const i = Math.floor(((x - LICHTAB[0]) / ZELLE) * fein), k = Math.floor(((z - LICHTAB[2]) / ZELLE) * fein); return i >= 0 && k >= 0 && i < hx && k < hz && y < hoehe[k * hx + i]!; };
  const frei = (x: number, y: number, z: number, l: { x: number; y: number; z: number }, d: number): number => {
    let zu = 0; const n = Math.ceil(d / 0.14);
    // Die ersten Schritte zählen nicht: Eine Stelle dicht über dem Boden läge sonst in ihrem eigenen Schatten.
    for (let s = 1; s < n; s++) { const t = s / n; if (t * d > 0.16 && fest(x + (l.x - x) * t, y + (l.y - y) * t, z + (l.z - z) * t)) zu++; }
    return zu === 0 ? 1 : zu < 3 ? 0.45 : 0.12;
  };
  const lampe = (l: { x: number; y: number; z: number }, ton: Ton, kraft: number, weite: number, platz: number): void => {
    const von = (a: number, e: number): number => Math.max(0, Math.floor((a - weite - LICHTAB[e]!) / ZELLE)), bis = (a: number, e: number): number => Math.min(ZAHL[e]! - 1, Math.ceil((a + weite - LICHTAB[e]!) / ZELLE));
    for (let k = von(l.z, 2); k <= bis(l.z, 2); k++) for (let j = von(l.y, 1); j <= bis(l.y, 1); j++) for (let i = von(l.x, 0); i <= bis(l.x, 0); i++) {
      const x = LICHTAB[0] + (i + 0.5) * ZELLE, y = LICHTAB[1] + (j + 0.5) * ZELLE, z = LICHTAB[2] + (k + 0.5) * ZELLE, d = Math.hypot(x - l.x, y - l.y, z - l.z);
      if (d >= weite) continue;
      const rand = 1 - (d / weite) ** 2, hell = ((kraft * rand) / (0.35 + d * 0.5 + d * d * 0.45)) * frei(x, y, z, l, d), o = (i + nx * (j + ny * k)) * 4;
      if (platz === 3) roh[o + 3]! += hell; else for (let e = 0; e < 3; e++) roh[o + e]! += ton[e]! * hell;
    }
  };
  for (const l of LEUCHTEN) lampe({ x: l.x, y: trittHoehe(l.x, l.z) + l.h, z: l.z }, TON[l.ton], l.kraft, l.weite, 0);
  lampe(KRONENLICHT, TON.gold, 3.9, 5.4, 3);
  const daten = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) daten[i] = Math.round(255 * Math.sqrt(Math.min(1, roh[i]! / LICHTSPITZE)));
  const bild = new Data3DTexture(daten, nx, ny, nz);
  bild.format = RGBAFormat; bild.magFilter = bild.minFilter = LinearFilter; bild.unpackAlignment = 1; bild.needsUpdate = true;
  return { bild, bei(x, y, z, ziel, ab) {
    const c = [x, y, z].map((v, e) => Math.max(0, Math.min(ZAHL[e]! - 1, Math.floor((v - LICHTAB[e]!) / ZELLE)))), o = (c[0]! + nx * (c[1]! + ny * c[2]!)) * 4;
    for (let e = 0; e < 4; e++) { const w = daten[o + e]! / 255; ziel[ab + e] = w * w * LICHTSPITZE; }
  } };
}
