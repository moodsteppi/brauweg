/**
 * Das Meer: eine große Fläche auf Höhe 0 mit eigenem Shader. Tiefe und
 * Küstenabstand kommen aus einem kleinen Bild je Feldecke (`kuestenKarte`),
 * daraus entstehen Farbverlauf (türkis → tiefblau), Durchsicht im Flachen,
 * Schaumsaum und Brandungslinien, die auf die Küste zulaufen. Dazu Wellen
 * aus zwei wandernden Normalenkarten, Fresnel-Spiegelung des Himmels und
 * der Sonnenglanz.
 */

import * as THREE from 'three';

import { KUESTE_HOEHE, KUESTE_WEIT, kuestenKarte } from './gelaende';
import { GLSL_GEMEINSAM, wellenTextur, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import type { WeltDaten } from './welt';

export interface WasserLicht {
  sonneRicht: THREE.Vector3;
  sonneFarbe: THREE.Color;
  zenit: THREE.Color;
  horizont: THREE.Color;
  /** Gesamthelligkeit 0..1 (Nacht dunkel). */
  hell: number;
}

const VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec3 vWelt;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWelt = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${GLSL_GEMEINSAM}
uniform sampler2D uKueste;
uniform sampler2D uWellen;
uniform vec2 uWeltGroesse;
uniform vec3 uSonneRicht;
uniform vec3 uSonneFarbe;
uniform vec3 uZenit;
uniform vec3 uHorizont;
uniform float uHell;
uniform vec3 uFlach;
uniform vec3 uMittel;
uniform vec3 uTief;
uniform float uWellenStaerke;
uniform float uSchaumAn;
varying vec3 vWelt;

void main() {
  vec2 uv = (vWelt.xz + 0.5) / (uWeltGroesse + 1.0);
  vec4 k = texture(uKueste, uv);
  float boden = mix(${KUESTE_HOEHE[0].toFixed(1)}, ${KUESTE_HOEHE[1].toFixed(1)}, k.r);
  float tiefe = max(0.0, -boden);
  float abLand = k.g * ${KUESTE_WEIT.toFixed(1)};
  vec3 V = cameraPosition - vWelt;
  float dist = length(V);
  V /= dist;

  // Wellen: zwei Normalenkarten, quer zueinander wandernd.
  vec2 w1 = vWelt.xz * 0.075 + uWind * uZeit * 0.010;
  vec2 w2 = vWelt.xz * 0.19 + vec2(-uWind.y, uWind.x) * uZeit * 0.016;
  vec2 w3 = vWelt.xz * 0.5 - uWind * uZeit * 0.03;
  vec3 n1 = texture(uWellen, w1).xyz * 2.0 - 1.0;
  vec3 n2 = texture(uWellen, w2).xyz * 2.0 - 1.0;
  vec3 n3 = texture(uWellen, w3).xyz * 2.0 - 1.0;
  float st = uWellenStaerke * mix(1.0, 0.3, smoothstep(30.0, 220.0, dist)) * mix(0.55, 1.0, smoothstep(0.0, 2.0, tiefe));
  vec2 nxy = (n1.xy * 0.6 + n2.xy * 0.5 + n3.xy * 0.25 * (1.0 - smoothstep(15.0, 60.0, dist))) * st;
  vec3 N = normalize(vec3(nxy.x, 1.0, nxy.y));

  // Farbe des Wasserkörpers nach Tiefe und Abstand zur Küste.
  vec3 farbe = mix(uFlach, uMittel, smoothstep(0.05, 1.7, tiefe));
  farbe = mix(farbe, uTief, clamp(smoothstep(1.7, 5.2, tiefe) * 0.8 + smoothstep(6.0, 24.0, abLand) * 0.3, 0.0, 1.0));
  float wolke = wolkenSchatten(vWelt.xz);
  float sonnenHoehe = max(uSonneRicht.y, 0.0);
  farbe *= uHell * (0.55 + 0.45 * sonnenHoehe) * (1.0 - 0.35 * wolke);

  // Spiegelung des Himmels.
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 himmel = mix(uHorizont, uZenit, smoothstep(0.0, 0.55, R.y));
  vec3 col = mix(farbe, himmel, clamp(fres, 0.0, 1.0) * 0.8);

  // Sonnenglanz: scharf und ein weicher Hof.
  float rs = max(dot(R, uSonneRicht), 0.0);
  col += uSonneFarbe * (pow(rs, 320.0) * 7.0 + pow(rs, 40.0) * 0.18) * (1.0 - 0.8 * wolke) * smoothstep(-0.02, 0.08, uSonneRicht.y + 0.05);

  // Schaum am Ufer und Brandungslinien, die auf die Küste zulaufen.
  float muster = texture(uRausch, vWelt.xz * 0.33 + uZeit * vec2(0.013, 0.008)).b * 0.6 + texture(uRausch, vWelt.xz * 0.11 - uZeit * 0.01).g * 0.4;
  float saum = 1.0 - smoothstep(0.0, 0.32, tiefe);
  float stoerung = texture(uRausch, vWelt.xz * 0.04).g * 6.0;
  float phase = abLand * 4.2 - uZeit * 1.25 + stoerung;
  float band = pow(max(sin(phase), 0.0), 6.0) * (1.0 - smoothstep(0.3, 2.4, abLand)) * smoothstep(0.02, 0.25, tiefe);
  float schaum = clamp(saum * 1.1 + band * 0.9, 0.0, 1.0);
  schaum *= smoothstep(0.32, 0.62, muster + saum * 0.35);
  schaum *= uSchaumAn * (1.0 - smoothstep(60.0, 200.0, dist) * 0.6);
  vec3 weiss = vec3(0.92, 0.96, 0.97) * uHell * (0.75 + 0.25 * sonnenHoehe) * (1.0 - 0.3 * wolke);
  col = mix(col, weiss, schaum * 0.9);

  // Im Flachen durchsichtig, weiter draußen deckend.
  float alpha = mix(0.28, 0.94, smoothstep(0.0, 1.4, tiefe));
  alpha = max(alpha, max(schaum * 0.95, fres * 0.7));
  alpha *= smoothstep(-0.02, 0.06, tiefe);

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export class Wasser implements Teil {
  readonly objekt: THREE.Mesh;
  readonly stoff: THREE.ShaderMaterial;
  private kueste: THREE.DataTexture;

  constructor(welt: WeltDaten, g: Gemeinsam) {
    this.kueste = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const rand = 900;
    const geo = new THREE.PlaneGeometry(welt.breite + rand * 2, welt.hoehe + rand * 2, 1, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(welt.breite / 2, 0, welt.hoehe / 2);
    this.stoff = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...g,
        uKueste: { value: this.kueste },
        uWellen: { value: wellenTextur() },
        uWeltGroesse: { value: new THREE.Vector2(welt.breite, welt.hoehe) },
        uSonneRicht: { value: new THREE.Vector3(0.3, 0.8, 0.4).normalize() },
        uSonneFarbe: { value: new THREE.Color('#fff2d8') },
        uZenit: { value: new THREE.Color('#5d9ee8') },
        uHorizont: { value: new THREE.Color('#d8ecf8') },
        uHell: { value: 1 },
        uFlach: { value: new THREE.Color('#3fd0c4') },
        uMittel: { value: new THREE.Color('#1789a8') },
        uTief: { value: new THREE.Color('#0b3f78') },
        uWellenStaerke: { value: 0.5 },
        uSchaumAn: { value: 1 },
      },
    });
    this.objekt = new THREE.Mesh(geo, this.stoff);
    this.objekt.name = 'wasser';
    this.objekt.renderOrder = 1;
    this.objekt.frustumCulled = false;
    this.baue(welt);
  }

  /** Küstenbild hängt nur an den Höhen: Wald und Straßen lassen es in Ruhe. */
  karteGeaendert(w: WeltDaten, felder: number[] | null, hoehen: boolean): void {
    if (!felder || hoehen) this.baue(w);
  }

  baue(welt: WeltDaten): void {
    const k = kuestenKarte(welt);
    this.kueste.image = { data: k.daten, width: k.breite, height: k.hoehe } as unknown as typeof this.kueste.image;
    this.kueste.format = THREE.RGBAFormat;
    this.kueste.magFilter = THREE.LinearFilter;
    this.kueste.minFilter = THREE.LinearFilter;
    this.kueste.generateMipmaps = false;
    this.kueste.wrapS = this.kueste.wrapT = THREE.ClampToEdgeWrapping;
    this.kueste.colorSpace = THREE.NoColorSpace;
    this.kueste.needsUpdate = true;
  }

  setzeLicht(l: WasserLicht, wellen: number): void {
    const u = this.stoff.uniforms;
    (u.uSonneRicht.value as THREE.Vector3).copy(l.sonneRicht);
    (u.uSonneFarbe.value as THREE.Color).copy(l.sonneFarbe);
    (u.uZenit.value as THREE.Color).copy(l.zenit);
    (u.uHorizont.value as THREE.Color).copy(l.horizont);
    u.uHell.value = l.hell;
    u.uWellenStaerke.value = wellen;
  }

  aktualisiere(_b: Bild): void {}

  entsorge(): void {
    this.objekt.geometry.dispose();
    this.stoff.dispose();
    this.kueste.dispose();
  }
}

/** Wellenhöhe an einem Punkt (für Schiffe), passend zum ruhigen Wasser. */
export function wellenHoehe(x: number, z: number, t: number): number {
  return Math.sin(x * 0.55 + t * 1.3) * 0.035 + Math.sin(z * 0.7 - t * 1.05) * 0.03 + Math.sin((x + z) * 1.3 + t * 2.1) * 0.012;
}
