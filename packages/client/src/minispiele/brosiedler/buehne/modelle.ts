/**
 * Ersatzmodelle für Gebäude und Schiffe, solange `/brosiedler/modelle/<id>.glb`
 * fehlt: kleine Low-Poly-Häuser mit Fachwerk, Fenstern (nachts hell),
 * Schornsteinen und typischen Beigaben (Mühlenflügel, Kran, Stege, Äcker).
 *
 * Maße: Grundfläche `groesse` × `groesse` Einheiten (1 Einheit = 1 Feld),
 * Mitte im Ursprung, Boden bei y = 0, Vorderseite zeigt nach +Z.
 */

import * as THREE from 'three';

import { Bauer } from './geometrie';
import { zufallsquelle } from './testwelt';

export interface Modell {
  geometrie: THREE.BufferGeometry;
  groesse: number;
  hoehe: number;
  /** Schornsteinmündungen (Rauch), Modellraum. */
  kamine: THREE.Vector3[];
  /** Laternen und hell erleuchtete Türen (Glühen nachts), Modellraum. */
  lichter: THREE.Vector3[];
  /** Drehpunkt der Mühlenflügel (Achse +Z), falls es welche gibt. */
  rotor?: THREE.Vector3;
}

export const STANDARD_GROESSE: Record<string, number> = {
  huette: 1,
  fachwerkhaus: 1,
  buergerhaus: 1,
  wachturm: 1,
  kontor: 3,
  marktplatz: 3,
  werft: 3,
};

export function standardGroesse(art: string): number {
  return STANDARD_GROESSE[art] ?? 2;
}

// Farben (sRGB)
const PUTZ = '#efe4cc';
const PUTZ_W = '#f3ead8';
const BALKEN = '#5b3a26';
const HOLZ = '#a0703f';
const HOLZ_D = '#6e4a2e';
const STEIN = '#b9b1a1';
const STEIN_D = '#8c8476';
const BACKSTEIN = '#b35a40';
const ZIEGEL = '#bd5a3a';
const ZIEGEL_D = '#9e4630';
const REET = '#c7a25e';
const SCHIEFER = '#58657c';
const FENSTER = '#283646';
const RAHMEN = '#ede2c8';
const TUER = '#5d3b22';

type Seite = 'v' | 'h' | 'l' | 'r';

/** Fenster mit Rahmen auf einer Wand. (x, z) = Wandpunkt, y = Unterkante. */
function fenster(b: Bauer, x: number, y: number, z: number, seite: Seite, w = 0.09, h = 0.12): void {
  const d = 0.014;
  const quer = seite === 'v' || seite === 'h';
  const sx = quer ? w : d;
  const sz = quer ? d : w;
  const off = seite === 'v' ? [0, d / 2] : seite === 'h' ? [0, -d / 2] : seite === 'l' ? [-d / 2, 0] : [d / 2, 0];
  b.quader(x + off[0], y - 0.012, z + off[1], sx + (quer ? 0.03 : 0), h + 0.024, sz + (quer ? 0 : 0.03), RAHMEN);
  b.mitStil({ glanz: 1 }, () => b.quader(x + off[0] * 2, y, z + off[1] * 2, sx, h, sz, FENSTER));
  // Fensterkreuz
  b.quader(x + off[0] * 2.6, y + h / 2 - 0.006, z + off[1] * 2.6, quer ? w : d, 0.012, quer ? d : w, RAHMEN);
}

function tuer(b: Bauer, x: number, z: number, seite: Seite, w = 0.12, h = 0.2): void {
  const d = 0.02;
  const quer = seite === 'v' || seite === 'h';
  const off = seite === 'v' ? [0, d / 2] : seite === 'h' ? [0, -d / 2] : seite === 'l' ? [-d / 2, 0] : [d / 2, 0];
  b.quader(x + off[0], 0, z + off[1], quer ? w + 0.03 : d, h + 0.02, quer ? d : w + 0.03, HOLZ_D);
  b.mitStil({ glanz: 0.35 }, () => b.quader(x + off[0] * 1.8, 0, z + off[1] * 1.8, quer ? w : d, h, quer ? d : w, TUER));
}

function kamin(b: Bauer, x: number, y: number, z: number, h: number, farbe = BACKSTEIN): THREE.Vector3 {
  b.quader(x, y, z, 0.08, h, 0.08, farbe);
  b.quader(x, y + h, z, 0.1, 0.025, 0.1, STEIN_D);
  return new THREE.Vector3(x, y + h + 0.03, z);
}

interface HausWahl {
  x?: number;
  z?: number;
  sx: number;
  sz: number;
  h: number;
  wand: string;
  dach: string;
  dachH: number;
  walm?: boolean;
  fachwerk?: boolean;
  sockel?: string;
  fensterX?: number;
  stockwerke?: number;
  tuerSeite?: Seite | null;
  /** First entlang Z statt X. */
  quer?: boolean;
  ue?: number;
}

/** Ein Haus mit Wänden, Dach, Fenstern und Tür. Gibt die Traufhöhe zurück. */
function haus(b: Bauer, o: HausWahl): number {
  const x = o.x ?? 0;
  const z = o.z ?? 0;
  const st = o.stockwerke ?? 1;
  if (o.sockel) b.quader(x, 0, z, o.sx + 0.03, 0.05, o.sz + 0.03, o.sockel);
  b.quader(x, o.sockel ? 0.05 : 0, z, o.sx, o.h - (o.sockel ? 0.05 : 0), o.sz, o.wand);
  // Dach
  if (o.walm) b.walmdach(x, o.h, z, o.quer ? o.sz : o.sx, o.quer ? o.sx : o.sz, o.dachH, o.dach, o.ue ?? 0.06);
  if (o.quer) {
    b.mit(x, 0, z, Math.PI / 2, () => {
      if (!o.walm) b.satteldach(0, o.h, 0, o.sz, o.sx, o.dachH, o.dach, o.wand, o.ue ?? 0.06);
    });
  } else if (!o.walm) {
    b.satteldach(x, o.h, z, o.sx, o.sz, o.dachH, o.dach, o.wand, o.ue ?? 0.06);
  }
  // Fachwerk: Pfosten, Riegel, Streben auf allen vier Seiten.
  if (o.fachwerk) {
    const t = 0.022;
    const e = 0.006;
    const geschoss = o.h / st;
    for (const s of ['v', 'h'] as const) {
      const zz = z + (s === 'v' ? o.sz / 2 + e : -o.sz / 2 - e);
      const n = Math.max(2, Math.round(o.sx / 0.2));
      for (let i = 0; i <= n; i++) b.quader(x - o.sx / 2 + (i / n) * o.sx, 0.04, zz, t, o.h - 0.04, t, BALKEN);
      for (let k = 1; k <= st; k++) b.quader(x, k * geschoss - t, zz, o.sx, t, t, BALKEN);
      b.quader(x, 0.04, zz, o.sx, t, t, BALKEN);
    }
    for (const s of ['l', 'r'] as const) {
      const xx = x + (s === 'r' ? o.sx / 2 + e : -o.sx / 2 - e);
      const n = Math.max(2, Math.round(o.sz / 0.2));
      for (let i = 0; i <= n; i++) b.quader(xx, 0.04, z - o.sz / 2 + (i / n) * o.sz, t, o.h - 0.04, t, BALKEN);
      for (let k = 1; k <= st; k++) b.quader(xx, k * geschoss - t, z, t, t, o.sz, BALKEN);
    }
  }
  // Fenster je Geschoss auf allen Seiten, Tür vorn.
  const geschoss = o.h / st;
  const nx = o.fensterX ?? Math.max(1, Math.round(o.sx / 0.26));
  const nz = Math.max(1, Math.round(o.sz / 0.3));
  const fw = Math.min(0.09, geschoss * 0.34);
  const fh = Math.min(0.13, geschoss * 0.42);
  for (let k = 0; k < st; k++) {
    const y = k * geschoss + geschoss * 0.38;
    for (let i = 0; i < nx; i++) {
      const fx = x - o.sx / 2 + ((i + 0.5) / nx) * o.sx;
      const tuerHier = k === 0 && o.tuerSeite === 'v' && i === Math.floor(nx / 2);
      if (!tuerHier) fenster(b, fx, y, z + o.sz / 2, 'v', fw, fh);
      fenster(b, fx, y, z - o.sz / 2, 'h', fw, fh);
    }
    for (let i = 0; i < nz; i++) {
      const fz = z - o.sz / 2 + ((i + 0.5) / nz) * o.sz;
      fenster(b, x + o.sx / 2, y, fz, 'r', fw, fh);
      fenster(b, x - o.sx / 2, y, fz, 'l', fw, fh);
    }
  }
  if (o.tuerSeite !== null) {
    const nxT = nx;
    const tx = x - o.sx / 2 + ((Math.floor(nxT / 2) + 0.5) / nxT) * o.sx;
    tuer(b, tx, z + o.sz / 2, 'v', Math.min(0.13, o.sx * 0.3), Math.min(0.22, geschoss * 0.72));
  }
  return o.h;
}

function fass(b: Bauer, x: number, z: number, s = 1): void {
  b.zylinder(x, 0, z, 0.045 * s, 0.1 * s, 7, '#7d5530', 0.05 * s);
  b.zylinder(x, 0.1 * s, z, 0.05 * s, 0.01, 7, '#4b3a2c');
}

function kiste(b: Bauer, x: number, z: number, s = 1, farbe = '#a77b4a'): void {
  b.quader(x, 0, z, 0.1 * s, 0.08 * s, 0.1 * s, farbe);
}

function zaun(b: Bauer, x0: number, z0: number, x1: number, z1: number): void {
  const l = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(l / 0.18));
  const a = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i <= n; i++) b.quader(x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.02, 0.1, 0.02, HOLZ_D);
  b.mit((x0 + x1) / 2, 0, (z0 + z1) / 2, a, () => {
    b.quader(0, 0.07, 0, l, 0.014, 0.012, HOLZ);
    b.quader(0, 0.035, 0, l, 0.014, 0.012, HOLZ);
  });
}

function baeumchen(b: Bauer, x: number, z: number, z1: () => number, frucht = '#d2452f'): void {
  b.zylinder(x, 0, z, 0.025, 0.14, 5, '#6b4a2f', 0.02);
  b.klumpen(x, 0.22, z, 0.12, '#5f9a3a', z1, 0.2, 0);
  for (let i = 0; i < 4; i++) {
    const a = z1() * 6.28;
    b.quader(x + Math.cos(a) * 0.1, 0.18 + z1() * 0.08, z + Math.sin(a) * 0.1, 0.03, 0.03, 0.03, frucht);
  }
}

/** Ackerfläche mit Reihen (Weizen, Hopfen, Wein …). */
function acker(b: Bauer, sx: number, sz: number, z0: number, reihe: string, boden = '#7a5a3a', h = 0.08, stangen = false): void {
  b.quader(0, 0, z0, sx, 0.012, sz, boden);
  const n = Math.round(sz / 0.12);
  for (let i = 0; i < n; i++) {
    const z = z0 - sz / 2 + ((i + 0.5) / n) * sz;
    if (stangen) {
      for (let k = 0; k < 6; k++) b.quader(-sx / 2 + ((k + 0.5) / 6) * sx, 0, z, 0.012, h * 2.4, 0.012, HOLZ_D);
      b.quader(0, h * 0.4, z, sx * 0.94, h * 1.9, 0.05, reihe);
    } else {
      b.quader(0, 0.01, z, sx * 0.94, h, 0.06, reihe);
    }
  }
}

function werkstatt(b: Bauer, n: number, art: string, kamine: THREE.Vector3[], lichter: THREE.Vector3[], z: () => number): void {
  const s = n === 2 ? 1 : 0.6;
  const farbe = art === 'ziegelei' || art === 'schmelze' || art === 'glashuette' ? BACKSTEIN : PUTZ;
  const dach = art === 'brauerei' || art === 'kelterei' ? SCHIEFER : art === 'weberei' || art === 'mosterei' ? REET : ZIEGEL;
  const fw = art !== 'ziegelei' && art !== 'schmelze' && art !== 'glashuette' && art !== 'saegewerk';
  const h = haus(b, { x: -0.25 * s, z: -0.1 * s, sx: 0.95 * s, sz: 0.7 * s, h: 0.48 * s, wand: farbe, dach, dachH: 0.32 * s, fachwerk: fw, stockwerke: 1, sockel: STEIN_D, tuerSeite: 'v' });
  lichter.push(new THREE.Vector3(-0.25 * s + 0.1, 0.26 * s, -0.1 * s + 0.36 * s));
  if (art === 'baeckerei' || art === 'schmiede' || art === 'brauerei' || art === 'mosterei' || art === 'kelterei' || art === 'weberei' || art === 'kerzenzieher' || art === 'goldschmied') {
    kamine.push(kamin(b, -0.45 * s, h, -0.2 * s, 0.36 * s));
  }
  if (art === 'ziegelei' || art === 'schmelze' || art === 'glashuette') {
    // Brennofen mit hohem Schlot
    b.zylinder(0.45 * s, 0, 0.3 * s, 0.24 * s, 0.34 * s, 8, STEIN_D, 0.2 * s);
    b.kegel(0.45 * s, 0.34 * s, 0.3 * s, 0.2 * s, 0.12 * s, 8, BACKSTEIN);
    b.zylinder(0.6 * s, 0, -0.3 * s, 0.07 * s, 1.0 * s, 6, BACKSTEIN, 0.055 * s);
    kamine.push(new THREE.Vector3(0.6 * s, 1.02 * s, -0.3 * s));
    for (let i = 0; i < 4; i++) kiste(b, 0.1 * s + i * 0.12 * s, 0.55 * s, s, art === 'ziegelei' ? '#b8553a' : '#7c7670');
  }
  if (art === 'saegewerk') {
    b.quader(0.45 * s, 0, 0.2 * s, 0.5 * s, 0.02, 0.6 * s, HOLZ_D);
    for (const px of [-0.2, 0.2]) for (const pz of [-0.25, 0.25]) b.quader(0.45 * s + px * s, 0, 0.2 * s + pz * s, 0.03, 0.32 * s, 0.03, HOLZ_D);
    b.satteldach(0.45 * s, 0.32 * s, 0.2 * s, 0.5 * s, 0.62 * s, 0.16 * s, '#8a6a48', HOLZ);
    for (let i = 0; i < 5; i++) b.mit(0.45 * s, 0.03 + (i % 3) * 0.06, 0.2 * s + (i - 2) * 0.05, 0, () => b.zylinder(0, 0, 0, 0.03, 0.4 * s, 6, '#b48a5a'), 1, 0, Math.PI / 2);
  }
  if (art === 'brauerei' || art === 'kelterei' || art === 'mosterei') {
    for (let i = 0; i < 5; i++) fass(b, 0.35 * s + (i % 3) * 0.12 * s, 0.4 * s + Math.floor(i / 3) * 0.12 * s, s * 1.2);
  }
  if (art === 'weberei') {
    for (let i = 0; i < 3; i++) {
      const xx = 0.25 * s + i * 0.18 * s;
      b.quader(xx, 0, 0.45 * s, 0.015, 0.28 * s, 0.015, HOLZ_D);
      b.quader(xx + 0.09 * s, 0.1 * s, 0.45 * s, 0.16 * s, 0.16 * s, 0.01, ['#c0463a', '#3e6aa8', '#e2c15a'][i]);
    }
  }
  if (art === 'schmiede') {
    b.quader(0.4 * s, 0, 0.35 * s, 0.4 * s, 0.02, 0.4 * s, STEIN_D);
    b.quader(0.4 * s, 0, 0.35 * s, 0.08 * s, 0.07 * s, 0.05 * s, '#3c3c40');
    b.mitStil({ glanz: 0.8 }, () => b.quader(0.25 * s, 0, 0.25 * s, 0.12 * s, 0.1 * s, 0.12 * s, '#a33b1c'));
  }
  if (art === 'kerzenzieher' || art === 'goldschmied' || art === 'baeckerei') {
    // Markise über dem Laden
    b.mit(-0.25 * s, 0.32 * s, 0.33 * s, 0, () => b.viereck([-0.2 * s, 0, 0], [0.2 * s, 0, 0], [0.2 * s, -0.06, 0.14 * s], [-0.2 * s, -0.06, 0.14 * s], art === 'goldschmied' ? '#3e6aa8' : '#c0463a'));
    for (let i = 0; i < 3; i++) kiste(b, 0.35 * s + i * 0.13 * s, 0.45 * s, s);
  }
  void z;
}

/** Ersatzmodell je Gebäude-Id. */
export function ersatzModell(art: string): Modell {
  const n = standardGroesse(art);
  const b = new Bauer();
  const kamine: THREE.Vector3[] = [];
  const lichter: THREE.Vector3[] = [];
  let rotor: THREE.Vector3 | undefined;
  const z = zufallsquelle(art.split('').reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0);
  switch (art) {
    case 'huette': {
      const h = haus(b, { sx: 0.56, sz: 0.46, h: 0.27, wand: '#d9c39a', dach: REET, dachH: 0.3, walm: true, fachwerk: true, sockel: STEIN_D, tuerSeite: 'v', ue: 0.08 });
      kamine.push(kamin(b, 0.16, h + 0.12, -0.05, 0.14, STEIN_D));
      fass(b, -0.32, 0.3);
      kiste(b, 0.34, 0.32);
      b.quader(-0.2, 0, -0.38, 0.22, 0.1, 0.08, '#8a6a44');
      lichter.push(new THREE.Vector3(0, 0.2, 0.26));
      break;
    }
    case 'fachwerkhaus': {
      const h = haus(b, { sx: 0.62, sz: 0.52, h: 0.5, wand: PUTZ, dach: ZIEGEL, dachH: 0.36, fachwerk: true, stockwerke: 2, sockel: STEIN_D, tuerSeite: 'v' });
      kamine.push(kamin(b, 0.18, h + 0.1, -0.08, 0.2));
      b.quader(-0.36, 0, 0.3, 0.12, 0.08, 0.06, '#5a8a35');
      lichter.push(new THREE.Vector3(0, 0.22, 0.31));
      break;
    }
    case 'buergerhaus': {
      const h = haus(b, { sx: 0.7, sz: 0.62, h: 0.78, wand: '#e7d2a8', dach: SCHIEFER, dachH: 0.34, stockwerke: 3, sockel: STEIN, tuerSeite: 'v' });
      // Gaube
      b.quader(0, h + 0.05, 0.22, 0.16, 0.12, 0.12, '#e7d2a8');
      b.satteldach(0, h + 0.17, 0.22, 0.16, 0.14, 0.08, SCHIEFER, '#e7d2a8', 0.02);
      fenster(b, 0, h + 0.08, 0.28, 'v', 0.07, 0.08);
      b.quader(0, 0.26, 0.335, 0.72, 0.03, 0.04, STEIN);
      kamine.push(kamin(b, -0.22, h + 0.12, -0.1, 0.22));
      lichter.push(new THREE.Vector3(0, 0.24, 0.35));
      break;
    }
    case 'stadtpalais': {
      haus(b, { sx: 1.3, sz: 0.8, h: 0.9, wand: '#efe0c4', dach: SCHIEFER, dachH: 0.38, walm: true, stockwerke: 3, sockel: STEIN, tuerSeite: 'v', fensterX: 6 });
      haus(b, { x: -0.55, z: 0.45, sx: 0.36, sz: 0.4, h: 0.8, wand: '#efe0c4', dach: SCHIEFER, dachH: 0.3, walm: true, stockwerke: 3, tuerSeite: null, quer: true });
      haus(b, { x: 0.55, z: 0.45, sx: 0.36, sz: 0.4, h: 0.8, wand: '#efe0c4', dach: SCHIEFER, dachH: 0.3, walm: true, stockwerke: 3, tuerSeite: null, quer: true });
      b.quader(0, 0, 0.72, 1.6, 0.012, 0.36, '#cfc6b4');
      b.zylinder(0, 0.012, 0.72, 0.12, 0.06, 10, STEIN);
      b.mitStil({ glanz: 0.2 }, () => b.zylinder(0, 0.07, 0.72, 0.09, 0.005, 10, '#4aa3c8'));
      kamine.push(kamin(b, 0.4, 1.05, -0.15, 0.2), kamin(b, -0.4, 1.05, -0.15, 0.2));
      lichter.push(new THREE.Vector3(-0.2, 0.3, 0.55), new THREE.Vector3(0.2, 0.3, 0.55));
      break;
    }
    case 'kontor': {
      // Großes Backsteinlager mit Kran und Steg ins Wasser (vorn, +Z).
      const h = haus(b, { z: -0.35, sx: 2.2, sz: 1.2, h: 0.85, wand: BACKSTEIN, dach: ZIEGEL_D, dachH: 0.5, stockwerke: 2, sockel: STEIN_D, tuerSeite: 'v', fensterX: 6 });
      haus(b, { x: -0.75, z: 0.45, sx: 0.6, sz: 0.5, h: 0.55, wand: PUTZ, dach: ZIEGEL, dachH: 0.3, fachwerk: true, stockwerke: 2, tuerSeite: 'v', quer: true });
      // Türmchen mit Fahne
      b.quader(0.8, h, -0.35, 0.22, 0.32, 0.22, BACKSTEIN);
      b.kegel(0.8, h + 0.32, -0.35, 0.18, 0.3, 4, SCHIEFER);
      b.quader(0.8, h + 0.62, -0.35, 0.015, 0.3, 0.015, HOLZ_D);
      b.mitStil({ teil: 2 }, () => b.quader(0.86, h + 0.8, -0.35, 0.12, 0.08, 0.008, '#c0463a'));
      // Kai vor dem Haus und Steg weit ins Wasser
      b.quader(0, 0, 0.62, 2.9, 0.04, 0.5, '#9a8f7c');
      b.quader(0.3, 0.06, 2.0, 0.7, 0.05, 2.3, '#8a6644');
      for (let i = 0; i < 6; i++) for (const sx of [0.0, 0.6]) b.quader(sx, -1.2, 1.0 + i * 0.42, 0.06, 1.3, 0.06, HOLZ_D);
      for (let i = 0; i < 12; i++) b.quader(0.3, 0.11, 0.9 + i * 0.2, 0.7, 0.006, 0.012, '#6e5236');
      // Poller
      for (let i = 0; i < 3; i++) b.zylinder(0.68, 0.11, 1.3 + i * 0.8, 0.03, 0.08, 6, '#3a3530');
      // Kran am Kai
      b.quader(0.75, 0.04, 0.75, 0.07, 1.0, 0.07, HOLZ_D);
      b.mit(0.75, 1.02, 0.75, 0, () => b.quader(0, 0, 0.35, 0.05, 0.05, 0.85, HOLZ_D), 1, -0.25);
      b.quader(0.75, 0.62, 1.12, 0.008, 0.5, 0.008, '#3a2a1c');
      kiste(b, 0.75, 1.12, 1.4);
      for (let i = 0; i < 6; i++) kiste(b, -0.5 + (i % 3) * 0.13, 0.6 + Math.floor(i / 3) * 0.14, 1.1, i % 2 ? '#a77b4a' : '#8b6a3e');
      for (let i = 0; i < 4; i++) fass(b, 0.1 + i * 0.12, 0.62, 1.2);
      kamine.push(kamin(b, -0.6, h + 0.15, -0.55, 0.3));
      lichter.push(new THREE.Vector3(0.3, 0.35, 0.28), new THREE.Vector3(0.68, 0.3, 2.9), new THREE.Vector3(-0.05, 0.3, 2.9));
      break;
    }
    case 'lagerhaus': {
      haus(b, { sx: 1.5, sz: 1.0, h: 0.55, wand: HOLZ, dach: '#7b5a3c', dachH: 0.45, sockel: STEIN_D, tuerSeite: null, fensterX: 4 });
      b.quader(0, 0.02, 0.505, 0.4, 0.38, 0.02, HOLZ_D);
      b.quader(0, 0.02, 0.52, 0.03, 0.38, 0.01, '#4a3020');
      for (let i = 0; i < 6; i++) kiste(b, -0.6 + (i % 3) * 0.13, 0.75 + Math.floor(i / 3) * 0.13, 1.1);
      for (let i = 0; i < 4; i++) fass(b, 0.4 + i * 0.12, 0.72, 1.2);
      lichter.push(new THREE.Vector3(0.3, 0.42, 0.55));
      break;
    }
    case 'marktplatz': {
      b.quader(0, 0, 0, 2.7, 0.025, 2.7, '#c9bfa9');
      // Brunnen
      b.zylinder(0, 0.025, 0, 0.32, 0.12, 12, STEIN);
      b.mitStil({ glanz: 0.15 }, () => b.zylinder(0, 0.12, 0, 0.27, 0.01, 12, '#3fa0c0'));
      b.zylinder(0, 0.12, 0, 0.05, 0.3, 8, STEIN_D);
      b.zylinder(0, 0.42, 0, 0.14, 0.03, 10, STEIN);
      // Marktstände mit gestreiften Planen
      const planen = ['#c0463a', '#3e6aa8', '#e2b24f', '#4f8a3e', '#c0463a', '#8a4fa0'];
      const orte = [
        [-0.85, -0.85],
        [0.85, -0.85],
        [-0.85, 0.85],
        [0.85, 0.85],
        [0, -1.0],
        [0, 1.0],
      ];
      orte.forEach(([x, zz], i) => {
        b.mit(x, 0, zz, i * 0.7, () => {
          b.quader(0, 0, 0, 0.5, 0.16, 0.3, HOLZ);
          for (const px of [-0.23, 0.23]) for (const pz of [-0.13, 0.13]) b.quader(px, 0, pz, 0.025, 0.36, 0.025, HOLZ_D);
          b.satteldach(0, 0.36, 0, 0.52, 0.34, 0.12, planen[i], planen[i], 0.03);
          for (let k = 0; k < 3; k++) b.quader(-0.15 + k * 0.15, 0.16, 0, 0.1, 0.05, 0.12, ['#d2452f', '#e8b84a', '#6aa640'][k]);
        });
      });
      for (let i = 0; i < 8; i++) kiste(b, -1.15 + z() * 2.3, -1.15 + z() * 2.3, 1, '#a77b4a');
      for (const [x, zz] of [
        [-1.25, -1.25],
        [1.25, -1.25],
        [-1.25, 1.25],
        [1.25, 1.25],
      ]) {
        b.quader(x, 0, zz, 0.03, 0.42, 0.03, '#3a3530');
        b.mitStil({ glanz: 1 }, () => b.quader(x, 0.42, zz, 0.07, 0.08, 0.07, '#ffd27a'));
        lichter.push(new THREE.Vector3(x, 0.46, zz));
      }
      break;
    }
    case 'kapelle': {
      haus(b, { z: -0.15, sx: 0.7, sz: 1.2, h: 0.62, wand: STEIN, dach: SCHIEFER, dachH: 0.45, quer: true, sockel: STEIN_D, tuerSeite: null });
      // Turm vorn mit Spitze
      b.quader(0, 0, 0.55, 0.36, 1.1, 0.36, STEIN);
      b.quader(0, 1.1, 0.55, 0.4, 0.04, 0.4, STEIN_D);
      b.kegel(0, 1.14, 0.55, 0.26, 0.7, 4, SCHIEFER);
      b.quader(0, 1.84, 0.55, 0.012, 0.16, 0.012, '#d9a441');
      b.quader(0, 1.94, 0.55, 0.08, 0.012, 0.012, '#d9a441');
      tuer(b, 0, 0.73, 'v', 0.14, 0.26);
      b.mitStil({ glanz: 1 }, () => {
        b.zylinder(0, 0.75, 0.735, 0.06, 0.012, 10, '#c4703a');
      });
      for (let i = 0; i < 3; i++) {
        fenster(b, 0.35, 0.26, -0.55 + i * 0.32, 'r', 0.08, 0.22);
        fenster(b, -0.35, 0.26, -0.55 + i * 0.32, 'l', 0.08, 0.22);
      }
      lichter.push(new THREE.Vector3(0, 0.3, 0.8));
      break;
    }
    case 'wirtshaus': {
      const h = haus(b, { x: -0.15, z: -0.1, sx: 1.2, sz: 0.75, h: 0.6, wand: PUTZ_W, dach: ZIEGEL, dachH: 0.4, fachwerk: true, stockwerke: 2, sockel: STEIN_D, tuerSeite: 'v' });
      haus(b, { x: 0.55, z: 0.35, sx: 0.5, sz: 0.5, h: 0.42, wand: PUTZ_W, dach: ZIEGEL, dachH: 0.3, fachwerk: true, tuerSeite: null, quer: true });
      // Schild am Ausleger
      b.quader(-0.62, 0.42, 0.3, 0.2, 0.015, 0.015, '#3a3530');
      b.quader(-0.68, 0.3, 0.3, 0.1, 0.1, 0.01, '#d9a441');
      // Biertische draußen
      for (let i = 0; i < 2; i++) {
        b.quader(-0.4 + i * 0.4, 0.08, 0.55, 0.26, 0.02, 0.12, HOLZ);
        b.quader(-0.4 + i * 0.4, 0, 0.55, 0.03, 0.08, 0.03, HOLZ_D);
        b.quader(-0.4 + i * 0.4, 0, 0.44, 0.24, 0.05, 0.05, HOLZ_D);
        b.quader(-0.4 + i * 0.4, 0, 0.66, 0.24, 0.05, 0.05, HOLZ_D);
      }
      for (let i = 0; i < 3; i++) fass(b, 0.75 + (i % 2) * 0.12, -0.5 + i * 0.12, 1.1);
      kamine.push(kamin(b, 0.2, h + 0.15, -0.2, 0.22));
      lichter.push(new THREE.Vector3(-0.15, 0.26, 0.3), new THREE.Vector3(-0.68, 0.32, 0.32), new THREE.Vector3(0, 0.15, 0.55));
      break;
    }
    case 'badehaus': {
      haus(b, { z: -0.2, sx: 1.3, sz: 0.8, h: 0.55, wand: '#e9ddc6', dach: '#4f7a8a', dachH: 0.25, walm: true, sockel: STEIN, tuerSeite: 'v', fensterX: 5 });
      b.zylinder(0, 0.8, -0.2, 0.28, 0.12, 12, '#e9ddc6');
      b.kegel(0, 0.92, -0.2, 0.3, 0.26, 12, '#4f7a8a');
      b.quader(0, 0, 0.55, 1.2, 0.06, 0.5, STEIN);
      b.mitStil({ glanz: 0.25 }, () => b.quader(0, 0.06, 0.55, 1.1, 0.005, 0.42, '#5fc0d0'));
      kamine.push(kamin(b, 0.45, 0.72, -0.4, 0.2, STEIN_D));
      lichter.push(new THREE.Vector3(-0.3, 0.3, 0.25), new THREE.Vector3(0.3, 0.3, 0.25));
      break;
    }
    case 'holzfaeller': {
      haus(b, { x: -0.3, z: -0.25, sx: 0.7, sz: 0.55, h: 0.36, wand: HOLZ, dach: '#7d5a3c', dachH: 0.3, tuerSeite: 'v' });
      kamine.push(kamin(b, -0.5, 0.48, -0.35, 0.15, STEIN_D));
      // Holzstapel
      for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) b.mit(0.4, 0.04 + r * 0.07, -0.3 + i * 0.075 + r * 0.035, 0, () => b.zylinder(0, -0.2, 0, 0.035, 0.4, 6, i % 2 ? '#b8915e' : '#a47e4e'), 1, 0, Math.PI / 2);
      b.zylinder(0.3, 0, 0.45, 0.08, 0.1, 7, '#8a6a44');
      b.quader(0.3, 0.1, 0.45, 0.015, 0.1, 0.06, '#9aa0a6');
      lichter.push(new THREE.Vector3(-0.3, 0.2, 0.04));
      break;
    }
    case 'fischer': {
      haus(b, { x: -0.35, z: -0.35, sx: 0.65, sz: 0.5, h: 0.34, wand: '#9aa7a8', dach: REET, dachH: 0.3, walm: true, tuerSeite: 'v' });
      kamine.push(kamin(b, -0.5, 0.46, -0.45, 0.14, STEIN_D));
      // Steg und Boot vorn
      b.quader(0.4, 0.04, 0.55, 0.3, 0.04, 1.1, '#8a6644');
      for (let i = 0; i < 4; i++) for (const sx of [0.27, 0.53]) b.quader(sx, -0.5, 0.1 + i * 0.3, 0.04, 0.58, 0.04, HOLZ_D);
      b.mit(0.75, 0, 0.8, 0.2, () => {
        b.quader(0, -0.02, 0, 0.16, 0.07, 0.42, '#7d4f2c');
        b.quader(0, 0.05, 0, 0.12, 0.01, 0.36, '#a87b4c');
      });
      // Netze zum Trocknen
      for (let i = 0; i < 2; i++) {
        b.quader(-0.25 + i * 0.35, 0, 0.35, 0.015, 0.3, 0.015, HOLZ_D);
      }
      b.quader(-0.08, 0.1, 0.35, 0.33, 0.18, 0.006, '#c9b98e');
      kiste(b, -0.6, 0.3);
      lichter.push(new THREE.Vector3(-0.35, 0.2, -0.08));
      break;
    }
    case 'obstgarten': {
      b.quader(0, 0, 0, 1.9, 0.01, 1.9, '#6f9a3c');
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if (!(i === 0 && k === 0)) baeumchen(b, -0.6 + i * 0.6, -0.6 + k * 0.6, z);
      haus(b, { x: -0.62, z: -0.62, sx: 0.4, sz: 0.34, h: 0.26, wand: HOLZ, dach: REET, dachH: 0.2, tuerSeite: 'v' });
      zaun(b, -0.95, 0.95, 0.95, 0.95);
      zaun(b, 0.95, 0.95, 0.95, -0.95);
      for (let i = 0; i < 3; i++) kiste(b, 0.1 + i * 0.12, 0.7, 0.9, '#c46a3a');
      break;
    }
    case 'schaffarm': {
      haus(b, { x: -0.4, z: -0.45, sx: 0.8, sz: 0.55, h: 0.36, wand: HOLZ, dach: REET, dachH: 0.32, tuerSeite: 'v' });
      zaun(b, -0.9, 0.1, 0.9, 0.1);
      zaun(b, 0.9, 0.1, 0.9, 0.92);
      zaun(b, 0.9, 0.92, -0.9, 0.92);
      zaun(b, -0.9, 0.92, -0.9, 0.1);
      for (let i = 0; i < 6; i++) {
        const sx = -0.6 + z() * 1.2;
        const sz = 0.3 + z() * 0.5;
        b.klumpen(sx, 0.07, sz, 0.07, '#f0ece2', z, 0.15, 0, 0.8, 0.85);
        b.quader(sx + 0.06, 0.05, sz, 0.035, 0.04, 0.03, '#3a3530');
      }
      b.quader(0.5, 0, -0.45, 0.4, 0.2, 0.3, '#d8c27a');
      kamine.push(kamin(b, -0.6, 0.5, -0.55, 0.12, STEIN_D));
      break;
    }
    case 'weizenfeld':
    case 'hopfengarten':
    case 'weinberg': {
      const reihe = art === 'weizenfeld' ? '#d8b84a' : art === 'hopfengarten' ? '#5f9a3a' : '#4f7a2e';
      acker(b, 1.9, 1.35, 0.25, reihe, '#7a5a3a', art === 'weizenfeld' ? 0.09 : 0.08, art !== 'weizenfeld');
      haus(b, { x: -0.6, z: -0.72, sx: 0.55, sz: 0.36, h: 0.28, wand: HOLZ, dach: REET, dachH: 0.22, tuerSeite: 'v' });
      if (art === 'weizenfeld') {
        // Vogelscheuche und Garben
        b.quader(0.6, 0, -0.65, 0.02, 0.3, 0.02, HOLZ_D);
        b.quader(0.6, 0.2, -0.65, 0.18, 0.02, 0.02, HOLZ_D);
        b.quader(0.6, 0.12, -0.65, 0.08, 0.1, 0.05, '#c0463a');
        for (let i = 0; i < 3; i++) b.kegel(0.1 + i * 0.15, 0, -0.7, 0.05, 0.14, 6, '#e0c15a');
      }
      break;
    }
    case 'imkerei': {
      haus(b, { x: -0.45, z: -0.4, sx: 0.55, sz: 0.45, h: 0.3, wand: HOLZ, dach: REET, dachH: 0.25, tuerSeite: 'v' });
      for (let i = 0; i < 6; i++) {
        const x = 0.05 + (i % 3) * 0.28;
        const zz = 0.15 + Math.floor(i / 3) * 0.35;
        b.quader(x, 0, zz, 0.14, 0.06, 0.14, HOLZ_D);
        b.quader(x, 0.06, zz, 0.12, 0.12, 0.12, '#e8c25a');
        b.quader(x, 0.18, zz, 0.16, 0.02, 0.16, '#a07a40');
      }
      for (let i = 0; i < 5; i++) b.klumpen(-0.7 + i * 0.3, 0.06, 0.75, 0.08, i % 2 ? '#b060b8' : '#e0d050', z, 0.3, 0, 0.7);
      break;
    }
    case 'erzmine':
    case 'goldmine':
    case 'lehmgrube':
    case 'sandgrube': {
      const grube = art === 'lehmgrube' || art === 'sandgrube';
      if (grube) {
        b.quader(0, 0, 0, 1.8, 0.01, 1.8, art === 'lehmgrube' ? '#9a6a45' : '#e0c890');
        b.kegel(0.35, 0, 0.3, 0.4, 0.25, 8, art === 'lehmgrube' ? '#a8714a' : '#ead39a');
        b.kegel(-0.35, 0, 0.45, 0.28, 0.18, 8, art === 'lehmgrube' ? '#8f5f3d' : '#dcc285');
      } else {
        b.klumpen(0, 0.1, -0.3, 0.7, '#8b8578', z, 0.25, 1, 0.7, 0.6);
        b.quader(0, 0, 0.3, 0.42, 0.42, 0.12, HOLZ_D);
        b.quader(0, 0, 0.37, 0.3, 0.32, 0.02, '#1c1814');
        // Schienen und Lore
        b.quader(-0.06, 0.005, 0.7, 0.02, 0.01, 0.8, '#5a5a5e');
        b.quader(0.06, 0.005, 0.7, 0.02, 0.01, 0.8, '#5a5a5e');
        b.quader(0, 0.02, 0.85, 0.2, 0.12, 0.16, '#6e5236');
        b.klumpen(0, 0.16, 0.85, 0.07, art === 'goldmine' ? '#e6be4a' : '#6a5a52', z, 0.3, 0);
      }
      haus(b, { x: -0.6, z: 0.6, sx: 0.4, sz: 0.34, h: 0.26, wand: HOLZ, dach: '#7d5a3c', dachH: 0.2, tuerSeite: 'v' });
      lichter.push(new THREE.Vector3(0, 0.36, 0.42));
      break;
    }
    case 'muehle': {
      // Windmühle: Steinturm, Holzkappe, vier Flügel (aTeil = 1, drehen sich).
      b.zylinder(0, 0, 0, 0.42, 0.95, 10, PUTZ, 0.3);
      b.zylinder(0, 0, 0, 0.44, 0.08, 10, STEIN_D, 0.43);
      b.mit(0, 0.95, 0, 0, () => {
        b.quader(0, 0, 0, 0.5, 0.18, 0.55, HOLZ_D);
        b.satteldach(0, 0.18, 0, 0.5, 0.55, 0.22, REET, HOLZ_D, 0.04);
      });
      tuer(b, 0, 0.42, 'v', 0.14, 0.24);
      fenster(b, 0, 0.55, 0.36, 'v', 0.07, 0.1);
      rotor = new THREE.Vector3(0, 1.08, 0.34);
      b.quader(0, 1.03, 0.3, 0.06, 0.06, 0.1, HOLZ_D);
      b.mitStil({ teil: 1 }, () => {
        for (let i = 0; i < 4; i++) {
          b.mit(rotor!.x, rotor!.y, rotor!.z + 0.04, 0, () => {
            b.quader(0, 0, 0, 0.035, 0.95, 0.02, HOLZ_D);
            b.quader(0.07, 0.15, 0.005, 0.12, 0.78, 0.008, '#efe6d2');
            for (let k = 0; k < 5; k++) b.quader(0.07, 0.2 + k * 0.15, 0.012, 0.13, 0.012, 0.008, HOLZ_D);
          }, 1, 0, (i * Math.PI) / 2);
        }
      });
      for (let i = 0; i < 4; i++) b.quader(0.5 + (i % 2) * 0.1, 0, 0.45 + Math.floor(i / 2) * 0.12, 0.1, 0.09, 0.08, '#e8dcc0');
      lichter.push(new THREE.Vector3(0, 0.3, 0.45));
      break;
    }
    case 'werft': {
      // Helling mit Schiffsgerippe, Kran und Werkstatt.
      b.quader(0, 0, 0.6, 1.0, 0.04, 2.2, '#8a6644');
      for (let i = 0; i < 7; i++) for (const sx of [-0.45, 0.45]) b.quader(sx, -0.6, -0.3 + i * 0.32, 0.05, 0.64, 0.05, HOLZ_D);
      b.quader(0, 0.04, 0.6, 0.05, 0.05, 1.6, HOLZ_D);
      for (let i = 0; i < 9; i++) {
        const zz = 0 + i * 0.17;
        const w = 0.3 * Math.sin((i / 8) * Math.PI) + 0.08;
        b.mit(0, 0.08, zz, 0, () => {
          b.quader(-w, 0, 0, 0.03, 0.32, 0.03, '#b08a5a');
          b.quader(w, 0, 0, 0.03, 0.32, 0.03, '#b08a5a');
          b.quader(0, 0, 0, w * 2, 0.03, 0.03, '#b08a5a');
        });
      }
      haus(b, { x: -1.0, z: -0.6, sx: 0.7, sz: 0.6, h: 0.42, wand: HOLZ, dach: ZIEGEL, dachH: 0.3, tuerSeite: 'v', quer: true });
      b.quader(0.9, 0, -0.2, 0.06, 1.2, 0.06, HOLZ_D);
      b.mit(0.9, 1.2, -0.2, 0, () => b.quader(-0.3, 0, 0, 0.8, 0.05, 0.05, HOLZ_D));
      b.quader(0.6, 0.6, -0.2, 0.008, 0.6, 0.008, '#3a2a1c');
      for (let i = 0; i < 6; i++) b.mit(0.9, 0.03 + (i % 3) * 0.05, 0.4 + Math.floor(i / 3) * 0.06, 0, () => b.zylinder(0, -0.25, 0, 0.025, 0.5, 6, '#b48a5a'), 1, 0, Math.PI / 2);
      kamine.push(kamin(b, -1.2, 0.62, -0.7, 0.18, STEIN_D));
      lichter.push(new THREE.Vector3(-1.0, 0.25, -0.28), new THREE.Vector3(0.6, 0.3, 1.5));
      break;
    }
    case 'wachturm': {
      b.zylinder(0, 0, 0, 0.32, 1.1, 8, STEIN, 0.27);
      b.zylinder(0, 1.1, 0, 0.34, 0.08, 8, STEIN_D, 0.34);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.quader(Math.cos(a) * 0.3, 1.18, Math.sin(a) * 0.3, 0.09, 0.1, 0.09, STEIN);
      }
      b.quader(0, 1.18, 0, 0.015, 0.4, 0.015, HOLZ_D);
      b.mitStil({ teil: 2 }, () => b.quader(0.07, 1.48, 0, 0.13, 0.08, 0.008, '#c0463a'));
      tuer(b, 0, 0.29, 'v', 0.12, 0.22);
      fenster(b, 0, 0.6, 0.3, 'v', 0.05, 0.12);
      lichter.push(new THREE.Vector3(0, 1.25, 0));
      break;
    }
    default: {
      werkstatt(b, n, art, kamine, lichter, z);
    }
  }
  b.verdecke(0.16, 0.28);
  const geometrie = b.geometrie();
  const box = geometrie.boundingBox!;
  return { geometrie, groesse: n, hoehe: Math.max(0.2, box.max.y), kamine, lichter, rotor };
}

// ---------------------------------------------------------------------------
// Gerüst und Baustelle
// ---------------------------------------------------------------------------

/** Gerüst für eine Grundfläche 1 × 1 und Höhe 1 (wird je Baustelle gestreckt). */
export function geruestModell(): THREE.BufferGeometry {
  const b = new Bauer();
  const p = 0.025;
  const ecken = [-0.5, -0.17, 0.17, 0.5];
  for (const x of ecken) for (const z of [-0.5, 0.5]) b.quader(x, 0, z, p, 1, p, '#8a6a48');
  for (const z of [-0.17, 0.17]) for (const x of [-0.5, 0.5]) b.quader(x, 0, z, p, 1, p, '#8a6a48');
  for (const y of [0.32, 0.66, 0.98]) {
    b.quader(0, y, -0.5, 1.02, 0.02, 0.07, '#b08a5a');
    b.quader(0, y, 0.5, 1.02, 0.02, 0.07, '#b08a5a');
    b.quader(-0.5, y, 0, 0.07, 0.02, 1.02, '#b08a5a');
    b.quader(0.5, y, 0, 0.07, 0.02, 1.02, '#b08a5a');
  }
  // Diagonalen
  b.mit(0, 0.5, 0.5, 0, () => b.quader(0, -0.5, 0, 0.02, 1.15, 0.02, '#7a5a3c'), 1, 0, 0.75);
  b.mit(0, 0.5, -0.5, 0, () => b.quader(0, -0.5, 0, 0.02, 1.15, 0.02, '#7a5a3c'), 1, 0, -0.75);
  return b.geometrie();
}

/** Baustelle am Boden: Bretterstapel, Steine, Erde (Grundfläche 1 × 1). */
export function baustelleModell(): THREE.BufferGeometry {
  const b = new Bauer();
  const z = zufallsquelle(99);
  b.quader(0, 0, 0, 1.08, 0.012, 1.08, '#8a6a46');
  for (let i = 0; i < 4; i++) b.quader(0.62, 0.012 + i * 0.022, -0.3 + (i % 2) * 0.02, 0.12, 0.02, 0.46, i % 2 ? '#c49a62' : '#b48a52');
  for (let i = 0; i < 5; i++) b.klumpen(-0.62 + z() * 0.1, 0.03, -0.35 + i * 0.15, 0.05, '#a8a090', z, 0.3, 0, 0.7);
  b.quader(-0.6, 0.012, 0.42, 0.14, 0.08, 0.12, '#a77b4a');
  return b.geometrie();
}

// ---------------------------------------------------------------------------
// Schiffe
// ---------------------------------------------------------------------------

export interface SchiffModell {
  geometrie: THREE.BufferGeometry;
  laenge: number;
}

/** Schiff längs +X (Bug vorn), Wasserlinie bei y = 0. */
export function schiffModell(art: string): SchiffModell {
  const b = new Bauer();
  const gross = art === 'kriegsschiff' || art === 'piratenschiff';
  const L = gross ? 1.9 : 1.5;
  const W = gross ? 0.5 : 0.42;
  const rumpf = art === 'piratenschiff' ? '#3a2e28' : art === 'kriegsschiff' ? '#5a3a24' : '#7d5130';
  const segel = art === 'piratenschiff' ? '#2c2a2a' : art === 'haendlerschiff' ? '#e8c87a' : '#f1ebdc';
  const streifen = art === 'kriegsschiff' ? '#c0463a' : art === 'haendlerschiff' ? '#3e6aa8' : '#d9a441';
  // Rumpf: Querschnitte mit Verjüngung zum Bug.
  const n = 8;
  const quer = (t: number) => {
    const x = -L / 2 + t * L;
    const breit = W * (t < 0.15 ? 0.75 + t * 1.6 : t > 0.6 ? Math.max(0.02, 1 - Math.pow((t - 0.6) / 0.4, 1.6)) : 1);
    const hoch = 0.2 + (t > 0.85 ? (t - 0.85) * 0.6 : 0) + (t < 0.1 ? (0.1 - t) * 0.8 : 0);
    return { x, b: breit / 2, h: hoch };
  };
  for (let i = 0; i < n; i++) {
    const a = quer(i / n);
    const c = quer((i + 1) / n);
    const tief = -0.12;
    // Seiten
    b.viereck([a.x, tief, a.b * 0.6], [c.x, tief, c.b * 0.6], [c.x, c.h, c.b], [a.x, a.h, a.b], rumpf, 1);
    b.viereck([c.x, tief, -c.b * 0.6], [a.x, tief, -a.b * 0.6], [a.x, a.h, -a.b], [c.x, c.h, -c.b], rumpf, 0.85);
    // Zierstreifen
    b.viereck([a.x, a.h - 0.05, a.b + 0.003], [c.x, c.h - 0.05, c.b + 0.003], [c.x, c.h - 0.02, c.b + 0.003], [a.x, a.h - 0.02, a.b + 0.003], streifen, 1);
    b.viereck([c.x, c.h - 0.05, -c.b - 0.003], [a.x, a.h - 0.05, -a.b - 0.003], [a.x, a.h - 0.02, -a.b - 0.003], [c.x, c.h - 0.02, -c.b - 0.003], streifen, 0.9);
    // Deck
    b.viereck([a.x, a.h - 0.03, -a.b], [a.x, a.h - 0.03, a.b], [c.x, c.h - 0.03, c.b], [c.x, c.h - 0.03, -c.b], '#b48a5a', 1.05);
    // Boden
    b.viereck([a.x, tief, -a.b * 0.6], [c.x, tief, -c.b * 0.6], [c.x, tief, c.b * 0.6], [a.x, tief, a.b * 0.6], rumpf, 0.6);
  }
  // Heck
  const h0 = quer(0);
  b.viereck([h0.x, -0.12, -h0.b * 0.6], [h0.x, -0.12, h0.b * 0.6], [h0.x, h0.h, h0.b], [h0.x, h0.h, -h0.b], rumpf, 0.8);
  // Achteraufbau
  b.quader(-L / 2 + 0.22, 0.17, 0, 0.32, 0.16, W * 0.72, rumpf);
  b.mitStil({ glanz: 1 }, () => {
    b.quader(-L / 2 + 0.05, 0.21, 0.08, 0.012, 0.06, 0.06, '#2a3646');
    b.quader(-L / 2 + 0.05, 0.21, -0.08, 0.012, 0.06, 0.06, '#2a3646');
  });
  // Masten und Segel (Segel leicht gewölbt: zwei Flächen im Knick)
  const masten = gross ? [-0.25, 0.25, 0.65] : [-0.15, 0.35];
  masten.forEach((mx, i) => {
    const mh = (gross ? 1.45 : 1.15) * (i === masten.length - 1 ? 0.85 : 1);
    b.zylinder(mx, 0.15, 0, 0.022, mh, 6, '#5b3a26', 0.016);
    for (let k = 0; k < 2; k++) {
      const y0 = 0.35 + k * mh * 0.42;
      const hs = mh * 0.36;
      const ws = W * (1.25 - k * 0.25);
      b.quader(mx + 0.02, y0 + hs, 0, 0.02, 0.02, ws * 1.15, '#5b3a26');
      b.mitStil({ teil: 3 }, () => {
        b.viereck([mx + 0.03, y0, -ws / 2], [mx + 0.03, y0, ws / 2], [mx + 0.09, y0 + hs / 2, ws / 2], [mx + 0.09, y0 + hs / 2, -ws / 2], segel, 1);
        b.viereck([mx + 0.09, y0 + hs / 2, -ws / 2], [mx + 0.09, y0 + hs / 2, ws / 2], [mx + 0.03, y0 + hs, ws / 2], [mx + 0.03, y0 + hs, -ws / 2], segel, 1.05);
        // Rückseite
        b.viereck([mx + 0.03, y0, ws / 2], [mx + 0.03, y0, -ws / 2], [mx + 0.09, y0 + hs / 2, -ws / 2], [mx + 0.09, y0 + hs / 2, ws / 2], segel, 0.8);
        b.viereck([mx + 0.09, y0 + hs / 2, ws / 2], [mx + 0.09, y0 + hs / 2, -ws / 2], [mx + 0.03, y0 + hs, -ws / 2], [mx + 0.03, y0 + hs, ws / 2], segel, 0.85);
      });
    }
    // Wimpel
    b.mitStil({ teil: 2 }, () => b.quader(mx - 0.08, 0.15 + mh - 0.08, 0, 0.16, 0.06, 0.006, art === 'piratenschiff' ? '#111' : streifen));
  });
  // Bugspriet
  b.mit(L / 2 - 0.05, 0.3, 0, 0, () => b.quader(0.2, 0, 0, 0.45, 0.025, 0.025, '#5b3a26'), 1, 0, 0.3);
  if (gross) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.quader(-0.4 + i * 0.28, 0.1, s * (W / 2 + 0.005), 0.05, 0.04, 0.012, '#1c1814');
  return { geometrie: b.geometrie(), laenge: L };
}
