// Weiche Flecken unter den Füßen (auch im Häuserschatten sitzt ein Tier sonst scheinbar über dem Boden) und die Reste zerquetschter Mäuse:
// ein gemeinsamer Zeichenaufruf für alle Arten.
import * as THREE from 'three';

export class Bodenflecken {
  readonly mesh: THREE.InstancedMesh; private n = 0; private feld: THREE.InstancedBufferAttribute;
  constructor(private zahl: number, private nurBlut = false) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d')!, v = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    v.addColorStop(0, 'rgba(0,0,0,.62)'); v.addColorStop(0.45, 'rgba(0,0,0,.36)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 26; i++) { const w = i * 2.4, r = i < 8 ? 6 : 9 + (i * 7) % 18, q = i < 8 ? 9 : 1.4 + (i * 5) % 4; g.fillStyle = `rgba(${70 + (i * 13) % 30},${8 + i % 6},6,.9)`; g.beginPath(); g.arc(96 + Math.cos(w) * r, 32 + Math.sin(w) * r, q, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.feld = new THREE.InstancedBufferAttribute(new Float32Array(zahl), 1); this.feld.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('feld', this.feld);
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float feld;').replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = vec2((uv.x + feld) * 0.5, uv.y);'); };
    m.customProgramCacheKey = () => 'tierflecken';
    this.mesh = new THREE.InstancedMesh(geo, m, zahl); this.mesh.name = 'tiere-flecken'; this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 3;
  }
  beginnen() { this.n = 0; }
  /** Fleck bei (x, y) in Daten-Koordinaten; lang in Richtung kurs, breit quer; blut = Rest einer Maus. Am Handy nur diese, ein Aufruf weniger */
  setzen(x: number, y: number, h: number, kurs: number, lang: number, breit: number, blut = false) {
    if (this.n >= this.zahl || (this.nurBlut && !blut)) return; const a = this.mesh.instanceMatrix.array as Float32Array, o = this.n * 16, c = Math.cos(kurs), s = Math.sin(kurs);
    a[o] = c * lang; a[o + 1] = 0; a[o + 2] = -s * lang; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s * breit; a[o + 9] = 0; a[o + 10] = c * breit; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = h + 0.01; a[o + 14] = -y; a[o + 15] = 1;
    (this.feld.array as Float32Array)[this.n++] = blut ? 1 : 0;
  }
  fertig() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (!this.n) return; for (const [q, w] of [[this.mesh.instanceMatrix, 16], [this.feld, 1]] as const) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * w); q.needsUpdate = true; } }
}
