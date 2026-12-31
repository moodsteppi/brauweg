/**
 * Zwei, denen der Fluss gehört: die Ente mit Badekappe und Taucherbrille, die neben dem Boot her schwimmt, und der Biber mit dem Bauhelm, dessen Damm da gerade aufgeht.
 * Vorn ist +z. Die Enten, die sonst im Garten schwimmen, baut die Landschaft.
 */
import { Matrix4, type Bone } from 'three';

import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis } from '../formen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie }), flaum = (farbe: string, linie = 1.4): Anstrich => ({ farbe, muster: 'flausch', linie });
const beide = (k: Bastler, form: readonly P2[], a: Anstrich): void => { k.blatt(form, a); k.blatt(form, { ...a, linie: 0 }, [], -0.008, true); };
export const zeigeAuf = (k: Bastler, x: number, y: number, z: number, dreh: number, bau: () => void): void => k.bei(lage(x, y, z, dreh), bau);

/** Kappe, Gefieder. */
export const ENTENFARBEN = [['#e8674a', '#fffaf0'], ['#3f9aa3', '#ffe9a8'], ['#e6a92e', '#f3e3d0']] as const;
export interface Entenglieder { leib: Bone; kopf: Bone; schnabel: Bone; fluegel: readonly [Bone, Bone]; schild: Bone }
export const entenknochen = (g: Entenglieder): Bone[] => [g.leib, g.kopf, g.schnabel, ...g.fluegel, g.schild];

/** `note`: was auf ihrem Schild steht, wenn sie eines hochhält. Sie schwimmt; der Ursprung liegt auf dem Wasser. */
export function baueEnte(k: Bastler, neu: (name: string) => Bone, nr: number, note: string, n: number): Entenglieder {
  const [kappe, feder] = ENTENFARBEN[nr % 3]!, g: Entenglieder = { leib: neu('leib'), kopf: neu('kopf'), schnabel: neu('schnabel'), fluegel: [neu('fluegel0'), neu('fluegel1')], schild: neu('schild') };
  k.an(g.leib, () => {
    k.bei(lage(0, 0.26, -0.02), () => k.bei(new Matrix4().makeScale(0.8, 0.72, 1.26), () => k.kugel(0.58, n + 3, flaum(feder))));
    k.bei(lage(0, 0.5, 0.42), () => k.kugel(0.33, n, flaum(feder, 0), 0.36));
    // Der Bürzel mit seiner Locke.
    k.bei(lage(0, 0.42, -0.62, 0, -0.85), () => k.drehkoerper([[0.26, 0], [0.16, 0.2], [0.03, 0.4], [0, 0.42]], 8, flaum(feder, 1.2)));
    k.schlauch([[0, 0.72, -0.8], [0, 0.94, -0.82], [0, 1, -0.68], [0, 0.9, -0.64]], 0.035, 5, papp(feder, 1));
  });
  k.an(g.kopf, () => {
    k.bei(lage(0, 0.24, 0), () => {
      k.kugel(0.33, n + 2, flaum(feder), 0.32);
      // Badekappe mit Gummiblumen.
      k.drehkoerper([[0.345, 0.06], [0.33, 0.17], [0.24, 0.29], [0.1, 0.355], [0, 0.365]], n + 2, papp(kappe, 1.5), 0.2);
      k.drehkoerper([[0.34, 0.04], [0.37, 0.07], [0.34, 0.1]], n + 2, papp(FARBE.creme, 1));
      for (const [w, h] of [[0.5, 0.26], [2.3, 0.24], [4.2, 0.25]] as const) k.bei(lage(Math.sin(w) * 0.27, h, Math.cos(w) * 0.27, w, -0.7), () => { for (let i = 0; i < 5; i++) k.blatt(kreis(0.05, 7).map(([x, y]): P2 => [x + Math.cos(i * 1.257) * 0.06, y + Math.sin(i * 1.257) * 0.06]), papp(i % 2 ? FARBE.creme : '#fff3bd', 0.8), [], 0.02 + i * 0.003); });
      // Schwimmbrille: zwei Gläser, dahinter schaut sie sehr entschlossen.
      for (const s of [-1, 1]) k.bei(lage(s * 0.14, 0.01, 0.275, s * 0.42, R), () => { k.drehkoerper([[0.115, 0], [0.13, 0.03], [0.1, 0.055], [0, 0.055]], n, papp('#3d4660', 1.2), 0.3); k.bei(lage(0, 0.058, 0, 0, -R), () => { k.blatt(kreis(0.096, 10), { farbe: '#dff4f6', licht: [0.15, 0.2] }, [], 0.004); k.blatt(kreis(0.045, 8).map(([x, y]): P2 => [x - s * 0.02, y - 0.005]), { farbe: FARBE.tinte }, [], 0.01); k.zug([[s * 0.085, 0.06], [-s * 0.07, 0.02]], FARBE.tinte, 4, 0.014); }); });
    });
    k.bei(lage(0, 0.19, 0.27, 0, R - 0.1), () => k.bei(new Matrix4().makeScale(1.25, 1, 0.62), () => k.drehkoerper([[0.14, 0], [0.115, 0.12], [0.13, 0.26], [0.07, 0.34], [0, 0.35]], 9, papp('#f08a3c', 1.3))));
  });
  k.an(g.schnabel, () => k.bei(lage(0, 0, 0, 0, R + 0.08), () => k.bei(new Matrix4().makeScale(1.15, 1, 0.45), () => k.drehkoerper([[0.12, 0], [0.11, 0.2], [0.05, 0.28], [0, 0.29]], 8, papp('#d66f2a', 1.1)))));
  g.fluegel.forEach((b, i) => { const s = i ? -1 : 1; k.an(b, () => k.bei(lage(0, 0, 0, 0, 0, s * -0.16), () => k.bei(new Matrix4().makeScale(0.3, 0.8, 1.25), () => k.kugel(0.36, n, flaum(feder === '#fffaf0' ? '#f0e6d2' : feder, 1.3))))); });
  // Die Note auf einer Tafel mit Stiel.
  k.an(g.schild, () => {
    k.schlauch([[0, -0.5, 0], [0, 0.5, 0]], 0.04, 6, { farbe: '#d9a86c', muster: 'dielen', linie: 1.1 });
    k.bei(lage(0, 0.86, 0.02), () => { k.platte(kasten(0.92, 0.76), 0.06, papp('#fffdf4', 1.7), papp('#e8dcc0', 1.2), papp('#e8dcc0', 1)); ziffern(k, note, 0.56, FARBE.tinte, 0.012); });
  });
  return g;
}
const STRICHE: Readonly<Record<string, readonly (readonly P2[])[]>> = {
  1: [[[-0.24, 0.62], [0.06, 0.92], [0.06, 0]]], 0: [[[-0.26, 0.24], [-0.26, 0.68], [0, 0.94], [0.26, 0.68], [0.26, 0.24], [0, 0], [-0.26, 0.24]]],
  9: [[[0.24, 0.5], [-0.06, 0.42], [-0.25, 0.62], [-0.08, 0.92], [0.22, 0.84], [0.24, 0.5], [0.14, 0.04]]], 3: [[[-0.22, 0.88], [0.14, 0.92], [0.22, 0.7], [-0.04, 0.5], [0.24, 0.32], [0.14, 0.02], [-0.22, 0.06]]],
};
/** Handgemalte Ziffern, mittig um den Ursprung der Zeichenebene, `h` hoch. */
export function ziffern(k: Bastler, text: string, h: number, farbe: string, z = 0.01): void {
  [...text].forEach((c, i) => { const x = (i - (text.length - 1) / 2) * h * 0.74; for (const zug of STRICHE[c] ?? []) k.zug(zug.map(([a, b]): P2 => [x + a * h, (b - 0.47) * h]), farbe, 3.4, z); });
}
const LEER = new Matrix4().makeScale(0, 0, 0);
/** `paddelt` 0 bis 1: So eilig hat sie es; `schild` 0 bis 1: So hoch hält sie es; `schnattert`: Der Schnabel geht. */
export function stelleEnte(g: Entenglieder, ort: Matrix4, t: number, { paddelt = 0, schild = 0, schnattert = false, blick = 0 }: { paddelt?: number; schild?: number; schnattert?: boolean; blick?: number } = {}): void {
  const leib = g.leib.matrix.copy(ort).multiply(lage(0, Math.sin(t * 4.3) * 0.03, 0, Math.sin(t * 11) * 0.07 * paddelt, -0.1 * paddelt, Math.sin(t * 11) * 0.08 * paddelt));
  g.kopf.matrix.copy(leib).multiply(lage(0, 0.62 + 0.03 * Math.sin(t * 11 + 1) * paddelt, 0.44 + 0.16 * paddelt, blick, 0.12 * paddelt + 0.05 * Math.sin(t * 22) * paddelt));
  g.schnabel.matrix.copy(g.kopf.matrix).multiply(lage(0, 0.13, 0.26, 0, schnattert ? 0.1 + 0.4 * Math.max(0, Math.sin(t * 17)) : 0.05));
  // Hält sie das Schild, stemmt sie es mit einem Flügel hoch.
  g.fluegel.forEach((b, i) => { const s = i ? -1 : 1, hebt = i === 0 ? schild : 0; b.matrix.copy(leib).multiply(lage(s * 0.44, 0.44, -0.06, 0, -hebt * 1.1, s * (0.12 + 0.35 * Math.abs(Math.sin(t * 11 + i)) * paddelt + hebt * 0.7))); });
  if (schild > 0.01) g.schild.matrix.copy(leib).multiply(lage(0.66, 0.1 + 0.95 * schild, 0.2, 0, 0, -0.1 + 0.05 * Math.sin(t * 6))); else g.schild.matrix.copy(LEER);
}

export interface Biberglieder { leib: Bone; kopf: Bone; arme: readonly [Bone, Bone]; kelle: Bone }
export const biberknochen = (g: Biberglieder): Bone[] => [g.leib, g.kopf, ...g.arme, g.kelle];
const BRAUN = '#8a5a38', BRAUNHELL = '#c99a6c';
/** Der Biber, aufrecht, einen guten Meter hoch; der Ursprung liegt zwischen seinen Füßen. In der Hand hält er eine Kelle mit „Halt“. */
export function baueBiber(k: Bastler, neu: (name: string) => Bone, n: number): Biberglieder {
  const g: Biberglieder = { leib: neu('leib'), kopf: neu('kopf'), arme: [neu('arm0'), neu('arm1')], kelle: neu('kelle') };
  k.an(g.leib, () => {
    k.drehkoerper([[0.3, 0.06], [0.44, 0.24], [0.42, 0.5], [0.3, 0.76], [0.16, 0.86], [0, 0.88]], n + 2, flaum(BRAUN), 0);
    k.bei(lage(0, 0.2, 0.2), () => k.kugel(0.26, n, flaum(BRAUNHELL, 0), 0.18));
    for (const s of [-1, 1]) k.bei(lage(s * 0.2, 0.06, 0.24), () => k.bei(new Matrix4().makeScale(0.8, 0.45, 1.3), () => k.kugel(0.17, 8, papp('#5e3d29', 1.1))));
    // Die Kelle hinten: platt und kariert.
    k.bei(lage(0, 0.1, -0.3, Math.PI, R - 0.24), () => { const s: P2[] = [[-0.12, 0], [0.12, 0], [0.25, 0.34], [0.22, 0.66], [0, 0.78], [-0.22, 0.66], [-0.25, 0.34]]; k.platte(s, 0.07, papp('#5e3d29', 1.4), papp('#5e3d29', 1.2), papp('#4b3020', 1)); for (const x of [-0.12, 0, 0.12]) k.zug([[x, 0.1], [x * 1.3, 0.66]], '#3d2719', 1.6, 0.006); for (const y of [0.2, 0.36, 0.52]) k.zug([[-0.2, y], [0.2, y]], '#3d2719', 1.6, 0.006); });
    // Eine Warnweste, wie es sich auf einer Baustelle gehört.
    k.drehkoerper([[0.45, 0.3], [0.445, 0.5], [0.33, 0.75]], n + 2, { farbe: '#f58a2c', muster: 'stoff', linie: 1.2, licht: [0.12, 0.2] }, 0); k.drehkoerper([[0.456, 0.4], [0.452, 0.47]], n + 2, { farbe: '#f3f0a0', linie: 0, licht: [0.3, 0.5] }, 0);
  });
  k.an(g.kopf, () => k.bei(lage(0, 0.2, 0.02), () => {
    k.kugel(0.31, n + 2, flaum(BRAUN), 0.28);
    for (const s of [-1, 1]) { k.bei(lage(s * 0.11, -0.09, 0.22), () => k.kugel(0.15, 9, flaum(BRAUNHELL, 1.1), 0.12)); k.bei(lage(s * 0.29, 0.13, -0.04), () => k.kugel(0.08, 7, flaum(BRAUN, 1))); k.bei(lage(s * 0.125, 0.07, 0.25, s * 0.4), () => { k.blatt(kreis(0.07, 10), { farbe: '#ffffff', linie: 1 }, [], 0.012); k.blatt(kreis(0.034, 8), { farbe: FARBE.tinte }, [], 0.02); }); k.linie([s * 0.05, 0.14, 0.31], [s * 0.2, 0.19, 0.27], 3); }
    k.bei(lage(0, -0.02, 0.33), () => k.kugel(0.07, 8, papp('#3a2a26', 1), 0.055));
    for (const s of [-1, 1]) k.bei(lage(s * 0.047, -0.27, 0.32), () => k.quader(0.085, 0.15, 0.035, { farbe: '#fffbe8', linie: 1 }));
    // Der Helm sitzt schief.
    k.bei(lage(0.02, 0.13, -0.02, 0, -0.1, -0.12), () => { k.drehkoerper([[0.31, 0], [0.3, 0.1], [0.2, 0.24], [0, 0.29]], n + 2, papp('#f5c633', 1.6), 0.1); k.drehkoerper([[0.3, -0.02], [0.4, 0], [0.3, 0.035]], n + 2, papp('#dba528', 1.2)); k.schlauch([[0, 0.04, -0.32], [0, 0.26, -0.15], [0, 0.31, 0], [0, 0.26, 0.15], [0, 0.04, 0.32]], 0.035, 5, papp('#dba528', 1)); });
  }));
  for (const [i, b] of g.arme.entries()) { const s = i ? -1 : 1; k.an(b, () => { k.schlauch([[0, 0, 0], [s * 0.08, -0.16, 0.06], [s * 0.05, -0.32, 0.13]], (t) => 0.1 - t * 0.03, 6, flaum(BRAUN, 1.1)); k.bei(lage(s * 0.05, -0.35, 0.15), () => k.kugel(0.075, 6, papp('#5e3d29', 1))); }); }
  k.an(g.kelle, () => { k.schlauch([[0, -0.1, 0], [0, 0.4, 0]], 0.03, 5, papp('#fffaf0', 1)); k.bei(lage(0, 0.62, 0.025), () => { const um = kreis(0.27, 8).map(([x, y]): P2 => [x * 0.924 - y * 0.383, x * 0.383 + y * 0.924]); k.platte(um, 0.05, papp('#d8402f', 1.6), papp('#d8402f', 1.4), papp('#fffaf0', 1)); for (const s of [0.007, -0.057]) k.bei(lage(0, 0, s, s > 0 ? 0 : Math.PI), () => k.blatt(kasten(0.36, 0.09), { farbe: '#fffaf0', linie: 0.8 })); }); });
  return g;
}
/** `aufgeregt` 0 bis 1: Dann fuchtelt er, hüpft und zeigt die Kelle. Sonst sitzt er da und nickt ein. */
export function stelleBiber(g: Biberglieder, ort: Matrix4, t: number, aufgeregt: number, blick = 0): void {
  const hopst = Math.abs(Math.sin(t * 9)) * 0.13 * aufgeregt, leib = g.leib.matrix.copy(ort).multiply(lage(0, hopst, 0, 0, 0, Math.sin(t * 9) * 0.07 * aufgeregt));
  g.kopf.matrix.copy(leib).multiply(lage(0, 0.82, 0.06, blick + Math.sin(t * 13) * 0.24 * aufgeregt, (1 - aufgeregt) * (0.28 + 0.1 * Math.sin(t * 1.4))));
  g.arme[0].matrix.copy(leib).multiply(lage(0.3, 0.66, 0.08, 0, -2.3 * aufgeregt, 0.3 + 0.35 * Math.sin(t * 12) * aufgeregt));
  g.arme[1].matrix.copy(leib).multiply(lage(-0.3, 0.66, 0.08, 0, -2.2 * aufgeregt + Math.sin(t * 15) * 0.5 * aufgeregt, -0.3));
  g.kelle.matrix.copy(g.arme[0].matrix).multiply(lage(0.05, -0.36, 0.16, 0, Math.PI - 0.5 - 0.6 * (1 - aufgeregt), 0));
}
