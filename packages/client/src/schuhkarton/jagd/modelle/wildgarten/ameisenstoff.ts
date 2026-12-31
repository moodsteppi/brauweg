/**
 * Die Werkstoffe der Ameisenstadt. Gemalt wird wie im Haus, dieselben Muster, dieselben Tuschelinien; beleuchtet aus dem gebackenen Licht (ameisenlicht.ts). Neu ist, was
 * am Boden leuchtet: Die Duftspuren, denen die Ameisen folgen, liegen als Bild unter den Gängen (`uSpur`), und die Alarmwelle läuft als roter Saum hindurch.
 */
import { AddEquation, Color, CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, SrcAlphaFactor, Vector3, type IUniform, type Material, type Texture } from 'three';

import { musterbild, type Guete, type Stoffsatz } from '../../../modelle/stil-haus';
import { LICHTAB, LICHTMASS, LICHTSPITZE } from './ameisenlicht';
import { AB, SEITE, ZELLE } from './ameisenwelt';

export interface Ameisenuniformen extends Record<string, IUniform> {
  uTag: { value: number }; uZeit: { value: number };
  /** Wie hell die Krone gerade ist, und wie aufgeregt die Stadt. */ uKrone: { value: number }; uUnruhe: { value: number };
  /** Die Kamera, örtlich. */ uAuge: { value: Vector3 };
  uLicht: { value: Texture | null }; uSpur: { value: Texture | null };
}
export const ameisenuniformen = (): Ameisenuniformen => ({
  uTag: { value: 1 }, uZeit: { value: 0 }, uKrone: { value: 1 }, uUnruhe: { value: 0 }, uAuge: { value: new Vector3(0, 3, 3) }, uLicht: { value: null }, uSpur: { value: null },
  uAb: { value: new Vector3(...LICHTAB) }, uMass: { value: new Vector3(...LICHTMASS) }, uNebel: { value: new Color('#2b1d45') },
});

export const LAGE_GLSL = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vOrt;
  mat4 ortslage() {
    #ifdef USE_SKINNING
      return bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix;
    #else
      return mat4(1.0);
    #endif
  }`;
/**
 * Im Raum über dem Harz: Schaut die Kamera von draußen oder von oben hinein, fällt weg, was auf ihrer Seite an Wand und Decke hängt. Sonst stünden Harznasen, Zapfen und
 * Pilze genau vor der Figur und der Stadt.
 */
const FREI_GLSL = /* glsl */ `
  bool imWeg(vec3 ort, vec3 auge) {
    #ifdef STATUE
      return false;
    #endif
    float weit = length(auge.xz); return ort.y > 0.07 && (weit > 2.15 || auge.y > 2.9) && dot(ort.xz, auge.xz / max(0.1, weit)) > -0.25;
  }`;
export const LICHT_GLSL = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uLicht;
  uniform vec3 uAb, uMass, uNebel, uAuge;
  uniform float uZeit, uKrone, uUnruhe;
  ${FREI_GLSL}
  vec4 raumlicht(vec3 p) { vec4 l = texture(uLicht, (p - uAb) / uMass); return l * l * ${LICHTSPITZE.toFixed(1)}; }
  float gestuft(float h) { return mix(h / (1.0 + 0.62 * h), 0.16 * smoothstep(0.02, 0.12, h) + 0.26 * smoothstep(0.22, 0.36, h) + 0.3 * smoothstep(0.55, 0.78, h) + 0.24 * smoothstep(1.1, 1.6, h), 0.5); }
  vec3 dunst(vec3 farbe, vec3 ort) {
    // Zum Rand der Höhle hin verliert sich alles im Violetten: Die Mitte soll strahlen.
    float weit = length(ort.xz * vec2(1.0, 0.92)), f = smoothstep(3.6, 5.9, weit) * 0.72 + 0.07;
    return mix(farbe, uNebel, f);
  }
  vec3 lichtet(vec3 farbe, vec3 ort, vec3 n, vec2 eigen) {
    vec4 l = raumlicht(ort + n * 0.16);
    // Über dem Harz ist man im Baum: Das Licht von unten reicht noch ein Stück die Wand hinauf, dazu kommt der Tag durch das Loch.
    if (ort.y > -0.05) {
      float vomLoch = max(0.0, dot(n, normalize(vec3(0.0, 0.7, 2.6) - ort))) * (0.4 + 0.6 * smoothstep(-2.4, 2.4, ort.z));
      vec3 schimmer = (l.rgb * 0.7 + vec3(1.0, 0.72, 0.34) * (l.a * 0.5 + 0.32) * uKrone) * exp(-ort.y * 0.85);
      vec3 hier = mix(vec3(0.42, 0.31, 0.33), vec3(0.34, 0.24, 0.32), smoothstep(0.6, 3.2, ort.y)) + schimmer * 0.62 + vec3(0.5, 0.52, 0.46) * vomLoch;
      return farbe * hier + farbe * (eigen.x + eigen.y);
    }
    vec3 zurKrone = vec3(0.0, -1.05, -1.6) - ort;
    // Von oben fällt etwas Tageslicht durch das Harz, am meisten in die Mitte.
    float oben = (0.5 + 0.5 * n.y) * (1.0 - smoothstep(1.2, 5.2, length(ort.xz)));
    vec3 lampen = l.rgb + vec3(1.0, 0.76, 0.36) * l.a * uKrone * (0.62 + 0.38 * dot(n, normalize(zurKrone)));
    float h = max(1e-3, dot(lampen, vec3(0.34, 0.48, 0.18)));
    lampen *= gestuft(h) / h;
    vec3 grund = mix(vec3(0.2, 0.15, 0.28), vec3(0.3, 0.27, 0.4), 0.5 + 0.5 * n.y) + vec3(0.3, 0.27, 0.22) * oben;
    // Alarm: Die Lampen werden matt, alles Dunkle pocht rot, und das Gold der Krone (uKrone) hält dagegen.
    grund = mix(grund, vec3(0.62, 0.13, 0.13) * (0.8 + 0.35 * sin(uZeit * 5.0)), uUnruhe * 0.72);
    lampen *= 1.0 - 0.25 * uUnruhe;
    return farbe * (grund + lampen * 1.12) + farbe * (eigen.x + eigen.y);
  }`;
/** Gewöhnliches Mischen nach Deckkraft, für dieselben Stoffe. */
export const MISCHT = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor } as const;
export const SCHLUSS = /* glsl */ `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>`;

function flaechen(u: Ameisenuniformen, muster: Texture, grund: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...u, uMuster: { value: muster } }, vertexColors: true, side: DoubleSide, defines: grund ? { GRUND: 1 } : {},
    vertexShader: /* glsl */ `${LAGE_GLSL}
      attribute float aMuster;
      attribute vec2 aLicht;
      varying vec3 vMuster, vFarbe, vNorm;
      varying vec2 vEigen;
      void main() {
        mat4 l = ortslage();
        vec4 p = l * vec4(position, 1.0);
        vOrt = p.xyz; vNorm = mat3(l) * normal; vFarbe = color; vMuster = vec3(uv, aMuster); vEigen = aLicht;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `precision highp sampler2DArray;
      ${LICHT_GLSL}
      uniform sampler2DArray uMuster;
      uniform sampler2D uSpur;
      varying vec3 vOrt, vMuster, vFarbe, vNorm;
      varying vec2 vEigen;
      void main() {
        if (imWeg(vOrt, uAuge)) discard;
        vec3 n = normalize(vNorm);
        if (dot(n, uAuge - vOrt) < 0.0) n = -n;
        vec3 farbe = vFarbe * texture(uMuster, vec3(vMuster.xy, floor(vMuster.z + 0.5))).rgb, dazu = vec3(0.0); float welle = 0.0;
        #ifdef GRUND
          farbe = mix(farbe, vFarbe, 0.6);
          if (vEigen.x < 0.0) {
            // Der Platz ist gepflastert, in Ringen um die Statue, dazwischen zwei goldene.
            vec2 q = vOrt.xz - vec2(0.0, -1.7); float r = length(q), innen = smoothstep(1.3, 1.22, length(vOrt.xz - vec2(0.0, -1.55)));
            if (innen > 0.0) {
              float ring = floor(r / 0.17), fugeR = abs(fract(r / 0.17) - 0.5), zahl = floor(6.0 + ring * 5.5), w = atan(q.y, q.x) / 6.28318 * zahl + ring * 0.37, fugeW = abs(fract(w) - 0.5) * 6.28318 * r / zahl;
              float fuge = max(smoothstep(0.455, 0.485, fugeR), smoothstep(6.28318 * r / zahl * 0.5 - 0.012, 6.28318 * r / zahl * 0.5 - 0.004, fugeW)), ton = fract(sin(floor(w) * 12.9 + ring * 78.2) * 43758.5);
              farbe = mix(farbe, farbe * (0.86 + 0.24 * ton) * mix(vec3(1.0), vec3(0.62, 0.5, 0.52), fuge), innen);
              float gold = max(smoothstep(0.02, 0.012, abs(r - 0.765)), smoothstep(0.02, 0.012, abs(r - 1.105))) * innen;
              farbe = mix(farbe, vec3(1.0, 0.66, 0.2), gold); dazu += vec3(0.5, 0.3, 0.06) * gold * uKrone;
            }
            // Am Boden: Futterspur türkis, je stärker, desto heller, mit ziehenden Funken; darüber die Alarmwelle.
            vec4 s = texture2D(uSpur, (vOrt.xz - vec2(${AB.toFixed(2)})) / ${(SEITE * ZELLE).toFixed(2)});
            float k = smoothstep(0.06, 0.75, s.r), funke = 0.72 + 0.28 * sin(uZeit * 3.0 + (vOrt.x + vOrt.z) * 9.0 + sin(vOrt.x * 11.0 - vOrt.z * 7.0) * 2.0);
            dazu = vec3(0.05, 0.85, 0.72) * k * funke * 0.62 + vec3(0.32, 0.2, 0.62) * smoothstep(0.1, 0.9, s.g) * 0.16;
            farbe = mix(farbe, farbe * vec3(0.7, 1.05, 1.0), k * 0.6);
            welle = s.b;
          }
        #endif
        vec3 aus = lichtet(farbe, vOrt, n, max(vEigen, 0.0)) + dazu;
        gl_FragColor = vec4(dunst(mix(aus, vec3(1.0, 0.09, 0.05), welle * 0.72), vOrt), 1.0);${SCHLUSS}
      }`,
  });
}
function linien(u: Ameisenuniformen): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...u }, vertexColors: true,
    vertexShader: /* glsl */ `${LAGE_GLSL}
      attribute vec3 aEnde;
      attribute vec2 aSeite;
      varying vec3 vFarbe;
      void main() {
        mat4 l = ortslage();
        vec4 o = l * vec4(position, 1.0);
        vOrt = o.xyz; vFarbe = color;
        vec4 p = modelViewMatrix * o;
        float breite = clamp(-p.z * 0.0021, 0.004, 0.024) * aSeite.y;
        if (aSeite.x == 0.0) p.xyz += normalize(mat3(modelViewMatrix) * mat3(l) * aEnde) * breite * 0.8;
        else {
          vec4 q = modelViewMatrix * l * vec4(aEnde, 1.0);
          float nah = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
          if (p.z > -nah && q.z < -nah) p = mix(p, q, (p.z + nah) / (p.z - q.z));
          else if (q.z > -nah && p.z < -nah) q = mix(q, p, (q.z + nah) / (q.z - p.z));
          vec2 weg = q.xy / -q.z - p.xy / -p.z;
          float w = length(weg);
          vec2 r = w > 1e-6 ? weg / w : vec2(1.0, 0.0);
          p.xy += (vec2(-r.y, r.x) * aSeite.x - r * 0.5) * breite * 0.62;
          p.xyz *= 1.0 - min(0.2, 0.012 / max(0.05, length(p.xyz)) + 0.0012);
        }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `${LICHT_GLSL}
      varying vec3 vOrt, vFarbe;
      void main() {
        if (imWeg(vOrt, uAuge)) discard;
        vec4 l = raumlicht(vOrt);
        gl_FragColor = vec4(dunst(vFarbe * (0.5 + 0.6 * min(1.0, dot(l, vec4(0.4)))), vOrt), 1.0);${SCHLUSS}
      }`,
  });
}
/**
 * Weiche Flecken wie in stil-haus.ts: Schatten und Scheine. Ein Schein atmet ein wenig, jeder für sich.
 * Alles Durchscheinende der Stadt gilt für three.js als deckend (`transparent` fehlt, gemischt wird trotzdem): Nur so wird es noch vor dem Deckel gezeichnet (ameisenstadt.ts).
 */
function flecken(u: Ameisenuniformen): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...u }, vertexColors: true, depthWrite: false, side: DoubleSide,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `${LAGE_GLSL}
      attribute vec2 aLicht;
      attribute vec3 aMass;
      varying vec2 vFleck, vStaerke;
      varying vec3 vMass, vFarbe;
      void main() {
        vec4 o = ortslage() * vec4(position, 1.0);
        vOrt = o.xyz; vFleck = uv; vStaerke = aLicht; vMass = aMass; vFarbe = color;
        vec4 p = modelViewMatrix * o;
        p.xyz *= 1.0 - min(0.1, 0.006 / max(0.05, -p.z) + 0.0004);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uZeit;
      uniform vec3 uAuge;
      varying vec3 vOrt, vMass, vFarbe;
      varying vec2 vFleck, vStaerke;
      ${FREI_GLSL}
      void main() {
        if (imWeg(vOrt, uAuge)) discard;
        float form = floor(vMass.z + 0.5), r = length(vFleck), deckt = 0.0, hell = 0.0;
        if (form < 0.5) deckt = 1.0 - smoothstep(0.3, 1.0, r);
        else if (form < 1.5) { float weich = min(0.5, min(vMass.x, vMass.y)); float d = length(max(abs(vFleck) * vMass.xy - (vMass.xy - weich), 0.0)) / weich; deckt = pow(1.0 - min(1.0, d), 1.6); }
        else if (form < 3.5) hell = pow(max(0.0, 1.0 - r), 1.8) * (0.92 + 0.08 * sin(uZeit * 2.3 + vMass.x * 40.0));
        else { float h = vFleck.y * 0.5 + 0.5, x = vFleck.x + sin(h * 5.0 - uZeit * 1.3) * 0.34 * h; hell = 0.5 * (1.0 - smoothstep(0.08, 0.42, abs(x))) * smoothstep(0.0, 0.2, h) * (1.0 - smoothstep(0.35, 1.0, h)); }
        float k = vStaerke.x + vStaerke.y;
        gl_FragColor = vec4(vFarbe, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * (deckt + hell) * k, deckt * k);
      }`,
  });
}

export interface Ameisenstoffe { satz: Stoffsatz; grund: Material; /** Flächen und Linien der Statue. Sie steht in eigenen Maßen, für sie gilt `imWeg` nicht. */ statue: { flaechen: Material; linien: Material }; entsorgen(): void }
/** `satz` passt an die Stelle eines Stoffsatzes beim Bastler, `grund` ist für Erde und Boden. */
export function ameisenstoffe(guete: Guete, u: Ameisenuniformen): Ameisenstoffe {
  const muster = musterbild.hole(guete), stoffe: Material[] = [flaechen(u, muster, false), linien(u), flecken(u)], grund = flaechen(u, muster, true), statue = { flaechen: flaechen(u, muster, false), linien: linien(u) };
  for (const m of [statue.flaechen, statue.linien]) m.defines = { ...m.defines, STATUE: 1 };
  return { satz: { stoffe, uniformen: u } as unknown as Stoffsatz, grund, statue, entsorgen() { for (const s of [...stoffe, grund, statue.flaechen, statue.linien]) s.dispose(); musterbild.gibZurueck(guete); } };
}
