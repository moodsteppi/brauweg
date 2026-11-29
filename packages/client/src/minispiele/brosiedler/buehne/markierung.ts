/**
 * Hervorhebungen: das Feld unter dem Finger, das gewählte Gebäude (Rahmen am
 * Boden und ein weicher Lichtschein nach oben) und der Bau-Geist — das Modell
 * halb durchsichtig in Grün oder Rot über einer Grundfläche mit Raster.
 * Alle Flächen schmiegen sich ans Gelände.
 */

import * as THREE from 'three';

import { hoeheAn } from './gelaende';
import { GLSL_GEMEINSAM, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import type { Auswahl, Bauvorschau, Feldmarkierung, Reichweite, StrassenVorschau, WeltDaten } from './welt';

const FLAECHE_V = /* glsl */ `
varying vec2 vUv;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/** Rahmen + Raster (uZellen) + Füllung; pulsiert leicht. */
const FLAECHE_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
uniform float uZellen;
uniform float uFuellung;
uniform float uRaster;
varying vec2 vUv;
void main() {
  vec2 d = min(vUv, 1.0 - vUv);
  float rand = 1.0 - smoothstep(0.0, 0.05 / max(1.0, uZellen * 0.6), min(d.x, d.y));
  vec2 z = fract(vUv * uZellen);
  vec2 dz = min(z, 1.0 - z);
  float raster = (1.0 - smoothstep(0.0, 0.05, min(dz.x, dz.y))) * uRaster;
  float puls = 0.75 + 0.25 * sin(uZeit * 4.0);
  float a = max(rand * puls, raster * 0.6) + uFuellung * (0.55 + 0.45 * puls);
  gl_FragColor = vec4(uFarbe * (1.2 + rand), clamp(a, 0.0, 1.0) * 0.9);
}
`;

const SCHEIN_V = /* glsl */ `
varying float vH;
void main() {
  vH = uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const SCHEIN_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
varying float vH;
void main() {
  float a = (1.0 - vH) * (1.0 - vH) * (0.32 + 0.08 * sin(uZeit * 3.0));
  gl_FragColor = vec4(uFarbe * a, 1.0);
}
`;

const GEIST_V = /* glsl */ `
varying vec3 vN;
varying vec3 vSicht;
varying float vY;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vSicht = normalize(cameraPosition - w.xyz);
  vY = position.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const GEIST_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
varying vec3 vN;
varying vec3 vSicht;
varying float vY;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vN), vSicht)), 2.0);
  float licht = 0.55 + 0.45 * max(dot(normalize(vN), normalize(vec3(0.4, 0.9, 0.3))), 0.0);
  float linien = smoothstep(0.85, 1.0, sin(vY * 60.0 - uZeit * 3.0)) * 0.25;
  vec3 c = uFarbe * (licht * 0.9 + f * 0.8 + linien);
  gl_FragColor = vec4(c, 0.42 + f * 0.4 + linien);
}
`;

/** Felder als Kacheln (je 2 × 2 Vierecke, ans Gelände geschmiegt), uv 0..1 je Feld. */
function felderGeometrie(w: WeltDaten, felder: readonly number[], hoch: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = 2;
  for (const f of felder) {
    const fx = f % w.breite;
    const fy = (f - fx) / w.breite;
    const basis = pos.length / 3;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = fx + i / n;
        const z = fy + j / n;
        pos.push(x, Math.max(0.02, hoeheAn(w, x, z)) + hoch, z);
        uv.push(i / n, j / n);
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = basis + j * (n + 1) + i;
        idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Scheibe mit Radius r um (cx, cz), ans Gelände geschmiegt; uv = Ort relativ zur Mitte / r. */
function scheibeGeometrie(w: WeltDaten, cx: number, cz: number, r: number): THREE.BufferGeometry {
  const ringe = Math.max(4, Math.round(r / 1.5));
  const seg = Math.max(32, Math.round(r * 6));
  const pos: number[] = [cx, Math.max(0.02, hoeheAn(w, cx, cz)) + 0.06, cz];
  const uv: number[] = [0, 0];
  const idx: number[] = [];
  for (let k = 1; k <= ringe; k++) {
    const rr = (k / ringe) * r;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr;
      const z = cz + Math.sin(a) * rr;
      pos.push(x, Math.max(0.02, hoeheAn(w, x, z)) + 0.06, z);
      uv.push((Math.cos(a) * rr) / r, (Math.sin(a) * rr) / r);
    }
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let k = 1; k < ringe; k++) {
    const a0 = 1 + (k - 1) * seg;
    const b0 = 1 + k * seg;
    for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg;
      idx.push(a0 + i, a0 + i1, b0 + i, a0 + i1, b0 + i1, b0 + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const STRASSE_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
uniform float uAlpha;
uniform float uRand;
varying vec2 vUv;
void main() {
  vec2 d = min(vUv, 1.0 - vUv);
  float kante = 1.0 - smoothstep(0.0, 0.08, min(d.x, d.y));
  float puls = 0.8 + 0.2 * sin(uZeit * 4.0);
  float a = uAlpha * puls + kante * uRand;
  gl_FragColor = vec4(uFarbe * (1.0 + kante * 0.6), clamp(a, 0.0, 0.95));
}
`;

const KREIS_F = /* glsl */ `
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float rand = smoothstep(0.93, 0.975, r) * (1.0 - smoothstep(0.985, 1.0, r));
  float winkel = atan(vUv.y, vUv.x);
  float striche = step(0.0, sin(winkel * 36.0 - uZeit * 1.5));
  float fuell = 0.1 + 0.08 * smoothstep(0.5, 0.95, r);
  float a = fuell + rand * (0.55 + 0.4 * striche);
  gl_FragColor = vec4(uFarbe * (1.0 + rand), a);
}
`;

/** Ein Gitter der Größe n × n Felder, das dem Gelände folgt. */
function schmiege(geo: THREE.PlaneGeometry, w: WeltDaten, x: number, y: number, bx: number, by: number, hoch = 0.035): void {
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i);
    const v = 1 - uv.getY(i);
    const wx = x + u * bx;
    const wz = y + v * by;
    p.setXYZ(i, wx, Math.max(0.02, hoeheAn(w, wx, wz)) + hoch, wz);
  }
  p.needsUpdate = true;
  geo.computeBoundingSphere();
}

export class Markierung implements Teil {
  readonly objekt = new THREE.Group();
  private feld: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private rahmen: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private schein: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private grund: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private geist = new THREE.Group();
  private geistStoff: THREE.ShaderMaterial;
  private auswahl: Auswahl | null = null;
  private vorschau: Bauvorschau | null = null;
  private strassen: StrassenVorschau | null = null;
  private reichweite: Reichweite | null = null;
  private felder: Feldmarkierung | null = null;
  private strassenMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private felderMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private kreis: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private schluesselStrasse = '';
  private schluesselFelder = '';
  private schluesselKreis = '';
  private schluessel = '';
  /**
   * Zählt nur, wenn sich Höhen geändert haben. Die Flächen schmiegen sich ans
   * Gelände und müssen dann neu; an `welt.version` gehängt, baute jeder
   * gefällte Baum (alle paar Sekunden) Einflussfeld, Kreis und Geist neu.
   */
  private hoehenStand = 0;
  private geistArt = '';
  /** Liefert die Geometrie eines Gebäudes für den Geist (von `Gebaeude`). */
  modellFuer: ((art: string) => { geometrien: THREE.BufferGeometry[]; groesse: number; hoehe: number }) | null = null;

  constructor(g: Gemeinsam) {
    this.objekt.name = 'markierung';
    const flaeche = (farbe: string, zellen: number, fuellung: number, raster: number) =>
      new THREE.ShaderMaterial({
        vertexShader: FLAECHE_V,
        fragmentShader: FLAECHE_F,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        uniforms: { ...g, uFarbe: { value: new THREE.Color(farbe) }, uZellen: { value: zellen }, uFuellung: { value: fuellung }, uRaster: { value: raster } },
      });
    this.feld = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), flaeche('#fff2c0', 1, 0.12, 0));
    this.rahmen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), flaeche('#ffd36a', 1, 0.08, 0));
    this.grund = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), flaeche('#6dff8a', 2, 0.16, 1));
    this.schein = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 24, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: SCHEIN_V,
        fragmentShader: SCHEIN_F,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { ...g, uFarbe: { value: new THREE.Color('#ffd36a') } },
      }),
    );
    this.schein.geometry.translate(0, 0.5, 0);
    this.geistStoff = new THREE.ShaderMaterial({
      vertexShader: GEIST_V,
      fragmentShader: GEIST_F,
      transparent: true,
      depthWrite: false,
      uniforms: { ...g, uFarbe: { value: new THREE.Color('#5dff7a') } },
    });
    for (const m of [this.feld, this.rahmen, this.grund, this.schein]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.visible = false;
    }
    this.geist.visible = false;
    this.geist.renderOrder = 7;
    const kachelStoff = (farbe: string, alpha: number, rand: number) =>
      new THREE.ShaderMaterial({
        vertexShader: FLAECHE_V,
        fragmentShader: STRASSE_F,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        uniforms: { ...g, uFarbe: { value: new THREE.Color(farbe) }, uAlpha: { value: alpha }, uRand: { value: rand } },
      });
    this.strassenMesh = new THREE.Mesh(new THREE.BufferGeometry(), kachelStoff('#e8d7b0', 0.55, 0.25));
    this.felderMesh = new THREE.Mesh(new THREE.BufferGeometry(), kachelStoff('#6db8ff', 0.22, 0.12));
    this.kreis = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: FLAECHE_V,
        fragmentShader: KREIS_F,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        uniforms: { ...g, uFarbe: { value: new THREE.Color('#ffd36a') } },
      }),
    );
    for (const m of [this.strassenMesh, this.felderMesh, this.kreis]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.visible = false;
    }
    this.objekt.add(this.feld, this.rahmen, this.grund, this.schein, this.geist, this.strassenMesh, this.felderMesh, this.kreis);
  }

  karteGeaendert(_w: WeltDaten, _felder: number[] | null, hoehen: boolean): void {
    if (hoehen) this.hoehenStand++;
  }

  setze(auswahl: Auswahl | null, vorschau: Bauvorschau | null, strassen: StrassenVorschau | null = null, reichweite: Reichweite | null = null, felder: Feldmarkierung | null = null): void {
    this.auswahl = auswahl;
    this.vorschau = vorschau;
    this.strassen = strassen;
    this.reichweite = reichweite;
    this.felder = felder;
  }

  /** Straßenvorschau, Felder und Reichweite: Geometrie nur neu, wenn sich der Inhalt ändert. */
  private ergaenzungen(w: WeltDaten): void {
    const sv = this.strassen;
    const ks = sv && sv.felder.length ? `${this.hoehenStand}|${sv.erlaubt}|${sv.felder.join(',')}` : '';
    if (ks !== this.schluesselStrasse) {
      this.schluesselStrasse = ks;
      this.strassenMesh.geometry.dispose();
      this.strassenMesh.geometry = sv && ks ? felderGeometrie(w, sv.felder, 0.05) : new THREE.BufferGeometry();
      (this.strassenMesh.material.uniforms.uFarbe.value as THREE.Color).set(sv?.erlaubt === false ? '#ff6a55' : '#f2e2b8');
    }
    this.strassenMesh.visible = !!ks;
    const fm = this.felder;
    const kf = fm && fm.felder.length ? `${this.hoehenStand}|${fm.farbe ?? ''}|${fm.felder.length}|${fm.felder[0]}|${fm.felder[fm.felder.length - 1]}|${fm.felder.reduce((a, b) => (a * 31 + b) | 0, 7)}` : '';
    if (kf !== this.schluesselFelder) {
      this.schluesselFelder = kf;
      this.felderMesh.geometry.dispose();
      this.felderMesh.geometry = fm && kf ? felderGeometrie(w, fm.felder, 0.03) : new THREE.BufferGeometry();
      (this.felderMesh.material.uniforms.uFarbe.value as THREE.Color).set(fm?.farbe ?? '#6db8ff');
    }
    this.felderMesh.visible = !!kf;
    const r = this.reichweite;
    const kk = r && r.radius > 0 ? `${this.hoehenStand}|${r.x}|${r.y}|${r.radius}|${r.farbe ?? ''}` : '';
    if (kk !== this.schluesselKreis) {
      this.schluesselKreis = kk;
      this.kreis.geometry.dispose();
      this.kreis.geometry = r && kk ? scheibeGeometrie(w, r.x, r.y, r.radius) : new THREE.BufferGeometry();
      (this.kreis.material.uniforms.uFarbe.value as THREE.Color).set(r?.farbe ?? '#ffd36a');
    }
    this.kreis.visible = !!kk;
  }

  aktualisiere(b: Bild): void {
    const w = b.welt;
    this.ergaenzungen(w);
    const a = this.auswahl;
    const v = this.vorschau;
    const geb = a?.gebaeude != null ? w.gebaeude.find((g) => g.id === a.gebaeude) : undefined;
    // Lage und Größe des gewählten Gebäudes mit in den Schlüssel: Ein Stadtpalais wächst beim Aufstieg.
    const schluessel = JSON.stringify([a, v, this.hoehenStand, geb ? [geb.x, geb.y, geb.groesse] : null]);
    const neu = schluessel !== this.schluessel;
    this.schluessel = schluessel;
    // Feld
    if (a?.feld) {
      this.feld.visible = true;
      if (neu) schmiege(this.feld.geometry, w, a.feld[0], a.feld[1], 1, 1);
    } else this.feld.visible = false;
    // Gebäude
    if (geb) {
      this.rahmen.visible = true;
      this.schein.visible = true;
      if (neu) {
        schmiege(this.rahmen.geometry, w, geb.x - 0.15, geb.y - 0.15, geb.groesse + 0.3, geb.groesse + 0.3, 0.05);
        const cx = geb.x + geb.groesse / 2;
        const cz = geb.y + geb.groesse / 2;
        this.schein.position.set(cx, hoeheAn(w, cx, cz), cz);
        this.schein.scale.set(geb.groesse * 0.72, 1.4 + geb.groesse * 0.6, geb.groesse * 0.72);
      }
    } else {
      this.rahmen.visible = false;
      this.schein.visible = false;
    }
    // Bau-Geist
    if (v) {
      this.grund.visible = true;
      const farbe = v.erlaubt ? '#5dff7a' : '#ff5a4a';
      (this.grund.material.uniforms.uFarbe.value as THREE.Color).set(farbe);
      this.grund.material.uniforms.uZellen.value = v.groesse;
      (this.geistStoff.uniforms.uFarbe.value as THREE.Color).set(farbe);
      if (neu) {
        schmiege(this.grund.geometry, w, v.x, v.y, v.groesse, v.groesse, 0.045);
        if (v.art !== this.geistArt && this.modellFuer) {
          this.geist.clear();
          const m = this.modellFuer(v.art);
          for (const g of m.geometrien) this.geist.add(new THREE.Mesh(g, this.geistStoff));
          this.geist.userData.groesse = m.groesse;
          this.geistArt = v.art;
        }
        const cx = v.x + v.groesse / 2;
        const cz = v.y + v.groesse / 2;
        // Der Geist schwebt einen Hauch über dem Boden und wippt.
        this.geist.position.set(cx, hoeheAn(w, cx, cz), cz);
        this.geist.rotation.y = (v.drehung % 4) * (Math.PI / 2);
        this.geist.scale.setScalar(v.groesse / (this.geist.userData.groesse ?? v.groesse));
      }
      this.geist.visible = true;
      this.geist.position.y = hoeheAn(w, v.x + v.groesse / 2, v.y + v.groesse / 2) + 0.06 + Math.sin(b.zeit * 3) * 0.03;
    } else {
      this.grund.visible = false;
      this.geist.visible = false;
    }
  }

  entsorge(): void {
    for (const m of [this.feld, this.rahmen, this.grund, this.schein, this.strassenMesh, this.felderMesh, this.kreis]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.geistStoff.dispose();
  }
}
