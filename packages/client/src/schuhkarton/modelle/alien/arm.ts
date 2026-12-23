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
import { bezier, klemme, Schlauch, setzeKnochen, stufe, zieh, ziehVektor, type Netzbauer } from './netz';

/** Form der Hand. `greifen` ist der Normalfall. */
export type Handform = 'greifen' | 'tippen' | 'flach';

const KUPPE = 0.36;
const ARM_GELENKE = 11;
const FINGER_GELENKE = 4;
/** Abstand Handteller — Greifpunkt. */
const REICHWEITE = 2.25;
const HANDGELENK = 0.75;
/** Größte Öffnung zwischen Daumen und Finger. */
const SPANNE = 3.4;

const oben = new Vector3(0, 1, 0);

export interface Handziel {
  ort: Vector3;
  /** Richtung, in die die Finger zeigen. */
  richtung: Vector3;
  griff: number;
  form: Handform;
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

  constructor(
    netz: Netzbauer,
    wurzel: Object3D,
    /** +1 = Hand bei größerem x (vom Haus aus gesehen links). */
    private readonly seite: 1 | -1,
    fein: boolean,
  ) {
    const strickEnde = 0.56;
    this.arm = new Schlauch(netz, wurzel, {
      gelenke: ARM_GELENKE,
      ringe: fein ? 46 : 30,
      spalten: fein ? 18 : 14,
      laenge: 17,
      // Dicker Strickärmel, gerollter Bund, dann der nackte weiche Arm.
      radius: (t) =>
        t < strickEnde - 0.05
          ? 1.12 - 0.42 * t
          : t < strickEnde + 0.015
            ? 1.04
            : 0.6 - 0.12 * stufe(strickEnde, 1, t),
      farbe: (t) => {
        if (t > strickEnde + 0.015) return farbe(FARBE.pflaume);
        if (t > strickEnde - 0.05) return farbe(FARBE.creme);
        return farbe(t > 0.36 && t < 0.42 ? FARBE.creme : FARBE.blaugrau);
      },
    });
    for (const k of wurzel.children.slice(-ARM_GELENKE)) k.name = `arm${seite}`;
    const teller = netz.neuerKnochen(wurzel);
    this.teller = teller.knochen;
    netz.kugel(teller.nummer, new Vector3(0, 0.05, 0), new Vector3(1.04, 0.86, 0.84), fein ? [16, 24] : [12, 18], {
      farbe: () => farbe(FARBE.pflaume),
      eigenlicht: 0.08,
    });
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
    ziehVektor(this.greifpunkt, ziel.ort, 11, dt);
    ziehVektor(this.richtung, ziel.richtung, 9, dt);
    if (this.richtung.lengthSq() < 1e-4) this.richtung.set(0, -1, 0);
    this.griff = zieh(this.griff, klemme(ziel.griff, 0, 1), 15, dt);
    this.tippen = zieh(this.tippen, ziel.form === 'tippen' ? 1 : 0, 12, dt);
    this.flach = zieh(this.flach, ziel.form === 'flach' ? 1 : 0, 10, dt);

    // --- Handgestell: Y zeigt zum Handgelenk, X ist die Zangenachse.
    this.Y.copy(this.richtung).normalize().negate();
    this.a.subVectors(this.greifpunkt, schulter).setY(0);
    let soll = Math.atan2(-this.a.x, this.a.z) + Math.PI;
    if (this.last && this.lastAchse !== null) soll = this.lastAchse;
    // Zange und Gegenzange sind gleich — immer den kürzeren Weg drehen.
    while (soll - this.achse > Math.PI / 2) soll -= Math.PI;
    while (soll - this.achse < -Math.PI / 2) soll += Math.PI;
    this.achse = zieh(this.achse, soll, 9, dt);
    this.X.set(Math.cos(this.achse), 0, Math.sin(this.achse));
    this.X.addScaledVector(this.Y, -this.X.dot(this.Y));
    if (this.X.lengthSq() < 1e-4) this.X.set(1, 0, 0);
    this.X.normalize();
    this.Z.crossVectors(this.X, this.Y);

    this.mitte.copy(this.greifpunkt).addScaledVector(this.Y, REICHWEITE);
    this.hand.makeBasis(this.X, this.Y, this.Z).setPosition(this.mitte);
    this.teller.matrix.copy(this.hand);
    this.teller.matrixWorldNeedsUpdate = true;

    this.bewegeFinger(unruhe);
    this.bewegeArm(schulter);
    this.bewegeLast(dt);
  }

  private bewegeFinger(unruhe: number): void {
    const breite = this.last ? this.lastBreite : 0;
    const luecke = (this.last ? breite : 1.9 * (1 - this.griff)) / 2 + KUPPE * 0.94;
    const R = -REICHWEITE;
    // Je Finger: Knöchel am Teller und Kuppe für jede der drei Formen.
    // Finger 3 greift nicht mit, er steht abgespreizt daneben.
    const breit = luecke > 0.95 ? stufe(0.95, 1.5, luecke) : 0;
    const formen: [Vector3Tuple, Vector3Tuple, Vector3Tuple, Vector3Tuple][] = [
      [[-0.66, -0.36, 0.1], [-luecke, R, 0], [-0.72, -1.15, 0.5], [-1.15, -2.0, 0.35]],
      [[0.6, -0.4, -0.22], [luecke, R, 0], [0, R + KUPPE, 0], [0.2, -2.3, -0.35]],
      [
        [0.3, -0.38, 0.58],
        [0.35 + luecke * 0.4 * breit, -1.78 - 0.3 * breit, 1.25 + 0.5 * breit],
        [0.62, -1.15, 0.75],
        [1.2, -1.95, 0.5],
      ],
    ];
    const { a, b, c, d } = this;
    formen.forEach(([knoechel, greifen, tippen, flach], i) => {
      const wt = this.tippen * (1 - this.flach);
      const wf = this.flach;
      const wg = 1 - wt - wf;
      a.set(...knoechel);
      d.set(
        greifen[0] * wg + tippen[0] * wt + flach[0] * wf,
        greifen[1] * wg + tippen[1] * wt + flach[1] * wf + (i === 2 ? unruhe * 0.25 : unruhe * 0.05),
        greifen[2] * wg + tippen[2] * wt + flach[2] * wf,
      );
      // Finger wölben sich nach außen: rund und weich statt wie eine Kralle.
      b.set(a.x, 0, a.z).normalize();
      c.lerpVectors(a, d, 0.72).addScaledVector(b, 0.42);
      b.multiplyScalar(0.62).add(a);
      b.y -= 0.42;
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

/** Rumpf im Strickpullover: großer weicher Hügel hinter der Tischkante. */
export function baueRumpf(netz: Netzbauer, wurzel: Object3D, fein: boolean): Bone {
  const k = netz.neuerKnochen(wurzel);
  netz.kugel(k.nummer, new Vector3(0, -2.4, 0), new Vector3(7.3, 6.5, 4.2), fein ? [22, 30] : [14, 20], {
    farbe: (p) => farbe(p.y > 0.7 && p.y < 1.7 ? FARBE.creme : FARBE.blaugrau),
  });
  return k.knochen;
}

export function setzeRumpf(k: Bone, x: number, atem: number, hilfe: { v: Vector3; q: Quaternion; m: Vector3 }): void {
  setzeKnochen(k, hilfe.v.set(x, 0, 19.6), hilfe.q.identity(), hilfe.m.set(1 + atem * 0.12, 1 + atem * 0.2, 1 + atem * 0.2));
}
