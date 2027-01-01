/**
 * Was im großen Terrarium wächst, liegt und steht (Maße: biosphaere.ts im Regelkern). Alles hier bewegt sich nie und gehört deshalb zum Netz vom Schlafzimmer: Es kostet keinen eigenen Zeichenaufruf.
 * Was sich bewegt (Wasser, Nebel, Glas, Ameisen, Glühwürmchen), steht in biosphaerenleben.ts, der Glaskasten der Kreatur und die große Klappe in terrarium.ts.
 *
 * Jeder Felsbrocken, jedes Stück Stamm und jede Laubwolke ist ein Gegenstand für sich: Steht es zwischen Kamera und Figur, wird nur dieses eine durchscheinend (freiblick.ts).
 * Worauf man läuft, liegt genau so hoch wie die Fläche im Kern; was darübersteht oder daneben, ist Zierde und hält niemanden auf.
 */
import { CatmullRomCurve3, Vector3 } from 'three';

import * as KERN from '@brauweg/schuhkarton-kern/jagd/biosphaere';

import { amBoden, type Bastler, FARBE, FLECK, lage, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, type Abteil, type Kanten, type Zufall } from './formen';
import { farn, namensschild, pilz } from './terrarium';
import { eigenmass, TROPFSTELLE as TROPFSTELLE_IM_HAUS } from './terrariummass';

/** Gezeichnet wird im eigenen Maß; ins Zimmer rückt es erst baueBiosphaere. */
const { AMEISENHUEGEL, AMEISENSTRASSE, FELS, GLASHAUS, HOEHLE, KLAPPE, SCHLUPFLOCH, STAMM, TUEMPEL, WASSERFALL } = eigenmass({ ...KERN }), TROPFSTELLE = eigenmass(TROPFSTELLE_IM_HAUS);
/** Als einziger Ort zählt er auch in der Höhe im Haus. */
const AUSGUCK = { ...eigenmass({ ...KERN.AUSGUCK }), y: KERN.AUSGUCK.y - KERN.VERSATZ.y };
const G = GLASHAUS, R = Math.PI / 2;
const RAHMEN: Anstrich = { farbe: '#3b4a5e', muster: 'stift', linie: 1.4 }, MESSING: Anstrich = { farbe: '#d6a545', muster: 'stift', linie: 1.4 }, KORK: Anstrich = { farbe: '#b98a55', muster: 'pappe', linie: 1.5 };
const STEIN: readonly Anstrich[] = ['#746d82', '#665f74', '#827a90'].map((farbe) => ({ farbe, muster: 'papier', linie: 1.3 })), KIESEL: readonly string[] = ['#9aa0a8', '#b3a89a', '#7f8794', '#c0b7a6'];
const MOOS: readonly Anstrich[] = ['#6f8f3f', '#8aa84a', '#59763a'].map((farbe) => ({ farbe, muster: 'flausch', linie: 1.1 }));
const RINDE: Anstrich = { farbe: '#4a362c', muster: 'stift', linie: 1.5, quer: true }, TRITT: Anstrich = { farbe: '#6a4d3b', muster: 'tischholz', linie: 1.4, gross: 0.7 }, TOT: Anstrich = { farbe: '#cdbfa9', muster: 'stift', linie: 1.2 };
const LAUB: readonly Anstrich[] = ['#3f5c37', '#527341', '#698a4b'].map((farbe) => ({ farbe, muster: 'flausch', linie: 1.2 }));
const LEUCHTET: readonly [number, number] = [0.45, 1];

/** Ein kantiger Brocken, der sein Rechteck füllt und oben eben ist: Darauf läuft jemand. Auf „niedrig“ hat er weniger Ecken und keinen Gürtel. */
function brocken(k: Bastler, r: Kanten, von: number, bis: number, a: Anstrich, z: Zufall, fein: boolean, buckel = 0.1): void {
  // Nachbarn stecken ein Stück ineinander. Damit sich dort nichts flackernd abwechselt, endet jede Farbe etwas anders hoch.
  const kuerzer = Math.max(0, STEIN.indexOf(a)) * 0.012, oben = bis - kuerzer, unten = von > 0 ? von + kuerzer : von;
  const n = fein ? 10 : 8, hoch = oben - unten, b = (r.x1 - r.x0) / 2, t = (r.z1 - r.z0) / 2, dreh = z() * 0.6;
  // Fast ein Rechteck, mit gebrochenen Ecken.
  const eck = Array.from({ length: n }, (_, j): readonly [number, number] => { const w = -((j + dreh) / n) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w), g = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2; return [c * g, s * g]; });
  const ring = (y: number, g: number, zackt: number): [number, number, number][] => eck.map(([u, v]) => { const q = z() * zackt; return [u * (b * g + q), y, v * (t * g + q)]; });
  k.stueck(() => k.bei(lage((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), () => k.haut([
    eck.map(() => [0, unten, 0] as const), ring(unten, 0.98, buckel * 0.5), ...(fein ? [ring(unten + hoch * (0.35 + 0.1 * z()), 0.99, buckel)] : []), ring(oben - Math.min(0.24, hoch * 0.3), 0.97, buckel), ring(oben, 0.92, buckel * 0.3), eck.map(() => [0, oben, 0] as const),
  ], a, 0.93)));
}
/** Eine Reihe Brocken längs einer Wand, jeder etwas anders breit. */
function mauer(k: Bastler, r: Kanten, unten: number, oben: number, z: Zufall, fein: boolean): void {
  const laengs = r.x1 - r.x0 > r.z1 - r.z0, lang = laengs ? r.x1 - r.x0 : r.z1 - r.z0, n = Math.max(1, Math.round(lang / (fein ? 1.35 : 2.1))), teile = Array.from({ length: n }, () => 0.75 + 0.5 * z()), summe = teile.reduce((a, b) => a + b, 0);
  let von = laengs ? r.x0 : r.z0;
  for (const [i, teil] of teile.entries()) {
    const bis = von + (teil / summe) * lang;
    brocken(k, laengs ? { ...r, x0: von - 0.05, x1: bis + 0.05 } : { ...r, z0: von - 0.05, z1: bis + 0.05 }, unten, oben, STEIN[(i + Math.floor(z() * 2)) % 3]!, z, fein);
    von = bis;
  }
}
/** Ein Moospolster, das auf `y` liegt. */
function moos(k: Bastler, x: number, y: number, z: number, b: number, t: number, hoch: number, art: number, fein: boolean): void {
  const u = kreis(1, fein ? 11 : 7).map(([a, c], i): P2 => { const g = 1 + 0.1 * Math.sin(i * 2.4 + x * 3); return [(a * b * g) / 2, (c * t * g) / 2]; });
  k.stueck(() => k.bei(lage(x, y, z), () => k.polster(u, fein ? [[1, 0], [0.96, hoch * 0.45], [0.7, hoch * 0.86], [0.3, hoch], [0, hoch]] : [[1, 0], [0.8, hoch * 0.75], [0, hoch]], MOOS[art % 3]!, -1)));
}
function kiesel(k: Bastler, x: number, y: number, z: number, r: number, nr: number, fein: boolean, flach = 0.62): void {
  k.stueck(() => k.bei(lage(x, y + r * flach * 0.5, z, nr * 1.7), () => k.kugel(r, fein ? 7 : 5, { farbe: KIESEL[nr % 4]!, muster: 'papier', linie: 1.1 }, r * flach)));
}
/** Eine flache Laubwolke aus mehreren Tellern, wie man einen Bonsai schneidet: unten dunkel, oben hell. */
function wolke(k: Bastler, x: number, y: number, z: number, r: number, w: Zufall, fein: boolean, teller = fein ? 5 : 3): void {
  const ballen = (u: number, h: number, v: number, g: number, art: number): void => k.bei(lage(u, h, v, w() * 6), () => {
    const um = kreis(1, fein ? 11 : 8).map(([a, b], i): P2 => { const q = g * (i % 2 ? 1.05 : 0.93); return [a * q, b * q]; });
    k.polster(um, (fein ? [[0, 0.02], [0.72, 0], [1, 0.12], [0.93, 0.26], [0.58, 0.42], [0, 0.48]] : [[0, 0.02], [1, 0.1], [0.74, 0.38], [0, 0.48]]).map(([m, n]): readonly [number, number] => [m!, n! * (0.6 + 0.4 * g)]), LAUB[art]!, -1);
  });
  k.stueck(() => k.bei(lage(x, y, z), () => {
    for (let i = 0; i < teller; i++) { const a = (i / teller) * 2 * Math.PI + w() * 0.5; ballen(Math.sin(a) * r * 0.62, (w() - 0.5) * 0.12, Math.cos(a) * r * 0.62, r * (0.46 + 0.12 * w()), i % 2); }
    ballen(0, 0.2, 0, r * 0.62, 2);
  }));
}
function kristall(k: Bastler, x: number, y: number, z: number, hoch: number, farbe: string, neigt: number, dreh = 0): void {
  k.stueck(() => k.bei(lage(x, y, z, dreh), () => {
    for (const [u, v, h, w] of [[0, 0, 1, 0], [0.16, 0.06, 0.62, -0.4], [-0.14, 0.09, 0.5, 0.45]] as const) k.bei(lage(u * hoch, -0.03, v * hoch, 0, neigt * 0.4, neigt + w), () => k.drehkoerper([[0, 0], [hoch * 0.13 * (0.6 + 0.4 * h), 0], [hoch * 0.15 * (0.6 + 0.4 * h), hoch * h * 0.7], [0, hoch * h]], 5, { farbe, linie: 1.2, licht: LEUCHTET }, 0.9));
    k.bei(amBoden(0, 0.03, 0), () => k.fleck(FLECK.schein, hoch * 1.7, hoch * 1.7, farbe, 0.2, 0.55));
  }));
}

/** Was flach auf dem Boden liegt: Erde, Moosflecken, die Straße der Ameisen, das Bett vom Tümpel, der Höhlenboden. */
function grund(k: Bastler, z: Zufall, fein: boolean): void {
  const flach = (y: number, bau: () => void): void => k.bei(amBoden(0, y, 0), bau), rund = (x: number, zz: number, b: number, t: number, n = fein ? 14 : 9): P2[] => kreis(1, n).map(([a, c], i): P2 => { const g = 1 + 0.12 * Math.sin(i * 2.1 + x); return [x + a * b * g, -zz + c * t * g]; });
  flach(0.014, () => k.blatt(alsUmriss({ x0: G.x0 + 0.1, x1: G.x1 - 0.1, z0: G.z0 + 0.1, z1: G.z1 - 0.1 }), { farbe: '#6a4d38', muster: 'papier', gross: 1.6 }));
  // Jede Schicht liegt einen guten Zentimeter über der vorigen, sonst flackert es, wo sie sich überschneiden.
  flach(0.026, () => k.blatt(alsUmriss({ x0: FELS.x0 + 0.2, x1: FELS.x1 - 0.2, z0: FELS.z0 + 0.2, z1: FELS.z1 + 0.1 }), { farbe: '#453e54', muster: 'papier' }));
  for (const [x, zz, b, t, f] of [[13.6, 16.8, 1.3, 1.1, 0], [12.9, 19.2, 0.9, 0.9, 1], [14.6, 17.0, 0.7, 1.2, 1], [15.0, 20.0, 0.5, 0.5, 0], [12.6, 14.9, 0.5, 0.9, 0], [9.2, 19.6, 1.3, 0.6, 1], [6.3, 19.5, 1.2, 0.5, 0], [11.4, 20.1, 0.9, 0.35, 1]] as const) flach(0.037 + f * 0.011, () => k.blatt(rund(x, zz, b, t), { farbe: ['#6f8f3f', '#83a047'][f]!, muster: 'flausch', linie: 1 }));
  flach(0.059, () => {
    // Die Straße, festgetreten von tausend Füßen.
    const p = AMEISENSTRASSE, seite = (s: number): P2[] => p.map((q, i): P2 => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z), g = 0.2 + 0.05 * Math.sin(i * 2.7 + s); return [q.x + ((b.z - a.z) / l) * s * g, -(q.z - ((b.x - a.x) / l) * s * g)]; });
    k.blatt([...seite(-1), ...seite(1).reverse()], { farbe: '#c79f68', muster: 'papier', linie: 1 });
    k.blatt(rund(AMEISENHUEGEL.x, AMEISENHUEGEL.z, 0.85, 0.8), { farbe: '#c79f68', muster: 'papier', linie: 1 });
  });
  // Darauf liegt die Pfütze (biosphaerenleben.ts).
  flach(0.04, () => k.blatt(rund(TROPFSTELLE.x, TROPFSTELLE.z, 0.42, 0.34, 12), { farbe: '#2f3a55', linie: 1 }));
  flach(0.07, () => k.blatt(rund(TUEMPEL.x, TUEMPEL.z, TUEMPEL.rx, TUEMPEL.rz, 18), { farbe: '#3f6f74' }));
  flach(0.082, () => k.blatt(rund(TUEMPEL.x + 0.1, TUEMPEL.z, TUEMPEL.rx * 0.62, TUEMPEL.rz * 0.6), { farbe: '#2c5561' }));
  // Vom Wasser aus gesehen: der Rand, über den man hineinsteigt.
  k.stueck(() => k.bei(lage(TUEMPEL.x, 0, TUEMPEL.z), () => {
    const ring = (g: number, y: number): [number, number, number][] => Array.from({ length: 18 }, (_, i) => { const w = -(i / 18) * 2 * Math.PI, q = g * (1 + 0.05 * Math.sin(i * 2.9)); return [Math.cos(w) * TUEMPEL.rx * q, y, Math.sin(w) * TUEMPEL.rz * q]; });
    k.haut([ring(1.22, 0), ring(1.12, 0.17), ring(1.0, 0.2), ring(0.93, 0.03)], { farbe: '#7a5a41', muster: 'papier', linie: 1.2 }, 0.2);
  }));
  const steine = fein ? 13 : 9;
  for (let i = 0; i < steine; i++) { const w = (i / steine) * 2 * Math.PI + 0.2; if (Math.abs(Math.sin(w) + 0.92) > 0.12 || Math.cos(w) < 0) kiesel(k, TUEMPEL.x + Math.cos(w) * TUEMPEL.rx * 1.13, 0.06, TUEMPEL.z + Math.sin(w) * TUEMPEL.rz * 1.15, 0.13 + 0.09 * z(), i, fein); }
}

/** Der Fels mit der Höhle darin. Die Wände sind so dick wie im Kern, das Dach ist ein eigenes Stück: Es verschwindet, sobald man darunter ist. */
function fels(k: Bastler, z: Zufall, fein: boolean): void {
  const F = FELS, H = HOEHLE;
  mauer(k, { x0: F.x0, x1: F.x1, z0: F.z0, z1: F.schacht.z0 }, 0, F.dach, z, fein);
  mauer(k, { x0: F.x0, x1: H.x0, z0: F.schacht.z0, z1: F.z1 }, 0, F.dach, z, fein);
  mauer(k, { x0: H.x1, x1: F.x1, z0: F.schacht.z0, z1: F.z1 }, 0, F.dach, z, fein);
  mauer(k, { x0: H.x0, x1: F.mund.x0, z0: H.z1, z1: F.z1 }, 0, F.dach, z, fein);
  mauer(k, { x0: F.mund.x1, x1: H.x1, z0: H.z1, z1: F.z1 }, 0, F.dach, z, fein);
  mauer(k, { x0: F.mund.x0 - 0.1, x1: F.mund.x1 + 0.1, z0: H.z1, z1: F.z1 }, F.mund.hoch, F.dach, z, fein);
  for (const [a, b] of [[H.x0, 7.0], [7.0, 8.4], [8.4, H.x1]] as const) brocken(k, { x0: a - 0.06, x1: b + 0.06, z0: F.schacht.z1, z1: H.z1 + 0.05 }, F.decke, F.dach, STEIN[Math.floor(z() * 3)]!, z, fein, 0.06);
  // Zapfen hängen von der Decke, der längste dort, wo es tropft.
  for (const [x, zz, l, r] of [[TROPFSTELLE.x, TROPFSTELLE.z, 0.42, 0.13], [9.45, 16.5, 0.3, 0.1], [6.1, 16.3, 0.34, 0.12], [5.75, 17.0, 0.22, 0.09], [7.7, 18.0, 0.2, 0.08]] as const) k.stueck(() => k.bei(lage(x, F.decke + 0.04, zz), () => k.drehkoerper([[0, -l], [r * 0.45, -l * 0.6], [r, 0], [0, 0]], 6, STEIN[1]!)));
  // Moos auf dem Dach und an den Kanten; der Weg des Stamms bleibt frei.
  for (const [x, zz, b, t, h, a] of [[9.7, 18.4, 1.3, 0.9, 0.16, 0], [9.9, 14.6, 0.9, 1.5, 0.14, 1], [7.4, 12.8, 1.9, 0.6, 0.15, 2], [5.1, 14.4, 0.6, 1.5, 0.13, 0], [7.9, 16.9, 1.3, 1.1, 0.1, 1], [9.3, 12.8, 1.1, 0.7, 0.18, 0]] as const) moos(k, x, F.dach - 0.02, zz, b, t, h, a, fein);
  // Über dem Mund hängen Ranken.
  for (const [x, l, s] of ([[6.55, 1.05, 1], [8.68, 1.25, -1], [6.85, 0.55, -1], [8.4, 0.75, 1]] as const).slice(0, fein ? 4 : 2)) k.stueck(() => k.bei(lage(x, F.dach - 0.12, F.z1 + 0.1), () => {
    k.schlauch([[0, 0, 0], [0.03 * s, -l * 0.5, 0.06], [0, -l, 0.03]], 0.02, 4, { farbe: '#4c6636', linie: 0 });
    for (let i = 1; i <= 5; i++) k.bei(lage(0.03 * s * Math.sin(i), (-l * i) / 5, 0.06, 0, 0.3, i % 2 ? 0.9 : -0.9), () => k.platte([[0, -0.15], [0.07, -0.05], [0.05, 0.03], [-0.05, 0.03], [-0.07, -0.05]], 0.012, LAUB[2]!, LAUB[1]!, LAUB[1]!));
  }));
  hoehle(k, fein);
}
/** Drinnen: leuchtende Pilze, Kristalle, die Pfütze unter dem Zapfen, ihr altes Nest und die Wand, an der sie sich die Krallen wetzt. */
function hoehle(k: Bastler, fein: boolean): void {
  for (const [x, z, h, r, f, w] of [[9.45, 15.95, 0.62, 0.24, '#5fe0d0', 0.08], [9.2, 16.35, 0.34, 0.15, '#5fe0d0', -0.12], [9.52, 16.75, 0.26, 0.12, '#ff8fc0', 0.1], [5.72, 16.25, 0.5, 0.2, '#ff8fc0', -0.06], [5.7, 16.75, 0.28, 0.13, '#5fe0d0', 0.12]] as const) k.stueck(() => pilz(k, x, 0.02, z, h, r, f, w));
  kristall(k, 9.42, 0, 17.95, 0.85, '#a58cff', 0.22, -0.5);
  kristall(k, 6.7, 0, 18.05, 0.34, '#7fd0ff', -0.16, 1.2);
  k.stueck(() => k.bei(lage(6.05, 0, 17.6), () => {
    k.polster(kreis(0.56, fein ? 12 : 8), [[1, 0], [1.02, 0.14], [0.86, 0.2], [0.66, 0.09], [0, 0.06]], { farbe: '#c7a45c', muster: 'flausch', linie: 1.1 });
    const halme = fein ? 11 : 6;
    for (let i = 0; i < halme; i++) { const w = (i / halme) * 2 * Math.PI, l = 0.42 + 0.1 * Math.sin(i * 5); k.bei(lage(Math.cos(w) * 0.52, 0.1 + 0.07 * (i % 3), Math.sin(w) * 0.52, -w + 0.35 * (i % 2 ? 1 : -1)), () => k.schlauch([[0, 0, -l / 2], [0.05, 0.05, 0], [0, 0, l / 2]], 0.026, 5, { farbe: i % 3 ? '#8a6136' : '#6a4d3b', linie: 1 })); }
    // Ein Stückchen Stoff und eine Feder: Sie sammelt.
    k.bei(lage(0.12, 0.13, 0.16, 0.4, -R + 0.25), () => k.platte([[-0.2, -0.13], [0.17, -0.15], [0.2, 0.12], [-0.15, 0.15]], 0.014, { farbe: '#e6547a', muster: 'karo', linie: 1 }, { farbe: '#c8566d' }, { farbe: '#c8566d' }));
  }));
  for (const [z, y, s] of [[17.0, 0.95, 1], [17.5, 1.25, -1], [16.7, 1.4, -1]] as const) k.bei(lage(HOEHLE.x0 + 0.13, y, z, R), () => { for (let i = 0; i < 4; i++) k.zug([[i * 0.09 - 0.14, 0.24], [i * 0.09 - 0.12 + 0.05 * s, 0], [i * 0.09 - 0.15 + 0.12 * s, -0.24]], '#cfc6dd', 2.6, 0.01); });
}

/** Der Bonsai: dunkel, knorrig und fast liegend. Der Stamm ist aus drei Stücken, damit nur das im Weg durchscheint; darauf liegen Borkenplatten, jede genau so hoch wie ihre Stufe im Kern. */
function bonsai(k: Bastler, z: Zufall, fein: boolean): void {
  const ende = STAMM.length - 1, halb = (i: number): number => { const s = STAMM[Math.min(ende, Math.max(0, i))]!; return i <= 5 ? 0.8 : i <= 10 ? 0.7 : Math.min(s.b, s.t) / 2; };
  const bahn = new CatmullRomCurve3([new Vector3(11.2, 0.02, 12.75), ...STAMM.map((s) => new Vector3(s.x, s.y - 0.09, s.z)), new Vector3(5.62, 3.72, 16.05)], false, 'catmullrom', 0.35);
  const n = 42, rund = fein ? 12 : 8, ring = (i: number, eng = 1): [number, number, number][] => {
    const t = i / n, p = bahn.getPoint(t), r = bahn.getTangent(t), l = Math.hypot(r.x, r.z) || 1, [rx, rz] = [-r.z / l, r.x / l], stufe = t * (STAMM.length + 1) - 1, hebt = Math.min(1, Math.max(0, (stufe - 3) / 3.5)), frei = Math.max(0.56, 0.95 - Math.max(0, stufe - 5) * 0.2), tief = p.y + 0.12 + (Math.min(p.y + 0.12, frei) - p.y - 0.12) * hebt * hebt * (3 - 2 * hebt), b = halb(Math.round(stufe)) * (i === n ? 0.6 : 1);
    return Array.from({ length: rund }, (_, j) => {
      const w = (j / rund) * 2 * Math.PI, hoch = -Math.sin(w), knorrig = 1 + 0.07 * Math.sin(j * 2.3 + i * 0.55) + 0.05 * Math.sin(j * 5.1 - i * 0.9), q = Math.cos(w) * b * (hoch < 0 && stufe < 5 ? 1 + 0.16 * -hoch : 1) * knorrig * eng, y = hoch > 0 ? p.y - 0.2 * (1 - hoch) ** 2 : p.y - 0.2 + hoch * (tief - 0.2) * knorrig * eng;
      return [p.x + rx * q, y, p.z + rz * q];
    });
  };
  const mitte = (i: number): [number, number, number][] => { const p = bahn.getPoint(i / n); return Array.from({ length: rund }, () => [p.x, p.y - 0.25, p.z]); }, jeder = fein ? 1 : 2;
  for (const [von, bis] of [[0, 17], [17, 31], [31, n]] as const) k.stueck(() => k.haut([mitte(von), ...Array.from({ length: Math.ceil((bis - von) / jeder) + 1 }, (_, i) => ring(Math.min(bis, von + i * jeder))), mitte(bis)], RINDE, 0.55));
  STAMM.forEach((s, i) => brocken(k, { x0: s.x - s.b / 2 + (i < 6 ? 0.12 : 0), x1: s.x + s.b / 2 - (i < 6 ? 0.12 : 0), z0: s.z - s.t / 2 + (i < 6 ? 0 : 0.08), z1: s.z + s.t / 2 - (i < 6 ? 0 : 0.08) }, s.y - 0.15, s.y, { ...TRITT, farbe: ['#6a4d3b', '#5f4535', '#745644'][i % 3]! }, z, fein, 0.05));
  // Rippen, die sich um den Stamm winden, wie bei ganz alten Bäumen.
  if (fein) for (const [w0, dreht] of [[0.5, 0.05], [2.7, -0.045], [0.95, -0.03]] as const) for (const [von, bis] of [[1, 16], [17, 30], [31, 41]] as const) k.stueck(() => k.schlauch(Array.from({ length: Math.floor((bis - von) / 2) + 1 }, (_, i) => { const r = ring(von + i * 2, 1.02), j = ((w0 + (von + i * 2) * dreht) / (2 * Math.PI)) * 12, a = r[((Math.floor(j) % 12) + 12) % 12]!, b = r[((Math.ceil(j) % 12) + 12) % 12]!, f = j - Math.floor(j); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f] as const; }), (t) => 0.1 * Math.sin(Math.PI * (0.1 + 0.8 * t)) + 0.015, 5, { ...RINDE, farbe: '#5a4336' }));
  // Wurzeln, die den Felsen festhalten und in die Erde greifen.
  for (const [p, r] of [
    [[[11, 0.35, 12.9], [10.55, 1.2, 12.75], [10.45, 2.2, 12.85], [9.9, 2.72, 12.9], [9.0, 2.66, 13.0]], 0.17], [[[10.8, 0.5, 13.7], [10.5, 1.4, 13.5], [10.4, 2.4, 13.75], [10.0, 2.7, 13.9]], 0.13], [[[10.7, 0.6, 14.9], [10.46, 1.6, 15.2], [10.36, 2.5, 15.3], [9.95, 2.68, 15.6]], 0.11],
    [[[11.7, 0.2, 12.9], [12.3, 0.12, 12.75], [12.9, 0.02, 12.95]], 0.13], [[[11.9, 0.25, 13.6], [12.35, 0.12, 13.9], [12.6, 0.0, 14.3]], 0.1], [[[11.95, 0.35, 15.4], [12.3, 0.1, 15.7], [12.4, -0.02, 16.2]], 0.1], [[[11.2, 0.2, 12.7], [11.3, 0.1, 12.48], [11.9, 0.02, 12.45]], 0.12],
  ] as const) k.stueck(() => k.schlauch(p, (t) => r * (1 - 0.65 * t), fein ? 6 : 4, RINDE));
  const ast = (p: readonly (readonly [number, number, number])[], r: number): void => k.stueck(() => k.schlauch(p, (t) => r * (1 - 0.6 * t), fein ? 7 : 5, RINDE));
  ast([[11.7, 1.3, 16.9], [12.4, 2.0, 16.5], [12.75, 2.55, 15.95], [13.2, 2.75, 15.6]], 0.19);
  ast([[11.7, 1.5, 19.4], [12.3, 2.5, 19.5], [12.7, 3.3, 19.2], [13.3, 3.85, 18.95]], 0.23);
  ast([[7.3, 2.6, 19.3], [7.7, 3.5, 19.1], [8.2, 4.15, 18.75], [8.6, 4.45, 18.4]], 0.2);
  ast([[5.15, 3.5, 16.2], [5.0, 4.1, 15.95], [5.15, 4.6, 15.7]], 0.13);
  // Ein toter Ast, silbern ausgeblichen: Darauf ist jeder stolz, der so einen Baum hat.
  k.stueck(() => { k.schlauch([[10.6, 1.9, 20.0], [10.2, 2.7, 20.2], [10.35, 3.3, 20.1], [10.1, 3.75, 20.2]], (t) => 0.1 * (1 - 0.85 * t), 6, TOT); k.schlauch([[10.28, 2.95, 20.17], [9.95, 3.2, 20.1], [9.8, 3.5, 20.15]], (t) => 0.05 * (1 - 0.8 * t), 5, TOT); });
  wolke(k, 13.2, 2.75, 15.55, 1.05, z, fein); wolke(k, 13.35, 3.9, 18.9, 1.25, z, fein, fein ? 6 : 4); wolke(k, 8.65, 4.5, 18.35, 1.1, z, fein); wolke(k, 5.15, 4.62, 15.55, 0.42, z, fein, 3);
  moos(k, 11.75, 1.42, 18.3, 0.5, 0.9, 0.2, 1, fein); moos(k, 8.0, 2.52, 20.2, 1.3, 0.4, 0.22, 0, fein); moos(k, 6.25, 3.1, 19.05, 0.4, 0.8, 0.2, 2, fein); moos(k, 10.55, 0.7, 16.4, 0.5, 1.2, 0.2, 0, fein);
  // Oben: ein weicher Sitz am Rand, und ein Pilz als Laterne.
  moos(k, AUSGUCK.x + 0.45, AUSGUCK.y - 0.02, AUSGUCK.z - 0.45, 0.6, 0.6, 0.1, 1, fein);
  k.stueck(() => pilz(k, 5.12, AUSGUCK.y - 0.03, 17.5, 0.42, 0.17, '#ffd27a', -0.08));
}

/** Wasserfall, Hügel, Totholz, Farne, Pilze und Steine. */
function drumherum(k: Bastler, z: Zufall, fein: boolean): void {
  const { x, z: wz, oben } = WASSERFALL, stufe = (b: number, unten: number, bis: number, vor: number, a: number): void => brocken(k, { x0: x - b / 2, x1: x + b / 2, z0: wz - b / 2 + vor, z1: wz + b / 2 + vor }, unten, bis, STEIN[a]!, z, fein, 0.08);
  stufe(1.1, 0, 0.6, 0, 0); stufe(0.98, 0.55, 1.2, -0.03, 2); stufe(0.86, 1.15, oben, -0.06, 1);
  brocken(k, { x0: 13.42, x1: 14.08, z0: 12.42, z1: 13.08 }, 0, 0.7, STEIN[1]!, z, fein, 0.05);
  moos(k, x + 0.2, oben - 0.03, wz - 0.25, 0.6, 0.45, 0.16, 1, fein); moos(k, 13.7, 0.68, 12.7, 0.45, 0.4, 0.12, 0, fein);
  brocken(k, { x0: 12.46, x1: 13.04, z0: 19.76, z1: 20.34 }, 0, 0.4, STEIN[2]!, z, fein, 0.04);
  // Der Bau: ein Haufen aus Krümeln mit drei Türen.
  k.stueck(() => k.bei(lage(AMEISENHUEGEL.x, 0, AMEISENHUEGEL.z), () => {
    const { r, h } = AMEISENHUEGEL, sand: Anstrich = { farbe: '#b88650', muster: 'papier', linie: 1.3, gross: 0.5 };
    k.drehkoerper([[r * 1.12, 0], [r * 0.98, h * 0.22], [r * 0.66, h * 0.66], [r * 0.3, h * 0.95], [r * 0.14, h], [r * 0.1, h * 0.9], [0, h * 0.86]], 13, sand, -1);
    for (const [w, y, g] of [[-1.35, 0.13, 1], [0.35, 0.2, 0.7], [-2.6, 0.27, 0.6]] as const) k.bei(lage(Math.sin(w) * r * (1.06 - y * 1.1), y, Math.cos(w) * r * (1.06 - y * 1.1), w, -0.62), () => { k.blatt(kreis(0.13 * g, 11), { farbe: '#c99a62', linie: 1 }); k.blatt(kreis(0.09 * g, 10), { farbe: '#2b1d18' }, [], 0.012); });
    for (let i = 0; i < (fein ? 26 : 10); i++) { const w = i * 2.4, q = r * (1.05 + 0.4 * z()); k.bei(lage(Math.cos(w) * q, 0.05, Math.sin(w) * q, w), () => k.quader(0.05, 0.045, 0.06, { farbe: i % 3 ? '#a8743f' : '#d3a86c', linie: 0 })); }
  }));
  // Der Vorrat am anderen Ende der Straße: angeknabberte Blätter.
  k.stueck(() => { for (let i = 0; i < 6; i++) k.bei(lage(12.1 + 0.2 * Math.sin(i * 2.2), 0.075 + i * 0.03, 12.72 + 0.16 * Math.cos(i * 3.1), i, -R + 0.25 * Math.sin(i)), () => k.platte([[0, -0.2], [0.12, -0.06], [0.05, 0.02], [0.11, 0.1], [0, 0.22], [-0.12, 0.08], [-0.1, -0.08]], 0.014, LAUB[2]!, LAUB[1]!, LAUB[1]!)); });
  k.stueck(() => { k.schlauch([[5.1, 0.13, 20.2], [5.9, 0.14, 20.17], [6.7, 0.14, 20.23], [7.2, 0.13, 20.2]], 0.15, 8, { ...TOT, farbe: '#9b8468' }); k.bei(lage(7.206, 0.13, 20.2, R), () => k.blatt(kreis(0.11, 10), { farbe: '#4a362c', linie: 1 })); });
  for (const [px, pz, h, r, f, w] of [[10.62, 18.75, 0.4, 0.17, '#ff8fc0', 0.1], [12.35, 18.35, 0.5, 0.2, '#5fe0d0', -0.05], [12.15, 18.6, 0.28, 0.12, '#5fe0d0', 0.15], [15.1, 16.3, 0.32, 0.14, '#ff8fc0', -0.1], [6.0, 19.99, 0.26, 0.12, '#ffd27a', 0.1], [13.1, 13.05, 0.3, 0.13, '#5fe0d0', 0.05]] as const) k.stueck(() => pilz(k, px, 0.02, pz, h, r, f, w));
  for (const [fx, fz, h, f, d] of ([[12.7, 12.7, 1.5, '#5b7a35', 0.2], [15.15, 14.6, 1.2, '#6f8f3f', 1.4], [15.1, 20.15, 1.3, '#5b7a35', -0.6], [9.2, 19.05, 0.9, '#6f8f3f', 0], [5.0, 19.3, 1.1, '#5b7a35', 1], [12.2, 20.1, 1.0, '#7c9a45', 0.4], [6.1, 19.05, 0.8, '#7c9a45', 0.5], [15.2, 13.5, 0.9, '#7c9a45', 2.2]] as const).slice(0, fein ? 8 : 4)) k.stueck(() => farn(k, fx, 0, fz, h, f, d));
  if (fein) for (let i = 0; i < 22; i++) { const w = i * 2.39996, q = 0.35 * Math.sqrt(i + 1); kiesel(k, 13.7 + Math.cos(w) * q * 0.75, 0.0, 17.3 + Math.sin(w) * q * 1.4, 0.05 + 0.06 * z(), i, fein); }
}

/** Rahmen, Schlupfloch und Tor, die Erdschichten hinter der Scheibe mit den Gängen der Ameisen, Lampe, Schild und Thermometer. Das Glas selbst kommt dazu (biosphaerenleben.ts). */
function gehaeuse(k: Bastler, z: Zufall, fein: boolean): void {
  const h = G.hoehe, w = G.wand, d = 0.18, balken = (x: number, y: number, zz: number, b: number, hoch: number, t: number, a = RAHMEN): void => k.stueck(() => k.bei(lage(x, y, zz), () => k.quader(b, hoch, t, a)));
  for (const x of [G.x0 + w / 2, G.x1 - w / 2]) for (const zz of [G.z0 + w / 2, G.z1 - w / 2]) balken(x, 0, zz, d + 0.04, h, d + 0.04);
  const mx = (G.x0 + G.x1) / 2, mz = (G.z0 + G.z1) / 2, lx = G.x1 - G.x0 - 0.4, lz = G.z1 - G.z0 - 0.4;
  for (const zz of [G.z0 + w / 2, G.z1 - w / 2]) balken(mx, h - d, zz, lx, d, d);
  for (const x of [G.x0 + w / 2, G.x1 - w / 2, 10.1]) balken(x, h - d, mz, d, d, lz);
  // Der Sockel, mit einer Lücke am Schlupfloch und einer am Tor.
  const S = SCHLUPFLOCH, K = KLAPPE;
  for (const [a, b] of [[G.x0 + 0.2, S.x0 - 0.2], [S.x1 + 0.2, G.x1 - 0.2]] as const) balken((a + b) / 2, 0, G.z1 - w / 2, b - a, 0.09, d);
  for (const [a, b] of [[G.z0 + 0.2, K.z0], [K.z1, G.z1 - 0.2]] as const) balken(G.x1 - w / 2, 0, (a + b) / 2, d, 0.09, b - a);
  balken(mx, 0, G.z0 + w / 2, lx, 0.09, d); balken(G.x0 + w / 2, 0, mz, d, 0.09, lz);
  // Das Tor der Kreatur: ein Rahmen aus Messing.
  for (const zz of [K.z0, K.z1]) balken(G.x1 - w / 2, 0, zz, 0.3, K.hoch + 0.16, 0.16, MESSING);
  balken(G.x1 - w / 2, K.hoch, (K.z0 + K.z1) / 2, 0.3, 0.16, K.z1 - K.z0 - 0.16, MESSING);
  // Das Schlupfloch: ein Bogen aus Kork, davor eine Fußmatte. Der ist nur für Menschen.
  const bogen = (r: number, fuss: number): P2[] => Array.from({ length: 9 }, (_, i): P2 => { const q = (i / 8) * Math.PI; return [Math.cos(q) * r, fuss + Math.sin(q) * r]; }), sx = (S.x0 + S.x1) / 2;
  k.stueck(() => k.bei(lage(sx, 0, G.z1 + 0.1), () => k.platte([[0.92, 0], ...bogen(0.92, 1.0), [-0.92, 0], [-0.62, 0], ...bogen(0.62, 1.0).reverse(), [0.62, 0]], 0.4, KORK, KORK, { ...KORK, farbe: '#d2a36c' })));
  k.bei(amBoden(sx, 0.018, G.z1 + 0.72), () => { k.blatt(kasten(1.5, 0.8), { farbe: '#c2604f', muster: 'stoff', linie: 1.3 }); for (const s of [-1, 1]) k.bei(lage(s * 0.17, s * 0.07, 0.006), () => { k.blatt(kreis(0.1, 9).map(([a, b]): P2 => [a, b * 1.5]), { farbe: FARBE.creme }); k.blatt(kreis(0.075, 8).map(([a, b]): P2 => [a, b * 0.8 - 0.24]), { farbe: FARBE.creme }); }); });
  schichten(k, z, fein);
  // Eine flache Lampe unter dem Deckel; ihr Kabel läuft außen hinunter.
  k.stueck(() => k.bei(lage(12.6, h - 0.06, 16.5), () => { k.quader(0.5, 0.22, 2.4, { farbe: '#50607a', muster: 'stift', linie: 1.4 }); k.bei(lage(0, -0.2, 0, 0, R), () => k.blatt(kasten(0.44, 2.2), { farbe: '#fff0c4', licht: [0.9, 1], linie: 1 })); }));
  k.stueck(() => k.schlauch([[12.6, h + 0.05, 15.3], [12.7, h + 0.02, 13.6], [12.7, h - 0.05, G.z0 - 0.04], [12.75, 2.4, G.z0 - 0.06], [12.9, 0.05, G.z0 - 0.1]], 0.035, 5, { farbe: FARBE.tinte, linie: 0 }));
  k.stueck(() => k.bei(lage(G.x1 + 0.03, 0.62, 13.75, R), () => namensschild(k, 1.55)));
  // Ein Thermometer: Ihr ist es gern warm.
  k.stueck(() => k.bei(lage(G.x1 + 0.03, 3.1, 19.4, R), () => { k.brett(0.36, 1.3, 0.05, { farbe: FARBE.creme, linie: 1.3 }); k.bei(lage(0, 0.65, 0.03), () => { k.blatt(kasten(0.07, 0.86), { farbe: '#fff', linie: 1 }); k.bei(lage(0, -0.12, 0.004), () => k.blatt(kasten(0.055, 0.62), { farbe: '#e0483a' })); k.bei(lage(0, -0.45, 0.006), () => k.blatt(kreis(0.1, 10), { farbe: '#e0483a', linie: 1 })); for (let i = 0; i < 6; i++) k.zug([[0.07, -0.3 + i * 0.13], [i % 2 ? 0.1 : 0.13, -0.3 + i * 0.13]], FARBE.tinte, 1.6, 0.006); }); }));
}
/** Kies, Lehm und Humus, wie man sie in einem Glaskasten übereinander sieht. An der Ecke beim Hügel reicht die Erde hoch hinauf: Dort haben die Ameisen ihre Gänge direkt an die Scheibe gegraben. */
function schichten(k: Bastler, z: Zufall, fein: boolean): void {
  const dick = 0.1, S = SCHLUPFLOCH, K = KLAPPE;
  /** Von links nach rechts gesehen, wenn man davorsteht. `hoch`: wie hoch die Erde an dieser Stelle steht. */
  const wand = (ort: ReturnType<typeof lage>, lang: number, hoch: (x: number) => number): void => k.stueck(() => k.bei(ort, () => {
    const n = Math.max(3, Math.round(lang / (fein ? 0.45 : 0.9))), v = z() * 6, linie = (y: (x: number) => number): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => { const x = (i / n) * lang; return [x, y(x)]; });
    const kies = linie((x) => 0.13 + 0.025 * Math.sin(x * 2.2 + v)), lehm = linie((x) => 0.26 + 0.04 * Math.sin(x * 1.7 + v * 2)), oben = linie((x) => hoch(x) + 0.035 * Math.sin(x * 3.1 + v)), null0 = linie(() => 0.05);
    for (const [unten, bis, farbe] of [[null0, kies, '#8b8494'], [kies, lehm, '#b57c4b'], [lehm, oben, '#5a3f2e']] as const) k.platte([...unten, ...[...bis].reverse()], dick, { farbe, muster: 'papier', linie: 1.1 }, { farbe, muster: 'papier' }, { farbe });
  }));
  const flach = (): number => 0.42, sued = G.z1 - G.wand / 2 + dick / 2, ost = G.x1 - G.wand / 2 + dick / 2, bau = (x: number): number => 0.42 + 0.85 * Math.min(1, Math.max(0, x)) ** 0.7;
  wand(lage(G.x0 + 0.2, 0, sued), S.x0 - 0.3 - G.x0 - 0.2, flach);
  wand(lage(S.x1 + 0.28, 0, sued), G.x1 - S.x1 - 0.46, (x) => bau(x * 1.3));
  wand(lage(ost, 0, G.z1 - 0.2, R), G.z1 - K.z1 - 0.3, (x) => bau((2.5 - x) / 1.7));
  wand(lage(ost, 0, K.z0 - 0.08, R), K.z0 - G.z0 - 0.28, flach);
  wand(lage(G.x1 - 0.2, 0, G.z0 + G.wand / 2 - dick / 2, Math.PI), G.x1 - G.x0 - 0.4, flach);
  wand(lage(G.x0 + G.wand / 2 - dick / 2, 0, G.z0 + 0.2, -R), G.z1 - G.z0 - 0.4, flach);
  // Kammern und Gänge, in der Ostscheibe.
  k.stueck(() => k.bei(lage(ost + 0.004, 0, G.z1 - 0.2, R), () => {
    const gang = (p: readonly P2[], b: number): void => { for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1]!, [x1, y1] = p[i]!, l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * b, ny = ((x1 - x0) / l) * b; k.blatt([[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]], { farbe: '#2b1d18' }); k.blatt(kreis(b, 8).map(([a, c]): P2 => [a + x1, c + y1]), { farbe: '#2b1d18' }); } };
    for (const g of AMEISENGAENGE) gang(g, 0.045);
    for (const [x, y, b, t] of [[0.5, 0.42, 0.24, 0.12], [1.15, 0.72, 0.2, 0.11], [1.5, 0.36, 0.22, 0.1]] as const) k.blatt(kreis(1, 12).map(([a, c]): P2 => [x + a * b, y + c * t]), { farbe: '#2b1d18' }, [], 0.002);
    for (const [x, y] of [[0.4, 0.37], [0.47, 0.36], [0.54, 0.37], [0.44, 0.42], [0.51, 0.42]] as const) k.blatt(kreis(0.036, 7).map(([a, c]): P2 => [x + a * 1.3, y + c]), { farbe: '#fbf3df', linie: 0.9 }, [], 0.006);
    for (const [x, y] of [[1.08, 0.66], [1.2, 0.67], [1.14, 0.72]] as const) k.blatt([[x - 0.05, y], [x + 0.03, y - 0.03], [x + 0.06, y + 0.03], [x - 0.02, y + 0.05]], { farbe: '#83a047', linie: 0.9 }, [], 0.006);
  }));
}
/** Die Gänge hinter der Ostscheibe, vom Hügel hinunter in die Kammern. Meter von der Südostecke und vom Boden. */
export const AMEISENGAENGE: readonly (readonly P2[])[] = [[[0.95, 1.2], [1.0, 0.95], [1.15, 0.72], [0.8, 0.55], [0.5, 0.42]], [[1.15, 0.72], [1.35, 0.5], [1.5, 0.36], [1.9, 0.3]], [[0.5, 0.42], [0.25, 0.62], [0.2, 0.95]]];

/** Ihr Netz über dem Schacht. Nur Fäden in den Ecken: Man soll hinunterschauen können. */
function spinnweben(k: Bastler): void {
  const { schacht, dach } = FELS, H = HOEHLE, ecke = (x: number, y: number, z: number, dreh: number, r: number, hoch: 1 | -1): void => k.bei(lage(x, y, z, dreh), () => {
    const w = [0.06, 0.42, 0.8, 1.16, 1.5], f = (i: number, q: number): P2 => [Math.cos(w[i]!) * r * q * (i % 2 ? 0.9 : 1), Math.sin(w[i]!) * r * q * (i % 2 ? 0.9 : 1) * hoch];
    for (let i = 0; i < 5; i++) k.zug([[0, 0], f(i, 1)], '#d8d2e6', 1.1, 0);
    for (const q of [0.3, 0.52, 0.74, 0.93]) k.zug([0, 1, 2, 3, 4].map((i) => f(i, q * (i % 2 ? 0.94 : 1))), '#d8d2e6', 1, 0);
  });
  ecke(H.x0, G.hoehe - 0.22, schacht.z1, 0, 1.25, -1); ecke(H.x1, G.hoehe - 0.22, schacht.z1, Math.PI, 1.5, -1); ecke(H.x1, dach, schacht.z1, Math.PI, 0.75, 1);
  ecke(H.x0, G.hoehe - 0.22, schacht.z0, -R, 1.3, -1); ecke(H.x1, dach, schacht.z0, -R, 0.8, 1);
}

export function baueBiosphaere({ k, boden, fest }: Abteil, z: Zufall, fein: boolean): void {
  const imZimmer = (bau: () => void): void => k.bei(lage(KERN.VERSATZ.x, KERN.VERSATZ.y, KERN.VERSATZ.z), bau);
  k.an(boden, () => imZimmer(() => grund(k, z, fein)));
  k.an(fest, () => imZimmer(() => { gehaeuse(k, z, fein); fels(k, z, fein); bonsai(k, z, fein); drumherum(k, z, fein); if (fein) spinnweben(k); }));
}
