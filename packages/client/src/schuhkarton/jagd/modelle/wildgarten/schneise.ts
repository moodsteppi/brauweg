/**
 * Das Stück Hecke, durch das sich der Mäher brennt. Es füllt die Lücke, die die Hecke dort lässt, und hat ein Loch in der Form dessen, was hindurchfährt: Mäher, Fahrer und
 * Antenne. Bis dahin steckt ein Pfropf aus Laub darin; die Laser ziehen seinen Umriss nach, dann fällt er nach draußen um.
 *
 * Die Zeichenebene steht quer zur Fahrt: x nach rechts, y nach oben, +z ist draußen. Der Ursprung liegt am Boden, mitten in der Innenseite.
 */
import { Matrix4, type Bone } from 'three';

import { SCHNEISE, WILDHECKE } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { HECKENGRUEN, laubballen } from './hecke';
import { LASERROT } from './maeher';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie }), glueht = (farbe: string, licht: readonly [number, number] = [0.8, 1]): Anstrich => ({ farbe, linie: 0, licht });
/** Dieselben Töne wie die Hecke links und rechts davon. */
const LAUB = [...HECKENGRUEN.mitte, HECKENGRUEN.hell[0], HECKENGRUEN.hell[2]] as const, WAND: Anstrich = { farbe: HECKENGRUEN.mitte[0], muster: 'stift', gross: 2 }, INNEN = '#35582f', KOHLE = '#2c2426';
const { b: BREIT } = SCHNEISE, { hoch: HOCH, dick: DICK } = WILDHECKE;

/** Der Umriss, unten links beginnend und gegen den Uhrzeiger: Reifen, Kotflügel, Schultern, ein Kopf mit Dutt und links davon die Antenne. */
const LINKS: P2[] = [[-0.34, 1.52], [-0.4, 1.86], [-0.26, 2.24], [-0.13, 2.36], [-0.15, 2.58]];
export const UMRISS: readonly P2[] = [
  [-1.32, 0.02], [1.32, 0.02], [1.36, 0.92], [1.16, 1.2], [0.72, 1.36], [0.56, 1.5], [0.34, 1.52], [0.4, 1.86], [0.26, 2.24], [0.13, 2.36], [0.15, 2.58], [0, 2.68],
  ...[...LINKS].reverse(), [-0.52, 1.48], [-0.6, 2.96], [-0.76, 2.96], [-0.78, 1.36], [-1.16, 1.2], [-1.36, 0.92],
];
/** Derselbe Umriss in gleich langen Stücken; so läuft die Glut überall gleich schnell. */
function gleichmaessig(um: readonly P2[], zahl: number): P2[] {
  const weit = [0]; um.forEach(([x, y], i) => { const [u, v] = um[(i + 1) % um.length]!; weit.push(weit[i]! + Math.hypot(u - x, v - y)); });
  return Array.from({ length: zahl }, (_, j) => { const s = (j / zahl) * weit.at(-1)!, i = Math.min(um.length - 1, weit.findIndex((w) => w > s) - 1), t = (s - weit[i]!) / (weit[i + 1]! - weit[i]!), [x, y] = um[i]!, [u, v] = um[(i + 1) % um.length]!; return [x + (u - x) * t, y + (v - y) * t] as P2; });
}
export const GLUTSTUECKE = 14;
const JE = 4, PUNKTE = gleichmaessig(UMRISS, GLUTSTUECKE * JE);
/** Wo der Umriss bei diesem Anteil (0 bis 1) ist: dorthin zielen die Laser. */
export function amUmriss(u: number): P2 { const s = klemme(u, 0, 0.99999) * PUNKTE.length, i = Math.floor(s), t = s - i, [x, y] = PUNKTE[i]!, [a, b] = PUNKTE[(i + 1) % PUNKTE.length]!; return [x + (a - x) * t, y + (b - y) * t]; }

const drinnen = (x: number, y: number, rand: number): boolean => {
  let in0 = false;
  UMRISS.forEach(([ax, ay], i) => { const [bx, by] = UMRISS[(i + 1) % UMRISS.length]!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) in0 = !in0; });
  if (in0) return true;
  return PUNKTE.some(([a, b]) => Math.hypot(a - x, b - y) < rand);
};
const BLATT: readonly P2[] = [[0, -0.13], [0.085, -0.03], [0.07, 0.1], [0, 0.19], [-0.07, 0.1], [-0.085, -0.03]];
/** Ein Blatt an der Hecke, `s` = 1 draußen, −1 zum Garten hin. */
function blatt(k: Bastler, z: Zufall, x: number, y: number, tief: number, s: 1 | -1, g: number): void {
  k.bei(lage(x, y, tief, s > 0 ? 0 : Math.PI), () => k.bei(lage(0, 0, 0.03 + z() * 0.05, (z() - 0.5) * 0.9, -0.25 - z() * 0.5, z() * 6.3), () => k.blatt(BLATT.map(([a, b]): P2 => [a * g, b * g]), papp(LAUB[Math.floor(z() * 5)]!, 0.9))));
}

export interface Schneisenglieder { hecke: Bone; pfropf: Bone; glut: readonly Bone[]; asche: Bone; ranken: readonly Bone[] }
export const schneisenknochen = (g: Schneisenglieder): Bone[] => [g.hecke, g.pfropf, ...g.glut, g.asche, ...g.ranken];

/** `breit`: So weit reicht die Hecke; im Garten genau die Lücke, im Film viel weiter. */
export function baueSchneise(k: Bastler, neu: (name: string) => Bone, fein: boolean, breit: number = BREIT): Schneisenglieder {
  const g: Schneisenglieder = { hecke: neu('hecke'), pfropf: neu('pfropf'), glut: Array.from({ length: GLUTSTUECKE }, (_, i) => neu(`glut${i}`)), asche: neu('asche'), ranken: [neu('ranke0'), neu('ranke1'), neu('ranke2')] }, z = wuerfel(907);
  k.an(g.hecke, () => {
    const n = Math.max(6, Math.round(breit * 2.2)), oben = Array.from({ length: n + 1 }, (_, i): P2 => [breit / 2 - (i / n) * breit, HOCH - 1 + (i % 2 ? 0.2 : 0) * (0.6 + z() * 0.4)]);
    const um: P2[] = [[-breit / 2, 0], [-1.32, 0], ...UMRISS.slice(2).reverse().map((p) => p), [1.32, 0], [breit / 2, 0], ...oben];
    // Unten offen: Das Loch reicht bis zum Boden, also ist es eine Bucht im Umriss und kein Loch in der Platte.
    k.bei(lage(0, 0, DICK), () => k.platte(um, DICK, WAND, WAND, { farbe: INNEN, muster: 'stift' }));
    // Obenauf dieselben runden Ballen wie nebenan, sonst stünde dort ein Kasten.
    const m = Math.max(2, Math.round(breit / 1.6)), l = breit / m;
    for (let i = 0; i < m; i++) { const x = -breit / 2 + (i + 0.5) * l, hoch = HOCH + (z() - 0.35) * 0.6; k.bei(lage(x, 0, DICK / 2), () => laubballen(k, l * 1.24, DICK + 0.36, 2.95, hoch, { ...WAND, farbe: HECKENGRUEN.mitte[i % 3]!, linie: 1.3 }, z, fein ? 8 : 5)); k.bei(lage(x + (z() - 0.5) * 0.4, 0, DICK / 2), () => laubballen(k, l * 0.86, DICK * 0.95, hoch - 1.2, hoch + 0.32, { ...WAND, farbe: HECKENGRUEN.hell[i % 3]!, linie: 1.2 }, z, fein ? 8 : 5)); }
    const zahl = Math.round((fein ? 58 : 26) * Math.min(breit, 11)), am = Math.min(breit / 2, 6);
    for (let i = 0; i < zahl; i++) { const x = (z() * 2 - 1) * (am - 0.08), y = 0.15 + z() * (HOCH - 0.5); if (drinnen(x, y, 0.24)) continue; const s = i % 2 ? 1 : -1; blatt(k, z, x, y, s > 0 ? DICK : 0, s, 1.2 + z() * 1.2); }
    for (let i = 0; i < Math.round(breit * (fein ? 1.6 : 0.8)); i++) {
      const x = (z() * 2 - 1) * (am - 0.2), y = 0.6 + z() * (HOCH - 1.3); if (drinnen(x, y, 0.4)) continue;
      for (const s of [1, -1]) k.bei(lage(x * s, y, s > 0 ? DICK + 0.1 : -0.1, s > 0 ? 0 : Math.PI, -0.2), () => { const f = i % 3 ? '#fff6f0' : '#f3a9bd'; for (let j = 0; j < 5; j++) k.blatt(kreis(0.075, 7).map(([a, b]): P2 => [a + Math.cos(j * 1.257) * 0.09, b + Math.sin(j * 1.257) * 0.09]), papp(f, 0.8), [], j * 0.003); k.blatt(kreis(0.05, 7), papp(FARBE.senf, 0.8), [], 0.02); });
    }
  });
  k.an(g.pfropf, () => {
    k.bei(lage(0, 0, DICK - 0.25), () => k.platte(UMRISS.map(([x, y]): P2 => [x * 0.985, 0.03 + y * 0.985]), DICK - 0.5, WAND, WAND, { farbe: INNEN, muster: 'stift', linie: 0 }));
    for (let i = 0; i < (fein ? 60 : 30); i++) { const x = (z() * 2 - 1) * 1.2, y = 0.15 + z() * 2.2; if (!drinnen(x, y, 0) || PUNKTE.some(([a, b]) => Math.hypot(a - x, b - y) < 0.12)) continue; const s = i % 2 ? 1 : -1; blatt(k, z, x, y, s > 0 ? DICK - 0.25 : 0.25, s, 1.5 + z()); }
  });
  // Die Glut kriecht Stück für Stück am Umriss entlang, vorn und hinten.
  g.glut.forEach((b, i) => k.an(b, () => {
    const p = Array.from({ length: JE + 1 }, (_, j) => PUNKTE[(i * JE + j) % PUNKTE.length]!);
    for (const tief of [-0.03, DICK + 0.03]) { k.schlauch(p.map(([x, y]) => [x, y, tief] as const), 0.075, 5, glueht(LASERROT)); k.schlauch(p.map(([x, y]) => [x, y, tief + (tief > 0 ? 0.05 : -0.05)] as const), 0.034, 4, glueht('#fff3d6', [1, 1])); }
    const [mx, my] = p[2]!; for (const tief of [-0.12, DICK + 0.12]) k.bei(lage(mx, my, tief), () => k.fleck(FLECK.schein, 0.62, 0.62, '#ff7a4a', 0.5, 0.75));
  }));
  // Danach ist der Rand verkohlt, und hier und da glimmt noch ein Zweig.
  k.an(g.asche, () => {
    PUNKTE.forEach(([x, y], i) => {
      if (y < 0.06 || i % 2) return;
      const [a, b] = PUNKTE[(i + 2) % PUNKTE.length]!, w = Math.atan2(b - y, a - x);
      for (const tief of [-0.02, DICK + 0.02]) { const s = tief > 0 ? 1 : -1; k.bei(lage((x + a) / 2, (y + b) / 2, tief, 0, 0, w), () => { const form: P2[] = [[-0.24, -0.09 - z() * 0.09], [0, -0.05], [0.24, -0.1 - z() * 0.08], [0.22, 0.05], [-0.22, 0.05]]; k.blatt(form, papp(KOHLE, 0.8), [], s * (0.01 + (i % 8) * 0.008), s < 0); }); if (i % 6 === 0) k.bei(lage(x, y, tief + s * 0.1), () => { k.kugel(0.05 + z() * 0.035, 6, glueht('#ff8a3c', [0.7, 1])); k.fleck(FLECK.schein, 0.26, 0.26, '#ff8a3c', 0.5, 0.7); }); }
    });
    for (const [x, tief, l] of [[-0.9, 0.5, 0.3], [0.2, 0.9, 0.42], [0.8, 0.3, 0.26], [-0.2, 0.2, 0.34]] as const) k.bei(amBoden(x, 0.03, tief), () => k.blatt(kreis(l, 9).map(([a, b], i): P2 => [a * (i % 2 ? 0.8 : 1), b * 0.6]), { farbe: '#4a3d38', muster: 'stift' }));
    for (const x of [-0.85, 0.75]) k.bei(lage(x, 1.5, DICK / 2), () => k.fleck(FLECK.dampf, 0.42, 1.2, '#8b8580', 0.45, 0.4));
  });
  // Dornen: drei Bündel, die von links, von rechts und von oben hereinwachsen und sich in der Mitte verhaken. Jedes ist um seine Wurzel gebaut.
  RANKENWURZEL.forEach(([wx, wy], i) => k.an(g.ranken[i]!, () => dornenbuendel(k, z, i, wx, wy, fein)));
  return g;
}
const RANKENWURZEL = [[-1.4, 0.2], [1.4, 0.3], [0.1, 2.75]] as const;
/** Eine Dornenranke entlang `p`: dick an der Wurzel, mit Dornen und Blüten. */
export function dornenranke(k: Bastler, p: readonly (readonly [number, number, number])[], dick: number, dornen: number, blueten: number, z: Zufall): void {
  k.schlauch(p, (t) => dick * (1 - 0.62 * t), 6, papp('#4e7a3f', 1.4));
  const bei = (u: number): readonly [number, number, number] => { const s = u * (p.length - 1), i = Math.min(p.length - 2, Math.floor(s)), t = s - i, a = p[i]!, b = p[i + 1]!; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  for (let i = 0; i < dornen; i++) { const u = (i + 0.6) / (dornen + 0.6), [x, y, q] = bei(u), r = dick * (1 - 0.62 * u), w = i * 2.2; k.bei(lage(x, y, q, 0, 0, w), () => k.bei(lage(0, r * 0.7, 0, 0, i % 2 ? 0.7 : -0.5), () => k.drehkoerper([[r * 0.55, 0], [r * 0.2, r * 1.5], [0, r * 2.5]], 5, papp('#e9d9a6', 1)))); }
  for (let i = 0; i < blueten; i++) { const [x, y, q] = bei((i + 0.8) / (blueten + 0.6)); for (const s of [1, -1]) k.bei(lage(x, y, q + s * dick * 1.25, s > 0 ? 0 : Math.PI, 0, z() * 6), () => { for (let j = 0; j < 5; j++) k.blatt(kreis(dick * 1.05, 7).map(([a, b]): P2 => [a + Math.cos(j * 1.257) * dick * 1.15, b + Math.sin(j * 1.257) * dick * 1.15]), papp(i % 2 ? '#ff7fc0' : '#d65cf0', 1), [], j * 0.004); k.blatt(kreis(dick * 0.7, 7), { farbe: '#ffe27a', linie: 0.9, licht: [0.2, 0.4] }, [], 0.026); }); }
}
function dornenbuendel(k: Bastler, z: Zufall, nr: number, wx: number, wy: number, fein: boolean): void {
  const ziel = ([[[1.2, 0.5], [0.9, 1.5], [0.2, 2.1]], [[-1.1, 0.8], [-0.7, 1.9], [0.3, 0.3]], [[-0.8, 0.2], [0.7, 0.4]]] as const)[nr]!;
  ziel.forEach(([zx, zy], j) => {
    const tief = 0.25 + ((nr * 3 + j * 2) % 7) * 0.15, p = Array.from({ length: 7 }, (_, i): [number, number, number] => { const u = i / 6, bogen = Math.sin(u * Math.PI) * (j % 2 ? -0.34 : 0.42); return [(zx - wx) * u + (nr === 2 ? bogen : 0), (zy - wy) * u + (nr === 2 ? 0 : bogen) + Math.sin(u * 9 + j) * 0.06, tief + Math.sin(u * 5 + nr) * 0.14]; });
    dornenranke(k, p, 0.13 - j * 0.015, fein ? 7 : 4, 2, z);
  });
}

export interface Schneisenlage {
  t: number;
  /** 0 bis 1: So weit ist der Umriss nachgezogen. */
  brennt: number;
  /** 0: Der Pfropf steckt noch, 1: Er liegt draußen, und das Loch ist frei. */
  offen: number;
  /** 0 bis 1: So weit sind die Dornen hereingewachsen. */
  dornen: number;
  /** Der Pfropf bleibt platt liegen, statt zu Asche zu zerfallen; nur im Film. */
  liegt?: boolean;
  /** Noch steht hier die Hecke des Gartens (hecke.ts); dieses Stück wartet, bis der erste Strahl sie trifft. */
  unberuehrt?: boolean;
}
const LEER = new Matrix4().makeScale(0, 0, 0), M = new Matrix4();
export function stelleSchneise(g: Schneisenglieder, ort: Matrix4, { t, brennt, offen, dornen, liegt = false, unberuehrt = false }: Schneisenlage): void {
  if (unberuehrt) { for (const b of schneisenknochen(g)) b.matrix.copy(LEER); return; }
  g.hecke.matrix.copy(ort);
  // Er kippt um seine untere Außenkante, erst zögernd, dann mit Schwung, und federt einmal nach.
  const faellt = offen < 1 ? offen * offen * 0.97 : 1, weg = !liegt && (offen >= 1 || dornen > 0);
  if (weg) g.pfropf.matrix.copy(LEER); else g.pfropf.matrix.copy(ort).multiply(lage(0, 0, DICK - 0.2, 0, faellt * (R - 0.09))).multiply(M.makeScale(1, 1, 1 - 0.8 * klemme(offen * 5 - 4))).multiply(lage(0, 0, -(DICK - 0.2)));
  g.glut.forEach((b, i) => {
    const da = klemme(brennt * GLUTSTUECKE - i), kalt = offen >= 1 || dornen > 0;
    if (da <= 0 || kalt) { b.matrix.copy(LEER); return; }
    const flackert = 1 + 0.05 * Math.sin(t * 31 + i * 1.9);
    // Von der Wurzel des Stücks aus wächst es; gestaucht wird nur in der Tiefe, sonst verrutschte der Umriss.
    b.matrix.copy(ort).multiply(M.makeScale(1, 1, flackert));
  });
  if (offen >= 0.5 && dornen <= 0) g.asche.matrix.copy(ort); else g.asche.matrix.copy(LEER);
  g.ranken.forEach((b, i) => {
    const u = klemme(dornen * 1.5 - i * 0.25), [x, y] = RANKENWURZEL[i]!, s = u * u * (3 - 2 * u);
    if (s <= 0.01) b.matrix.copy(LEER); else b.matrix.copy(ort).multiply(lage(x, y, 0, 0, 0, Math.sin(t * 1.3 + i * 2) * 0.02 + (1 - s) * (i % 2 ? 0.7 : -0.7))).multiply(M.makeScale(s, s, 0.4 + 0.6 * s));
  });
}
