/**
 * Die Kulissen zu den drei Filmen aus dem Wildgarten (wild.ts): neun kleine Bühnenbilder an derselben Stelle, von denen immer nur eines gezeichnet wird. Die Tiere, der Mäher,
 * das Boot, der Damm und die Hecke sind dieselben wie im Garten (modelle/wildgarten/).
 *
 * Gebaut ist nur, was die Kamera sieht. Alles hängt an einem Skelett und kostet drei Zeichenaufrufe, solange ein Film läuft, und sonst keinen.
 */
import type { Bone } from 'three';
import { Group, Matrix4 } from 'three';

import type { Bauart } from '../../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, lage, mische, wuerfel, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Zufall } from '../formen';
import { baueDamm, dammknochen, stelleDamm } from '../wildgarten/damm';
import { baueEichhorn, eichhornknochen, stelleEichhorn } from '../wildgarten/eichhorn';
import { bauePapierboot, bugwelle } from '../wildgarten/boot';
import { baueMaeher, maeherknochen, stelleMaeher } from '../wildgarten/maeher';
import { baueSchneise, schneisenknochen, stelleSchneise } from '../wildgarten/schneise';
import { baueBiber, baueEnte, biberknochen, entenknochen, stelleBiber, stelleEnte } from '../wildgarten/tiere';
import type { Teil } from './drehbuch';
import { fluss, LANDET, MAEHGESICHT, SEE, SPURSTUECKE, STUDIO, STUFEN, type Beweglich, type Szene, type Wildbild } from './wild';

type P3 = readonly [number, number, number];
export interface Wildkulisse { gruppe: Group; stelle: (b: Wildbild | null, t: number) => void; entsorgen: () => void }
const R = Math.PI / 2, RUND = Math.PI * 2;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie }), weit = (farbe: string, linie = 0): Anstrich => ({ farbe, muster: 'stift', gross: 4, linie }), glueht = (farbe: string, licht: readonly [number, number] = [0.9, 0.9]): Anstrich => ({ farbe, linie: 0, licht });
const RINDE: Anstrich = { farbe: '#8d6748', muster: 'dielen', gross: 1.6, linie: 1.6 }, LAUB = ['#6f9f63', '#7fae66', '#8dbb78', '#5e9258'] as const;
const beide = (k: Bastler, form: readonly P2[], a: Anstrich): void => { k.blatt(form, a); k.blatt(form, { ...a, linie: 0 }, [], -0.008, true); };

interface Pinsel { k: Bastler; z: Zufall; fein: boolean; n: number }
/** Eine Krone aus Ballen; `farben` von dunkel nach hell. */
function krone({ k, z, n }: Pinsel, x: number, y: number, q: number, r: number, farben: readonly string[], linie = 1.4): void {
  k.stueck(() => { for (const [a, b, c, g] of [[0, 0, 0, 1], [0.78, -0.25, 0.2, 0.66], [-0.76, -0.2, 0.1, 0.7], [0.2, 0.55, -0.1, 0.62], [-0.25, -0.3, 0.55, 0.6]] as const) k.bei(lage(x + a * r, y + b * r, q + c * r), () => k.kugel(r * g, n, { farbe: farben[Math.floor(z() * farben.length)]!, muster: 'stift', gross: 3, linie }, r * g * 0.86)); });
}
const BLATT: readonly P2[] = [[0, 0], [0.13, 0.16], [0.1, 0.36], [0, 0.5], [-0.1, 0.36], [-0.13, 0.16]];
/** Ein Büschel Blätter um eine Stelle. */
function blaetter({ k, z }: Pinsel, x: number, y: number, q: number, zahl: number, g: number, farben: readonly string[] = LAUB): void {
  k.stueck(() => { for (let i = 0; i < zahl; i++) k.bei(lage(x + (z() - 0.5) * g, y + (z() - 0.5) * g * 0.6, q + (z() - 0.5) * g, z() * RUND, -0.9 + z() * 1.6, z() * 1.2 - 0.6), () => beide(k, BLATT.map(([a, b]): P2 => [a * g, b * g]), papp(farben[Math.floor(z() * farben.length)]!, 1.1))); });
}
/** Ein dicker Ast entlang `p`, oben mit Moos; `r` von der Wurzel zur Spitze. */
function ast({ k, z, n }: Pinsel, p: readonly P3[], r0: number, r1: number, moos = true): void {
  k.stueck(() => {
    k.schlauch(p, (t) => mische(r0, r1, t), n, RINDE);
    if (moos) for (let i = 1; i < p.length - 1; i++) { const [x, y, q] = p[i]!, r = mische(r0, r1, i / (p.length - 1)); k.bei(lage(x + (z() - 0.5) * 0.2, y + r * 0.86, q), () => k.kugel(r * 0.62, 8, { farbe: i % 2 ? '#8fae5a' : '#7f9e4d', muster: 'flausch', linie: 1 }, r * 0.22)); }
  });
}
/** Ein großer Stamm von unten nach oben. */
function stammsaeule({ k, n }: Pinsel, x: number, q: number, r: number, y0: number, y1: number): void {
  k.stueck(() => {
    k.bei(lage(x, 0, q), () => { k.drehkoerper([[r * 1.25, y0], [r * 1.05, mische(y0, y1, 0.25)], [r, mische(y0, y1, 0.6)], [r * 0.9, y1]], n + 6, RINDE, 0.5);
      for (let i = 0; i < 9; i++) { const w = (i / 9) * RUND + 0.2, l = r * 1.06; k.schlauch([[Math.cos(w) * l * 1.08, y0, Math.sin(w) * l * 1.08], [Math.cos(w + 0.1) * l, mische(y0, y1, 0.45), Math.sin(w + 0.1) * l], [Math.cos(w - 0.05) * l * 0.92, y1, Math.sin(w - 0.05) * l * 0.92]], r * 0.085, 5, { ...RINDE, farbe: i % 2 ? '#7b583c' : '#9a7352', linie: 1.2 }); } });
  });
}
/** Wasser oder Weg entlang z: oben eine Fläche, darunter ein Rand. */
function band(k: Bastler, zs: readonly number[], halb: (z: number) => number, y: (z: number) => number, a: Anstrich, x: (z: number) => number = () => 0, tief = 0.4): void {
  k.haut(zs.map((z) => [[x(z) + halb(z), y(z), z], [x(z) - halb(z), y(z), z], [x(z) - halb(z), y(z) - tief, z], [x(z) + halb(z), y(z) - tief, z]] as const), a, 0.5);
}
const boden = (k: Bastler, y: number, b: number, t: number, a: Anstrich, x = 0, q = 0): void => k.bei(amBoden(x, y, q), () => k.blatt(kasten(b, t), a));
function wolke({ k }: Pinsel, x: number, y: number, q: number, g: number, farbe = '#fffdf6'): void { k.bei(lage(x, y, q), () => k.blatt([[-3, 0], [3, 0], [2.7, 0.7], [1.9, 0.8], [1.5, 1.5], [0.4, 1.8], [-0.4, 1.4], [-1.3, 1.6], [-1.9, 0.9], [-2.8, 0.7]].map(([a, b]): P2 => [a! * g, b! * g]), { farbe, muster: 'papier', licht: [0.35, 0.3] })); }
function blume({ k }: Pinsel, x: number, y: number, q: number, g: number, farbe: string): void {
  k.bei(lage(x, y, q, x * 3.1), () => k.stueck(() => { k.schlauch([[0, -0.05, 0], [0.04 * g, 0.4 * g, 0], [0, 0.8 * g, 0.02]], 0.03 * g, 4, papp('#6f9f4f', 0.9)); k.bei(lage(0, 0.82 * g, 0, 0, -0.7), () => { for (let i = 0; i < 6; i++) k.blatt(kreis(0.12 * g, 7).map(([a, b]): P2 => [a + Math.cos(i * 1.047) * 0.15 * g, b + Math.sin(i * 1.047) * 0.15 * g]), papp(farbe, 0.9), [], i * 0.004); k.blatt(kreis(0.1 * g, 8), papp(FARBE.senf, 0.9), [], 0.03); }); }));
}
function halme({ k, z }: Pinsel, x: number, y: number, q: number, g: number, farben: readonly string[] = LAUB, linie = 1): void {
  k.stueck(() => { for (let j = 0; j < 4; j++) { const h = (0.7 + z() * 0.6) * g; k.bei(lage(x + (j - 1.5) * 0.14 * g, y - 0.03, q + (z() - 0.5) * 0.3 * g, z() * 3, 0.1 + z() * 0.2, (j - 1.5) * -0.16), () => beide(k, [[-0.07 * g, 0], [0.07 * g, 0], [0.05 * g, h * 0.6], [0, h], [-0.05 * g, h * 0.6]], papp(farben[Math.floor(z() * farben.length)]!, linie))); } });
}
function stein({ k, z, n }: Pinsel, x: number, y: number, q: number, g: number, nass = false): void {
  const m = n, beule = Array.from({ length: m }, () => 0.8 + z() * 0.4), ring = (r: number, h: number): P3[] => beule.map((b, j) => { const w = -(j / m) * RUND; return [x + Math.cos(w) * r * b * g, y + h * g * (0.85 + 0.3 * beule[(j + 2) % m]!), q + Math.sin(w) * r * b * g * 0.85] as const; });
  k.stueck(() => { k.haut([ring(1.06, -0.4), ring(1, 0.34), ring(0.66, 0.8), ring(0, 0.9)], { farbe: nass ? '#8e99a0' : '#b0b4ac', muster: 'stift', linie: 1.5 }, 0.5); if (!nass) k.haut([ring(0.72, 0.77), ring(0.45, 0.93), ring(0, 0.98)], { farbe: '#8fae5a', muster: 'flausch', linie: 0 }, 0.3); });
}
const GISCHT: Anstrich = { farbe: '#f7fcfb', linie: 1.1, licht: [0.2, 0.25] }, WASSER: Anstrich = { farbe: '#7fc3d8', muster: 'stift', gross: 3, linie: 1.4, licht: [0.12, 0.12] }, TIEF: Anstrich = { farbe: '#5fa9c4', muster: 'stift', gross: 3, linie: 1.2, licht: [0.1, 0.1] };
function gischt({ k, z }: Pinsel, x: number, y: number, q: number, b: number, zahl: number, g = 1): void { k.stueck(() => { for (let i = 0; i < zahl; i++) { const r = (0.14 + z() * 0.16) * g; k.bei(lage(x + ((i + 0.5) / zahl - 0.5) * b, y + r * 0.4 + z() * 0.1, q + (z() - 0.5) * 0.36), () => k.kugel(r, 7, GISCHT, r * 0.8)); } }); }

// ---------------------------------------------------------------- Wipfel und Straße

/** Tief unten liegt der Garten: Hecke ringsum, der Fluss um die Insel, das Bad. */
function tiefUnten(p: Pinsel): void {
  const { k } = p, y = -13;
  k.bei(amBoden(0, y, -8), () => {
    k.blatt(kreis(70, 26), weit('#a9cf8f'));
    k.blatt([[-30, -26], [30, -26], [30, 20], [-30, 20]], weit('#93c078', 2), [], 0.05);
    for (const s of [0, 1, 2, 3]) k.blatt(([[[-31, -27], [31, -27], [31, -24], [-31, -24]], [[28, -27], [31, -27], [31, 21], [28, 21]], [[-31, 18], [31, 18], [31, 21], [-31, 21]], [[-31, -27], [-28, -27], [-28, 21], [-31, 21]]] as P2[][])[s]!, { farbe: '#4f8a4c', muster: 'flausch', gross: 3, linie: 1.6 }, [], 0.1 + s * 0.01);
    const lauf: P2[] = [[-28, 10], [-18, 8], [-11, 3], [-13, -6], [-9, -15], [4, -19], [16, -16], [20, -25]], quer = lauf.map(([a, b], i): [P2, P2] => { const [u, v] = lauf[Math.min(lauf.length - 1, i + 1)]!, [c, d] = lauf[Math.max(0, i - 1)]!, l = Math.hypot(u - c, v - d), nx = -(v - d) / l, ny = (u - c) / l; return [[a + nx * 1.9, b + ny * 1.9], [a - nx * 1.9, b - ny * 1.9]]; });
    k.blatt([...quer.map((e) => e[1]), ...quer.map((e) => e[0]).reverse()], { farbe: '#7fc3d8', muster: 'stift', gross: 3, linie: 1.4 }, [], 0.16);
  });
  for (const [x, q, r] of [[-20, -4, 2.2], [-9, 9, 1.8], [12, -22, 2.4], [19, 4, 2], [-16, -24, 2.6], [23, -12, 1.9], [7, 7, 1.6]] as const) krone(p, x, y + r * 0.7, q, r, LAUB, 1.1);
  for (const [x, h, f] of [[-52, 16, '#9db9a4'], [-20, 12, '#a9c4ab'], [22, 15, '#9db9a4'], [56, 13, '#a9c4ab']] as const) k.bei(lage(x, y - 1, -74), () => k.blatt([[-30, 0], [30, 0], [17, h * 0.55], [4, h], [-9, h * 0.8], [-20, h * 0.4]], { ...weit(f, 0), licht: [0.2, 0.1] }));
}
function bueAst(p: Pinsel): void {
  const { k } = p;
  tiefUnten(p);
  stammsaeule(p, 0.4, -10.4, 2.7, -15, 30);
  ast(p, [[0.2, -1.1, -9.4], [0.1, -0.76, -6], [0, -0.66, -2.6], [0, -0.58, 0.8], [0, -0.5, 2.9]], 0.98, 0.46);
  // Abgeknabberte Schalen liegen herum, und der Ast teilt sich vorn in zwei Zweige.
  ast(p, [[-0.1, -0.5, 1.6], [-0.7, -0.35, 3], [-1.5, 0.05, 4]], 0.2, 0.06, false); ast(p, [[0.1, -0.5, 2.2], [0.6, -0.6, 3.4], [1, -0.6, 4]], 0.16, 0.05, false);
  blaetter(p, -1.6, 0.1, 4, 7, 0.9); blaetter(p, 1.05, -0.7, 4, 5, 0.8);
  ast(p, [[-1.5, 3.8, -9.6], [-3.4, 4.3, -6.4], [-4.2, 5.2, -3]], 0.5, 0.12, false); ast(p, [[1.8, 5, -9.6], [3.8, 5.6, -6.6], [4.6, 5.4, -3.4]], 0.5, 0.12, false); ast(p, [[-1.8, -3, -9.6], [-3.6, -3, -6.6], [-4.6, -2.5, -4]], 0.46, 0.12, false);
  for (const [x, y, q, r] of [[-5.4, 5, -7, 2.1], [5.6, 5.8, -8, 2.3], [-3.2, 7.6, -9, 2], [2.6, 8.4, -9.4, 2.2], [-6.4, -3.6, -8, 1.9], [6.8, -2.6, -10, 2], [6.6, 1.6, -12, 2]] as const) krone(p, x, y, q, r, LAUB);
  blaetter(p, -4, 5, -3, 12, 1.5); blaetter(p, 4.4, 5.2, -3.6, 12, 1.5); blaetter(p, -4.4, -2.3, -4, 8, 1.3);
  // Neben dem Stamm sein Kobel mit rundem Törchen.
  k.bei(lage(-1.7, 0.75, -7.4, 0.5), () => k.stueck(() => { k.kugel(1.15, p.n + 4, { farbe: '#a17d55', muster: 'dielen', linie: 1.6 }, 1.05); for (let i = 0; i < 16; i++) { const w = i * 2.4, h = -0.7 + (i / 16) * 1.5, r = 1.15 * Math.sqrt(Math.max(0.05, 1 - (h / 1.05) ** 2)); k.schlauch([[Math.cos(w - 0.4) * r * 1.04, h - 0.1, Math.sin(w - 0.4) * r * 1.04], [Math.cos(w) * r * 1.08, h, Math.sin(w) * r * 1.08], [Math.cos(w + 0.4) * r * 1.04, h + 0.1, Math.sin(w + 0.4) * r * 1.04]], 0.05, 4, papp(['#7d5f43', '#b08d61', '#c7a877'][i % 3]!, 0.9)); } k.bei(lage(0, 0, 1.06), () => { k.blatt(kreis(0.52, 16), papp('#3a2c2a', 1.6), [], 0.04); k.bei(lage(0.52, 0, 0.05, 1.1), () => k.platte(kreis(0.5, 16).map(([a, b]): P2 => [a - 0.5, b]), 0.08, papp('#c8313c', 1.5), papp('#a3252f', 1.2), papp('#a3252f', 1))); }); }));
  wolke(p, -15, 9, -60, 2.4); wolke(p, 14, 15, -62, 2); wolke(p, 3, 4, -64, 1.6);
}
/** Der Zweig, auf dem es aufkommt. Er wächst von hinten herein; gebogen wird er dort. */
const ZWEIGWURZEL = 5.4;
function zweig(p: Pinsel, nr: number): void {
  ast(p, [[0.3, -0.9, -ZWEIGWURZEL], [0.16, -0.5, -3], [0, -0.36, -0.6], [-0.1, -0.24, 1.3]], 0.52, 0.2);
  ast(p, [[0.1, -0.42, -1.8], [0.9, -0.1, -0.9], [1.6, 0.2, -0.5]], 0.17, 0.05, false); ast(p, [[0, -0.36, -1], [-0.8, -0.4, 0], [-1.3, -0.3, 0.7]], 0.15, 0.05, false);
  blaetter(p, 1.6, 0.1, -0.5, 7, 0.95, nr === 1 ? ['#dba63c', '#c98d3c', '#e0b85a'] : LAUB); blaetter(p, -1.35, -0.4, 0.8, 7, 0.95, nr === 1 ? ['#dba63c', '#c98d3c', '#e0b85a'] : LAUB); blaetter(p, -0.1, -0.4, 1.5, 6, 0.9, nr === 1 ? ['#c98d3c', '#b5562f'] : LAUB);
}
function bueWipfel(p: Pinsel): void {
  const { k } = p;
  boden(k, -11, 120, 80, weit('#4d7d5a'), 0, -20);
  // Drei Reihen Kronen, nach hinten blasser: Daran sieht man, wie schnell es vorangeht.
  const reihen = [[-8.2, -4.2, 2.7, 3.7, ['#5e9258', '#6f9f63', '#7fae66']], [-17, -3.4, 4, 6.2, ['#82ab86', '#8fb692', '#78a37e']], [-32, -1.4, 6.6, 10.5, ['#a3c2ab', '#b0ccb6']]] as const;
  for (const [q, y, r, schritt, farben] of reihen) for (let x = -34; x <= 40; x += schritt) krone(p, x + (p.z() - 0.5) * 1.4, y + (p.z() - 0.5) * 1.9, q, r * (0.85 + p.z() * 0.3), farben, q > -10 ? 1.5 : q > -20 ? 1 : 0);
  for (const x of [-9.2, -2.4, 3.6, 9.4, 17]) stammsaeule(p, x + 0.5, -6.4, 0.85, -11, 7.5);
  for (const x of [-9.2, -2.4, 3.6, 9.4, 17]) { krone(p, x + 0.6, 8.2, -6.6, 2.6, x > 0 && x < 5 ? ['#dba63c', '#d1973a', '#e0b85a'] : LAUB); }
  // Die Zweige am Anfang und am Ende stehen still.
  for (const { x, y } of [LANDET[0], LANDET[4]]) k.bei(lage(x, y, 0), () => zweig(p, 0));
  wolke(p, -14, 9.5, -46, 2); wolke(p, 9, 12, -47, 2.4); wolke(p, 26, 8, -46, 1.7);
}
function falter(k: Bastler): void { for (const s of [-1, 1]) k.bei(lage(0, 0, 0, 0, -0.4, s * 0.5), () => { const f = s > 0 ? [[0, 0], [0.3, 0.14], [0.34, 0.34], [0.12, 0.3], [0, 0.12]] : [[0, 0], [0, 0.12], [-0.12, 0.3], [-0.34, 0.34], [-0.3, 0.14]]; beide(k, f as unknown as P2[], papp('#f3a93c', 1.1)); }); k.schlauch([[0, 0, 0], [0, 0.22, 0]], 0.025, 4, papp(FARBE.tinte, 0)); }
/** Ein Uhu mit Schlafmütze, einen guten Meter hoch. Die Lider sind ein eigenes Stück: Es fällt weg, wenn jemand auf ihn springt. */
function uhu({ k, n }: Pinsel): void {
  const feder: Anstrich = { farbe: '#a08468', muster: 'flausch', linie: 1.6 };
  k.drehkoerper([[0.34, 0], [0.56, 0.2], [0.58, 0.62], [0.52, 1], [0.36, 1.2], [0, 1.28]], n + 4, feder, 0);
  k.bei(lage(0, 0.42, 0.2), () => k.kugel(0.44, n, { farbe: '#e9dcc2', muster: 'flausch', linie: 0 }, 0.44));
  for (let i = 0; i < 6; i++) k.bei(lage((i % 3 - 1) * 0.2, 0.3 + Math.floor(i / 3) * 0.2, 0.62), () => k.zug([[-0.07, 0.05], [0, -0.04], [0.07, 0.05]], '#7c6248', 2.6));
  for (const s of [-1, 1]) {
    k.bei(lage(s * 0.21, 0.88, 0.44, s * 0.24), () => { k.blatt(kreis(0.25, 16), papp('#f3ead6', 1.5), [], 0.02); k.blatt(kreis(0.18, 14), { farbe: '#ffb92e', linie: 1.2, licht: [0.3, 0.6] }, [], 0.03); k.blatt(kreis(0.1, 12), { farbe: FARBE.tinte }, [], 0.04); k.blatt(kreis(0.034, 7).map(([a, b]): P2 => [a + 0.04, b + 0.045]), glueht('#ffffff'), [], 0.05); });
    k.bei(lage(s * 0.54, 0.6, 0, 0, 0, s * 0.12), () => k.bei(new Matrix4().makeScale(0.35, 1, 0.9), () => k.kugel(0.42, n, { ...feder, farbe: '#8c7156' }, 0.46)));
    for (const x of [-0.07, 0.02, 0.11]) k.bei(lage(s * 0.2 + x, 0.04, 0.42), () => k.kugel(0.055, 5, papp('#d99a3c', 1)));
  }
  k.bei(lage(0, 0.76, 0.56, 0, R + 0.7), () => k.drehkoerper([[0.085, 0], [0.05, 0.14], [0, 0.2]], 7, papp('#d99a3c', 1.2)));
  // Die Mütze, wie sie sein muss: gestreift, mit Bommel.
  k.bei(lage(0.02, 1.16, 0, 0, -0.1, -0.1), () => { for (const [i, [r0, r1]] of ([[0.42, 0.33], [0.33, 0.23], [0.23, 0.14]] as const).entries()) k.bei(lage(i * 0.05, i * 0.15, 0, 0, 0, i * -0.16), () => k.drehkoerper([[r0, 0], [r1, 0.17]], n + 3, { farbe: i % 2 ? '#fffaf0' : '#5f97a8', muster: 'stoff', linie: 1.3 })); k.schlauch([[0.12, 0.46, 0], [0.3, 0.6, 0], [0.52, 0.5, 0.04], [0.62, 0.32, 0.06]], (t) => 0.13 - t * 0.07, 6, { farbe: '#fffaf0', muster: 'stoff', linie: 1.2 }); k.bei(lage(0.64, 0.24, 0.06), () => k.kugel(0.11, 7, { farbe: '#5f97a8', muster: 'flausch', linie: 1.2 })); k.drehkoerper([[0.4, -0.04], [0.46, 0.01], [0.41, 0.07]], n + 3, papp('#fffaf0', 1.2)); });
}
const uhulid = ({ k }: Pinsel): void => { for (const s of [-1, 1]) k.bei(lage(s * 0.21, 0.88, 0.46, s * 0.24), () => { k.blatt(kreis(0.205, 14), papp('#c9b08c', 1.2), [], 0.055); k.zug([[-0.17, -0.02], [-0.06, -0.08], [0.06, -0.08], [0.17, -0.02]], FARBE.tinte, 4, 0.065); }); };
/** Der Wagen der Nachbarn: rund, mit Glaskuppel, und darin schaut einer sehr überrascht nach oben. */
function wagen({ k, n }: Pinsel): void {
  const lack = papp('#8d6bb0', 1.7);
  k.bei(lage(0, 0, 0), () => k.stueck(() => {
    k.bei(new Matrix4().makeScale(1, 1, 1.55), () => k.drehkoerper([[1.2, 0.4], [1.62, 0.66], [1.66, 0.98], [1.3, 1.3], [0.86, 1.4], [0, 1.4]], n + 8, lack, 0.35));
    k.bei(new Matrix4().makeScale(1, 1, 1.55), () => k.drehkoerper([[1.665, 0.78], [1.7, 0.84], [1.665, 0.9]], n + 8, papp('#f0c04a', 1.1)));
    for (const s of [-1, 1]) for (const q of [-1.35, 1.35]) k.bei(lage(s * 1.32, 0.46, q, 0, 0, -R), () => { k.drehkoerper([[0, -0.2], [0.46, -0.2], [0.5, 0], [0.46, 0.2], [0, 0.2]], n + 2, papp('#3d3843', 1.4), 0.5); k.drehkoerper([[0, 0.21], [0.22, 0.21], [0, 0.24]], 8, papp('#d8dfe2', 1)); });
    for (const s of [-1, 1]) k.bei(lage(s * 0.72, 0.86, 2.36, s * 0.3), () => k.kugel(0.24, 9, { farbe: '#fff3bd', linie: 1.3, licht: [0.5, 0.9] }));
    // Der Fahrer: drei Augen, alle nach oben, der Mund ein O.
    k.bei(lage(0, 1.42, 0.1, 0, -0.62), () => { k.kugel(0.62, n + 2, papp('#7fbf8f', 1.6), 0.6); for (const [x, y] of [[-0.3, 0.2], [0, 0.36], [0.3, 0.2]] as const) k.bei(lage(x, y, 0.53 - Math.abs(x) * 0.3, x * 0.9, -0.3), () => { k.blatt(kreis(0.17, 12), { farbe: '#ffffff', linie: 1.3 }, [], 0.05); k.blatt(kreis(0.07, 9).map(([a, b]): P2 => [a, b + 0.06]), { farbe: FARBE.tinte }, [], 0.06); }); k.bei(lage(0, -0.12, 0.62, 0, 0.1), () => k.blatt(kreis(0.12, 11), { farbe: '#5a2f3e', linie: 1.5 }, [], 0.02)); for (const s of [-1, 1]) { k.schlauch([[s * 0.3, 0.5, 0], [s * 0.42, 0.86, -0.06]], 0.04, 5, papp('#7fbf8f', 1)); k.bei(lage(s * 0.44, 0.92, -0.06), () => k.kugel(0.09, 7, papp('#f0c04a', 1))); } });
    for (const w of [0.6, 2.5, 4.1]) k.bei(lage(Math.cos(w) * 0.9, 2, Math.sin(w) * 1.1, R - w), () => k.fleck(FLECK.schein, 0.5, 0.9, '#dff4f6', 0.32, 0.3));
  }));
  k.bei(amBoden(0, 0.05, 0), () => k.fleck(FLECK.rund, 2.1, 3.1, FARBE.tinte, 0.4, 0.4));
}
function bueStrasse(p: Pinsel): void {
  const { k, z, fein } = p, y = -9;
  boden(k, y - 0.06, 110, 110, weit('#a5cc85'), 0, -10);
  k.bei(amBoden(0, y, -10), () => {
    k.blatt(kasten(13.6, 90), { farbe: '#ddd3bd', muster: 'papier', gross: 3, linie: 1.4 }); k.blatt(kasten(9.6, 90), { farbe: '#8f8c96', muster: 'stift', gross: 4, linie: 1.6 }, [], 0.03);
    for (let i = 0; i < 16; i++) if (Math.abs(i * 4.4 - 34 + 9.4) > 3.4) k.blatt(kasten(0.3, 2.3).map(([a, b]): P2 => [a, b + i * 4.4 - 34]), { farbe: FARBE.creme }, [], 0.05);
    for (let i = 0; i < 6; i++) k.blatt(kasten(0.85, 4.4).map(([a, b]): P2 => [a - 4 + i * 1.6, b - 9.4]), { farbe: FARBE.creme }, [], 0.05);
  });
  // Ein Schild: Achtung, Eichhörnchen mit Reiter.
  k.bei(lage(5.9, y, 3.4, 0.5), () => k.stueck(() => {
    k.schlauch([[0, 0, 0], [0, 3.6, 0]], 0.09, 6, papp('#b9bcc4', 1.2));
    k.bei(lage(0, 3.5, 0.13), () => { k.platte([[-1.1, -0.7], [1.1, -0.7], [0, 1.25]], 0.07, papp('#fffaf0', 1.6), papp('#b9bcc4', 1.2), papp('#b9bcc4', 1)); k.zug([[-0.98, -0.62], [0.98, -0.62], [0, 1.08]], '#d8402f', 9, 0.02, true); k.blatt([[-0.4, -0.4], [-0.1, -0.36], [0.2, -0.4], [0.26, -0.14], [0.42, 0.02], [0.24, 0.16], [0.1, 0], [-0.14, -0.06], [-0.3, 0.02], [-0.32, 0.26], [-0.5, 0.2], [-0.54, -0.1]], { farbe: FARBE.tinte }, [], 0.03); k.blatt(kreis(0.1, 8).map(([a, b]): P2 => [a - 0.04, b + 0.2]), { farbe: FARBE.tinte }, [], 0.032); });
  }));
  for (const [x, q] of [[-7.6, -14], [7.6, -16]] as const) k.bei(lage(x, y, q, x > 0 ? -R : R), () => k.stueck(() => { k.schlauch([[0, 0, 0], [0, 5.4, 0], [0, 6.2, 0.5], [0, 6.2, 1.5]], 0.13, 6, papp('#4b7d6d', 1.4)); k.bei(lage(0, 5.9, 1.6), () => { k.drehkoerper([[0.9, 0], [0.8, 0.2], [0.3, 0.5], [0, 0.55]], 10, papp(FARBE.senf, 1.4), 0.4); k.kugel(0.36, 8, { farbe: FARBE.lampe, licht: [0.6, 0.9] }); }); }));
  for (let i = 0; i < (fein ? 26 : 16); i++) { const s = i % 2 ? 1 : -1, r = 1.5 + z() * 1.6; krone(p, s * (10 + z() * 20) * (s > 0 ? 0.9 : 1), y + r * 0.7, 6 - z() * 40, r, LAUB, 1.1); }
  // Links die Krone, aus der es kommt, rechts die Buche, auf deren Ast es landet.
  stammsaeule(p, -17.8, -1, 1.5, y - 2, 6); for (const [x, h, q, r] of [[-17.5, 5, -2, 3], [-15.6, 1.8, -3.6, 2.2], [-19, 1.6, 1, 2.4]] as const) krone(p, x, h, q, r, LAUB);
  stammsaeule(p, 18.5, -0.6, 1.35, y - 2, 9); for (const [x, h, q, r] of [[18.5, 8.4, -2, 3.2], [15.8, 6, -4.4, 2.4], [21.5, 5.4, 0, 2.6], [20.4, 1.2, -4.6, 2.4], [13.6, 7.6, -5.4, 2]] as const) krone(p, x, h, q, r, ['#7fae66', '#8dbb78', '#9dc06a']);
  wolke(p, -16, 7, -62, 2.2); wolke(p, 6, 12, -64, 2.8); wolke(p, 28, 6, -62, 2);
  for (const [x, h] of [[-34, 13], [2, 17], [38, 14]] as const) k.bei(lage(x, y - 1, -68), () => k.blatt([[-26, 0], [26, 0], [15, h * 0.6], [3, h], [-10, h * 0.75], [-19, h * 0.35]], { ...weit('#a9c4ab'), licht: [0.2, 0.1] }));
}
/** Der Ast über der Straße; der Ursprung ist sein Ansatz am Stamm, er wächst nach −x. */
function landeast(p: Pinsel): void {
  ast(p, [[1.2, -0.95, -0.3], [-2, -0.7, -0.1], [-4.6, -0.56, 0], [-7, -0.46, 0], [-9.3, -0.34, 0.1]], 0.7, 0.24);
  ast(p, [[-5.6, -0.5, -0.1], [-6.6, -0.1, -1.2], [-7.4, 0.5, -2]], 0.18, 0.05, false); ast(p, [[-8, -0.4, 0], [-9, -0.6, 0.8], [-10, -0.6, 1.2]], 0.15, 0.05, false);
  for (const [x, y, q] of [[-7.5, 0.5, -2.1], [-10.1, -0.7, 1.2], [-9.6, -0.35, 0.1], [-3.2, -1, -0.9], [-10.6, -0.2, -0.3]] as const) blaetter(p, x, y, q, 8, 1.05, ['#8dbb78', '#9dc06a', '#7fae66', '#b3bf6a']);
}

// ---------------------------------------------------------------- Hecke, Wiese, Abend

function bueHecke(p: Pinsel): void {
  const { k, z, fein } = p;
  boden(k, -0.02, 90, 60, weit('#a9d07f'), 0, 22); boden(k, -0.05, 40, 20, weit('#86b566'), 0, -9);
  // Über der Hecke schaut die Krone vom Riesenbaum heraus.
  for (const [x, y, q, r] of [[-7, 9.6, -13, 4], [-1.5, 11.6, -15, 4.6], [4.5, 9.4, -14, 4], [10.5, 8, -17, 3.6]] as const) krone(p, x, y, q, r, LAUB, 1.5);
  for (let i = 0; i < (fein ? 24 : 13); i++) { const x = (z() - 0.5) * 15, q = 2.3 + z() * 9; if (Math.abs(x - 0.3) < 2.2 || (x > 1.2 && q > 6)) continue; if (i % 3 === 0) blume(p, x, 0, q, 0.7 + z() * 0.4, ['#fff6f0', '#f3a9bd', '#ffd86a'][i % 3 === 0 ? Math.floor(z() * 3) : 0]!); else halme(p, x, 0, q, 0.7 + z() * 0.5); }
  wolke(p, 15, 12, -40, 1.8); wolke(p, -14, 15, -42, 2);
}
/** Ein Stück gemähte Bahn, einen Meter lang nach +z: hell, mit einem Saum aus Schnittgut. Ihre Ränder liegen `h` hoch, damit sich zwei Stücke nicht streiten. */
const BAHN = 2.1;
function bahn(k: Bastler, h: number, a: Anstrich = weit('#cbe88c')): void { k.bei(amBoden(0, h, 0), () => k.blatt([[-BAHN / 2, -0.5], [BAHN / 2, -0.5], [BAHN / 2, 0.5], [-BAHN / 2, 0.5]], a)); }
function bueWiese(p: Pinsel): void {
  const { k, z, fein } = p, HOHES = ['#5f9a4d', '#6fa857', '#528a46', '#7fb35e'] as const, { kopf, augen, fuehler } = MAEHGESICHT, hell = weit('#cbe88c');
  boden(k, -0.03, 130, 130, weit('#74ad58'));
  const ring = (rx: number, rz: number, n = 40): P2[] => Array.from({ length: n }, (_, i): P2 => [Math.cos((i / n) * RUND) * rx, Math.sin((i / n) * RUND) * rz]);
  k.bei(amBoden(0, 0.012, 0), () => {
    // Der Kopf ist ein Ring; die Fühler enden in Schnörkeln, in den Augen bleibt eine Insel stehen.
    k.blatt(ring(kopf.rx + BAHN / 2, kopf.rz + BAHN / 2), hell, [ring(kopf.rx - BAHN / 2, kopf.rz - BAHN / 2)]);
    for (const { x, z: q, r } of augen) { const um = (g: number): P2[] => ring(g, g, 20).map(([a, b]) => [a + x, b - q]); k.blatt(um(r), hell, [um(r * 0.46).map(([a, b]): P2 => [a + 0.18, b - 0.2])], 0.004); }
    fuehler.forEach(([a, b], i) => { const l = Math.hypot(b.x - a.x, b.z - a.z), nx = ((b.z - a.z) / l) * 0.8, ny = ((b.x - a.x) / l) * 0.8; const s: P2[] = [[a.x - nx, -a.z - ny], [a.x + nx, -a.z + ny], [b.x + nx, -b.z + ny], [b.x - nx, -b.z - ny]]; k.blatt(s, hell, [], 0.008); k.blatt(ring(1.6, 1.6, 18).map(([u, v]) => [u + b.x, v - b.z]), hell, [], 0.012); });
  });
  // Hohes Gras: ringsum dicht, in der Mitte nur, wo der Mäher nicht hinkommt.
  const frei = (x: number, q: number): boolean => { const e = Math.abs(Math.hypot(x / kopf.rx, q / kopf.rz) - 1) * Math.min(kopf.rx, kopf.rz); if (e < 1.5) return false; if (augen.some((a) => Math.hypot(x - a.x, q - a.z) < a.r + 0.5)) return false; if (Math.abs(x) < 5.4 && q > -0.2 && q < 9.6) return false; return !fuehler.some(([a, b]) => { for (let u = 0; u <= 1; u += 0.1) if (Math.hypot(x - a.x - (b.x - a.x) * u, q - a.z - (b.z - a.z) * u) < 1.6) return true; return Math.hypot(x - b.x, q - b.z) < 2.3; }); };
  let da = 0; for (let i = 0; i < 900 && da < (fein ? 190 : 90); i++) { const x = (z() - 0.5) * 30, q = (z() - 0.5) * 34 - 1; if (!frei(x, q) || Math.hypot(x + 5.6, q - 7) < 3.4 || Math.hypot(x + 7.5, q - 3.6) < 2) continue; da++; halme(p, x, 0, q, 1 + z() * 0.6, HOHES, 0); if (da % 9 === 0) blume(p, x + 0.5, 0, q + 0.4, 1.2, ['#fff6f0', '#ff8fa8', '#ffd86a'][da % 3]!); }
  k.bei(lage(-5.4, 0, 5.6), () => k.stueck(() => k.haut([[0.95, -0.05], [0.8, 0.2], [0.45, 0.42], [0.36, 0.4], [0, 0.3]].map(([r, y]) => Array.from({ length: 10 }, (_, j) => { const w = -(j / 10) * RUND; return [Math.cos(w) * r! * (0.9 + 0.2 * ((j * 7) % 3) / 2), y!, Math.sin(w) * r!] as const; })), papp('#8a6745', 1.3), 0.4)));
}
/** Ein Maulwurf mit Sonnenbrille; so etwas hat er noch nie gesehen, und das will etwas heißen. */
function maulwurf({ k, n }: Pinsel): void {
  k.drehkoerper([[0.36, 0], [0.4, 0.3], [0.34, 0.62], [0.2, 0.82], [0, 0.88]], n + 2, { farbe: '#57505e', muster: 'flausch', linie: 1.4 }, 0);
  k.bei(lage(0, 0.52, 0.34, 0, R - 0.1), () => k.drehkoerper([[0.16, 0], [0.09, 0.18], [0, 0.24]], 8, papp('#e3a09a', 1.1)));
  for (const s of [-1, 1]) { k.bei(lage(s * 0.15, 0.64, 0.29, s * 0.3), () => k.blatt([[-0.12, -0.07], [0.12, -0.07], [0.13, 0.06], [-0.13, 0.06]], { farbe: FARBE.tinte, linie: 1.4 }, [], 0.05)); k.bei(lage(s * 0.4, 0.34, 0.22, s * 0.4, -0.6), () => k.blatt([[-0.12, 0], [0.12, 0], [0.16, 0.2], [0.07, 0.16], [0, 0.24], [-0.07, 0.16], [-0.16, 0.2]], papp('#e3a09a', 1.2))); }
}
function bueAbend(p: Pinsel): void {
  const { k, z, fein } = p, SONNE = { x: 0, y: 8.5, z: -74 };
  // Der Himmel in Bahnen wie aus Buntpapier, oben schon Nacht.
  const bahnen = ['#ffe79a', '#ffd07a', '#ffb066', '#ff8e62', '#ee7070', '#c96188', '#955a9c', '#675394', '#4a4680'] as const, hoch = [-6, 6, 11, 16.5, 22.5, 29, 36, 44, 54, 120];
  bahnen.forEach((farbe, i) => k.bei(lage(0, 0, -78 + i * 0.05), () => { const n = 14, u = hoch[i]!, o = hoch[i + 1]!, welle = (x: number, j: number): number => (j === 0 ? 0 : 0.7 * Math.sin(x * 0.17 + j * 1.9) + 0.4 * Math.sin(x * 0.41 + j)); k.blatt([...Array.from({ length: n + 1 }, (_, j): P2 => { const x = -110 + (j / n) * 220; return [x, u + welle(x, i)]; }), ...Array.from({ length: n + 1 }, (_, j): P2 => { const x = 110 - (j / n) * 220; return [x, o + 3]; })], { farbe, muster: 'papier', gross: 8, licht: [0.8, 0.8] }); }));
  k.bei(lage(SONNE.x, SONNE.y, SONNE.z), () => { for (const [i, [r, f]] of ([[15.5, '#ffd98c'], [12.4, '#ffe6a4'], [9.6, '#fff6d2']] as const).entries()) k.blatt(kreis(r, 40), glueht(f, [1, 1]), [], i * 0.2); for (let i = 0; i < 14; i++) { const w = (i / 14) * RUND + 0.1; k.blatt([[Math.cos(w - 0.05) * 17, Math.sin(w - 0.05) * 17], [Math.cos(w) * (i % 2 ? 24 : 21), Math.sin(w) * (i % 2 ? 24 : 21)], [Math.cos(w + 0.05) * 17, Math.sin(w + 0.05) * 17]].map((e) => e as unknown as P2), glueht('#ffd98c', [1, 1]), [], 0.3); } });
  // Wolkenstreifen, von unten beleuchtet, und ein Zug Gänse.
  for (const [x, y, g] of [[-17, 27, 2.6], [16, 32, 3], [-10, 41, 2.4]] as const) wolke(p, x, y, -72, g, '#ff9d86');
  for (let i = 0; i < 7; i++) { const s = i === 0 ? 0 : i % 2 ? 1 : -1, r = Math.ceil(i / 2); k.bei(lage(9 + s * r * 1.5, 25 - r * 0.9, -70), () => k.zug([[-0.7, 0.24], [-0.24, 0.3], [0, 0], [0.24, 0.3], [0.7, 0.24]], '#4a3558', 5)); }
  const huegel = (q: number, y: number, h: number, farbe: string, w: number): void => k.bei(lage(0, 0, q), () => k.blatt([[-90, -8], [90, -8], ...Array.from({ length: 31 }, (_, i): P2 => { const x = 90 - i * 6; return [x, y + h * (Math.sin(x * 0.055 + w) + 0.5 * Math.sin(x * 0.13 + w * 2))]; })], { farbe, muster: 'stift', gross: 6, licht: [0.35, 0.35] }));
  huegel(-70, 4.6, 1.8, '#c56a7c', 0.4); huegel(-60, 2.6, 1.5, '#99567a', 2.2); huegel(-50, 0.9, 1.1, '#75486f', 4.4);
  // Die Wiese im letzten Licht, darin die frische Bahn, geradewegs auf die Sonne zu.
  boden(k, -0.03, 180, 70, { ...weit('#c9964f'), licht: [0.18, 0.18] }, 0, -22);
  band(k, Array.from({ length: 14 }, (_, i) => 6 - i * 4.2), () => BAHN / 2, () => 0.01, { ...weit('#f5ca6e'), licht: [0.3, 0.3] }, (q) => 0.35 * Math.sin(q * 0.4), 0.03);
  for (let i = 0; i < (fein ? 64 : 34); i++) { const q = 1.4 - z() * 30, x = (z() - 0.5) * (12 + Math.abs(q) * 1.1); if (Math.abs(x) < 1.7 || (x > 0.6 && x < 3 && q < -1 && q > -4.4)) continue; halme(p, x, 0, q, 0.6 + z() * 0.5, ['#a8733c', '#8f5f3a', '#d9a552']); }
  // Ein Weidezaun läuft mit, als Schattenriss.
  for (let i = 0; i < 9; i++) k.bei(lage(-4.4 - i * 0.6, 0, -2 - i * 4), () => k.stueck(() => k.quader(0.24, 1.4 - (i % 2) * 0.1, 0.2, papp('#5e3f55', 1.4), 0.04, z)));
  for (const y of [0.55, 1.05]) k.schlauch(Array.from({ length: 9 }, (_, i) => [-4.4 - i * 0.6, y + (i % 2) * 0.06, -2 - i * 4] as const), 0.05, 4, papp('#5e3f55', 1.1));
  k.bei(lage(2.9, 0, -3.5), () => k.stueck(() => { k.schlauch([[0, 0, 0], [0, 2.1, 0]], 0.05, 5, papp('#5e3f55', 1.1)); k.bei(lage(-0.5, 1.75, 0), () => { beide(k, kasten(1, 0.64), papp('#fffaf0', 1.4)); for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) if ((a + b) % 2) k.blatt([[-0.5 + a * 0.2, -0.32 + b * 0.213], [-0.3 + a * 0.2, -0.32 + b * 0.213], [-0.3 + a * 0.2, -0.107 + b * 0.213], [-0.5 + a * 0.2, -0.107 + b * 0.213]], { farbe: FARBE.tinte }, [], 0.012); }); }));
}
/** Eine Schnecke mit Rennhelm und Medaille. Vorn ist +z. */
function schnecke({ k, n }: Pinsel): void {
  const leib = papp('#e3c27a', 1.4);
  k.schlauch([[0, 0.07, -0.95], [0, 0.13, -0.4], [0, 0.16, 0.2], [0, 0.32, 0.62], [0, 0.72, 0.76]], (t) => (t < 0.1 ? 0.07 : 0.17 - t * 0.02), 8, leib);
  k.bei(lage(0, 0.52, -0.3, R), () => { k.bei(lage(0, 0, -0.2), () => { k.platte(kreis(0.5, n + 8), 0.02, papp('#c2604f', 1.6), papp('#c2604f', 1.4), papp('#a34b3c', 1)); }); k.bei(lage(0, 0, 0.22), () => k.platte(kreis(0.5, n + 8), 0.42, papp('#d9785f', 1.7), papp('#c2604f', 1.4), papp('#b55644', 1.1))); for (const [q, s] of [[0.235, 1], [-0.235, -1]] as const) k.zug(Array.from({ length: 22 }, (_, i): P2 => { const u = i / 21, w = u * 11, r = 0.42 * (1 - u); return [Math.cos(w * s) * r, Math.sin(w * s) * r]; }), '#fff0d8', 5, q); });
  k.bei(lage(0, 0.84, 0.78), () => { k.kugel(0.21, n, leib, 0.19); k.drehkoerper([[0.23, 0.02], [0.21, 0.14], [0.12, 0.23], [0, 0.26]], n + 2, papp('#4a9ac0', 1.5), 0.1); k.drehkoerper([[0.235, 0], [0.26, 0.02], [0.23, 0.05]], n + 2, papp('#fffaf0', 1)); for (const s of [-1, 1]) { k.schlauch([[s * 0.09, 0.2, 0.06], [s * 0.17, 0.42, 0.12]], 0.03, 5, leib); k.bei(lage(s * 0.18, 0.47, 0.13), () => { k.kugel(0.075, 8, { farbe: '#ffffff', linie: 1.1 }); k.bei(lage(0, 0, 0.07), () => k.blatt(kreis(0.034, 7), { farbe: FARBE.tinte }, [], 0.008)); }); } k.bei(lage(0, -0.06, 0.2), () => k.zug([[-0.09, 0.02], [0, -0.04], [0.09, 0.02]], FARBE.tinte, 3, 0.01)); });
  k.bei(lage(0, 0.42, 0.86, 0, -0.2), () => { k.zug([[-0.12, 0.24], [0, 0.04], [0.12, 0.24]], '#d8402f', 5, 0); k.blatt(kreis(0.12, 12).map(([a, b]): P2 => [a, b - 0.06]), { farbe: '#ffd23f', linie: 1.3, licht: [0.25, 0.3] }, [], 0.02); k.zug([[-0.03, -0.02], [0.012, 0.01], [0.012, -0.12]], '#8a5a1c', 3, 0.03); });
}

// ---------------------------------------------------------------- Damm, Stromschnellen, See

function ufer(p: Pinsel, s: 1 | -1, zs: readonly number[], innen: (z: number) => number, y: (z: number) => number, farbe: string): void {
  p.k.haut(zs.map((q) => { const i = innen(q), h = y(q), r: P3[] = [[s * i, h - 0.5, q], [s * (i + 0.16), h + 0.1, q], [s * (i + 0.7), h + 0.26, q], [s * (i + 30), h + 1.6, q], [s * (i + 30), h - 1, q]]; return s > 0 ? r.reverse() : r; }), weit(farbe, 1.5), 0.5);
}
function bueDamm(p: Pinsel): void {
  const { k, z, fein } = p, vorn = [1.2, 3, 5, 8, 12, 18, 26], hinten = [-30, -16, -8, -4, -0.6];
  band(k, vorn, (q) => 1.9 + 0.3 * Math.sin(q * 0.7), () => 0.02, WASSER); band(k, hinten, () => 2.2, () => 0.52, TIEF);
  for (const s of [-1, 1] as const) { ufer(p, s, [-30, -12, -4, 0, 3, 7, 12, 18, 26], (q) => 1.95 + 0.3 * Math.sin(q * 0.7), (q) => (q < 0 ? 0.5 : 0.08), '#9dc77a'); }
  for (const [x, q, g] of [[-2.3, 3.2, 0.5], [2.5, 5.4, 0.6], [2.1, 2.2, 0.36], [-2.6, 6.4, 0.4], [2.9, 9.4, 0.5], [-3, 11.4, 0.6]] as const) stein(p, x, 0, q, g);
  for (let i = 0; i < (fein ? 26 : 14); i++) { const s = i % 2 ? 1 : -1, x = s * (3 + z() * 4), q = -2 + z() * 12; if (s < 0 && q > 6.4) continue; if (i % 5 === 0) blume(p, x, 0.3, q, 0.8, '#fff6f0'); else halme(p, x, 0.3, q, 0.9 + z() * 0.7); }
  // Schilf am Stau, dahinter der Wald.
  for (let i = 0; i < (fein ? 12 : 7); i++) schilf(p, (i % 2 ? 1 : -1) * (2.5 + z() * 1.4), 0.5, -1.4 - z() * 3.5, 1.1 + z() * 0.4);
  for (const [x, y, q, r] of [[-7, 3, -9, 2.8], [7.4, 3.2, -10, 3], [-3.5, 4.4, -17, 3.4], [3.6, 4.8, -18, 3.6], [11, 3, -15, 3.2], [-11.5, 3.4, -14, 3.2]] as const) { krone(p, x, y + 1.4, q, r, q < -15 ? ['#82ab86', '#8fb692'] : LAUB, q < -15 ? 1 : 1.5); }
  for (const x of [-7, 7.4]) stammsaeule(p, x, -9.4, 0.5, 0, 4);
  wolke(p, -10, 14, -44, 2); wolke(p, 9, 18, -46, 2.2);
}
function schilf({ k, z }: Pinsel, x: number, y: number, q: number, g: number): void {
  k.stueck(() => { for (let i = 0; i < 4; i++) { const h = (1.1 + z() * 0.7) * g, nx = x + (z() - 0.5) * 0.6, nz = q + (z() - 0.5) * 0.6; if (i % 2 === 0) { k.schlauch([[nx, y - 0.2, nz], [nx + 0.05, y + h * 0.6, nz], [nx + 0.12, y + h * 1.2, nz]], 0.03, 4, papp('#7f9e4d', 0.9)); k.bei(lage(nx + 0.12, y + h * 1.2, nz, 0, 0, -0.1), () => k.drehkoerper([[0, 0], [0.08, 0.04], [0.085, 0.36], [0, 0.44]], 6, papp('#7a4f30', 1.1))); } else k.bei(lage(nx, y - 0.1, nz, z() * 6, 0.12), () => beide(k, [[-0.07, 0], [0.07, 0], [0.05, h * 0.7], [0, h * 1.15], [-0.05, h * 0.7]], papp('#8fb35c', 1))); } });
}
/** Die große Welle: ein Rücken, der sich vorn überschlägt, mit Krallen aus Schaum. So breit wie der Damm, die Krone bei 3,2; das Boot reitet darauf. */
function welle({ k, z, n }: Pinsel): void {
  const quer = Array.from({ length: 13 }, (_, i) => (i / 12 - 0.5) * 2), profil = (u: number): P3[] => {
    const h = 3.35 * (1 - 0.34 * Math.abs(u) ** 2.2) * (0.94 + 0.08 * Math.sin(u * 6)), x = u * 3, d = 0.5 * u * u;
    return ([[x, -0.3, -4.6], [x, h * 0.34, -3.2], [x, h * 0.78, -1.7], [x, h, -0.4], [x, h * 0.98, 0.5 - d], [x, h * 0.8, 1.16 - d], [x, h * 0.62, 1.2 - d], [x, h * 0.62, 0.8 - d], [x, h * 0.42, 0.5 - d], [x, h * 0.16, 0.7 - d], [x, -0.3, 1.1 - d]] as P3[]).reverse();
  };
  k.stueck(() => {
    k.haut(quer.map(profil), { farbe: '#4f9fc0', muster: 'stift', gross: 3, linie: 1.7, licht: [0.1, 0.1] }, 0.35);
    // Helle Bahnen am Rücken herauf und unter dem Kamm hindurch.
    for (const u of [-0.72, -0.42, -0.1, 0.24, 0.56, 0.82]) { const q = [...profil(u)].reverse(); k.schlauch(q.slice(1, 6).map(([x, y, w]) => [x, y + 0.03, w] as const), 0.045, 4, { farbe: '#dff2f6', linie: 0, licht: [0.25, 0.25] }); k.schlauch(q.slice(7, 11).map(([x, y, w]) => [x, y, w + 0.03] as const), 0.05, 4, { farbe: '#a9dbe8', linie: 0, licht: [0.2, 0.2] }); }
    for (let i = 0; i < 17; i++) {
      const u = (i / 16 - 0.5) * 1.96, h = 3.35 * (1 - 0.34 * Math.abs(u) ** 2.2), r = 0.2 + z() * 0.13, d = 0.5 * u * u;
      if (Math.abs(u) > 0.24) k.bei(lage(u * 3, h * 0.93, 0.92 - d), () => k.kugel(r, n - 2, GISCHT));
      k.bei(lage(u * 3, h * 0.74, 1.24 - d), () => k.kugel(r * 0.9, n - 2, GISCHT));
      // Eine Kralle, die nach unten greift.
      if (i % 2 === 0) k.schlauch([[u * 3, h * 0.72, 1.3 - d], [u * 3 + 0.08, h * 0.58, 1.5 - d], [u * 3 + 0.02, h * 0.47, 1.42 - d]], (t) => 0.12 - t * 0.09, 5, GISCHT);
    }
  });
}
function bueSchnellen(p: Pinsel): void {
  const { k, z, fein } = p, zs = Array.from({ length: 47 }, (_, i) => -42 + i * 1.4).concat(STUFEN.flatMap((s) => [s - 0.5, s - 0.1, s + 0.3, s + 0.7])).sort((a, b) => a - b), halb = (q: number): number => 3.05 + 0.4 * Math.sin(q * 0.42) + 0.25 * Math.sin(q * 1.1);
  band(k, zs, halb, fluss, WASSER);
  for (const s of [-1, 1] as const) ufer(p, s, Array.from({ length: 23 }, (_, i) => -42 + i * 2.9), (q) => halb(q) - 0.1, (q) => fluss(q) + 0.06, s > 0 ? '#9dc77a' : '#93bf72');
  for (const s of STUFEN) { gischt(p, 0, fluss(s + 0.9), s + 0.95, 5.6, fein ? 17 : 11, 1.15); for (let i = 0; i < 8; i++) { const x = (i / 7 - 0.5) * 5; k.schlauch([[x, fluss(s - 0.5) + 0.02, s - 0.5], [x + 0.04, fluss(s + 0.1) + 0.04, s + 0.1], [x, fluss(s + 0.7) + 0.02, s + 0.7]], 0.045, 4, { farbe: '#ffffff', linie: 0, licht: [0.3, 0.3] }); } }
  // Strömung: helle und dunkle Striche.
  for (let i = 0; i < (fein ? 60 : 34); i++) { const q = -30 + z() * 46, x = (z() - 0.5) * 5, l = 0.7 + z(); k.linie([x, fluss(q) + 0.03, q], [x + 0.05, fluss(q + l) + 0.03, q + l], 2.6, i % 3 ? '#e9f7f6' : '#4f97b2'); }
  for (const [x, q, g] of [[2.5, -13, 0.7], [-2.6, -10.4, 0.8], [2.35, -5.4, 0.62], [-2.5, -0.6, 0.7], [2.7, 2.4, 0.6], [-2.7, 7, 0.85], [2.9, 8.6, 0.7], [-3.2, -5.8, 1], [3.3, -9.4, 1]] as const) { stein(p, x, fluss(q) - 0.1, q, g, Math.abs(x) < 2.8); gischt(p, x, fluss(q - g) - 0.02, q - g * 0.95, g * 1.7, 4, 0.75); }
  for (let i = 0; i < (fein ? 34 : 18); i++) { const s = i % 2 ? 1 : -1, q = -26 + z() * 34, x = s * (halb(q) + 0.9 + z() * 3); if (s > 0 && q > -4 && x < 4.6) continue; if (i % 6 === 0) blume(p, x, fluss(q) + 0.3, q, 0.9, ['#fff6f0', '#ffd86a'][i % 4 ? 0 : 1]!); else if (i % 4 === 1) schilf(p, s * (halb(q) + 0.3), fluss(q), q, 1); else halme(p, x, fluss(q) + 0.3, q, 1 + z() * 0.6); }
  for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, q = -38 + i * 2.7, x = s * (7.4 + z() * 3.4), r = 1.9 + z() * 1.2, y = fluss(q); if (s > 0 && q > -8) continue; stammsaeule(p, x, q, 0.34, y, y + 3.4); krone(p, x, y + 4.4, q, r, q < -24 ? ['#82ab86', '#8fb692'] : LAUB, q < -24 ? 1 : 1.5); }
  wolke(p, -9, 15, -58, 2.4); wolke(p, 8, 19, -60, 2.2);
}
function flocke({ k }: Pinsel, i: number): void { k.bei(amBoden(0, 0.03, 0), () => k.blatt(kreis(0.3, 9).map(([a, b], j): P2 => [a * (1.5 + 0.4 * ((i + j) % 2)), b * (0.7 + 0.3 * ((i + j * 2) % 3) / 2)]), { farbe: '#f3fafa', linie: 1, licht: [0.2, 0.2] })); for (const [x, r] of [[-0.16, 0.1], [0.12, 0.13]] as const) k.bei(lage(x, 0.06, 0), () => k.kugel(r, 6, GISCHT, r * 0.7)); }
function bueSee(p: Pinsel): void {
  const { k, z, fein } = p, { kante, gericht } = SEE, fels = ['#a9a79c', '#b9b5a6', '#99988f'] as const;
  k.bei(amBoden(0, -0.01, 4), () => k.blatt(Array.from({ length: 26 }, (_, i): P2 => { const w = (i / 26) * RUND; return [Math.cos(w) * (9.5 + Math.sin(i * 1.7)), Math.sin(w) * (10 + Math.cos(i * 2.3))]; }), { ...WASSER, farbe: '#77bdd4' }));
  boden(k, -0.12, 90, 60, weit('#9dc77a'), 0, 0);
  // Die Felswand: Blöcke, übereinander und versetzt, links und rechts vom Fall; oben Gras und Bäume.
  for (let reihe = 0; reihe < 5; reihe++) for (let i = -5; i <= 5; i++) {
    const x = i * 1.9 + (reihe % 2) * 0.9; if (Math.abs(x) < 1.5) continue;
    const h = kante.y / 5; k.bei(lage(x, reihe * h - 0.1, kante.z - 0.5 - Math.abs(x) * 0.02 + (z() - 0.5) * 0.7, (z() - 0.5) * 0.2), () => k.stueck(() => k.quader(2, h + 0.12, 2.2, { farbe: fels[(i + reihe + 9) % 3]!, muster: 'stift', gross: 1.6, linie: 1.6 }, 0.14, z)));
  }
  k.bei(lage(0, 0, kante.z - 1.3), () => k.quader(3.4, kante.y - 0.1, 0.6, { farbe: '#7f8a8c', muster: 'stift', gross: 2 }));
  boden(k, kante.y + 0.04, 46, 16, weit('#93bf72', 1.4), 0, kante.z - 8.9);
  band(k, [-24, -16, -10, kante.z], () => 1.25, () => kante.y + 0.09, WASSER, () => 0.1, 0.06);
  // Der Wasserfall in Bahnen, unten Gischt.
  k.stueck(() => { k.haut([[0, 0.12, 1.2], [0.5, -0.1, 1.24], [0.9, -1.4, 1.26], [1.1, -4, 1.34], [1.2, -kante.y - 0.3, 1.5]].map(([d, y, b]) => [[0.1 + b!, kante.y + y!, kante.z + d!], [0.1 - b!, kante.y + y!, kante.z + d!], [0.1 - b!, kante.y + y!, kante.z + d! - 0.3], [0.1 + b!, kante.y + y!, kante.z + d! - 0.3]] as const), { ...WASSER, farbe: '#8fd0e2' }, 0.3); for (const x of [-0.95, -0.5, -0.12, 0.3, 0.72, 1.1]) k.schlauch([[x, kante.y + 0.12, kante.z + 0.1], [x, kante.y - 0.4, kante.z + 0.78], [x * 1.08, kante.y - 3, kante.z + 1.08], [x * 1.2, 0.2, kante.z + 1.24]], (t) => 0.05 + 0.04 * t, 5, { farbe: '#ffffff', linie: 0, licht: [0.35, 0.35] }); });
  gischt(p, 0.1, 0, kante.z + 1.7, 4.2, fein ? 15 : 9, 1.8);
  // Der Fels des Preisgerichts, mit Tischtuch und Wimpelkette.
  k.stueck(() => { const n = 12, ring = (b: number, t: number, y: number): P3[] => Array.from({ length: n }, (_, j) => { const w = -(j / n) * RUND; return [Math.cos(w) * b * (0.95 + 0.1 * ((j * 5) % 3) / 2), y, gericht.z + Math.sin(w) * t] as const; }); k.haut([ring(2.9, 1.5, -0.4), ring(2.7, 1.3, 0.7), ring(2.5, 1.14, gericht.y - 0.34), ring(2.36, 1.02, gericht.y - 0.06), ring(0, 0, gericht.y - 0.02)], { farbe: '#b0b4ac', muster: 'stift', gross: 1.6, linie: 1.8 }, 0.55); k.haut([ring(2.42, 1.08, gericht.y - 0.2), ring(2.3, 0.96, gericht.y - 0.01), ring(0, 0, gericht.y + 0.02)], { farbe: '#8fae5a', muster: 'flausch', linie: 1.2 }, 0.3); });
  k.bei(lage(0, gericht.y - 0.62, gericht.z + 1.32, 0, -0.14), () => { k.blatt([...Array.from({ length: 13 }, (_, i): P2 => [-1.8 + i * 0.3, i % 2 ? -0.3 : -0.14]), [1.8, 0.42], [-1.8, 0.42]], { farbe: '#e8674a', muster: 'stoff', linie: 1.6 }, [], 0.02); for (const x of [-1.2, -0.6, 0, 0.6, 1.2]) k.blatt([[0, 0.16], [0.05, 0.05], [0.17, 0.04], [0.08, -0.04], [0.11, -0.15], [0, -0.09], [-0.11, -0.15], [-0.08, -0.04], [-0.17, 0.04], [-0.05, 0.05]].map(([a, b]): P2 => [a! + x, b! + 0.14]), { farbe: '#ffd86a', linie: 1 }, [], 0.03); });
  for (const s of [-1, 1]) k.bei(lage(s * 2.6, 0, gericht.z + 0.5), () => k.stueck(() => k.schlauch([[0, -0.2, 0], [0, 5.5, 0]], 0.06, 6, papp('#d9a86c', 1.2))));
  { const bei = (u: number): P3 => [mische(-2.6, 2.6, u), 5.42 - 0.45 * 4 * u * (1 - u), gericht.z + 0.5]; k.schlauch(Array.from({ length: 9 }, (_, i) => bei(i / 8)), 0.025, 4, papp('#fffaf0', 0.8)); for (let i = 0; i < 10; i++) { const [x, y, q] = bei((i + 0.5) / 10); k.bei(lage(x, y, q), () => beide(k, [[-0.17, 0], [0, -0.36], [0.17, 0]], { farbe: ['#e8674a', '#ffd86a', '#3f9aa3', '#d98fb0'][i % 4]!, muster: 'stoff', linie: 1.1 })); } }
  // Seerosen, Schilf und Bäume ringsum.
  for (const [x, q, g] of [[-2.9, 3.4, 0.6], [2.9, 2.6, 0.7], [2.4, 4.4, 0.45], [-3.3, 1.2, 0.5], [3.7, 0.4, 0.5]] as const) k.bei(lage(x, 0.03, q, x), () => k.stueck(() => { k.bei(amBoden(0, 0, 0), () => k.blatt([[0, 0], ...Array.from({ length: 13 }, (_, i): P2 => { const w = 0.3 + (i / 12) * (RUND - 0.6); return [Math.cos(w) * g, Math.sin(w) * g]; })], papp('#6fa857', 1.3))); if (g > 0.55) for (let i = 0; i < 7; i++) k.bei(lage(0, 0.06, 0, i * 0.9, -0.75), () => k.blatt([[0, 0], [0.09, 0.16], [0, 0.34], [-0.09, 0.16]], papp('#ffd9e4', 1))); }));
  for (const [x, q] of [[-3.6, -0.8], [3.8, -1.4], [-4.2, 3], [4.4, 2.8], [-3.3, -2.6], [3.4, -3.1]] as const) schilf(p, x, 0, q, 1.35);
  for (const [x, q, r] of [[-7, -9.5, 2.6], [6.6, -10, 2.8], [-3.6, -12, 2.4], [3.4, -13, 2.6], [10, -9, 2.6], [-10.6, -9, 2.6]] as const) { stammsaeule(p, x, q, 0.36, kante.y, kante.y + 2.6); krone(p, x, kante.y + 3.6, q, r, LAUB); }
  wolke(p, -8, 19, -52, 2); wolke(p, 7, 23, -54, 2.2);
}

// ---------------------------------------------------------------- Alles zusammen

const LEER = new Matrix4().makeScale(0, 0, 0);
const NOTE = ['10', '10', '9'] as const;

export function baueWildkulisse({ guete }: Bauart): Wildkulisse {
  const k = new Bastler(), gruppe = new Group(), fein = guete !== 'niedrig', n = fein ? 10 : 7, neu = (art: string) => (name: string): Bone => k.gelenk(`wild-${art}-${name}`), p = (start: number): Pinsel => ({ k, z: wuerfel(start), fein, n });
  gruppe.name = 'wildkulisse';
  gruppe.position.set(STUDIO.x, STUDIO.y, STUDIO.z);
  const szenen = Object.fromEntries(([['ast', bueAst], ['wipfel', bueWipfel], ['strasse', bueStrasse], ['hecke', bueHecke], ['wiese', bueWiese], ['abend', bueAbend], ['damm', bueDamm], ['schnellen', bueSchnellen], ['see', bueSee]] as const).map(([name, bau], i) => { const b = neu('szene')(name); k.an(b, () => bau(p(1000 + i * 37))); return [name, b]; })) as Record<Szene, Bone>;
  const beweglich = new Map<Beweglich, Bone>(), eines = (name: Beweglich, bau: (q: Pinsel) => void, start = 77): void => { const b = neu('teil')(name); beweglich.set(name, b); k.an(b, () => bau(p(start))); };
  for (const i of [0, 1, 2] as const) eines(`zweig${i}`, (q) => zweig(q, i), 300 + i);
  eines('uhu', uhu); eines('uhulid', uhulid); eines('landeast', landeast, 410); eines('wagen', wagen); eines('welle', welle, 5); eines('schnecke', schnecke); eines('maulwurf', maulwurf); eines('falter', () => falter(k));
  for (let i = 0; i < SPURSTUECKE; i++) eines(`spur${i}`, () => bahn(k, 0.024 + i * 0.0021));
  for (let i = 0; i < 8; i++) eines(`flocke${i}`, (q) => flocke(q, i));
  const eich = baueEichhorn(k, neu('eich'), n), maeher = baueMaeher(k, neu('maeher'), n), schneise = baueSchneise(k, neu('schneise'), fein, 22), damm = baueDamm(k, neu('damm'), fein), boot = neu('boot')('rumpf'), bug = neu('boot')('bug'), enten = [0, 1, 2].map((i) => baueEnte(k, neu(`ente${i}`), i, NOTE[i]!, n)), biber = baueBiber(k, neu('biber'), n);
  k.an(boot, () => k.stueck(() => bauePapierboot(k, fein))); k.an(bug, () => bugwelle(k));
  const fertig = k.fertig(gruppe, guete, fein ? 0.6 : 0.9);
  // Alles, was nicht in diesem Bild ist, fällt aus der Dreiecksliste.
  const sachen = { eichhorn: eichhornknochen(eich), maeher: maeherknochen(maeher), schneise: schneisenknochen(schneise), damm: dammknochen(damm), biber: biberknochen(biber) };
  gruppe.visible = false;
  const s = new Matrix4(), ort = ({ x, y, z, gier = 0, neigt = 0, rollt = 0 }: Teil): Matrix4 => lage(x, y, z, gier, neigt, rollt);
  return {
    gruppe,
    stelle(b, t) {
      gruppe.visible = b !== null;
      if (!b) return;
      const weg: Bone[] = [];
      for (const [name, bone] of Object.entries(szenen)) if (name === b.szene) bone.matrix.identity(); else { bone.matrix.copy(LEER); weg.push(bone); }
      for (const [name, bone] of beweglich) {
        const e = b.beweg?.[name];
        if (!e) { bone.matrix.copy(LEER); weg.push(bone); continue; }
        const g = e.gross ?? 1, l = e.lang ?? 1;
        // Der Zweig biegt sich an seinem Ansatz, der Uhu wird platt, die Welle steigt; gestreckt wird sonst nach vorn.
        if (name.startsWith('zweig')) bone.matrix.copy(lage(e.x, e.y, e.z - ZWEIGWURZEL, 0, e.neigt ?? 0)).multiply(lage(0, 0, ZWEIGWURZEL));
        else if (name.startsWith('uhu')) bone.matrix.copy(ort(e)).multiply(s.makeScale(1 + (1 - l) * 0.7, l, 1 + (1 - l) * 0.7));
        else if (name === 'welle') bone.matrix.copy(ort(e)).multiply(s.makeScale(1, g, 0.7 + 0.3 * g));
        else bone.matrix.copy(ort(e)).multiply(s.makeScale(g, g, g * l));
      }
      if (b.eichhorn) stelleEichhorn(eich, ort(b.eichhorn.ort), { ...b.eichhorn.lage, t }); else weg.push(...sachen.eichhorn);
      if (b.maeher) stelleMaeher(maeher, ort(b.maeher.ort), { ...b.maeher.lage, t }); else weg.push(...sachen.maeher);
      if (b.schneise) stelleSchneise(schneise, s.identity().clone(), { ...b.schneise, t }); else weg.push(...sachen.schneise);
      if (b.damm) stelleDamm(damm, s.identity().clone(), { ...b.damm, t }); else weg.push(...sachen.damm);
      if (b.biber) stelleBiber(biber, ort(b.biber.ort), t, b.biber.aufgeregt); else weg.push(...sachen.biber);
      if (b.boot) { boot.matrix.copy(ort(b.boot)); if (b.boot.faehrt) bug.matrix.copy(lage(b.boot.x, b.boot.y, b.boot.z, b.boot.gier ?? 0, (b.boot.neigt ?? 0) * 0.8)); else { bug.matrix.copy(LEER); weg.push(bug); } } else weg.push(boot, bug);
      enten.forEach((g, i) => { const e = b.enten?.[i]; if (e) stelleEnte(g, ort(e.ort), t + i * 0.37, e); else weg.push(...entenknochen(g)); });
      fertig.uniformen.uZeit.value = t;
      fertig.verstecke(weg);
    },
    entsorgen() { fertig.entsorgen(); gruppe.removeFromParent(); },
  };
}
