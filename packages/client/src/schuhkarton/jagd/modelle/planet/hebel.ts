/**
 * Der silberne Hebel am Sockel des Planetenkastens: ein Bock auf der Tischplatte und eine Stange mit rotem Knauf, die sich zwischen zwei Stellungen legt.
 * Ein eigenes kleines Netz, weil es sich bewegt. Maße aus PLANETARIUM.hebel.
 */
import { type BufferGeometry, CylinderGeometry, Matrix4, Mesh, type ShaderMaterial, SphereGeometry } from 'three';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { ART, Teilesammler, technikstoff } from './technik';

const H = PLANETARIUM.hebel;
/** So hoch über der Platte dreht die Stange, und so lang ist sie. */
export const DREHPUNKT = 0.11, STANGE = 0.34;

export class Hebel {
  /** Steht auf dem Bock, Drehpunkt im Ursprung. */
  readonly netz: Mesh<BufferGeometry, ShaderMaterial>;
  /** `werte`: wie bei der übrigen Technik (technik.ts). */
  constructor(fein: boolean, werte: ShaderMaterial['uniforms']) {
    const n = fein ? 14 : 8, t = new Teilesammler(), hoch = (y: number): Matrix4 => new Matrix4().makeTranslation(0, y, 0);
    t.nimm(new CylinderGeometry(0.022, 0.028, STANGE, n), hoch(STANGE / 2), '#e6eaf0', ART.silber);
    t.nimm(new SphereGeometry(0.062, n, n), hoch(STANGE), '#d0392f', ART.lack);
    // Die Nabe am Drehpunkt.
    t.nimm(new CylinderGeometry(0.045, 0.045, 0.13, n), new Matrix4().makeRotationX(Math.PI / 2), '#dfe4ea', ART.silber);
    this.netz = new Mesh(t.geometrie(), technikstoff(werte));
    // Er gehört nicht zum Alien: Ohne das schiene er mit dessen Arm durch.
    this.netz.material.userData.bleibtFest = true;
    this.netz.name = 'planetenhebel';
    this.netz.position.set(H.x, H.y + DREHPUNKT, H.z);
    this.stelle(0);
  }
  /** 0 und 1 sind die beiden Anschläge; dazwischen `winkel` Bogenmaß. */
  stelle(w: number): void { this.netz.rotation.z = (Math.min(1, Math.max(0, w)) - 0.5) * H.winkel; }
  entsorgen(): void {
    this.netz.geometry.dispose();
    this.netz.material.dispose();
  }
}
