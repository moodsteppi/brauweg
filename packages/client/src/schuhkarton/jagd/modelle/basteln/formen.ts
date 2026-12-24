/**
 * Formen, die ein Teil und das daraus gebaute Bauwerk gemeinsam haben. Wer drei Bretter und zwei Klammern
 * einlegt, soll genau diese in der Rampe wiederfinden; deshalb zeichnet beide dieselbe Funktion.
 */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

import { FARBE as F } from '../../../modelle/werkbank/farben';
import { dreh, kugel, platte, quader, rundeck, schlauch, walze, type Form, type Lage, type Netz, type Punkt } from '../../../modelle/werkbank/netz';

/** Eigene Farbe je Teil. Keine kommt zweimal vor, und keine gleicht der Pappe des Kartons. */
export const TEILFARBE = {
  brett: '#f1dcae', schnur: F.terrakotta, klammer: '#7fb45c', feder: '#a9c4d4', haken: F.pflaume,
  klebeband: '#e9b32f', batterie: '#3b3a46', ballon: '#e77f9d', knopf: '#3f8fa8',
} as const;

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
    // Muster rechnen in den Maßen der Form, nicht in denen des Bauwerks.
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

/** Eisstiel: der Länge nach auf z, Unterkante auf y = 0. `spitze` färbt das Ende bei −z. */
export const stiel = (breite: number, laenge: number, dicke: number, je = 3): Form => platte(rundeck(breite, laenge, breite * 0.48, je), dicke, 0.01);
export const stielton = (laenge: number, holz: string = TEILFARBE.brett) => (m: Vector3): string =>
  m.z < -laenge / 2 + Math.min(0.28, laenge * 0.24) ? F.terrakotta : holz;

/**
 * Wäscheklammer, 1 lang: Maul bei −z, Griffe bei +z, beide Schenkel übereinander in y. Von der Seite ein
 * schmales V, und genau daran erkennt man sie.
 */
export function klammer(lege: Lege, n: (hoch: number) => number, holz: string = TEILFARBE.klammer): void {
  for (const s of [-1, 1]) {
    lege(quader(0.2, 0.085, 0.98, 0.02), holz, [0, s * 0.092 - 0.0425, 0], { dreh: [-s * 0.115, 0, 0] });
    // Dunkle Kerbe am Griff, dort drückt der Daumen.
    lege(quader(0.13, 0.012, 0.16, 0.004), '#5c8a40', [0, s * 0.181 - 0.006, 0.36], { dreh: [-s * 0.115, 0, 0], linie: 0 });
  }
  lege(walze(0.075, 0.27, n(9)), F.metall, [0.135, 0, -0.1], { dreh: [0, 0, Math.PI / 2] });
}

/** Schraubenfeder um die Hochachse, von y = 0 bis `hoehe`. */
export function spirale(radius: number, hoehe: number, draht: number, windungen: number, ecken: number, jeWindung: number): Form {
  const punkte = windungen * 8;
  const weg = Array.from({ length: punkte + 1 }, (_, k): Punkt => {
    const s = k / punkte, w = s * windungen * Math.PI * 2;
    // Erste und letzte halbe Windung liegen flach, sonst stünde die Feder auf einer Spitze.
    const y = Math.min(1, Math.max(0, (s - 0.06) / 0.88));
    return [Math.sin(w) * radius, draht + y * (hoehe - 2 * draht), Math.cos(w) * radius];
  });
  return schlauch(weg, draht, ecken, Math.round(windungen * jeWindung));
}

/** Haken mit Öse, 1 hoch: Öse oben bei y = 0,86, der Bogen unten offen nach +x. */
export function hakenform(lege: Lege, n: (hoch: number) => number, draht = 0.075, ton: string = TEILFARBE.haken): void {
  lege(schlauch([[0, 0.74, 0], [0, 0.5, 0], [-0.01, 0.3, 0], [0.06, 0.11, 0], [0.24, 0.06, 0], [0.4, 0.15, 0], [0.43, 0.33, 0]],
    (s) => (s > 0.86 ? draht * (1 - (s - 0.86) * 5.5) : draht), n(9), n(24)), ton, [0, 0, 0]);
  // Der Widerhaken unterscheidet ihn von einem Spazierstock.
  lege(dreh([[0.045, 0], [0.03, 0.08], [0.006, 0.17]], n(7)), ton, [0.41, 0.3, 0], { dreh: [0, 0, 0.9] });
  const kreis = Array.from({ length: 8 }, (_, k): Punkt => [Math.sin((k / 8) * Math.PI * 2) * 0.115, 0.85 + Math.cos((k / 8) * Math.PI * 2) * 0.115, 0]);
  lege(schlauch(kreis, draht * 0.72, n(7), n(18), true), ton, [0, 0, 0]);
}

/** Rundbatterie, Unterkante auf y = 0, Pluspol oben. */
export function rundbatterie(lege: Lege, n: (hoch: number) => number, r: number, h: number): void {
  lege(walze(r, h, n(18)), (m) => (m.y > h * 0.7 ? '#e08a3c' : TEILFARBE.batterie), [0, 0, 0]);
  lege(walze(r * 0.42, h * 0.1, n(10)), F.metall, [0, h, 0]);
  // Heller Ring an der Farbgrenze: Er macht aus einem dunklen Zylinder eine Batterie.
  lege(reif(r * 0.9, r * 1.02, h * 0.05, n(18), 0.004), F.creme, [0, h * 0.68, 0], { linie: 0 });
}
/** Pluszeichen auf dem Mantel, nach +z. */
export function plus(lege: Lege, r: number, h: number): void {
  lege(quader(r * 0.72, r * 0.24, 0.02, 0.004), F.creme, [0, h * 0.36 - r * 0.12, r - 0.006], { linie: 0 });
  lege(quader(r * 0.24, r * 0.72, 0.02, 0.004), F.creme, [0, h * 0.36 - r * 0.36, r - 0.006], { linie: 0 });
}

/** Ballon mit Knoten; der Ursprung liegt am Knoten. */
export function ballonform(lege: Lege, n: (hoch: number) => number, r: number, ton: string = TEILFARBE.ballon): void {
  const ecken = n(20);
  lege(dreh([[0.05, 0.05], [0.42, 0.34], [0.78, 0.76], [0.97, 1.22], [0.98, 1.56], [0.8, 1.96], [0.45, 2.24], [0.12, 2.35]].map(([a, y]) => [a! * r, y! * r] as const), ecken), ton, [0, 0, 0]);
  lege(dreh([[0.13 * r, -0.08 * r], [0.05 * r, 0], [0.04 * r, 0.1 * r]], n(8)), ton, [0, 0, 0]);
  // Glanzfleck oben links: Ohne ihn liest man aus der Höhe einen Ball.
  lege(kugel(0.2 * r, 0.3 * r, 0.06 * r, n(9), 5), '#fbe3ea', [-0.5 * r, 1.78 * r, 0.66 * r], { dreh: [-0.62, -0.6, 0.35], linie: 0, licht: 0.25 });
}
