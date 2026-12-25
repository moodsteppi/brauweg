/**
 * Das Haus der Fangjagd: fünf Räume aus Pappe, ein Garten und alles, wodurch man hinauskommt.
 *
 * Koordinaten der Welt wie im Regelkern (jagd/arena.ts): Der Fußboden liegt bei y = 0, darunter ist der Kriechgang, die
 * Tischplatte bei y = −TISCHTIEFE. Wände, Türen, Möbel und Durchgänge kommen aus dessen Listen, damit niemand gegen etwas läuft, das
 * er nicht sieht. Eigene Zahlen hat nur die Zierde.
 *
 * Zwei Ansichten: Der Mensch steht zwischen drei Meter hohen Wänden. Für das Alien sind sie auf Kniehöhe abgeschnitten, sonst
 * verdeckte jede Wand den Streifen Boden dahinter, und es griffe blind.
 *
 * Kosten: drei Zeichenaufrufe (stil-haus.ts), mit Schattenkarte einer mehr. Bewegliches hängt starr an Knochen.
 */
import { Group, Matrix4, type Bone } from 'three';

import { BEIN, BEINE, DURCHGAENGE, GLAESER, GLASMASS, INNEN, LINIE, MOEBEL, PLATTE, TIEFE, TUEREN, WAND, type Moebel, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangSicht, Raum } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, klemme, lage, schnitt, wuerfel, type Anstrich, type Muster, type P2 } from '../../modelle/stil-haus';

// ---------------------------------------------------------------- Maße

interface Kanten { x0: number; x1: number; z0: number; z1: number }
/** Das Haus steht auf einem hohlen Podest aus Pappe; darin liegt der Kriechgang. So weit ragt es über das Haus hinaus: der Garten. */
export const PODEST: Kanten = { x0: INNEN.x0 - 1.4, x1: INNEN.x1 + 5.2, z0: INNEN.z0 - 4.6, z1: INNEN.z1 + 1.4 };
/** So tief liegt die Tischplatte unter dem Fußboden. */
export const TISCHTIEFE = TIEFE + 0.25;
/** So hoch bleiben die Wände für das Alien stehen. Katzenklappe und Loch enden genau hier. */
export const SCHNITT = 0.9;
/** Oberkante der Türen. Darüber geht die Wand weiter; dort kommt niemand hin. */
const STURZ = 2.5;
const HALB = WAND.dicke / 2;

const [SPALT, LOCH, BRETT, KLAPPE, FENSTER, LUKE] = DURCHGAENGE as readonly [(typeof DURCHGAENGE)[number], (typeof DURCHGAENGE)[number], (typeof DURCHGAENGE)[number], (typeof DURCHGAENGE)[number], (typeof DURCHGAENGE)[number], (typeof DURCHGAENGE)[number]];
/** Breite der Öffnungen und beim Fenster die Höhe von Brett und Oberkante. */
const TUERBREITE = 1.5, LOCHBREITE = 1.3, KLAPPENBREITE = 1.1;
const SCHEIBE = { breite: 2.1, unten: 1.3, oben: 2.7 } as const;

// ---------------------------------------------------------------- Farben

/** Jeder Raum hat seine Farbe. Wer sich umschaut, weiß ohne Karte, wo er ist. */
const TAPETE: Record<Raum, Anstrich> = {
  start: { farbe: '#efcfb9', muster: 'stift' },
  kinder: { muster: 'schlafen' },
  flur: { farbe: '#f0e2bd', muster: 'stift' },
  kueche: { muster: 'kueche' },
  wohn: { muster: 'wohnen' },
};
const PAPPE_AUSSEN: Anstrich = { farbe: FARBE.pappe, muster: 'pappe' };
const SCHNITTKANTE: Anstrich = { muster: 'welle' };
const LEISTE: Anstrich = { farbe: FARBE.creme, muster: 'stift' };
const HOLZ: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.1 };
/** Grün heißt überall: Hier geht es weiter. */
const FREIGRUEN = FARBE.blattgruen;

type Zufall = () => number;
const kreis = (r: number, ecken: number): P2[] => Array.from({ length: ecken }, (_, i): P2 => [Math.cos((i / ecken) * 2 * Math.PI) * r, Math.sin((i / ecken) * 2 * Math.PI) * r]);
const kasten = (b: number, h: number): P2[] => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
/** Umriss einer Bodenfläche in der Zeichenebene von `amBoden`, die nach hinten zählt. */
const alsUmriss = (f: Kanten): P2[] => [[f.x0, -f.z1], [f.x1, -f.z1], [f.x1, -f.z0], [f.x0, -f.z0]];

// ---------------------------------------------------------------- Wände

/** Eine Wand längs einer Achse. `vorn` ist die Seite nach +z oder +x; `null` ist draußen. */
interface Wandzug { achse: 'x' | 'z'; mitte: number; a: number; b: number; vorn: Raum | null; hinten: Raum | null }
/** Öffnung in Weltmaßen längs der Wand. */
interface Oeffnung { von: number; bis: number; unten: number; oben: number }

const AUSSEN = WAND.dicke;
const WANDZUEGE: readonly Wandzug[] = [
  // Innen
  { achse: 'z', mitte: LINIE.x1, a: INNEN.z0, b: LINIE.z, vorn: 'flur', hinten: 'kinder' },
  { achse: 'z', mitte: LINIE.x1, a: LINIE.z, b: INNEN.z1, vorn: 'flur', hinten: 'start' },
  { achse: 'z', mitte: LINIE.x2, a: INNEN.z0, b: LINIE.z, vorn: 'kueche', hinten: 'flur' },
  { achse: 'z', mitte: LINIE.x2, a: LINIE.z, b: INNEN.z1, vorn: 'wohn', hinten: 'flur' },
  { achse: 'x', mitte: LINIE.z, a: INNEN.x0, b: LINIE.x1 - HALB, vorn: 'start', hinten: 'kinder' },
  { achse: 'x', mitte: LINIE.z, a: LINIE.x2 + HALB, b: INNEN.x1, vorn: 'wohn', hinten: 'kueche' },
  // Außen
  { achse: 'x', mitte: INNEN.z0 - HALB, a: INNEN.x0 - AUSSEN, b: LINIE.x1, vorn: 'kinder', hinten: null },
  { achse: 'x', mitte: INNEN.z0 - HALB, a: LINIE.x1, b: LINIE.x2, vorn: 'flur', hinten: null },
  { achse: 'x', mitte: INNEN.z0 - HALB, a: LINIE.x2, b: INNEN.x1 + AUSSEN, vorn: 'kueche', hinten: null },
  { achse: 'x', mitte: INNEN.z1 + HALB, a: INNEN.x0 - AUSSEN, b: LINIE.x1, vorn: null, hinten: 'start' },
  { achse: 'x', mitte: INNEN.z1 + HALB, a: LINIE.x1, b: LINIE.x2, vorn: null, hinten: 'flur' },
  { achse: 'x', mitte: INNEN.z1 + HALB, a: LINIE.x2, b: INNEN.x1 + AUSSEN, vorn: null, hinten: 'wohn' },
  { achse: 'z', mitte: INNEN.x0 - HALB, a: INNEN.z0, b: LINIE.z, vorn: 'kinder', hinten: null },
  { achse: 'z', mitte: INNEN.x0 - HALB, a: LINIE.z, b: INNEN.z1, vorn: 'start', hinten: null },
  { achse: 'z', mitte: INNEN.x1 + HALB, a: INNEN.z0, b: LINIE.z, vorn: null, hinten: 'kueche' },
  { achse: 'z', mitte: INNEN.x1 + HALB, a: LINIE.z, b: INNEN.z1, vorn: null, hinten: 'wohn' },
];
const um = (mitte: number, breite: number, unten: number, oben: number): Oeffnung => ({ von: mitte - breite / 2, bis: mitte + breite / 2, unten, oben });
/** Alle Öffnungen, nach der Wandlinie, auf der sie liegen. */
const OEFFNUNGEN: readonly (Oeffnung & { achse: 'x' | 'z'; mitte: number })[] = [
  ...TUEREN.map((t) => ({ achse: t.an === 'z' ? 'x' as const : 'z' as const, mitte: LINIE[t.an], von: t.von, bis: t.bis, unten: 0, oben: STURZ })),
  { achse: 'z', mitte: LINIE.x1, ...um(SPALT.a.z, TUERBREITE, 0, STURZ) },
  { achse: 'x', mitte: LINIE.z, ...um(LOCH.a.x, LOCHBREITE, 0, SCHNITT) },
  { achse: 'x', mitte: INNEN.z0 - HALB, ...um(KLAPPE.a.x, KLAPPENBREITE, 0, SCHNITT) },
  { achse: 'z', mitte: INNEN.x1 + HALB, ...um(FENSTER.a.z, SCHEIBE.breite, SCHEIBE.unten, SCHEIBE.oben) },
];

/** Wandmaße: x längs, y hoch, Vorderseite bei z = 0. Längs einer z-Wand zählt x von vorn nach hinten. */
const wandlage = (w: Wandzug): Matrix4 => (w.achse === 'x' ? lage(w.a, 0, w.mitte + HALB) : lage(w.mitte + HALB, 0, w.b, Math.PI / 2));
const laengs = (w: Wandzug, welt: number): number => (w.achse === 'x' ? welt - w.a : w.b - welt);

function wand(k: Bastler, unten: Bone, oben: Bone, w: Wandzug): void {
  const l = w.b - w.a, farbe = (r: Raum | null): Anstrich => (r ? TAPETE[r] : PAPPE_AUSSEN);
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

function bild(k: Bastler, x: number, y: number, b: number, h: number, muster: Muster, dreh: number): void {
  k.bei(lage(x, y, 0.03, 0, 0, dreh), () => {
    k.blatt([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]], { muster, linie: 1 }, [], 0.004);
    k.streifen(-b / 2, h / 2, 0.34, 0.14, 0.75);
    k.streifen(b / 2, h / 2, 0.34, 0.14, -0.75);
  });
}

/** Bilder an den Wänden, in Weltmaßen; `dreh` wie bei `lage`: 0 schaut nach +z. */
function bilder(k: Bastler): void {
  const an = (x: number, y: number, z: number, dreh: number, b: number, h: number, muster: Muster, schief: number): void => k.bei(lage(x, y, z, dreh), () => bild(k, 0, 0, b, h, muster, schief));
  const n = INNEN.z0, s = INNEN.z1, w = INNEN.x0, o = INNEN.x1, R = Math.PI / 2;
  an(3.4, 2.1, n, 0, 1.6, 1.6, 'wirDrei', 0.05);
  an(16.2, 2.2, n, 0, 1, 1.1, 'herz', -0.05);
  an(20.4, 2.3, n, 0, 1.2, 1.2, 'heftseite', 0.04);
  an(w, 2.1, 12.9, R, 1.5, 1.5, 'heftseite', -0.04);
  an(w, 2.2, 3.4, R, 1.4, 1.4, 'herz', 0.06);
  an(o, 2.2, 10.7, -R, 1.3, 1.3, 'wirDrei', -0.05);
  an(9.2, 2.1, s, Math.PI, 1.7, 1.5, 'wirDrei', 0.04);
  an(20, 2.2, s, Math.PI, 1.5, 1.5, 'herz', -0.05);
  an(27, 2.1, s, Math.PI, 1.6, 1.4, 'heftseite', 0.05);
  an(LINIE.x2 - HALB, 2.1, 15.6, -R, 1.5, 1.6, 'wirDrei', 0.03);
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

function boeden(k: Bastler, z: Zufall): void {
  const { x0, x1, z0, z1 } = INNEN, { x1: l1, x2: l2, z: q } = LINIE;
  dielen(k, z, { x0, x1: l1, z0: q, z1 }, ['#e3bf88', '#dbb57e', '#e8c894', '#d6ad74'], 0.86, 4.2);
  const matten = ['#a9cbd4', '#f3dfa6', '#e9b9ab', '#bcd9a8'];
  kacheln(k, { x0, x1: l1, z0, z1: q }, 1.5, (i, j) => matten[(i + 2 * j) % 4]!, 'stift');
  dielen(k, z, { x0: l1, x1: l2, z0, z1 }, ['#cf9f72', '#c79668', '#d6a97e'], 0.9, 5.2);
  kacheln(k, { x0: l2, x1, z0, z1: q }, 1.3, (i, j) => ((i + j) % 2 ? '#dfe9e2' : '#a8c9c3'), 'papier');
  dielen(k, z, { x0: l2, x1, z0: q, z1 }, ['#b98a63', '#b08058', '#c3956d'], 0.86, 4.6);
  teppich(k, 14.4, 7.6, 1.9, 10.4, FARBE.terrakotta, FARBE.creme);
  teppich(k, 23.4, 14.2, 6.4, 4.6, '#7fa3ad', FARBE.creme);
  // An den Wänden ist der Boden dunkler, sonst schwebten sie.
  const saum = (x: number, zz: number, dreh: number, halb: number): void => k.bei(amBoden(x, 0.02, zz, dreh), () => k.fleck(FLECK.kante, halb, 0.4, FARBE.loch, 0.28, 0.28));
  for (const r of [{ x0, x1: l1 - HALB, z0, z1: q - HALB }, { x0, x1: l1 - HALB, z0: q + HALB, z1 }, { x0: l1 + HALB, x1: l2 - HALB, z0, z1 }, { x0: l2 + HALB, x1, z0, z1: q - HALB }, { x0: l2 + HALB, x1, z0: q + HALB, z1 }]) {
    const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2;
    saum(mx, r.z1 - 0.4, 0, (r.x1 - r.x0) / 2);
    saum(mx, r.z0 + 0.4, Math.PI, (r.x1 - r.x0) / 2);
    saum(r.x0 + 0.4, mz, -Math.PI / 2, (r.z1 - r.z0) / 2);
    saum(r.x1 - 0.4, mz, Math.PI / 2, (r.z1 - r.z0) / 2);
  }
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

// ---------------------------------------------------------------- Podest, Kriechgang und Garten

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
  // Unter dem Boden: dunkle Pappe, ein Rohr und Stützen neben den beiden Gängen. Zu sehen nur, während jemand kriecht.
  k.bei(amBoden(0, -tief + 0.03, 0), () => k.blatt(alsUmriss(PODEST), { farbe: '#8d6a4b', muster: 'pappe' }));
  for (const [[ax, az], [bx, bz]] of [[[BRETT.a.x, BRETT.a.z], [BRETT.b.x, BRETT.b.z]], [[LUKE.a.x, LUKE.a.z], [LUKE.b.x, LUKE.b.z]]] as const) {
    const l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
    for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) k.bei(lage(ax + ((bx - ax) * i) / 4 + nx * s, -tief, az + ((bz - az) * i) / 4 + nz * s), () => k.quader(0.2, tief - 0.06, 0.2, { ...HOLZ, farbe: FARBE.holzTief }));
    k.schlauch([[ax - 0.6 + nx * 0.75, -tief + 0.24, az + nz * 0.75], [bx + 0.6 + nx * 0.75, -tief + 0.24, bz + nz * 0.75]], 0.09, 6, { farbe: FARBE.blaugrau, linie: 0.9 });
  }
}

function garten(k: Bastler, z: Zufall, ecken: number): void {
  const { x0, x1, z0, z1 } = PODEST;
  // Gartenzaun aus Eisstielen. Vor dem Alien fehlt er: Dort griffe es ständig darüber hinweg.
  const latte = (x: number, zz: number, dreh: number): void => k.bei(lage(x, -0.04, zz, dreh), () => k.quader(0.34, 0.9 + z() * 0.18, 0.07, { farbe: z() < 0.5 ? FARBE.creme : '#efd9ae', muster: 'dielen', linie: 0.8 }));
  for (let x = x0 + 0.4; x < x1; x += 1.05) latte(x, z0 + 0.25, 0);
  for (let zz = z0 + 0.8; zz < z1; zz += 1.05) { latte(x1 - 0.25, zz, Math.PI / 2); if (zz < INNEN.z0 - 0.6) latte(x0 + 0.25, zz, Math.PI / 2); }
  k.bei(lage((x0 + x1) / 2, 0.42, z0 + 0.32), () => k.quader(x1 - x0 - 0.4, 0.14, 0.06, { ...HOLZ, linie: 0.8 }));
  k.bei(lage(x1 - 0.32, 0.42, (z0 + z1) / 2, Math.PI / 2), () => k.quader(z1 - z0 - 0.4, 0.14, 0.06, { ...HOLZ, linie: 0.8 }));
  // Trittsteine von der Haustür zum Zaun, damit man sieht, dass es dort weitergeht.
  for (const [i, zz] of [-1.2, -2.2, -3.2].entries()) k.bei(amBoden(KLAPPE.b.x + (i % 2 ? 0.25 : -0.2), -0.02, zz), () => k.blatt(kreis(0.42, 8), { farbe: '#d9d2c3', muster: 'papier', linie: 1 }));
  k.bei(lage(KLAPPE.b.x, -0.03, -0.95), () => k.quader(1.7, 0.05, 0.7, { farbe: FARBE.terrakotta, muster: 'stoff', linie: 1 }));
  const blume = (x: number, zz: number, farbe: string): void => k.bei(lage(x, -0.04, zz), () => {
    const h = 0.4 + z() * 0.3;
    k.schlauch([[0, 0, 0], [0.04, h, 0]], 0.03, 4, { farbe: FARBE.laubTief, linie: 0 });
    k.bei(lage(0.04, h, 0), () => { k.drehkoerper([[0, -0.06], [0.22, 0.02], [0.2, 0.08], [0, 0.05]], Math.min(8, ecken), { farbe, linie: 0.7 }); k.kugel(0.08, 5, { farbe: FARBE.senf, linie: 0 }); });
  });
  const toene = [FARBE.terrakotta, FARBE.creme, FARBE.pflaume, FARBE.senf];
  for (let i = 0; i < 16; i++) blume(1 + i * 2.05 + (Math.abs(1 + i * 2.05 - KLAPPE.b.x) < 1.3 ? 1.2 : 0), z0 + 0.8 + z() * 0.7, toene[i % 4]!);
  for (let i = 0; i < 7; i++) blume(x1 - 0.8 - z() * 0.5, 5 + i * 1.9 + (Math.abs(5 + i * 1.9 - FENSTER.b.z) < 1 ? 1.1 : 0), toene[(i + 2) % 4]!);
  // Ein Busch in jeder Gartenecke.
  for (const [x, zz, r] of [[x1 - 1.6, z0 + 1.7, 1], [x0 + 1.3, z0 + 1.5, 0.9], [22.4, -1.7, 0.75]] as const) k.bei(lage(x, r * 0.5, zz), () => {
    k.kugel(r, Math.min(9, ecken), { farbe: FARBE.laub, muster: 'stift', linie: 1.2 }, r * 0.8);
    k.bei(lage(r * 0.7, -r * 0.1, 0.2), () => k.kugel(r * 0.6, Math.min(8, ecken), { farbe: FARBE.laubTief, muster: 'stift', linie: 1.1 }, r * 0.5));
  });
}

// ---------------------------------------------------------------- Möbel

const TISCHTUCH = [FARBE.creme, '#cfe0d0', '#f0dca8', '#e7bdb0', '#cddde2'];
const MOEBELBAU: Record<MoebelArt, (k: Bastler, m: Moebel, ecken: number, nr: number) => void> = {
  tisch(k, { b, t, y: h }, _ecken, nr) {
    k.bei(lage(0, h - PLATTE, 0), () => k.quader(b, PLATTE, t, { ...HOLZ, muster: 'tischholz' }));
    // Ein Läufer quer darüber: Von oben sieht man daran, dass dies eine Platte ist und kein Boden.
    k.bei(amBoden(0, h + 0.008, 0), () => k.blatt(kasten(b * 0.94, t * 0.5), { farbe: TISCHTUCH[nr % 5]!, muster: 'stoff', linie: 0.9 }));
    for (const s of [-1, 1]) k.bei(lage(0, h - PLATTE / 2, s * (t / 2 + 0.006), s > 0 ? 0 : Math.PI), () => k.zug([[-b * 0.45, 0], [b * 0.45, 0]], FARBE.creme, 1.8, 0));
  },
  bett(k, { b, t, y: h }) {
    k.bei(lage(0, h - PLATTE, 0), () => k.quader(b, PLATTE * 0.6, t, { ...HOLZ, farbe: FARBE.terrakotta, muster: 'stift' }));
    k.bei(lage(0, h - PLATTE * 0.4, 0), () => k.quader(b - 0.1, PLATTE * 0.4, t - 0.1, { farbe: FARBE.creme, muster: 'papier', linie: 0.9 }));
    k.bei(amBoden(0, h + 0.008, 0), () => {
      k.blatt([[-b * 0.2, -t * 0.47], [b * 0.48, -t * 0.47], [b * 0.48, t * 0.47], [-b * 0.2, t * 0.47]], { farbe: '#8fb4c0', muster: 'stoff', linie: 1 });
      k.blatt([[-b * 0.46, -t * 0.32], [-b * 0.26, -t * 0.32], [-b * 0.26, t * 0.32], [-b * 0.46, t * 0.32]], { farbe: '#f5e4b4', muster: 'stoff', linie: 1 });
      for (const y of [-0.3, 0, 0.3]) k.zug([[-b * 0.18, y * t], [b * 0.46, y * t]], FARBE.creme, 3.4);
    });
  },
  bank(k, { b, t, y: h }) {
    const n = 3;
    for (let i = 0; i < n; i++) k.bei(lage(((i - 1) * b) / n, h - PLATTE, 0), () => k.quader(b / n - 0.05, PLATTE, t, { ...HOLZ, farbe: i % 2 ? '#8fb4c0' : '#7fa7b4', muster: 'stift' }));
  },
  zeile(k, { b, t, y: h }, ecken) {
    k.quader(b, h - 0.12, t - 0.1, { farbe: '#f1e6cc', muster: 'stift', linie: 1.2 });
    k.bei(lage(0, h - 0.12, 0), () => k.quader(b, 0.12, t, { ...HOLZ, muster: 'tischholz' }));
    k.bei(lage(0, 0, t / 2 - 0.05 + 0.008), () => {
      const n = 5, s = b / n;
      for (let i = 0; i < n; i++) {
        const x = -b / 2 + s * (i + 0.5);
        k.blatt([[x - s * 0.44, 0.14], [x + s * 0.44, 0.14], [x + s * 0.44, h - 0.22], [x - s * 0.44, h - 0.22]], { farbe: i === 1 ? '#5f6a72' : '#e2c98f', muster: 'stift', linie: 1 });
        if (i === 1) k.blatt([[x - s * 0.32, 0.36], [x + s * 0.32, 0.36], [x + s * 0.32, h - 0.44], [x - s * 0.32, h - 0.44]], { farbe: '#2f3438', linie: 1.2, linienfarbe: FARBE.creme }, [], 0.006);
        k.zug([[x - s * 0.18, h - 0.32], [x + s * 0.18, h - 0.32]], FARBE.terrakotta, 5);
      }
    });
    k.bei(amBoden(-b * 0.2, h + 0.008, 0), () => { for (const [x, y] of [[-0.4, 0.26], [0.4, 0.26], [-0.4, -0.3], [0.4, -0.3]] as const) { k.blatt(kreis(0.24, 12).map(([p, q]): P2 => [p + x, q + y]), { farbe: '#4a4f55', linie: 1 }); k.bogen(x, y, 0.13, FARBE.terrakotta, 3, 0, 6.3, 10); } });
    k.bei(amBoden(b * 0.22, h + 0.008, 0), () => { k.blatt(kasten(1.3, 0.8), { farbe: '#9fb6bb', linie: 1.2 }); k.blatt(kasten(1.1, 0.6), { farbe: '#c9dbdd', linie: 0.8 }, [], 0.004); });
    k.bei(lage(b * 0.22, h, -t * 0.34), () => k.schlauch([[0, 0, 0], [0, 0.5, 0], [0, 0.6, 0.16], [0, 0.46, 0.3]], 0.06, Math.min(6, ecken), { farbe: '#c9d3d3', linie: 0.9 }));
  },
  sofa(k, { b, t, y: h }) {
    const stoff: Anstrich = { farbe: FARBE.pflaume, muster: 'stoff', linie: 1.2 };
    k.quader(b, h - 0.2, t, stoff);
    for (const s of [-1, 1]) k.bei(lage((s * b) / 4, h - 0.2, 0), () => k.quader(b / 2 - 0.05, 0.2, t, { ...stoff, farbe: '#93506f' }));
  },
  lehne(k, { b, t, y: h }) {
    k.quader(b, h, t, { farbe: FARBE.pflaume, muster: 'stoff', linie: 1.2 });
    k.bei(lage(0, 0, -t / 2 - 0.008, Math.PI), () => { for (const x of [-b / 3, 0, b / 3]) k.bei(lage(x, h * 0.78, 0), () => k.blatt(kreis(0.09, 7), { farbe: FARBE.senf, linie: 0.8 })); });
  },
  kommode(k, { b, t, y: h }) {
    k.quader(b, h - 0.08, t - 0.06, { ...HOLZ, farbe: '#c98f5f', muster: 'tischholz' });
    k.bei(lage(0, h - 0.08, 0), () => k.quader(b, 0.08, t, HOLZ));
    k.bei(lage(-b / 2 - 0.008, 0, 0, -Math.PI / 2), () => {
      for (const y of [0.1, 0.46, 0.8]) for (const s of [-1, 1]) {
        const x = (s * t) / 4;
        k.blatt([[x - t * 0.22, y], [x + t * 0.22, y], [x + t * 0.22, y + 0.28], [x - t * 0.22, y + 0.28]], { farbe: '#e0b27e', muster: 'dielen', linie: 1 });
        k.bei(lage(x, y + 0.14, 0.01), () => k.blatt(kreis(0.05, 6), { farbe: FARBE.creme, linie: 0.8 }));
      }
    });
  },
  buecher(k, { b, t, y: h }, _ecken, nr) {
    const toene = nr % 2 ? [FARBE.laub, FARBE.creme, FARBE.pflaume] : [FARBE.pflaume, FARBE.senf, FARBE.blaugrau];
    const hoehen = [0.4, 0.32, 0.28], rueck = [0, 0.05, -0.07];
    let y = 0;
    for (const [i, anteil] of hoehen.entries()) {
      const bb = b - i * 0.14, tt = t - i * 0.1, hh = h * anteil, deckel = 0.045, einband: Anstrich = { farbe: toene[i]!, muster: 'stift', linie: 1.1 };
      k.bei(lage(rueck[i]!, y, 0), () => {
        k.quader(bb, deckel, tt, einband);
        k.bei(lage(0, hh - deckel, 0), () => k.quader(bb, deckel, tt, einband));
        k.bei(lage(0, deckel, -0.03), () => k.quader(bb - 0.1, hh - 2 * deckel, tt - 0.1, { farbe: FARBE.papier, muster: 'papier', linie: 0 }));
        k.bei(lage(0, 0, tt / 2 - 0.02), () => k.quader(bb, hh, 0.05, einband));
        for (const x of [-bb * 0.34, bb * 0.34]) k.linie([x, 0.04, tt / 2 + 0.01], [x, hh - 0.04, tt / 2 + 0.01], 3, FARBE.creme);
      });
      y += hh;
    }
    k.bei(amBoden(rueck[2]!, h + 0.006, 0), () => k.zug([[-b * 0.36, -t * 0.32], [b * 0.36, -t * 0.32], [b * 0.36, t * 0.32], [-b * 0.36, t * 0.32]], FARBE.creme, 2, 0.004, true));
  },
  streichholz(k, { b, t, y: h }) {
    k.quader(b - 0.1, h - 0.06, t - 0.06, { farbe: FARBE.creme, muster: 'papier', linie: 1 });
    k.bei(lage(-0.05, 0, 0), () => k.quader(b - 0.22, h, t, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.2 }));
    k.bei(amBoden(-0.05, h + 0.006, 0), () => {
      const [x, y] = [b * 0.32, t * 0.34];
      k.blatt([[-x, -y], [x, -y], [x, y], [-x, y]], { farbe: FARBE.creme, muster: 'papier', linie: 0.8 });
      k.zug([[-x * 0.6, -y * 0.5], [x * 0.35, y * 0.4]], FARBE.holzTief, 4);
      k.bogen(x * 0.42, y * 0.48, 0.06, FARBE.terrakotta, 5, 0, 7, 7);
    });
    // Reibfläche.
    for (const s of [0, Math.PI]) k.bei(lage(-0.05, h * 0.5, 0, s), () => k.bei(lage(0, 0, t / 2 + 0.006), () => k.blatt([[-b * 0.4, -h * 0.26], [b * 0.4, -h * 0.26], [b * 0.4, h * 0.26], [-b * 0.4, h * 0.26]], { farbe: '#8a5a4a', muster: 'stoff', linie: 0.7 })));
  },
  garnrolle(k, { b, y: h }, ecken, nr) {
    const r = b / 2, holz: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.1 }, faden = nr % 2 ? FARBE.terrakotta : FARBE.laub;
    k.drehkoerper([[0, 0], [r, 0], [r, 0.12], [r * 0.72, 0.24], [0, 0.24]], ecken, holz);
    k.drehkoerper([[r * 0.7, 0.2], [r * 0.86, h * 0.35], [r * 0.86, h * 0.65], [r * 0.7, h - 0.2]], ecken, { farbe: faden, muster: 'stoff', linie: 0.9 });
    k.drehkoerper([[0, h - 0.24], [r * 0.72, h - 0.24], [r, h - 0.12], [r, h], [0, h]], ecken, holz);
    for (const a of [0.38, 0.5, 0.62]) k.bei(amBoden(0, h * a, 0), () => k.bogen(0, 0, r * 0.875, FARBE.tinte, 0.7, 0, Math.PI * 2, ecken));
    k.bei(amBoden(0, h + 0.006, 0), () => k.blatt(kreis(r * 0.26, 8), { farbe: FARBE.loch, linie: 0.8 }));
  },
  radiergummi(k, { b, t, y: h }) {
    k.quader(b, h - 0.03, t - 0.06, { farbe: '#f0d3c8', muster: 'papier', linie: 1.1 });
    k.bei(lage(b * 0.14, 0, 0), () => k.quader(b * 0.68, h, t, { farbe: FARBE.pflaume, muster: 'stift', linie: 1.1 }));
    k.bei(amBoden(b * 0.14, h + 0.006, 0), () => { for (const y of [-t * 0.22, t * 0.22]) k.zug([[-b * 0.33, y], [b * 0.33, y]], FARBE.creme, 4); });
  },
  wuerfel(k, { b, t, y: ganz }, ecken) {
    // Ein Würfel muss würfelig aussehen. Ist der Körper höher als breit, steht er deshalb auf einer flachen Schachtel.
    const sockel = Math.max(0, ganz - b), h = ganz - sockel;
    if (sockel > 0) k.quader(b, sockel, t, { farbe: FARBE.senf, muster: 'stift', linie: 1.1 });
    k.bei(lage(0, sockel, 0), () => {
      k.quader(b, h, t, { farbe: FARBE.creme, muster: 'papier', linie: 1.3 });
      const augen = (m: Matrix4, halb: number, ...p: P2[]): void => k.bei(m, () => {
        for (const [x, y] of p) k.bei(lage(x * halb * 0.55, y * halb * 0.55, 0.008), () => k.blatt(kreis(b * 0.1, Math.min(10, ecken)), { farbe: FARBE.terrakotta, linie: 0.7 }));
      });
      const m = h / 2;
      augen(amBoden(0, h, 0), b / 2, [-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]);
      augen(lage(0, m, t / 2), b / 2, [-1, 1], [0, 0], [1, -1]);
      augen(lage(0, m, -t / 2, Math.PI), b / 2, [-1, 1], [1, 1], [-1, -1], [1, -1]);
      augen(lage(b / 2, m, 0, Math.PI / 2), t / 2, [0, 0]);
      augen(lage(-b / 2, m, 0, -Math.PI / 2), t / 2, [-1, -1], [1, 1]);
    });
  },
};

function moebel(k: Bastler, m: Moebel, ecken: number, nr: number): void {
  k.bei(amBoden(m.x, 0.024, m.z), () => k.fleck(FLECK.kasten, m.b / 2 + 0.4, m.t / 2 + 0.4, FARBE.tinte, 0.5, 0.5));
  k.bei(lage(m.x, 0, m.z), () => MOEBELBAU[m.art](k, m, ecken, nr));
}
function beine(k: Bastler): void {
  for (const b of BEINE) k.bei(lage(b.x, 0, b.z), () => k.drehkoerper([[BEIN.radius * 0.7, 0], [BEIN.radius, b.y]], 6, { farbe: FARBE.holzTief, muster: 'dielen', linie: 1 }));
}

// ---------------------------------------------------------------- Durchgänge

/** Knochen eines Durchgangs. `teile` bewegen sich, `frei` ist zu sehen, wenn man durchkommt oder es aufdrücken kann, `sperre`, wenn nicht. */
interface Durchgangsknochen { teile: Bone[]; frei: Bone; sperre: Bone }

/** Grüner Klebezettel auf dem Boden, der Pfeil zeigt zum Durchgang. Bei `dreh` = 0 zeigt er nach −z. */
function zettel(k: Bastler, x: number, z: number, dreh: number, zufall: Zufall): void {
  k.bei(amBoden(x, 0.03, z, dreh + (zufall() - 0.5) * 0.14), () => {
    k.blatt(schnitt(-0.4, -0.4, 0.4, 0.4, zufall, 0.02), { farbe: FREIGRUEN, muster: 'papier', linie: 1 });
    k.zug([[0, -0.25], [0, 0.25]], FARBE.tinte, 4.4, 0.008);
    k.zug([[-0.2, 0.05], [0, 0.27], [0.2, 0.05]], FARBE.tinte, 4.4, 0.008);
  });
}
/** Schild über einem Ausgang nach draußen, von beiden Seiten zu lesen: ein Männchen, das läuft. */
function fluchtschild(k: Bastler, x: number, y: number, z: number, dreh: number): void {
  k.bei(lage(x, y, z, dreh), () => {
    k.quader(1.3, 0.62, 0.06, { farbe: FARBE.laub, muster: 'stift', linie: 1.3 });
    for (const s of [1, -1]) k.bei(lage(0, 0.31, s * 0.036, s > 0 ? 0 : Math.PI), () => {
      k.bogen(-0.2, 0.17, 0.06, FARBE.creme, 4, 0, 7, 8);
      k.zug([[-0.24, 0.08], [-0.3, -0.06], [-0.42, -0.2]], FARBE.creme, 4);
      k.zug([[-0.3, -0.06], [-0.16, -0.1], [-0.14, -0.22]], FARBE.creme, 4);
      k.zug([[-0.4, 0.02], [-0.24, 0.06], [-0.1, -0.01]], FARBE.creme, 4);
      k.zug([[0.06, 0], [0.42, 0]], FARBE.creme, 5);
      k.zug([[0.28, 0.13], [0.44, 0], [0.28, -0.13]], FARBE.creme, 5);
    });
  });
}
/** Rotes Klebeband über Kreuz: Hier geht es diese Runde nicht. Zeichenebene, Mitte im Ursprung. */
function kreuz(k: Bastler, b: number, h: number): void {
  const l = Math.hypot(b, h), w = Math.atan2(h, b);
  for (const s of [1, -1]) k.streifen(0, 0, l, 0.2, s * w, 0.02 + s * 0.004, FARBE.terrakotta);
}

function durchgaenge(k: Bastler, z: Zufall): Durchgangsknochen[] {
  const satz = (nr: number, teile: number): Durchgangsknochen => ({ teile: Array.from({ length: teile }, (_, i) => k.gelenk(`teil-${nr}-${i}`)), frei: k.gelenk(`frei-${nr}`), sperre: k.gelenk(`sperre-${nr}`) });
  const alle = [satz(0, 1), satz(1, 0), satz(2, 2), satz(3, 1), satz(4, 1), satz(5, 2)], [spalt, loch, brett, klappe, fenster, luke] = alle as [Durchgangsknochen, Durchgangsknochen, Durchgangsknochen, Durchgangsknochen, Durchgangsknochen, Durchgangsknochen];
  const R = Math.PI / 2;

  // Tür zum Flur, einen Spalt offen. Das Blatt hängt an seiner Angel, x zeigt vom Scharnier zur Klinke.
  k.an(spalt.teile[0]!, () => k.bei(lage(TUERBREITE / 2, 0.02, 0), () => {
    k.quader(TUERBREITE - 0.04, STURZ - 0.06, 0.1, { farbe: '#b9d0c9', muster: 'tischholz', quer: true, linie: 1.3 });
    for (const s of [1, -1]) k.bei(lage(0, 0, s * 0.056, s > 0 ? 0 : Math.PI), () => {
      for (const y of [0.2, 1.3]) k.zug([[-0.5, y], [0.5, y], [0.5, y + 0.9], [-0.5, y + 0.9]], '#6f938a', 2.4, 0, true);
      k.bei(lage(s * 0.58, 1.16, 0.04), () => k.kugel(0.08, 6, { farbe: FARBE.senf, linie: 0.8 }));
    });
  }));
  k.an(spalt.frei, () => { zettel(k, SPALT.a.x - 0.75, SPALT.a.z, -R, z); zettel(k, SPALT.b.x + 0.75, SPALT.b.z, R, z); });
  k.an(spalt.sperre, () => { for (const s of [1, -1]) k.bei(lage(LINIE.x1 + s * 0.1, 0.6, SPALT.a.z, s * R), () => kreuz(k, 1.6, 0.9)); });

  // Das Loch hat gefressene Ränder; der Umriss sitzt in der rechteckigen Öffnung der Wand.
  const h = SCHNITT, r = LOCHBREITE / 2, biss: P2[] = [[-r, 0], [-0.46, 0], [-0.55, 0.24], [-0.44, 0.5], [-0.22, 0.74], [0.06, 0.68], [0.28, 0.78], [0.5, 0.52], [0.44, 0.3], [0.53, 0], [r, 0], [r, h], [-r, h]];
  k.bei(lage(LOCH.a.x, 0, LINIE.z + HALB), () => k.platte(biss, WAND.dicke, { ...TAPETE.start, linie: 0 }, TAPETE.kinder, { muster: 'welle', linie: 0.8 }));
  for (const s of [1, -1]) k.bei(lage(LOCH.a.x, 0, LINIE.z + s * (HALB + 0.012), s > 0 ? 0 : Math.PI), () => {
    const rand = biss.slice(1, 10).map(([x, y]): P2 => [x * (s > 0 ? 1 : -1), y]);
    k.zug(rand, FARBE.pappeTief, 5, 0);
    k.zug(rand, FARBE.tinte, 1.4, 0.004);
  });
  k.an(loch.frei, () => { zettel(k, LOCH.a.x, LOCH.a.z + 0.75, 0, z); zettel(k, LOCH.b.x, LOCH.b.z - 0.75, Math.PI, z); });
  k.an(loch.sperre, () => { for (const s of [1, -1]) k.bei(lage(LOCH.a.x, 0.44, LINIE.z + s * (HALB + 0.03), s > 0 ? 0 : Math.PI), () => { k.blatt(kasten(1.5, 0.86), { farbe: FARBE.pappeHell, muster: 'pappe', linie: 1.2 }); kreuz(k, 1.5, 0.8); }); });

  // Klappen im Boden. Das Loch ist nur gemalt: Wer hindurchkriecht, für den löst sich der Boden ohnehin auf.
  const grube = (x: number, zz: number, b: number, t: number): void => k.bei(amBoden(x, 0.026, zz), () => {
    k.blatt(kasten(b, t), { farbe: '#2a1f1d', linie: 1.6 });
    k.blatt([[-b / 2, t / 2 - 0.2], [b / 2, t / 2 - 0.2], [b / 2, t / 2], [-b / 2, t / 2]], { farbe: FARBE.holzTief, muster: 'dielen', linie: 0.8 }, [], 0.004);
  });
  for (const [i, p] of [BRETT.a, BRETT.b].entries()) {
    grube(p.x, p.z, 1.7, 0.95);
    k.an(brett.teile[i]!, () => {
      for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.24), () => k.quader(1.8, 0.07, 0.46, { ...HOLZ, farbe: i ? '#c3956d' : '#e8c894' }));
      for (const x of [-0.75, 0.75]) for (const s of [-1, 1]) k.bei(amBoden(x, 0.076, s * 0.24), () => k.blatt(kreis(0.05, 6), { farbe: '#6b6f73', linie: 0.7 }));
    });
  }
  k.an(brett.frei, () => { zettel(k, BRETT.a.x, BRETT.a.z - 1.15, Math.PI, z); zettel(k, BRETT.b.x, BRETT.b.z - 1.15, Math.PI, z); });
  k.an(brett.sperre, () => { for (const p of [BRETT.a, BRETT.b]) k.bei(amBoden(p.x, 0.1, p.z), () => kreuz(k, 1.9, 0.9)); });

  // Haustür am Ende des Flurs, unten darin die Katzenklappe.
  k.an(klappe.teile[0]!, () => k.bei(lage(0, -SCHNITT + 0.04, 0), () => {
    k.quader(KLAPPENBREITE - 0.06, SCHNITT - 0.06, 0.07, { farbe: FARBE.senf, muster: 'stift', linie: 1.3 });
    for (const s of [1, -1]) k.bei(lage(0, 0.42, s * 0.042, s > 0 ? 0 : Math.PI), () => {
      // Pfote.
      k.blatt(kreis(0.13, 9), { farbe: FARBE.tinte });
      for (const w of [-0.75, -0.25, 0.25, 0.75]) k.bei(lage(Math.sin(w) * 0.24, 0.02 + Math.cos(w) * 0.2, 0), () => k.blatt(kreis(0.055, 7), { farbe: FARBE.tinte }));
    });
  }));
  k.an(klappe.frei, () => { fluchtschild(k, KLAPPE.a.x, 2.68, INNEN.z0 + 0.12, 0); zettel(k, KLAPPE.a.x, KLAPPE.a.z + 0.95, 0, z); });
  k.an(klappe.sperre, () => { for (const [zz, dreh] of [[INNEN.z0 + 0.02, 0], [INNEN.z0 - WAND.dicke - 0.02, Math.PI]] as const) k.bei(lage(KLAPPE.a.x, SCHNITT / 2, zz, dreh), () => kreuz(k, 1.4, 0.8)); });

  // Fenster über der Kommode. Der Rahmen bleibt auch für das Alien stehen, sonst sähe es den Ausgang nicht.
  const { breite, unten, oben } = SCHEIBE, fx = INNEN.x1 + HALB, fz = FENSTER.a.z;
  for (const s of [-1, 1]) k.bei(lage(fx, SCHNITT, fz + s * (breite / 2)), () => k.quader(WAND.dicke + 0.1, oben - SCHNITT + 0.06, 0.12, { ...LEISTE, linie: 1.1 }));
  for (const y of [unten - 0.08, oben]) k.bei(lage(fx, y, fz), () => k.quader(WAND.dicke + 0.16, 0.1, breite + 0.1, { ...LEISTE, linie: 1.1 }));
  k.an(fenster.teile[0]!, () => {
    // Von der Angel nach rechts; die Scheibe ist ein Glanz, echte Durchsicht kostete einen vierten Zeichenaufruf.
    const b = breite - 0.14, hh = oben - unten - 0.04;
    for (const y of [0, hh - 0.1]) k.bei(lage(b / 2, y, 0), () => k.quader(b, 0.1, 0.09, { ...LEISTE, farbe: '#f3e3bf', linie: 1.1 }));
    for (const x of [0.05, b / 2, b - 0.05]) k.bei(lage(x, 0, 0), () => k.quader(0.09, hh, 0.09, { ...LEISTE, farbe: '#f3e3bf', linie: 1.1 }));
    k.bei(lage(b / 2, hh / 2, 0), () => { for (const [x, br] of [[-0.6, 0.16], [0.2, 0.09], [0.75, 0.2]] as const) k.bei(lage(x, 0, 0), () => k.fleck(FLECK.schein, br, hh * 0.45, '#ffffff', 0.4, 0.3, 0.25)); });
  });
  k.an(fenster.frei, () => { fluchtschild(k, INNEN.x1 - 0.12, oben + 0.12, fz, -R); zettel(k, 27.75, fz, -R, z); });
  k.an(fenster.sperre, () => { for (const [x, dreh] of [[INNEN.x1 - 0.02, -R], [INNEN.x1 + WAND.dicke + 0.02, R]] as const) k.bei(lage(x, (unten + oben) / 2, fz, dreh), () => kreuz(k, 2.2, 1.4)); });

  // Kellerluke in der Küche und die Klappe draußen, zu der sie führt.
  for (const [i, p] of [LUKE.a, LUKE.b].entries()) {
    grube(p.x, p.z, 1.6, 1.6);
    k.an(luke.teile[i]!, () => k.bei(lage(0.86, 0, 0), () => {
      k.quader(1.72, 0.1, 1.72, { farbe: i ? FARBE.laub : FARBE.terrakotta, muster: 'dielen', linie: 1.3 });
      for (const zz of [-0.45, 0.45]) k.bei(lage(0, 0.1, zz), () => k.quader(1.6, 0.05, 0.2, { ...HOLZ, linie: 0.9 }));
      k.bei(amBoden(0.55, 0.12, 0), () => k.bogen(0, 0, 0.17, FARBE.tinte, 5, 0, 6.3, 10));
    }));
  }
  k.an(luke.frei, () => { fluchtschild(k, INNEN.x1 - 0.12, 2.1, LUKE.a.z, -R); zettel(k, LUKE.a.x, LUKE.a.z + 1.45, 0, z); });
  k.an(luke.sperre, () => { for (const p of [LUKE.a, LUKE.b]) k.bei(amBoden(p.x, 0.17, p.z), () => kreuz(k, 1.8, 1.8)); });
  return alle;
}

/** Haustür rund um die Katzenklappe; die Klappe selbst ist beweglich. */
function haustuer(k: Bastler, unten: Bone, oben: Bone): void {
  const lack: Anstrich = { farbe: '#8fae9f', muster: 'tischholz', quer: true, linie: 1.2 }, b = 2.2, seite = (b - KLAPPENBREITE) / 2;
  for (const [z, dreh] of [[INNEN.z0, 0], [INNEN.z0 - WAND.dicke, Math.PI]] as const) k.bei(lage(KLAPPE.a.x, 0, z, dreh), () => {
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
  /** Je Bild oder bei Änderung; jeder Durchgang bewegt sich von selbst dorthin. */
  durchgaenge: (d: readonly DurchgangSicht[]) => void;
}

/** Sekunden, bis die Wände unten oder oben sind, und bis eine Klappe ganz offen steht. */
const SENKZEIT = 0.6, OEFFNEN = 0.35;
/** So weit geht ein Ausgang schon beim Aufdrücken auf: Man sieht, dass es vorangeht. */
const EIN_STUECK = 0.3;
/** So lange zittert er nach dem letzten Fortschritt weiter. */
const ZITTERN = 0.2;

interface Lage { offen: number; ziel: number; fortschritt: number; zittert: number; zu: boolean }

export function baueHaus({ guete }: Bauart): Hausmodell {
  const ecken = guete === 'hoch' ? 18 : 10, z = wuerfel(11), gruppe = new Group(), k = new Bastler();
  gruppe.name = 'haus';
  const fest = k.gelenk('fest'), oben = k.gelenk('oben');
  let wege: Durchgangsknochen[] = [];
  k.an(fest, () => {
    podest(k);
    garten(k, z, ecken);
    boeden(k, z);
    for (const w of WANDZUEGE) wand(k, fest, oben, w);
    haustuer(k, fest, oben);
    MOEBEL.forEach((m, i) => moebel(k, m, ecken, i));
    beine(k);
    wege = durchgaenge(k, z);
  });
  k.an(oben, () => bilder(k));
  const { uniformen, entsorgen } = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.6 : 0);

  let rolle: Ansicht | null = null, tief = 0, ziel = 0, uhr = 0;
  const lagen: Lage[] = DURCHGAENGE.map(() => ({ offen: 0, ziel: 0, fortschritt: 0, zittert: 0, zu: true }));
  const a = new Matrix4(), da = (b: Bone, an: boolean): void => { if (an) b.matrix.identity(); else b.matrix.makeScale(0, 0, 0); };

  function stelleWaende(): void {
    const t = 1 - tief * tief * (3 - 2 * tief);
    // Ganz unten verschwindet der obere Teil: Platt gedrückt flimmerte er in der Schnittkante.
    if (t < 1e-3) oben.matrix.makeScale(0, 0, 0); else oben.matrix.makeScale(1, t, 1).setPosition(0, SCHNITT * (1 - t), 0);
  }
  function stelle(nr: number): void {
    const l = lagen[nr]!, w = wege[nr]!, o = l.offen * l.offen * (3 - 2 * l.offen), zittern = l.zittert > 0 ? Math.sin(uhr * 46) * 0.045 : 0;
    da(w.frei, !l.zu);
    da(w.sperre, l.zu);
    const setze = (i: number, m: Matrix4): void => { w.teile[i]!.matrix.copy(m); };
    if (nr === SPALT.nr) {
      // Für das Alien auch das Türblatt nur kniehoch, sonst verdeckt es den Spalt.
      const kurz = 1 - tief * (1 - SCHNITT / STURZ);
      setze(0, lage(LINIE.x1, 0, SPALT.a.z - TUERBREITE / 2, -Math.PI / 2 + o * 0.62 + zittern).multiply(a.makeScale(1, kurz, 1)));
    }
    if (nr === BRETT.nr) for (const [i, p] of [BRETT.a, BRETT.b].entries()) setze(i, lage(p.x + o * 0.35, 0.03 + o * 0.05, p.z + o * 0.72, o * 0.34, o * 0.04));
    if (nr === KLAPPE.nr) setze(0, lage(KLAPPE.a.x, SCHNITT - 0.04, INNEN.z0 - HALB, 0, o * 1.15 + zittern));
    if (nr === FENSTER.nr) {
      // Gekippt, solange es klemmt; offen schwingt es ganz nach draußen.
      const kipp = l.zu ? 0 : 0.2 * (1 - o);
      setze(0, lage(INNEN.x1 + HALB, SCHEIBE.unten + 0.02, FENSTER.a.z - SCHEIBE.breite / 2 + 0.07, -Math.PI / 2 + o * 1.35 + zittern, kipp));
    }
    if (nr === LUKE.nr) {
      setze(0, lage(LUKE.a.x - 0.86, 0.03, LUKE.a.z, 0, 0, o * 1.9 + zittern));
      setze(1, lage(LUKE.b.x + 0.86, 0, LUKE.b.z, Math.PI, 0, o * 1.9 + zittern));
    }
  }
  stelleWaende();
  lagen.forEach((_, nr) => stelle(nr));

  return {
    gruppe,
    ansicht(neu) {
      if (neu === rolle) return;
      ziel = neu === 'alien' ? 1 : 0;
      if (rolle === null) { tief = ziel; stelleWaende(); stelle(SPALT.nr); }
      rolle = neu;
    },
    durchgaenge(alle) {
      for (const d of alle) {
        const l = lagen[d.nr];
        if (!l) continue;
        if (d.fortschritt > l.fortschritt) l.zittert = ZITTERN;
        l.fortschritt = d.fortschritt;
        l.ziel = d.zustand === 'offen' ? 1 : d.zustand === 'klemmt' ? d.fortschritt * EIN_STUECK : 0;
        const zu = d.zustand === 'zu';
        if (zu !== l.zu) { l.zu = zu; stelle(d.nr); }
      }
    },
    aktualisieren(dt) {
      uniformen.uZeit.value += dt;
      uhr += dt;
      lagen.forEach((l, nr) => {
        if (l.offen === l.ziel && l.zittert <= 0) return;
        l.zittert = Math.max(0, l.zittert - dt);
        l.offen += klemme(l.ziel - l.offen, -dt / OEFFNEN, dt / OEFFNEN);
        stelle(nr);
      });
      if (tief === ziel) return;
      tief = klemme(tief + (Math.sign(ziel - tief) * dt) / SENKZEIT);
      stelleWaende();
      stelle(SPALT.nr);
    },
    entsorgen,
  };
}
