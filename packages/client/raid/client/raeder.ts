// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/raeder.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Abgestellte Fahrräder an den Bügeln der Fahrradparkflächen (Lage aus werkzeug/backen.ts) als Instanzen:
// eine Geometrie (Laufräder dunkel, Rahmen weiß → Instanzfarbe färbt nur den Rahmen), nur im Umkreis gezeichnet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FARBEN = [0x17171a, 0x8c8f94, 0x22386b, 0x861612, 0x1d5128, 0xd8d8d0, 0x9c7428, 0x17171a];

function fahrrad(rund: number): THREE.BufferGeometry {
  const teile: THREE.BufferGeometry[] = [];
  const farbig = (g: THREE.BufferGeometry, c: number) => {
    const n = g.index ? g.toNonIndexed() : g;
    const f = new Float32Array(n.attributes.position.count * 3).fill(c);
    n.setAttribute('color', new THREE.BufferAttribute(f, 3));
    n.deleteAttribute('uv');
    teile.push(n);
  };
  // Laufräder: Ringe in der x/y-Ebene (Fahrrad längs x), auf PC rund (16 Ecken), Handy 8; dazu Nabe und zwei Speichenkreuze
  for (const x of [-0.52, 0.52]) {
    const r = new THREE.TorusGeometry(0.315, 0.028, 3, rund);
    r.translate(x, 0.34, 0);
    farbig(r, 0.05);
    for (const w of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const sp = new THREE.BoxGeometry(0.6, 0.006, 0.006);
      sp.rotateZ(w); sp.translate(x, 0.34, 0);
      farbig(sp, 0.55);
    }
  }
  const rohr = (a: [number, number], b: [number, number], d: number, c: number) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const g = new THREE.BoxGeometry(l, d, d);
    g.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]));
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
    farbig(g, c);
  };
  const hinten: [number, number] = [-0.52, 0.34], tret: [number, number] = [-0.05, 0.3], sattel: [number, number] = [-0.2, 0.86], steuer: [number, number] = [0.38, 0.84], vorn: [number, number] = [0.52, 0.34];
  rohr(hinten, tret, 0.035, 1); rohr(tret, sattel, 0.04, 1); rohr(sattel, steuer, 0.04, 1); rohr(tret, steuer, 0.045, 1); rohr(steuer, vorn, 0.035, 1); rohr(hinten, sattel, 0.03, 1);
  rohr([-0.3, 0.9], [-0.1, 0.9], 0.07, 0.06); // Sattel
  rohr(steuer, [0.33, 1.0], 0.035, 0.1);
  const lenker = new THREE.BoxGeometry(0.03, 0.03, 0.56);
  lenker.translate(0.33, 1.0, 0);
  farbig(lenker, 0.1);
  return mergeGeometries(teile)!;
}

export class Raeder {
  readonly gruppe = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private matrizen: THREE.Matrix4[] = [];
  private farben: THREE.Color[] = [];
  private lx = 1e9; private ly = 1e9;

  /** liste: [x, y, boden, richtungX, richtungY, farbe, neigung] in Datenkoordinaten (x Ost, y Nord) */
  constructor(private liste: number[][], private weit = 110, schatten = true) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 });
    this.mesh = new THREE.InstancedMesh(fahrrad(schatten ? 16 : 8), mat, liste.length);
    this.mesh.castShadow = schatten; this.mesh.count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    for (const [x, y, b, rx, ry, fi, kipp] of liste) {
      e.set(kipp, Math.atan2(ry, rx), 0);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, b, -y), q, new THREE.Vector3(1, 1, 1));
      this.matrizen.push(m.clone());
      this.farben.push(new THREE.Color(FARBEN[fi % FARBEN.length]));
    }
    this.gruppe.add(this.mesh);
  }

  /** Spielerposition (x Ost, y Nord): nahe Räder neu einsammeln, wenn mehr als 10 m bewegt */
  aktualisieren(x: number, y: number) {
    if (Math.hypot(x - this.lx, y - this.ly) < 10) return;
    this.lx = x; this.ly = y;
    let n = 0;
    this.liste.forEach(([px, py], i) => {
      if (Math.hypot(px - x, py - y) > this.weit) return;
      this.mesh.setMatrixAt(n, this.matrizen[i]);
      this.mesh.setColorAt(n, this.farben[i]);
      n++;
    });
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }
}
