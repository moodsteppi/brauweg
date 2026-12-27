/** Alles, wodurch man geht und das auf- und zugeht: fünf Kriechgänge und die vier Wege nach draußen samt ihren Schlössern. */
import { Matrix4, type Bone } from 'three';

import { DURCHGAENGE, INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, Bastler, FARBE, FLECK, klemme, lage, schnitt, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { abteilBei, AUSSENWAND, HOLZ, kasten, kreis, LEISTE, SCHNITT, type Abteil, type Haus, type Zufall } from './formen';
import { istWeg, Schlossreihe } from './schloesser';

type D = (typeof DURCHGAENGE)[number];
export const BRETTER = DURCHGAENGE.filter((d) => d.art === 'brett');
const einzig = (art: D['art']): D => DURCHGAENGE.find((d) => d.art === art)!;
export const KLAPPE = einzig('klappe'), FENSTER = einzig('fenster'), LUKE = einzig('luke'), GITTER = einzig('gitter');
/** Breite der Öffnungen und beim Fenster die Höhe von Brett und Oberkante. */
export const KLAPPENBREITE = 1.1, GITTERBREITE = 1.2;
export const SCHEIBE = { breite: 2.1, unten: 1.3, oben: 2.7 } as const;
/** Mehr Riegel hat kein Ausgang (JE_ZAHL). */
const RIEGEL = 4;
const R = Math.PI / 2, HALB = AUSSENWAND / 2;

/** Grüner Klebezettel auf dem Boden, der Pfeil zeigt zum Durchgang. Bei `dreh` = 0 zeigt er nach −z. */
export function zettel(k: Bastler, x: number, z: number, dreh: number, zufall: Zufall): void {
  k.bei(amBoden(x, 0.03, z, dreh + (zufall() - 0.5) * 0.14), () => {
    k.blatt(schnitt(-0.4, -0.4, 0.4, 0.4, zufall, 0.02), { farbe: FARBE.blattgruen, muster: 'papier', linie: 1 });
    k.zug([[0, -0.25], [0, 0.25]], FARBE.tinte, 4.4, 0.008);
    k.zug([[-0.2, 0.05], [0, 0.27], [0.2, 0.05]], FARBE.tinte, 4.4, 0.008);
  });
}
/** Schild über einem Ausgang nach draußen, von beiden Seiten zu lesen: ein Männchen, das läuft. Groß, denn man sucht es quer durchs Haus. */
function fluchtschild(k: Bastler, x: number, y: number, z: number, dreh: number): void {
  k.bei(lage(x, y, z, dreh), () => {
    const g = 1.5;
    k.quader(1.3 * g, 0.62 * g, 0.06, { farbe: FARBE.laub, muster: 'stift', linie: 1.3, licht: [0.25, 0.3] });
    const zug = (punkte: P2[], breite: number): void => k.zug(punkte.map(([a, b]): P2 => [a * g, b * g]), FARBE.creme, breite);
    for (const s of [1, -1]) k.bei(lage(0, 0.31 * g, s * 0.036, s > 0 ? 0 : Math.PI), () => {
      k.bogen(-0.2 * g, 0.17 * g, 0.06 * g, FARBE.creme, 6, 0, 7, 8);
      zug([[-0.24, 0.08], [-0.3, -0.06], [-0.42, -0.2]], 6);
      zug([[-0.3, -0.06], [-0.16, -0.1], [-0.14, -0.22]], 6);
      zug([[-0.4, 0.02], [-0.24, 0.06], [-0.1, -0.01]], 6);
      zug([[0.06, 0], [0.42, 0]], 7);
      zug([[0.28, 0.13], [0.44, 0], [0.28, -0.13]], 7);
    });
  });
}
/** Rotes Klebeband über Kreuz: Hier geht es diese Runde nicht. Zeichenebene, Mitte im Ursprung. */
function kreuz(k: Bastler, b: number, h: number): void {
  const l = Math.hypot(b, h), w = Math.atan2(h, b);
  for (const s of [1, -1]) k.streifen(0, 0, l, 0.2, s * w, 0.02 + s * 0.004, FARBE.terrakotta);
}
/** Eine Klappe im Boden. Das Loch ist nur gemalt: Wer hindurchkriecht, für den löst sich der Boden ohnehin auf. */
const grube = (k: Bastler, x: number, zz: number, b: number, t: number): void => k.bei(amBoden(x, 0.026, zz), () => {
  k.blatt(kasten(b, t), { farbe: '#2a1f1d', linie: 1.6 });
  k.blatt([[-b / 2, t / 2 - 0.2], [b / 2, t / 2 - 0.2], [b / 2, t / 2], [-b / 2, t / 2]], { farbe: FARBE.holzTief, muster: 'dielen', linie: 0.8 }, [], 0.004);
});

/** Sekunden, bis eine Klappe ganz offen steht, und wie lange der Balken fällt. */
const OEFFNEN = 0.35, BALKENFALL = 0.5;
/** So weit (m) um das Ende eines Weges reicht alles, was dazugehört: die Tür, die aufschwingt, der Zettel am Boden, das Fluchtschild. */
const WEGBEREICH = 3.6;
/** Knochen eines Durchgangs. `teile` bewegen sich, `frei` ist zu sehen, wenn hier etwas geht, `sperre`, wenn nicht. */
interface Weg { teile: Bone[]; frei: Bone[]; sperre: Bone[]; balken: Bone | null; reihe: Schlossreihe | null; offen: number; ziel: number; gefallen: number; zustand: DurchgangSicht['zustand'] | null }

export class Ausgaenge {
  private readonly wege: Weg[];
  private geaendert = true;

  constructor(h: Haus, z: Zufall) {
    this.wege = DURCHGAENGE.map((d) => {
      // Jedes Ende gehört dem Zimmer, in dem es liegt, das äußere dem Garten.
      const enden = [d.a, d.b].map((p) => abteilBei(h, p.x, p.z)), innen = enden[0]!.k;
      const je = (was: string): Bone[] => enden.map(({ k }, i) => k.gelenk(`${was}-${d.nr}-${i}`));
      return {
        teile: d.unten ? je('teil') : [innen.gelenk(`teil-${d.nr}-0`)], frei: je('frei'), sperre: je('sperre'), balken: d.hinaus ? innen.gelenk(`balken-${d.nr}`) : null, reihe: null,
        offen: 0, ziel: 0, gefallen: 0, zustand: null,
      };
    });
    for (const d of BRETTER) this.kriechgang(h, d, z);
    this.haustuerklappe(h, z);
    this.fenster(h, z);
    this.luke(h, z);
    this.gitter(h, z);
    this.wege.forEach((_, nr) => this.stelle(nr));
  }
  /** Was sich bewegt oder kommt und geht, bleibt an seinem Ende des Weges; Balken und Schlösser hängen innen. */
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const [nr, w] of this.wege.entries()) for (const [i, { x, z }] of [DURCHGAENGE[nr]!.a, DURCHGAENGE[nr]!.b].entries()) {
      for (const b of [w.teile[i], w.frei[i], w.sperre[i], ...(i ? [] : [w.balken, ...(w.reihe?.gelenke ?? [])])]) if (b) yield [b, { x, z, weit: WEGBEREICH, oben: 6 }];
    }
  }
  /** Kreuze, Zettel, Balken und Schlösser, die es gerade nicht gibt. */
  *verborgen(): Generator<Bone> { for (const w of this.wege) for (const b of [...w.frei, ...w.sperre, ...(w.balken ? [w.balken] : []), ...(w.reihe?.gelenke ?? [])]) if (istWeg(b)) yield b; }

  private kriechgang(h: Haus, d: D, z: Zufall): void {
    const w = this.wege[d.nr]!, geheim = d.nr % 2 === 1;
    for (const [i, p] of [d.a, d.b].entries()) {
      const { k, fest } = abteilBei(h, p.x, p.z);
      k.an(fest, () => grube(k, p.x, p.z, 1.7, 0.95));
      k.an(w.teile[i]!, () => {
        for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.24), () => k.quader(1.8, 0.07, 0.46, { ...HOLZ, farbe: geheim ? '#c98f7a' : '#e8c894' }));
        for (const x of [-0.75, 0.75]) for (const s of [-1, 1]) k.bei(amBoden(x, 0.076, s * 0.24), () => k.blatt(kreis(0.05, 6), { farbe: '#6b6f73', linie: 0.7 }));
      });
      k.an(w.frei[i]!, () => zettel(k, p.x, p.z - 1.15, Math.PI, z));
      k.an(w.sperre[i]!, () => k.bei(amBoden(p.x, 0.1, p.z), () => kreuz(k, 1.9, 0.9)));
    }
  }

  /** Balken quer davor, daran die Schlösser. `wo`: x am Balken entlang, z zum Betrachter. */
  private verriegle({ k }: Abteil, d: D, wo: Matrix4, breite: number): void {
    const w = this.wege[d.nr]!;
    k.an(w.balken!, () => k.bei(wo, () => {
      k.bei(lage(0, -0.08, -0.07), () => k.quader(breite, 0.16, 0.08, { ...HOLZ, farbe: '#a86f43', linie: 1.2 }));
      for (const s of [-1, 1]) k.bei(lage(s * (breite / 2 - 0.12), 0, -0.02), () => k.blatt(kreis(0.05, 7), { farbe: '#6b6f73', linie: 0.8 }));
    }));
    w.reihe = new Schlossreihe(k, `ausgang-${d.nr}`, wo.clone().multiply(lage(0, 0.02, 0.05)), RIEGEL, 0.44, 1.15);
  }

  /** Die Haustür des Alien. Unten darin ist die Katzenklappe, und nur die geht auf. */
  private haustuerklappe(h: Haus, z: Zufall): void {
    const w = this.wege[KLAPPE.nr]!, { x } = KLAPPE.a, { k, fest, wand } = h.werkstatt, halb = KLAPPENBREITE / 2 + 0.03, tuer: Anstrich = { farbe: '#4f8a97', muster: 'tischholz', gross: 0.6, linie: 1.4 };
    k.bei(lage(x, 0, INNEN.z0 + 0.03), () => {
      k.an(fest, () => {
        for (const s of [-1, 1]) { k.blatt(s < 0 ? [[-2.4, 0], [-halb, 0], [-halb, SCHNITT], [-2.4, SCHNITT]] : [[halb, 0], [2.4, 0], [2.4, SCHNITT], [halb, SCHNITT]], tuer); k.bei(lage(s * 2.7, 0, 0.06), () => k.brett(0.6, SCHNITT, 0.2, { ...LEISTE, linie: 1.3 })); }
        k.zug([[-halb, 0], [-halb, SCHNITT], [halb, SCHNITT], [halb, 0]], FARBE.creme, 5, 0.02);
      });
      k.an(wand, () => {
        k.blatt([[-2.4, SCHNITT], [2.4, SCHNITT], [2.4, 9.4], [-2.4, 9.4]], tuer);
        for (const s of [-1, 1]) { k.bei(lage(s * 2.7, SCHNITT, 0.06), () => k.brett(0.6, 9.2 - SCHNITT, 0.2, { ...LEISTE, linie: 1.3 })); for (const [y, hh] of [[1.6, 2.6], [5.4, 3.2]] as const) k.bei(lage(s * 1.1, y + hh / 2, 0.01), () => k.zug(kasten(1.6, hh), FARBE.tinte, 1.6, 0, true)); }
        k.bei(lage(0, 9.2, 0.06), () => k.brett(6, 0.7, 0.24, { ...LEISTE, linie: 1.3 }));
        k.bei(lage(1.9, 4.8, 0.3), () => k.kugel(0.32, 9, { farbe: FARBE.senf, muster: 'stift' }));
        k.bei(lage(1.9, 4.2, 0.012), () => { k.blatt(kreis(0.12, 8), { farbe: FARBE.tinte }); k.blatt([[-0.06, -0.34], [0.06, -0.34], [0.05, 0], [-0.05, 0]], { farbe: FARBE.tinte }); });
      });
    });
    k.an(w.teile[0]!, () => k.bei(lage(0, -SCHNITT + 0.04, 0), () => {
      k.quader(KLAPPENBREITE - 0.06, SCHNITT - 0.06, 0.07, { farbe: FARBE.senf, muster: 'stift', linie: 1.3 });
      for (const s of [1, -1]) k.bei(lage(0, 0.42, s * 0.042, s > 0 ? 0 : Math.PI), () => {
        // Pfote.
        k.blatt(kreis(0.13, 9), { farbe: FARBE.tinte });
        for (const v of [-0.75, -0.25, 0.25, 0.75]) k.bei(lage(Math.sin(v) * 0.24, 0.02 + Math.cos(v) * 0.2, 0), () => k.blatt(kreis(0.055, 7), { farbe: FARBE.tinte }));
      });
    }));
    this.verriegle(h.werkstatt, KLAPPE, lage(x, 0.72, INNEN.z0 + 0.24), 2.1);
    k.an(w.frei[0]!, () => { fluchtschild(k, x, 2.68, INNEN.z0 + 0.16, 0); zettel(k, x, KLAPPE.a.z + 0.95, 0, z); });
    k.an(w.sperre[0]!, () => k.bei(lage(x, SCHNITT / 2, INNEN.z0 + 0.14), () => kreuz(k, 1.4, 0.8)));
    const { k: g } = h.garten;
    g.an(w.sperre[1]!, () => g.bei(lage(x, SCHNITT / 2, INNEN.z0 - AUSSENWAND - 0.04, Math.PI), () => kreuz(g, 1.4, 0.8)));
  }

  /** Die untere Scheibe des großen Küchenfensters, über der Kommode. Der Rahmen bleibt auch für das Alien stehen, sonst sähe es den Ausgang nicht. */
  private fenster(h: Haus, z: Zufall): void {
    const w = this.wege[FENSTER.nr]!, { breite, unten, oben } = SCHEIBE, fx = INNEN.x1 + HALB, fz = FENSTER.a.z, { k, fest, oben: hoch } = h.kueche;
    k.an(fest, () => {
      for (const s of [-1, 1]) k.bei(lage(fx, SCHNITT, fz + s * (breite / 2)), () => k.quader(AUSSENWAND + 0.1, oben - SCHNITT + 0.06, 0.12, { ...LEISTE, linie: 1.1 }));
      for (const y of [unten - 0.08, oben]) k.bei(lage(fx, y, fz), () => k.quader(AUSSENWAND + 0.16, 0.1, breite + 0.1, { ...LEISTE, linie: 1.1 }));
    });
    // Darüber der Rest des Fensters, zum Himmel hin.
    k.an(hoch, () => k.bei(lage(INNEN.x1 - 0.03, 6.4, fz, -R), () => {
      k.blatt(kasten(4.6, 6.6), { farbe: '#bfe0ea', licht: [0.35, 0.1], linie: 1.3 });
      for (const [x, y, g] of [[-1, 1.6, 1], [0.9, 0.3, 0.8]] as const) for (const [dx, r] of [[-0.5, 0.34], [0, 0.5], [0.5, 0.32]] as const) k.bei(lage(x + dx * g, y, 0.006), () => k.blatt(kreis(r * g, 10), { farbe: FARBE.creme, licht: [0.3, 0.05] }));
      for (const x of [-2.4, 0, 2.4]) k.bei(lage(x, -3.4, 0.08), () => k.brett(x ? 0.4 : 0.24, 6.8, 0.2, { ...LEISTE, linie: 1.3 }));
      for (const y of [-3.5, 0, 3.2]) k.bei(lage(0, y, 0.08), () => k.brett(5.2, y ? 0.4 : 0.24, 0.22, { ...LEISTE, linie: 1.3 }));
    }));
    k.an(w.teile[0]!, () => {
      // Von der Angel nach rechts; die Scheibe ist ein Glanz, echte Durchsicht kostete einen vierten Zeichenaufruf.
      const b = breite - 0.14, hh = oben - unten - 0.04, holz: Anstrich = { ...LEISTE, farbe: '#f3e3bf', linie: 1.1 };
      for (const y of [0, hh - 0.1]) k.bei(lage(b / 2, y, 0), () => k.quader(b, 0.1, 0.09, holz));
      for (const x of [0.05, b / 2, b - 0.05]) k.bei(lage(x, 0, 0), () => k.quader(0.09, hh, 0.09, holz));
      k.bei(lage(b / 2, hh / 2, 0), () => { for (const [x, br] of [[-0.6, 0.16], [0.2, 0.09], [0.75, 0.2]] as const) k.bei(lage(x, 0, 0), () => k.fleck(FLECK.schein, br, hh * 0.45, '#ffffff', 0.4, 0.3, 0.25)); });
    });
    this.verriegle(h.kueche, FENSTER, lage(INNEN.x1 - 0.12, unten + 0.62, fz, -R), 2.3);
    k.an(w.frei[0]!, () => { fluchtschild(k, INNEN.x1 - 0.3, oben + 0.5, fz, -R); zettel(k, INNEN.x1 - 2.4, fz, -R, z); });
    k.an(w.sperre[0]!, () => k.bei(lage(INNEN.x1 - 0.02, (unten + oben) / 2, fz, -R), () => kreuz(k, 2.2, 1.4)));
    const { k: g } = h.garten;
    g.an(w.sperre[1]!, () => g.bei(lage(INNEN.x1 + AUSSENWAND + 0.02, (unten + oben) / 2, fz, R), () => kreuz(g, 2.2, 1.4)));
  }

  /** Kellerluke im Schlafzimmer und die Klappe draußen, zu der sie führt. */
  private luke(h: Haus, z: Zufall): void {
    const w = this.wege[LUKE.nr]!;
    for (const [i, p] of [LUKE.a, LUKE.b].entries()) {
      const { k, fest } = abteilBei(h, p.x, p.z);
      k.an(fest, () => grube(k, p.x, p.z, 1.6, 1.6));
      k.an(w.teile[i]!, () => k.bei(lage(0.86, 0, 0), () => {
        k.quader(1.72, 0.1, 1.72, { farbe: i ? FARBE.laub : FARBE.terrakotta, muster: 'dielen', linie: 1.3 });
        for (const zz of [-0.6, 0.6]) k.bei(lage(0, 0.1, zz), () => k.quader(1.6, 0.05, 0.2, { ...HOLZ, linie: 0.9 }));
      }));
      k.an(w.sperre[i]!, () => k.bei(amBoden(p.x, 0.17, p.z), () => kreuz(k, 1.8, 1.8)));
    }
    // Hier liegt der Balken auf der Klappe, und die Schlösser zeigen nach oben.
    this.verriegle(h.schlafzimmer, LUKE, lage(LUKE.a.x, 0.22, LUKE.a.z - 0.12, 0, -R), 2.2);
    const { k } = h.schlafzimmer;
    k.an(w.frei[0]!, () => { fluchtschild(k, INNEN.x0 + 0.12, 2.1, LUKE.a.z, R); zettel(k, LUKE.a.x, LUKE.a.z + 1.45, 0, z); });
  }

  /** Lüftungsgitter im Wohnzimmer, gleich beim Sofa. */
  private gitter(h: Haus, z: Zufall): void {
    const w = this.wege[GITTER.nr]!, gz = GITTER.a.z, b = GITTERBREITE, { k, fest } = h.wohnzimmer;
    k.an(fest, () => k.bei(lage(INNEN.x0 + 0.03, 0, gz, R), () => { for (const s of [-1, 1]) k.bei(lage(s * (b / 2 + 0.12), 0, 0.03), () => k.brett(0.24, SCHNITT, 0.12, { farbe: '#8d9da1', muster: 'stift', linie: 1.1 })); }));
    k.an(w.teile[0]!, () => {
      const stahl: Anstrich = { farbe: '#aebcbf', muster: 'stift', linie: 1.1 };
      for (const y of [0.03, SCHNITT - 0.13]) k.bei(lage(b / 2, y, 0), () => k.quader(b - 0.04, 0.1, 0.08, stahl));
      for (const x of [0.07, b - 0.07]) k.bei(lage(x, 0.03, 0), () => k.quader(0.1, SCHNITT - 0.08, 0.08, stahl));
      for (let i = 1; i < 5; i++) k.bei(lage(b / 2, 0.03 + i * 0.145, 0, 0, 0.5), () => k.quader(b - 0.2, 0.05, 0.1, stahl));
    });
    this.verriegle(h.wohnzimmer, GITTER, lage(INNEN.x0 + 0.18, 0.72, gz, R), 2.1);
    k.an(w.frei[0]!, () => { fluchtschild(k, INNEN.x0 + 0.12, 1.7, gz, R); zettel(k, GITTER.a.x + 0.95, gz, R, z); });
    k.an(w.sperre[0]!, () => k.bei(lage(INNEN.x0 + 0.14, SCHNITT / 2, gz, R), () => kreuz(k, 1.4, 0.8)));
    const { k: g } = h.garten;
    g.an(w.sperre[1]!, () => g.bei(lage(INNEN.x0 - AUSSENWAND - 0.04, SCHNITT / 2, gz, -R), () => kreuz(g, 1.4, 0.8)));
  }

  // -------------------------------------------------------------- Bewegung

  neu(): void { for (const w of this.wege) { w.zustand = null; w.reihe?.neu(); } }
  setze(alle: readonly DurchgangSicht[]): void {
    for (const d of alle) {
      const w = this.wege[d.nr];
      if (!w) continue;
      w.reihe?.setze(d.zustand === 'zu' ? 0 : d.riegel, d.zustand === 'offen' ? d.riegel : d.auf, d.fortschritt);
      if (d.zustand === w.zustand) continue;
      w.ziel = d.zustand === 'offen' ? 1 : 0;
      if (w.zustand === null) { w.offen = w.ziel; w.gefallen = d.zustand === 'verriegelt' ? 0 : 1; }
      w.zustand = d.zustand;
      this.geaendert = true;
      this.stelle(d.nr);
    }
  }
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    let neu = this.geaendert;
    this.geaendert = false;
    this.wege.forEach((w, nr) => {
      if (w.reihe?.aktualisieren(dt)) neu = true;
      const liegt = w.zustand === 'verriegelt' ? 0 : 1;
      if (w.offen === w.ziel && w.gefallen === liegt) return;
      neu = true;
      w.gefallen = liegt ? Math.min(1, w.gefallen + dt / BALKENFALL) : 0;
      // Erst fällt der Balken, dann geht es auf.
      if (w.balken === null || w.gefallen > 0.5 || w.ziel === 0) w.offen += klemme(w.ziel - w.offen, -dt / OEFFNEN, dt / OEFFNEN);
      this.stelle(nr);
    });
    return neu;
  }
  private stelle(nr: number): void {
    const w = this.wege[nr]!, o = w.offen * w.offen * (3 - 2 * w.offen), da = (b: Bone, an: boolean): void => { if (an) b.matrix.identity(); else b.matrix.makeScale(0, 0, 0); };
    for (const b of w.frei) da(b, w.zustand !== 'zu');
    for (const b of w.sperre) da(b, w.zustand === 'zu');
    if (w.balken) { if (w.gefallen >= 1) w.balken.matrix.makeScale(0, 0, 0); else w.balken.matrix.makeTranslation(0, -1.2 * w.gefallen * w.gefallen, 0); }
    const setze = (i: number, m: Matrix4): void => { w.teile[i]!.matrix.copy(m); };
    const d = DURCHGAENGE[nr]!;
    switch (d.art) {
      case 'brett': for (const [i, p] of [d.a, d.b].entries()) setze(i, lage(p.x + o * 0.35, 0.03 + o * 0.05, p.z + o * 0.72, o * 0.34, o * 0.04)); break;
      case 'klappe': setze(0, lage(KLAPPE.a.x, SCHNITT - 0.04, INNEN.z0 - HALB, 0, o * 1.15)); break;
      case 'fenster': setze(0, lage(INNEN.x1 + HALB, SCHEIBE.unten + 0.02, FENSTER.a.z - SCHEIBE.breite / 2 + 0.07, -R + o * 1.35)); break;
      case 'luke':
        setze(0, lage(LUKE.a.x - 0.86, 0.03, LUKE.a.z, 0, 0, o * 1.9));
        setze(1, lage(LUKE.b.x + 0.86, 0, LUKE.b.z, Math.PI, 0, o * 1.9));
        break;
      // Es schwingt nach draußen auf wie eine kleine Tür.
      case 'gitter': setze(0, lage(INNEN.x0 - HALB, 0, GITTER.a.z + GITTERBREITE / 2, R + o * 1.5)); break;
    }
  }
}
