// Vögel: ein Bauplan (Rumpf aus Querschnitten vom Schnabelansatz bis zur Schwanzwurzel, zugeklappte Flügel als Schalen auf dem Rumpf,
// offene Flügel mit einzelnen Schwungfedern, Schwanzfächer, Beine mit Zehen) und je Art eine Maßtafel in cm über dem Boden.
import * as THREE from 'three';
import { FELD, type Feld } from './fell.ts';
import { kurve, mische, Netzbau, stufe, TEIL, type Haut, type V3 } from './koerper.ts';

export interface VogelMass {
  /** Querschnitte vom Schnabelansatz zur Schwanzwurzel: x, y, halbe Breite, Höhe über und unter der Achse */
  ringe: number[][];
  /** bis zu welchem Querschnitt ist es Kopf, ab welchem Rumpf */
  kopfBis: number; halsBis: number;
  /** Nicken beim Gehen (Taube 1) */
  nicken: number;
  /** schillernder Hals 0…1 */
  schiller: number;
  huefte: [number, number];
  auge: [number, number, number, number];
  schnabel: number[][]; unterschnabel: number[][];
  wachs?: [number, number, number, number];
  bein: { hose: number[][]; lauf: [number, number][]; z: number; dicke: number; zehen: [number, number][]; hinten: number };
  schwanz: { von: [number, number]; bis: [number, number]; breit: [number, number]; dach: number };
  /** zugeklappter Flügel: x, dann oben, mitte, unten je y und z */
  zu: number[][];
  offen: { schulter: V3; spann: number; arm: number; tiefe: number; finger: number; neigung: number; spitz: number };
}

export const TAUBE: VogelMass = {
  ringe: [[10.5, 20.15, 0.62, 0.6, 0.62], [10.0, 20.55, 1.0, 1.02, 1.0], [9.0, 20.75, 1.36, 1.42, 1.42], [7.8, 20.35, 1.48, 1.58, 1.62], [6.95, 19.1, 1.5, 1.6, 1.7], [6.55, 17.3, 1.78, 1.85, 2.0], [6.0, 15.4, 2.5, 2.5, 2.7],
    [4.9, 13.4, 3.5, 3.4, 3.7], [2.9, 11.7, 4.3, 4.1, 4.6], [0.1, 10.4, 4.6, 4.2, 4.6], [-3.4, 9.3, 4.1, 3.6, 3.9], [-7.0, 8.5, 2.95, 2.5, 2.7], [-10.2, 7.8, 1.9, 1.4, 1.5], [-12.8, 7.2, 1.2, 0.55, 0.6]],
  kopfBis: 3, halsBis: 8, nicken: 1, schiller: 0.99, huefte: [0.2, 7.2], auge: [9.25, 20.95, 1.16, 0.44],
  schnabel: [[10.2, 20.35, 0.5, 0.55], [10.9, 20.3, 0.42, 0.44], [11.7, 20.1, 0.3, 0.3], [12.35, 19.8, 0.2, 0.2], [12.7, 19.35, 0.07, 0.08]],
  unterschnabel: [[10.2, 19.85, 0.45, 0.3], [11.2, 19.7, 0.32, 0.2], [12.2, 19.55, 0.16, 0.1], [12.45, 19.5, 0.05, 0.04]],
  wachs: [10.95, 20.62, 0.24, 0.42],
  bein: { hose: [[1.1, 9.0, 1.9], [0.85, 7.3, 1.85], [0.35, 5.7, 1.35], [-0.05, 4.6, 0.75], [-0.35, 3.7, 0.36]], lauf: [[-0.4, 4.3], [-0.1, 2.6], [0.3, 0.9], [0.5, 0.45]], z: 1.95, dicke: 0.27, zehen: [[0.62, 2.7], [0.02, 3.3], [-0.55, 2.7]], hinten: 1.6 },
  schwanz: { von: [-9.0, 9.0], bis: [-21.2, 5.7], breit: [1.7, 2.5], dach: 0.55 },
  zu: [[6.1, 14.3, 2.5, 13.1, 3.6, 11.9, 3.5], [4.6, 15.3, 2.6, 12.7, 4.55, 9.6, 4.3], [2.0, 15.1, 2.5, 11.9, 5.05, 7.8, 4.55], [-1.4, 13.95, 2.3, 10.9, 5.0, 7.1, 4.45], [-5.0, 12.4, 2.0, 9.9, 4.5, 6.9, 4.0], [-8.4, 10.9, 1.5, 9.0, 3.6, 6.9, 3.2], [-11.6, 9.6, 1.0, 8.2, 2.6, 6.8, 2.35], [-14.6, 8.35, 0.7, 7.5, 1.7, 6.7, 1.6], [-17.4, 7.0, 0.7, 6.9, 0.95, 6.6, 0.95]],
  offen: { schulter: [4.4, 13.4, 2.5], spann: 30, arm: 12, tiefe: 12.5, finger: 0.45, neigung: 0.32, spitz: 1 },
};

/** Rabenkrähe, 47 cm: kräftiger Schnabel mit gebogenem First, flache Stirn, waagerechter Rumpf */
export const KRAEHE: VogelMass = {
  ringe: [[16.0, 27.2, 0.95, 0.9, 0.95], [15.0, 27.7, 1.55, 1.45, 1.5], [13.3, 27.9, 2.0, 1.95, 2.0], [11.4, 27.2, 2.2, 2.25, 2.35], [10.0, 25.6, 2.5, 2.5, 2.8], [8.9, 23.6, 3.1, 3.0, 3.5], [7.4, 21.4, 3.9, 3.8, 4.2],
    [5.4, 19.4, 4.8, 4.6, 5.1], [2.6, 17.8, 5.5, 5.2, 5.6], [-1.0, 16.6, 5.6, 5.1, 5.3], [-5.0, 15.6, 4.9, 4.3, 4.5], [-9.2, 14.7, 3.6, 3.0, 3.3], [-12.8, 13.9, 2.3, 1.7, 1.9], [-15.6, 13.3, 1.5, 0.7, 0.8]],
  kopfBis: 3, halsBis: 8, nicken: 0.3, schiller: 0.3, huefte: [0.2, 13], auge: [13.9, 28.15, 1.72, 0.5],
  schnabel: [[15.4, 27.5, 0.92, 1.05], [16.6, 27.6, 0.8, 1.0], [18.2, 27.4, 0.66, 0.88], [19.8, 26.85, 0.46, 0.66], [21.0, 26.05, 0.26, 0.36], [21.6, 25.45, 0.08, 0.1]],
  unterschnabel: [[15.4, 26.55, 0.78, 0.6], [17.8, 26.35, 0.56, 0.42], [20.0, 25.9, 0.28, 0.22], [20.9, 25.7, 0.07, 0.06]],
  bein: { hose: [[1.7, 15.4, 3.3], [1.4, 12.8, 3.0], [0.7, 10.2, 2.1], [0.1, 8.2, 1.15], [-0.3, 6.4, 0.5]], lauf: [[-0.3, 7.6], [0.1, 4.6], [0.7, 1.3], [1.0, 0.65]], z: 2.6, dicke: 0.42, zehen: [[0.45, 4.2], [0, 5], [-0.4, 4.2]], hinten: 3.2 },
  schwanz: { von: [-12, 14.9], bis: [-27, 10.4], breit: [2.3, 3.6], dach: 0.8 },
  zu: [[8.3, 21.8, 3.4, 20.3, 4.7, 18.9, 4.5], [6.4, 23.0, 3.4, 19.6, 5.9, 15.6, 5.5], [2.8, 22.8, 3.2, 18.7, 6.4, 13.4, 5.8], [-1.8, 21.4, 3.0, 17.4, 6.3, 12.6, 5.6], [-6.6, 19.4, 2.6, 16.0, 5.7, 12.3, 5.0], [-11.2, 17.6, 2.0, 14.8, 4.6, 12.2, 4.1], [-15.6, 15.8, 1.4, 13.6, 3.3, 11.8, 3.0], [-20.0, 13.8, 1.0, 12.4, 2.2, 11.2, 2.0], [-25.4, 11.4, 0.9, 11.2, 1.2, 10.8, 1.2]],
  offen: { schulter: [5.6, 19.8, 3.2], spann: 46, arm: 19, tiefe: 19, finger: 1, neigung: 0.3, spitz: 0.55 },
};
/** Haussperling, 14,5 cm: rund, dickköpfig, kurzer Kegelschnabel. Die Amsel ist dieselbe Form größer und schwarz */
export const SPATZ: VogelMass = {
  ringe: [[4.6, 8.55, 0.32, 0.3, 0.32], [4.25, 8.75, 0.7, 0.72, 0.7], [3.5, 8.85, 1.02, 1.05, 1.0], [2.7, 8.55, 1.15, 1.15, 1.15], [2.2, 7.9, 1.25, 1.25, 1.3], [1.95, 7.1, 1.45, 1.45, 1.6], [1.6, 6.4, 1.75, 1.7, 1.9],
    [1.0, 5.7, 2.0, 1.95, 2.15], [0.2, 5.1, 2.1, 2.0, 2.1], [-0.8, 4.65, 1.95, 1.75, 1.8], [-1.9, 4.3, 1.6, 1.35, 1.4], [-3.0, 4.0, 1.15, 0.9, 0.95], [-4.0, 3.75, 0.75, 0.5, 0.55], [-4.7, 3.6, 0.5, 0.25, 0.28]],
  kopfBis: 3, halsBis: 7, nicken: 0.1, schiller: 0, huefte: [0.1, 3.4], auge: [3.75, 8.95, 0.92, 0.23],
  schnabel: [[4.4, 8.7, 0.34, 0.36], [4.8, 8.65, 0.28, 0.3], [5.3, 8.5, 0.15, 0.16], [5.65, 8.4, 0.03, 0.04]], unterschnabel: [[4.4, 8.4, 0.3, 0.2], [4.9, 8.35, 0.18, 0.13], [5.4, 8.33, 0.04, 0.04]],
  bein: { hose: [[0.55, 4.2, 1.05], [0.42, 3.4, 0.95], [0.18, 2.75, 0.62], [0, 2.25, 0.32], [-0.1, 1.8, 0.15]], lauf: [[-0.12, 2.2], [0, 1.4], [0.2, 0.45], [0.28, 0.22]], z: 0.8, dicke: 0.12, zehen: [[0.5, 1.1], [0, 1.35], [-0.45, 1.1]], hinten: 0.9 },
  schwanz: { von: [-3.6, 4.35], bis: [-9.6, 3.1], breit: [0.7, 1.0], dach: 0.2 },
  zu: [[2.5, 6.9, 1.1, 6.4, 1.6, 5.9, 1.55], [1.8, 7.0, 1.15, 5.9, 2.05, 4.6, 1.9], [0.7, 6.6, 1.1, 5.4, 2.2, 3.9, 1.95], [-0.7, 5.9, 1.0, 4.9, 2.1, 3.6, 1.85], [-2.1, 5.2, 0.8, 4.4, 1.75, 3.4, 1.5], [-3.4, 4.6, 0.6, 4.0, 1.3, 3.3, 1.1], [-4.6, 4.1, 0.45, 3.7, 0.9, 3.2, 0.8], [-5.6, 3.75, 0.35, 3.5, 0.6, 3.2, 0.55], [-6.6, 3.5, 0.3, 3.4, 0.4, 3.2, 0.4]],
  offen: { schulter: [1.6, 6.3, 1.1], spann: 11.5, arm: 4.6, tiefe: 5.4, finger: 0.3, neigung: 0.3, spitz: 0.6 },
};

const bild = (f: Feld, u: number, v: number): [number, number] => [f[0] + u * (f[2] - f[0]), f[1] + v * (f[3] - f[1])];

/** fein 2 = von nahem (Zehen, volle Rundung), 1 = mittlere Entfernung, 0 = fern und Schatten */
export function vogel(m: VogelMass, fein: 0 | 1 | 2): THREE.BufferGeometry {
  const b = new Netzbau(), [hx, hy] = m.huefte, k = m.ringe.length - 1;
  const lage = (p: V3): V3 => [p[0] - hx, p[1] - hy, p[2]];
  const hu = m.ringe[m.halsBis - 1], hk = m.ringe[m.kopfBis];
  const halsUnten: V3 = [hu[0] - hx, hu[1] - hy, Math.hypot(hk[0] - hu[0], hk[1] - hu[1])];
  const halsAnteil = (t: number) => 1 - stufe((m.kopfBis + 0.5) / k, m.halsBis / k, t);
  const kopf: Haut = { teil: TEIL.HALS, w: 1, s: m.nicken, gelenk: halsUnten };
  // Unterseite dunkler (Verdeckung zum Boden)
  const hell = (w: number) => 0.62 + 0.38 * stufe(-0.95, 0.15, Math.cos(w));

  const nu = [9, 17, 30][fein], nv = [6, 10, 16][fein];
  const quer = (t: number, w: number): V3 => {
    const q = kurve(m.ringe, t), v = kurve(m.ringe, Math.min(1, t + 0.01)), z = kurve(m.ringe, Math.max(0, t - 0.01));
    const tx = v[0] - z[0], ty = v[1] - z[1], l = Math.hypot(tx, ty) || 1, nx = ty / l, ny = -tx / l, c = Math.cos(w), h = c > 0 ? q[3] : q[4];
    return [q[0] + nx * c * h, q[1] + ny * c * h, Math.sin(w) * q[2]];
  };
  const um = (j: number, n: number) => (j / n > 0.5 ? 2 - (2 * j) / n : (2 * j) / n);
  b.gitter(nu, nv, true, (i, j) => {
    const t = i / (nu - 1), w = (j / nv) * Math.PI * 2, hals = halsAnteil(t), [u, v] = bild(FELD.rumpf, t, um(j, nv));
    const sch = stufe(m.kopfBis / k, (m.kopfBis + 1.6) / k, t) * (1 - stufe((m.halsBis - 1.6) / k, (m.halsBis + 0.6) / k, t)) * m.schiller;
    return { p: lage(quer(t, w)), u, v, h: hals > 0 ? { ...kopf, w: hals, stoff: sch, hell: mische(hell(w), 1, hals * 0.6), weich: true } : { teil: TEIL.RUMPF, stoff: sch, hell: hell(w), weich: true } };
  });
  for (const t of [0, 1]) { // Enden schließen
    const q = kurve(m.ringe, t), [u, v] = bild(FELD.rumpf, t, 0.5), hh: Haut = { ...(t ? { teil: TEIL.RUMPF } : kopf), weich: true }, mitte = b.punkt(lage([q[0], q[1], 0]), u, v, hh), n0 = b.ecken;
    for (let j = 0; j < nv; j++) { const [uu, vv] = bild(FELD.rumpf, t, um(j, nv)); b.punkt(lage(quer(t, (j / nv) * Math.PI * 2)), uu, vv, hh); }
    for (let j = 0; j < nv; j++) { const x = n0 + j, y = n0 + (j + 1) % nv; if (t) b.dreieck(mitte, x, y); else b.dreieck(mitte, y, x); }
  }
  const sn = (l: number[][], seiten: number) => b.roehre(l.map((q) => lage([q[0], q[1], 0])), l.map((q) => [q[2], q[3]] as [number, number]), seiten, (t, w) => bild(FELD.schnabel, t, w), () => ({ ...kopf, stoff: 4 }));
  sn(fein ? m.schnabel : [m.schnabel[0], m.schnabel[2], m.schnabel[m.schnabel.length - 1]], [3, 6, 9][fein]);
  if (fein) sn(m.unterschnabel, [3, 5, 7][fein]);

  // Augen, Wachshaut, Flügel, Beine: rechts bauen, links spiegeln
  const ab = b.ecken, iAb = b.indexe;
  if (fein) {
    const [ax, ay, az, ar] = m.auge, f = FELD.auge;
    b.kuppel(lage([ax, ay, az]), [0.28, 0.12, 1], ar, fein === 2 ? 4 : 2, fein === 2 ? 14 : 8, (rho, w) => [(f[0] + f[2]) / 2 + Math.cos(w) * rho * (f[2] - f[0]) * 0.46, (f[1] + f[3]) / 2 + Math.sin(w) * rho * (f[3] - f[1]) * 0.46], { ...kopf, stoff: 2 }, 0.62);
    if (m.wachs) { const [wx, wy, wz, wr] = m.wachs; b.kuppel(lage([wx, wy, wz]), [0.25, 1, 0.65], wr, 2, fein === 2 ? 8 : 5, (rho, w) => bild(FELD.wachs, 0.5 + Math.cos(w) * rho * 0.4, 0.5 + Math.sin(w) * rho * 0.4), kopf, 0.7); }
  }
  // zugeklappter Flügel: Schale mit umgeschlagener Unterkante
  const zu = m.zu, zuHaut: Haut = { teil: TEIL.ZUGEKLAPPT, gelenk: lage([zu[1][0] - 2, zu[1][3], 1]) }, fu = [4, 9, 17][fein], fv = [3, 5, 8][fein];
  b.gitter(fu, fv + 1, false, (i, j) => {
    const t = i / (fu - 1), [x, y0, z0, y1, z1, y2, z2] = kurve(zu, t), rand = j === fv, v = Math.min(1, j / (fv - 1));
    const A = (1 - v) * (1 - 2 * v), B = 4 * v * (1 - v), C = v * (2 * v - 1); // Bogen durch drei Punkte, damit der Flügelbug rund bleibt
    const [bu, bv] = bild(FELD.fluegelZu, t, v), z = z0 * A + z1 * B + z2 * C;
    return { p: lage([x, y0 * A + y1 * B + y2 * C + (rand ? 0.1 : 0), rand ? z * 0.72 : z]), u: bu, v: bv, h: { ...zuHaut, hell: rand ? 0.4 : mische(1, 0.72, v * v) } };
  });
  // offener Flügel: gewölbte Armfläche mit Deckfedern, daran einzelne Schwungfedern
  {
    const o = m.offen, c = Math.cos(o.neigung), s = Math.sin(o.neigung), S3 = lage(o.schulter), haut: Haut = { teil: TEIL.FLUEGEL, w: o.arm, s: 1, stoff: -1, gelenk: S3 };
    const vorn = (q: number) => 0.17 * o.tiefe + (q < o.arm ? Math.sin((q / o.arm) * Math.PI * 0.5) * 0.16 * o.tiefe : 0.16 * o.tiefe - ((q - o.arm) / (o.spann - o.arm)) ** 1.7 * o.tiefe * 0.62 * o.spitz);
    const pkt = (q: number, x: number, y: number): V3 => [S3[0] + x * c - y * s, S3[1] + x * s + y * c, S3[2] + q];
    const uvO = (q: number, x: number) => bild(FELD.fluegelOffen, Math.min(1, q / o.spann), Math.min(1, Math.max(0, (0.36 * o.tiefe - x) / (o.tiefe * 1.42))));
    const ga = [4, 7, 11][fein], gt = [2, 3, 4][fein];
    b.gitter(ga, gt, false, (i, j) => {
      const q = (i / (ga - 1)) ** 0.9 * o.spann * 0.93, v = j / (gt - 1), tief = o.tiefe * 0.62 * (1 - stufe(o.arm, o.spann, q) * 0.82), x = vorn(q) - v * tief, [u, w] = uvO(q, x);
      return { p: pkt(q, x, Math.sin(Math.min(1, v * 1.3) * Math.PI) * 0.09 * o.tiefe * (1 - (q / o.spann) * 0.7)), u, v: w, h: haut };
    });
    const federn = fein === 2 ? 19 : fein ? 13 : 6, hand = Math.round(federn * 0.5), armF = federn - hand;
    for (let i = 0; i < federn; i++) {
      const istHand = i >= armF, h = istHand ? (i - armF) / (hand - 1) : i / armF;
      // Armschwingen zeigen nach hinten, Handschwingen fächern bis fast in Spannrichtung auf
      const q0 = istHand ? mische(o.arm, o.spann * 0.9, h) : h * o.arm, x0 = vorn(q0) - o.tiefe * 0.4 * (1 - stufe(o.arm, o.spann, q0) * 0.7);
      const w = istHand ? mische(0.18, 1.24, h ** 0.85) : mische(-0.06, 0.16, h), lang = istHand ? o.tiefe * mische(0.86, 1.02, Math.sin(h * Math.PI * 0.75)) * (1 - 0.18 * h * o.spitz) : o.tiefe * 0.8;
      const dq = Math.sin(w), dx = -Math.cos(w), breit = (istHand ? mische(1.15, 0.7, h) : 1.2) * (o.spann / federn), teile = fein === 2 ? 4 : 2, hoch = i * 0.02 * (o.tiefe / 12) - 0.12, start = b.ecken;
      for (let e = 0; e <= teile; e++) {
        const t = e / teile, sch = breit * (t < 0.55 ? 1 : mische(1, istHand ? mische(0.8, 0.35, o.finger * h) : 0.8, (t - 0.55) / 0.45)) * (e === teile ? 0.62 : 1);
        for (const sd of [-1, 1]) { const q = q0 + dq * lang * t - dx * sch * sd * 0.5, x = x0 + dx * lang * t + dq * sch * sd * 0.5, [u, v] = uvO(Math.max(0, q), x); b.punkt(pkt(Math.max(0, q), x, hoch - 0.05 * lang * t * t + sd * 0.05), u, v, haut); }
        if (e) { const z = start + e * 2; b.viereck(z - 2, z, z + 1, z - 1); }
      }
    }
  }
  // Bein: befiederter Schenkel, Lauf, Zehen
  {
    const B = m.bein, L = hy, gelenk: V3 = lage([B.hose[0][0], B.hose[0][1], B.z]), w = (y: number) => 1 - stufe(0, 1, (y - 0.12 * L) / (0.9 * L)), hh = (y: number): Haut => ({ teil: TEIL.BEIN, w: w(y), s: 0, stoff: 4, gelenk, hell: 0.85 });
    const nh = [2, 5, 9][fein], hose = Array.from({ length: nh }, (_, i) => kurve(B.hose, i / (nh - 1))), lauf = fein === 2 ? B.lauf : [B.lauf[0], B.lauf[B.lauf.length - 1]];
    b.roehre(hose.map((q) => lage([q[0], q[1], B.z])), hose.map((q) => q[2]), [3, 6, 9][fein], (t, a) => bild(FELD.rumpf, 0.68 + t * 0.05, 0.72 + a * 0.2), (t) => ({ teil: TEIL.BEIN, w: w(hose[Math.round(t * (hose.length - 1))][1]) * 0.8, s: 0, gelenk, hell: 0.7, weich: true }));
    b.roehre(lauf.map((q) => lage([q[0], q[1], B.z])), lauf.map((_, i) => B.dicke * (i === lauf.length - 1 ? 1.25 : 1)), [3, 4, 7][fein], (t, a) => bild(FELD.bein, a, t), (t) => hh(lauf[Math.round(t * (lauf.length - 1))][1]));
    if (fein) {
      const f = B.lauf[B.lauf.length - 1], d = B.dicke, n = fein === 2 ? [0, 0.3, 0.62, 0.86, 1] : [0, 1];
      for (const [r, l] of [...B.zehen, [Math.PI - 0.12, B.hinten]]) {
        const c = Math.cos(r), s = Math.sin(r);
        b.roehre(n.map((t) => lage([f[0] + c * l * t, Math.max(d * 0.55, f[1] * (1 - t) + d * (0.85 + (t > 0.2 && t < 0.8 ? 0.35 : 0)) - (t === 1 ? d * 0.45 : 0)), B.z + s * l * t])), n.map((t) => d * (t === 0 ? 1.1 : t < 0.8 ? 0.88 : t < 1 ? 0.55 : 0.12)), fein === 2 ? 5 : 3,
          (t, a) => (t > 0.8 ? bild(FELD.kralle, 0.5, a) : bild(FELD.bein, a, 0.6 + t * 0.4)), () => hh(0));
      }
    }
  }
  b.spiegeln(ab, iAb, (s, teil) => (teil === TEIL.FLUEGEL ? -1 : s));
  // Schwanzfächer: flaches Dach, im Flug aufgefächert
  {
    const s = m.schwanz, nl = [2, 3, 5][fein], nq = [3, 5, 9][fein], gelenk = lage([s.von[0], s.von[1], 0]);
    b.gitter(nl, nq, false, (i, j) => {
      const t = i / (nl - 1), q = (j / (nq - 1)) * 2 - 1, br = mische(s.breit[0], s.breit[1], t), rund = q * q * 0.05 * (s.von[0] - s.bis[0]) * t, [u, v] = bild(FELD.schwanz, t, Math.abs(q));
      return { p: lage([mische(s.von[0], s.bis[0], t) + rund, mische(s.von[1], s.bis[1], t) - Math.abs(q) ** 1.4 * s.dach, q * br]), u, v, h: { teil: TEIL.SCHWANZ, w: t, gelenk } };
    }, true);
  }
  const g = b.fertig(0.01), t = g.attributes.teil as THREE.BufferAttribute, p = g.attributes.position;
  for (let i = 0; i < t.count; i++) if (t.getX(i) === TEIL.BEIN && p.getZ(i) < 0) t.setZ(i, 0.5); // linkes Bein eine halbe Schrittlänge versetzt
  return g;
}
