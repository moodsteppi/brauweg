/**
 * Licht und Himmel: Sonnenstand über den Tag, Farbverlauf des Himmels
 * (Kuppel mit Sonnenscheibe und Sternen), Halbkugel-Licht, Nebel und eine
 * Schattenkarte, die dem Blickziel folgt und auf ihre Texel einrastet
 * (sonst flimmern die Schattenkanten beim Verschieben).
 */

import * as THREE from 'three';

import type { Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import type { Qualitaet, Wetter } from './welt';
import type { WasserLicht } from './wasser';

interface Stimmung {
  t: number;
  sonne: string;
  sonneI: number;
  zenit: string;
  horizont: string;
  hemiOben: string;
  hemiUnten: string;
  hemiI: number;
  nebel: string;
  nacht: number;
  hell: number;
}

/**
 * Stimmungen über den Tag (0 = Mitternacht, 0,5 = Mittag).
 *
 * Nachts: Mond (bläulich, 1,45) und ein kräftiges blaues Himmelslicht. Bis zum 29.11.2026 waren es
 * 0,85 und 0,75 mit fast schwarzem Boden-Anteil — man sah nur noch die Fenster, Straßen und Häuser
 * waren kaum zu unterscheiden. Die Stimmung tragen weiter der dunkle Himmel, die blaue Farbe und die
 * warmen Fenster; hell wie am Tag soll es nicht werden.
 *
 * Seit dem 29.11.2026 (Bewertung Prio 10) noch eine Stufe kühler und heller von unten: Das
 * Boden-Licht (Rückstrahlung) hebt Wände und Wege, der Mond (1,6) zeichnet Dachkanten. Den
 * Kantenglanz selbst legt `gebaeude.ts` auf (kühles Streiflicht nur nachts).
 */
const TAG: Stimmung[] = [
  { t: 0.0, sonne: '#b4c8f4', sonneI: 1.6, zenit: '#060b1c', horizont: '#1a2748', hemiOben: '#6a86c8', hemiUnten: '#2c3858', hemiI: 1.3, nebel: '#141d36', nacht: 1, hell: 0.28 },
  { t: 0.19, sonne: '#b4c8f4', sonneI: 1.4, zenit: '#0b1430', horizont: '#2a3156', hemiOben: '#6a86c8', hemiUnten: '#2c3654', hemiI: 1.25, nebel: '#1d2440', nacht: 1, hell: 0.3 },
  { t: 0.24, sonne: '#ff9a5c', sonneI: 1.2, zenit: '#38558c', horizont: '#f0a67c', hemiOben: '#8aa0c8', hemiUnten: '#4a3a30', hemiI: 0.8, nebel: '#c9a28c', nacht: 0.55, hell: 0.62 },
  { t: 0.3, sonne: '#ffd9a8', sonneI: 2.9, zenit: '#5c94d6', horizont: '#d7e4ee', hemiOben: '#bcd6f2', hemiUnten: '#6b5a40', hemiI: 0.8, nebel: '#c8dbe8', nacht: 0, hell: 0.9 },
  { t: 0.5, sonne: '#fff3e0', sonneI: 3.4, zenit: '#4f92e6', horizont: '#d4e9f7', hemiOben: '#c6defa', hemiUnten: '#74643f', hemiI: 0.85, nebel: '#c9e0f0', nacht: 0, hell: 1 },
  { t: 0.68, sonne: '#ffe6bc', sonneI: 3.2, zenit: '#5390dc', horizont: '#dfe6e8', hemiOben: '#c3d7ef', hemiUnten: '#76633e', hemiI: 0.82, nebel: '#d2dde6', nacht: 0, hell: 0.96 },
  { t: 0.76, sonne: '#ff9750', sonneI: 2.6, zenit: '#4a5d9c', horizont: '#ffa36c', hemiOben: '#b3aed0', hemiUnten: '#6a4c38', hemiI: 0.95, nebel: '#e0a684', nacht: 0.2, hell: 0.78 },
  { t: 0.81, sonne: '#ff6a3c', sonneI: 0.9, zenit: '#2a325e', horizont: '#b2607a', hemiOben: '#6a6892', hemiUnten: '#2a2028', hemiI: 0.7, nebel: '#6a4d66', nacht: 0.7, hell: 0.5 },
  { t: 0.87, sonne: '#b4c8f4', sonneI: 1.45, zenit: '#0a1230', horizont: '#28305a', hemiOben: '#6a86c8', hemiUnten: '#2c3654', hemiI: 1.25, nebel: '#1d2440', nacht: 1, hell: 0.3 },
  { t: 1.0, sonne: '#b4c8f4', sonneI: 1.6, zenit: '#060b1c', horizont: '#1a2748', hemiOben: '#6a86c8', hemiUnten: '#2c3858', hemiI: 1.3, nebel: '#141d36', nacht: 1, hell: 0.28 },
];

const _a = new THREE.Color();
const _b = new THREE.Color();

function mische(t: number, feld: keyof Stimmung, aus: THREE.Color): THREE.Color {
  const i = TAG.findIndex((s) => s.t > t);
  const b = TAG[Math.max(1, i)];
  const a = TAG[Math.max(0, i - 1)];
  const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  _a.set(a[feld] as string);
  _b.set(b[feld] as string);
  return aus.copy(_a).lerp(_b, Math.max(0, Math.min(1, k)));
}

function zahl(t: number, feld: keyof Stimmung): number {
  const i = TAG.findIndex((s) => s.t > t);
  const b = TAG[Math.max(1, i)];
  const a = TAG[Math.max(0, i - 1)];
  const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1e-6, b.t - a.t)));
  return (a[feld] as number) * (1 - k) + (b[feld] as number) * k;
}

const KUPPEL_V = /* glsl */ `
varying vec3 vRicht;
void main() {
  vRicht = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const KUPPEL_F = /* glsl */ `
uniform vec3 uZenit;
uniform vec3 uHorizont;
uniform vec3 uBoden;
uniform vec3 uSonneRicht;
uniform vec3 uSonneFarbe;
uniform float uNacht;
uniform float uDunst;
varying vec3 vRicht;
float hs(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(vRicht);
  float h = d.y;
  vec3 c = mix(uHorizont, uZenit, pow(smoothstep(-0.02, 0.75, h), 0.7));
  c = mix(c, uBoden, 1.0 - smoothstep(-0.25, 0.0, h));
  float s = max(dot(d, uSonneRicht), 0.0);
  c += uSonneFarbe * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.35 + pow(s, 3.0) * 0.12) * (1.0 - uDunst * 0.7);
  // Sterne
  vec3 q = floor(d * 220.0);
  float stern = step(0.9975, hs(q)) * uNacht * smoothstep(0.05, 0.4, h);
  c += vec3(stern) * 1.4;
  c = mix(c, uHorizont, uDunst * 0.6);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SCHATTEN: Record<Qualitaet, number> = { hoch: 2048, mittel: 1024, niedrig: 0 };

export class Himmel implements Teil {
  readonly objekt = new THREE.Group();
  readonly sonne = new THREE.DirectionalLight('#fff', 3);
  readonly hemi = new THREE.HemisphereLight('#cfe3ff', '#6b5a40', 1.1);
  readonly nebel = new THREE.Fog('#c9e0f0', 80, 400);
  readonly kuppel: THREE.Mesh;
  readonly licht: WasserLicht = {
    sonneRicht: new THREE.Vector3(0, 1, 0),
    sonneFarbe: new THREE.Color(),
    zenit: new THREE.Color(),
    horizont: new THREE.Color(),
    hell: 1,
  };
  tageszeit = 0.42;
  wetter: Wetter = 'klar';
  private wetterMix = { wolken: 0.35, regen: 0, nebel: 0 };
  private g: Gemeinsam;
  private kuppelStoff: THREE.ShaderMaterial;
  private qualitaet: Qualitaet = 'hoch';

  constructor(g: Gemeinsam) {
    this.g = g;
    this.objekt.name = 'himmel';
    this.kuppelStoff = new THREE.ShaderMaterial({
      vertexShader: KUPPEL_V,
      fragmentShader: KUPPEL_F,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      uniforms: {
        uZenit: { value: new THREE.Color() },
        uHorizont: { value: new THREE.Color() },
        uBoden: { value: new THREE.Color() },
        uSonneRicht: { value: new THREE.Vector3() },
        uSonneFarbe: { value: new THREE.Color() },
        uNacht: { value: 0 },
        uDunst: { value: 0 },
      },
    });
    this.kuppel = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), this.kuppelStoff);
    this.kuppel.renderOrder = -10;
    this.kuppel.frustumCulled = false;
    this.objekt.add(this.kuppel);
    this.sonne.castShadow = true;
    this.sonne.shadow.bias = -0.0004;
    this.sonne.shadow.normalBias = 0.035;
    this.objekt.add(this.sonne, this.sonne.target, this.hemi);
  }

  setzeQualitaet(q: Qualitaet): void {
    if (q === this.qualitaet && this.sonne.shadow.map) return;
    this.qualitaet = q;
    const n = SCHATTEN[q];
    this.sonne.castShadow = n > 0;
    if (n > 0 && this.sonne.shadow.mapSize.x !== n) {
      this.sonne.shadow.mapSize.set(n, n);
      this.sonne.shadow.map?.dispose();
      this.sonne.shadow.map = null;
    }
  }

  aktualisiere(b: Bild): void {
    const t = ((this.tageszeit % 1) + 1) % 1;
    // Wetter weich überblenden.
    const ziel = {
      wolken: this.wetter === 'klar' ? 0.32 : this.wetter === 'wolkig' ? 0.8 : this.wetter === 'regen' ? 1 : 0.5,
      regen: this.wetter === 'regen' ? 1 : 0,
      nebel: this.wetter === 'nebel' ? 1 : this.wetter === 'regen' ? 0.35 : 0,
    };
    const k = 1 - Math.exp(-b.dt * 1.5);
    this.wetterMix.wolken += (ziel.wolken - this.wetterMix.wolken) * k;
    this.wetterMix.regen += (ziel.regen - this.wetterMix.regen) * k;
    this.wetterMix.nebel += (ziel.nebel - this.wetterMix.nebel) * k;
    const { wolken, regen, nebel } = this.wetterMix;
    const trueb = Math.max(regen * 0.75, nebel * 0.55, (wolken - 0.32) * 0.5);

    // Sonnenstand: Aufgang im Osten (+X), Untergang im Westen, leicht von Norden (−Z),
    // damit die Schatten in der Grundansicht zum Betrachter fallen und Tiefe geben.
    // Tagbogen passend zu den Stimmungen: Aufgang 0,22, Untergang 0,80; nachts läuft der Winkel unter dem Horizont weiter.
    const tagT = t >= 0.22 && t <= 0.8 ? (t - 0.22) / 0.58 : t > 0.8 ? 1 + (t - 0.8) / 0.42 : 1 + (t + 0.2) / 0.42;
    const winkel = tagT * Math.PI;
    const nacht = zahl(t, 'nacht');
    const sx = Math.cos(winkel);
    const sy = Math.sin(winkel);
    const sonne = new THREE.Vector3(sx, Math.max(sy, 0) * 1.05 + 0.08, 0.2).normalize();
    // Nachts scheint der Mond aus der Gegenrichtung.
    const mond = new THREE.Vector3(-sx * 0.6, 0.85, -0.4).normalize();
    // Dämmerung: 0 = Sonne, 1 = Mond. Eine Kurve für Lichtrichtung, Himmelskörper und Wasserglanz —
    // ein hartes Umschalten bei sy = −0,05 ließ Licht und alle Schatten in einem Bild springen.
    const daemmer = 1 - THREE.MathUtils.smoothstep(sy, -0.17, 0.07);
    const richt = sonne.clone().lerp(mond, daemmer).normalize();
    // Die Scheibe am Himmel kann nicht wandern: Sie wechselt bei daemmer = 0,5, wo sie ganz ausgeblendet ist.
    const scheibe = daemmer < 0.5 ? 1 - daemmer * 2 : (daemmer * 2 - 1) * 0.25;

    const sonneFarbe = mische(t, 'sonne', new THREE.Color());
    const grau = new THREE.Color('#9aa3ad');
    const zenit = mische(t, 'zenit', new THREE.Color()).lerp(grau.clone().multiplyScalar(zahl(t, 'hell')), trueb * 0.8);
    const horizont = mische(t, 'horizont', new THREE.Color()).lerp(grau.clone().multiplyScalar(zahl(t, 'hell') * 1.1), trueb * 0.85);
    const nebelFarbe = mische(t, 'nebel', new THREE.Color()).lerp(new THREE.Color('#b9c3cc').multiplyScalar(zahl(t, 'hell')), Math.max(trueb, nebel * 0.9));

    this.sonne.color.copy(sonneFarbe);
    this.sonne.intensity = zahl(t, 'sonneI') * (1 - trueb * 0.72);
    this.hemi.color.copy(mische(t, 'hemiOben', new THREE.Color())).lerp(grau, trueb * 0.5);
    this.hemi.groundColor.copy(mische(t, 'hemiUnten', new THREE.Color()));
    this.hemi.intensity = zahl(t, 'hemiI') * (1 + trueb * 0.25);

    // Schattenkarte folgt dem Blickziel, Größe nach Zoom.
    const halb = THREE.MathUtils.clamp(b.abstand * 0.85, 18, 110);
    const cam = this.sonne.shadow.camera;
    if (cam.right !== halb) {
      cam.left = -halb;
      cam.right = halb;
      cam.top = halb;
      cam.bottom = -halb;
      cam.near = 1;
      cam.far = 260;
      cam.updateProjectionMatrix();
    }
    const texel = (halb * 2) / Math.max(1, this.sonne.shadow.mapSize.x);
    // Einrasten im Lichtraum: Ziel auf das Texelraster des Lichts legen.
    const rechts = new THREE.Vector3().crossVectors(richt, new THREE.Vector3(0, 1, 0)).normalize();
    const oben = new THREE.Vector3().crossVectors(rechts, richt).normalize();
    const p = b.ziel.clone();
    const u = Math.round(p.dot(rechts) / texel) * texel - p.dot(rechts);
    const v = Math.round(p.dot(oben) / texel) * texel - p.dot(oben);
    p.addScaledVector(rechts, u).addScaledVector(oben, v);
    this.sonne.target.position.copy(p);
    this.sonne.position.copy(p).addScaledVector(richt, 120);
    this.sonne.target.updateMatrixWorld();
    // Ganz weit draußen lohnen Schatten nicht mehr.
    this.sonne.castShadow = SCHATTEN[this.qualitaet] > 0 && b.abstand < 140;

    // Nebel: leichter Dunst, bei Nebel dicht.
    const nah = b.abstand * (1.6 - nebel * 1.35) + 20 * (1 - nebel);
    const fern = b.abstand * (5.2 - nebel * 3.4) + 160 * (1 - nebel);
    this.nebel.near = nah;
    this.nebel.far = fern;
    this.nebel.color.copy(nebelFarbe);

    const u2 = this.kuppelStoff.uniforms;
    (u2.uZenit.value as THREE.Color).copy(zenit);
    (u2.uHorizont.value as THREE.Color).copy(horizont).lerp(nebelFarbe, 0.35);
    (u2.uBoden.value as THREE.Color).copy(nebelFarbe).multiplyScalar(0.9);
    (u2.uSonneRicht.value as THREE.Vector3).copy(daemmer < 0.5 ? sonne : mond);
    (u2.uSonneFarbe.value as THREE.Color).copy(sonneFarbe).multiplyScalar(scheibe);
    u2.uNacht.value = nacht * (1 - trueb);
    u2.uDunst.value = trueb;
    this.kuppel.position.copy(b.kameraPos);

    this.licht.sonneRicht.copy(richt);
    this.licht.sonneFarbe.copy(sonneFarbe).multiplyScalar((1 - daemmer * 0.65) * (1 - trueb * 0.8));
    this.licht.zenit.copy(zenit);
    this.licht.horizont.copy(horizont).lerp(nebelFarbe, 0.4);
    this.licht.hell = zahl(t, 'hell') * (1 - trueb * 0.3);

    this.g.uNacht.value = nacht;
    this.g.uWolken.value = THREE.MathUtils.clamp(wolken * (1 - nebel * 0.7), 0, 1) * (1 - nacht * 0.8);
    this.g.uNass.value = regen;
  }

  get regen(): number {
    return this.wetterMix.regen;
  }

  get nebelStaerke(): number {
    return this.wetterMix.nebel;
  }

  entsorge(): void {
    this.kuppel.geometry.dispose();
    this.kuppelStoff.dispose();
    this.sonne.shadow.map?.dispose();
  }
}
