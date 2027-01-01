/**
 * Der Grund: Kies, die Höhle im Riff und das Riff darüber bis zum Sims. Außen- und Innenseite der Höhle sind EINE Haut, die im Mund umschlägt: So gibt es dort keine Naht, durch die man
 * hindurchsieht. Worauf man steht, ist eben und genau so hoch wie in den Regeln, alles andere ist zerklüftet.
 */
import { RIFFHOEHLE, RIFFSIMS } from '@brauweg/schuhkarton-kern/jagd/aquarium';

import { amBoden, lage, type Anstrich, type Bastler } from '../../../modelle/stil-haus';
import type { Zufall } from '../formen';
import { fladen, gelaende, papp, stein, type P3 } from '../terrarien/bauteile';
import { huegel, kieshoehe, klemme, R, WASSER } from './mass';

const H = RIFFHOEHLE, S = RIFFSIMS, FELS: Anstrich = { farbe: '#a586bb', muster: 'papier', linie: 1.4 }, FELSHELL: Anstrich = { farbe: '#c79bb4', muster: 'papier', linie: 1.4 };
const KIESEL = ['#f3a6ad', '#8fd9cd', '#fff0c8', '#b79ae0', '#f0c07a', '#9fb7d6'] as const;

/** Querschnitt der Höhle, von Ost gesehen: unten flach, darüber ein Gewölbe. `w` läuft von 0 (Nordfuß) über das Dach bis 1 (Südfuß). */
function bogen(x: number, z0: number, z1: number, hoch: number, n: number, rund: number, rau: number): P3[] {
  const mitte = (z0 + z1) / 2, halb = (z1 - z0) / 2;
  return Array.from({ length: n + 1 }, (_, i): P3 => {
    const a = Math.PI * (1 - i / n), c = Math.cos(a), s = Math.sin(a), e = 2 / rund, g = 1 + rau * (i % 2 ? 1 : -0.4) * (0.5 + 0.5 * Math.sin(x * 3.1 + i * 1.7));
    return [x, Math.max(-0.1, Math.abs(s) ** e * hoch * (s > 0.97 ? 1 : g) - (i === 0 || i === n ? 0.1 : 0)), mitte + Math.sign(c) * Math.abs(c) ** e * halb * (Math.abs(c) > 0.99 ? 1 : g)];
  });
}
function hoehle(k: Bastler, fein: boolean): void {
  const n = fein ? 14 : 10, m = H.mund, aussen = (x: number, um = 0): P3[] => bogen(x, H.z0 + um, H.z1 + 0.15 - um, H.dach - um, n, 5, 0.05), innen = (x: number, um = 0): P3[] => bogen(x, H.z0 + 0.34 + um, H.z1 - 0.12 - um * 0.3, H.hoch - um * 0.5, n, 3.4, 0.06), mund = (x: number, um: number): P3[] => bogen(x, m.z0 - um, m.z1 + um, m.hoch + um * 0.8, n, 4, 0.03);
  const schritte = fein ? 5 : 3, zu = (r: P3[]): P3[] => r.map((): P3 => [r[0]![0], 1, (H.z0 + H.z1) / 2]);
  const ringe = [...Array.from({ length: schritte + 1 }, (_, i) => aussen(H.x0 - 0.02 + ((H.x1 - H.x0 - 0.28) * i) / schritte)), aussen(H.x1 - 0.06, 0.24), mund(H.x1 + 0.04, 0.3), mund(H.x1 - 0.1, 0.0), mund(H.x1 - 0.42, 0.06), innen(H.x1 - 0.8, 0.1), ...Array.from({ length: schritte }, (_, i) => innen(H.x1 - 0.95 - ((H.x1 - H.x0 - 1.2) * (i + 1)) / schritte)), innen(H.x0 + 0.16, 0.25), zu(innen(H.x0 + 0.14, 0.25))];
  k.haut(ringe, FELS, 0.5);
}
/** Das Riff über der Höhle: vier Bänke aufeinander, jede aus anderem Stein und ein wenig versetzt, dazwischen schmale Absätze. Die oberste ist eben. */
const BAENKE: readonly (readonly [y0: number, y1: number, weite: number, farbe: string])[] = [[2.35, 3.5, 1.0, '#8d6fae'], [3.42, 4.42, 0.9, '#c98aa0'], [4.34, 5.3, 0.98, '#a77fb8'], [5.22, S.hoehe, 1.0, '#dba98c']];
function turm(k: Bastler, fein: boolean): void {
  const n = fein ? 15 : 11, mx = (S.x0 + S.x1) / 2, mz = (S.z0 + S.z1) / 2, bx = (S.x1 - S.x0) / 2, bz = (S.z1 - S.z0) / 2;
  for (const [nr, [y0, y1, weite, farbe]] of BAENKE.entries()) {
    const ring = (y: number, g: number, rau: number): P3[] => Array.from({ length: n }, (_, i): P3 => { const a = -(i / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), q = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.8, e = g * weite + rau * (0.05 * Math.sin(i * 2.6 + nr * 2) + 0.04 * Math.sin(i * 1.1 + y * 3)); return [mx + c * q * bx * e, y, mz + s * q * bz * e]; });
    k.haut([ring(y0, 0.02, 0), ring(y0, 0.9, 1), ring(y0 + 0.16, 1, 1), ring(mischt(y0, y1, 0.55), 0.95, 1.4), ring(y1 - 0.13, 1.0, 1), ring(y1, 0.95, 0.6), ring(y1, 0.02, 0)], { ...FELS, farbe }, 0.6);
  }
}
const mischt = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Kleine Vorsprünge und Brocken, die aus dem Fels wachsen: Sie bleiben dicht an ihm. */
const ABSAETZE: readonly (readonly [x: number, y: number, z: number, r: number, flach: number])[] = [[50.65, 3.6, 61.9, 0.42, 0.45], [50.7, 4.7, 63.1, 0.46, 0.4], [48.3, 3.4, 61.35, 0.5, 0.4], [49.7, 4.5, 61.3, 0.42, 0.45], [47.9, 5.1, 61.3, 0.36, 0.5], [51.9, 2.5, 63.5, 0.4, 0.6], [47.7, 2.5, 60.3, 0.38, 0.5], [50.0, 2.45, 60.1, 0.34, 0.5]];

export function baueGrund(k: Bastler, w: Zufall, fein: boolean): void {
  const B = WASSER;
  k.stueck(() => gelaende(k, { x0: B.x0 + 0.01, x1: B.x1 - 0.04, z0: B.z0 + 0.01, z1: B.z1 - 0.04 }, -0.02, kieshoehe, fein ? 30 : 20, fein ? 11 : 7, { farbe: '#ffe6b4', muster: 'papier', linie: 1.2, gross: 1.5 }, -1));
  // Flecken aus dunklerem und hellem Kies, und verstreute Glasperlen: Sonst wäre er eine leere Fläche.
  for (let i = 0; i < (fein ? 26 : 12); i++) { const x = B.x0 + 0.8 + w() * (B.x1 - B.x0 - 1.6), z = B.z0 + 0.6 + w() * (B.z1 - B.z0 - 1.2); if (x > H.x0 - 0.8 && x < H.x1 + 0.6 && z > H.z0 - 0.7) continue; flicken(k, x, z, 0.5 + w() * 0.9, 0.35 + w() * 0.5, w() * 3, i % 3 ? '#f2cf96' : '#fff1cd', 0.008 + (i % 4) * 0.004, fein); }
  for (let i = 0; i < (fein ? 34 : 20); i++) { const x = B.x0 + 0.3 + w() * (B.x1 - B.x0 - 0.6), z = B.z0 + 0.25 + w() * (B.z1 - B.z0 - 0.5), r = 0.03 + w() * w() * 0.07; k.bei(lage(x, kieshoehe(x, z) + r * 0.25, z, w() * 3), () => k.kugel(r, 5, { farbe: KIESEL[i % KIESEL.length]!, linie: 0, muster: 'papier' }, r * 0.62)); }
  // Die Höhle ist kein Gegenstand für sich: Ein solcher löst sich ganz auf, sobald die Kamera darin steckt (freiblick.ts), und drinnen stünde man dann im Freien. Der Turm darüber darf weichen.
  k.zusammen(() => hoehle(k, fein));
  k.stueck(() => { turm(k, fein); for (const [i, [x, y, z, r, f]] of ABSAETZE.entries()) k.bei(lage(x, y, z, i * 1.9), () => k.kugel(r, fein ? 7 : 5, i % 2 ? FELS : FELSHELL, r * f)); });
  // Krusten in Farbe auf dem Fels: Algenrasen, Schwämme.
  const KRUSTE = ['#e86f9a', '#57c2a8', '#f2a65a', '#8f6fd0', '#d8e07a'] as const;
  for (let i = 0; i < (fein ? 30 : 14); i++) {
    const f = KRUSTE[i % KRUSTE.length]!, g = 0.16 + w() * 0.26, t = i % 3;
    // Oben auf der Höhle, an ihrer Nordseite und auf dem Sims, jeder in einer eigenen Höhe.
    const [m, y] = t === 0 ? [amBoden(51 + w() * 0.8, H.dach + 0.012 + i * 0.0012, 61.2 + w() * 2.1), 0] : t === 1 ? [amBoden(49.35 + w() * 0.9, S.hoehe + 0.01 + i * 0.0012, 61.9 + w() * 1.5), 0] : [amBoden(47.9 + w() * 3.2, H.dach + 0.012 + i * 0.0012, 60.45 + w() * 0.65), 0];
    void y; k.bei(m, () => k.blatt(fladen(g * 2, g * 1.5, fein ? 9 : 7, 0.22, i), { farbe: f, muster: 'flausch', linie: fein ? 0.9 : 0 }));
  }
  // Große Steine am Rand: runde Brocken in Gruppen.
  for (const [x, z, r, f] of [[63.3, 63.2, 0.62, '#7e8bb0'], [62.5, 63.55, 0.38, '#9fa9c8'], [63.55, 62.3, 0.4, '#6f7aa0'], [63.4, 58.5, 0.5, '#8388ad'], [62.75, 58.25, 0.3, '#a79bbd'], [53.2, 63.55, 0.45, '#8f7fb0'], [59.6, 63.5, 0.42, '#7a8cb4'], [47.75, 58.4, 0.45, '#8388ad'], [48.45, 58.2, 0.26, '#a79bbd'], [54.9, 58.15, 0.24, '#9a8fb4']] as const) stein(k, x, kieshoehe(x, z) - 0.05, z, r, f, fein, 0.72);
}
function flicken(k: Bastler, x: number, z: number, b: number, t: number, dreh: number, farbe: string, hoch: number, fein: boolean): void {
  // Auf einem Hang läge ein ebener Fleck halb im Kies: nur wo es flach ist.
  const h = kieshoehe(x, z), steil = Math.max(...[[b / 2, 0], [-b / 2, 0], [0, t / 2], [0, -t / 2]].map(([u, v]) => Math.abs(kieshoehe(x + u!, z + v!) - h)));
  if (steil > 0.016) return;
  k.bei(amBoden(x, h + hoch + 0.02, z, dreh), () => k.blatt(fladen(b, t, fein ? 15 : 9, 0.07, dreh * 5), { farbe, muster: 'papier', linie: 0 }));
}
/** Höhe des Riffs unter einer Stelle; für alles, was darauf wächst. */
export function riffhoehe(x: number, z: number): number | null {
  if (x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1) return S.hoehe;
  return x > H.x0 && x < H.x1 && z > H.z0 && z < H.z1 ? H.dach : null;
}
export const grundhoehe = (x: number, z: number): number => riffhoehe(x, z) ?? kieshoehe(x, z);
export { huegel, klemme, R, papp };
