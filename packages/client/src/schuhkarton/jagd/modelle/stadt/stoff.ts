/**
 * Die Werkstoffe von Tropfstadt. Sie malen wie die vom Haus (stil-haus.ts), dieselben Muster, dieselben Tuschelinien, aber statt Sonne und Himmel gilt das gebackene Licht
 * (licht.ts): warme Laternen, der leuchtende Stein und das Tageslicht, das durch das Loch und unter dem Wannenrand hereinfällt. Dazu ein Hauch von Dunst.
 *
 * `uHell` ist die Kraft aus dem Wasserrad: Mit ihr werden alle Lichter heller, die am Kabel hängen (die zweite Zahl von `aLicht`). Und was zwischen Kamera und Figur steht,
 * löst sich in Punkte auf: Kleines in einem Schlauch um den Blick, ein Haus im Ganzen (`uWeg`).
 */
import { AddEquation, Color, CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4, type IUniform, type Material, type Texture } from 'three';

import { BAUCH, STADTRAND } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { musterbild, type Guete, type Stoffsatz, type Uniformen } from '../../../modelle/stil-haus';
import { LICHTAB, LICHTMASS, LICHTSPITZE } from './licht';

/** So viele Häuser können zugleich im Weg stehen. Die Stelle danach gehört der Wannenfront, die sich mit der vom Haus auflöst (freiblick.ts). */
export const HAEUSER_WEG = 5, FRONT_WEG = HAEUSER_WEG;
const KAESTEN = HAEUSER_WEG + 1;
export const NEBEL = new Color('#2a2a4a');

export interface Stadtuniformen extends Uniformen, Record<string, IUniform> {
  uHell: { value: number }; /** Wie weit das Wasser in der Leitung geflossen ist und wie stark es strömt. */ uFluss: { value: number }; uStrom: { value: number }; uAuge: { value: Vector3 }; uFigur: { value: Vector3 }; uFrei: { value: number };
  uWeg: { value: Vector4[] }; uWegHoch: { value: Vector3[] }; uLicht: { value: Texture | null };
}
export const stadtuniformen = (): Stadtuniformen => ({
  uTag: { value: 1 }, uZeit: { value: 0 }, uHell: { value: 1 }, uFluss: { value: 0 }, uStrom: { value: 0.4 }, uAuge: { value: new Vector3() }, uFigur: { value: new Vector3() }, uFrei: { value: 0 },
  uWeg: { value: Array.from({ length: KAESTEN }, () => new Vector4()) }, uWegHoch: { value: Array.from({ length: KAESTEN }, () => new Vector3()) }, uLicht: { value: null },
  uAb: { value: new Vector3(...LICHTAB) }, uMass: { value: new Vector3(...LICHTMASS) }, uNebel: { value: NEBEL },
});

export const ECKE_GLSL = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vOrt;
  #ifdef KAEFER
    // Je Käfer eine Zeile, je Teil drei Texel: die Lage, die kaefer.ts ausgerechnet hat. Die Farben 1 bis 4 sucht sich jeder selbst aus.
    uniform highp sampler2D uTeile;
    attribute float aTeil, aPlatz, iReihe;
    vec3 farbton(vec3 c) { return aPlatz < 0.5 ? c : c * texelFetch(uTeile, ivec2(FARBE_AB + int(aPlatz + 0.5) - 1, int(iReihe + 0.5)), 0).rgb; }
  #else
    vec3 farbton(vec3 c) { return c; }
  #endif
  mat4 stadtlage() {
    #ifdef KAEFER
      ivec2 o = ivec2(int(aTeil + 0.5) * 3, int(iReihe + 0.5));
      return transpose(mat4(texelFetch(uTeile, o, 0), texelFetch(uTeile, o + ivec2(1, 0), 0), texelFetch(uTeile, o + ivec2(2, 0), 0), vec4(0.0, 0.0, 0.0, 1.0)));
    #elif defined(USE_SKINNING)
      return bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix;
    #else
      return mat4(1.0);
    #endif
  }`;
/** So viel leuchtet das Email vom Becken von selbst. Nichts anderes hat genau diesen Wert, daran erkennt es der Stoff. */
export const EMAILLICHT = [0.06, 0.04] as const;
/** `sieb(zaeh)`: Was wegsoll, fällt hier weg; `zaeh` bleibt so viel davon stehen, damit man von einem Haus noch die Striche ahnt. `lichtet`: Farbe im Licht. */
export const PUNKT_GLSL = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uLicht;
  uniform vec3 uAb, uMass, uNebel, uAuge, uFigur;
  uniform float uHell, uZeit, uFrei;
  uniform vec4 uWeg[${KAESTEN}];
  uniform vec3 uWegHoch[${KAESTEN}];
  varying vec3 vOrt;
  /** Wanne, Bauch und Decke: Die Kamera ist immer darin, also stehen sie nie im Weg. Löste sich hier etwas auf, sähe man ins Leere. */
  bool huelle(vec3 p) {
    return p.y > ${(STADTRAND.decke - 0.2).toFixed(2)} || p.x < ${(STADTRAND.x0 + 0.05).toFixed(2)} || p.x > ${(STADTRAND.x1 - 0.05).toFixed(2)} || p.z > ${(STADTRAND.z1 - 0.05).toFixed(2)}
      || (p.y > ${(BAUCH.y - 0.02).toFixed(2)} && p.x > ${(BAUCH.x0 - 0.1).toFixed(2)} && p.x < ${(BAUCH.x1 + 0.1).toFixed(2)} && p.z > ${(BAUCH.z0 - 0.1).toFixed(2)} && p.z < ${(BAUCH.z1 + 0.1).toFixed(2)});
  }
  float korn() { return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); }
  void sieb(float zaeh) {
    float da = 1.0;
    for (int i = 0; i < ${KAESTEN}; i++) {
      vec4 k = uWeg[i];
      vec3 h = uWegHoch[i];
      if (h.z > 0.0 && vOrt.x > k.x && vOrt.x < k.y && vOrt.z > k.z && vOrt.z < k.w && vOrt.y > h.x && vOrt.y < h.y) da = min(da, h.z > 1.0 ? 0.0 : max(zaeh, 1.0 - h.z));
    }
    if (uFrei > 0.0 && vOrt.y > uFigur.y + 0.12 && !huelle(vOrt)) {
      vec3 hin = uFigur + vec3(0.0, 0.7, 0.0) - uAuge;
      float l = length(hin);
      hin /= l;
      float t = dot(vOrt - uAuge, hin), r = length(vOrt - uAuge - hin * t);
      if (t < l - 0.35) da = min(da, max(zaeh, mix(1.0, smoothstep(0.24, 0.52, r), uFrei)));
    }
    if (da < 0.999 && korn() >= da) discard;
  }
  vec4 raumlicht(vec3 p) { vec4 l = texture(uLicht, (p - uAb) / uMass); return l * l * ${LICHTSPITZE.toFixed(1)}; }
  /** Drei weiche Stufen wie auf Papier. So eng, wie es ist, hängt überall eine Laterne dicht an der Wand; mehr als hell wird es dort nicht. */
  float gestuft(float h) { return mix(h / (1.0 + 0.7 * h), 0.14 * smoothstep(0.02, 0.12, h) + 0.24 * smoothstep(0.24, 0.4, h) + 0.28 * smoothstep(0.62, 0.86, h) + 0.16 * smoothstep(1.2, 1.7, h), 0.55); }
  vec3 dunst(vec3 farbe) {
    // Draußen im Bad ist keiner: Von dort zählt nur das Stück hinter der Front.
    float d = length(vOrt - uAuge) * (uAuge.z < 0.0 ? clamp(vOrt.z / (vOrt.z - uAuge.z), 0.0, 1.0) : 1.0), f = 1.0 - exp(-d * 0.024 - d * d * 0.0011);
    vec3 n = mix(uNebel, uNebel * 2.0 + vec3(0.03, 0.06, 0.07), smoothstep(0.0, 4.5, vOrt.y));
    return mix(farbe, n, min(0.6, f));
  }
  vec3 lichtet(vec3 farbe, vec3 n, vec2 eigen) {
    vec4 l = raumlicht(vOrt + n * 0.2);
    vec3 lampen = l.rgb * uHell;
    float h = max(1e-3, dot(lampen, vec3(0.32, 0.5, 0.18)));
    lampen *= gestuft(h) / h;
    vec3 himmel = vec3(0.86, 0.95, 1.0) * l.a * (0.55 + 0.45 * abs(n.y));
    vec3 grund = mix(vec3(0.15, 0.125, 0.19), vec3(0.17, 0.18, 0.27), 0.5 + 0.5 * n.y);
    return farbe * (grund + lampen + himmel) + farbe * (eigen.x + eigen.y * uHell);
  }`;
const SCHLUSS = /* glsl */ `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>`;

function flaechen(u: Stadtuniformen, muster: Texture): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...u, uMuster: { value: muster } }, vertexColors: true, side: DoubleSide,
    vertexShader: /* glsl */ `${ECKE_GLSL}
      attribute float aMuster;
      attribute vec2 aLicht;
      varying vec3 vMuster, vFarbe, vNorm;
      varying vec2 vEigen;
      void main() {
        mat4 l = stadtlage();
        vec4 p = l * vec4(position, 1.0);
        vOrt = p.xyz; vNorm = mat3(l) * normal; vFarbe = farbton(color); vMuster = vec3(uv, aMuster); vEigen = aLicht;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `precision highp sampler2DArray;
      ${PUNKT_GLSL}
      uniform sampler2DArray uMuster;
      varying vec3 vMuster, vFarbe, vNorm;
      varying vec2 vEigen;
      void main() {
        // Email löst sich nie auf, auch nicht, wo der Umriss eines Hauses in den Bauch oder den Rand ragt: Dahinter ist nichts mehr.
        if (distance(vEigen, vec2(${EMAILLICHT.map((w) => w.toFixed(3)).join(', ')})) > 0.004) sieb(0.0);
        vec3 n = normalize(vNorm);
        if (dot(n, uAuge - vOrt) < 0.0) n = -n;
        vec3 farbe = vFarbe * texture(uMuster, vec3(vMuster.xy, floor(vMuster.z + 0.5))).rgb;
        gl_FragColor = vec4(dunst(lichtet(farbe, n, vEigen)), 1.0);${SCHLUSS}
      }`,
  });
}

function linien(u: Stadtuniformen): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...u }, vertexColors: true,
    vertexShader: /* glsl */ `${ECKE_GLSL}
      attribute vec3 aEnde;
      attribute vec2 aSeite;
      varying vec3 vFarbe;
      varying float vStrich;
      void main() {
        mat4 l = stadtlage();
        vec4 o = l * vec4(position, 1.0);
        vOrt = o.xyz; vFarbe = farbton(color); vStrich = abs(aSeite.x);
        vec4 p = modelViewMatrix * o;
        float breite = clamp(-p.z * 0.002, 0.0045, 0.03) * aSeite.y;
        if (aSeite.x == 0.0) p.xyz += normalize(mat3(modelViewMatrix) * mat3(l) * aEnde) * breite;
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
    fragmentShader: /* glsl */ `${PUNKT_GLSL}
      varying vec3 vFarbe;
      varying float vStrich;
      void main() {
        // Der Umriss runder Körper ist ihre Rückseite, etwas aufgeblasen: Bliebe davon etwas stehen, läge ein Punktraster über dem ganzen Haus.
        sieb(0.16 * vStrich);
        vec4 l = raumlicht(vOrt);
        gl_FragColor = vec4(dunst(vFarbe * (0.3 + 0.75 * min(1.0, dot(l, vec4(0.4))))), 1.0);${SCHLUSS}
      }`,
  });
}

/** Weiche Flecken: Schatten unter etwas, der Schein um eine Lampe. Formen wie FLECK in stil-haus.ts. */
function flecken(u: Stadtuniformen): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...u }, vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `${ECKE_GLSL}
      attribute vec2 aLicht;
      attribute vec3 aMass;
      varying vec2 vFleck, vStaerke;
      varying vec3 vMass, vFarbe;
      void main() {
        vec4 o = stadtlage() * vec4(position, 1.0);
        vOrt = o.xyz; vFleck = uv; vStaerke = aLicht; vMass = aMass; vFarbe = color;
        vec4 p = modelViewMatrix * o;
        p.xyz *= 1.0 - min(0.1, 0.006 / max(0.05, -p.z) + 0.0004);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `${PUNKT_GLSL}
      varying vec2 vFleck, vStaerke;
      varying vec3 vMass, vFarbe;
      void main() {
        sieb(0.0);
        float form = floor(vMass.z + 0.5), r = length(vFleck), deckt = 0.0, hell = 0.0;
        if (form < 0.5) deckt = 1.0 - smoothstep(0.3, 1.0, r);
        else if (form < 1.5) {
          float weich = min(1.1, min(vMass.x, vMass.y));
          float d = length(max(abs(vFleck) * vMass.xy - (vMass.xy - weich), 0.0)) / weich;
          deckt = pow(1.0 - min(1.0, d), 1.6);
        } else if (form < 3.5) hell = pow(max(0.0, 1.0 - r), 1.8);
        else if (form < 4.5) deckt = pow(0.5 - 0.5 * vFleck.y, 2.2);
        else { float h = vFleck.y * 0.5 + 0.5, x = vFleck.x + sin(h * 5.0 - uZeit * 1.3) * 0.34 * h; hell = 0.5 * (1.0 - smoothstep(0.08, 0.42, abs(x))) * smoothstep(0.0, 0.2, h) * (1.0 - smoothstep(0.35, 1.0, h)); }
        float k = vStaerke.x + vStaerke.y * uHell;
        gl_FragColor = vec4(vFarbe, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * (deckt + hell) * k, deckt * k);
      }`,
  });
}

/** Passt an die Stelle eines Stoffsatzes: Der Bastler braucht davon nur Stoffe und Uniformen. */
export function stadtstoffe(guete: Guete, u: Stadtuniformen): { satz: Stoffsatz; entsorgen(): void } {
  const stoffe: Material[] = [flaechen(u, musterbild.hole(guete)), linien(u), flecken(u)];
  return { satz: { stoffe, uniformen: u } as unknown as Stoffsatz, entsorgen() { for (const s of stoffe) s.dispose(); musterbild.gibZurueck(guete); } };
}

/** Dieselben Stoffe für eine Rasse: Statt an Gelenken hängen die Teile an einer Tafel mit Lagen, und jeder Käfer bringt seine Farben mit. */
export function kaeferstoffe(guete: Guete, u: Stadtuniformen, teile: Texture, farbeAb: number): { stoffe: [Material, Material]; entsorgen(): void } {
  const mehr = { ...u, uTeile: { value: teile } }, stoffe: [ShaderMaterial, ShaderMaterial] = [flaechen(mehr, musterbild.hole(guete)), linien(mehr)];
  for (const s of stoffe) s.defines = { KAEFER: 1, FARBE_AB: farbeAb };
  return { stoffe, entsorgen() { for (const s of stoffe) s.dispose(); musterbild.gibZurueck(guete); } };
}

/** Schatten unter Käfern und Menschen und der Schein um das, was sie tragen: je Fleck eine Zeile mit Ort, Halbmesser, Farbe und Art (0 liegt am Boden, 1 schaut zur Kamera). */
export function hauchstoff(u: Stadtuniformen): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...u }, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `varying vec3 vOrt;
      attribute vec4 iOrt, iTon;
      varying vec2 vFleck;
      varying vec4 vTon;
      void main() {
        vFleck = position.xy; vTon = iTon;
        vec4 p;
        if (iTon.a < 0.0) { vOrt = iOrt.xyz + vec3(position.x, 0.0, position.y) * iOrt.w; p = modelViewMatrix * vec4(vOrt, 1.0); }
        else { vOrt = iOrt.xyz; p = modelViewMatrix * vec4(vOrt, 1.0); p.xy += position.xy * iOrt.w; }
        p.xyz *= 1.0 - min(0.1, 0.012 / max(0.05, -p.z) + 0.0008);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `${PUNKT_GLSL}
      varying vec2 vFleck;
      varying vec4 vTon;
      void main() {
        sieb(0.0);
        float r = length(vFleck), k = abs(vTon.a);
        if (vTon.a < 0.0) { gl_FragColor = vec4(vTon.rgb, (1.0 - smoothstep(0.25, 1.0, r)) * k); gl_FragColor.rgb *= gl_FragColor.a; }
        else gl_FragColor = vec4(vTon.rgb * pow(max(0.0, 1.0 - r), 1.8) * k * uHell, 0.0);
      }`,
  });
}
