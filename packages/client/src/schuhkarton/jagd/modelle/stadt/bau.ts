/** Handgriffe, die in Tropfstadt überall vorkommen: Farben, Kisten nach dem Grundriss, Kabel, Lampen, Knöpfe. Alles örtlich (stadt.ts im Kern). */
import type { Kasten } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis } from '../formen';

export const R = Math.PI / 2;
/** Der Stein leuchtet wie alles am Raumschiff, die Laternen warm wie im Haus. */
export const STEINLICHT = '#7df0d2', WARM = '#ffc46b', ROSA = '#ff9ed2', HIMMEL = '#dff4ff';
export const papp = (farbe: string, linie = 1.1): Anstrich => ({ farbe, muster: 'stift', linie });
export const glatt = (farbe: string, linie = 1): Anstrich => ({ farbe, muster: 'papier', linie });
/** Leuchtet; der zweite Wert hängt am Wasserrad. */
export const glueht = (farbe: string, kraft = 0.9, linie = 0): Anstrich => ({ farbe, linie, licht: [0.12, kraft] });
export const HOLZ: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1 }, KUPFER = papp('#d08a55'), STAHL = papp('#a9b3bd'), DUNKEL = papp('#4d4668'), MESSING = papp('#d9a548');
export const BUNT = ['#e2694f', '#eab04a', '#7fb7c9', '#9ccb86', '#c78ac0', '#f0e3c4', '#5f8fae', '#e79a78'] as const;

/** Kiste nach dem Grundriss, ohne Boden: Wand und Deckel dürfen verschieden sein. `schwebt`: auch von unten zu sehen. */
export function klotz(k: Bastler, r: Kasten, y0: number, y1: number, wand: Anstrich, oben: Anstrich | null = wand, schwebt = false): void {
  const b = r.x1 - r.x0, t = r.z1 - r.z0, h = y1 - y0, mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2, seite = (u: number): P2[] => [[-u / 2, 0], [u / 2, 0], [u / 2, h], [-u / 2, h]];
  k.stueck(() => {
    k.bei(lage(mx, y0, r.z1), () => k.blatt(seite(b), wand)); k.bei(lage(mx, y0, r.z0, Math.PI), () => k.blatt(seite(b), wand));
    k.bei(lage(r.x1, y0, mz, R), () => k.blatt(seite(t), wand)); k.bei(lage(r.x0, y0, mz, -R), () => k.blatt(seite(t), wand));
    if (oben) k.bei(lage(mx, y1, mz, 0, -R), () => k.blatt(kasten(b, t), oben));
    if (schwebt) k.bei(lage(mx, y0, mz, 0, R), () => k.blatt(kasten(b, t), wand));
  });
}
/** Durchhängendes Kabel. */
export const haengt = (a: readonly [number, number, number], b: readonly [number, number, number], durch: number, teile = 6): [number, number, number][] =>
  Array.from({ length: teile + 1 }, (_, i) => { const t = i / teile; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - durch * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });
export function kabel(k: Bastler, a: readonly [number, number, number], b: readonly [number, number, number], durch = 0.3, farbe = '#3a3350', breite = 2.4, teile = 6): void {
  const p = haengt(a, b, durch, teile);
  for (let i = 0; i < teile; i++) k.linie(p[i]!, p[i + 1]!, breite, farbe);
}
/** Laterne: eine Leuchtdiode unter einem Kronkorken. Sie hängt an ihrem eigenen Ort. */
export function laterne(k: Bastler, x: number, y: number, z: number, farbe = WARM, hut = '#c2604f', g = 1): void {
  k.stueck(() => k.bei(lage(x, y, z), () => {
    k.drehkoerper([[0.2 * g, 0.13 * g], [0.19 * g, 0.19 * g], [0.05 * g, 0.25 * g], [0, 0.26 * g]], 9, papp(hut));
    k.drehkoerper([[0, -0.17 * g], [0.08 * g, -0.13 * g], [0.105 * g, 0], [0.1 * g, 0.14 * g]], 8, { ...glueht(farbe, 1.1, 0.7), linienfarbe: '#8a5a3a' }, 0.2);
  }));
  // Der Schein zeigt nach allen vier Seiten, sonst wäre er von einer aus ein Strich. Schräg, damit er nie in einer Hauswand liegt.
  for (const dreh of [0.3, R + 0.3]) k.bei(lage(x, y, z, dreh), () => k.fleck(FLECK.schein, 0.75 * g, 0.75 * g, farbe, 0.05, 0.34));
}
/** Ein Knopf mit vier Löchern, flach in der Zeichenebene. */
export function knopf(k: Bastler, r: number, farbe: string, ecken = 10): void {
  k.blatt(kreis(r, ecken), papp(farbe, 1)); k.bogen(0, 0, r * 0.72, FARBE.tinte, 0.7, 0, 2 * Math.PI, 8);
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.blatt(kreis(r * 0.13, 4).map(([a, b]): P2 => [a + x * r * 0.25, b + y * r * 0.25]), { farbe: '#2d2a32' }, [], 0.006);
}
/** Eine Reihe Zinken: der Kamm als Zaun. Er liegt längs x und ist so niedrig, dass man darübersteigt. */
export function kammzaun(k: Bastler, x0: number, x1: number, y: number, z: number, farbe: string, h = 0.24, längsZ = false): void {
  const l = x1 - x0, n = Math.max(2, Math.round(l / 0.1));
  k.stueck(() => k.bei(längsZ ? lage(z, y, (x0 + x1) / 2, -R) : lage((x0 + x1) / 2, y, z), () => {
    const zinken: P2[] = [[-l / 2, 0], [l / 2, 0], [l / 2, h * 0.4]];
    for (let i = n - 1; i >= 0; i--) { const a = -l / 2 + ((i + 0.72) / n) * l, b = -l / 2 + ((i + 0.28) / n) * l; zinken.push([a, h * 0.4], [a - 0.012, h], [b + 0.012, h], [b, h * 0.4]); }
    zinken.push([-l / 2, h * 0.4]);
    k.blatt(zinken, { farbe, linie: 0.7 });
  }));
}
/** Wimpel an einer Schnur. */
export function wimpel(k: Bastler, a: readonly [number, number, number], b: readonly [number, number, number], durch: number, farben: readonly string[] = BUNT): void {
  const weit = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(4, Math.round(weit / 0.26)), p = haengt(a, b, durch, n), dreh = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  k.stueck(() => { for (let i = 0; i < n; i++) {
    k.linie(p[i]!, p[i + 1]!, 1, '#e9ddc4');
    const [x, y, z] = p[i]!, [x2, y2] = [p[i + 1]![0], p[i + 1]![1]];
    k.bei(lage((x + x2) / 2, (y + y2) / 2, (z + p[i + 1]![2]) / 2, dreh), () => k.blatt([[-0.08, 0], [0, -0.19], [0.08, 0]], { farbe: farben[i % farben.length]!, muster: 'stoff', linie: 0.8 }));
  } });
}
/** Lichterkette: kleine Leuchtdioden an einem Kabel. */
export function lichterkette(k: Bastler, a: readonly [number, number, number], b: readonly [number, number, number], durch: number, farben: readonly string[] = [WARM, STEINLICHT, ROSA]): void {
  const weit = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.round(weit / 0.34)), p = haengt(a, b, durch, n);
  k.stueck(() => { for (let i = 0; i < n; i++) {
    k.linie(p[i]!, p[i + 1]!, 1.1, '#3a3350');
    if (!i) continue;
    const [x, y, z] = p[i]!, farbe = farben[i % farben.length]!;
    k.bei(lage(x, y - 0.045, z), () => { k.drehkoerper([[0, -0.045], [0.032, -0.02], [0.03, 0.03], [0, 0.045]], 5, glueht(farbe, 1.2), -1); });
    k.bei(lage(x, y - 0.045, z, i % 2 ? R : 0), () => k.fleck(FLECK.schein, 0.15, 0.15, farbe, 0.05, 0.4));
  } });
}
/** Leuchtet auf den Boden oder an die Wand dahinter. */
export const schein = (k: Bastler, m: ReturnType<typeof lage>, b: number, h: number, farbe: string, kraft: number): void => k.bei(m, () => k.fleck(FLECK.schein, b, h, farbe, 0, kraft));
export const schatten = (k: Bastler, x: number, y: number, z: number, b: number, t: number, kraft = 0.42, form: number = FLECK.kasten): void => k.bei(lage(x, y + 0.012, z, 0, -R), () => k.fleck(form, b, t, '#0c0a1c', kraft, 0));
