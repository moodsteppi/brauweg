/**
 * Die drei Stellen für einen Streich (STREICHE im Kern) und der Lichtschalter, an dem das Alien danach repariert: eine Schnur am
 * Lichtschalter, eine am Tellerregal und ein Ventil unter der Spüle. Über jeder schwebt ein Pfeil, solange sie bereit ist. Das wissen nur
 * die Menschen, also sieht ihn auch nur, wer einer ist.
 */
import { Matrix4, type Bone } from 'three';

import { STATIONEN, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { abteilBei, HOLZ, kasten, kreis, type Haus } from './formen';
import { RAUM } from './zimmer';

const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const R = Math.PI / 2, KUECHENZEILE = 63.44;
const PFEIL: readonly P2[] = [[0, -0.4], [0.36, 0.04], [0.14, 0.04], [0.14, 0.42], [-0.14, 0.42], [-0.14, 0.04], [-0.36, 0.04]];

/** Wo der Griff hängt und wohin er zeigt; der Pfeil schwebt darüber. */
interface Griff { x: number; y: number; z: number; dreh: number }
const GRIFFE: readonly Griff[] = [
  { x: 31.4, y: 1.5, z: RAUM.schlafzimmer.z0 + 0.32, dreh: 0 },
  { x: 19.8, y: 1.9, z: RAUM.wohnzimmer.z0 + 0.5, dreh: 0 },
  { x: KUECHENZEILE - 0.16, y: 1.1, z: 34.6, dreh: -R },
];
/** Eine Kordel mit Knauf, die von oben kommt; y = 0 ist, wo sie fest ist. */
function kordel(k: Bastler, lang: number): void {
  k.linie([0, 0, 0], [0, -lang, 0], 4, FARBE.creme);
  k.bei(lage(0, -lang - 0.1, 0), () => k.kugel(0.15, 8, { ...papp('#c65fa6', 1.4), licht: [0.25, 0.4] }));
}

/** Der Lichtschalter: an der Wand für die Menschen, und für das Alien von oben ein Kasten mit vier Schaltern am Boden, wie im Minispiel. */
function lichtschalter(h: Haus): void {
  const { k, boden, fest, oben } = h.schlafzimmer, { x, z } = STATIONEN.schalter, wand = RAUM.schlafzimmer.z0;
  k.an(oben, () => k.bei(lage(31.4, 1.5, wand + 0.08), () => {
    k.brett(1.2, 1.3, 0.16, papp(FARBE.creme, 1.6));
    k.bei(lage(0, 0.32, 0.16), () => k.brett(0.5, 0.72, 0.1, papp('#e9dcc0', 1.3)));
    k.bei(lage(0, 0.68, 0.2, 0, 0.35), () => k.brett(0.36, 0.34, 0.1, papp(FARBE.senf, 1.2)));
  }));
  k.an(fest, () => k.bei(lage(x - 1.2, 0, wand + 0.1), () => k.brett(0.34, 0.86, 0.2, papp(FARBE.creme, 1.2))));
  k.an(boden, () => {
    k.schlauch([[x - 1.2, 0.5, wand + 0.24], [x - 1.2, 0.08, wand + 0.5], [x - 1.5, 0.07, wand + 1.2], [x - 0.9, 0.07, z - 1.9]], 0.06, 5, papp(FARBE.tinte, 0.8));
    k.bei(amBoden(x, 0.13, z - 1.1), () => {
      k.platte(kasten(3.2, 1.5), 0.12, papp(FARBE.creme, 1.6), papp(FARBE.creme), { farbe: '#d9c79c', linie: 0 });
      for (let i = 0; i < 4; i++) {
        const mitte = (i - 1.5) * 0.76, an = i % 2 === 0;
        k.blatt(kasten(0.5, 1.02).map(([a, b]): P2 => [a + mitte, b]), papp('#e9dcc0', 1.3), [], 0.01);
        k.blatt(kasten(0.38, 0.44).map(([a, b]): P2 => [a + mitte, b + (an ? 0.24 : -0.24)]), papp(an ? '#7dbd63' : FARBE.terrakotta, 1.2), [], 0.02);
      }
    });
  });
}

interface Stelle { griff: Bone; pfeil: Bone; bereit: boolean; seit: number }
/** Sekunden, bis die Schnur wieder hängt oder das Ventil ausgedreht hat. */
const ZIEHT = 0.7;

export class Streichzeug {
  private readonly liste: Stelle[];
  private uhr = 0;

  constructor(h: Haus) {
    lichtschalter(h);
    this.liste = STREICHE.map(({ nr, x, z }) => {
      const { k, boden, oben } = abteilBei(h, x, z), griff = k.gelenk(`streich-griff-${nr}`), pfeil = k.gelenk(`streich-pfeil-${nr}`), g = GRIFFE[nr]!;
      k.an(boden, () => k.bei(amBoden(x, 0.034, z + (nr === 2 ? 0 : 0.25)), () => { k.blatt(kreis(0.62, 16), { farbe: '#efd3e6', muster: 'papier', linie: 1.4, linienfarbe: FARBE.pflaume }); k.bogen(0, 0, 0.48, '#c65fa6', 5); }));
      if (nr === 0) k.an(griff, () => kordel(k, 0.42));
      if (nr === 1) {
        // Sie hängt am unteren Brett, und daran klappert das Besteck.
        k.an(oben, () => k.linie([g.x, 3.9, g.z], [g.x, g.y, g.z], 4, FARBE.creme));
        k.an(griff, () => { kordel(k, 0.75); for (const [s, l] of [[-1, 0.5], [1, 0.38]] as const) k.bei(lage(s * 0.16, 0, 0, 0, 0, s * 0.12), () => { k.linie([0, 0, 0], [0, -0.16, 0], 1.6); k.bei(lage(0, -0.16 - l, 0.02), () => k.platte([[-0.03, 0.18], [0.03, 0.18], [0.03, l], [-0.03, l]], 0.02, papp('#c3cfd2', 1), papp('#c3cfd2'), papp('#c3cfd2'))); k.bei(lage(0, -0.1 - l, 0.02), () => k.platte(kreis(0.08, 8), 0.02, papp('#c3cfd2', 1), papp('#c3cfd2'), papp('#c3cfd2'))); }); });
      }
      if (nr === 2) {
        k.an(oben, () => k.bei(lage(KUECHENZEILE, 0, z, -R), () => { k.schlauch([[0, 0.05, 0.1], [0, 1.1, 0.1], [0, 1.9, 0.1], [0.7, 2.1, 0.1]], 0.1, 6, papp('#c3cfd2', 1.2)); k.bei(lage(0, 0.96, 0.1), () => k.brett(0.34, 0.28, 0.1, { ...HOLZ, farbe: FARBE.senf })); }));
        k.an(griff, () => { const rot: Anstrich = { ...papp('#c65fa6', 1.4), licht: [0.2, 0.35] }; k.platte(kreis(0.36, 14), 0.08, rot, rot, rot, [kreis(0.24, 12)]); for (const w of [0, R]) k.bei(lage(0, 0, 0, 0, 0, w), () => k.platte(kasten(0.52, 0.09), 0.06, rot, rot, rot)); });
      }
      k.an(pfeil, () => k.platte(PFEIL, 0.1, { ...papp('#c65fa6', 1.6), licht: [0.4, 0.6] }, { ...papp('#c65fa6', 1.6), licht: [0.4, 0.6] }, papp(FARBE.pflaume, 1)));
      return { griff, pfeil, bereit: false, seit: Infinity };
    });
    this.liste.forEach((_, nr) => this.stelle(nr));
  }

  /** Wie es in der Sicht der Menschen steht; das Alien bekommt hier nie eine bereite. */
  setze(alle: readonly { nr: number; bereit: boolean }[]): void { for (const [nr, s] of this.liste.entries()) s.bereit = alle.some((a) => a.nr === nr && a.bereit); }
  /** Eben hat jemand gezogen oder gedreht (Ereignis `streich`). */
  zieht(nr: number): void { const s = this.liste[nr]; if (s) s.seit = 0; }
  neu(): void { for (const s of this.liste) { s.seit = Infinity; s.bereit = false; } }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const [nr, s] of this.liste.entries()) for (const b of [s.griff, s.pfeil]) yield [b, { x: GRIFFE[nr]!.x, z: GRIFFE[nr]!.z, weit: 1, oben: 3.6 }]; }
  /** Von oben verdeckte der Griff nur: Das Alien repariert an der Station. */
  *verborgen(tief: number): Generator<Bone> { for (const s of this.liste) { if (tief >= 1) yield s.griff; if (!s.bereit || tief >= 1) yield s.pfeil; } }
  private war = '';
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    this.uhr += dt;
    this.liste.forEach((s, nr) => { s.seit += dt; this.stelle(nr); });
    const jetzt = this.liste.map((s) => (s.bereit ? 1 : 0)).join('');
    if (jetzt === this.war) return false;
    this.war = jetzt;
    return true;
  }
  private readonly m = new Matrix4();
  private stelle(nr: number): void {
    const { griff, pfeil, bereit, seit } = this.liste[nr]!, g = GRIFFE[nr]!, t = klemme(seit / ZIEHT), zug = Math.sin(Math.PI * Math.min(1, t * 1.6)) * (t < 0.625 ? 1 : 0);
    if (nr === 2) griff.matrix.copy(lage(g.x, g.y, g.z, g.dreh)).multiply(this.m.makeRotationZ(-4 * Math.PI * (1 - (1 - t) ** 2)));
    // Bereit schaukelt sie ein wenig, sonst hängt sie still.
    else griff.matrix.copy(lage(g.x, g.y - 0.24 * zug, g.z, g.dreh, 0, (bereit ? 0.09 * Math.sin(this.uhr * 2.4 + nr) : 0) + 0.25 * Math.sin(seit * 9) * Math.max(0, 1 - seit)));
    if (!bereit) { pfeil.matrix.makeScale(0, 0, 0); return; }
    pfeil.matrix.copy(lage(g.x - (nr === 2 ? 0.25 : 0), (nr === 2 ? 2.1 : g.y + 1.0) + 0.1 * Math.sin(this.uhr * 4), g.z + (nr === 2 ? 0 : 0.25), g.dreh + 0.5 * Math.sin(this.uhr * 1.7)));
  }
}
