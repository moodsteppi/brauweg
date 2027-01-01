/**
 * Das große Rolltor in der Ostwand der Garage: Lamellen aus Blech in zwei Schienen, oben der Kasten. Es geht nicht auf. Beim Fehlstart kracht das Raumschiff hinein; danach
 * fehlt ihm die Mitte, die Lamellen sind ringsum aufgerissen und nach außen gebogen, und man sieht den Himmel (LOCH im Kern, flieger/lochform.ts).
 *
 * Mit der Kaugummikanone macht das Alien das Loch zu: Dann steckt eine rosa Blase darin, bis jemand den Haken der Hakenkanone hineinschießt.
 *
 * Drinnen hängt es wie alles an der hohen Wand: Für das Alien ist es am Schnitt zu Ende. Damit es trotzdem weiß, wo das Loch ist, steht für es dort nur dessen Rand.
 */
import type { Bone } from 'three';

import { LOCH_MASS as LOCH, ROLLTOR_MASS as ROLLTOR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { AUSSENWAND } from '@brauweg/schuhkarton-kern/jagd/grund';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { LAMELLE, LAMELLEN, LOCHOBEN, lochrand, lochumriss, LOCHUNTEN } from '../flieger/lochform';
import { kreis, SCHNITT, type Haus } from './formen';
import { warnstreifen } from './garagentuer';

const { x: X, z0: Z0, z1: Z1, unten: U, oben: O } = ROLLTOR, R = Math.PI / 2, ZM = (Z0 + Z1) / 2;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const BLAU = papp('#6f8fc4', 1.4), HELL = papp('#86a4d4', 1.4), STAHL = papp('#8b95a1', 1.4), GRAU = papp('#a9b3bd', 1.3);
/** So hoch ist eine Lamelle, und hier (x) hängt das Blech: mitten in der Mauer. */
const N = LAMELLEN, HOCH = LAMELLE, MITTE = X + AUSSENWAND / 2 - 0.04;
const SAEULE: Saeule = { x: X, z: ZM, weit: 5, oben: 14 };
type Quer = readonly [aussen: number, y: number];
/** Eine Lamelle im Schnitt: nach innen und außen gewölbt. */
const SCHNITTBILD: readonly Quer[] = [[0.03, 0.02], [0.1, 0.3], [0.09, 0.72], [0.03, 0.98], [-0.03, 0.98], [-0.09, 0.72], [-0.1, 0.3], [-0.03, 0.02]];

export class Rolltor {
  private readonly heil: Bone;
  private readonly loch: Bone;
  private readonly rand: Bone;
  private readonly truemmer: Bone;
  private readonly gummi: Bone;
  /** Ist das Loch da? */
  offen = false;
  private neuOffen = false;
  /** Steckt Kaugummi darin? */
  zu = false;
  private neuZu = false;
  private tief = false;

  constructor(private readonly h: Haus) {
    const { k, fest, wand, boden } = h.garage;
    this.heil = k.gelenk('rolltor-heil');
    this.loch = k.gelenk('rolltor-loch');
    this.rand = k.gelenk('rolltor-rand');
    const lamelle = (y: number, z0: (y: number) => number, z1: (y: number) => number, i: number, biegt: -1 | 0 | 1 = 0): void => {
      // Von Nord nach Süd; am gerissenen Ende biegt sich das Blech hinaus und rollt sich ein.
      const n = biegt ? 6 : 1, wirr = Math.sin(i * 7.3 + biegt * 2), ringe = Array.from({ length: n + 1 }, (_, j) => {
        const u = j / n, ende = biegt > 0 ? u : 1 - u, b = biegt ? Math.max(0, (ende - 0.45) / 0.55) : 0;
        return SCHNITTBILD.map(([dx, v]) => { const yy = y + v * HOCH, z = z0(yy) + (z1(yy) - z0(yy)) * u; return [MITTE + dx + b * b * (0.75 + 0.3 * wirr), yy + b * b * (0.3 * wirr + (y > (LOCHUNTEN + LOCHOBEN) / 2 ? 0.16 : -0.12)), z - biegt * b * b * 0.34] as const; });
      });
      const zu = (r: (typeof ringe)[number]): (typeof ringe)[number] => { const m = r.reduce((a, p) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length, a[2] + p[2] / r.length] as const, [0, 0, 0] as readonly [number, number, number]); return r.map(() => m); };
      k.haut(biegt > 0 ? [...ringe, zu(ringe.at(-1)!)] : biegt < 0 ? [zu(ringe[0]!), ...ringe] : ringe, i % 5 === 2 ? HELL : BLAU, 0.6);
    };
    for (let i = 0; i < N; i++) {
      const y = U + i * HOCH, ganz = y + HOCH <= LOCHUNTEN + 0.05 || y >= LOCHOBEN - 0.05;
      if (ganz) { k.an(y + HOCH / 2 < SCHNITT ? fest : wand, () => lamelle(y, () => Z0, () => Z1, i)); continue; }
      k.an(this.heil, () => lamelle(y, () => Z0, () => Z1, i));
      // Ragt nur ein Eck ins Loch, fängt es dort in der Mitte an.
      k.an(this.loch, () => { lamelle(y, () => Z0, (yy) => lochrand(yy, -1), i, 1); lamelle(y, (yy) => lochrand(yy, 1), () => Z1, i, -1); });
    }
    this.rahmen();
    k.an(this.loch, () => {
      // Ruß und Kratzer rings um das Loch, und zwei Splitter, die noch an einem Zipfel hängen.
      for (const [dreh, x] of [[-R, MITTE - 0.13], [R, MITTE + 0.13]] as const) k.bei(lage(x, 0, 0, dreh), () => { for (const [z, y, b, hh] of [[ZM - 2.9, 7.6, 0.55, 1.7], [ZM + 2.9, 8.7, 0.7, 1.6], [ZM + 0.4, 11.0, 1.8, 0.45], [ZM - 0.6, 5.55, 2.0, 0.5]] as const) k.bei(lage(dreh < 0 ? z : -z, y, 0), () => k.fleck(FLECK.rund, b, hh, '#2a2438', 0.4, 0.4)); });
      for (const [z, y, w, l] of [[ZM - 1.35, 10.85, 0.5, 0.55], [ZM + 1.7, 10.6, -0.35, 0.6]] as const) k.bei(lage(MITTE + 0.12, y, z, R, 0.3, w), () => k.bei(lage(0, -l, 0), () => k.quader(0.3, l, 0.06, BLAU)));
    });
    // Für das Alien: der Rand, frei in der Luft, von beiden Seiten.
    k.an(this.rand, () => k.bei(lage(MITTE, 0, 0, -R), () => {
      const innen = lochumriss(16).map(([z, y]): P2 => [z, y]), aussen = innen.map(([z, y]): P2 => [ZM + (z - ZM) * 1.1, 8.3 + (y - 8.3) * 1.14]), blech: Anstrich = { farbe: '#86a4d4', muster: 'stift', linie: 1.6, licht: [0.25, 0.5] };
      k.blatt(aussen, blech, [innen]); k.blatt(aussen, blech, [innen], -0.02, true);
    }));
    this.gummi = k.gelenk('rolltor-gummi');
    k.an(this.gummi, () => {
      // Von Nord nach Süd in Scheiben: breiter als das Loch, und am breitesten ein Stück davor: So ist auch schräg von drinnen nirgends mehr Himmel.
      const [hoch, breit] = [2.95, 3.4], rosa: Anstrich = { farbe: '#ff8fbe', linie: 2, licht: [0.12, 0.2] };
      k.haut(Array.from({ length: 9 }, (_, i) => {
        const u = -1 + i / 4, q = Math.sqrt(Math.max(0, 1 - u * u)) + 0.001;
        return Array.from({ length: 14 }, (_, j) => { const w = (j / 14) * 2 * Math.PI, c = Math.cos(w); return [MITTE - 0.35 - (c > 0 ? 0.85 : 1.05) * c * q, LOCH.y + Math.sin(w) * hoch * q, LOCH.z + u * breit] as const; });
      }), rosa, 0.2);
      // Glanz auf beiden Seiten.
      for (const [dx, dreh, s] of [[-1.22, -R, -1], [0.72, R, 1]] as const) k.bei(lage(MITTE + dx, LOCH.y + 0.9, LOCH.z + s * 0.7, dreh), () => k.blatt(kreis(0.5, 10).map(([a, b]): P2 => [a * 1.3, b * 0.6]), { farbe: '#ffe3ef', linie: 0, licht: [0.3, 0.4] }));
    });
    // Abgerissene Lamellen, drinnen auf dem Boden und draußen im Gras.
    this.truemmer = k.gelenk('rolltor-truemmer');
    k.an(this.truemmer, () => {
      for (const [x, y, z, dreh, l] of [[60.9, 0.03, 53.6, 0.5, 1.7], [57.4, 0.03, 50.6, -0.9, 1.2], [62.2, 0.03, 56.4, 1.3, 0.9], [66.9, U, 52.6, 0.3, 2.0], [68.6, U, 49.6, -0.7, 1.4], [70.4, U, 53.2, 1.1, 1.1]] as const) k.bei(lage(x, y, z, dreh, 0, 0.05), () => k.quader(l, 0.07, 0.5, l > 1.5 ? HELL : BLAU));
      for (let i = 0; i < 12; i++) { const w = i * 2.4, r = 1.2 + (i % 5) * 0.9; k.bei(amBoden(61 + Math.cos(w) * r * 0.9, 0.05, 53 + Math.sin(w) * r, w), () => k.blatt([[-0.13, -0.08], [0.14, -0.05], [0.02, 0.15]], { ...(i % 2 ? BLAU : GRAU), linie: 1 })); }
    });
    k.an(boden, () => k.bei(amBoden(X - 1.1, 0.02, ZM, R), () => k.fleck(FLECK.kante, (Z1 - Z0) / 2, 0.8, '#2a2438', 0.2, 0.2)));
    this.stelle();
  }

  /** Schienen links und rechts, die Schwelle und oben der Kasten, in dem es aufgerollt wäre. */
  private rahmen(): void {
    const { k, fest, wand, oben } = this.h.garage, t = AUSSENWAND, m = X + t / 2;
    for (const z of [Z0 + 0.11, Z1 - 0.11]) {
      k.an(fest, () => k.bei(lage(m, U, z), () => k.quader(t + 0.24, SCHNITT - U, 0.22, STAHL)));
      k.an(wand, () => k.bei(lage(m, SCHNITT, z), () => k.quader(t + 0.24, O - SCHNITT, 0.22, STAHL)));
    }
    k.an(fest, () => {
      k.bei(lage(m, U - 0.12, ZM), () => k.quader(t + 0.3, 0.16, Z1 - Z0 - 0.04, GRAU));
      k.bei(lage(X - 0.03, U - 0.66, ZM, -R), () => warnstreifen(k, Z1 - Z0, 0.46));
    });
    k.an(oben, () => {
      k.bei(lage(X - 0.42, O - 0.1, ZM), () => k.stueck(() => { k.quader(0.86, 1.05, Z1 - Z0 + 0.5, papp('#756a9c', 1.6)); for (const z of [-3, 0, 3]) k.bei(lage(-0.44, 0.52, z, -R), () => k.blatt([[-0.12, -0.12], [0.12, -0.12], [0.12, 0.12], [-0.12, 0.12]], { farbe: '#4b4458', linie: 1 })); }));
      // Daneben hängt die Kette, mit der man es nie aufbekommen hat.
      k.bei(lage(X - 0.2, 0, Z1 + 0.24), () => { for (let y = 3.4; y < O; y += 0.34) k.bei(lage(0, y, 0, y * 5), () => k.schlauch([[0, 0, 0], [0.06, 0.12, 0], [0, 0.26, 0], [-0.06, 0.12, 0], [0, 0, 0]], 0.02, 4, papp(FARBE.senf, 0.8))); });
    });
  }

  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const b of [this.heil, this.loch, this.rand, this.gummi]) yield [b, SAEULE]; yield [this.truemmer, { ...SAEULE, weit: 9 }]; }
  *verborgen(tief: number): Generator<Bone> {
    if (tief >= 1) { yield this.heil; yield this.loch; }
    if (this.offen) yield this.heil; else { yield this.loch; yield this.rand; yield this.truemmer; }
    if (tief < 0.3) yield this.rand;
    if (!this.offen || !this.zu) yield this.gummi;
  }
  /** Ist das Loch da, und steckt Kaugummi darin? */
  setze(offen: boolean, zu: boolean): void { this.neuOffen = offen; this.neuZu = zu; }
  /** Liefert, ob sich die Liste des Verborgenen ändert. */
  aktualisieren(tief: number): boolean {
    this.stelle();
    const war = this.offen !== this.neuOffen || this.zu !== this.neuZu || this.tief !== tief > 0.3;
    this.offen = this.neuOffen;
    this.zu = this.neuZu;
    this.tief = tief > 0.3;
    return war;
  }
  /** Es klappt mit den hohen Wänden weg und auf. */
  private stelle(): void { for (const b of [this.heil, this.loch]) b.matrix.copy(this.h.garage.wand.matrix); }
}
