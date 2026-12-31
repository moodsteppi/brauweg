// Tagfalter aus wenigen Flächen; die Flügel bewegt der Shader wie Vogelflügel (Arm und Hand).
import * as THREE from 'three';
import { FELD, type Feld } from './fell.ts';
import { Netzbau, TEIL, type Haut, type V3 } from './koerper.ts';

const bild = (f: Feld, u: number, v: number): [number, number] => [f[0] + u * (f[2] - f[0]), f[1] + v * (f[3] - f[1])];
/** Falterflügel im Bild: vier Muster nebeneinander wären Viertel; zwei Arten oben, ihre Unterseiten eine halbe Kachel weiter */
export const FALTERFELD: Feld = [0.004, 0.006, 0.246, 0.49];

export function falter(): THREE.BufferGeometry {
  const b = new Netzbau(), S: V3 = [0.2, 0.05, 0.12], h: Haut = { teil: TEIL.FLUEGEL, w: 1.6, s: 1, stoff: -1, gelenk: S };
  // Umriss: Vorderflügel spitz nach vorn außen, Hinterflügel rund; Bild u = Spannweite, v = von vorn nach hinten
  const flaeche = (rand: [number, number][], mitte: [number, number]) => { const p = (x: number, z: number) => b.punkt([S[0] + x, S[1] + x * 0.33, S[2] + z], ...bild(FALTERFELD, Math.min(1, z / 3), (2.1 - x) / 4.2), h), m = p(...mitte), r = rand.map((q) => p(...q)); for (let i = 0; i < r.length; i++) b.dreieck(m, r[(i + 1) % r.length], r[i]); };
  flaeche([[0.1, 0], [1.0, 0.9], [1.75, 2.0], [2.0, 2.75], [1.55, 2.95], [0.95, 2.6], [0.35, 2.3], [-0.25, 0.9], [-0.2, 0]], [0.75, 1.5]);
  flaeche([[0, 0], [0.1, 1.0], [0.25, 2.1], [-0.35, 2.5], [-1.1, 2.3], [-1.75, 1.6], [-1.9, 0.9], [-1.2, 0.2]], [-0.6, 1.2]);
  b.spiegeln(0, 0, () => -1);
  b.roehre([[1.05, 0.05, 0], [0.7, 0.1, 0], [0.1, 0.12, 0], [-0.6, 0.05, 0], [-1.3, -0.08, 0]], [0.1, 0.17, 0.2, 0.15, 0.05], 5, (t, a) => bild(FELD.schwanz, t, a), () => ({ teil: TEIL.RUMPF }));
  for (const z of [1, -1]) b.dreieck(b.punkt([1.0, 0.1, 0.03 * z], ...bild(FELD.kralle, 0.5, 0.5), { teil: TEIL.RUMPF }), b.punkt([1.0, 0.16, 0.05 * z], ...bild(FELD.kralle, 0.5, 0.5), { teil: TEIL.RUMPF }), b.punkt([1.85, 0.75, 0.5 * z], ...bild(FELD.kralle, 0.5, 0.5), { teil: TEIL.RUMPF }));
  return b.fertig(0.01);
}
