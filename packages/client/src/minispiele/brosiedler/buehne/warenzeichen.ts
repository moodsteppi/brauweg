/**
 * Warenzeichen über den Werkstätten (seit 29.11.2026): ein kleines rundes
 * Schild mit dem gemalten Warensymbol schwebt über dem Dach, damit man
 * Mosterei, Weberei und Schmiede bei normalem Zoom auseinanderhält — der
 * Prüfer fand, dass sich einige Werkstätten dort ähneln (Bewertung Prio 9).
 * Steht der Betrieb still, ist das Schild rot umrandet.
 *
 * Kosten: EIN Topf, EIN Draw Call. Alle Symbole liegen in einem Atlas (eine
 * Leinwand, je Ware eine Kachel, nachgeladen, sobald eine Ware zum ersten
 * Mal vorkommt); das Schild dreht sich im Vertex-Shader zur Kamera
 * (Billboard). Ab mittlerer Entfernung blendet es aus und wird ganz
 * abgeschaltet — von fern sind die Schilder nur noch Konfetti, und dort
 * zählen die Dachformen.
 *
 * Welche Gebäude ein Schild tragen und ob sie stillstehen, entscheidet der
 * Adapter (`BuehnenGebaeude.ware` / `.still`); die Bühne kennt den Kern nicht.
 */

import * as THREE from 'three';

import { Instanzen, kugelSichtbar, schreibeMatrix } from './instanzen';
import type { Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';

/** Kacheln im Atlas: 8 × 4 = 32 Plätze, genug für alle 25 Waren. */
const SPALTEN = 8;
const ZEILEN = 4;
const KACHEL = 128;
/** Ab hier blendet das Schild aus, ab `AUS_BIS` ist es ganz weg (Kameraabstand, wie `Bild.abstand`). */
const AUS_AB = 52;
const AUS_BIS = 66;
/** Höchstens so viele Schilder: Mehr Werkstätten stehen auch in großen Städten nicht im Bild. */
const KAPAZITAET = 256;

const VERT = /* glsl */ `
attribute vec4 aExtra;
uniform float uZeit;
uniform float uGroesse;
uniform float uAbstand;
varying vec2 vUv;
varying vec2 vKachel;
varying float vStill;
void main() {
  vUv = uv;
  // aExtra: Kachel im Atlas (Spalte, Zeile), still (0/1), Phase fürs Schweben.
  vKachel = aExtra.xy;
  vStill = aExtra.z;
  vec3 mitte = instanceMatrix[3].xyz;
  mitte.y += sin(uZeit * 1.6 + aExtra.w * 6.283) * 0.06;
  vec4 mv = viewMatrix * vec4(mitte, 1.0);
  // Die Perspektive gleicht das Schild nur halb aus: Vorn unten im Hochformat wurde es sonst doppelt
  // so groß wie oben am Horizont und drängte sich vor die Häuser.
  float s = uGroesse * clamp(-mv.z / max(uAbstand, 1.0), 0.65, 1.35);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uSicht;
uniform float uZeit;
varying vec2 vUv;
varying vec2 vKachel;
varying float vStill;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float aa = fwidth(r) * 1.2;
  // Holzgrund mit hellem Rand: Messing, oder Rot bei Stillstand (leicht pulsierend).
  vec3 grund = mix(vec3(0.16, 0.085, 0.035), vec3(0.08, 0.04, 0.015), r);
  float puls = 0.75 + 0.25 * sin(uZeit * 4.0);
  vec3 randFarbe = vStill > 0.5 ? vec3(0.95, 0.12, 0.08) * (0.8 + 0.4 * puls) : vec3(0.85, 0.6, 0.22);
  float randBreite = vStill > 0.5 ? 0.2 : 0.11;
  float rand = smoothstep(1.0 - randBreite - aa, 1.0 - randBreite + aa, r);
  vec3 farbe = mix(grund, randFarbe, rand);
  // Das Symbol füllt die Mitte; Kachel im Atlas aus Spalte/Zeile.
  vec2 q = p / 0.78 * 0.5 + 0.5;
  if (all(greaterThanEqual(q, vec2(0.0))) && all(lessThanEqual(q, vec2(1.0)))) {
    vec2 st = (vKachel + vec2(q.x, 1.0 - q.y)) / vec2(${SPALTEN.toFixed(1)}, ${ZEILEN.toFixed(1)});
    vec4 bild = texture2D(uAtlas, vec2(st.x, 1.0 - st.y));
    farbe = mix(farbe, bild.rgb, bild.a * (1.0 - rand));
  }
  float a = (1.0 - smoothstep(1.0 - aa * 1.5, 1.0, r)) * uSicht;
  gl_FragColor = vec4(farbe, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class Warenzeichen implements Teil {
  readonly objekt: THREE.Object3D;
  /** Hüllquader eines Gebäudes im letzten Bild (von `Gebaeude.huelle`); ohne ihn kein Schild. */
  huelle: ((id: number) => THREE.Box3 | null) | null = null;
  private topf: Instanzen;
  private stoff: THREE.ShaderMaterial;
  private leinwand: HTMLCanvasElement | null;
  private atlas: THREE.CanvasTexture | THREE.Texture;
  /** Ware → Kachel im Atlas; `-1` = lädt noch oder fehlt. */
  private kacheln = new Map<string, number>();
  private naechsteKachel = 0;
  private m = new Float32Array(16);
  private lebt = true;

  constructor(g: Gemeinsam) {
    this.leinwand = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.leinwand) {
      this.leinwand.width = SPALTEN * KACHEL;
      this.leinwand.height = ZEILEN * KACHEL;
      this.atlas = new THREE.CanvasTexture(this.leinwand);
    } else {
      this.atlas = new THREE.Texture();
    }
    this.atlas.colorSpace = THREE.SRGBColorSpace;
    this.atlas.anisotropy = 4;
    this.stoff = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uZeit: g.uZeit, uAtlas: { value: this.atlas }, uSicht: { value: 1 }, uGroesse: { value: 0.4 }, uAbstand: { value: 30 } },
      transparent: true,
      depthWrite: false,
    });
    this.topf = new Instanzen(new THREE.PlaneGeometry(2, 2), this.stoff, KAPAZITAET);
    // Über allem Durchsichtigen der Stadt (Rauch, Vorschau), aber Häuser davor verdecken es weiter.
    this.topf.mesh.renderOrder = 8;
    this.topf.mesh.name = 'warenzeichen';
    this.objekt = this.topf.mesh;
  }

  /** Kachel der Ware; lädt das Symbol beim ersten Mal nach (dann gibt es bis dahin -1). */
  private kachel(ware: string): number {
    const k = this.kacheln.get(ware);
    if (k !== undefined) return k;
    this.kacheln.set(ware, -1);
    if (!this.leinwand || this.naechsteKachel >= SPALTEN * ZEILEN) return -1;
    const platz = this.naechsteKachel++;
    const bild = new Image();
    bild.onload = () => {
      if (!this.lebt || !this.leinwand) return;
      const c = this.leinwand.getContext('2d');
      if (!c) return;
      c.drawImage(bild, (platz % SPALTEN) * KACHEL, Math.floor(platz / SPALTEN) * KACHEL, KACHEL, KACHEL);
      this.atlas.needsUpdate = true;
      this.kacheln.set(ware, platz);
    };
    // Fehlt das Bild, bleibt die Kachel -1: lieber kein Schild als ein leeres (CLAUDE.md, „Kein <img> auf eine Datei …“).
    bild.src = `/brosiedler/ui/${ware}.webp`;
    return -1;
  }

  aktualisiere(b: Bild): void {
    const sicht = 1 - THREE.MathUtils.smoothstep(b.abstand, AUS_AB, AUS_BIS);
    this.stoff.uniforms.uSicht.value = sicht;
    if (sicht <= 0.001 || !this.huelle) {
      this.topf.schliesse(0);
      return;
    }
    // Nah etwas kleiner, bei normalem Zoom etwas größer: Das Schild bleibt auf dem Schirm etwa gleich groß.
    this.stoff.uniforms.uGroesse.value = THREE.MathUtils.clamp(b.abstand * 0.0125, 0.24, 0.62);
    this.stoff.uniforms.uAbstand.value = b.abstand;
    let n = 0;
    for (const geb of b.welt.gebaeude) {
      if (!geb.ware || geb.bau < 1) continue;
      const k = this.kachel(geb.ware);
      if (k < 0) continue;
      const h = this.huelle(geb.id);
      if (!h) continue;
      const x = geb.x + geb.groesse / 2;
      const z = geb.y + geb.groesse / 2;
      const y = h.max.y + 0.3 + this.stoff.uniforms.uGroesse.value;
      if (!kugelSichtbar(b.frustum, x, y, z, 1)) continue;
      schreibeMatrix(this.m, 0, x, y, z, 0, 1);
      if (!this.topf.setze(n, this.m, 0, k % SPALTEN, Math.floor(k / SPALTEN), geb.still ? 1 : 0, (geb.id * 0.618) % 1)) break;
      n++;
    }
    this.topf.schliesse(n);
  }

  entsorge(): void {
    this.lebt = false;
    this.topf.entsorge();
    this.stoff.dispose();
    this.atlas.dispose();
  }
}
