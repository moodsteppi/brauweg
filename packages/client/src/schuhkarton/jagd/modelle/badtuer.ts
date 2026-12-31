/**
 * Die Tür des Alien vom Wohnzimmer ins Bad: zwei Flügel, die in der Mitte wellig ineinandergreifen und auseinander in die doppelte Mauer fahren, sobald seine Hand
 * dort hindurchwill. Unten bleibt eine Schwelle stehen, gerade so hoch wie die abgeschnittene Wand in seiner Sicht. In der Schwelle und im linken Flügel darüber
 * ist ein rundes Loch, so groß wie ein Mensch: Da kommt man auch hindurch, wenn die Tür zu ist, nur sieht einen dort jeder.
 */
import type { Bone } from 'three';

import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADLOCHHOEHE, BADLOECHER, BADTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';

import { amBoden, FARBE, FLECK, klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { kasten, kreis, SCHNITT, type Haus } from './formen';
import { TUEROBEN } from './gartentueren';

const X = (BADTUER.von + BADTUER.bis) / 2, HALB = (BADTUER.bis - BADTUER.von) / 2, MITTE = (INNEN.z1 + BAD.z0) / 2, R = Math.PI / 2;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const LACK = papp('#4f9ea3', 1.5), FELD = papp('#8fcdc8', 1.1), RAHMEN = papp('#f4ead2', 1.3), TIEF = papp('#2f5f68', 1), GLAS: Anstrich = { farbe: '#d8f1f2', muster: 'papier', linie: 1.2, licht: [0.25, 0.6] };
/** Wie bei der Tür zur Garage: Sekunden bis auf oder zu, so weit schauen die Flügel dann noch heraus, so lange zittert sie nach. */
const DAUER = 0.45, REST = 0.12, NACH = 0.3;
const UNTEN = SCHNITT + 0.03, HOCH = TUEROBEN - SCHNITT - 0.06, DICK = 0.34, SPALT = 0.03;
/** Die Naht läuft in drei Wellen hinauf. Unten weicht sie nach rechts aus, sonst bliebe neben dem Loch nur ein Streifen stehen. */
const NAHT: readonly P2[] = Array.from({ length: 19 }, (_, i): P2 => { const y = (i / 18) * HOCH; return [0.42 * Math.cos((y / HOCH) * 3 * Math.PI), y]; });
/** Das Loch, von der Mitte der Tür aus. Es bleibt überall ein wenig außerhalb der Öffnung im Kern: Wo man Tür sieht, ist auch welche. */
const LOCH = { von: BADLOECHER[0].von - X - 0.03, bis: BADLOECHER[0].bis - X + 0.03, oben: BADLOCHHOEHE + 0.1 } as const;
const BOGEN: readonly P2[] = ((): P2[] => {
  const m = (LOCH.von + LOCH.bis) / 2, r = (LOCH.bis - LOCH.von) / 2, fuss = LOCH.oben - 0.4 - UNTEN;
  return [[LOCH.von, 0], ...Array.from({ length: 9 }, (_, i): P2 => { const w = Math.PI - (i / 8) * Math.PI; return [m + Math.cos(w) * r, fuss + Math.sin(w) * 0.4]; }), [LOCH.bis, 0]];
})();

export class Badtuer {
  private readonly fluegel: { bone: Bone; seite: -1 | 1 }[] = [];
  private offen = 0;
  private ziel = 0;
  private seit = Infinity;

  constructor(h: Haus, private readonly sanft = false) {
    const { k, wand, fest, boden } = h.badezimmer;
    for (const s of [-1, 1] as const) {
      const bone = k.gelenk(`badtuer-${s}`);
      this.fluegel.push({ bone, seite: s });
      k.an(bone, () => fluegel(k, s));
      // Der Schlitz in der Laibung, in den er fährt.
      k.an(wand, () => k.bei(lage(X + s * (HALB - 0.004), UNTEN, MITTE, -s * R), () => k.blatt([[-0.3, 0], [0.3, 0], [0.3, HOCH], [-0.3, HOCH]], TIEF)));
    }
    // Der Gang durch die Schwelle: zwei Wangen, darunter Kacheln, und ein heller Schein, damit man ihn von beiden Seiten findet.
    const dick = BAD.z0 - INNEN.z1, m = X + (LOCH.von + LOCH.bis) / 2, b = LOCH.bis - LOCH.von;
    k.an(fest, () => { for (const [x, z, dreh] of [[X + LOCH.von, BAD.z0, R], [X + LOCH.bis, INNEN.z1, -R]] as const) k.bei(lage(x, 0, z, dreh), () => k.blatt([[0, 0], [dick, 0], [dick, SCHNITT], [0, SCHNITT]], RAHMEN)); });
    k.an(boden, () => k.bei(amBoden(m, 0.014, MITTE), () => { k.blatt(kasten(b, dick + 0.1), { farbe: '#8fcdc8', muster: 'stift', linie: 1 }); for (const y of [-0.3, 0.3]) k.zug([[-b / 2, y], [b / 2, y]], '#4f9ea3', 2.4, 0.004); }));
    for (const [a, z, dreh] of [[h.wohnzimmer, INNEN.z1, Math.PI], [h.badezimmer, BAD.z0, 0]] as const) {
      const { k: c } = a, d = dreh ? -1 : 1, seiten = (u: number, o: number): void => { for (const s of [-1, 1]) c.bei(lage(s * (HALB + 0.16), u, 0.12), () => c.brett(0.32, o - u, 0.24, RAHMEN)); };
      c.bei(lage(X, 0, z, dreh), () => {
        // Neben dem Loch steht die Schwelle, davor liegen zwei Kacheln als Stufe für niemanden.
        const [l, r] = d > 0 ? [LOCH.von, LOCH.bis] : [-LOCH.bis, -LOCH.von];
        c.an(a.fest, () => {
          seiten(0, SCHNITT);
          for (const [x0, x1] of [[-HALB, l], [r, HALB]] as const) c.bei(lage((x0 + x1) / 2, 0, 0.05), () => { c.brett(x1 - x0, SCHNITT - 0.01, 0.1, LACK); c.bei(lage(0, SCHNITT / 2, 0.056), () => welle(c, x1 - x0 - 0.16)); });
        });
        c.an(a.wand, () => {
          seiten(SCHNITT, TUEROBEN);
          c.bei(lage(0, TUEROBEN - 0.2, 0.25), () => {
            c.brett(2 * (HALB + 0.32), 0.95, 0.5, RAHMEN);
            // Statt einer Klingel: Seifenblasen, die leuchten, solange es drinnen hell ist.
            for (const [x, y, g] of [[-1.7, 0.4, 0.16], [-1.05, 0.55, 0.24], [-0.2, 0.42, 0.3], [0.62, 0.55, 0.2], [1.2, 0.4, 0.27], [1.8, 0.56, 0.14]] as const) c.bei(lage(x, y, 0.256), () => { c.blatt(kreis(g, 14), { farbe: '#bfe8ea', linie: 1.2, licht: [0.3, 0.75] }); c.blatt(kreis(g * 0.24, 6).map(([p, q]): P2 => [p - g * 0.36, q + g * 0.36]), { farbe: '#ffffff', licht: [0.4, 0.9] }, [], 0.006); });
          });
        });
        c.an(a.boden, () => c.bei(amBoden((l + r) / 2, 0.02, 0.5), () => c.fleck(FLECK.schein, 1.1, 0.8, d > 0 ? '#ffd9a0' : '#a8ecf0', 0.22, 0.5)));
      });
    }
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { bone } of this.fluegel) yield [bone, { x: X, z: MITTE, weit: 2 * HALB, oben: TUEROBEN }]; }
  /** Für das Alien ist über dem Schnitt nichts, auch kein Flügel. */
  *verborgen(tief: number): Generator<Bone> { if (tief > 0.3) for (const f of this.fluegel) yield f.bone; }
  /** `auf`: Das Alien will hindurch oder ist drüben. */
  setze(auf: boolean): void { this.ziel = auf ? 1 : 0; }
  neu(): void { this.offen = this.ziel; this.seit = Infinity; this.stelle(); }
  aktualisieren(dt: number): void {
    if (this.offen !== this.ziel) { this.offen += klemme(this.ziel - this.offen, -dt / DAUER, dt / DAUER); this.seit = 0; } else if (this.seit < NACH) this.seit += dt; else return;
    this.stelle();
  }
  private stelle(): void {
    const o = this.offen, weit = o * o * (3 - 2 * o) * (HALB - REST), bebt = this.sanft || o > 0 || this.seit >= NACH ? 0 : 0.03 * Math.sin(this.seit * 90) * (1 - this.seit / NACH);
    for (const { bone, seite } of this.fluegel) bone.matrix.copy(lage(X + seite * (weit + Math.abs(bebt)), UNTEN, MITTE));
  }
}

/** Eine kleine Welle, `b` breit um die Mitte. */
function welle(k: Bastler, b: number): void {
  const n = Math.max(6, Math.round(b * 7));
  for (const [y, farbe] of [[0.12, '#f4ead2'], [-0.12, '#8fcdc8']] as const) k.zug(Array.from({ length: n + 1 }, (_, i): P2 => [-b / 2 + (i / n) * b, y + 0.09 * Math.sin((i / n) * b * 5)]), farbe, 7, 0.004);
}

/** Ein Flügel, von der Mitte der Tür aus: `s` nach rechts oder links. Im linken ist unten das Loch, und jeder hat eine Scheibe aus Milchglas in Tropfenform. */
function fluegel(k: Bastler, s: -1 | 1): void {
  const naht = NAHT.map(([x, y]): P2 => [x + s * SPALT, y]), rand = s * HALB, umriss: P2[] = s > 0 ? [[rand, 0], [rand, HOCH], ...[...naht].reverse()] : [[rand, HOCH], [rand, 0], ...BOGEN, ...naht];
  k.bei(lage(0, 0, DICK / 2), () => k.platte(umriss, DICK, LACK, LACK, RAHMEN));
  const tropfen = (g: number): P2[] => Array.from({ length: 20 }, (_, i): P2 => { const w = (i / 20) * 2 * Math.PI - R, spitz = Math.max(0, Math.sin(w)) ** 3; return [Math.cos(w) * g * (1 - 0.75 * spitz), Math.sin(w) * g + spitz * g * 0.85]; });
  for (const d of [1, -1]) k.bei(lage(0, 0, (d * DICK) / 2, d > 0 ? 0 : Math.PI), () => {
    const l = (p: readonly P2[]): P2[] => { const q = p.map(([x, y]): P2 => [x * d, y]); return d > 0 ? q : q.reverse(); };
    const innen = (y: number): number => 0.42 * Math.cos((y / HOCH) * 3 * Math.PI), feld = (u: number, o: number): void => {
      const n = 8, p: P2[] = [...Array.from({ length: n + 1 }, (_, i): P2 => { const y = u + ((o - u) * i) / n; return [innen(y) + s * 0.34, y]; }), [rand - s * 0.3, o], [rand - s * 0.3, u]];
      k.blatt(l(s > 0 ? [...p].reverse() : p), FELD, [], 0.012);
    };
    feld(1.35, 3.6); feld(7.35, HOCH - 0.4);
    k.bei(lage(d * s * 1.25, 5.2, 0.014), () => { k.blatt(tropfen(0.82), RAHMEN); k.blatt(tropfen(0.62), GLAS, [], 0.008); k.bogen(0, -0.05, 0.4, FARBE.weiss, 5, 2.6, 3.8, 6); });
    k.zug(l(NAHT.map(([x, y]): P2 => [x + s * 0.17, y])), '#f4ead2', 6, 0.014);
    if (s < 0) k.zug(l(BOGEN), '#f4ead2', 8, 0.016);
    // Der Griff: ein Fisch aus Messing.
    k.bei(lage(d * s * 0.95, 2.45, 0.03), () => { k.blatt([[-0.5, 0.24], [-0.28, 0], [-0.5, -0.24], [-0.1, -0.12], [0.24, -0.2], [0.56, 0], [0.24, 0.2], [-0.1, 0.12]].map(([x, y]): P2 => [x!, y!]), papp('#e9bb3c', 1.2)); k.blatt(kreis(0.045, 6).map(([x, y]): P2 => [x + 0.32, y + 0.05]), { farbe: FARBE.tinte }, [], 0.006); });
  });
}
