/**
 * Sichtbereich des Aliens: ein heller weicher Kreis, alles andere gedämpft.
 *
 * Ein einziges bildfüllendes Dreieck, kein zweiter Bilddurchlauf und keine
 * Zwischentextur — am Handy kostet das nur eine Mischung je Bildpunkt. Der
 * Kreis liegt auf einer waagerechten Ebene in der Welt (Hausboden), nicht auf
 * dem Schirm: Dreht oder zoomt die Kamera, bleibt er am selben Fleck im Zimmer.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector3,
} from 'three';

import { FARBE } from './farben';
import { klemme, zieh, ziehVektor } from './netz';

export interface Sichtkreis {
  /** In die Szene hängen; Lage und Eltern spielen keine Rolle. */
  gruppe: Mesh;
  /** Mitte des Kreises; `y` ist die Höhe der Ebene. */
  ziel(p: { x: number; y: number; z: number }): void;
  radius(r: number): void;
  /** 0 = aus (kostet dann nichts), 1 = Rest voll gedämpft. */
  staerke(s: number): void;
  aktualisieren(dt: number): void;
  entsorgen(): void;
}

export function sichtkreis(radius: number): Sichtkreis {
  const form = new BufferGeometry();
  form.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mitte = new Vector3(9, 0.2, 2.5);
  const sollMitte = mitte.clone();
  let sollRadius = Math.max(0.1, radius);
  let sollStaerke = 1;
  const uniforms = {
    uMitte: { value: mitte },
    uRadius: { value: sollRadius },
    uStaerke: { value: 1 },
    // Schon als Bildschirmfarbe: Vormultiplizierte Farben darf man nicht erst
    // nach dem Malnehmen umrechnen, der Rand würde sonst grau aufleuchten.
    uDunkel: { value: new Color(FARBE.tinte).convertLinearToSRGB() },
    uHell: { value: new Color(FARBE.creme).convertLinearToSRGB() },
  };
  const stoff = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    // Vormultipliziert: Innen wird Licht addiert, außen Tinte darübergelegt —
    // beides in einem Durchgang.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: `
      varying highp vec3 vNah; varying highp vec3 vFern;
      void main() {
        mat4 zurueck = inverse(projectionMatrix * viewMatrix);
        vec4 a = zurueck * vec4(position.xy, -1.0, 1.0);
        vec4 b = zurueck * vec4(position.xy, 0.9, 1.0);
        vNah = a.xyz / a.w; vFern = b.xyz / b.w;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uMitte; uniform float uRadius; uniform float uStaerke;
      uniform vec3 uDunkel; uniform vec3 uHell;
      varying highp vec3 vNah; varying highp vec3 vFern;
      void main() {
        highp vec3 r = vFern - vNah;
        highp float t = (uMitte.y - vNah.y) / (abs(r.y) < 1e-5 ? 1e-5 : r.y);
        // Blick über den Horizont trifft die Ebene nie: ganz gedämpft.
        float weit = t < 0.0 ? 1e4 : distance(vNah.xz + r.xz * t, uMitte.xz) / uRadius;
        float aussen = smoothstep(0.82, 1.18, weit);
        float innen = 1.0 - smoothstep(0.0, 1.05, weit);
        float a = aussen * 0.6 * uStaerke;
        gl_FragColor = vec4(uDunkel * a + uHell * innen * 0.09 * uStaerke, a);
      }`,
  });
  const netz = new Mesh(form, stoff);
  netz.name = 'sichtkreis';
  netz.frustumCulled = false;
  netz.renderOrder = 900;
  return {
    gruppe: netz,
    ziel: (p) => void sollMitte.set(p.x, p.y, p.z),
    radius: (r) => void (sollRadius = Math.max(0.1, r)),
    staerke: (s) => void (sollStaerke = klemme(s, 0, 1)),
    aktualisieren(dt) {
      const d = klemme(dt, 0, 0.1);
      ziehVektor(mitte, sollMitte, 14, d);
      uniforms.uRadius.value = zieh(uniforms.uRadius.value, sollRadius, 8, d);
      uniforms.uStaerke.value = zieh(uniforms.uStaerke.value, sollStaerke, 8, d);
      netz.visible = uniforms.uStaerke.value > 0.01;
    },
    entsorgen() {
      form.dispose();
      stoff.dispose();
      netz.removeFromParent();
    },
  };
}
