/**
 * Regen: schmale Streifen in einem Kasten rund um das Blickziel, die im
 * Vertex-Shader fallen und vom Wind schräg gestellt werden. Keine
 * CPU-Arbeit je Bild außer ein paar Uniformen.
 */

import * as THREE from 'three';

import { GLSL_GEMEINSAM, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import type { Qualitaet } from './welt';

const V = /* glsl */ `
${GLSL_GEMEINSAM}
attribute vec3 aSaat;
attribute vec2 aEcke;
uniform vec3 uMitte;
uniform vec3 uKasten;
uniform float uStaerke;
varying float vAlpha;
varying float vLaengs;
void main() {
  vec3 fall = normalize(vec3(uWind.x * 0.25, -1.0, uWind.y * 0.25));
  float tempo = 14.0;
  float h = uKasten.y;
  float y = mod(aSaat.y * h - uZeit * tempo * (0.85 + aSaat.z * 0.3), h);
  vec3 p = uMitte + vec3((aSaat.x - 0.5) * uKasten.x, y - h * 0.25, (aSaat.z - 0.5) * uKasten.z);
  // Mit dem Kamera-Ziel mitwandern, ohne dass die Tropfen springen: Ort modulo Kasten.
  p.x = uMitte.x + mod(p.x - uMitte.x + uKasten.x * 0.5, uKasten.x) - uKasten.x * 0.5;
  p.z = uMitte.z + mod(p.z - uMitte.z + uKasten.z * 0.5, uKasten.z) - uKasten.z * 0.5;
  vec3 zurKamera = normalize(cameraPosition - p);
  vec3 quer = normalize(cross(fall, zurKamera));
  float laenge = 0.28 + aSaat.z * 0.22;
  p += fall * aEcke.y * laenge + quer * aEcke.x * 0.009;
  // Die Ausblendung an den Enden erst im Fragment: Je Ecke ist aEcke.y nur 0 oder 1,
  // der Sinus dort also 0 — pro Vertex gerechnet wäre der ganze Streifen unsichtbar.
  vAlpha = uStaerke * (0.12 + aSaat.x * 0.14);
  vLaengs = aEcke.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const F = /* glsl */ `
uniform vec3 uFarbe;
varying float vAlpha;
varying float vLaengs;
void main() {
  gl_FragColor = vec4(uFarbe, vAlpha * sin(vLaengs * 3.14159));
}
`;

const ZAHL: Record<Qualitaet, number> = { hoch: 5000, mittel: 2600, niedrig: 1000 };

export class Wetterlage implements Teil {
  readonly objekt: THREE.Mesh;
  private stoff: THREE.ShaderMaterial;
  private regen = 0;

  constructor(g: Gemeinsam) {
    const n = ZAHL.hoch;
    const saat = new Float32Array(n * 4 * 3);
    const ecke = new Float32Array(n * 4 * 2);
    const index: number[] = [];
    let s = 1;
    const z = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 0; i < n; i++) {
      const a = [z(), z(), z()];
      const ecken = [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 1],
      ];
      for (let k = 0; k < 4; k++) {
        saat.set(a, (i * 4 + k) * 3);
        ecke.set(ecken[k], (i * 4 + k) * 2);
      }
      const o = i * 4;
      index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3));
    geo.setAttribute('aSaat', new THREE.BufferAttribute(saat, 3));
    geo.setAttribute('aEcke', new THREE.BufferAttribute(ecke, 2));
    geo.setIndex(index);
    this.stoff = new THREE.ShaderMaterial({
      vertexShader: V,
      fragmentShader: F,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        ...g,
        uMitte: { value: new THREE.Vector3() },
        uKasten: { value: new THREE.Vector3(40, 22, 40) },
        uStaerke: { value: 0 },
        uFarbe: { value: new THREE.Color('#aebdcc') },
      },
    });
    this.objekt = new THREE.Mesh(geo, this.stoff);
    this.objekt.frustumCulled = false;
    this.objekt.renderOrder = 5;
    this.objekt.visible = false;
  }

  setze(regen: number, nebel: number): void {
    this.regen = regen;
    void nebel;
  }

  aktualisiere(b: Bild): void {
    const an = this.regen > 0.02;
    this.objekt.visible = an;
    if (!an) return;
    const u = this.stoff.uniforms;
    // Der Kasten liegt zwischen Kamera und Boden, so sieht man Regen vor der Szene.
    const mitte = u.uMitte.value as THREE.Vector3;
    mitte.copy(b.ziel).lerp(b.kameraPos, 0.35);
    const k = THREE.MathUtils.clamp(b.abstand * 0.9, 18, 70);
    (u.uKasten.value as THREE.Vector3).set(k, Math.max(16, b.abstand * 0.7), k);
    u.uStaerke.value = this.regen;
    const n = ZAHL[b.qualitaet];
    this.objekt.geometry.setDrawRange(0, n * 6);
  }

  entsorge(): void {
    this.objekt.geometry.dispose();
    this.stoff.dispose();
  }
}
