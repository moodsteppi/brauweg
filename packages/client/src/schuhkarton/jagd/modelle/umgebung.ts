/**
 * Die Welt hinter dem Zaun: vorn eine Straße mit Laternen, ringsum Wald mit drei Lichtungen und einem Bach, dahinter Berge mit Schnee, darüber Wolken und Vögel.
 * Nur zum Ansehen: Durch das Gartentor ist man frei, hierher kommt niemand. Deshalb kennt der Kern davon nichts.
 *
 * Kosten: drei Zeichenaufrufe mit den Werkstoffen des Hauses. Der Wald hängt je Feld an einem Gelenk, und gezeichnet werden nur die Felder im Bild.
 * Berge, Wolken und Vögel gibt es nur für den, der draußen ist: Drinnen ragten sie sonst über die Mauern, wo das Haus seine Decke hätte. Wer hinausgeht,
 * für den klappen sie auf wie in einem Bilderbuch.
 */
import type { Bone, Camera } from 'three';
import { Matrix4, Vector3 } from 'three';

import { GARTENTORE, GELAENDE, imTerrarienraum, inGarage, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { INNEN, MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WILDGARTEN, WILDHECKE } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import type { Schneise } from './flucht/schneise';
import { HOLZ, kasten, kreis, type Zufall } from './formen';

type P3 = [number, number, number];
const R = Math.PI / 2, RUND = Math.PI * 2;
const weich = (a: number, b: number, v: number): number => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const LAUB = ['#7fae66', '#6f9f63', '#8dbb78', '#9dc06a'] as const, NADEL = ['#4f8367', '#5b9070', '#447359', '#6a9b78'] as const, BLUETEN = [FARBE.creme, FARBE.senf, '#d98f8a', FARBE.terrakotta, '#b58fc4'] as const;
const RINDE: Anstrich = { farbe: '#9c7350', muster: 'dielen' }, STEIN = ['#c3c1b4', '#b0b4ac', '#a9a7a3'] as const;
/** So viel heller und blauer ist alles, je weiter weg es ist: Daran sieht man, dass es weit ist. */
const HANG = ['#93bd78', '#86b373', '#7dab74', '#7aa67e', '#86ab91', '#97b5a6'] as const;

// ---------------------------------------------------------------- Der Boden

/** Alles, was innerhalb liegt: Haus und Garten bis zum Zaun, und im Süden der Wildgarten samt seiner Hecke. Erst dahinter fangen Wald und Hügel an. */
const INNERHALB = { x0: GELAENDE.x0, x1: GELAENDE.x1, z0: GELAENDE.z0, z1: Math.max(GELAENDE.z1, WILDGARTEN.z1 + WILDHECKE.dick + 1) } as const;
const MITTE = { x: (INNERHALB.x0 + INNERHALB.x1) / 2, z: (INNERHALB.z0 + INNERHALB.z1) / 2 }, HALB = { x: (INNERHALB.x1 - INNERHALB.x0) / 2, z: (INNERHALB.z1 - INNERHALB.z0) / 2 };
/** Der Boden steigt in Ringen um den Zaun an; das sind ihre Abstände von ihm. Innerhalb des ersten ist die Wiese des Gartens. */
const RINGE = [24, 37, 51, 68, 88, 112, 142] as const, ECKEN = 64, BODEN = -0.04;
/** Die Straße kommt aus dem Wald, läuft am Haus vorbei und verschwindet hinter dem nächsten Hügel. */
export const STRASSE = { z: -35, halb: 5.5, gerade: 84, ende: 172, gehweg: { von: -28.2, bis: -25.4 } } as const;
const strassenmitte = (x: number): number => STRASSE.z - Math.max(0, (Math.abs(x - MITTE.x) - STRASSE.gerade) / 60) ** 2 * 34;
/** Vor jedem Gartentor führt ein Weg auf eine Lichtung: Dorthin ist man geflohen. */
export const LICHTUNGEN = [{ x: -41, z: 45, r: 12 }, { x: 31, z: -60, r: 13 }, { x: 110, z: 2, r: 11 }] as const;

/** Hier stehen und fahren die Kameras der Fluchtfilme (flucht/ablauf.ts): Mitte und Umkreis. Was dort zufällig wüchse, rückt an den Rand davon, sonst hätte man einen Halm oder Pilz vor der Linse. */
export const KAMERAPLAETZE: readonly (readonly [x: number, z: number, umkreis: number])[] = [[30.6, -62.6, 1.4], [-18.6, 3, 2.4], [-29.4, 7.8, 2], [75.8, -50.6, 2], [91, 15.4, 3], [95.6, 17.8, 3.4], [100.8, 22.6, 3.8], [94.4, 13.6, 2], [99.6, 17.4, 2], [105, 24.6, 2], [93.2, 5.3, 2.4], [-33.4, 48.8, 2], [-35, 46, 1.7], [-26.8, 40.8, 1.6], [-33.5, 46.6, 2.5], [28.4, -50.5, 1.8], [31, -57.6, 1.6],
  // Hinter der Schranke der Autostrecke: Dort fährt das Spielzeugauto hinaus, und von links schaut die Kamera zu.
  [57.4, -17, 4], [54.2, -20.6, 3]];
/** Wie breit (Halbmesser) und hoch das meiste in der Wiese wird: Halme und Pilze, und Farne, Büsche und Steine. */
const HALM = [0.5, 1.3] as const, STAUDE = [2, 1.9] as const;
function beiseite(x: number, z: number): P2 {
  for (const [mx, mz, r] of KAMERAPLAETZE) { const dx = x - mx, dz = z - mz, l = Math.hypot(dx, dz); if (l < r) [x, z] = l < 1e-6 ? [mx + r, mz] : [mx + (dx / l) * r, mz + (dz / l) * r]; }
  return [x, z];
}

/** Der Bach aus dem Garten, in den vor dem Rolltor der Gully läuft: Er kommt unter dem Zaun heraus und fließt um die Garage herum durch ein flaches Tal in den Wald. Weg, von oben gesehen. */
export const BACH: readonly P2[] = [[83.2, 16], [88, 16.7], [93.6, 19.6], [98.6, 23.8], [102, 28.4], [105.8, 34.4], [112, 40.2], [121, 46.2], [133, 54.4], [146, 60], [162, 60]];
/** So breit ist er bis zum Rand des Wassers. */
export const BACHBREIT = 1.7;
/** Wie weit es bis zu seiner Mitte ist. */
export function zumBach(x: number, z: number): number {
  let nah = Infinity;
  for (let i = 1; i < BACH.length; i++) {
    const [ax, az] = BACH[i - 1]!, [bx, bz] = BACH[i]!, u = klemme(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    nah = Math.min(nah, Math.hypot(x - ax - (bx - ax) * u, z - az - (bz - az) * u));
  }
  return nah;
}

/** Wie weit ein Punkt vom Haus aus gesehen hinter dem Zaun liegt. Die Linien gleicher Weite sind Rechtecke mit sehr runden Ecken. */
const radius = (w: number, d: number): number => ((Math.abs(Math.cos(w) / (HALB.x + d)) ** 4 + Math.abs(Math.sin(w) / (HALB.z + d)) ** 4)) ** -0.25;
function abstand(x: number, z: number): number {
  const w = Math.atan2(z - MITTE.z, x - MITTE.x), r = Math.hypot(x - MITTE.x, z - MITTE.z);
  let a = -30, b = 220;
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (radius(w, m) < r) a = m; else b = m; }
  return a;
}
/** Im Garten am Haus oder so dicht davor, dass etwas, das `breit` ist, über den Zaun hinge. */
const amRasen = (x: number, z: number, breit: number): boolean => x > GELAENDE.x0 - breit && x < GELAENDE.x1 + breit && z > GELAENDE.z0 - breit && z < GELAENDE.z1;
/** Hügel, aber Straße, Bachtal und Lichtungen bleiben eben. */
function anhoehe(x: number, z: number, d: number): number {
  const huegel = 17 * weich(24, 116, d) + 3.4 * weich(30, 70, d) * (Math.sin(x * 0.061 + 1.3) + Math.cos(z * 0.073 - x * 0.021));
  const eben = Math.min(weich(16, 36, Math.abs(z - strassenmitte(x))), weich(14, 34, zumBach(x, z)), ...LICHTUNGEN.map((l) => weich(l.r + 2, l.r + 20, Math.hypot(x - l.x, z - l.z))));
  return Math.max(0, huegel) * eben;
}
const NETZ: readonly (readonly P3[])[] = RINGE.map((d) => Array.from({ length: ECKEN }, (_, j): P3 => {
  const w = (j / ECKEN) * RUND, r = radius(w, d), x = MITTE.x + Math.cos(w) * r, z = MITTE.z + Math.sin(w) * r;
  return [x, BODEN + anhoehe(x, z, d), z];
}));
/** Der Umriss des ersten Rings, von oben gesehen: Genau hier hört die Wiese des Gartens auf. Ginge sie darunter weiter, stritten beide auf Straße, Lichtung und Bachtal um dieselben Bildpunkte. */
export const WIESENRAND: readonly P2[] = NETZ[0]!.map(([x, , z]): P2 => [x, -z]).reverse();
/** So hoch liegt der Boden dort, genau auf den Dreiecken, die gezeichnet werden: Sonst schwebten die Bäume am Hang. */
export function bodenhoehe(x: number, z: number): number {
  const w = ((Math.atan2(z - MITTE.z, x - MITTE.x) / RUND) * ECKEN + ECKEN) % ECKEN, j = Math.floor(w) % ECKEN, k = (j + 1) % ECKEN;
  for (let i = 0; i < NETZ.length - 1; i++) {
    const [p, q, r, s] = [NETZ[i]![j]!, NETZ[i]![k]!, NETZ[i + 1]![k]!, NETZ[i + 1]![j]!];
    for (const [a, b, c] of [[p, q, r], [p, r, s]] as const) {
      const n = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]), u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / n, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / n;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return u * a[1] + v * b[1] + (1 - u - v) * c[1];
    }
  }
  return BODEN;
}

// ---------------------------------------------------------------- Was darauf wächst und liegt

interface Pinsel { k: Bastler; z: Zufall; fein: boolean }
/** Eine Tanne: Stamm und drei Hütchen, jedes etwas verdreht. `linie` 0 für alles, was weit weg steht. */
function tanne({ k, z, fein }: Pinsel, g: number, linie: number): void {
  const n = fein ? 7 : 6, farbe = NADEL[Math.floor(z() * 4)]!;
  k.stueck(() => {
    k.drehkoerper([[0.55 * g, -0.4], [0.4 * g, 3 * g]], 5, { ...RINDE, linie });
    for (const [y, r, h] of [[2, 3.3, 5], [4.9, 2.6, 4.4], [7.5, 1.8, 4]] as const) k.bei(lage((z() - 0.5) * 0.3 * g, y * g, 0, z() * 6), () => k.drehkoerper([[r * 0.62 * g, 0.5 * g], [r * g, 0], [r * 0.4 * g, h * 0.55 * g], [0, h * g]], n, { farbe, muster: 'stift', gross: 3, linie }, 0.4));
  });
}
function laubbaum({ k, z, fein }: Pinsel, g: number, linie: number): void {
  const n = fein ? 8 : 6, f = Math.floor(z() * 4);
  k.bei(lage(0, 0, 0, z() * 6), () => k.stueck(() => {
    k.drehkoerper([[0.75 * g, -0.4], [0.45 * g, 2.2 * g], [0.38 * g, 5 * g]], 6, { ...RINDE, linie });
    for (const [x, y, zz, r, h] of [[0, 7.4, 0, 3, 0], [1.9, 5.7, 0.8, 2.1, 1], [-1.8, 6, -0.6, 2.2, 3]] as const) k.bei(lage(x * g, y * g, zz * g), () => k.kugel(r * g, n, { farbe: LAUB[(f + h) % 4]!, muster: 'stift', gross: 3, linie }));
  }));
}
/** Eine Birke: heller Stamm mit dunklen Strichen, schmale Krone. */
function birke({ k, z, fein }: Pinsel, g: number, linie: number): void {
  k.stueck(() => {
    k.drehkoerper([[0.34 * g, -0.4], [0.26 * g, 4 * g], [0.16 * g, 8 * g]], 6, { farbe: '#efe9da', muster: 'papier', linie });
    if (linie) for (let i = 0; i < 5; i++) { const w = z() * 6; k.bei(lage(0, (0.8 + i * 1.1) * g, 0, w), () => k.zug([[-0.14 * g, 0], [0.12 * g, 0.05]], FARBE.tinte, 2, 0.32 * g)); }
    for (const [y, r] of [[6, 1.9], [8.1, 1.6], [9.8, 1.1]] as const) k.bei(lage((z() - 0.5) * g, y * g, (z() - 0.5) * g), () => k.kugel(r * g, fein ? 7 : 6, { farbe: LAUB[3], muster: 'stift', gross: 3, linie }, r * 0.85 * g));
  });
}
function busch({ k, z, fein }: Pinsel, g: number, bluete: string | null): void {
  k.stueck(() => {
    const f = Math.floor(z() * 3), n = fein ? 7 : 6;
    schatten({ k, z, fein }, 2.1 * g, 1.7 * g);
    for (const [x, zz, r] of [[0, 0, 1.2], [1.05, 0.3, 0.85], [-0.95, 0.25, 0.9]] as const) k.bei(lage(x * g, r * 0.55 * g, zz * g), () => k.kugel(r * g, n, { farbe: LAUB[(f + (x ? 1 : 0)) % 4]!, muster: 'stift', gross: 2, linie: 1.2 }, r * 0.8 * g));
    if (bluete) for (let i = 0; i < (fein ? 7 : 4); i++) { const w = z() * RUND, h = 0.5 + z() * 0.8; k.bei(lage(Math.sin(w) * 1.15 * g, h * g, Math.cos(w) * 1.05 * g, w, -0.5), () => k.blatt(kreis(0.17 * g, 6), { farbe: bluete, linie: 0.9 }, [], 0.1)); }
  });
}
/** Ein Stein, wie ihn das Eis liegen ließ: keiner ist rund. */
function stein({ k, z, fein }: Pinsel, g: number, moos: boolean): void {
  const n = fein ? 7 : 6, beule = Array.from({ length: n }, () => 0.8 + z() * 0.4), ring = (r: number, y: number): P3[] => beule.map((b, j) => { const w = -(j / n) * RUND; return [Math.cos(w) * r * b * g, y * g * (0.85 + 0.3 * beule[(j + 2) % n]!), Math.sin(w) * r * b * g * 0.8]; });
  k.stueck(() => {
    k.haut([ring(1.02, -0.3), ring(1, 0.34), ring(0.66, 0.86), ring(0, 0.96)], { farbe: STEIN[Math.floor(z() * 3)]!, muster: 'stift', linie: 1.3 }, 0.6);
    if (moos) k.haut([ring(0.74, 0.8), ring(0.5, 0.97), ring(0, 1.04)], { farbe: '#8dab62', muster: 'stift', linie: 0 }, 0.3);
  });
}
/** Das Ende eines Stamms: helles Holz mit Jahresringen. */
function schnittflaeche(k: Bastler, r: number, ecken: number): void {
  k.blatt(kreis(r, ecken), { farbe: '#e3c08d', muster: 'papier', linie: 1.2 });
  for (const t of [0.66, 0.34]) k.bogen(0, 0, r * t, '#a87b4e', 1.2, 0, RUND, ecken);
}
function stumpf({ k, z, fein }: Pinsel, r: number, h: number): void {
  const n = fein ? 9 : 7;
  k.stueck(() => {
    k.drehkoerper([[r * 1.3, -0.1], [r * 1.02, h * 0.35], [r, h]], n, { ...RINDE, linie: 1.3 }, 0.5);
    k.bei(amBoden(0, h + 0.005, 0, z() * 6), () => schnittflaeche(k, r, n));
    for (let i = 0; i < 3; i++) { const w = i * 2.1 + z(); k.schlauch([[Math.sin(w) * r * 0.9, 0.3, Math.cos(w) * r * 0.9], [Math.sin(w) * r * 1.8, -0.05, Math.cos(w) * r * 1.8]], (t) => r * (0.3 - t * 0.2), 4, { ...RINDE, linie: 1.1 }); }
  });
}
/** Der Schatten darunter: Die Sonne wirft hier draußen keine, sonst schwebte alles. */
const schatten = ({ k }: Pinsel, b: number, t = b): void => k.bei(amBoden(0, 0.06, 0), () => k.fleck(FLECK.rund, b, t, FARBE.loch, 0.3, 0.3));
/** Ein gefällter Stamm längs x, mit Aststummeln und einem Polster Moos. */
function stamm({ k, z, fein }: Pinsel, lang: number, r: number, moos = true): void {
  const n = fein ? 8 : 6;
  k.stueck(() => {
    k.bei(lage(-lang / 2, r * 0.9, 0, 0, 0, -R), () => k.drehkoerper([[r, 0], [r * 0.95, lang * 0.5], [r * 0.86, lang]], n, { ...RINDE, linie: 1.3 }));
    k.bei(lage(lang / 2, r * 0.9, 0, R), () => schnittflaeche(k, r * 0.86, n));
    k.bei(lage(-lang / 2, r * 0.9, 0, -R), () => schnittflaeche(k, r, n));
    for (const s of [-0.24, 0.2]) k.bei(lage(lang * s, r * 1.5, 0, z() * 3, 0.5), () => k.drehkoerper([[r * 0.24, 0], [r * 0.18, r * 1.1], [0, r * 1.15]], 5, { ...RINDE, linie: 1.1 }));
    if (moos) k.bei(lage(lang * 0.02, r * 1.72, 0), () => k.kugel(lang * 0.2, n, { farbe: '#8dab62', muster: 'stift', linie: 0 }, r * 0.24));
  });
}
function pilz({ k, fein }: Pinsel, g: number, farbe: string): void {
  const n = fein ? 8 : 6;
  k.stueck(() => {
    k.drehkoerper([[0.16 * g, -0.05], [0.12 * g, 0.5 * g], [0.14 * g, 0.62 * g]], 5, { farbe: FARBE.creme, linie: 1 });
    k.bei(lage(0, 0.55 * g, 0), () => k.drehkoerper([[0.12 * g, 0.02], [0.5 * g, 0], [0.4 * g, 0.26 * g], [0, 0.4 * g]], n, { farbe, muster: 'stift', linie: 1.1 }, 0.2));
    for (let i = 0; i < 4; i++) k.bei(lage(0, 0.55 * g, 0, i * 1.6 + 0.4), () => k.bei(lage(0, 0.22 * g, 0.4 * g, 0, -0.75), () => k.blatt(kreis(0.075 * g, 6), { farbe: FARBE.weiss }, [], 0.02)));
  });
}
/** Ein Büschel Halme; `bluete`: Einer davon trägt eine. */
function halme({ k, z }: Pinsel, g: number, bluete: string | null): void {
  k.stueck(() => { for (let j = 0; j < 3; j++) {
    const h = (0.9 + z() * 0.8) * g, dreh = (j - 1) * 1.1 + z() * 0.6;
    k.bei(lage((j - 1) * 0.2 * g, -0.02, (z() - 0.5) * 0.3 * g, dreh, 0.1 + z() * 0.2, (j - 1) * -0.2), () => {
      const form: P2[] = [[-0.09 * g, 0], [0.09 * g, 0], [0.07 * g, h * 0.6], [0, h], [-0.07 * g, h * 0.6]], a: Anstrich = { farbe: LAUB[Math.floor(z() * 3)]!, muster: 'stift' };
      k.blatt(form, a); k.blatt(form, a, [], -0.004, true);
      if (bluete && j === 1) for (const s of [0, Math.PI]) k.bei(lage(0, h, 0, s), () => { k.blatt(kreis(0.22 * g, 7), { farbe: bluete, linie: 1 }, [], 0.02); k.blatt(kreis(0.08 * g, 6), { farbe: FARBE.senf }, [], 0.03); });
    });
  } });
}
/** Farn: fünf gebogene Wedel im Kreis. */
function farn({ k, z }: Pinsel, g: number): void {
  k.stueck(() => { for (let i = 0; i < 5; i++) k.bei(lage(0, 0, 0, i * 1.257 + z() * 0.5), () => {
    const wedel: P2[] = [[-0.06, 0], [0.06, 0], [0.34, 0.5], [0.2, 0.62], [0.3, 0.92], [0.12, 1.02], [0, 1.4], [-0.12, 1.02], [-0.3, 0.92], [-0.2, 0.62], [-0.34, 0.5]];
    k.bei(lage(0, 0, 0.1 * g, 0, 0.9 + z() * 0.2), () => k.blatt(wedel.map(([x, y]): P2 => [x * g, y * g]), { farbe: NADEL[(i + 1) % 4]!, muster: 'stift', linie: 1 }));
  }); });
}

// ---------------------------------------------------------------- Straße

const ASPHALT = '#8f8c96', BORD: Anstrich = { farbe: '#d6cfc0', muster: 'stift', linie: 1.1 }, MAST: Anstrich = { farbe: '#4b7d6d', muster: 'stift', linie: 1.4 };
const strecke = (von: number, bis: number, schritt: number): number[] => { const n = Math.max(1, Math.round((bis - von) / schritt)); return Array.from({ length: n + 1 }, (_, i) => von + ((bis - von) * i) / n); };
/** Gezählt von der Mitte des Hauses und nicht des Grundstücks: An einem davon endet die Leine aus dem Oberlicht (flucht/ablauf.ts). */
const HAUSMITTE = (INNEN.x0 + INNEN.x1) / 2, MASTEN = strecke(HAUSMITTE - 104, HAUSMITTE + 104, 34), MASTREIHE = STRASSE.z - STRASSE.halb - 5;
/** So hoch hängt der Draht bei `x`: Zwischen zwei Masten hängt er durch. */
const draht = (x: number): number => { const l = MASTEN[1]! - MASTEN[0]!, t = (((x - MASTEN[0]!) % l) + l) % l / l; return 14.85 - 7.6 * t * (1 - t); };
/** Ein Band entlang der Straße, `a` und `b` ab ihrer Mitte nach Süden gemessen. */
const band = (xs: readonly number[], a: number, b: number): P2[] => [...xs.map((x): P2 => [x, -(strassenmitte(x) + b)]), ...[...xs].reverse().map((x): P2 => [x, -(strassenmitte(x) + a)])];

/** Eine Laterne der Alien: Ihr Schirm ist eine fliegende Untertasse, und sie brennt auch am Tag. `arm` zeigt nach +z. */
function laterne({ k, fein }: Pinsel): void {
  const n = fein ? 12 : 8;
  k.stueck(() => {
    k.drehkoerper([[0.62, 0], [0.6, 0.5], [0.34, 0.8], [0.24, 1.5], [0.17, 11]], 7, MAST);
    k.schlauch([[0, 10.8, 0], [0, 12.4, 0.35], [0, 13.2, 1.6], [0, 13, 2.9]], 0.16, 6, MAST);
    k.bei(lage(0, 12.1, 3), () => {
      k.drehkoerper([[0.75, 0], [1.75, 0.16], [1.7, 0.32], [0.8, 0.62], [0.34, 0.95], [0, 1]], n, { farbe: FARBE.senf, muster: 'stift', linie: 1.4 }, 0.5);
      k.bei(lage(0, 0.02, 0), () => k.kugel(0.7, n, { farbe: FARBE.lampe, licht: [0.75, 1], linie: 1 }, 0.55));
      for (const w of [0, R]) k.bei(lage(0, -0.3, 0, w), () => k.fleck(FLECK.schein, 2.4, 2, '#ffe2a0', 0.32, 0.6));
    });
  });
  k.bei(amBoden(0, 0.03, 3.2), () => k.fleck(FLECK.rund, 3, 2.4, '#ffe7ae', 0.22, 0.5));
}
/** Holzmast mit zwei Querhölzern. Die Drähte dazwischen spannt `strasse`. */
function strommast({ k }: Pinsel): void {
  k.stueck(() => {
    k.drehkoerper([[0.4, -0.2], [0.3, 15]], 6, { ...RINDE, linie: 1.3 });
    for (const y of [13.2, 14.2]) k.bei(lage(0, y, 0), () => { k.quader(0.3, 0.26, 3.4, { ...HOLZ, linie: 1.1 }); for (const s of [-1.4, 1.4]) k.bei(lage(0, 0.26, s), () => k.drehkoerper([[0.14, 0], [0.16, 0.2], [0.08, 0.36], [0, 0.38]], 6, { farbe: FARBE.blaugrau, linie: 0.9 })); });
  });
}
const raute = (r: number): P2[] => [[0, -r], [r, 0], [0, r], [-r, 0]];
/** Verkehrsschild, wie es hier nötig ist: Achtung, kleine Menschen auf der Fahrbahn. Vorn ist +z. */
function warnschild(k: Bastler): void {
  k.stueck(() => {
    k.drehkoerper([[0.13, 0], [0.13, 6.4]], 6, { farbe: '#b9bcc4', linie: 1.2 });
    k.bei(lage(0, 5.6, 0.2), () => { k.platte(raute(1.5), 0.08, { farbe: FARBE.senf, muster: 'stift', linie: 1.6 }, { farbe: '#b9bcc4' }, { farbe: '#b9bcc4' }); k.blatt(raute(1.3), { farbe: '#f0c45c', linie: 1.2 }, [], 0.012); });
  });
  k.bei(lage(0, 5.6, 0.225), () => {
    const zug = (p: readonly P2[]): void => k.zug(p, FARBE.tinte, 6);
    k.bogen(0.16, 0.62, 0.17, FARBE.tinte, 6, 0, 7, 8);
    zug([[0.08, 0.36], [-0.04, -0.12], [0.3, -0.36], [0.26, -0.7]]); zug([[-0.04, -0.12], [-0.22, -0.44], [-0.54, -0.5]]); zug([[-0.4, 0.02], [-0.3, 0.26], [0.06, 0.28], [0.36, 0.1], [0.56, 0.2]]);
  });
}
function haltestelle(p: Pinsel): void {
  const { k, fein } = p;
  k.stueck(() => {
    // Häuschen mit Bank, Dach und Rückwand.
    for (const x of [-3.2, 3.2]) k.bei(lage(x, 0, -1.2), () => k.quader(0.24, 5.4, 0.24, MAST));
    for (const x of [-3.2, 3.2]) k.bei(lage(x, 0, 1), () => k.quader(0.2, 5.1, 0.2, MAST));
    k.bei(lage(0, 5.3, 0, 0, 0.12), () => k.quader(7.6, 0.24, 3.4, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.5 }));
    k.bei(lage(0, 0.9, -1.24), () => k.platte(kasten(6.2, 0.4).map(([x, y]): P2 => [x, y + 1.9]), 0.06, { farbe: '#cfe3e0', muster: 'papier', linie: 1.2 }, { farbe: '#cfe3e0', linie: 1.2 }, { farbe: '#cfe3e0' }));
    k.bei(lage(-0.5, 1.5, -0.6), () => k.quader(4.6, 0.22, 1, { ...HOLZ, linie: 1.3 }));
    for (const x of [-2.3, 1.3]) k.bei(lage(x, 0, -0.6), () => k.quader(0.22, 1.5, 0.8, MAST));
    k.bei(lage(4.6, 0, 1), () => {
      k.drehkoerper([[0.12, 0], [0.12, 6]], 6, { farbe: '#b9bcc4', linie: 1.2 });
      k.bei(lage(0, 6.2, 0.14), () => { k.platte(kreis(0.95, fein ? 16 : 10), 0.1, { farbe: FARBE.laub, linie: 1.6 }, { farbe: FARBE.laub, linie: 1.4 }, { farbe: FARBE.laub }); k.blatt([[-0.62, -0.1], [0.62, -0.1], [0.34, 0.12], [0.26, 0.4], [-0.26, 0.4], [-0.34, 0.12]], { farbe: FARBE.creme, linie: 1.2 }, [], 0.02); });
    });
  });
}
function hydrant({ k }: Pinsel): void {
  const rot: Anstrich = { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.3 };
  k.stueck(() => { k.drehkoerper([[0.6, 0], [0.6, 0.16], [0.42, 0.2], [0.42, 1.4], [0.52, 1.46], [0.5, 1.62], [0.26, 1.95], [0, 2]], 9, rot, 0.6); for (const s of [-1, 1]) k.bei(lage(0, 1, 0, 0, 0, s * R), () => k.drehkoerper([[0.2, 0.3], [0.2, 0.62], [0, 0.62]], 6, { ...rot, farbe: FARBE.senf })); });
}
function briefkasten({ k }: Pinsel): void {
  k.stueck(() => {
    k.quader(0.3, 2.2, 0.3, HOLZ);
    k.bei(lage(0, 2.2, 0), () => { k.quader(1.1, 0.8, 1.7, { farbe: '#d98f8a', muster: 'stift', linie: 1.4 }); k.bei(lage(0, 0.8, -0.85, 0, R), () => k.drehkoerper([[0.55, 0], [0.55, 1.7]], 10, { farbe: '#d98f8a', muster: 'stift', linie: 1.4 })); k.bei(lage(0, 0.55, 0.87), () => k.blatt(kasten(0.6, 0.12), { farbe: FARBE.tinte })); k.bei(lage(0.6, 0.7, -0.2, R), () => { k.blatt([[-0.06, 0], [0.06, 0], [0.06, 0.8], [0.5, 0.8], [0.5, 1.1], [-0.06, 1.1]], { farbe: FARBE.senf, linie: 1.2 }); }); });
  });
}

function strasse(p: Pinsel, feld: (x: number, z: number) => Bone, boden: Bone): void {
  const { k, fein } = p, m = MITTE.x, xs = strecke(m - STRASSE.ende, m + STRASSE.ende, 9), nah = strecke(m - 92, m + 92, 9), { halb: b } = STRASSE, tor = tormitte(GARTENTORE.find((t) => t.achse === 'z')!);
  k.an(boden, () => k.bei(amBoden(0, 0, 0), () => {
    k.blatt(band(xs, -b - 2.2, b + 1.2), { farbe: '#b3bf86', muster: 'stift', gross: 4 }, [], -0.01);
    k.blatt(band(xs, -b, b), { farbe: ASPHALT, muster: 'stift', gross: 4, linie: 1.4 }, [], 0.03);
    for (const s of [-1, 1]) k.blatt(band(xs, s * (b - 0.55) - 0.12, s * (b - 0.55) + 0.12), { farbe: FARBE.creme, muster: 'papier' }, [], 0.06);
    // Gehweg auf der Seite des Hauses, mit Fugen.
    const g = STRASSE.gehweg;
    k.blatt([[nah[0]!, -g.bis], [nah.at(-1)!, -g.bis], [nah.at(-1)!, -g.von], [nah[0]!, -g.von]], { farbe: '#ddd3bd', muster: 'papier', gross: 3, linie: 1.2 }, [], 0.05);
    for (let x = nah[0]! + 3; x < nah.at(-1)!; x += 3.4) k.zug([[x, -g.von - 0.1], [x, -g.bis + 0.1]], '#a99f8c', 1.1, 0.07);
    // Zebrastreifen vor dem Gartentor.
    for (let i = 0; i < 6; i++) k.bei(lage(tor.x, -STRASSE.z + 4 - i * 1.6, 0), () => k.blatt(kasten(4.6, 0.85), { farbe: FARBE.creme, muster: 'papier' }, [], 0.065));
  }));
  for (const x of strecke(m - 126, m + 126, 7)) if (Math.abs(x - tor.x) > 5) { const z = strassenmitte(x); k.an(feld(x, z), () => k.bei(amBoden(x, 0.065, z, -Math.atan2(strassenmitte(x + 1) - z, 1)), () => k.blatt(kasten(3.2, 0.26), { farbe: FARBE.creme, muster: 'papier' }))); }
  // Bordstein nur dort, wo man ihn sieht.
  for (let i = 0; i < nah.length - 1; i++) { const x = (nah[i]! + nah[i + 1]!) / 2, l = nah[i + 1]! - nah[i]!; for (const s of [-1, 1]) k.an(feld(x, STRASSE.z), () => k.bei(lage(x, 0, STRASSE.z + s * (b + 0.2)), () => k.quader(l, 0.24, 0.4, BORD))); }

  const laternen = [-76, -46, -16, 11, 41, 71, 101, 131];
  laternen.forEach((x, i) => {
    const s = i % 2 ? -1 : 1, z = STRASSE.z + s * (b + 0.9);
    k.an(feld(x, z), () => k.bei(lage(x, 0, z, s > 0 ? Math.PI : 0), () => laterne(p)));
  });
  // Strommasten auf der anderen Seite; die Drähte hängen durch.
  for (const x of MASTEN) k.an(feld(x, MASTREIHE), () => k.bei(lage(x, 0, MASTREIHE), () => strommast(p)));
  for (let i = 0; i < MASTEN.length - 1; i++) for (const s of [-1.4, 1.4]) {
    const a = MASTEN[i]!, l = MASTEN[i + 1]! - a, n = fein ? 8 : 5, y = (j: number): number => (j === n ? draht(a) : draht(a + (l * j) / n + 1e-6));
    k.an(feld(a + l / 2, STRASSE.z), () => k.bei(lage(0, 0, MASTREIHE + s), () => { for (let j = 0; j < n; j++) k.linie([a + (l * j) / n, y(j), 0], [a + (l * (j + 1)) / n, y(j + 1), 0], 1.5); }));
  }
  const am = (x: number, z: number, dreh: number, bau: () => void): void => k.an(feld(x, z), () => k.bei(lage(x, 0.05, z, dreh), bau));
  am(tor.x - 7, -28.6, -0.25, () => warnschild(k));
  am(tor.x + 9, -42.6, 0.2, () => warnschild(k));
  am(58, -24.2, Math.PI, () => haltestelle(p));
  am(47, -24.4, 0, () => hydrant(p));
  am(tor.x + 4.6, -24.4, Math.PI, () => briefkasten(p));
}
/** Ein Weg über die Wiese: ein Band aus Sand mit unruhigem Rand, das auf der Lichtung im Gras ausläuft. */
function weg({ k, z }: Pinsel, punkte: readonly P2[], breit: number, laeuftAus = true): void {
  const links: P2[] = [], rechts: P2[] = [];
  punkte.forEach(([x, zz], i) => {
    const a = punkte[Math.max(0, i - 1)]!, b = punkte[Math.min(punkte.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
const h = (): number => (breit / 2) * (0.85 + z() * 0.3) * (i === punkte.length - 1 && laeuftAus ? 0.3 : 1), u = h(), v = h();
    links.push([x + nx * u, -(zz + nz * u)]); rechts.push([x - nx * v, -(zz - nz * v)]);
  });
  const um = [...rechts, ...links.reverse()], flaeche = um.reduce((s, [x, y], i) => { const [u, v] = um[(i + 1) % um.length]!; return s + x * v - u * y; }, 0);
  k.bei(amBoden(0, 0, 0), () => k.blatt(flaeche > 0 ? um : um.reverse(), { farbe: '#dcc79a', muster: 'stift', gross: 2, linie: 1 }, [], 0.012));
}

/** Der Bach: helles Ufer, Wasser mit Strichen in Laufrichtung, Steine und Schilf am Rand. Das Tal ist eben, also liegt alles flach. */
function bach(p: Pinsel, boden: Bone, auf: (x: number, z: number, bau: () => void) => void, passt: (x: number, z: number, mass: readonly [number, number]) => boolean): void {
  const { k, z, fein } = p, mitte: { x: number; z: number; nx: number; nz: number }[] = [], n = fein ? 5 : 3;
  for (let i = 0; i < BACH.length - 1; i++) for (let j = 0; j < n + (i === BACH.length - 2 ? 1 : 0); j++) {
    const a = BACH[Math.max(0, i - 1)]!, b = BACH[i]!, c = BACH[i + 1]!, d = BACH[Math.min(BACH.length - 1, i + 2)]!, u = j / n;
    const wo = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3), hin = (q: 0 | 1): number => c[q] - a[q] + (d[q] - b[q] - c[q] + a[q]) * u, l = Math.hypot(hin(0), hin(1));
    mitte.push({ x: wo(0), z: wo(1), nx: -hin(1) / l, nz: hin(0) / l });
  }
  const strich = (halb: () => number): P2[] => { const l: P2[] = [], r: P2[] = []; for (const m of mitte) { const u = halb(), v = halb(); r.push([m.x + m.nx * u, -(m.z + m.nz * u)]); l.push([m.x - m.nx * v, -(m.z - m.nz * v)]); } return [...r, ...l.reverse()]; };
  k.an(boden, () => k.bei(amBoden(0, 0, 0), () => {
    // Unter dem Wasser vom Gartenbach (garten.ts, 0,014), der hier mündet: Auf gleicher Höhe flackerten beide, und darüber läge Sand auf dem Wasser.
    k.blatt(strich(() => BACHBREIT + 0.55 + z() * 0.35), { farbe: '#d9c998', muster: 'stift', gross: 2, linie: 1 }, [], 0.009);
    k.blatt(strich(() => BACHBREIT - 0.1 + z() * 0.2), { farbe: '#86bfd0', muster: 'stift', gross: 3, linie: 1.4, licht: [0.12, 0.12] }, [], 0.03);
    mitte.forEach((m, i) => { const q = mitte[i + 1]; if (q) for (const s of fein ? [-0.9, 0.1, 0.85] : [-0.5, 0.6]) { const v = s + (z() - 0.5) * 0.4, a = z() * 0.4, e = 0.55 + z() * 0.4, o = (u: number): P2 => [m.x + (q.x - m.x) * u + m.nx * v, -(m.z + (q.z - m.z) * u + m.nz * v)]; k.zug([o(a), o((a + e) / 2), o(e)], i % 3 ? '#e9f5f4' : '#5f9fb4', 2.2, 0.045); } });
  }));
  mitte.forEach((m, i) => { for (const s of [-1, 1]) {
    const v = s * (BACHBREIT + 0.5 + z() * 0.7), x = m.x + m.nx * v, zz = m.z + m.nz * v;
    // Am Ufer schaut die Kamera vom Film mit dem Papierboot entlang: Zwischen ihr und dem Wasser bleibt es frei.
    if (i < 2 || (i + s) % 2 || !passt(x, zz, i % 3 ? HALM : STAUDE)) continue;
    if (i % 3 === 0) auf(x, zz, () => stein(p, 0.45 + z() * 0.5, z() > 0.5)); else auf(x, zz, () => halme(p, 1.5 + z() * 0.6, i % 4 === 1 ? BLUETEN[0] : null));
  } });
}

// ---------------------------------------------------------------- Fern

/** Ein Berg: ein schiefer Kegel mit Graten, oben Schnee mit gezacktem Rand. */
function berg({ k, z }: Pinsel, x: number, zz: number, r: number, h: number, farbe: string, linienfarbe: string): void {
  const n = 9, grat = Array.from({ length: n }, (_, j) => (j % 2 ? 0.82 : 1.1) + (z() - 0.5) * 0.24), dreh = z() * 6, spitze: P3 = [(z() - 0.5) * r * 0.2, h, (z() - 0.5) * r * 0.2];
  const ring = (t: number, mehr = 1, zacke = 0): P3[] => grat.map((g, j) => { const w = dreh - (j / n) * RUND, u = klemme(t + (j % 2 ? -zacke : zacke)), q = (1 - u) ** 1.15 * r * (1 + (g - 1) * (1 - u * 0.5)) * mehr; return [spitze[0] * u + Math.cos(w) * q, h * u, spitze[2] * u + Math.sin(w) * q]; });
  k.bei(lage(x, -3, zz), () => {
    k.haut([ring(0), ring(0.34), ring(0.66), grat.map((): P3 => spitze)], { farbe, muster: 'stift', gross: 9, linie: 1.5, linienfarbe }, 0.9);
    k.haut([ring(0.58, 1.12, 0.1), ring(0.76, 1.2), grat.map((): P3 => [spitze[0], h * 1.03, spitze[2]])], { farbe: '#f8f8f4', muster: 'papier', gross: 6, linie: 1.2, linienfarbe, licht: [0.34, 0.34] }, 0.9);
  });
}
function wolke({ k, z, fein }: Pinsel, b: number): void {
  // Der Umriss: unten flach, oben vier Bögen, von denen immer der höchste zählt.
  const n = fein ? 26 : 14, buckel = [[-0.33, 0.15], [-0.1, 0.26], [0.17, 0.21], [0.36, 0.13]].map(([x, h]) => [x! + (z() - 0.5) * 0.06, h! * (0.85 + z() * 0.3)] as const), um: P2[] = [[-0.5, 0], [0.5, 0]];
  for (let i = 0; i <= n; i++) { const x = 0.49 - (0.98 * i) / n; um.push([x, Math.max(0.03, ...buckel.map(([m, h]) => 0.03 + Math.sqrt(Math.max(0, 0.16 ** 2 - (x - m) ** 2)) * (h / 0.16)))]); }
  k.blatt(um.map(([x, y]): P2 => [x * b, y * b]), { farbe: '#fffdf6', muster: 'papier', gross: 8, linie: 1.5, linienfarbe: '#9fb4ba', licht: [0.62, 0.62] });
}

// ---------------------------------------------------------------- Vögel und Auto

/** Alles in seinen eigenen Maßen: Der Schnabel zeigt nach +z, die Flügel sitzen an der Achse z. */
function vogelrumpf({ k }: Pinsel, farbe: string, bauch: string, sitzt: boolean): void {
  const a: Anstrich = { farbe, muster: 'stift', linie: 1.2 };
  k.bei(lage(0, 0, 0, 0, sitzt ? -0.5 : 0), () => {
    k.schlauch([[0, 0, -0.62], [0, 0.02, -0.25], [0, 0.03, 0.15], [0, 0.02, 0.5]], (t) => 0.1 + 0.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI), 6, a);
    for (const u of [false, true]) k.bei(lage(0, 0, -0.55, Math.PI, -R), () => k.blatt([[-0.1, 0], [0.1, 0], [0.3, 0.62], [0, 0.44], [-0.3, 0.62]], { ...a, linie: u ? 0 : 1.1 }, [], u ? -0.01 : 0, u));
    k.bei(lage(0, -0.1, 0.1), () => k.kugel(0.2, 6, { farbe: bauch, linie: 0 }, 0.17));
  });
  k.bei(lage(0, sitzt ? 0.4 : 0.1, sitzt ? 0.36 : 0.62), () => {
    k.kugel(0.21, 7, a);
    k.bei(lage(0, -0.02, 0.17, 0, R), () => k.drehkoerper([[0.075, 0], [0, 0.26]], 4, { farbe: FARBE.senf, linie: 1 }));
    for (const s of [-1, 1]) k.bei(lage(s * 0.13, 0.06, 0.14, s * 0.7), () => { k.blatt(kreis(0.06, 7), { farbe: FARBE.weiss }, [], 0.02); k.blatt(kreis(0.032, 6), { farbe: FARBE.tinte }, [], 0.026); });
  });
}
/** Ein Flügel, von der Schulter nach +x. */
function vogelfluegel({ k }: Pinsel, s: number, farbe: string, spitze: string): void {
  const f: P2[] = [[0, -0.22], [0.75, -0.3], [1.5, -0.1], [0.85, 0.22], [0, 0.26]], g: P2[] = [[0.95, -0.25], [1.5, -0.1], [0.98, 0.16]], um = (p: readonly P2[]): P2[] => (s > 0 ? [...p] : p.map(([x, y]): P2 => [-x, y]).reverse());
  k.bei(amBoden(0, 0, 0), () => { for (const u of [false, true]) { k.blatt(um(f), { farbe, muster: 'stift', linie: u ? 0 : 1.2 }, [], u ? -0.012 : 0.012, u); k.blatt(um(g), { farbe: spitze }, [], u ? -0.018 : 0.018, u); } });
}
/** Das Auto der Nachbarn: rund, mit Glaskuppel und einem, der darin gerade noch Platz hat. Es fährt nach +x. */
function auto({ k, fein }: Pinsel): void {
  const n = fein ? 14 : 9, lack: Anstrich = { farbe: '#d98f8a', muster: 'stift', linie: 1.5 };
  k.stueck(() => {
    k.bei(lage(0, 0.75, 0), () => k.polster([[-3.6, -1.3], [-2.6, -1.7], [2.8, -1.7], [3.7, -1.2], [3.7, 1.2], [2.8, 1.7], [-2.6, 1.7], [-3.6, 1.3]], [[0.94, 0], [1, 0.5], [0.98, 1.1], [0.84, 1.5], [0, 1.6]], lack));
    k.bei(lage(-0.4, 2.2, 0), () => { k.kugel(1.45, n, { farbe: '#cfe3e0', muster: 'papier', linie: 1.5 }, 1.3); });
    k.bei(lage(1.02, 2.7, 0, R), () => { k.kugel(0.6, 8, { farbe: '#8a3f6b', linie: 1.2 }, 0.55); for (const s of [-1, 1]) { k.bei(lage(s * 0.24, 0.12, 0.52), () => { k.blatt(kreis(0.18, 9), { farbe: FARBE.weiss, linie: 1.1 }, [], 0.04); k.blatt(kreis(0.08, 7), { farbe: FARBE.tinte }, [], 0.05); }); k.schlauch([[s * 0.25, 0.4, 0], [s * 0.45, 1, 0]], 0.05, 4, { farbe: '#8a3f6b', linie: 1 }); k.bei(lage(s * 0.47, 1.08, 0), () => k.kugel(0.13, 6, { farbe: FARBE.terrakotta, linie: 1 })); } });
    for (const x of [-2.2, 2.2]) for (const s of [-1, 1]) k.bei(lage(x, 0.85, s * 1.55, 0, s * R), () => { k.drehkoerper([[0.85, -0.1], [0.85, 0.42], [0.5, 0.46], [0, 0.46]], n, { farbe: '#4a4550', muster: 'stift', linie: 1.4 }, 0.5); k.bei(lage(0, 0.47, 0, 0, -R), () => k.blatt(kreis(0.36, 8), { farbe: FARBE.creme, linie: 1.1 }, [], 0.01)); });
    for (const s of [-1, 1]) k.bei(lage(3.62, 1.6, s * 0.95, R), () => { k.blatt(kreis(0.34, 10), { farbe: '#fff2c4', licht: [0.6, 1], linie: 1.3 }, [], 0.05); k.fleck(FLECK.schein, 0.9, 0.9, '#ffe9a8', 0.3, 0.6); });
  });
  k.bei(amBoden(0, 0.02, 0), () => k.fleck(FLECK.kasten, 4, 2.1, FARBE.loch, 0.34, 0.34));
}

// ---------------------------------------------------------------- Alles zusammen

/** Ein Feld des Walds: so breit, dass es wenige sind, und so schmal, dass die meisten nicht im Bild stehen. */
const FELD = 34;
/** Ein Schwarm zieht über dem Wald im Kreis, fünf Gänse ziehen im Keil einmal ums ganze Haus. */
const SCHWARM = { x: 34, z: -58, rx: 46, rz: 24, y: 25, zahl: 7, tempo: 0.17 } as const, KEIL = { rx: 92, rz: 80, y: 33, tempo: 0.075 } as const;
/** Alle so viele Sekunden kommt das Auto, und so schnell fährt es (m/s). */
const AUTO = { alle: 26, tempo: 17 } as const;
/** Sekunden, bis die Ferne aufgeklappt ist; springt die Kamera weiter als `schnitt` Meter, steht sie gleich da. */
const KLAPPT = 0.7, SCHNITT = 7;

interface Vogel { rumpf: Bone; fluegel: readonly [Bone, Bone]; i: number }
export class Umgebung {
  private readonly felder = new Map<string, { bone: Bone; saeule: Saeule }>();
  private readonly fern: Bone;
  private readonly wolken: Bone;
  private readonly wagen: Bone;
  private readonly schwarm: Vogel[] = [];
  private readonly keil: Vogel[] = [];
  private readonly sitzer: { bone: Bone; ort: P3; dreh: number }[] = [];
  private readonly auge = new Vector3(NaN);
  private uhr = 0;
  private weite = 0;
  private ziel = 0;
  private springt = true;
  private zeigte = false;

  constructor(private readonly k: Bastler, private readonly fein: boolean, private readonly sanft: boolean, /** Was in den Fluchtfilmen im Weg stünde, bleibt weg (flucht/schneise.ts). */ private readonly schneise: Schneise) {
    const p: Pinsel = { k, z: wuerfel(907), fein }, { z } = p, boden = k.gelenk('umland');
    this.fern = k.gelenk('berge');
    this.wolken = k.gelenk('wolken');
    this.wagen = k.gelenk('auto');
    const feld = (x: number, zz: number): Bone => this.feld(x, zz);
    /** Baut etwas dort auf den Boden, wo er gerade liegt. */
    const auf = (wx: number, wz: number, bau: () => void, dreh = z() * RUND): void => { const [x, zz] = beiseite(wx, wz); k.an(feld(x, zz), () => k.bei(lage(x, bodenhoehe(x, zz), zz, dreh), bau)); };
    k.an(boden, () => { for (let i = 0; i < NETZ.length - 1; i++) k.haut([NETZ[i]!, NETZ[i + 1]!], { farbe: HANG[i]!, muster: 'stift', gross: 6, linie: 0 }, 0.86); });
    strasse(p, feld, boden);
    bach(p, boden, auf, (x, zz, mass) => this.passt(x, zz, mass));

    // Wege von den Toren auf die Lichtungen.
    const [west, nord, ost] = GARTENTORE.map(tormitte) as [{ x: number; z: number }, { x: number; z: number }, { x: number; z: number }];
    k.an(boden, () => {
      weg(p, [[west.x - 0.4, west.z], [west.x - 7, west.z + 0.6], [west.x - 14, west.z - 0.4], [LICHTUNGEN[0].x + 7, LICHTUNGEN[0].z]], 3.4);
      weg(p, [[nord.x, nord.z - 0.4], [nord.x + 0.4, nord.z - 6], [nord.x, STRASSE.gehweg.bis]], 3.4, false);
      weg(p, [[nord.x, STRASSE.z - STRASSE.halb - 0.6], [nord.x + 1, STRASSE.z - 11], [LICHTUNGEN[1].x - 2, LICHTUNGEN[1].z + 8]], 3.2);
      weg(p, [[ost.x + 0.4, ost.z], [ost.x + 8, ost.z - 0.8], [ost.x + 16, ost.z - 0.4], [LICHTUNGEN[2].x - 6, LICHTUNGEN[2].z]], 3.4);
    });
    this.lichtungen(p, auf);
    this.wald(p, auf);
    this.wiese(p, auf);

    // Berge in zwei Reihen: vorn die dunkleren, hinten die hohen, blasser.
    k.an(this.fern, () => {
      const reihe = (zahl: number, d: number, hoch: number, breit: number, farben: readonly string[], linie: string, versatz: number): void => { for (let i = 0; i < zahl; i++) { const w = ((i + versatz + (z() - 0.5) * 0.4) / zahl) * RUND, r = radius(w, d + z() * 10); berg(p, MITTE.x + Math.cos(w) * r, MITTE.z + Math.sin(w) * r, breit * (0.85 + z() * 0.4), hoch * (0.75 + z() * 0.5), farben[i % farben.length]!, linie); } };
      reihe(13, 158, 62, 44, ['#b3c5cb', '#bccbd0', '#aabfc8'], '#8ea6b0', 0.5);
      reihe(15, 132, 36, 32, ['#8fa8a6', '#9ab0ab', '#869f9f'], '#647f83', 0);
    });
    k.an(this.wolken, () => { for (let i = 0; i < 9; i++) { const w = ((i + z() * 0.6) / 9) * RUND, r = 176, y = 52 + z() * 40; k.bei(lage(Math.sin(w) * r, y, Math.cos(w) * r, w + Math.PI), () => wolke(p, 34 + z() * 26)); }
      // Drei stehen höher: Die sieht man auch aus der Garage, wenn ihr Dach offen ist.
      for (let i = 0; i < 3; i++) { const w = ((i + z() * 0.5) / 3) * RUND; k.bei(lage(Math.sin(w) * 92, 66 + z() * 8, Math.cos(w) * 92, w + Math.PI, 0.6), () => wolke(p, 17 + z() * 8)); } });
    k.an(this.wagen, () => auto(p));

    for (let i = 0; i < (fein ? SCHWARM.zahl : 5); i++) this.schwarm.push(this.vogel(p, i, '#4a4550', FARBE.creme, '#7a3358'));
    for (let i = 0; i < 5; i++) this.keil.push(this.vogel(p, i, '#f3eee0', FARBE.weiss, '#8a8f98'));
    // Drei auf dem Draht, zwei auf Zaunpfosten: Sie schauen sich um.
    for (const [i, ort] of ([...[20.6, 21.9, 23.3].map((x) => [x, draht(x), MASTREIHE + 1.4]), [GELAENDE.x0 - 0.05, 2.62, 30.2], [44.5, 2.62, GELAENDE.z0 - 0.05]] as P3[]).entries()) {
      const bone = k.gelenk(`sitzt-${i}`);
      k.an(bone, () => { vogelrumpf(p, ['#5f97a8', '#c2604f', '#dba63c'][i % 3]!, FARBE.creme, true); k.bei(lage(0, 0.02, -0.05, 0, -0.5), () => { for (const s of [-1, 1]) k.bei(lage(s * 0.25, 0.02, 0, s * R, 0, 0), () => k.blatt([[-0.2, 0.12], [-0.34, -0.1], [0.24, -0.06], [0.2, 0.14]], { farbe: '#4a4550', linie: 1 }, [], 0.03)); }); });
      this.sitzer.push({ bone, ort, dreh: i * 1.3 });
    }
    this.stelle();
  }

  private feld(x: number, z: number): Bone {
    const i = Math.floor(x / FELD), j = Math.floor(z / FELD), name = `feld-${i}_${j}`;
    let f = this.felder.get(name);
    if (!f) this.felder.set(name, (f = { bone: this.k.gelenk(name), saeule: { x: (i + 0.5) * FELD, z: (j + 0.5) * FELD, weit: FELD * 0.71 + 6, oben: 40 } }));
    return f.bone;
  }
  private vogel(p: Pinsel, i: number, farbe: string, bauch: string, spitze: string): Vogel {
    const name = `vogel-${farbe}-${i}`, rumpf = p.k.gelenk(name), fluegel = ([1, -1] as const).map((s) => { const b = p.k.gelenk(`${name}${s}`); p.k.an(b, () => vogelfluegel(p, s, farbe, spitze)); return b; }) as [Bone, Bone];
    p.k.an(rumpf, () => vogelrumpf(p, farbe, bauch, false));
    return { rumpf, fluegel, i };
  }

  private lichtungen(p: Pinsel, auf: (x: number, z: number, bau: () => void, dreh?: number) => void): void {
    const { k, z, fein } = p, [west, nord, ost] = LICHTUNGEN;
    // Im Westen eine Feuerstelle mit Stämmen zum Sitzen.
    for (let i = 0; i < 9; i++) { const w = (i / 9) * RUND; auf(west.x + Math.sin(w) * 1.7, west.z + Math.cos(w) * 1.7, () => stein(p, 0.5 + z() * 0.12, false)); }
    auf(west.x, west.z, () => {
      k.bei(amBoden(0, 0.02, 0), () => k.blatt(kreis(1.4, 10), { farbe: '#5c4a45', muster: 'stift' }));
      for (const w of [0.2, 1.3, 2.4]) k.bei(lage(0, 0.2, 0, w), () => k.bei(lage(-1, 0, 0, 0, 0, -R + 0.12), () => k.drehkoerper([[0.2, 0], [0.18, 2]], 6, { ...RINDE, linie: 1.2 })));
      for (const [w, g, f] of [[0, 1, FARBE.terrakotta], [2.1, 0.8, FARBE.senf], [4.2, 0.7, '#f0c45c']] as const) k.bei(lage(0, 0.25, 0, w), () => k.bei(lage(0, 0, 0.2), () => { const flamme: P2[] = [[-0.4 * g, 0], [0.4 * g, 0], [0.5 * g, 0.6 * g], [0.16 * g, 1 * g], [0, 1.7 * g], [-0.2 * g, 0.9 * g], [-0.5 * g, 0.6 * g]]; k.blatt(flamme, { farbe: f, linie: 1.2, licht: [0.5, 1] }); k.blatt(flamme, { farbe: f, licht: [0.5, 1] }, [], -0.01, true); }));
    });
    for (const w of [0.5, 2.2, 3.7]) auf(west.x + Math.sin(w) * 4.8, west.z + Math.cos(w) * 4.8, () => stamm(p, 4.4, 0.55, false), w);
    // Gegenüber vom Haus: gefällte Stämme, Stümpfe, Pilze im Kreis. Dazwischen bleibt eine Gasse frei: Durch sie flieht das Spielzeugauto.
    auf(nord.x - 9.6, nord.z + 1, () => stamm(p, 8.5, 0.95), 0.5);
    auf(nord.x + 5.5, nord.z - 3.5, () => stamm(p, 6.4, 0.75), -0.7);
    for (const [dx, dz, r, h] of [[1.5, 4, 1, 1.1], [7.6, 3, 0.8, 0.8], [-7.6, -4.6, 1.2, 1.3], [0.8, -6.6, 0.7, 0.9]] as const) auf(nord.x + dx, nord.z + dz, () => stumpf(p, r, h));
    for (let i = 0; i < (fein ? 9 : 6); i++) { const w = (i / (fein ? 9 : 6)) * RUND; auf(nord.x + 2.4 + Math.sin(w) * 1.9, nord.z - 0.6 + Math.cos(w) * 1.9, () => pilz(p, 0.8 + z() * 0.7, i % 3 ? FARBE.terrakotta : FARBE.senf)); }
    for (const [dx, dz, g] of [[-12.4, 6.4, 1.7], [10, -1.6, 2.1], [8.2, -6.8, 1.1], [-2.8, -8, 1.5]] as const) auf(nord.x + dx, nord.z + dz, () => stein(p, g, true));
    // Im Osten ein Holzstoß und große Steine, von denen einer aussieht, als schliefe er.
    for (const [y, dz] of [[0, -1.3], [0, 0], [0, 1.3], [1.05, -0.65], [1.05, 0.65], [2.1, 0]] as const) k.an(this.feld(ost.x, ost.z), () => k.bei(lage(ost.x + 3, y, ost.z - 5 + dz), () => stamm(p, 7, 0.62, false)));
    auf(ost.x + 1, ost.z + 5, () => { stein(p, 2.6, true); for (const s of [-1, 1]) k.bei(lage(s * 0.75, 1.35, 1.92, s * 0.15, -0.3), () => k.bogen(0, 0, 0.3, FARBE.tinte, 2.6, Math.PI + 0.3, RUND - 0.3, 6)); }, -R - 0.4);
    for (const [dx, dz, g] of [[-4.6, 6.4, 1.1], [6.5, 4.6, 1.4], [8, 1, 0.9]] as const) auf(ost.x + dx, ost.z + dz, () => stein(p, g, g > 1.2));
    auf(ost.x - 3, ost.z - 7, () => stumpf(p, 1, 1));
    for (const l of LICHTUNGEN) for (let i = 0; i < (fein ? 9 : 5); i++) { const w = z() * RUND, r = l.r * (0.5 + z() * 0.6), x = l.x + Math.sin(w) * r, zz = l.z + Math.cos(w) * r; if (!this.passt(x, zz, i % 3 ? HALM : STAUDE)) continue; if (i % 3) auf(x, zz, () => halme(p, 1.1, BLUETEN[i % 5]!)); else auf(x, zz, () => farn(p, 1.5)); }
  }

  private wald(p: Pinsel, auf: (x: number, z: number, bau: () => void) => void): void {
    const { z, fein } = p, steht: [number, number][] = [];
    // Vorn im Süden bleibt es offen: Von dort schaut man beim Zuschauen ins Haus.
    // Zum Haus hin liegt neben der Fahrbahn noch der Gehweg, und über den soll kein Ast hängen.
    const frei = (x: number, zz: number, d: number): boolean => d > 9 && Math.abs(zz - strassenmitte(x)) > STRASSE.halb + (zz > STRASSE.z ? 10 : 7) && !(zz > STRASSE.z && zz < GELAENDE.z0 && x > 0 && x < 60) && !(zz > GELAENDE.z1 - 14 && zz < 118 && x > -24 && x < 92)
      && zumBach(x, zz) > 6.5 && LICHTUNGEN.every((l) => Math.hypot(x - l.x, zz - l.z) > l.r + 1.5) && !(x < GELAENDE.x0 && x > -34 && Math.abs(zz - LICHTUNGEN[0].z) < 5) && !(x > GELAENDE.x1 && x < 102 && Math.abs(zz - LICHTUNGEN[2].z) < 6) && steht.every(([a, b]) => Math.hypot(a - x, b - zz) > 4.6 + d * 0.022);
    const viele = fein ? 210 : 110;
    for (let i = 0, versuche = 0; i < viele && versuche < viele * 14; versuche++) {
      const w = z() * RUND, d = 9 + z() ** 1.25 * 100, r = radius(w, d), x = MITTE.x + Math.cos(w) * r, zz = MITTE.z + Math.sin(w) * r;
      const weit = d > 62, linie = d > 84 || (weit && !fein) ? 0 : weit ? 1 : 1.4, g = (weit ? 1.5 : 1.15) + z() * 0.75, art = z();
      // Die Linien gleicher Weite sind an den Ecken rund: Dort hinge ein Ast sonst über den Zaun.
      if (!frei(x, zz, d) || amRasen(x, zz, 3.6 * g) || !this.schneise(x, zz, 3.6 * g, 11.6 * g)) continue;
      steht.push([x, zz]);
      i++;
      auf(x, zz, () => {
        if (d < 40) schatten(p, 3.6 * g);
        if (art < (weit ? 0.72 : 0.5)) tanne(p, g, linie); else if (art < 0.86) laubbaum(p, g * 1.05, linie); else birke(p, g * 1.1, linie);
      });
    }
  }

  /** Steht das hier keinem Fluchtfilm im Weg, auch dort nicht, wohin `beiseite` es rückt? */
  private passt(x: number, z: number, [breit, hoch]: readonly [number, number]): boolean { return this.schneise(...beiseite(x, z), breit, hoch); }

  private wiese(p: Pinsel, auf: (x: number, z: number, bau: () => void) => void): void {
    const { z, fein } = p;
    const frei = (x: number, zz: number): boolean => Math.abs(zz - strassenmitte(x)) > STRASSE.halb + 1 && !(zz > STRASSE.gehweg.von - 0.6 && zz < STRASSE.gehweg.bis + 0.6) && zumBach(x, zz) > 3.6 && LICHTUNGEN.every((l) => Math.hypot(x - l.x, zz - l.z) > 6)
      && GARTENTORE.every((t) => { const m = tormitte(t); return Math.hypot(x - m.x, zz - m.z) > 6 && !(t.achse === 'z' && Math.abs(x - m.x) < 3) && !(t.achse === 'x' && Math.abs(zz - m.z) < 3 && Math.abs(x - m.x) < 24); });
    const n = fein ? 170 : 80;
    for (let i = 0; i < n; i++) {
      const w = z() * RUND, d = 1.9 + z() ** 1.6 * 46, r = radius(w, d), x = MITTE.x + Math.cos(w) * r, zz = MITTE.z + Math.sin(w) * r, art = i % 10;
      const klein = art < 5 || art === 9;
      if (!this.passt(x, zz, klein ? HALM : STAUDE)) continue;
      // Die Linien gleicher Weite sind rund: In einer Ecke läge eine sonst noch auf dem Rasen.
      if (!frei(x, zz) || amRasen(x, zz, klein ? 1 : 2.6)) continue;
      if (art < 5) auf(x, zz, () => halme(p, 1 + z() * 0.5, i % 2 ? BLUETEN[i % 5]! : null));
      else if (art === 5) { if (d > 3.6) auf(x, zz, () => busch(p, 0.9 + z() * 0.7, i % 4 ? BLUETEN[i % 5]! : null)); }
      else if (art === 6) auf(x, zz, () => stein(p, 0.5 + z() * 1.1, z() > 0.5));
      else if (art === 7) { if (d > 3.4) auf(x, zz, () => farn(p, 1.2 + z() * 0.6)); }
      else if (art === 8) { if (d > 7) auf(x, zz, () => (z() < 0.5 ? stumpf(p, 0.6 + z() * 0.5, 0.7 + z() * 0.5) : stamm(p, 3 + z() * 3, 0.42 + z() * 0.25))); }
      else auf(x, zz, () => pilz(p, 0.7 + z() * 0.6, i % 4 ? FARBE.terrakotta : FARBE.senf));
    }
    // Neben dem Wildgarten, hinter den Terrarien, liegt noch ein Stück Wiese: Das gehört zu keinem der beiden, und man sieht es nur von oben.
    for (let i = 0; i < (fein ? 22 : 12); i++) {
      const x = WILDGARTEN.x1 + 4 + z() * (GELAENDE.x1 - WILDGARTEN.x1), zz = TERRARIENRAUM.z1 + 3 + z() * (INNERHALB.z1 - TERRARIENRAUM.z1 - 2);
      if (i % 5 === 0) auf(x, zz, () => busch(p, 0.9 + z() * 0.8, i % 2 ? BLUETEN[i % 4]! : null)); else if (i % 5 === 1) auf(x, zz, () => farn(p, 1.2)); else auf(x, zz, () => halme(p, 1 + z() * 0.5, i % 3 ? BLUETEN[i % 5]! : null));
    }
  }

  /** Was sich bewegt oder an einem Feld hängt, und in welcher Säule es bleibt. */
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const { bone, saeule } of this.felder.values()) yield [bone, saeule];
    const f = SCHWARM, s: Saeule = { x: f.x, z: f.z, weit: f.rx + 14, oben: f.y + 12 };
    for (const { rumpf, fluegel } of this.schwarm) for (const b of [rumpf, ...fluegel]) yield [b, s];
    for (const { bone, ort } of this.sitzer) yield [bone, { x: ort[0], z: ort[2], weit: 1.4, oben: ort[1] + 1 }];
  }
  /** Was jetzt gar nicht erst gezeichnet wird. `tief`: wie weit die Wände für das Alien unten sind; von oben sieht es keinen Himmel. */
  *verborgen(tief: number): Generator<Bone> {
    this.zeigte = this.da(tief);
    if (this.zeigte) return;
    yield this.fern; yield this.wolken;
    for (const { rumpf, fluegel } of [...this.schwarm, ...this.keil]) yield* [rumpf, ...fluegel];
  }
  private da(tief: number): boolean { return this.weite > 0.01 && tief < 0.5; }
  /** 0 im Haus, 1 im Freien: So weit ist die Ferne aufgeklappt und der Himmel blau. */
  get himmel(): number { return this.weite; }

  /** Wie weit das Dach der Garage offen ist, 0 bis 1: So viel Himmel sieht man dann auch von drinnen. */
  dach = 0;

  /** Je Bild, bevor gezeichnet wird: Von hier wird geschaut. */
  schaue(kamera: Camera): void {
    const { x, y, z } = kamera.position, haus = (x > INNEN.x0 && x < INNEN.x1 && z > INNEN.z0 && z < INNEN.z1) || imTerrarienraum(kamera.position);
    this.ziel = y < 0 ? 0 : y >= MAUER.hoehe ? 1 : inGarage(kamera.position) ? this.dach : haus ? 0 : 1;
    // Beim ersten Bild und nach jedem Schnitt steht alles schon da.
    if (!(this.auge.distanceTo(kamera.position) < SCHNITT)) this.springt = true;
    this.auge.copy(kamera.position);
  }
  /** Liefert, ob die Liste des Verborgenen neu muss. */
  aktualisieren(dt: number, tief: number): boolean {
    this.uhr += dt;
    this.weite = this.springt ? this.ziel : klemme(this.weite + (Math.sign(this.ziel - this.weite) * dt) / KLAPPT, Math.min(this.weite, this.ziel), Math.max(this.weite, this.ziel));
    this.springt = false;
    this.stelle();
    return this.da(tief) !== this.zeigte;
  }

  /** Im Film einer Flucht fährt das Auto der Nachbarn dort, wo er es braucht; sonst `null`. */
  nachbar: Punkt | null = null;

  private stelle(): void {
    const t = this.sanft ? 3 : this.uhr, w = this.weite * this.weite * (3 - 2 * this.weite);
    this.fern.matrix.makeScale(1, Math.max(0.001, w), 1);
    this.wolken.matrix.makeRotationY(t * 0.0035).setPosition(MITTE.x, (1 - w) * 30, MITTE.z);
    const lauf = this.sanft ? 6 : (this.uhr % AUTO.alle) - 1, x = this.nachbar?.x ?? MITTE.x - 155 + lauf * AUTO.tempo, z = this.nachbar?.z ?? strassenmitte(x) + 2.6;
    // Dazwischen wartet es hinter dem Hügel.
    this.wagen.matrix.copy(lage(klemme(x, MITTE.x - 160, MITTE.x + 162), 0.05 + Math.abs(Math.sin(t * 9)) * 0.05, z, -Math.atan2(strassenmitte(x + 1) - strassenmitte(x), 1)));
    for (const { rumpf, fluegel, i } of this.schwarm) {
      const a = t * SCHWARM.tempo + i * 0.21 + Math.sin(t * 0.4 + i * 2) * 0.05, quer = 1 + Math.sin(i * 2.4 + t * 0.3) * 0.16;
      this.fliegt(rumpf, fluegel, SCHWARM.x + Math.cos(a) * SCHWARM.rx * quer, SCHWARM.y + Math.sin(t * 0.7 + i * 1.7) * 2 + (i % 3) * 1.6, SCHWARM.z + Math.sin(a) * SCHWARM.rz * quer, Math.atan2(-Math.sin(a) * SCHWARM.rx, Math.cos(a) * SCHWARM.rz), 0.3, t, i, 9, 1.5);
    }
    for (const { rumpf, fluegel, i } of this.keil) {
      // Einer vorn, die anderen schräg dahinter.
      const reihe = Math.ceil(i / 2), seite = i === 0 ? 0 : i % 2 ? 1 : -1, a = t * KEIL.tempo + 2.4 - reihe * 0.034, aussen = seite * reihe * 2.6;
      this.fliegt(rumpf, fluegel, MITTE.x + Math.cos(a) * (KEIL.rx + aussen), KEIL.y + Math.sin(t * 0.8 + i) * 0.4, MITTE.z + Math.sin(a) * (KEIL.rz + aussen), Math.atan2(-Math.sin(a) * KEIL.rx, Math.cos(a) * KEIL.rz), 0.16, t, i, 5.2, 2.1);
    }
    for (const { bone, ort, dreh } of this.sitzer) {
      // Sie rucken mit dem ganzen Körper herum, wie es kleine Vögel tun, und ab und zu hüpft einer.
      const s = Math.floor(t * 0.7 + dreh * 3), hopst = Math.max(0, Math.sin((t * 0.7 + dreh * 3 - s) * Math.PI * 4)) * ((s * 7) % 5 === 0 ? 0.16 : 0);
      bone.matrix.copy(lage(ort[0], ort[1] + 0.24 + hopst, ort[2], dreh + ((s * 13) % 7) * 0.22 - 0.6));
    }
  }
  private fliegt(rumpf: Bone, [rechts, links]: readonly [Bone, Bone], x: number, y: number, z: number, gier: number, neigt: number, t: number, i: number, takt: number, g: number): void {
    // Schlagen, dann ein Stück gleiten.
    const gleitet = weich(0.35, 0.7, Math.sin(t * 0.9 + i * 1.9)), schlag = Math.sin(t * takt + i * 1.3) * 0.75 * (1 - gleitet) + 0.12 * gleitet;
    rumpf.matrix.copy(lage(x, y - schlag * 0.12, z, gier, 0, neigt)).multiply(new Matrix4().makeScale(g, g, g));
    rechts.matrix.copy(rumpf.matrix).multiply(lage(0.12, 0.08, 0.05, 0, 0, schlag));
    links.matrix.copy(rumpf.matrix).multiply(lage(-0.12, 0.08, 0.05, 0, 0, -schlag));
  }
}
