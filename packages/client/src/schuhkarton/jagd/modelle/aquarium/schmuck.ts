/**
 * Was auf dem Grund liegt: die Untertasse, die hier untergegangen ist, versunkene Ruinen, eine Schatztruhe, die ab und zu aufgeht, und lauter Dinge, die jemand verloren hat.
 * Nur das Wrack steht in den Regeln im Weg. Alles andere drückt sich an Wände und Scheiben, damit niemand sichtbar hindurchschwimmt.
 */
import { Matrix4 } from 'three';

import { WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';

import { amBoden, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { fladen, GLIMMT, LEUCHTET, papp, stein, type P3 } from '../terrarien/bauteile';
import { kieshoehe, R } from './mass';

const auf = (k: Bastler, x: number, z: number, dreh: number, bau: () => void, tiefer = 0.03, dx = 0, dz = 0): void => k.bei(lage(x, kieshoehe(x, z) - tiefer, z, dreh, dx, dz), bau);

/** Sie steckt schräg im Kies, der Rand ist auf der Südseite so hoch, dass man darunter an die Kiste kommt. */
function wrack(k: Bastler, fein: boolean): void {
  const n = fein ? 20 : 11, g = WRACK.r, blech = papp('#a9c0d4', 1.5), rost = papp('#d98a4f', 1.1);
  k.bei(lage(WRACK.x, 0.34, WRACK.z, 0.5, -0.1, 0.13), () => {
    k.drehkoerper([[0, -0.3], [g * 0.4, -0.28], [g * 0.82, 0.0], [g * 0.98, 0.14], [g, 0.2], [g * 0.96, 0.27], [g * 0.72, 0.43], [g * 0.5, 0.55], [g * 0.44, 0.57], [0, 0.57]], n, blech, 0.8);
    k.drehkoerper([[g * 1.0, 0.155], [g * 1.035, 0.2], [g * 1.0, 0.25]], n, rost, -1);
    // Die Kuppel ist zur Hälfte zerbrochen: ein Ring mit Zacken, darin der leere Sitz und ein Armaturenbrett, das noch blinkt.
    const kranz = (h: number, q: number, zacke: number): P3[] => Array.from({ length: n }, (_, i): P3 => { const a = -(i / n) * 2 * Math.PI, c = Math.cos(a) > 0.1 ? 0.45 : 1; return [Math.cos(a) * q, 0.55 + h * c + (zacke && i % 2 ? zacke * c : 0), Math.sin(a) * q]; });
    k.haut([kranz(0, g * 0.44, 0), kranz(0.24, g * 0.42, 0), kranz(0.46, g * 0.33, 0.14), kranz(0.42, g * 0.3, 0.14), kranz(0.22, g * 0.38, 0), kranz(0.02, g * 0.4, 0)], papp('#7fe0cf', 1.3, GLIMMT), 0.3);
    k.bei(lage(-0.1, 0.57, 0), () => { k.quader(0.3, 0.16, 0.34, papp('#b0455f', 1.2)); k.bei(lage(-0.16, 0.1, 0, 0, 0, 0.2), () => k.quader(0.08, 0.34, 0.34, papp('#c9566f', 1.2))); });
    k.bei(lage(0.34, 0.56, 0, 0, 0, 0.5), () => { k.quader(0.1, 0.24, 0.4, papp('#3f4a66', 1.1)); for (const [i, f] of ['#8dffb0', '#ff8fc8', '#ffd27a'].entries()) k.bei(lage(-0.06, 0.15, -0.11 + i * 0.11, -R), () => k.blatt(kreis(0.03, 7), { farbe: f, licht: LEUCHTET })); });
    for (let i = 0, m = fein ? 10 : 5; i < m; i++) { const a = (i / m) * 2 * Math.PI + 0.2; k.bei(lage(Math.cos(a) * g * 0.86, 0.335, -Math.sin(a) * g * 0.86, a, 0, -0.6), () => k.kugel(0.085, 6, papp(i % 2 ? '#9bffdf' : '#4f5d78', 1, i % 2 ? LEUCHTET : undefined), 0.05)); }
    // Nähte, Nieten, ein Flicken und das Loch, an dem es gescheitert ist.
    if (fein) for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); k.linie([c * g * 0.53, 0.55, s * g * 0.53], [c * g * 0.94, 0.3, s * g * 0.94], 1.5, '#5d7288'); }
    k.bei(lage(-0.35, 0.475, -0.98, Math.PI, -R + 0.42), () => k.blatt([[-0.34, -0.06], [-0.16, -0.2], [0.05, -0.12], [0.22, -0.22], [0.4, 0.0], [0.18, 0.12], [0.06, 0.24], [-0.1, 0.1], [-0.28, 0.16]], { farbe: '#26304a', linie: 1.6 }, [], 0.03));
    for (const [a, q, b] of [[0.8, 0.7, 0.5], [2.9, 0.62, 0.62], [4.4, 0.72, 0.4], [5.5, 0.66, 0.5]] as const) k.bei(lage(Math.cos(a) * g * q, 0.44 + (0.72 - q) * 0.5, -Math.sin(a) * g * q, a, 0, -0.34), () => k.bei(amBoden(0, 0.02, 0), () => k.blatt(fladen(b, b * 0.6, fein ? 10 : 7, 0.2, a), { farbe: a > 4 ? '#e07fa0' : '#6fbf7a', muster: 'flausch', linie: 0.9 })));
  });
  // Zwei Landebeine stützen sie, ein drittes ist abgerissen und liegt davor.
  for (const [x, z] of [[55.25, 63.0], [57.6, 62.9]] as const) { k.schlauch([[x + (WRACK.x - x) * 0.25, 0.5, z + (WRACK.z - z) * 0.25], [x, kieshoehe(x, z) + 0.02, z]], 0.06, 6, papp('#7f8ca3', 1.1)); auf(k, x, z, 0, () => k.drehkoerper([[0.17, 0], [0.15, 0.08], [0, 0.1]], 8, papp('#7f8ca3', 1.1))); }
  k.schlauch([[57.9, 0.09, 60.9], [58.35, 0.13, 60.6], [58.5, 0.1, 60.35]], 0.06, 6, papp('#7f8ca3', 1.1));
}

/** Ein Gesicht mit drei Augen, in Stein gehauen. */
function gesicht(k: Bastler, g: number, stoff: Anstrich): void {
  void stoff;
  for (const [x, y, q] of [[-0.3, 0.12, 0.15], [0.3, 0.12, 0.15], [0, 0.4, 0.17]] as const) { k.blatt(kreis(q * g, 12).map(([a, b]): P2 => [a * 1.15 + x * g, b + y * g]), { farbe: '#4c6a78', linie: 1.3 }); k.blatt(kreis(q * g * 0.5, 9).map(([a, b]): P2 => [a + x * g, b + y * g]), { farbe: '#9bffe8', linie: 0.9, licht: LEUCHTET }, [], 0.01); }
  k.zug([[-0.34 * g, -0.3 * g], [-0.16 * g, -0.38 * g], [0.16 * g, -0.38 * g], [0.34 * g, -0.3 * g]], '#3b4f5c', 4, 0.01);
}
function ruinen(k: Bastler, fein: boolean): void {
  const stoff = papp('#e3d9c0', 1.3), alt = papp('#c9c6ae', 1.3), n = fein ? 9 : 6;
  const saeule = (hoch: number, bruch: boolean): void => {
    k.quader(0.62, 0.16, 0.62, stoff);
    k.bei(lage(0, 0.16, 0), () => k.drehkoerper([[0.27, 0], [0.22, 0.1], [0.2, hoch * 0.5], [0.185, hoch - 0.12], [0.23, hoch - 0.06], ...(bruch ? [[0.12, hoch + 0.12], [0, hoch - 0.05]] as P2[] : [[0.26, hoch], [0, hoch]] as P2[])], n, stoff, 0.9));
    if (fein) for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI + 0.3; k.linie([Math.cos(a) * 0.226, 0.3, Math.sin(a) * 0.226], [Math.cos(a) * 0.196, hoch - 0.05, Math.sin(a) * 0.196], 1.3, '#9a8f7a'); }
  };
  // Ein Tor aus zwei Säulen dicht an der Ostwand, der Balken hängt schief; daneben ein Stumpf.
  auf(k, 63.45, 60.05, 0.04, () => saeule(3.3, false)); auf(k, 63.45, 62.15, -0.05, () => saeule(3.1, false)); auf(k, 62.3, 63.5, 0.3, () => saeule(1.5, true));
  k.bei(lage(63.45, 3.4, 61.1, R, 0, 0.07), () => { k.quader(2.7, 0.34, 0.56, alt); k.bei(lage(0, 0.17, 0.286), () => { for (const u of fein ? [-0.85, 0, 0.85] : [0]) { k.blatt(kreis(0.11, 9).map(([a, b]): P2 => [a + u, b]), { farbe: '#4c6a78', linie: 1 }); k.blatt(kreis(0.05, 7).map(([a, b]): P2 => [a + u, b]), { farbe: '#9bffe8', licht: LEUCHTET }, [], 0.006); } }); k.bei(lage(0, 0.17, -0.286, Math.PI), () => { for (const u of fein ? [-0.85, 0, 0.85] : [0]) { k.blatt(kreis(0.11, 9).map(([a, b]): P2 => [a + u, b]), { farbe: '#4c6a78', linie: 1 }); k.blatt(kreis(0.05, 7).map(([a, b]): P2 => [a + u, b]), { farbe: '#9bffe8', licht: LEUCHTET }, [], 0.006); } }); });
  // Der Kopf eines Denkmals, zur Hälfte versunken, in der Ecke rechts vorn.
  auf(k, 63.05, 58.5, -0.75, () => k.bei(new Matrix4().makeScale(0.78, 0.78, 0.78), () => {
    k.haut([[0.5, -0.1], [0.72, 0.15], [0.78, 0.6], [0.72, 1.05], [0.5, 1.42], [0.2, 1.56], [0.02, 1.58]].map(([q, y]): P3[] => Array.from({ length: n + 3 }, (_, i): P3 => { const a = -(i / (n + 3)) * 2 * Math.PI; return [Math.cos(a) * q! * 0.95, y!, Math.sin(a) * q! * 0.8]; })), alt, 0.2);
    k.bei(lage(0, 0.72, 0.64, 0, 0.0), () => gesicht(k, 1, stoff));
    for (const s of [-1, 1]) k.bei(lage(s * 0.74, 0.75, 0, 0, 0, s * -0.2), () => k.kugel(0.17, 7, stoff, 0.26));
  }), 0.1, -0.12, 0.1);
  // Zwei Trommeln einer umgestürzten Säule und Platten eines Wegs, der ins Nichts führt.
  for (const [x, z, d] of [[60.15, 63.55, 0.3], [61.0, 63.45, -0.2]] as const) auf(k, x, z, d, () => k.bei(lage(0, 0.2, 0, 0, 0, R), () => k.drehkoerper([[0, 0], [0.22, 0], [0.21, 0.62], [0, 0.62]], n, stoff, 0.9)), 0.02);
  for (const [i, [x, z]] of ([[60.6, 61.9], [61.5, 61.5], [62.3, 61.15]] as const).entries()) k.bei(amBoden(x, kieshoehe(x, z) + 0.045, z, i * 0.5), () => { k.blatt([[-0.36, -0.3], [0.34, -0.33], [0.38, 0.28], [0.05, 0.34], [-0.33, 0.3]], { farbe: '#d8cfb8', muster: 'papier', linie: 1.2 }); k.bogen(0, 0, 0.16, '#a79c84', 2, 0, 5, 9); });
}

/** Die Truhe steht links an der Scheibe. Ihr Deckel hängt an einem eigenen Gelenk, um die Angel gebaut. */
export const TRUHE = { x: 49.0, z: 58.55, dreh: 0.25 } as const;
export function truhendeckel(k: Bastler, fein: boolean): void {
  const holz: Anstrich = { farbe: '#a8683f', muster: 'dielen', linie: 1.4 }, band = papp('#e0b04a', 1.2), n = fein ? 7 : 5, b = 0.52, t = 0.62, rund = (q: number, x: number): P3[] => [...Array.from({ length: n + 1 }, (_, i): P3 => { const a = Math.PI * (i / n); return [x, 0.05 + Math.sin(a) * 0.3 * q, t / 2 - Math.cos(a) * (t / 2) * q]; }), [x, (1 - q) * 0.3, t], [x, (1 - q) * 0.3, 0]];
  const mitte = (x: number): P3[] => rund(1, x).map((): P3 => [x, 0.1, t / 2]);
  k.haut([mitte(-b), rund(1, -b), rund(1, b), mitte(b)], holz, 0.8);
  for (const x of [-0.34, 0.34]) k.haut([rund(1.02, x - 0.06), rund(1.07, x - 0.055), rund(1.07, x + 0.055), rund(1.02, x + 0.06)], band, 0.6);
}
function truhe(k: Bastler, w: Zufall, fein: boolean): void {
  auf(k, TRUHE.x, TRUHE.z, TRUHE.dreh, () => {
    const holz: Anstrich = { farbe: '#a8683f', muster: 'dielen', linie: 1.4 }, band = papp('#e0b04a', 1.2);
    k.quader(1.0, 0.46, 0.6, holz); for (const x of [-0.34, 0.34]) k.bei(lage(x, 0.005, 0), () => k.quader(0.12, 0.46, 0.65, band));
    k.bei(lage(0, 0.34, 0.325), () => { k.blatt(kreis(0.09, 9), { farbe: '#e0b04a', linie: 1.1 }); k.blatt([[-0.018, -0.045], [0.018, -0.045], [0.01, 0.02], [-0.01, 0.02]], { farbe: '#3a2c2a' }, [], 0.006); });
    // Bis an den Rand voll; davor ist einiges herausgerollt.
    k.bei(lage(0, 0.42, 0), () => k.haut([[0.47, 0], [0.4, 0.09], [0.2, 0.14], [0.02, 0.15]].map(([q, y]): P3[] => Array.from({ length: 10 }, (_, i): P3 => { const a = -(i / 10) * 2 * Math.PI; return [Math.cos(a) * q!, y! + 0.02 * Math.sin(i * 3), Math.sin(a) * q! * 0.55]; })), papp('#ffcf4a', 1.1, GLIMMT), 0.9));
  }, 0.02);
  for (let i = 0; i < (fein ? 10 : 3); i++) { const a = w() * 3.1 - 0.2, q = 0.5 + w() * 0.6, x = TRUHE.x + Math.cos(a) * q * 1.1, z = TRUHE.z + 0.25 + Math.sin(a) * q * 0.7; k.bei(lage(x, kieshoehe(x, z) + 0.03 + i * 0.001, z, w() * 6, (w() - 0.5) * 0.5, 0), () => k.drehkoerper([[0, 0], [0.065, 0], [0.065, 0.02], [0, 0.02]], 8, papp(i % 5 ? '#ffcf4a' : '#8ff2ea', 0.9, GLIMMT))); }
}

/** Was in so einem Becken landet. */
function verlorenes(k: Bastler, fein: boolean): void {
  // Schild: Hände weg von der Scheibe. Es steht innen, mit dem Gesicht zu denen draußen.
  auf(k, 55.15, 58.15, Math.PI, () => { k.schlauch([[0, 0, 0], [0, 0.75, 0]], 0.03, 5, papp('#c48f5e', 1)); k.bei(lage(0, 0.95, 0.035, 0, 0, 0.06), () => { k.blatt(kreis(0.3, 14), { farbe: '#fff6e0', muster: 'papier', linie: 1.4 }); k.zug([[-0.02, -0.14], [-0.06, 0.02], [-0.14, 0.1]], '#3a3550', 4, 0.006); for (const u of [-0.06, 0.01, 0.08]) k.zug([[u * 0.6, -0.02], [u, 0.17]], '#3a3550', 4, 0.006); k.bogen(0, 0, 0.25, '#e0503f', 5, 0, 2 * Math.PI, 16); k.zug([[-0.17, 0.17], [0.17, -0.17]], '#e0503f', 5, 0.012); }); k.bei(lage(0, 0.95, 0.03, Math.PI, 0, -0.06), () => k.blatt(kreis(0.3, 14), { farbe: '#c48f5e', muster: 'pappe', linie: 1.2 })); });
  // Ein Handy im Kies. Es geht noch, jemand ruft an.
  auf(k, 60.55, 59.0, 0.6, () => { k.bei(lage(0, 0, 0, 0, -0.35, 0.12), () => { k.brett(0.34, 0.72, 0.05, papp('#3a3550', 1.3)); k.bei(lage(0, 0.37, 0.055), () => { k.blatt([[-0.14, -0.3], [0.14, -0.3], [0.14, 0.3], [-0.14, 0.3]], { farbe: '#7fe8d8', licht: LEUCHTET }); k.blatt(kreis(0.06, 9).map(([a, b]): P2 => [a, b - 0.16]), { farbe: '#3fbf6a', licht: LEUCHTET }, [], 0.006); k.blatt(kreis(0.085, 10).map(([a, b]): P2 => [a, b + 0.08]), { farbe: '#8f6fc8', linie: 0.9 }, [], 0.006); for (const s of [-1, 0, 1]) k.blatt(kreis(0.02, 6).map(([a, b]): P2 => [a + s * 0.045, b + 0.1]), { farbe: '#fffdf4' }, [], 0.012); }); }); }, 0.12);
  // Flaschenpost: Darin steckt ein Zettel, und sie liegt schon so lange, dass etwas darauf wächst.
  auf(k, 53.9, 60.0, 1.1, () => k.bei(lage(0, 0.11, 0, 0, 0, R - 0.18), () => { k.drehkoerper([[0, 0], [0.13, 0], [0.13, 0.36], [0.05, 0.5], [0.05, 0.62], [0, 0.62]], fein ? 9 : 6, papp('#8fe0b0', 1.3, GLIMMT), 0.9); k.bei(lage(0, 0.62, 0), () => k.drehkoerper([[0, 0], [0.045, 0], [0.04, 0.08], [0, 0.08]], 6, papp('#c48f5e', 0.9))); k.bei(lage(0, 0.18, 0.134), () => k.blatt([[-0.07, -0.12], [0.07, -0.12], [0.07, 0.12], [-0.07, 0.12]], { farbe: '#fff3d6', linie: 1 })); }));
  // Der Gartenzwerg hält immer noch die Angel. An ihr hängt ein Schlüssel, hier unten ein guter Köder.
  auf(k, 58.95, 58.3, 2.7, () => {
    k.drehkoerper([[0.2, 0], [0.22, 0.14], [0.17, 0.38], [0.1, 0.44]], 9, papp('#3f8fc4', 1.3)); k.bei(lage(0, 0.52, 0.02), () => k.kugel(0.13, 8, papp('#f2c9a4', 1.1))); k.bei(lage(0, 0.6, 0), () => k.drehkoerper([[0.15, 0], [0.11, 0.14], [0.03, 0.38], [0, 0.4]], 8, papp('#e0503f', 1.3)));
    k.bei(lage(0, 0.46, 0.09, 0, -0.1), () => k.blatt([[-0.13, 0.06], [-0.1, -0.1], [0, -0.22], [0.1, -0.1], [0.13, 0.06]], { farbe: '#fffdf4', muster: 'flausch', linie: 1.2 }, [], 0.03)); for (const s of [-1, 1]) k.bei(lage(s * 0.045, 0.55, 0.148), () => k.blatt(kreis(0.018, 6), { farbe: '#2d2a32' }));
    k.schlauch([[0.18, 0.28, 0.1], [0.3, 0.6, 0.3], [0.42, 1.0, 0.62]], 0.016, 4, papp('#8a5f48', 1)); k.linie([0.42, 1.0, 0.62], [0.44, 0.5, 0.66], 1.2, '#fffdf4'); k.bei(lage(0.44, 0.42, 0.66), () => { k.bogen(0, 0.05, 0.045, '#ffcf4a', 4); k.zug([[0, 0], [0, -0.14], [0.04, -0.14]], '#ffcf4a', 4); });
  });
  // Ein Stiefel, in dem jemand wohnt, und ein Anker, der für dieses Becken viel zu groß ist.
  auf(k, 62.0, 58.25, 2.4, () => { k.haut(([[0.0, 0.0, 0.34], [0.12, 0.0, 0.34], [0.2, 0.02, 0.15], [0.55, 0.0, 0.14], [0.6, 0, 0.16], [0.55, 0, 0.1], [0.3, 0, 0.09]] as const).map(([y, , q], i): P3[] => Array.from({ length: 9 }, (_, j): P3 => { const a = -(j / 9) * 2 * Math.PI; return [Math.cos(a) * (i < 3 ? q : 0.14) * (i < 3 ? 1 : q / 0.14) + (i < 2 ? 0.13 : 0), y, Math.sin(a) * (i < 3 ? 0.14 : q)]; })), papp('#f2c53f', 1.3), 0.4); k.bei(lage(0, 0.47, 0), () => k.drehkoerper([[0.165, 0], [0.165, 0.06]], 9, papp('#d9566f', 0))); }, 0.05, 0.05, 0.1);
  k.stueck(() => { const eisen = papp('#5f6f84', 1.4); k.bei(lage(54.75, kieshoehe(54.7, 63.7) + 0.05, 63.72, 0.1, -0.1, 0.35), () => { k.schlauch([[0, 0, 0], [0, 1.9, 0]], 0.08, 7, eisen); k.schlauch([[-0.62, 0.52, 0], [-0.45, 0.14, 0], [0, -0.02, 0], [0.45, 0.14, 0], [0.62, 0.52, 0]], 0.085, 7, eisen); k.schlauch([[-0.42, 1.55, 0], [0.42, 1.55, 0]], 0.06, 6, eisen); for (const s of [-1, 1]) k.bei(lage(s * 0.62, 0.5, 0, 0, 0, s * 0.35), () => k.drehkoerper([[0.14, 0], [0, 0.22]], 6, eisen)); k.schlauch(Array.from({ length: 9 }, (_, i): P3 => [Math.cos((i / 8) * 2 * Math.PI) * 0.15, 2.05 + Math.sin((i / 8) * 2 * Math.PI) * 0.15, 0]), 0.035, 5, eisen); }); });
}

export function baueSchmuck(k: Bastler, w: Zufall, fein: boolean): void {
  k.stueck(() => wrack(k, fein));
  k.stueck(() => ruinen(k, fein));
  k.stueck(() => truhe(k, w, fein));
  verlorenes(k, fein);
  for (const [x, z, r, f] of [[58.6, 62.9, 0.2, '#9a8fb4'], [53.0, 60.9, 0.14, '#7a7fa6'], [60.2, 60.4, 0.12, '#a79bbd']] as const) stein(k, x, kieshoehe(x, z) - 0.03, z, r, f, fein);
}
