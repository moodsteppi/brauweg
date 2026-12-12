// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rasen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rasen in 3D: Grasbüschel nah um die Kamera und Sträucher in den Grünflächen (Robin 12.12.: „Parkanlagen sehen noch sehr low aus“).
// Beides als InstancedMesh, platziert nach der Bodenkarte (Stadt.klasseBei: 4/10 Gras). Büschel nur nah (PC 26 m, Handy 13 m) und
// mit Wind; Sträucher weiter (PC 90 m, Handy 45 m), an Wegrändern gehäuft und in Nestern, mit Schatten am PC.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { laubTextur } from './baeume.ts';

const GRAS = (k: number) => k === 4 || k === 10;
const h2 = (x: number, y: number) => { let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const glatt = (x: number, y: number, s: number) => { // weiches Wertrauschen 0..1
  const fx = x / s, fy = y / s, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
};

/** Halme auf transparentem Grund: unten dicht und dunkel, oben einzelne Spitzen */
function halmTextur(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  let s = 7; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = 8 + z() * 112, h = 50 + z() * 74, b = 2 + z() * 2.5, neig = (z() - 0.5) * 34, hell = 150 + z() * 105;
    const grad = g.createLinearGradient(0, 128, 0, 128 - h);
    grad.addColorStop(0, `rgb(${hell * 0.45},${hell * 0.5},${hell * 0.4})`); grad.addColorStop(1, `rgb(${hell},${hell},${hell * 0.85})`);
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(x - b, 128); g.quadraticCurveTo(x + neig * 0.4, 128 - h * 0.6, x + neig, 128 - h); g.quadraticCurveTo(x + neig * 0.4 + b * 0.3, 128 - h * 0.6, x + b, 128); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Büschel: drei gekreuzte Karten, 0,7 m breit, 0,42 m hoch (Fuß bei y=0) */
function bueschelForm(): THREE.BufferGeometry {
  const teile: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const p = new THREE.PlaneGeometry(0.7, 0.42); p.translate(0, 0.21, 0); p.rotateY((k * Math.PI) / 3);
    teile.push(p);
  }
  const g = mergeGeometries(teile)!;
  // Normalen nach oben (sonst je nach Blickrichtung schwarze Karten)
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

/** Strauch: Laubkarten um eine flache Halbkugel, ~1,6 m breit, ~1,1 m hoch */
function strauchForm(): THREE.BufferGeometry {
  let s = 3; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const teile: THREE.BufferGeometry[] = [];
  const achsen = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  for (let b = 0; b < 9; b++) {
    const w = z() * Math.PI * 2, r = Math.sqrt(z()) * 0.55;
    const m = new THREE.Vector3(Math.cos(w) * r, 0.35 + z() * 0.45 - r * 0.3, Math.sin(w) * r);
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(z() * 3, z() * 3, z() * 3));
    for (let k = 0; k < 2; k++) {
      const a = achsen[k].clone().applyQuaternion(rot), c = achsen[(k + 1) % 3].clone().applyQuaternion(rot), gr = 0.95 + z() * 0.4;
      const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => m.clone().addScaledVector(a, (u * gr) / 2).addScaledVector(c, (v * gr) / 2));
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]), 2));
      const nor = new Float32Array(18);
      for (let i = 0; i < 6; i++) { const q = p[[0, 1, 2, 0, 2, 3][i]]; const d = new THREE.Vector3(q.x, q.y * 0.6 + 0.4, q.z).normalize(); nor.set([d.x, d.y, d.z], i * 3); }
      kg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      teile.push(kg);
    }
  }
  return mergeGeometries(teile)!;
}

export class Rasen {
  readonly gruppe = new THREE.Group();
  private bueschel: THREE.InstancedMesh;
  private straeucher: THREE.InstancedMesh;
  private letzt = { bx: 1e9, by: 1e9, sx: 1e9, sy: 1e9 };
  private wind = { value: 0 };

  constructor(
    private klasse: (x: number, y: number) => number,
    private hoehe: (x: number, y: number) => number,
    private handy: boolean,
  ) {
    const bm = new THREE.MeshStandardMaterial({ map: halmTextur(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, color: 0xc2cf7c });
    bm.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = this.wind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec4 iw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = position.y / 0.42;
    transformed.x += k * k * 0.06 * sin(uWind * 1.7 + iw.x * 0.35 + iw.z * 0.2); transformed.z += k * k * 0.04 * sin(uWind * 1.3 + iw.z * 0.4); }`);
    };
    bm.customProgramCacheKey = () => 'rasenbueschel';
    this.bueschel = new THREE.InstancedMesh(bueschelForm(), bm, handy ? 1800 : 7000);
    this.bueschel.count = 0; this.bueschel.receiveShadow = true; this.bueschel.frustumCulled = false;
    const sm = new THREE.MeshStandardMaterial({ map: laubTextur(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, color: 0x6f8a3c });
    this.straeucher = new THREE.InstancedMesh(strauchForm(), sm, handy ? 260 : 900);
    this.straeucher.count = 0; this.straeucher.castShadow = !handy; this.straeucher.receiveShadow = true; this.straeucher.frustumCulled = false;
    this.gruppe.add(this.bueschel, this.straeucher);
  }

  /** Wind (jedes Bild) */
  zeit(t: number) { this.wind.value = t; }
  /** x,y = Kamera in Datenkoordinaten; gedrosselt aufrufen (setzt nur nach Bewegung neu) */
  aktualisieren(x: number, y: number) {
    const { letzt } = this;
    if (Math.hypot(x - letzt.bx, y - letzt.by) > 5) { if (this.bueschelSetzen(x, y)) { letzt.bx = x; letzt.by = y; } }
    if (Math.hypot(x - letzt.sx, y - letzt.sy) > 15) { if (this.straeucherSetzen(x, y)) { letzt.sx = x; letzt.sy = y; } }
  }

  private bueschelSetzen(x: number, y: number): boolean {
    const R = this.handy ? 13 : 26, s = this.handy ? 0.85 : 0.55, max = this.bueschel.instanceMatrix.count;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sk = new THREE.Vector3(), farbe = new THREE.Color();
    let n = 0, karteFehlt = false;
    const x0 = Math.floor((x - R) / s), x1 = Math.ceil((x + R) / s), y0 = Math.floor((y - R) / s), y1 = Math.ceil((y + R) / s);
    for (let j = y0; j <= y1 && n < max; j++) for (let i = x0; i <= x1 && n < max; i++) {
      const px = (i + h2(i, j * 3 + 1)) * s, py = (j + h2(i * 5 + 2, j)) * s;
      const d = Math.hypot(px - x, py - y); if (d > R) continue;
      // Büschelnester: in dünnen Stellen fehlt jedes zweite, an Kanten (kein Gras nebenan) keine
      const dicht = glatt(px, py, 6);
      if (h2(i * 7, j * 11) > 0.35 + dicht * 0.65) continue;
      const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; continue; } if (!GRAS(k)) continue;
      if (!GRAS(this.klasse(px + 0.6, py)) || !GRAS(this.klasse(px, py + 0.6)) || !GRAS(this.klasse(px - 0.6, py)) || !GRAS(this.klasse(px, py - 0.6))) continue;
      const rand = 1 - Math.max(0, (d - R * 0.7) / (R * 0.3)); // am Rand des Kreises kleiner werden statt hart aufhören
      const gr = (0.6 + h2(i * 3, j * 7) * 0.8 + dicht * 0.4) * rand;
      p.set(px, this.hoehe(px, py) - 0.02, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(i, j) * 6.28); sk.set(gr, gr * (0.35 + h2(j, i) * 0.25 + (dicht > 0.7 ? 0.5 : 0)), gr);
      this.bueschel.setMatrixAt(n, m.compose(p, q, sk));
      const t = 0.75 + h2(i * 13, j * 17) * 0.5, gelb = glatt(px + 50, py, 9) > 0.62 ? 0.25 : 0;
      this.bueschel.setColorAt(n, farbe.setRGB(t * (1 + gelb * 0.6), t, t * (1 - gelb)));
      n++;
    }
    this.bueschel.count = n;
    this.bueschel.instanceMatrix.needsUpdate = true; if (this.bueschel.instanceColor) this.bueschel.instanceColor.needsUpdate = true;
    return !karteFehlt || n > 0;
  }

  private straeucherSetzen(x: number, y: number): boolean {
    const R = this.handy ? 45 : 90, s = 2.6, max = this.straeucher.instanceMatrix.count;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sk = new THREE.Vector3(), farbe = new THREE.Color();
    let n = 0, karteFehlt = false;
    const x0 = Math.floor((x - R) / s), x1 = Math.ceil((x + R) / s), y0 = Math.floor((y - R) / s), y1 = Math.ceil((y + R) / s);
    for (let j = y0; j <= y1 && n < max; j++) for (let i = x0; i <= x1 && n < max; i++) {
      const px = (i + h2(i * 3, j + 9)) * s, py = (j + h2(i + 4, j * 3)) * s;
      if (Math.hypot(px - x, py - y) > R) continue;
      const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; continue; } if (!GRAS(k)) continue;
      // am Wegrand (Nicht-Gras 2–3,5 m daneben, aber nicht direkt dran: sonst ragt der Strauch über den Weg) oder in Nestern
      let rand = false, zuNah = false;
      for (let w = 0; w < 8; w++) {
        const ax = Math.cos(w * 0.785), ay = Math.sin(w * 0.785);
        if (!GRAS(this.klasse(px + ax * 1.2, py + ay * 1.2))) zuNah = true;
        else if (!GRAS(this.klasse(px + ax * 3, py + ay * 3))) rand = true;
      }
      if (zuNah) continue;
      const nest = glatt(px, py, 14);
      const chance = rand ? 0.45 : nest > 0.68 ? 0.6 : 0.03;
      if (h2(i * 17, j * 31) > chance) continue;
      const gr = 0.9 + h2(i * 5, j * 9) * 0.9 + (nest > 0.68 ? 0.4 : 0);
      p.set(px, this.hoehe(px, py) - 0.1, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(j, i * 3) * 6.28); sk.set(gr * (0.9 + h2(i, j) * 0.4), gr * (0.75 + h2(j, i) * 0.5), gr);
      this.straeucher.setMatrixAt(n, m.compose(p, q, sk));
      const t = 0.75 + h2(i * 29, j * 3) * 0.45, art = h2(i * 41, j * 43);
      this.straeucher.setColorAt(n, art < 0.15 ? farbe.setRGB(t * 1.05, t * 0.8, t * 0.75) : art < 0.35 ? farbe.setRGB(t * 0.8, t * 0.95, t * 0.85) : farbe.setRGB(t, t, t));
      n++;
    }
    this.straeucher.count = n;
    this.straeucher.instanceMatrix.needsUpdate = true; if (this.straeucher.instanceColor) this.straeucher.instanceColor.needsUpdate = true;
    return !karteFehlt || n > 0;
  }
}
