// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/wolken.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Volumetrische Wolken (22.12.): echte Haufenwolken aus 3D-Rauschen, Strahl für Strahl durchlaufen und von der Sonne beleuchtet – mit
// hellem Rand im Gegenlicht, grauem Bauch und Abendrot. Ein Strahlgang je Bildpunkt und Bild wäre viel zu teuer. Deshalb entsteht eine
// Himmelskarte (Halbkugel, flach ausgerollt), je Bild nur ein kleines Feld davon; fertige Karten werden weich überblendet und dabei nach
// Wind und eigener Bewegung verschoben, sodass man die Stückelung nicht sieht. Die Kosten sind damit fest, egal wohin man schaut.
// Dieselbe Wetterkarte wirft auch die ziehenden Wolkenschatten auf die Stadt (ein Baustein im Licht von three, ohne eigene Textur).
// Vergleich: ?ohnewolken (alter, flacher Himmel), ?ohnewolkenschatten.
import * as THREE from 'three';

/** Wolkenschicht in m über Null, Erdradius (verkleinert, damit die Wolken zum Horizont hin sichtbar absinken), Kantenlänge der Wetterkarte */
const UNTEN = 1050, OBEN = 2750, RADIUS = 700_000, WETTER_M = 17_000, WETTER_N = 256;
const WIND = new THREE.Vector2(9, 5.5); // m/s in three-Koordinaten (x, z)
const f = (n: number) => n.toFixed(1);

const VOLL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** 3D-Rauschen, kachelbar: r = Blumenkohl (Perlin mit Worley), g = feine Zellen für die Ränder */
const RAUSCHEN = /* glsl */ `
  precision highp float; varying vec2 vUv; uniform float uTiefe;
  uvec3 h3(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
  vec3 zufall(vec3 z, float n) { return vec3(h3(uvec3(mod(z, n)) + uvec3(uint(n) * 7u))) / 4294967295.0; }
  float worley(vec3 p, float n) { p *= n; vec3 z = floor(p), r = p - z; float d = 1.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int w = -1; w <= 1; w++) { vec3 o = vec3(x, y, w), q = o + zufall(z + o, n) - r; d = min(d, dot(q, q)); } return 1.0 - sqrt(d); }
  float perlin(vec3 p, float n) { p *= n; vec3 z = floor(p), r = p - z, u = r * r * r * (r * (r * 6.0 - 15.0) + 10.0); float e[8];
    for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1); e[i] = dot(normalize(zufall(z + o, n) * 2.0 - 1.0 + 1e-4), r - o); }
    return mix(mix(mix(e[0], e[1], u.x), mix(e[2], e[3], u.x), u.y), mix(mix(e[4], e[5], u.x), mix(e[6], e[7], u.x), u.y), u.z); }
  void main() {
    vec3 p = vec3(vUv, uTiefe);
    float pe = 0.5 + 0.62 * (perlin(p, 4.0) + 0.5 * perlin(p, 8.0) + 0.25 * perlin(p, 16.0)), wo = worley(p, 4.0) * 0.625 + worley(p, 8.0) * 0.25 + worley(p, 16.0) * 0.125;
    float form = clamp((pe - (wo - 1.0)) / (2.0 - wo), 0.0, 1.0), fein = worley(p, 9.0) * 0.55 + worley(p, 18.0) * 0.3 + worley(p, 36.0) * 0.15;
    gl_FragColor = vec4(form, fein, 0.0, 1.0);
  }`;

const KARTE = /* glsl */ `
  /** Halbkugel stereografisch: am Horizont, wo man meist hinschaut, doppelt so fein wie im Zenit */
  vec3 richtungAus(vec2 uv) { vec2 p = (uv * 2.0 - 1.0) * 1.04; float r = dot(p, p); return vec3(2.0 * p.x, 1.0 - r, 2.0 * p.y) / (1.0 + r); }
  vec2 karteAus(vec3 d) { return d.xz / (1.0 + max(d.y, -0.04)) / 1.04 * 0.5 + 0.5; }
  /** Strecke bis zur Höhe h; so gerechnet, dass 32-Bit-Zahlen reichen */
  float bis(float y, float dy, float h) { float b = (${f(RADIUS)} + y) * dy, c = (y - h) * (${f(2 * RADIUS)} + y + h); return -c / (b + sqrt(max(0.0, b * b - c))); }`;

const STRAHL = /* glsl */ `
  precision highp float; precision highp sampler3D; varying vec2 vUv;
  uniform sampler3D uForm; uniform sampler2D uWetter; uniform vec3 uOrt, uSonne; uniform float uMenge, uKeim, uTuerme;
  ${KARTE}
  float hebe(float v, float a, float b, float c, float d) { return c + (v - a) * (d - c) / (b - a); }
  /** Dichte an einer Stelle der Luft; h = Höhe in der Schicht 0–1 */
  float dichte(vec3 p, float h, bool fein) {
    if (h <= 0.0 || h >= 1.0) return 0.0;
    vec2 w = texture(uWetter, p.xz / ${f(WETTER_M)}).rg; float menge = clamp((w.r - 0.5) * 1.35 + uMenge, 0.0, 1.0); if (menge < 0.02) return 0.0;
    float dach = mix(0.26, 1.0, clamp(w.g * uTuerme * smoothstep(0.35, 0.8, menge) + 0.12, 0.0, 1.0)), hh = h / dach; if (hh >= 1.0) return 0.0;
    float huelle = smoothstep(0.0, 0.10, hh) * smoothstep(1.0, 0.35, hh); // unten flach, oben rund
    vec3 q = p + vec3(hh * 260.0, 0.0, hh * 140.0); // der Wind zieht die Köpfe voraus
    float form = texture(uForm, q.xzy / 3100.0).r * 0.74 + texture(uForm, q.xzy / 1130.0 + 0.37).r * 0.26;
    float d = clamp(hebe(form * huelle, 1.0 - menge * 0.86, 1.0, 0.0, 1.0), 0.0, 1.0); if (d <= 0.0 || !fein) return d * menge;
    float zelle = texture(uForm, q.xzy / 720.0).g * 0.68 + texture(uForm, q.xzy / 231.0 + 0.61).g * 0.32;
    float rand = mix(1.0 - zelle, zelle, clamp(hh * 5.0, 0.0, 1.0)); // unten faserig, oben Blumenkohl
    d = clamp(hebe(d, (1.0 - rand) * 0.58 * (1.0 - d * 0.5), 1.0, 0.0, 1.0), 0.0, 1.0);
    return d * menge * mix(0.75, 1.5, hh);
  }
  float hg(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
  float korn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main() {
    gl_FragColor = vec4(0.0); vec3 d = richtungAus(vUv); if (d.y < -0.05) return;
    float y = uOrt.y, a = bis(y, d.y, ${f(UNTEN)}), b = bis(y, d.y, ${f(OBEN)}); if (a > 60000.0 || a < 0.0) return; b = min(b, a + 15000.0);
    float schritt = (b - a) / float(SCHRITTE), t = a + schritt * korn(gl_FragCoord.xy + uKeim * 17.0) * 0.8, durch = 1.0, sonne = 0.0, rund = 0.0, weit = 0.0, gewicht = 0.0, c = dot(d, uSonne), krumm = (1.0 - d.y * d.y) / ${f(2 * RADIUS)};
    float ph[3]; float g = 1.0; for (int i = 0; i < 3; i++) { ph[i] = mix(hg(c, -0.22 * g), hg(c, 0.76 * g), 0.55); g *= 0.45; }
    bool drin = false;
    for (int i = 0; i < SCHRITTE * 2; i++) {
      if (t > b || durch < 0.012) break;
      float hoch = y + d.y * t + krumm * t * t, h = (hoch - ${f(UNTEN)}) / ${f(OBEN - UNTEN)}; vec3 p = vec3(uOrt.x + d.x * t, hoch, uOrt.z + d.z * t);
      if (!drin) { if (dichte(p, h, false) <= 0.0) { t += schritt * 1.6; continue; } drin = true; t -= schritt * 0.8; continue; }
      float di = dichte(p, h, true); if (di <= 0.002) { if (dichte(p, h, false) <= 0.0) drin = false; t += schritt; continue; }
      // wie viel Wolke liegt zwischen hier und der Sonne?
      float tau = 0.0, s = 34.0, l = 0.0; for (int k = 0; k < LICHT; k++) { l += s * 0.5; vec3 q = p + uSonne * l; float hq = h + uSonne.y * l / ${f(OBEN - UNTEN)}; tau += dichte(q, hq, k < 2) * s; l += s * 0.5; s *= 1.75; }
      tau *= 0.055; float hell = 0.0, kraft = 1.0, dunst = 1.0; for (int k = 0; k < 3; k++) { hell += kraft * exp(-tau * dunst) * ph[k]; kraft *= 0.52; dunst *= 0.28; }
      hell *= mix(1.0, 1.0 - exp(-di * 9.0), 0.55 * smoothstep(0.6, -0.4, c)); // Mulden zwischen den Köpfen sind dunkler
      float ext = di * 0.075, weg = exp(-ext * schritt), anteil = durch * (1.0 - weg);
      sonne += anteil * hell; rund += anteil * (0.32 + 0.68 * smoothstep(0.0, 0.62, h)) * (1.0 - 0.35 * di); weit += anteil * t; gewicht += anteil; durch *= weg; t += schritt;
    }
    if (gewicht < 0.002) return; float deck = 1.0 - durch, r = korn(gl_FragCoord.yx + 3.1) - 0.5;
    // mit der Deckung malgenommen: die Karte wird beim Lesen geglättet, und leere Nachbarn (alles 0) zögen sonst Licht und Entfernung am Rand
    // mit herunter – jede Wolke bekam eine dunkle Kante, am Horizont am stärksten, weil dort auch der Dunst fehlte
    gl_FragColor = vec4(vec3(sqrt(clamp(sonne / gewicht / 4.0, 0.0, 1.0)), rund / gewicht, 1.0) * deck, sqrt(clamp(weit / gewicht / 60000.0, 0.0, 1.0)) * deck) + r / 255.0;
  }`;

const KUPPEL_V = 'varying vec3 vR; void main() { vR = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.999999; }';
const KUPPEL_F = /* glsl */ `
  precision highp sampler3D; varying vec3 vR; uniform sampler2D uAlt, uNeu; uniform sampler3D uForm; uniform vec3 uOrt, uOrtAlt, uOrtNeu, uSonne, uSonnenfarbe, uHimmelfarbe, uDunst, uMond; uniform float uBlende, uDeckung, uNachtW;
  ${KARTE}
  vec4 lesen(sampler2D k, vec3 d, vec3 ort) {
    // Punkt in der Wolkenschicht, den ich jetzt sehe – und wo er lag, als die Karte entstand
    float t = min(bis(uOrt.y, d.y, 1500.0), 60000.0); vec3 q = d * t + (uOrt - ort); return texture2D(k, karteAus(normalize(q)));
  }
  float mal(float v, float w) { return v * w; }
  void main() {
    vec3 d = normalize(vR); if (d.y < -0.03) discard;
    vec4 a = lesen(uAlt, d, uOrtAlt), b = lesen(uNeu, d, uOrtNeu); float deck = mix(a.b, b.b, uBlende), g = max(deck, 1e-3);
    float hell = mix(a.r, b.r, uBlende) / g, rund = mix(a.g, b.g, uBlende) / g, weit = min(mix(a.a, b.a, uBlende) / g, 1.0); hell = hell * hell * 4.0; weit = weit * weit * 60.0;
    // die Karte ist gröber als der Bildschirm: feine Fasern an den Rändern kommen erst hier dazu
    float t = min(bis(uOrt.y, d.y, 1500.0), 60000.0); vec3 x = vec3(uOrt.x + d.x * t, 0.0, uOrt.z + d.z * t);
    float faser = texture(uForm, vec3(x.xz / 390.0, d.y * 2.0)).g * 0.6 + texture(uForm, vec3(x.zx / 140.0, 0.3 + d.y * 5.0)).g * 0.4 - 0.5; faser *= smoothstep(16000.0, 2500.0, t);
    deck = clamp(deck + faser * 1.5 * deck * (1.0 - deck), 0.0, 1.0); deck = smoothstep(0.02, 0.90, deck);
    vec3 f = uSonnenfarbe * hell * (1.0 + faser * 0.10) + uHimmelfarbe * rund; float nah = exp(-weit / 21.0); f = mix(uDunst, f, nah); deck *= smoothstep(-0.02, 0.045, d.y) * mix(mix(0.55, 1.0, nah), 1.0, uNachtW);
    // Federwolken: dünne Eisfäden viel weiter oben, dahinter
    float tc = min(bis(uOrt.y, d.y, 8200.0), 90000.0); vec2 c = (uOrt.xz * 1.6 + d.xz * tc) / 1000.0; c = mat2(0.82, 0.57, -0.57, 0.82) * c;
    float zug = texture(uForm, vec3(c.x / 34.0, c.y / 15.0, 0.2)).r * 0.6 + texture(uForm, vec3(c.x / 15.0, c.y / 5.2, 0.7)).g * 0.4, feld = texture(uForm, vec3(c / 70.0, 0.45)).r;
    float eis = smoothstep(0.50, 0.86, zug) * smoothstep(0.42, 0.66, feld) * mix(0.32, 0.12, uNachtW) * smoothstep(0.02, 0.22, d.y), naheSonne = pow(max(dot(d, uSonne), 0.0), 12.0); vec3 fe = uSonnenfarbe * (0.42 + 0.9 * naheSonne) + uHimmelfarbe * 0.55; fe = mix(uDunst, fe, exp(-tc / 60000.0));
    float ganz = deck + eis * (1.0 - deck); f = (f * deck + fe * eis * (1.0 - deck)) / max(ganz, 1e-3);
    if (uNachtW > 0.01) { // Mondscheibe hinter den Wolken, mit Hof
      float m = acos(clamp(dot(d, uMond), -1.0, 1.0)), scheibe = smoothstep(0.0195, 0.0183, m) * uNachtW, hof = exp(-m * 9.0) * 0.16 * uNachtW; vec3 u = normalize(cross(uMond, vec3(0.0, 1.0, 0.0))), v = cross(u, uMond);
      vec2 ma = vec2(dot(d, u), dot(d, v)) / 0.0195; float flecken = texture(uForm, vec3(ma * 0.11 + 0.4, 0.1)).r; vec3 mf = vec3(1.5, 1.5, 1.42) * mix(0.62, 1.15, smoothstep(0.35, 0.75, flecken)) * sqrt(max(0.0, 1.0 - dot(ma, ma) * 0.5));
      float mo = max(scheibe, hof), rest = mo * (1.0 - ganz * 0.93), summe = ganz + rest * (1.0 - ganz * 0.5); f = (f * ganz + (scheibe > 0.001 ? mf : vec3(0.55, 0.65, 0.9)) * rest) / max(summe, 1e-3); ganz = clamp(summe, 0.0, 1.0);
    }
    gl_FragColor = vec4(f, ganz * uDeckung);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// ---------- Wolkenschatten: 8×8 Stützstellen um die Kamera, für jedes beleuchtete Material dieselben Zahlen ----------
const SCHATTEN_N = 8, SCHATTEN_M = 95, SCHATTEN = new Float32Array(4 + SCHATTEN_N * SCHATTEN_N);
let eingebaut = false;
/** vor dem ersten Übersetzen aufrufen. Fehlt der Baustein in einer neuen three-Fassung, bleibt das Licht einfach wie es war */
function schattenEinbauen() {
  // zwei Stellen: die Schleife von three und die ausgetauschte für den Fernschatten (grafik/schatten.ts)
  if (eingebaut) return; const S = THREE.ShaderChunk, licht = /getDirectionalLightInfo\( directionalLights?(\[ 0 \])?, directLight \);/g; if (!licht.test(S.lights_fragment_begin)) return; licht.lastIndex = 0; eingebaut = true;
  S.lights_pars_begin += /* glsl */ `
#if NUM_DIR_LIGHTS > 0
uniform vec4 uWolkenS[ ${1 + (SCHATTEN_N * SCHATTEN_N) / 4} ];
float wolkenWert( int i ) { return uWolkenS[ 1 + i / 4 ][ i % 4 ]; }
float wolkenLicht( vec3 w ) {
  if ( uWolkenS[ 0 ].w <= 0.0 ) return 1.0;
  vec2 q = clamp( ( w.xz - uWolkenS[ 0 ].xy ) * uWolkenS[ 0 ].z, 0.0, ${f(SCHATTEN_N - 1.001)} + 0.0 ), g = fract( q ); int i = int( q.x ) + ${SCHATTEN_N} * int( q.y ); g = g * g * ( 3.0 - 2.0 * g );
  return 1.0 - uWolkenS[ 0 ].w * mix( mix( wolkenWert( i ), wolkenWert( i + 1 ), g.x ), mix( wolkenWert( i + ${SCHATTEN_N} ), wolkenWert( i + ${SCHATTEN_N + 1} ), g.x ), g.y );
}
#endif
`;
  S.lights_fragment_begin = S.lights_fragment_begin.replace(licht, (z) => `${z}\n\t\tdirectLight.color *= wolkenLicht( cameraPosition + geometryPosition * mat3( viewMatrix ) );`);
  for (const n of ['standard', 'physical', 'lambert', 'phong', 'toon'] as const) (THREE.ShaderLib[n].uniforms as Record<string, THREE.IUniform>).uWolkenS = { value: SCHATTEN };
}

/** Wetterkarte, kachelbar: r = wie viel Wolke, g = wie hoch sie sich türmt */
function wetterRechnen(): Uint8Array {
  const N = WETTER_N, aus = new Uint8Array(N * N * 4), h = (x: number, y: number, s: number) => { let v = Math.imul(x * 374761393 + y * 668265263 + s * 974711, 1274126177); v ^= v >>> 13; v = Math.imul(v, 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  const rausch = (u: number, v: number, n: number, s: number) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), z = (k: number, l: number) => h((i + k) % n, (j + l) % n, s); return (z(0, 0) * (1 - p) + z(1, 0) * p) * (1 - q) + (z(0, 1) * (1 - p) + z(1, 1) * p) * q; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, m = rausch(u, v, 5, 1) * 0.42 + rausch(u, v, 11, 2) * 0.32 + rausch(u, v, 23, 3) * 0.18 + rausch(u, v, 47, 4) * 0.08, t = rausch(u, v, 7, 5) * 0.65 + rausch(u, v, 15, 6) * 0.35, k = (j * N + i) * 4;
    aus[k] = Math.max(0, Math.min(255, (m - 0.5) * 520 + 128)); aus[k + 1] = Math.max(0, Math.min(255, (t - 0.38) * 640)); aus[k + 3] = 255;
  }
  return aus;
}

export interface WolkenStufe { karte: number; felder: number; schritte: number; licht: number; form: number }
const PC: WolkenStufe = { karte: 1536, felder: 10, schritte: 84, licht: 6, form: 128 }, MITTEL: WolkenStufe = { karte: 1024, felder: 10, schritte: 60, licht: 5, form: 96 }, KLEIN: WolkenStufe = { karte: 640, felder: 10, schritte: 40, licht: 4, form: 64 };

/** Wetter: wie viel Deckung bedeckt und Regen dazugeben; wohin die Farben dabei grau werden (Anteil der eigenen Helligkeit) */
const DECKE = [0.36, 0.26], GRAU = [['uSonnenfarbe', 0.45], ['uHimmelfarbe', 0.95], ['uDunst', 0.72]] as const;

export class Wolken {
  readonly kuppel: THREE.Mesh;
  private stufe: WolkenStufe; private karten: THREE.WebGLRenderTarget[]; private orte = [0, 1, 2].map(() => new THREE.Vector3());
  private feld = 0; private fertig = 0; private zeit = 0; private wetter: Uint8Array; private szene = new THREE.Scene(); private kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private flaeche: THREE.Mesh;
  private strahl: THREE.ShaderMaterial; private mat: THREE.ShaderMaterial; private gerechnet = new THREE.Vector3(0, -1, 0); private eil = 3; private form: THREE.WebGL3DRenderTarget; private schattenAn: boolean; private wind = new THREE.Vector2();
  /** wie viel Himmel bedeckt ist: 0,3 heiter bis 0,7 fast zu; schwankt von selbst */
  menge = 0.4;
  /** Wetter von außen (wetter.ts): 0 klar (Aussehen wie ohne Wetter) … 1 bedeckt … 2 Regen, fast geschlossen und grau */
  wetterstufe = 0;
  /** Dunstfarbe am Horizont, wie sie gerade gezeichnet wird */
  get dunst(): THREE.Color { return this.mat.uniforms.uDunst.value; }
  /** Farbstich von Licht und Dunst (Battle Royale: leicht lila) */
  readonly stich = new THREE.Color(1, 1, 1);

  constructor(private renderer: THREE.WebGLRenderer, szene: THREE.Scene, private sonne: THREE.Vector3, o: { handy: boolean; onboard: boolean; schatten: boolean }) {
    const s = this.stufe = o.handy ? KLEIN : o.onboard ? MITTEL : PC; this.schattenAn = o.schatten && !o.handy; if (this.schattenAn) schattenEinbauen();
    this.flaeche = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.flaeche.frustumCulled = false; this.szene.add(this.flaeche); this.szene.matrixWorldAutoUpdate = false;
    this.form = this.rauschen(s.form);
    this.wetter = wetterRechnen(); const w = new THREE.DataTexture(this.wetter, WETTER_N, WETTER_N, THREE.RGBAFormat); w.wrapS = w.wrapT = THREE.RepeatWrapping; w.minFilter = w.magFilter = THREE.LinearFilter; w.needsUpdate = true;
    this.karten = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(s.karte, s.karte, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
    this.strahl = new THREE.ShaderMaterial({ vertexShader: VOLL, fragmentShader: STRAHL, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, defines: { SCHRITTE: s.schritte, LICHT: s.licht },
      uniforms: { uForm: { value: this.form.texture }, uWetter: { value: w }, uOrt: { value: new THREE.Vector3() }, uSonne: { value: new THREE.Vector3(0, 1, 0) }, uMenge: { value: 0.5 }, uKeim: { value: 0 }, uTuerme: { value: 1 } } });
    this.mat = new THREE.ShaderMaterial({ vertexShader: KUPPEL_V, fragmentShader: KUPPEL_F, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
      uniforms: { uAlt: { value: this.karten[0].texture }, uNeu: { value: this.karten[1].texture }, uForm: { value: this.form.texture }, uOrt: { value: new THREE.Vector3() }, uOrtAlt: { value: this.orte[0] }, uOrtNeu: { value: this.orte[1] }, uSonne: { value: new THREE.Vector3(0, 1, 0) }, uMond: { value: new THREE.Vector3(0, 1, 0) },
        uSonnenfarbe: { value: new THREE.Color() }, uHimmelfarbe: { value: new THREE.Color() }, uDunst: { value: new THREE.Color() }, uBlende: { value: 1 }, uDeckung: { value: 0 }, uNachtW: { value: 0 } } });
    this.kuppel = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), this.mat); this.kuppel.name = 'wolken'; this.kuppel.frustumCulled = false; this.kuppel.renderOrder = -5; this.kuppel.matrixAutoUpdate = false; szene.add(this.kuppel); // nach den Sternen, vor Rauch und Glas
  }

  private rauschen(n: number): THREE.WebGL3DRenderTarget {
    const z = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), t = z.texture; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    const m = new THREE.ShaderMaterial({ vertexShader: VOLL, fragmentShader: RAUSCHEN, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { uTiefe: { value: 0 } } });
    this.flaeche.material = m; for (let i = 0; i < n; i++) { m.uniforms.uTiefe.value = (i + 0.5) / n; this.malen(z, i); } m.dispose(); return z;
  }
  private malen(ziel: THREE.WebGLRenderTarget, ebene = 0) {
    const r = this.renderer, alt = r.getRenderTarget(), auto = r.autoClear, sm = r.shadowMap.autoUpdate, info = r.info.autoReset; r.autoClear = false; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    try { r.setRenderTarget(ziel, ebene); r.render(this.szene, this.kam); } finally { r.setRenderTarget(alt); r.autoClear = auto; r.shadowMap.autoUpdate = sm; r.info.autoReset = info; }
  }

  /** ein paar Felder der entstehenden Karte rechnen; ist sie voll, wird sie zur neuen */
  private felder(zahl: number, ort: THREE.Vector3) {
    const s = this.stufe, u = this.strahl.uniforms, k = Math.ceil(s.karte / s.felder); this.flaeche.material = this.strahl;
    for (let n = 0; n < zahl; n++) {
      if (this.feld === 0) { this.orte[2].set(ort.x + this.wind.x, ort.y, ort.z + this.wind.y); u.uOrt.value.copy(this.orte[2]); u.uSonne.value.copy(this.sonne); this.gerechnet.copy(this.sonne); u.uMenge.value = this.menge; u.uKeim.value = this.fertig % 7; }
      const ziel = this.karten[2]; ziel.scissorTest = true; ziel.scissor.set((this.feld % s.felder) * k, Math.floor(this.feld / s.felder) * k, k, k); this.malen(ziel);
      if (++this.feld >= s.felder * s.felder) { this.feld = 0; this.fertig++; this.karten.push(this.karten.shift()!); this.orte.push(this.orte.shift()!); if (this.eil > 0) this.eil--; const m = this.mat.uniforms; m.uAlt.value = this.karten[0].texture; m.uNeu.value = this.karten[1].texture; m.uOrtAlt.value = this.orte[0]; m.uOrtNeu.value = this.orte[1]; }
    }
  }

  /** je Bild vor dem Zeichnen. nacht 0–1, sonnenhoehe = Sinus der echten Sonne (nachts unter null) */
  schritt(dt: number, kamera: THREE.Vector3, nacht: number, sonnenhoehe: number) {
    this.zeit += dt; this.wind.set(WIND.x * this.zeit + 5200, WIND.y * this.zeit + 1700); this.menge = 0.40 + 0.06 * Math.sin(this.zeit / 97) + 0.05 * Math.sin(this.zeit / 41 + 2) + DECKE[0] * Math.min(1, this.wetterstufe) + DECKE[1] * Math.max(0, this.wetterstufe - 1);
    // Sprung (Laden, Wechsel von Sonne zu Mond, Absprung): die nächsten beiden Karten zügig rechnen
    const winkel = this.gerechnet.angleTo(this.sonne), weit = Math.hypot(kamera.x + this.wind.x - this.orte[1].x, kamera.z + this.wind.y - this.orte[1].z); if ((winkel > 0.2 || weit > 900) && this.eil < 2) this.eil = 2;
    this.felder(this.eil > 0 ? (this.fertig === 0 ? 34 : 12) : 1, kamera);
    // die Sonne bleibt nachts knapp unter dem Horizont stehen (rundebild.ts: höchstens 2,2 Grad) – ohne den Blick auf die Uhr behielten die Wolken ein Drittel des Abendrots
    const m = this.mat.uniforms, h = sonnenhoehe, tag = THREE.MathUtils.smoothstep(h, -0.10, 0.06) * (1 - THREE.MathUtils.smoothstep(nacht, 0.5, 0.85)), tief = 1 - THREE.MathUtils.smoothstep(h, 0.04, 0.62), n = 1 - tag; m.uOrt.value.set(kamera.x + this.wind.x, kamera.y, kamera.z + this.wind.y); m.uSonne.value.copy(this.sonne); m.uMond.value.copy(this.sonne);
    m.uBlende.value = this.fertig < 2 ? 1 : (this.feld + 1) / (this.stufe.felder * this.stufe.felder); m.uDeckung.value = this.fertig ? 1 : 0; m.uNachtW.value = THREE.MathUtils.smoothstep(nacht, 0.72, 0.95);
    const mix = (c: THREE.Color, r: number, g: number, b: number, R: number, G: number, B: number) => c.setRGB((r + (R - r) * tief) * tag, (g + (G - g) * tief) * tag, (b + (B - b) * tief) * tag);
    mix(m.uSonnenfarbe.value, 1.75, 1.68, 1.56, 1.95, 0.86, 0.40); mix(m.uHimmelfarbe.value, 0.46, 0.54, 0.68, 0.38, 0.36, 0.48); mix(m.uDunst.value, 0.80, 0.88, 0.98, 1.10, 0.70, 0.50);
    for (const c of ['uSonnenfarbe', 'uHimmelfarbe', 'uDunst']) (m[c].value as THREE.Color).multiply(this.stich);
    if (this.wetterstufe > 0) for (const [c, k] of GRAU) { const f = m[c].value as THREE.Color, l = (f.r * 0.3 + f.g * 0.59 + f.b * 0.11) * k, g = 0.3 * Math.min(1, this.wetterstufe) + 0.5 * Math.max(0, this.wetterstufe - 1); f.setRGB(f.r + (l - f.r) * g, f.g + (l - f.g) * g, f.b + (l - f.b) * g); }
    m.uSonnenfarbe.value.r += 0.060 * n; m.uSonnenfarbe.value.g += 0.078 * n; m.uSonnenfarbe.value.b += 0.115 * n; m.uHimmelfarbe.value.r += 0.010 * n; m.uHimmelfarbe.value.g += 0.013 * n; m.uHimmelfarbe.value.b += 0.021 * n; m.uDunst.value.r += 0.012 * n; m.uDunst.value.g += 0.015 * n; m.uDunst.value.b += 0.023 * n;
    if (this.schattenAn) this.schatten(kamera, nacht);
  }

  /** Bedeckung über einer Stelle, dieselbe Karte wie im Strahlgang */
  private bedeckt(x: number, z: number): number {
    const N = WETTER_N, u = (x / WETTER_M) * N - 0.5, v = (z / WETTER_M) * N - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = (k: number, l: number) => this.wetter[((((j + l) % N) + N) % N * N + (((i + k) % N) + N) % N) * 4] / 255;
    return THREE.MathUtils.smoothstep(((w(0, 0) * (1 - a) + w(1, 0) * a) * (1 - b) + (w(0, 1) * (1 - a) + w(1, 1) * a) * b - 0.5) * 1.35 + this.menge, 0.46, 0.72);
  }
  private schatten(k: THREE.Vector3, nacht: number) {
    // Raster rastet an festen Weltpunkten ein, sonst wabern die Ränder beim Gehen
    const x0 = (Math.floor(k.x / SCHATTEN_M) - SCHATTEN_N / 2 + 1) * SCHATTEN_M, z0 = (Math.floor(k.z / SCHATTEN_M) - SCHATTEN_N / 2 + 1) * SCHATTEN_M, s = this.sonne, t = 900 / Math.max(0.25, s.y);
    for (let j = 0; j < SCHATTEN_N; j++) for (let i = 0; i < SCHATTEN_N; i++) SCHATTEN[4 + j * SCHATTEN_N + i] = this.bedeckt(x0 + i * SCHATTEN_M + s.x * t + this.wind.x, z0 + j * SCHATTEN_M + s.z * t + this.wind.y);
    SCHATTEN[0] = x0; SCHATTEN[1] = z0; SCHATTEN[2] = 1 / SCHATTEN_M; this.kraft = 0.62 * (1 - 0.5 * nacht) * (1 - 0.8 * Math.min(1, this.wetterstufe)); // geschlossene Decke: überall ein wenig statt fleckig, sonst verschwinden Gegner im Schatten
  }
  private kraft = 0;
  /** nur das Spielbild bekommt Wolkenschatten, nicht die Vorschaubilder von Gegenständen */
  zeichnen(bild: () => void) { SCHATTEN[3] = this.kraft; try { bild(); } finally { SCHATTEN[3] = 0; } }
}
