/**
 * Die beiden Türen des Alien vom Wohnzimmer nach Süden, ins Bad und in den Heizraum: je zwei Flügel, die in der Mitte ineinandergreifen und auseinander in die doppelte Mauer fahren, sobald
 * seine Hand dort hindurchwill. Unten bleibt eine Schwelle stehen, gerade so hoch wie die abgeschnittene Wand in seiner Sicht. In der Schwelle und im linken Flügel darüber ist ein rundes
 * Loch, so groß wie ein Mensch: Da kommt man auch hindurch, wenn die Tür zu ist, nur sieht einen dort jeder.
 *
 * Wie sie sich bewegen, ist für beide gleich (`Schiebetuer`). Die fürs Bad ist türkis mit wellenförmiger Naht und Scheiben wie Tropfen, die vom Heizraum schweres Kupfer mit Nieten und Zacken.
 */
import type { Bone } from 'three';

import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADLOCHHOEHE, BADLOECHER, BADTUER, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';

import { amBoden, FARBE, FLECK, klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { kasten, kreis, SCHNITT, type Haus } from './formen';
import { TUEROBEN } from './gartentueren';

const MITTE = (INNEN.z1 + BAD.z0) / 2, R = Math.PI / 2;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
/** Wie bei der Tür zur Garage: Sekunden bis auf oder zu, so weit schauen die Flügel dann noch heraus, so lange zittert sie nach. */
const DAUER = 0.45, REST = 0.12, NACH = 0.3;
const UNTEN = SCHNITT + 0.03, HOCH = TUEROBEN - SCHNITT - 0.06, DICK = 0.34, SPALT = 0.03;

interface Bauplan {
  name: string;
  raum: 'badezimmer' | 'heizraum';
  tuer: { readonly von: number; readonly bis: number };
  loch: { readonly von: number; readonly bis: number };
  rahmen: Anstrich; tief: Anstrich; schwelle: Anstrich; kacheln: Anstrich; fugen: string;
  /** Der Schein am Loch, im Wohnzimmer und drüben. */
  schein: readonly [string, string];
  /** Von unten nach oben, von der Mitte aus. Unten weicht sie nach rechts aus, sonst bliebe neben dem Loch nur ein Streifen stehen. */
  naht: readonly P2[];
  /** Was auf einem Stück Schwelle ist, `b` breit um die Mitte. */
  zier: (k: Bastler, b: number) => void;
  /** Was auf dem Balken über der Tür ist. */
  sturz: (k: Bastler) => void;
  /** Was auf einer Seite eines Flügels ist, von der Mitte der Tür aus. `s`: welcher, `d`: von welcher Seite man ihn sieht, `l` dreht einen Umriss dorthin. */
  flaeche: (k: Bastler, s: -1 | 1, d: -1 | 1, l: (p: readonly P2[]) => P2[], halb: number) => void;
  lack: Anstrich;
  /** Farbe der Striche entlang der Naht und um das Loch. */
  strich: string;
}

const LACK = papp('#4f9ea3', 1.5), FELD = papp('#8fcdc8', 1.1), RAHMEN = papp('#f4ead2', 1.3), GLAS: Anstrich = { farbe: '#d8f1f2', muster: 'papier', linie: 1.2, licht: [0.25, 0.6] };
/** Eine Naht aus `n` Stücken, oben so weit neben der Mitte, wie `x` für ihren Anteil an der Höhe sagt. */
const naht = (n: number, x: (t: number) => number): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => [x(i / n), (i / n) * HOCH]);
const welligeNaht = (t: number): number => 0.42 * Math.cos(t * 3 * Math.PI);

/** Ins Bad: eine Naht wie drei Wellen, Scheiben aus Milchglas in Tropfenform und zwei Fische als Griffe. Statt einer Klingel Seifenblasen, die leuchten, solange es drinnen hell ist. */
const BADPLAN: Bauplan = {
  name: 'badtuer', raum: 'badezimmer', tuer: BADTUER, loch: BADLOECHER[0], rahmen: RAHMEN, tief: papp('#2f5f68', 1), lack: LACK, strich: '#f4ead2', schwelle: LACK, kacheln: { farbe: '#8fcdc8', muster: 'stift', linie: 1 }, fugen: '#4f9ea3', schein: ['#a8ecf0', '#ffd9a0'],
  naht: naht(18, welligeNaht),
  zier: (k, b) => {
    const n = Math.max(6, Math.round(b * 7));
    for (const [y, farbe] of [[0.12, '#f4ead2'], [-0.12, '#8fcdc8']] as const) k.zug(Array.from({ length: n + 1 }, (_, i): P2 => [-b / 2 + (i / n) * b, y + 0.09 * Math.sin((i / n) * b * 5)]), farbe, 7, 0.004);
  },
  sturz: (k) => { for (const [x, y, g] of [[-1.7, 0.4, 0.16], [-1.05, 0.55, 0.24], [-0.2, 0.42, 0.3], [0.62, 0.55, 0.2], [1.2, 0.4, 0.27], [1.8, 0.56, 0.14]] as const) k.bei(lage(x, y, 0.256), () => { k.blatt(kreis(g, 14), { farbe: '#bfe8ea', linie: 1.2, licht: [0.3, 0.75] }); k.blatt(kreis(g * 0.24, 6).map(([p, q]): P2 => [p - g * 0.36, q + g * 0.36]), { farbe: '#ffffff', licht: [0.4, 0.9] }, [], 0.006); }); },
  flaeche: (k, s, d, l, halb) => {
    const rand = s * halb, tropfen = (g: number): P2[] => Array.from({ length: 20 }, (_, i): P2 => { const w = (i / 20) * 2 * Math.PI - R, spitz = Math.max(0, Math.sin(w)) ** 3; return [Math.cos(w) * g * (1 - 0.75 * spitz), Math.sin(w) * g + spitz * g * 0.85]; });
    const feld = (u: number, o: number): void => {
      const n = 8, p: P2[] = [...Array.from({ length: n + 1 }, (_, i): P2 => { const y = u + ((o - u) * i) / n; return [welligeNaht(y / HOCH) + s * 0.34, y]; }), [rand - s * 0.3, o], [rand - s * 0.3, u]];
      k.blatt(l(s > 0 ? [...p].reverse() : p), FELD, [], 0.012);
    };
    feld(1.35, 3.6); feld(7.35, HOCH - 0.4);
    k.bei(lage(d * s * 1.25, 5.2, 0.014), () => { k.blatt(tropfen(0.82), RAHMEN); k.blatt(tropfen(0.62), GLAS, [], 0.008); k.bogen(0, -0.05, 0.4, FARBE.weiss, 5, 2.6, 3.8, 6); });
    // Der Griff: ein Fisch aus Messing.
    k.bei(lage(d * s * 0.95, 2.45, 0.03), () => { k.blatt([[-0.5, 0.24], [-0.28, 0], [-0.5, -0.24], [-0.1, -0.12], [0.24, -0.2], [0.56, 0], [0.24, 0.2], [-0.1, 0.12]].map(([x, y]): P2 => [x!, y!]), papp('#e9bb3c', 1.2)); k.blatt(kreis(0.045, 6).map(([x, y]): P2 => [x + 0.32, y + 0.05]), { farbe: FARBE.tinte }, [], 0.006); });
  },
};

const KUPFER = papp('#b9683f', 1.5), PLATTE = papp('#cf8457', 1.1), EISEN = papp('#5b5468', 1.3), NIETE = papp('#f0c49a', 0.7), GELB = '#e9bb3c';
const niete = (k: Bastler, x: number, y: number, r = 0.075): void => k.bei(lage(x, y, 0.02), () => k.blatt(kreis(r, 7), NIETE));
/** Die Naht vom Heizraum: eine Zacke wie ein Blitz nach der anderen, unten wie im Bad nach rechts. */
const zackigeNaht = (t: number): number => { const i = t * 8, j = Math.floor(i), a = j % 2 ? -0.3 : 0.4, b = j % 2 ? 0.4 : -0.3; return a + (b - a) * (i - j); };
/** In den Heizraum: genietetes Kupfer mit einem runden Fenster, hinter dem es glüht, und Warnstreifen. */
const HEIZPLAN: Bauplan = {
  name: 'heiztuer', raum: 'heizraum', tuer: HEIZTUER, loch: BADLOECHER[1], rahmen: EISEN, tief: papp('#3b3444', 1), lack: KUPFER, strich: GELB, schwelle: EISEN, kacheln: { farbe: '#a7a2b0', muster: 'stift', linie: 1 }, fugen: '#6d6780', schein: ['#ffb25a', '#ffd9a0'],
  naht: naht(8, zackigeNaht),
  zier: (k, b) => {
    const n = Math.max(2, Math.round(b / 0.42)), je = b / n, h = 0.3;
    for (let i = 0; i < n; i++) k.blatt([[i * je - b / 2 + je * 0.12, -h / 2], [i * je - b / 2 + je * 0.56, -h / 2], [i * je - b / 2 + je * 0.88, h / 2], [i * je - b / 2 + je * 0.44, h / 2]], { farbe: GELB, muster: 'papier' }, [], 0.004);
  },
  // Darüber steht, was dahinter ist: eine Flamme, und links und rechts eine Lampe, die leuchtet, solange der Kessel an ist.
  sturz: (k) => {
    k.bei(lage(0, 0.47, 0.256), () => { k.blatt(kreis(0.38, 18), { farbe: '#fbf4e0', linie: 1.4 }); k.blatt([[-0.2, -0.22], [0.2, -0.22], [0.24, 0], [0.1, 0.1], [0.05, 0.3], [-0.08, 0.1], [-0.24, 0.12]], { farbe: '#e8642f', licht: [0.5, 0.9], linie: 1 }, [], 0.008); k.blatt([[-0.09, -0.2], [0.1, -0.2], [0.1, -0.06], [0.01, 0.08], [-0.1, -0.02]], { farbe: '#ffd65a', licht: [0.6, 1] }, [], 0.014); });
    for (const s of [-1, 1]) k.bei(lage(s * 1.5, 0.47, 0.256), () => { k.blatt(kreis(0.24, 12), EISEN); k.blatt(kreis(0.16, 12), { farbe: '#ff9b3d', licht: [0.7, 1] }, [], 0.008); });
    for (const x of [-2.05, -0.85, 0.85, 2.05]) k.bei(lage(0, 0, 0.24), () => niete(k, x, 0.47));
  },
  flaeche: (k, s, d, l, halb) => {
    // Aufgesetzte Bleche, außen herum Nieten.
    const innen = 0.62, aussen = halb - 0.24;
    for (const [u, o] of [[2.05, 3.75], [6.9, HOCH - 0.45]] as const) {
      k.blatt(l([[Math.min(s * innen, s * aussen), u], [Math.max(s * innen, s * aussen), u], [Math.max(s * innen, s * aussen), o], [Math.min(s * innen, s * aussen), o]]), PLATTE, [], 0.012);
      const n = Math.round((o - u) / 0.55);
      for (const x of [innen + 0.13, aussen - 0.13]) for (let i = 0; i <= n; i++) niete(k, d * s * x, u + 0.16 + ((o - u - 0.32) * i) / n);
    }
    k.bei(lage(d * s * 1.15, 5.3, 0.014), () => {
      k.blatt(kreis(0.84, 24), EISEN); k.blatt(kreis(0.6, 20), { farbe: '#ff9b3d', licht: [0.55, 0.95], linie: 1.2 }, [], 0.008); k.blatt(kreis(0.36, 16), { farbe: '#ffd98a', licht: [0.7, 1] }, [], 0.012);
      for (const w of [0, R]) k.zug([[-Math.cos(w) * 0.6, -Math.sin(w) * 0.6], [Math.cos(w) * 0.6, Math.sin(w) * 0.6]], '#5b5468', 8, 0.018);
      for (let i = 0; i < 8; i++) niete(k, Math.cos((i + 0.5) * (Math.PI / 4)) * 0.72, Math.sin((i + 0.5) * (Math.PI / 4)) * 0.72, 0.055);
    });
    // Der Griff: ein Rad zum Drehen.
    k.bei(lage(d * s * 1.15, 2.9, 0.03), () => { k.blatt(kreis(0.44, 18), papp('#d9583f', 1.3), [kreis(0.3, 16)]); for (let i = 0; i < 3; i++) k.zug([[Math.cos(i * 1.047) * 0.34, Math.sin(i * 1.047) * 0.34], [-Math.cos(i * 1.047) * 0.34, -Math.sin(i * 1.047) * 0.34]], '#d9583f', 9, 0.002); k.blatt(kreis(0.11, 10), EISEN, [], 0.008); });
  },
};

class Schiebetuer {
  private readonly fluegel: { bone: Bone; seite: -1 | 1 }[] = [];
  private readonly x: number;
  private readonly halb: number;
  private offen = 0;
  /** Ganz zu: Dann sieht man nur noch durch das Loch unten. */
  get zu(): boolean { return this.offen < 0.002 && this.ziel === 0; }
  private ziel = 0;
  private seit = Infinity;

  constructor(h: Haus, plan: Bauplan, private readonly sanft: boolean) {
    const { tuer, rahmen } = plan, x = (tuer.von + tuer.bis) / 2, halb = (tuer.bis - tuer.von) / 2, { k, wand, fest, boden } = h[plan.raum];
    this.x = x; this.halb = halb;
    // Das Loch, von der Mitte der Tür aus. Es bleibt überall ein wenig außerhalb der Öffnung im Kern: Wo man Tür sieht, ist auch welche.
    const loch = { von: plan.loch.von - x - 0.03, bis: plan.loch.bis - x + 0.03, oben: BADLOCHHOEHE + 0.1 };
    const m = x + (loch.von + loch.bis) / 2, b = loch.bis - loch.von, fuss = loch.oben - 0.4 - UNTEN;
    const bogen: readonly P2[] = [[loch.von, 0], ...Array.from({ length: 9 }, (_, i): P2 => { const w = Math.PI - (i / 8) * Math.PI; return [(loch.von + loch.bis) / 2 + (Math.cos(w) * b) / 2, fuss + Math.sin(w) * 0.4]; }), [loch.bis, 0]];
    const dick = BAD.z0 - INNEN.z1;
    for (const s of [-1, 1] as const) {
      const bone = k.gelenk(`${plan.name}-${s}`);
      this.fluegel.push({ bone, seite: s });
      k.an(bone, () => fluegel(k, plan, s, halb, bogen));
      // Die Laibung, in die er fährt. So tief wie die Mauer: Davor und dahinter sähe man sonst neben dem Flügel durch sie hindurch ins Nachbarzimmer.
      k.an(wand, () => k.bei(lage(x + s * (halb - 0.004), UNTEN, MITTE, -s * R), () => k.blatt([[-dick / 2, 0], [dick / 2, 0], [dick / 2, HOCH], [-dick / 2, HOCH]], plan.tief)));
    }
    // Der Gang durch die Schwelle: zwei Wangen, darunter Kacheln, und ein heller Schein, damit man ihn von beiden Seiten findet.
    k.an(fest, () => { for (const [wo, z, dreh] of [[x + loch.von, BAD.z0, R], [x + loch.bis, INNEN.z1, -R]] as const) k.bei(lage(wo, 0, z, dreh), () => k.blatt([[0, 0], [dick, 0], [dick, SCHNITT], [0, SCHNITT]], rahmen)); });
    // Oben ist sie zu: Löst sich die Wand darüber vor der Kamera auf, schaute man sonst zwischen ihre beiden Bretter ins Hohle.
    k.an(fest, () => { for (const [x0, x1] of [[-halb, loch.von], [loch.bis, halb]] as const) if (x1 - x0 > 0.04) k.bei(amBoden(x + (x0 + x1) / 2, SCHNITT - 0.016, MITTE), () => k.blatt(kasten(x1 - x0, dick), plan.schwelle)); });
    k.an(boden, () => k.bei(amBoden(m, 0.014, MITTE), () => { k.blatt(kasten(b, dick + 0.1), plan.kacheln); for (const y of [-0.3, 0.3]) k.zug([[-b / 2, y], [b / 2, y]], plan.fugen, 2.4, 0.004); }));
    for (const [a, z, dreh] of [[h.wohnzimmer, INNEN.z1, Math.PI], [h[plan.raum], BAD.z0, 0]] as const) {
      const { k: c } = a, d = dreh ? -1 : 1, seiten = (u: number, o: number): void => { for (const s of [-1, 1]) c.bei(lage(s * (halb + 0.16), u, 0.12), () => c.brett(0.32, o - u, 0.24, rahmen)); };
      c.bei(lage(x, 0, z, dreh), () => {
        // Neben dem Loch steht die Schwelle, davor liegen zwei Kacheln als Stufe für niemanden.
        const [l, r] = d > 0 ? [loch.von, loch.bis] : [-loch.bis, -loch.von];
        c.an(a.fest, () => {
          seiten(0, SCHNITT);
          for (const [x0, x1] of [[-halb, l], [r, halb]] as const) if (x1 - x0 > 0.04) c.bei(lage((x0 + x1) / 2, 0, 0.05), () => { c.brett(x1 - x0, SCHNITT - 0.01, 0.1, plan.schwelle); c.bei(lage(0, SCHNITT / 2, 0.056), () => plan.zier(c, x1 - x0 - 0.16)); });
        });
        c.an(a.wand, () => {
          seiten(SCHNITT, TUEROBEN);
          c.bei(lage(0, TUEROBEN - 0.2, 0.25), () => { c.brett(2 * (halb + 0.32), 0.95, 0.5, rahmen); plan.sturz(c); });
        });
        c.an(a.boden, () => c.bei(amBoden((l + r) / 2, 0.02, 0.5), () => c.fleck(FLECK.schein, 1.1, 0.8, plan.schein[d > 0 ? 1 : 0], 0.22, 0.5)));
      });
    }
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { bone } of this.fluegel) yield [bone, { x: this.x, z: MITTE, weit: 2 * this.halb, oben: TUEROBEN }]; }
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
    const o = this.offen, weit = o * o * (3 - 2 * o) * (this.halb - REST), bebt = this.sanft || o > 0 || this.seit >= NACH ? 0 : 0.03 * Math.sin(this.seit * 90) * (1 - this.seit / NACH);
    for (const { bone, seite } of this.fluegel) bone.matrix.copy(lage(this.x + seite * (weit + Math.abs(bebt)), UNTEN, MITTE));
  }
}
export class Badtuer extends Schiebetuer { constructor(h: Haus, sanft = false) { super(h, BADPLAN, sanft); } }
export class Heiztuer extends Schiebetuer { constructor(h: Haus, sanft = false) { super(h, HEIZPLAN, sanft); } }

/** Ein Flügel, von der Mitte der Tür aus: `s` nach rechts oder links. Im linken ist unten das Loch. */
function fluegel(k: Bastler, plan: Bauplan, s: -1 | 1, halb: number, bogen: readonly P2[]): void {
  const innen = plan.naht.map(([x, y]): P2 => [x + s * SPALT, y]), rand = s * halb, umriss: P2[] = s > 0 ? [[rand, 0], [rand, HOCH], ...[...innen].reverse()] : [[rand, HOCH], [rand, 0], ...bogen, ...innen];
  k.bei(lage(0, 0, DICK / 2), () => k.platte(umriss, DICK, plan.lack, plan.lack, plan.rahmen));
  for (const d of [1, -1] as const) k.bei(lage(0, 0, (d * DICK) / 2, d > 0 ? 0 : Math.PI), () => {
    const l = (p: readonly P2[]): P2[] => { const q = p.map(([x, y]): P2 => [x * d, y]); return d > 0 ? q : q.reverse(); };
    plan.flaeche(k, s, d, l, halb);
    k.zug(l(plan.naht.map(([x, y]): P2 => [x + s * 0.17, y])), plan.strich, 6, 0.014);
    if (s < 0) k.zug(l(bogen), plan.strich, 8, 0.016);
  });
}
