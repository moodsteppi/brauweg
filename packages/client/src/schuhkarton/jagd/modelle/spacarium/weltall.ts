/**
 * Das Dunkel im Becken. Gezeichnet werden nur seine Rückseiten, und jeder Bildpunkt fragt, wohin der Blick dort hinausginge: Die Sterne liegen auf gedachten Kugeln, die viel größer sind als das
 * Becken. Deshalb verschieben sie sich beim Vorbeigehen gegeneinander, und weil nirgends etwas auf einer Wand klebt, erkennt man von keiner Seite eine, auch nicht von oben.
 * Der Planet schwebt dagegen wirklich darin. Auch ihn rechnet der Bildpunkt aus; er braucht kein Dreieck.
 */
import { BackSide, BoxGeometry, CubeTexture, DataTexture, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, SRGBColorSpace, UnsignedByteType, Vector3, type Texture } from 'three';

import { HALB, MITTE, PLANET } from './mass';

type Drei = readonly [number, number, number];
/** In diese Richtung liegt eine ferne Spirale; auf der anderen Seite steht eine Mondsichel (im Programm). */
const SPIRALE: Drei = [0.2, -0.86, 0.47], SEITE = 96;

/** Nebel, in Farben weit unter dem, was sonst im Zimmer vorkommt. Einmal ausgerechnet und für jede Himmelsrichtung ein Bildpunkt: Rauschen im Programm wäre auf einem alten Handy zu teuer. */
export function nebelbild(seite = SEITE): Uint8Array[] {
  const wuerfel = (x: number, y: number, z: number): number => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }, weich = (t: number): number => t * t * (3 - 2 * t), misch = (a: number, b: number, t: number): number => a + (b - a) * t;
  const rausch = (x: number, y: number, z: number): number => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = weich(x - i), v = weich(y - j), w = weich(z - k), e = (a: number, b: number, c: number): number => wuerfel(i + a, j + b, k + c);
    return misch(misch(misch(e(0, 0, 0), e(1, 0, 0), u), misch(e(0, 1, 0), e(1, 1, 0), u), v), misch(misch(e(0, 0, 1), e(1, 0, 1), u), misch(e(0, 1, 1), e(1, 1, 1), u), v), w);
  };
  const wolke = (x: number, y: number, z: number): number => 0.5 * rausch(x, y, z) + 0.27 * rausch(x * 2.1, y * 2.1, z * 2.1) + 0.15 * rausch(x * 4.3, y * 4.3, z * 4.3) + 0.08 * rausch(x * 8.7, y * 8.7, z * 8.7);
  const stufe = (a: number, b: number, w: number): number => weich(Math.max(0, Math.min(1, (w - a) / (b - a))));
  const l = Math.hypot(...SPIRALE), s = SPIRALE.map((v) => v / l) as unknown as Drei, r = Math.hypot(s[0], s[2]), quer: Drei = [s[2] / r, 0, -s[0] / r], hoch: Drei = [s[1] * quer[2] - s[2] * quer[1], s[2] * quer[0] - s[0] * quer[2], s[0] * quer[1] - s[1] * quer[0]];
  const RICHTUNG: readonly ((a: number, b: number) => Drei)[] = [(a, b) => [1, -b, -a], (a, b) => [-1, -b, a], (a, b) => [a, 1, b], (a, b) => [a, -1, -b], (a, b) => [a, -b, 1], (a, b) => [-a, -b, -1]];
  return RICHTUNG.map((richtung) => {
    const bild = new Uint8Array(seite * seite * 4);
    for (let j = 0; j < seite; j++) for (let i = 0; i < seite; i++) {
      const d = richtung(((i + 0.5) / seite) * 2 - 1, ((j + 0.5) / seite) * 2 - 1), n = Math.hypot(...d), x = d[0] / n, y = d[1] / n, z = d[2] / n;
      // Ein schräges Band über den ganzen Himmel, darin zwei Farben, die sich selten decken.
      const krumm = 0.55 * (wolke(x * 1.6 + 5, y * 1.6, z * 1.6) - 0.5), band = Math.exp(-(((x * 0.34 + y * 0.86 - z * 0.38 + krumm) / 0.42) ** 2)), a = wolke(x * 2.3 + 9, y * 2.3 + 3, z * 2.3), b = wolke(x * 2.7 + 31, y * 2.7, z * 2.7 + 7), dunkel = wolke(x * 4 + 2, y * 4 + 17, z * 4);
      const lila = band * stufe(0.38, 0.72, a) * (0.45 + 0.55 * stufe(0.35, 0.6, dunkel)), blau = (0.35 + 0.65 * band) * stufe(0.5, 0.8, b), glut = band * stufe(0.6, 0.8, a) * stufe(0.45, 0.6, dunkel);
      let f: [number, number, number] = [9 + 74 * lila + 10 * blau + 92 * glut, 6 + 26 * lila + 46 * blau + 40 * glut, 24 + 96 * lila + 74 * blau + 84 * glut];
      const hin = x * s[0] + y * s[1] + z * s[2];
      if (hin > 0.5) { const u = (x * quer[0] + y * quer[1] + z * quer[2]) / hin, v = ((x * hoch[0] + y * hoch[1] + z * hoch[2]) / hin) * 1.7, q = Math.hypot(u, v), arm = 0.5 + 0.5 * Math.cos(2 * Math.atan2(v, u) + 9 * Math.log(q + 0.02)), g = Math.exp(-q * 9) * (0.35 + 0.65 * arm), k = Math.exp(-q * 30); f = [f[0] + 150 * g + 130 * k, f[1] + 105 * g + 110 * k, f[2] + 170 * g + 70 * k]; }
      const o = (j * seite + i) * 4; for (let e = 0; e < 3; e++) bild[o + e] = Math.min(255, Math.round(f[e]!)); bild[o + 3] = 255;
    }
    return bild;
  });
}
function himmel(): Texture {
  const seiten = nebelbild().map((b) => { const t = new DataTexture(b, SEITE, SEITE, RGBAFormat, UnsignedByteType); t.needsUpdate = true; return t; }), t = new CubeTexture(seiten as unknown as HTMLImageElement[]);
  t.format = RGBAFormat; t.type = UnsignedByteType; t.colorSpace = SRGBColorSpace; t.magFilter = t.minFilter = LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
const v3 = (p: { x: number; y: number; z: number }): Vector3 => new Vector3(p.x, p.y, p.z);

export interface Weltall { netz: Mesh; stelle(zeit: number): void; entsorgen(): void }
export function baueWeltall(fein: boolean): Weltall {
  const bild = himmel(), uhr = { value: 0 }, g = new BoxGeometry(HALB.x * 2, HALB.y * 2, HALB.z * 2), stoff = new ShaderMaterial({
    side: BackSide, defines: fein ? { FEIN: 1 } : {},
    uniforms: { uZeit: uhr, uHimmel: { value: bild }, uMitte: { value: v3(MITTE) }, uPlanet: { value: v3(PLANET) } },
    vertexShader: /* glsl */ `varying vec3 vOrt; void main() { vOrt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uZeit; uniform samplerCube uHimmel; uniform vec3 uMitte, uPlanet; varying vec3 vOrt;
      const float R = ${PLANET.r.toFixed(3)}, RING = ${PLANET.ring.toFixed(3)};
      vec4 los(vec2 p) { vec4 q = fract(p.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
      /** Je Feld höchstens ein Stern. n: so viele Felder je Würfelseite, fein: so groß ist ein Bildpunkt (Bogenmaß). */
      vec3 sterne(vec3 q, float n, float dicht, float gross, float punkt) {
        vec3 a = abs(q); float seite; vec2 f;
        if (a.x > a.y && a.x > a.z) { f = q.yz / a.x; seite = q.x > 0.0 ? 1.0 : 2.0; } else if (a.y > a.z) { f = q.xz / a.y; seite = q.y > 0.0 ? 3.0 : 4.0; } else { f = q.xy / a.z; seite = q.z > 0.0 ? 5.0 : 6.0; }
        vec2 g = (f * 0.5 + 0.5) * n, feld = floor(g); vec4 w = los(feld + seite * 61.7 + n);
        if (w.x > dicht) return vec3(0.0);
        vec2 d = g - feld - 0.3 - 0.4 * w.yz; float r = length(d), pix = max(1e-4, punkt * n * 0.6), s = gross * (0.45 + w.w * w.w), kern = 1.0 - smoothstep(max(s - pix * 0.5, 0.0), s + pix, r), fern = min(1.0, (s * s) / (pix * pix) * 2.0 + 0.25);
        // Die größten haben vier Zacken, wie gemalt.
        float zacke = w.w > 0.86 ? max(0.0, 1.0 - max(abs(d.x), abs(d.y)) / (s * 5.0)) * (1.0 - smoothstep(0.0, s * 0.35 + pix, min(abs(d.x), abs(d.y)))) : 0.0;
        float blinkt = 0.8 + 0.2 * sin(uZeit * (0.8 + w.y * 2.2) + w.z * 40.0);
        vec3 ton = w.y < 0.3 ? vec3(0.72, 0.82, 1.0) : w.y > 0.82 ? vec3(1.0, 0.82, 0.62) : vec3(1.0, 0.97, 1.0);
        return ton * max(kern * fern, zacke * 0.9) * blinkt;
      }
      vec3 auf(vec3 o, vec3 d, float r, out float t) { float b = dot(o, d); t = -b + sqrt(max(0.0, b * b - dot(o, o) + r * r)); return (o + d * t) / r; }
      void main() {
        vec3 o = cameraPosition - uMitte, d = normalize(vOrt - o); float t, pix = length(fwidth(d));
        vec3 q = auf(o, d, 26.0, t), c = textureCube(uHimmel, q * vec3(-1.0, 1.0, 1.0)).rgb;
        // Drei Tiefen: fern und fein, dazwischen, und einige, die schon fast im Becken liegen und beim Gehen davonwandern.
        c += sterne(q, 34.0, 0.5, 0.045, pix * t / 26.0) * 0.6;
        q = auf(o, d, 9.5, t); c += sterne(q, 13.0, 0.42, 0.038, pix * t / 9.5) * 0.85;
        #ifdef FEIN
          q = auf(o, d, 5.4, t); c += sterne(q, 6.0, 0.3, 0.027, pix * t / 5.4);
        #endif
        // Eine Mondsichel, weit weg.
        q = auf(o, d, 14.0, t);
        vec3 m = normalize(vec3(-0.34, 0.2, 0.92)); float vorn = dot(q, m);
        if (vorn > 0.9) { vec3 a = normalize(cross(vec3(0.0, 1.0, 0.0), m)); vec2 e = vec2(dot(q, a), dot(q, cross(m, a))) / 0.1; float w = pix * 9.0, voll = 1.0 - smoothstep(1.0 - w, 1.0, length(e)), dunkel = 1.0 - smoothstep(0.96 - w, 0.96, length(e - vec2(0.42, 0.16))); c = mix(c, vec3(0.05, 0.035, 0.11), voll); c += vec3(0.95, 0.87, 0.72) * voll * (1.0 - dunkel) * (0.86 + 0.14 * step(0.2, sin(e.x * 9.0 + e.y * 13.0))); }
        // Alle paar Sekunden eine Sternschnuppe.
        float nr = floor(uZeit / 7.0), f = fract(uZeit / 7.0) * 9.0; if (f < 1.0) { vec4 w = los(vec2(nr, 3.7)); vec3 von = normalize(w.xyz * 2.0 - 1.0), quer = normalize(cross(von, vec3(0.3, 0.8, w.w))); q = auf(o, d, 18.0, t); float laengs = dot(q, quer) - f * 0.7 + 0.35, ab = abs(dot(q, cross(von, quer))); if (dot(q, von) > 0.0) c += vec3(0.9, 0.92, 1.0) * smoothstep(-0.3, 0.0, laengs) * step(laengs, 0.0) * (1.0 - smoothstep(0.0, 0.004 + pix, ab)) * sin(f * 3.14159); }
        // Der Planet und sein Ring.
        vec3 p = o - uPlanet, achse = normalize(vec3(0.34, 0.9, -0.28)), sonne = normalize(vec3(-0.72, 0.42, -0.55));
        float b = dot(p, d), h = b * b - dot(p, p) + R * R, tp = h > 0.0 ? -b - sqrt(h) : 1e5, tr = -dot(p, achse) / dot(d, achse), rr = length(p + d * tr), wr = pix * tr * 1.5;
        float ring = tr > 0.0 ? smoothstep(R * 1.28, R * 1.28 + wr, rr) * (1.0 - smoothstep(RING - wr, RING, rr)) : 0.0; vec3 hier = p + d * tr;
        float rille = smoothstep(0.0, 0.01 + wr, abs(rr - RING * 0.84) - 0.008), schattig = smoothstep(R * 0.96, R * 1.04, length(hier - sonne * dot(hier, sonne)) + step(0.0, dot(hier, sonne)) * 9.0);
        vec3 rington = mix(vec3(0.85, 0.5, 0.62), vec3(0.98, 0.8, 0.6), step(RING * 0.84, rr)) * (0.72 + 0.28 * sin(rr * 90.0) * 0.5) * mix(0.16, 0.8, schattig);
        if (ring > 0.0 && tr > tp) c = mix(c, rington, ring * mix(0.35, 0.95, rille));
        float saum = sqrt(max(0.0, dot(p, p) - b * b)), wp = pix * length(p); c += vec3(0.28, 0.16, 0.55) * exp(-max(0.0, saum - R) * 11.0) * 0.55 * step(b, 0.0);
        if (b < 0.0 && saum < R + wp) {
          vec3 n = (p + d * (h > 0.0 ? tp : -b)) / R; float breit = dot(n, achse), dreh = uZeit * 0.05 + atan(dot(n, normalize(cross(achse, vec3(1.0, 0.0, 0.0)))), dot(n, normalize(cross(achse, cross(achse, vec3(1.0, 0.0, 0.0))))));
          float band = breit * 6.5 + 0.35 * sin(dreh * 3.0 + breit * 4.0) + 0.15 * sin(dreh * 7.0); vec3 ton = mix(vec3(0.20, 0.50, 0.62), vec3(0.42, 0.78, 0.74), step(0.0, sin(band))); ton = mix(ton, vec3(0.86, 0.92, 0.80), step(0.82, sin(band * 1.7 + 1.0)));
          vec2 sturm = vec2(sin(dreh * 0.5 + 0.6) * 1.6, (breit + 0.22) * 3.4); ton = mix(ton, vec3(0.95, 0.56, 0.48), 1.0 - smoothstep(0.34, 0.37, length(sturm)));
          // Licht in drei Stufen wie überall im Haus, die Nacht violett statt schwarz, und ringsum ein Strich.
          float l = dot(n, sonne), hell = 0.16 + 0.42 * smoothstep(-0.06, 0.02, l) + 0.3 * smoothstep(0.4, 0.48, l); ton = mix(vec3(0.16, 0.09, 0.32), ton, hell); ton = mix(ton, vec3(0.05, 0.03, 0.1), smoothstep(R * 0.955 - wp, R * 0.965, saum));
          c = mix(c, ton, 1.0 - smoothstep(R - wp * 0.3, R + wp, saum));
        }
        if (ring > 0.0 && tr <= tp) c = mix(c, rington, ring * mix(0.35, 0.95, rille));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }), netz = new Mesh(g, stoff);
  netz.name = 'spacarium-weltall'; netz.renderOrder = 1.1; netz.position.set(MITTE.x, MITTE.y, MITTE.z); netz.raycast = () => {};
  return { netz, stelle(t) { uhr.value = t; }, entsorgen() { g.dispose(); stoff.dispose(); bild.dispose(); } };
}
