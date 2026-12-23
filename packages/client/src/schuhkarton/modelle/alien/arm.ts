/**
 * Ein langer weicher Arm mit einer Hand aus drei runden Fingern.
 *
 * Gerechnet wird rückwärts vom Greifpunkt: Fingerkuppen → Handteller →
 * Handgelenk → Ellbogen → Schulter. Die Kuppen treffen den Greifpunkt dadurch
 * immer genau, und alle Ungenauigkeit landet im Arm, wo sie wie Weichheit
 * aussieht. Andersherum (Winkel vorgeben, Hand kommt irgendwo an) griffe das
 * Alien ständig knapp daneben.
 */
import { Box3, Matrix4, Object3D, Quaternion, Vector3, type Bone } from 'three';

import { FARBE, farbe } from './farben';
import { bezier, klemme, mische, Schlauch, setzeKnochen, stufe, zieh, ziehVektor, type Netzbauer } from './netz';
import type { Feld, Kante } from './sitz';

/** Form der Hand. `greifen` ist der Normalfall, `klopfen` die Faust: Der Greifpunkt liegt dann unter den Knöcheln. */
/** So weit reichen die Finger unter die Oberkante, wenn die Hand die Vorderwand packt. */
export const RAND_TIEF = 0.95;

export type Handform = 'greifen' | 'tippen' | 'flach' | 'klopfen' | 'rand';

const KUPPE = 0.36;
const ARM_GELENKE = 11;
const FINGER_GELENKE = 4;
/** Abstand Handteller — Greifpunkt. */
const REICHWEITE = 2.25;
/** Dasselbe bei der Faust. */
const FAUST = 1.2;
const HANDGELENK = 0.75;
/** So hoch über der Vorderwand läuft der lange Arm: Dicke, Umriss und etwas Luft. */
const UEBER_KANTE = 2.1;
const BOGEN_TEILE = 14;
/** Größte Öffnung zwischen Daumen und Finger. */
const SPANNE = 3.4;

const oben = new Vector3(0, 1, 0);

export interface Handziel {
  ort: Vector3;
  /** Richtung, in die die Finger zeigen. */
  richtung: Vector3;
  griff: number;
  form: Handform;
  /** Feste Richtung der Zange um die Hochachse, Bogenmaß; sonst steht sie quer zum Arm. */
  achse?: number;
  /** Wie schnell der Greifpunkt nachzieht. Beim Zupacken straffer, sonst wäre die Hand erst nach dem Zugriff unten. */
  tempo?: number;
}

export interface Armbau {
  gelenke: number;
  /** Ruhelänge; ungefähr die mittlere spätere. */
  laenge: number;
  /** Bis hierhin reicht der Ärmel (Anteil der Länge). */
  aermel: number;
  /** Halbmesser: Ärmel an Schulter und Bund, Bund selbst, nackter Arm oben und am Handgelenk. */
  dicke: { schulter: number; ende: number; bund: number; oben: number; gelenk: number };
  /** Ringe zur Hand hin dichter setzen: Dort biegt sich der lange Arm am stärksten. */
  teilung?: (u: number) => number;
  /** Täschchen am Handgelenk (Tasche des Aliens in der Fangjagd). */
  tasche: boolean;
  kante: Kante | null;
}

/** Der Arm des alten Spiels. */
export const ARM_HAUS: Armbau = {
  gelenke: ARM_GELENKE,
  laenge: 17,
  aermel: 0.56,
  dicke: { schulter: 1.12, ende: 0.42, bund: 1.04, oben: 0.6, gelenk: 0.12 },
  tasche: false,
  kante: null,
};

/** Fast doppelt so lang und dünner: Er soll dem Alien nicht die halbe Arena verdecken. */
export const armArena = (kante: Kante): Armbau => ({
  gelenke: 19,
  laenge: 28,
  aermel: 0.6,
  dicke: { schulter: 1.15, ende: 0.62, bund: 0.86, oben: 0.5, gelenk: 0.1 },
  teilung: (u) => u * (1.35 - 0.35 * u),
  tasche: true,
  kante,
});

/**
 * Wohin die Finger zeigen, wenn die Hand über eine Vorderwand kommt: nach
 * unten; dicht an einer Wand mit den Kuppen zur Wand, damit der Handteller nicht
 * in ihr steckt; ganz oben am Rand schräg nach vorn, sonst liefe der Arm hinter
 * der Hand dem Alien durchs Gesicht.
 */
export function fingerInArena(aus: Vector3, p: Vector3, feld: Feld, kante: Kante, form: Handform): Vector3 {
  const hoch = stufe(kante.hoehe - 1.2, kante.hoehe + 1.2, p.y);
  const weg = 1 - hoch;
  const x = 0.38 * weg * (stufe(feld.x1 - 2.6, feld.x1 - 0.5, p.x) - stufe(feld.x0 + 2.6, feld.x0 + 0.5, p.x));
  const z = 0.8 * stufe(feld.z1 - 3, feld.z1 - 0.6, p.z) - 0.3 * stufe(feld.z0 + 2.4, feld.z0 + 0.5, p.z) - 0.1;
  aus.set(x, -1, mische(z, -0.85, hoch));
  if (form === 'tippen') aus.z -= 0.25 * weg;
  return aus.normalize();
}

export class Arm {
  /** Geglätteter Greifpunkt in Gruppenmaßen. */
  readonly greifpunkt = new Vector3();
  /** Hier hängt, was gehalten wird. */
  readonly halter = new Object3D();
  private readonly arm: Schlauch;
  private readonly finger: Schlauch[] = [];
  private readonly teller: Bone;
  private readonly richtung = new Vector3(0, -1, 0);
  private griff = 0;
  private tippen = 0;
  private flach = 0;
  private faust = 0;
  /** Nur Arena: Die Zange sitzt rittlings auf der Vorderwand. */
  private rand = 0;
  private achse = 0;
  private hatOrt = false;

  private last: Object3D | null = null;
  private lastEltern: Object3D | null = null;
  private lastBreite = 0;
  private lastAchse: number | null = null;
  private readonly lastSoll = new Vector3();
  private readonly schwung = new Vector3();
  private readonly letzter = new Vector3();
  /** Neigung des Gehaltenen (Becher ausschütten, Mensch baumelt). */
  neigung = 0;

  private readonly hand = new Matrix4();
  private readonly m = new Matrix4();
  private readonly X = new Vector3();
  private readonly Y = new Vector3();
  private readonly Z = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly d = new Vector3();
  private readonly gelenk = new Vector3();
  private readonly mitte = new Vector3();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  /** Nur für den langen Arm: Ecken des Wegs, der Bogen darüber und seine Längen. */
  private readonly ecken = Array.from({ length: 6 }, () => new Vector3());
  private readonly bogen = Array.from({ length: 4 * BOGEN_TEILE + 1 }, () => new Vector3());
  private readonly strecke = new Float64Array(4 * BOGEN_TEILE + 1);

  constructor(
    netz: Netzbauer,
    wurzel: Object3D,
    /** +1 = Hand bei größerem x (vom Haus aus gesehen links). */
    private readonly seite: 1 | -1,
    fein: boolean,
    private readonly bau: Armbau = ARM_HAUS,
  ) {
    const { aermel: strickEnde, dicke } = bau;
    this.arm = new Schlauch(netz, wurzel, {
      gelenke: bau.gelenke,
      ringe: fein ? 46 : 30,
      spalten: fein ? 18 : 14,
      laenge: bau.laenge,
      teilung: bau.teilung,
      // Dicker Strickärmel, gerollter Bund, dann der nackte weiche Arm.
      radius: (t) =>
        t < strickEnde - 0.05
          ? dicke.schulter - dicke.ende * t
          : t < strickEnde + 0.015
            ? dicke.bund
            : dicke.oben - dicke.gelenk * stufe(strickEnde, 1, t),
      farbe: (t) => {
        if (t > strickEnde + 0.015) return farbe(FARBE.pflaume);
        if (t > strickEnde - 0.05) return farbe(FARBE.creme);
        return farbe(t > 0.36 && t < 0.42 ? FARBE.creme : FARBE.blaugrau);
      },
    });
    for (const k of wurzel.children.slice(-bau.gelenke)) k.name = `arm${seite}`;
    const teller = netz.neuerKnochen(wurzel);
    this.teller = teller.knochen;
    netz.kugel(teller.nummer, new Vector3(0, 0.05, 0), new Vector3(1.04, 0.86, 0.84), fein ? [16, 24] : [12, 18], {
      farbe: () => farbe(FARBE.pflaume),
      eigenlicht: 0.08,
    });
    if (bau.tasche) {
      const fassung: [number, number] = fein ? [8, 14] : [6, 10];
      netz.kugel(teller.nummer, new Vector3(0, 1.3, 0), new Vector3(0.58, 0.24, 0.58), fassung, { farbe: () => farbe(FARBE.creme) });
      netz.kugel(teller.nummer, new Vector3(...TASCHE), new Vector3(0.3, 0.44, 0.42), fassung, {
        // Klappe oben, Beutel unten.
        farbe: (p) => farbe(p.y > TASCHE[1] + 0.05 ? FARBE.terrakotta : FARBE.senf),
      });
    }
    for (let i = 0; i < 3; i++) {
      this.finger.push(
        new Schlauch(netz, wurzel, {
          gelenke: FINGER_GELENKE,
          ringe: fein ? 12 : 10,
          spalten: fein ? 18 : 14,
          laenge: 1.7,
          radius: (t) => 0.33 - 0.05 * Math.sin(t * Math.PI) + (KUPPE - 0.33) * t,
          farbe: (t) => farbe(t > 0.7 ? FARBE.tupfen : FARBE.pflaume),
        }),
      );
    }
    wurzel.add(this.halter);
  }

  /** Mittellinie des Arms von der Schulter zum Handgelenk, Stand des letzten Bildes. */
  get verlauf(): readonly Vector3[] {
    return this.arm.punkte;
  }

  get haelt(): Object3D | null {
    return this.last;
  }

  /** Öffnung des Täschchens am Handgelenk, in Gruppenmaßen. */
  taschenort(aus: Vector3): Vector3 {
    return aus.set(TASCHE[0] + 0.25, TASCHE[1] + 0.2, TASCHE[2]).applyMatrix4(this.hand);
  }

  /**
   * Objekt aufnehmen oder (null) genau dort lassen, wo es gerade ist. Beim
   * Loslassen kommt es zurück zu seinem früheren Elternteil.
   */
  halten(objekt: Object3D | null): void {
    if (objekt === this.last) return;
    if (this.last) {
      // Hat jemand das Objekt inzwischen selbst umgehängt, gehört es ihm.
      if (this.last.parent === this.halter) {
        if (this.lastEltern) this.lastEltern.attach(this.last);
        else this.last.removeFromParent();
      }
      this.last = null;
      this.lastEltern = null;
      this.lastAchse = null;
    }
    if (!objekt) return;
    objekt.updateWorldMatrix(true, true);
    const kasten = new Box3().setFromObject(objekt);
    this.lastEltern = objekt.parent;
    this.halter.updateWorldMatrix(true, false);
    this.halter.attach(objekt);
    this.last = objekt;
    this.lastSoll.copy(objekt.position);
    if (kasten.isEmpty()) {
      this.lastBreite = 0.4;
      return;
    }
    const [bx, bz] = [kasten.max.x - kasten.min.x, kasten.max.z - kasten.min.z];
    this.lastBreite = Math.min(bx, bz, SPANNE);
    // Die schmale Seite liegt in Weltachsen, die Hand rechnet in Gruppenmaßen:
    // Hat jemand das Alien ums Haus gedreht, ist das nicht dasselbe.
    this.a.set(bx <= bz ? 1 : 0, 0, bx <= bz ? 0 : 1).transformDirection(this.m.copy(this.halter.parent!.matrixWorld).invert());
    this.lastAchse = Math.atan2(this.a.z, this.a.x);
    // Greifstelle: knapp unter der Oberkante. Das Objekt rückt dorthin nach,
    // falls die Hand beim Zugreifen noch nicht ganz mittig stand.
    const hoch = kasten.max.y - kasten.min.y;
    const stelle = kasten.getCenter(new Vector3());
    stelle.y = kasten.max.y - Math.min(0.5, hoch * 0.4);
    this.halter.worldToLocal(stelle);
    this.lastSoll.sub(stelle);
    // Hing es noch nirgends, hat es keinen Ort, von dem es kommen könnte — sonst
    // flöge das Geschenk aus der Hausecke in die Hand.
    if (!this.lastEltern) objekt.position.copy(this.lastSoll);
  }

  aktualisieren(dt: number, schulter: Vector3, ziel: Handziel, unruhe: number): void {
    if (!this.hatOrt) {
      this.greifpunkt.copy(ziel.ort);
      this.letzter.copy(ziel.ort);
      this.richtung.copy(ziel.richtung);
      this.hatOrt = true;
    }
    ziehVektor(this.greifpunkt, this.bau.kante && ziel.form !== 'rand' ? this.umDieWand(ziel.ort, this.bau.kante) : ziel.ort, ziel.tempo ?? 11, dt);
    ziehVektor(this.richtung, ziel.richtung, 9, dt);
    if (this.richtung.lengthSq() < 1e-4) this.richtung.set(0, -1, 0);
    this.griff = zieh(this.griff, klemme(ziel.griff, 0, 1), 15, dt);
    this.tippen = zieh(this.tippen, ziel.form === 'tippen' ? 1 : 0, 12, dt);
    this.flach = zieh(this.flach, ziel.form === 'flach' ? 1 : 0, 10, dt);
    this.faust = zieh(this.faust, ziel.form === 'klopfen' ? 1 : 0, 16, dt);
    this.rand = zieh(this.rand, ziel.form === 'rand' ? 1 : 0, 16, dt);

    // --- Handgestell: Y zeigt zum Handgelenk, X ist die Zangenachse.
    this.Y.copy(this.richtung).normalize().negate();
    this.a.subVectors(this.greifpunkt, schulter).setY(0);
    let soll = Math.atan2(-this.a.x, this.a.z) + Math.PI;
    if (ziel.achse !== undefined) soll = ziel.achse;
    if (this.last && this.lastAchse !== null) soll = this.lastAchse;
    // Zange und Gegenzange sind gleich — immer den kürzeren Weg drehen.
    // In der Arena nur zur Hälfte: Dort zeigt der dritte Finger immer von der Vorderwand weg, sonst steckte er in ihr.
    if (ziel.form === 'rand') soll = Math.PI / 2; // quer zur Wand: je ein Finger auf jeder Seite
    else if (this.bau.kante) {
      if (Math.cos(soll) > 0) soll += Math.PI;
      // Dicht an der Wand liegt die Zange längs zu ihr.
      soll -= 2 * Math.PI * Math.round((soll - Math.PI) / (2 * Math.PI));
      soll = mische(soll, Math.PI, stufe(this.bau.kante.innen - 2.2, this.bau.kante.innen - 0.8, this.greifpunkt.z));
    }
    const wende = this.bau.kante ? 2 * Math.PI : Math.PI;
    while (soll - this.achse > wende / 2) soll -= wende;
    while (soll - this.achse < -wende / 2) soll += wende;
    this.achse = zieh(this.achse, soll, 9, dt);
    this.X.set(Math.cos(this.achse), 0, Math.sin(this.achse));
    this.X.addScaledVector(this.Y, -this.X.dot(this.Y));
    if (this.X.lengthSq() < 1e-4) this.X.set(1, 0, 0);
    this.X.normalize();
    this.Z.crossVectors(this.X, this.Y);

    this.mitte.copy(this.greifpunkt).addScaledVector(this.Y, REICHWEITE + (FAUST - REICHWEITE) * this.faust);
    this.hand.makeBasis(this.X, this.Y, this.Z).setPosition(this.mitte);
    this.teller.matrix.copy(this.hand);
    this.teller.matrixWorldNeedsUpdate = true;

    this.bewegeFinger(unruhe);
    if (this.bau.kante) this.bewegeLangenArm(schulter, this.bau.kante);
    else this.bewegeArm(schulter);
    this.bewegeLast(dt);
  }

  /** Liegt die Vorderwand zwischen Hand und Ziel, geht es erst hinauf, dann hinüber, dann hinunter. */
  private umDieWand(ziel: Vector3, { innen, aussen, hoehe }: Kante): Vector3 {
    const { x, y, z } = this.greifpunkt;
    const mitte = (innen + aussen) / 2;
    if (z < mitte === ziel.z < mitte) {
      // In der Wand selbst ist kein Platz: Dort liegt die Hand oben auf dem Rand.
      return ziel.z > innen && ziel.z < aussen + 0.6 && ziel.y < hoehe ? this.d.set(ziel.x, hoehe, ziel.z) : ziel;
    }
    const frei = hoehe + 1.2;
    if (y < frei - 0.4) return this.d.set(x, frei + 0.6, z);
    return this.d.set(ziel.x, Math.max(ziel.y, frei), ziel.z);
  }

  private bewegeFinger(unruhe: number): void {
    const breite = this.last ? this.lastBreite : 0;
    const wand = this.bau.kante ? (this.bau.kante.aussen - this.bau.kante.innen) / 2 + 0.06 : 0;
    const luecke = mische((this.last ? breite : 1.9 * (1 - this.griff)) / 2, wand, this.rand) + KUPPE * (0.94 + 0.06 * this.rand);
    const R = -REICHWEITE;
    // Je Finger: Knöchel am Teller und Kuppe für jede der drei Formen.
    // Finger 3 greift nicht mit, er steht abgespreizt daneben.
    const breit = luecke > 0.95 ? stufe(0.95, 1.5, luecke) : 0;
    const formen: [Vector3Tuple, Vector3Tuple, Vector3Tuple, Vector3Tuple][] = [
      [[-0.66, -0.36, 0.1], [-luecke, R, 0], [-0.72, -1.15, 0.5], [-1.15, -2.0, 0.35]],
      [[0.6, -0.4, -0.22], [luecke, R, 0], [0, R + KUPPE, 0], [0.2, -2.3, -0.35]],
      [
        [0.3, -0.38, 0.58],
        // Auf dem Rand liegt der dritte Finger oben auf der Kante, zwischen den beiden anderen.
        [mische(0.35 + luecke * 0.4 * breit, 0, this.rand), mische(-1.78 - 0.3 * breit, R + RAND_TIEF + KUPPE + 0.04, this.rand), mische(1.25 + 0.5 * breit, 1.5, this.rand)],
        [0.62, -1.15, 0.75],
        [1.2, -1.95, 0.5],
      ],
    ];
    const { a, b, c, d } = this;
    formen.forEach(([knoechel, greifen, tippen, flach], i) => {
      const wt = this.tippen * (1 - this.flach);
      const wf = this.flach;
      const wg = 1 - wt - wf;
      const zu = this.faust;
      a.set(...knoechel);
      d.set(
        greifen[0] * wg + tippen[0] * wt + flach[0] * wf,
        greifen[1] * wg + tippen[1] * wt + flach[1] * wf + (i === 2 ? unruhe * 0.25 * (1 - this.rand) : unruhe * 0.05),
        greifen[2] * wg + tippen[2] * wt + flach[2] * wf,
      );
      // Finger wölben sich nach außen: rund und weich statt wie eine Kralle.
      b.set(a.x, 0, a.z).normalize();
      c.lerpVectors(a, d, 0.72).addScaledVector(b, 0.42);
      b.multiplyScalar(0.62).add(a);
      b.y -= 0.42;
      if (zu > 0.001) {
        // Faust: Der Finger biegt sich in der Mitte nach unten und mit der Kuppe zurück unter den Handteller.
        // Unten liegen dann die Knöchel, gut eine Einheit unter der Tellermitte.
        d.lerp(this.gelenk.set(a.x * 0.2, -0.66, a.z * 0.2 + (i === 2 ? 0.2 : 0)), zu);
        c.lerp(this.gelenk.set(a.x * 0.75, -1.18, a.z * 0.75), zu);
        b.lerp(this.gelenk.set(a.x * 1.5, -0.98, a.z * 1.5), zu);
      }
      const p = this.finger[i]!.punkte;
      for (let k = 0; k < p.length; k++) {
        bezier(p[k]!, a, b, c, d, k / (p.length - 1)).applyMatrix4(this.hand);
      }
      this.finger[i]!.legen(this.X);
    });
  }

  /**
   * Zwei gedachte Knochen (Kosinussatz) geben den Ellbogen, eine Kurve darüber
   * macht daraus den weichen Arm. Reicht die Länge nicht, dehnt er sich — ein
   * abgerissener Griff wäre im Spiel schlimmer als ein zu langer Arm.
   */
  private bewegeArm(schulter: Vector3): void {
    const { a, b, c, gelenk } = this;
    gelenk.copy(this.mitte).addScaledVector(this.Y, HANDGELENK);
    const weite = Math.max(0.5, schulter.distanceTo(gelenk));
    const halb = Math.max(weite * 1.1 + 1.6, 7) / 2;
    const hoehe = Math.sqrt(Math.max(0, halb * halb - (weite / 2) ** 2));
    a.subVectors(gelenk, schulter).divideScalar(weite);
    b.set(this.seite * 0.85, 1, 0.1).addScaledVector(a, -a.dot(b));
    if (b.lengthSq() < 1e-4) b.set(this.seite, 0, 0);
    b.normalize();
    const ellbogen = c.lerpVectors(schulter, gelenk, 0.5).addScaledVector(b, hoehe);
    b.lerpVectors(schulter, ellbogen, 1.05);
    // Zum Handgelenk hin läuft der Arm in Verlängerung der Hand ein; so kommt
    // er von oben über die Hauswand statt hindurch.
    a.copy(gelenk).addScaledVector(this.Y, Math.min(5, weite * 0.34));
    ellbogen.lerp(a, 0.6);
    const p = this.arm.punkte;
    for (let i = 0; i < p.length; i++) {
      bezier(p[i]!, schulter, b, ellbogen, gelenk, i / (p.length - 1));
    }
    this.arm.legen(oben);
  }

  /**
   * Der lange Arm der Arena: vom Handgelenk senkrecht hinauf, über die Vorderwand, unter dem eigenen Kinn
   * hindurch zum Ellbogen und zur Schulter. Die Kurve bleibt immer innerhalb der Hülle ihrer Ecken; wer die Ecken
   * über die Wand legt, hat damit auch den Arm darüber.
   */
  private bewegeLangenArm(schulter: Vector3, { innen, aussen, hoehe }: Kante): void {
    const [w, an, auf, hinueber, ellbogen, ende] = this.ecken as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
    w.copy(this.mitte).addScaledVector(this.Y, HANDGELENK);
    an.copy(w).addScaledVector(this.Y, 1.2);
    // Liegt die Hand draußen auf dem Tisch, gibt es nichts zu übersteigen.
    const drin = stufe(aussen + 2.4, aussen + 0.8, w.z);
    const oben_ = Math.max(hoehe + UEBER_KANTE, an.y);
    ellbogen.set(schulter.x + this.seite * 1.6, mische(schulter.y + 2, hoehe + UEBER_KANTE - 0.4, drin), schulter.z - 6.6);
    // Draußen in Verlängerung der Hand weiter (sie kann auch nach oben zeigen), drinnen senkrecht hoch.
    auf.copy(an).addScaledVector(this.Y, 1.2);
    hinueber.lerpVectors(auf, ellbogen, 0.45);
    if (drin > 0) {
      this.gelenk.set(an.x, oben_, Math.min(an.z, innen + 3.2));
      auf.lerp(this.gelenk, drin);
      this.gelenk.lerpVectors(this.gelenk, ellbogen, 0.3);
      this.gelenk.y = Math.min(oben_, hoehe + UEBER_KANTE + 0.2);
      this.gelenk.z = Math.max(aussen + 2.9, auf.z + 0.8);
      hinueber.lerp(this.gelenk, drin);
    }
    ende.copy(schulter);

    // Quadratischer Spline durch die Kantenmitten, dann gleich lange Stücke für die Gelenke.
    const { bogen, strecke, a, b, ecken } = this;
    let n = 0;
    for (let i = 1; i <= 4; i++) {
      if (i === 1) a.copy(w);
      else a.lerpVectors(ecken[i - 1]!, ecken[i]!, 0.5);
      if (i === 4) b.copy(ende);
      else b.lerpVectors(ecken[i]!, ecken[i + 1]!, 0.5);
      for (let k = i === 1 ? 0 : 1; k <= BOGEN_TEILE; k++) {
        const t = k / BOGEN_TEILE, u = 1 - t;
        bogen[n]!.copy(a).multiplyScalar(u * u).addScaledVector(ecken[i]!, 2 * u * t).addScaledVector(b, t * t);
        strecke[n] = n === 0 ? 0 : strecke[n - 1]! + bogen[n]!.distanceTo(bogen[n - 1]!);
        n++;
      }
    }
    const p = this.arm.punkte;
    const ganz = strecke[n - 1]!;
    let j = 0;
    for (let i = 0; i < p.length; i++) {
      const s = (i / (p.length - 1)) * ganz;
      while (j < n - 2 && strecke[j + 1]! < s) j++;
      const stueck = strecke[j + 1]! - strecke[j]!;
      p[p.length - 1 - i]!.lerpVectors(bogen[j]!, bogen[j + 1]!, stueck > 1e-6 ? (s - strecke[j]!) / stueck : 0);
    }
    this.arm.legen(oben);
  }

  private bewegeLast(dt: number): void {
    if (dt > 0) {
      this.a.subVectors(this.greifpunkt, this.letzter).divideScalar(dt).clampLength(0, 14);
      ziehVektor(this.schwung, this.a, 5, dt);
      this.letzter.copy(this.greifpunkt);
    }
    // Gehaltenes baumelt der Bewegung hinterher und behält sonst seine Lage.
    this.q.setFromAxisAngle(this.a.set(0, 0, 1), -this.schwung.x * 0.045 + this.neigung);
    this.q2.setFromAxisAngle(this.a.set(1, 0, 0), this.schwung.z * 0.045);
    this.halter.position.copy(this.greifpunkt);
    this.halter.quaternion.copy(this.q).multiply(this.q2);
    if (!this.last) return;
    if (this.last.parent !== this.halter) {
      // Von außen weggenommen (z. B. vom Server neu gesetzt): loslassen.
      this.last = null;
      this.lastAchse = null;
      return;
    }
    ziehVektor(this.last.position, this.lastSoll, 12, dt);
  }
}

type Vector3Tuple = [number, number, number];

/** Täschchen im Raum des Handtellers: seitlich, damit es aus beiden Kameras zu sehen ist. */
const TASCHE = [0.66, 1.42, 0] as const;

/** Rumpf im Strickpullover: großer weicher Hügel hinter der Tischkante. */
export function baueRumpf(netz: Netzbauer, wurzel: Object3D, fein: boolean, groesse = 1): Bone {
  const k = netz.neuerKnochen(wurzel);
  const g = groesse;
  netz.kugel(k.nummer, new Vector3(0, -2.4 * g, 0), new Vector3(7.3 * g, 6.5 * g, 4.2 * g), fein ? [22, 30] : [14, 20], {
    farbe: (p) => farbe(p.y > 0.7 * g && p.y < 1.7 * g ? FARBE.creme : FARBE.blaugrau),
  });
  return k.knochen;
}

export function setzeRumpf(k: Bone, x: number, z: number, atem: number, hilfe: { v: Vector3; q: Quaternion; m: Vector3 }): void {
  setzeKnochen(k, hilfe.v.set(x, 0, z), hilfe.q.identity(), hilfe.m.set(1 + atem * 0.12, 1 + atem * 0.2, 1 + atem * 0.2));
}
