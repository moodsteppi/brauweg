/** Formen und Bewegungen, aus denen das Marmeladenglas besteht. */
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

import type { Form, Lage, Netz, Punkt } from '../../modelle/werkbank/netz';

export const KLEBEBAND = '#e9b32f';

export type Ton = Parameters<Netz['lege']>[1];
/** Legt eine Form ab. Dieselbe Gestalt wie `Werkbank.lege`, nur ohne Rückgabe. */
export type Lege = (form: Form, ton: Ton, ort: Punkt, rest?: Omit<Lage, 'ort'>) => void;

const lageAls = (ort: Punkt, d: Punkt = [0, 0, 0]): Matrix4 =>
  new Matrix4().compose(new Vector3(...ort), new Quaternion().setFromEuler(new Euler(...d)), new Vector3(1, 1, 1));

function versetzt(f: Form, m: Matrix4, mass: number): Form {
  const q = new Quaternion().setFromRotationMatrix(m);
  const { knapp } = f;
  const aus: Form = { p: f.p.map((v) => v.clone().multiplyScalar(mass).applyMatrix4(m)), n: f.n.map((v) => v.clone().applyQuaternion(q)), i: f.i };
  if (knapp) aus.knapp = () => { const { flaeche, huelle } = knapp(); return { flaeche: versetzt(flaeche, m, mass), huelle: versetzt(huelle, m, mass) }; };
  return aus;
}

/** Alles, was über den Rückgabewert gelegt wird, steht gemeinsam gedreht, verschoben und vergrößert da. */
export function gestellt(lege: Lege, ort: Punkt, drehung: Punkt = [0, 0, 0], mass = 1): Lege {
  const aussen = lageAls(ort, drehung);
  return (form, ton, o, { dreh: d, ...rest } = {}) => {
    const m = aussen.clone().multiply(lageAls([o[0] * mass, o[1] * mass, o[2] * mass], d));
    const zurueck = m.clone().invert(), p = new Vector3();
    // Muster rechnen in den Maßen der Form, nicht in denen des Ganzen.
    lege(versetzt(form, m, mass), typeof ton === 'string' ? ton : (mitte, k) => ton(p.copy(mitte).applyMatrix4(zurueck).divideScalar(mass), k), [0, 0, 0], rest);
  };
}

/** Flacher Ring mit Loch, Unterkante auf y = 0. Ohne Naht, denn die sähe man auf der breiten Oberseite. */
export function reif(innen: number, aussen: number, hoehe: number, ecken: number, fase = 0.012): Form {
  const s = Math.SQRT1_2;
  const schnitt: [r: number, y: number, nr: number, ny: number][] = [
    [innen + fase, 0, -s, -s], [aussen - fase, 0, s, -s], [aussen, fase, s, -s], [aussen, hoehe - fase, s, s],
    [aussen - fase, hoehe, s, s], [innen + fase, hoehe, -s, s], [innen, hoehe - fase, -s, s], [innen, fase, -s, -s],
  ];
  // Breite Flächen sollen flach wirken: Die Normale kippt nur leicht zur Kante.
  const richten = (k: number, nr: number, ny: number): [number, number] => (k === 0 || k === 1 || k === 4 || k === 5 ? [nr * 0.35, ny] : [nr, ny * 0.35]);
  const p: Vector3[] = [], n: Vector3[] = [], i: number[] = [], m = schnitt.length;
  for (let e = 0; e < ecken; e++) {
    const w = (e / ecken) * Math.PI * 2, sin = Math.sin(w), cos = Math.cos(w);
    schnitt.forEach(([r, y, nr, ny], k) => {
      const [a, b] = richten(k, nr, ny);
      p.push(new Vector3(sin * r, y, cos * r));
      n.push(new Vector3(sin * a, b, cos * a).normalize());
    });
    const f = ((e + 1) % ecken) * m;
    for (let k = 0; k < m; k++) {
      const a = e * m + k, b = e * m + ((k + 1) % m), c = f + k, d = f + ((k + 1) % m);
      i.push(a, c, b, b, c, d);
    }
  }
  return { p, n, i };
}

export const weich = (von: number, bis: number, x: number): number => MathUtils.smoothstep(x, von, bis);
/** Von 0 nach 1 mit einem Überschwinger. */
export const federnd = (s: number): number => (s >= 1 ? 1 : s <= 0 ? 0 : 1 - Math.exp(-5 * s) * Math.cos(9 * s) * (1 - s));
