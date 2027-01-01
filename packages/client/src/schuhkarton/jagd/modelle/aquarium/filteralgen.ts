/**
 * Was der Algenwerfer am Filter hinterlässt: ein Pelz aus Büscheln, der über die Klappe wächst, bis niemand mehr hindurchkommt. Geht der Weg später wieder auf, reißt er ab, und die Büschel treiben
 * davon und lösen sich auf. Alle hängen von Anfang an im Aquarium und werden nur groß und klein.
 */
import type { Bone } from 'three';
import { Matrix4 } from 'three';

import { lage, type Bastler } from '../../../modelle/stil-haus';
import { papp } from '../terrarien/bauteile';
import { ALGENTOENE } from './werkzeug';

/** Rechts und oben der Mitte in Öffnungsweiten, wie groß, und wann es dran ist. Die letzte ist das große in der Mitte, das alles zudeckt. */
const BUESCHEL = [[-0.58, -0.52, 1.02, 0.1], [0.62, -0.44, 1.08, 0], [0.56, 0.52, 0.98, 0.25], [-0.54, 0.56, 1.04, 0.16], [-0.02, -0.02, 1.36, 0.42]] as const;
/** So lange dauert es, bis alles zu ist, und bis der letzte Fetzen weg ist (s). */
export const ALGENZEIT = { waechst: 1.5, reisst: 1.7 } as const;
/** So flach liegen sie an: Davor müssen noch die Schlösser hängen. */
const FLACH = 0.4;
const klemme = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v), LEER = new Matrix4().makeScale(0, 0, 0);

/** Ein Büschel von rund einer Öffnungsweite, um seine Wurzel gebaut, mit dem Gesicht nach −z. */
function bueschel(k: Bastler, nr: number, fein: boolean): void {
  const n = fein ? (nr === 4 ? 11 : 7) : nr === 4 ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const w = (i / n) * 2 * Math.PI + nr, l = 0.52 + 0.2 * Math.sin(i * 2.4 + nr), x = Math.cos(w) * l, y = Math.sin(w) * l * 0.75, z = -0.08 - 0.05 * (i % 3);
    // Jeder Faden steigt am Ende ein wenig auf: Unter Wasser hängt nichts.
    k.schlauch([[x * 0.15, y * 0.15, z - 0.06], [x * 0.65, y * 0.5, z - 0.1], [x, y + 0.2, z]], (t) => 0.1 - 0.075 * t, fein ? 4 : 3, papp(ALGENTOENE[(i + nr) % 3]!, 1));
  }
  k.bei(lage(0, 0, -0.16), () => k.kugel(0.3, fein ? 9 : 5, papp(ALGENTOENE[nr % 3]!, 1.3)));
  // Nur das große guckt: eins ist ein Gag, fünf wären ein Publikum.
  if (nr === 4) {
    for (const s of [-1, 1]) { k.bei(lage(s * 0.12, 0.07, -0.41), () => k.kugel(0.095, 6, { farbe: '#ffffff', linie: 1.1 })); k.bei(lage(s * 0.11, 0.06, -0.49), () => k.kugel(0.045, 5, { farbe: '#2a2430', linie: 0 })); }
    k.bei(lage(0, -0.1, -0.452, Math.PI), () => k.zug([[-0.09, 0.03], [0, -0.02], [0.09, 0.03]], '#2a2430', 2.4, 0.004));
  }
}

export class Filteralgen {
  private readonly knochen: readonly Bone[];
  private da = 0;
  private los = 1;
  private zu = false;
  private t = 0;
  /** `ort`: die Ebene, auf der sie sitzen, und wie weit die Öffnung ist. */
  constructor(k: Bastler, gelenk: (was: string) => Bone, private readonly ort: { x: number; y: number; z: number; r: number }, fein: boolean) {
    this.knochen = BUESCHEL.map((_, i) => gelenk(`algen${i}`));
    this.knochen.forEach((b, i) => k.an(b, () => k.stueck(() => bueschel(k, i, fein))));
  }
  /** Wie weit es zugewachsen ist, 0 bis 1. */
  get wuchs(): number { return this.da; }
  /** Ist nichts gewachsen und reißt auch nichts mehr ab, wird davon nichts gezeichnet. */
  get weg(): readonly Bone[] { return this.da > 0 ? [] : this.knochen; }
  setze(zu: boolean, sofort: boolean): void {
    if (zu && !this.zu) { this.da = 0; this.los = 0; }
    this.zu = zu;
    if (sofort) { this.da = zu ? 1 : 0; this.los = zu ? 0 : 1; }
  }
  aktualisieren(dt: number): void {
    this.t = (this.t + dt) % 3600;
    if (this.zu) this.da = Math.min(1, this.da + dt / ALGENZEIT.waechst); else if (this.los < 1) { this.los = Math.min(1, this.los + dt / ALGENZEIT.reisst); if (this.los >= 1) this.da = 0; }
    const { x, y, z, r } = this.ort;
    this.knochen.forEach((b, i) => {
      const [u, v, gross, ab] = BUESCHEL[i]!, p = klemme((this.da - ab) / 0.55), plopp = p * (1 + 0.35 * Math.sin(p * Math.PI) * (1 - p));
      // Der Reihe nach: Erst reißen die am Rand, zuletzt das große, und jedes trudelt in seine Richtung.
      const f = klemme(this.los * 1.35 - i * 0.07), weg = f * f, wiegt = 0.07 * Math.sin(this.t * 1.5 + i * 1.3) * p, s = gross * plopp * (1 - klemme((f - 0.45) / 0.55) ** 2);
      if (s < 0.01) b.matrix.copy(LEER);
      else b.matrix.copy(lage(x + u * r + weg * (u * 0.9 + 0.25 * Math.sin(i * 2)), y + v * r + weg * (i % 2 ? 0.7 : -0.9), z - (i === 4 ? 0.08 : i * 0.02) - weg * 1.5, 0, weg * (i % 2 ? 1.1 : -1.3), wiegt + weg * (i % 2 ? 2 : -2.4))).multiply(GROESSE.makeScale(s, s, s * FLACH));
      b.matrixWorldNeedsUpdate = true;
    });
  }
}
const GROESSE = new Matrix4();
