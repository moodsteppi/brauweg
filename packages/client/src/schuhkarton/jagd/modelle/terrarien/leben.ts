/**
 * Was sich im Terrarienraum bewegt: der Wurm in den Dünen, der schwebende Kristall und die Leuchtschnecken an der Wand. Jedes hängt an Gelenken im Netz des Zimmers und kostet deshalb keinen eigenen Zeichenaufruf. Nebel, Glitzern und Glas stehen in luft.ts, das große Aquarium im Ordner `aquarium`.
 *
 * Gerechnet wird nur, wenn der Raum zuletzt im Bild war. Mit „weniger Bewegung“ geht alles sehr langsam, und die Lampen zucken nicht.
 */
import { Matrix4, type Bone, type Mesh } from 'three';

import { TERRARIENRAUM, WELTBECKEN } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { klemme, lage, type Bastler, type Saeule } from '../../../modelle/stil-haus';
import { kreis, type Haus } from '../formen';
import { GLIMMT, LEUCHTET, papp, R, spare, type P3 } from './bauteile';
import { sandhoehe, SCHWEBT, standVon, WURMLOCH } from './becken';
import { baueTerrarienluft, type Terrarienluft } from './luft';

/** Wo jede Schnecke hin- und herkriecht: an welcher Wand, und wie weit. Alle über Kopfhöhe. */
const SCHNECKEN = [{ wand: 'sued', von: [44.9, 8.2], bis: [46.3, 9.6], farbe: '#8dffb0', ab: 0.1 }, { wand: 'ost', von: [49.9, 5.0], bis: [51.5, 6.3], farbe: '#ffd27a', ab: 0.5 }, { wand: 'west', von: [56.4, 7.2], bis: [58.5, 6.6], farbe: '#8fd8ff', ab: 0.8 }] as const;

// ---------------------------------------------------------------- Bau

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

const HILF = new Matrix4(), DUENEN = standVon('duenen'), KRISTALLE = standVon('kristalle');

export class Terrarienleben {
  private readonly luft: Terrarienluft;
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
    const { k } = h.terrarien, neu = (name: string): Bone => k.gelenk(`terrarien-${name}`);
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
    const beiWelt = (welt: 'duenen' | 'kristalle'): Saeule => { const b = WELTBECKEN.find((w) => w.welt === welt)!; return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, weit: 1.5, oben: b.hoehe }; };
    yield [this.wurm, beiWelt('duenen')]; yield [this.kristall, beiWelt('kristalle')];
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
    // Der Wurm schaut heraus, sieht sich um und duckt sich alle paar Sekunden.
    const p = (t * 0.085) % 1, hoch = p < 0.72 ? 1 : p < 0.78 ? 1 - (p - 0.72) / 0.06 : p < 0.92 ? 0 : (p - 0.92) / 0.08;
    this.wurm.matrix.copy(DUENEN).multiply(lage(WURMLOCH.x, sandhoehe(WURMLOCH.x, WURMLOCH.z) - 0.56 * (1 - hoch * hoch * (3 - 2 * hoch)), WURMLOCH.z, 0.35 * Math.sin(t * 0.9), 0.08 * Math.sin(t * 1.4), 0.07 * Math.sin(t * 1.1 + 1)));
    this.kristall.matrix.copy(KRISTALLE).multiply(lage(SCHWEBT.x, SCHWEBT.y + 0.07 * Math.sin(t * 1.1), SCHWEBT.z, t * 0.5));
    for (const [i, g] of this.schnecken.entries()) {
      const { wand, von, bis, ab } = SCHNECKEN[i]!, w = (t * 0.006 + ab) * 2 * Math.PI, s = 0.5 - 0.5 * Math.cos(w), zurueck = Math.sin(w) < 0, u = von[0] + (bis[0] - von[0]) * s, y = von[1] + (bis[1] - von[1]) * s, T = TERRARIENRAUM;
      // In der Ebene der Wand: An der Süd- und an der Westwand läuft ihr Rechts gegen die Zählung.
      const gegen = wand === 'ost' ? 1 : -1, m = wand === 'sued' ? lage(u, y, T.z1 - 0.03, Math.PI) : wand === 'ost' ? lage(T.x1 - 0.03, y, u, -R) : lage(T.x0 + 0.03, y, u, R);
      const hin = Math.atan2(bis[1] - von[1], (bis[0] - von[0]) * gegen) + (zurueck ? Math.PI : 0);
      g.matrix.copy(m).multiply(HILF.makeRotationZ(hin));
    }
    for (const g of [this.wurm, this.kristall, ...this.schnecken]) g.matrixWorldNeedsUpdate = true;
  }
  entsorgen(): void { this.luft.entsorgen(); }
}
