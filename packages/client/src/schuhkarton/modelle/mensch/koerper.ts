/**
 * Baut eine Figur und legt ihr eine Haltung an. Die Haltung kommt fertig überblendet aus pose.ts; hier
 * wird daraus die Lage jedes Knochens, alles im Raum der Gruppe (Ursprung zwischen den Füßen).
 */
import { Matrix4, Quaternion, Skeleton, SkinnedMesh, Sphere, Vector3, Euler, type Object3D } from 'three';

import { beinlaenge, knoechel, type Koerperbau } from './figuren';
import { Nachschwung } from './nachschwung';
import { farbton, Netzbauer } from './netz';
import type { Pose, Seite } from './pose';
import { klemme, mische, stufe } from './rechnen';
import type { Werkstoffe } from './werkstoffe';
import { GRABTAKT } from './zustaende';

export type Guete = 'hoch' | 'niedrig';

const TINTE = '#2d2a32';
const HOCH = new Vector3(0, 1, 0);
const VORN = new Vector3(0, 0, 1);
/** Ein Knochen auf 0 ließe die Normalen verschwinden; so klein sieht man ihn auch so nicht. */
const WINZIG = 0.004;
const RUMPFKNOCHEN = 4;
const GLIEDKNOCHEN = 5;

interface Arm { schlauch: number[]; hand: number; daumen: number; finger: number }
interface Bein { schlauch: number[]; schuh: number }

/** Weiche Kurve durch das Rumpfprofil. */
function profilradius(profil: Koerperbau['profil'], t: number): number {
  let i = 0;
  while (i < profil.length - 2 && t > profil[i + 1]![0]) i++;
  const [p, a, b, q] = [profil[Math.max(0, i - 1)]!, profil[i]!, profil[i + 1]!, profil[Math.min(profil.length - 1, i + 2)]!];
  const u = klemme((t - a[0]) / (b[0] - a[0]), 0, 1), h = b[0] - a[0];
  const ma = i === 0 ? (b[1] - a[1]) / h : (b[1] - p[1]) / (b[0] - p[0]), mb = i === profil.length - 2 ? (b[1] - a[1]) / h : (q[1] - a[1]) / (q[0] - a[0]);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * ma + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * h * mb;
}

// Arbeitsspeicher. Es rechnet immer nur eine Figur zur Zeit, und je Bild soll kein Müll anfallen.
const eul = new Euler(0, 0, 0, 'YXZ');
const qw = new Quaternion(), qb = new Quaternion(), qr = new Quaternion(), qk = new Quaternion(), qt = new Quaternion(), qu = new Quaternion();
const mt = new Matrix4(), mu = new Matrix4(), kopfwelt = new Matrix4();
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), v6 = new Vector3(), gross = new Vector3();
const wurzel = new Vector3(), becken = new Vector3(), schulter = new Vector3(), ziel = new Vector3(), knick = new Vector3(), pol = new Vector3();
const tang = new Vector3(), tangVor = new Vector3();

export class Koerper {
  readonly farbnetz: SkinnedMesh;
  readonly umrissnetz: SkinnedMesh;
  /** Punkt über dem Kopf für die Sprechblase. */
  readonly scheitel = new Vector3();
  /** Handmitten im Raum der Gruppe. */
  readonly haende = { L: new Vector3(), R: new Vector3() };
  /** Knöchelunterseite, für Prüfungen. */
  readonly sohlen = { L: new Vector3(), R: new Vector3() };

  private readonly netz: Netzbauer;
  private readonly rumpf: number[];
  private readonly rumpforte = Array.from({ length: RUMPFKNOCHEN }, () => new Vector3());
  private readonly rumpfdreh = Array.from({ length: RUMPFKNOCHEN }, () => new Quaternion());
  private readonly kopf: number;
  private readonly kopfmatrix = new Matrix4();
  private readonly kopfmitte = new Vector3();
  private readonly arme: Record<Seite, Arm>;
  private readonly beine: Record<Seite, Bein>;
  private readonly augen: Record<Seite, number>;
  private readonly lider: Record<Seite, number[]>;
  private readonly brauen: Record<Seite, number>;
  private readonly mund: number[];
  private readonly mundOffen: number;
  private readonly loeffel: number;
  private readonly schale: number;
  private readonly kruemel: number[];
  private readonly sterne: number[];
  private readonly hammer: number;
  private readonly rolle: number;
  private readonly streifen: number;
  /** Eigene Uhr für die Sterne: Beim Zustandswechsel springt `t` auf 0 und sie sprängen mit. */
  private uhr = 0;
  private readonly schmuck: number[];
  private readonly schwung: Nachschwung;
  private readonly beinlaenge: number;
  private readonly knoechel: number;

  constructor(private readonly gruppe: Object3D, private readonly bau: Koerperbau, werkstoffe: Werkstoffe, guete: Guete) {
    const n = (this.netz = new Netzbauer(gruppe)), f = bau.farben, fein = guete === 'hoch';
    const [kx, ky, kz] = bau.kopf;
    this.knoechel = knoechel(bau);
    this.beinlaenge = beinlaenge(bau);

    const hosenbund = bau.schmuck === 'muetze'
      ? [{ farbe: f.saum, bis: 0.1 }, { farbe: f.oben, bis: 1 }]
      : bau.schmuck === 'knoten'
        ? [{ farbe: f.hose, bis: 0.2 }, { farbe: f.oben, bis: 0.44 }, { farbe: f.saum, bis: 0.54 }, { farbe: f.oben, bis: 1 }]
        : [{ farbe: f.hose, bis: 0.16 }, { farbe: f.oben, bis: 1 }];
    const r0 = profilradius(bau.profil, 0);
    this.rumpf = n.schlauch({
      gelenke: RUMPFKNOCHEN, laenge: bau.rumpf, ringe: fein ? 10 : 6, spalten: fein ? 20 : 12, tiefe: bau.tiefe,
      radius: (t) => profilradius(bau.profil, t), farben: hosenbund, kappen: [bau.boden / r0, 0.6],
    });

    const arm = (seite: Seite): Arm => {
      const schlauch = n.schlauch({
        gelenke: GLIEDKNOCHEN, laenge: bau.arm, ringe: fein ? 9 : 6, spalten: fein ? 10 : 7,
        // Der Ärmel wird zur Hand hin weiter, das Handgelenk ist wieder schmal.
        radius: (t) => bau.armDicke * (t < 0.86 ? 0.96 + 0.2 * stufe(0.3, 0.86, t) : 0.72),
        farben: [{ farbe: f.oben, bis: 0.86 }, { farbe: f.haut, bis: 1 }], offen: { ende: true },
      });
      const h = bau.hand, handK = n.neuerKnochen(), daumen = n.neuerKnochen(), finger = n.neuerKnochen();
      n.knochen[handK]!.name = `hand${seite}`;
      n.kugel(handK, f.haut, [0, h * 0.5, 0], [h * 0.84, h, h * 0.7], fein ? [7, 10] : [5, 7]);
      n.kugel(daumen, f.haut, [0, h * 0.42, 0], [h * 0.3, h * 0.55, h * 0.3], [4, 6], { umriss: 0.45 });
      n.kugel(finger, f.haut, [0, h * 0.62, 0], [h * 0.26, h * 0.8, h * 0.26], [5, 6]);
      return { schlauch, hand: handK, daumen, finger };
    };
    this.arme = { L: arm('L'), R: arm('R') };

    const bein = (seite: Seite): Bein => {
      const [sb, sh, sl] = bau.schuh;
      const schlauch = n.schlauch({
        gelenke: GLIEDKNOCHEN, laenge: this.beinlaenge, ringe: fein ? 8 : 5, spalten: fein ? 10 : 7,
        radius: (t) => bau.beinDicke * (t < 0.74 ? 1.08 : 0.8),
        farben: [{ farbe: f.hose, bis: 0.74 }, { farbe: f.akzent, bis: 1 }], offen: { ende: true },
      });
      const schuh = n.neuerKnochen();
      n.knochen[schuh]!.name = `schuh${seite}`;
      // Unten abgeflacht; der Ursprung liegt am Knöchel.
      n.kugel(schuh, f.schuh, [0, sh - this.knoechel, sl * 0.36], [sb, sh, sl], fein ? [8, 12] : [6, 8], {
        form: (p) => {
          if (p.y < -sh * 0.62) p.y = -sh;
          p.x *= 1 + 0.12 * (p.z / sl);
          if (p.y > 0) p.y *= 1.25 - 0.35 * (p.z / sl);
        },
      });
      return { schlauch, schuh };
    };
    this.beine = { L: bein('L'), R: bein('R') };

    // Kopf
    this.kopf = n.neuerKnochen();
    n.kugel(this.kopf, f.haut, [0, 0, 0], bau.kopf, fein ? [14, 20] : [9, 12]);
    for (const s of [1, -1]) n.kugel(this.kopf, f.haut, [s * kx * 0.98, -ky * 0.1, -kz * 0.05], [kx * 0.17, ky * 0.21, kz * 0.13], fein ? [6, 8] : [4, 6]);
    const nase = this.aufKopf(0, -0.12, v1);
    n.kugel(this.kopf, f.hautDunkel, [nase.x, nase.y, nase.z], [0.019, 0.017, 0.017], [5, 7], { umriss: 0 });
    for (const s of [1, -1]) {
      // Wangen als flache Scheiben, der Wölbung nachgebogen.
      const m = this.aufKopf(s * 0.6, -0.32, new Vector3()), r = kx * 0.15;
      n.kugel(this.kopf, f.wange, [0, 0, 0], [r * 1.1, r * 0.8, r], fein ? [6, 12] : [4, 8], {
        umriss: 0, form: (p) => { const vorn = p.dot(m) >= 0; p.add(m); p.set(p.x / kx, p.y / ky, p.z / kz).setLength(vorn ? 1.008 : 0.95).multiply(v6.set(kx, ky, kz)); },
      });
    }
    const auge = (): number => {
      const k = n.neuerKnochen();
      n.kugel(k, TINTE, [0, 0, 0], [0.0215, 0.032, 0.009], fein ? [6, 12] : [4, 8], { umriss: 0 });
      n.kugel(k, '#fbf7ec', [0.007, 0.012, 0.0075], [0.0065, 0.0075, 0.004], [4, 6], { umriss: 0 });
      return k;
    };
    this.augen = { L: auge(), R: auge() };
    const linie = (gelenke: number): number[] =>
      n.schlauch({ gelenke, laenge: 1, ringe: (gelenke - 1) * 2, spalten: fein ? 6 : 4, radius: () => 0.0075, farben: [{ farbe: TINTE, bis: 1 }], umriss: 0, offen: { anfang: true, ende: true } });
    this.lider = { L: linie(3), R: linie(3) };
    const braue = (): number => {
      const k = n.neuerKnochen();
      n.kugel(k, f.haar, [0, 0.5, 0], [0.0095, 0.5, 0.008], fein ? [8, 6] : [6, 4], { umriss: 0 });
      return k;
    };
    this.brauen = { L: braue(), R: braue() };
    this.mund = linie(GLIEDKNOCHEN);
    this.mundOffen = n.neuerKnochen();
    n.kugel(this.mundOffen, '#4a2032', [0, 0, 0], [1, 1, 0.008], fein ? [8, 14] : [5, 9], { umriss: 0 });
    n.kugel(this.mundOffen, '#c2604f', [0, -0.45, 0.004], [0.55, 0.36, 0.007], fein ? [5, 10] : [4, 7], { umriss: 0 });

    this.schmuck = this.baueHaar(fein);
    this.schwung = bau.schmuck === 'muetze' ? new Nachschwung(110, 7, 0.1, 0.17)
      : bau.schmuck === 'tolle' ? new Nachschwung(240, 10, 0.03, 0.06) : new Nachschwung(330, 11, 0.02, 0.045);

    // Gegenstände
    this.loeffel = n.neuerKnochen();
    n.kugel(this.loeffel, '#5f97a8', [0, 0.32, 0], [0.052, 0.075, 0.02], fein ? [6, 10] : [5, 7], { form: (p) => { if (p.z > 0) p.z *= 0.25; } });
    n.kugel(this.loeffel, '#5f97a8', [0, 0.08, 0], [0.013, 0.2, 0.013], [6, 6]);
    this.schale = n.neuerKnochen();
    n.kugel(this.schale, '#fbf7ec', [0, 0.085, 0], [0.1, 0.085, 0.1], fein ? [8, 14] : [6, 9], { form: (p) => { if (p.y > 0) p.y *= 0.08; } });
    n.kugel(this.schale, '#dba63c', [0, 0.09, 0], [0.083, 0.008, 0.083], fein ? [4, 14] : [4, 9], { umriss: 0 });
    this.kruemel = Array.from({ length: 4 }, (_, i) => {
      const k = n.neuerKnochen();
      n.kugel(k, i % 2 ? '#8a5a3c' : '#6e4530', [0, 0, 0], [0.026, 0.021, 0.024], [4, 6]);
      return k;
    });
    /** Säule entlang +y, starr an einem Knochen: `[höhe, radius]` je Ring, dazu flache Deckel. */
    const saeule = (k: number, farbe: string, ecken: number, ringe: readonly (readonly [number, number])[], um = (p: Vector3): Vector3 => p, umriss = 1): void => {
      const c = farbton(farbe), netz = ringe.map(([y, r]) => Array.from({ length: ecken }, (_, j) => {
        const w = ((j + 0.5) / ecken) * Math.PI * 2;
        return um(new Vector3(Math.cos(w) * r, y, Math.sin(w) * r));
      }));
      n.ringe(netz, { farbe: () => c, gewicht: () => [[k, 1]], umriss }, um(new Vector3(0, ringe[0]![0], 0)), um(new Vector3(0, ringe.at(-1)![0], 0)));
    };
    this.sterne = Array.from({ length: 3 }, () => {
      const k = n.neuerKnochen(), c = farbton('#ffb700');
      n.ringe([Array.from({ length: 10 }, (_, j) => new Vector3(0, j % 2 ? 0.031 : 0.07, 0).applyAxisAngle(VORN, (j / 10) * Math.PI * 2))],
        { farbe: () => c, gewicht: () => [[k, 1]], umriss: 0.7 }, new Vector3(0, 0, -0.018), new Vector3(0, 0, 0.018));
      return k;
    });
    this.hammer = n.neuerKnochen();
    saeule(this.hammer, '#c9a06a', fein ? 6 : 4, [[-0.05, 0.014], [0.2, 0.014]]);
    // Der Kopf liegt quer zum Stiel, entlang z.
    saeule(this.hammer, '#5f97a8', fein ? 8 : 6, [[-0.07, 0.036], [0.07, 0.036]], (p) => p.set(p.x, 0.2 + p.z, p.y));
    this.rolle = n.neuerKnochen();
    const um = fein ? 8 : 6, quer = fein ? 4 : 3, band = farbton('#dba63c');
    n.ringe(Array.from({ length: um + 1 }, (_, i) => Array.from({ length: quer }, (_, j) => {
      const w = (i / um) * Math.PI * 2, q = ((j + 0.5) / quer) * Math.PI * 2, r = 0.05 + Math.cos(q) * 0.024;
      return new Vector3(Math.cos(w) * r, Math.sin(w) * r, Math.sin(q) * 0.034);
    })), { farbe: () => band, gewicht: () => [[this.rolle, 1]], umriss: 0.8 });
    this.streifen = n.neuerKnochen();
    saeule(this.streifen, '#f3dc9a', 4, [[0, 0.03], [1, 0.03]], (p) => p.set(p.x, p.y, p.z * 0.12), 0.5);

    const geometrie = n.fertig(), skelett = new Skeleton(n.knochen, n.bindelagen);
    const netz = (stoff: Werkstoffe['farbe'] | Werkstoffe['umriss']): SkinnedMesh => {
      const m = new SkinnedMesh(geometrie, stoff);
      m.bind(skelett, new Matrix4());
      // Fest und großzügig: Sonst rechnet three.js sie je Bild aus allen Ecken neu.
      m.boundingSphere = new Sphere(new Vector3(0, 0.6, 0), 1.5);
      gruppe.add(m);
      return m;
    };
    this.farbnetz = netz(werkstoffe.farbe);
    this.farbnetz.name = 'mensch';
    this.farbnetz.castShadow = guete === 'hoch';
    this.farbnetz.receiveShadow = guete === 'hoch';
    this.umrissnetz = netz(werkstoffe.umriss);
    this.umrissnetz.name = 'umriss';
  }

  private baueHaar(fein: boolean): number[] {
    const n = this.netz, { bau } = this, f = bau.farben, [kx, ky, kz] = bau.kopf;
    const raster = fein ? ([8, 24] as const) : ([5, 14] as const);
    const brust = this.rumpf[3]!;
    /** Ring um Kopf oder Hals: `mitte(w)` läuft einmal herum, der Querschnitt ist `a` breit und `b` dick. */
    const wulst = (knochen: number, farbe: string, mitte: (w: number, p: Vector3) => void, hoch: Vector3, a: number, b: number): void => {
      const um = fein ? 24 : 14, quer = fein ? 8 : 5, m = new Vector3(), aussen = new Vector3(), c = farbton(farbe);
      n.ringe(Array.from({ length: um + 1 }, (_, i) => {
        mitte((i / um) * Math.PI * 2, m);
        aussen.copy(m).addScaledVector(hoch, -m.dot(hoch)).normalize();
        return Array.from({ length: quer }, (_, j) => {
          const w = (j / quer) * Math.PI * 2;
          return m.clone().addScaledVector(aussen, Math.cos(w) * b).addScaledVector(hoch, Math.sin(w) * a);
        });
      }), { farbe: () => c, gewicht: () => [[knochen, 1]], umriss: 1 });
    };

    if (bau.schmuck === 'tolle') {
      n.schale(this.kopf, f.haar, bau.kopf, new Vector3(0, 1, -0.4), (a) => 1.6 - 0.28 * Math.cos(a) - 0.08 * Math.sin(a), raster, 0.07);
      // Schal: der große gelbe Fleck unter dem Kopf, auch von oben zu sehen.
      const y = bau.rumpf * 1.02;
      wulst(brust, f.akzent, (w, p) => p.set(Math.sin(w) * 0.07, y + Math.cos(w) * -0.008, Math.cos(w) * 0.062), HOCH, 0.034, 0.032);
      n.kugel(brust, f.akzent, [0.045, y - 0.085, 0.082], [0.028, 0.08, 0.016], fein ? [6, 8] : [4, 6]);
      return n.schlauch({
        gelenke: GLIEDKNOCHEN, laenge: 0.19, ringe: fein ? 8 : 5, spalten: fein ? 12 : 8, tiefe: 0.8,
        radius: (t) => mische(0.088, 0.022, t * t * 0.55 + t * 0.45), farben: [{ farbe: f.haar, bis: 1 }],
      });
    }
    if (bau.schmuck === 'knoten') {
      n.schale(this.kopf, f.haar, bau.kopf, new Vector3(0, 1, -0.35), (a) => 1.62 - 0.24 * Math.cos(a) + 0.1 * Math.cos(2 * a), raster, 0.07);
      return [1, -1].map(() => {
        const k = n.neuerKnochen();
        n.kugel(k, f.haar, [0, 0.062, 0], [0.078, 0.072, 0.074], fein ? [8, 12] : [6, 8]);
        n.kugel(k, f.akzent, [0, 0.006, 0], [0.062, 0.026, 0.06], fein ? [5, 12] : [4, 8]);
        return k;
      });
    }
    // Mütze: Haarsaum darunter, Kappe, heller Umschlag, Zipfel mit Bommel.
    const polachse = new Vector3(0, 1, -0.3).normalize();
    n.schale(this.kopf, f.haar, bau.kopf, new Vector3(0, 1, -0.4), (a) => 1.72 - 0.26 * Math.cos(a) + 0.05 * Math.cos(3 * a), raster, 0.05);
    n.schale(this.kopf, f.akzent, bau.kopf, polachse, () => 1.18, raster, 0.2);
    const x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, polachse);
    wulst(this.kopf, f.saum, (w, p) => p.copy(polachse).multiplyScalar(Math.cos(1.17)).addScaledVector(x, Math.sin(1.17) * Math.sin(w)).addScaledVector(z, Math.sin(1.17) * Math.cos(w)).multiply(v6.set(kx, ky, kz)).multiplyScalar(1.13), polachse, 0.042, 0.03);
    // Mantelknöpfe
    for (const t of [0.34, 0.56, 0.76]) {
      const g = t * 3, i = Math.min(2, Math.floor(g)), k = this.rumpf[g - i > 0.5 ? i + 1 : i]!, y = t * bau.rumpf;
      n.kugel(k, f.saum, [0, y, profilradius(bau.profil, t) * bau.tiefe + 0.002], [0.014, 0.014, 0.008], [4, 7], { umriss: 0 });
    }
    const zipfel = n.schlauch({
      gelenke: GLIEDKNOCHEN, laenge: 0.36, ringe: fein ? 10 : 6, spalten: fein ? 14 : 9,
      radius: (t) => mische(0.148, 0.03, Math.pow(t, 0.8)), farben: [{ farbe: f.akzent, bis: 1 }],
    });
    const bommel = n.neuerKnochen();
    n.kugel(bommel, f.saum, [0, 0.03, 0], [0.056, 0.054, 0.056], fein ? [8, 12] : [6, 8]);
    return [...zipfel, bommel];
  }

  /** Punkt auf dem Gesicht: `u`, `v` in Kopfradien von der Mitte. */
  private aufKopf(u: number, v: number, aus: Vector3, ab = 1): Vector3 {
    const [x, y, z] = this.bau.kopf;
    return aus.set(u * x, v * y, Math.sqrt(Math.max(0.02, 1 - u * u - v * v)) * z).multiplyScalar(ab);
  }

  private setze(k: number, ort: Vector3, dreh: Quaternion, x = 1, y = x, z = x): void {
    const b = this.netz.knochen[k]!;
    b.matrix.compose(ort, dreh, gross.set(Math.max(WINZIG, x), Math.max(WINZIG, y), Math.max(WINZIG, z)));
    b.matrixWorldNeedsUpdate = true;
  }
  /** Wie `setze`, aber Ort und Drehung gelten im Raum des Kopfes. */
  private setzeAmKopf(k: number, ort: Vector3, dreh: Quaternion, x: number, y: number, z = x): void {
    this.setze(k, ort, dreh, x, y, z);
    this.netz.knochen[k]!.matrix.premultiply(this.kopfmatrix);
  }

  /** Legt einen Schlauch auf den Bogen a → c → b. `tang` ist danach die Richtung am Ende. */
  private lege(knochen: readonly number[], a: Vector3, c: Vector3, b: Vector3, laenge: number, dick = 1): void {
    const n = knochen.length - 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, s = 1 - t;
      v1.copy(a).multiplyScalar(s * s).addScaledVector(c, 2 * s * t).addScaledVector(b, t * t);
      tang.copy(c).sub(a).multiplyScalar(2 * s).addScaledVector(v2.copy(b).sub(c), 2 * t);
      const l = tang.length();
      tang.divideScalar(l || 1);
      // Die Drehung wandert von Knochen zu Knochen mit, sonst verwindet sich der Schlauch.
      if (i === 0) qt.setFromUnitVectors(HOCH, tang); else qt.premultiply(qu.setFromUnitVectors(tangVor, tang));
      tangVor.copy(tang);
      this.setze(knochen[i]!, v1, qt, dick, l / laenge, dick);
    }
  }

  /** Mitte des Bogens für ein Gelenk: `a`, `b` Enden, `pol` Richtung des Knicks. */
  private knicke(a: Vector3, b: Vector3, laenge: number, richtung: Vector3): Vector3 {
    v1.subVectors(b, a);
    const d = v1.length();
    v1.divideScalar(d || 1);
    richtung.addScaledVector(v1, -richtung.dot(v1));
    if (richtung.lengthSq() < 1e-6) richtung.set(0, 0, 1);
    richtung.normalize();
    const hoehe = Math.sqrt(Math.max(0, laenge * laenge - d * d)) / 2;
    return knick.addVectors(a, b).multiplyScalar(0.5).addScaledVector(richtung, hoehe * 1.45);
  }

  /** `t`: Sekunden im Zustand (für die Krümel), `dt`: Bildzeit für Haar und Mütze. */
  anwenden(p: Pose, t: number, dt: number): void {
    const { bau, rumpforte, rumpfdreh } = this, B = bau.bein;

    // Ganze Figur, gedreht um die Hüfte
    qw.setFromEuler(eul.set(p.kipp, p.gier, p.roll));
    wurzel.set(0, -B, 0).applyQuaternion(qw);
    wurzel.x += p.wurzelX * B;
    wurzel.y += p.wurzelY * B + B;
    wurzel.z += p.wurzelZ * B;
    const inGruppe = (v: Vector3): Vector3 => v.applyQuaternion(qw).add(wurzel);

    // Rumpf
    inGruppe(becken.set(p.beckenX * B, p.beckenY * B, p.beckenZ * B));
    qb.setFromEuler(eul.set(p.beckenKipp, p.beckenGier, p.beckenRoll)).premultiply(qw);
    qr.setFromEuler(eul.set(p.beuge + p.beckenKipp, p.brustGier + p.beckenGier * 0.3, p.neige + p.beckenRoll)).premultiply(qw);
    const stueck = (bau.rumpf * p.stauch) / (RUMPFKNOCHEN - 1), breit = 1 / Math.sqrt(p.stauch);
    for (let i = 0; i < RUMPFKNOCHEN; i++) {
      rumpfdreh[i]!.slerpQuaternions(qb, qr, i / (RUMPFKNOCHEN - 1));
      if (i === 0) rumpforte[0]!.copy(becken);
      else {
        qt.slerpQuaternions(rumpfdreh[i - 1]!, rumpfdreh[i]!, 0.5);
        rumpforte[i]!.copy(rumpforte[i - 1]!).addScaledVector(v1.copy(HOCH).applyQuaternion(qt), stueck);
      }
      this.setze(this.rumpf[i]!, rumpforte[i]!, rumpfdreh[i]!, breit, p.stauch, breit);
    }

    // Kopf: folgt der Brust nur zum Teil, man hält ihn unwillkürlich aufrecht.
    const oben = rumpforte[RUMPFKNOCHEN - 1]!, ky = bau.kopf[1], kz = bau.kopf[2];
    qt.slerpQuaternions(qw, qr, 0.35);
    qk.setFromEuler(eul.set(p.kopfNick, p.kopfGier, p.kopfRoll)).premultiply(qt);
    qt.slerpQuaternions(qr, qk, 0.5);
    this.kopfmitte.copy(oben).addScaledVector(v1.copy(HOCH).applyQuaternion(qt), bau.hals * p.stauch).addScaledVector(v1.copy(HOCH).applyQuaternion(qk), ky * 0.92);
    // Liegend ist der Kopf dicker als der Rumpf: Er liegt auf, statt im Boden zu versinken.
    v1.copy(HOCH).applyQuaternion(qu.copy(qk).invert());
    const halb = Math.hypot(v1.x * bau.kopf[0], v1.y * ky, v1.z * kz) * 1.07 + 0.008;
    this.kopfmitte.y = Math.max(this.kopfmitte.y, halb);
    this.kopfmatrix.compose(this.kopfmitte, qk, gross.set(1, 1, 1));
    this.setze(this.kopf, this.kopfmitte, qk);

    this.gesicht(p);
    this.haar(dt);
    this.lauf(p, inGruppe, 'L');
    this.lauf(p, inGruppe, 'R');
    this.greife(p, inGruppe, 'L');
    this.greife(p, inGruppe, 'R');
    this.gegenstaende(p, t);
    this.uhr += dt;
    this.werkzeug(p, v6.copy(this.rumpforte[1]!));
  }

  private lauf(p: Pose, inGruppe: (v: Vector3) => Vector3, s: Seite): void {
    const { bau } = this, B = bau.bein, m = s === 'L' ? 1 : -1, bein = this.beine[s], lang = bau.schuh[2];
    const kipp = p[`fuss${s}kipp`];
    // Zehen oder Ferse bleiben am Boden, wenn der Fuß abrollt.
    const dreh = kipp > 0 ? lang * 0.85 : -lang * 0.45;
    qt.setFromAxisAngle(HOCH, m * p[`fuss${s}dreh`]);
    ziel.set(0, this.knoechel, -dreh).applyAxisAngle(v2.set(1, 0, 0), kipp);
    ziel.z += dreh;
    ziel.applyQuaternion(qt);
    ziel.x += m * p[`fuss${s}x`] * bau.huefte;
    ziel.y += p[`fuss${s}y`] * B;
    ziel.z += p[`fuss${s}z`] * B;
    inGruppe(ziel);
    qt.multiply(qu.setFromAxisAngle(v2.set(1, 0, 0), kipp)).premultiply(qw);

    v3.set(m * bau.huefte, 0, 0).applyQuaternion(qb).add(becken);
    v4.subVectors(ziel, v3);
    const weit = v4.length(), grenze = this.beinlaenge * 1.16;
    if (weit > grenze) ziel.copy(v3).addScaledVector(v4, grenze / weit);
    this.setze(bein.schuh, ziel, qt);
    this.sohlen[s].set(0, -this.knoechel, 0).applyQuaternion(qt).add(ziel);
    const k = p[`fuss${s}knie`];
    pol.set(m * (0.12 + k), 0.12, 1).applyQuaternion(qb);
    v5.copy(v3);
    this.lege(bein.schlauch, v5, this.knicke(v5, ziel, this.beinlaenge, pol), ziel, this.beinlaenge);
  }

  private greife(p: Pose, inGruppe: (v: Vector3) => Vector3, s: Seite): void {
    const { bau, rumpforte, rumpfdreh } = this, m = s === 'L' ? 1 : -1, arm = this.arme[s], A = bau.arm, B = bau.bein;
    const oben = rumpforte[RUMPFKNOCHEN - 1]!, amKopf = p[`hand${s}kopf`], imRaum = p[`hand${s}raum`];
    // Die Schulter geht mit, wenn der Arm nach oben greift.
    schulter.set(m * bau.schulter, bau.rumpf * -0.13 * p.stauch + stufe(0, 0.9, p[`hand${s}y`]) * 0.03, 0).applyQuaternion(qr).add(oben);
    ziel.set(m * p[`hand${s}x`] * A, p[`hand${s}y`] * A, p[`hand${s}z`] * A).applyQuaternion(qr).add(schulter);
    if (amKopf !== 0) {
      v3.set(m * p[`hand${s}kx`] * bau.kopf[0], p[`hand${s}ky`] * bau.kopf[1], p[`hand${s}kz`] * bau.kopf[2]).applyQuaternion(qk).add(this.kopfmitte);
      ziel.lerp(v3, amKopf);
    }
    if (imRaum !== 0) ziel.lerp(inGruppe(v3.set(m * p[`hand${s}rx`] * B, p[`hand${s}ry`] * B, p[`hand${s}rz`] * B)), imRaum);

    // Nicht durch den eigenen Bauch greifen
    const hand = bau.hand;
    v3.subVectors(ziel, becken);
    v4.subVectors(oben, becken);
    const anteil = v3.dot(v4) / Math.max(1e-6, v4.lengthSq());
    if (anteil > -0.15 && anteil < 1.02) {
      const a = klemme(anteil, 0, 1), g = a * (RUMPFKNOCHEN - 1), i = Math.min(RUMPFKNOCHEN - 2, Math.floor(g));
      qt.slerpQuaternions(rumpfdreh[i]!, rumpfdreh[i + 1]!, g - i);
      v4.lerpVectors(rumpforte[i]!, rumpforte[i + 1]!, g - i);
      v3.subVectors(ziel, v4).applyQuaternion(qu.copy(qt).invert());
      const r = profilradius(bau.profil, a), rx = r + hand * 0.75, rz = r * bau.tiefe + hand * 0.75, d = Math.hypot(v3.x / rx, v3.z / rz);
      const nah = stufe(-0.15, 0, anteil) * (1 - stufe(0.9, 1.02, anteil));
      if (d < 1) {
        if (d < 0.05) v3.z += rz * 0.2;
        const mal = mische(1, 1 / Math.max(0.2, Math.hypot(v3.x / rx, v3.z / rz)), nah);
        v3.x *= mal;
        v3.z *= mal;
        ziel.copy(v3).applyQuaternion(qt).add(v4);
      }
    }
    // … und nicht durch den Kopf
    v3.subVectors(ziel, this.kopfmitte).applyQuaternion(qu.copy(qk).invert());
    const [kx, ky, kz] = bau.kopf, nahK = Math.hypot(v3.x / (kx + hand * 0.7), v3.y / (ky + hand * 0.7), v3.z / (kz + hand * 0.7));
    if (nahK < 1 && nahK > 0.05) ziel.copy(v3.multiplyScalar(mische(1 / nahK, 1, klemme(amKopf, 0, 1)))).applyQuaternion(qk).add(this.kopfmitte);
    ziel.y = Math.max(ziel.y, hand * 0.8);

    v3.subVectors(ziel, schulter);
    const weit = v3.length();
    if (weit > A * 1.05) ziel.copy(schulter).addScaledVector(v3, (A * 1.05) / weit);

    const ell = p[`hand${s}ell`];
    pol.set(m * mische(0.45, 1, ell), mische(-0.5, 0.25, ell), mische(-0.8, -0.1, ell)).applyQuaternion(qr);
    // Der Handteller sitzt vor dem Handgelenk; der Schlauch endet deshalb kurz vorher.
    v5.copy(schulter);
    v6.copy(ziel);
    this.lege(arm.schlauch, v5, this.knicke(v5, v6, A, pol), v6, A);

    // Hand: y = Finger, x = Daumen
    const auf = klemme(p[`hand${s}auf`], 0, 1);
    v3.copy(tang).lerp(v1.copy(HOCH).applyQuaternion(qr), auf * 0.92).normalize();
    v4.set(-m * mische(0.35, 1.2, auf), 1 - auf, 0.7 * (1 - auf)).applyQuaternion(qr);
    v4.addScaledVector(v3, -v4.dot(v3)).normalize();
    v5.crossVectors(v4, v3);
    qt.setFromRotationMatrix(mt.makeBasis(v4, v3, v5));
    this.setze(arm.hand, ziel, qt);
    this.haende[s].copy(ziel).addScaledVector(v3, hand * 0.5);
    const d = klemme(p[`hand${s}daumen`], 0, 1), z = klemme(p[`hand${s}finger`], 0, 1);
    // Daumen: angelegt schräg nach vorn, beim „Ja“ steht er senkrecht ab.
    qu.setFromAxisAngle(VORN, mische(-0.55, -1.45, d)).premultiply(qt);
    v1.set(hand * 0.5, hand * mische(0.2, 0.5, d), 0).applyQuaternion(qt).add(ziel);
    this.setze(arm.daumen, v1, qu, mische(0.9, 1.15, d), mische(0.8, 1.6, d));
    v1.set(0, hand * mische(0.3, 0.85, z), 0).applyQuaternion(qt).add(ziel);
    this.setze(arm.finger, v1, qt, mische(0.05, 1, z), z);
  }

  private gesicht(p: Pose): void {
    const [kx, ky, kz] = this.bau.kopf;
    // Dreht einen Gesichtsteil flach auf die Wölbung.
    const flach = (ort: Vector3, winkel: number): Quaternion => {
      v2.set(ort.x / (kx * kx), ort.y / (ky * ky), ort.z / (kz * kz)).normalize();
      v3.crossVectors(HOCH, v2).normalize();
      v4.crossVectors(v2, v3);
      qt.setFromRotationMatrix(mu.makeBasis(v3, v4, v2));
      return winkel ? qt.multiply(qu.setFromAxisAngle(VORN, winkel)) : qt;
    };
    // Strich entlang einer Linie auf dem Gesicht
    const strich = (knochen: readonly number[], punkt: (t: number, aus: Vector3) => Vector3, dick: number): void => {
      const n = knochen.length - 1;
      for (let i = 0; i <= n; i++) {
        const t = i / n, e = 0.05;
        punkt(t + e, v2);
        tang.copy(v2).sub(punkt(t - e, v3)).divideScalar(2 * e);
        const l = tang.length();
        tang.divideScalar(l || 1);
        if (i === 0) qt.setFromUnitVectors(HOCH, tang); else qt.premultiply(qu.setFromUnitVectors(tangVor, tang));
        tangVor.copy(tang);
        this.setzeAmKopf(knochen[i]!, punkt(t, v1), qt, dick, dick > 0.02 ? l : WINZIG);
      }
    };

    const offen = stufe(0.12, 0.3, p.auge), abstand = 0.36, blickX = p.blickX * 0.1, blickY = p.blickY * 0.09;
    for (const s of ['L', 'R'] as const) {
      const m = s === 'L' ? 1 : -1, u = m * abstand + blickX, v = 0.06 + blickY;
      this.aufKopf(u, v, v1, 1.004);
      this.setzeAmKopf(this.augen[s], v1, flach(v1, 0), offen * mische(0.92, 1.05, p.auge), offen * p.auge * 1.02, offen);
      strich(this.lider[s], (t, aus) => {
        const x = t * 2 - 1;
        return this.aufKopf(m * abstand + x * 0.15, 0.02 + p.lid * 0.13 * (0.5 - x * x), aus, 1.004);
      }, 1 - offen);
      const bu = m * (abstand + 0.02), bv = 0.42 + p.braue * 0.13 + blickY * 0.4;
      // Außen nach innen; bei zorn 1 liegt das innere Ende tiefer.
      this.aufKopf(bu, bv, v1, 1.09);
      const halb = 0.155 * kx;
      flach(v1, m * p.zorn * 0.42 + Math.PI / 2 - m * 0.1);
      v2.copy(HOCH).applyQuaternion(qt);
      v1.addScaledVector(v2, -halb);
      this.setzeAmKopf(this.brauen[s], v1, qt, 1, halb * 2);
    }
    const auf = p.mundAuf, mv = -0.5;
    strich(this.mund, (t, aus) => {
      const x = t * 2 - 1;
      return this.aufKopf(x * 0.21 * p.mundBreit, mv + p.mundBogen * 0.17 * (x * x - 0.45), aus, 1.005);
    }, 1 - stufe(0.08, 0.2, auf));
    const weit = stufe(0.05, 0.2, auf);
    this.aufKopf(0, mv - 0.02, v1, 1.003);
    this.setzeAmKopf(this.mundOffen, v1, flach(v1, 0), weit * kx * 0.21 * mische(0.62, 1, klemme(p.mundBreit - auf * 0.2, 0, 1)), weit * ky * 0.27 * Math.min(1.1, auf + 0.12), weit);
  }

  private haar(dt: number): void {
    const { bau, schmuck, schwung } = this, [kx, ky, kz] = bau.kopf;
    schwung.schritt(kopfwelt.multiplyMatrices(this.gruppe.matrixWorld, this.kopfmatrix), dt);
    const weg = schwung.weg;
    // Punkte im Kopfraum, dann in die Gruppe
    const raus = (v: Vector3): Vector3 => v.applyMatrix4(this.kopfmatrix);
    if (bau.schmuck === 'tolle') {
      raus(v3.set(0, ky * 0.72, kz * 0.28));
      raus(v4.set(weg.x * 0.4, ky * 0.72 + 0.17 + weg.y * 0.3, kz * 0.28 - 0.02 + weg.z * 0.4));
      raus(v5.set(0.02 + weg.x, ky * 0.72 + 0.15 + weg.y, kz * 0.28 + 0.13 + weg.z));
      this.lege(schmuck, v3, v4, v5, 0.19);
      this.scheitel.set(0, ky + 0.14, 0);
    } else if (bau.schmuck === 'knoten') {
      schmuck.forEach((k, i) => {
        const m = i === 0 ? 1 : -1;
        v3.set(m * 0.6, 0.86, -0.12).normalize();
        v1.copy(v3).multiply(v2.set(kx, ky, kz)).multiplyScalar(1.03);
        v3.multiplyScalar(0.13).add(weg).normalize();
        qt.setFromUnitVectors(HOCH, v3);
        this.setzeAmKopf(k, v1, qt, 1, 1);
      });
      this.scheitel.set(0, ky + 0.12, 0);
    } else {
      raus(v3.set(0, ky * 0.62, -kz * 0.2));
      raus(v4.set(weg.x * 0.3, ky * 0.62 + 0.29 + weg.y * 0.25, -kz * 0.2 - 0.05 + weg.z * 0.3));
      v5.set(0.05 + weg.x, ky * 0.62 + 0.12 + weg.y, -kz * 0.2 - 0.27 + weg.z);
      // Der Zipfel fällt außen am Kopf vorbei, nicht hinein.
      const d = Math.hypot(v5.x / (kx + 0.07), v5.y / (ky + 0.07), v5.z / (kz + 0.07));
      if (d < 1) v5.divideScalar(Math.max(0.2, d));
      raus(v5);
      v4.y = Math.max(v4.y, 0.12);
      v5.y = Math.max(v5.y, 0.07);
      this.lege(schmuck.slice(0, GLIEDKNOCHEN), v3, v4, v5, 0.36);
      this.setze(schmuck[GLIEDKNOCHEN]!, v5, qt);
      this.scheitel.set(0, ky + 0.2, 0);
    }
    raus(this.scheitel);
  }

  /** Sterne, Hammer und Klebeband. Weggesteckt stecken sie wie Löffel und Schale im Rumpf. */
  private werkzeug(p: Pose, weg: Vector3): void {
    const { bau } = this, [kx, ky, kz] = bau.kopf, h = klemme(p.hammer, 0, 1), r = klemme(p.rolle, 0, 1), b = klemme(p.streifen, 0, 1), st = klemme(p.sterne, 0, 1);
    this.sterne.forEach((nr, i) => {
      const w = this.uhr * 5.2 + (i * Math.PI * 2) / 3;
      // Waagerechter Kranz um den Scheitel, leicht schräg: von oben ein Ring, von der Seite ein Auf und Ab.
      v1.set(Math.cos(w) * (kx + 0.09), ky * 0.85 + Math.sin(w) * 0.03, Math.sin(w) * (kz + 0.09)).applyQuaternion(qu.slerpQuaternions(qw, qk, 0.5)).add(this.kopfmitte);
      // Fast flach nach oben: So sehen das Alien und die Kamera hinter der Figur einen Stern und keinen Strich.
      qt.setFromEuler(eul.set(-1.05, Math.PI / 2 - w, w * 1.5));
      this.setze(nr, st > 0.02 ? v1 : weg, qt, st);
    });
    // Hammer: der Stiel steht zwischen Daumen und Fingern, wie eine Faust ihn hält.
    mt.copy(this.netz.knochen[this.arme.R.hand]!.matrix).extractBasis(v3, v4, v5);
    v3.normalize().multiplyScalar(0.8).addScaledVector(v4.normalize(), 0.6).normalize();
    v4.addScaledVector(v3, -v4.dot(v3)).normalize();
    qt.setFromRotationMatrix(mu.makeBasis(v5.crossVectors(v3, v4), v3, v4));
    this.setze(this.hammer, h > 0.02 ? this.haende.R : weg, qt, h);
    qt.slerpQuaternions(qw, qr, 0.5);
    this.setze(this.rolle, r > 0.02 ? this.haende.L : weg, qt, r);
    v3.subVectors(this.haende.R, this.haende.L);
    const lang = v3.length();
    qt.setFromUnitVectors(HOCH, v3.divideScalar(lang || 1));
    this.setze(this.streifen, b > 0.02 ? this.haende.L : weg, qt, b, b * lang, b);
  }

  private gegenstaende(p: Pose, t: number): void {
    const { bau } = this, l = klemme(p.loeffel, 0, 1), s = klemme(p.schale, 0, 1), k = klemme(p.kruemel, 0, 1);
    // Weggesteckt sind sie winzig und stecken im Rumpf.
    const weg = v6.copy(this.rumpforte[1]!);
    // Löffel: beim Graben in Verlängerung der Hand, beim Essen zeigt er zum Mund.
    const handK = this.netz.knochen[this.arme.R.hand]!.matrix;
    qt.setFromRotationMatrix(handK);
    v3.copy(HOCH).applyQuaternion(qt);
    this.aufKopf(0, -0.5, v4).applyMatrix4(this.kopfmatrix).sub(this.haende.R).normalize();
    v3.lerp(v4, s).normalize();
    v4.copy(VORN).applyQuaternion(qk).lerp(HOCH, s);
    v4.addScaledVector(v3, -v4.dot(v3)).normalize();
    qt.setFromRotationMatrix(mt.makeBasis(v5.crossVectors(v3, v4), v3, v4));
    this.setze(this.loeffel, v1.copy(weg).lerp(this.haende.R, l), qt, l * mische(0.84, 0.62, s));
    v1.copy(this.haende.L);
    v1.y += bau.hand * 0.35;
    qt.slerpQuaternions(qw, qr, 0.2);
    this.setze(this.schale, v2.copy(weg).lerp(v1, s), qt, s);

    this.kruemel.forEach((nr, i) => {
      // Jeder Krümel fliegt einmal je Stich im Bogen nach hinten.
      const u = (((t * GRABTAKT - 0.46 - i * 0.03) % 1) + 1) % 1, f = u * 1.15;
      const da = k * (1 - stufe(0.62, 0.8, u)) * stufe(0, 0.04, u) * (t * GRABTAKT > 0.46 + i * 0.03 ? 1 : 0);
      v1.set((i - 1.5) * 0.09 * (0.4 + f * 1.8), 0.09 + f * (1.05 + i * 0.12) - f * f * 1.75, 0.3 + (i % 2) * 0.05 - f * (0.75 + i * 0.08));
      v1.y = Math.max(0.02, v1.y);
      qt.setFromEuler(eul.set(u * 9 + i, u * 5, 0));
      this.setze(nr, da > 0.02 ? v1 : weg, qt, da);
    });
  }

  entsorgen(): void {
    this.farbnetz.geometry.dispose();
    this.farbnetz.skeleton.dispose();
    for (const k of this.netz.knochen) k.removeFromParent();
    this.farbnetz.removeFromParent();
    this.umrissnetz.removeFromParent();
  }
}
