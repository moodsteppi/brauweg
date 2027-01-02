/**
 * Die Schatter für den Film durch das Wurmloch (wurm.ts): der Strudel, der Tunnel aus Licht, der Himmel um die Kapsel herum und die Glut am Hitzeschild.
 *
 * Der Planet, auf den die Kapsel zuschießt, ist derselbe wie im Glaskasten: Himmel und Erde rechnen mit den Funktionen aus planet/shader.ts und mit denselben Bildern, also erkennt man die Kontinente wieder.
 * Was davon abhängt, prüft wurm.test.ts.
 */
import { BackSide, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ShaderMaterial, TextureLoader, Vector3, type Texture } from 'three';

import { BILDER } from '../planet/fenster';
import { PUNKTE } from '../planet/shader';

const ECKEN = /* glsl */ `
  varying vec2 vUv; varying vec3 vWelt; varying vec3 vMitte; varying vec3 vNormale;
  void main() {
    vUv = uv; vWelt = (modelMatrix * vec4(position, 1.0)).xyz; vMitte = vec3(0.0); vNormale = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWelt, 1.0);
  }`;
const RAUSCH = /* glsl */ `
  float korn(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  /** In x schließt es sich nach \`rund\` Feldern wieder: Um den Tunnel herum gibt es keine Naht. */
  float wolkig(vec2 p, float rund) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, rund), b = mod(i.x + 1.0, rund);
    return mix(mix(korn(vec2(a, i.y)), korn(vec2(b, i.y)), f.x), mix(korn(vec2(a, i.y + 1.0)), korn(vec2(b, i.y + 1.0)), f.x), f.y); }`;

/** Der Strudel auf dem Glas: eine Scheibe, die zum Rand hin verschwindet. `uAuf`: wie weit er offen ist, `uBlitz`: Gerade ist jemand hindurch. */
export const strudelstoff = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uZeit: { value: 0 }, uAuf: { value: 1 }, uBlitz: { value: 0 } }, vertexShader: ECKEN,
  fragmentShader: /* glsl */ `
    uniform float uZeit; uniform float uAuf; uniform float uBlitz; varying vec2 vUv;
    ${RAUSCH}
    void main() {
      vec2 p = (vUv - 0.5) * 2.0; float r = length(p) / max(uAuf, 0.001), w = atan(p.y, p.x) / 6.2831853 + 0.5;
      if (r > 1.0) discard;
      float dreh = w + 0.55 / (r + 0.22) + uZeit * 0.5, arm = wolkig(vec2(fract(dreh) * 6.0, r * 4.0 - uZeit * 2.2), 6.0), fein = wolkig(vec2(fract(dreh) * 18.0, r * 9.0 - uZeit * 4.0), 18.0);
      vec3 farbe = mix(vec3(0.16, 0.05, 0.42), vec3(0.52, 0.22, 0.95), smoothstep(0.2, 0.55, fein)); farbe = mix(farbe, vec3(0.2, 0.86, 0.98), smoothstep(0.42, 0.72, arm));
      farbe = mix(farbe, vec3(1.0, 0.96, 1.0), smoothstep(0.72, 0.9, arm * 0.6 + fein * 0.5));
      // In der Mitte ist es schwarz, mit einem hellen Saum.
      farbe = mix(vec3(0.02, 0.01, 0.07), farbe, smoothstep(0.16, 0.3, r)); farbe += vec3(0.75, 0.9, 1.0) * exp(-pow((r - 0.27) / 0.06, 2.0)) * 0.9;
      farbe = mix(farbe, vec3(1.0), uBlitz);
      gl_FragColor = vec4(farbe, smoothstep(1.0, 0.72, r + 0.16 * (arm - 0.5)));
    }`,
});

/**
 * Der Tunnel von innen: Sternenlicht, zu langen Fäden gezogen. An der Wand ziehen, verzerrt wie in einem Löffel, Bilder aus dem Haus vorbei: ein Terrarium, die Tischkante und ein Auge, größer als man selbst.
 * `uv.x` läuft den Tunnel entlang, `uv.y` um ihn herum.
 */
export const tunnelstoff = (lang: number): ShaderMaterial => new ShaderMaterial({
  side: BackSide, uniforms: { uZeit: { value: 0 }, uHell: { value: 0 } }, vertexShader: ECKEN,
  fragmentShader: /* glsl */ `
    uniform float uZeit; uniform float uHell; varying vec2 vUv;
    ${RAUSCH}
    /** Wo man in einem Bild ist, das bei \`wo\` (Meter, Anteil rundherum) an der Wand hängt und mitzieht. Es biegt sich um seine Mitte. */
    vec2 imBild(vec2 p, vec2 wo, vec2 halb) { vec2 d = vec2(p.x - wo.x, fract(p.y - wo.y + 0.5) - 0.5) / halb; d.y += 0.16 * d.x * d.x - 0.08; d.x += 0.16 * sin(d.y * 2.6); return d; }
    float kasten(vec2 d, vec2 h) { vec2 q = abs(d) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
    void main() {
      float zieht = (uZeit - 1.25) * 24.0, m = vUv.x * ${lang.toFixed(1)}, rum = vUv.y + 0.05 * sin(m * 0.3 + uZeit * 2.0) + m * 0.008; vec2 p = vec2(m + zieht, rum);
      float faden = wolkig(vec2(fract(rum) * 46.0, p.x * 0.13), 46.0), duenn = wolkig(vec2(fract(rum) * 130.0, p.x * 0.07 + 9.0), 130.0), schleier = wolkig(vec2(fract(rum) * 5.0, p.x * 0.05), 5.0);
      vec3 farbe = mix(vec3(0.1, 0.03, 0.27), vec3(0.06, 0.2, 0.44), schleier);
      farbe += vec3(0.6, 0.24, 0.98) * smoothstep(0.62, 0.9, faden) + vec3(0.2, 0.86, 1.0) * smoothstep(0.72, 0.95, duenn) * 0.95 + vec3(1.0) * smoothstep(0.9, 0.98, duenn) * 0.8;
      // Das Auge: weiß, mit gelber Iris und einer Pupille, die einen ansieht.
      vec2 a = imBild(p, vec2(28.0, 0.9), vec2(5.4, 0.15)); float e = length(a * vec2(1.0, 1.12)), da = 1.0 - smoothstep(0.96, 1.0, e);
      vec3 auge = mix(vec3(0.98, 0.96, 0.9), vec3(0.16, 0.13, 0.18), smoothstep(0.9, 0.93, e)); float i = length(a - vec2(-0.12, 0.05)); auge = mix(auge, vec3(0.9, 0.62, 0.2), 1.0 - smoothstep(0.5, 0.53, i)); auge = mix(auge, vec3(0.07, 0.05, 0.1), 1.0 - smoothstep(0.31, 0.34, i)); auge = mix(auge, vec3(1.0), 1.0 - smoothstep(0.1, 0.13, length(a - vec2(-0.27, 0.22))));
      farbe = mix(farbe, auge, da * 0.94);
      // Zwei Terrarien: Glas im Holzrahmen, unten Sand oder Erde, darin etwas Grünes.
      for (int n = 0; n < 2; n++) {
        vec2 t = imBild(p, n == 0 ? vec2(13.5, 0.38) : vec2(37.0, 0.45), vec2(4.6, 0.13)); float k = kasten(t, vec2(0.86, 0.8)); if (k > 0.06) continue;
        vec3 drin = mix(vec3(0.62, 0.85, 0.84), n == 0 ? vec3(0.87, 0.72, 0.43) : vec3(0.5, 0.36, 0.24), 1.0 - smoothstep(-0.4, -0.36, t.y + 0.07 * sin(t.x * 7.0)));
        float busch = length((t - vec2(0.3, -0.16)) * vec2(1.3, 1.0)) - 0.36 - 0.07 * sin(atan(t.y + 0.16, t.x - 0.3) * 8.0); drin = mix(drin, vec3(0.34, 0.6, 0.32), 1.0 - smoothstep(-0.01, 0.01, busch));
        drin = mix(drin, vec3(1.0), 0.6 * step(abs(t.x + t.y * 0.5 + 0.35), 0.06)); farbe = mix(farbe, mix(drin, vec3(0.46, 0.27, 0.16), smoothstep(-0.07, -0.05, k)), (1.0 - smoothstep(0.03, 0.06, k)) * 0.9);
      }
      // Die Tischkante: eine Bohle mit Maserung, die sich einmal halb um den Tunnel legt.
      vec2 b = imBild(p, vec2(21.0, 0.62), vec2(1.5, 0.27)); float kante = kasten(b, vec2(0.8, 0.92));
      farbe = mix(farbe, vec3(0.66, 0.43, 0.27) * (0.82 + 0.25 * step(0.5, fract(b.x * 3.0 + 0.3 * sin(b.y * 6.0)))), (1.0 - smoothstep(0.0, 0.05, kante)) * 0.9);
      // Dahinten ist es hell, und dorthin geht es.
      farbe = mix(farbe, vec3(0.86, 0.94, 1.0), smoothstep(0.45, 1.0, vUv.x)); farbe = mix(farbe, vec3(1.0), uHell);
      gl_FragColor = vec4(farbe, 1.0);
    }`,
});

/** Alles, was im Rücken der Kulisse ist. `uAuge`: von wo man den Planeten sieht, im Maß von planet/shader.ts. `uWolken`: So dicht fliegen sie vorbei; sie strömen aus der Richtung `uVoran`. `uTag` 1: der Himmel über der Wiese. */
export const himmelstoff = (): ShaderMaterial => new ShaderMaterial({
  // So fein rechnet der Planet seine Lufthülle (fenster.ts); hier füllt er das halbe Bild, also reicht wenig.
  side: BackSide, defines: { LUFTSCHRITTE: 4 }, vertexShader: ECKEN,
  uniforms: {
    uMitte: { value: new Vector3() }, uSonne: { value: new Vector3(-0.42, 0.62, 0.66).normalize() }, uZeit: { value: 0 }, uDa: { value: 0 }, uHalb: { value: new Vector3(1, 1, 0) }, uSchiffe: { value: Array.from({ length: 5 }, () => new Vector3(0, 1, 0)) },
    tFarbe: { value: null }, tHoehe: { value: null }, tWolken: { value: null }, tLichter: { value: null }, uAuge: { value: new Vector3(0, 0, 12) }, uWolken: { value: 0 }, uVoran: { value: new Vector3(0, 0, -1) }, uTag: { value: 0 }, uDreht: { value: 0 },
  },
  fragmentShader: /* glsl */ `
    // Das Hauptprogramm der Scheiben heißt hier anders und wird nicht gerufen. Abschneiden ginge nicht: Davor steht dort eine Bedingung, die dann offen bliebe.
    #define main scheibe
    ${PUNKTE}
    #undef main
    uniform vec3 uAuge; uniform float uWolken; uniform vec3 uVoran; uniform float uTag; uniform float uDreht;
    void main() {
      vec3 d = normalize(vWelt - cameraPosition), c; float pixel = length(fwidth(d));
      if (uTag > 0.5) {
        // Dicht über der Wiese ist Luft, darüber gleich das Weltall; links wird es Nacht.
        float hoch = d.y + 0.25, nacht = smoothstep(0.1, -0.75, d.x);
        vec3 luft = mix(mix(vec3(0.99, 0.9, 0.74), vec3(0.42, 0.72, 0.93), smoothstep(-0.25, 0.28, hoch)), vec3(0.15, 0.2, 0.44), nacht * 0.85);
        c = mix(luft, weltall(d, pixel) * 1.5 + vec3(0.05, 0.06, 0.17), smoothstep(0.2, 0.72, hoch));
      } else {
        vec3 o = uAuge; float b = dot(o, d), tp = kugel(o, d, vec3(0.0), R); c = weltall(d, pixel) * 1.3;
        if (b < 0.0) {
          vec3 naechst = o - d * b; float hoch = max(length(naechst) - R, 0.0), s = dot(normalize(naechst), uSonne);
          c += mix(vec3(1.0, 0.4, 0.15), vec3(0.28, 0.56, 1.0), smoothstep(-0.05, 0.38, s)) * smoothstep(-0.28, 0.12, s) * (exp(-hoch / 0.13) * 0.85 + exp(-hoch / 0.55) * 0.22);
        }
        if (tp > 0.0) {
          float a = uDreht, ca = cos(a), sa = sin(a); mat3 m = mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca) * mat3(1.0, 0.0, 0.0, 0.0, 0.64, 0.77, 0.0, -0.77, 0.64);
          vec3 n = (o + d * tp) / R; float flach = max(dot(n, -d), 0.12);
          c = mix(c, uDa > 0.5 ? erde(m * n, m * -d, m * uSonne, pixel * tp / (R * flach)) * 1.25 : vec3(0.08, 0.26, 0.5), smoothstep(0.0, pixel * tp * 1.5, R - length(o - d * b)));
        }
      }
      if (uWolken > 0.0) {
        // Fetzen, die von vorn auf einen zu und an einem vorbei fliegen.
        vec3 quer = normalize(cross(uVoran, vec3(1.0, 0.0, 0.0))), seit = cross(quer, uVoran); float vorn = dot(d, uVoran); vec2 q = vec2(dot(d, seit), dot(d, quer)) / max(vorn + 1.05, 0.05);
        float weg = length(q), w = atan(q.y, q.x), f = rausch(vec3(cos(w) * 2.6, sin(w) * 2.6, 1.6 / (weg + 0.12) + uZeit * 9.0)) * 0.65 + rausch(vec3(cos(w) * 7.0, sin(w) * 7.0, 2.6 / (weg + 0.12) + uZeit * 16.0)) * 0.35;
        c = mix(c, vec3(0.98, 0.97, 0.95), smoothstep(1.02 - uWolken, 1.28 - uWolken, f + 0.28 * uWolken));
      }
      gl_FragColor = vec4(c, 1.0);
    }`,
});
/** Dieselben vier Bilder wie im Glaskasten; der Browser hat sie dann schon. Bis sie da sind, ist die Kugel einfarbig blau. */
export function ladePlaneten(stoff: ShaderMaterial): Texture[] {
  let fehlt = BILDER.length;
  return BILDER.map((name) => {
    const t = new TextureLoader().load(`${import.meta.env.BASE_URL}spiele/schuhkarton/planet/${name}.webp`, () => { if (--fehlt === 0) stoff.uniforms.uDa!.value = 1; });
    t.wrapS = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
    stoff.uniforms[`t${name[0]!.toUpperCase()}${name.slice(1)}`]!.value = t;
    return t;
  });
}
/** Die Glut um den Hitzeschild: ein Mantel, der nach hinten ausfranst. Etwas anderes Durchsichtiges ist dann nicht im Bild. Addiert verschwände sie vor den weißen Wolken. `uv.y` 0 ist vorn am Schild. */
export const glutstoff = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uZeit: { value: 0 }, uGlut: { value: 0 } }, vertexShader: ECKEN,
  fragmentShader: /* glsl */ `
    uniform float uZeit; uniform float uGlut; varying vec2 vUv;
    ${RAUSCH}
    void main() {
      float l = vUv.y, zunge = wolkig(vec2(vUv.x * 14.0, l * 3.2 - uZeit * 7.0), 14.0), fein = wolkig(vec2(vUv.x * 40.0, l * 7.0 - uZeit * 15.0), 40.0), k = (1.0 - l) * 1.25 + (zunge - 0.5) * 0.9 + (fein - 0.5) * 0.35;
      vec3 farbe = mix(vec3(0.75, 0.13, 0.04), vec3(1.0, 0.55, 0.12), smoothstep(0.2, 0.6, k)); farbe = mix(farbe, vec3(1.0, 0.95, 0.78), smoothstep(0.75, 1.15, k));
      gl_FragColor = vec4(farbe, smoothstep(0.16, 0.85, k) * uGlut * 0.8);
    }`,
});
