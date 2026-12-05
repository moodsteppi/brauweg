/**
 * Schiffe: schaukeln auf den Wellen (Stampfen und Rollen aus derselben
 * Wellenfunktion wie das Wasser), Segel bauschen sich, Wimpel flattern.
 * Hinter fahrenden Schiffen bleibt ein Kielwasser aus Schaumflecken, die
 * auseinanderlaufen und verblassen; vorn schiebt sich eine Bugwelle.
 *
 * Echte Modelle: `/brosiedler/modelle/<art>.glb` (Bug +X, Wasserlinie y = 0) — so liefert die
 * Grafikstrecke sie; der frühere Name `schiff-<art>.glb` wurde nie geladen.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { alsFloat } from './geometrie';
import { Instanzen, entsorgeStoff, entsorgeSzene, kugelSichtbar, schreibeMatrix } from './instanzen';
import { schiffModell } from './modelle';
import { GLSL_GEMEINSAM, patche, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import { wellenHoehe } from './wasser';

const SEGEL = /* glsl */ `
if (aTeil > 2.5) {
  // Segel bauschen sich im Wind.
  float b = sin(uZeit * 1.7 + aExtra.x * 6.0) * 0.012 + 0.02;
  transformed.x += b * (1.0 - abs(position.z) * 2.5);
} else if (aTeil > 1.5) {
  transformed.z += sin(uZeit * 7.0 + position.x * 25.0) * 0.02 * clamp(-position.x * 6.0 + 0.5, 0.0, 1.0);
}
`;

const SCHAUM_V = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aExtra;
varying vec2 vUv;
varying float vAlpha;
varying float vSaat;
void main() {
  vUv = uv;
  vAlpha = aExtra.x;
  vSaat = aExtra.y;
  vec4 w = instanceMatrix * vec4(position.x, 0.0, -position.y, 1.0);
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const SCHAUM_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${GLSL_GEMEINSAM}
uniform float uHell;
varying vec2 vUv;
varying float vAlpha;
varying float vSaat;
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  float n = texture(uRausch, vUv * 0.6 + vSaat).b;
  float ring = 1.0 - smoothstep(0.55, 1.0, r + (n - 0.5) * 0.6);
  float loch = smoothstep(0.15, 0.6, n + r * 0.4);
  float a = ring * loch * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.93, 0.97, 0.98) * uHell, a * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

interface Spur {
  x: number;
  z: number;
  vx: number;
  vz: number;
  alter: number;
  leben: number;
  groesse: number;
  saat: number;
}

interface Zustand {
  x: number;
  z: number;
  kurs: number;
  emit: number;
}

const ARTEN = ['handelsschiff', 'kriegsschiff', 'piratenschiff', 'haendlerschiff'];

export class Schiffe implements Teil {
  readonly objekt = new THREE.Group();
  /**
   * Je Art zwei Töpfe mit eigenem Zähler: Nahe Schiffe gehen ins GLB, ferne ins Ersatzmodell.
   * Ein gemeinsamer Zähler schrieb Lücken in beide — das GLB zeichnete alte Matrizen mit,
   * und der Ersatztopf wurde ganz ausgeblendet, sobald es ein GLB gab.
   */
  private toepfe = new Map<string, { ersatz: Instanzen; glb: Instanzen[] | null; nErsatz: number; nGlb: number }>();
  /** Stoffe und Texturen der geladenen GLBs (gehören den Schiffen, nicht dem Lader). */
  private glbStoffe = new Set<THREE.Material>();
  /** Nach `entsorge` angekommene Modelle werden sofort wieder freigegeben statt angehängt. */
  private entsorgt = false;
  private stoff: THREE.MeshStandardMaterial;
  private schaum: Instanzen;
  private schaumStoff: THREE.ShaderMaterial;
  private spuren: Spur[] = [];
  private zustand = new Map<number, Zustand>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private v = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private f = new Float32Array(16);
  private g: Gemeinsam;
  private lader = new GLTFLoader();

  constructor(g: Gemeinsam) {
    this.g = g;
    this.objekt.name = 'schiffe';
    this.stoff = patche(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), g, {
      name: 'brosiedler-schiff',
      vertexKopf: 'attribute float aTeil; attribute vec4 aExtra;',
      vertexForm: SEGEL,
    });
    for (const art of ARTEN) {
      const mod = schiffModell(art);
      const t = new Instanzen(mod.geometrie, this.stoff, 64);
      t.mesh.castShadow = true;
      t.mesh.receiveShadow = true;
      this.objekt.add(t.mesh);
      const eintrag = { ersatz: t, glb: null as Instanzen[] | null, nErsatz: 0, nGlb: 0 };
      this.toepfe.set(art, eintrag);
      this.lader.load(
        `/brosiedler/modelle/${art}.glb`,
        (gltf) => {
          if (this.entsorgt) {
            entsorgeSzene(gltf.scene);
            return;
          }
          gltf.scene.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const gr = box.getSize(new THREE.Vector3());
          const mi = box.getCenter(new THREE.Vector3());
          const sk = mod.laenge / Math.max(gr.x, 1e-3);
          const anp = new THREE.Matrix4().makeScale(sk, sk, sk).multiply(new THREE.Matrix4().makeTranslation(-mi.x, -box.min.y - gr.y * 0.12, -mi.z));
          const liste: Instanzen[] = [];
          gltf.scene.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            const geo = alsFloat(mesh.geometry.clone());
            geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(anp, mesh.matrixWorld));
            for (const s of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) this.glbStoffe.add(s);
            const t2 = new Instanzen(geo, mesh.material as THREE.Material, 64);
            t2.mesh.castShadow = true;
            this.objekt.add(t2.mesh);
            liste.push(t2);
          });
          if (liste.length) eintrag.glb = liste;
        },
        undefined,
        () => {},
      );
    }
    this.schaumStoff = new THREE.ShaderMaterial({
      vertexShader: SCHAUM_V,
      fragmentShader: SCHAUM_F,
      transparent: true,
      depthWrite: false,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...g, uHell: { value: 1 } },
    });
    this.schaum = new Instanzen(new THREE.PlaneGeometry(1, 1), this.schaumStoff, 1400);
    this.schaum.mesh.renderOrder = 2;
    this.objekt.add(this.schaum.mesh);
  }

  aktualisiere(b: Bild): void {
    const t = b.zeit;
    for (const e of this.toepfe.values()) {
      e.nErsatz = 0;
      e.nGlb = 0;
    }
    const gesehen = new Set<number>();
    for (const s of b.welt.schiffe) {
      gesehen.add(s.id);
      // Kurs und Ort weich nachführen (Kern liefert Kurs in Grad, 0 = +X, 90 = +Z).
      const zielKurs = (s.kurs * Math.PI) / 180;
      let z = this.zustand.get(s.id);
      if (!z) this.zustand.set(s.id, (z = { x: s.x, z: s.y, kurs: zielKurs, emit: 0 }));
      let dk = zielKurs - z.kurs;
      dk = Math.atan2(Math.sin(dk), Math.cos(dk));
      z.kurs += dk * (1 - Math.exp(-b.dt * 1.8));
      z.x += (s.x - z.x) * (1 - Math.exp(-b.dt * 8));
      z.z += (s.y - z.z) * (1 - Math.exp(-b.dt * 8));
      const fahrt = Math.min(1, s.tempo / 2);
      // Kielwasser und Bugwelle
      if (s.tempo > 0.05) {
        z.emit -= b.dt;
        if (z.emit <= 0 && this.spuren.length < 1300) {
          z.emit = 0.09;
          const c = Math.cos(z.kurs);
          const si = Math.sin(z.kurs);
          const heckX = z.x - c * 0.75;
          const heckZ = z.z - si * 0.75;
          for (const seite of [-1, 1]) {
            this.spuren.push({
              x: heckX + -si * seite * 0.12,
              z: heckZ + c * seite * 0.12,
              vx: -c * 0.15 * fahrt + -si * seite * 0.32 * fahrt,
              vz: -si * 0.15 * fahrt + c * seite * 0.32 * fahrt,
              alter: 0,
              leben: 3.2 + Math.random() * 1.2,
              groesse: 0.35,
              saat: Math.random(),
            });
          }
          this.spuren.push({ x: heckX, z: heckZ, vx: -c * 0.1, vz: -si * 0.1, alter: 0, leben: 2.6, groesse: 0.5, saat: Math.random() });
          // Bugwelle
          this.spuren.push({ x: z.x + c * 0.8, z: z.z + si * 0.8, vx: -si * 0.25, vz: c * 0.25, alter: 0, leben: 0.8, groesse: 0.3, saat: Math.random() });
          this.spuren.push({ x: z.x + c * 0.8, z: z.z + si * 0.8, vx: si * 0.25, vz: -c * 0.25, alter: 0, leben: 0.8, groesse: 0.3, saat: Math.random() });
        }
      }
      const art = this.toepfe.has(s.art) ? s.art : 'handelsschiff';
      const e = this.toepfe.get(art)!;
      if (!kugelSichtbar(b.frustum, z.x, 0.6, z.z, 1.6)) continue;
      // Schaukeln: Höhe und Neigung aus den Wellen an Bug/Heck und Seiten.
      const c = Math.cos(z.kurs);
      const si = Math.sin(z.kurs);
      const vorn = wellenHoehe(z.x + c * 0.7, z.z + si * 0.7, t);
      const hinten = wellenHoehe(z.x - c * 0.7, z.z - si * 0.7, t);
      const links = wellenHoehe(z.x - si * 0.25, z.z + c * 0.25, t);
      const rechts = wellenHoehe(z.x + si * 0.25, z.z - c * 0.25, t);
      const y = (vorn + hinten) / 2 + Math.sin(t * 0.9 + s.id) * 0.015;
      const stampfen = Math.atan2(vorn - hinten, 1.4) * 2.2;
      const rollen = Math.atan2(links - rechts, 0.5) * 1.8 + Math.sin(t * 0.7 + s.id * 2) * 0.03;
      this.e.set(rollen, -z.kurs, stampfen, 'YXZ');
      this.q.setFromEuler(this.e);
      this.v.set(z.x, y, z.z);
      this.m.compose(this.v, this.q, this.s);
      const echt = e.glb && Math.hypot(z.x - b.kameraPos.x, z.z - b.kameraPos.z) < 80;
      if (echt) {
        if (e.nGlb < e.glb![0].kapazitaet) {
          for (const g of e.glb!) g.setze(e.nGlb, this.m.elements, 0, s.id * 0.37, 0, 0, 0);
          e.nGlb++;
        }
      } else if (e.ersatz.setze(e.nErsatz, this.m.elements, 0, s.id * 0.37, 0, 0, 0)) e.nErsatz++;
    }
    for (const id of [...this.zustand.keys()]) if (!gesehen.has(id)) this.zustand.delete(id);
    for (const e of this.toepfe.values()) {
      e.ersatz.schliesse(e.nErsatz);
      if (e.glb) for (const g of e.glb) g.schliesse(e.nGlb);
    }
    // Kielwasser altern lassen und zeichnen.
    let n = 0;
    const lebend: Spur[] = [];
    for (const sp of this.spuren) {
      sp.alter += b.dt;
      if (sp.alter >= sp.leben) continue;
      lebend.push(sp);
      const k = sp.alter / sp.leben;
      sp.x += sp.vx * b.dt;
      sp.z += sp.vz * b.dt;
      sp.vx *= 1 - b.dt * 0.6;
      sp.vz *= 1 - b.dt * 0.6;
      if (!kugelSichtbar(b.frustum, sp.x, 0, sp.z, 1.5)) continue;
      const gr = sp.groesse * (1 + k * 2.4);
      schreibeMatrix(this.f, 0, sp.x, 0.025 + wellenHoehe(sp.x, sp.z, t) * 0.5, sp.z, sp.saat * 6.28, gr);
      const alpha = Math.min(1, sp.alter * 6) * (1 - k) * (1 - k);
      if (this.schaum.setze(n, this.f, 0, alpha, sp.saat, 0, 0)) n++;
    }
    this.spuren = lebend;
    this.schaum.schliesse(n);
    this.schaumStoff.uniforms.uHell.value = 1 - this.g.uNacht.value * 0.7;
  }

  entsorge(): void {
    this.entsorgt = true;
    for (const e of this.toepfe.values()) {
      e.ersatz.entsorge();
      if (e.glb) for (const g of e.glb) g.entsorge();
    }
    const gesehen = new Set<unknown>();
    for (const s of this.glbStoffe) entsorgeStoff(s, gesehen);
    this.schaum.entsorge();
    this.stoff.dispose();
    this.schaumStoff.dispose();
  }
}
