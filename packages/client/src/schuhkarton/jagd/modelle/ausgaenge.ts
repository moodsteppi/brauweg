/** Alles, wodurch man geht: das Mauseloch, zwei Kriechgänge und die vier Wege nach draußen samt ihren Schlössern. */
import { Matrix4, type Bone } from 'three';

import { DURCHGAENGE, INNEN, KARTON, OEFFNUNG, WAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, Bastler, FARBE, FLECK, klemme, lage, schnitt, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { HALB, HOLZ, kasten, kreis, LEISTE, SCHNITT, type Zufall } from './formen';
import { Schlossreihe } from './schloesser';

type D = (typeof DURCHGAENGE)[number];
export const [BRETT, GEHEIMGANG, KLAPPE, FENSTER, LUKE, GITTER] = DURCHGAENGE as readonly [D, D, D, D, D, D];
/** Breite der Öffnungen und beim Fenster die Höhe von Brett und Oberkante. */
export const KLAPPENBREITE = 1.1, GITTERBREITE = 1.2;
export const SCHEIBE = { breite: 2.1, unten: 1.3, oben: 2.7 } as const;
const LOCH = { x: (OEFFNUNG.loch.von + OEFFNUNG.loch.bis) / 2, breite: OEFFNUNG.loch.bis - OEFFNUNG.loch.von } as const;
/** Mehr Riegel hat kein Ausgang (JE_ZAHL). */
const RIEGEL = 4;
const R = Math.PI / 2;

/** Grüner Klebezettel auf dem Boden, der Pfeil zeigt zum Durchgang. Bei `dreh` = 0 zeigt er nach −z. */
function zettel(k: Bastler, x: number, z: number, dreh: number, zufall: Zufall): void {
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

/** Das Mauseloch hat gefressene Ränder; der Umriss sitzt in der rechteckigen Öffnung der Kartonwand. */
function mauseloch(k: Bastler, innen: Anstrich, aussen: Anstrich, z: Zufall): void {
  const h = SCHNITT, r = LOCH.breite / 2, wz = KARTON.z0;
  const biss: P2[] = [[-r, 0], [-0.5, 0], [-0.58, 0.24], [-0.46, 0.5], [-0.22, 0.76], [0.06, 0.7], [0.28, 0.8], [0.52, 0.52], [0.46, 0.3], [0.56, 0], [r, 0], [r, h], [-r, h]];
  k.bei(lage(LOCH.x, 0, wz + HALB), () => k.platte(biss, WAND.dicke, { ...innen, linie: 0 }, aussen, { muster: 'welle', linie: 0.8 }));
  for (const s of [1, -1]) k.bei(lage(LOCH.x, 0, wz + s * (HALB + 0.012), s > 0 ? 0 : Math.PI), () => {
    const rand = biss.slice(1, 10).map(([x, y]): P2 => [x * (s > 0 ? 1 : -1), y]);
    k.zug(rand, FARBE.pappeTief, 5, 0);
    k.zug(rand, FARBE.tinte, 1.4, 0.004);
  });
  zettel(k, LOCH.x, wz + 1.15, 0, z);
  zettel(k, KARTON.x1 - 1.15, (OEFFNUNG.tuer.von + OEFFNUNG.tuer.bis) / 2, -R, z);
}

/** Sekunden, bis eine Klappe ganz offen steht, und wie lange der Balken fällt. */
const OEFFNEN = 0.35, BALKENFALL = 0.5;
/** Knochen eines Durchgangs. `teile` bewegen sich, `frei` ist zu sehen, wenn hier etwas geht, `sperre`, wenn nicht. */
interface Weg { teile: Bone[]; frei: Bone; sperre: Bone; balken: Bone | null; reihe: Schlossreihe | null; offen: number; ziel: number; gefallen: number; zustand: DurchgangSicht['zustand'] | null }

export class Ausgaenge {
  private readonly wege: Weg[];

  constructor(k: Bastler, z: Zufall, tapeten: { innen: Anstrich; aussen: Anstrich }) {
    this.wege = DURCHGAENGE.map((d) => ({
      teile: Array.from({ length: d.art === 'klappe' || d.art === 'fenster' || d.art === 'gitter' ? 1 : 2 }, (_, i) => k.gelenk(`teil-${d.nr}-${i}`)),
      frei: k.gelenk(`frei-${d.nr}`), sperre: k.gelenk(`sperre-${d.nr}`), balken: d.hinaus ? k.gelenk(`balken-${d.nr}`) : null, reihe: null,
      offen: 0, ziel: 0, gefallen: 0, zustand: null,
    }));
    mauseloch(k, tapeten.innen, tapeten.aussen, z);
    for (const d of [BRETT, GEHEIMGANG]) this.kriechgang(k, d, z);
    this.haustuerklappe(k, z);
    this.fenster(k, z);
    this.luke(k, z);
    this.gitter(k, z);
    this.wege.forEach((_, nr) => this.stelle(nr));
  }

  private kriechgang(k: Bastler, d: D, z: Zufall): void {
    const w = this.wege[d.nr]!, geheim = d === GEHEIMGANG;
    for (const [i, p] of [d.a, d.b].entries()) {
      grube(k, p.x, p.z, 1.7, 0.95);
      k.an(w.teile[i]!, () => {
        for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.24), () => k.quader(1.8, 0.07, 0.46, { ...HOLZ, farbe: geheim ? '#c98f7a' : '#e8c894' }));
        for (const x of [-0.75, 0.75]) for (const s of [-1, 1]) k.bei(amBoden(x, 0.076, s * 0.24), () => k.blatt(kreis(0.05, 6), { farbe: '#6b6f73', linie: 0.7 }));
      });
    }
    k.an(w.frei, () => { for (const p of [d.a, d.b]) zettel(k, p.x, p.z - 1.15, Math.PI, z); });
    k.an(w.sperre, () => { for (const p of [d.a, d.b]) k.bei(amBoden(p.x, 0.1, p.z), () => kreuz(k, 1.9, 0.9)); });
  }

  /** Balken quer davor, daran die Schlösser. `wo`: x am Balken entlang, z zum Betrachter. */
  private verriegle(k: Bastler, d: D, wo: Matrix4, breite: number): void {
    const w = this.wege[d.nr]!;
    k.an(w.balken!, () => k.bei(wo, () => {
      k.bei(lage(0, -0.08, -0.07), () => k.quader(breite, 0.16, 0.08, { ...HOLZ, farbe: '#a86f43', linie: 1.2 }));
      for (const s of [-1, 1]) k.bei(lage(s * (breite / 2 - 0.12), 0, -0.02), () => k.blatt(kreis(0.05, 7), { farbe: '#6b6f73', linie: 0.8 }));
    }));
    w.reihe = new Schlossreihe(k, `ausgang-${d.nr}`, wo.clone().multiply(lage(0, 0.02, 0.05)), RIEGEL, 0.44, 1.15);
  }

  /** Haustür am Eingang, unten darin die Katzenklappe. */
  private haustuerklappe(k: Bastler, z: Zufall): void {
    const w = this.wege[KLAPPE.nr]!, { x } = KLAPPE.a;
    k.an(w.teile[0]!, () => k.bei(lage(0, -SCHNITT + 0.04, 0), () => {
      k.quader(KLAPPENBREITE - 0.06, SCHNITT - 0.06, 0.07, { farbe: FARBE.senf, muster: 'stift', linie: 1.3 });
      for (const s of [1, -1]) k.bei(lage(0, 0.42, s * 0.042, s > 0 ? 0 : Math.PI), () => {
        // Pfote.
        k.blatt(kreis(0.13, 9), { farbe: FARBE.tinte });
        for (const v of [-0.75, -0.25, 0.25, 0.75]) k.bei(lage(Math.sin(v) * 0.24, 0.02 + Math.cos(v) * 0.2, 0), () => k.blatt(kreis(0.055, 7), { farbe: FARBE.tinte }));
      });
    }));
    this.verriegle(k, KLAPPE, lage(x, 0.72, INNEN.z0 + 0.2), 2.1);
    k.an(w.frei, () => { fluchtschild(k, x, 2.68, INNEN.z0 + 0.12, 0); zettel(k, x, KLAPPE.a.z + 0.95, 0, z); });
    k.an(w.sperre, () => { for (const [zz, dreh] of [[INNEN.z0 + 0.1, 0], [INNEN.z0 - WAND.dicke - 0.02, Math.PI]] as const) k.bei(lage(x, SCHNITT / 2, zz, dreh), () => kreuz(k, 1.4, 0.8)); });
  }

  /** Fenster über der Kommode. Der Rahmen bleibt auch für das Alien stehen, sonst sähe es den Ausgang nicht. */
  private fenster(k: Bastler, z: Zufall): void {
    const w = this.wege[FENSTER.nr]!, { breite, unten, oben } = SCHEIBE, fx = INNEN.x1 + HALB, fz = FENSTER.a.z;
    for (const s of [-1, 1]) k.bei(lage(fx, SCHNITT, fz + s * (breite / 2)), () => k.quader(WAND.dicke + 0.1, oben - SCHNITT + 0.06, 0.12, { ...LEISTE, linie: 1.1 }));
    for (const y of [unten - 0.08, oben]) k.bei(lage(fx, y, fz), () => k.quader(WAND.dicke + 0.16, 0.1, breite + 0.1, { ...LEISTE, linie: 1.1 }));
    k.an(w.teile[0]!, () => {
      // Von der Angel nach rechts; die Scheibe ist ein Glanz, echte Durchsicht kostete einen vierten Zeichenaufruf.
      const b = breite - 0.14, hh = oben - unten - 0.04, holz: Anstrich = { ...LEISTE, farbe: '#f3e3bf', linie: 1.1 };
      for (const y of [0, hh - 0.1]) k.bei(lage(b / 2, y, 0), () => k.quader(b, 0.1, 0.09, holz));
      for (const x of [0.05, b / 2, b - 0.05]) k.bei(lage(x, 0, 0), () => k.quader(0.09, hh, 0.09, holz));
      k.bei(lage(b / 2, hh / 2, 0), () => { for (const [x, br] of [[-0.6, 0.16], [0.2, 0.09], [0.75, 0.2]] as const) k.bei(lage(x, 0, 0), () => k.fleck(FLECK.schein, br, hh * 0.45, '#ffffff', 0.4, 0.3, 0.25)); });
    });
    this.verriegle(k, FENSTER, lage(INNEN.x1 - 0.12, unten + 0.62, fz, -R), 2.3);
    k.an(w.frei, () => { fluchtschild(k, INNEN.x1 - 0.12, oben + 0.12, fz, -R); zettel(k, INNEN.x1 - 2.4, fz, -R, z); });
    k.an(w.sperre, () => { for (const [x, dreh] of [[INNEN.x1 - 0.02, -R], [INNEN.x1 + WAND.dicke + 0.02, R]] as const) k.bei(lage(x, (unten + oben) / 2, fz, dreh), () => kreuz(k, 2.2, 1.4)); });
  }

  /** Kellerluke in der Küche und die Klappe draußen, zu der sie führt. */
  private luke(k: Bastler, z: Zufall): void {
    const w = this.wege[LUKE.nr]!;
    for (const [i, p] of [LUKE.a, LUKE.b].entries()) {
      grube(k, p.x, p.z, 1.6, 1.6);
      k.an(w.teile[i]!, () => k.bei(lage(0.86, 0, 0), () => {
        k.quader(1.72, 0.1, 1.72, { farbe: i ? FARBE.laub : FARBE.terrakotta, muster: 'dielen', linie: 1.3 });
        for (const zz of [-0.6, 0.6]) k.bei(lage(0, 0.1, zz), () => k.quader(1.6, 0.05, 0.2, { ...HOLZ, linie: 0.9 }));
      }));
    }
    // Hier liegt der Balken auf der Klappe, und die Schlösser zeigen nach oben.
    this.verriegle(k, LUKE, lage(LUKE.a.x, 0.22, LUKE.a.z - 0.12, 0, -R), 2.2);
    k.an(w.frei, () => { fluchtschild(k, INNEN.x1 - 0.12, 2.1, LUKE.a.z, -R); zettel(k, LUKE.a.x, LUKE.a.z + 1.45, 0, z); });
    k.an(w.sperre, () => { for (const p of [LUKE.a, LUKE.b]) k.bei(amBoden(p.x, 0.17, p.z), () => kreuz(k, 1.8, 1.8)); });
  }

  /** Lüftungsgitter in der Spielecke. */
  private gitter(k: Bastler, z: Zufall): void {
    const w = this.wege[GITTER.nr]!, gz = GITTER.a.z, b = GITTERBREITE;
    k.an(w.teile[0]!, () => {
      const stahl: Anstrich = { farbe: '#aebcbf', muster: 'stift', linie: 1.1 };
      for (const y of [0.03, SCHNITT - 0.13]) k.bei(lage(b / 2, y, 0), () => k.quader(b - 0.04, 0.1, 0.08, stahl));
      for (const x of [0.07, b - 0.07]) k.bei(lage(x, 0.03, 0), () => k.quader(0.1, SCHNITT - 0.08, 0.08, stahl));
      for (let i = 1; i < 5; i++) k.bei(lage(b / 2, 0.03 + i * 0.145, 0, 0, 0.5), () => k.quader(b - 0.2, 0.05, 0.1, stahl));
    });
    this.verriegle(k, GITTER, lage(INNEN.x0 + 0.14, 0.72, gz, R), 2.1);
    k.an(w.frei, () => { fluchtschild(k, INNEN.x0 + 0.12, 1.5, gz, R); zettel(k, GITTER.a.x + 0.95, gz, R, z); });
    k.an(w.sperre, () => { for (const [x, dreh] of [[INNEN.x0 + 0.1, R], [INNEN.x0 - WAND.dicke - 0.02, -R]] as const) k.bei(lage(x, SCHNITT / 2, gz, dreh), () => kreuz(k, 1.4, 0.8)); });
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
      this.stelle(d.nr);
    }
  }
  aktualisieren(dt: number): void {
    this.wege.forEach((w, nr) => {
      w.reihe?.aktualisieren(dt);
      const liegt = w.zustand === 'verriegelt' ? 0 : 1;
      if (w.offen === w.ziel && w.gefallen === liegt) return;
      w.gefallen = liegt ? Math.min(1, w.gefallen + dt / BALKENFALL) : 0;
      // Erst fällt der Balken, dann geht es auf.
      if (w.balken === null || w.gefallen > 0.5 || w.ziel === 0) w.offen += klemme(w.ziel - w.offen, -dt / OEFFNEN, dt / OEFFNEN);
      this.stelle(nr);
    });
  }
  private stelle(nr: number): void {
    const w = this.wege[nr]!, o = w.offen * w.offen * (3 - 2 * w.offen), da = (b: Bone, an: boolean): void => { if (an) b.matrix.identity(); else b.matrix.makeScale(0, 0, 0); };
    da(w.frei, w.zustand !== 'zu');
    da(w.sperre, w.zustand === 'zu');
    if (w.balken) { if (w.gefallen >= 1) w.balken.matrix.makeScale(0, 0, 0); else w.balken.matrix.makeTranslation(0, -1.2 * w.gefallen * w.gefallen, 0); }
    const setze = (i: number, m: Matrix4): void => { w.teile[i]!.matrix.copy(m); };
    switch (nr) {
      case BRETT.nr: case GEHEIMGANG.nr: {
        const d = nr === BRETT.nr ? BRETT : GEHEIMGANG;
        for (const [i, p] of [d.a, d.b].entries()) setze(i, lage(p.x + o * 0.35, 0.03 + o * 0.05, p.z + o * 0.72, o * 0.34, o * 0.04));
        break;
      }
      case KLAPPE.nr: setze(0, lage(KLAPPE.a.x, SCHNITT - 0.04, INNEN.z0 - HALB, 0, o * 1.15)); break;
      case FENSTER.nr: setze(0, lage(INNEN.x1 + HALB, SCHEIBE.unten + 0.02, FENSTER.a.z - SCHEIBE.breite / 2 + 0.07, -R + o * 1.35)); break;
      case LUKE.nr:
        setze(0, lage(LUKE.a.x - 0.86, 0.03, LUKE.a.z, 0, 0, o * 1.9));
        setze(1, lage(LUKE.b.x + 0.86, 0, LUKE.b.z, Math.PI, 0, o * 1.9));
        break;
      // Es schwingt nach draußen auf wie eine kleine Tür.
      case GITTER.nr: setze(0, lage(INNEN.x0 - HALB, 0, GITTER.a.z + GITTERBREITE / 2, R + o * 1.5)); break;
      default:
    }
  }
}
