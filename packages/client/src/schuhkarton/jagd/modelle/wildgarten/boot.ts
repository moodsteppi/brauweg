/**
 * Das Papierboot am Steg: aus einer Schatzkarte gefaltet, mit einer Briefmarke als Segel und zwei Streichhölzern als Rudern. Der Bug zeigt nach +z, der Ursprung liegt auf dem
 * Wasser. Das andere Papierboot des Spiels (flucht/requisiten.ts) ist aus Zeitung und hat kein Segel.
 */
import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis } from '../formen';

type P3 = [number, number, number];
const R = Math.PI / 2, RUND = Math.PI * 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
/** Hier sitzt man: so hoch und so weit hinter der Mitte. */
export const BOOTSITZ = { y: 0.2, z: -0.3 } as const;
/** Hier hinten steht der Mast, damit man von vorn sieht, wer davor sitzt, und so groß ist die Marke daran. */
const MAST = { z: -0.58, hoch: 2.5 } as const, MARKE = { b: 1.36, h: 1.5 } as const;

/** Der gezähnte Rand einer Briefmarke. */
function markenrand(b: number, h: number, je: number): P2[] {
  const p: P2[] = [], ecken: P2[] = [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
  ecken.forEach(([x, y], i) => { const [u, v] = ecken[(i + 1) % 4]!, l = Math.hypot(u - x, v - y), nx = (v - y) / l, ny = -(u - x) / l; for (let j = 0; j < je; j++) for (const [t, r] of [[0.15, 0], [0.5, -0.062], [0.85, 0]] as const) { const w = (j + t) / je; p.push([x + (u - x) * w + nx * r, y + (v - y) * w + ny * r]); } });
  return p;
}
/** Die Marke: ein Alien im Profil, 5 Kronen, einmal gestempelt. Zeichenebene, Mitte im Ursprung, von beiden Seiten. */
function marke(k: Bastler): void {
  const { b, h } = MARKE, rand = markenrand(b, h, 7);
  k.blatt(rand, { farbe: '#fffaf0', muster: 'papier', linie: 1.4 }, [], 0.012); k.blatt(rand, { farbe: '#efe6d2', muster: 'papier', linie: 1.2 }, [], -0.012, true);
  for (const s of [1, -1]) k.bei(lage(0, 0, s * 0.018, s > 0 ? 0 : Math.PI), () => {
    k.blatt(kasten(b * 0.8, h * 0.8), { farbe: '#e8674a', muster: 'stift', linie: 1 });
    k.blatt(kreis(0.34, 16).map(([x, y]): P2 => [x, y * 1.05 - 0.02]), { farbe: '#fbd98a', linie: 0 }, [], 0.004);
    k.blatt([[-0.3, -0.58], [0.3, -0.58], [0.2, -0.3], [-0.2, -0.3]], papp('#7a3358', 1), [], 0.008);
    k.blatt(kreis(0.25, 14).map(([x, y]): P2 => [x, y * 0.92 - 0.1]), papp('#9d6bb0', 1.2), [], 0.012);
    for (const x of [-0.1, 0.11]) { k.blatt(kreis(0.078, 10).map(([u, v]): P2 => [u + x, v - 0.07]), { farbe: '#ffffff', linie: 0.8 }, [], 0.018); k.blatt(kreis(0.034, 7).map(([u, v]): P2 => [u + x + 0.015, v - 0.075]), { farbe: FARBE.tinte }, [], 0.024); }
    k.zug([[-0.09, -0.2], [0, -0.245], [0.1, -0.2]], FARBE.tinte, 3, 0.024);
    for (const x of [-1, 1]) { k.zug([[x * 0.1, 0.1], [x * 0.18, 0.28]], '#7a4a8c', 3.4, 0.016); k.blatt(kreis(0.045, 7).map(([u, v]): P2 => [u + x * 0.19, v + 0.31]), { farbe: '#f0c04a', linie: 0.8 }, [], 0.02); }
    k.zug([[0.44, 0.5], [0.34, 0.5], [0.33, 0.4], [0.41, 0.41], [0.42, 0.32], [0.33, 0.31]], '#fffaf0', 3.6, 0.008);
    // Der Stempel geht über die Ecke, wie immer.
    for (const r of [0.3, 0.23]) k.zug(Array.from({ length: 13 }, (_, i): P2 => { const w = 1.3 + (i / 12) * 3.4; return [0.42 + Math.cos(w) * r, 0.42 + Math.sin(w) * r]; }), '#3d3a52', 1.8, 0.028);
  });
}

export function bauePapierboot(k: Bastler, fein: boolean): void {
  // Ein Ring in Bootsform: spitz an den Enden, in der Mitte am breitesten.
  const ring = (lang: number, breit: number, y: number, ende = y): P3[] => Array.from({ length: 14 }, (_, j): P3 => { const w = -(j / 14) * RUND, c = Math.cos(w), s = Math.sin(w), z = Math.sign(s) * (1 - (1 - Math.abs(s)) ** 1.15); return [Math.sign(c) * Math.abs(c) ** 1.35 * breit, y + (ende - y) * Math.abs(z) ** 2.4, z * lang]; });
  const aussen: Anstrich = { farbe: '#f4dfae', muster: 'papier', linie: 1.7 }, innen: Anstrich = { farbe: '#fff6e2', muster: 'papier', linie: 1.1 };
  k.haut([ring(0, 0, -0.06), ring(0.95, 0.4, -0.08), ring(1.72, 0.84, 0.52, 0.94)], aussen, 0.75);
  // Der umgeschlagene Rand: außen noch einmal ein Streifen, in der Farbe der Rückseite.
  k.haut([ring(1.5, 0.74, 0.3, 0.6), ring(1.77, 0.89, 0.54, 0.97), ring(1.7, 0.83, 0.55, 0.95)], { farbe: '#e8674a', muster: 'stift', linie: 1.3 }, 0.5);
  k.haut([ring(1.7, 0.83, 0.55, 0.95), ring(0.98, 0.42, 0.08), ring(0, 0, 0.08)], innen, 0.5);
  // Die Karte auf beiden Seiten: gestrichelt um die Insel herum bis zum Kreuz.
  for (const s of [-1, 1]) k.bei(lage(s * 0.6, 0.06, 0, s * R, 0, 0), () => k.bei(lage(0, 0, 0, 0, 0.62), () => {
    for (let i = 0; i < (fein ? 7 : 5); i++) { const x = -0.8 + i * 0.17; k.zug([[x, 0.02 + 0.08 * Math.sin(i * 1.4)], [x + 0.09, 0.02 + 0.08 * Math.sin(i * 1.4 + 0.75)]], '#7a5a3c', 3.4, 0.03); }
    k.zug([[0.42, -0.06], [0.58, 0.1]], '#c8313c', 5, 0.03); k.zug([[0.58, -0.06], [0.42, 0.1]], '#c8313c', 5, 0.03);
    k.bogen(-0.3, -0.12, 0.09, '#5f97a8', 2.4, 0.2, 2.8, 6);
  }));
  // Der Mast ist ein Zahnstocher; oben weht ein Fähnchen.
  k.schlauch([[0, 0.04, MAST.z], [0, MAST.hoch, MAST.z]], 0.042, 6, { farbe: '#e2b777', muster: 'dielen', linie: 1.2 });
  k.bei(lage(0, MAST.hoch, MAST.z), () => k.drehkoerper([[0.042, 0], [0, 0.16]], 6, { farbe: '#e2b777', linie: 1 }));
  k.bei(lage(0, 1.5, MAST.z + 0.05, 0, -0.06, 0.05), () => marke(k));
  k.bei(lage(0, MAST.hoch - 0.08, MAST.z, -R - 0.3), () => { const f: P2[] = [[0.02, -0.1], [0.5, 0], [0.02, 0.1]]; k.blatt(f, { farbe: '#3f9aa3', muster: 'stoff', linie: 1.2 }); k.blatt(f, { farbe: '#3f9aa3', linie: 0 }, [], -0.01, true); });
  // Zwei Streichhölzer liegen quer über dem Rand.
  for (const s of [-1, 1]) k.bei(lage(s * 0.62, 0.62, 0.5, s * -0.5, 0, s * -0.42), () => { k.bei(lage(s * 0.42, 0, 0), () => k.quader(1.3, 0.07, 0.07, { farbe: '#ecd6a4', muster: 'dielen', linie: 1.1 })); k.bei(lage(s * 1.08, 0.035, 0), () => k.kugel(0.085, 7, papp('#c8313c', 1.1), 0.075)); });
  k.bei(amBoden(0, 0.02, 0), () => k.fleck(FLECK.rund, 1.05, 1.9, '#2f6f86', 0.42, 0.4));
}
/** Was es vor sich herschiebt; dreht und wendet sich mit ihm, wird aber nur gezeichnet, wenn es fährt. */
export function bugwelle(k: Bastler): void {
  const schaum: Anstrich = { farbe: '#f4fbfa', muster: 'papier', linie: 1.2, licht: [0.15, 0.2] };
  for (const s of [-1, 1]) {
    // Ein Kamm, der nach hinten flach ausläuft, und darauf Gischt, vorn dicke Flocken und hinten nur noch Tropfen.
    k.haut([[0.05, 1.95, 0.02], [0.4, 1.5, 0.34], [0.8, 0.7, 0.26], [1.12, -0.3, 0.14], [1.4, -1.4, 0.05], [1.6, -2.5, 0.01]].map(([x, z, h]) => { const r: P3[] = [[s * (x! - 0.16), -0.06, z! - 0.05], [s * (x! + 0.02), h!, z!], [s * (x! + 0.24 + h! * 0.4), -0.06, z! + 0.05]]; return s > 0 ? r : r.reverse(); }), { ...schaum, farbe: '#d8eef0' }, 0.4);
    for (const [x, y, z, r] of [[0.16, 0.16, 1.86, 0.12], [0.34, 0.3, 1.6, 0.16], [0.54, 0.34, 1.26, 0.13], [0.7, 0.28, 0.92, 0.11], [0.86, 0.24, 0.52, 0.085], [1.02, 0.18, 0.06, 0.07], [1.16, 0.14, -0.5, 0.055]] as const) k.bei(lage(s * x, y, z), () => k.kugel(r, 6, { ...schaum, linie: 1 }));
  }
}
