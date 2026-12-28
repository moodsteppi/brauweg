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
import { bezier, klemme, mische, Schlauch, stufe, zieh, ziehVektor, type Netzbauer } from './netz';

/** Form der Hand. `greifen` ist der Normalfall, `faust` hoch in die Luft: Der Greifpunkt liegt dann unter den Knöcheln. */
export type Handform = 'greifen' | 'flach' | 'faust';

const KUPPE = 0.36;
const FINGER_GELENKE = 4;
/** Abstand Handteller — Greifpunkt. */
const REICHWEITE = 2.25;
/** Dasselbe bei der Faust. */
const FAUST = 1.2;
const HANDGELENK = 0.75;
/** Ruhelänge des Netzes; wirklich ist der Arm immer nur ein wenig länger als der Weg zur Hand, sonst stünden die Ellbogen ab wie bei einer Vogelscheuche. */
const ARMLAENGE = 7;
const LOSE = { mehr: 1.14, mindestens: 3.6 } as const;
const BOGEN_TEILE = 12, ECKEN = 5;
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

/** Der Ärmel reicht bis hierhin (Anteil der Länge); Halbmesser an Schulter und Bund, nackt oben und am Handgelenk. Dünn: Er soll dem Alien nicht das halbe Haus verdecken. */
const ARM = { gelenke: 15, aermel: 0.62, schulter: 0.98, ende: 0.42, bund: 0.84, oben: 0.5, gelenk: 0.08 } as const;

/** So hoch hebt sich der Ellbogen über eine Mauer. Der Arm selbst bleibt als runder Bogen ein Stück darunter. */
const UEBER_MAUER = 17;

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
  private flach = 0;
  private faust = 0;
  /** Richtung der Zange um die Hochachse. */
  private achse = 0;
  private hatOrt = false;

  private last: Object3D | null = null;
  private lastEltern: Object3D | null = null;
  private lastBreite = 0;
  private lastAchse: number | null = null;
  private readonly lastSoll = new Vector3();
  private readonly schwung = new Vector3();
  private readonly letzter = new Vector3();
  /** Neigung des Gehaltenen (ein Mensch baumelt). */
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
  /** Ecken des Wegs, der Bogen darüber und seine Längen. */
  private readonly ecken = Array.from({ length: ECKEN }, () => new Vector3());
  private readonly bogen = Array.from({ length: (ECKEN - 2) * BOGEN_TEILE + 1 }, () => new Vector3());
  private readonly strecke = new Float64Array((ECKEN - 2) * BOGEN_TEILE + 1);

  constructor(
    netz: Netzbauer,
    wurzel: Object3D,
    seite: 1 | -1,
    fein: boolean,
  ) {
    const strickEnde = ARM.aermel;
    this.arm = new Schlauch(netz, wurzel, {
      gelenke: ARM.gelenke,
      ringe: fein ? 20 : 16,
      spalten: fein ? 12 : 10,
      laenge: ARMLAENGE,
      // Dicker Strickärmel, gerollter Bund, dann der nackte weiche Arm.
      radius: (t) =>
        t < strickEnde - 0.05
          ? ARM.schulter - ARM.ende * t
          : t < strickEnde + 0.015
            ? ARM.bund
            : ARM.oben - ARM.gelenk * stufe(strickEnde, 1, t),
      farbe: (t) => {
        if (t > strickEnde + 0.015) return farbe(FARBE.pflaume);
        if (t > strickEnde - 0.05) return farbe(FARBE.creme);
        return farbe(t > 0.36 && t < 0.42 ? FARBE.creme : FARBE.blaugrau);
      },
    });
    for (const k of wurzel.children.slice(-ARM.gelenke)) k.name = `arm${seite}`;
    const teller = netz.neuerKnochen(wurzel);
    this.teller = teller.knochen;
    netz.kugel(teller.nummer, new Vector3(0, 0.05, 0), new Vector3(1.04, 0.86, 0.84), fein ? [10, 16] : [9, 14], {
      farbe: () => farbe(FARBE.pflaume),
      eigenlicht: 0.08,
    });
    for (let i = 0; i < 3; i++) {
      this.finger.push(
        new Schlauch(netz, wurzel, {
          gelenke: FINGER_GELENKE,
          ringe: fein ? 7 : 6,
          spalten: fein ? 10 : 9,
          laenge: 1.7,
          radius: (t) => 0.33 - 0.05 * Math.sin(t * Math.PI) + (KUPPE - 0.33) * t,
          farbe: (t) => farbe(t > 0.7 ? FARBE.tupfen : FARBE.pflaume),
        }),
      );
    }
    wurzel.add(this.halter);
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
    // Hat jemand das Alien gedreht, ist das nicht dasselbe.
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
    // flöge es aus dem Ursprung in die Hand.
    if (!this.lastEltern) objekt.position.copy(this.lastSoll);
  }

  /** Der nächste Schritt legt die Hand sofort an ihr Ziel. */
  neu(): void { this.hatOrt = false; }

  /** `aussen`: waagerecht vom Körper weg; dorthin geht der Ellbogen. `ueber`: Eine Mauer steht dazwischen, bei 1 liegt der Ellbogen über ihr. */
  aktualisieren(dt: number, schulter: Vector3, ziel: Handziel, unruhe: number, aussen: Vector3, ueber = 0): void {
    if (!this.hatOrt) {
      this.greifpunkt.copy(ziel.ort);
      this.letzter.copy(ziel.ort);
      this.richtung.copy(ziel.richtung);
      this.hatOrt = true;
    }
    ziehVektor(this.greifpunkt, ziel.ort, ziel.tempo ?? 11, dt);
    ziehVektor(this.richtung, ziel.richtung, 9, dt);
    if (this.richtung.lengthSq() < 1e-4) this.richtung.set(0, -1, 0);
    this.griff = zieh(this.griff, klemme(ziel.griff, 0, 1), 15, dt);
    this.flach = zieh(this.flach, ziel.form === 'flach' ? 1 : 0, 10, dt);
    this.faust = zieh(this.faust, ziel.form === 'faust' ? 1 : 0, 16, dt);

    // --- Handgestell: Y zeigt zum Handgelenk, X ist die Zangenachse.
    this.Y.copy(this.richtung).normalize().negate();
    this.a.subVectors(this.greifpunkt, schulter).setY(0);
    // Steht die Schulter genau über der Hand, bleibt die Zange, wie sie war.
    let soll = this.a.lengthSq() > 0.6 ? Math.atan2(-this.a.x, this.a.z) + Math.PI : this.achse;
    if (ziel.achse !== undefined) soll = ziel.achse;
    let wende = 2 * Math.PI;
    // An der schmalen Seite anfassen, und zwar auf dem kürzeren Weg: Zange und Gegenzange sind gleich.
    if (this.last && this.lastAchse !== null) { soll = this.lastAchse; wende = Math.PI; }
    soll -= wende * Math.round((soll - this.achse) / wende);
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
    this.bewegeArm(schulter, aussen, ueber);
    this.bewegeLast(dt);
  }

  private bewegeFinger(unruhe: number): void {
    const breite = this.last ? this.lastBreite : 0;
    const luecke = (this.last ? breite : 1.9 * (1 - this.griff)) / 2 + KUPPE * 0.94;
    const R = -REICHWEITE;
    // Je Finger: Knöchel am Teller und Kuppe für offene und flache Hand.
    // Finger 3 greift nicht mit, er steht abgespreizt daneben.
    const breit = luecke > 0.95 ? stufe(0.95, 1.5, luecke) : 0;
    const formen: [Vector3Tuple, Vector3Tuple, Vector3Tuple][] = [
      [[-0.66, -0.36, 0.1], [-luecke, R, 0], [-1.15, -2.0, 0.35]],
      [[0.6, -0.4, -0.22], [luecke, R, 0], [0.2, -2.3, -0.35]],
      [
        [0.3, -0.38, 0.58],
        [0.35 + luecke * 0.4 * breit, -1.78 - 0.3 * breit, 1.25 + 0.5 * breit],
        [1.2, -1.95, 0.5],
      ],
    ];
    const { a, b, c, d } = this;
    formen.forEach(([knoechel, greifen, flach], i) => {
      const wf = this.flach;
      const wg = 1 - wf;
      const zu = this.faust;
      a.set(...knoechel);
      d.set(
        greifen[0] * wg + flach[0] * wf,
        greifen[1] * wg + flach[1] * wf + unruhe * (i === 2 ? 0.25 : 0.05),
        greifen[2] * wg + flach[2] * wf,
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

  /** Vom Handgelenk in Verlängerung der Hand weiter, über den Ellbogen zur Schulter. */
  private bewegeArm(schulter: Vector3, aussen: Vector3, ueber: number): void {
    const [w, an, ellbogen, oben_, ende] = this.ecken as [Vector3, Vector3, Vector3, Vector3, Vector3];
    w.copy(this.mitte).addScaledVector(this.Y, HANDGELENK);
    const weit = w.distanceTo(schulter);
    an.copy(w).addScaledVector(this.Y, Math.min(1.5, weit * 0.25));
    const lang = Math.max(LOSE.mindestens, weit * LOSE.mehr), beuge = Math.sqrt(Math.max(0, lang * lang - weit * weit)) / 2;
    // Der Ellbogen steht zur Seite und hängt durch; ganz gerade wird der Arm nie.
    ellbogen.lerpVectors(an, schulter, 0.5).addScaledVector(aussen, beuge * 0.7 + 0.2);
    ellbogen.y -= beuge * 0.35;
    ellbogen.y += Math.max(0, UEBER_MAUER - ellbogen.y) * ueber;
    oben_.lerpVectors(ellbogen, schulter, 0.7).addScaledVector(aussen, 0.3);
    // Vom Handgelenk steil hinauf, sonst schnitte der Bogen durch die Mauer.
    an.y += (Math.max(an.y, UEBER_MAUER * 0.75) - an.y) * ueber;
    ende.copy(schulter);

    // Quadratischer Spline durch die Kantenmitten, dann gleich lange Stücke für die Gelenke.
    const { bogen, strecke, a, b, ecken } = this;
    let n = 0;
    for (let i = 1; i <= ECKEN - 2; i++) {
      if (i === 1) a.copy(w);
      else a.lerpVectors(ecken[i - 1]!, ecken[i]!, 0.5);
      if (i === ECKEN - 2) b.copy(ende);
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
