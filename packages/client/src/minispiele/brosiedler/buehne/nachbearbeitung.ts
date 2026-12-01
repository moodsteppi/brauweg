/**
 * Kino-Look: Bild → Bloom (Lichter glühen) → Tonwerte/sRGB → ein letzter
 * Durchgang mit Miniatur-Unschärfe am oberen und unteren Rand (Tilt-Shift),
 * Farbabstimmung und Vignette.
 *
 * Die Unschärfe greift erst im äußersten Sechstel des Bildes und ist schwach:
 * Bis zum 29.11.2026 begann sie schon bei 16 % Abstand zur Mitte, und im
 * Spiel verschwammen Dächer und Bauflächen bereits in der mittleren Ansicht
 * (Bewertung Prio 10). Wie stark sie ist, gibt die Bühne nach Zoom vor. Der letzte Durchgang ist EIN Shader, damit das Handy nicht
 * für jeden Effekt das ganze Bild noch einmal schreiben muss.
 *
 * Stufe „hoch“: MSAA ×4, Bloom halbe Auflösung, 16 Abtastungen Unschärfe.
 * Stufe „mittel“: kein MSAA, Bloom viertel Auflösung, 8 Abtastungen.
 * Stufe „niedrig“: gar keine Nachbearbeitung (die Bühne zeichnet direkt).
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import type { Qualitaet } from './welt';

const KINO = {
  name: 'BrosiedlerKino',
  defines: { ABTASTUNGEN: 16 },
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uAufl: { value: new THREE.Vector2(1, 1) },
    uTilt: { value: 1 },
    uMitte: { value: 0.5 },
    /** Bis zu diesem Abstand von der Mitte (Bildhöhe) bleibt alles scharf. */
    uBand: { value: 0.34 },
    uVignette: { value: 0.32 },
    uSaett: { value: 1.12 },
    uKontrast: { value: 1.06 },
    uWaerme: { value: new THREE.Vector3(1.02, 1.0, 0.97) },
    uNebel: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uAufl;
    uniform float uTilt;
    uniform float uMitte;
    uniform float uBand;
    uniform float uVignette;
    uniform float uSaett;
    uniform float uKontrast;
    uniform vec3 uWaerme;
    uniform float uNebel;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // Miniatur-Unschärfe: außerhalb des scharfen Bands wächst der Radius.
      float abw = abs(vUv.y - uMitte);
      float r = smoothstep(uBand, 0.5, abw) * uTilt * (uAufl.y / 900.0) * 4.0;
      if (r > 0.4) {
        vec3 s = c.rgb;
        float n = 1.0;
        float a = 0.0;
        for (int i = 1; i <= ABTASTUNGEN; i++) {
          float fi = float(i);
          a += 2.39996323;
          float rr = sqrt(fi / float(ABTASTUNGEN)) * r;
          vec2 o = vec2(cos(a), sin(a)) * rr / uAufl;
          s += texture2D(tDiffuse, vUv + o).rgb;
          n += 1.0;
        }
        c.rgb = s / n;
      }
      // Farbabstimmung
      vec3 col = c.rgb * uWaerme;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaett);
      col = (col - 0.5) * uKontrast + 0.5;
      // Ein Hauch Blau in die Schatten, Wärme in die Lichter.
      col += vec3(-0.012, 0.0, 0.022) * (1.0 - smoothstep(0.0, 0.45, l));
      col += vec3(0.014, 0.006, -0.012) * smoothstep(0.55, 1.0, l);
      // Vignette
      vec2 d = (vUv - 0.5) * vec2(uAufl.x / uAufl.y, 1.0);
      float v = 1.0 - uVignette * smoothstep(0.35, 1.05, length(d) * 1.25);
      col *= v;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }
  `,
};

export class Nachbearbeitung {
  readonly composer: EffectComposer;
  private ziel: THREE.WebGLRenderTarget;
  private render: RenderPass;
  private bloom: UnrealBloomPass;
  private kino: ShaderPass;
  private ausgabe: OutputPass;
  private qualitaet: Qualitaet;
  private breite = 1;
  private hoehe = 1;
  private dpr = 1;

  constructor(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera, q: Qualitaet) {
    this.qualitaet = q;
    this.ziel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q === 'hoch' ? 4 : 0 });
    this.composer = new EffectComposer(gl, this.ziel);
    this.render = new RenderPass(szene, kamera);
    // Kleiner Radius: Die Höfe bleiben an Fenstern und Laternen, statt die Fassaden zu überstrahlen.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.3, 0.93);
    this.kino = new ShaderPass(KINO);
    // Gehalten, nicht nur übergeben: Der Composer entsorgt seine Passes nicht, und
    // jeder Qualitätswechsel ließe sonst Material und Vollbild-Dreieck zurück.
    this.ausgabe = new OutputPass();
    this.composer.addPass(this.render);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.ausgabe);
    this.composer.addPass(this.kino);
    this.setzeQualitaet(q);
  }

  setzeQualitaet(q: Qualitaet): void {
    this.qualitaet = q;
    this.ziel.samples = q === 'hoch' ? 4 : 0;
    (this.kino.material.defines as Record<string, number>).ABTASTUNGEN = q === 'hoch' ? 16 : 8;
    this.kino.material.needsUpdate = true;
    this.groesse(this.breite, this.hoehe, this.dpr);
  }

  groesse(b: number, h: number, dpr: number): void {
    this.breite = b;
    this.hoehe = h;
    this.dpr = dpr;
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(b, h);
    const teiler = this.qualitaet === 'hoch' ? 2 : 4;
    this.bloom.setSize(Math.max(1, Math.round((b * dpr) / teiler)), Math.max(1, Math.round((h * dpr) / teiler)));
    (this.kino.uniforms.uAufl.value as THREE.Vector2).set(b * dpr, h * dpr);
  }

  /**
   * Stimmung je Tageszeit/Wetter: nachts etwas mehr Bloom, bei Nebel weniger Kontrast.
   * Nachts lag die Schwelle bis zum 29.11.2026 bei 0,55 und die Stärke bei 0,83 — dann glühte
   * jede mondbeschienene Wand mit, und die Lichtpunkte überstrahlten die Fassaden. Jetzt blühen
   * nur noch echte Lichtquellen (Fenster, Laternen; deutlich über 1).
   */
  stimmung(nacht: number, trueb: number, tilt: number): void {
    this.bloom.strength = 0.24 + nacht * 0.26;
    this.bloom.threshold = 0.93 - nacht * 0.13;
    const u = this.kino.uniforms;
    u.uTilt.value = tilt;
    // Nachts entsättigt (Mondlicht): Das Gras blieb sonst tagesgrün, nur die Fenster bleiben warm.
    u.uSaett.value = 1.08 - trueb * 0.25 - nacht * 0.22;
    u.uKontrast.value = 1.07 - trueb * 0.08;
    u.uVignette.value = 0.3 + nacht * 0.15;
    // Nachts kühler (Mondlicht), am Tag ein Hauch warm.
    (u.uWaerme.value as THREE.Vector3).set(1.02 - nacht * 0.1, 1.0 - nacht * 0.02, 0.97 + nacht * 0.13);
  }

  zeichne(dt: number): void {
    this.composer.render(dt);
  }

  entsorge(): void {
    // `composer.dispose()` gibt beide Puffer frei, also auch `this.ziel` (renderTarget1) —
    // ein zweites `ziel.dispose()` wäre doppelt. Die Passes räumt er nicht.
    this.composer.dispose();
    this.render.dispose();
    this.bloom.dispose();
    this.ausgabe.dispose();
    this.kino.dispose();
  }
}
