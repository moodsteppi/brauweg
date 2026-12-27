/**
 * Was von einem Ding übrig bleibt, wenn die Faust darauf niedergeht. Es liegt so flach, dass jeder darüberläuft: Im Kern ist dort
 * nichts mehr. Jedes besteht aus drei Haufen; beim Zerbrechen springen sie auseinander (`dinge.ts`), gebaut sind sie, wie sie danach liegen.
 */
import type { Ding, Dingmass } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { HOLZ, kasten, kreis, rundeck, type Zufall } from './formen';

/** Höher ragt nichts auf. Das ist nicht einmal bis zum Knie. */
export const TRUEMMERHOEHE = 0.35;
export const HAUFEN = 3;
type Bau = (k: Bastler, m: Dingmass, d: Ding, z: Zufall, haufen: number) => void;

/** Gezackte Bruchkante von (x, y0) nach (x, y1). */
const zacken = (x: number, y0: number, y1: number, z: Zufall, tief = 0.16): P2[] => Array.from({ length: 6 }, (_, i): P2 => [x + (i % 2 ? tief : -tief) * (0.6 + z() * 0.5), y0 + ((y1 - y0) * i) / 5]);
/** Ein Stück, das mit einer Kante auf etwas liegt: `kipp` hebt seine linke Seite. */
const liegt = (k: Bastler, x: number, y: number, z: number, dreh: number, kipp: number, bau: () => void): void => k.bei(lage(x, y, z, dreh, 0, -kipp), () => k.bei(amBoden(0, 0, 0), bau));
const scherbe = (k: Bastler, z: Zufall, g: number, a: Anstrich, dick = 0.06): void => { const n = 3 + Math.floor(z() * 2); k.platte(kreis(1, n).map(([x, y]): P2 => [x * g * (0.7 + z() * 0.5), y * g * (0.6 + z() * 0.5)]), dick, { ...a, linie: 1 }, a, a); };
const streue = (n: number, rx: number, rz: number, z: Zufall, bau: (i: number) => void, k: Bastler, hoch = 0.03): void => { for (let i = 0; i < n; i++) { const w = ((i + z() * 0.7) / n) * 2 * Math.PI, r = 0.55 + z() * 0.5; k.bei(amBoden(Math.cos(w) * rx * r, hoch + i * 0.004, Math.sin(w) * rz * r, z() * 6.28), () => bau(i)); } };

/** Tisch, Bett, Bank und Hocker: Die Platte ist in der Mitte durch, beide Hälften liegen außen noch auf den umgeknickten Beinen. */
const zusammengebrochen = (platte: Anstrich, darauf: (k: Bastler, b: number, t: number, d: Ding, seite: number) => void): Bau => (k, { b, t }, d, z, haufen) => {
  const dick = 0.1, halb = b / 2;
  if (haufen < 2) {
    const s = haufen ? 1 : -1, lang = halb - 0.05, kipp = Math.min(0.13, 0.2 / lang);
    // In der Mitte am Boden, außen hoch.
    k.bei(lage(s * (halb * 0.56 + 0.06), dick + (lang / 2) * Math.sin(kipp) + 0.01, (z() - 0.5) * 0.24, s * (0.05 + z() * 0.1), 0, s * kipp), () => k.bei(amBoden(0, 0, 0), () => {
      const bruch = zacken((-s * lang) / 2, -t / 2, t / 2, z), umriss: P2[] = s < 0 ? [[-lang / 2, -t / 2], ...bruch, [-lang / 2, t / 2]] : [[lang / 2, -t / 2], [lang / 2, t / 2], ...bruch.reverse()];
      k.platte(umriss, dick, { ...platte, linie: 1.3 }, platte, { farbe: '#f0d9a8', muster: 'dielen' });
      darauf(k, lang, t, d, s);
    }));
    return;
  }
  for (const [i, [sx, sz]] of ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).entries()) {
    k.bei(lage(sx * (halb - 0.1), 0.12, sz * (t / 2 - 0.06), sx * sz * (0.5 + z() * 0.5) + (i % 2 ? Math.PI : 0), 0, Math.PI / 2), () => k.drehkoerper([[0, -0.5], [0.09, -0.5], [0.12, 0.42], [0, 0.52]], 5, { farbe: FARBE.holzTief, muster: 'dielen', linie: 1 }));
  }
  // Splitter in der Mitte.
  for (let i = 0; i < 5; i++) k.bei(amBoden((z() - 0.5) * 0.9, 0.03, (z() - 0.5) * t * 1.1, z() * 6.28), () => k.blatt([[-0.3 - z() * 0.12, -0.02], [0.1, -0.06], [0.34, 0.03], [-0.1, 0.06]], { farbe: i % 2 ? '#f0d9a8' : FARBE.holz, muster: 'dielen', linie: 0.9 }));
};

const laub = (k: Bastler, g: number, farbe: string): void => k.blatt([[-g, 0], [-g * 0.3, -g * 0.42], [g * 0.5, -g * 0.36], [g, 0], [g * 0.5, g * 0.36], [-g * 0.3, g * 0.42]], { farbe, muster: 'stift', linie: 0.9 });
const fetzen = (k: Bastler, z: Zufall, g: number, a: Anstrich): void => k.blatt(kreis(1, 7).map(([x, y]): P2 => [x * g * (0.65 + z() * 0.6), y * g * (0.5 + z() * 0.5)]), { ...a, linie: 1 });

export const TRUEMMER: Record<DingArt, Bau> = {
  tisch: zusammengebrochen({ ...HOLZ, muster: 'tischholz' }, (k, b, t, d, s) => k.blatt(kasten(b * 0.7, t * 0.5).map(([x, y]): P2 => [x + s * b * 0.12, y]), { farbe: [FARBE.creme, '#cfe0d0', '#f0dca8', '#e7bdb0', '#cddde2'][d.nr % 5]!, muster: 'stoff', linie: 0.9 }, [], 0.012)),
  bett: zusammengebrochen({ farbe: FARBE.creme, muster: 'papier' }, (k, b, t, d, s) => k.blatt(s < 0 ? kasten(b * 0.34, t * 0.6).map(([x, y]): P2 => [x - b * 0.24, y]) : [[-b * 0.42, -t * 0.4], [b * 0.45, -t * 0.47], [b * 0.45, t * 0.44], [-b * 0.3, t * 0.47]], { farbe: s < 0 ? '#f5e4b4' : d.nr % 2 ? '#c98ba0' : '#8fb4c0', muster: 'stoff', linie: 1 }, [], 0.012)),
  bank: zusammengebrochen({ farbe: '#7fa7b4', muster: 'stift' }, (k, b, t) => k.zug([[-b * 0.4, -t * 0.16], [b * 0.44, -t * 0.16]], FARBE.tinte, 1.2, 0.01)),
  hocker: zusammengebrochen({ farbe: FARBE.senf, muster: 'stift' }, (k, b, t, _d, s) => k.blatt([[-s * b * 0.34, -s * t * 0.34], [s * b * 0.2, -s * t * 0.3], [s * b * 0.36, 0], [s * b * 0.2, s * t * 0.3], [-s * b * 0.34, s * t * 0.34]], { farbe: FARBE.terrakotta, muster: 'stoff', linie: 1 }, [], 0.012)),
  /** Platt getreten, die Klappen stehen nach allen Seiten weg. */
  karton(k, { b, t }, d, z, haufen) {
    const pappe: Anstrich = { farbe: d.nr % 2 ? FARBE.pappeHell : FARBE.pappe, muster: 'pappe', linie: 1.2 };
    if (haufen === 0) k.bei(amBoden(0, 0.12, 0, 0.12), () => {
      k.platte([[-b * 0.5, -t * 0.46], [b * 0.1, -t * 0.52], [b * 0.5, -t * 0.44], [b * 0.46, t * 0.5], [-b * 0.2, t * 0.46], [-b * 0.52, t * 0.52]], 0.08, pappe, pappe, { muster: 'welle' });
      k.zug([[-b * 0.4, -t * 0.4], [-b * 0.05, 0.05], [-b * 0.2, t * 0.4]], FARBE.pappeTief, 2.4); k.zug([[-b * 0.05, 0.05], [b * 0.42, -t * 0.1]], FARBE.pappeTief, 2.4);
      k.streifen(0, 0.1, b * 0.8, 0.26, 0.1, 0.014);
    });
    if (haufen === 1) for (const [x, zz, dreh] of [[0.1, t * 0.72, 0.1], [b * 0.7, -0.1, 1.7]] as const) k.bei(lage(x, 0.05, zz, dreh, 0.06), () => k.bei(amBoden(0, 0, 0), () => k.platte([[-b * 0.45, -0.3], [b * 0.42, -0.34], [b * 0.4, 0.34], [-b * 0.38, 0.3]], 0.04, pappe, pappe, { muster: 'welle' })));
    if (haufen === 2) { k.bei(lage(-b * 0.72, 0.13, 0.1, 1.5, 0.22), () => k.bei(amBoden(0, 0, 0), () => k.platte([[-b * 0.42, -0.36], [b * 0.44, -0.3], [b * 0.4, 0.34], [-b * 0.4, 0.3]], 0.04, pappe, pappe, { muster: 'welle' }))); streue(4, b * 0.75, t * 0.75, z, () => fetzen(k, z, 0.17, pappe), k); }
  },
  /** Die Sohle ist ab, das Futter quillt heraus. */
  schuh(k, { b, t }, d, z, haufen) {
    const stoff: Anstrich = { farbe: SCHUHFARBE[d.nr % SCHUHFARBE.length]!, muster: 'stoff', gross: 3, linie: 1.3 };
    if (haufen === 0) { k.bei(lage(0.1, 0, 0.1, 0.1), () => k.polster(SOHLE.map(([x, y]): P2 => [x * b, y * t * 1.1]), [[0.96, 0], [1.04, 0.1], [0.9, 0.24], [0.5, 0.29]], stoff)); k.bei(amBoden(b * -0.2, 0.3, 0.1, 0.1), () => { k.blatt(kreis(1, 10).map(([x, y]): P2 => [x * 0.62, y * 0.34]), { farbe: '#3a2c2a', linie: 1.2 }); for (const x of [0.85, 1.15, 1.45]) k.blatt([[x, -0.3], [x + 0.09, -0.3], [x + 0.23, 0.3], [x + 0.14, 0.3]], { farbe: FARBE.creme, linie: 0.7 }); }); }
    if (haufen === 1) k.bei(lage(-0.15, 0, -t * 0.62, 0.32), () => k.polster(SOHLE.map(([x, y]): P2 => [x * b * 0.96, y * t * 0.62]), [[1, 0], [1.02, 0.08], [0.98, 0.15], [0, 0.15]], { farbe: FARBE.creme, muster: 'stift', linie: 1.2 }));
    if (haufen === 2) { for (const [x, zz, r] of [[-1.5, 0.75, 0.36], [-0.7, 1.02, 0.28], [0.9, 0.95, 0.32]] as const) k.bei(lage(x, 0, zz), () => k.drehkoerper([[r * 0.9, 0], [r, 0.1], [r * 0.6, 0.24], [0, 0.28]], 7, { farbe: '#f3ead6', muster: 'papier', linie: 1 }, 0.95)); k.schlauch([[1.2, 0.05, -0.9], [0.8, 0.05, -1.2], [1.4, 0.05, -1.3], [1.9, 0.05, -0.9], [1.7, 0.05, -0.4]], 0.045, 4, { farbe: FARBE.creme, linie: 0.8 }); }
  },
  tasse(k, _m, d, z, haufen) {
    const ton: Anstrich = { farbe: TASSENFARBE[d.nr % TASSENFARBE.length]!, muster: 'papier' }, innen: Anstrich = { farbe: '#fbf7ec', muster: 'papier' };
    if (haufen === 0) { k.bei(lage(0.1, 0.1, -0.05, 0, 0.12, 0.06), () => k.drehkoerper([[0.66, -0.06], [0.7, 0], [0.62, 0.06], [0, 0.04]], 10, { ...ton, linie: 1.2 })); streue(3, 0.95, 0.95, z, (i) => k.bei(lage(0, 0, 0.05, 0, 0.12), () => scherbe(k, z, 0.4, i % 2 ? innen : ton)), k, 0.05); }
    if (haufen === 1) streue(5, 1.15, 1.15, z, (i) => k.bei(lage(0, 0, 0.05, 0.1), () => scherbe(k, z, 0.3, i % 2 ? innen : ton)), k, 0.05);
    if (haufen === 2) { k.bei(lage(1.05, 0.12, 0.5, 0.7, Math.PI / 2), () => k.schlauch([[-0.4, 0, 0], [-0.34, 0.36, 0], [0, 0.5, 0], [0.34, 0.36, 0], [0.4, 0, 0]], 0.12, 6, { ...ton, linie: 1.2 })); streue(6, 1.4, 1.3, z, () => scherbe(k, z, 0.12, ton, 0.03), k); }
  },
  kissen(k, { b, t }, d, z, haufen) {
    const stoff: Anstrich = { farbe: KISSENFARBE[d.nr % KISSENFARBE.length]!, muster: 'stoff', gross: 3, linie: 1.3 };
    if (haufen === 0) { k.polster(rundeck(b * 0.98, t * 0.98, 0.3), [[0.96, 0], [1.03, 0.09], [0.86, 0.2], [0.4, 0.24]], stoff); k.bei(amBoden(0.1, 0.262, 0, 0.3), () => { k.blatt([[-0.95, 0], [-0.4, -0.2], [0.1, -0.1], [0.9, -0.05], [0.4, 0.2], [-0.3, 0.13]], { farbe: '#fffdf4', muster: 'flausch', linie: 1.3 }); }); }
    if (haufen === 1) for (const [x, zz, r] of [[0.5, 0.9, 0.46], [-0.6, -0.95, 0.4], [1.4, -0.7, 0.34]] as const) k.bei(lage(x, 0, zz), () => k.drehkoerper([[r, 0], [r * 1.05, 0.1], [r * 0.6, 0.26], [0, 0.3]], 7, { farbe: '#fffdf4', muster: 'flausch', linie: 1, linienfarbe: '#b8ac98' }, 0.2));
    // Federn.
    if (haufen === 2) streue(11, b * 0.62, t * 0.8, z, () => { k.blatt([[-0.24, 0], [-0.08, -0.07], [0.14, -0.06], [0.24, 0.02], [0.1, 0.08], [-0.1, 0.06]], { farbe: '#fffdf4', linie: 0.9, linienfarbe: '#9c907e' }); k.zug([[-0.3, 0], [0.18, 0.01]], '#b8ac98', 1.4); }, k);
  },
  busch(k, { b }, _d, z, haufen) {
    const r = b / 2;
    if (haufen === 0) for (const [x, zz, g] of [[-0.3, 0.1, 0.62], [0.42, -0.3, 0.5], [0.24, 0.5, 0.42]] as const) k.bei(lage(x, 0, zz), () => k.drehkoerper([[g, 0], [g * 1.04, 0.1], [g * 0.7, 0.24], [0, 0.3]], 7, { farbe: x < 0 ? FARBE.laubTief : FARBE.laub, muster: 'stift', linie: 1.2 }, 0.2));
    if (haufen === 1) streue(11, r * 1.25, r * 1.25, z, (i) => laub(k, 0.24 + z() * 0.08, [FARBE.laub, '#7fb06f', FARBE.laubTief][i % 3]!), k);
    if (haufen === 2) { for (let i = 0; i < 4; i++) k.bei(lage(0, 0.05, 0, i * 1.7 + 0.4), () => k.schlauch([[0.2, 0.02, 0], [0.8, 0.06, 0.1], [1.3, 0.02, -0.06]], (q) => 0.05 - q * 0.03, 4, { farbe: FARBE.holzTief, linie: 0.9 })); streue(5, r, r, z, (i) => k.blatt(kreis(0.1, 6), { farbe: i % 2 ? FARBE.terrakotta : FARBE.creme, linie: 0.8 }), k, 0.05); }
  },
  papier(k, { b }, _d, z, haufen) {
    const r = b / 2, farbe = ['#f3ead6', FARBE.senf, '#cfe0e4', '#e7bdb0'];
    if (haufen === 0) for (let i = 0; i < 3; i++) k.bei(lage((i - 1) * 0.55, 0.03 + i * 0.03, (z() - 0.5) * 0.9, z() * 6, 0.05), () => k.bei(amBoden(0, 0, 0), () => { fetzen(k, z, 0.72, { farbe: farbe[i]!, muster: 'papier' }); k.zug([[-0.4, -0.1], [0, 0.14], [0.36, -0.05]], '#8d8478', 1.6); }));
    if (haufen === 1) for (const [x, zz, g] of [[0.6, 0.5, 0.36], [-0.7, -0.4, 0.3]] as const) k.bei(lage(x, 0, zz), () => k.drehkoerper([[g * 0.9, 0], [g, 0.1], [g * 0.6, 0.24], [0, 0.28]], 6, { farbe: farbe[3]!, muster: 'papier', linie: 1 }, 0.97));
    if (haufen === 2) streue(9, r * 1.3, r * 1.3, z, (i) => fetzen(k, z, 0.2, { farbe: farbe[i % 4]!, muster: 'papier' }), k);
  },
  zeitung(k, { b, t }, _d, z, haufen) {
    const blatt: Anstrich = { farbe: '#f1ead8', muster: 'papier', linie: 1.2 };
    if (haufen < 2) {
      const s = haufen ? 1 : -1;
      liegt(k, s * b * 0.3, 0.06 + haufen * 0.02, s * 0.2, s * 0.35, s * 0.04, () => {
        const bruch = zacken((-s * b) / 4, -t * 0.5, t * 0.5, z, 0.1);
        k.blatt(s < 0 ? [[-b * 0.28, -t * 0.5], ...bruch, [-b * 0.28, t * 0.5]] : [[b * 0.28, -t * 0.5], [b * 0.28, t * 0.5], ...bruch.reverse()], blatt);
        k.zug([[-b * 0.18, t * 0.36], [b * 0.18, t * 0.36]], FARBE.tinte, 6);
        for (let i = 0; i < 5; i++) k.zug([[-b * 0.18, t * (0.2 - i * 0.12)], [b * (0.18 - (i % 3) * 0.04), t * (0.2 - i * 0.12)]], '#8d8478', 1.8);
      });
      return;
    }
    streue(8, b * 0.62, t * 0.85, z, (i) => { fetzen(k, z, 0.2, { ...blatt, farbe: i % 2 ? '#f1ead8' : '#e2d9c2' }); k.zug([[-0.1, 0], [0.1, 0.02]], '#8d8478', 1.8); }, k);
  },
};

/** Umriss einer Schuhsohle, Länge und Breite je 1: die Spitze bei +x. */
export const SOHLE: readonly P2[] = [[0.5, 0], [0.46, 0.3], [0.3, 0.46], [0.04, 0.4], [-0.2, 0.33], [-0.42, 0.36], [-0.5, 0], [-0.42, -0.36], [-0.2, -0.36], [0.04, -0.46], [0.3, -0.5], [0.46, -0.32]];
export const SCHUHFARBE = ['#c2604f', '#5f97a8', '#dba63c', '#6f9f63'] as const, TASSENFARBE = ['#5f97a8', '#d98f6a', '#8c3f63', '#a9cf8f'] as const, KISSENFARBE = ['#dba63c', '#a9557a', '#7fa7b4', '#c2604f'] as const;
