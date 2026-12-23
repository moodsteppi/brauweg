/**
 * Taschenlampe: Gehäuse (hängt im gemeinsamen Netz), Lichtquelle und ein
 * gemalter Lichtkegel.
 *
 * Im Spiel beleuchtet die Szene das Zimmer selbst (ihr Lichtfleck ist genau so
 * groß wie der scharfe Bereich der Regeln); hier leuchtet dann nur der Kegel.
 * Zwei Lichtquellen übereinander wären zu hell und am Handy doppelt so teuer.
 * Eine eigene gibt es nur auf Wunsch (`lampenlicht`), etwa für die Probeseite.
 *
 * Die Lichtquelle bleibt immer in der Szene und wird nur auf 0 gestellt. Kommt
 * ein Licht hinzu oder fällt weg, übersetzt three JEDEN beleuchteten Werkstoff
 * neu — am Handy ein Hänger genau in dem Moment, in dem das Alien aufwacht.
 */
import {
  AdditiveBlending,
  Color,
  ConeGeometry,
  DoubleSide,
  Mesh,
  Quaternion,
  ShaderMaterial,
  SpotLight,
  Vector3,
  type Bone,
  type Object3D,
} from 'three';

import { FARBE, farbe } from './farben';
import { klemme, setzeKnochen, zieh, type Netzbauer } from './netz';

const WINKEL = 0.21;
const LICHT = 5;
/** Das Licht sitzt so weit hinter dem Glas, dass der Kegel dort schon Breite hat. */
const GLAS = 1.45;
const SPITZE = GLAS - 0.72 / Math.tan(WINKEL);
/** Die Finger fassen hinten am Griff, damit keiner vor dem Glas steht. */
const VORSTAND = 0.95;
const vorn = new Vector3(0, 0, 1);

export class Lampe {
  an = false;
  private readonly gehaeuse: Bone;
  private readonly licht: SpotLight | null;
  private readonly kegel: Mesh<ConeGeometry, ShaderMaterial>;
  private groesse = 0;
  private hell = 0;
  private readonly v = new Vector3();
  private readonly m = new Vector3();
  private readonly sitz = new Vector3();
  private readonly q = new Quaternion();

  constructor(netz: Netzbauer, wurzel: Object3D, fein: boolean, mitLicht: boolean) {
    const k = netz.neuerKnochen(wurzel);
    this.gehaeuse = k.knochen;
    // Von hinten nach vorn: Griff, Ring, Trichter, Glas.
    const zeilen: [number, number, string, number][] = [
      [-1.3, 0.36, FARBE.senf, 0],
      [-1.2, 0.42, FARBE.senf, 0],
      [0.5, 0.42, FARBE.senf, 0],
      [0.5, 0.48, FARBE.terrakotta, 0],
      [0.78, 0.5, FARBE.terrakotta, 0],
      [1.25, 0.78, FARBE.terrakotta, 0],
      [1.45, 0.78, FARBE.terrakotta, 0],
    ];
    const n = fein ? 18 : 12;
    const kreis = (z: number, r: number) =>
      Array.from({ length: n }, (_, j) => {
        const w = (j / n) * Math.PI * 2;
        return new Vector3(Math.cos(w) * r, Math.sin(w) * r, z);
      });
    const gewicht = () => ({ knochen: [k.nummer], anteil: [1] });
    netz.teil(
      zeilen.map(([z, r]) => kreis(z, r)),
      { farbe: (_p, i) => farbe(zeilen[i]?.[2] ?? FARBE.senf), gewicht },
      { anfang: new Vector3(0, 0, -1.34) },
    );
    netz.teil(
      [kreis(1.4, 0.76), kreis(1.44, 0.52)],
      {
        farbe: (_p, i) => farbe(i === 0 ? FARBE.senf : FARBE.creme),
        gewicht,
        umriss: 0,
        eigenlicht: 0.8,
        aussen: vorn,
      },
      { ende: new Vector3(0, 0, 1.46) },
    );

    this.licht = mitLicht ? baueLicht(fein) : null;
    if (this.licht) wurzel.add(this.licht, this.licht.target);

    const form = new ConeGeometry(1, 1, fein ? 40 : 24, 1, true);
    // Spitze in den Ursprung, Öffnung nach +z.
    form.translate(0, -0.5, 0).rotateX(-Math.PI / 2);
    this.kegel = new Mesh(
      form,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: { uFarbe: { value: new Color('#ffdf9a').convertLinearToSRGB() }, uHell: { value: 0 }, uAb: { value: 0 } },
        vertexShader: `
          varying float vLauf; varying vec3 vN; varying vec3 vBlick;
          void main() {
            vLauf = position.z;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalMatrix * normal; vBlick = -mv.xyz;
            gl_Position = projectionMatrix * mv;
          }`,
        // Zum Rand hin dünner (Blick streift die Kegelwand), zur Weite hin
        // schwächer: So liest sich die Fläche als Licht und nicht als Trichter.
        // Im Zimmer ist er schon fast weg, sonst schnitte er sichtbare Kanten in
        // die Wände; dort übernimmt der echte Lichtfleck.
        fragmentShader: `
          uniform vec3 uFarbe; uniform float uHell; uniform float uAb;
          varying float vLauf; varying vec3 vN; varying vec3 vBlick;
          void main() {
            if (vLauf < uAb) discard;
            float kante = abs(dot(normalize(vN), normalize(vBlick)));
            float a = pow(kante, 1.4) * 0.42 * smoothstep(0.8, uAb, vLauf);
            gl_FragColor = vec4(uFarbe * a * uHell, 1.0);
          }`,
      }),
    );
    this.kegel.name = 'lichtkegel';
    this.kegel.frustumCulled = false;
    this.kegel.renderOrder = 5;
    this.kegel.visible = false;
    wurzel.add(this.kegel);
  }

  /** `ort`: Greifpunkt der Hand, `ziel`: wohin geleuchtet wird. */
  aktualisieren(dt: number, ort: Vector3, ziel: Vector3): void {
    this.groesse = zieh(this.groesse, this.an ? 1 : 0, 10, dt);
    // Licht erst, wenn die Lampe oben ist; aus geht es sofort.
    this.hell = zieh(this.hell, this.an && this.groesse > 0.8 ? 1 : 0, this.an ? 16 : 30, dt);
    this.v.subVectors(ziel, ort);
    const weite = Math.max(1, this.v.length());
    this.q.setFromUnitVectors(vorn, this.v.divideScalar(weite));
    const g = Math.max(0.0001, this.groesse);
    this.sitz.copy(ort).addScaledVector(this.v, VORSTAND * g);
    setzeKnochen(this.gehaeuse, this.sitz, this.q, this.m.set(g, g, g));

    const leuchtet = this.hell > 0.01;
    this.kegel.visible = leuchtet;
    // Spitze des Kegels liegt im Gehäuse, damit er am Glas schon Breite hat.
    this.kegel.position.copy(this.sitz).addScaledVector(this.v, SPITZE);
    this.kegel.quaternion.copy(this.q);
    const lang = klemme(weite - VORSTAND - SPITZE, 2, 60);
    const r = Math.tan(WINKEL) * lang;
    this.kegel.scale.set(r, r, lang);
    this.kegel.material.uniforms.uAb!.value = (GLAS - SPITZE) / lang;
    this.kegel.material.uniforms.uHell!.value = this.hell;
    if (!this.licht) return;
    this.licht.intensity = leuchtet ? LICHT * this.hell : 0;
    if (this.licht.castShadow) this.licht.shadow.autoUpdate = leuchtet;
    this.licht.position.copy(this.kegel.position);
    this.licht.target.position.copy(ziel);
  }

  entsorgen(): void {
    this.kegel.geometry.dispose();
    this.kegel.material.dispose();
    this.kegel.removeFromParent();
    if (!this.licht) return;
    this.licht.dispose();
    this.licht.removeFromParent();
    this.licht.target.removeFromParent();
  }
}

function baueLicht(fein: boolean): SpotLight {
  const licht = new SpotLight('#ffe9b8', 0, 0, WINKEL, 0.45, 0);
  licht.name = 'taschenlampe';
  if (!fein) return licht;
  licht.castShadow = true;
  licht.shadow.mapSize.set(512, 512);
  // Erst ab dem Glas: Sonst stünde die Lampe sich selbst im Licht.
  licht.shadow.camera.near = GLAS - SPITZE + 0.1;
  licht.shadow.camera.far = 45;
  licht.shadow.bias = -0.0004;
  licht.shadow.normalBias = 0.05;
  licht.shadow.autoUpdate = false;
  // Einmal rechnen, damit die Schattenkarte nicht mit altem Inhalt startet.
  licht.shadow.needsUpdate = true;
  return licht;
}
