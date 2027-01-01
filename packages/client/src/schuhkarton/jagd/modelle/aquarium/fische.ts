/**
 * Die vier großen Fische, auf denen man reitet: jeder eine eigene Art mit eigenem Gang, und jeder mit etwas auf dem Rücken, woran man sich festhält. Wo sie sind, rechnet der Kern
 * (beckenleben.ts); hier bekommen sie Körper, Flossen und Schwung.
 *
 * Alle schauen nach +z, ihre Mitte liegt im Ursprung. Der Körper besteht aus Gliedern hintereinander; die Welle läuft von vorn nach hinten durch, jedes Glied etwas später als das davor.
 */
import { Matrix4, Vector3, type Bone } from 'three';

import type { Fischlage } from '@brauweg/schuhkarton-kern/jagd/beckenleben';

import { lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { GLIMMT, LEUCHTET, papp as pappe, type P3 } from '../terrarien/bauteile';
import { klemme, R } from './mass';

/** Glatter als alles aus Pappe, und mit ein wenig eigenem Licht: Sie sollen aus der Tiefe auftauchen und nicht darin verschwinden. */
const papp = (farbe: string, linie = 1.2, licht: readonly [number, number] = [0.14, 0.3]): Anstrich => ({ ...pappe(farbe, linie, licht), muster: 'papier' });

interface Glied { /** Hier hängt es am Glied davor (z, dort gemessen). */ an: number; bau: (k: Bastler, fein: boolean) => void }
interface Bau {
  glieder: readonly Glied[];
  /** Brustflosse der linken Seite (+x), um ihre Wurzel gebaut; rechts steht sie gespiegelt. */
  flosse: { ort: P3; bau: (k: Bastler, s: 1 | -1) => void };
  /** Schläge je Sekunde und wie weit sie ausholen (Bogenmaß je Glied). */
  takt: number; weite: number;
  /** Hier fasst man zu: über der Mitte des Fisches. */
  griff: P3;
  /** Kleiner als gebaut, wenn seine Bahn dicht an die Scheibe führt. */
  gross?: number;
}

/** Ein Rumpf aus Querschnitten: wo, wie breit, von wo bis wo hoch. `eck`: 2 ist rund, mehr wird kantig. */
function rumpf(k: Bastler, n: number, a: Anstrich, schnitte: readonly (readonly [z: number, breit: number, unten: number, oben: number])[], eck = 2.2): void {
  const ring = ([z, b, u, o]: (typeof schnitte)[number]): P3[] => Array.from({ length: n }, (_, i): P3 => { const w = -(i / n) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w), e = 2 / eck; return [Math.sign(c) * Math.abs(c) ** e * b, (u + o) / 2 + (Math.sign(s) * Math.abs(s) ** e * (o - u)) / 2, z]; });
  k.haut(schnitte.map(ring), a, -1);
}
/** Ein Auge an der Seite, mit Lid. `blick`: wohin die Pupille schaut. */
function auge(k: Bastler, x: number, y: number, z: number, r: number, gier: number, iris: string, lid: number, lidfarbe: string): void {
  k.bei(lage(x, y, z, gier), () => {
    k.blatt(kreis(r, 14), { farbe: '#fffdf4', linie: 1.3 }); k.blatt(kreis(r * 0.66, 11).map(([a, b]): P2 => [a + r * 0.12, b - r * 0.05]), { farbe: iris, licht: GLIMMT }, [], 0.008); k.blatt(kreis(r * 0.4, 9).map(([a, b]): P2 => [a + r * 0.16, b - r * 0.05]), { farbe: '#1f1930' }, [], 0.014); k.blatt(kreis(r * 0.13, 6).map(([a, b]): P2 => [a + r * 0.3, b + r * 0.14]), { farbe: '#ffffff', licht: LEUCHTET }, [], 0.02);
    if (lid > 0) k.blatt(Array.from({ length: 9 }, (_, i): P2 => { const w = Math.PI * (0.5 - lid * 0.5) + (i / 8) * Math.PI * lid; return [Math.cos(w) * r * 1.06, Math.sin(w) * r * 1.06]; }), { farbe: lidfarbe, linie: 1.1 }, [], 0.026);
  });
}
/** Ein Blatt in der Ebene des Rückens: x wird zu z (nach vorn), y bleibt oben. */
const hochkant = (k: Bastler, um: readonly P2[], a: Anstrich, x = 0): void => k.bei(lage(x, 0, 0, -R), () => k.blatt(um, a));
const flecken = (k: Bastler, liste: readonly (readonly [x: number, y: number, z: number, gier: number, neigt: number, r: number])[], ecken: number, a: Anstrich): void => { for (const s of [1, -1] as const) for (const [x, y, z, g, h, r] of liste) k.bei(lage(s * x, y, z, s * g, h), () => k.blatt(kreis(r, ecken), a, [], 0.012)); };

/** Der Koffer: kantig, gemütlich, mit Sechsecken wie Aufklebern und einem Henkel auf dem Rücken. */
const KOFFER: Bau = {
  takt: 1.5, weite: 0.22, griff: [0, 0.56, 0.08], gross: 0.84,
  glieder: [
    { an: 0, bau(k, fein) {
      const a = papp('#6fd6b8', 1.5), n = fein ? 16 : 10, tuch = papp('#a05fb8', 1, GLIMMT);
      rumpf(k, n, a, [[-0.7, 0.0, -0.05, 0.1], [-0.68, 0.2, -0.2, 0.22], [-0.42, 0.4, -0.36, 0.38], [0.1, 0.46, -0.42, 0.46], [0.55, 0.42, -0.38, 0.42], [0.82, 0.26, -0.24, 0.24], [0.9, 0.13, -0.15, 0.1], [0.9, 0.0, -0.05, 0.02]], 3.6);
      // Dicke Lippen, heller Bauch, sechseckige Flecken.
      k.bei(lage(0, -0.03, 0.9, 0, R), () => k.drehkoerper([[0.06, -0.02], [0.15, -0.01], [0.17, 0.04], [0.12, 0.09], [0.05, 0.05]], fein ? 11 : 7, papp('#ffb0a0', 1.3)));
      flecken(k, [[0.475, 0.16, -0.12, R, 0, 0.17], [0.47, -0.16, 0.14, R, 0, 0.13], [0.44, -0.1, -0.38, R + 0.25, 0, 0.11], [0.455, 0.26, 0.26, R, 0, 0.1]], 6, tuch);
      for (const s of [1, -1] as const) auge(k, s * 0.415, 0.14, 0.58, 0.16, s * (R - 0.2), '#ffb84f', 0.62, '#4fb598');
      k.schlauch([[0, 0.42, 0.42], [0, 0.66, 0.32], [0, 0.7, 0.06], [0, 0.64, -0.2], [0, 0.4, -0.32]], (t) => 0.05 + 0.02 * Math.sin(t * Math.PI), fein ? 8 : 6, papp('#ff8f6b', 1.3, GLIMMT));
      hochkant(k, [[-0.3, 0.38], [-0.58, 0.52], [-0.66, 0.34], [-0.6, 0.22]], { farbe: '#ff8f6b', linie: 1.2, licht: GLIMMT });
    } },
    { an: -0.62, bau(k, fein) { rumpf(k, fein ? 10 : 7, papp('#6fd6b8', 1.4), [[0.06, 0.0, 0, 0], [0.05, 0.17, -0.16, 0.18], [-0.2, 0.1, -0.1, 0.11], [-0.34, 0.06, -0.07, 0.07], [-0.34, 0, 0, 0]], 2.6); } },
    { an: -0.3, bau(k) { hochkant(k, [[0.05, 0.05], [-0.12, 0.2], [-0.42, 0.32], [-0.5, 0.12], [-0.44, 0], [-0.5, -0.12], [-0.42, -0.32], [-0.12, -0.2], [0.05, -0.05]], { farbe: '#a05fb8', linie: 1.4, licht: GLIMMT }); } },
  ],
  flosse: { ort: [0.45, -0.08, 0.28], bau(k, s) { k.bei(lage(0, 0, 0, s > 0 ? 0 : Math.PI, s > 0 ? -0.5 : 0.5), () => k.blatt([[0, -0.07], [0.22, -0.16], [0.36, -0.04], [0.34, 0.12], [0.16, 0.12], [0, 0.07]], { farbe: '#ff8f6b', linie: 1.2, licht: GLIMMT })); } },
};
/** Der Segler: lang und schnell, mit einer Flosse wie ein Segel. Am Mast davor hält man sich fest. */
const SEGLER: Bau = {
  takt: 2.3, weite: 0.17, griff: [0, 0.5, 0.25],
  glieder: [
    { an: 0, bau(k, fein) {
      const n = fein ? 14 : 9;
      rumpf(k, n, papp('#8d7be6', 1.5), [[-0.6, 0, 0, 0.02], [-0.58, 0.17, -0.19, 0.2], [-0.2, 0.25, -0.27, 0.27], [0.35, 0.25, -0.25, 0.27], [0.75, 0.17, -0.16, 0.19], [0.95, 0.085, -0.08, 0.1], [1.05, 0.04, -0.02, 0.06], [1.05, 0, 0.02, 0.02]]);
      rumpf(k, n, papp('#fff0dc', 0), [[-0.5, 0, -0.2, -0.2], [-0.3, 0.15, -0.3, -0.1], [0.3, 0.16, -0.285, -0.1], [0.7, 0.09, -0.19, -0.08], [0.85, 0, -0.12, -0.12]]);
      k.schlauch([[0, 0.04, 0.95], [0, 0.07, 1.25], [0, 0.1, 1.6]], (t) => 0.05 * (1 - t) + 0.01, 6, papp('#5d4cc0', 1.3));
      // Das Segel: Strahlen und dazwischen gespanntes Tuch, hinten eingerissen.
      const oben: P2[] = [[0.42, 0.24], [0.4, 0.62], [0.22, 0.92], [0.02, 1.0], [-0.1, 0.86], [-0.2, 0.9], [-0.32, 0.68], [-0.42, 0.66], [-0.5, 0.42], [-0.56, 0.18]];
      hochkant(k, [...oben, [-0.3, 0.2], [0.1, 0.24]], { farbe: '#ff6f9a', muster: 'papier', linie: 1.5, licht: GLIMMT });
      for (const s of [0.007, -0.007]) k.bei(lage(s, 0, 0, -R), () => { for (const [i, p] of oben.slice(1, 9).entries()) k.zug([[0.34 - i * 0.11, 0.24], p], '#a82f62', 2.2); });
      k.schlauch([[0, 0.22, 0.47], [0, 0.5, 0.5], [0, 0.66, 0.42]], 0.035, 6, papp('#ffd27a', 1.2, GLIMMT)); k.bei(lage(0, 0.68, 0.41), () => k.kugel(0.06, 7, papp('#ffd27a', 1, LEUCHTET)));
      for (const s of [1, -1] as const) { auge(k, s * 0.165, 0.06, 0.72, 0.085, s * (R - 0.35), '#ff6f9a', 0.34, '#6a58cf'); k.bei(lage(s * 0.245, -0.02, 0.36, s * (R - 0.1)), () => { for (let i = 0; i < 3; i++) k.zug([[-0.03 - i * 0.07, 0.1], [0 - i * 0.07, 0], [-0.03 - i * 0.07, -0.1]], '#5d4cc0', 2.6, 0.014); }); }
    } },
    { an: -0.52, bau(k, fein) { rumpf(k, fein ? 10 : 7, papp('#8d7be6', 1.4), [[0.06, 0, 0, 0], [0.04, 0.16, -0.18, 0.19], [-0.25, 0.1, -0.12, 0.12], [-0.45, 0.05, -0.06, 0.06], [-0.45, 0, 0, 0]]); hochkant(k, [[-0.08, 0.14], [-0.3, 0.32], [-0.34, 0.1]], { farbe: '#ff6f9a', linie: 1.1, licht: GLIMMT }); hochkant(k, [[-0.08, -0.14], [-0.3, -0.3], [-0.34, -0.1]], { farbe: '#ff6f9a', linie: 1.1, licht: GLIMMT }); } },
    { an: -0.42, bau(k) { hochkant(k, [[0.05, 0.04], [-0.2, 0.22], [-0.52, 0.5], [-0.34, 0.14], [-0.26, 0], [-0.34, -0.14], [-0.52, -0.5], [-0.2, -0.22], [0.05, -0.04]], { farbe: '#ff6f9a', linie: 1.5, licht: GLIMMT }); } },
  ],
  flosse: { ort: [0.22, -0.12, 0.3], bau(k, s) { k.bei(lage(0, 0, 0, s > 0 ? 0 : Math.PI, s > 0 ? -1 : 1), () => k.blatt([[0, -0.05], [0.3, -0.26], [0.5, -0.32], [0.34, -0.04], [0, 0.06]], { farbe: '#ff6f9a', linie: 1.2, licht: GLIMMT })); } },
};
/** Der Wels: dick, dunkel, mit Barteln und Reihen von Lichtern wie ein Nachtbus. Auf dem Rücken hat er eine Reihe weicher Höcker. */
const WELS: Bau = {
  takt: 1.15, weite: 0.26, griff: [0, 0.44, 0.08], gross: 0.74,
  glieder: [
    { an: 0, bau(k, fein) {
      const n = fein ? 15 : 9, a = papp('#2f9aa0', 1.6);
      rumpf(k, n, a, [[-0.6, 0, 0, 0.05], [-0.58, 0.28, -0.24, 0.26], [-0.15, 0.42, -0.36, 0.38], [0.4, 0.5, -0.36, 0.34], [0.78, 0.45, -0.28, 0.22], [0.95, 0.27, -0.18, 0.1], [0.98, 0, -0.04, -0.02]], 2.5);
      rumpf(k, n, papp('#ffe0b0', 0), [[-0.4, 0, -0.3, -0.3], [-0.2, 0.28, -0.4, -0.14], [0.4, 0.38, -0.4, -0.12], [0.75, 0.3, -0.32, -0.12], [0.9, 0, -0.2, -0.2]]);
      // Ein Grinsen von einer Seite zur anderen.
      for (let i = 0; i < 8; i++) { const p = (t: number): P3 => { const w = (t - 0.5) * 2.3; return [Math.sin(w) * 0.475, -0.04 + 0.1 * Math.abs(t - 0.5) * 2, 0.52 + Math.cos(w) * 0.475]; }; k.linie(p(i / 8), p((i + 1) / 8), 2.6, '#173f4a'); }
      for (const s of [1, -1] as const) {
        auge(k, s * 0.335, 0.24, 0.72, 0.12, s * 0.75, '#9dff8a', 0.5, '#236d76');
        for (const [i, [u, v, l]] of ([[0.34, -0.06, 0.34], [0.24, -0.2, 0.3]] as const).entries()) k.schlauch([[s * u, v, 0.86], [s * (u + l * 0.45), v + 0.06 - i * 0.1, 1.05], [s * (u + l * 0.85), v - 0.06 - i * 0.12, 0.95 - i * 0.1]], (t) => 0.032 * (1 - t) + 0.008, 5, papp('#ffb36b', 1.1, GLIMMT));
      }
      flecken(k, [[0.49, 0.02, 0.28, R, 0, 0.055], [0.465, 0.03, 0.06, R + 0.15, 0, 0.055], [0.43, 0.035, -0.15, R + 0.25, 0, 0.05], [0.365, 0.035, -0.36, R + 0.4, 0, 0.045]], 9, { farbe: '#fff2a0', linie: 1.1, licht: [0.9, 1] });
      for (const [z, y, r] of [[0.42, 0.34, 0.13], [0.18, 0.39, 0.16], [-0.1, 0.37, 0.14], [-0.34, 0.31, 0.11]] as const) k.bei(lage(0, y, z), () => k.kugel(r, fein ? 9 : 6, papp('#ffb36b', 1.2, GLIMMT), r * 1.25));
    } },
    { an: -0.52, bau(k, fein) { rumpf(k, fein ? 11 : 7, papp('#2f9aa0', 1.5), [[0.08, 0, 0, 0], [0.06, 0.27, -0.23, 0.25], [-0.3, 0.17, -0.17, 0.18], [-0.6, 0.07, -0.08, 0.1], [-0.6, 0, 0, 0]]); flecken(k, [[0.235, 0.03, -0.08, R + 0.3, 0, 0.04], [0.175, 0.03, -0.28, R + 0.35, 0, 0.035]], 8, { farbe: '#fff2a0', linie: 1, licht: [0.9, 1] }); hochkant(k, [[0.0, -0.18], [-0.3, -0.34], [-0.58, -0.22], [-0.5, -0.06]], { farbe: '#3a9aa6', linie: 1.2 }); } },
    { an: -0.56, bau(k) { hochkant(k, [[0.05, 0.07], [-0.14, 0.24], [-0.4, 0.3], [-0.55, 0.14], [-0.58, -0.06], [-0.45, -0.24], [-0.16, -0.22], [0.05, -0.07]], { farbe: '#3a9aa6', linie: 1.5 }); k.bei(lage(0.008, 0, 0, -R), () => { for (const y of [0.16, 0.02, -0.12]) k.zug([[-0.1, y * 0.5], [-0.46, y]], '#ffb36b', 2.2); }); k.bei(lage(-0.008, 0, 0, -R), () => { for (const y of [0.16, 0.02, -0.12]) k.zug([[-0.1, y * 0.5], [-0.46, y]], '#ffb36b', 2.2); }); } },
  ],
  flosse: { ort: [0.45, -0.2, 0.3], bau(k, s) { k.bei(lage(0, 0, 0, s > 0 ? 0 : Math.PI, s > 0 ? -1.1 : 1.1), () => k.blatt([[0, -0.1], [0.24, -0.24], [0.46, -0.2], [0.5, 0], [0.3, 0.1], [0, 0.08]], { farbe: '#3a9aa6', linie: 1.3 })); } },
};
/** Der Tangdrache: ein langes Band von einem Tier, überall wachsen ihm Blätter. Man hält sich an den Hörnern. */
const blaetter = (k: Bastler, liste: readonly (readonly [z: number, y: number, hoch: number, schief: number, f: number])[]): void => { const F = ['#c84f8a', '#e88a4f', '#8f5fd0']; for (const [z, y, h, s, f] of liste) hochkant(k, ([[-0.05, 0], [0.05, 0], [0.13, 0.4], [0.08, 0.72], [0, 1], [-0.07, 0.76], [-0.14, 0.45]] as const).map(([u, v]): P2 => [z + u * h * 1.5 + v * s * h, y + v * h]), { farbe: F[f]!, muster: 'papier', linie: 1.2, licht: GLIMMT }); };
const DRACHENHAUT = (linie = 1.4): Anstrich => papp('#b9dc5f', linie);
const TANGDRACHE: Bau = {
  takt: 1.35, weite: 0.3, griff: [0, 0.55, 0.42],
  glieder: [
    { an: 0, bau(k, fein) {
      const n = fein ? 12 : 8;
      rumpf(k, n, DRACHENHAUT(1.5), [[-0.45, 0, 0, 0.02], [-0.43, 0.2, -0.2, 0.2], [0.0, 0.26, -0.27, 0.27], [0.4, 0.22, -0.18, 0.28], [0.7, 0.19, -0.1, 0.25], [0.95, 0.11, -0.07, 0.11], [1.12, 0.1, -0.06, 0.08], [1.16, 0, 0, 0]]);
      for (const [z, r] of [[0.0, 0.27], [-0.24, 0.245], [0.24, 0.245]] as const) k.bei(lage(0, z > 0.1 ? 0.03 : 0, z, 0, R), () => k.drehkoerper([[r - 0.02, -0.05], [r + 0.012, -0.03], [r + 0.012, 0.03], [r - 0.02, 0.05]], n, papp('#8dbb3f', 0), -1));
      // Hörner mit Kugeln, daran hält man sich; an der Nase zwei Löcher.
      for (const s of [1, -1] as const) { k.schlauch([[s * 0.08, 0.22, 0.52], [s * 0.16, 0.42, 0.46], [s * 0.3, 0.56, 0.42]], (t) => 0.05 - 0.015 * t, 6, papp('#ffcf7a', 1.2, GLIMMT)); k.bei(lage(s * 0.32, 0.58, 0.41), () => k.kugel(0.065, 7, papp('#ff8fc0', 1, LEUCHTET))); auge(k, s * 0.185, 0.13, 0.66, 0.105, s * (R - 0.3), '#c84f8a', 0.3, '#8dbb3f'); k.bei(lage(s * 0.045, 0.045, 1.135, s * 0.3, -0.3), () => k.blatt(kreis(0.02, 6), { farbe: '#4f6a1f' }, [], 0.02)); }
      blaetter(k, [[0.2, 0.22, 0.46, -0.35, 0], [-0.08, 0.24, 0.58, -0.3, 1], [-0.32, 0.18, 0.44, -0.4, 2], [0.12, -0.24, -0.34, 0.3, 1]]);
    } },
    ...([[-0.4, 0.2, 0], [-0.36, 0.155, 1], [-0.34, 0.11, 2]] as const).map(([an, r, i]): Glied => ({ an, bau(k, fein) { rumpf(k, fein ? 10 : 7, DRACHENHAUT(), [[0.07, 0, 0, 0], [0.05, r, -r, r], [-0.2, r * 0.9, -r * 0.9, r * 0.9], [-0.4, r * 0.72, -r * 0.72, r * 0.72], [-0.41, 0, 0, 0]]); k.bei(lage(0, 0, -0.16, 0, R), () => k.drehkoerper([[r * 0.88, -0.045], [r * 0.95, -0.025], [r * 0.95, 0.025], [r * 0.88, 0.045]], fein ? 10 : 7, papp('#8dbb3f', 0), -1)); blaetter(k, [[-0.02, r * 0.85, 0.42 - i * 0.06, -0.4, (i + 0) % 3], [-0.24, r * 0.8, 0.36 - i * 0.05, -0.5, (i + 1) % 3], [-0.16, -r * 0.8, -0.3 + i * 0.05, 0.4, (i + 2) % 3]]); } })),
    { an: -0.34, bau(k) { blaetter(k, [[-0.06, 0.02, 0.5, -0.9, 0], [-0.06, 0, -0.46, 0.9, 1], [-0.1, 0, 0.3, -1.7, 2]]); } },
  ],
  flosse: { ort: [0.2, -0.05, 0.25], bau(k, s) { k.bei(lage(0, 0, 0, s > 0 ? 0 : Math.PI, s > 0 ? -0.7 : 0.7), () => k.blatt([[0, -0.05], [0.18, -0.16], [0.42, -0.2], [0.52, -0.08], [0.34, 0.06], [0.14, 0.08], [0, 0.05]], { farbe: '#e88a4f', linie: 1.2, licht: GLIMMT })); } },
};
/** In der Reihenfolge ihrer Nummern im Kern: der Gemütliche am Boden, der Schnelle rings ums Becken, der vor der oberen Haut, der über dem Riff. */
export const FISCHBAU: readonly Bau[] = [KOFFER, SEGLER, WELS, TANGDRACHE];
/** Wo man zufasst, im Fisch gemessen (+z ist vorn); für die Haltung der Figur. */
export const FISCHGRIFF: readonly P3[] = FISCHBAU.map((b) => b.griff);

export class Reitfische {
  private readonly teile: readonly { glieder: Bone[]; flossen: readonly [Bone, Bone] }[];
  private readonly schlag = FISCHBAU.map((_, i) => i * 1.7);
  private readonly kurve = FISCHBAU.map(() => 0);
  private readonly neigung = FISCHBAU.map(() => 0);
  private readonly war = FISCHBAU.map((): { x: number; y: number; z: number; winkel: number } | null => null);
  constructor(k: Bastler, fein: boolean) {
    this.teile = FISCHBAU.map((b, nr) => {
      const neu = (name: string, bau: () => void): Bone => { const g = k.gelenk(`fisch-${nr}-${name}`); k.an(g, () => k.stueck(bau)); return g; };
      return { glieder: b.glieder.map((g, i) => neu(`glied-${i}`, () => g.bau(k, fein))), flossen: [neu('flosse-l', () => b.flosse.bau(k, 1)), neu('flosse-r', () => b.flosse.bau(k, -1))] };
    });
  }
  *gelenke(): Generator<Bone> { for (const t of this.teile) { yield* t.glieder; yield* t.flossen; } }
  neu(): void { this.war.fill(null); }
  /** So steil (Bogenmaß) liegt er gerade im Bild, positiv hinauf. */
  steil(nr: number): number { return this.neigung[nr]! * 0.85; }
  /** Je Bild. Wie schnell er schlägt und wie er sich in die Kurve legt, liest er an seinem eigenen Weg ab: So stimmt es auch, wenn ihn jemand lenkt. */
  stelle(nr: number, l: Fischlage, dt: number): void {
    const b = FISCHBAU[nr]!, { glieder, flossen } = this.teile[nr]!, war = this.war[nr], dreht = war ? Math.atan2(Math.sin(l.winkel - war.winkel), Math.cos(l.winkel - war.winkel)) : 0, weg = war ? Math.hypot(l.x - war.x, l.y - war.y, l.z - war.z) : 0, tempo = dt > 0 ? Math.min(8, weg / dt) : 1.5;
    // Trägt er jemanden, sagt niemand, wie steil es geht: Das liest er am eigenen Weg ab.
    const steil = war && dt > 0 && weg > 1e-4 ? klemme(Math.atan2(l.y - war.y, Math.hypot(l.x - war.x, l.z - war.z)), -0.9, 0.9) : war ? 0 : l.neigung;
    this.neigung[nr] = war ? this.neigung[nr]! + (steil - this.neigung[nr]!) * (1 - Math.exp(-dt * 6)) : steil;
    this.war[nr] = { x: l.x, y: l.y, z: l.z, winkel: l.winkel };
    if (dt > 0) { this.schlag[nr]! += dt * b.takt * 2 * Math.PI * (0.55 + 0.28 * Math.min(tempo, 6)); this.kurve[nr]! += (klemme(dreht / dt, -2.5, 2.5) - this.kurve[nr]!) * (1 - Math.exp(-dt * 6)); }
    const s = this.schlag[nr]!, kurve = this.kurve[nr]!, hier = lage(l.x, l.y + 0.03 * Math.sin(s * 0.5), l.z, l.winkel + 0.05 * Math.sin(s), -this.neigung[nr]! * 0.85, -kurve * 0.16).scale(GROSS.setScalar(b.gross ?? 1));
    glieder.forEach((g, i) => {
      // Jedes folgende hängt am vorigen; der Körper biegt sich dabei in die Kurve, der Schwanz zeigt nach außen.
      if (i > 0) hier.multiply(lage(0, 0, b.glieder[i]!.an, b.weite * (0.7 + 0.5 * i / glieder.length) * Math.sin(s - i * 0.85) - kurve * 0.11));
      g.matrix.copy(hier); g.matrixWorldNeedsUpdate = true;
    });
    for (const [i, f] of flossen.entries()) { const q = i ? -1 : 1, [x, y, z] = b.flosse.ort; f.matrix.copy(glieder[0]!.matrix).multiply(HILF.copy(lage(q * x, y, z, q * (0.5 + 0.12 * Math.sin(s * 0.5)), 0, q * (0.25 + 0.42 * Math.sin(s * 0.5 + 0.6))))); f.matrixWorldNeedsUpdate = true; }
  }
}
const HILF = new Matrix4(), GROSS = new Vector3();
