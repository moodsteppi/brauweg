/**
 * Baut die Teile eines Reparaturspiels aus derselben Pappe wie das Haus (modelle/stil-haus.ts), aber in den Maßen des Werkfelds: x nach rechts, y nach
 * UNTEN, z auf den Betrachter zu, alles in Einheiten. So steht ein Rohrstück genau dort, wo das Spiel es zählt und der Finger es trifft.
 *
 * Alles, was zusammen gebaut wird, ist eine `Schicht` aus drei Netzen, gleich wie viele Teile sich darin bewegen; jedes `Teil` hängt an einem Gelenk.
 */
import { Group, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3, type Bone, type Object3D } from 'three';

import { Bastler, FLECK, type Anstrich, type Guete, type P2, type Stoffsatz } from '../../modelle/stil-haus';
import { bandUm, linienAus, type Punkt2, type Punktreihe } from './pfad';

/** Gebaut wird in Hundertsteln: Muster und Linien des Bastelkastens sind auf Meter gemacht. */
export const JE = 0.01;
/** Tusche rundum. */
const TUSCHE = 1.9;

/** Wohin mit einem Teil. `dreh` in Grad im Uhrzeigersinn, wie man daraufsieht; `kipp` neigt es oben auf den Betrachter zu, `wende` dreht es um die Hochachse. */
export interface Stellung { z?: number; dreh?: number; kipp?: number; wende?: number; s?: number; sx?: number; sy?: number; sz?: number }
const GRAD = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), q = new Quaternion(), q2 = new Quaternion(), ort = new Vector3(), mass = new Vector3();
function stellung(m: Matrix4, x: number, y: number, { z = 0, dreh = 0, kipp = 0, wende = 0, s = 1, sx = 1, sy = 1, sz = 1 }: Stellung = {}): Matrix4 {
  q.setFromAxisAngle(Z, -dreh * GRAD);
  if (kipp) q.multiply(q2.setFromAxisAngle(X, kipp * GRAD));
  if (wende) q.multiply(q2.setFromAxisAngle(Y, wende * GRAD));
  return m.compose(ort.set(x * JE, -y * JE, z * JE), q, mass.set(s * sx, s * sy, s * sz));
}
/** Weit hinter der Kamera: Auf null geschrumpft bliebe vom Tuscherand ein Punkt stehen. */
const WEG = new Matrix4().makeScale(1e-3, 1e-3, 1e-3).setPosition(0, 0, 1000);

/** Etwas, das sich im Ganzen bewegt. */
export class Teil {
  /** Wo es gerade steht; null: gar nicht da. */
  ort: ({ x: number; y: number } & Stellung) | null = null;
  constructor(private readonly gelenk: Bone) {}
  setze(x: number, y: number, st: Stellung = {}): void {
    this.ort = { x, y, ...st };
    // Was auf null schrumpft, hat keine Richtung mehr.
    if ((st.s ?? 1) * Math.min(st.sx ?? 1, st.sy ?? 1, st.sz ?? 1) < 1e-3) { this.weg(); return; }
    stellung(this.gelenk.matrix, x, y, st);
    this.gelenk.matrixWorldNeedsUpdate = true;
  }
  weg(): void { this.ort = null; this.gelenk.matrix.copy(WEG); this.gelenk.matrixWorldNeedsUpdate = true; }
}

export type Ton = string | Anstrich;
const alsAnstrich = (t: Ton, linie = TUSCHE): Anstrich => ({ linie, ...(typeof t === 'string' ? { farbe: t } : t) });

export class Modell {
  private readonly k = new Bastler();
  /** Bewegliches nach seinem Namen. */
  readonly namen = new Map<string, Teil[]>();
  private readonly fest = this.k.gelenk('fest');

  /** Ein bewegliches Teil. Gebaut wird es um seinen eigenen Nullpunkt, und da ist es erst, wenn man es setzt. */
  teil(name: string, bau: () => void): Teil {
    const g = this.k.gelenk(name), t = new Teil(g);
    this.k.an(g, () => this.k.stueck(bau));
    t.weg();
    this.namen.set(name, [...(this.namen.get(name) ?? []), t]);
    return t;
  }
  /** Mehrere gleicher Art. */
  teile<T>(name: string, je: readonly T[], bau: (was: T, nr: number) => void): Teil[] { return je.map((was, nr) => this.teil(name, () => bau(was, nr))); }
  /** Ein Gegenstand, der stehen bleibt. */
  stueck(bau: () => void): void { this.k.an(this.fest, () => this.k.stueck(bau)); }
  bei(x: number, y: number, st: Stellung, bau: () => void): void { this.k.bei(stellung(new Matrix4(), x, y, st), bau); }
  /** Etwas, das für das Haus gebaut ist, sieht hier genauso aus: Es bekommt denselben Bastelkasten, und ein Meter davon sind hundert Einheiten. */
  fremd(st: Stellung, bau: (k: Bastler) => void): void { this.bei(0, 0, st, () => bau(this.k)); }

  private ring(p: readonly Punkt2[]): P2[] {
    const r = p.map(([x, y]): P2 => [x * JE, -y * JE]);
    return ShapeUtils.area(r.map(([x, y]) => new Vector2(x, y))) < 0 ? r.reverse() : r;
  }
  /** Ausgeschnittene Pappe; `z` ist ihre Vorderseite. Der erste Zug im Pfad ist der Umriss, alle weiteren sind Löcher. */
  pappe(d: string, ton: Ton, { z = 8, dick = 8, rand, linie }: { z?: number; dick?: number; rand?: string; linie?: number } = {}): void {
    const [aussen, ...loecher] = linienAus(d).map((r) => this.ring(r.punkte)), a = alsAnstrich(ton, linie);
    this.k.bei(new Matrix4().setPosition(0, 0, z * JE), () => this.k.platte(aussen!, dick * JE, a, { ...a, linie: 0 }, { ...a, farbe: rand ?? dunkler(a.farbe ?? '#ffffff'), linie: 0 }, loecher));
  }
  /** Papier ohne Dicke, bei `z`. */
  blatt(d: string, ton: Ton, z = 1, linie = 0): void { const [aussen, ...loecher] = linienAus(d).map((r) => this.ring(r.punkte)); this.k.blatt(aussen!, alsAnstrich(ton, linie), loecher, z * JE); }
  /** Ein aufgemalter Strich. Für jeden Zug im Pfad einer. */
  strich(d: string, ton: Ton, breite = 3, z = 1, stumpf = false): void { for (const r of linienAus(d)) this.band(r, alsAnstrich(ton, 0), breite, z, stumpf); }
  private band(r: Punktreihe, a: Anstrich, breite: number, z: number, stumpf: boolean): void { const { aussen, loch } = bandUm(r, breite, stumpf); this.k.blatt(this.ring(aussen), a, loch ? [this.ring(loch)] : [], z * JE); }
  /** Rohr, Kabel, Finger: rund, entlang eines Pfads. `z` darf sich auf dem Weg ändern. */
  schlauch(d: string, r: number | ((t: number) => number), ton: Ton, { z = 0, ecken = 10 }: { z?: number | ((t: number) => number); ecken?: number } = {}): void {
    for (const { punkte } of linienAus(d)) this.k.schlauch(punkte.map(([x, y], i) => [x * JE, -y * JE, (typeof z === 'number' ? z : z(i / (punkte.length - 1))) * JE]), typeof r === 'number' ? r * JE : (t) => r(t) * JE, ecken, alsAnstrich(ton));
  }
  /** Kasten, `x` und `y` sind seine Mitte, `z0` seine Rückseite. */
  kasten(x: number, y: number, z0: number, b: number, h: number, t: number, ton: Ton): void { this.k.bei(new Matrix4().setPosition(x * JE, -(y + h / 2) * JE, (z0 + t / 2) * JE), () => this.k.quader(b * JE, h * JE, t * JE, alsAnstrich(ton))); }
  /** Was sich um eine senkrechte Achse dreht: Becher, Flasche, Tonne. Profil von unten nach oben, [Radius, Höhe über y]. */
  gedreht(x: number, y: number, z: number, profil: readonly Punkt2[], ton: Ton, { ecken = 18, hart = 0.72, flach = 1 }: { ecken?: number; hart?: number; flach?: number } = {}): void {
    this.k.bei(new Matrix4().makeScale(1, 1, flach).setPosition(x * JE, -y * JE, z * JE), () => this.k.drehkoerper(profil.map(([r, h]): P2 => [r * JE, h * JE]), ecken, alsAnstrich(ton), hart));
  }
  /** Dasselbe, aber mit der Achse zum Betrachter: Teller von vorn, Knopf, Topf von oben. Profil von hinten nach vorn, [Radius, z]. */
  rund(x: number, y: number, z: number, profil: readonly Punkt2[], ton: Ton, { ecken = 24, hart = 0.72 }: { ecken?: number; hart?: number } = {}): void {
    this.k.bei(new Matrix4().makeRotationX(Math.PI / 2).setPosition(x * JE, -y * JE, z * JE), () => this.k.drehkoerper(profil.map(([r, h]): P2 => [r * JE, h * JE]), ecken, alsAnstrich(ton), hart));
  }
  kugel(x: number, y: number, z: number, r: number, ton: Ton, { ry = r, rz = r, ecken = 14 }: { ry?: number; rz?: number; ecken?: number } = {}): void {
    this.k.bei(new Matrix4().makeScale(1, 1, rz / r).setPosition(x * JE, -y * JE, z * JE), () => this.k.kugel(r * JE, ecken, alsAnstrich(ton), ry * JE));
  }
  /** Weicher Schatten auf dem, was dahinter liegt. */
  schatten(x: number, y: number, z: number, b: number, h = b, staerke = 0.3, form: 'rund' | 'kasten' = 'rund'): void { this.hauch(x, y, z, b, h, '#1d1a24', staerke, FLECK[form]); }
  /** Der Schatten von etwas Langem, entlang seines Pfads. */
  schattenlang(d: string, z: number, r: number, staerke = 0.16): void {
    for (const { punkte: p } of linienAus(d)) {
      let rest = 0;
      for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i]!, p[i + 1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; rest <= l; rest += r * 0.7) this.schatten(a[0] + ((b[0] - a[0]) * rest) / l, a[1] + ((b[1] - a[1]) * rest) / l, z, r, r, staerke); rest -= l; }
    }
  }
  /** Licht, das nur heller macht. */
  schein(x: number, y: number, z: number, b: number, h: number, farbe: string, staerke: number): void { this.hauch(x, y, z, b, h, farbe, staerke, FLECK.schein); }
  private hauch(x: number, y: number, z: number, b: number, h: number, farbe: string, k: number, form: number): void { this.k.bei(new Matrix4().setPosition(x * JE, -y * JE, z * JE), () => this.k.fleck(form, b * JE, h * JE, farbe, k, k)); }
  klebeband(x: number, y: number, z: number, dreh = 0, lang = 56): void { this.k.bei(new Matrix4().setPosition(x * JE, -y * JE, 0), () => this.k.streifen(0, 0, lang * JE, 18 * JE, -dreh * GRAD, z * JE)); }

  /** Fertig gebaut: in drei Netze gießen und an `eltern` hängen. */
  fertig(eltern: Object3D, guete: Guete, satz: Stoffsatz): Schicht {
    const gruppe = new Group(), f = this.k.fertig(gruppe, guete, 0, satz);
    for (const g of this.k.gelenke) g.matrixWorldNeedsUpdate = true;
    eltern.add(gruppe);
    return { gruppe, entsorgen: () => { gruppe.removeFromParent(); f.entsorgen(); } };
  }
}
export interface Schicht { gruppe: Group; entsorgen(): void }

/** Die Schnittkante einer farbigen Pappe ist etwas dunkler als ihre Vorderseite. */
export function dunkler(farbe: string, k = 0.78): string {
  const n = Number.parseInt(farbe.slice(1), 16);
  return `#${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * k).toString(16).padStart(2, '0')).join('')}`;
}
