/**
 * Die Möbel der Garage und der Vorratsschrank davor in der Küche. Wie bei den anderen (riesenmoebel.ts) gilt: Wo man anstößt, ist auch etwas, und oben ist jedes so
 * breit, wie man darauf steht. Was sich daran rührt (Pupillen, Strudel, Blitz, Toast), hängt garagenleben.ts davor; die Maße dafür stehen hier.
 */
import { Matrix4 } from 'three';

import type { MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { HOLZ, kasten, kreis, rundeck } from './formen';
import { BEINUEBERSTAND, front, kerben, vor, type Bau } from './riesenmoebel';

const R = Math.PI / 2;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const STAHL = papp('#a9b3bd'), DUNKEL = papp('#4b4458');

/** Wer in den Gläsern wohnt. Ort im Regal (x, Unterkante), Farbe, und je Auge Lage und Größe, vom Boden des Glases aus. */
export interface Wesen { x: number; y: number; saft: string; haut: string; form: readonly P2[]; augen: readonly (readonly [x: number, y: number, r: number])[] }
export const GLASREGAL = { boeden: [0.12, 1.92, 3.72], spalten: [-2.2, -0.74, 0.74, 2.2], glas: 0.6, vorn: 0.68 } as const;
const [UNTEN, MITTE, OBEN] = GLASREGAL.boeden, [S0, S1, S2, S3] = GLASREGAL.spalten;
const blob = (b: number, h: number, zacken: number, wie: number): P2[] => Array.from({ length: 18 }, (_, i): P2 => { const w = (i / 18) * 2 * Math.PI, r = 1 + wie * Math.sin(w * zacken); return [Math.cos(w) * b * r, h + Math.sin(w) * h * 0.92 * r]; });
export const WESEN: readonly Wesen[] = [
  // Eines mit einem großen Auge, eines mit dreien, zwei Schüchterne und eines, das nur aus Zähnen besteht.
  { x: S1, y: UNTEN, saft: '#8fd0c4', haut: '#6f5aa8', form: blob(0.36, 0.42, 5, 0.08), augen: [[0, 0.52, 0.2]] },
  { x: S3, y: UNTEN, saft: '#d7e08a', haut: '#c2604f', form: blob(0.38, 0.4, 3, 0.1), augen: [[-0.17, 0.5, 0.1], [0.17, 0.5, 0.1], [0, 0.72, 0.09]] },
  { x: S0, y: MITTE, saft: '#f0b7cf', haut: '#5f9460', form: blob(0.34, 0.46, 7, 0.07), augen: [[-0.13, 0.64, 0.12], [0.14, 0.6, 0.12]] },
  { x: S2, y: MITTE, saft: '#a9cdea', haut: '#e0a93a', form: blob(0.4, 0.36, 2, 0.08), augen: [[-0.15, 0.42, 0.13], [0.15, 0.42, 0.13]] },
  { x: S1, y: OBEN, saft: '#c9b3ea', haut: '#3f7f8f', form: blob(0.33, 0.44, 6, 0.1), augen: [[0, 0.6, 0.15]] },
];
/** Der Strudel in der Waschmaschine: Mitte und Halbmesser, von der Mitte der Maschine aus. */
export const STRUDEL = { y: 1.42, r: 0.94, vorn: 1.4 } as const;
/** Der Toaster obenauf: So groß ist sein Rumpf, und hier springt das Brot heraus. */
export const ROBOTER = { b: 2.8, unten: 1.75, oben: 3.4, t: 2.1, auge: { x: 0.62, y: 0.98, r: 0.3 } } as const;
/** `blitze`: in diesen Richtungen schlägt es ein, einmal davon zum Raumschiff hin. */
export const GEWITTER = { r: 1.06, wolke: 2.36, wasser: 0.72, blitze: [-R, 0.5, 2.2] } as const;
/** Von der Wolke bis ins Wasser. */
export const BLITZ: readonly P2[] = [[0.02, GEWITTER.wolke - 0.2], [-0.32, 1.5], [-0.06, 1.5], [-0.24, GEWITTER.wasser], [0.3, 1.72], [0.05, 1.72], [0.32, GEWITTER.wolke - 0.2]];

/** Ein Einmachglas mit Deckel. Durchsichtig ist hier nichts: Man sieht den Saft, und wer darin wohnt, klebt innen an der Scheibe. */
function einmachglas(k: Bastler, saft: string, deckel: string): void {
  const r = GLASREGAL.glas;
  k.drehkoerper([[r - 0.1, 0], [r, 0.08], [r, 1.0], [r - 0.12, 1.15], [r - 0.12, 1.22]], 10, { ...papp(saft, 1.2), licht: [0.12, 0.34] });
  k.bei(lage(0, 1.18, 0), () => k.drehkoerper([[r - 0.06, 0], [r - 0.06, 0.2], [0, 0.22]], 10, papp(deckel, 1.1)));
  k.bei(lage(-0.2, 0.56, r - 0.03, -0.36), () => k.fleck(FLECK.schein, 0.07, 0.34, '#ffffff', 0.5, 0.3));
}
/** Drei Hammerschläge breite Nieten in einer Reihe. */
const nieten = (k: Bastler, von: number, bis: number, y: number, n: number, z = 0.012): void => { for (let i = 0; i < n; i++) k.bei(lage(von + ((bis - von) * i) / (n - 1), y, z), () => k.blatt(kreis(0.055, 6), { farbe: '#6d6780', linie: 0.7 })); };

export const GARAGENBAU: Partial<Record<MoebelArt, Bau>> = {
  /** Hoch wie die Küchenzeile, und ringsum so gekerbt, dass man hinaufkommt. Vorn zeigt ein gelber Pfeil nach oben: Dort beginnt die Rutsche. */
  vorratsschrank(k, { b: tief, t: b, y: h }) {
    const holz: Anstrich = { farbe: '#8fb59a', muster: 'tischholz', gross: 2, linie: 1.4 }, tuer = papp('#a9cbb0', 1.2);
    k.quader(tief - 0.16, 0.4, b - 0.16, { ...holz, farbe: '#6d8f78' });
    k.bei(lage(0, 0.4, 0), () => k.quader(tief - 0.1, h - 0.7, b - 0.1, holz));
    k.bei(lage(0, h - 0.3, 0), () => k.quader(tief, 0.3, b, { ...holz, farbe: '#7da48a' }));
    kerben(k, tief - 0.1, b - 0.1, h, '#5f8069');
    // Er steht mit dem Rücken zur Wand der Garage: Die Türen gehen nach Westen auf, in die Küche hinein.
    vor(k, tief / 2 - 0.05, -R, () => {
      for (const s of [-1, 1]) {
        front(k, s * b * 0.235, 0.55, b * 0.42, 1.15, tuer, 'quer');
        // Oben Glastüren: dahinter Dosen und Gläser.
        k.bei(lage(s * b * 0.235, 1.85, 0), () => {
          k.bei(lage(0, 0, 0.05), () => { for (const e of [-1, 1]) k.bei(lage((e * (b * 0.42 - 0.24)) / 2, 0, 0), () => k.brett(0.24, 3, 0.1, tuer)); for (const y of [0, 1.4, 2.78]) k.bei(lage(0, y, 0), () => k.brett(b * 0.42 - 0.48, 0.22, 0.1, tuer)); });
          k.bei(lage(0, 1.5, 0.012), () => k.blatt(kasten(b * 0.42 - 0.3, 2.9), { farbe: '#4f6a5c' }));
          for (const [i, farbe] of (s < 0 ? ['#d9785f', '#e3b558', '#7fa7b4'] : ['#a2588c', '#c8d77a', '#d9785f']).entries()) for (const y of [0.26, 1.66]) {
            const x = (i - 1) * 0.5;
            k.bei(lage(x, y, 0.02), () => k.blatt([[-0.2, 0], [0.2, 0], [0.2, 0.62 + ((i + (y > 1 ? 1 : 0)) % 2) * 0.24], [-0.2, 0.62 + ((i + (y > 1 ? 1 : 0)) % 2) * 0.24]], { ...papp(y > 1 ? farbe : '#e9e2cf', 1.1) }));
          }
          k.bei(lage(0, 1.5, 0.026), () => { for (const x of [-0.36, 0.5]) k.fleck(FLECK.schein, 0.1, 1.1, '#ffffff', 0.4, 0.25, 0.3); });
        });
      }
      k.bei(lage(0, 2.7, 0.12), () => { k.blatt(kreis(0.52, 18), { ...papp(FARBE.senf, 1.4), licht: [0.2, 0.4] }); k.zug([[0, -0.3], [0, 0.26]], FARBE.tinte, 11, 0.01); k.zug([[-0.22, 0.04], [0, 0.3], [0.22, 0.04]], FARBE.tinte, 11, 0.01); });
    });
  },

  /** Drei Böden voller Einmachgläser. Aus fünfen schaut jemand heraus. */
  glasregal(k, { b, t, y: h }) {
    const holz: Anstrich = { ...HOLZ, farbe: '#7d6474', gross: 2, linie: 1.3 }, { boeden, spalten, vorn } = GLASREGAL;
    for (const s of [-1, 1]) k.bei(lage(s * (b / 2 - 0.1), 0, 0), () => k.quader(0.2, h - 0.2, t, holz));
    k.bei(lage(0, 0, -t / 2 + 0.06), () => k.quader(b - 0.4, h - 0.2, 0.12, { ...holz, farbe: '#54414e', linie: 0 }));
    for (const y of boeden) k.bei(lage(0, y - 0.12, 0), () => k.quader(b - 0.4, 0.14, t - 0.04, holz));
    k.bei(lage(0, h - 0.2, 0), () => k.quader(b + 0.02, 0.2, t, holz));
    for (const w of WESEN) k.bei(lage(w.x, w.y, 0.06), () => {
      einmachglas(k, w.saft, '#5b6166');
      k.bei(lage(0, 0.04, vorn - 0.07), () => { k.blatt(w.form, { farbe: w.haut, muster: 'stift', linie: 1.4 }); for (const [x, y, r] of w.augen) k.bei(lage(x, y, 0.012), () => k.blatt(kreis(r, 14), { farbe: '#ffffff', linie: 1.2, licht: [0.25, 0.6] })); });
    });
    // Dazwischen, was man so aufhebt: eingelegte Zahnräder, ein Hirn, ein Stapel Kassetten, eine Kiste ohne Boden.
    k.bei(lage(spalten[2], boeden[0], 0.06), () => { einmachglas(k, '#e3c98a', FARBE.terrakotta); k.bei(lage(0, 0.55, vorn - 0.07), () => { k.blatt(Array.from({ length: 20 }, (_, i): P2 => { const w = (i / 20) * 2 * Math.PI, r = i % 4 < 2 ? 0.36 : 0.27; return [Math.cos(w) * r, Math.sin(w) * r]; }), papp('#8d999c', 1.2), [kreis(0.12, 10)]); }); });
    k.bei(lage(spalten[3], boeden[1], 0.06), () => { einmachglas(k, '#b9e0b0', FARBE.senf); k.bei(lage(0, 0.55, vorn - 0.07), () => { k.blatt(blob(0.36, 0.28, 8, 0.07).map(([x, y]): P2 => [x, y - 0.28]), papp('#e58fb4', 1.3)); k.zug([[0, 0.24], [0.04, 0], [-0.03, -0.24]], '#a9557a', 2.6, 0.01); for (const s of [-1, 1]) k.zug([[s * 0.24, 0.12], [s * 0.12, 0.02], [s * 0.22, -0.1]], '#a9557a', 2.2, 0.01); }); });
    k.bei(lage(spalten[0], boeden[0], 0.1), () => { for (let i = 0; i < 4; i++) k.bei(lage((i % 2) * 0.06, i * 0.26, 0, (i % 3) * 0.08 - 0.06), () => { k.quader(1.0, 0.24, 0.9, papp(['#4b4458', '#d9785f', '#5f97a8', '#4b4458'][i]!, 1.1)); k.bei(lage(0, 0.12, 0.456), () => k.blatt(kasten(0.66, 0.14), { farbe: FARBE.creme, linie: 0.8 })); }); });
    k.bei(lage(spalten[1], boeden[1], 0.1), () => { k.quader(1.1, 1.0, 1.0, { ...papp('#d9b98a', 1.2), muster: 'pappe' }); k.bei(lage(0, 0.5, 0.506), () => { k.bogen(0, 0.12, 0.17, FARBE.tinte, 5, -0.5, 3.4, 8); k.zug([[0.14, 0.03], [0, -0.08], [0, -0.16]], FARBE.tinte, 5); k.blatt(kreis(0.035, 6).map(([x, y]): P2 => [x, y - 0.28]), { farbe: FARBE.tinte }, [], 0.004); }); });
    // Oben ein altes Funkgerät, ein Spielzeug-Saturn und ein leeres Glas.
    k.bei(lage(spalten[0], boeden[2], 0.1), () => { k.quader(1.2, 0.9, 0.8, papp('#8d7fa6', 1.3)); k.bei(lage(0, 0.45, 0.406), () => { k.blatt(kreis(0.26, 12).map(([x, y]): P2 => [x - 0.24, y]), { farbe: '#cfe7a0', linie: 1.1, licht: [0.3, 0.7] }); k.zug([[-0.44, 0], [-0.32, 0.1], [-0.24, -0.12], [-0.14, 0.08], [-0.04, 0]], '#4f8377', 2.4, 0.006); for (const y of [-0.16, 0.16]) k.bei(lage(0.34, y, 0), () => k.blatt(kreis(0.1, 8), { farbe: FARBE.creme, linie: 1 })); }); k.schlauch([[0.4, 0.9, 0], [0.5, 1.35, 0]], 0.03, 4, STAHL); });
    k.bei(lage(spalten[2], boeden[2], 0.1), () => { k.bei(lage(0, 0.62, 0), () => k.kugel(0.4, 10, papp('#e0a93a', 1.3))); k.bei(lage(0, 0.62, 0, 0, 0.3, 0.3), () => k.drehkoerper([[0.5, 0], [0.66, 0.03], [0.5, 0.06]], 16, papp('#d9785f', 1.1))); k.drehkoerper([[0.3, 0], [0.1, 0.2]], 8, HOLZ); });
    k.bei(lage(spalten[3], boeden[2], 0.06), () => { einmachglas(k, '#dfe9e6', '#5b6166'); k.bei(lage(0, 0.5, vorn - 0.07), () => { k.blatt(kasten(0.6, 0.34), { farbe: FARBE.creme, linie: 1.1 }); k.zug([[-0.2, -0.04], [-0.1, 0.06], [0, -0.05], [0.1, 0.06], [0.2, -0.03]], FARBE.terrakotta, 3, 0.006); }); });
  },

  /** Hinter dem Bullauge geht es irgendwohin. Zwei Socken sind schon halb hindurch. Es schaut in den Raum hinein, neben ihr geht die Treppe herunter. */
  waschmaschine(k, { b, t, y: h }) {
    const lack = papp('#e4e0ea', 1.5), { y, r } = STRUDEL;
    k.quader(b - 0.1, 0.22, t - 0.1, DUNKEL);
    k.bei(lage(0, 0.22, 0), () => k.quader(b, h - 0.22, t, lack));
    vor(k, t / 2, 0, () => {
      k.bei(lage(0, h - 0.34, 0.006), () => { k.blatt(kasten(b - 0.24, 0.5), papp('#8d7fa6', 1.2)); for (const x of [-0.95, -0.5]) k.bei(lage(x, 0, 0), () => { k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.17, 0], [0.17, 0.1], [0, 0.12]], 10, papp(FARBE.creme, 1.1))); k.zug([[0, 0], [0.08, 0.1]], FARBE.tinte, 2.4, 0.13); }); k.bei(lage(0.6, 0, 0.008), () => k.blatt(kasten(0.9, 0.28), { farbe: '#2b2830', linie: 1 })); k.bei(lage(0.6, 0, 0.014), () => { for (const x of [-0.24, 0, 0.24]) k.blatt(kasten(0.14, 0.18).map(([a, c]): P2 => [a + x, c]), { farbe: '#ff8a5c', licht: [0.7, 1] }); }); });
      // Der Ring um das Bullauge, die Tür steht offen.
      k.bei(lage(0, y, 0.1), () => { k.platte(kreis(r + 0.24, 24), 0.1, papp('#a9b3bd', 1.5), STAHL, STAHL, [kreis(r, 24)]); nieten(k, -r - 0.12, r + 0.12, 0, 2, 0.01); });
      k.bei(lage(0, y, 0.004), () => k.blatt(kreis(r + 0.02, 24), { farbe: '#2a2140' }));
      for (const [x, yy, w, farbe] of [[-0.62, -0.5, 0.5, FARBE.terrakotta], [0.56, 0.4, -2.2, '#6fd6d0']] as const) k.bei(lage(x, y + yy, 0.13, 0, 0, w), () => { k.blatt([[-0.11, -0.34], [0.11, -0.34], [0.11, 0.04], [0.32, 0.16], [0.3, 0.32], [0.04, 0.34], [-0.11, 0.2]], { farbe, muster: 'stoff', linie: 1.2 }); k.zug([[-0.11, -0.22], [0.11, -0.22]], FARBE.creme, 5, 0.006); });
    });
    // Hinten gehen zwei Schläuche in die Wand, einer glüht.
    for (const [x, farbe, licht] of [[-0.7, '#6d6780', undefined], [0.1, '#6fd6d0', [0.3, 0.7]]] as const) k.schlauch([[x, h - 0.4, -t / 2 + 0.1], [x, h + 0.5, -t / 2 + 0.1], [x + 0.2, h + 0.9, -t / 2 + 0.04]], 0.12, 6, { ...papp(farbe, 1), ...(licht ? { licht } : {}) });
  },

  /** Rot, zwei Reihen Schubladen, eine klemmt. */
  werkzeugkiste(k, { b, t, y: h }) {
    const rot = papp('#c8432f', 1.5);
    k.quader(b, h - 0.12, t, rot);
    k.bei(lage(0, h - 0.12, 0), () => k.quader(b, 0.12, t, papp('#a33524', 1.3)));
    vor(k, t / 2, Math.PI, () => {
      for (const [y, hh] of [[0.1, 0.5], [0.66, 0.34], [1.04, 0.28]] as const) for (const s of [-1, 1]) {
        const klemmt = y > 1 && s > 0 ? 0.16 : 0;
        k.bei(lage(s * b * 0.24, y, 0.03 + klemmt), () => { k.brett(b * 0.46, hh, 0.06 + klemmt * 2, papp('#d9583f', 1.1)); k.bei(lage(0, hh / 2 - 0.05, 0.05 + klemmt), () => k.brett(0.6, 0.1, 0.08, STAHL)); });
      }
      // Ein Aufkleber, wie man sie sammelt.
      k.bei(lage(-1.12, 0.35, 0.07, 0, 0, 0.2), () => { k.blatt(kreis(0.18, 12), { farbe: '#cfe7a0', linie: 1 }); for (const x of [-0.07, 0.07]) k.bei(lage(x, 0.02, 0.004), () => k.blatt(kreis(1, 8).map(([p, q]): P2 => [p * 0.045, q * 0.07]), { farbe: FARBE.tinte })); });
    });
    for (const s of [-1, 1]) vor(k, b / 2, s * R, () => k.schlauch([[-0.35, h * 0.7, 0], [-0.35, h * 0.7, 0.14], [0.35, h * 0.7, 0.14], [0.35, h * 0.7, 0]], 0.05, 5, STAHL));
  },

  /** Halb Toaster, halb noch nichts: Der linke Arm fehlt, das Kabel dafür hängt schon. Er steht auf einer Palette. */
  roboter(k, { b, t }) {
    const { b: bb, unten, oben, t: tt } = ROBOTER, blech = papp('#9fb8c4', 1.6);
    for (const x of [-1, 0, 1]) k.bei(lage(x * (b / 2 - 0.2), 0, 0), () => k.quader(0.3, 0.2, t, { ...HOLZ, linie: 1.1 }));
    for (let i = 0; i < 4; i++) k.bei(lage(0, 0.2, -t / 2 + 0.33 + i * 0.65), () => k.quader(b, 0.1, 0.56, { ...HOLZ, farbe: '#d2aa78', linie: 1.1 }));
    // Beine aus Federn und Schuhe aus alten Bügeleisen, dazwischen eine Kiste, an der er lehnt.
    for (const s of [-1, 1]) k.bei(lage(s * 0.86, 0.3, -0.12), () => {
      k.polster([[-0.4, -0.5], [0.4, -0.5], [0.44, 0.2], [0, 0.95], [-0.44, 0.2]].map(([x, y]): P2 => [x! * 0.95, y!]), [[1, 0], [1, 0.16], [0.7, 0.42], [0, 0.42]], papp('#d9785f', 1.3));
      k.bei(lage(0, 0.4, 0.05), () => { for (let i = 0; i < 5; i++) k.bei(lage(0, i * 0.2, 0, 0, 0.12), () => k.drehkoerper([[0.2, 0], [0.3, 0.05], [0.2, 0.1]], 9, STAHL)); });
    });
    k.bei(lage(0, 0.3, 0.55), () => k.quader(1.5, unten - 0.34, 1.0, { ...papp('#d9b98a', 1.2), muster: 'pappe' }));
    k.bei(lage(0, unten, 0), () => {
      k.polster(rundeck(bb, tt, 0.42, 3), [[0.94, 0], [1, 0.14], [1, 1.35], [0.95, oben - unten - 0.04]], blech);
      k.bei(amBoden(0, oben - unten - 0.035, 0), () => { k.blatt(rundeck(bb * 0.95, tt * 0.95, 0.4, 3), { ...blech, farbe: '#b4c9d3' }); for (const y of [-0.42, 0.42]) k.blatt(rundeck(2.0, 0.34, 0.12).map(([x, q]): P2 => [x, q + y]), { farbe: '#2b2830', linie: 1.3 }, [], 0.006); });
      vor(k, tt / 2 + 0.01, Math.PI, () => {
        const { x, y, r } = ROBOTER.auge;
        for (const s of [-1, 1]) k.bei(lage(s * x, y, 0), () => { k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[r + 0.08, 0], [r + 0.08, 0.1], [r, 0.12]], 14, STAHL)); k.bei(lage(0, 0, 0.13), () => k.blatt(kreis(r, 14), { farbe: s < 0 ? '#fff6c9' : '#5b5668', linie: 1.2, ...(s < 0 ? { licht: [0.6, 1] as const } : {}) })); });
        // Der Mund ist das Krümelfach.
        k.bei(lage(0, 0.34, 0.01), () => { k.blatt(rundeck(1.5, 0.36, 0.1), { farbe: '#2b2830', linie: 1.3 }); for (let i = 0; i < 6; i++) k.blatt(kasten(0.17, 0.2).map(([p, q]): P2 => [p - 0.55 + i * 0.22, q + 0.05]), { farbe: FARBE.creme, linie: 0.9 }, [], 0.006); });
      });
      // Rechts ein Arm mit Zange, links nur das Kabel.
      k.schlauch([[-bb / 2 + 0.05, 0.9, 0], [-bb / 2 - 0.12, 0.7, -0.3], [-bb / 2 - 0.06, -0.3, -0.7], [-bb / 2 + 0.2, -1.0, -0.95]], 0.12, 6, STAHL);
      k.bei(lage(-bb / 2 + 0.24, -1.08, -0.98, 0.4), () => { for (const s of [-1, 1]) k.bei(lage(s * 0.13, -0.24, 0, 0, 0, -s * 0.3), () => k.quader(0.1, 0.34, 0.14, papp('#e0a93a', 1.1))); });
      for (const [i, farbe] of [FARBE.terrakotta, FARBE.senf, '#6fd6d0'].entries()) k.schlauch([[bb / 2 - 0.06, 0.92, -0.1 + i * 0.1], [bb / 2 + 0.08, 0.8, -0.1 + i * 0.12], [bb / 2 + 0.06 - i * 0.03, 0.34 - i * 0.12, -0.16 + i * 0.16]], 0.04, 4, papp(farbe, 0.9));
    });
  },

  /** Ein Gewitter, eingemacht: oben hängen die Wolken, unten schwappt ein kleines Meer, und darauf fährt ein Papierschiff. */
  gewitterglas(k, { b, y: h }, ecken) {
    const r = b / 2, { r: ri, wolke, wasser, blitze } = GEWITTER, n = Math.max(16, ecken), klar: Anstrich = { farbe: '#c4dbe6', muster: 'stift', linie: 1.4, licht: [0.1, 0.24] };
    const an = (w: number, y: number, bau: () => void, vor = 0.02): void => k.bei(lage(0, 0, 0, w), () => k.bei(lage(0, y, ri + vor), bau));
    // Das Glas selbst sieht man unten am dicken Boden und oben am Hals; dazwischen den Himmel, der zum Wasser hin heller wird.
    k.drehkoerper([[r - 0.14, 0], [r - 0.02, 0.1], [r - 0.02, 0.24]], n, klar);
    k.bei(lage(0, 0.24, 0), () => k.drehkoerper([[ri, 0], [ri, wasser - 0.24]], n, { farbe: '#4f86b8', muster: 'stift', linie: 0 }));
    k.bei(lage(0, wasser, 0), () => k.drehkoerper([[ri, 0], [ri, 0.62]], n, { farbe: '#8d96cc', muster: 'stift', linie: 0, licht: [0.12, 0.34] }));
    k.bei(lage(0, wasser + 0.62, 0), () => k.drehkoerper([[ri, 0], [ri, wolke + 0.2 - wasser - 0.62]], n, { farbe: '#5a639f', muster: 'stift', linie: 0, licht: [0.1, 0.3] }));
    k.bei(lage(0, wolke + 0.2, 0), () => k.drehkoerper([[r - 0.02, 0], [r - 0.02, 0.16], [r - 0.2, 0.44], [r - 0.2, 0.5]], n, klar));
    k.bei(lage(0, 3.0, 0), () => k.drehkoerper([[r - 0.1, 0], [r - 0.04, 0.1], [r - 0.04, h - 3.04], [0, h - 3.0]], n, { farbe: '#c79a5e', muster: 'pappe', linie: 1.4 }));
    // Wolken, flach an die Scheibe gedrückt: Sie sind darin und nicht davor.
    for (let i = 0; i < 6; i++) an((i / 6) * 2 * Math.PI, wolke + (i % 2) * 0.1 - 0.04, () => {
      for (const [x, y, g] of [[-0.4, -0.02, 0.27], [-0.02, 0.08, 0.36], [0.38, 0, 0.29]] as const) k.bei(lage(x, y, -0.36 * x * x, x * 0.9).multiply(new Matrix4().makeScale(1, 0.82, 0.3)), () => k.kugel(g, 8, { farbe: i % 2 ? '#b9bede' : '#d4d8ee', muster: 'papier', linie: 1.2 }));
    }, -0.02);
    // Blitze; hell zucken sie in garage.ts darüber.
    for (const w of blitze) an(w, 0, () => k.blatt(BLITZ, { farbe: '#ffd23f', linie: 1.5, licht: [0.5, 0.9] }), 0.06);
    // Regen zwischen den Blitzen.
    for (let i = 0; i < 9; i++) an(i * 0.7 + 0.12, 0, () => { for (const [x, y] of [[-0.2, 1.95], [0.02, 1.62], [0.2, 1.84], [-0.1, 1.3]] as const) k.linie([x, y, 0], [x - 0.06, y - 0.24, 0], 3, '#dbe9f8'); });
    // Wellen: ein Kranz aus Kämmen, jeder zweite höher.
    for (let i = 0; i < 12; i++) an((i / 12) * 2 * Math.PI, wasser, () => { const y = i % 2 ? 0.16 : 0.1; k.blatt([[-0.3, -0.2], [0.3, -0.2], [0.3, 0], [0.16, y * 0.5], [0.04, y], [-0.1, y * 0.8], [-0.2, 0.02], [-0.3, 0]], { farbe: '#4f86b8', muster: 'stift' }); k.zug([[0.3, 0], [0.16, y * 0.5], [0.04, y], [-0.1, y * 0.8], [-0.2, 0.02], [-0.3, 0]], '#e4f1fb', 4.5, 0.006); });
    for (const [w, dreh] of [[-R - 0.62, 0.14], [1.3, -0.12]] as const) an(w, wasser + 0.1, () => k.bei(lage(0, 0, 0, 0, 0, dreh), () => {
      k.blatt([[-0.2, -0.1], [0.2, -0.1], [0.36, 0.14], [-0.36, 0.14]], papp(FARBE.creme, 1.4));
      k.blatt([[-0.18, 0.14], [0.18, 0.14], [0, 0.52]], papp('#fffdf4', 1.4), [], 0.004);
      k.zug([[0, 0.14], [0, 0.5]], '#b7ac94', 2, 0.01);
    }), 0.05);
    // Ein Streifen Licht auf der Scheibe, und ein Schildchen am Band, damit es niemand aufmacht.
    for (const w of [-2.75, -0.5, 1.75]) an(w, 1.5, () => k.fleck(FLECK.schein, 0.1, 1.5, '#ffffff', 0.55, 0.3), 0.08);
    k.bei(lage(0, 2.98, 0), () => k.drehkoerper([[r - 0.16, 0], [r - 0.13, 0.05], [r - 0.16, 0.1]], n, papp(FARBE.terrakotta, 0.9)));
    an(Math.PI, 2.72, () => { k.zug([[0, 0.3], [0.03, 0.1]], FARBE.terrakotta, 4); k.bei(lage(0.04, -0.12, 0.004, 0, 0, -0.1), () => { k.blatt(rundeck(0.72, 0.46, 0.08), { farbe: FARBE.creme, linie: 1.3 }); k.blatt([[0.06, 0.17], [-0.12, -0.02], [0, -0.02], [-0.06, -0.17], [0.12, 0.04], [0, 0.04]], { farbe: FARBE.terrakotta }, [], 0.006); }); }, 0.16);
  },

  /** Zwei Schwebereifen übereinander, dazwischen glimmt noch der Antrieb. */
  reifen(k, { b, y: h }, ecken) {
    const r = b / 2, dick = (h - 0.14) / 2, gummi = papp('#4b4458', 1.4);
    for (const i of [0, 1]) k.bei(lage(0, i * (dick + 0.14), 0, i * 0.4), () => {
      k.drehkoerper([[r * 0.5, 0], [r - 0.12, 0], [r, 0.14], [r, dick - 0.14], [r - 0.12, dick], [r * 0.5, dick]], Math.max(14, ecken), gummi);
      k.bei(amBoden(0, dick + 0.004, 0), () => { k.blatt(kreis(r * 0.56, 14), papp('#a9b3bd', 1.2)); k.blatt(kreis(r * 0.3, 8), papp(i ? '#6fd6d0' : '#8d999c', 1.1), [], 0.006); for (let j = 0; j < 8; j++) { const w = (j / 8) * 2 * Math.PI; k.zug([[Math.cos(w) * r * 0.66, Math.sin(w) * r * 0.66], [Math.cos(w) * r * 0.88, Math.sin(w) * r * 0.88]], '#7a7290', 5, 0.004); } });
    });
    k.bei(lage(0, dick, 0), () => k.drehkoerper([[r - 0.16, 0], [r - 0.1, 0.07], [r - 0.16, 0.14]], Math.max(14, ecken), { farbe: '#6fe6dd', licht: [0.6, 1], linie: 0 }));
  },

  schraubstock(k, { b, t, y: h }) {
    k.quader(b, 0.18, t, STAHL);
    for (const s of [-1, 1]) k.bei(lage(s * (b / 2 - 0.16), 0.18, 0), () => k.quader(0.32, h - 0.18, t - 0.1, papp('#5f82a8', 1.3)));
    k.bei(lage(0, 0.3, 0), () => k.quader(b - 0.5, 0.26, 0.3, STAHL));
    // Eingespannt ist ein Kristall, der leise leuchtet.
    k.bei(lage(0, 0.5, 0), () => k.drehkoerper([[0.02, 0], [0.13, 0.16], [0.12, h - 0.62], [0, h - 0.5]], 5, { farbe: '#e58fe0', linie: 1.1, licht: [0.4, 0.9] }, -1));
    k.bei(lage(-b / 2, h * 0.5, 0, 0, 0, R), () => { k.drehkoerper([[0.07, 0], [0.07, 0.34]], 7, STAHL); k.bei(lage(0, 0.28, -0.3, 0, R), () => k.drehkoerper([[0.035, 0], [0.035, 0.6]], 5, STAHL)); });
  },
  werkbankbein(k, { b, t, y: h }) { k.quader(b, h + BEINUEBERSTAND, t, { ...HOLZ, farbe: '#8a6b62', linie: 1.2 }); },

  /** Ein Ohrensessel für einen einzigen kleinen Piloten, oben glatt. */
  pilotensitz(k, { b, y: h }) {
    k.drehkoerper([[0.36, 0], [0.3, 0.08], [0.1, 0.16], [0.1, 0.3]], 10, STAHL);
    k.bei(lage(0, 0.26, 0), () => k.drehkoerper([[0.16, 0], [b / 2, 0.12], [b / 2, h - 0.34], [b / 2 - 0.08, h - 0.26], [0, h - 0.26]], 14, { farbe: '#d9785f', muster: 'stoff', gross: 2, linie: 1.4 }));
    k.bei(amBoden(0, h + 0.004, 0), () => { k.bogen(0, 0, b / 2 - 0.18, FARBE.creme, 3); k.blatt(kreis(0.07, 8), { farbe: FARBE.creme, linie: 0.8 }, [], 0.004); });
  },
  /** Der Motor bewegt sich: sabotage/motor.ts. */
  motor() { /* siehe dort */ },
};
