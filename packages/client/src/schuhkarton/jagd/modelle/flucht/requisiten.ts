/**
 * Was nur in den Fluchtfilmen vorkommt: die Maus, die Wildgänse, die Pusteblume, der Kleiderbügel an der Leine, das Papierboot, das Stück Seife, das Vogelnest mit den Küken, der Mond und die Herzen. Wann was wo ist, sagt ablauf.ts.
 * Alles hängt an einem Skelett und kostet drei Zeichenaufrufe, aber nur, solange ein Film läuft; was gerade nicht gebraucht wird, malt die Grafikkarte nicht.
 */
import type { Bone } from 'three';
import { Group, Matrix4 } from 'three';

import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart } from '../../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { HOLZ, kreis, type Zufall } from '../formen';
import { bauePapierflieger } from '../papierflieger';
import { bodenhoehe } from '../umgebung';
import type { Beutelbild } from './beutel';
import { baueBeutelzeug } from './beutelbau';
import { GRASFELD, leineBei, MENGE, NEST, type Requisit, type Teil } from './ablauf';
import type { Wildbild } from './wild';
import { baueWildkulisse } from './wildkulisse';
import type { Wurmbild } from './wurm';
import { baueWurmkulisse } from './wurmbau';

type P3 = [number, number, number];
export interface Requisiten {
  gruppe: Group;
  /** `null`: Es läuft kein Film. `t` sind seine Sekunden; danach laufen Beine, Flügel und Halme. */
  stelle: (b: { teile: Partial<Record<Requisit, Teil>>; streift?: readonly Punkt[] | undefined; wild?: Wildbild; beutel?: Beutelbild; wurm?: Wurmbild } | null, t: number) => void;
  entsorgen: () => void;
}
const R = Math.PI / 2, RUND = Math.PI * 2;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const beide = (k: Bastler, form: readonly P2[], a: Anstrich): void => { k.blatt(form, a); k.blatt(form, { ...a, linie: 0 }, [], -0.006, true); };
/** Eine Reihe entlang +z statt nach oben. */
const NACH_VORN = lage(0, 0, 0, 0, R);

// ---------------------------------------------------------------- Tiere

const FELL = '#a88d78', FELLHELL = '#d9c7b2', ROSA = '#e3a09a';
/** Eine Maus, so groß wie ein Pony für den, der auf ihr sitzt. Vorn ist +z, der Rücken in 0,72 Höhe. */
function maus(k: Bastler, leib: Bone, schwanz: Bone, beine: readonly Bone[], n: number): void {
  k.an(leib, () => {
    k.bei(lage(0, 0.4, -0.72, 0, R), () => k.drehkoerper([[0, 0], [0.24, 0.06], [0.37, 0.32], [0.34, 0.72], [0.26, 1]], n, papp(FELL), -1));
    k.bei(lage(0, 0.3, -0.3), () => k.kugel(0.31, n, { farbe: FELLHELL, muster: 'stift', linie: 0 }, 0.24));
    k.bei(lage(0, 0.52, 0.2, 0, R - 0.12), () => k.drehkoerper([[0.2, 0], [0.31, 0.14], [0.28, 0.36], [0.13, 0.66], [0.05, 0.76], [0, 0.78]], n, papp(FELL), -1));
    k.bei(lage(0, 0.62, 0.98), () => k.kugel(0.065, 7, papp(ROSA, 1)));
    for (const s of [-1, 1]) {
      k.bei(lage(s * 0.25, 0.92, 0.34, s * 0.35, -0.15, s * -0.35), () => { k.platte(kreis(0.24, n + 2), 0.05, papp(FELL), papp(FELL), papp(FELL, 0)); k.blatt(kreis(0.16, n), { farbe: ROSA, muster: 'stift' }, [], 0.012); });
      k.bei(lage(s * 0.2, 0.68, 0.62), () => { k.kugel(0.068, 7, { farbe: FARBE.tinte, linie: 0.8 }); k.bei(lage(s * 0.03, 0.03, 0.05), () => k.kugel(0.022, 5, { farbe: FARBE.weiss, linie: 0, licht: [0.6, 0.9] })); });
      for (const w of [-0.25, 0.05, 0.3]) k.linie([s * 0.07, 0.6, 0.92], [s * 0.46, 0.6 + w * 0.5, 0.84], 1);
    }
    k.bei(amBoden(0, 0.04, 0), () => k.fleck(FLECK.rund, 0.46, 0.95, FARBE.tinte, 0.34, 0.34));
  });
  k.an(schwanz, () => k.schlauch([[0, 0, 0], [0, 0.06, -0.4], [0, 0.2, -0.75], [0, 0.42, -1], [0, 0.72, -1.1]], (t) => 0.055 - t * 0.035, 5, papp(ROSA, 1)));
  beine.forEach((b) => k.an(b, () => { for (const s of [-1, 1]) k.bei(lage(s * 0.24, 0, 0), () => { k.schlauch([[0, 0, 0], [0, -0.2, 0.02]], 0.065, 5, papp(FELL, 0.9)); k.bei(lage(0, -0.22, 0.07), () => k.kugel(0.085, 6, papp(ROSA, 0.9), 0.045)); }); }));
}
const GRAU = '#8b7f78', GRAUHELL = '#cfc4b6';
/** Eine Wildgans, vorn ist +z; der Rücken liegt in 0,34 Höhe. */
function gans(k: Bastler, leib: Bone, fluegel: readonly Bone[], spitzen: readonly Bone[], n: number): void {
  k.an(leib, () => {
    k.bei(lage(0, -0.06, -1.15, 0, R), () => k.drehkoerper([[0, 0], [0.16, 0.12], [0.36, 0.6], [0.42, 1.15], [0.34, 1.7], [0.17, 2.05], [0.13, 2.2]], n, papp(GRAU), -1));
    k.bei(lage(0, -0.18, 0), () => k.bei(new Matrix4().makeScale(0.8, 0.7, 2.1), () => k.kugel(0.42, n, { farbe: GRAUHELL, muster: 'stift', linie: 0 })));
    k.schlauch([[0, -0.02, 0.9], [0, 0.12, 1.35], [0, 0.3, 1.75], [0, 0.42, 2.05]], (t) => 0.17 - t * 0.06, 7, papp('#5f5550'));
    k.bei(lage(0, 0.47, 2.14), () => {
      k.kugel(0.19, n, papp('#5f5550'));
      k.bei(lage(0, -0.04, 0.12, 0, R + 0.06), () => k.drehkoerper([[0.1, 0], [0.085, 0.14], [0.03, 0.32], [0, 0.33]], 6, papp(FARBE.senf, 1.1)));
      for (const s of [-1, 1]) { k.bei(lage(s * 0.13, 0.05, 0.1, s * 0.9), () => k.blatt(kreis(0.055, 8), { farbe: FARBE.tinte }, [], 0.06)); k.bei(lage(s * 0.12, -0.06, 0.02, s * R), () => k.blatt(kreis(0.09, 8), { farbe: FARBE.weiss }, [], 0.066)); }
    });
    // Der Schwanzfächer und die eingezogenen Füße.
    for (const w of [-0.35, 0, 0.35]) k.bei(lage(0, 0.02, -1, Math.PI + w), () => k.bei(lage(0, 0, 0, 0, R), () => beide(k, [[-0.1, 0], [0.1, 0], [0.14, 0.5], [0, 0.6], [-0.14, 0.5]], papp(w ? GRAU : '#5f5550', 1))));
    for (const s of [-1, 1]) k.bei(lage(s * 0.14, -0.42, -0.62, 0, R + 0.2), () => beide(k, [[-0.04, 0], [0.04, 0], [0.13, -0.34], [-0.13, -0.34]], papp(FARBE.senf, 0.9)));
  });
  // Innen der breite Teil, außen die Schwingen; sie hängen beim Schlag etwas nach.
  const innen: P2[] = [[0, -0.42], [1.25, -0.34], [1.25, 0.3], [0, 0.42]], aussen: P2[] = [[0, -0.34], [0.5, -0.4], [0.62, -0.26], [0.95, -0.3], [1.02, -0.14], [1.3, -0.1], [1.2, 0.08], [0.6, 0.28], [0, 0.3]];
  [-1, 1].forEach((s, i) => {
    const seite = (form: readonly P2[]): P2[] => (s > 0 ? [...form] : form.map(([x, y]): P2 => [-x, y]).reverse()), liegt = lage(0, 0, 0, 0, R);
    k.an(fluegel[i]!, () => k.bei(liegt, () => { beide(k, seite(innen), papp(GRAU, 1.2)); k.zug(seite([[0.1, -0.2], [1.2, -0.16]]).slice(0, 2), GRAUHELL, 2.4, -0.012); for (const x of [0.35, 0.7, 1.05]) k.zug([[s * x, -0.36], [s * x, -0.05]], '#6b605a', 1.2, 0.01); }));
    k.an(spitzen[i]!, () => k.bei(liegt, () => beide(k, seite(aussen), papp('#6b605a', 1.2))));
  });
}

const KUEKENFELL = ['#f2d98a', '#f3c7a0', '#e9e2c8'] as const;
/** Ein Küken, fast so groß wie ein Mensch: ein Ball aus Flaum mit viel zu großen Augen. Vorn ist +z. `ei`: Es trägt noch die halbe Schale auf dem Kopf. */
function kueken(k: Bastler, leib: Bone, kopf: Bone, schnabel: Bone, farbe: string, ei: boolean, n: number): void {
  const fell: Anstrich = { farbe, muster: 'flausch', linie: 1.4 };
  k.an(leib, () => {
    k.bei(lage(0, 0.46, 0), () => k.kugel(0.54, n + 2, fell, 0.5));
    k.bei(lage(0, 0.4, 0.09), () => k.kugel(0.47, n, { farbe: '#fff6dc', muster: 'flausch', linie: 0 }, 0.42));
    for (const s of [-1, 1]) k.bei(lage(s * 0.5, 0.62, 0, s * R, 0.35), () => beide(k, [[-0.2, 0.1], [-0.16, -0.24], [-0.02, -0.36], [0.16, -0.22], [0.2, 0.1]], { ...fell, linie: 1.2 }));
    k.bei(lage(0, 0.42, -0.5, Math.PI, -0.5), () => beide(k, [[-0.12, 0], [0.12, 0], [0.09, 0.24], [0, 0.3], [-0.09, 0.24]], fell));
  });
  k.an(kopf, () => {
    k.bei(lage(0, 0.26, 0.04), () => k.kugel(0.4, n + 2, fell, 0.37));
    for (const s of [-1, 1]) k.bei(lage(s * 0.17, 0.33, 0.32, s * 0.36), () => {
      k.kugel(0.15, n, { farbe: '#ffffff', linie: 1.1, licht: [0.12, 0.5] }, 0.165);
      k.bei(lage(-s * 0.02, 0, 0.146), () => { k.blatt(kreis(0.098, 12), { farbe: FARBE.tinte }); k.blatt(kreis(0.034, 7).map(([x, y]): P2 => [x + 0.034, y + 0.042]), { farbe: '#ffffff', licht: [0.4, 0.9] }, [], 0.004); });
    });
    // Der Oberschnabel und dahinter der rote Schlund, den man sieht, wenn es den Schnabel aufreißt.
    k.bei(lage(0, 0.19, 0.38, 0, R - 0.1), () => k.drehkoerper([[0.13, 0], [0.1, 0.12], [0.035, 0.27], [0, 0.29]], 7, papp(FARBE.terrakotta, 1.1)));
    k.bei(lage(0, 0.14, 0.405), () => k.blatt(kreis(0.1, 9), { farbe: '#a63f45' }));
    if (ei) { const zack = Array.from({ length: 14 }, (_, i): P3 => { const w = -(i / 14) * RUND, y = i % 2 ? 0.46 : 0.57; return [Math.cos(w) * 0.405, y, Math.sin(w) * 0.405 + 0.04]; }), ring = (r: number, y: number): P3[] => zack.map((_, i) => { const w = -(i / 14) * RUND; return [Math.cos(w) * r, y, Math.sin(w) * r + 0.04]; }); k.haut([zack, ring(0.36, 0.68), ring(0.2, 0.8), ring(0, 0.84)], { farbe: '#cfe3df', muster: 'papier', linie: 1.4 }, 0.6); }
    else for (const [x, w] of [[-0.06, 0.4], [0.02, -0.1], [0.08, -0.5]] as const) k.schlauch([[x, 0.6, 0.02], [x - w * 0.12, 0.74, 0], [x - w * 0.34, 0.84, -0.03]], (t) => 0.026 - t * 0.016, 4, { ...fell, linie: 0.9 });
  });
  k.an(schnabel, () => k.bei(lage(0, 0, 0, 0, R + 0.06), () => k.drehkoerper([[0.1, 0], [0.075, 0.11], [0.02, 0.2], [0, 0.21]], 7, papp(FARBE.terrakotta, 1))));
}
/** Das Nest auf seinem Stamm. Es steht am Boden, vorn ist +z; der Boden des Nests liegt in NEST.y Höhe. */
function nest(k: Bastler, z: Zufall, fein: boolean): void {
  const n = fein ? 12 : 9, rinde: Anstrich = papp('#8b6d50', 1.4), y = NEST.y;
  k.drehkoerper([[2.1, -0.3], [1.5, 0.35], [1.2, 1.7], [1.12, y - 1.5], [1.5, y - 0.6]], n, rinde, 0.7);
  for (let i = 0; i < 5; i++) { const w = i * 1.27; k.linie([Math.cos(w) * 1.34, 0.9, Math.sin(w) * 1.34], [Math.cos(w + 0.12) * 1.16, y - 1.6 - (i % 3) * 0.5, Math.sin(w + 0.12) * 1.16], 1.4); }
  // Ein Aststumpf und ein Zweig, der noch grünt.
  k.schlauch([[-0.9, 2.5, 0.3], [-1.7, 2.9, 0.5], [-2.2, 3.4, 0.55]], (t) => 0.32 - t * 0.08, 6, rinde);
  k.schlauch([[0.9, 3, 0.4], [2, 3.3, 0.9], [2.9, 3.9, 1.1]], (t) => 0.18 - t * 0.11, 5, rinde);
  for (let i = 0; i < 6; i++) k.bei(lage(2 + i * 0.18, 3.35 + i * 0.11, 0.9 + (i % 2 ? 0.16 : -0.1), i * 1.9, -0.7), () => beide(k, [[0, 0], [0.15, 0.2], [0.11, 0.44], [0, 0.56], [-0.11, 0.44], [-0.15, 0.2]], papp(i % 2 ? '#7fae66' : '#9dc06a', 1)));
  k.drehkoerper([[1.3, y - 0.75], [2.55, y - 0.35], [3.05, y + 0.3], [2.85, y + 0.68], [2.5, y + 0.52], [2.1, y + 0.08], [0, y]], n + 4, papp('#a17d55', 1.2), -1);
  // Zweige, kreuz und quer um den Rand geflochten.
  const holz = ['#7d5f43', '#b08d61', '#93714d', '#c7a877'] as const;
  for (let i = 0; i < (fein ? 46 : 26); i++) {
    const w = i * 2.4, lang = 0.45 + z() * 0.4, r = 2.72 + z() * 0.3, h = y - 0.2 + z() * 0.85, quer = (z() - 0.5) * 0.5, p = (u: number, d: number, s: number): P3 => [Math.cos(w + u * lang) * (r + d), h + s, Math.sin(w + u * lang) * (r + d)];
    k.schlauch([p(-1, 0.22, -quer), p(0, 0.06, 0), p(1, 0.26, quer)], 0.05 + z() * 0.035, 4, papp(holz[i % 4]!, 0.8));
  }
  // Drinnen ist es weich: Federn, und die andere Hälfte der Eierschale.
  for (let i = 0; i < (fein ? 16 : 9); i++) { const w = i * 2.4, r = 0.4 + 1.6 * Math.sqrt((i + 0.5) / 16); k.bei(lage(Math.cos(w) * r, y + 0.05 + i * 0.004, Math.sin(w) * r, z() * RUND, -R + 0.12 + z() * 0.15), () => beide(k, [[0, -0.3], [0.1, -0.1], [0.12, 0.12], [0, 0.34], [-0.12, 0.12], [-0.1, -0.1]], papp(i % 3 ? '#fffdf6' : '#dfe3dd', 0.8))); }
}

// ---------------------------------------------------------------- Pflanzen

const FLAUM: Anstrich = { farbe: '#fffdf6', licht: [0.3, 0.6] };
/** Ein Schirmchen der Pusteblume. Unten der Samen, an dem man sich hält, oben der Kranz aus Haaren. */
function samen(k: Bastler, n: number, breite: number): void {
  k.drehkoerper([[0, -0.16], [0.055, -0.04], [0.06, 0.06], [0.02, 0.16]], 6, papp('#8a6a45', 0.9));
  k.linie([0, 0.14, 0], [0, 1.28, 0], breite * 1.3, '#efe9da');
  for (let i = 0; i < n; i++) {
    const w = (i / n) * RUND, x = Math.cos(w), z = Math.sin(w), m: P3 = [x * 0.34, 1.52, z * 0.34];
    k.linie([0, 1.28, 0], m, breite, '#fffdf6'); k.linie(m, [x * 0.74, 1.58, z * 0.74], breite * 0.8, '#fffdf6');
    if (i % 2 === 0) k.linie(m, [Math.cos(w + 0.3) * 0.6, 1.68, Math.sin(w + 0.3) * 0.6], breite * 0.7, '#fffdf6');
  }
  k.bei(amBoden(0, 1.54, 0), () => k.fleck(FLECK.schein, 0.8, 0.8, '#fffdf6', 0.42, 0.42));
}
/** Die Pusteblume selbst, schon halb kahl: Von ihr kommen sie. */
function pusteblume(k: Bastler, fein: boolean): void {
  k.schlauch([[0, -0.1, 0], [0.1, 1.6, 0.05], [0.02, 3.2, 0], [0, 4.3, 0]], (t) => 0.1 - t * 0.03, 6, papp('#8dab62', 1.2));
  k.bei(lage(0, 4.4, 0), () => {
    k.kugel(0.2, 8, papp('#cdbb8c', 1));
    const zahl = fein ? 26 : 16;
    for (let i = 0; i < zahl; i++) {
      const y = 1 - (i / (zahl - 1)) * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), w = i * 2.4, x = Math.cos(w) * r, z = Math.sin(w) * r;
      // Auf der Seite zum Haus hin ist sie schon leer.
      if (x > 0.35 && y > -0.2) continue;
      k.linie([x * 0.2, y * 0.2, z * 0.2], [x * 0.92, y * 0.92, z * 0.92], 0.9, '#efe9da');
      for (const a of [0, 2.1, 4.2]) k.linie([x * 0.92, y * 0.92, z * 0.92], [x * 1.12 + Math.cos(a) * 0.16, y * 1.12 + Math.sin(a + w) * 0.16, z * 1.12 + Math.sin(a) * 0.16], 1, '#fffdf6');
    }
    for (const w of [0, R]) k.bei(lage(-0.1, 0, 0, w), () => k.fleck(FLECK.schein, 1.2, 1.2, '#fffdf6', 0.3, 0.3));
  });
  for (let i = 0; i < 6; i++) k.bei(lage(0, 0, 0, i * 1.05 + 0.3, 1.05), () => beide(k, [[-0.08, 0], [0.08, 0], [0.2, 0.5], [0.1, 0.62], [0.28, 1], [0.12, 1.1], [0, 1.6], [-0.12, 1.1], [-0.28, 1], [-0.1, 0.62], [-0.2, 0.5]], papp(i % 2 ? '#7fae66' : '#6f9f63', 1)));
}
const HALM = ['#8dbb78', '#7fae66', '#9dc06a', '#b3bf6a'] as const;
/** Ein Büschel hohes Gras, höher als ein Mensch. */
function grasbueschel(k: Bastler, z: Zufall, halme: number): void {
  for (let i = 0; i < halme; i++) {
    const h = 1 + z() * 0.8, b = 0.07 + z() * 0.04, dreh = z() * RUND, a: Anstrich = { farbe: HALM[Math.floor(z() * 4)]!, muster: 'stift', linie: i % 2 ? 0 : 0.8 };
    k.bei(lage((z() - 0.5) * 1.1, -0.04, (z() - 0.5) * 1.1, dreh, 0.05 + z() * 0.2), () => { beide(k, [[-b, 0], [b, 0], [b * 0.8, h * 0.55], [0.03, h], [-b * 0.8, h * 0.55]], a); if (z() < 0.18) k.bei(lage(0.02, h - 0.1, 0), () => k.kugel(0.055, 5, papp('#c9a25f', 0.8), 0.2)); });
  }
}
/** Ein zusammengerechter Haufen Laub. */
function laubhaufen(k: Bastler, z: Zufall, fein: boolean): void {
  const farben = ['#c98d3c', '#b5562f', '#dba63c', '#a8663a', '#8dab62'] as const, n = fein ? 11 : 8;
  k.bei(amBoden(0, 0.04, 0), () => k.fleck(FLECK.rund, 2.3, 2, FARBE.loch, 0.34, 0.34));
  k.drehkoerper([[1.75, -0.05], [1.5, 0.3], [1, 0.62], [0.5, 0.78], [0, 0.82]], n, papp('#b8743a', 1.2), -1);
  for (let i = 0; i < (fein ? 74 : 38); i++) {
    const w = i * 2.4, r = 1.85 * Math.sqrt((i + 0.5) / (fein ? 74 : 38)), h = 0.86 * Math.max(0, 1 - (r / 1.8) ** 2), g = 0.2 + z() * 0.16;
    k.bei(lage(Math.cos(w) * r, h + 0.03, Math.sin(w) * r, z() * 6, -R + (z() - 0.5) * 1.3, z()), () => beide(k, [[0, -g], [g * 0.7, -g * 0.2], [g * 0.5, g * 0.6], [0, g * 1.2], [-g * 0.5, g * 0.6], [-g * 0.7, -g * 0.2]], papp(farben[i % 5]!, 0.9)));
  }
}

// ---------------------------------------------------------------- Sachen

const DRAHT: Anstrich = { farbe: '#8d9aa3', muster: 'stift', linie: 1.1 };
/** Ein Kleiderbügel. Der Haken liegt im Ursprung auf der Leine, die Stange zum Festhalten 0,6 darunter. */
function buegel(k: Bastler): void {
  k.schlauch([[-0.1, -0.05, 0], [-0.07, 0.05, 0], [0.02, 0.09, 0], [0.1, 0.03, 0], [0.09, -0.08, 0], [0, -0.17, 0], [0, -0.28, 0]], 0.026, 5, DRAHT);
  k.schlauch([[-0.6, -0.58, 0], [-0.3, -0.42, 0], [0, -0.28, 0], [0.3, -0.42, 0], [0.6, -0.58, 0]], 0.05, 6, { ...HOLZ, linie: 1.2 });
  k.schlauch([[-0.6, -0.6, 0], [0.6, -0.6, 0]], 0.038, 6, { ...HOLZ, linie: 1.2 });
}
/** Die Wäscheleine vom Haus zum Strommast; sie steht fest in der Welt. */
function leine(k: Bastler, fein: boolean): void {
  const n = fein ? 18 : 10, p = Array.from({ length: n + 1 }, (_, i): P3 => { const q = leineBei(i / n); return [q.x, q.y, q.z]; });
  k.schlauch(p, 0.045, 5, papp('#e9dcc0', 1));
  for (const q of [p[0]!, p.at(-1)!]) k.bei(lage(...q), () => k.kugel(0.13, 7, papp('#d9b98a', 1)));
  // Zwei Klammern sind noch dran.
  for (const u of [0.86, 0.9]) { const q = leineBei(u); k.bei(lage(q.x, q.y, q.z, 0.3), () => k.quader(0.09, 0.26, 0.12, papp(u < 0.88 ? FARBE.terrakotta : FARBE.blaugrau, 1))); }
}
/** Der Gully: ein dunkles Loch mit einem Ring, und sein Deckel. */
function gully(k: Bastler, fein: boolean): void {
  const n = fein ? 20 : 12;
  k.bei(amBoden(0, 0.012, 0), () => { k.blatt(kreis(1.12, n), { farbe: '#77747f', muster: 'stift', linie: 1.4 }); k.blatt(kreis(0.88, n), { farbe: '#241d24', linie: 1.2 }, [], 0.008); });
}
function deckel(k: Bastler, fein: boolean): void {
  const n = fein ? 20 : 12, eisen = papp('#6d6a75', 1.4);
  k.drehkoerper([[0, 0], [0.92, 0], [0.94, 0.05], [0.92, 0.12], [0, 0.12]], n, eisen, 0.6);
  k.bei(amBoden(0, 0.125, 0), () => { k.bogen(0, 0, 0.68, '#4c4a54', 2, 0, RUND, n); k.bogen(0, 0, 0.34, '#4c4a54', 2, 0, RUND, n); for (let i = 0; i < 6; i++) { const w = (i / 6) * RUND; k.zug([[Math.cos(w) * 0.36, Math.sin(w) * 0.36], [Math.cos(w) * 0.66, Math.sin(w) * 0.66]], '#4c4a54', 2); } });
}
/** Ein Boot aus einer Zeitungsseite. Der Bug zeigt nach +z, der Rand liegt in 0,55 Höhe, die Spitze ragt vor dem, der darin sitzt, heraus. */
function papierboot(k: Bastler, fein: boolean): void {
  // Ring in Bootsform: spitz an den Enden, in der Mitte am breitesten.
  const ring = (lang: number, breit: number, y: number, ende = y): P3[] => Array.from({ length: 12 }, (_, j): P3 => { const w = -(j / 12) * RUND, c = Math.cos(w), s = Math.sin(w), z = Math.sign(s) * (1 - (1 - Math.abs(s)) ** 1.15); return [Math.sign(c) * Math.abs(c) ** 1.35 * breit, y + (ende - y) * Math.abs(z) ** 2, z * lang]; });
  const blatt: Anstrich = { farbe: '#f3eee0', muster: 'papier', linie: 1.6 }, drin: Anstrich = { farbe: '#e2dbc8', muster: 'papier', linie: 1.1 };
  k.haut([ring(0, 0, 0.02), ring(0.86, 0.34, 0), ring(1.52, 0.66, 0.55, 0.74)], blatt, 0.75);
  k.haut([ring(1.52, 0.66, 0.55, 0.74), ring(1.46, 0.62, 0.54, 0.72), ring(0.84, 0.32, 0.1), ring(0, 0, 0.1)], drin, 0.5);
  // Der umgeschlagene Rand und die Spitze, wie man sie faltet.
  const spitze = (y: number, l: number, b: number): P3[] => ([[b, y, 0], [0, y, -l], [-b, y, 0], [0, y, l]] as P3[]);
  k.haut([spitze(0.1, 0.62, 0.2), spitze(0.62, 0.5, 0.15), spitze(1.32, 0.012, 0.012)], blatt, 0.9);
  // Bedruckt: Überschrift, Bild und Zeilen, auf beiden Seiten.
  for (const s of [-1, 1]) k.bei(lage(s * 0.515, 0.28, 0, s * R, 0, 0), () => k.bei(lage(0, 0, 0, 0, 0.53), () => {
    k.zug([[-0.62, 0.17], [0.1, 0.17]], '#5d5862', 4, 0.03);
    for (let i = 0; i < (fein ? 4 : 2); i++) k.zug([[-0.6 + i * 0.05, 0.05 - i * 0.09], [0.12, 0.05 - i * 0.09]], '#a19a96', 1.3, 0.03);
    k.blatt([[0.22, -0.14], [0.52, -0.14], [0.6, 0.18], [0.22, 0.18]], { farbe: '#c7beab', linie: 1 }, [], 0.03);
  }));
  k.bei(amBoden(0, 0.02, 0), () => k.fleck(FLECK.rund, 0.9, 1.7, '#3f7f96', 0.4, 0.4));
  // Bugwelle.
  for (const s of [-1, 1]) k.bei(amBoden(0, 0.03, 0), () => { k.zug([[s * 0.08, -1.5], [s * 0.6, -0.9], [s * 0.95, 0.1], [s * 1.1, 1.3]], '#ffffff', 3); k.zug([[s * 0.5, 0.6], [s * 0.62, 1.7]], '#ffffff', 2); });
}
const SEIFE = '#f0b9c0', SEIFENRAND = '#d98f9d';
/** Ein Stück Seife, vorn ist +z: unten rund, oben eine Mulde mit dem Zeichen der Marke, ringsum Schaum. Oben steht man in 0,34 Höhe. */
function seife(k: Bastler, fein: boolean): void {
  const n = fein ? 14 : 10, ring = (b: number, l: number, y: number): P3[] => Array.from({ length: n }, (_, j): P3 => { const w = -(j / n) * RUND, c = Math.cos(w), s = Math.sin(w); return [Math.sign(c) * Math.abs(c) ** 0.62 * b, y, Math.sign(s) * Math.abs(s) ** 0.62 * l]; });
  k.haut([ring(0, 0, 0.02), ring(0.42, 0.72, 0.02), ring(0.56, 0.9, 0.16), ring(0.5, 0.82, 0.32), ring(0.4, 0.7, 0.35)], papp(SEIFE, 1.5), 0.8);
  k.haut([ring(0.4, 0.7, 0.35), ring(0.37, 0.66, 0.31), ring(0, 0, 0.31)], papp(SEIFENRAND, 1), 0.5);
  k.bei(amBoden(0, 0.32, 0), () => { k.bogen(0, 0, 0.24, '#fff6f2', 2.4, 0, RUND, 12); k.zug([[-0.1, 0.1], [0.1, 0.02], [-0.1, -0.04], [0.1, -0.12]], '#fff6f2', 2.2); });
  for (const [x, y, z, r] of [[-0.55, 0.09, 0.42, 0.1], [-0.58, 0.07, 0.2, 0.14], [0.57, 0.08, 0.3, 0.12], [0.58, 0.06, 0.02, 0.09], [-0.56, 0.06, -0.3, 0.12], [-0.5, 0.08, -0.58, 0.16], [0.55, 0.07, -0.42, 0.15], [0.44, 0.08, -0.74, 0.17], [-0.24, 0.09, -0.94, 0.2], [0.16, 0.1, -0.98, 0.17], [0, 0.2, -1.08, 0.12], [0.34, 0.05, 0.84, 0.09], [-0.3, 0.05, 0.88, 0.1]] as const) k.bei(lage(x, y, z), () => k.kugel(r, fein ? 8 : 6, { farbe: '#fdfdf8', linie: 1, licht: [0.25, 0.3] }));
  k.bei(amBoden(0, 0.02, 0), () => k.fleck(FLECK.rund, 0.75, 1.15, FARBE.tinte, 0.28, 0.28));
}
/** Eine Seifenblase: matt durchsichtig gibt es hier nicht, also hell mit Glanzbogen und Rand. */
function blase(k: Bastler, n: number): void {
  k.kugel(0.2, n, { farbe: '#d3ecf3', linie: 1.2, licht: [0.45, 0.5] });
  k.bei(lage(0.06, 0.08, 0.17), () => k.kugel(0.045, 5, { farbe: FARBE.weiss, linie: 0, licht: [0.6, 0.9] }));
  k.bei(lage(-0.08, -0.07, 0.15), () => k.kugel(0.028, 5, { farbe: '#f2b9cf', linie: 0, licht: [0.5, 0.7] }));
}
/** Ein Schwall Wasser über die Wiese, ein Meter lang und nach +z gestreckt, so weit er schon ist. */
function schwall(k: Bastler): void {
  const quer = (z: number, b: number, h: number): P3[] => ([[b, 0, z], [b * 0.62, h, z], [0, h * 1.25, z], [-b * 0.62, h, z], [-b, 0, z], [0, -0.02, z]] as P3[]).reverse();
  k.haut([quer(0, 0.7, 0.34), quer(0.3, 0.95, 0.24), quer(0.75, 1.1, 0.2), quer(0.94, 0.9, 0.26), quer(1, 0.2, 0.08)], { farbe: '#86bfd0', muster: 'stift', linie: 1.4, licht: [0.12, 0.12] }, 0.1);
  for (const x of [-0.42, 0.05, 0.46]) k.schlauch([[x, 0.33, 0.04], [x * 1.3, 0.27, 0.4], [x * 1.4, 0.24, 0.8]], 0.035, 4, { farbe: '#ffffff', linie: 0 });
}
/** Die Schaufel, wie sie aus der Erde schaut: Griff und Stiel. */
function schaufel(k: Bastler): void {
  k.schlauch([[0, -0.4, 0], [0, 0.75, 0]], 0.05, 6, { ...HOLZ, linie: 1.2 });
  k.schlauch([[-0.17, 0.92, 0], [0.17, 0.92, 0]], 0.05, 6, papp(FARBE.terrakotta, 1.2));
  for (const s of [-1, 1]) k.schlauch([[0, 0.72, 0], [s * 0.16, 0.92, 0]], 0.035, 5, papp(FARBE.terrakotta, 1));
}
/** Der volle Mond, eine flache Scheibe mit Hof; vorn ist +z, der Halbmesser ist 1. */
function mond(k: Bastler): void {
  k.bei(lage(0, 0, -0.05), () => k.fleck(FLECK.schein, 2.1, 2.1, '#fff0c4', 0.5, 0.5));
  k.blatt(kreis(1, 40), { farbe: '#fff3cf', linie: 1.6, licht: [0.8, 1] });
  for (const [x, y, r] of [[-0.42, 0.3, 0.2], [0.35, 0.48, 0.12], [0.5, -0.12, 0.17], [-0.12, -0.46, 0.24], [-0.6, -0.22, 0.09], [0.12, 0.12, 0.08]] as const) k.blatt(kreis(r, 14).map(([a, b]): P2 => [a + x, b + y]), { farbe: '#efdca6', linie: 0.8, licht: [0.7, 0.9] }, [], 0.02);
}
/** Sterne um den Mond herum, gleich verteilt gewürfelt; dicht bei ihm überstrahlt sein Hof sie. */
function sterne(k: Bastler, z: Zufall): void {
  for (let i = 0; i < 34; i++) {
    const w = i * 2.4, r = 1.5 + 0.12 * i + z() * 0.3, g = 0.025 + z() * 0.035;
    k.bei(lage(Math.sin(w) * r, Math.cos(w) * r, 0, 0, 0, z() * R), () => k.blatt(Array.from({ length: 8 }, (_, j): P2 => { const v = (j / 8) * RUND, l = j % 2 ? g * 0.42 : g; return [Math.cos(v) * l, Math.sin(v) * l]; }), { farbe: '#fffbe6', linie: 0, licht: [1, 1] }));
  }
}
/** Ein Herz, von beiden Seiten zu sehen. */
function herz(k: Bastler): void {
  const form = Array.from({ length: 22 }, (_, i): P2 => { const w = -(i / 22) * RUND; return [0.016 * 16 * Math.sin(w) ** 3 * 0.6, 0.6 * 0.016 * (13 * Math.cos(w) - 5 * Math.cos(2 * w) - 2 * Math.cos(3 * w) - Math.cos(4 * w))]; }).reverse();
  k.platte(form, 0.05, { farbe: '#f0647e', linie: 1.4, licht: [0.4, 0.7] }, { farbe: '#f0647e', linie: 1.4, licht: [0.4, 0.7] }, { farbe: '#c8455f', linie: 0 });
}
/** Aufgeworfene Erde mit Krümeln und Grasnarbe. */
function huegel(k: Bastler, z: Zufall, n: number): void {
  const rand = Array.from({ length: n }, () => 0.85 + z() * 0.3), ring = (r: number, y: number): P3[] => rand.map((b, j) => { const w = -(j / n) * RUND; return [Math.cos(w) * r * b, y * b, Math.sin(w) * r * b]; });
  k.haut([ring(0.78, -0.06), ring(0.62, 0.2), ring(0.34, 0.42), ring(0, 0.48)], { farbe: '#8a6745', muster: 'stift', linie: 1.3 }, 0.4);
  for (let i = 0; i < 5; i++) { const w = i * 1.3 + z(), r = 0.45 + z() * 0.5; k.bei(lage(Math.cos(w) * r, 0.1, Math.sin(w) * r, w), () => k.kugel(0.07 + z() * 0.07, 5, papp(i % 2 ? '#a07a52' : '#6d5036', 0.9))); }
}

// ---------------------------------------------------------------- Alles zusammen

interface Halmfeld { b: Bone; x: number; y: number; z: number }
const LEER = new Matrix4().makeScale(0, 0, 0);

export function baueRequisiten({ guete }: Bauart): Requisiten {
  const k = new Bastler(), gruppe = new Group(), fein = guete !== 'niedrig', n = fein ? 10 : 7, z = wuerfel(4711), alle = new Map<Requisit, Bone[]>();
  gruppe.name = 'flucht';
  const neu = (r: Requisit, zahl = 1): Bone[] => { const l = Array.from({ length: zahl }, (_, i) => k.gelenk(`flucht-${r}-${i}`)); alle.set(r, l); return l; };
  const eines = (r: Requisit, bau: () => void): void => { const [b] = neu(r); k.an(b!, () => k.stueck(bau)); };

  const [leib, schwanz, vorn, hinten] = neu('maus', 4) as [Bone, Bone, Bone, Bone];
  maus(k, leib, schwanz, [vorn, hinten], n);
  const gaense = Array.from({ length: MENGE.gans }, (_, i) => { const g = neu(`gans${i}`, 5) as [Bone, Bone, Bone, Bone, Bone]; gans(k, g[0], [g[1], g[2]], [g[3], g[4]], n); return g; });
  eines('schirm', () => samen(k, fein ? 20 : 12, 1.8));
  for (let i = 0; i < MENGE.samen; i++) eines(`samen${i}`, () => samen(k, fein ? 12 : 8, 1.4));
  eines('pusteblume', () => pusteblume(k, fein));
  eines('buegel', () => buegel(k)); eines('leine', () => leine(k, fein)); eines('gully', () => gully(k, fein)); eines('deckel', () => deckel(k, fein));
  eines('flieger', () => bauePapierflieger(k)); eines('nest', () => nest(k, wuerfel(815), fein));
  const kueken3 = Array.from({ length: MENGE.kueken }, (_, i) => { const g = neu(`kueken${i}`, 3) as [Bone, Bone, Bone]; k.stueck(() => kueken(k, ...g, KUEKENFELL[i]!, i === 2, n)); return g; });
  eines('boot', () => papierboot(k, fein)); eines('seife', () => seife(k, fein)); for (let i = 0; i < MENGE.blase; i++) eines(`blase${i}`, () => blase(k, n)); eines('schwall', () => schwall(k)); eines('schaufel', () => schaufel(k)); eines('laub', () => laubhaufen(k, z, fein));
  for (let i = 0; i < MENGE.huegel; i++) eines(`huegel${i}`, () => huegel(k, z, fein ? 9 : 7));
  eines('mond', () => { mond(k); sterne(k, wuerfel(77)); }); for (let i = 0; i < MENGE.herz; i++) eines(`herz${i}`, () => herz(k));
  // Das hohe Gras: je Fleck ein Gelenk, damit es sich neigen kann.
  const schritt = fein ? 1.15 : 1.5, felder: Halmfeld[] = [];
  for (let x = GRASFELD.x - GRASFELD.b / 2; x <= GRASFELD.x + GRASFELD.b / 2; x += schritt) for (let q = GRASFELD.z - GRASFELD.t / 2; q <= GRASFELD.z + GRASFELD.t / 2; q += schritt) {
    const b = k.gelenk('flucht-gras'), fx = x + (z() - 0.5) * 0.7, fz = q + (z() - 0.5) * 0.7;
    felder.push({ b, x: fx, y: Math.max(0, bodenhoehe(fx, fz)), z: fz });
    k.an(b, () => k.stueck(() => grasbueschel(k, z, fein ? 7 : 5)));
  }
  alle.set('gras', felder.map((f) => f.b));
  // Die drei Filme aus dem Wildgarten haben ihre eigene Bühne; solange eine davon spielt, ist von hier nichts zu sehen.
  const eigenes = new Group(), wild = baueWildkulisse({ guete }), beutel = baueBeutelzeug({ guete }), wurm = baueWurmkulisse({ guete });
  gruppe.add(eigenes, wild.gruppe, beutel.gruppe, wurm.gruppe);
  const fertig = k.fertig(eigenes, guete, fein ? 0.6 : 0.9), knochen = [...alle];
  gruppe.visible = false;

  const m = new Matrix4(), s = new Matrix4();
  const stelle = (b: Bone, p: Teil): Matrix4 => { const g = p.gross ?? 1; return b.matrix.copy(lage(p.x, p.y, p.z, p.gier ?? 0, p.neigt ?? 0, p.rollt ?? 0)).multiply(s.makeScale(g, g, g * (p.lang ?? 1))); };
  /** Die Halme neigen sich vor dem weg, was hindurchläuft, und schwingen hinter ihm nach. */
  const neige = (f: Halmfeld, t: number, spur: readonly Punkt[]): void => {
    let kx = Math.sin(t * 1.7 + f.x * 0.9 + f.z * 0.6) * 0.05, kz = Math.cos(t * 1.3 + f.z * 0.8) * 0.04;
    spur.forEach((p, i) => {
      const dx = f.x - p.x, dz = f.z - p.z, l = Math.hypot(dx, dz) || 1, stark = klemme(1.55 - l / 1.35) * [0.95, 0.72, -0.34, 0.2][i]!;
      kx += (dx / l) * stark; kz += (dz / l) * stark;
    });
    // Nach +x kippen heißt um −z drehen.
    f.b.matrix.copy(lage(f.x, f.y, f.z, 0, klemme(kz, -1.15, 1.15), klemme(-kx, -1.15, 1.15)));
  };

  return {
    gruppe,
    stelle(b, t) {
      gruppe.visible = b !== null;
      wild.stelle(b?.wild ?? null, t);
      beutel.stelle(b?.beutel ?? null, t);
      wurm.stelle(b?.wurm ?? null, t);
      eigenes.visible = b !== null && !b.wild && !b.beutel && !b.wurm;
      if (!b || b.wild || b.beutel || b.wurm) return;
      const weg: Bone[] = [];
      for (const [r, teile] of knochen) {
        const p = b.teile[r];
        if (!p) { weg.push(...teile); for (const g of teile) g.matrix.copy(LEER); continue; }
        if (r !== 'gras') stelle(teile[0]!, p);
      }
      if (b.teile.maus) {
        const huepft = t * 22, beine = Math.sin(huepft) * 0.75;
        schwanz.matrix.copy(leib.matrix).multiply(lage(0, 0.42, -0.7, Math.sin(t * 9) * 0.35, Math.sin(huepft) * 0.12));
        vorn.matrix.copy(leib.matrix).multiply(lage(0, 0.26, 0.2, 0, beine));
        hinten.matrix.copy(leib.matrix).multiply(lage(0, 0.26, -0.46, 0, -beine));
      }
      gaense.forEach((g, i) => {
        if (!b.teile[`gans${i}`]) return;
        const takt = t * 5.2 + i, schlag = Math.sin(takt) * 0.5 + 0.12, nach = Math.sin(takt - 0.9) * 0.55;
        [-1, 1].forEach((seite, j) => {
          g[1 + j]!.matrix.copy(g[0].matrix).multiply(lage(seite * 0.3, 0.16, 0.1, 0, 0, seite * schlag));
          g[3 + j]!.matrix.copy(g[1 + j]!.matrix).multiply(m.copy(lage(seite * 1.24, 0, 0, 0, 0, seite * nach)));
        });
      });
      kueken3.forEach(([rumpf, kopf, schnabel], i) => {
        const p = b.teile[`kueken${i}`], f = b.teile.flieger;
        if (!p || !f) return;
        // Der Kopf folgt dem Flugzeug, sobald es über sie weg ist; liegt es im Nest, reißen alle den Schnabel auf.
        const dx = f.x - p.x, dz = f.z - p.z, weit = Math.hypot(dx, dz), roh = Math.atan2(dx, dz) - (p.gier ?? 0), w = Math.atan2(Math.sin(roh), Math.cos(roh)), da = f.y - p.y < 1.4 && Math.abs(w) < R;
        const seit = Math.abs(w) < 1.2 ? w : Math.sign(w) * 1.2 * ((Math.PI - Math.abs(w)) / (Math.PI - 1.2)), hoch = da ? 0.12 : 0.34, auf = da ? 0.12 + Math.max(0, Math.sin(t * 13 + i * 2.1)) * 0.7 : 0.05;
        kopf.matrix.copy(rumpf.matrix).multiply(lage(0, 0.82, 0.05, seit, -hoch, Math.sin(t * 2.3 + i * 1.7) * 0.12));
        schnabel.matrix.copy(kopf.matrix).multiply(lage(0, 0.1, 0.36, 0, auf));
      });
      if (b.teile.gras) for (const f of felder) neige(f, t, b.streift ?? []);
      fertig.verstecke(weg);
    },
    entsorgen() { fertig.entsorgen(); wild.entsorgen(); beutel.entsorgen(); wurm.entsorgen(); gruppe.removeFromParent(); },
  };
}
