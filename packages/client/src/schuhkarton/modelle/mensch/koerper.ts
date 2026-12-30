/**
 * Baut eine Figur und legt ihr eine Haltung an. Die Haltung kommt fertig überblendet aus pose.ts; hier
 * wird daraus die Lage jedes Knochens, alles im Raum der Gruppe (Ursprung zwischen den Füßen).
 */
import { Matrix4, Quaternion, Skeleton, SkinnedMesh, Sphere, Vector3, Euler, type Object3D } from 'three';

import { Benommen } from './benommen';
import { beinlaenge, knoechel, type Koerperbau, type Kopfschmuck } from './figuren';
import { Nachschwung } from './nachschwung';
import { farbton, Netzbauer } from './netz';
import type { Pose, Seite } from './pose';
import { klemme, mische, stufe } from './rechnen';
import type { Werkstoffe } from './werkstoffe';

export type Guete = 'hoch' | 'niedrig';

const TINTE = '#2d2a32';
const HOCH = new Vector3(0, 1, 0);
const VORN = new Vector3(0, 0, 1);
/** Ein Knochen auf 0 ließe die Normalen verschwinden; so klein sieht man ihn auch so nicht. */
const WINZIG = 0.004;
const RUMPFKNOCHEN = 4;
const GLIEDKNOCHEN = 5;
/** Härte, Reibung, Durchhang und Grenze des Nachschwungs. */
const FEDER: Record<Kopfschmuck, readonly [number, number, number, number]> = {
  tolle: [240, 10, 0.03, 0.06], knoten: [330, 11, 0.02, 0.045], muetze: [110, 7, 0.1, 0.17], suedwester: [260, 9, 0.02, 0.05], locken: [280, 9, 0.012, 0.022], pinguin: [260, 8, 0.02, 0.04],
  dino: [210, 8, 0.02, 0.045], kochmuetze: [170, 8, 0.025, 0.06],
};
/** Die Lockenwolke als Kugel im Raum des Kopfes: Darauf liegt der Kopf, und die Hände bleiben draußen. */
const WOLKE = { mitte: new Vector3(0, 0.06, -0.085), radius: 0.255 } as const;
/** Um diese Achse klappt die Nackenkrempe des Südwesters, und so weit reicht sie nach hinten. */
const NACKEN = { y: 0.045, z: -0.185, lang: 0.18, faellt: 0.42 } as const;

/** Der Schnabel im Raum des Kopfes: wo er ansetzt und seine Spitze. Darauf liegt ein Pinguin nicht, er dreht ihn weg. */
const SCHNABEL = { v: -0.2, lang: 0.13 } as const;
/** So weit stehen die Ohrenschützer über den Kopf hinaus. */
const OHRSCHUTZ = 0.05;
/** Um diese Achse im Raum des Beckens heben sich die Frackschöße, und dort enden sie. */
const SCHOESSE = { y: 0.06, z: -0.2, tief: -0.112, hinten: -0.232 } as const;
/** Der Kamm des Dinos. Auf der Kapuze: Winkel vom Scheitel nach hinten, Höhe, halbe Länge. Auf dem Rücken: Anteil des Rumpfs, Höhe, halbe Länge. */
const KAMM = {
  kopf: [[-0.1, 0.058, 0.04], [0.47, 0.088, 0.052], [1.04, 0.086, 0.052], [1.58, 0.062, 0.044]],
  ruecken: [[0.8, 0.058, 0.04], [0.52, 0.066, 0.046], [0.24, 0.06, 0.044]],
} as const;
/** So dick ist die Kapuze, in Anteilen des Kopfs. */
const KAPUZE = 0.11;
/** Der Schwanz im Raum des Beckens: So weit hinter dem Körper endet er. */
const SCHWANZ = { lang: 0.27, hinten: 0.21, hoch: 0.045 } as const;
/** Die Kochmütze steht auf dieser Achse, ab `fuss` ist sie weich. Die Haube reicht um `mitte` herum `weit` zur Seite und `hoch` nach oben und unten. */
const KOCHMUETZE = { achse: new Vector3(0, 1, -0.3).normalize(), fuss: 0.16, mitte: new Vector3(0, 0.27, -0.045), weit: 0.272, hoch: 0.115 } as const;
/** Ruhelage einer Flosse: seitlich ab und etwas nach vorn, die breite Seite waagerecht. Von dort dreht sie sich ohne Umschlag überallhin, wo Hände hinkommen. */
const FLOSSE = Object.fromEntries((['L', 'R'] as const).map((s) => {
  const r = new Vector3(s === 'L' ? 0.95 : -0.95, 0, 0.3).normalize();
  return [s, new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(r, HOCH), r, HOCH))];
})) as Record<Seite, Quaternion>;

interface Arm { schlauch: number[]; hand: number; daumen: number; finger: number }
interface Bein { schlauch: number[]; schuh: number }
/** Ring um Kopf oder Hals: `mitte(w)` läuft einmal herum oder nur über den `bogen`, der Querschnitt ist `a` breit und `b` dick. `netz` spart, wo er dünn ist. */
type Wulst = (knochen: number, farbe: string, mitte: (w: number, p: Vector3) => void, hoch: Vector3, a: number, b: number, bogen?: readonly [von: number, bis: number], netz?: readonly [um: number, quer: number]) => void;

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
const qw = new Quaternion(), qb = new Quaternion(), qr = new Quaternion(), qk = new Quaternion(), qt = new Quaternion(), qu = new Quaternion(), qf = new Quaternion();
const mt = new Matrix4(), mu = new Matrix4(), kopfwelt = new Matrix4();
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), v6 = new Vector3(), gross = new Vector3();
const wurzel = new Vector3(), becken = new Vector3(), schulter = new Vector3(), ziel = new Vector3(), knick = new Vector3(), pol = new Vector3();
const tang = new Vector3(), tangVor = new Vector3();

export class Koerper {
  readonly farbnetz: SkinnedMesh;
  readonly umrissnetz: SkinnedMesh;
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
  private readonly schmuck: number[];
  /** Sterne und Spiralaugen, wenn ihr schlecht ist. */
  readonly benommen: Benommen;
  private readonly schwung: Nachschwung;
  private readonly beinlaenge: number;
  private readonly knoechel: number;

  constructor(private readonly gruppe: Object3D, private readonly bau: Koerperbau, werkstoffe: Werkstoffe, guete: Guete) {
    const n = (this.netz = new Netzbauer(gruppe)), f = bau.farben, fein = guete === 'hoch', vogel = bau.schmuck === 'pinguin', dino = bau.schmuck === 'dino';
    const [kx, ky, kz] = bau.kopf;
    this.knoechel = knoechel(bau);
    this.beinlaenge = beinlaenge(bau);

    const hosenbund = bau.schmuck === 'muetze'
      ? [{ farbe: f.saum, bis: 0.1 }, { farbe: f.oben, bis: 1 }]
      : bau.schmuck === 'knoten'
        ? [{ farbe: f.hose, bis: 0.2 }, { farbe: f.oben, bis: 0.44 }, { farbe: f.saum, bis: 0.54 }, { farbe: f.oben, bis: 1 }]
        : bau.schmuck === 'suedwester' || vogel || dino
          ? [{ farbe: f.oben, bis: 1 }]
          : [{ farbe: f.hose, bis: bau.schmuck === 'locken' ? 0.5 : 0.16 }, { farbe: f.oben, bis: 1 }];
    const r0 = profilradius(bau.profil, 0);
    this.rumpf = n.schlauch({
      gelenke: RUMPFKNOCHEN, laenge: bau.rumpf, ringe: fein ? 8 : 6, spalten: fein ? 15 : 12, tiefe: bau.tiefe,
      radius: (t) => profilradius(bau.profil, t), farben: hosenbund, kappen: [bau.boden / r0, 0.6],
    });

    const arm = (seite: Seite): Arm => {
      if (vogel) {
        // Eine flache Flosse aus einem Stück, vorn rund: Hand, Daumen und Finger gibt es nur als Orte.
        const schlauch = n.schlauch({
          gelenke: GLIEDKNOCHEN, laenge: bau.arm, ringe: 6, spalten: 8, tiefe: 0.34,
          radius: (t) => bau.armDicke * (0.72 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05))), farben: [{ farbe: f.oben, bis: 1 }], kappen: [1, 1.3],
        }), handK = n.neuerKnochen();
        n.knochen[handK]!.name = `hand${seite}`;
        return { schlauch, hand: handK, daumen: n.neuerKnochen(), finger: n.neuerKnochen() };
      }
      const schlauch = n.schlauch({
        gelenke: GLIEDKNOCHEN, laenge: bau.arm, ringe: fein ? 7 : 6, spalten: fein ? 8 : 7,
        // Der Ärmel wird zur Hand hin weiter, das Handgelenk ist wieder schmal.
        radius: (t) => bau.armDicke * (t < 0.86 ? 0.96 + 0.2 * stufe(0.3, 0.86, t) : 0.72),
        farben: [{ farbe: f.oben, bis: 0.86 }, { farbe: f.haut, bis: 1 }], offen: { ende: true },
      });
      const h = bau.hand, handK = n.neuerKnochen(), daumen = n.neuerKnochen(), finger = n.neuerKnochen();
      n.knochen[handK]!.name = `hand${seite}`;
      n.kugel(handK, f.haut, [0, h * 0.5, 0], [h * 0.84, h, h * 0.7], fein ? [6, 8] : [5, 7]);
      n.kugel(daumen, f.haut, [0, h * 0.42, 0], [h * 0.3, h * 0.55, h * 0.3], [4, 6], { umriss: 0.45 });
      n.kugel(finger, f.haut, [0, h * 0.62, 0], [h * 0.26, h * 0.8, h * 0.26], [5, 6]);
      return { schlauch, hand: handK, daumen, finger };
    };
    this.arme = { L: arm('L'), R: arm('R') };

    const bein = (seite: Seite): Bein => {
      const [sb, sh, sl] = bau.schuh;
      const schlauch = n.schlauch({
        gelenke: GLIEDKNOCHEN, laenge: this.beinlaenge, ringe: fein ? 6 : 5, spalten: fein ? 8 : 7,
        radius: (t) => bau.beinDicke * (t < 0.74 ? 1.08 : 0.8),
        farben: [{ farbe: f.hose, bis: 0.74 }, { farbe: vogel ? f.hose : f.akzent, bis: 1 }], offen: { ende: true },
      });
      const schuh = n.neuerKnochen();
      n.knochen[schuh]!.name = `schuh${seite}`;
      if (vogel) {
        // Watschelfuß: vorn breit, mit drei Zehen.
        n.kugel(schuh, f.schuh, [0, sh - this.knoechel, sl * 0.3], [sb, sh, sl * 0.86], fein ? [6, 9] : [5, 8], {
          form: (p) => { if (p.y < -sh * 0.5) p.y = -sh; p.x *= 1 + 0.3 * (p.z / sl); p.y *= 1 - 0.3 * (p.z / sl); if (p.y < -sh * 0.5) p.y = -sh; },
        });
        for (const z of [-1, 0, 1]) n.kugel(schuh, f.schuh, [z * sb * 0.72, sh * 0.62 - this.knoechel, sl * (z ? 0.98 : 1.08)], [sb * 0.36, sh * 0.62, sl * 0.3], [4, 6]);
        return { schlauch, schuh };
      }
      // Unten abgeflacht; der Ursprung liegt am Knöchel.
      n.kugel(schuh, f.schuh, [0, sh - this.knoechel, sl * 0.36], [sb, sh, sl], fein ? [7, 10] : [6, 8], {
        form: (p) => {
          if (p.y < -sh * 0.62) p.y = -sh;
          p.x *= 1 + 0.12 * (p.z / sl);
          if (p.y > 0) p.y *= 1.25 - 0.35 * (p.z / sl);
        },
      });
      if (dino) for (const z of [-1, 0, 1]) n.kugel(schuh, f.saum, [z * sb * 0.58, sh * 0.72 - this.knoechel, sl * (z ? 1.1 : 1.22)], [0.014, 0.015, 0.018], [3, 5], { umriss: 0.5 });
      return { schlauch, schuh };
    };
    this.beine = { L: bein('L'), R: bein('R') };

    // Kopf
    this.kopf = n.neuerKnochen();
    n.kugel(this.kopf, f.haut, [0, 0, 0], bau.kopf, fein ? [12, 17] : [9, 12]);
    // Unter der Kapuze stecken auch die Ohren.
    if (!vogel && !dino) for (const s of [1, -1]) n.kugel(this.kopf, f.haut, [s * kx * 0.98, -ky * 0.1, -kz * 0.05], [kx * 0.17, ky * 0.21, kz * 0.13], fein ? [5, 6] : [4, 6]);
    const nase = this.aufKopf(0, -0.12, v1);
    if (!vogel) n.kugel(this.kopf, f.hautDunkel, [nase.x, nase.y, nase.z], [0.019, 0.017, 0.017], [5, 7], { umriss: 0 });
    for (const s of [1, -1]) {
      // Wangen als flache Scheiben, der Wölbung nachgebogen.
      const m = this.aufKopf(s * 0.6, -0.32, new Vector3()), r = kx * 0.15;
      n.kugel(this.kopf, f.wange, [0, 0, 0], [r * 1.1, r * 0.8, r], fein ? [4, 10] : [4, 8], {
        umriss: 0, form: (p) => { const vorn = p.dot(m) >= 0; p.add(m); p.set(p.x / kx, p.y / ky, p.z / kz).setLength(vorn ? 1.008 : 0.95).multiply(v6.set(kx, ky, kz)); },
      });
    }
    const auge = (): number => {
      const k = n.neuerKnochen();
      n.kugel(k, TINTE, [0, 0, 0], [0.0215, 0.032, 0.009], fein ? [4, 10] : [4, 8], { umriss: 0 });
      n.kugel(k, '#fbf7ec', [0.007, 0.012, 0.0075], [0.0065, 0.0075, 0.004], [4, 6], { umriss: 0 });
      return k;
    };
    this.augen = { L: auge(), R: auge() };
    const linie = (gelenke: number): number[] =>
      n.schlauch({ gelenke, laenge: 1, ringe: (gelenke - 1) * 2, spalten: fein ? 5 : 4, radius: () => 0.0075, farben: [{ farbe: TINTE, bis: 1 }], umriss: 0, offen: { anfang: true, ende: true } });
    this.lider = { L: linie(3), R: linie(3) };
    const braue = (): number => {
      const k = n.neuerKnochen();
      n.kugel(k, f.haar, [0, 0.5, 0], [0.0095, 0.5, 0.008], fein ? [8, 6] : [6, 4], { umriss: 0 });
      return k;
    };
    this.brauen = { L: braue(), R: braue() };
    this.mund = vogel ? [] : linie(GLIEDKNOCHEN);
    this.mundOffen = n.neuerKnochen();
    if (vogel) this.baueSchnabel(fein);
    else {
      n.kugel(this.mundOffen, '#4a2032', [0, 0, 0], [1, 1, 0.008], fein ? [6, 12] : [5, 9], { umriss: 0 });
      n.kugel(this.mundOffen, '#c2604f', [0, -0.45, 0.004], [0.55, 0.36, 0.007], fein ? [4, 8] : [4, 7], { umriss: 0 });
    }

    this.schmuck = this.baueHaar(fein);
    this.schwung = new Nachschwung(...FEDER[bau.schmuck]);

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
    this.benommen = new Benommen(gruppe, bau, werkstoffe, fein);
  }

  private baueHaar(fein: boolean): number[] {
    const n = this.netz, { bau } = this, f = bau.farben, [kx, ky, kz] = bau.kopf;
    const raster = fein ? ([7, 18] as const) : ([5, 14] as const);
    const brust = this.rumpf[3]!;
    const wulst: Wulst = (knochen, farbe, mitte, hoch, a, b, [von, bis] = [0, Math.PI * 2], [um, quer] = fein ? [18, 6] : [14, 5]) => {
      const m = new Vector3(), aussen = new Vector3(), c = farbton(farbe);
      n.ringe(Array.from({ length: um + 1 }, (_, i) => {
        mitte(von + (i / um) * (bis - von), m);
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
        gelenke: GLIEDKNOCHEN, laenge: 0.19, ringe: fein ? 6 : 5, spalten: fein ? 10 : 8, tiefe: 0.8,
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
    if (bau.schmuck === 'suedwester') return this.baueSuedwester(fein, wulst);
    if (bau.schmuck === 'locken') return this.baueLocken(fein, wulst);
    if (bau.schmuck === 'pinguin') return this.baueFrack(fein, wulst);
    if (bau.schmuck === 'dino') return this.baueDino(fein);
    if (bau.schmuck === 'kochmuetze') return this.baueKoch(fein, wulst);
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
      gelenke: GLIEDKNOCHEN, laenge: 0.36, ringe: fein ? 8 : 6, spalten: fein ? 11 : 9,
      radius: (t) => mische(0.148, 0.03, Math.pow(t, 0.8)), farben: [{ farbe: f.akzent, bis: 1 }],
    });
    const bommel = n.neuerKnochen();
    n.kugel(bommel, f.saum, [0, 0.03, 0], [0.056, 0.054, 0.056], fein ? [8, 12] : [6, 8]);
    return [...zipfel, bommel];
  }

  /** Stoff, der auf dem Rumpf liegt und sich mit ihm biegt: je Zeile Anteil des Rumpfs, Winkel der Mitte (0 = vorn) und halbe Breite in Metern. */
  private auflage(farbe: string, zeilen: readonly (readonly [t: number, winkel: number, halb: number])[], dick = 0.011, umriss = 0.6): void {
    const { bau } = this, c = farbton(farbe), quer = [-1, -0.5, 0, 0.5, 1, 1, -1], unten = -bau.boden / bau.rumpf;
    // Unter 0 geht es um die Rundung des Bodens herum.
    const radius = (t: number): number => profilradius(bau.profil, t) * (t < 0 ? Math.sqrt(Math.max(0, 1 - (t / unten) ** 2)) : 1);
    const punkt = (t: number, w: number, ab: number): Vector3 => {
      const r = radius(t), hoch = Math.min(1, t + 0.03), tief = Math.max(unten, t - 0.03), steil = (radius(hoch) - radius(tief)) / ((t < 0.03 ? hoch - tief : 0.06) * bau.rumpf);
      return new Vector3(Math.sin(w) * r, t * bau.rumpf, Math.cos(w) * r * bau.tiefe).addScaledVector(new Vector3(Math.sin(w), -steil, Math.cos(w)).normalize(), ab);
    };
    const netz = zeilen.map(([t, w, halb]) => quer.map((q, i) => punkt(t, w + (q * halb) / radius(t), i < 5 ? dick : -0.01)));
    const ende = ([t, w]: readonly [number, number, number]): Vector3 => punkt(t, w, 0);
    this.netz.ringe(netz, {
      farbe: () => c, umriss,
      gewicht: (ring) => { const g = Math.max(0, zeilen[ring]![0]) * (RUMPFKNOCHEN - 1), i = Math.min(RUMPFKNOCHEN - 2, Math.floor(g)); return [[this.rumpf[i]!, 1 - (g - i)], [this.rumpf[i + 1]!, g - i]]; },
    }, ende(zeilen[0]!), ende(zeilen.at(-1)!));
  }

  /** Regenhut mit vorn hochgeschlagener, hinten langer Krempe, dazu Kragen, Knopfleiste und Taschen des Mantels. */
  private baueSuedwester(fein: boolean, wulst: Wulst): number[] {
    const n = this.netz, { bau } = this, f = bau.farben, [kx, ky, kz] = bau.kopf, raster = fein ? ([6, 18] as const) : ([4, 14] as const);
    n.schale(this.kopf, f.haar, bau.kopf, new Vector3(0, 1, -0.5), (a) => 1.78 - 0.3 * Math.cos(a) + 0.05 * Math.cos(3 * a), raster, 0.05);
    const polachse = new Vector3(0, 1, -0.22).normalize(), x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, polachse), rand = 1.2;
    n.schale(this.kopf, f.oben, [kx, ky * 1.12, kz], polachse, () => rand, raster, 0.13);
    const amRand = (w: number, mal: number, aus: Vector3): Vector3 => aus.copy(polachse).multiplyScalar(Math.cos(rand)).addScaledVector(x, Math.sin(rand) * Math.sin(w)).addScaledVector(z, Math.sin(rand) * Math.cos(w)).multiply(v6.set(kx, ky * 1.12, kz)).multiplyScalar(mal);
    wulst(this.kopf, f.saum, (w, p) => amRand(w, 1.13, p), polachse, 0.02, 0.012);
    // Naht über den Hut: Von oben zeigt sie, wohin die Figur schaut.
    wulst(this.kopf, f.saum, (w, p) => p.copy(polachse).multiplyScalar(Math.cos(w)).addScaledVector(z, Math.sin(w)).multiply(v6.set(kx, ky * 1.12, kz)).multiplyScalar(1.125), x, 0.012, 0.012, [-1.1, 1.1]);
    const nacken = n.neuerKnochen(), seiten = n.neuerKnochen(), c = farbton(f.oben), um = fein ? 22 : 16;
    // Von innen oben über die Kante nach innen unten. 0 = vorn.
    const schnitt = [[0, 0.008], [0.55, 0.008], [1, 0.003], [0.98, -0.012], [0.5, -0.012], [0, -0.014]] as const, krempe = schnitt.map(([weit, dick]) => Array.from({ length: um }, (_, j) => {
      const w = (j / um) * Math.PI * 2, hinten = stufe(0.1, -0.95, Math.cos(w)), vorn = stufe(0.3, 1, Math.cos(w));
      const lang = 0.06 + hinten * (NACKEN.lang - 0.06), neigt = vorn * 0.75 - 0.18 - hinten * (NACKEN.faellt - 0.18);
      const p = amRand(w, 1.08, new Vector3()), aussen = p.clone().addScaledVector(polachse, -p.dot(polachse)).normalize();
      return p.addScaledVector(aussen, weit * lang * Math.cos(neigt)).addScaledVector(polachse, weit * lang * Math.sin(neigt) + dick);
    }));
    n.ringe(krempe, {
      farbe: () => c, umriss: 1,
      gewicht: (ring, j) => { const h = stufe(-0.05, -0.8, Math.cos((j / um) * Math.PI * 2)), a = schnitt[ring]![0]; return [[this.kopf, (1 - h) * (1 - a)], [seiten, (1 - h) * a], [nacken, h]]; },
    });
    const y = bau.rumpf * 0.97;
    wulst(this.rumpf[3]!, f.saum, (w, p) => p.set(Math.sin(w) * 0.098, y - Math.cos(w) * 0.01, Math.cos(w) * 0.088), HOCH, 0.028, 0.02);
    this.auflage(f.saum, [[0.02, 0, 0.02], [0.3, 0, 0.02], [0.6, 0, 0.02], [0.88, 0, 0.018]]);
    for (const s of [1, -1]) this.auflage(f.saum, [[0.14, s * 0.62, 0.036], [0.24, s * 0.6, 0.04], [0.4, s * 0.6, 0.04]]);
    return [nacken, seiten];
  }

  /** Lockenwolke mit Haarband, dazu Latz und Träger der Hose. */
  private baueLocken(fein: boolean, wulst: Wulst): number[] {
    const n = this.netz, { bau } = this, f = bau.farben, [kx, ky, kz] = bau.kopf;
    n.schale(this.kopf, f.haar, bau.kopf, new Vector3(0, 1, -0.45), (a) => 1.6 - 0.22 * Math.cos(a) + 0.06 * Math.cos(2 * a), fein ? [5, 18] : [4, 14], 0.09);
    const wolke = n.neuerKnochen(), { mitte, radius } = WOLKE, kern = radius * 0.8, locke = radius * 0.4;
    n.kugel(wolke, f.haar, [mitte.x, mitte.y, mitte.z], [kern, kern, kern], fein ? [7, 10] : [5, 8]);
    // Vorn hört die Wolke hinter dem Haarband auf, sonst sähe man es von oben nicht.
    for (const [x, y, z] of [[0.5, 0.95, 0.02], [-0.5, 0.95, 0.02], [0, 0.95, -0.5], [0.95, 0.35, 0.02], [-0.95, 0.35, 0.02], [0.75, 0.45, -0.62], [-0.75, 0.45, -0.62], [0.85, -0.4, -0.35], [-0.85, -0.4, -0.35], [0, 0.12, -1], [0.45, -0.5, -0.75], [-0.45, -0.5, -0.75]] as const) {
      v1.set(x, y, z).normalize().multiplyScalar(radius - locke).add(mitte);
      n.kugel(wolke, f.haar, [v1.x, v1.y, v1.z], [locke, locke, locke], fein ? [6, 10] : [4, 7]);
    }
    const achse = new Vector3(0, -0.5, 1).normalize(), quer = new Vector3(1, 0, 0), hoch = new Vector3().crossVectors(achse, quer);
    // Die Enden laufen hinter die Ohren und verschwinden in den Locken.
    wulst(this.kopf, f.akzent, (w, p) => { p.copy(achse).multiplyScalar(0.1).addScaledVector(quer, Math.sin(w)).addScaledVector(hoch, Math.cos(w)).multiply(v6.set(kx, ky, kz)).multiplyScalar(1.15); p.z -= 0.075 * (1 - Math.cos(w)); }, achse, 0.036, 0.024, [-1.7, 1.7]);
    // Der Pony davor
    for (const x of [-0.62, 0, 0.62]) { this.aufKopf(x, 0.72 - x * x * 0.4, v1, 1.02); n.kugel(this.kopf, f.haar, [v1.x, v1.y, v1.z], [0.058, 0.042, 0.042], fein ? [6, 9] : [4, 7]); }

    this.auflage(f.hose, [[0.42, 0, 0.07], [0.6, 0, 0.068], [0.8, 0, 0.056]]);
    for (const s of [1, -1]) {
      this.auflage(f.hose, [[0.74, s * 0.46, 0.014], [0.9, s * 0.66, 0.014], [0.97, s * 1.25, 0.014], [0.97, s * 1.9, 0.014], [0.86, s * 2.45, 0.014], [0.45, s * 2.85, 0.014]], 0.016);
      n.kugel(this.rumpf[2]!, f.saum, [s * 0.042, bau.rumpf * 0.74, profilradius(bau.profil, 0.74) * bau.tiefe * 0.93 + 0.012], [0.011, 0.011, 0.007], [4, 6], { umriss: 0 });
    }
    return [wolke];
  }

  /** Oben fest am Kopf, unten beweglich: Der Unterschnabel ist der Mund. */
  private baueSchnabel(fein: boolean): void {
    const n = this.netz, f = this.bau.farben, ort = this.aufKopf(0, SCHNABEL.v, v1), lang = SCHNABEL.lang / 2, netz = fein ? ([6, 9] as const) : ([5, 8] as const);
    const spitz = (hoch: number) => (p: Vector3): void => { const t = (p.z + lang) / (2 * lang); p.x *= 1.1 - 0.75 * t * t; p.y = p.y * (1.05 - 0.6 * t) + hoch * t * t; };
    n.kugel(this.kopf, f.hautDunkel, [0, ort.y + 0.008, ort.z + lang * 0.55], [0.056, 0.03, lang], netz, { form: spitz(-0.014) });
    n.kugel(this.mundOffen, '#d9701a', [0, -0.01, lang * 0.5], [0.046, 0.018, lang * 0.86], netz, { form: spitz(0.004) });
  }

  /** Dunkle Haube mit herzförmigem Gesicht, Ohrenschützer, weißer Bauch, Fliege, Knöpfe und hinten zwei Frackschöße. */
  private baueFrack(fein: boolean, wulst: Wulst): number[] {
    const n = this.netz, { bau } = this, f = bau.farben, [kx, ky] = bau.kopf;
    // Vom Hinterkopf aus nach vorn gezogen. Über der Stirn (a = 0) läuft sie spitz zu, unter dem Kinn geht das Weiß in den Bauch über.
    n.schale(this.kopf, f.haar, bau.kopf, new Vector3(0, 0.25, -1), (a) => 2.1 - 0.12 * Math.cos(a) + 0.14 * Math.cos(2 * a) + 0.36 * Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / 0.3) ** 2)), fein ? [6, 24] : [5, 18], 0.05);
    wulst(this.kopf, f.akzent, (w, p) => p.set(Math.sin(w) * kx, Math.cos(w) * ky, -0.01).multiplyScalar(1.1), VORN, 0.022, 0.016, [-1.5, 1.5]);
    for (const s of [1, -1]) {
      n.kugel(this.kopf, f.akzent, [s * (kx + 0.012), -0.01, -0.01], [0.044, 0.074, 0.07], fein ? [6, 10] : [5, 8]);
      n.kugel(this.kopf, f.saum, [s * (kx + 0.04), -0.01, -0.01], [0.022, 0.036, 0.034], fein ? [4, 8] : [3, 6], { umriss: 0 });
    }
    this.auflage(f.saum, [[-0.21, 0, 0.05], [-0.14, 0, 0.11], [0, 0, 0.155], [0.2, 0, 0.17], [0.42, 0, 0.16], [0.62, 0, 0.13], [0.8, 0, 0.095], [0.95, 0, 0.075]], 0.013, 0);
    const vorn = (t: number): number => profilradius(bau.profil, t) * bau.tiefe;
    for (const t of [0.36, 0.56]) n.kugel(this.rumpf[t < 0.5 ? 1 : 2]!, f.haar, [0, t * bau.rumpf, vorn(t) + 0.009], [0.016, 0.016, 0.008], [4, 8], { umriss: 0 });
    // Fliege
    const y = bau.rumpf * 0.86, z = vorn(0.86) + 0.026, brust = this.rumpf[3]!;
    for (const s of [1, -1]) n.kugel(brust, f.akzent, [s * 0.043, y, z - 0.006], [0.044, 0.036, 0.016], fein ? [5, 8] : [4, 7], { form: (p) => { p.y *= 0.55 + 0.75 * Math.max(0, (p.x * s) / 0.044 + 0.35); } });
    n.kugel(brust, f.akzent, [0, y, z + 0.004], [0.018, 0.02, 0.016], [5, 7]);
    // Frackschöße
    const c = farbton(f.oben), r0 = profilradius(bau.profil, 0), schoesse = n.neuerKnochen();
    const zeilen = [[0.34, profilradius(bau.profil, 0.34) + 0.004, 0.052], [0.18, profilradius(bau.profil, 0.18) + 0.013, 0.062], [0, r0 + 0.034, 0.06], [-0.16, r0 + 0.046, 0.044], [-0.27, r0 + 0.056, 0.02]] as const;
    for (const s of [1, -1]) {
      const punkt = (t: number, r: number, halb: number, q: number, ab: number): Vector3 => { const w = Math.PI - s * 0.33 + (q * halb) / r; return new Vector3(Math.sin(w) * (r + ab), t * bau.rumpf, Math.cos(w) * (r + ab) * bau.tiefe); };
      n.ringe(zeilen.map(([t, r, halb]) => [[-1, 0], [0, 0.006], [1, 0], [1, -0.018], [-1, -0.018]].map(([q, ab]) => punkt(t, r, halb, q!, ab!))), {
        farbe: () => c, umriss: 0.8, gewicht: (ring) => (ring === 0 ? [[this.rumpf[1]!, 1]] : ring === 1 ? [[this.rumpf[0]!, 0.5], [this.rumpf[1]!, 0.5]] : [[schoesse, 1]]),
      }, punkt(0.36, zeilen[0][1] - 0.012, 0, 0, 0), punkt(-0.34, r0 + 0.058, 0, 0, -0.006));
      n.kugel(this.rumpf[1]!, f.akzent, [Math.sin(Math.PI - s * 0.33) * (zeilen[0][1] + 0.01), 0.35 * bau.rumpf, Math.cos(Math.PI - s * 0.33) * (zeilen[0][1] + 0.01) * bau.tiefe], [0.017, 0.017, 0.012], [3, 7], { umriss: 0.5 });
    }
    // Federschopf, der bei jedem Schritt wippt
    const schopf = n.neuerKnochen();
    for (const [x, zz, h] of [[0, 0, 0.07], [0.026, -0.03, 0.052], [-0.026, -0.03, 0.052]] as const) n.kugel(schopf, f.haar, [x, h * 0.5, zz], [0.02, h, 0.018], fein ? [5, 6] : [4, 5]);
    return [schopf, schoesse];
  }

  /** Eine Zacke: von vorn schmal, von der Seite breit, die Spitze nach hinten gelegt. Sie steht auf dem Ursprung ihres Knochens entlang +y, vorn ist +z; `lage` stellt sie woandershin. */
  private zacke(knochen: number, hoch: number, lang: number, lage?: Matrix4): void {
    const c = farbton(this.bau.farben.akzent), um = 6, punkt = (x: number, y: number, z: number): Vector3 => { const p = new Vector3(x, y, z); return lage ? p.applyMatrix4(lage) : p; };
    this.netz.ringe([[-0.18, 1], [0.5, 0.66]].map(([y, r]) => Array.from({ length: um }, (_, j) => {
      const w = (j / um) * Math.PI * 2;
      return punkt(Math.cos(w) * 0.027 * r!, y! * hoch, Math.sin(w) * lang * r! - Math.max(0, y!) * hoch * 0.2);
    })), { farbe: () => c, gewicht: () => [[knochen, 1]], umriss: 0.8 }, undefined, punkt(0, hoch, -hoch * 0.42));
  }

  /** Kapuze mit Schnauze, Augen und Zähnen über der Stirn, heller Bauch, ein Kamm vom Scheitel bis auf den dicken Schwanz. */
  private baueDino(fein: boolean): number[] {
    const n = this.netz, { bau } = this, f = bau.farben, [kx, ky, kz] = bau.kopf;
    // Vom Hinterkopf aus nach vorn gezogen; das Gesicht schaut heraus.
    n.schale(this.kopf, f.oben, bau.kopf, new Vector3(0, 0.25, -1), (a) => 2.12 - 0.14 * Math.cos(a), fein ? [5, 16] : [4, 14], KAPUZE);
    // Die Schnauze zeigt von oben, wohin er schaut.
    n.kugel(this.kopf, f.oben, [0, ky * 0.93, kz * 0.62], [kx * 0.56, ky * 0.25, kz * 0.52], fein ? [5, 10] : [4, 8], { form: (p) => { if (p.y < 0) p.y *= 0.55; } });
    for (const s of [1, -1]) {
      n.kugel(this.kopf, f.saum, [s * kx * 0.47, ky * 1.11, kz * 0.36], [0.034, 0.036, 0.032], fein ? [5, 8] : [4, 6]);
      n.kugel(this.kopf, TINTE, [s * kx * 0.49, ky * 1.14, kz * 0.36 + 0.025], [0.013, 0.018, 0.009], fein ? [4, 6] : [3, 5], { umriss: 0 });
      n.kugel(this.kopf, f.schuh, [s * kx * 0.2, ky * 1.08, kz * 1.0], [0.01, 0.007, 0.01], [3, 5], { umriss: 0 });
      // Zähne: kleine Spitzen nach unten
      for (const [x, z] of [[0.13, 1.06], [0.36, 0.95]] as const) n.kugel(this.kopf, '#fbf7ec', [s * kx * x, ky * 0.79, kz * z], [0.015, 0.021, 0.009], [3, 4], { umriss: 0.4, form: (p) => { p.x *= 0.55 + 0.45 * (p.y / 0.021); } });
    }
    // Ein Haarbüschel lugt hervor.
    this.aufKopf(0.16, 0.72, v1, 1.02);
    n.kugel(this.kopf, f.haar, [v1.x, v1.y, v1.z], [0.05, 0.026, 0.022], [4, 6], { form: (p) => { p.y -= p.x * 0.35; } });

    this.auflage(f.saum, [[-0.24, 0, 0.045], [-0.14, 0, 0.1], [0, 0, 0.132], [0.2, 0, 0.145], [0.42, 0, 0.14], [0.62, 0, 0.12], [0.8, 0, 0.09], [0.93, 0, 0.062]], 0.013, 0.5);
    // Querfalten wie auf dem Bauch einer Echse
    for (const [t, halb] of [[0.1, 0.108], [0.34, 0.112], [0.58, 0.095]] as const) this.auflage('#dccf93', [[t - 0.014, 0, halb], [t + 0.014, 0, halb]], 0.0155, 0);

    const kamm = [...KAMM.kopf, ...KAMM.ruecken].map(([, hoch, lang]) => { const k = n.neuerKnochen(); this.zacke(k, hoch, lang); return k; });
    const dick = (t: number): number => mische(0.098, 0.034, Math.pow(t, 0.85)), schwanz = n.schlauch({
      gelenke: GLIEDKNOCHEN, laenge: SCHWANZ.lang, ringe: 5, spalten: fein ? 9 : 8, radius: dick, farben: [{ farbe: f.oben, bis: 1 }], offen: { anfang: true },
    });
    // Zwei Zacken sitzen fest auf dem Schwanz. In dessen Ruhelage ist +z oben und +y hinten.
    for (const [i, hoch] of [[2, 0.05], [3, 0.042]] as const) {
      const t = i / (GLIEDKNOCHEN - 1) + 0.04;
      this.zacke(schwanz[i]!, hoch, 0.032, new Matrix4().makeBasis(v1.set(1, 0, 0), v2.set(0, 0, 1), v3.set(0, -1, 0)).setPosition(0, t * SCHWANZ.lang, dick(t) * 0.94));
    }
    return [...kamm, ...schwanz];
  }

  /** Hohe Kochmütze mit bauschiger Haube, Halstuch, Schürze mit Schleife und Kochlöffel. */
  private baueKoch(fein: boolean, wulst: Wulst): number[] {
    const n = this.netz, { bau } = this, f = bau.farben, [kx, , kz] = bau.kopf, weiss = farbton(f.saum), band = farbton(f.akzent);
    n.schale(this.kopf, f.haar, bau.kopf, new Vector3(0, 1, -0.5), (a) => 1.76 - 0.27 * Math.cos(a) + 0.05 * Math.cos(3 * a), fein ? [4, 14] : [4, 12], 0.12);
    // Ein einziges Netz vom Bund bis zur Haube: unten hält es der Kopf, oben ein eigener Knochen. Dazwischen biegt sich der Stoff, statt zu knicken.
    const haube = n.neuerKnochen(), um = fein ? 20 : 15, falten = 5, { achse, fuss } = KOCHMUETZE, x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, achse);
    /** Höhe über der Kopfmitte, Radius, Bausch der Falten, Anteil des Haubenknochens. */
    const zeilen: readonly (readonly [number, number, number, number])[] = [
      [0.078, 0.15, 0, 0], [0.068, 0.181, 0, 0], [0.101, 0.183, 0, 0], [0.101, 0.1825, 0, 0], [0.156, 0.179, 0, 0],
      [0.176, 0.198, 0.4, 0.25], [0.214, 0.242, 1, 0.65], [0.272, 0.262, 1, 1], [0.328, 0.238, 1, 1], [0.372, 0.145, 0.7, 1],
    ];
    n.ringe(zeilen.map(([h, r, bausch]) => Array.from({ length: um }, (_, j) => {
      const w = (j / um) * Math.PI * 2, weit = r * (1.05 - 0.2 * bausch * (1 - Math.abs(Math.sin((w * falten) / 2))));
      // Der Bund sitzt nach hinten geneigt, die Haube richtet sich darüber wieder auf.
      return new Vector3().addScaledVector(achse, h).addScaledVector(x, Math.sin(w) * weit).addScaledVector(z, (Math.cos(w) * weit * kz) / kx + Math.max(0, h - fuss) * 0.14);
    })), { farbe: (ring) => (ring < 3 ? band : weiss), gewicht: (ring) => { const g = zeilen[ring]![3]; return [[this.kopf, 1 - g], [haube, g]]; }, umriss: 1 }, undefined, new Vector3().addScaledVector(achse, 0.368).addScaledVector(z, 0.03));

    // Halstuch: vorn geknotet, hinten hängt der Zipfel, den die anderen von hinten sehen.
    const brust = this.rumpf[3]!, y = bau.rumpf * 0.985;
    wulst(brust, f.akzent, (w, p) => p.set(Math.sin(w) * 0.094, y - Math.cos(w) * 0.01, Math.cos(w) * 0.084), HOCH, 0.032, 0.024, undefined, [14, 5]);
    n.kugel(brust, f.akzent, [0, y - 0.02, 0.112], [0.025, 0.022, 0.018], [4, 6]);
    for (const s of [1, -1]) n.kugel(brust, f.akzent, [s * 0.03, y - 0.05, 0.116], [0.02, 0.034, 0.011], fein ? [4, 6] : [4, 5], { form: (p) => { p.x = p.x * (0.75 - p.y * 12) - s * p.y * 0.7; } });
    this.auflage(f.akzent, [[0.97, Math.PI, 0.096], [0.84, Math.PI, 0.068], [0.7, Math.PI, 0.02]], 0.014, 0.8);

    // Schürze: unten breit um den Bauch, oben ein Latz, hinten gebunden
    this.auflage(f.akzent, [[-0.13, 0, 0.09], [0, 0, 0.15], [0.2, 0, 0.17], [0.43, 0, 0.165], [0.47, 0, 0.085], [0.6, 0, 0.08], [0.7, 0, 0.072]], 0.014, 0.8);
    const taille = 0.42, r = profilradius(bau.profil, taille), h = bau.rumpf * taille, hinten = r * bau.tiefe, bund = this.rumpf[1]!;
    wulst(bund, f.akzent, (w, p) => p.set(Math.sin(w) * r, h, Math.cos(w) * hinten), HOCH, 0.014, 0.012, [0.9, Math.PI * 2 - 0.9], [fein ? 12 : 9, 4]);
    for (const s of [1, -1]) {
      n.kugel(bund, f.akzent, [s * 0.036, h + 0.006, -hinten - 0.012], [0.035, 0.024, 0.014], [4, 6], { form: (p) => { p.y *= 0.55 + 0.6 * Math.max(0, (p.x * s) / 0.035 + 0.35); } });
      n.kugel(bund, f.akzent, [s * 0.022, h - 0.05, -hinten - 0.012], [0.014, 0.036, 0.008], [4, 5], { form: (p) => { p.x -= s * p.y * 0.45; } });
    }
    // Der Löffel steckt im Latz.
    const vorn = profilradius(bau.profil, 0.66) * bau.tiefe * 0.94;
    n.kugel(this.rumpf[2]!, '#dcb684', [0.046, bau.rumpf * 0.6, vorn + 0.016], [0.008, 0.052, 0.007], [3, 5], { umriss: 0.5 });
    n.kugel(this.rumpf[2]!, '#dcb684', [0.046, bau.rumpf * 0.79, vorn + 0.01], [0.021, 0.027, 0.011], [4, 6], { umriss: 0.6 });
    // Latztasche
    this.auflage('#fbf7ec', [[0.14, 0, 0.055], [0.16, 0, 0.055]], 0.0175, 0);
    return [haube];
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

  /** Legt einen Schlauch auf den Bogen a → c → b. `tang` ist danach die Richtung am Ende. `ruhe`: woher er sich dreht, wenn er eine breite Seite hat. */
  private lege(knochen: readonly number[], a: Vector3, c: Vector3, b: Vector3, laenge: number, dick = 1, ruhe?: Quaternion): void {
    const n = knochen.length - 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, s = 1 - t;
      v1.copy(a).multiplyScalar(s * s).addScaledVector(c, 2 * s * t).addScaledVector(b, t * t);
      tang.copy(c).sub(a).multiplyScalar(2 * s).addScaledVector(v2.copy(b).sub(c), 2 * t);
      const l = tang.length();
      tang.divideScalar(l || 1);
      // Die Drehung wandert von Knochen zu Knochen mit, sonst verwindet sich der Schlauch.
      if (i === 0) { if (ruhe) qt.setFromUnitVectors(v2.copy(HOCH).applyQuaternion(ruhe), tang).multiply(ruhe); else qt.setFromUnitVectors(HOCH, tang); } else qt.premultiply(qu.setFromUnitVectors(tangVor, tang));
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
    let halb = Math.hypot(v1.x * bau.kopf[0], v1.y * ky, v1.z * kz) * 1.07 + 0.008;
    if (bau.schmuck === 'locken') halb = Math.max(halb, WOLKE.radius * 0.96 - v1.dot(WOLKE.mitte));
    if (bau.schmuck === 'pinguin') halb = Math.max(halb, Math.abs(v1.x) * (bau.kopf[0] + OHRSCHUTZ) + 0.03, -v1.z * (kz + SCHNABEL.lang * 0.75) - v1.y * ky * SCHNABEL.v + 0.012);
    if (bau.schmuck === 'dino') halb *= 1.045;
    this.kopfmitte.y = Math.max(this.kopfmitte.y, halb);
    this.kopfmatrix.compose(this.kopfmitte, qk, gross.set(1, 1, 1));
    this.setze(this.kopf, this.kopfmitte, qk);

    this.gesicht(p);
    // So quer steht nur, wer sich seitlich durch einen Spalt schiebt.
    this.haar(dt, stufe(0.6, 1.2, Math.abs(p.gier)));
    this.lauf(p, inGruppe, 'L');
    this.lauf(p, inGruppe, 'R');
    this.greife(p, inGruppe, 'L');
    this.greife(p, inGruppe, 'R');
    this.benommen.stelle(p, this.kopfmatrix, this.kopfmitte, dt);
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
    if (bau.schmuck === 'locken') {
      v3.subVectors(ziel, this.kopfmitte).applyQuaternion(qu.copy(qk).invert()).sub(WOLKE.mitte);
      const d = v3.length(), r = WOLKE.radius + hand * 0.5;
      if (d < r && d > 0.01) ziel.copy(v3.multiplyScalar(mische(r / d, 1, klemme(amKopf, 0, 1))).add(WOLKE.mitte)).applyQuaternion(qk).add(this.kopfmitte);
    }
    ziel.y = Math.max(ziel.y, hand * 0.8);

    v3.subVectors(ziel, schulter);
    const weit = v3.length();
    if (weit > A * 1.05) ziel.copy(schulter).addScaledVector(v3, (A * 1.05) / weit);

    const ell = p[`hand${s}ell`];
    pol.set(m * mische(0.45, 1, ell), mische(-0.5, 0.25, ell), mische(-0.8, -0.1, ell)).applyQuaternion(qr);
    // Der Handteller sitzt vor dem Handgelenk; der Schlauch endet deshalb kurz vorher.
    v5.copy(schulter);
    v6.copy(ziel);
    this.lege(arm.schlauch, v5, this.knicke(v5, v6, A, pol), v6, A, 1, bau.schmuck === 'pinguin' ? qf.copy(qr).multiply(FLOSSE[s]) : undefined);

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

  /** Umriss vor alles zeichnen, die Figur gleich danach: So bleibt sie heil, während ihr heller Rand durch die Hand scheint. */
  vorn(an: boolean): void {
    this.umrissnetz.renderOrder = an ? 4 : 0;
    this.farbnetz.renderOrder = an ? 5 : 0;
    this.benommen.folge(an ? 5 : 0, an ? 4 : 0);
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

    // Drehen sich Spiralen, sind da keine Augen und keine Lider.
    const sieht = 1 - stufe(0.05, 0.6, p.schwindel), offen = stufe(0.12, 0.3, p.auge) * sieht, abstand = 0.36, blickX = p.blickX * 0.1, blickY = p.blickY * 0.09;
    for (const s of ['L', 'R'] as const) {
      const m = s === 'L' ? 1 : -1, u = m * abstand + blickX, v = 0.06 + blickY;
      this.aufKopf(u, v, v1, 1.004);
      this.setzeAmKopf(this.augen[s], v1, flach(v1, 0), offen * mische(0.92, 1.05, p.auge), offen * p.auge * 1.02, offen);
      if (sieht < 1) { this.aufKopf(m * abstand * 1.06, 0.07, v1, 1.012); this.benommen.augen[s].compose(v1, flach(v1, 0), gross.set(1, 1, 1)); }
      strich(this.lider[s], (t, aus) => {
        const x = t * 2 - 1;
        return this.aufKopf(m * abstand + x * 0.15, 0.02 + p.lid * 0.13 * (0.5 - x * x), aus, 1.004);
      }, sieht * (1 - stufe(0.12, 0.3, p.auge)));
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
    if (this.bau.schmuck === 'pinguin') {
      this.aufKopf(0, SCHNABEL.v, v1);
      this.setzeAmKopf(this.mundOffen, v1, qt.setFromAxisAngle(v2.set(1, 0, 0), 0.12 + klemme(auf, 0, 1.2) * 0.75), 1, 1);
      return;
    }
    strich(this.mund, (t, aus) => {
      const x = t * 2 - 1;
      // Flau: eine Welle, auf einer Seite höher.
      return this.aufKopf(x * 0.21 * p.mundBreit, mv + p.mundBogen * 0.17 * (x * x - 0.45) + p.flau * (0.075 * Math.sin(x * 5.4 + 0.5) + 0.07 * x), aus, 1.005 + p.flau * 0.012);
    }, 1 - stufe(0.08, 0.2, auf));
    const weit = stufe(0.05, 0.2, auf);
    this.aufKopf(0, mv - 0.02, v1, 1.003);
    this.setzeAmKopf(this.mundOffen, v1, flach(v1, 0), weit * kx * 0.21 * mische(0.62, 1, klemme(p.mundBreit - auf * 0.2, 0, 1)), weit * ky * 0.27 * Math.min(1.1, auf + 0.12), weit);
  }

  /** `eng`: 1 im Türspalt. */
  private haar(dt: number, eng: number): void {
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
    } else if (bau.schmuck === 'knoten') {
      schmuck.forEach((k, i) => {
        const m = i === 0 ? 1 : -1;
        v3.set(m * 0.6, 0.86, -0.12).normalize();
        v1.copy(v3).multiply(v2.set(kx, ky, kz)).multiplyScalar(1.03);
        v3.multiplyScalar(0.13).add(weg).normalize();
        qt.setFromUnitVectors(HOCH, v3);
        this.setzeAmKopf(k, v1, qt, 1, 1);
      });
    } else if (bau.schmuck === 'pinguin') {
      v3.set(weg.x, 0.13 + weg.y, weg.z - 0.05).normalize();
      this.setzeAmKopf(schmuck[0]!, v1.set(0, ky * 0.99, -kz * 0.3), qt.setFromUnitVectors(HOCH, v3), 1, 1);
      // Die Frackschöße wippen mit und legen sich nach hinten hoch, wo sie sonst im Boden steckten.
      const fuss = this.rumpforte[0]!, dreh = this.rumpfdreh[0]!, y = SCHOESSE.tief - SCHOESSE.y, z = SCHOESSE.hinten - SCHOESSE.z;
      v2.copy(HOCH).applyQuaternion(qu.copy(dreh).invert());
      const ueber = (w: number): boolean => fuss.y + v2.y * (SCHOESSE.y + y * Math.cos(w) - z * Math.sin(w)) + v2.z * (SCHOESSE.z + y * Math.sin(w) + z * Math.cos(w)) > 0.015;
      let w = klemme(-weg.y * 6 - weg.z * 4, -0.1, 0.5);
      for (let i = 1; i <= 20 && !ueber(w); i++) w += 0.12;
      qt.setFromAxisAngle(v1.set(1, 0, 0), w);
      v3.set(0, SCHOESSE.y, SCHOESSE.z);
      v1.copy(v3).sub(v4.copy(v3).applyQuaternion(qt)).applyQuaternion(dreh).add(fuss);
      this.setze(schmuck[1]!, v1, qt.premultiply(dreh));
    } else if (bau.schmuck === 'locken') {
      this.setzeAmKopf(schmuck[0]!, v1.copy(weg), qt.identity(), 1, 1);
    } else if (bau.schmuck === 'dino') {
      this.kamm(weg, eng);
      this.schwanz(weg, eng);
    } else if (bau.schmuck === 'kochmuetze') {
      const { achse, fuss, mitte, weit, hoch } = KOCHMUETZE;
      // Beim Aufkommen staucht sich die Haube, im Türspalt wird sie schmal. Sie dreht sich um den Rand des Bunds.
      const y = 1 + klemme(weg.y * 2.4, -0.16, 0.12) + 0.06 * eng, quer = (1 - (y - 1) * 0.5) * (1 - 0.3 * eng);
      qt.setFromUnitVectors(HOCH, v3.set(weg.x, 0.2, weg.z).normalize());
      v3.copy(achse).multiplyScalar(fuss);
      v1.copy(v3).sub(v4.set(v3.x * quer, v3.y * y, v3.z * quer).applyQuaternion(qt));
      // Liegt sie, weicht die weiche Haube dem Boden aus, statt darin zu stecken.
      v2.copy(HOCH).applyQuaternion(qu.copy(qk).invert());
      const auf = v2.dot(achse), tief = this.kopfmitte.y + v2.dot(mitte) - Math.hypot(weit * Math.sqrt(Math.max(0, 1 - auf * auf)), hoch * auf);
      if (tief < 0.015) v1.addScaledVector(v2, 0.015 - tief);
      this.setzeAmKopf(schmuck[0]!, v1, qt, quer, y);
    } else if (bau.schmuck === 'suedwester') {
      // Die Nackenkrempe wippt und legt sich an, wo sie sonst im Boden steckte. Im Türspalt drückt es die ganze Krempe an den Hut.
      v2.copy(HOCH).applyQuaternion(qu.copy(qk).invert());
      const boden = 0.02 - this.kopfmitte.y, frei = (w: number): boolean => { const g = NACKEN.faellt + w; return v2.y * (NACKEN.y - Math.sin(g) * NACKEN.lang) + v2.z * (NACKEN.z - Math.cos(g) * NACKEN.lang) > boden; };
      let w = klemme(-weg.y * 7, -0.4, 0.5) + 0.85 * eng;
      for (let i = 1; i <= 12 && !frei(w); i++) if (frei(w + i * 0.12)) w += i * 0.12; else if (frei(w - i * 0.12)) w -= i * 0.12;
      qt.setFromAxisAngle(v1.set(1, 0, 0), -w);
      v3.set(0, NACKEN.y, NACKEN.z);
      this.setzeAmKopf(schmuck[0]!, v1.copy(v3).sub(v4.copy(v3).applyQuaternion(qt)), qt, 1 - 0.18 * eng, 1);
      this.setzeAmKopf(schmuck[1]!, v1.set(0, -0.02 * eng, 0), qt.identity(), 1 - 0.2 * eng, 1);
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
    }
  }

  /** Stellt jede Zacke auf Kapuze und Rücken. Alle nicken mit, die hinteren mehr, und wo sie sonst im Boden steckten, legen sie sich flach, auf dem Rücken auch im Türspalt. */
  private kamm(weg: Vector3, eng: number): void {
    const { bau, schmuck, rumpforte, rumpfdreh } = this, [, ky, kz] = bau.kopf, achse = v6.set(1, 0, 0), stelle = (k: number, ort: Vector3, dreh: Quaternion, hoch: number): void => {
      const steigt = v2.copy(HOCH).applyQuaternion(dreh).y * hoch;
      this.setze(k, ort, dreh, 1, Math.min(k < schmuck[KAMM.kopf.length]! ? 1 : 1 - 0.7 * eng, steigt < 0 ? klemme((ort.y - 0.012) / -steigt, 0.12, 1) : 1), 1);
    };
    const nickt = klemme(weg.z * 5 - weg.y * 4, -0.35, 0.35), kippt = klemme(-weg.x * 6, -0.35, 0.35);
    KAMM.kopf.forEach(([w, hoch], i) => {
      v1.set(0, Math.cos(w) * ky, -Math.sin(w) * kz).multiplyScalar(1 + KAPUZE * 0.9).applyQuaternion(qk).add(this.kopfmitte);
      qt.setFromAxisAngle(achse, -Math.atan2(Math.sin(w) / kz, Math.cos(w) / ky) + nickt * (0.4 + i * 0.2)).premultiply(qu.setFromAxisAngle(VORN, kippt * (0.4 + i * 0.2))).premultiply(qk);
      stelle(schmuck[i]!, v1, qt, hoch);
    });
    KAMM.ruecken.forEach(([t, hoch], j) => {
      const g = t * (RUMPFKNOCHEN - 1), i = Math.min(RUMPFKNOCHEN - 2, Math.floor(g));
      qf.slerpQuaternions(rumpfdreh[i]!, rumpfdreh[i + 1]!, g - i);
      v1.set(0, 0, -profilradius(bau.profil, t) * bau.tiefe).applyQuaternion(qf).add(v3.lerpVectors(rumpforte[i]!, rumpforte[i + 1]!, g - i));
      qt.setFromAxisAngle(achse, -Math.PI / 2 + 0.22 * (1 - j) + nickt * 0.5).premultiply(qf);
      stelle(schmuck[KAMM.kopf.length + j]!, v1, qt, hoch);
    });
  }

  /** Der Schwanz schwingt der Bewegung nach. Unter dem Boden wäre er in der Hocke und im Liegen: Dann hebt er sich und weicht zu den Füßen hin aus. Im Türspalt klemmt sie ihn zwischen die Beine. */
  private schwanz(weg: Vector3, eng: number): void {
    const { bau } = this, dreh = this.rumpfdreh[0]!, fuss = this.rumpforte[0]!, r = profilradius(bau.profil, 0) * bau.tiefe;
    const punkt = (aus: Vector3, x: number, y: number, z: number, frei: number, hin: number): Vector3 => {
      aus.set(x, y, z).applyQuaternion(dreh).add(fuss);
      const fehlt = frei - aus.y;
      if (fehlt > 0) aus.addScaledVector(v6.set(0, -1, 0).applyQuaternion(dreh), fehlt * hin).y = Math.max(aus.y, frei);
      return aus;
    };
    punkt(v3, 0, 0.035, -r * 0.62, 0.1, 0);
    punkt(v4, weg.x * 0.8, -0.03 + weg.y * 0.5, -r - 0.1 + 0.085 * eng, 0.075, 0.5);
    punkt(v5, weg.x * 3 * (1 - eng), mische(SCHWANZ.hoch, -0.17, eng) + weg.y * 1.8, mische(-r - SCHWANZ.hinten, -r * 0.75, eng) + weg.z * 0.6, 0.045, 1.1);
    this.lege(this.schmuck.slice(-GLIEDKNOCHEN), v3, v4, v5, SCHWANZ.lang, 1, dreh);
  }

  entsorgen(): void {
    this.farbnetz.geometry.dispose();
    this.farbnetz.skeleton.dispose();
    for (const k of this.netz.knochen) k.removeFromParent();
    this.benommen.entsorgen();
    this.farbnetz.removeFromParent();
    this.umrissnetz.removeFromParent();
  }
}
