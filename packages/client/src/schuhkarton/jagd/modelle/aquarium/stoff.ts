/**
 * Wie Dinge unter Wasser aussehen: Je weiter der Blick durchs Wasser geht, desto mehr wird alles zu Wasser, unten dunkler als oben, und auf allem, was nach oben schaut, tanzt ein Netz aus Licht.
 *
 * Gerechnet wird der Weg vom Auge bis zum Bildpunkt, aber nur das Stück davon im Becken. So gilt dieselbe Rechnung für den, der darin schwimmt, für den vor der Scheibe und für das Alien über
 * dem Haus, und niemand muss wissen, wo die Kamera gerade ist.
 */
import { Vector4, type IUniform, type Material } from 'three';

import { Stoffsatz, type Guete } from '../../../modelle/stil-haus';
import { WASSER } from './mass';

export interface Wasseruniformen extends Record<string, IUniform> {
  uUhr: { value: number };
  /** Wie weit die Wände für das Alien unten sind: Von oben ist das Wasser fast klar, sonst sähe es niemanden darin. */
  uTief: { value: number };
  /** Wo der Fisch ist, auf dem man selbst reitet, und wohin er schaut (w, Bogenmaß). Er bleibt ganz, auch wo er einen selbst verdeckt. */
  uRitt: { value: Vector4 };
  uRittAn: { value: number };
}
export const wasseruniformen = (): Wasseruniformen => ({ uUhr: { value: 0 }, uTief: { value: 0 }, uRitt: { value: new Vector4() }, uRittAn: { value: 0 } });

const zahl = (v: number): string => v.toFixed(3), W = WASSER;
/** `wasserweg(p)`: So viele Meter Wasser liegen zwischen Auge und `p`. `wasserton(p)`: die Farbe, in die dort alles übergeht. */
export const WASSER_GLSL = /* glsl */ `
uniform float uUhr, uTief;
const vec3 WVON = vec3(${zahl(W.x0)}, ${zahl(W.y0 - 0.5)}, ${zahl(W.z0)}), WBIS = vec3(${zahl(W.x1)}, ${zahl(W.y1)}, ${zahl(W.z1)});
float wasserweg(vec3 p) {
  vec3 d = p - cameraPosition, e = mix(vec3(1e-4), d, step(vec3(1e-4), abs(d))), a = (WVON - cameraPosition) / e, b = (WBIS - cameraPosition) / e, lo = min(a, b), hi = max(a, b);
  return max(0.0, min(1.0, min(hi.x, min(hi.y, hi.z))) - max(0.0, max(lo.x, max(lo.y, lo.z)))) * length(d);
}
float wassertrueb(vec3 p) { float w = wasserweg(p); return (1.0 - exp(-w * 0.04 - w * w * 0.0026)) * mix(1.0, 0.3, uTief); }
vec3 wasserton(vec3 p) { float h = clamp(p.y / ${zahl(W.y1)}, 0.0, 1.0); return mix(mix(vec3(0.012, 0.105, 0.21), vec3(0.03, 0.27, 0.39), smoothstep(0.0, 0.5, h)), vec3(0.16, 0.6, 0.64), smoothstep(0.45, 1.0, h)); }
float w2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float wrausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(w2(i), w2(i + vec2(1.0, 0.0)), f.x), mix(w2(i + vec2(0.0, 1.0)), w2(i + vec2(1.0, 1.0)), f.x), f.y); }
// Das Lichtnetz: dort hell, wo zwei wandernde Hügel gleich hoch sind.
float lichtnetz(vec2 p, float breit) { float a = wrausch(p + vec2(uUhr * 0.21, uUhr * 0.13)), b = wrausch(p * 1.07 + vec2(7.3 - uUhr * 0.17, 3.1 + uUhr * 0.19)); return smoothstep(breit, breit * 0.25, abs(a - b)); }
// Der Kasten um den eigenen Reitfisch: lang, schmal und so gedreht wie er (jagd/freiblick.ts fragt danach).
uniform vec4 uRitt; uniform float uRittAn;
bool amReitfisch(vec3 p) { vec3 d = p - uRitt.xyz; float c = cos(uRitt.w), s = sin(uRitt.w); return uRittAn > 0.5 && abs(d.x * s + d.z * c) < 2.3 && abs(d.x * c - d.z * s) < 0.85 && abs(d.y) < 1.5; }
bool nass(vec3 p) { return p.x > WVON.x - 0.02 && p.x < WBIS.x + 0.02 && p.z > WVON.z - 0.02 && p.z < WBIS.z + 0.02 && p.y < WBIS.y; }`;
/** Aus der Lage im Blick zurück in die Welt: Das geht für jeden Stoff gleich, auch für die mit Gelenken. */
const ORT = (p: string): string => `vWasser = cameraPosition + (vec4(${p}.xyz, 0.0) * viewMatrix).xyz;`;

function unterWasser(m: Material, u: Wasseruniformen, art: 'flaeche' | 'linie' | 'fleck'): void {
  const vorher = m.onBeforeCompile, schluessel = `${m.customProgramCacheKey.call(m)}|wasser-${art}`;
  m.onBeforeCompile = (s, r) => {
    vorher.call(m, s, r);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWasser;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${ORT('mvPosition')}`).replace('gl_Position = projectionMatrix * p;', `gl_Position = projectionMatrix * p;\n${ORT('p')}`);
    const kopf = `varying vec3 vWasser;\n${WASSER_GLSL}\n`, misch = 'gl_FragColor.rgb = mix(gl_FragColor.rgb, wasserton(vWasser), wassertrueb(vWasser));';
    if (art === 'flaeche') s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${kopf}`).replace('#include <tonemapping_fragment>', `
      if (nass(vWasser)) {
        vec3 wn = normalize(cross(dFdx(vWasser), dFdy(vWasser))); wn *= sign(dot(wn, cameraPosition - vWasser)); float oben = smoothstep(0.25, 0.8, wn.y), tief = vWasser.y / ${zahl(W.y1)};
        gl_FragColor.rgb *= mix(vec3(0.82, 0.96, 1.0), vec3(1.0, 1.08, 1.04), smoothstep(0.0, 0.9, tief));
        gl_FragColor.rgb += gl_FragColor.rgb * vec3(1.0, 1.15, 1.0) * (lichtnetz(vWasser.xz * 1.5 + vWasser.y * 0.35, 0.062) * 0.8 + 0.12) * oben * (0.55 + 0.45 * tief);
      }
      ${misch}\n#include <tonemapping_fragment>`);
    else if (art === 'linie') s.fragmentShader = `${kopf}${s.fragmentShader.replace('#include <tonemapping_fragment>', `${misch}\n#include <tonemapping_fragment>`)}`;
    else s.fragmentShader = `${kopf}${s.fragmentShader.replace(/\}\s*$/, '  gl_FragColor *= 1.0 - wassertrueb(vWasser);\n}')}`;
  };
  m.customProgramCacheKey = () => schluessel;
  m.userData.reitfisch = true;
}
/** Dieselben drei Werkstoffe wie im Haus, unter Wasser. */
export function wassersatz(guete: Guete, u: Wasseruniformen): Stoffsatz {
  const s = new Stoffsatz(guete);
  s.stoffe.forEach((m, i) => unterWasser(m, u, (['flaeche', 'linie', 'fleck'] as const)[i]!));
  return s;
}
