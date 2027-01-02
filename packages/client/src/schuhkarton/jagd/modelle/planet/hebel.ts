/**
 * Der Messinghebel am Sockel des Planetenkastens: ein Bock auf der Tischplatte und eine Stange mit rotem Knauf, die sich zwischen zwei Stellungen legt.
 * Ein eigenes kleines Netz, weil es sich bewegt. Maße aus PLANETARIUM.hebel.
 */
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Mesh, MeshToonMaterial, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

const H = PLANETARIUM.hebel;
/** So hoch über der Platte dreht die Stange, und so lang ist sie. */
export const DREHPUNKT = 0.11, STANGE = 0.34;

function gefaerbt(g: BufferGeometry, farbe: string): BufferGeometry {
  const c = new Color(farbe), n = g.getAttribute('position').count, werte = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) werte.set([c.r, c.g, c.b], 3 * i);
  g.setAttribute('color', new BufferAttribute(werte, 3));
  g.deleteAttribute('uv');
  return g;
}

export class Hebel {
  /** Steht auf dem Bock, Drehpunkt im Ursprung. */
  readonly netz: Mesh<BufferGeometry, MeshToonMaterial>;
  constructor(fein: boolean) {
    const n = fein ? 12 : 8;
    const teile = [
      gefaerbt(new CylinderGeometry(0.022, 0.028, STANGE, n).translate(0, STANGE / 2, 0), '#e2bd66'),
      gefaerbt(new SphereGeometry(0.062, n, n).translate(0, STANGE, 0), '#c2362f'),
      // Die Nabe am Drehpunkt.
      gefaerbt(new CylinderGeometry(0.045, 0.045, 0.13, n).rotateX(Math.PI / 2), '#b98d3c'),
    ];
    this.netz = new Mesh(mergeGeometries(teile)!, new MeshToonMaterial({ vertexColors: true }));
    // Er gehört nicht zum Alien: Nur dessen Arm wird durchscheinend (freiblick.ts).
    this.netz.material.userData.bleibtFest = true;
    for (const t of teile) t.dispose();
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
