/**
 * Ein Topf Instanzen mit eigener Sichtprüfung: Die Bühne legt Einträge
 * (Matrix, Radius, vier Zusatzwerte, Farbe) ab, und `fuelle` schreibt in
 * jedem Bild nur die sichtbaren in den InstancedMesh. So kostet ein Topf
 * genau einen Draw Call, egal wie groß die Welt ist, und die GPU rechnet
 * nichts, was außerhalb des Bildes liegt.
 *
 * Bewusst ohne `frustumCulled`: three würde die Hüllkugel über ALLE
 * Instanzen bilden und dann ganz oder gar nicht zeichnen.
 */

import * as THREE from 'three';

export class Instanzen {
  readonly mesh: THREE.InstancedMesh;
  readonly extra: THREE.InstancedBufferAttribute;
  private kap: number;

  constructor(quelle: THREE.BufferGeometry, material: THREE.Material, kapazitaet: number, farbe = false) {
    this.kap = Math.max(1, kapazitaet);
    // Eigene Hülle je Topf, die Puffer selbst werden geteilt (kein Kopieren der Ecken).
    const geometrie = teileGeometrie(quelle);
    this.mesh = new THREE.InstancedMesh(geometrie, material, this.kap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.extra = new THREE.InstancedBufferAttribute(new Float32Array(this.kap * 4), 4);
    this.extra.setUsage(THREE.DynamicDrawUsage);
    geometrie.setAttribute('aExtra', this.extra);
    if (farbe) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.kap * 3).fill(1), 3);
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  get kapazitaet(): number {
    return this.kap;
  }

  /** Schreibt ab Platz `i`. Gibt false zurück, wenn der Topf voll ist. */
  setze(i: number, m: ArrayLike<number>, mOff: number, e0: number, e1: number, e2: number, e3: number, r = 1, g = 1, b = 1): boolean {
    if (i >= this.kap) return false;
    const a = this.mesh.instanceMatrix.array as Float32Array;
    for (let k = 0; k < 16; k++) a[i * 16 + k] = m[mOff + k];
    const x = this.extra.array as Float32Array;
    x[i * 4] = e0;
    x[i * 4 + 1] = e1;
    x[i * 4 + 2] = e2;
    x[i * 4 + 3] = e3;
    const c = this.mesh.instanceColor;
    if (c) {
      const ca = c.array as Float32Array;
      ca[i * 3] = r;
      ca[i * 3 + 1] = g;
      ca[i * 3 + 2] = b;
    }
    return true;
  }

  schliesse(n: number): void {
    this.mesh.count = Math.min(n, this.kap);
    this.mesh.visible = this.mesh.count > 0;
    if (this.mesh.count === 0) return;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, this.mesh.count * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.extra.clearUpdateRanges();
    this.extra.addUpdateRange(0, this.mesh.count * 4);
    this.extra.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.clearUpdateRanges();
      this.mesh.instanceColor.addUpdateRange(0, this.mesh.count * 3);
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  /**
   * Gibt Instanzpuffer UND die eigene Geometrie-Hülle frei. `mesh.dispose()` allein
   * räumt nur Matrix und Farbe ab; `aExtra` hängt an der Hülle und bliebe auf der GPU.
   * Die geteilten Puffer der Quelle gibt die Hülle dabei mit frei — wer die Quelle
   * noch in einem anderen Topf zeichnet, lädt sie beim nächsten Bild neu hoch.
   */
  entsorge(): void {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
  }
}

/** Gibt einen Stoff samt seiner Texturen frei; `gesehen` verhindert doppeltes Freigeben geteilter Teile. */
export function entsorgeStoff(m: THREE.Material, gesehen = new Set<unknown>()): void {
  if (gesehen.has(m)) return;
  gesehen.add(m);
  for (const wert of Object.values(m)) {
    if (!(wert instanceof THREE.Texture) || gesehen.has(wert)) continue;
    gesehen.add(wert);
    wert.dispose();
    // GLTFLoader liefert in den meisten Browsern ImageBitmaps; die hält der Browser bis zum `close()`.
    const bild = wert.source?.data as { close?: () => void } | null | undefined;
    if (bild && typeof bild.close === 'function' && !gesehen.has(bild)) {
      gesehen.add(bild);
      bild.close();
    }
  }
  m.dispose();
}

/** Gibt alle Geometrien, Stoffe und Texturen einer geladenen Szene frei (z. B. ein verspätet geladenes GLB). */
export function entsorgeSzene(wurzel: THREE.Object3D, gesehen = new Set<unknown>()): void {
  wurzel.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!gesehen.has(mesh.geometry)) {
      gesehen.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) entsorgeStoff(m, gesehen);
  });
}

/** Neue Geometrie-Hülle, die alle Puffer der Quelle mitbenutzt. */
export function teileGeometrie(q: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of Object.keys(q.attributes)) if (name !== 'aExtra') g.setAttribute(name, q.attributes[name]);
  if (q.index) g.setIndex(q.index);
  for (const gr of q.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  g.boundingSphere = q.boundingSphere;
  g.boundingBox = q.boundingBox;
  return g;
}

/**
 * Sichtprüfung einer Kugel gegen die sechs Ebenen eines Frustums — ohne
 * Objekte, weil sie zehntausendmal je Bild läuft.
 */
export function kugelSichtbar(f: THREE.Frustum, x: number, y: number, z: number, r: number): boolean {
  const p = f.planes;
  for (let i = 0; i < 6; i++) {
    const n = p[i].normal;
    if (n.x * x + n.y * y + n.z * z + p[i].constant < -r) return false;
  }
  return true;
}

/** Matrix aus Ort, Drehung um Y und gleichmäßiger Größe in ein Feld schreiben (ohne Objekte). */
export function schreibeMatrix(ziel: Float32Array | number[], off: number, x: number, y: number, z: number, drehY: number, s: number, sy = s): void {
  const c = Math.cos(drehY) * s;
  const si = Math.sin(drehY) * s;
  ziel[off] = c;
  ziel[off + 1] = 0;
  ziel[off + 2] = -si;
  ziel[off + 3] = 0;
  ziel[off + 4] = 0;
  ziel[off + 5] = sy;
  ziel[off + 6] = 0;
  ziel[off + 7] = 0;
  ziel[off + 8] = si;
  ziel[off + 9] = 0;
  ziel[off + 10] = c;
  ziel[off + 11] = 0;
  ziel[off + 12] = x;
  ziel[off + 13] = y;
  ziel[off + 14] = z;
  ziel[off + 15] = 1;
}

/** Kleiner deterministischer Hash 0..1 aus zwei Ganzzahlen. */
export function hash01(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
