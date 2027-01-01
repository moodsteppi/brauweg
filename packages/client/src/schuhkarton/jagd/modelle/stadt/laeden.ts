/**
 * Die Läden von Tropfstadt. Jeder hat eine Ware (`ware`): Sie liegt klein auf der Theke und im Regal, und einmal ganz groß steht sie als Wahrzeichen über dem Vordach. Daneben hängt das
 * Schild: ein Bild, denn hier liest nicht jeder dieselbe Schrift.
 */
import { STAND, THEKE, type Ladenart } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Bone } from 'three';

import { FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Zufall } from '../formen';
import { BUNT, glatt, glueht, HOLZ, knopf, papp, R, STAHL, STEINLICHT, WARM } from './bau';

const eine = <X>(l: readonly X[], z: Zufall): X => l[Math.floor(z() * l.length) % l.length]!;
const runde = (r: number, n: number, dx = 0, dy = 0): P2[] => kreis(r, n).map(([x, y]): P2 => [x + dx, y + dy]);
const PILZHUT = ['#d9503f', '#e79a78', '#c78ac0', '#7fb7c9', '#eab04a'] as const, SEIFE = ['#f3b9c6', '#bfe3d0', '#c9c4ec', '#f7e3a6', '#b9dcec'] as const, STOFF = ['#c2604f', '#5f8fae', '#eab04a', '#8a5a9a', '#6f9f63', '#f0e3c4'] as const;

/** Eine Ware, etwa 0,2 hoch, steht auf y = 0. */
const WARE: Readonly<Record<Ladenart, (k: Bastler, z: Zufall, i: number) => void>> = {
  baecker: (k, z, i) => { if (i % 2) { k.bei(lage(0, 0.06, 0, z() * 3), () => k.kugel(0.115, 7, papp('#d99a4e', 0.9), 0.075)); for (const x of [-0.04, 0.03]) k.linie([x, 0.133, -0.05], [x + 0.02, 0.133, 0.05], 1, '#8a5426'); } else k.schlauch([[-0.12, 0.04, 0.05], [-0.07, 0.06, -0.03], [0, 0.065, -0.055], [0.07, 0.06, -0.03], [0.12, 0.04, 0.05]], (t) => 0.02 + 0.045 * Math.sin(Math.PI * t), 6, papp('#c97f3a', 0.9)); },
  knoepfe: (k, z, i) => { for (let j = 0; j < 3; j++) k.bei(lage((z() - 0.5) * 0.03, 0.02 + j * 0.035, 0), () => k.drehkoerper([[0.1, -0.015], [0.1, 0.015], [0.07, 0.018], [0, 0.012]], 9, papp(BUNT[(i * 3 + j) % 8]!, 0.7))); k.bei(lage(0.02, 0.2, 0, 0.3, -0.25), () => knopf(k, 0.1, BUNT[(i + 5) % 8]!, 9)); },
  lampen: (k, _z, i) => { k.drehkoerper([[0.05, 0], [0.055, 0.04], [0.035, 0.07]], 6, STAHL); k.drehkoerper([[0.035, 0.07], [0.085, 0.14], [0.07, 0.21], [0, 0.24]], 7, { ...glueht([WARM, STEINLICHT, '#ff9ed2'][i % 3]!, 1.2, 0.8) }); },
  schmiede: (k, _z, i) => { if (i % 2) k.bei(lage(0, 0.02, 0, 0.6, -R), () => { k.blatt([[-0.02, -0.14], [0.02, -0.14], [0.025, 0.05], [0.07, 0.1], [0.05, 0.16], [0.02, 0.1], [-0.02, 0.1], [-0.05, 0.16], [-0.07, 0.1], [-0.025, 0.05]], papp('#b9c4cf', 1)); }); else { k.bei(lage(0, 0, 0), () => k.quader(0.035, 0.2, 0.035, HOLZ)); k.bei(lage(0, 0.17, 0), () => k.quader(0.17, 0.075, 0.075, papp('#7d8794', 1))); } },
  stoffe: (k, _z, i) => { k.drehkoerper([[0.075, 0], [0.075, 0.025], [0.045, 0.03]], 8, HOLZ); k.drehkoerper([[0.062, 0.03], [0.068, 0.1], [0.062, 0.17]], 8, { farbe: STOFF[i % 6]!, muster: 'welle', linie: 0.9 }); k.drehkoerper([[0.045, 0.17], [0.075, 0.175], [0.075, 0.2], [0, 0.2]], 8, HOLZ); },
  teehaus: (k, _z, i) => { if (i === 0) { k.drehkoerper([[0.07, 0], [0.11, 0.05], [0.1, 0.13], [0.05, 0.16], [0, 0.2]], 8, papp('#5f8fae', 1)); k.schlauch([[0.09, 0.07, 0], [0.15, 0.1, 0], [0.17, 0.16, 0]], 0.018, 5, papp('#5f8fae', 0.8)); } else { k.drehkoerper([[0.035, 0], [0.06, 0.03], [0.07, 0.1], [0.055, 0.1], [0.05, 0.08], [0, 0.08]], 8, papp(['#f3b9c6', '#fdf3e0', '#bfe3d0'][i % 3]!, 0.9)); k.bei(lage(0.02, 0.13, 0), () => k.kugel(0.04, 6, { farbe: '#e3f6ff', licht: [0.3, 0.4], linie: 0.6 })); } },
  schrott: (k, z, i) => { if (i % 3 === 0) k.bei(lage(0, 0.1, 0, 0.4, -0.2), () => k.platte(Array.from({ length: 24 }, (_, j): P2 => { const w = (j / 24) * 6.283, r = j % 4 < 2 ? 0.105 : 0.08; return [Math.cos(w) * r, Math.sin(w) * r]; }), 0.03, papp('#9aa6b4', 1), papp('#9aa6b4', 0), papp('#6d7784', 0))); else if (i % 3 === 1) { k.bei(lage(0, 0, 0, z() * 3), () => k.quader(0.2, 0.05, 0.13, papp('#4f8f6a', 0.9))); for (const x of [-0.05, 0.04]) k.bei(lage(x, 0.05, 0), () => k.quader(0.05, 0.04, 0.06, papp('#2f2a3c', 0.7))); k.bei(lage(0.08, 0.08, 0.03), () => k.kugel(0.018, 5, glueht('#ff6b5e', 1.2))); } else k.drehkoerper([[0.06, 0], [0.06, 0.1], [0.045, 0.12], [0.08, 0.13], [0.08, 0.18], [0, 0.19]], 6, papp('#c97b4a', 0.9)); },
  seife: (k, z, i) => { k.bei(lage(0, 0, 0, z()), () => k.quader(0.2, 0.09, 0.12, papp(SEIFE[i % 5]!, 1), 0.008, z)); if (i % 2) k.bei(lage(0.02, 0.13, 0.01), () => k.kugel(0.042, 6, { farbe: '#e8f7ff', licht: [0.2, 0.3], linie: 0.6 })); },
  pilze: (k, z, i) => { for (const [x, zz, g] of [[0, 0, 1], [0.09, 0.03, 0.62]] as const) k.bei(lage(x, 0, zz, 0, 0, (z() - 0.5) * 0.3), () => { k.drehkoerper([[0.035 * g, 0], [0.026 * g, 0.08 * g], [0.032 * g, 0.12 * g]], 6, glatt('#f7efdc', 0.7)); k.drehkoerper([[0.035 * g, 0.115 * g], [0.1 * g, 0.12 * g], [0.08 * g, 0.175 * g], [0, 0.21 * g]], 8, papp(PILZHUT[i % 5]!, 0.9)); }); },
  zahnarzt: (k, _z, i) => { if (i % 2) { k.bei(lage(0, 0, 0), () => k.drehkoerper([[0.025, 0], [0.02, 0.17], [0.03, 0.2], [0, 0.21]], 5, STAHL)); k.bei(lage(0, 0.22, 0.01, 0, -0.5), () => k.blatt(runde(0.05, 8), { farbe: '#dff4ff', licht: [0.2, 0.3], linie: 1 })); } else k.haut([[[-0.055, 0, 0.03], [-0.025, 0, 0.03], [-0.025, 0, -0.03], [-0.055, 0, -0.03]], [[-0.075, 0.09, 0.05], [0.005, 0.07, 0.05], [0.005, 0.07, -0.05], [-0.075, 0.09, -0.05]], [[-0.085, 0.17, 0.055], [0, 0.155, 0.055], [0, 0.155, -0.055], [-0.085, 0.17, -0.055]]], glatt('#fffdf4', 0.9), -1); if (i % 2 === 0) k.haut([[[0.025, 0, 0.03], [0.055, 0, 0.03], [0.055, 0, -0.03], [0.025, 0, -0.03]], [[-0.005, 0.07, 0.05], [0.075, 0.09, 0.05], [0.075, 0.09, -0.05], [-0.005, 0.07, -0.05]], [[0, 0.155, 0.055], [0.085, 0.17, 0.055], [0.085, 0.17, -0.055], [0, 0.155, -0.055]]], glatt('#fffdf4', 0.9), -1); },
  karten: (k, z, i) => { if (i % 2) k.bei(lage(0, 0.035, 0, z() * 2, 0, R), () => k.drehkoerper([[0.03, -0.11], [0.035, -0.1], [0.035, 0.1], [0.03, 0.11]], 6, papp('#f0dfb4', 0.9))); else k.bei(lage(0, 0.1, 0, 0.2, -0.5), () => { k.blatt(kasten(0.2, 0.17), papp('#f7e9c4', 1)); k.zug([[-0.07, -0.04], [-0.02, 0.03], [0.03, -0.01], [0.07, 0.05]], '#c8483a', 1.4); }); },
  gondeln: (k, _z, i) => { k.drehkoerper([[0.06, 0], [0.1, 0.045], [0.092, 0.05], [0, 0.02]], 9, papp(BUNT[(i * 2) % 8]!, 1)); k.linie([0, 0.02, 0], [0, 0.2, 0], 1.6, '#e6c594'); k.blatt([[0.005, 0.07], [0.095, 0.08], [0.005, 0.2]], { farbe: BUNT[(i * 2 + 3) % 8]!, muster: 'stoff', linie: 0.8 }); },
  honig: (k, _z, i) => { k.drehkoerper([[0.06, 0], [0.085, 0.03], [0.085, 0.13], [0.06, 0.15]], 8, { farbe: i % 2 ? '#f0a92e' : '#e08a24', linie: 0.9, licht: [0.05, 0.3] }); k.drehkoerper([[0.07, 0.15], [0.075, 0.18], [0, 0.19]], 8, { farbe: '#f0e3c4', muster: 'karo', linie: 0.8 }); },
  buecher: (k, z, i) => { let y = 0; for (let j = 0; j < 3; j++) { const h = 0.045 + z() * 0.02; k.bei(lage((z() - 0.5) * 0.03, y, 0, (z() - 0.5) * 0.5), () => k.quader(0.19, h, 0.13, papp(STOFF[(i + j * 2) % 6]!, 0.9))); y += h; } },
  huete: (k, _z, i) => { const f = papp(STOFF[(i * 2 + 1) % 6]!, 0.9); if (i % 2) k.drehkoerper([[0.12, 0.02], [0.125, 0.03], [0.07, 0.035], [0.066, 0.17], [0, 0.175]], 9, f); else k.drehkoerper([[0.11, 0.02], [0.1, 0.035], [0.05, 0.09], [0.015, 0.2], [0, 0.23]], 8, f); },
  murmeln: (k, z, i) => { for (const [x, y, zz] of [[-0.05, 0.05, 0.03], [0.05, 0.05, 0], [0, 0.13, 0.01]] as const) k.bei(lage(x, y, zz, z() * 3), () => k.kugel(0.052, 7, { farbe: BUNT[(i * 3 + Math.round(y * 30 + x * 40) + 9) % 8]!, linie: 0.8, licht: [0.1, 0.35] })); },
  uhren: (k, _z, i) => { k.bei(lage(0, 0.11, 0, 0, -0.12), () => { k.platte(i % 2 ? runde(0.1, 10) : kasten(0.17, 0.19), 0.06, papp(BUNT[(i * 3 + 1) % 8]!, 1), papp('#8a5426', 0), papp('#8a5426', 0)); k.blatt(runde(0.07, 9), { farbe: '#fffdf4', linie: 0.7, licht: [0, 0.35] }, [], 0.006); k.linie([0, 0, 0.012], [0, 0.05, 0.012], 1.4); k.linie([0, 0, 0.012], [0.035, -0.01, 0.012], 1.4); }); },
  fische: (k, z, i) => { const f = ['#8fb0c4', '#e79a78', '#7fb7c9', '#d98fb0'][i % 4]!; k.bei(lage(0, 0.045, 0, z() * 0.8 - 0.4), () => { k.bei(lage(0, 0, 0), () => k.kugel(0.09, 8, papp(f, 0.9), 0.04)); k.blatt([[0.07, 0], [0.15, 0.05], [0.13, 0], [0.15, -0.05]], papp(f, 0.8)); k.bei(lage(-0.055, 0.02, 0.055), () => k.blatt(runde(0.014, 5), { farbe: '#2d2a32' })); }); },
};
export const ware = (k: Bastler, art: Ladenart, z: Zufall, i = 0): void => k.stueck(() => WARE[art](k, z, i));
/** Die kleine Ware auf Theke und Regal: Sie hängt an einem eigenen Gelenk des Hauses, damit sie von weitem wegbleiben kann. Dort ist sie nur ein paar Bildpunkte groß. */
const KRAM = new WeakMap<Bastler, Bone>();
export const kramAn = (k: Bastler, b: Bone): void => { KRAM.set(k, b); };
const kram = (k: Bastler, art: Ladenart, z: Zufall, i: number): void => { const b = KRAM.get(k); if (b) k.an(b, () => ware(k, art, z, i)); else ware(k, art, z, i); };

/** Das Bild auf dem Schild, in einem Kreis von etwa 0,4. */
const BILD: Readonly<Record<Ladenart, (k: Bastler) => void>> = {
  baecker: (k) => { k.blatt([[-0.26, -0.1], [0.26, -0.1], [0.28, 0.02], [0.2, 0.13], [0.06, 0.16], [-0.12, 0.16], [-0.24, 0.1], [-0.29, 0]], papp('#d99a4e', 1.2)); for (const x of [-0.13, 0, 0.13]) k.linie([x - 0.03, -0.02, 0.01], [x + 0.03, 0.1, 0.01], 2, '#8a5426'); },
  knoepfe: (k) => knopf(k, 0.25, '#e2694f', 14),
  lampen: (k) => { k.blatt([...runde(0.18, 14, 0, 0.06)], glueht('#ffd77a', 1, 1.3)); k.blatt(kasten(0.13, 0.12).map(([x, y]): P2 => [x, y - 0.17]), papp('#8f99a5', 1.1)); k.zug([[-0.06, -0.02], [-0.03, 0.09], [0, 0.03], [0.03, 0.09], [0.06, -0.02]], '#c8483a', 1.4, 0.01); },
  schmiede: (k) => { k.bei(lage(0, 0, 0, 0, 0, 0.7), () => { k.blatt(kasten(0.06, 0.46), HOLZ); k.blatt(kasten(0.26, 0.13).map(([x, y]): P2 => [x, y + 0.2]), papp('#7d8794', 1.2), [], 0.01); }); k.bei(lage(0, 0, 0.012, 0, 0, -0.7), () => k.blatt([[-0.035, -0.24], [0.035, -0.24], [0.035, 0.1], [0.11, 0.17], [0.08, 0.27], [0.03, 0.19], [-0.03, 0.19], [-0.08, 0.27], [-0.11, 0.17], [-0.035, 0.1]], papp('#dfe6ea', 1.2))); },
  stoffe: (k) => { k.blatt(kasten(0.24, 0.26), { farbe: '#c2604f', muster: 'welle', linie: 1.1 }); for (const y of [-0.17, 0.17]) k.blatt(kasten(0.34, 0.07).map(([x, q]): P2 => [x, q + y]), HOLZ, [], 0.005); k.linie([0.1, -0.1, 0.02], [0.28, 0.2, 0.02], 2.4, '#dfe6ea'); },
  teehaus: (k) => { k.blatt([[-0.18, 0.06], [-0.15, -0.14], [-0.07, -0.2], [0.07, -0.2], [0.15, -0.14], [0.18, 0.06]], papp('#fdf3e0', 1.3)); k.bogen(0.2, -0.05, 0.07, '#fdf3e0', 3, -1.4, 1.4, 6); for (const [x, y, r] of [[-0.06, 0.13, 0.05], [0.06, 0.19, 0.07], [-0.02, 0.27, 0.035]] as const) k.blatt(runde(r, 9, x, y), { farbe: '#bfeaff', licht: [0.2, 0.4], linie: 0.9 }, [], 0.01); },
  schrott: (k) => { k.blatt(Array.from({ length: 32 }, (_, i): P2 => { const w = (i / 32) * 6.283, r = i % 4 < 2 ? 0.26 : 0.2; return [Math.cos(w) * r, Math.sin(w) * r]; }), papp('#9aa6b4', 1.2), [runde(0.09, 9)]); k.blatt(runde(0.06, 8), glueht(STEINLICHT, 1), [], -0.004); },
  seife: (k) => { k.blatt([[-0.25, -0.13], [0.2, -0.15], [0.26, -0.06], [0.25, 0.07], [-0.2, 0.1], [-0.27, 0.02]], papp('#f3b9c6', 1.3)); for (const [x, y, r] of [[0.1, 0.17, 0.07], [-0.02, 0.2, 0.045], [0.2, 0.2, 0.035]] as const) k.blatt(runde(r, 9, x, y), { farbe: '#dff4ff', licht: [0.2, 0.3], linie: 0.9 }, [], 0.01); },
  pilze: (k) => { k.blatt([[-0.06, -0.24], [0.07, -0.24], [0.05, 0.02], [-0.05, 0.02]], glatt('#f7efdc', 1.1)); k.blatt([[-0.26, 0], [0.26, 0], [0.22, 0.13], [0.1, 0.23], [-0.1, 0.23], [-0.22, 0.13]], papp('#d9503f', 1.3), [], 0.008); for (const [x, y, r] of [[-0.11, 0.08, 0.035], [0.02, 0.15, 0.04], [0.13, 0.07, 0.03]] as const) k.blatt(runde(r, 7, x, y), glatt('#fffdf4', 0), [], 0.014); },
  zahnarzt: (k) => k.blatt([[-0.2, 0.18], [-0.23, 0.02], [-0.16, -0.22], [-0.09, -0.24], [-0.05, -0.06], [0.05, -0.06], [0.09, -0.24], [0.16, -0.22], [0.23, 0.02], [0.2, 0.18], [0.08, 0.23], [0, 0.18], [-0.08, 0.23]], glatt('#fffdf4', 1.5)),
  karten: (k) => { k.blatt([[-0.26, -0.17], [-0.09, -0.12], [0.09, -0.17], [0.26, -0.12], [0.26, 0.18], [0.09, 0.13], [-0.09, 0.18], [-0.26, 0.13]], papp('#f7e9c4', 1.2)); k.zug([[-0.18, -0.06], [-0.08, 0.06], [0.02, -0.03], [0.1, 0.04]], '#5f8fae', 2, 0.01); k.linie([0.12, 0.01, 0.01], [0.2, 0.09, 0.01], 2.4, '#c8483a'); k.linie([0.12, 0.09, 0.01], [0.2, 0.01, 0.01], 2.4, '#c8483a'); },
  gondeln: (k) => { k.blatt([[-0.27, -0.03], [-0.17, -0.18], [0.17, -0.18], [0.27, -0.03]], papp('#c2604f', 1.3)); k.linie([0, -0.03, 0.01], [0, 0.28, 0.01], 2.6, '#8a5426'); k.blatt([[0.02, 0.02], [0.2, 0.04], [0.02, 0.27]], { farbe: '#fdf3e0', muster: 'stoff', linie: 1 }, [], 0.01); k.zug([[-0.28, -0.24], [-0.14, -0.21], [0, -0.24], [0.14, -0.21], [0.28, -0.24]], '#7fb7c9', 2.4); },
  honig: (k) => { k.blatt(runde(0.26, 6), papp('#f0a92e', 1.4)); k.blatt([[-0.12, 0.1], [0.12, 0.1], [0.12, -0.03], [0.08, -0.13], [0.04, -0.03], [-0.02, -0.02], [-0.06, -0.09], [-0.12, -0.02]], glueht('#ffd77a', 0.7, 1), [], 0.01); },
  buecher: (k) => { for (const s of [-1, 1]) k.blatt(s < 0 ? [[-0.27, -0.15], [0, -0.2], [0, 0.13], [-0.27, 0.18]] : [[0, -0.2], [0.27, -0.15], [0.27, 0.18], [0, 0.13]], glatt('#fffdf4', 1.3)); for (const s of [-1, 1]) for (const y of [0.07, 0, -0.07]) k.linie([s * 0.05, y - 0.02, 0.01], [s * 0.22, y + 0.02, 0.01], 1.2, '#8a7a9a'); },
  huete: (k) => { k.blatt([[-0.14, -0.1], [0.14, -0.1], [0.16, 0.22], [-0.16, 0.22]], papp('#4d4668', 1.3)); k.blatt([[-0.28, -0.16], [0.28, -0.16], [0.25, -0.09], [-0.25, -0.09]], papp('#4d4668', 1.3), [], 0.006); k.blatt(kasten(0.285, 0.07).map(([x, y]): P2 => [x, y - 0.045]), papp('#e2694f', 0), [], 0.012); },
  murmeln: (k) => { k.blatt(runde(0.24, 14), { farbe: '#7fb7c9', linie: 1.4, licht: [0.1, 0.25] }); k.blatt([[-0.2, -0.1], [-0.05, -0.02], [0.05, 0.12], [0.18, 0.13], [0.06, 0.2], [-0.08, 0.08]], papp('#e2694f', 0), [], 0.008); k.blatt(runde(0.045, 7, -0.09, 0.12), glatt('#ffffff', 0), [], 0.012); },
  uhren: (k) => { k.blatt(runde(0.25, 16), papp('#eab04a', 1.4)); k.blatt(runde(0.19, 14), glatt('#fffdf4', 1), [], 0.006); k.linie([0, 0, 0.014], [0, 0.14, 0.014], 2.4); k.linie([0, 0, 0.014], [0.09, -0.04, 0.014], 2.4); },
  fische: (k) => { k.blatt([[-0.27, 0], [-0.14, 0.12], [0.04, 0.12], [0.14, 0.02], [0.27, 0.12], [0.24, 0], [0.27, -0.12], [0.14, -0.02], [0.04, -0.12], [-0.14, -0.12]], papp('#7fb7c9', 1.4)); k.blatt(runde(0.03, 7, -0.15, 0.03), { farbe: '#2d2a32' }, [], 0.01); k.bogen(-0.04, 0, 0.09, FARBE.tinte, 1, -1, 1, 5); },
};
/** Schild in der Zeichenebene, von beiden Seiten bemalt. Oben hängt es an zwei Ketten. */
export function schild(k: Bastler, art: Ladenart, farbe: string, g = 1): void {
  k.stueck(() => k.bei(lage(0, 0, 0), () => {
    for (const s of [0, Math.PI]) k.bei(lage(0, 0, 0, s).multiply(lage(0, 0, 0.025 * g)).scale({ x: g, y: g, z: g } as never), () => { k.blatt(runde(0.4, 14), { ...papp(farbe, 1.5), licht: [0, 0.12] }); k.blatt(runde(0.345, 14), { farbe: '#fbf3dd', licht: [0, 0.32], linie: 0.8 }, [], 0.004); k.bei(lage(0, 0, 0.012), () => BILD[art](k)); });
  }));
}

const SAUM = [['#c2604f', '#fdf3e0'], ['#5f8fae', '#fdf3e0'], ['#eab04a', '#7a3358'], ['#6f9f63', '#fdf3e0'], ['#8a5a9a', '#f7e3a6'], ['#e79a78', '#dff4ff']] as const;
/** Vordach aus Stoff: gestreift, vorn mit Bögen. Hinten an der Wand (z = 0) in Höhe `h`. `geflickt`: aus dem, was übrig war, keine Bahn wie die andere. */
export function vordach(k: Bastler, b: number, h: number, weit: number, ton: number, geflickt = false): void {
  const n = Math.max(4, Math.round(b / 0.15)), l = b / n, tief = weit * 0.36, lang = Math.hypot(weit, tief), [eins, zwei] = SAUM[ton % 6]!;
  k.stueck(() => { for (let i = 0; i < n; i++) {
    const x = -b / 2 + (i + 0.5) * l, a: Anstrich = { farbe: geflickt && i % 3 === ton % 3 ? STOFF[(i + ton) % 6]! : i % 2 ? eins : zwei, muster: geflickt && i % 4 === 1 ? 'karo' : 'stoff', linie: 0.8 };
    k.bei(lage(x, h, 0, 0, -R + Math.atan2(tief, weit)), () => k.blatt([[-l / 2, -lang], [l / 2, -lang], [l / 2, 0], [-l / 2, 0]], a));
    k.bei(lage(x, h - tief, weit), () => k.blatt([[-l / 2, 0], [-l / 2, -0.04], [-l / 4, -0.075], [l / 4, -0.075], [l / 2, -0.04], [l / 2, 0]], a));
  } });
  for (const s of [-1, 1]) k.linie([s * (b / 2 - 0.02), h - tief, weit], [s * (b / 2 - 0.02), h - tief - 0.16, 0.01], 1.6, '#8a5426');
}
/** Die Theke mit allem, was darauf liegt. Ihre Mitte steht bei 0, vorn ist +z. */
function theke(k: Bastler, art: Ladenart, ton: number, z: Zufall, fein: boolean, b: number, t: number, h: number): void {
  const a = eine<Anstrich>([{ ...HOLZ }, papp('#d9a566'), { farbe: '#b9d6de', muster: 'karo', linie: 1 }, papp(SAUM[ton % 6]![0])], z);
  k.stueck(() => {
    k.quader(b, h - 0.06, t, { ...a, linie: 1.2 }, 0.006, z);
    k.bei(lage(0, h - 0.06, 0), () => k.quader(b + 0.06, 0.06, t + 0.05, papp('#f2dcb2', 1.2)));
    // Vorn: Leisten oder Knöpfe.
    if (z() < 0.5) for (const x of [-0.36, 0, 0.36]) k.bei(lage(x * b * 0.9, (h - 0.06) / 2, t / 2 + 0.008), () => k.blatt(kasten(b * 0.24, h * 0.6), papp('#fdf3e0', 0.9)));
    else for (const x of [-0.38, -0.13, 0.13, 0.38]) k.bei(lage(x * b, (h - 0.06) * 0.55, t / 2 + 0.008), () => knopf(k, 0.07, eine(BUNT, z), 8));
  });
  const n = fein ? 5 : 3;
  for (let i = 0; i < n; i++) k.bei(lage(((i + 0.5) / n - 0.5) * b * 0.94, h, (z() - 0.5) * t * 0.3, (z() - 0.5) * 0.7).scale({ x: 0.8, y: 0.8, z: 0.8 } as never), () => kram(k, art, z, i));
}
/** Die Klappe unter dem Verkaufsfenster, für mehr ist in den Gassen kein Platz. Hinten liegt sie an der Wand (z = 0). */
export function klappe(k: Bastler, art: Ladenart, ton: number, z: Zufall, fein: boolean, arm: boolean): void {
  const { b, t, h } = THEKE;
  k.stueck(() => k.bei(lage(0, h - 0.045, t / 2), () => k.quader(b, 0.045, t, arm ? { ...HOLZ, linie: 0.9 } : papp('#fdf3e0', 1), arm ? 0.01 : 0, z)));
  k.bei(lage(0, h - 0.05, t + 0.012), () => k.blatt(kasten(b * 0.96, 0.09).map(([x, y]): P2 => [x, y - 0.03]), { farbe: SAUM[ton % 6]![0], muster: arm ? 'karo' : 'stoff', linie: 0.8, gross: 0.5 }));
  for (const s of [-1, 1]) k.linie([s * b * 0.4, h - 0.05, t * 0.9], [s * b * 0.4, h - 0.28, 0.01], 2.4, arm ? '#8a5426' : '#d9a548');
  const n = fein ? 5 : 3, g = 0.72;
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * b * 0.92; if (Math.abs(x) < 0.05 && n > 3) continue; k.bei(lage(x, h, t * 0.62 + (z() - 0.5) * 0.03, (z() - 0.5) * 0.7).scale({ x: g, y: g, z: g } as never), () => kram(k, art, z, i)); }
}
/** Regal an der Wand: ein Brett voller Ware. */
export function regal(k: Bastler, art: Ladenart, z: Zufall, fein: boolean, b = 1.1): void {
  const n = fein ? 4 : 2, g = 0.72;
  k.stueck(() => k.bei(lage(0, 0, 0.09), () => k.quader(b, 0.025, 0.14, { ...HOLZ, linie: 0.7 })));
  for (let i = 0; i < n; i++) if (z() < 0.86) k.bei(lage(((i + 0.5) / n - 0.5) * b * 0.92, 0.025, 0.09, (z() - 0.5) * 0.8).scale({ x: g, y: g, z: g } as never), () => kram(k, art, z, i + 3));
}
/** Der Karren: eine schmale Theke, dahinter steht jemand mit dem Rücken zur Wand, darüber ein Tuch an vier Stangen. Mitte bei 0, vorn ist +z. */
export function marktstand(k: Bastler, art: Ladenart, ton: number, z: Zufall, fein: boolean): void {
  const { b, t, h, tuchT, tuch } = STAND, n = 7, hinten = -t / 2 + 0.03, vorn = hinten + tuchT, [eins, zwei] = SAUM[ton % 6]!, tief = 0.24;
  k.bei(lage(0, 0, t / 2 - tief / 2), () => theke(k, art, ton, z, fein, b - 0.04, tief, h));
  for (const s of [-1, 1]) k.stueck(() => k.bei(lage(s * (b / 2 - 0.12), 0.13, t / 2 + 0.02, 0, R), () => k.drehkoerper([[0, -0.03], [0.13, -0.03], [0.13, 0.03], [0, 0.03]], 12, papp('#8a5426', 1))));
  for (const x of [-1, 1]) for (const [q, oben] of [[hinten + 0.02, tuch + 0.08], [t / 2 - 0.03, tuch - 0.04]] as const) k.stueck(() => k.bei(lage(x * (b / 2 - 0.04), 0, q), () => k.drehkoerper([[0.026, 0], [0.022, 0.1], [0.022, oben]], 6, { ...HOLZ, linie: 0.7 })));
  k.stueck(() => { const lang = Math.hypot(vorn - hinten, 0.24), kipp = Math.atan2(0.24, vorn - hinten); for (let i = 0; i < n; i++) {
    const l = (b + 0.02) / n, x = -b / 2 - 0.01 + (i + 0.5) * l, a: Anstrich = { farbe: i % 2 ? eins : zwei, muster: 'stoff', linie: 0.8 };
    k.bei(lage(x, tuch + 0.1, hinten, 0, -R + kipp), () => k.blatt([[-l / 2, -lang], [l / 2, -lang], [l / 2, 0], [-l / 2, 0]], a));
    k.bei(lage(x, tuch - 0.14, vorn), () => k.blatt([[-l / 2, 0], [-l / 2, -0.06], [-l / 4, -0.1], [l / 4, -0.1], [l / 2, -0.06], [l / 2, 0]], a));
  } });
  k.bei(lage(0.2, tuch - 0.4, vorn - 0.16), () => schild(k, art, eins, 0.4)); k.linie([0.2, tuch - 0.24, vorn - 0.16], [0.2, tuch - 0.09, vorn - 0.16], 1.6, '#4d4668');
  k.bei(lage(-0.3, tuch - 0.26, vorn - 0.16), () => k.drehkoerper([[0, -0.05], [0.035, -0.02], [0.03, 0.035], [0, 0.045]], 6, glueht(WARM, 1.2, 0.6), -1));
  k.bei(lage(0, 0.014, 0, 0, -R), () => k.fleck(FLECK.kasten, b / 2 + 0.24, t / 2 + 0.24, '#0c0a1c', 0.4, 0));
}
