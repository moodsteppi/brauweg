/**
 * Der Filter hoch an der Südwand, und in ihm die Klappe nach draußen: Solange sich das Rad dahinter dreht, kommt niemand hindurch. Klemmt ein Kiesel zwischen den Zähnen, steht es, und die
 * Klappe schwingt auf; lässt das Alien den Filter zuwachsen, steht es auch, aber es ist dicht.
 *
 * Der Kiesel steckt am `KIESELPLATZ`, die Algen wachsen am `ALGENPLATZ` (filteralgen.ts).
 */
import { Matrix4, type Bone } from 'three';

import { FILTERKASTEN, FILTERKLAPPE, WASSERSPIEGEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { DurchgangSicht, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { lage, type Bastler, type P2 } from '../../../modelle/stil-haus';
import type { Filterklangname } from '../../klang/filterklaenge';
import { HAUSFARBEN, kreis } from '../formen';
import { istWeg, Schlossreihe } from '../schloesser';
import { GLIMMT, LEUCHTET, papp, type P3 } from '../terrarien/bauteile';
import { Filteralgen } from './filteralgen';
import { fluchtmann, tafelrahmen, werkzeugtafel } from '../schilder';
import { kieshoehe, R } from './mass';
import { kieselstein } from './werkzeug';

/** So weit ist die Öffnung; ein Mensch passt gebückt hindurch. */
export const FILTEROEFFNUNG = 0.78;
const RIEGEL = 4, F = FILTERKLAPPE, VORN = FILTERKASTEN.z0, r = FILTEROEFFNUNG;
/** Mitte vom Rad, und wo der Kiesel zwischen Rad und Rand steckt (Welt). */
export const RADMITTE: Punkt3 = { x: F.x, y: F.y, z: VORN + 0.28 };
export const KIESELPLATZ: Punkt3 = { x: F.x - r * 0.62, y: F.y - r * 0.55, z: VORN + 0.16 };
/** Davor wächst es zu: Die Algen sitzen auf dieser Ebene, mit dem Gesicht nach Norden. */
export const ALGENPLATZ = { ...RADMITTE, z: VORN - 0.04, r: r + 0.16 } as const;
/** Angel der Klappe, links neben der Öffnung. */
const ANGEL = { x: F.x + r + 0.06, z: VORN - 0.07 } as const;

export type Filterstand = 'zu' | 'offen' | 'algen';
export interface Filterlaut { name: Filterklangname; ort: Punkt3; hoehe?: number }
export class Filter {
  private auf = 0;
  private dreht = 1;
  private winkel = 0;
  private stand: Filterstand = 'zu';
  private sofort = true;
  private readonly laute: Filterlaut[] = [];
  private readonly algen: Filteralgen;
  private readonly stein: Bone;
  private farbe: number | null = null;
  private readonly farben: readonly Bone[];
  private readonly reihe: Schlossreihe;
  constructor(k: Bastler, private readonly fest: Bone, private readonly rad: Bone, private readonly klappe: Bone, fein: boolean) {
    // Leuchtet rings um die Öffnung in der Farbe des Ausgangs, sobald er freigeschaltet ist. Die Schlösser hängen quer vor der Klappe, so weit vorn, dass auch die Algen sie nicht verdecken.
    this.farben = HAUSFARBEN.map((farbe, i) => { const g = k.gelenk(`filter-farbe-${i}`); k.an(g, () => k.bei(lage(F.x, F.y, VORN - 0.02, 0, -R), () => k.drehkoerper([[FILTEROEFFNUNG + 0.25, 0], [FILTEROEFFNUNG + 0.31, 0.05], [FILTEROEFFNUNG + 0.37, 0]], fein ? 16 : 11, papp(farbe, 1.1, LEUCHTET), -1))); return g; });
    // Die Schilder wie an jedem Ausgang, in der Farbe des Besitzers: rechts das Männchen, links die Tafel mit dem Kiesel. Seitlich und bündig an der Wand: Über dem Kasten verdeckte ein Schild dem Alien den, der darunter taucht.
    for (const [i, farbe] of HAUSFARBEN.entries()) k.an(this.farben[i]!, () => { fluchtmann(k, F.x - 2.35, F.y + 0.1, F.z - 0.08, Math.PI, 1.3, farbe); tafelrahmen(k, F.x + 2.35, F.y + 0.6, F.z - 0.08, Math.PI, farbe); werkzeugtafel(k, 'kiesel', F.x + 2.35, F.y + 0.6, F.z - 0.1, Math.PI); });
    this.reihe = new Schlossreihe(k, 'filter', lage(F.x, F.y - 0.3, VORN - 0.56, Math.PI), RIEGEL, 0.4, 1);
    const gehaeuse = papp('#4a6a8f', 1.5), hell = papp('#7fa6c4', 1.4), messing = papp('#e0a94a', 1.3), n = fein ? 16 : 11;
    this.algen = new Filteralgen(k, (was) => k.gelenk(`aquarium-${was}`), { ...ALGENPLATZ, z: VORN - 0.13 }, fein);
    this.stein = k.gelenk('aquarium-kiesel'); k.an(this.stein, () => k.stueck(() => kieselstein(k, 0.24, fein ? 9 : 6)));
    k.an(fest, () => k.stueck(() => {
      // Ein Kasten mit einem runden Loch: vorn eine Platte mit Ausschnitt, ringsum Wände.
      const B = (FILTERKASTEN.x1 - FILTERKASTEN.x0) / 2, H = (FILTERKASTEN.y1 - FILTERKASTEN.y0) / 2, ab = Math.PI, loch = kreis(r + 0.02, n).reverse();
      k.bei(lage(F.x, F.y, VORN, ab), () => { k.blatt([[-B, -H], [B, -H], [B, H], [-B, H]], gehaeuse, [loch]); });
      for (const s of [-1, 1]) { k.bei(lage(F.x + s * (B - 0.05), F.y - H, VORN + 0.37), () => k.quader(0.1, 2 * H, 0.69, gehaeuse)); k.bei(lage(F.x, F.y + s * (H - 0.05) - 0.05, VORN + 0.37), () => k.quader(2 * B - 0.2, 0.1, 0.68, gehaeuse)); }
      // Der Gang nach draußen: dunkel, mit Ringen, hinten schimmert es hell.
      k.bei(lage(F.x, F.y, VORN, 0, R), () => { k.drehkoerper([[r + 0.02, 0], [r + 0.02, 0.66]], n, papp('#22324a', 0)); k.drehkoerper([[r + 0.04, -0.05], [r + 0.16, -0.06], [r + 0.2, 0], [r + 0.16, 0.04]], n, messing, 0.5); });
      k.bei(lage(F.x, F.y, F.z - 0.07, ab), () => { k.blatt(kreis(r, n), { farbe: '#8fe6d8', muster: 'papier', licht: GLIMMT }); k.blatt(kreis(r * 0.62, n), { farbe: '#e9fff2', licht: LEUCHTET }, [], 0.012); });
      if (fein) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.bei(lage(F.x + x * 1.08, F.y + y * 1.18, VORN - 0.01, 0, -R), () => k.drehkoerper([[0.07, 0], [0.06, 0.05], [0, 0.06]], 7, messing));
      // Skala, Lämpchen und ein Schlitz, aus dem es sprudelt.
      k.bei(lage(F.x - 0.98, F.y + 0.95, VORN - 0.012, ab), () => { k.blatt(kreis(0.17, 12), { farbe: '#fff3d6', linie: 1.2 }); k.zug([[0, 0], [0.09, 0.08]], '#e0503f', 3, 0.006); });
      for (const [i, f] of ['#8dffb0', '#ffd27a', '#ff8fc8'].entries()) k.bei(lage(F.x + 0.72 + i * 0.17, F.y + 1.12, VORN - 0.02, ab), () => k.kugel(0.05, 6, papp(f, 0.9, LEUCHTET)));
      for (let i = 0; i < 4; i++) k.bei(lage(F.x + 0.98, F.y - 0.7 - i * 0.14, VORN - 0.01, ab), () => k.blatt([[-0.16, -0.035], [0.16, -0.035], [0.16, 0.035], [-0.16, 0.035]], { farbe: '#1e2b40' }));
    }));
    k.an(fest, () => k.stueck(() => {
      // Steigrohr aus dem Kies, und oben ein Auslauf bis unter den Spiegel. Darauf steht der ganze Kasten. Ein Stück für sich: Es ragt höher als er, und reichte er so weit hinauf, löste ihn die
      // freie Sicht unter den Füßen dessen auf, der nach dem Sprung durch die Luke darauf steht.
      const roh = (p: readonly P3[], g: number): void => k.schlauch(p, g, fein ? 7 : 5, hell);
      roh([[F.x - 0.75, kieshoehe(F.x, F.z - 0.4) - 0.05, F.z - 0.36], [F.x - 0.75, 3.2, F.z - 0.36], [F.x - 0.75, F.y - 1.3, F.z - 0.36]], 0.17);
      roh([[F.x + 0.6, F.y + 1.3, F.z - 0.38], [F.x + 0.6, WASSERSPIEGEL - 0.95, F.z - 0.38], [F.x + 0.45, WASSERSPIEGEL - 0.62, F.z - 0.5], [F.x + 0.1, WASSERSPIEGEL - 0.58, F.z - 0.75]], 0.14);
      for (const y of fein ? [1.2, 3.3, 5.2] : [1.2, 5.2]) k.bei(lage(F.x - 0.75, y, F.z - 0.36), () => k.drehkoerper([[0.17, 0], [0.24, 0.02], [0.24, 0.16], [0.17, 0.18]], fein ? 9 : 6, messing));
      k.bei(lage(F.x - 0.75, 0.25, F.z - 0.36), () => k.drehkoerper([[0.34, -0.2], [0.34, 0.06], [0.2, 0.2], [0, 0.2]], fein ? 10 : 7, gehaeuse));
    }));
    // Das Rad: acht Schaufeln mit Zähnen, um seine Mitte gebaut, nach Norden gewandt.
    k.an(rad, () => k.stueck(() => {
      k.bei(lage(0, 0, 0, 0, -R), () => { k.drehkoerper([[0, 0.14], [0.13, 0.12], [0.17, 0.02], [0.17, -0.1]], fein ? 10 : 7, messing); });
      for (let i = 0; i < 8; i++) k.bei(lage(0, 0, 0, 0, 0, (i / 8) * 2 * Math.PI), () => k.bei(lage(0.42, 0, 0, 0, 0.45), () => k.blatt([[-0.28, -0.05], [0.2, -0.15], [0.3, -0.05], [0.25, 0.03], [0.3, 0.12], [-0.28, 0.05]], { farbe: i % 2 ? '#ff8a6b' : '#ffb58f', muster: 'stift', linie: 1.2 })));
    }));
    // Die Klappe: ein Gitter in einem Ring, um ihre Angel gebaut, offen nach −x.
    k.an(klappe, () => k.stueck(() => {
      const m = -(r + 0.06);
      k.bei(lage(m, 0, 0, 0, -R), () => k.drehkoerper([[r - 0.02, 0.0], [r + 0.07, -0.01], [r + 0.07, 0.06], [r - 0.02, 0.07], [r - 0.02, 0.0]], n, papp('#c9573f', 1.4), 0.5));
      for (let i = -2; i <= 2; i++) { const u = i * 0.27, h = Math.sqrt(r * r - u * u) - 0.02; k.bei(lage(m + u, 0, -0.035), () => k.schlauch([[0, -h, 0], [0, h, 0]], 0.035, 5, papp('#e88a5f', 1.1))); }
      k.bei(lage(m, 0, -0.03), () => k.schlauch([[-r + 0.02, 0, 0], [r - 0.02, 0, 0]], 0.04, 5, papp('#e88a5f', 1.1)));
      if (fein) for (const y of [-0.3, 0.3]) k.bei(lage(-0.03, y - 0.07, 0), () => k.drehkoerper([[0, 0], [0.06, 0], [0.06, 0.14], [0, 0.14]], 7, messing));
      k.bei(lage(m - r + 0.1, 0, -0.08, 0, -R), () => k.drehkoerper([[0.08, 0], [0.08, 0.04], [0, 0.05]], 8, messing));
    }));
  }
  neu(): void { this.sofort = true; this.laute.length = 0; this.reihe.neu(); }
  /** `frei`: Die Menschen haben ihn freigeschaltet; vorher verrät nichts, dass es hier hinausgeht. */
  setze(d: DurchgangSicht, frei: boolean): void {
    const geheim = d.zustand === 'zu' || d.zustand === 'unbekannt', s: Filterstand = d.zustand === 'offen' ? 'offen' : d.geflickt ? 'algen' : 'zu';
    // Geht es nach den Algen wieder auf, reißen sie ab; der Stein klemmt dann erst, wenn sie weg sind, und der eine Klang genügt.
    if (s !== this.stand && !this.sofort && s !== 'zu') this.laute.push({ name: s === 'algen' ? 'algen_wachsen' : this.stand === 'algen' ? 'algen_reissen' : 'kiesel_klemmt', ort: RADMITTE });
    this.stand = s;
    this.farbe = frei && !geheim ? d.farbe : null;
    this.reihe.setze(geheim ? 0 : d.riegel, d.zustand === 'offen' ? d.riegel : d.auf, d.fortschritt);
  }
  /** Was seit dem letzten Mal zu hören war, für den Klang. */
  hole(): Filterlaut[] { return this.laute.splice(0); }
  /** Was gerade nicht zu sehen ist: ohne Algen die Büschel, ohne offenen Weg der Kiesel, und was von Schlössern und Farbe fehlt. */
  get weg(): readonly Bone[] { return [...(this.auf > 0 ? this.algen.weg : [...this.algen.weg, this.stein]), ...[...this.farben, ...this.reihe.gelenke].filter(istWeg)]; }
  /** Wie schnell das Rad dreht, 0 bis 1; für den Klang und den Sog. */
  get tempo(): number { return this.dreht; }
  aktualisieren(dt: number): void {
    const auf = this.stand === 'offen' ? 1 : 0, dreht = this.stand === 'zu' ? 1 : 0;
    this.algen.setze(this.stand === 'algen', this.sofort); this.algen.aktualisieren(dt);
    if (this.sofort) { this.auf = auf; this.dreht = dreht; this.sofort = false; }
    this.auf += Math.sign(auf - this.auf) * Math.min(Math.abs(auf - this.auf), dt * 1.3);
    // Es läuft schnell fest und kommt langsam wieder in Gang.
    this.dreht += (dreht - this.dreht) * (1 - Math.exp(-dt * (dreht ? 1.2 : 7)));
    this.winkel = (this.winkel + dt * 3.4 * this.dreht) % (2 * Math.PI);
    const t = this.auf, schwung = t * t * (3 - 2 * t) + 0.08 * Math.sin(t * Math.PI * 3) * t * (1 - t);
    this.rad.matrix.copy(lage(RADMITTE.x, RADMITTE.y, RADMITTE.z)).multiply(DREH.makeRotationZ(this.winkel));
    // Er steckt, solange der Weg offen ist; wächst alles zu, spuckt das Rad ihn aus.
    const fest = Math.min(1, this.auf * 4);
    this.stein.matrix.copy(lage(KIESELPLATZ.x, KIESELPLATZ.y, KIESELPLATZ.z, Math.PI, 0, 0.5)).multiply(DREH.makeScale(fest, fest, fest));
    this.klappe.matrix.copy(lage(ANGEL.x, F.y, ANGEL.z, -schwung * 1.95));
    this.reihe.aktualisieren(dt);
    this.farben.forEach((b, i) => { if (i === this.farbe) b.matrix.identity(); else b.matrix.makeScale(0, 0, 0); b.matrixWorldNeedsUpdate = true; });
    for (const b of [this.rad, this.klappe, this.stein]) b.matrixWorldNeedsUpdate = true;
    void this.fest;
  }
}
const DREH = new Matrix4();
export type { P2 };
