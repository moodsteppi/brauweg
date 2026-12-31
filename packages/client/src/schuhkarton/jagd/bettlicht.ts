/**
 * Das Licht unter dem Riesenbett. Dort ist es dunkel; hell machen es nur die Lämpchen am alten Gerät, die drei Eingänge und ein paar Streifen, die durch die
 * Ritzen der Matratze fallen. Gerechnet wird je Bildpunkt aus seinem Ort im Haus (freiblick.ts hängt es an): Echte Lichter leuchteten durch das ganze Zimmer
 * und kosteten auf jedem Bildpunkt etwas, dies hier nur unter dem Bett.
 *
 * Wo ein Lämpchen steht, steht nur hier; gebaut wird es in modelle/bett.ts an derselben Stelle. Figuren bekommen davon nichts ab, sie bleiben hell.
 */
import { BETT, bettfach, BETTTUEREN } from '@brauweg/schuhkarton-kern/jagd/bett';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

export interface Lampe extends Punkt3 { farbe: string; /** So weit (m) reicht es. */ weit: number; kraft: number }
const GRUEN = '#7dffb0', BLAU = '#7fc8ff', ROT = '#ff8a6b', WARM = '#ffcf80';
/** Die ersten hängen am Gerät, die letzten vier sind Lämpchen am Kabel, die jemand über die Bücher und Kisten gelegt hat. */
export const LAEMPCHEN: readonly Lampe[] = [
  { x: 8.85, y: 1.15, z: 1.95, farbe: BLAU, weit: 2.6, kraft: 0.95 }, { x: 9.0, y: 1.2, z: 3.8, farbe: GRUEN, weit: 2.5, kraft: 0.9 }, { x: 8.7, y: 1.2, z: 3.2, farbe: GRUEN, weit: 2.1, kraft: 0.7 },
  { x: 3.55, y: 1.1, z: 5.65, farbe: ROT, weit: 2.4, kraft: 0.85 }, { x: 4.0, y: 1.2, z: 8.1, farbe: BLAU, weit: 2.4, kraft: 0.85 },
  { x: 7.8, y: 1.2, z: 8.1, farbe: GRUEN, weit: 2.5, kraft: 0.95 }, { x: 10.3, y: 1.2, z: 8.3, farbe: ROT, weit: 2.4, kraft: 0.8 }, { x: 9.05, y: 1.4, z: 6.9, farbe: BLAU, weit: 2.6, kraft: 0.9 },
  { x: 2.4, y: 2.02, z: 1.2, farbe: WARM, weit: 2.9, kraft: 1.0 }, { x: 1.3, y: 2.02, z: 5.35, farbe: WARM, weit: 2.7, kraft: 0.9 }, { x: 6.2, y: 2.02, z: 4.4, farbe: WARM, weit: 2.6, kraft: 0.8 }, { x: 2.5, y: 2.02, z: 9.05, farbe: WARM, weit: 2.7, kraft: 0.9 },
];
/** Am Kabel, oben auf einer Wand. */
export const AM_KABEL: readonly Lampe[] = LAEMPCHEN.filter((l) => l.y > BETT.innen);

const zahl = (n: number): string => n.toFixed(3);
const alsVec3 = (hex: string): string => `vec3(${[1, 3, 5].map((i) => zahl(parseInt(hex.slice(i, i + 2), 16) / 255)).join(', ')})`;
/** Wo die drei Eingänge sind: ein Schein, der hinter jedem am hellsten ist. */
const eingaenge = (): readonly (readonly [x: number, z: number])[] => {
  const { kante, decke, fuss } = BETTTUEREN;
  return [[bettfach(kante.spalte, 0).x, BETT.z1 - 0.2], [bettfach(decke.spalte, 0).x, BETT.z1 - 0.2], [BETT.x1 - 0.2, bettfach(0, fuss.reihe).z]];
};
const { x0, x1, z0, z1, unten } = BETT, RAND = 0.1;

/**
 * `unterBett(o, h)` fragt wie die Regel im Kern, nur um eine Handbreit enger: Die Außenseite der Decke gehört samt ihren Falten zum Zimmer. `bettlicht(o, h)` sagt, womit die
 * Farbe malgenommen wird. `o` ist der Ort im Haus (x, z), `h` die Höhe.
 */
export const BETTLICHT = /* glsl */ `
bool unterBett(vec2 o, float h) { return h < ${zahl(unten)} && h > -0.4 && o.x > ${zahl(x0)} && o.x < ${zahl(x1 - RAND)} && o.y > ${zahl(z0 - 0.03)} && o.y < ${zahl(z1 - RAND)}; }
vec3 bettschein(vec3 p, vec3 lampe, vec3 farbe, float weit) { float n = max(0.0, 1.0 - length(p - lampe) / weit); return farbe * n * n; }
vec3 bettlicht(vec2 o, float h) {
  vec3 p = vec3(o.x, h, o.y), l = vec3(0.3, 0.29, 0.4);
  ${LAEMPCHEN.map((q) => `l += bettschein(p, vec3(${[q.x, q.y, q.z].map(zahl).join(', ')}), ${alsVec3(q.farbe)}, ${zahl(q.weit)}) * ${zahl(q.kraft * 1.7)};`).join('\n  ')}
  ${eingaenge().map(([x, z]) => `l += bettschein(p, vec3(${zahl(x)}, 0.5, ${zahl(z)}), vec3(1.0, 0.9, 0.72), 3.2) * 1.3;`).join('\n  ')}
  // Die Streifen fallen schräg: An einer Wand wandern sie mit der Höhe zur Seite.
  float quer = abs(fract((o.x + h * 0.45) / 1.9 + 0.2) - 0.5), laengs = 0.6 + 0.4 * sin(o.y * 1.3 + floor((o.x + h * 0.45) / 1.9 + 0.2) * 2.1);
  l += vec3(0.5, 0.46, 0.36) * (1.0 - smoothstep(0.018, 0.045, quer)) * smoothstep(0.35, 0.8, laengs);
  return min(l, vec3(1.18));
}`;
