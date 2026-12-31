/** Eine Reihe Vorhängeschlösser: eines je Riegel. Was geknackt ist, fällt herunter; am Rest zählt man ab, wie viel noch fehlt. */
import { Matrix4, Vector3, type Bone } from 'three';

import { Bastler, FARBE, lage, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { kreis } from './formen';

const FALL = 0.45, ZITTERN = 0.2;
/** Was es gerade nicht gibt, hat die Größe null. */
export const istWeg = (b: Bone): boolean => { const e = b.matrix.elements; return e[0] === 0 && e[1] === 0 && e[2] === 0; };

export function schloss(k: Bastler, g: number): void {
  const gold: Anstrich = { farbe: FARBE.senf, muster: 'stift', linie: 1.3 };
  k.bei(lage(0, -0.34 * g, 0), () => {
    k.quader(0.34 * g, 0.28 * g, 0.13 * g, gold);
    k.bei(lage(0, 0.15 * g, 0.066 * g + 0.004), () => {
      k.blatt(kreis(0.045 * g, 8).map(([x, y]): P2 => [x, y + 0.02 * g]), { farbe: FARBE.tinte });
      k.blatt([[-0.02 * g, -0.08 * g], [0.02 * g, -0.08 * g], [0.02 * g, 0.01 * g], [-0.02 * g, 0.01 * g]], { farbe: FARBE.tinte });
    });
    k.schlauch([[-0.11 * g, 0.26 * g, 0], [-0.11 * g, 0.4 * g, 0], [0, 0.5 * g, 0], [0.11 * g, 0.4 * g, 0], [0.11 * g, 0.26 * g, 0]], 0.032 * g, 5, { farbe: '#8d999c', linie: 0.9 });
  });
}

export class Schlossreihe {
  readonly gelenke: Bone[];
  private readonly fall: number[];
  private readonly laengs = new Vector3();
  private zahl = 0;
  private auf = 0;
  private fortschritt = 0;
  private zittert = 0;
  private uhr = 0;
  private erstes = true;
  private da = -1;

  /** `wo`: x läuft an der Reihe entlang, z zeigt zum Betrachter, y nach oben. */
  constructor(k: Bastler, name: string, wo: Matrix4, private readonly hoechstens: number, private readonly abstand: number, groesse: number) {
    this.laengs.set(1, 0, 0).transformDirection(wo);
    this.fall = Array.from({ length: hoechstens }, () => 1);
    this.gelenke = this.fall.map((_, i) => {
      const b = k.gelenk(`schloss-${name}-${i}`);
      k.an(b, () => k.bei(wo, () => k.bei(lage((i - (hoechstens - 1) / 2) * abstand, 0, 0), () => schloss(k, groesse))));
      return b;
    });
    this.stelle();
  }

  neu(): void { this.erstes = true; }
  setze(zahl: number, auf: number, fortschritt: number): void {
    if (zahl === this.zahl && auf === this.auf && fortschritt === this.fortschritt && !this.erstes) return;
    if (fortschritt > this.fortschritt && !this.erstes) this.zittert = ZITTERN;
    Object.assign(this, { zahl, auf, fortschritt });
    if (this.erstes) this.fall.forEach((_, i) => { this.fall[i] = i < auf ? 1 : 0; });
    this.erstes = false;
    this.stelle();
  }
  /** Liefert, ob ein Schloss dazukam oder ganz weg ist. */
  aktualisieren(dt: number): boolean {
    let bewegt = this.zittert > 0;
    this.zittert = Math.max(0, this.zittert - dt);
    this.uhr += dt;
    this.fall.forEach((f, i) => {
      const ziel = i < this.auf ? 1 : 0;
      if (f === ziel) return;
      this.fall[i] = ziel ? Math.min(1, f + dt / FALL) : 0;
      bewegt = true;
    });
    if (bewegt) this.stelle();
    const da = this.gelenke.filter((b) => !istWeg(b)).length, neu = da !== this.da;
    this.da = da;
    return neu;
  }
  private stelle(): void {
    // Die Reihe bleibt mittig, gleich wie viele Schlösser es diese Runde sind.
    const schub = ((this.hoechstens - this.zahl) / 2) * this.abstand;
    this.gelenke.forEach((b, i) => {
      const f = this.fall[i]!;
      if (i >= this.zahl || f >= 1) { b.matrix.makeScale(0, 0, 0); return; }
      const w = i === this.auf && this.zittert > 0 ? Math.sin(this.uhr * 60) * 0.035 : 0, s = schub + w;
      b.matrix.makeTranslation(this.laengs.x * s, this.laengs.y * s - 0.9 * f * f, this.laengs.z * s);
    });
  }
}
