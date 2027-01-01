/**
 * Die Kulisse zum Film durch das Wurmloch (wurm.ts): Schleuse, Rettungskapsel, Taschentuch, der kleine Planet mit Hütte und Bach und am Himmel, wie durch eine Linse, der Raum mit den Terrarien samt dem Alien.
 *
 * Was aus Papier und Pappe ist, liegt in einem Netz wie alle Requisiten. Dazu kommen vier Flächen mit eigenem Schatter (wurmstoffe.ts). Durchsichtig davon sind nur der Strudel und die Glut, und die beiden sind nie zugleich da.
 */
import { CatmullRomCurve3, CircleGeometry, Group, LatheGeometry, Matrix4, Mesh, SphereGeometry, TubeGeometry, Vector2, Vector3, type Bone, type Texture } from 'three';

import type { Bauart } from '../../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, lage, mische, wuerfel, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis } from '../formen';
import type { Teil } from './drehbuch';
import { KAPSEL, KNOPF, KUGEL, LOCH, WURMHIN, WURMSTUDIO, type Wurmbild } from './wurm';
import { glutstoff, himmelstoff, ladePlaneten, strudelstoff, tunnelstoff } from './wurmstoffe';

const R = Math.PI / 2, RUND = Math.PI * 2, LEER = new Matrix4().makeScale(0, 0, 0);
const papp = (farbe: string, linie = 1.4): Anstrich => ({ farbe, muster: 'stift', linie }), hell = (farbe: string, licht: readonly [number, number] = [0.5, 0.6], linie = 1): Anstrich => ({ farbe, linie, licht });
const ROT = '#d8402f', DRAHT = papp('#b9bcc4', 0.9), ZINK = papp('#aeb6bd', 1.3), GOLD = '#d9b25c';
type P3 = readonly [number, number, number];

// ---------------------------------------------------------------- Die Kapsel

/** Eine Büroklammer in der Zeichenebene, `l` lang. */
function klammer(k: Bastler, l: number): void { const b = l * 0.16; k.schlauch([[-b, l * 0.25, 0], [-b, -l * 0.4, 0], [0, -l * 0.5, 0], [b, -l * 0.4, 0], [b, l * 0.38, 0], [0.1 * b, l * 0.5, 0], [-0.6 * b, l * 0.4, 0], [-0.6 * b, -l * 0.25, 0]], l * 0.045, 4, DRAHT); }
function huelle(k: Bastler, n: number): void {
  const { r, fenster } = KAPSEL, innen = r - 0.09, vorn = Math.acos(fenster / r), stufen = 8;
  // Ein Drehkörper um die Blickrichtung: außen von hinten nach vorn, am Rand des Fensters herum und innen wieder zurück.
  const aussen = Array.from({ length: stufen + 1 }, (_, i): P2 => { const w = mische(-R, vorn, i / stufen); return [Math.max(0, Math.cos(w)) * r, Math.sin(w) * r]; }), drinnen = Array.from({ length: stufen + 1 }, (_, i): P2 => { const w = mische(vorn, -R, i / stufen); return [Math.max(0, Math.cos(w)) * innen, Math.sin(w) * innen]; });
  k.stueck(() => {
    k.bei(lage(0, 0, 0, 0, R), () => { k.drehkoerper(aussen, n * 2, { farbe: '#f0e2c4', muster: 'pappe', linie: 1.6 }, 0.2); k.drehkoerper([[fenster, Math.sin(vorn) * r], [fenster - 0.03, Math.sin(vorn) * r - 0.06]], n * 2, papp('#8a6b4a', 0)); k.drehkoerper(drinnen, n * 2, { farbe: '#8fa9a6', muster: 'pappe', linie: 0 }, 0.2); });
    // Ein Streifen rundum und der Hitzeschild: der Deckel von einem Einmachglas.
    k.drehkoerper([[0, -KAPSEL.unten], [0.3, -KAPSEL.unten], [0.78, -1.06], [1.12, -0.82], [1.19, -0.6], [1.19, -0.5], [1, -0.5]], n * 2, papp('#7d4a35', 1.6), 0.5);
    k.drehkoerper([[1.19, -0.6], [1.25, -0.55], [1.19, -0.47]], n * 2, papp(GOLD, 1.1));
    // Oben sitzt der Becher einer Thermoskanne, rot mit hellem Rand.
    k.drehkoerper([[0.68, 0.76], [0.72, 0.8], [0.68, 0.86], [0.63, 0.86], [0.56, 1.3], [0.48, 1.38], [0, 1.38]], n * 2, papp(ROT, 1.5), 0.5);
    k.drehkoerper([[0.645, 0.9], [0.66, 0.96], [0.625, 1.02]], n * 2, papp(FARBE.creme, 0.9));
    for (const w of [0.95, -0.95, 2.4, -2.4]) k.bei(lage(Math.sin(w) * 0.84, 0.74, Math.cos(w) * 0.84, w, -0.75), () => klammer(k, 0.44));
    // Geflickt ist sie auch.
    for (const [w, h, d] of [[1.45, 0.2, 0.3], [-1.5, -0.12, -0.5], [2.7, 0.1, 1.2], [-2.5, 0.3, 0.2]] as const) { const q = Math.sqrt(r * r - h * h) + 0.012; k.bei(lage(Math.sin(w) * q, h, Math.cos(w) * q, w, -h / r), () => k.streifen(0, 0, 0.5, 0.17, d)); }
  });
  // Der Sitz ist ein Radiergummi, dahinter ein Kissen.
  k.stueck(() => { k.bei(lage(0, -0.8, -0.18), () => k.quader(0.72, 0.36, 0.56, papp('#e58fa0', 1.2))); k.bei(lage(0, -0.42, -0.66, 0, -0.22), () => k.quader(0.72, 0.86, 0.14, { farbe: '#f0b9a0', muster: 'karo', linie: 1.2 })); });
  // Das Pult: eine Streichholzschachtel mit Warnstreifen.
  k.bei(lage(KNOPF.x, KNOPF.y - 0.32, KNOPF.z + 0.06), () => k.stueck(() => {
    k.quader(0.5, 0.27, 0.27, papp('#e7c65a', 1.3));
    for (let i = 0; i < 5; i++) k.bei(lage(-0.19 + i * 0.095, 0.135, 0.137), () => k.blatt([[-0.05, -0.1], [0, -0.1], [0.05, 0.1], [0, 0.1]], { farbe: FARBE.tinte, linie: 0 }));
    k.bei(lage(0, 0.27, -0.06), () => k.drehkoerper([[0.14, 0], [0.14, 0.03], [0.11, 0.045]], n, ZINK));
    for (const [x, f] of [[-0.2, '#7fd37f'], [0.2, '#ffc24a']] as const) k.bei(lage(x, 0.28, -0.04), () => k.kugel(0.035, 6, hell(f)));
  }));
}
/** Die Luke: ein Flaschenverschluss mit gezacktem Rand und einem Loch darin, in dem Glas steckt. Vom Glas sieht man nur den Glanz. Ursprung ist die Mitte der Kapsel. */
function luke(k: Bastler, n: number): void {
  const z = Math.sin(Math.acos(KAPSEL.fenster / KAPSEL.r)) * KAPSEL.r, zacken = n + 8;
  k.bei(lage(0, 0, z - 0.03, 0, R), () => k.stueck(() => {
    const ring = (r: number, y: number, tief = 0): P3[] => Array.from({ length: zacken * 2 }, (_, i) => { const w = (-i / (zacken * 2)) * RUND, q = r + (i % 2 ? tief : 0); return [Math.cos(w) * q, y, Math.sin(w) * q]; });
    k.haut([ring(0.62, 0), ring(0.78, -0.03, -0.07), ring(0.74, 0.08, -0.03), ring(0.66, 0.13), ring(0.5, 0.13), ring(0.5, 0.04)], papp('#4f9d8f', 1.5), 0.4);
  }));
  k.bei(lage(0, 0, z + 0.07), () => { for (const [x, b] of [[-0.2, 0.07], [-0.07, 0.03]] as const) k.blatt([[x - 0.16, -0.2], [x - 0.16 + b, -0.23], [x + 0.14 + b, 0.3], [x + 0.14, 0.32]], { farbe: FARBE.weiss, linie: 0, licht: [0.5, 0.5] }); });
  k.bei(lage(-0.7, 0, z - 0.02), () => k.schlauch([[0, -0.16, 0], [0, 0.16, 0]], 0.055, 6, DRAHT));
}
const knopf = (k: Bastler, n: number): void => k.stueck(() => { k.drehkoerper([[0.085, -0.05], [0.09, 0.03], [0.12, 0.05], [0.122, 0.08], [0.09, 0.115], [0, 0.125]], n + 4, { farbe: ROT, linie: 1.3, licht: [0.3, 0.5] }, 0.3); k.bei(lage(-0.035, 0.11, -0.02), () => k.kugel(0.03, 6, { farbe: '#ffc7bd', linie: 0, licht: [0.4, 0.4] }, 0.012)); });

// ---------------------------------------------------------------- Die Schleuse

function schleuse(k: Bastler, n: number): void {
  const pappe: Anstrich = { farbe: FARBE.pappe, muster: 'welle', linie: 1.6 }, rand = papp(FARBE.pappeTief, 1.1), boden = -1.34;
  // Der Boden lässt vor ihr eine Gasse frei: Dort schießt sie hindurch.
  k.stueck(() => {
    for (const s of [-1, 1]) k.bei(lage(s * 2.35, boden - 0.16, 0.5), () => k.quader(1.9, 0.16, 5.4, pappe));
    k.bei(lage(0, boden - 0.16, 2.3), () => k.quader(2.8, 0.16, 1.8, pappe));
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) k.bei(amBoden(s * 1.56, boden + 0.008, -1.9 + i * 0.66), () => k.blatt([[-0.13, -0.3], [0.13, -0.08], [0.13, 0.22], [-0.13, 0]], { farbe: i % 2 ? FARBE.tinte : '#e7c65a', linie: 0 }));
  });
  // Das Gestell: zwei Gabeln aus Büroklammern halten sie.
  for (const s of [-1, 1]) k.stueck(() => { k.schlauch([[s * 1.5, boden, 0.3], [s * 1.5, -0.5, 0.15], [s * 1.28, -0.42, 0]], 0.07, 6, ZINK); k.bei(lage(s * 1.5, boden, 0.3), () => k.drehkoerper([[0.24, 0], [0.24, 0.06], [0.1, 0.12]], n, ZINK)); });
  // Die Decke mit dem Loch, durch das er kommt, und links eine Wand.
  k.bei(lage(0, 3.3, 0.9, 0, R), () => k.platte(kasten(6.6, 4.4), 0.14, pappe, pappe, rand, [kreis(1.02, 20).map(([x, y]): P2 => [x + LOCH.x, y + LOCH.z - 0.9]).reverse()]));
  k.bei(lage(-3.25, 0.98, 0.5, R), () => k.platte(kasten(5.2, 4.7), 0.14, { farbe: '#8fb3b0', muster: 'papier', linie: 1.6 }, pappe, rand, [kreis(0.62, 18).map(([x, y]): P2 => [x + 0.9, y + 0.25]).reverse()]));
  k.bei(lage(-3.23, 1.23, -0.4, R, R), () => k.drehkoerper([[0.62, 0], [0.84, 0], [0.84, 0.08], [0.72, 0.13], [0.62, 0.1]], n * 2, papp(GOLD, 1.2), 0.4));
  // Hinten das Tor ins Freie: ein großer Ring, zur Flugrichtung gekippt.
  k.bei(lage(0, WURMHIN.y * 2.9, WURMHIN.z * 2.9, 0, Math.atan2(WURMHIN.z, WURMHIN.y)), () => k.stueck(() => { k.drehkoerper([[1.95, -0.22], [2.4, -0.22], [2.45, 0], [2.4, 0.22], [1.95, 0.22], [1.95, -0.22]], n * 3, pappe, 0.6); for (let i = 0; i < 12; i++) { const w = (i / 12) * RUND; k.bei(lage(Math.cos(w) * 2.18, 0.235, Math.sin(w) * 2.18, 0, -R), () => k.blatt(kreis(0.08, 8), { farbe: i % 2 ? '#ffe08a' : '#8fe0f0', linie: 0.9, licht: [0.7, 0.9] })); } }));
  // Ein Schlauch, ein Werkzeugbrett und ein Zettel mit Pfeil nach unten: So steht es auch ohne Worte da.
  k.schlauch([[-3.1, 2.4, 2.2], [-2.5, 2, 1.2], [-2.7, 0.6, 0.4], [-1.5, -0.3, 0.2]], 0.09, 6, papp('#dba63c', 1.1));
  k.bei(lage(-3.235, 1.5, 1.35, R, 0, 0.05), () => { k.blatt(kasten(0.9, 1.1), { farbe: FARBE.creme, linie: 1.3 }, [], 0.02); k.zug([[0, 0.36], [0, -0.2]], ROT, 6, 0.03); k.zug([[-0.2, 0], [0, -0.26], [0.2, 0]], ROT, 6, 0.03); k.zug(kreis(0.13, 12).map(([x, y]): P2 => [x, y - 0.4]), '#5f97a8', 5, 0.03, true); });
}
const alarm = (k: Bastler, n: number): void => { for (const s of [-1, 1]) k.bei(lage(s * 2.2, 2.9, -0.8), () => k.stueck(() => { k.drehkoerper([[0.16, 0.26], [0.16, 0.34]], n, ZINK); k.kugel(0.2, n, { farbe: '#ff4a35', linie: 1.2, licht: [0.95, 0.95] }, 0.26); })); };

// ---------------------------------------------------------------- Das Taschentuch

/** Ein quadratisches Tuch, das sich bläht; die Ecken hängen. Der Ursprung ist dort, wo die Leinen zusammenlaufen. */
const TUCHHOCH = 2.5;
function tuch(k: Bastler, n: number): void {
  const teile = n * 4, ring = (r: number, y: number, haengt: number, eckig: number): P3[] => Array.from({ length: teile }, (_, i) => { const w = (-i / teile) * RUND, c = Math.cos(w), s = Math.sin(w), q = 1 / (Math.abs(c) ** eckig + Math.abs(s) ** eckig) ** (1 / eckig), ecke = (q - 1) / (Math.SQRT2 - 1); return [c * q * r, y - haengt * ecke, s * q * r]; });
  const oben = [ring(1.55, 0, 0.42, 9), ring(1.32, 0.5, 0.2, 6), ring(0.85, 0.86, 0.06, 4), ring(0.34, 1.02, 0, 2), ring(0, 1.05, 0, 2)], a: Anstrich = { farbe: '#f7f2ea', muster: 'karo', linie: 1.5 };
  k.bei(lage(0, TUCHHOCH, 0), () => k.stueck(() => { k.haut(oben, a, 0.1); k.haut(oben.map((r) => r.map(([x, y, z]): P3 => [x * 0.985, y - 0.03, z * 0.985])).reverse(), { ...a, farbe: '#e9dfe2', linie: 0 }, 0.1); }));
}
const leinen = (k: Bastler): void => { for (const x of [-1, 1]) for (const z of [-1, 1]) k.schlauch([[0, 0, 0], [x * 1.48, TUCHHOCH - 0.4, z * 1.48]], 0.022, 4, papp('#8a6b4a', 0.7)); };

// ---------------------------------------------------------------- Der kleine Planet

/** Stellt etwas senkrecht auf die Kugel: `w` ist die Himmelsrichtung (0 zur Kamera), `a` wie weit vom höchsten Punkt weg. */
const aufKugel = (w: number, a: number, dreh = 0): Matrix4 => lage(0, -KUGEL, 0, w).multiply(lage(0, 0, 0, 0, a)).multiply(lage(0, KUGEL, 0, dreh));
function baum(k: Bastler, n: number, g: number, farben: readonly [string, string]): void {
  k.stueck(() => { k.schlauch([[0, -0.1, 0], [0.04 * g, 0.5 * g, 0], [0, 0.95 * g, 0]], (t) => mische(0.13, 0.07, t) * g, 6, papp('#8d6748', 1.2)); for (const [x, y, z, r] of [[0, 1.3, 0, 0.48], [0.34, 1.12, 0.1, 0.32], [-0.33, 1.16, 0.04, 0.34], [0.06, 1.66, -0.05, 0.3]] as const) k.bei(lage(x * g, y * g, z * g), () => k.kugel(r * g, n, { farbe: farben[x > 0 ? 1 : 0], muster: 'flausch', linie: 1.3 })); });
}
function huette(k: Bastler, n: number): void {
  k.stueck(() => {
    k.bei(lage(0, -0.12, 0), () => k.quader(1.3, 0.92, 1.05, { farbe: '#f3e3c0', muster: 'papier', linie: 1.4 }));
    for (const s of [-1, 1]) k.bei(lage(s * 0.36, 1.08, 0, 0, 0, -s * 0.78), () => k.quader(1.12, 0.09, 1.34, papp('#c2604f', 1.3)));
    for (const s of [-1, 1]) k.bei(lage(0, 0.79, s * 0.53, s > 0 ? 0 : Math.PI), () => k.blatt([[-0.65, 0], [0.65, 0], [0, 0.64]], { farbe: '#f3e3c0', muster: 'papier', linie: 1.2 }));
    k.bei(lage(0.22, 0, 0.53), () => { k.blatt([[-0.17, -0.05], [0.17, -0.05], [0.17, 0.52], [0, 0.62], [-0.17, 0.52]], papp('#8d6748', 1.1), [], 0.01); k.blatt(kreis(0.025, 6).map(([x, y]): P2 => [x + 0.1, y + 0.26]), { farbe: GOLD }, [], 0.018); });
    k.bei(lage(-0.3, 0.42, 0.54), () => { k.blatt(kasten(0.34, 0.32), { farbe: '#ffe08a', linie: 1.2, licht: [0.8, 0.9] }); k.zug([[-0.17, 0], [0.17, 0]], '#8d6748', 2); k.zug([[0, -0.16], [0, 0.16]], '#8d6748', 2); });
    k.bei(lage(-0.42, 1.1, -0.2), () => k.drehkoerper([[0.11, 0], [0.11, 0.55], [0.15, 0.55], [0.15, 0.64], [0, 0.64]], n, papp('#a5635a', 1.1)));
  });
  for (const [x, y, r] of [[-0.4, 1.95, 0.13], [-0.28, 2.25, 0.18], [-0.38, 2.62, 0.24]] as const) k.bei(lage(x, y, -0.2), () => k.kugel(r, 8, { farbe: '#fffdf6', linie: 1, licht: [0.2, 0.3] }));
}
function planetchen(k: Bastler, n: number, fein: boolean): void {
  const z = wuerfel(925), eck = fein ? 44 : 28;
  k.bei(lage(0, -KUGEL, 0), () => {
    k.kugel(KUGEL, eck, { farbe: '#9ecb72', muster: 'stift', gross: 3, linie: 1.6 });
    // Links ist schon Nacht, dazwischen ein Streifen Dämmerung. Jede Kappe liegt ein wenig über der darunter.
    for (const [grad, hoch, farbe] of [[1.3, 0.035, '#7ba873'], [1.16, 0.07, '#4f7d78'], [0.98, 0.105, '#395f70']] as const) k.bei(lage(0, 0, 0, 0, 0, R + 0.16), () => k.drehkoerper(Array.from({ length: 9 }, (_, i): P2 => { const w = grad * (1 - i / 8); return [Math.sin(w) * (KUGEL + hoch), Math.cos(w) * (KUGEL + hoch)]; }), eck, { farbe, muster: 'stift', gross: 3, linie: 0 }, 0));
  });
  // Der Bach läuft einmal halb um den Planeten.
  const bach = Array.from({ length: 19 }, (_, i): P3 => { const u = i / 18, w = mische(2.5, 0.72, u), a = mische(1.7, 1.75, u) - 1.12 * Math.sin(u * Math.PI), p = new Vector3().setFromMatrixPosition(aufKugel(w + 0.12 * Math.sin(u * 15), a)); return [p.x, p.y, p.z]; });
  const gesenkt = (um: number): P3[] => bach.map(([x, y, q]) => { const l = Math.hypot(x, y + KUGEL, q), f = (l - um) / l; return [x * f, (y + KUGEL) * f - KUGEL, q * f]; });
  k.schlauch(gesenkt(0.2), 0.32, 8, { farbe: '#d9c998', muster: 'stift', linie: 1 }); k.schlauch(gesenkt(0.1), 0.24, 8, { farbe: '#7cc4de', muster: 'stift', linie: 1.1, licht: [0.15, 0.2] });
  k.bei(aufKugel(-2.2, 0.5, 2.5), () => k.bei(new Matrix4().makeScale(1.15, 1.15, 1.15), () => huette(k, n)));
  for (const [w, a, g, f] of [[2.55, 0.5, 1.25, ['#6f9f63', '#8dbb78']], [1.25, 0.95, 1, ['#dba63c', '#e7c065']], [1.9, 0.98, 1.3, ['#5e9258', '#7fae66']], [-1.2, 1.02, 1.15, ['#33584f', '#3f6a5a']], [-1.75, 1.2, 0.9, ['#2f5250', '#3b6460']], [3.1, 0.95, 1.5, ['#5e9258', '#7fae66']], [0.9, 1.4, 0.8, ['#7fae66', '#9dc06a']]] as const) k.bei(aufKugel(w, a), () => baum(k, n, g, f));
  // Halme, Blumen und Steine, oben dicht, damit man sieht, wie schnell der Boden wegkippt.
  for (let i = 0; i < (fein ? 46 : 24); i++) { const w = i * 2.4, a = 0.17 + 0.95 * Math.sqrt((i + 0.5) / (fein ? 46 : 24)); k.bei(aufKugel(w, a, z() * 6), () => k.stueck(() => { for (const s of [-1, 0, 1]) k.blatt([[s * 0.05 - 0.028, -0.03], [s * 0.05 + 0.028, -0.03], [s * 0.11, 0.17 + z() * 0.1]], { farbe: Math.sin(w) * Math.sin(a) < -0.35 ? '#345a55' : s ? '#6f9f4f' : '#86b85c', linie: 0.8 }); })); }
  for (let i = 0; i < 11; i++) k.bei(aufKugel(i * 1.9 + 0.4, 0.26 + (i % 5) * 0.14), () => k.stueck(() => { k.schlauch([[0, -0.03, 0], [0, 0.24, 0]], 0.014, 4, papp('#6f9f4f', 0.6)); k.bei(lage(0, 0.25, 0, 0, -0.5), () => { for (let j = 0; j < 5; j++) k.blatt(kreis(0.055, 7).map(([x, y]): P2 => [x + Math.cos(j * 1.257) * 0.07, y + Math.sin(j * 1.257) * 0.07]), { farbe: ['#fffdf6', '#f0a3b4', '#ffd76a'][i % 3]!, linie: 0.6 }, [], j * 0.002); k.blatt(kreis(0.04, 7), { farbe: '#dba63c', linie: 0.5 }, [], 0.014); }); }));
}

// ---------------------------------------------------------------- Der Raum am Himmel

/** Mitte und Halbmesser der Linse, durch die man ihn sieht. */
const LINSE = { x: 0, y: 10.6, z: -27, r: 17 } as const;
/** Wie eine Linse: In der Mitte ist alles größer, und gerade Linien biegen sich zum Rand hin. */
const gewoelbt = (p: readonly P2[]): P2[] => p.flatMap(([x, y], i): P2[] => { const [u, v] = p[(i + 1) % p.length]!, teile = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / 2.2)); return Array.from({ length: teile }, (_, j): P2 => { const a = mische(x, u, j / teile), b = mische(y, v, j / teile), f = 1.16 - 0.3 * ((a * a + b * b) / (LINSE.r * LINSE.r)); return [a * f, b * f]; }); });
const eck = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function raum(k: Bastler): void {
  let z = 0; const flach = (p: readonly P2[], a: Anstrich): void => { k.blatt(gewoelbt(p), a, [], (z += 0.05)); }, { r } = LINSE;
  k.bei(lage(0, 0, -0.4), () => k.fleck(FLECK.schein, r * 1.3, r * 1.3, '#a9e4ff', 0.9, 0.9));
  k.blatt(kreis(r, 56), { farbe: '#8d7cf0', linie: 0, licht: [0.5, 0.5] }, [], -0.16); k.blatt(kreis(r - 0.35, 56), { farbe: '#bff0ff', linie: 0, licht: [0.6, 0.6] }, [], -0.1); k.blatt(kreis(r - 0.7, 56), { farbe: '#efd9ad', linie: 1.6, licht: [0.25, 0.25] }, [], -0.04);
  const matt = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', gross: 3, linie, licht: [0.18, 0.18] });
  flach(eck(-11.8, -10.5, 11.8, -6.4), matt('#b98a55')); for (const y of [-7.6, -9]) flach(eck(-11.6, y, 11.6, y + 0.1), { farbe: '#8d6748', linie: 0 });
  // Links und rechts die Becken auf ihren Tischen: Wüste, Pilzwald und das Wasser.
  for (const [x0, y0, x1, y1, grund, luft, gruen] of [[-13, -2.6, -7.2, 2.2, '#dcb766', '#cfe6df', '#7fae66'], [-11.4, 4, -6.4, 8.6, '#7a5a3c', '#b8d8c4', '#5e9258'], [7, -3.4, 13, 3.6, '#e2cf9c', '#4aa6c4', '#3f8f86'], [6.4, 5.2, 11, 9, '#8d6748', '#d8e4c8', '#8dbb78']] as const) {
    flach(eck(x0 - 0.35, y0 - 0.9, x1 + 0.35, y0), matt('#8d6748')); flach(eck(x0, y0, x1, y1), matt(luft, 1.6)); flach(eck(x0 + 0.1, y0 + 0.1, x1 - 0.1, y0 + 1.1), matt(grund, 0));
    for (const [u, h] of [[0.25, 1.7], [0.5, 2.6], [0.72, 1.4]] as const) { const x = mische(x0, x1, u); flach([[x - 0.5, y0 + 0.9], [x + 0.5, y0 + 0.9], [x + 0.62, y0 + 0.9 + h * 0.6], [x + 0.1, y0 + 0.9 + h], [x - 0.5, y0 + 0.9 + h * 0.7]], matt(gruen, 0.9)); }
    flach([[x0 + 0.5, y1 - 1.9], [x0 + 0.9, y1 - 1.9], [x0 + 1.9, y1 - 0.4], [x0 + 1.5, y1 - 0.4]], { farbe: FARBE.weiss, linie: 0, licht: [0.5, 0.5] });
  }
  flach([[-2.6, 12.2], [2.6, 12.2], [1, 13.6], [-1, 13.6]], matt('#c2604f')); flach([[-1.6, 11.7], [1.6, 11.7], [1.6, 12.2], [-1.6, 12.2]], { farbe: '#fff3c4', linie: 0, licht: [0.9, 0.9] });
}
/** Der Rahmen aus Messing, in dem die Scheibe steckt. Er liegt vor dem Alien: Es drückt von draußen dagegen. */
function rahmen(k: Bastler): void { const a: Anstrich = { farbe: GOLD, muster: 'stift', linie: 1.5, licht: [0.25, 0.25] }, f = (p: readonly P2[], z: number): void => k.blatt(gewoelbt(p), a, [], z); for (const s of [-1, 1]) { f(s < 0 ? eck(-12.1, -9.9, -11.2, 10.2) : eck(11.2, -9.9, 12.1, 10.2), 0); f(s < 0 ? eck(-12.3, -10.8, 12.3, -9.9) : eck(-12.3, 10.2, 12.3, 11.1), 0.05); } }
const haut = (farbe: string, linie = 1.8): Anstrich => ({ farbe, muster: 'flausch', gross: 3, linie, licht: [0.2, 0.2] });
const oval = (b: number, h: number, teile = 30): P2[] => kreis(1, teile).map(([x, y]): P2 => [x * b, y * h]);
function gesicht(k: Bastler): void {
  // Ein breiter Kiesel. Die Schnauze liegt platt an der Scheibe, darum ist sie dort heller.
  for (const s of [-1, 1]) { k.zug([[s * 2.4, 4.2], [s * 3.1, 6], [s * 4.1, 7.1]], '#5d2545', 20, -0.12); k.blatt(oval(0.62, 0.62, 16).map(([x, y]): P2 => [x + s * 4.2, y + 7.3]), { farbe: '#dba63c', linie: 1.5, licht: [0.6, 0.6] }, [], -0.08); }
  k.blatt(kreis(1, 44).map(([x, y]): P2 => [Math.sign(x) * Math.abs(x) ** 0.86 * 7.4, Math.sign(y) * Math.abs(y) ** 0.86 * (y > 0 ? 4.9 : 4.4)]), haut('#7a3358', 2.2));
  for (const [x, y, r] of [[-4.6, 3, 0.55], [-3.5, 3.9, 0.35], [4.9, 2.7, 0.5], [5.7, 1.5, 0.3], [0.3, 4, 0.42]] as const) k.blatt(oval(r, r * 0.8, 12).map(([a, b]): P2 => [a + x, b + y]), haut('#bb7d99', 0), [], 0.04);
  k.blatt(oval(3.6, 1.9).map(([x, y]): P2 => [x, y - 1.7]), haut('#a65c80', 0), [], 0.06); k.blatt(oval(2.7, 1.25).map(([x, y]): P2 => [x, y - 1.55]), haut('#c98aa8', 0), [], 0.1);
  for (const s of [-1, 1]) { k.blatt(oval(1.1, 0.75, 18).map(([x, y]): P2 => [x + s * 5.1, y - 1.5]), haut('#d0707a', 0), [], 0.08); k.blatt(oval(0.17, 0.26, 10).map(([x, y]): P2 => [x + s * 0.45, y - 0.9]), { farbe: '#5d2545', linie: 0 }, [], 0.15); }
  // Der Mund zieht nach unten, die Unterlippe klebt am Glas.
  k.blatt([[-1.3, -3.35], [0, -3.1], [1.3, -3.35], [2.5, -3.25], [1.5, -2.75], [0, -2.5], [-1.5, -2.75], [-2.5, -3.25]], { farbe: '#3b1830', linie: 1.4 }, [], 0.16); k.blatt(oval(1.15, 0.28, 16).map(([x, y]): P2 => [x, y - 3.45]), haut('#c98aa8', 1), [], 0.18);
  for (const s of [-1, 1]) k.blatt(oval(1.85, 1.95).map(([x, y]): P2 => [x + s * 2.75, y + 1.15]), { farbe: '#fbf7ec', linie: 2, licht: [0.45, 0.45] }, [], 0.2);
}
/** Die Pupillen schauen herunter; die Lider hängen außen und machen es traurig. */
const pupillen = (k: Bastler): void => { for (const s of [-1, 1]) { k.blatt(oval(0.95, 1.05, 22).map(([x, y]): P2 => [x + s * 2.6, y + 1.05]), { farbe: FARBE.tinte, linie: 0 }, [], 0.27); k.blatt(oval(0.32, 0.36, 12).map(([x, y]): P2 => [x + s * 2.6 - 0.32, y + 1.5]), { farbe: FARBE.weiss, linie: 0, licht: [0.8, 0.8] }, [], 0.32); } };
const lider = (k: Bastler): void => { for (const s of [-1, 1]) { const bogen = Array.from({ length: 13 }, (_, i): P2 => { const w = (i / 12) * Math.PI; return [Math.cos(w) * 1.98 + s * 2.75, Math.sin(w) * 2.08 + 1.15]; }), kante: P2[] = [[s * 2.75 - 1.98, s < 0 ? 1.25 : 2.35], [s * 2.75 + 1.98, s < 0 ? 2.35 : 1.25]]; k.blatt([...bogen.filter(([, y]) => y > 1.9), kante[0]!, kante[1]!], haut('#5d2545', 1.7), [], 0.4); } };
/** Eine Hand, platt an der Scheibe: vier Finger mit hellen Kuppen. */
function pranke(k: Bastler, s: number): void {
  const a = haut('#7a3358', 1.8), hell2 = haut('#c98aa8', 0);
  for (const [w, l] of [[-0.62, 2.6], [-0.2, 3.1], [0.22, 3], [0.78, 2.3]] as const) k.bei(lage(0, 0, 0, 0, 0, w * s), () => { k.blatt([[-0.42, 0], [0.42, 0], [0.5, l - 0.5], [0.66, l], [0.45, l + 0.5], [0, l + 0.66], [-0.45, l + 0.5], [-0.66, l], [-0.5, l - 0.5]], a, [], 0.02 * (w + 2)); k.blatt(oval(0.46, 0.44, 14).map(([x, y]): P2 => [x, y + l]), hell2, [], 0.1); });
  k.blatt(oval(1.25, 1.15, 20), a, [], 0.08); k.blatt(oval(0.8, 0.72, 16), hell2, [], 0.13);
}
const hauch = (k: Bastler): void => k.fleck(FLECK.dampf, 3.4, 1.7, '#f4fbff', 0.5, 0.5);

// ---------------------------------------------------------------- Zusammen

export interface Wurmkulisse { gruppe: Group; stelle: (b: Wurmbild | null, t: number) => void; entsorgen: () => void }
const TUNNEL: readonly P3[] = [[0, 0, 6], [0, 0, -4], [0.9, 0.5, -14], [-1.6, 0.9, -26], [-0.6, -2, -38], [1.5, -3, -50]], TUNNELLANG = 57;

export function baueWurmkulisse({ guete }: Bauart): Wurmkulisse {
  const k = new Bastler(), gruppe = new Group(), fein = guete !== 'niedrig', n = fein ? 12 : 8, neu = (name: string, bau: () => void): Bone => { const b = k.gelenk(`wurm-${name}`); k.an(b, bau); return b; }, { x, y, z } = WURMSTUDIO;
  gruppe.name = 'wurmkulisse';
  const g = {
    schleuse: neu('schleuse', () => schleuse(k, n)), alarm: neu('alarm', () => alarm(k, n)), huelle: neu('kapsel', () => huelle(k, n)), luke: neu('luke', () => luke(k, n)), knopf: neu('knopf', () => knopf(k, n)), tuch: neu('tuch', () => tuch(k, n)), leinen: neu('leinen', () => leinen(k)),
    planet: neu('planet', () => planetchen(k, n, fein)), raum: neu('raum', () => raum(k)), rahmen: neu('rahmen', () => rahmen(k)), gesicht: neu('gesicht', () => gesicht(k)), pupillen: neu('pupillen', () => pupillen(k)), lider: neu('lider', () => lider(k)), links: neu('links', () => pranke(k, 1)), rechts: neu('rechts', () => pranke(k, -1)), hauch: neu('hauch', () => hauch(k)),
  }, alle = Object.values(g);
  const eigen = new Group(); eigen.position.set(x, y, z); gruppe.add(eigen);
  const fertig = k.fertig(eigen, guete, fein ? 0.6 : 0.9);
  const wirbel = strudelstoff(), wand = tunnelstoff(TUNNELLANG), luft = himmelstoff(), glut = glutstoff();
  const strudel = new Mesh(new CircleGeometry(1, 40), wirbel), tunnel = new Mesh(new TubeGeometry(new CatmullRomCurve3(TUNNEL.map((p) => new Vector3(...p))), fein ? 60 : 36, 2.7, fein ? 28 : 18), wand), himmel = new Mesh(new SphereGeometry(110, 24, 16), luft);
  // Die Glut liegt unten eng am Schild und wird nach hinten weiter.
  const mantel = new Mesh(new LatheGeometry([[0.05, -1.5], [0.7, -1.42], [1.15, -1.1], [1.42, -0.6], [1.5, 0.2], [1.42, 1.3], [1.15, 2.6], [0.8, 4.2]].map(([a, b]) => new Vector2(a, b)), fein ? 26 : 16), glut);
  for (const m of [strudel, tunnel, himmel, mantel]) { m.frustumCulled = false; m.matrixAutoUpdate = false; }
  // Der Strudel auf dem Glas steht im Haus, alles andere in der Kulisse.
  himmel.renderOrder = -5; strudel.renderOrder = 5; mantel.renderOrder = 5;
  eigen.add(tunnel, himmel, mantel); gruppe.add(strudel);
  gruppe.visible = false;
  let bilder: Texture[] = [];
  const s = new Matrix4(), ort = ({ x: a, y: b, z: c, gier = 0, neigt = 0, rollt = 0 }: Teil): Matrix4 => lage(a, b, c, gier, neigt, rollt), SCHARNIER = { x: -0.7, z: 0.9 } as const;
  return {
    gruppe,
    stelle(b, t) {
      gruppe.visible = b !== null;
      if (!b) return;
      if (bilder.length === 0) bilder = ladePlaneten(luft);
      const weg = new Set<Bone>(alle), setze = (bone: Bone, m: Matrix4): void => { bone.matrix.copy(m); weg.delete(bone); };
      tunnel.visible = b.ort === 'tunnel'; himmel.visible = b.ort !== 'glas' && b.ort !== 'tunnel'; eigen.visible = b.ort !== 'glas';
      wand.uniforms.uZeit!.value = t; wand.uniforms.uHell!.value = b.hell;
      const u = luft.uniforms;
      u.uZeit!.value = t; u.uTag!.value = b.ort === 'wiese' ? 1 : 0; (u.uAuge!.value as Vector3).set(b.auge.x, b.auge.y, b.auge.z); u.uWolken!.value = b.wolken; u.uDreht!.value = 1.9 + t * 0.05;
      if (b.ort === 'sturz') (u.uVoran!.value as Vector3).set(0, -0.72, -0.69).normalize();
      strudel.visible = b.strudel !== null && b.strudel.auf > 0.01;
      if (b.strudel) { const im = b.ort === 'glas' ? 0 : 1, w = b.strudel.gross ?? 1; strudel.matrix.copy(ort({ ...b.strudel, x: b.strudel.x + im * x, y: b.strudel.y + im * y, z: b.strudel.z + im * z })).multiply(s.makeScale(w, w, w)); wirbel.uniforms.uZeit!.value = t; wirbel.uniforms.uAuf!.value = b.strudel.auf; wirbel.uniforms.uBlitz!.value = b.strudel.blitz; }
      if (b.ort === 'schleuse') { setze(g.schleuse, s.identity()); if (b.alarm > 0.5) setze(g.alarm, s.identity()); }
      const c = b.kapsel;
      mantel.visible = c !== null && c.glut > 0.01;
      if (c) {
        const m = ort(c);
        setze(g.huelle, m); setze(g.knopf, m.clone().multiply(lage(KNOPF.x, KNOPF.y - 0.045 * c.knopf, KNOPF.z)));
        if (c.luke !== null) setze(g.luke, m.clone().multiply(lage(SCHARNIER.x, 0, SCHARNIER.z, -2.1 * c.luke)).multiply(lage(-SCHARNIER.x, 0, -SCHARNIER.z)));
        mantel.matrix.copy(m); glut.uniforms.uZeit!.value = t; glut.uniforms.uGlut!.value = c.glut;
      }
      if (b.schirm && b.schirm.auf > 0) {
        const { auf, faellt } = b.schirm, m = ort(b.schirm);
        // Gespannt hängt es an vier Leinen; danach sinkt es zusammen und liegt im Gras.
        setze(g.tuch, m.clone().multiply(lage(0, TUCHHOCH * (1 - faellt), 0)).multiply(s.makeScale(auf * (1 - 0.25 * faellt), mische(1.5, 1, auf) * (1 - 0.72 * faellt), auf * (1 - 0.2 * faellt))).multiply(lage(0, -TUCHHOCH, 0)));
        if (faellt < 0.25) setze(g.leinen, m.clone().multiply(s.makeScale(auf, 1, auf)));
      }
      if (b.ort === 'wiese') setze(g.planet, s.identity());
      if (b.alien) {
        const { kommt, platt, blick } = b.alien, da = lage(LINSE.x, LINSE.y, LINSE.z), kopf = da.clone().multiply(lage(0.25 * Math.sin(t * 1.4), 0.5 - 0.9 * platt - 5 * (1 - kommt), 1.2, 0, 0, 0.05 * Math.sin(t * 1.1))).multiply(s.makeScale(1 + 0.07 * platt, 1 - 0.05 * platt, 1));
        setze(g.raum, da); setze(g.rahmen, da.clone().multiply(lage(0, 0, 3)));
        setze(g.gesicht, kopf); setze(g.lider, kopf.clone().multiply(lage(0, -0.25 * platt, 0))); setze(g.pupillen, kopf.clone().multiply(lage(0.18 * Math.sin(t * 2) * (1 - blick), -0.75 * blick, 0)));
        // Die Hände rutschen langsam herunter: Da kommt es nicht durch.
        for (const [bone, seite] of [[g.links, -1], [g.rechts, 1]] as const) setze(bone, da.clone().multiply(lage(seite * 8.3, 1.3 - 1.1 * platt - 6 * (1 - kommt) - (seite > 0 ? 0.3 : 0), 2, 0, 0, seite * -0.12)));
        if (platt > 0.3) setze(g.hauch, kopf.clone().multiply(lage(0, -3.1, 0.6)).multiply(s.makeScale(0.6 + 0.4 * platt, 0.6 + 0.4 * platt, 1)));
      }
      for (const e of weg) e.matrix.copy(LEER);
      fertig.uniformen.uZeit.value = t;
      fertig.verstecke(weg);
    },
    entsorgen() { fertig.entsorgen(); for (const m of [strudel, tunnel, himmel, mantel]) m.geometry.dispose(); for (const m of [wirbel, wand, luft, glut]) m.dispose(); for (const b of bilder) b.dispose(); gruppe.removeFromParent(); },
  };
}
