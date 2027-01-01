/**
 * Die drei Völker von Tropfstadt, jedes in fünf Farben: Glimmer mit leuchtendem Hinterleib, Rüssler unter Panzer und Helm, Falter in ihren Umhängen.
 *
 * Es sind viele, also zeichnet die Grafikkarte jedes Volk auf einmal: ein Körper aus dreizehn Teilen, und je Käfer eine Zeile in einer Tafel, wo jedes Teil gerade ist
 * (`Volk`). Was sie tun, denkt sich kaeferleben.ts aus; hier wird aus einer Haltung eine Lage.
 */
import { BufferAttribute, Color, DataTexture, Euler, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, NearestFilter, RGBAFormat, Sphere, Vector3, type Frustum, type Material } from 'three';

import { Bastler, FARBE, lage, type Anstrich, type Guete, type P2, type Stoffsatz } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { HOLZ, KUPFER, papp, STAHL, WARM } from './bau';
import { hauchstoff, kaeferstoffe, type Stadtuniformen } from './stoff';

export type Rasse = 'glimmer' | 'ruessler' | 'falter';
export const RASSEN: readonly Rasse[] = ['glimmer', 'ruessler', 'falter'];
type Vier = readonly [string, string, string, string];
/** Glimmer: Haube, Gesicht, Stola, Licht. Rüssler: Panzer, Bauch, Helm, Punkte. Falter: Umhang, Pelz, Saum, Tasche. */
export const FARBEN: Readonly<Record<Rasse, readonly Vier[]>> = {
  glimmer: [['#5a4c8c', '#f7dfc0', '#e2694f', '#c8ff7a'], ['#2f6a78', '#fbe6c4', '#eab04a', '#7df0d2'], ['#7d4470', '#ffdfcc', '#7fb7c9', '#ffd35a'], ['#4a6b46', '#f7ebc0', '#c78ac0', '#a9ff9a'], ['#75523f', '#fde4c8', '#9ccb86', '#ff9ec8']],
  ruessler: [['#dc5642', '#f8dfbc', '#eab04a', '#5a2f3a'], ['#43969a', '#f6e6c4', '#e2694f', '#f0e3c4'], ['#e6ad42', '#fdeaca', '#5f6fae', '#7a4a2c'], ['#76a454', '#f8eac4', '#f0e3c4', '#3f5c38'], ['#9169ba', '#f7e2d2', '#7fb7c9', '#f7cf6a']],
  falter: [['#e8934a', '#efc188', '#8a4a3a', '#5f8fae'], ['#a58ee2', '#c0adea', '#5a4a94', '#f7cf6a'], ['#7fc6a2', '#a4d6b6', '#3f7a6a', '#e2694f'], ['#ef8fa6', '#f0aea6', '#a8486a', '#6f9f63'], ['#b99a62', '#d8ba82', '#5a4033', '#c78ac0']],
};

// ---------------------------------------------------------------- Teile und Haltung

const TEILE = ['rumpf', 'kopf', 'lid', 'fuehlerL', 'fuehlerR', 'armL', 'armR', 'beinL', 'beinR', 'fluegelL', 'fluegelR', 'trage', 'geraet'] as const;
type Teil = (typeof TEILE)[number];
/** Winkel in Bogenmaß; Arme und Beine nach vorn negativ wie die Drehung um x. Die drei letzten blenden etwas ein, 0 bis 1. */
export const RUHE = { hoch: 0, neig: 0, wieg: 0, kopfY: 0, kopfX: 0, kopfZ: 0, armLx: 0, armLz: 0.16, armRx: 0, armRz: 0.16, beinL: 0, beinR: 0, fuehler: 0, fluegel: 0, lid: 0, trage: 0, geraet: 0 };
export type Haltung = typeof RUHE;
export const GELENKE = Object.keys(RUHE) as readonly (keyof Haltung)[];
type Ort = readonly [number, number, number];
/** Wo die Teile sitzen, bei einem Großen von rund einem Meter. Arme und Beine stehen für rechts, links ist gespiegelt. */
const GERUEST: Readonly<Record<Rasse, { kopf: Ort; fuehler: Ort; arm: Ort; bein: Ort; fluegel: Ort; trage: Ort; hand: Ort; hoch: number }>> = {
  glimmer: { kopf: [0, 0.72, 0.03], fuehler: [0.08, 0.2, 0.06], arm: [0.15, 0.62, 0.02], bein: [0.075, 0.33, 0], fluegel: [0.05, 0.62, -0.12], trage: [0, 0.44, 0.3], hand: [0, -0.3, 0.02], hoch: 1.12 },
  ruessler: { kopf: [0, 0.68, 0.1], fuehler: [0.055, -0.02, 0.24], arm: [0.28, 0.54, 0.08], bein: [0.13, 0.2, 0.02], fluegel: [0, 0, 0], trage: [0, 0.4, 0.42], hand: [0, -0.26, 0.02], hoch: 0.98 },
  falter: { kopf: [0, 0.72, 0.03], fuehler: [0.07, 0.17, 0.04], arm: [0.13, 0.58, 0.05], bein: [0.07, 0.26, 0], fluegel: [0.05, 0.66, -0.1], trage: [0, 0.4, 0.3], hand: [0, -0.28, 0.02], hoch: 1.1 },
};
/** Markierungen: An diesen Farben erkennt `alsKoerper` die vier Plätze. */
const PLATZ = ['#ff0100', '#ff0200', '#ff0300', '#ff0400'] as const, [A, B, C, D] = PLATZ;
const zart = (farbe: string, linie = 0.7): Anstrich => ({ farbe, muster: 'stift', linie }), flausch = (farbe: string, linie = 0.7): Anstrich => ({ farbe, muster: 'flausch', linie });

function gesicht(k: Bastler, r: number, y: number, z: number, auge: number, weit: number, mund = true): void {
  for (const s of [-1, 1]) k.bei(lage(s * weit, y, z, s * 0.32, -0.06), () => {
    k.blatt(kreis(auge, 10), { farbe: '#ffffff', linie: 0.8, licht: [0.12, 0] });
    k.blatt(kreis(auge * 0.66, 8).map(([a, b]): P2 => [a - s * auge * 0.1, b - auge * 0.04]), { farbe: '#2a2233' }, [], 0.006);
    k.blatt(kreis(auge * 0.24, 5).map(([a, b]): P2 => [a - s * auge * 0.1 + auge * 0.22, b + auge * 0.26]), { farbe: '#ffffff', licht: [0.6, 0] }, [], 0.011);
    k.blatt(kreis(auge * 0.4, 6).map(([a, b]): P2 => [a + s * auge * 0.75, b * 0.7 - auge * 1.25]), { farbe: '#f29a8c' }, [], -0.004);
  });
  if (mund) k.bei(lage(0, y - auge * 1.15, z + r * 0.06), () => k.bogen(0, 0, 0.034, '#5a2f3a', 1, -2.7, -0.44, 4));
}
const arm = (k: Bastler, lang: number, dick: number, a: Anstrich, hand: Anstrich): void => { k.schlauch([[0, 0.01, 0], [0, -lang * 0.55, -0.015], [0, -lang, 0.02]], (t) => dick * (1 - t * 0.25), 5, a); k.bei(lage(0, -lang - 0.02, 0.025), () => k.kugel(dick * 1.35, 5, hand)); };
const bein = (k: Bastler, lang: number, dick: number, a: Anstrich, schuh: Anstrich): void => { k.schlauch([[0, 0.02, 0], [0, -lang * 0.9, 0]], dick, 5, a); k.bei(lage(0, -lang + 0.045, 0.03).scale(new Vector3(1, 0.75, 1.5)), () => k.kugel(dick * 1.5, 6, schuh)); };
const lider = (k: Bastler, y: number, z: number, auge: number, weit: number, farbe: string): void => { for (const s of [-1, 1]) k.bei(lage(s * weit, y, z, s * 0.32, -0.06), () => { k.blatt(kreis(auge * 1.03, 8), zart(farbe, 0.6), [], 0.016); k.bogen(0, auge * 0.2, auge * 0.6, FARBE.tinte, 1, -2.6, -0.54, 4); }); };
/** Womit sie schleppen: ein halber Fingerhut mit Henkel, darin, was der Markt hergibt. */
function korb(k: Bastler): void {
  k.drehkoerper([[0.11, 0], [0.15, 0.15], [0.13, 0.15], [0.12, 0.09], [0, 0.09]], 8, { farbe: '#c99a5c', muster: 'welle', linie: 0.8 });
  for (const [x, z, f] of [[-0.05, 0.03, '#e2694f'], [0.06, 0.02, '#9ccb86'], [0, -0.05, '#f7cf6a']] as const) k.bei(lage(x, 0.15, z), () => k.kugel(0.058, 5, papp(f, 0.7)));
}
const BAU: Readonly<Record<Rasse, Partial<Record<Teil, (k: Bastler) => void>>>> = {
  glimmer: {
    rumpf(k) {
      k.drehkoerper([[0.1, 0.3], [0.135, 0.4], [0.11, 0.56], [0.06, 0.68]], 7, zart(A));
      // Die Stola: ein kurzer Umhang mit hellem Saum.
      k.drehkoerper([[0.205, 0.5], [0.15, 0.6], [0.07, 0.69]], 8, papp(C, 0.8)); k.drehkoerper([[0.21, 0.485], [0.207, 0.52]], 8, zart('#fdf3e0', 0));
      // Der Hinterleib ist ihre Laterne.
      k.bei(lage(0, 0.4, -0.21, 0, 0.55), () => { k.kugel(0.17, 8, { farbe: D, linie: 0.8, licht: [0.35, 0.95] }, 0.23); for (const [r, y] of [[0.172, -0.02], [0.15, 0.11]] as const) k.drehkoerper([[r, y - 0.012], [r, y + 0.012]], 8, zart(A, 0)); });
    },
    kopf(k) {
      k.bei(lage(0, 0.13, 0.02), () => k.kugel(0.185, 8, zart(B), 0.17));
      // Die Haube liegt hinten über dem Kopf und schaut vorn etwas vor.
      k.bei(lage(0, 0.13, -0.025, 0, -0.42), () => k.drehkoerper([[0.215, 0.0], [0.2, 0.09], [0.12, 0.18], [0, 0.205]], 9, papp(A, 0.8), -1));
      gesicht(k, 0.18, 0.115, 0.19, 0.062, 0.078);
    },
    lid(k) { lider(k, 0.115, 0.19, 0.062, 0.078, B); },
    fuehlerR(k) { k.schlauch([[0, 0, 0], [0.04, 0.12, 0.03], [0.1, 0.19, 0.09]], (t) => 0.014 - t * 0.006, 4, zart(A, 0.5)); k.bei(lage(0.11, 0.2, 0.1), () => k.kugel(0.032, 5, { farbe: D, linie: 0.6, licht: [0.4, 0.9] })); },
    armR(k) { arm(k, 0.28, 0.036, zart(A, 0.6), zart(B, 0.6)); },
    beinR(k) { bein(k, 0.33, 0.034, zart(A, 0.6), zart(C, 0.6)); },
    // Zwei harte Flügeldecken über dem Licht.
    fluegelR(k) { k.bei(lage(0.045, -0.12, -0.11, 0.35, 0.75), () => k.blatt([[-0.05, 0.12], [-0.06, -0.12], [0.0, -0.27], [0.09, -0.16], [0.1, 0.02], [0.05, 0.12]], papp(A, 0.8))); },
    geraet(k) {
      // Ein Stab mit einem Splitter vom Stein.
      k.schlauch([[0, -0.32, 0], [0, 0.62, 0]], 0.017, 4, { ...HOLZ, linie: 0.6 }); k.bei(lage(0, 0.63, 0), () => { k.drehkoerper([[0.03, 0], [0.055, 0.06], [0, 0.2]], 5, { farbe: '#7df0d2', linie: 0.8, licht: [0.4, 1] }, 2); k.drehkoerper([[0.05, -0.02], [0.05, 0.03]], 6, KUPFER); });
    },
  },
  ruessler: {
    rumpf(k) {
      k.bei(lage(0, 0.45, -0.05, 0, 0.12), () => {
        k.kugel(0.31, 10, papp(A, 1), 0.33);
        // Naht der Flügeldecken, Punkte, hinten herum.
        for (let i = 0; i < 5; i++) { const a = 0.35 + i * 0.42, b = a + 0.42; k.linie([0, Math.cos(a) * 0.334, -Math.sin(a) * 0.314], [0, Math.cos(b) * 0.334, -Math.sin(b) * 0.314], 1.5); }
        for (const [w, h, r] of [[2.5, 0.12, 0.062], [-2.5, 0.12, 0.062], [2.72, -0.1, 0.05], [-2.72, -0.1, 0.05], [1.9, 0, 0.055], [-1.9, 0, 0.055]] as const) { const q = Math.sqrt(1 - (h / 0.33) ** 2) * 0.313; k.bei(lage(Math.sin(w) * q, h, Math.cos(w) * q, w, -h * 1.6), () => k.blatt(kreis(r, 7), zart(D, 0))); }
      });
      k.bei(lage(0, 0.42, 0.1).scale(new Vector3(1, 1, 0.9)), () => k.kugel(0.245, 9, zart(B), 0.265));
      // Der Werkzeuggürtel.
      k.bei(lage(0, 0.32, 0.03), () => { k.drehkoerper([[0.3, -0.035], [0.31, 0.035]], 10, papp('#7a4a2c', 0.8)); for (const [w, f] of [[0.55, '#8d5f35'], [-0.6, '#8d5f35'], [1.45, '#a9b3bd']] as const) k.bei(lage(Math.sin(w) * 0.3, -0.06, Math.cos(w) * 0.3, w), () => k.brett(0.1, 0.11, 0.06, papp(f, 0.7))); });
      k.bei(lage(-0.3, 0.32, 0.06, -1.4), () => { k.linie([0, 0.02, 0.05], [0, -0.17, 0.05], 5, '#c99a5c'); k.bei(lage(0, 0.02, 0.05), () => k.quader(0.11, 0.045, 0.045, { ...STAHL, linie: 0.6 })); });
      k.bei(lage(0, 0.32, 0.345), () => k.blatt(kreis(0.045, 6), papp('#eab95c', 0.7)));
    },
    kopf(k) {
      k.bei(lage(0, 0.12, 0), () => k.kugel(0.185, 8, zart(B), 0.17));
      // Der Rüssel, neugierig nach vorn und ein wenig aufgestülpt.
      k.schlauch([[0, 0.08, 0.15], [0, 0.03, 0.27], [0, -0.03, 0.36], [0, -0.02, 0.41]], (t) => 0.052 - t * 0.014, 6, zart(B)); k.bei(lage(0, -0.015, 0.415, 0, 1.3), () => k.drehkoerper([[0.046, 0], [0.05, 0.02], [0.03, 0.03], [0, 0.026]], 6, zart(A, 0.6)));
      gesicht(k, 0.18, 0.14, 0.175, 0.06, 0.092, false);
      // Der Helm ist eine halbe Kapsel, vorn eine Lampe.
      k.bei(lage(0, 0.16, -0.02, 0, -0.16), () => { k.drehkoerper([[0.225, 0], [0.225, 0.025], [0.19, 0.03], [0.17, 0.12], [0.1, 0.18], [0, 0.195]], 9, papp(C, 0.9), 0.4); k.drehkoerper([[0.193, 0.035], [0.19, 0.07]], 9, zart('#fdf3e0', 0)); });
      k.bei(lage(0, 0.25, 0.175, 0, -0.2), () => { k.brett(0.075, 0.075, 0.05, { ...STAHL, linie: 0.7 }); k.blatt(kreis(0.032, 6).map(([x, y]): P2 => [x, y + 0.037]), { farbe: WARM, licht: [0.5, 0.8] }, [], 0.03); });
    },
    lid(k) { lider(k, 0.14, 0.175, 0.06, 0.092, B); },
    // Die Fühler sitzen auf dem Rüssel und haben ein Knie.
    fuehlerR(k) { k.linie([0, 0.04, 0], [0.11, 0.08, 0.02], 2.4, '#5a3b2a'); k.linie([0.11, 0.08, 0.02], [0.15, 0.03, 0.1], 2.4, '#5a3b2a'); k.bei(lage(0.153, 0.025, 0.107), () => k.kugel(0.024, 4, zart(A, 0.5))); },
    armR(k) { arm(k, 0.24, 0.044, zart(A, 0.6), papp('#fdf3e0', 0.6)); },
    beinR(k) { bein(k, 0.2, 0.05, zart(A, 0.6), papp('#7a4a2c', 0.7)); },
    geraet(k) {
      // Ein Schraubenschlüssel.
      k.bei(lage(0, 0, 0.02, Math.PI / 2, 0, 1.2), () => { k.quader(0.045, 0.3, 0.025, { ...STAHL, linie: 0.7 }); k.bei(lage(0, 0.3, 0.012), () => k.blatt([[-0.03, 0], [0.03, 0], [0.075, 0.05], [0.07, 0.13], [0.03, 0.1], [0.025, 0.06], [-0.025, 0.06], [-0.03, 0.1], [-0.07, 0.13], [-0.075, 0.05]], { ...STAHL, linie: 0.8 })); });
    },
  },
  falter: {
    rumpf(k) {
      k.drehkoerper([[0.11, 0.24], [0.15, 0.36], [0.12, 0.52], [0.08, 0.64]], 7, flausch(B)); for (const y of [0.34, 0.42]) k.drehkoerper([[0.152 - (y - 0.34) * 0.2, y - 0.014], [0.151 - (y - 0.34) * 0.25, y + 0.014]], 7, zart(A, 0));
      // Kragen aus Pelz.
      k.bei(lage(0, 0.62, 0.01), () => k.drehkoerper([[0.1, -0.07], [0.185, -0.02], [0.17, 0.05], [0.09, 0.08]], 9, flausch(B, 0.9), -1));
      // Tasche am langen Riemen.
      k.linie([-0.1, 0.62, 0.15], [0.17, 0.33, 0.12], 3, '#7a4a2c'); k.bei(lage(0.18, 0.2, 0.07, 1.1), () => { k.brett(0.17, 0.14, 0.09, papp(D, 0.8)); k.bei(lage(0, 0.08, 0.05), () => { k.blatt([[-0.085, 0.06], [-0.085, 0], [0, -0.035], [0.085, 0], [0.085, 0.06]], papp(D, 0.8), [], 0.004); k.blatt(kreis(0.017, 5).map(([x, y]): P2 => [x, y - 0.012]), { farbe: '#fdf3e0' }, [], 0.008); }); });
    },
    kopf(k) {
      k.bei(lage(0, 0.12, 0.01), () => k.kugel(0.19, 8, flausch(B), 0.165));
      // Zwei Büschel als Ohren, damit der Umriss nicht nur rund ist.
      for (const s of [-1, 1]) k.bei(lage(s * 0.13, 0.22, -0.02, 0, 0, -s * 0.5), () => k.drehkoerper([[0.05, 0], [0.035, 0.05], [0, 0.11]], 5, flausch(B, 0.6)));
      gesicht(k, 0.18, 0.105, 0.187, 0.066, 0.084);
    },
    lid(k) { lider(k, 0.105, 0.187, 0.066, 0.084, B); },
    // Große Federn.
    fuehlerR(k) { k.bei(lage(0, 0, 0, 0.25, -0.12, -0.55), () => { const f: P2[] = [[0, 0]]; for (let i = 0; i < 5; i++) { const y = 0.05 + i * 0.066, b = [0.062, 0.088, 0.09, 0.07, 0.04][i]!; f.push([b, y + 0.035], [b * 0.36, y + 0.043]); } f.push([0, 0.42]); for (let i = 4; i >= 0; i--) { const y = 0.05 + i * 0.066, b = [0.062, 0.088, 0.09, 0.07, 0.04][i]!; f.push([-b * 0.36, y + 0.043], [-b, y + 0.035]); } k.blatt(f, { farbe: C, linie: 0.7 }); k.linie([0, 0, 0.004], [0, 0.4, 0.004], 1.4, '#fdf3e0'); }); },
    armR(k) { arm(k, 0.26, 0.034, flausch(B, 0.6), zart(C, 0.6)); },
    beinR(k) { bein(k, 0.26, 0.034, flausch(B, 0.6), zart(C, 0.6)); },
    fluegelR(k) {
      const form = (g: number): P2[] => ([[0, 0.02], [0.17, 0.0], [0.33, -0.2], [0.4, -0.47], [0.27, -0.6], [0.14, -0.55], [0.05, -0.62], [0, -0.4]] as const).map(([x, y]): P2 => [0.17 + (x - 0.17) * g, -0.3 + (y + 0.3) * g]);
      k.blatt(form(1), { farbe: C, linie: 1 }); for (const z of [-0.008, 0.008]) k.blatt(form(0.84), { farbe: A, muster: 'flausch' }, [], z);
      for (const [z, u] of [[-0.014, 1], [0.014, 1]] as const) { k.blatt(kreis(0.075 * u, 8).map(([x, y]): P2 => [x + 0.22, y - 0.36]), { farbe: '#fdf3e0' }, [], z); k.blatt(kreis(0.045 * u, 7).map(([x, y]): P2 => [x + 0.22, y - 0.36]), { farbe: D }, [], z * 1.4); }
    },
    geraet(k) { // Ein Fächer aus einem Stück Etikett.
      k.linie([0, -0.03, 0.02], [0, 0.1, 0.05], 3, '#c99a5c'); k.bei(lage(0, 0.08, 0.05), () => k.blatt([[0, 0], [0.13, 0.12], [0.09, 0.2], [0, 0.23], [-0.09, 0.2], [-0.13, 0.12]], papp('#fdf3e0', 0.8)));
    },
  },
};

/** Was an ihnen strahlt: an welchem Teil, wo, wie weit und wie stark. Ohne Farbe ist es ihr viertes Kleid. */
const SCHEIN: Readonly<Record<Rasse, readonly { teil: Teil; ort: Ort; r: number; stark: number; farbe?: string }[]>> = {
  glimmer: [{ teil: 'rumpf', ort: [0, 0.38, -0.24], r: 0.6, stark: 0.26 }, { teil: 'geraet', ort: [0, 0.72, 0], r: 0.45, stark: 0.4, farbe: '#7df0d2' }],
  ruessler: [{ teil: 'kopf', ort: [0, 0.29, 0.22], r: 0.24, stark: 0.4, farbe: WARM }],
  falter: [],
};

/** Für die Ferne: alles Runde hat weniger Ecken. */
class Grob extends Bastler {
  override drehkoerper(profil: readonly P2[], ecken: number, a?: Anstrich, hart?: number): void { super.drehkoerper(profil, Math.max(4, Math.ceil(ecken * 0.6)), a, hart); }
  override schlauch(punkte: Parameters<Bastler['schlauch']>[0], radius: Parameters<Bastler['schlauch']>[1], _ecken: number, a?: Anstrich): void { super.schlauch(punkte, radius, 3, a); }
}
/** Baut ein Volk als zwei Körper, Flächen und Linien, mit der Nummer des Teils und dem Farbplatz an jeder Ecke. */
function koerper(rasse: Rasse, fein: boolean, grob = false): [InstancedBufferGeometry, InstancedBufferGeometry] {
  const k = grob ? new Grob() : new Bastler(), bau = BAU[rasse], halt = new Group();
  for (const t of TEILE) {
    const g = k.gelenk(t), rechts = t.endsWith('L') ? (`${t.slice(0, -1)}R` as Teil) : null;
    k.an(g, () => { if (t === 'trage') korb(k); else if (rechts) k.bei(new Matrix4().makeScale(-1, 1, 1), () => bau[rechts]?.(k)); else bau[t]?.(k); });
  }
  const satz = { stoffe: [undefined, undefined, undefined], uniformen: { uTag: { value: 1 }, uZeit: { value: 0 } } } as unknown as Stoffsatz;
  const { netze } = k.fertig(halt, 'hoch', fein ? 0 : 0.65, satz), marken = PLATZ.map((p) => new Color(p));
  netze[2]!.geometry.dispose();
  return [netze[0]!, netze[1]!].map((n) => {
    const alt = n.geometry, ecken = alt.getAttribute('position').count, si = alt.getAttribute('skinIndex'), f = alt.getAttribute('color'), teil = new Float32Array(ecken), platz = new Float32Array(ecken), g = new InstancedBufferGeometry();
    const seite = alt.getAttribute('aSeite'), ende = alt.getAttribute('aEnde'), index = Array.from(alt.index!.array), links = (i: number): boolean => TEILE[teil[i]!]!.endsWith('L');
    for (let i = 0; i < ecken; i++) {
      teil[i] = si.getX(i);
      const p = marken.findIndex((m) => Math.abs(m.r - f.getX(i)) < 1e-6 && Math.abs(m.g - f.getY(i)) < 1e-6 && Math.abs(m.b - f.getZ(i)) < 1e-6);
      if (p >= 0) { platz[i] = p + 1; f.setXYZ(i, 1, 1, 1); }
      // Links ist gespiegelt, und im Spiegel zeigt die Hülle für den Umriss nach innen.
      if (seite?.getX(i) === 0 && links(i)) ende!.setXYZ(i, -ende!.getX(i), -ende!.getY(i), -ende!.getZ(i));
    }
    if (seite) for (let i = 0; i < index.length; i += 3) if (seite.getX(index[i]!) === 0 && links(index[i]!)) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
    for (const [name, a] of Object.entries(alt.attributes)) if (!['skinIndex', 'skinWeight', 'aStueck', 'aHalb'].includes(name)) g.setAttribute(name, a);
    g.setAttribute('aTeil', new BufferAttribute(teil, 1)); g.setAttribute('aPlatz', new BufferAttribute(platz, 1)); g.setIndex(index);
    g.instanceCount = 0;
    return g;
  }) as [InstancedBufferGeometry, InstancedBufferGeometry];
}

// ---------------------------------------------------------------- Zeichnen

/** Ein Käfer, wie er im Bild steht, örtlich. `kopf`: Kinder haben einen großen. */
export interface Kaeferbild { rasse: Rasse; farbe: number; gross: number; kopf: number; x: number; y: number; z: number; dreh: number; h: Haltung }
/** So hoch ist einer mit `gross` 1, ohne Fühler. */
export const hoehe = (r: Rasse): number => GERUEST[r].hoch;

const FARBE_AB = TEILE.length * 3, BREIT = FARBE_AB + 4, HAUCHE = 160;
interface Volk { rasse: Rasse; zeilen: Float32Array; tafel: DataTexture; formen: readonly [InstancedBufferGeometry, InstancedBufferGeometry, InstancedBufferGeometry]; farben: readonly (readonly Color[])[]; weg(): void }

export class Kaeferschar {
  readonly netze: Mesh[] = [];
  private readonly voelker: Volk[];
  private readonly hauch: InstancedBufferGeometry; private readonly orte = new Float32Array(HAUCHE * 4); private readonly toene = new Float32Array(HAUCHE * 4); private hauche = 0; private readonly hauchfarbe: Material;
  private readonly m = TEILE.map(() => new Matrix4()); private readonly wurzel = new Matrix4(); private readonly t = new Matrix4(); private readonly e = new Euler(); private readonly v = new Vector3(); private readonly kugel = new Sphere();
  /** Dreiecke je Käfer: Flächen und Linien nah, gröbere Flächen fern. Für die Messung. */
  readonly dreiecke: Readonly<Record<Rasse, readonly number[]>>;

  constructor(eltern: Group, guete: Guete, u: Stadtuniformen, private readonly platz: number) {
    const fein = guete === 'hoch';
    this.voelker = RASSEN.map((rasse) => {
      const zeilen = new Float32Array(BREIT * platz * 4), tafel = new DataTexture(zeilen, BREIT, platz, RGBAFormat, FloatType), [weit, ohneTusche] = koerper(rasse, fein, true), formen = [...koerper(rasse, fein), weit] as const, { stoffe, entsorgen } = kaeferstoffe(guete, u, tafel, FARBE_AB);
      tafel.minFilter = tafel.magFilter = NearestFilter; tafel.needsUpdate = true;
      ohneTusche.dispose();
      // Beide Formen lesen dieselbe Tafel: die nahen von vorn, die fernen von hinten.
      formen.forEach((g, i) => { g.setAttribute('iReihe', new InstancedBufferAttribute(Float32Array.from({ length: platz }, (_, r) => (i === 2 ? platz - 1 - r : r)), 1)); this.haenge(eltern, g, stoffe[i % 2]!, `${rasse}-${['flaechen', 'linien', 'fern'][i]}`, i % 2); });
      return { rasse, zeilen, tafel, formen, farben: FARBEN[rasse].map((f) => f.map((c) => new Color(c))), weg() { tafel.dispose(); for (const g of formen) g.dispose(); entsorgen(); } };
    });
    this.dreiecke = Object.fromEntries(this.voelker.map((v) => [v.rasse, v.formen.map((g) => g.index!.count / 3)])) as unknown as Record<Rasse, number[]>;
    this.hauch = new InstancedBufferGeometry();
    this.hauch.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); this.hauch.setIndex([0, 1, 2, 0, 2, 3]);
    this.hauch.setAttribute('iOrt', new InstancedBufferAttribute(this.orte, 4)); this.hauch.setAttribute('iTon', new InstancedBufferAttribute(this.toene, 4)); this.hauch.instanceCount = 0;
    this.haenge(eltern, this.hauch, (this.hauchfarbe = hauchstoff(u)), 'hauch', 2);
  }
  private haenge(eltern: Group, g: InstancedBufferGeometry, stoff: Material, name: string, nach: number): void {
    const n = new Mesh(g, stoff); n.name = name; n.frustumCulled = false; n.renderOrder = nach; n.raycast = () => {}; n.visible = false; eltern.add(n); this.netze.push(n);
  }
  private setze(teil: number, eltern: Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, g = 1, ordnung: 'YXZ' | 'ZXY' = 'YXZ'): Matrix4 {
    this.t.makeRotationFromEuler(this.e.set(rx, ry, rz, ordnung)); if (g !== 1) this.t.scale(this.v.set(g, g, g)); this.t.setPosition(x, y, z);
    return this.m[teil]!.multiplyMatrices(eltern, this.t);
  }
  /** Aus der Haltung die Lagen aller Teile. */
  private stell(b: Kaeferbild): void {
    const g = GERUEST[b.rasse], { h } = b, w = this.wurzel.makeRotationY(b.dreh).scale(this.v.set(b.gross, b.gross, b.gross)).setPosition(b.x, b.y + h.hoch * b.gross, b.z), huefte = g.bein[1];
    // Gebeugt wird um die Hüfte.
    this.e.set(h.neig, 0, h.wieg, 'YXZ'); this.t.makeRotationFromEuler(this.e); this.v.set(0, -huefte, 0).applyMatrix4(this.t); this.t.setPosition(this.v.x, this.v.y + huefte, this.v.z);
    const rumpf = this.m[0]!.multiplyMatrices(w, this.t), kopf = this.setze(1, rumpf, ...g.kopf, h.kopfX - h.neig * 0.6, h.kopfY, h.kopfZ, b.kopf);
    this.setze(2, kopf, 0, 0, 0, 0, 0, 0, h.lid > 0.5 ? 1 : 1e-4);
    for (const [i, s] of [[0, -1], [1, 1]] as const) {
      this.setze(3 + i, kopf, s * g.fuehler[0], g.fuehler[1], g.fuehler[2], h.fuehler * 0.6, 0, -s * h.fuehler);
      this.setze(5 + i, rumpf, s * g.arm[0], g.arm[1], g.arm[2], i ? h.armRx : h.armLx, 0, s * (i ? h.armRz : h.armLz), 1, 'ZXY');
      this.setze(7 + i, w, s * g.bein[0], g.bein[1], g.bein[2], i ? h.beinR : h.beinL, 0, 0);
      this.setze(9 + i, rumpf, s * g.fluegel[0], g.fluegel[1], g.fluegel[2], -h.fluegel * 0.5, b.rasse === 'falter' ? -s * (0.5 - h.fluegel * 1.2) : s * h.fluegel * 0.9, s * h.fluegel * 0.5);
    }
    this.setze(11, rumpf, ...g.trage, -h.neig, 0, 0, Math.max(1e-4, h.trage));
    // Der Stab bleibt aufrecht, der Schlüssel folgt der Hand.
    this.setze(12, this.m[6]!, ...g.hand, b.rasse === 'ruessler' ? 0 : -h.armRx - h.neig, 0, b.rasse === 'ruessler' ? 0 : -h.armRz, Math.max(1e-4, h.geraet));
  }
  private fleck(x: number, y: number, z: number, r: number, farbe: Color | null, stark: number): void {
    if (this.hauche >= HAUCHE) return;
    this.orte.set([x, y, z, r], this.hauche * 4); this.toene.set(farbe ? [farbe.r, farbe.g, farbe.b, stark] : [0.012, 0.01, 0.04, -stark], this.hauche * 4); this.hauche++;
  }
  /** Zeichnet, wer im Bild ist: die Nächsten zuerst, ab `fern` gröber und ohne Linien, ab `weg` gar nicht. `schatten`: wer sonst noch einen braucht. */
  zeige(alle: readonly Kaeferbild[], schatten: readonly { x: number; y: number; z: number; r: number }[], auge: Vector3, kegel: Frustum, fern: number, weg: number): void {
    this.hauche = 0;
    for (const s of schatten) this.fleck(s.x, s.y + 0.02, s.z, s.r, null, 0.5);
    const da = alle.flatMap((b) => { const d = Math.hypot(b.x - auge.x, b.y + 0.5 - auge.y, b.z - auge.z); this.kugel.center.set(b.x, b.y + 0.6 * b.gross, b.z); this.kugel.radius = 0.95 * b.gross; return d < weg && kegel.intersectsSphere(this.kugel) ? [{ b, d }] : []; }).sort((p, q) => p.d - q.d);
    for (const v of this.voelker) {
      let weit = 0, nah = 0;
      for (const { b, d } of da) {
        if (b.rasse !== v.rasse || nah + weit >= this.platz) continue;
        this.stell(b);
        const ab = (d < fern ? nah : this.platz - 1 - weit) * BREIT * 4, farben = v.farben[b.farbe % v.farben.length]!;
        this.m.forEach(({ elements: e }, i) => { for (let r = 0; r < 3; r++) { const o = ab + (i * 3 + r) * 4; v.zeilen[o] = e[r]!; v.zeilen[o + 1] = e[4 + r]!; v.zeilen[o + 2] = e[8 + r]!; v.zeilen[o + 3] = e[12 + r]!; } });
        farben.forEach((c, i) => { v.zeilen.set([c.r, c.g, c.b, 1], ab + (FARBE_AB + i) * 4); });
        this.fleck(b.x, b.y + 0.018, b.z, 0.36 * b.gross, null, 0.5);
        for (const s of SCHEIN[b.rasse]) { if (s.teil === 'geraet' && b.h.geraet < 0.5) continue; this.v.set(...s.ort).applyMatrix4(this.m[TEILE.indexOf(s.teil)]!); this.fleck(this.v.x, this.v.y, this.v.z, s.r * b.gross, s.farbe ? farbeVon(s.farbe) : farben[3]!, s.stark); }
        if (d < fern) nah++; else weit++;
      }
      if (nah + weit) v.tafel.needsUpdate = true;
      [nah, nah, weit].forEach((n, i) => { v.formen[i]!.instanceCount = n; this.netze[RASSEN.indexOf(v.rasse) * 3 + i]!.visible = n > 0; });
    }
    for (const n of ['iOrt', 'iTon']) this.hauch.getAttribute(n).needsUpdate = true;
    this.hauch.instanceCount = this.hauche; this.netze[9]!.visible = this.hauche > 0;
  }
  entsorgen(): void { for (const v of this.voelker) v.weg(); this.hauch.dispose(); this.hauchfarbe.dispose(); }
}
const gemischt = new Map<string, Color>();
const farbeVon = (hex: string): Color => { let c = gemischt.get(hex); if (!c) gemischt.set(hex, (c = new Color(hex))); return c; };
