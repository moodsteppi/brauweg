/**
 * Der Aufsitzmäher mit den Lasern: ein kleiner roter Rasentraktor, an den jemand zwei Laserköpfe, Kühlrippen und eine Antenne geschraubt hat. Hinten klafft das Fach, in
 * dem die Energiezelle fehlt. Er steht im Garten (fluchtorte.ts) und fährt im Film durch die Hecke und über die Wiese (flucht/wild.ts).
 *
 * Vorn ist +z, der Ursprung liegt am Boden unter der Mitte. Er hat ein Gesicht: Scheinwerfer als Augen, der Kühler als Mund.
 */
import { Matrix4, type Bone } from 'three';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, rundeck } from '../formen';

const R = Math.PI / 2, RUND = Math.PI * 2;
export const LASERROT = '#ff3d6e', ZELLGRUEN = '#a4f25a';
const papp = (farbe: string, linie = 1.4): Anstrich => ({ farbe, muster: 'stift', linie }), glueht = (farbe: string, linie = 1): Anstrich => ({ farbe, linie, licht: [0.55, 0.9] });
const LACK = papp('#dd4a35', 1.7), LACKTIEF = papp('#b23626', 1.4), CREME = papp('#fbf2dc', 1.3), STAHL = papp('#b4c0c6', 1.3), DUNKEL = papp('#443e4e', 1.2), GUMMI = papp('#35303b', 1.4);

/** So hoch und so weit hinter der Mitte sitzt man, und dort hält man das Lenkrad. */
export const MAEHERSITZ = { y: 1.06, z: -0.52 } as const;
/** Die Achsen der Räder: Abstand von der Mitte, Halbmesser und wo sie liegen. */
const RAEDER = { hinten: { x: 0.98, r: 0.64, z: -0.98, breit: 0.42 }, vorn: { x: 0.86, r: 0.42, z: 1.06, breit: 0.3 } } as const;
const KOPF = { x: 0.92, y: 1.02, z: 1.38 } as const, LENKER = { y: 1.5, z: 0.12, neigt: -0.62 } as const;
/** Wo die Energiezelle steckt, wenn eine da ist: hinten auf dem Motor, dem zugewandt, der sie bringt. */
export const ZELLENFACH = { y: 1.02, z: -1.5 } as const;

export interface Maeherglieder { rumpf: Bone; schatten: Bone; raeder: readonly [Bone, Bone, Bone, Bone]; koepfe: readonly [Bone, Bone]; strahlen: readonly [Bone, Bone]; lenker: Bone; zelle: Bone; an: Bone; aus: Bone; scheibe: Bone; auspuff: Bone }
export const maeherknochen = (g: Maeherglieder): Bone[] => [g.rumpf, g.schatten, ...g.raeder, ...g.koepfe, ...g.strahlen, g.lenker, g.zelle, g.an, g.aus, g.scheibe, g.auspuff];

/** Die Energiezelle: ein Einmachglas voll Licht zwischen zwei Kappen. Sie steht auf y, die Mitte im Ursprung. */
export function energiezelle(k: Bastler, g: number, n = 10): void {
  const kappe = papp('#5b5670', 1.3);
  k.drehkoerper([[0.24 * g, -0.26 * g], [0.24 * g, 0.26 * g]], n, { farbe: ZELLGRUEN, linie: 1.2, licht: [0.75, 1] }, 0.3);
  // Darin zuckt es.
  for (let i = 0; i < 3; i++) { const w = (i / 3) * RUND + 0.5; k.bei(lage(Math.cos(w) * 0.245 * g, 0, Math.sin(w) * 0.245 * g, R - w), () => k.zug([[0.05 * g, 0.2 * g], [-0.05 * g, 0.04 * g], [0.05 * g, -0.02 * g], [-0.04 * g, -0.2 * g]], '#ffffff', 3.4, 0.008)); }
  for (const s of [-1, 1]) k.bei(lage(0, s * 0.34 * g, 0), () => { k.drehkoerper([[0, -0.08 * g], [0.3 * g, -0.08 * g], [0.31 * g, 0], [0.28 * g, 0.08 * g], [0, 0.08 * g]], n, kappe, 0.5); k.drehkoerper([[0.315 * g, -0.03 * g], [0.33 * g, 0], [0.315 * g, 0.03 * g]], n, papp(FARBE.senf, 0.9)); });
  k.schlauch([[-0.17 * g, 0.4 * g, 0], [-0.14 * g, 0.58 * g, 0], [0.14 * g, 0.58 * g, 0], [0.17 * g, 0.4 * g, 0]], 0.04 * g, 5, papp(FARBE.senf, 1));
}

function rad(k: Bastler, r: number, breit: number, n: number, stollen: number): void {
  k.bei(lage(0, 0, 0, 0, 0, -R), () => {
    k.drehkoerper([[r * 0.6, -breit / 2], [r * 0.92, -breit / 2], [r, -breit * 0.28], [r, breit * 0.28], [r * 0.92, breit / 2], [r * 0.6, breit / 2]], n, GUMMI, 0.5);
    k.drehkoerper([[0, -breit * 0.4], [r * 0.6, -breit * 0.4], [r * 0.6, breit * 0.4], [0, breit * 0.4]], n, papp('#f0c04a', 1.3), 0.5);
    for (const s of [-1, 1]) k.bei(lage(0, s * breit * 0.42, 0), () => { k.kugel(r * 0.17, 7, LACK, r * 0.12); for (let i = 0; i < 5; i++) { const w = (i / 5) * RUND; k.bei(lage(Math.cos(w) * r * 0.4, 0, Math.sin(w) * r * 0.4), () => k.kugel(r * 0.075, 5, DUNKEL, r * 0.05)); } });
    for (let i = 0; i < stollen; i++) { const w = (i / stollen) * RUND; for (const s of [-1, 1]) k.bei(lage(Math.cos(w + s * 0.1) * r * 0.985, s * breit * 0.2, Math.sin(w + s * 0.1) * r * 0.985, -w), () => k.bei(lage(0, -breit * 0.17, 0, 0, s * 0.35), () => k.quader(0.09, breit * 0.36, 0.1, { ...GUMMI, linie: 0.9 }))); }
  });
}

function baueRumpf(k: Bastler, n: number): void {
  // Fahrgestell, Trittbretter und Kotflügel.
  k.bei(lage(0, 0, -0.1), () => { k.bei(lage(0, 0.42, 0), () => k.quader(0.9, 0.24, 3, DUNKEL)); for (const s of [-1, 1]) k.bei(lage(s * 0.66, 0.5, 0.16), () => { k.quader(0.44, 0.09, 1, STAHL); for (const z of [-0.3, 0, 0.3]) k.bei(lage(0, 0.09, z), () => k.quader(0.36, 0.03, 0.07, { ...DUNKEL, linie: 0.7 })); }); });
  for (const s of [-1, 1]) {
    const { x, r, z } = RAEDER.hinten, um = r + 0.13, bogen = Array.from({ length: 9 }, (_, i) => { const w = 0.08 + (i / 8) * (Math.PI - 0.34); return [Math.cos(w) * um, Math.sin(w) * um] as const; });
    k.haut(bogen.map(([a, b]) => [[s * x - 0.27, r + b, z + a], [s * x + 0.27, r + b, z + a], [s * x + 0.27, r + b * 0.92, z + a * 0.92], [s * x - 0.27, r + b * 0.92, z + a * 0.92]] as const), LACK, 0.4);
  }
  // Die Haube: vorn rund wie eine Schnauze, darauf ein heller Streifen.
  const haube: Anstrich = LACK, um = rundeck(1.16, 1.5, 0.34, 3);
  k.bei(lage(0, 0, 0.94), () => { k.polster(um, [[0.94, 0.6], [1, 0.72], [1, 1.12], [0.92, 1.28], [0.74, 1.35]], haube, 0.35); k.bei(amBoden(0, 1.35, 0), () => k.blatt(um.map(([a, b]): P2 => [a * 0.74, b * 0.74]), { ...haube, linie: 0 })); k.bei(amBoden(0, 1.362, 0), () => k.blatt(rundeck(0.26, 1.06, 0.1, 2), CREME)); });
  // Augen, Kühler und Stoßstange: Er freut sich.
  k.bei(lage(0, 0, 1.69), () => {
    for (const s of [-1, 1]) k.bei(lage(s * 0.31, 1.08, -0.06, s * 0.14, R - 0.08), () => { k.drehkoerper([[0.2, -0.06], [0.23, 0], [0.22, 0.09], [0.17, 0.1], [0.17, 0.05], [0, 0.05]], n + 2, STAHL, 0.4); k.bei(lage(0, 0.055, 0, 0, -R), () => { k.blatt(kreis(0.168, 14), { farbe: '#fff3bd', linie: 0, licht: [0.5, 0.95] }, [], 0.004); k.blatt(kreis(0.08, 10).map(([a, b]): P2 => [a - s * 0.03, b - 0.02]), { farbe: FARBE.tinte }, [], 0.01); k.blatt(kreis(0.026, 6).map(([a, b]): P2 => [a - s * 0.06, b + 0.02]), { farbe: '#ffffff', licht: [0.6, 0.9] }, [], 0.016); }); });
    k.bei(lage(0, 0.78, 0.015), () => { const mund: P2[] = [[-0.4, 0.06], [-0.3, -0.12], [0.3, -0.12], [0.4, 0.06], [0.22, 0.015], [-0.22, 0.015]]; k.blatt(mund, { farbe: '#3a2c3a', linie: 1.6 }); for (const x of [-0.2, -0.07, 0.07, 0.2]) k.zug([[x, -0.1], [x, 0.01]], '#d8dfe2', 5, 0.01); });
    k.bei(lage(0, 0.46, 0.1), () => k.quader(1.3, 0.17, 0.14, STAHL));
  });
  // Kühlrippen an beiden Flanken der Haube.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.bei(lage(s * 0.61, 0.76, 0.5 + i * 0.2, 0, 0, s * -0.1), () => k.quader(0.16, 0.42, 0.07, { ...STAHL, linie: 1 }));
  // Antenne mit Fuchsschwanz: Irgendwer muss ja wissen, wo er ist.
  k.schlauch([[-0.44, 1.1, 0.34], [-0.52, 2.1, 0.24], [-0.6, 2.86, 0]], (t) => 0.03 - t * 0.012, 4, DUNKEL); k.bei(lage(-0.6, 2.9, 0), () => k.kugel(0.075, 7, glueht(LASERROT)));
  k.bei(lage(-0.57, 2.6, 0.08, 0, 0, -0.1), () => { for (const z of [0, 0.012]) k.blatt([[0, -0.13], [-0.5, 0], [0, 0.13]], { farbe: '#f0c04a', muster: 'stoff', linie: z ? 0 : 1.1 }, [], -z, z > 0); });
  // Armaturenbrett und die Säule vom Lenkrad.
  k.bei(lage(0, 1.02, 0.2, 0, -0.5), () => { k.quader(0.92, 0.36, 0.16, DUNKEL); });
  k.schlauch([[0, 1.1, 0.24], [0, LENKER.y, LENKER.z]], 0.045, 6, STAHL);
  // Sitz mit Lehne, eine Feder darunter.
  k.bei(lage(0, 0.66, -0.56), () => { for (let i = 0; i < 3; i++) k.bei(lage(0, i * 0.085, 0), () => k.drehkoerper([[0.13, 0], [0.18, 0.035], [0.13, 0.07]], 9, STAHL)); });
  const polster: Anstrich = { farbe: '#f0b93a', muster: 'stoff', linie: 1.5 };
  k.bei(lage(0, 0, -0.56), () => { const s = rundeck(0.86, 0.74, 0.18, 2); k.polster(s, [[0.9, 0.92], [1, 0.97], [1, 1.04], [0.86, 1.09]], polster); k.bei(amBoden(0, 1.09, 0), () => k.blatt(s.map(([a, b]): P2 => [a * 0.86, b * 0.86]), { ...polster, linie: 0 })); });
  k.bei(lage(0, 1.04, -0.92, 0, -0.16), () => { const l = rundeck(0.84, 0.72, 0.2, 2).map(([a, b]): P2 => [a, b + 0.34]); k.platte(l, 0.13, polster, polster, { ...polster, farbe: '#d69a22' }); });
  // Hinten der Motor: ein Kessel mit Spulen, zwei Auspuffrohre und dazwischen das Fach für die Zelle.
  k.bei(lage(0, 0.62, -1.36), () => {
    k.quader(1.14, 0.42, 0.86, LACKTIEF); k.bei(lage(0, 0.42, 0), () => k.quader(1.2, 0.07, 0.92, STAHL));
    for (const s of [-1, 1]) { k.bei(lage(s * 0.42, 0.49, -0.02), () => { k.drehkoerper([[0.1, 0], [0.1, 0.52], [0, 0.52]], 8, STAHL); for (const y of [0.1, 0.23, 0.36]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.12, 0], [0.165, 0.045], [0.12, 0.09]], 10, papp('#e08a3a', 1))); k.bei(lage(0, 0.6, 0), () => k.kugel(0.115, 8, glueht('#ffd36a'))); }); }
    // Der Rahmen um das Fach, mit Warnstreifen.
    k.bei(lage(0, 0.49, -0.14), () => { k.drehkoerper([[0.33, 0], [0.38, 0], [0.38, 0.12], [0.33, 0.12]], 12, papp('#f0c04a', 1.3), 0.4); k.bei(amBoden(0, 0.03, 0), () => k.blatt(kreis(0.33, 12), { farbe: '#2b2632' })); });
    k.bei(lage(0, 0.05, -0.44, Math.PI), () => { k.blatt(kasten(0.84, 0.24).map(([a, b]): P2 => [a, b + 0.16]), { farbe: '#f0c04a', linie: 1.2 }, [], 0.004); for (let i = 0; i < 5; i++) k.blatt([[-0.4 + i * 0.17, 0.05], [-0.33 + i * 0.17, 0.05], [-0.26 + i * 0.17, 0.27], [-0.33 + i * 0.17, 0.27]], { farbe: FARBE.tinte }, [], 0.01); });
  });
  for (const s of [-1, 1]) k.schlauch([[s * 0.62, 0.72, -1.3], [s * 0.76, 0.9, -1.56], [s * 0.76, 1.5, -1.66], [s * 0.76, 1.8, -1.86]], (t) => 0.085 + t * 0.035, 7, STAHL);
}

export function baueMaeher(k: Bastler, neu: (name: string) => Bone, n: number): Maeherglieder {
  const g: Maeherglieder = { rumpf: neu('rumpf'), schatten: neu('schatten'), raeder: [neu('rad0'), neu('rad1'), neu('rad2'), neu('rad3')], koepfe: [neu('kopf0'), neu('kopf1')], strahlen: [neu('strahl0'), neu('strahl1')], lenker: neu('lenker'), zelle: neu('zelle'), an: neu('an'), aus: neu('aus'), scheibe: neu('scheibe'), auspuff: neu('auspuff') };
  k.an(g.rumpf, () => baueRumpf(k, n));
  // Ein eigenes Gelenk: Am Rumpf bebte er mit und stieße durch den farbigen Ring am Boden.
  k.an(g.schatten, () => k.bei(amBoden(0, 0.03, 0), () => k.fleck(FLECK.kasten, 1.35, 2.0, FARBE.tinte, 0.42, 0.42)));
  g.raeder.forEach((b, i) => { const { r, breit } = RAEDER[i < 2 ? 'vorn' : 'hinten']; k.an(b, () => rad(k, r, breit, n + 4, i < 2 ? 8 : 11)); });
  // Ein Laserkopf auf seinem Gelenk; er zielt nach +z.
  for (const b of g.koepfe) k.an(b, () => {
    k.kugel(0.15, 8, DUNKEL);
    k.bei(lage(0, 0, 0.02, 0, R), () => {
      k.drehkoerper([[0, -0.3], [0.13, -0.28], [0.17, -0.1], [0.17, 0.12], [0.11, 0.2], [0.11, 0.42], [0.16, 0.5], [0.16, 0.56], [0.09, 0.56], [0, 0.52]], n + 1, CREME, 0.4);
      for (const y of [0.24, 0.32, 0.4]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.11, -0.025], [0.155, 0], [0.11, 0.025]], n, glueht(LASERROT, 0.9)));
      k.drehkoerper([[0.172, -0.06], [0.185, 0], [0.172, 0.06]], n, LACK);
    });
    k.bei(lage(0, 0, 0.55), () => k.kugel(0.085, 8, glueht('#ffc2d2', 0.8)));
  });
  // Einen Meter lang nach +z: Rot, darin weiß.
  for (const b of g.strahlen) k.an(b, () => { for (const [r, farbe, vor] of [[0.075, LASERROT, 0], [0.032, '#ffffff', 0.004]] as const) k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0, -vor], [r, 0], [r, 1], [0, 1 + vor]], 7, { farbe, linie: 0, licht: [1, 1] })); });
  k.an(g.lenker, () => { k.schlauch([...kreis(0.27, 14), [0.27, 0] as P2].map(([a, b]) => [a, 0, b] as const), 0.045, 6, GUMMI); for (const w of [0.4, 2.5, 4.6]) k.schlauch([[0, 0, 0], [Math.cos(w) * 0.26, 0, Math.sin(w) * 0.26]], 0.026, 4, STAHL); k.kugel(0.07, 7, LACK); });
  k.an(g.zelle, () => energiezelle(k, 1.12, n));
  // Was leuchtet, wenn er läuft, und was blinkt, wenn die Zelle fehlt.
  const tafel = lage(0, 1.2, 0.1, Math.PI, -0.5);
  k.an(g.an, () => { k.bei(tafel, () => { for (const [i, h] of [0.1, 0.17, 0.13, 0.2].entries()) k.blatt(kasten(0.07, h).map(([a, b]): P2 => [a - 0.3 + i * 0.1, b + h / 2 - 0.08]), glueht(i === 3 ? LASERROT : ZELLGRUEN, 0.7), [], 0.02); k.blatt(kreis(0.1, 12).map(([a, b]): P2 => [a + 0.25, b + 0.01]), glueht('#fff3bd', 1), [], 0.02); k.zug([[0.25, 0.01], [0.31, 0.07]], '#c8313c', 5, 0.028); }); });
  k.an(g.aus, () => {
    k.bei(tafel, () => k.blatt([[-0.13, -0.09], [0.13, -0.09], [0, 0.14]], glueht('#ff5a4a', 1.1), [], 0.02));
    // Eine leere Batterie, groß über dem Fach: Das versteht jeder.
    k.bei(lage(ZELLENFACH.z * 0, ZELLENFACH.y + 0.78, ZELLENFACH.z, Math.PI), () => { for (const s of [1, -1]) k.bei(lage(0, 0, 0, s > 0 ? 0 : Math.PI), () => { k.blatt([...kasten(0.62, 0.34)], glueht('#ff6a55', 1.6), [kasten(0.48, 0.2)], 0.012); k.blatt(kasten(0.07, 0.16).map(([a, b]): P2 => [a + 0.35, b]), glueht('#ff6a55', 1.2), [], 0.012); k.blatt([[-0.21, -0.07], [-0.14, -0.07], [-0.14, 0.07], [-0.21, 0.07]], glueht('#ff6a55', 0), [], 0.012); }); });
  });
  // Unter ihm dreht sich die Scheibe, mit der er mäht: ein Kranz aus Licht.
  k.an(g.scheibe, () => { k.drehkoerper([[0, 0.2], [0.86, 0.2], [0.98, 0.26], [0.9, 0.36], [0, 0.4]], n + 6, STAHL, 0.4); for (let i = 0; i < 3; i++) k.bei(lage(0, 0.17, 0, (i / 3) * RUND), () => k.bei(lage(0.55, 0, 0), () => k.quader(1.0, 0.035, 0.1, { farbe: LASERROT, linie: 0, licht: [0.9, 1] }))); k.bei(amBoden(0, 0.1, 0), () => k.fleck(FLECK.schein, 1.7, 1.7, LASERROT, 0.55, 0.8)); });
  k.an(g.auspuff, () => { for (const s of [-1, 1]) k.bei(lage(s * 0.76, 2.3, -2), () => k.fleck(FLECK.dampf, 0.4, 0.75, '#efe9dd', 0.6, 0.5)); });
  return g;
}

export interface Maeherlage {
  t: number;
  /** Wie weit er gefahren ist (m): So weit haben sich die Räder gedreht. */
  weit?: number;
  lenkt?: number;
  zelle: boolean;
  laeuft: boolean;
  /** So lang sind die Strahlen (m); 0 heißt aus. `ziel` neigt die Köpfe: links und rechts je [seitlich, hoch] in Bogenmaß. */
  strahl?: number;
  ziel?: readonly (readonly [gier: number, neigt: number])[];
}
const LEER = new Matrix4().makeScale(0, 0, 0), M = new Matrix4();
/** So weit steckt die Zelle im Fach; darüber schwebt sie, während man sie einsetzt. */
export function stelleMaeher(g: Maeherglieder, ort: Matrix4, { t, weit = 0, lenkt = 0, zelle, laeuft, strahl = 0, ziel }: Maeherlage, zellhoch = 0): void {
  // Läuft er, schüttelt es ihn, und er steht keine Sekunde still.
  const bebt = laeuft ? Math.sin(t * 43) * 0.012 : 0, rumpf = g.rumpf.matrix.copy(ort).multiply(lage(0, bebt, 0, 0, laeuft ? Math.sin(t * 7) * 0.012 : 0, laeuft ? Math.sin(t * 9.7) * 0.014 : 0));
  g.schatten.matrix.copy(ort);
  g.raeder.forEach((b, i) => { const { x, r, z } = RAEDER[i < 2 ? 'vorn' : 'hinten']; b.matrix.copy(ort).multiply(lage(i % 2 ? -x : x, r, z, i < 2 ? lenkt * 0.6 : 0)).multiply(M.makeRotationX(weit / r)); });
  g.lenker.matrix.copy(rumpf).multiply(lage(0, LENKER.y, LENKER.z, 0, LENKER.neigt)).multiply(M.makeRotationY(-lenkt * 1.6));
  g.koepfe.forEach((b, i) => {
    const s = i ? -1 : 1, [gier, neigt] = ziel?.[i] ?? (laeuft ? [Math.sin(t * 1.3 + i) * 0.16, 0.1 + Math.sin(t * 1.9 + i * 2) * 0.08] : [s * 0.22, 0.55]);
    b.matrix.copy(rumpf).multiply(lage(s * KOPF.x, KOPF.y, KOPF.z, gier, neigt));
    if (strahl > 0) g.strahlen[i]!.matrix.copy(b.matrix).multiply(lage(0, 0, 0.58)).multiply(M.makeScale(1 + 0.3 * Math.sin(t * 37 + i), 1 + 0.3 * Math.sin(t * 37 + i), strahl)); else g.strahlen[i]!.matrix.copy(LEER);
  });
  if (zelle) g.zelle.matrix.copy(rumpf).multiply(lage(0, ZELLENFACH.y + 0.42 + zellhoch, ZELLENFACH.z, zellhoch * 3)); else g.zelle.matrix.copy(LEER);
  if (laeuft) { g.an.matrix.copy(rumpf); g.scheibe.matrix.copy(rumpf).multiply(M.makeRotationY(t * 17)); g.auspuff.matrix.copy(rumpf); g.aus.matrix.copy(LEER); }
  else { for (const b of [g.an, g.scheibe, g.auspuff]) b.matrix.copy(LEER); if (!zelle && Math.sin(t * 5) > -0.25) g.aus.matrix.copy(rumpf); else g.aus.matrix.copy(LEER); }
}
