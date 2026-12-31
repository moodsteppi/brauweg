/**
 * Was in der Badewanne schwimmt: fünf kleine Boote, auf die man springt, das große Schiff mit dem Kästchen, Schaumberge und das Wasser selbst (badwasser.ts).
 * Wo ein Boot wann ist und wie tief es unter einem Fuß einsinkt, rechnet der Kern (wanne.ts); hier schaukelt es dazu nur ein wenig.
 *
 * Oben ist jedes Boot so breit und so hoch wie seine Fläche im Kern. Was darüber hinausragt (Mast, Entenkopf), steht am Rand, wo niemand steht.
 */
import type { Bone, Mesh } from 'three';

import { BECKEN, HAHN, PEGEL, SCHIFF } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import type { MenschSicht, Punkt3, Wannenstand } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BOOTE, BOOTHOCH, bootflaechen, pegelBei, SCHAUM, type BootArt } from '@brauweg/schuhkarton-kern/jagd/wanne';

import { amBoden, FARBE, klemme, lage, wuerfel, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { baueBadwasser, KRINGEL, type Badwasser, type Kringel } from './badwasser';
import { kasten, kreis, rundeck, type Haus, type Zufall } from './formen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const HOLZ = papp('#c98f55', 1.3), KORK: Anstrich = { farbe: '#c79a68', muster: 'pappe', linie: 1.2 }, WEISS: Anstrich = { farbe: '#ffffff', muster: 'papier', linie: 1 };
const OBEN = BOOTHOCH.leer;
/** So schnell geht der Strahl an und aus, so schnell federt ein Boot nach, auf das jemand springt. */
const STRAHLT = 3.2, FEDERT = { steif: 60, zaeh: 5 } as const;

interface Schwimmer { bone: Bone; y: number; v: number }

export class Wannenleben {
  private readonly boote: Schwimmer[];
  private readonly schaum: Bone[];
  private readonly flocken: Bone;
  private readonly wasser: Badwasser;
  private uhr = 0;
  private strahl = 0;
  private stand: Wannenstand = { ueber: 0, auf: false };
  private ziel: readonly { x: number; y: number; z: number }[] = [];
  private kringel: Kringel[] = [];

  constructor(h: Haus, ecken: number) {
    const { k, fest } = h.badezimmer, z = wuerfel(97);
    this.boote = BOOTE.map((b) => { const bone = k.gelenk(`boot-${b.nr}`); k.an(bone, () => k.stueck(() => BAUT[b.art](k, b.b, b.t, ecken))); return { bone, y: 0, v: 0 }; });
    this.schaum = SCHAUM.map((s, i) => { const bone = k.gelenk(`schaum-${i}`); k.an(bone, () => k.stueck(() => berg(k, s, z, ecken))); return bone; });
    this.flocken = k.gelenk('schaumflocken');
    k.an(this.flocken, () => flocken(k, z));
    k.an(fest, () => k.bei(lage(SCHIFF.x, 0, SCHIFF.z), () => k.stueck(() => schiff(k, ecken))));
    this.wasser = baueBadwasser();
    this.setze(this.stand, 0, []);
    this.stelle();
  }
  /** Das Wasser ist ein eigenes, durchscheinendes Netz. Es gehört zum Zimmer und verschwindet mit ihm. */
  get netz(): Mesh { return this.wasser.netz; }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const b of BOOTE) yield [this.boote[b.nr]!.bone, { x: b.x, z: b.z, weit: Math.max(b.b, b.t) / 2 + 1.3, oben: PEGEL.voll + 2.6 }];
    for (const [i, s] of SCHAUM.entries()) yield [this.schaum[i]!, { x: s.x, z: s.z, weit: s.rx + 0.4, oben: PEGEL.voll + s.h + 0.3 }];
    yield [this.flocken, { x: (BECKEN.x0 + BECKEN.x1) / 2, z: (BECKEN.z0 + BECKEN.z1) / 2, weit: 6.5, oben: PEGEL.voll + 0.3 }];
  }
  /** Je Bild. `leute`: Wer auf einem Boot steht, drückt es hinunter, wer schwimmt, macht Kringel. */
  setze(w: Wannenstand, zeit: number, leute: readonly (Punkt3 & Partial<Pick<MenschSicht, 'zustand' | 'tempo'>>)[]): void {
    this.stand = w;
    this.ziel = bootflaechen(pegelBei(w.ueber), zeit, leute);
    this.kringel = leute.filter((m) => m.zustand === 'schwimmt').slice(0, KRINGEL - 1).map((m) => ({ x: m.x, z: m.z, stark: 0.45 + Math.min(0.55, (m.tempo ?? 0) * 0.25) }));
  }
  neu(): void { this.strahl = this.stand.auf ? 1 : 0; this.boote.forEach((b, i) => { b.y = this.ziel[i]!.y; b.v = 0; }); this.stelle(); }
  aktualisieren(dt: number): void {
    this.uhr += dt;
    this.strahl = klemme(this.strahl + (this.stand.auf ? dt : -dt) * STRAHLT);
    // Eine weiche Feder: Springt einer darauf, taucht es kurz tiefer ein und kommt wieder.
    const s = Math.min(dt, 0.05);
    this.boote.forEach((b, i) => { b.v += ((this.ziel[i]!.y - b.y) * FEDERT.steif - b.v * FEDERT.zaeh) * s; b.y += b.v * s; });
    this.stelle();
  }
  private stelle(): void {
    const { uhr } = this, pegel = pegelBei(this.stand.ueber);
    this.boote.forEach(({ bone, y, v }, i) => {
      const { x, z } = this.ziel[i]!, a = uhr * 1.3 + i * 1.9;
      bone.matrix.copy(lage(x, y, z, 0.05 * Math.sin(a * 0.4), 0.025 * Math.sin(a) + klemme(v, -0.3, 0.3) * 0.12, 0.03 * Math.sin(a * 0.83 + 1)));
    });
    this.schaum.forEach((bone, i) => bone.matrix.copy(lage(SCHAUM[i]!.x, pegel + 0.02 * Math.sin(uhr * 0.9 + i * 2), SCHAUM[i]!.z, 0.02 * Math.sin(uhr * 0.5 + i))));
    this.flocken.matrix.copy(lage(0.08 * Math.sin(uhr * 0.3), pegel + 0.02, 0.05 * Math.sin(uhr * 0.4)));
    this.wasser.stelle({ ueber: this.stand.ueber, strahl: this.strahl, kringel: [...this.kringel, { ...HAHN.strahl, stark: this.strahl }] }, uhr);
  }
  entsorgen(): void { this.wasser.entsorgen(); }
}

// ---------------------------------------------------------------- Boote. Oben ist y = 0, die Wasserlinie liegt darunter bei −OBEN.

const TIEF = -BOOTHOCH.dicke;
const BAUT: Readonly<Record<BootArt, (k: Bastler, b: number, t: number, ecken: number) => void>> = {
  /** Ein Rindenboot mit einem Blatt als Segel, wie man es am Bach baut. */
  segelboot(k, b, t) {
    const rumpf: P2[] = [[-b / 2, -t * 0.42], [b * 0.3, -t / 2], [b / 2 + 0.16, 0], [b * 0.3, t / 2], [-b / 2, t * 0.42]];
    k.polster(rumpf, [[0.7, TIEF], [0.94, -0.2], [1, -0.05], [0.98, 0], [0, 0]], { ...HOLZ, farbe: '#a9713f', muster: 'tischholz' });
    k.bei(amBoden(0, 0.004, 0), () => { k.zug(rumpf.map(([x, y]): P2 => [x * 0.86, y * 0.8]), '#7a4c28', 2, 0, true); for (const y of [-0.16, 0.14]) k.zug([[-b * 0.36, y], [b * 0.28, y * 0.9]], '#8c5a31', 1.4, 0); });
    // Der Mast steht ganz hinten, das Segel hängt nach außen.
    k.schlauch([[-b / 2 + 0.06, -0.1, 0], [-b / 2 - 0.02, 1.0, 0], [-b / 2, 2.05, 0.02]], 0.05, 6, papp('#e2c48f', 1));
    k.bei(lage(-b / 2 - 0.05, 0.4, 0, 0.35), () => { const s: P2[] = [[0, 0], [0.42, 0.22], [0.62, 0.7], [0.42, 1.2], [0, 1.55], [-0.36, 1.15], [-0.5, 0.65], [-0.34, 0.2]]; k.platte(s, 0.03, papp('#f0884a', 1.4), papp('#f0884a', 1.4), papp('#d9713a', 1.4)); k.zug([[0, 0.06], [0.02, 1.46]], '#fbe3b4', 2.4, 0.036); for (const y of [0.4, 0.75, 1.08]) for (const q of [-1, 1]) k.zug([[0.01, y], [q * 0.34, y + 0.18]], '#fbe3b4', 1.5, 0.036); });
    k.bei(lage(-b / 2, 2.05, 0), () => k.blatt([[0, 0], [0.42, 0.12], [0, 0.26]], papp('#4f9ea3', 1)));
  },
  /** Eine Seifenschale, in der noch die Seife liegt. Auf der steht man. */
  seifenschale(k, b, t) {
    k.polster(rundeck(b, t, 0.24, 4), [[0.62, TIEF], [0.9, -0.3], [1.06, -0.1], [1.08, -0.06], [0.98, -0.12], [0.9, -0.2]], papp('#7fc6d6', 1.4));
    k.polster(rundeck(b * 0.86, t * 0.8, 0.26, 4), [[0.96, -0.24], [1, -0.12], [0.96, -0.01], [0.9, 0], [0, 0]], { farbe: '#f3a9bf', muster: 'papier', linie: 1.2 });
    k.bei(amBoden(0, 0.006, 0), () => { k.zug(rundeck(b * 0.6, t * 0.5, 0.18, 4), '#d97f9c', 2.4, 0, true); k.zug([[-0.24, 0.04], [-0.12, -0.08], [0, 0.06], [0.12, -0.08], [0.24, 0.04]], '#d97f9c', 3, 0); });
    for (const [x, z, r] of [[-b * 0.4, t * 0.34, 0.12], [-b * 0.3, t * 0.42, 0.08], [b * 0.42, -t * 0.3, 0.1]] as const) k.bei(lage(x, 0, z), () => k.kugel(r, 6, WEISS));
  },
  /** Fünf Korken, mit Garn zu einem Floß gebunden. */
  floss(k, b, t) {
    const n = 5, d = t / n;
    for (let i = 0; i < n; i++) k.bei(lage(-b / 2 + (i % 2 ? 0.03 : 0), -d * 0.8 + 0.005 * i, -t / 2 + d * (i + 0.5), 0, 0, -R), () => k.drehkoerper([[0, 0], [d * 0.8, 0], [d * 0.8, b - 0.03], [0, b - 0.03]], 8, { ...KORK, farbe: i % 2 ? '#c79a68' : '#d6ad7c' }));
    // Oben sind die Korken abgeflacht: Darauf steht man.
    k.bei(amBoden(0, 0.004, 0), () => { k.blatt(kasten(b - 0.08, t - 0.06), { ...KORK, farbe: '#dcb585' }); for (let i = 1; i < n; i++) k.zug([[-b / 2 + 0.05, -t / 2 + d * i], [b / 2 - 0.05, -t / 2 + d * i]], '#8f6a43', 2.2, 0.004); for (const x of [-b * 0.32, b * 0.32]) { k.zug([[x, -t / 2], [x, t / 2]], '#d9583f', 5, 0.008); k.zug([[x + 0.06, -t / 2], [x + 0.07, t / 2]], '#d9583f', 5, 0.008); } });
    k.bei(lage(b * 0.32, 0.04, 0), () => { for (const s of [-1, 1]) k.schlauch([[0, 0, 0], [0.1, 0.09, s * 0.1], [0.06, 0.02, s * 0.2]], 0.025, 5, papp('#d9583f', 0.8)); });
    // Ein Zahnstocher mit Fähnchen in der Ecke.
    k.schlauch([[-b / 2 + 0.08, 0, -t / 2 + 0.08], [-b / 2 + 0.04, 0.95, -t / 2 + 0.04]], 0.03, 5, papp('#e8d3a4', 0.8));
    k.bei(lage(-b / 2 + 0.04, 0.62, -t / 2 + 0.04), () => k.blatt([[0, 0], [0.44, 0.04], [0.34, 0.16], [0.44, 0.29], [0, 0.32]], papp('#e9bb3c', 1)));
  },
  schwamm(k, b, t) {
    k.polster(rundeck(b, t, 0.2, 3), [[0.9, TIEF], [1, -0.4], [0.97, -0.24], [1.01, -0.1], [0.97, 0], [0, 0]], { farbe: '#f4cf57', muster: 'flausch', linie: 1.3 }, 0.4);
    k.bei(amBoden(0, 0.006, 0), () => { for (const [x, y, r] of [[-0.55, 0.28, 0.1], [-0.2, -0.3, 0.13], [0.15, 0.24, 0.08], [0.5, -0.12, 0.12], [0.62, 0.36, 0.07], [-0.66, -0.22, 0.07], [0.02, 0.02, 0.06], [0.3, -0.4, 0.06]] as const) k.blatt(kreis(r, 8).map(([p, q]): P2 => [p + x, q * 0.8 + y]), { farbe: '#c99a2c', linie: 0.9 }); });
    for (const [s, dreh] of [[1, 0], [-1, Math.PI]] as const) k.bei(lage(0, -0.12, s * (t / 2 + 0.008), dreh), () => { for (const [x, y, r] of [[-0.5, 0, 0.06], [-0.1, 0.04, 0.05], [0.34, -0.03, 0.07]] as const) k.blatt(kreis(r, 7).map(([p, q]): P2 => [p + x, q + y]), { farbe: '#c99a2c', linie: 0.8 }); });
  },
  /** Die Ente schaut nach rechts. Auf ihrem Rücken ist eine flache Stelle. */
  ente(k, b, _t, ecken) {
    const r = b / 2, gelb: Anstrich = { farbe: '#ffd23f', muster: 'papier', linie: 1.5 }, n = Math.max(12, ecken);
    k.drehkoerper([[0, TIEF], [r * 0.7, TIEF + 0.03], [r * 0.98, -0.22], [r, -0.1], [r * 0.9, 0], [0, 0]], n, gelb);
    k.bei(lage(r + 0.02, 0.3, 0), () => {
      k.kugel(0.38, n, gelb, 0.36);
      k.bei(lage(0.33, -0.04, 0, R), () => { k.platte([[-0.2, -0.05], [0.2, -0.05], [0.13, 0.08], [-0.13, 0.08]], 0.2, papp('#f0803c', 1.2), papp('#f0803c'), papp('#e06a2a')); k.bei(lage(0, 0, 0.03), () => k.kugel(0.12, 7, papp('#f0803c', 0.8), 0.06)); });
      for (const s of [-1, 1]) k.bei(lage(0.23, 0.1, s * 0.25, R - s * 0.85), () => k.bei(lage(0, 0, 0.055), () => { k.blatt(kreis(0.085, 10), { farbe: '#ffffff', linie: 1 }); k.blatt(kreis(0.045, 8), { farbe: FARBE.tinte }, [], 0.006); }));
      k.bei(lage(-0.12, 0.34, 0, 0, 0, 0.5), () => k.kugel(0.1, 6, gelb, 0.16));
    });
    // Schwanz und Flügel.
    k.bei(lage(-r - 0.02, -0.02, 0, 0, 0, 0.7), () => k.kugel(0.2, 7, gelb, 0.32));
    for (const s of [-1, 1]) k.bei(lage(-0.1, -0.1, s * (r * 0.96), 0, s * 0.25), () => k.kugel(0.32, 8, { ...gelb, farbe: '#f7bf2d' }, 0.14));
  },
};

/** Das Schiff mit dem Kästchen: ein alter Spielzeugdampfer aus Holz. Es sitzt auf dem Grund und hängt an der Kette. */
function schiff(k: Bastler, ecken: number): void {
  const { b, t, deck } = SCHIFF, bord: P2[] = [[-b / 2 + 0.12, -t / 2], [b * 0.36, -t / 2], [b / 2 + 0.24, 0], [b * 0.36, t / 2], [-b / 2 + 0.12, t / 2], [-b / 2, t * 0.3], [-b / 2, -t * 0.3]];
  k.polster(bord, [[0.5, BECKEN.grund + 0.35], [0.82, 2.75], [0.95, 3.4], [0.97, 3.72]], papp('#c9503c', 1.4));
  k.polster(bord, [[0.972, 3.72], [0.985, 3.9]], papp('#f6ecd6', 1.2));
  k.polster(bord, [[0.985, 3.9], [1, deck], [0.93, deck], [0.93, deck - 0.02]], papp('#2f6b86', 1.4));
  k.bei(amBoden(0, deck - 0.006, 0), () => {
    k.blatt(bord.map(([x, y]): P2 => [x * 0.94, y * 0.94]), { ...HOLZ, muster: 'tischholz' });
    for (let i = -2; i <= 2; i++) k.zug([[-b / 2 + 0.2, i * 0.36], [b * 0.34, i * 0.36]], '#9a683a', 1.6, 0.004);
  });
  // Bullaugen und ein Name aus drei Wellen.
  for (const s of [-1, 1]) for (const x of [-0.95, -0.3, 0.35]) k.bei(lage(x, 4.12, s * (t / 2 - 0.004), s > 0 ? 0 : Math.PI), () => { k.blatt(kreis(0.12, 12), papp('#e9bb3c', 1.1), [], 0.01); k.blatt(kreis(0.075, 10), { farbe: '#cfeef2', linie: 0.8, licht: [0.2, 0.7] }, [], 0.018); });
  // Schornstein und Fähnchen stehen hinten auf der Kante, der Anker hängt am Bug.
  k.bei(lage(-b / 2 + 0.12, deck, -t / 2 + 0.2), () => { k.drehkoerper([[0.2, -0.1], [0.17, 0.85], [0.21, 0.88], [0.21, 1.02], [0.13, 1.02]], ecken, papp('#c9503c', 1.3)); k.bei(lage(0, 0.45, 0), () => k.drehkoerper([[0.198, 0], [0.19, 0.2]], ecken, papp('#f6ecd6', 1))); });
  k.schlauch([[-b / 2 + 0.06, deck - 0.1, t / 2 - 0.16], [-b / 2 - 0.06, deck + 1.15, t / 2 - 0.14]], 0.035, 5, papp('#e2c48f', 0.9));
  k.bei(lage(-b / 2 - 0.05, deck + 0.78, t / 2 - 0.14, Math.PI), () => { k.blatt([[0, 0], [0.56, 0.06], [0.56, 0.36], [0, 0.34]], papp('#4f9ea3', 1.1)); k.blatt(kreis(0.09, 8).map(([x, y]): P2 => [x + 0.27, y + 0.19]), { farbe: '#f6ecd6' }, [], 0.006); });
  k.bei(lage(b * 0.44, 3.9, t * 0.24, 0.95), () => { k.zug([[0, 0.2], [0, -0.28]], '#3b4250', 7, 0.03); k.bogen(0, -0.1, 0.18, '#3b4250', 7, Math.PI, 2 * Math.PI); });
  // Die Kette zum Stöpsel.
  k.schlauch([[-0.52, 3.2, 0], [-0.5, 2.8, 0.05], [-0.56, 2.4, 0]], 0.04, 5, papp('#8d999c', 0.8));
}

// ---------------------------------------------------------------- Schaum

/** Ein Berg aus lauter Blasen: innen dick, zum Rand hin kleiner. `h`: so hoch über dem Wasser. */
function berg(k: Bastler, s: (typeof SCHAUM)[number], z: Zufall, ecken: number): void {
  const n = ecken > 10 ? 15 : 9, e = ecken > 10 ? 8 : 6, weiss = (i: number): Anstrich => ({ farbe: ['#ffffff', '#f3fbfb', '#eaf6fa'][i % 3]!, muster: 'papier', linie: i % 2 ? 0.8 : 1.1 });
  const blase = (x: number, y: number, r: number, i: number, q = zStreckung(x / s.rx, y / s.rz)): void => k.bei(lage(x, s.h * 0.86 * q - r * 0.35, -y), () => k.kugel(r, e, weiss(i), r * 0.86));
  blase(0, 0, Math.min(s.rx, s.rz) * 0.62, 0);
  for (let i = 0; i < n; i++) {
    const w = (i / n) * 2 * Math.PI * 2.4 + z() * 0.5, d = 0.42 + 0.42 * (i / n), r = Math.min(s.rx, s.rz) * (0.56 - 0.26 * (i / n) + z() * 0.1);
    blase(Math.cos(w) * d * s.rx, Math.sin(w) * d * s.rz, r, i + 1);
  }
  // Obenauf schillern zwei einzelne Seifenblasen.
  for (const [x, q, r] of [[-0.3, 1.02, 0.12], [0.34, 0.92, 0.085]] as const) k.bei(lage(x * s.rx, s.h * q + r, 0.1), () => k.kugel(r, 7, { farbe: '#d6ecf7', muster: 'papier', linie: 1.1 }));
}
const zStreckung = (x: number, y: number): number => Math.sqrt(Math.max(0.04, 1 - x * x - y * y));
/** Lose Flocken auf dem Wasser und am Rand entlang. Flach: Sie verstecken niemanden, und sie halten auch keinen. */
function flocken(k: Bastler, z: Zufall): void {
  for (const [x, y, g] of [[10.2, 59.2, 0.34], [13.6, 62.6, 0.3], [16.9, 59.2, 0.36], [20.3, 60.6, 0.28], [17.2, 61.4, 0.22], [13.2, 60.1, 0.18], [20.1, 62.6, 0.3], [9.6, 60.1, 0.2]] as const) k.bei(amBoden(x, 0, y, z() * 6), () => {
    for (const [p, q, r] of [[0, 0, 1], [0.8, 0.3, 0.62], [-0.7, 0.42, 0.55], [0.2, -0.75, 0.5]] as const) k.blatt(kreis(r * g, 9).map(([a, b]): P2 => [a + p * g, b + q * g]), { farbe: '#fbffff', muster: 'papier', linie: 0 }, [], 0.002 * (1 + r));
  });
}
