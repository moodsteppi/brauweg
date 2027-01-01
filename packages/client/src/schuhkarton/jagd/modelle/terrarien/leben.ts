/**
 * Was sich im Terrarienraum bewegt: drei Arten von Fischen, die Pflanzen im Wasser, die Quallen in ihrer Kugel, der Wurm in den Dünen, der schwebende Kristall und die Leuchtschnecken an der
 * Wand. Jedes hängt an Gelenken im Netz des Zimmers und kostet deshalb keinen eigenen Zeichenaufruf. Wasser, Blasen, Nebel und Glas stehen in luft.ts.
 *
 * Gerechnet wird nur, wenn der Raum zuletzt im Bild war. Mit „weniger Bewegung“ geht alles sehr langsam, und die Lampen zucken nicht.
 */
import { Matrix4, type Bone, type Mesh } from 'three';

import { AQUARIUM, TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { klemme, lage, wuerfel, type Bastler, type P2, type Saeule } from '../../../modelle/stil-haus';
import { kreis, type Haus } from '../formen';
import { kieshoehe, tang, TANG } from './aquarium';
import { GLIMMT, LEUCHTET, papp, R, spare, type P3 } from './bauteile';
import { sandhoehe, SCHWEBT, WURMLOCH } from './becken';
import { baueTerrarienluft, type Terrarienluft } from './luft';
import { KUGEL } from './mass';

type Art = 'drilling' | 'streif' | 'laterne';
/** Ein Fisch schwimmt eine liegende Acht oder ein Oval: Mitte, halbe Wege, Runden je Sekunde, Beginn. `hinab`: wie weit er dabei steigt und sinkt. */
interface Bahn { art: Art; x: number; y: number; z: number; ax: number; az: number; hinab: number; tempo: number; ab: number; gross: number; farbe: number }
const MITTE = (AQUARIUM.z0 + AQUARIUM.z1) / 2;
const SCHWARM: readonly Bahn[] = Array.from({ length: 6 }, (_, i): Bahn => ({ art: 'streif', x: 56.5, y: 3.55 + 0.17 * Math.sin(i * 2.4), z: 61.75 + 0.14 * Math.cos(i * 1.9), ax: 3.9, az: 0.5, hinab: 0.3, tempo: 0.042, ab: -i * 0.021 - 0.006 * (i % 2), gross: 0.9 + 0.12 * (i % 3), farbe: i % 2 }));
export const FISCHE: readonly Bahn[] = [
  { art: 'drilling', x: 54.2, y: 2.55, z: 61.72, ax: 1.9, az: 0.42, hinab: 0.3, tempo: 0.03, ab: 0.1, gross: 1, farbe: 0 }, { art: 'drilling', x: 58.9, y: 2.95, z: 61.85, ax: 1.75, az: 0.4, hinab: 0.28, tempo: -0.026, ab: 0.55, gross: 0.8, farbe: 1 },
  { art: 'laterne', x: 56.6, y: 2.5, z: 62.3, ax: 3.4, az: 0.2, hinab: 0.2, tempo: 0.019, ab: 0.35, gross: 1, farbe: 0 }, ...SCHWARM,
];
const QUALLEN = [{ r: 0.42, x: -0.3, z: 0.2, y: 0.25, farbe: '#f59ad8', hell: '#ffd6f2', takt: 0.42, ab: 0 }, { r: 0.3, x: 0.48, z: 0.1, y: -0.25, farbe: '#8fe8ff', hell: '#dcfaff', takt: 0.55, ab: 0.4 }, { r: 0.24, x: -0.1, z: -0.5, y: -0.35, farbe: '#c8a6ff', hell: '#ece0ff', takt: 0.62, ab: 0.75 }, { r: 0.19, x: 0.3, z: -0.42, y: 0.5, farbe: '#ffe08f', hell: '#fff6d8', takt: 0.7, ab: 0.2 }] as const;
/** Wo jede Schnecke hin- und herkriecht: an welcher Wand, und wie weit. Alle über Kopfhöhe. */
const SCHNECKEN = [{ wand: 'sued', von: [51.6, 6.0], bis: [52.4, 8.4], farbe: '#8dffb0', ab: 0.1 }, { wand: 'ost', von: [49.9, 5.0], bis: [51.5, 6.3], farbe: '#ffd27a', ab: 0.5 }, { wand: 'west', von: [56.4, 7.2], bis: [58.5, 6.6], farbe: '#8fd8ff', ab: 0.8 }] as const;

// ---------------------------------------------------------------- Bau

const auge = (k: Bastler, x: number, y: number, z: number, r: number, gier: number): void => k.bei(lage(x, y, z, gier), () => { k.blatt(kreis(r, 8), { farbe: '#fffdf4', linie: 0.9 }); k.blatt(kreis(r * 0.5, 6).map(([a, b]): P2 => [a + r * 0.18, b]), { farbe: '#241d33' }, [], 0.006); });
/** Alle schauen nach +x. Der Schwanz hängt an einem eigenen Gelenk und ist um seine Wurzel gebaut. */
const FISCHBAU: Record<Art, { wurzel: number; rumpf: (k: Bastler, farbe: number, fein: boolean) => void; schwanz: (k: Bastler, farbe: number, fein: boolean) => void }> = {
  // Kugelrund, drei Augen, und obendrauf ein Kamm.
  drilling: {
    wurzel: -0.36,
    rumpf(k, farbe, fein) {
      const a = papp(['#f2894f', '#b06fd6'][farbe]!, 1.4, GLIMMT), n = fein ? 10 : 8;
      k.bei(lage(0, 0, 0, 0, 0, -R), () => k.drehkoerper([[0, -0.42], [0.12, -0.37], [0.29, -0.16], [0.34, 0.06], [0.26, 0.26], [0.1, 0.38], [0, 0.4]], n, a, -1));
      for (const s of [-1, 1]) { auge(k, 0.2, 0.12, s * 0.262, 0.095, s > 0 ? 0.55 : Math.PI - 0.55); k.bei(lage(0.0, -0.1, s * 0.335, s > 0 ? -0.5 : Math.PI + 0.5), () => k.blatt([[0.05, 0.06], [-0.05, -0.05], [-0.24 * s, -0.13], [-0.27 * s, 0.03]].map(([x, y]): P2 => [x!, y!]), { farbe: ['#ffd27a', '#8ff2ea'][farbe]!, linie: 0.9, licht: GLIMMT })); }
      auge(k, 0.262, 0.245, 0, 0.085, R * 0.9);
      k.blatt([[0.16, 0.28], [0.1, 0.5], [-0.02, 0.38], [-0.1, 0.52], [-0.2, 0.34], [-0.3, 0.38], [-0.26, 0.16]], { farbe: ['#ffd27a', '#8ff2ea'][farbe]!, linie: 1.2, licht: GLIMMT });
      k.bei(lage(0.385, -0.04, 0, R), () => k.bogen(0, 0, 0.055, '#5a2a3a', 2.4, Math.PI * 1.1, Math.PI * 1.9, 4));
    },
    schwanz(k, farbe) { k.blatt([[0.06, 0], [-0.1, 0.1], [-0.34, 0.27], [-0.27, 0.02], [-0.36, -0.22], [-0.1, -0.09]], { farbe: ['#ffd27a', '#8ff2ea'][farbe]!, linie: 1.3, licht: GLIMMT }); },
  },
  // Schmal, mit einem leuchtenden Streifen; sie ziehen zusammen.
  streif: {
    wurzel: -0.2,
    rumpf(k, farbe, fein) {
      k.bei(new Matrix4().makeScale(1, 1, 0.55).multiply(lage(0, 0, 0, 0, 0, -R)), () => k.drehkoerper([[0, -0.23], [0.045, -0.18], [0.095, 0], [0.07, 0.15], [0, 0.23]], fein ? 7 : 5, papp(['#2f5fb0', '#7a3f9a'][farbe]!, 1.1), -1));
      for (const s of [-1, 1]) { k.bei(lage(0, 0, s * 0.056, s > 0 ? 0 : Math.PI), () => k.blatt([[-0.15, -0.012], [0.1, -0.02], [0.1, 0.018], [-0.15, 0.02]].map(([x, y]): P2 => [x! * (s > 0 ? 1 : -1), y!]), { farbe: '#8dfff0', licht: [0.8, 1] }, [], 0.004, false)); auge(k, 0.145, 0.025, s * 0.045, 0.03, s > 0 ? 0.3 : Math.PI - 0.3); }
      k.blatt([[0.04, 0.085], [-0.05, 0.17], [-0.11, 0.06]], { farbe: '#ff9fd0', linie: 0.9 });
    },
    schwanz(k) { k.blatt([[0.02, 0], [-0.13, 0.1], [-0.09, 0], [-0.13, -0.1]], { farbe: '#ff9fd0', linie: 0.9 }); },
  },
  // Lang wie ein Aal; vorn an einem Stiel hängt eine Lampe, mit der er sich den Kies anschaut.
  laterne: {
    wurzel: -0.3,
    rumpf(k, _farbe, fein) {
      const a = papp('#3f7f8f', 1.4), n = fein ? 9 : 6;
      k.bei(lage(0, 0, 0, 0, 0, -R), () => k.drehkoerper([[0, -0.34], [0.12, -0.3], [0.19, 0.05], [0.21, 0.28], [0.13, 0.43], [0, 0.46]], n, a, -1));
      for (const s of [-1, 1]) auge(k, 0.31, 0.11, s * 0.165, 0.065, s > 0 ? 0.4 : Math.PI - 0.4);
      k.schlauch([[0.22, 0.17, 0], [0.36, 0.42, 0], [0.56, 0.44, 0], [0.64, 0.3, 0]], 0.018, 5, papp('#2f5f6f', 1)); k.bei(lage(0.645, 0.25, 0), () => k.kugel(0.07, 7, papp('#fff0a0', 1, [0.9, 1])));
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.bei(lage(-0.18 + i * 0.16, -0.03, s * (0.15 + i * 0.022), s > 0 ? 0 : Math.PI), () => k.blatt(kreis(0.032, 6), { farbe: '#8dfff0', linie: 0, licht: LEUCHTET }, [], 0.022));
      k.blatt([[0.1, 0.16], [-0.1, 0.33], [-0.3, 0.13]], { farbe: '#8fd0c0', linie: 0.9 });
    },
    schwanz(k, _farbe, fein) { k.schlauch([[0.06, 0, 0], [-0.2, 0, 0], [-0.46, 0.01, 0], [-0.7, 0.03, 0]], (t) => 0.125 * (1 - t) + 0.02, fein ? 8 : 5, papp('#3f7f8f', 1.3)); k.blatt([[-0.2, 0.08], [-0.5, 0.2], [-0.86, 0.14], [-0.74, 0.02], [-0.84, -0.1], [-0.5, -0.12], [-0.2, -0.08]], { farbe: '#8fd0c0', linie: 0.9 }); },
  },
};
function schirm(k: Bastler, { r, farbe, hell }: (typeof QUALLEN)[number], fein: boolean): void {
  const n = fein ? 10 : 8;
  k.drehkoerper([[r * 0.93, -r * 0.06], [r, r * 0.08], [r * 0.86, r * 0.46], [r * 0.5, r * 0.76], [0, r * 0.86]], n, papp(farbe, 1.3, LEUCHTET), 0.2);
  k.drehkoerper([[0, r * 0.2], [r * 0.5, r * 0.12], [r * 0.94, -r * 0.07]], n, papp(hell, 0, LEUCHTET), -1);
  for (const [a, b] of [[0.6, 0.62], [2.4, 0.55], [4.4, 0.66]] as const) k.bei(lage(Math.cos(a) * r * b, r * (0.83 - b * 0.42), Math.sin(a) * r * b), () => k.kugel(r * 0.09, 5, papp(hell, 0, [0.9, 1])));
}
function faeden(k: Bastler, { r, hell, farbe }: (typeof QUALLEN)[number], fein: boolean): void {
  for (let i = 0, n = fein ? 6 : 4; i < n; i++) { const a = (i / n) * 2 * Math.PI, g = r * 0.72, l = r * (1.5 + 0.5 * Math.sin(i * 2.7)), p = (t: number): P3 => [Math.cos(a) * g * (1 - 0.3 * t) + 0.05 * Math.sin(t * 6 + i), -t * l, Math.sin(a) * g * (1 - 0.3 * t) + 0.05 * Math.cos(t * 5 + i)]; for (let j = 0; j < 4; j++) k.linie(p(j / 4), p((j + 1) / 4), 2.2 - j * 0.3, i % 2 ? hell : farbe); }
  for (let i = 0; i < (fein ? 3 : 2); i++) { const a = i * 2.1; k.schlauch([[Math.cos(a) * r * 0.14, r * 0.15, Math.sin(a) * r * 0.14], [Math.cos(a) * r * 0.24, -r * 0.4, Math.sin(a) * r * 0.2], [Math.cos(a + 0.7) * r * 0.16, -r * 0.95, Math.sin(a + 0.7) * r * 0.16]], (t) => r * 0.1 * (1 - 0.7 * t), 5, papp(hell, 0, LEUCHTET)); }
}
/** Der Kopf vom Wurm, um die Stelle im Sand gebaut, aus der er kommt. */
function wurm(k: Bastler, fein: boolean): void {
  const n = fein ? 9 : 6, haut = papp('#c25f7c', 1.4);
  k.schlauch([[0.05, -0.25, -0.1], [0.02, 0.02, -0.06], [0, 0.22, 0], [-0.07, 0.38, 0.07]], (t) => 0.135 - 0.02 * t, n, haut);
  k.bei(lage(-0.08, 0.4, 0.08, 0.7, -0.5, 0.7), () => {
    k.drehkoerper([[0.12, -0.04], [0.165, 0.03], [0.15, 0.085], [0.1, 0.09]], n, papp('#e08aa0', 1.3)); k.drehkoerper([[0.11, 0.085], [0, 0.0]], n, papp('#5b2036', 0));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI; k.bei(lage(Math.cos(a) * 0.105, 0.085, Math.sin(a) * 0.105, -a), () => k.drehkoerper([[0.02, 0], [0, 0.05]], 4, papp('#fff3d6', 0))); }
  });
  for (const s of [-1, 1]) k.bei(lage(-0.105, 0.3, 0.02 + s * 0.13, -R + s * 1.2), () => { k.blatt(kreis(0.034, 7), { farbe: '#fffdf4', linie: 0.9 }); k.blatt(kreis(0.016, 5), { farbe: '#241d33' }, [], 0.005); });
}
/** Sie klebt mit dem Fuß an der Wand: gebaut in der Zeichenebene, nach +x kriechend, zum Betrachter hin. */
function schnecke(k: Bastler, farbe: string, fein: boolean): void {
  k.schlauch([[-0.3, 0, 0.035], [0, 0, 0.06], [0.26, 0, 0.055], [0.36, 0, 0.09]], (t) => 0.05 + 0.03 * Math.sin(t * Math.PI), 6, papp('#e9dcc4', 1.2, GLIMMT));
  k.bei(lage(-0.05, 0.02, 0.17, 0, 0, 0), () => { k.kugel(0.17, fein ? 9 : 6, papp(farbe, 1.3, LEUCHTET), 0.17); for (const r of [0.05, 0.1]) k.bei(lage(0, 0, 0.172 - r * 0.35), () => k.bogen(0, 0, r, '#ffffff', 2, 0.4, 5.4, fein ? 7 : 5)); });
  for (const s of [-1, 1]) k.schlauch([[0.33, s * 0.03, 0.1], [0.45, s * 0.07, 0.17]], 0.013, 4, papp('#e9dcc4', 0.9));
}

// ---------------------------------------------------------------- Bewegung

/** Wo ein Fisch gerade ist und wohin er schaut. */
export function fischlage(b: Bahn, zeit: number, m = new Matrix4()): Matrix4 {
  const w = (zeit * b.tempo + b.ab) * 2 * Math.PI, hin = Math.sign(b.tempo), x = b.x + Math.cos(w) * b.ax, z = b.z + Math.sin(w) * b.az, y = b.y + Math.sin(w * 2 + b.ab * 9) * b.hinab;
  // In der Kehre dreht er sich quer durch die Tiefe; `gier` folgt dem Weg, nur an den Enden etwas langsamer als genau.
  const dx = -Math.sin(w) * b.ax * hin, dz = Math.cos(w) * Math.max(b.az, b.ax * 0.24) * hin, steigt = Math.cos(w * 2 + b.ab * 9) * b.hinab * 2 * hin;
  return m.copy(lage(x, y, z, Math.atan2(-dz, dx), 0, klemme(steigt / Math.hypot(dx, dz), -0.35, 0.35))).multiply(SKALA.makeScale(b.gross, b.gross, b.gross));
}
const SKALA = new Matrix4(), HILF = new Matrix4();
interface Teile { rumpf: Bone; schwanz: Bone }

export class Terrarienleben {
  private readonly luft: Terrarienluft;
  private readonly fische: readonly Teile[];
  private readonly pflanzen: readonly Bone[];
  private readonly quallen: readonly { schirm: Bone; faeden: Bone }[];
  private readonly wurm: Bone;
  private readonly kristall: Bone;
  private readonly schnecken: readonly Bone[];
  private uhr = 0;
  private oben = 1;
  private zeigt = true;
  /** Ob der Raum seit dem letzten Mal gezeichnet wurde. Am Anfang ja: Sonst stünde beim ersten Blick alles im Ursprung. */
  private gesehen = true;

  constructor(h: Haus, fein: boolean, private readonly sanft = false) {
    spare(!fein);
    const { k } = h.terrarien, w = wuerfel(419), neu = (name: string): Bone => k.gelenk(`terrarien-${name}`);
    this.fische = FISCHE.map((b, i) => { const t = { rumpf: neu(`fisch-${i}`), schwanz: neu(`flosse-${i}`) }, bau = FISCHBAU[b.art]; k.an(t.rumpf, () => k.stueck(() => bau.rumpf(k, b.farbe, fein))); k.an(t.schwanz, () => k.stueck(() => bau.schwanz(k, b.farbe, fein))); return t; });
    this.pflanzen = TANG.map((t, i) => { const g = neu(`tang-${i}`); k.an(g, () => k.stueck(() => tang(k, t, w, fein))); return g; });
    this.quallen = QUALLEN.map((q, i) => { const t = { schirm: neu(`qualle-${i}`), faeden: neu(`faeden-${i}`) }; k.an(t.schirm, () => k.stueck(() => schirm(k, q, fein))); k.an(t.faeden, () => k.stueck(() => faeden(k, q, fein))); return t; });
    this.wurm = neu('wurm'); k.an(this.wurm, () => k.stueck(() => wurm(k, fein)));
    this.kristall = neu('kristall'); k.an(this.kristall, () => k.stueck(() => { k.drehkoerper([[0, -0.3], [0.13, -0.05], [0.13, 0.06], [0, 0.34]], 6, papp('#bff8ff', 1.4, [0.8, 1]), 0.97); k.bei(lage(0, 0, 0, 0, 0.5), () => k.drehkoerper([[0.215, -0.015], [0.235, 0], [0.215, 0.015], [0.2, 0], [0.215, -0.015]], fein ? 14 : 9, papp('#f5a6e6', 1, LEUCHTET), -1)); }));
    this.schnecken = SCHNECKEN.map((s, i) => { const g = neu(`schnecke-${i}`); k.an(g, () => k.stueck(() => schnecke(k, s.farbe, fein))); return g; });
    this.luft = baueTerrarienluft(fein, sanft);
    this.luft.netz.onBeforeRender = () => { this.gesehen = true; };
    this.stelle();
  }
  /** Glas, Wasser und Licht: ein eigenes Netz neben dem des Zimmers. */
  get netze(): readonly Mesh[] { return [this.luft.netz]; }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    const A = AQUARIUM, wasser: Saeule = { x: (A.x0 + A.x1) / 2, z: MITTE, weit: 5.4, oben: A.hoehe }, kugel: Saeule = { x: KUGEL.x, z: KUGEL.z, weit: KUGEL.r, oben: KUGEL.y + KUGEL.r };
    for (const f of this.fische) { yield [f.rumpf, wasser]; yield [f.schwanz, wasser]; }
    for (const [i, g] of this.pflanzen.entries()) yield [g, { x: TANG[i]!.x, z: TANG[i]!.z, weit: 1.4, oben: A.hoehe }];
    for (const q of this.quallen) { yield [q.schirm, kugel]; yield [q.faeden, kugel]; }
    yield [this.wurm, { x: WURMLOCH.x, z: WURMLOCH.z, weit: 0.6, oben: 1.5 }]; yield [this.kristall, { x: SCHWEBT.x, z: SCHWEBT.z, weit: 0.5, oben: 2.4 }];
    for (const [i, g] of this.schnecken.entries()) { const { wand, von, bis } = SCHNECKEN[i]!, l = (von[0] + bis[0]) / 2, T = TERRARIENRAUM; yield [g, { x: wand === 'sued' ? l : wand === 'ost' ? T.x1 : T.x0, z: wand === 'sued' ? T.z1 : l, weit: 1.8, oben: 9 }]; }
  }
  /** Die Wände sind für das Alien unten, und mit ihnen, was daran klebt. */
  *verborgen(tief: number): Generator<Bone> { if (tief > 0.3) yield* this.schnecken; }
  neu(): void { this.uhr = 0; this.gesehen = true; }
  /** Liefert, ob die Liste des Verborgenen neu gerechnet werden muss. */
  aktualisieren(dt: number, tief: number): boolean {
    this.uhr += dt * (this.sanft ? 0.25 : 1);
    this.oben = klemme((0.9 - tief) / 0.6);
    if (this.gesehen) { this.gesehen = false; this.stelle(); }
    const jetzt = tief <= 0.3, anders = jetzt !== this.zeigt;
    this.zeigt = jetzt;
    return anders;
  }
  private stelle(): void {
    const t = this.uhr;
    this.luft.stelle(t, this.oben);
    for (const [i, { rumpf, schwanz }] of this.fische.entries()) {
      const b = FISCHE[i]!, schlaegt = { drilling: 5.5, streif: 11, laterne: 3.4 }[b.art];
      fischlage(b, t, rumpf.matrix);
      schwanz.matrix.copy(rumpf.matrix).multiply(HILF.copy(lage(FISCHBAU[b.art].wurzel, 0, 0, Math.sin(t * schlaegt + i * 1.7) * (b.art === 'laterne' ? 0.3 : 0.5))));
    }
    for (const [i, g] of this.pflanzen.entries()) {
      const { x, z } = TANG[i]!, sx = 0.07 * Math.sin(t * 0.7 + i * 1.3) + 0.03 * Math.sin(t * 1.9 + i), sz = 0.05 * Math.cos(t * 0.55 + i * 2.1);
      // Sie neigen sich als Ganzes: unten fest, oben am weitesten.
      g.matrix.set(1, sx, 0, x, 0, 1, 0, kieshoehe(x, z), 0, sz, 1, z, 0, 0, 0, 1);
    }
    for (const [i, { schirm: s, faeden: f }] of this.quallen.entries()) {
      const q = QUALLEN[i]!, p = (t * q.takt + q.ab) % 1, zieht = p < 0.3 ? Math.sin((p / 0.3) * Math.PI) : 0, a = t * 0.11 * (i % 2 ? -1 : 1) + i, x = KUGEL.x + q.x * Math.cos(a) - q.z * Math.sin(a), z = KUGEL.z + q.x * Math.sin(a) + q.z * Math.cos(a), y = KUGEL.y + q.y + 0.07 * Math.sin((t * q.takt + q.ab) * 2 * Math.PI - 1) + 0.08 * Math.sin(t * 0.23 + i * 2);
      const neigt = 0.14 * Math.sin(t * 0.4 + i * 1.9);
      s.matrix.copy(lage(x, y, z, a, neigt, neigt * 0.6)).multiply(SKALA.makeScale(1 - 0.17 * zieht, 1 + 0.14 * zieht, 1 - 0.17 * zieht));
      // Die Fäden kommen etwas später nach.
      f.matrix.copy(lage(x, y, z, a, neigt * 0.4, neigt * 0.2)).multiply(SKALA.makeScale(1 - 0.12 * zieht, 1 + 0.12 * Math.sin((p - 0.2) * 2 * Math.PI), 1 - 0.12 * zieht));
    }
    // Der Wurm schaut heraus, sieht sich um und duckt sich alle paar Sekunden.
    const p = (t * 0.085) % 1, hoch = p < 0.72 ? 1 : p < 0.78 ? 1 - (p - 0.72) / 0.06 : p < 0.92 ? 0 : (p - 0.92) / 0.08;
    this.wurm.matrix.copy(lage(WURMLOCH.x, sandhoehe(WURMLOCH.x, WURMLOCH.z) - 0.56 * (1 - hoch * hoch * (3 - 2 * hoch)), WURMLOCH.z, 0.35 * Math.sin(t * 0.9), 0.08 * Math.sin(t * 1.4), 0.07 * Math.sin(t * 1.1 + 1)));
    this.kristall.matrix.copy(lage(SCHWEBT.x, SCHWEBT.y + 0.07 * Math.sin(t * 1.1), SCHWEBT.z, t * 0.5));
    for (const [i, g] of this.schnecken.entries()) {
      const { wand, von, bis, ab } = SCHNECKEN[i]!, w = (t * 0.006 + ab) * 2 * Math.PI, s = 0.5 - 0.5 * Math.cos(w), zurueck = Math.sin(w) < 0, u = von[0] + (bis[0] - von[0]) * s, y = von[1] + (bis[1] - von[1]) * s, T = TERRARIENRAUM;
      // In der Ebene der Wand: An der Süd- und an der Westwand läuft ihr Rechts gegen die Zählung.
      const gegen = wand === 'ost' ? 1 : -1, m = wand === 'sued' ? lage(u, y, T.z1 - 0.03, Math.PI) : wand === 'ost' ? lage(T.x1 - 0.03, y, u, -R) : lage(T.x0 + 0.03, y, u, R);
      const hin = Math.atan2(bis[1] - von[1], (bis[0] - von[0]) * gegen) + (zurueck ? Math.PI : 0);
      g.matrix.copy(m).multiply(HILF.makeRotationZ(hin));
    }
    for (const g of [...this.fische.flatMap((f) => [f.rumpf, f.schwanz]), ...this.pflanzen, ...this.quallen.flatMap((q) => [q.schirm, q.faeden]), this.wurm, this.kristall, ...this.schnecken]) g.matrixWorldNeedsUpdate = true;
  }
  entsorgen(): void { this.luft.entsorgen(); }
}
