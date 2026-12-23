// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/raeder.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Abgestellte Fahrräder an den Bügeln der Fahrradparkflächen (Lage aus werkzeug/backen.ts) als Instanzen:
// eine Geometrie (Laufräder dunkel, Rahmen weiß → Instanzfarbe färbt nur den Rahmen), nur im Umkreis gezeichnet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { imLaternenlicht } from './laternen.ts';

const FARBEN = [0x17171a, 0x8c8f94, 0x22386b, 0x861612, 0x1d5128, 0xd8d8d0, 0x9c7428, 0x17171a];

/** eingeschlagen = für umgefallene Räder: Lenkerstange um die Steuerachse gedreht, damit der Lenker flach am Boden liegt statt hochzuragen */
/** ausgeschlachtet = geplündert: Vorderrad und Sattel fehlen, das Rad kippt nach vorn auf die Gabel */
function fahrrad(rund: number, eingeschlagen = false, ausgeschlachtet = false): THREE.BufferGeometry {
  const teile: THREE.BufferGeometry[] = [];
  const vornTeile: THREE.BufferGeometry[] = [];
  const farbig = (g: THREE.BufferGeometry, c: number) => {
    const n = g.index ? g.toNonIndexed() : g;
    const f = new Float32Array(n.attributes.position.count * 3).fill(c);
    n.setAttribute('color', new THREE.BufferAttribute(f, 3));
    n.deleteAttribute('uv');
    teile.push(n);
  };
  // Laufräder: Ringe in der x/y-Ebene (Fahrrad längs x), auf PC rund (16 Ecken), Handy 8; dazu Nabe und zwei Speichenkreuze
  for (const x of ausgeschlachtet ? [-0.52] : [-0.52, 0.52]) {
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
  rohr(hinten, tret, 0.035, 1); rohr(tret, sattel, 0.04, 1); rohr(sattel, steuer, 0.04, 1); rohr(tret, steuer, 0.045, 1); rohr(hinten, sattel, 0.03, 1);
  if (ausgeschlachtet) rohr([-0.2, 0.86], [-0.17, 0.95], 0.03, 0.4); // nur die Sattelstütze
  else rohr([-0.3, 0.9], [-0.1, 0.9], 0.07, 0.06); // Sattel
  rohr(steuer, [0.33, 1.0], 0.035, 0.1);
  const lenker = new THREE.BoxGeometry(0.03, 0.03, 0.56);
  lenker.translate(0.33, 1.0, 0);
  farbig(lenker, 0.1);
  vornTeile.push(teile.pop()!); // nur der Lenker dreht (mitgedrehtes Vorderrad stand liegend halb im Boden)
  rohr(steuer, vorn, 0.035, 1);
  if (eingeschlagen) {
    // Drehung um die Steuerachse (vom Lenkerpunkt zur Vorderradnabe), 75°: Lenkerstange liegt fast längs am Boden
    const a = new THREE.Vector3(0.33, 1.0, 0), ach = new THREE.Vector3(0.52 - 0.33, 0.34 - 1.0, 0).normalize();
    const m = new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z).premultiply(new THREE.Matrix4().makeRotationAxis(ach, 1.3)).premultiply(new THREE.Matrix4().makeTranslation(a.x, a.y, a.z));
    for (const g of vornTeile) g.applyMatrix4(m);
  }
  const g = mergeGeometries([...teile, ...vornTeile])!;
  // ohne Vorderrad um den Aufstandspunkt hinten nach vorn kippen, bis das Gabelende den Boden berührt
  if (ausgeschlachtet) g.translate(0.52, -0.025, 0).rotateZ(-Math.atan2(0.34 - 0.025, 1.04)).translate(-0.52, 0.025, 0);
  return g;
}

export class Raeder {
  readonly gruppe = new THREE.Group();
  /** [0] stehende, [1] umgefallene Räder (eingeschlagener Lenker), [2] ausgeschlachtete */
  private meshes: THREE.InstancedMesh[];
  private matrizen: THREE.Matrix4[] = [];
  private farben: THREE.Color[] = [];
  private sorte: number[] = [];
  private lx = 1e9; private ly = 1e9;

  /** liste: [x, y, boden, richtungX, richtungY, farbe, neigung] in Datenkoordinaten (x Ost, y Nord) */
  constructor(private liste: number[][], private weit = 110, schatten = true) {
    const mat = imLaternenlicht(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 }));
    // Sorte je Rad: umgefallen aus den Daten, ausgeschlachtet (~11 % der stehenden) per Ortshash, ohne die gebackene Liste zu ändern
    const sorte = liste.map(([x, y, , , , , kipp]) => Math.abs(kipp) > 1 ? 1 : Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 < 0.11 ? 2 : 0);
    const zahl = [0, 1, 2].map((k) => sorte.filter((s) => s === k).length);
    this.meshes = [fahrrad(schatten ? 16 : 8), fahrrad(schatten ? 16 : 8, true), fahrrad(schatten ? 16 : 8, false, true)].map((g, i) => {
      const me = new THREE.InstancedMesh(g, mat, Math.max(1, zahl[i]));
      me.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, zahl[i]) * 3).fill(1), 3); // von Anfang an, sonst zweites Programm
      me.castShadow = schatten; me.count = 0; this.gruppe.add(me); return me;
    });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    liste.forEach(([x, y, b, rx, ry, fi, kipp], i) => {
      const liegt = sorte[i] === 1;
      // liegend fast flach (88°) statt 77°, knapp über dem Boden, damit Rahmen und Räder aufliegen
      e.set(liegt ? Math.sign(kipp) * 1.53 : kipp, Math.atan2(ry, rx), 0);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, b + (liegt ? 0.04 : 0), -y), q, new THREE.Vector3(1, 1, 1));
      this.matrizen.push(m.clone());
      this.farben.push(new THREE.Color(FARBEN[fi % FARBEN.length]));
    });
    this.sorte = sorte;
  }

  /** umgefahrene Räder (rammen/truemmer.ts): stehen nicht mehr am Bügel */
  private weg = new Set<number>();
  /** Räder im Rechteck als eigene Netze herausgeben */
  herausnehmen(x: number, y: number, kurs: number, hl: number, hb: number): { netz: THREE.Mesh; ort: THREE.Vector3; dreh: THREE.Quaternion; nr: number }[] {
    const aus: { netz: THREE.Mesh; ort: THREE.Vector3; dreh: THREE.Quaternion; nr: number }[] = [], s = Math.sin(kurs), c = Math.cos(kurs);
    this.liste.forEach(([px, py], i) => {
      const dx = px - x, dy = py - y; if (Math.abs(dx) > 3 || Math.abs(dy) > 3 || this.weg.has(i) || Math.abs(dx * s + dy * c) > hl || Math.abs(dx * c - dy * s) > hb) return;
      this.weg.add(i); const g = this.meshes[this.sorte[i]].geometry.clone(), f = g.attributes.color as THREE.BufferAttribute, o = this.farben[i];
      g.translate(0, -0.5, 0); for (let k = 0; k < f.count; k++) f.setXYZ(k, f.getX(k) * o.r, f.getY(k) * o.g, f.getZ(k) * o.b); // Instanzfarbe einrechnen
      const netz = new THREE.Mesh(g, this.meshes[0].material), ort = new THREE.Vector3(), dreh = new THREE.Quaternion(); netz.castShadow = this.meshes[0].castShadow; this.matrizen[i].decompose(ort, dreh, new THREE.Vector3());
      aus.push({ netz, ort: ort.add(new THREE.Vector3(0, 0.5, 0).applyQuaternion(dreh)), dreh, nr: i });
    });
    if (aus.length) { const [a, b] = [this.lx, this.ly]; this.lx = 1e9; this.aktualisieren(a, b); }
    return aus;
  }
  zurueckstellen() { if (!this.weg.size) return; this.weg.clear(); const [a, b] = [this.lx, this.ly]; this.lx = 1e9; this.aktualisieren(a, b); }

  /** Spielerposition (x Ost, y Nord): nahe Räder neu einsammeln, wenn mehr als 10 m bewegt */
  aktualisieren(x: number, y: number) {
    if (Math.hypot(x - this.lx, y - this.ly) < 10) return;
    this.lx = x; this.ly = y;
    const n = [0, 0, 0];
    this.liste.forEach(([px, py], i) => {
      if (Math.hypot(px - x, py - y) > this.weit || this.weg.has(i)) return;
      const k = this.sorte[i], me = this.meshes[k];
      me.setMatrixAt(n[k], this.matrizen[i]);
      me.setColorAt(n[k], this.farben[i]);
      n[k]++;
    });
    this.meshes.forEach((me, k) => {
      me.count = n[k];
      me.instanceMatrix.needsUpdate = true;
      if (me.instanceColor) me.instanceColor.needsUpdate = true;
      me.computeBoundingSphere();
    });
  }
}
