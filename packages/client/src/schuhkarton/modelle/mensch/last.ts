/**
 * Was eine Figur in den Händen hat und wie sie es hält: vor dem Bauch (Pakete, Möbel), längs auf der Schulter
 * (Brett) oder an der Schnur über dem Kopf (Ballon). Die Arme fassen die Last in jedem Zustand gleich, also
 * auch im Sprung und im Fall.
 */
import { Box3, Quaternion, Vector3, type Object3D } from 'three';

import type { Koerperbau } from './figuren';
import type { Koerper } from './koerper';
import { hand, type Pose, type Seite } from './pose';
import { klemme } from './rechnen';

export type Trageart = 'bauch' | 'schulter' | 'schnur';

/** Breiter trägt niemand etwas vor sich her, ohne dass es die Figur verdeckt. */
const TRAGBREITE = 0.52;
/** Länger ragt kein Brett heraus, sonst steckt es in jeder Wand. */
const BRETTLAENGE = 1.5;
/** Größer wird kein Ballon, sonst sieht man von oben nicht mehr, wer ihn hält. */
const BALLONBREITE = 0.46;
const BALLONHOEHE = 1.05;
/** Das Brett liegt schräg auf der Schulter: So sieht man seine Fläche von hinten und von oben. */
const BRETTNEIGUNG = 0.62;

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const ort = new Vector3(), dreh = new Quaternion();

/** Seitlicher Abstand des Bretts von der Körpermitte: außen am Kopf vorbei. */
const brettAbstand = (bau: Koerperbau): number => Math.max(bau.kopf[0] * 1.2, bau.schulter) + 0.06;

export class Last {
  objekt: Object3D | null = null;
  art: Trageart = 'bauch';
  /** Kasten der Last nach Drehen und Verkleinern. */
  readonly groesse = new Vector3();
  private mass = 1;
  /** Eigene Größe; wer die Last zurückbekommt, bekommt sie so zurück, wie er sie gab. */
  private readonly eigen = new Vector3(1, 1, 1);
  /** Punkt der Last, an dem sie gehalten wird, ungedreht und schon verkleinert. */
  private readonly halt = new Vector3();
  private readonly lage = new Quaternion();
  private neigung = 0;

  constructor(private readonly bau: Koerperbau) {}

  nimm(objekt: Object3D, art: Trageart, eltern: Object3D): void {
    this.art = art;
    this.objekt = objekt;
    this.neigung = 0;
    this.eigen.copy(objekt.scale);
    objekt.position.set(0, 0, 0);
    objekt.rotation.set(0, 0, 0);
    objekt.removeFromParent();
    const kasten = new Box3().setFromObject(objekt), g = kasten.getSize(this.groesse);
    const grenze = art === 'bauch' ? TRAGBREITE / Math.max(g.x, g.y * 0.9, g.z)
      : art === 'schulter' ? BRETTLAENGE / Math.max(g.x, g.y, g.z)
        : Math.min(BALLONBREITE / Math.max(g.x, g.z), BALLONHOEHE / g.y);
    this.mass = grenze > 0 && Number.isFinite(grenze) ? Math.min(1, grenze) : 1;
    // Manche Gegenstände haben ihren Ursprung unten, manche in der Mitte. Gehalten wird immer die Mitte, beim Ballon das untere Ende.
    if (kasten.isEmpty()) this.halt.set(0, 0, 0); else kasten.getCenter(this.halt);
    if (art === 'schnur' && !kasten.isEmpty()) this.halt.y = kasten.min.y;
    this.halt.multiplyScalar(this.mass);
    g.multiplyScalar(this.mass);
    this.lage.identity();
    if (art === 'schulter') {
      // Egal wie herum das Brett gebaut ist: Die längste Seite zeigt nach vorn, die dünnste nach oben.
      if (g.x >= g.y && g.x >= g.z) { this.lage.setFromAxisAngle(Y, Math.PI / 2); g.set(g.z, g.y, g.x); }
      else if (g.y >= g.z) { this.lage.setFromAxisAngle(X, Math.PI / 2); g.set(g.x, g.z, g.y); }
      if (g.x < g.y) { this.lage.premultiply(dreh.setFromAxisAngle(Z, Math.PI / 2)); g.set(g.y, g.x, g.z); }
    }
    eltern.add(objekt);
  }

  gibAb(): void {
    if (!this.objekt) return;
    this.objekt.removeFromParent();
    this.objekt.scale.copy(this.eigen);
    this.objekt.rotation.set(0, 0, 0);
    this.objekt = null;
  }

  /** Setzt die Last an die Hände. `fahrt`: Tempo nach vorn in m/s, `wippt`: −1 bis 1 im Takt der Schritte. */
  setze(koerper: Koerper, fahrt: number, wippt: number, dt: number): void {
    const o = this.objekt;
    if (!o) return;
    const { L, R } = koerper.haende, { bau, groesse: g } = this;
    o.scale.copy(this.eigen).multiplyScalar(this.mass);
    if (this.art === 'bauch') {
      o.position.set((L.x + R.x) / 2, Math.max(0.02 + g.y / 2, (L.y + R.y) / 2 + g.y * 0.15), Math.max((L.z + R.z) / 2, bau.profil[1]![1] * bau.tiefe + g.z / 2 + 0.02)).sub(this.halt);
      return;
    }
    if (this.art === 'schulter') {
      dreh.setFromAxisAngle(X, -0.1 + wippt * 0.035).multiply(o.quaternion.setFromAxisAngle(Z, BRETTNEIGUNG)).multiply(this.lage);
      ort.set(-brettAbstand(bau), Math.max(R.y + bau.hand * 0.6, 0.1), R.z - 0.12);
    } else {
      // Beim Laufen bleibt der Ballon zurück, aber nie bis über den Kopf: Von oben verdeckte er sonst, wer ihn trägt. Im Stehen pendelt er wieder senkrecht.
      this.neigung += (klemme(-fahrt * 0.06, -0.25, 0.25) - this.neigung) * (1 - Math.exp(-5 * dt));
      dreh.setFromAxisAngle(X, this.neigung).multiply(o.quaternion.setFromAxisAngle(Z, wippt * 0.05));
      ort.set((L.x + R.x) / 2, Math.min(L.y, R.y), (L.z + R.z) / 2);
    }
    o.quaternion.copy(dreh);
    o.position.copy(ort).sub(this.halt.clone().applyQuaternion(dreh));
  }
}

/** Welche Arme die Last braucht. Neben dem Brett schwingt der linke Arm frei mit. */
export const LASTARME: Record<Trageart, readonly Seite[]> = { bauch: ['L', 'R'], schulter: ['R'], schnur: ['L', 'R'] };

/** Handhaltung für die Last; `breite` ist ihre Breite in Metern. */
export function fasse(p: Pose, art: Trageart, bau: Koerperbau, breite: number): void {
  const frei = { kopf: 0, raum: 0, finger: 0, daumen: 0, auf: 0 };
  if (art === 'bauch') {
    const seite = klemme((breite / 2 + bau.hand * 0.3 - bau.schulter) / bau.arm, -0.35, 0.75);
    for (const s of ['L', 'R'] as const) hand(p, s, { x: seite, y: -0.46, z: 0.7, ell: 0.15, ...frei });
  } else if (art === 'schulter') {
    hand(p, 'R', { x: (brettAbstand(bau) - bau.schulter) / bau.arm, y: 0.12, z: 0.62, ell: 0.45, ...frei, auf: 0.6 });
  } else {
    // Beide Fäuste vor der Stirn übereinander an der Schnur.
    const innen = -(bau.schulter - 0.02) / bau.arm;
    hand(p, 'L', { x: innen, y: 0.68, z: 0.55, ell: 0.5, ...frei });
    hand(p, 'R', { x: innen, y: 0.46, z: 0.62, ell: 0.5, ...frei });
  }
}
