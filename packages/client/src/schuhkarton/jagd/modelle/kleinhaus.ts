/**
 * Das kleine Haus der Menschen im Wohnzimmer des Alien: ein Papphaus mit Ziegeltapete, Giebeln und Fußmatte, oben offen.
 *
 * Seine Wände bestehen aus den Stücken aus dem Kern (WAENDE), und jedes geht für sich kaputt. Ein Stück ist entweder heil (unterer Teil und
 * der Teil über dem Schnitt, den nur Menschen sehen) oder es liegt in drei Brocken am Boden, und von ihm steht noch ein ausgefranster
 * Stumpf. Wie weit der Sturz ist, folgt allein aus der Zeit seit dem Schlag: Wer später dazukommt, sieht dieselben Trümmer.
 */
import { Matrix4, Vector3, type Bone } from 'three';

import { imKleinhaus, KLEINHAUS, OEFFNUNG, WAENDE, WAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Krater, Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, klemme, lage, mische, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { HALB, kasten, kreis, LEISTE, SCHNITT, type Abteil, type Zufall } from './formen';

const R = Math.PI / 2;
/** Der First sitzt über der Mittelwand. */
const FIRST = 2.5, MITTE = (KLEINHAUS.z0 + KLEINHAUS.z1) / 2, HALBTIEF = (KLEINHAUS.z1 - KLEINHAUS.z0) / 2 + HALB;
const TUERHOEHE = 2.3;
/** Höher ragt nichts am kleinen Haus. */
export const KLEINHAUSHOEHE = WAND.hoehe + FIRST + 0.2;

/** Hellrot wie die Ziegel: Von oben liest man daran den Grundriss des kleinen Hauses ab, im selben Augenblick wie die Mauern des großen. */
const SCHNITTKANTE: Anstrich = { farbe: '#dd6a52', muster: 'stift' };
const ZIEGEL: Anstrich = { muster: 'ziegel' };
const TAPETE = { kammer: { farbe: '#bcd8dc', muster: 'papier' }, stuebchen: { farbe: '#f0c9bb', muster: 'papier' }, stube: { farbe: '#f4e2a8', muster: 'papier' } } as const satisfies Record<string, Anstrich>;
const anstrichBei = (x: number, z: number): Anstrich => (!imKleinhaus(x, z) ? ZIEGEL : z > 37 ? TAPETE.stube : x < 12 ? TAPETE.kammer : TAPETE.stuebchen);

/** So lange kippt ein Stück, und so dünn liegt es danach da: Es ist geborsten. */
const KIPPEN = 0.5, NACHHALL = 0.18, PLATT = 0.36;
/** Drei Brocken: ihre Mitte in der Wand (Anteil der Länge, Höhe), wohin sie fallen (vor die Wand, seitlich) und wie sie dort liegen. */
const BROCKEN = [
  { u: 0, y: 0.84, weit: 0.95, zur: 0.05, gier: 0.07, hoch: 0.09, kipp: 0 },
  { u: -0.26, y: 2.34, weit: 1.72, zur: -0.16, gier: -0.42, hoch: 0.17, kipp: 0.07 },
  { u: 0.25, y: 2.34, weit: 1.9, zur: 0.14, gier: 0.55, hoch: 0.16, kipp: -0.06 },
] as const;

interface Stueck { unten: Bone; oben: Bone; krone: Bone; stumpf: Bone; brocken: Bone[]; ort: Matrix4; normale: Punkt; mitte: Punkt; laenge: number; aussen: number; seite: number; um: number; ruht: boolean }

export class Kleinhaus {
  private readonly stuecke: Stueck[];
  private readonly m = new Matrix4();
  private readonly dreh = new Matrix4();
  private readonly mass = new Vector3();

  constructor(a: Abteil, z: Zufall) {
    const { k } = a;
    this.stuecke = WAENDE.map((w): Stueck => {
      const laengsZ = w.b < w.t, laenge = Math.max(w.b, w.t), dreh = laengsZ ? R : 0, normale = laengsZ ? { x: 1, z: 0 } : { x: 0, z: 1 };
      const vorn = anstrichBei(w.x + normale.x * 0.6, w.z + normale.z * 0.6), hinten = anstrichBei(w.x - normale.x * 0.6, w.z - normale.z * 0.6);
      const s: Stueck = {
        unten: k.gelenk(w.id), oben: k.gelenk(`${w.id}-oben`), krone: k.gelenk(`${w.id}-krone`), stumpf: k.gelenk(`${w.id}-stumpf`), brocken: BROCKEN.map((_, i) => k.gelenk(`${w.id}-brocken-${i}`)),
        ort: lage(w.x, 0, w.z, dreh), normale, mitte: w, laenge, aussen: vorn === ZIEGEL ? 1 : hinten === ZIEGEL ? -1 : 1, seite: 1, um: 0, ruht: false,
      };
      this.baueStueck(k, s, laengsZ, vorn, hinten, z);
      return s;
    });
    k.an(a.boden, () => this.boden(k));
  }

  private baueStueck(k: Bastler, s: Stueck, laengsZ: boolean, vorn: Anstrich, hinten: Anstrich, z: Zufall): void {
    const { laenge: l, mitte } = s, h = l / 2;
    // Längs der Welt gemessen in Maße des Stücks: Die Wände in z-Richtung laufen von der Seite gesehen rückwärts.
    const u = (welt: number): number => (laengsZ ? mitte.z - welt : welt - mitte.x);
    const nachbarn = Object.entries(OEFFNUNG).filter(([, o]) => (o.achse === 'x') === laengsZ && Math.abs(o.bei - (laengsZ ? mitte.x : mitte.z)) < 0.01)
      .flatMap(([name, o]) => ([[o.von, o.bis, true], [o.bis, o.von, false]] as const).map(([hier, dort, sturz]) => ({ name, u: u(hier), weit: u(dort) - u(hier), sturz })))
      .filter((o) => Math.abs(Math.abs(o.u) - h) < 0.02 && Math.sign(o.weit) === Math.sign(o.u));
    const giebel = laengsZ && mitte.x !== 12;
    const oberkante = (x: number): number => WAND.hoehe + (giebel ? FIRST * Math.max(0, 1 - Math.abs(mitte.z - x - MITTE) / HALBTIEF) : 0);
    const gefressen = (seite: 1 | -1): boolean => nachbarn.some((o) => o.name === 'loch' && Math.sign(o.u) === seite);
    /** Eine Kante hinauf; am Loch haben sich Mäuse durch die Pappe gefressen. */
    const kante = (x: number, y0: number, y1: number, seite: 1 | -1): P2[] => {
      if (!gefressen(seite)) return [[x, y0], [x, y1]];
      const n = Math.max(2, Math.round((y1 - y0) / 0.26));
      return Array.from({ length: n + 1 }, (_, i): P2 => [x - seite * (i % 2 ? 0.02 : 0.05 + z() * 0.09), y0 + ((y1 - y0) * i) / n]);
    };
    const platte = (umriss: readonly P2[], rand: Anstrich): void => k.bei(s.ort, () => k.bei(lage(0, 0, HALB), () => k.platte(umriss, WAND.dicke, vorn, hinten, rand)));

    // Striche gibt es nur, wo wirklich eine Kante ist. Zwischen zwei Stücken wäre jeder eine Fuge, und die Wand soll aus einem Guss sein.
    const ecken = [-h, h].filter((x) => laengsZ && mitte.x !== 12 && Math.abs(Math.abs(mitte.z - x - MITTE) - HALBTIEF) < 0.01);
    const eckstriche = (y0: number, y1: number): void => { for (const x of ecken) k.bei(s.ort, () => { for (const q of [HALB, -HALB]) k.linie([x, y0, q], [x, y1, q], 1.3); }); };
    k.an(s.krone, () => k.bei(s.ort, () => { for (const q of [HALB, -HALB]) k.linie([-h, SCHNITT, q], [h, SCHNITT, q], 1.3); }));
    k.an(s.unten, () => {
      eckstriche(0, SCHNITT);
      platte([...kante(h, 0, SCHNITT, 1), ...kante(-h, 0, SCHNITT, -1).reverse()], SCHNITTKANTE);
      k.bei(s.ort, () => {
        // Fußleiste, innen wie außen.
        for (const q of [1, -1]) k.bei(lage(0, 0, q * (HALB + 0.02), q > 0 ? 0 : Math.PI), () => k.brett(l - 0.02, 0.2, 0.04, { farbe: (q > 0 ? vorn : hinten) === ZIEGEL ? '#8c3f36' : FARBE.creme, muster: 'stift', linie: 0.8 }));
      });
    });
    k.an(s.oben, () => {
      const sturz = nachbarn.find((o) => o.sturz), umriss: P2[] = [];
      const von = sturz && sturz.u < 0 ? sturz.u + sturz.weit : -h, bis = sturz && sturz.u > 0 ? sturz.u + sturz.weit : h;
      const loch = sturz?.name === 'loch', tuer = loch ? 1.9 : TUERHOEHE;
      if (sturz && sturz.u > 0) umriss.push(...kante(h, SCHNITT, tuer, 1), ...(loch ? [[h + sturz.weit * 0.3, tuer + 0.24], [h + sturz.weit * 0.7, tuer + 0.1]] as P2[] : []), [bis, tuer], [bis, oberkante(bis)]);
      else umriss.push(...kante(h, SCHNITT, oberkante(h), 1));
      const first = mitte.z - MITTE;
      if (giebel && first > von + 0.02 && first < bis - 0.02) umriss.push([first, oberkante(first)]);
      if (sturz && sturz.u < 0) umriss.push([von, oberkante(von)], [von, tuer], ...(loch ? [[-h + sturz.weit * 0.7, tuer + 0.1], [-h + sturz.weit * 0.3, tuer + 0.24]] as P2[] : []), ...kante(-h, SCHNITT, tuer, -1).reverse());
      else umriss.push(...kante(-h, SCHNITT, oberkante(-h), -1).reverse());
      platte(umriss, { farbe: FARBE.pappeHell, muster: 'pappe' });
      eckstriche(SCHNITT, WAND.hoehe);
      // Dachlatten auf dem Giebel, sonst ein Brett auf der Krone.
      const oben: P2[] = [[von, oberkante(von)], ...(giebel && first > von && first < bis ? [[first, oberkante(first)] as P2] : []), [bis, oberkante(bis)]];
      for (let i = 0; i + 1 < oben.length; i++) {
        const [p, q] = [oben[i]!, oben[i + 1]!], lang = Math.hypot(q[0] - p[0], q[1] - p[1]);
        k.bei(s.ort, () => k.bei(lage((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0, 0, 0, Math.atan2(q[1] - p[1], q[0] - p[0])), () => k.quader(lang, giebel ? 0.18 : 0.1, WAND.dicke + 0.12, { ...LEISTE, linie: 1.1 })));
      }
    });
    // Türrahmen.
    for (const o of nachbarn) if (o.name !== 'loch') for (const [bone, y0, y1] of [[s.unten, 0, SCHNITT], [s.oben, SCHNITT, TUERHOEHE]] as const) k.an(bone, () => k.bei(s.ort, () => {
      k.bei(lage(o.u - Math.sign(o.u) * 0.07, y0, 0), () => k.quader(0.14, y1 - y0, WAND.dicke + 0.1, { ...LEISTE, linie: 1 }));
      if (o.sturz && y0 > 0) k.bei(lage(o.u + o.weit / 2, TUERHOEHE - 0.02, 0), () => k.quader(Math.abs(o.weit) + 0.28, 0.16, WAND.dicke + 0.1, { ...LEISTE, linie: 1 }));
    }));
    this.schmuck(k, s, nachbarn);

    // Der Stumpf, und was davor liegt.
    k.an(s.stumpf, () => {
      const n = Math.round(l / 0.3), zacken: P2[] = Array.from({ length: n + 1 }, (_, i): P2 => [h - (l * i) / n, i % 2 ? 0.05 + z() * 0.04 : 0.1 + z() * 0.08]);
      platte([[-h, 0], [h, 0], ...zacken], SCHNITTKANTE);
    });
    const zack = (x0: number, x1: number, y: number): P2[] => Array.from({ length: 6 }, (_, i): P2 => [x0 + ((x1 - x0) * i) / 5, y + (i % 2 ? 0.12 : -0.1)]);
    const formen: P2[][] = [
      [[-h * 0.94, -0.62], [h * 0.9, -0.58], ...zack(h * 0.94, -h * 0.94, 0.62)],
      [...zack(-h * 0.46, h * 0.44, -0.62), [h * 0.5, 0.3], [h * 0.36, 0.78], [-h * 0.48, 0.72]],
      [...zack(-h * 0.4, h * 0.46, -0.6), [h * 0.46, 0.74], [-h * 0.3, 0.7], [-h * 0.46, 0.1]],
    ];
    s.brocken.forEach((b, i) => k.an(b, () => k.bei(lage(0, 0, HALB), () => k.platte(formen[i]!, WAND.dicke, { ...vorn, linie: 1.1 }, { ...hinten, linie: 1.1 }, SCHNITTKANTE))));
  }

  /** Fenster, Tür, Hausnummer: Daran erkennt man auf einen Blick, dass es ein Haus im Haus ist. */
  private schmuck(k: Bastler, s: Stueck, nachbarn: readonly { name: string; u: number; weit: number; sturz: boolean }[]): void {
    const { mitte, laenge: l } = s, aussen = Math.abs(mitte.x - KLEINHAUS.x0) < 0.01 || Math.abs(mitte.x - KLEINHAUS.x1) < 0.01 || Math.abs(mitte.z - KLEINHAUS.z0) < 0.01 || Math.abs(mitte.z - KLEINHAUS.z1) < 0.01;
    if (!aussen) return;
    const auf = (bau: () => void): void => k.an(s.oben, () => k.bei(s.ort, () => k.bei(lage(0, 0, s.aussen * (HALB + 0.012), s.aussen > 0 ? 0 : Math.PI), bau)));
    const haustuer = nachbarn.find((o) => o.name === 'haustuer');
    if (haustuer?.sturz) auf(() => {
      // Hausnummer 3: Sie sind zu dritt.
      const x = haustuer.u * s.aussen - Math.sign(haustuer.u * s.aussen) * 0.62;
      k.bei(lage(x, 1.75, 0), () => { k.blatt(kasten(0.6, 0.6), { farbe: FARBE.creme, muster: 'papier', linie: 1.2 }); k.zug([[-0.13, 0.17], [0.1, 0.19], [0, 0.02], [0.13, -0.08], [0.02, -0.2], [-0.14, -0.15]], FARBE.tinte, 5, 0.008); });
    });
    // Die Haustür steht offen und lehnt außen an der Wand; durchlaufen konnte man dort ohnehin nicht.
    if (haustuer && !haustuer.sturz) for (const [bone, y0, y1] of [[s.unten, 0.03, SCHNITT], [s.oben, SCHNITT, TUERHOEHE]] as const) k.an(bone, () => k.bei(s.ort, () => k.bei(lage(haustuer.u - Math.sign(haustuer.u) * 1.02, 0, s.aussen * (HALB + 0.08)), () => {
      k.bei(lage(0, y0, 0), () => k.quader(1.7, y1 - y0, 0.08, { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }));
      if (y0 > 0.1) k.bei(lage(Math.sign(haustuer.u) * -0.6, 1.05, 0.08 * s.aussen), () => k.kugel(0.08, 6, { farbe: FARBE.creme, linie: 0.9 }));
    })));
    if (nachbarn.length > 0 || l < 1.8) return;
    auf(() => k.bei(lage(0, 1.95, 0), () => {
      for (const x of [-0.72, 0.72]) k.bei(lage(x, 0, 0.004), () => { k.blatt(kasten(0.36, 1.16), { farbe: FARBE.laub, muster: 'stift', linie: 1 }); for (const y of [-0.3, 0, 0.3]) k.zug([[-0.12, y], [0.12, y]], FARBE.laubTief, 2); });
      k.blatt(kasten(1.06, 1.1), { ...LEISTE, linie: 1.1 }, [], 0.006);
      for (const x of [-0.24, 0.24]) for (const y of [-0.25, 0.25]) k.bei(lage(x, y, 0.012), () => k.blatt(kasten(0.42, 0.44), { farbe: '#ffdf9a', licht: [0.3, 0.6], linie: 0.9 }));
      k.bei(lage(0, -0.78, 0.08), () => k.brett(1.2, 0.2, 0.16, { farbe: FARBE.holzTief, muster: 'dielen', linie: 1 }));
      for (let i = 0; i < 4; i++) k.bei(lage(-0.42 + i * 0.28, -0.5 + (i % 2) * 0.05, 0.17), () => k.blatt(kreis(0.12, 6), { farbe: i % 2 ? FARBE.terrakotta : FARBE.creme, linie: 0.8 }));
    }));
  }

  private boden(k: Bastler): void {
    const { x0, x1, z0, z1 } = KLEINHAUS, feld = (ax: number, bx: number, az: number, bz: number, a: Anstrich, y = 0.014): void => k.bei(amBoden((ax + bx) / 2, y, (az + bz) / 2), () => k.blatt(kasten(bx - ax, bz - az), a));
    // Dielen, so schmal wie ihre Leute, statt der breiten des Alien.
    feld(x0, x1, z0, z1, { farbe: '#e6cfa6', muster: 'dielen', quer: true });
    for (let z = z0 + 0.5; z < z1; z += 0.5) k.bei(amBoden(0, 0.016, z), () => k.zug([[x0, 0], [x1, 0]], FARBE.holzTief, 0.8, 0));
    feld(x0 + 0.7, 11.2, 33.4, 36.2, { farbe: '#7fa7b4', muster: 'stoff', linie: 1 }, 0.018);
    feld(14.6, 20, 34.6, 35.4, { farbe: FARBE.terrakotta, muster: 'stoff', linie: 1 }, 0.018);
    k.bei(amBoden(14.4, 0.018, 39.6), () => { k.blatt(kreis(1, 24).map(([x, y]): P2 => [x * 2.5, y * 1.5]), { farbe: FARBE.laub, muster: 'stoff', linie: 1 }); k.blatt(kreis(1, 24).map(([x, y]): P2 => [x * 2.1, y * 1.15]), { farbe: '#d6e4c0', muster: 'stoff', linie: 0.8 }, [], 0.004); });
    // Fußmatte und Lichtschein vor der Haustür.
    const t = OEFFNUNG.haustuer, zz = (t.von + t.bis) / 2;
    k.bei(amBoden(x1 + 0.95, 0.03, zz, R), () => { k.blatt(kasten(1.7, 1), { farbe: '#8c5a3a', muster: 'stoff', linie: 1.2 }); k.zug(kasten(1.4, 0.72), FARBE.senf, 3, 0.006, true); k.zug([[-0.4, 0.12], [-0.2, -0.12], [0, 0.12], [0.2, -0.12], [0.4, 0.12]], FARBE.creme, 4, 0.008); });
    k.bei(amBoden(x1 + 1.1, 0.034, zz), () => k.fleck(FLECK.schein, 1.8, 1.6, '#ffc36b', 0.22, 0.4));
    k.bei(amBoden((x0 + x1) / 2, 0.022, MITTE), () => k.fleck(FLECK.kasten, (x1 - x0) / 2 + 0.9, (z1 - z0) / 2 + 0.9, FARBE.tinte, 0.16, 0.16));
  }

  // -------------------------------------------------------------- Bewegung

  /** `tief` 0 bis 1: wie weit die Wände für das Alien gesenkt sind. Liefert, ob sich etwas geändert hat, was zu verstecken ist. */
  stelle(stand: readonly number[], krater: readonly Krater[], zeit: number, tief: number, zwinge: boolean): boolean {
    let neu = false;
    this.stuecke.forEach((s, i) => {
      const um = stand[i] ?? 0;
      if (um !== s.um) {
        s.um = um; s.ruht = false; neu = true;
        const k = krater.find((e) => Math.abs(e.um - um) < 0.01);
        const vor = k ? (s.mitte.x - k.x) * s.normale.x + (s.mitte.z - k.z) * s.normale.z : 0;
        s.seite = Math.abs(vor) > 0.05 ? Math.sign(vor) : s.aussen;
      } else if (!zwinge && (um === 0 || s.ruht)) return;
      const heil = um === 0;
      if (heil) { s.unten.matrix.identity(); s.stumpf.matrix.makeScale(0, 0, 0); } else { s.unten.matrix.makeScale(0, 0, 0); s.stumpf.matrix.identity(); }
      if (heil && tief > 0) s.krone.matrix.identity(); else s.krone.matrix.makeScale(0, 0, 0);
      if (heil && tief < 1) s.oben.matrix.makeScale(1, 1 - tief, 1).setPosition(0, SCHNITT * tief, 0); else s.oben.matrix.makeScale(0, 0, 0);
      const t = Math.max(0, zeit - um);
      s.brocken.forEach((b, j) => (heil ? b.matrix.makeScale(0, 0, 0) : this.falle(s, b, j, t)));
      s.ruht = !heil && t > KIPPEN + NACHHALL + 0.1;
    });
    return neu;
  }
  private falle(s: Stueck, b: Bone, nr: number, t: number): void {
    const f = BROCKEN[nr]!, a = Math.min(1, (t / (KIPPEN + nr * 0.03)) ** 2), nach = klemme((t - KIPPEN) / NACHHALL), w = a * R, l = s.laenge;
    const hopp = Math.sin(nach * Math.PI) * 0.09 * (1 + nr * 0.4), y = f.y * Math.cos(w) + (f.hoch + hopp) * Math.sin(w), vor = s.seite * f.weit * Math.sin(w);
    this.m.makeTranslation(f.u * l + f.zur * a, y, vor);
    this.m.multiply(this.dreh.makeRotationY(f.gier * a)).multiply(this.dreh.makeRotationX(s.seite * (w - f.kipp * a))).scale(this.mass.set(1, 1, mische(1, PLATT, a)));
    b.matrix.multiplyMatrices(s.ort, this.m);
  }
  /** Was sich nur staucht und nie wandert. */
  *ortsfest(): Generator<Bone> { for (const s of this.stuecke) { yield s.unten; yield s.oben; yield s.krone; yield s.stumpf; } }
  *verborgen(tief: number): Generator<Bone> {
    for (const s of this.stuecke) {
      if (s.um === 0) { yield s.stumpf; yield* s.brocken; if (tief >= 1) yield s.oben; if (tief <= 0) yield s.krone; } else { yield s.unten; yield s.oben; yield s.krone; }
    }
  }
}
