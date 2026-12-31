/**
 * Auf der Kreatur: rittlings hinter ihrem Kopf, eine Hand an jedem Ohr. Am Boden wirft es ihn auf und ab, an der Wand liegt er dicht an ihr, beim Gleiten reißt er einen Arm hoch, und stemmt sie ein Fenster auf, drückt er mit.
 *
 * Der Ort der Figur ist dabei ihr Rücken (`sitz` in jagd/modelle/kreatur.ts), ihre Achsen sind die des Tiers: Kippt es an die Wand, kippt er mit. Das `tempo` ist seines, an der Wand das, mit dem sie klettert.
 */
import { atem, type Lauf, type Zustandsart } from './grundhaltung';
import { fuesse, fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, stufe, welle } from './rechnen';

/** Dort sind ihre Ohren, von ihrem Rücken aus: so weit daneben, darüber und davor, in Metern. */
const OHREN = { x: 0.3, y: 0.36, z: 0.5 } as const;
/** Bei ganzem Lauf hüpft er so oft je Sekunde. */
const HOPST = 3.4;

const amOhr = (p: Pose, s: Seite, l: Lauf, w: { y?: number; ell?: number } = {}): void =>
  hand(p, s, { raum: 1, rx: OHREN.x / l.bau.bein, ry: (OHREN.y + (w.y ?? 0)) / l.bau.bein, rz: OHREN.z / l.bau.bein, ell: w.ell ?? 0.35, auf: 0.1 });
/** Die Beine liegen links und rechts an ihrem Leib, die Knie vorn. */
function imSattel(p: Pose): void {
  lege(p, { beckenY: 0.3, beckenZ: -0.08 });
  fuesse(p, { x: 2.5, y: -0.12, z: 0.42, kipp: 0.1, dreh: 0.5, knie: 0.7 });
}

function aufDemTier(p: Pose, l: Lauf): void {
  const flott = klemme(l.tempo / 7, 0, 1), h = welle(l.zeit * HOPST) * flott, schaut = welle(l.t * 0.19) * (1 - flott);
  imSattel(p);
  p.beckenY += Math.max(0, h) * 0.12;
  p.kipp += 0.04 + flott * 0.1;
  p.beuge += 0.18 + flott * 0.26 - h * 0.07;
  p.stauch += atem(l) * 0.008 + h * 0.03;
  p.kopfNick -= 0.12 + flott * 0.22 - h * 0.05;
  p.kopfGier += schaut * 0.5;
  p.kopfRoll += welle(l.zeit * HOPST * 0.5) * 0.05 * flott;
  amOhr(p, 'L', l);
  amOhr(p, 'R', l);
  lege(p, { auge: 1.1 + flott * 0.15, blickX: schaut * 0.5, braue: 0.35 + flott * 0.3, mundBreit: 1 + flott * 0.2, mundBogen: 0.9, mundAuf: 0.1 + flott * (0.3 + 0.06 * h) });
}
/** Dicht an sie gedrückt, denn unter ihm geht es hinab. Zwischendurch schaut er über die Schulter. */
function anDerWand(p: Pose, l: Lauf): void {
  const flott = klemme(Math.abs(l.tempo) / 5, 0, 1), h = welle(l.zeit * HOPST) * flott, um = stufe(0.75, 0.95, welle(l.t * 0.23 - 0.2));
  imSattel(p);
  p.kipp += 0.78;
  p.beuge += 0.34 - h * 0.05;
  p.beckenGier += h * 0.08;
  p.brustGier += h * 0.1;
  p.kopfNick -= 0.8 - um * 0.4;
  p.kopfGier += um * 1.05;
  fuss(p, 'L', { z: 0.3 + h * 0.08 });
  fuss(p, 'R', { z: 0.3 - h * 0.08 });
  amOhr(p, 'L', l);
  amOhr(p, 'R', l);
  lege(p, { auge: 1.25, blickX: um * 0.6, blickY: 0.3 - um * 0.7, braue: 0.7, zorn: 0.35 * flott - um * 0.6, mundBreit: 0.95, mundBogen: 0.55 - um * 0.3, mundAuf: 0.16 + um * 0.3 });
}
/** Ein Arm fliegt hoch: Juhu! Die Beine wehen nach hinten. */
function segelt(p: Pose, l: Lauf): void {
  const hoch = stufe(0.08, 0.3, l.t), w = welle(l.t * 1.3), v = welle(l.t * 2.1);
  imSattel(p);
  p.beckenY += 0.05 * v;
  p.kipp -= 0.04;
  p.beuge += 0.12;
  p.brustGier += 0.16 * hoch;
  p.kopfNick -= 0.14;
  p.kopfRoll += w * 0.08;
  fuesse(p, { z: 0.1 + w * 0.06, y: -0.06 });
  amOhr(p, 'L', l);
  hand(p, 'R', { x: 0.42, y: -0.4 + 1.25 * hoch, z: 0.2 + w * 0.1, ell: 0.45, auf: 0.7, finger: 1 });
  p.handRx += v * 0.14 * hoch;
  lege(p, { auge: 1.3, lid: 1, braue: 0.9, mundBreit: 1.3, mundBogen: 1, mundAuf: 0.55 + v * 0.06 });
}
/** Mit beiden Armen gegen den Rahmen, über ihren Kopf hinweg. */
function stemmtMit(p: Pose, l: Lauf): void {
  const druck = welle(l.t * 1.45) * 0.5 + 0.5, zittert = Math.sin(l.zeit * 44) * 0.02 * druck;
  imSattel(p);
  p.kipp += 0.14 + druck * 0.08;
  p.beuge += 0.24 + druck * 0.14;
  p.kopfNick -= 0.1 - druck * 0.18;
  p.kopfRoll += zittert * 2;
  haende(p, { x: 0.16, y: 0.34 + druck * 0.1, z: 0.8 + druck * 0.12 + zittert, ell: 0.5, auf: 0.9, finger: 0.6 });
  lege(p, { auge: 0.55 + 0.5 * (1 - druck), lid: 0.2, braue: -0.1, zorn: 0.9, mundBreit: 1.05, mundBogen: 0.1, mundAuf: 0.12 * (1 - druck) });
}
/** In die Knie, die Arme nach hinten: Gleich springt er. */
function holtAus(p: Pose, l: Lauf): void {
  const u = stufe(0, 0.18, l.t);
  lege(p, { beckenY: 0.97 - u * 0.33, beckenZ: -u * 0.14, kipp: 0.05 * u });
  p.beuge += u * 0.5;
  p.kopfNick -= u * 0.35;
  fuesse(p, { x: 1.15, knie: 0.2 });
  haende(p, { x: 0.4, y: -0.6, z: -0.62 * u, ell: 0.3 });
  lege(p, { auge: 1.15, blickY: 0.3, braue: 0.6, mundBreit: 0.9, mundBogen: 0.7, mundAuf: 0.14 });
}

/** Beide Arme um ihren Kopf, die Wange im Fell, und so wiegen sie sich. */
function kuschelt(p: Pose, l: Lauf): void {
  const w = welle(l.t * 0.49), da = stufe(0, 0.3, l.t);
  lege(p, { beckenY: 0.93, beckenZ: 0.06 * da, kipp: 0.13 * da, roll: w * 0.05 });
  p.beuge += 0.16 * da;
  p.stauch += atem(l) * 0.01;
  p.kopfNick += 0.06;
  p.kopfRoll += (0.3 + w * 0.08) * da;
  fuesse(p, { x: 1.05, knie: 0.15 });
  hand(p, 'L', { x: 0.42, y: 0.2, z: 0.82, ell: 0.6, auf: 0.35 });
  hand(p, 'R', { x: 0.42, y: -0.08, z: 0.84, ell: 0.5, auf: 0.35 });
  lege(p, { auge: 0, lid: 1, braue: 0.35, mundBreit: 1.15, mundBogen: 1, mundAuf: 0.04 });
}

export const RITTHALTUNGEN = {
  auf_dem_tier: { haltung: aufDemTier, haerte: 20, haengt: true },
  an_der_wand: { haltung: anDerWand, haerte: 18, haengt: true },
  segelt: { haltung: segelt, haerte: 18, haengt: true },
  stemmt_mit: { haltung: stemmtMit, haerte: 18, haengt: true },
  holt_aus: { haltung: holtAus, haerte: 30 },
  kuschelt: { haltung: kuschelt, haerte: 12 },
} as const satisfies Record<string, Zustandsart>;
