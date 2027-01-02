/**
 * Was durch die Luft im Wildgarten zieht: Falter, Libellen über dem Wasser, Glühwürmchen im Schatten des Baums, fallende Blätter aus der Krone, Pusteblumensamen und Pollen im Licht,
 * dazu die schrägen Strahlen, die durch die Krone fallen. Ein Netz, ein Aufruf; jedes Teilchen ist ein Viereck, und wo es gerade ist, rechnet die Grafikkarte aus der Uhr.
 */
import { DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

import { RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { wuerfel, type Guete } from '../../../modelle/stil-haus';
import { uferabstand } from './fluss';
import { RAUSCH_GLSL, ton, type Gartenuniformen } from './stoff';
import { frei, streue } from './streu';

const ART = { falter: 0, libelle: 1, wurm: 2, blatt: 3, samen: 4, strahl: 5 } as const;

export function baueLuft(u: Gartenuniformen, guete: Guete): { netz: Mesh; entsorgen(): void } {
  const fein = guete === 'hoch', z = wuerfel(4711), art: number[] = [], ort: number[] = [], wurf: number[] = [], B = RIESENBAUM;
  const dazu = (a: number, x: number, y: number, zz: number): void => { art.push(a); ort.push(x, y, zz); wurf.push(z(), z(), z(), z()); };
  for (const o of streue(z, fein ? 26 : 14, 2.4, (x, zz) => frei(x, zz, 0.4) && uferabstand(x, zz) > 0.6)) dazu(ART.falter, o.x, 0.75 + z() * 0.9, o.z);
  for (const o of streue(z, fein ? 9 : 5, 2.6, (x, zz) => uferabstand(x, zz) < -0.5)) dazu(ART.libelle, o.x, 0.45 + z() * 0.7, o.z);
  for (let i = 0; i < (fein ? 46 : 22); i++) { const w = z() * 6.283, r = B.r + 0.4 + z() * 5.5; dazu(ART.wurm, B.x + Math.cos(w) * r, 0.35 + z() * 1.9, B.z + Math.sin(w) * r); }
  for (let i = 0; i < (fein ? 44 : 22); i++) { const w = z() * 6.283, r = 3.8 + Math.sqrt(z()) * 6.2; dazu(ART.blatt, B.x + Math.cos(w) * r, 13.5, B.z + Math.sin(w) * r); }
  for (let i = 0; i < (fein ? 60 : 26); i++) dazu(ART.samen, -15 + z() * 49, 0.6 + z() * 4, 66 + z() * 19);
  for (const [w, r] of [[0.5, 5.4], [1.35, 6.2], [2.5, 5.6], [3.6, 6], [4.6, 5.6], [5.5, 6.4], [5.9, 5]] as const) dazu(ART.strahl, B.x + Math.cos(w) * r, 0, B.z + Math.sin(w) * r);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4]);
  g.setAttribute('aArt', new InstancedBufferAttribute(new Float32Array(art), 1)); g.setAttribute('aOrt', new InstancedBufferAttribute(new Float32Array(ort), 3)); g.setAttribute('aWurf', new InstancedBufferAttribute(new Float32Array(wurf), 4));
  g.instanceCount = art.length;
  const netz = new Mesh(g, new ShaderMaterial({
    uniforms: { ...u }, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
      uniform float uUhr, uWind, uTief;
      attribute float aArt; attribute vec3 aOrt; attribute vec4 aWurf;
      varying vec2 vU; varying vec4 vWurf; varying float vArt; varying float vHell;
      mat3 dreh(float g, float n) { float a = sin(g), b = cos(g), c = sin(n), d = cos(n); return mat3(b, 0.0, -a, a * c, d, b * c, a * d, -c, b * d); }
      void main() {
        vec4 w = aWurf; vec3 p = aOrt, e = vec3(0.0); float a = w.x * 6.2832, t = uUhr; vHell = 1.0; bool zurKamera = false; vec2 q = position.xy;
        if (aArt < 0.5) {
          // Von Blüte zu Blüte: kreisen, dann eine Weile sitzen und langsam mit den Flügeln klappen.
          float s = fract(t * 0.045 + w.y), sitzt = smoothstep(0.62, 0.7, s) * smoothstep(1.0, 0.94, s), fl = 1.0 - sitzt, k = t * (0.7 + 0.5 * w.z) + a;
          p += vec3(sin(k) * 1.5 + sin(k * 2.3) * 0.5, 0.25 * sin(k * 3.1) + 0.5 * sin(k * 0.7) * fl, cos(k * 0.9) * 1.4 + cos(k * 1.9) * 0.4) * vec3(fl, 1.0, fl); p.y = mix(p.y, 0.62 + 0.3 * w.z, sitzt); p.y += 0.07 * sin(t * 15.0 + a) * fl;
          float gier = atan(cos(k), -sin(k)) + a, schlag = mix(0.55 + 0.75 * sin(t * (17.0 + 6.0 * w.w) + a), 1.15 + 0.35 * sin(t * 2.2 + a), sitzt), g = 0.16 + 0.06 * w.z;
          e = dreh(gier, -0.25) * vec3(q.x * cos(schlag) * g, abs(q.x) * sin(schlag) * g, q.y * g);
        } else if (aArt < 1.5) {
          float k = floor(t * 0.7 + w.y * 9.0), f = smoothstep(0.0, 0.35, fract(t * 0.7 + w.y * 9.0));
          vec2 v = vec2(sin(k * 12.9 + a), cos(k * 7.7 + a)), n = vec2(sin((k + 1.0) * 12.9 + a), cos((k + 1.0) * 7.7 + a)), d = n - v;
          p.xz += mix(v, n, f) * 0.95; p.y += 0.08 * sin(t * 3.0 + a);
          e = dreh(atan(d.x, d.y), 0.0) * vec3(q.x * 0.26, 0.05 * abs(q.x) * sin(t * 60.0), q.y * 0.3);
        } else if (aArt < 2.5) {
          p += vec3(sin(t * 0.31 + a) + 0.4 * sin(t * 0.83 + a * 3.0), 0.5 * sin(t * 0.43 + a * 2.0), cos(t * 0.27 + a * 1.7)) * 0.75;
          vHell = smoothstep(0.1, 0.75, 0.5 + 0.5 * sin(t * (1.0 + w.z) + a * 5.0)); zurKamera = true; e.xy = q * (0.085 + 0.05 * w.y);
        } else if (aArt < 3.5) {
          // Ein Blatt schaukelt herab, liegt einen Augenblick und vergeht.
          float s = fract(t * (0.035 + 0.02 * w.z) + w.w), f = min(1.0, s / 0.86), k = f * 16.0 + a; p.y = mix(aOrt.y, 0.05, f); p.xz += vec2(sin(k), cos(k * 0.8)) * 0.8 * (1.0 - 0.5 * f) + vec2(1.6, 0.7) * f * uWind;
          float liegt = step(1.0, f); e = dreh(k * 0.7, liegt > 0.5 ? 1.57 : 0.9 * sin(k * 1.3) + 0.9) * vec3(q.x * 0.1, q.y * 0.17, 0.0); vHell = smoothstep(1.0, 0.95, s) * smoothstep(0.0, 0.04, s);
        } else if (aArt < 4.5) {
          float weit = 9.0, s = fract(t * 0.02 * (0.6 + w.z) + w.w); p += vec3((s - 0.5) * weit * 2.0, 0.6 * sin(t * 0.4 + a), (s - 0.5) * weit * 0.7); vHell = smoothstep(0.0, 0.12, s) * smoothstep(1.0, 0.88, s); zurKamera = true; e.xy = q * (w.x < 0.35 ? 0.11 : 0.028);
        } else {
          // Der Strahl steht fest und dreht nur seine Breitseite zur Kamera.
          vec3 hin = normalize(vec3(-0.42, 1.0, 0.3)), seit = normalize(cross(hin, cameraPosition - p)); p += hin * (q.y * 0.5 + 0.5) * 14.5 - hin * 0.3; e = seit * q.x * (0.55 + 0.6 * w.x) * (0.75 + 0.5 * (0.5 - 0.5 * q.y)); vHell = 0.75 + 0.25 * sin(t * (0.25 + 0.2 * w.y) + a);
        }
        vU = q; vWurf = w; vArt = aArt;
        vec4 o = modelViewMatrix * vec4(p + (zurKamera ? vec3(0.0) : e), 1.0); if (zurKamera) o.xy += e.xy;
        gl_Position = projectionMatrix * o;
        // Dem Alien steht nichts davon im Weg.
        if (uTief > 0.5 && aArt > 2.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uUhr;
      varying vec2 vU; varying vec4 vWurf; varying float vArt; varying float vHell;
      ${RAUSCH_GLSL}
      void main() {
        vec4 c = vec4(0.0); vec2 q = vec2(abs(vU.x), vU.y); float r = length(vU);
        if (vArt < 0.5) {
          // Vorn ein großer Flügel, hinten ein kleiner, in der Mitte der Leib.
          float vorn = length((q - vec2(0.5, 0.32)) * vec2(1.0, 1.12)) - 0.46, hinten = length((q - vec2(0.36, -0.42)) * vec2(1.0, 0.95)) - 0.33, d = min(vorn, hinten), leib = max(q.x - 0.07, abs(vU.y + 0.05) - 0.5);
          if (min(d, leib) > 0.0) discard;
          vec3 f = vWurf.w < 0.3 ? ${ton('#ffb52e')} : vWurf.w < 0.55 ? ${ton('#8fc4ff')} : vWurf.w < 0.8 ? ${ton('#fff6da')} : ${ton('#ff8f6b')};
          f = mix(f, f * 0.55, smoothstep(0.1, 0.06, abs(length(q - vec2(0.55, 0.42)) - 0.12))); f = mix(${ton('#2b2230')}, f, smoothstep(0.0, -0.09, d)); if (leib < 0.0) f = ${ton('#2b2230')};
          c = vec4(f, 1.0);
        } else if (vArt < 1.5) {
          float fl = min(length((q - vec2(0.5, 0.42)) * vec2(1.0, 4.2)), length((q - vec2(0.48, 0.12)) * vec2(1.0, 4.2))) - 0.48, leib = max(q.x - 0.06 - 0.05 * smoothstep(0.3, 0.7, vU.y), abs(vU.y) - 0.95);
          if (leib < 0.0) c = vec4(mix(${ton('#1f8f9e')}, ${ton('#2c4fae')}, step(0.5, fract(vU.y * 4.0))), 1.0); else if (fl < 0.0) c = vec4(mix(vec3(0.1, 0.25, 0.3), vec3(0.8, 0.95, 1.0), smoothstep(0.0, -0.1, fl)), 0.62); else discard;
        } else if (vArt < 2.5) {
          float kern = smoothstep(0.24, 0.12, r), hof = pow(max(0.0, 1.0 - r), 2.2); c = vec4(mix(vec3(0.92, 0.95, 0.25), vec3(1.0, 1.0, 0.75), kern), max(kern, hof * 0.6) * vHell);
        } else if (vArt < 3.5) {
          float l = vU.y * 0.5 + 0.5, d = 2.05 * pow(clamp(l, 0.0, 1.0), 0.62) * pow(clamp(1.0 - l, 0.0, 1.0), 0.85) - abs(vU.x); if (d < 0.0) discard;
          vec3 f = vWurf.x < 0.34 ? ${ton('#8dbb55')} : vWurf.x < 0.67 ? ${ton('#e0a33c')} : ${ton('#d9643a')}; f *= 1.0 - 0.3 * smoothstep(0.08, 0.03, abs(vU.x)); c = vec4(mix(f, vec3(0.09, 0.08, 0.05), smoothstep(0.14, 0.02, d)), vHell);
        } else if (vArt < 4.5) {
          if (vWurf.x < 0.35) { // Ein Schirmchen mit seinem Samen.
            float a = atan(vU.y - 0.05, vU.x), rr = length(vU - vec2(0.0, 0.05)), faeden = smoothstep(0.75, 0.95, abs(cos(a * 5.0))) * step(-0.1, vU.y) * step(rr, 0.85) * step(0.06, rr), stiel = step(abs(vU.x), 0.035) * step(vU.y, 0.05) * step(-0.8, vU.y), samen = step(length((vU - vec2(0.0, -0.8)) * vec2(2.4, 1.0)), 0.16);
            c = vec4(mix(vec3(1.0, 0.99, 0.94), vec3(0.32, 0.2, 0.1), samen), max(max(faeden * 0.85, stiel * 0.7), samen) * vHell);
          } else c = vec4(1.0, 0.96, 0.72, pow(max(0.0, 1.0 - r), 1.3) * 0.85 * vHell);
        } else {
          float quer = smoothstep(1.0, 0.25, abs(vU.x)), staub = 0.75 + 0.5 * rausch(vec2(vU.x * 1.6 + vWurf.x * 9.0, vU.y * 2.5 - uUhr * 0.05)); c = vec4(1.0, 0.94, 0.66, 0.17 * quer * staub * vHell * smoothstep(-1.0, -0.7, vU.y) * smoothstep(1.0, 0.45, vU.y));
        }
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  netz.name = 'gartenluft'; netz.renderOrder = 2; netz.frustumCulled = false; netz.raycast = () => {};
  return { netz, entsorgen() { g.dispose(); (netz.material as ShaderMaterial).dispose(); } };
}
