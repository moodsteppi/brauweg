/**
 * Das Haus des Alien: ein einziger großer Raum aus Pappe mit einem Schuhkarton in der Ecke, ringsum ein Garten.
 *
 * Koordinaten der Welt wie im Regelkern (jagd/arena.ts): Der Fußboden liegt bei y = 0, darunter sind die Kriechgänge, die
 * Tischplatte bei y = −TISCHTIEFE. Wände, Möbel, Kästchen, Flecken und Durchgänge kommen aus dessen Listen, damit niemand gegen etwas
 * läuft, das er nicht sieht. Was das Alien hochheben oder wegwehen kann, steht in dinge.ts.
 *
 * Trennwände gibt es keine; Boden und Tapete sagen, in welcher Ecke man ist.
 *
 * Zwei Ansichten: Der Mensch steht zwischen drei Meter hohen Wänden. Für das Alien sind sie auf Kniehöhe abgeschnitten, sonst
 * verdeckte jede Wand den Streifen Boden dahinter, und es griffe blind.
 *
 * Kosten: drei Zeichenaufrufe (stil-haus.ts), mit Schattenkarte einer mehr. Bewegliches hängt starr an Knochen.
 */
import { Group, Matrix4, type Bone } from 'three';

import { GLAESER, GLASMASS, INNEN, KARTON, LACHEN, MOEBEL, OEFFNUNG, SCHNEE, WAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangSicht, KastenSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Muster } from '../../modelle/stil-haus';
import { Ausgaenge, BRETT, FENSTER, GEHEIMGANG, GITTER, GITTERBREITE, KLAPPE, KLAPPENBREITE, LUKE, SCHEIBE } from './ausgaenge';
import { alsUmriss, HALB, HOLZ, kasten, klecks, kreis, LEISTE, PODEST, SCHNITT, SPURFARBEN, STURZ, TISCHTIEFE, type Kanten, type Zufall } from './formen';
import { Kaesten, moebel } from './moebelbau';

export { PODEST, SCHNITT, TISCHTIEFE } from './formen';

// ---------------------------------------------------------------- Ecken des Hauses

/** Jede Ecke hat ihre Farbe an der Wand und am Boden. Wer sich umschaut, weiß ohne Karte, wo er ist. */
type Ecke = 'start' | 'spiel' | 'eingang' | 'kueche' | 'werk' | 'wohn';
const TAPETE: Record<Ecke, Anstrich> = {
  start: { farbe: '#efcfb9', muster: 'stift' },
  spiel: { muster: 'schlafen' },
  eingang: { farbe: '#f0e2bd', muster: 'stift' },
  kueche: { muster: 'kueche' },
  werk: { farbe: '#c9d3c4', muster: 'stift' },
  wohn: { muster: 'wohnen' },
};
const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = INNEN;
/** Hier stoßen die Böden aneinander, und an derselben Stelle wechselt die Tapete. */
const GRENZE = { spiel: 14, kueche: 27, eingang: 10, wohn: 12 } as const;
const PAPPE_AUSSEN: Anstrich = { farbe: FARBE.pappe, muster: 'pappe' };
const SCHNITTKANTE: Anstrich = { muster: 'welle' };

// ---------------------------------------------------------------- Wände

/** Eine Wand längs einer Achse. `vorn` ist die Seite nach +z oder +x; `null` ist draußen. */
interface Wandzug { achse: 'x' | 'z'; mitte: number; a: number; b: number; vorn: Ecke | null; hinten: Ecke | null }
/** Öffnung in Weltmaßen längs der Wand. */
interface Oeffnung { von: number; bis: number; unten: number; oben: number }

const AUSSEN = WAND.dicke;
const WANDZUEGE: readonly Wandzug[] = [
  // Schuhkarton
  { achse: 'z', mitte: KARTON.x1, a: KARTON.z0 - HALB, b: Z1, vorn: 'werk', hinten: 'start' },
  { achse: 'x', mitte: KARTON.z0, a: X0, b: KARTON.x1 - HALB, vorn: 'start', hinten: 'spiel' },
  // Außen
  { achse: 'x', mitte: Z0 - HALB, a: X0 - AUSSEN, b: GRENZE.spiel, vorn: 'spiel', hinten: null },
  { achse: 'x', mitte: Z0 - HALB, a: GRENZE.spiel, b: GRENZE.kueche, vorn: 'eingang', hinten: null },
  { achse: 'x', mitte: Z0 - HALB, a: GRENZE.kueche, b: X1 + AUSSEN, vorn: 'kueche', hinten: null },
  { achse: 'x', mitte: Z1 + HALB, a: X0 - AUSSEN, b: KARTON.x1, vorn: null, hinten: 'start' },
  { achse: 'x', mitte: Z1 + HALB, a: KARTON.x1, b: GRENZE.kueche, vorn: null, hinten: 'werk' },
  { achse: 'x', mitte: Z1 + HALB, a: GRENZE.kueche, b: X1 + AUSSEN, vorn: null, hinten: 'wohn' },
  { achse: 'z', mitte: X0 - HALB, a: Z0, b: KARTON.z0, vorn: 'spiel', hinten: null },
  { achse: 'z', mitte: X0 - HALB, a: KARTON.z0, b: Z1, vorn: 'start', hinten: null },
  { achse: 'z', mitte: X1 + HALB, a: Z0, b: GRENZE.wohn, vorn: null, hinten: 'kueche' },
  { achse: 'z', mitte: X1 + HALB, a: GRENZE.wohn, b: Z1, vorn: null, hinten: 'wohn' },
];
const um = (mitte: number, breite: number, unten: number, oben: number): Oeffnung => ({ von: mitte - breite / 2, bis: mitte + breite / 2, unten, oben });
/** Alle Öffnungen, nach der Wandlinie, auf der sie liegen. */
const OEFFNUNGEN: readonly (Oeffnung & { achse: 'x' | 'z'; mitte: number })[] = [
  { achse: 'z', mitte: KARTON.x1, ...OEFFNUNG.tuer, unten: 0, oben: STURZ },
  { achse: 'x', mitte: KARTON.z0, ...OEFFNUNG.loch, unten: 0, oben: SCHNITT },
  { achse: 'x', mitte: Z0 - HALB, ...um(KLAPPE.a.x, KLAPPENBREITE, 0, SCHNITT) },
  { achse: 'z', mitte: X1 + HALB, ...um(FENSTER.a.z, SCHEIBE.breite, SCHEIBE.unten, SCHEIBE.oben) },
  { achse: 'z', mitte: X0 - HALB, ...um(GITTER.a.z, GITTERBREITE, 0, SCHNITT) },
];

/** Wandmaße: x längs, y hoch, Vorderseite bei z = 0. Längs einer z-Wand zählt x von vorn nach hinten. */
const wandlage = (w: Wandzug): Matrix4 => (w.achse === 'x' ? lage(w.a, 0, w.mitte + HALB) : lage(w.mitte + HALB, 0, w.b, Math.PI / 2));
const laengs = (w: Wandzug, welt: number): number => (w.achse === 'x' ? welt - w.a : w.b - welt);

function wand(k: Bastler, unten: Bone, oben: Bone, w: Wandzug): void {
  const l = w.b - w.a, farbe = (r: Ecke | null): Anstrich => (r ? TAPETE[r] : PAPPE_AUSSEN);
  const auf = OEFFNUNGEN.filter((o) => o.achse === w.achse && o.mitte === w.mitte && o.von >= w.a && o.bis <= w.b)
    .map((o) => { const [p, q] = [laengs(w, o.von), laengs(w, o.bis)]; return { a: Math.min(p, q), b: Math.max(p, q), u: o.unten, o: o.oben }; })
    .sort((p, q) => p.a - q.a);
  const strich = (x0: number, y0: number, x1: number, y1: number): void => { for (const z of [0, -WAND.dicke]) k.linie([x0, y0, z], [x1, y1, z], 1.1); };
  k.bei(wandlage(w), () => {
    for (const [y0, y1, knochen] of [[0, SCHNITT, unten], [SCHNITT, WAND.hoehe, oben]] as const) k.an(knochen, () => {
      const stueck = (x0: number, x1: number, u: number, o: number): void => {
        if (x1 - x0 < 1e-6 || o - u < 1e-6) return;
        k.platte([[x0, u], [x1, u], [x1, o], [x0, o]], WAND.dicke, farbe(w.vorn), farbe(w.hinten), SCHNITTKANTE);
        if (o === y1) strich(x0, o, x1, o);
      };
      let ab = 0;
      for (const { a, b, u, o } of [...auf, { a: l, b: l, u: 0, o: 0 }]) {
        stueck(ab, a, y0, y1);
        // Die Scheuerleiste sagt auch von schräg oben noch, wo die Wand steht.
        if (y0 === 0 && a > ab) for (const s of [0, 1]) if (s ? w.hinten : w.vorn) k.blatt([[ab, 0], [a, 0], [a, 0.17], [ab, 0.17]], { ...LEISTE, linie: 0.7 }, [], s ? -WAND.dicke - 0.014 : 0.014, s === 1);
        if (b > a) {
          stueck(a, b, y0, klemme(u, y0, y1));
          stueck(a, b, klemme(o, y0, y1), y1);
          const p = Math.max(u, y0), q = Math.min(o, y1);
          if (q > p) { strich(a, p, a, q); strich(b, p, b, q); if (o > y0 && o < y1) strich(a, o, b, o); if (u > y0 && u < y1) strich(a, u, b, u); }
        }
        ab = b;
      }
      for (const x of [0, l]) strich(x, y0, x, y1);
    });
  });
}

function bild(k: Bastler, b: number, h: number, muster: Muster, dreh: number): void {
  k.bei(lage(0, 0, 0.03, 0, 0, dreh), () => {
    k.blatt(kasten(b, h), { muster, linie: 1 }, [], 0.004);
    k.streifen(-b / 2, h / 2, 0.34, 0.14, 0.75);
    k.streifen(b / 2, h / 2, 0.34, 0.14, -0.75);
  });
}

/** Bilder an den Wänden, in Weltmaßen; `dreh` wie bei `lage`: 0 schaut nach +z. */
function bilder(k: Bastler): void {
  const an = (x: number, y: number, z: number, dreh: number, b: number, h: number, muster: Muster, schief: number): void => k.bei(lage(x, y, z, dreh), () => bild(k, b, h, muster, schief));
  const R = Math.PI / 2;
  an(4.2, 2.1, Z0, 0, 1.6, 1.6, 'wirDrei', 0.05);
  an(10.4, 2.2, Z0, 0, 1.2, 1.2, 'herz', -0.06);
  an(16.4, 2.2, Z0, 0, 1.1, 1.2, 'herz', -0.05);
  an(24.6, 2.3, Z0, 0, 1.3, 1.3, 'heftseite', 0.04);
  an(30.2, 2.3, Z0, 0, 1.3, 1.3, 'wirDrei', -0.04);
  an(X0, 2.2, 3, R, 1.4, 1.4, 'herz', 0.06);
  an(X0, 2.1, 13.6, R, 1.7, 1.7, 'heftseite', -0.04);
  an(X0, 2.1, 26.4, R, 1.5, 1.5, 'wirDrei', 0.05);
  an(X1, 2.2, 7.4, -R, 1.4, 1.4, 'wirDrei', -0.05);
  an(X1, 2.2, 14.4, -R, 1.4, 1.4, 'herz', 0.04);
  an(X1, 2.2, 25.2, -R, 1.8, 1.6, 'heftseite', 0.04);
  an(12.4, 2.1, Z1, Math.PI, 1.7, 1.5, 'wirDrei', 0.04);
  an(20, 2.2, Z1, Math.PI, 1.8, 1.8, 'heftseite', -0.03);
  an(32.6, 2.2, Z1, Math.PI, 1.6, 1.6, 'herz', -0.05);
  an(43.8, 2.1, Z1, Math.PI, 1.6, 1.4, 'wirDrei', 0.05);
  an(KARTON.x1 + HALB, 2.1, 28.4, R, 1.2, 1.3, 'heftseite', 0.05);
}

// ---------------------------------------------------------------- Boden

function dielen(k: Bastler, z: Zufall, f: Kanten, toene: readonly string[], breit: number, lang: number): void {
  const reihen = Math.round((f.z1 - f.z0) / breit), b = (f.z1 - f.z0) / reihen, fuge = 0.016;
  k.bei(amBoden(0, 0, 0), () => {
    k.blatt(alsUmriss(f), { farbe: FARBE.loch }, [], -0.012);
    for (let r = 0; r < reihen; r++) for (let x = f.x0 - ((r * 2.3) % lang); x < f.x1; x += lang) {
      const a = Math.max(f.x0, x) + fuge, e = Math.min(f.x1, x + lang) - fuge;
      if (e - a < 0.2) continue;
      k.blatt(alsUmriss({ x0: a, x1: e, z0: f.z0 + r * b + fuge, z1: f.z0 + (r + 1) * b - fuge }), { farbe: toene[Math.floor(z() * toene.length)]!, muster: 'dielen', linie: 0.5, linienfarbe: FARBE.holzTief });
    }
  });
}
function kacheln(k: Bastler, f: Kanten, seite: number, farbe: (i: number, j: number) => string, muster: Muster): void {
  const n = Math.round((f.x1 - f.x0) / seite), m = Math.round((f.z1 - f.z0) / seite), b = (f.x1 - f.x0) / n, t = (f.z1 - f.z0) / m;
  k.bei(amBoden(0, 0, 0), () => {
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      k.blatt(alsUmriss({ x0: f.x0 + i * b, x1: f.x0 + (i + 1) * b, z0: f.z0 + j * t, z1: f.z0 + (j + 1) * t }), { farbe: farbe(i, j), muster, linie: 0.5, linienfarbe: FARBE.pappeTief });
    }
  });
}
function teppich(k: Bastler, x: number, z: number, b: number, t: number, farbe: string, rand: string): void {
  k.bei(amBoden(x, 0.012, z), () => {
    k.blatt(kasten(b, t), { farbe: rand, muster: 'stoff', linie: 0.9 });
    k.blatt(kasten(b - 0.4, t - 0.4), { farbe, muster: 'stoff', linie: 0.7 }, [], 0.006);
  });
}

function boeden(k: Bastler, z: Zufall, ecken: number): void {
  const { spiel, kueche, eingang, wohn } = GRENZE;
  dielen(k, z, { x0: X0, x1: KARTON.x1, z0: KARTON.z0, z1: Z1 }, ['#e3bf88', '#dbb57e', '#e8c894', '#d6ad74'], 0.86, 4.2);
  const matten = ['#a9cbd4', '#f3dfa6', '#e9b9ab', '#bcd9a8'];
  kacheln(k, { x0: X0, x1: spiel, z0: Z0, z1: KARTON.z0 }, 1.75, (i, j) => matten[(i + 2 * j) % 4]!, 'stift');
  dielen(k, z, { x0: spiel, x1: kueche, z0: Z0, z1: eingang }, ['#cf9f72', '#c79668', '#d6a97e'], 0.9, 5.2);
  kacheln(k, { x0: kueche, x1: X1, z0: Z0, z1: wohn }, 1.5, (i, j) => ((i + j) % 2 ? '#dfe9e2' : '#a8c9c3'), 'papier');
  // Werkstatt: helle Dielen, damit man die Farbe darauf sieht.
  const hell = ['#dfd3b8', '#d8cbae', '#e5dac2'];
  dielen(k, z, { x0: spiel, x1: kueche, z0: eingang, z1: Z1 }, hell, 1, 4.8);
  dielen(k, z, { x0: KARTON.x1, x1: spiel, z0: KARTON.z0, z1: Z1 }, hell, 1, 4.8);
  dielen(k, z, { x0: kueche, x1: X1, z0: wohn, z1: Z1 }, ['#b98a63', '#b08058', '#c3956d'], 0.86, 4.6);
  teppich(k, 20.4, 5.2, 2.2, 8.2, FARBE.terrakotta, FARBE.creme);
  teppich(k, 38.9, 23.6, 9.4, 6.4, '#7fa3ad', FARBE.creme);
  teppich(k, 32.4, 16.6, 5.2, 4.6, '#b8687a', FARBE.creme);
  // An den Wänden ist der Boden dunkler, sonst schwebten sie.
  const saum = (x: number, zz: number, dreh: number, halb: number): void => k.bei(amBoden(x, 0.02, zz, dreh), () => k.fleck(FLECK.kante, halb, 0.4, FARBE.loch, 0.28, 0.28));
  const rahmen = (r: Kanten, seiten = 'nswo'): void => {
    const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2, hx = (r.x1 - r.x0) / 2, hz = (r.z1 - r.z0) / 2;
    if (seiten.includes('s')) saum(mx, r.z1 - 0.4, 0, hx);
    if (seiten.includes('n')) saum(mx, r.z0 + 0.4, Math.PI, hx);
    if (seiten.includes('w')) saum(r.x0 + 0.4, mz, -Math.PI / 2, hz);
    if (seiten.includes('o')) saum(r.x1 - 0.4, mz, Math.PI / 2, hz);
  };
  rahmen({ x0: X0, x1: KARTON.x1 - HALB, z0: KARTON.z0 + HALB, z1: Z1 });
  rahmen({ x0: X0, x1: X1, z0: Z0, z1: Z1 }, 'no');
  rahmen({ x0: KARTON.x1 + HALB, x1: X1, z0: KARTON.z0, z1: Z1 }, 'sw');
  rahmen({ x0: X0, x1: KARTON.x1, z0: Z0, z1: KARTON.z0 - HALB }, 'sw');
  flecken(k, z, ecken);
  // Wo die Gläser stehen, klebt ein Ring. So weiß man auch ohne Gefangene, wohin das Alien trägt.
  for (const g of GLAESER) k.bei(amBoden(g.x, 0.014, g.z), () => {
    const a = GLASMASS.radius + 0.02, b = GLASMASS.radius + 0.2;
    k.blatt(kreis(b, 20), { farbe: FARBE.pflaume, muster: 'stift', linie: 1 }, [kreis(a, 20)]);
    for (let i = 0; i < 10; i++) {
      const w = (i / 10) * 2 * Math.PI;
      k.linie([Math.cos(w) * a, Math.sin(w) * a, 0.006], [Math.cos(w) * b, Math.sin(w) * b, 0.006], 2.4, FARBE.creme);
    }
  });
}

/** Schnee und Lachen: Hier hinterlässt man Spuren. Sie sind so groß wie im Kern, sonst klebte Farbe an jemandem, der daran vorbeilief. */
function flecken(k: Bastler, z: Zufall, ecken: number): void {
  const n = ecken * 2;
  for (const s of SCHNEE) {
    k.bei(amBoden(s.x, 0.016, s.z), () => {
      k.blatt(klecks(s, 1.01, n, z, 0.07), { farbe: '#c3d8e2', muster: 'papier', linie: 0.9, linienfarbe: '#8fb0c4' });
      k.blatt(klecks(s, 0.96, n, z, 0.08), { farbe: '#f4fafc', muster: 'papier', licht: [0.12, 0.2] }, [], 0.008);
      // Funkeln.
      for (let i = 0; i < 14; i++) { const w = z() * 6.28, r = Math.sqrt(z()) * 0.85, x = Math.cos(w) * s.rx * r, y = Math.sin(w) * s.rz * r; for (const d of [0, 1]) k.linie([x - 0.07 * (1 - d), y - 0.07 * d, 0.014], [x + 0.07 * (1 - d), y + 0.07 * d, 0.014], 1.6, '#a9c3cf'); }
    });
    for (let i = 0; i < 7; i++) { const w = (i / 7) * 6.28 + z(), g = 0.18 + z() * 0.2; k.bei(lage(s.x + Math.cos(w) * s.rx * 0.98, 0, s.z + Math.sin(w) * s.rz * 0.98), () => k.kugel(g, Math.min(8, ecken), { farbe: '#f7fbfd', muster: 'papier', linie: 0.8, linienfarbe: '#a9c3cf' }, g * 0.45)); }
  }
  for (const l of LACHEN) {
    const farbe = SPURFARBEN[l.farbe as 1 | 2 | 3], mehl = l.farbe === 3;
    k.bei(amBoden(l.x, 0.026, l.z), () => {
      k.blatt(klecks(l, 1.02, n, z, mehl ? 0.05 : 0.14), { farbe, muster: mehl ? 'papier' : 'stift', linie: 1, linienfarbe: mehl ? FARBE.pappe : FARBE.tinte });
      for (let i = 0; i < 6; i++) { const w = z() * 6.28, r = 1.06 + z() * 0.14; k.blatt(kreis(0.05 + z() * 0.07, 7).map(([x, y]) => [x + Math.cos(w) * l.rx * r, y + Math.sin(w) * l.rz * r] as const), { farbe, linie: 0.7 }); }
    });
  }
  // Die Mehltüte, aus der es kam: Sie liegt auf der Küchenzeile, und unten rieselt es noch.
  k.bei(lage(30.4, 1.4, 1.05, 0.3), () => { k.bei(lage(0, 0.26, 0, 0, Math.PI / 2), () => k.quader(0.7, 0.8, 0.5, { farbe: '#e9ddc4', muster: 'papier', linie: 1.2 })); k.bei(lage(0, 0.27, 0.42), () => k.kugel(0.24, 8, { farbe: '#fffdf4', linie: 0.8 }, 0.2)); });
}

// ---------------------------------------------------------------- Podest, Kriechgänge und Garten

function podest(k: Bastler): void {
  const { x0, x1, z0, z1 } = PODEST, tief = TISCHTIEFE, b = x1 - x0, t = z1 - z0;
  k.bei(amBoden(0, -0.04, 0), () => k.blatt(alsUmriss(PODEST), { farbe: '#a3c487', muster: 'stift', linie: 1.2 }));
  const seite: Anstrich = { farbe: FARBE.pappe, muster: 'pappe', linie: 1.2 };
  for (const [x, z, dreh, l] of [[(x0 + x1) / 2, z1, 0, b], [(x0 + x1) / 2, z0, Math.PI, b], [x1, (z0 + z1) / 2, Math.PI / 2, t], [x0, (z0 + z1) / 2, -Math.PI / 2, t]] as const) {
    k.bei(lage(x, 0, z, dreh), () => {
      k.blatt([[-l / 2, -tief], [l / 2, -tief], [l / 2, -0.04], [-l / 2, -0.04]], seite);
      k.blatt([[-l / 2, -0.2], [l / 2, -0.2], [l / 2, -0.02], [-l / 2, -0.02]], { muster: 'welle', linie: 0.7 }, [], 0.012);
      for (const s of [-1, 1]) k.streifen(s * (l / 2 - 2.4), -tief / 2, 2.6, 0.5, s * 0.06, 0.02);
    });
  }
  // Unter dem Boden: dunkle Pappe, ein Rohr und Stützen neben den Gängen. Zu sehen nur, während jemand kriecht.
  k.bei(amBoden(0, -tief + 0.03, 0), () => k.blatt(alsUmriss(PODEST), { farbe: '#8d6a4b', muster: 'pappe' }));
  for (const { a, b: e } of [BRETT, GEHEIMGANG, LUKE]) {
    const l = Math.hypot(e.x - a.x, e.z - a.z), nx = -(e.z - a.z) / l, nz = (e.x - a.x) / l, n = Math.max(3, Math.round(l / 1.8));
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.bei(lage(a.x + ((e.x - a.x) * i) / n + nx * s, -tief, a.z + ((e.z - a.z) * i) / n + nz * s), () => k.quader(0.2, tief - 0.06, 0.2, { ...HOLZ, farbe: FARBE.holzTief }));
    k.schlauch([[a.x + nx * 0.75, -tief + 0.24, a.z + nz * 0.75], [e.x + nx * 0.75, -tief + 0.24, e.z + nz * 0.75]], 0.09, 6, { farbe: FARBE.blaugrau, linie: 0.9 });
  }
}

function garten(k: Bastler, z: Zufall, ecken: number): void {
  const { x0, x1, z0, z1 } = PODEST;
  // Gartenzaun aus Eisstielen. Vor dem Alien fehlt er: Dort griffe es ständig darüber hinweg.
  const latte = (x: number, zz: number, dreh: number): void => k.bei(lage(x, -0.04, zz, dreh), () => k.quader(0.34, 0.9 + z() * 0.18, 0.07, { farbe: z() < 0.5 ? FARBE.creme : '#efd9ae', muster: 'dielen', linie: 0.8 }));
  for (let x = x0 + 0.4; x < x1; x += 1.3) latte(x, z0 + 0.25, 0);
  for (let zz = z0 + 0.8; zz < z1; zz += 1.3) for (const x of [x0 + 0.25, x1 - 0.25]) latte(x, zz, Math.PI / 2);
  k.bei(lage((x0 + x1) / 2, 0.42, z0 + 0.32), () => k.quader(x1 - x0 - 0.4, 0.14, 0.06, { ...HOLZ, linie: 0.8 }));
  for (const x of [x0 + 0.32, x1 - 0.32]) k.bei(lage(x, 0.42, (z0 + z1) / 2, Math.PI / 2), () => k.quader(z1 - z0 - 0.4, 0.14, 0.06, { ...HOLZ, linie: 0.8 }));
  // Trittsteine von der Haustür zum Zaun, damit man sieht, dass es dort weitergeht.
  for (const [i, zz] of [-1.2, -2.2, -3.2].entries()) k.bei(amBoden(KLAPPE.b.x + (i % 2 ? 0.25 : -0.2), -0.02, zz), () => k.blatt(kreis(0.42, 8), { farbe: '#d9d2c3', muster: 'papier', linie: 1 }));
  k.bei(lage(KLAPPE.b.x, -0.03, -0.95), () => k.quader(1.7, 0.05, 0.7, { farbe: FARBE.terrakotta, muster: 'stoff', linie: 1 }));
  const blume = (x: number, zz: number, farbe: string): void => k.bei(lage(x, -0.04, zz), () => {
    const h = 0.4 + z() * 0.3;
    k.schlauch([[0, 0, 0], [0.04, h, 0]], 0.03, 4, { farbe: FARBE.laubTief, linie: 0 });
    k.bei(lage(0.04, h, 0), () => { k.drehkoerper([[0, -0.06], [0.22, 0.02], [0.2, 0.08], [0, 0.05]], Math.min(8, ecken), { farbe, linie: 0.7 }); k.kugel(0.08, 5, { farbe: FARBE.senf, linie: 0 }); });
  });
  const toene = [FARBE.terrakotta, FARBE.creme, FARBE.pflaume, FARBE.senf];
  for (let i = 0; i < 16; i++) { const x = 1 + i * 3.05; blume(x + (Math.abs(x - KLAPPE.b.x) < 1.3 ? 1.4 : 0), z0 + 0.8 + z() * 0.7, toene[i % 4]!); }
  for (let i = 0; i < 8; i++) { const zz = 5 + i * 3; blume(x1 - 0.8 - z() * 0.5, zz + (Math.abs(zz - FENSTER.b.z) < 1 ? 1.4 : 0), toene[(i + 2) % 4]!); blume(x0 + 0.8 + z() * 0.5, zz + (Math.abs(zz - GITTER.b.z) < 1.2 ? 1.6 : 0), toene[i % 4]!); }
  // Ein Busch in jeder Gartenecke.
  for (const [x, zz, r] of [[x1 - 1.6, z0 + 1.7, 1], [x0 + 1.6, z0 + 1.7, 0.95], [KLAPPE.b.x + 3.4, -1.7, 0.75], [x0 + 1.4, 20, 0.8]] as const) k.bei(lage(x, r * 0.5, zz), () => {
    k.kugel(r, Math.min(9, ecken), { farbe: FARBE.laub, muster: 'stift', linie: 1.2 }, r * 0.8);
    k.bei(lage(r * 0.7, -r * 0.1, 0.2), () => k.kugel(r * 0.6, Math.min(8, ecken), { farbe: FARBE.laubTief, muster: 'stift', linie: 1.1 }, r * 0.5));
  });
}

/** Haustür rund um die Katzenklappe; die Klappe selbst ist beweglich. */
function haustuer(k: Bastler, unten: Bone, oben: Bone): void {
  const lack: Anstrich = { farbe: '#8fae9f', muster: 'tischholz', quer: true, linie: 1.2 }, b = 2.2, seite = (b - KLAPPENBREITE) / 2;
  for (const [z, dreh] of [[Z0, 0], [Z0 - WAND.dicke, Math.PI]] as const) k.bei(lage(KLAPPE.a.x, 0, z, dreh), () => {
    k.an(unten, () => { for (const s of [-1, 1]) k.bei(lage(s * (KLAPPENBREITE + seite) / 2, 0, 0.03), () => k.quader(seite, SCHNITT, 0.07, lack)); });
    k.an(oben, () => {
      k.bei(lage(0, SCHNITT, 0.03), () => k.quader(b, 2.6 - SCHNITT, 0.07, lack));
      k.bei(lage(0, 0, 0.075), () => k.zug([[-0.8, 1.15], [0.8, 1.15], [0.8, 2.4], [-0.8, 2.4]], '#567a6c', 2.6, 0, true));
      k.bei(lage(0.88, 1.2, 0.12), () => k.kugel(0.09, 7, { farbe: FARBE.senf, linie: 0.9 }));
    });
  });
}

// ---------------------------------------------------------------- Haus

export type Ansicht = 'alien' | 'mensch';
export interface Hausmodell extends Modell {
  /** Aus wessen Augen man zuschaut. Der erste Aufruf stellt sofort, jeder weitere senkt oder hebt die Wände sichtbar. */
  ansicht: (rolle: Ansicht) => void;
  /** Je Bild oder bei Änderung; jeder Durchgang und jedes Kästchen bewegt sich von selbst dorthin. */
  durchgaenge: (d: readonly DurchgangSicht[]) => void;
  kaesten: (k: readonly KastenSicht[]) => void;
  /** Neue Runde: Der nächste Stand steht sofort da, nichts fällt oder klappt erst noch auf. */
  neu: () => void;
}

/** Sekunden, bis die Wände unten oder oben sind. */
const SENKZEIT = 0.6;

export function baueHaus({ guete }: Bauart): Hausmodell {
  const ecken = guete === 'hoch' ? 18 : 10, z = wuerfel(11), gruppe = new Group(), k = new Bastler();
  gruppe.name = 'haus';
  const fest = k.gelenk('fest'), oben = k.gelenk('oben');
  let wege!: Ausgaenge, kaesten!: Kaesten;
  k.an(fest, () => {
    podest(k);
    garten(k, z, ecken);
    boeden(k, z, ecken);
    for (const w of WANDZUEGE) wand(k, fest, oben, w);
    haustuer(k, fest, oben);
    MOEBEL.forEach((m, i) => moebel(k, m, ecken, i));
    kaesten = new Kaesten(k);
    wege = new Ausgaenge(k, z, { innen: TAPETE.start, aussen: TAPETE.spiel });
  });
  k.an(oben, () => bilder(k));
  const { uniformen, entsorgen } = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.6 : 0);

  let rolle: Ansicht | null = null, tief = 0, ziel = 0;
  function stelleWaende(): void {
    const t = 1 - tief * tief * (3 - 2 * tief);
    // Ganz unten verschwindet der obere Teil: Platt gedrückt flimmerte er in der Schnittkante.
    if (t < 1e-3) oben.matrix.makeScale(0, 0, 0); else oben.matrix.makeScale(1, t, 1).setPosition(0, SCHNITT * (1 - t), 0);
  }
  stelleWaende();

  return {
    gruppe,
    ansicht(neu) {
      if (neu === rolle) return;
      ziel = neu === 'alien' ? 1 : 0;
      if (rolle === null) { tief = ziel; stelleWaende(); }
      rolle = neu;
    },
    durchgaenge(alle) { wege.setze(alle); },
    kaesten(alle) { kaesten.setze(alle); },
    neu() { wege.neu(); kaesten.neu(); },
    aktualisieren(dt) {
      uniformen.uZeit.value += dt;
      wege.aktualisieren(dt);
      kaesten.aktualisieren(dt);
      if (tief === ziel) return;
      tief = klemme(tief + (Math.sign(ziel - tief) * dt) / SENKZEIT);
      stelleWaende();
    },
    entsorgen,
  };
}
