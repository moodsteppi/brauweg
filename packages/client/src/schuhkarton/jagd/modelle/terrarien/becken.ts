/**
 * Die drei Becken rechts, jedes eine eigene kleine Welt: Dünen unter zwei Sonnen, eine Höhle voller Kristalle, ein Wald aus Pilzen. Jede füllt ihr Becken bis an die Scheibe, dort sieht man
 * den Boden im Anschnitt. Hinten steht ein gemalter Himmel. Alles zusammen ist je Becken ein Gegenstand: Steht es im Blick, wird es im Ganzen durchscheinend.
 */
import { Matrix4 } from 'three';

import type { Welt } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, FLECK, lage, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Haus, type Zufall } from '../formen';
import { bueschel, fladen, gelaende, GLIMMT, kristalle, LEUCHTET, nachWesten, papp, R, rahmen, riesenpilz, schichten, stein, type P3 } from './bauteile';
import { becken, beckenstand, GLASTIEF, innen, LUFT, WANNE, type Quader } from './mass';

/** So kommt eine gezeichnete Welt auf ihren Platz auf dem Tisch. */
export const standVon = (welt: Welt): Matrix4 => { const { mal, plus } = beckenstand(welt); return new Matrix4().makeTranslation(...plus).multiply(new Matrix4().makeScale(...mal)); };
/** Die Ebene der Rückwand, vor der alles steht. */
const hinten = (q: Quader): number => q.x1 - LUFT - 0.03;
/** Die Rückwand eines Beckens: eine Leinwand, auf die in Schichten gemalt ist. `u` läuft von Norden nach Süden. */
function leinwand(k: Bastler, q: Quader, farbe: string, licht: readonly [number, number], male: (lang: number, hoch: number) => void): void {
  const lang = q.z1 - q.z0 - 2 * LUFT - 0.06, hoch = q.hoehe - WANNE - 0.1;
  k.bei(nachWesten(hinten(q), WANNE, q.z0 + LUFT + 0.03), () => { k.blatt([[0, 0], [lang, 0], [lang, hoch], [0, hoch]], { farbe, muster: 'papier', gross: 2, licht }); male(lang, hoch); });
}
/** Ein Streifen mit bewegter Oberkante auf der Leinwand, `z` davor. */
function zug(k: Bastler, lang: number, oben: (u: number) => number, teile: number, z: number, farbe: string, licht?: readonly [number, number]): void {
  k.blatt([[0, 0], [lang, 0], ...Array.from({ length: teile + 1 }, (_, i): P2 => { const u = (1 - i / teile) * lang; return [u, oben(u)]; })], { farbe, muster: 'papier', gross: 1.6, linie: 0.9, ...(licht ? { licht } : {}) }, [], z);
}
const scheibe = (k: Bastler, x: number, y: number, r: number, farbe: string, z: number, licht = LEUCHTET): void => k.blatt(kreis(r, 16).map(([a, b]): P2 => [x + a, y + b]), { farbe, muster: 'papier', linie: 0.9, licht }, [], z);

// ---------------------------------------------------------------- Dünen

/** So hoch liegt der Sand; der Wurm schaut dort heraus, wo er niedrig ist. */
export const sandhoehe = (x: number, z: number): number => 0.84 + 0.11 * Math.sin(z * 2.3 + x * 0.8) + 0.1 * (x - 62.8) + 0.07 * Math.sin(z * 4.7 - x * 1.9);
export const WURMLOCH = { x: 62.45, z: 52.95 } as const;

function duenen(k: Bastler, w: Zufall, fein: boolean): void {
  const q = becken('duenen'), i = innen(q), x0 = q.x0 + LUFT + GLASTIEF + 0.03, n = fein ? 14 : 8, sand = ['#8f5a38', '#b9733f', '#d6934c', '#e7b064'] as const;
  rahmen(k, q, papp('#c98a4a', 1.3), papp('#7a4a34', 1.4), 1);
  leinwand(k, q, '#f2a65e', [0.25, 0.5], (lang, hoch) => {
    k.blatt([[0, hoch * 0.52], [lang, hoch * 0.52], [lang, hoch], [0, hoch]], { farbe: '#e57f5a', muster: 'papier', gross: 2, licht: [0.25, 0.5] }, [], 0.006);
    scheibe(k, lang * 0.3, hoch * 0.64, 0.25, '#fff0b8', 0.012); scheibe(k, lang * 0.44, hoch * 0.82, 0.12, '#ffd9a0', 0.018);
    zug(k, lang, (u) => hoch * 0.44 + 0.13 * Math.sin(u * 1.9 + 1), fein ? 12 : 7, 0.02, '#c9654c', [0.15, 0.4]);
    zug(k, lang, (u) => hoch * 0.3 + 0.1 * Math.sin(u * 2.6 + 3), fein ? 12 : 7, 0.03, '#a84e48', [0.1, 0.3]);
  });
  gelaende(k, { x0: x0 + 0.02, x1: hinten(q) - 0.05, z0: q.z0 + LUFT + GLASTIEF + 0.04, z1: q.z1 - LUFT - 0.1 }, WANNE - 0.05, sandhoehe, fein ? 6 : 4, n, { farbe: '#efbe74', muster: 'papier', gross: 1.6, linie: 1.3 }, -1);
  const lang = q.z1 - q.z0 - 2 * LUFT - 0.2;
  k.bei(nachWesten(x0, 0, q.z0 + LUFT + 0.1), () => schichten(k, lang, WANNE, (u) => sandhoehe(x0, q.z0 + LUFT + 0.1 + u) - 0.015, sand, n));
  // An der Scheibe sieht man, wo der Wurm sonst entlangkriecht, und was er übrig ließ.
  k.bei(nachWesten(x0 - 0.008, 0, 0), () => {
    k.blatt([...Array.from({ length: 9 }, (_, j): P2 => [51.0 + j * 0.19, 0.47 + 0.05 * Math.sin(j * 1.1) + 0.045 * Math.sin((j / 8) * Math.PI)]), ...Array.from({ length: 9 }, (_, j): P2 => [52.52 - j * 0.19, 0.47 + 0.05 * Math.sin((8 - j) * 1.1) - 0.045 * Math.sin((j / 8) * Math.PI)])].reverse(), { farbe: '#5d3826', linie: 0.9 });
    for (const [z, y] of [[53.4, 0.47], [53.72, 0.52], [50.85, 0.62]] as const) { k.blatt(kasten(0.2, 0.05).map(([a, b]): P2 => [a + z, b + y]), { farbe: '#f6ead0', linie: 0.9 }); for (const s of [-1, 1]) k.blatt(kreis(0.045, 6).map(([a, b]): P2 => [a + z + s * 0.1, b + y]), { farbe: '#f6ead0', linie: 0.9 }, [], -0.002); }
  });
  // Rillen vom Wind.
  for (const [x, z, l] of [[62.1, 50.9, 0.5], [62.2, 51.2, 0.6], [62.9, 52.1, 0.55], [63.1, 52.35, 0.5], [62.2, 54.0, 0.4]] as const) { const p = Array.from({ length: 5 }, (_, j): P3 => { const u = x + (j / 4) * l, v = z + 0.06 * Math.sin(j * 1.7); return [u, sandhoehe(u, v) + 0.014, v]; }); for (let j = 0; j < 4; j++) k.linie(p[j]!, p[j + 1]!, 1.5, '#c98a4a'); }
  kaktus(k, 63.1, 51.05, 0.37, 0.15, 1, fein); kaktus(k, 62.35, 51.85, 0.27, 0.13, 0, fein); kaktus(k, 63.35, 53.85, 0.33, 0.12, 2, fein);
  k.bei(lage(62.2, sandhoehe(62.2, 53.75) + 0.05, 53.75, 0.5, 0.2), () => {
    // Ein Schädel mit drei Augenhöhlen.
    k.kugel(0.15, fein ? 9 : 6, papp('#f6ead0'), 0.12);
    for (const s of [-1, 0, 1]) k.bei(lage(-0.143 + Math.abs(s) * 0.018, 0.025 + (s ? 0 : 0.05), s * 0.062, -R), () => k.blatt(kreis(0.024, 7), { farbe: '#4b2f2a' }));
    for (const s of [-1, 1]) k.schlauch([[0, 0.07, s * 0.1], [0.04, 0.17, s * 0.19], [-0.05, 0.25, s * 0.21]], (t) => 0.034 * (1 - t) + 0.004, 5, papp('#e5d2ac', 1));
  });
  for (const [x, z, r] of [[63.0, 52.0, 0.08], [62.0, 52.35, 0.06], [63.3, 52.85, 0.1]] as const) stein(k, x, sandhoehe(x, z), z, r, w() < 0.5 ? '#a8705a' : '#c18b66', fein);
  // Hinter dem Loch liegt sein Rücken in zwei Bögen im Sand.
  for (const [a, b, g] of [[52.6, 52.15, 0.13], [51.95, 51.6, 0.1]] as const) k.schlauch(Array.from({ length: 6 }, (_, j): P3 => { const t = j / 5, z = a + (b - a) * t, x = 62.72 + 0.1 * t; return [x, sandhoehe(x, z) - 0.07 + Math.sin(t * Math.PI) * g * 1.5, z]; }), g, fein ? 8 : 6, papp('#c25f7c', 1.3));
  void i;
}
function kaktus(k: Bastler, x: number, z: number, hoch: number, r: number, arme: number, fein: boolean): void {
  const gruen = papp('#5f9a62', 1.3), n = fein ? 9 : 6, y = sandhoehe(x, z) - 0.03;
  k.bei(lage(x, y, z, x * 2), () => {
    k.drehkoerper([[r * 0.8, 0], [r, hoch * 0.3], [r * 0.95, hoch * 0.75], [r * 0.55, hoch * 0.96], [0, hoch]], n, gruen, 0.9);
    for (let i = 0; i < arme; i++) { const s = i ? -1 : 1, h = hoch * (0.45 + 0.15 * i); k.schlauch([[s * r * 0.7, h, 0], [s * r * 1.7, h + 0.02, 0], [s * r * 1.9, h + 0.16, 0]], (t) => r * (0.42 - 0.1 * t), fein ? 6 : 5, gruen); }
    k.bei(lage(0, hoch - 0.01, 0), () => { for (let i = 0; i < 5; i++) k.bei(lage(0, 0, 0, i * 1.257, -1.0), () => k.blatt([[0, 0], [0.035, 0.06], [0, 0.11], [-0.035, 0.06]], { farbe: '#f27fa8', linie: 0.9 })); k.kugel(0.026, 5, papp('#ffe08a', 0), 0.03); });
  });
}

// ---------------------------------------------------------------- Kristalle

const felshoehe = (x: number, z: number): number => 0.62 + 0.3 * Math.max(0, (x - 62.4) / 1.4) + 0.17 * Math.sin(z * 3.1 + x) * Math.sin(z * 1.3) + 0.06 * Math.sin(z * 7.1 + x * 5);
/** Hier schwebt ein einzelner Kristall und dreht sich. */
export const SCHWEBT = { x: 62.55, y: 1.55, z: 56.55 } as const;

function kristallhoehle(k: Bastler, fein: boolean): void {
  const q = becken('kristalle'), x0 = q.x0 + LUFT + GLASTIEF + 0.03, n = fein ? 14 : 8, fels = { farbe: '#4a4468', muster: 'papier', gross: 1.4, linie: 1.3 } as const;
  rahmen(k, q, papp('#7d74a8', 1.3), papp('#3b3557', 1.4), 1);
  leinwand(k, q, '#2b2650', [0.1, 0.3], (lang, hoch) => {
    zug(k, lang, (u) => hoch * 0.56 + 0.3 * Math.sin(u * 2.2) * Math.sin(u * 0.9 + 1), fein ? 12 : 7, 0.012, '#3a3268', [0.1, 0.3]);
    zug(k, lang, (u) => hoch * 0.34 + 0.16 * Math.sin(u * 3.4 + 2), fein ? 12 : 7, 0.024, '#4b3f7c', [0.1, 0.3]);
    // Ein paar Funken wie Sterne.
    for (const [u, v, r] of [[1.5, 0.86, 0.035], [2.1, 0.72, 0.025], [2.6, 0.9, 0.04], [1.2, 0.68, 0.02], [3.0, 0.62, 0.03], [0.3, 0.55, 0.025]] as const) k.blatt(kreis(r, 4).map(([a, b]): P2 => [u + a, v * hoch + b * 1.5]), { farbe: '#d8f6ff', licht: LEUCHTET }, [], 0.034);
  });
  gelaende(k, { x0: x0 + 0.02, x1: hinten(q) - 0.05, z0: q.z0 + LUFT + 0.1, z1: q.z1 - LUFT - 0.1 }, WANNE - 0.05, felshoehe, fein ? 6 : 4, n, fels, 0.93);
  const lang = q.z1 - q.z0 - 2 * LUFT - 0.2;
  k.bei(nachWesten(x0, 0, q.z0 + LUFT + 0.1), () => {
    schichten(k, lang, WANNE, (u) => felshoehe(x0, q.z0 + LUFT + 0.1 + u) - 0.015, ['#2d2848', '#3d3560', '#554a7e'], n);
    for (const [u, v, g, f] of [[0.6, 0.43, 0.07, '#6fe3e0'], [1.5, 0.45, 0.05, '#e07bd0'], [2.5, 0.42, 0.06, '#8fa0ff'], [3.2, 0.46, 0.05, '#6fe3e0']] as const) k.blatt([[u - g, v], [u - g * 0.2, v - g * 0.7], [u + g, v - g * 0.1], [u + g * 0.3, v + g * 0.8]], { farbe: f, linie: 0.9, licht: LEUCHTET }, [], 0.008);
  });
  for (const [x, z, h, f, e, d, v] of [[63.05, 55.15, 1.25, '#3fb8c8', '#8ff2ea', 0.3, 5], [62.25, 55.75, 0.5, '#c75cb8', '#f5a6e6', 1.4, 3], [63.25, 56.6, 1.55, '#8a5fe0', '#c6a4ff', 2.2, 5], [62.15, 57.25, 0.62, '#3fb8c8', '#9ff5ee', 0.9, 4], [63.0, 57.7, 1.05, '#d85aa8', '#ffb0de', 3.4, 4], [62.2, 54.85, 0.34, '#8a5fe0', '#c6a4ff', 2.6, 3]] as const) kristalle(k, x, felshoehe(x, z), z, h, f, e, d, fein ? v : Math.min(3, v));
  // Von der Decke hängen welche herunter; oben hält sie ein Brocken Fels.
  for (const [x, z, h, f, e] of [[63.2, 55.7, 0.62, '#3fb8c8', '#8ff2ea'], [62.9, 57.15, 0.8, '#d85aa8', '#ffb0de'], [63.3, 58.0, 0.45, '#8a5fe0', '#c6a4ff']] as const) {
    k.bei(lage(x, q.hoehe - 0.22, z), () => k.kugel(0.27, fein ? 7 : 5, { ...fels, linie: 0.9 }, 0.1));
    k.bei(lage(x, q.hoehe - 0.27, z, 0, Math.PI), () => kristalle(k, 0, 0, 0, h, f, e, z, 3, false));
  }
  // Eine Druse: außen grauer Stein, innen alles voll.
  k.bei(lage(62.35, felshoehe(62.35, 56.4) + 0.12, 56.4, -R, -0.35), () => {
    k.kugel(0.27, fein ? 9 : 7, { farbe: '#8d86a6', muster: 'papier', linie: 1.3 }, 0.25);
    k.bei(lage(0, 0, 0.232), () => { k.blatt(fladen(0.3, 0.27, 9), { farbe: '#5b2f86', linie: 1.2, licht: GLIMMT }, [], 0.03); for (let j = 0; j < (fein ? 6 : 3); j++) { const a = j * 1.05; k.bei(lage(Math.cos(a) * 0.07, Math.sin(a) * 0.06, 0.032, 0, R), () => k.drehkoerper([[0.03, 0], [0.026, 0.04], [0, 0.075]], 4, papp('#c79bff', 0, LEUCHTET), 0.97)); } });
  });
}

// ---------------------------------------------------------------- Pilzwald

const mooshoehe = (x: number, z: number): number => 0.68 + 0.24 * Math.max(0, (x - 62.2) / 1.6) + 0.12 * Math.sin(z * 1.7 + 0.6) + 0.06 * Math.sin(z * 4.1 + x * 2);

function pilzwald(k: Bastler, w: Zufall, fein: boolean): void {
  const q = becken('pilzwald'), x0 = q.x0 + LUFT + GLASTIEF + 0.03, n = fein ? 16 : 9;
  rahmen(k, q, papp('#5f8a5a', 1.3), papp('#33483a', 1.4), 2);
  leinwand(k, q, '#1f3d47', [0.12, 0.3], (lang, hoch) => {
    zug(k, lang, (u) => hoch * 0.5 + 0.22 * Math.sin(u * 1.5), fein ? 12 : 7, 0.012, '#27535a', [0.12, 0.3]);
    // Weiter hinten stehen noch mehr, nur als Schatten.
    for (const [u, h, r] of [[0.7, 0.72, 0.42], [1.9, 0.86, 0.55], [3.2, 0.66, 0.4], [4.5, 0.82, 0.5]] as const) {
      k.blatt([[u - 0.07, 0], [u + 0.07, 0], [u + 0.05, h * hoch], [u - 0.05, h * hoch]], { farbe: '#3a7471', licht: [0.12, 0.3] }, [], 0.02);
      k.blatt([[-1, 0], [1, 0], [0.9, 0.34], [0.5, 0.66], [0, 0.78], [-0.5, 0.66], [-0.9, 0.34]].map(([a, b]): P2 => [u + a! * r, h * hoch + b! * r]), { farbe: '#3f8a83', muster: 'stift', linie: 0.9, licht: [0.2, 0.4] }, [], 0.026);
    }
    zug(k, lang, (u) => hoch * 0.2 + 0.1 * Math.sin(u * 2.9 + 1), fein ? 12 : 7, 0.034, '#2f5f4a', [0.1, 0.25]);
  });
  gelaende(k, { x0: x0 + 0.02, x1: hinten(q) - 0.05, z0: q.z0 + LUFT + 0.1, z1: q.z1 - LUFT - 0.1 }, WANNE - 0.05, mooshoehe, fein ? 6 : 4, n, { farbe: '#6f9a4c', muster: 'flausch', linie: 1.3 }, -1);
  const lang = q.z1 - q.z0 - 2 * LUFT - 0.2;
  k.bei(nachWesten(x0, 0, q.z0 + LUFT + 0.1), () => schichten(k, lang, WANNE, (u) => mooshoehe(x0, q.z0 + LUFT + 0.1 + u) - 0.015, ['#3b2b2a', '#573c30', '#7d9a4a'], n));
  for (const [x, z, h, r, f, l, s] of [[62.95, 59.3, 2.35, 0.78, '#c0508f', '#ffb3dc', 0.06], [62.35, 60.5, 1.45, 0.5, '#2f9aa0', '#a5fff0', -0.1], [63.1, 61.5, 2.75, 0.72, '#7a55c0', '#d6bcff', -0.05], [62.5, 62.6, 1.75, 0.6, '#d9773f', '#ffe0a0', 0.07], [62.3, 58.95, 0.95, 0.34, '#d9773f', '#ffe0a0', -0.12], [63.35, 60.3, 1.25, 0.36, '#2f9aa0', '#a5fff0', 0.1], [63.2, 63.3, 1.3, 0.42, '#c0508f', '#ffb3dc', -0.06]] as const) riesenpilz(k, x, mooshoehe(x, z), z, h, r, f, l, s, fein);
  // Kleine Nachkommen zu Füßen der großen.
  for (const [x, z, h, r, f] of [[62.1, 59.5, 0.34, 0.15, '#7af0d8'], [62.25, 59.72, 0.24, 0.11, '#7af0d8'], [62.1, 61.2, 0.3, 0.14, '#ff9ccf'], [62.35, 61.4, 0.42, 0.16, '#ff9ccf'], [62.05, 60.05, 0.22, 0.1, '#ffd27a']] as const) {
    k.bei(lage(x, mooshoehe(x, z) - 0.02, z), () => { k.schlauch([[0, 0, 0], [0.01, h * 0.5, 0], [0, h, 0]], r * 0.26, 5, papp('#efe6cf', 1, GLIMMT)); k.bei(lage(0, h - 0.02, 0), () => k.drehkoerper([[0, 0], [r, 0], [r * 0.86, r * 0.5], [0, r * 0.85]], fein ? 8 : 6, papp(f, 1.1, LEUCHTET))); k.bei(amBoden(0, 0.05, 0), () => k.fleck(FLECK.schein, r * 3, r * 3, f, 0.28, 0.55)); });
  }
  // Farne, ein hohler Stamm und Steine mit Moos.
  for (const [x, z, h] of [[62.05, 58.75, 0.5], [63.3, 58.9, 0.9], [62.15, 60.85, 0.45], [63.4, 62.3, 1.0], [62.1, 61.85, 0.5]] as const) bueschel(k, x, mooshoehe(x, z), z, h, 0.19, ['#4f8a52', '#6fa858', '#3f7350'], fein ? 7 : 4, w, 0.6);
  const sx = 62.2, sz = 60.3; k.bei(lage(sx, mooshoehe(sx, sz) + 0.07, sz, 0.35, 0, 0), () => { k.bei(lage(0, 0, -0.32, 0, R), () => k.drehkoerper([[0.1, 0.0], [0.16, 0], [0.17, 0.3], [0.15, 0.62], [0.1, 0.62]], fein ? 9 : 7, { farbe: '#7a5640', muster: 'stift', linie: 1.3, quer: true })); });
  stein(k, 62.95, mooshoehe(62.95, 60.95), 60.95, 0.17, '#7d8a80', fein); stein(k, 62.0, mooshoehe(62.0, 62.3), 62.3, 0.12, '#93a08f', fein);
}

export function baueBecken(h: Haus, w: Zufall, fein: boolean): void {
  const { k, fest } = h.terrarien;
  k.an(fest, () => {
    const welten: readonly (readonly [Welt, () => void])[] = [['duenen', () => duenen(k, w, fein)], ['kristalle', () => kristallhoehle(k, fein)], ['pilzwald', () => pilzwald(k, w, fein)]];
    for (const [welt, bau] of welten) k.stueck(() => k.bei(standVon(welt), bau));
  });
}
