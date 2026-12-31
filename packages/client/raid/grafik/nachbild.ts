// Nachbearbeitung am PC in einem Zug: Umgebungsverdeckung, Lichtschein (Bloom), Tonabbildung, Farbkorrektur (22.12.2026).
// Löst client/verdeckung.ts (GTAOPass + EffectComposer) ab; nach außen dieselben Griffe: `ziel`, `ao.enabled`, `groesse`, `zeichnen`.
// Eigener Ordner, damit der Abgleich aus der Werkstatt (nach_broweg.py) die Datei nicht überschreibt – Einhängestellen: README.md.
//
// Der GTAOPass zeichnete die ganze Stadt ein zweites Mal, nur um Normalen zu bekommen, und rechnete in voller Auflösung. Hier kommt
// alles aus der Tiefe, die beim ersten Durchlauf ohnehin entsteht; die Verdeckung läuft in halber Auflösung und wird kantentreu vergrößert.
// Laub mit Ausschnitten (alphaTest) steht dabei richtig in der Tiefe, Rauch und Glas (ohne Tiefe) gar nicht – die Sonderliste entfällt.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const STUFEN = 5; // Lichtschein: 1/2, 1/4 … 1/32 der Bildbreite

const ECKEN = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

/** R = Verdeckung (1 = frei), G = Abstand in Metern */
const VERDECKUNG = /* glsl */ `
uniform sampler2D tTiefe; uniform vec2 uNahFern, uStrahl; uniform float uMassstab;
varying vec2 vUv;
const float RADIUS = 1.4, WEIT = 90.0; // Maßstab Stadt: Mauerfuß und Hausecke, ohne ganze Gassen zu verdunkeln
float abstand(ivec2 p) { float t = texelFetch(tTiefe, p, 0).r; return uNahFern.x * uNahFern.y / (uNahFern.y - (uNahFern.y - uNahFern.x) * t); }
vec3 ort(ivec2 p, vec2 g) { float z = abstand(p); return vec3(((vec2(p) + 0.5) / g * 2.0 - 1.0) * uStrahl * z, -z); }
void main() {
  ivec2 gi = textureSize(tTiefe, 0), p = min(ivec2(gl_FragCoord.xy) * 2, gi - 1); vec2 g = vec2(gi);
  vec3 c = ort(p, g);
  float z = -c.z, frei = 1.0;
  if (z < WEIT) {
    // Normale aus der Tiefe: je Achse der kürzere Schritt, sonst kippt sie an jeder Kante zum Hintergrund hin
    ivec2 r = ivec2(min(p.x + 1, gi.x - 1), p.y), l = ivec2(max(p.x - 1, 0), p.y), o = ivec2(p.x, min(p.y + 1, gi.y - 1)), u = ivec2(p.x, max(p.y - 1, 0));
    vec3 a = ort(r, g) - c, b = c - ort(l, g), d = ort(o, g) - c, e = c - ort(u, g);
    vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(d.z) < abs(e.z) ? d : e));
    float weite = min(RADIUS * uMassstab / z, 0.12 * g.y);
    if (weite > 2.0) {
      float dreh = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), summe = 0.0;
      for (int i = 0; i < 12; i++) {
        float s = (float(i) + 0.5 + dreh * 0.5) / 12.5, w = (float(i) * 0.4375 + dreh) * 6.2831853; // 7 Umläufe auf 16 = keine Strahlen
        ivec2 q = clamp(p + ivec2(vec2(cos(w), sin(w)) * s * weite), ivec2(0), gi - 1);
        vec3 v = ort(q, g) - c; float vv = dot(v, v), nah = max(1.0 - vv / (RADIUS * RADIUS), 0.0);
        summe += nah * nah * max(dot(v, n) - 0.015 - z * 0.0015, 0.0) / (sqrt(vv) + 0.02);
      }
      frei = 1.0 - clamp(summe / 12.0 * 2.6, 0.0, 1.0) * (1.0 - smoothstep(WEIT * 0.55, WEIT, z));
    }
  }
  gl_FragColor = vec4(frei, z, 0.0, 1.0);
}`;

const GLAETTEN = /* glsl */ `
uniform sampler2D tVerdeckung; uniform ivec2 uAchse;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), g = textureSize(tVerdeckung, 0) - 1;
  vec2 m = texelFetch(tVerdeckung, p, 0).rg; float summe = m.r, gew = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 q = texelFetch(tVerdeckung, clamp(p + uAchse * i, ivec2(0), g), 0).rg;
    float w = exp(-float(i * i) * 0.12) * max(0.0, 1.0 - abs(q.g - m.g) / (0.04 * m.g + 0.05));
    summe += q.r * w; gew += w;
  }
  gl_FragColor = vec4(summe / gew, m.g, 0.0, 1.0);
}`;

/** Erste Stufe: nur was nach der Belichtung heller als uSchwelle ist (tags Weiß, nachts Laternengläser und helle Fenster); jede Probe nach Helligkeit gewichtet, sonst funkeln einzelne Glanzpunkte */
const HELLES = /* glsl */ `
uniform sampler2D tBild; uniform vec2 uTexel; uniform float uBelichtung, uSchwelle;
varying vec2 vUv;
vec4 probe(vec2 o) {
  vec3 c = min(texture2D(tBild, vUv + o * uTexel).rgb * uBelichtung, vec3(24.0));
  if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.0); // eine einzige kaputte Zahl (NaN) liefe sonst über die Stufen ins ganze Bild
  float h = max(c.r, max(c.g, c.b)), k = clamp(h - uSchwelle * 0.64, 0.0, uSchwelle * 0.72);
  c *= max(k * k / (1.44 * uSchwelle), h - uSchwelle) / max(h, 1e-3);
  return vec4(c, 1.0) / (1.0 + max(c.r, max(c.g, c.b)));
}
void main() { vec4 s = probe(vec2(-1.0)) + probe(vec2(1.0, -1.0)) + probe(vec2(-1.0, 1.0)) + probe(vec2(1.0)); gl_FragColor = vec4(s.rgb / s.a, 1.0); }`;

const KLEINER = /* glsl */ `
uniform sampler2D tBild; uniform vec2 uTexel; varying vec2 vUv;
vec3 h(float x, float y) { return texture2D(tBild, vUv + vec2(x, y) * uTexel).rgb; }
void main() { gl_FragColor = vec4(h(0.0, 0.0) * 0.5 + (h(-1.0, -1.0) + h(1.0, -1.0) + h(-1.0, 1.0) + h(1.0, 1.0)) * 0.125, 1.0); }`;

const GROESSER = /* glsl */ `
uniform sampler2D tBild; uniform vec2 uTexel; varying vec2 vUv;
vec3 h(float x, float y) { return texture2D(tBild, vUv + vec2(x, y) * uTexel).rgb; }
void main() {
  gl_FragColor = vec4((h(0.0, 0.0) * 4.0 + (h(-1.0, 0.0) + h(1.0, 0.0) + h(0.0, -1.0) + h(0.0, 1.0)) * 2.0
    + h(-1.0, -1.0) + h(1.0, -1.0) + h(-1.0, 1.0) + h(1.0, 1.0)) / 16.0, 1.0);
}`;

const ABSCHLUSS = /* glsl */ `
uniform sampler2D tBild, tTiefe, tVerdeckung, tSchein; uniform vec2 uNahFern; uniform float uAo, uSchein, uBelichtung, uDunkel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tBild, vUv).rgb;
  if (uAo > 0.0) {
    // kantentreu vergrößern: von den vier Nachbarn der halben Auflösung zählt, wer gleich weit weg ist
    float t = texture2D(tTiefe, vUv).r, z = uNahFern.x * uNahFern.y / (uNahFern.y - (uNahFern.y - uNahFern.x) * t);
    ivec2 g = textureSize(tVerdeckung, 0); vec2 q = vUv * vec2(g) - 0.5, f = fract(q); ivec2 b = ivec2(floor(q)); float summe = 0.0, gew = 1e-4;
    for (int i = 0; i < 4; i++) {
      ivec2 o = ivec2(i & 1, i >> 1); vec2 v = texelFetch(tVerdeckung, clamp(b + o, ivec2(0), g - 1), 0).rg;
      float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) + 0.01; w /= 0.02 + abs(v.g - z) / z;
      summe += v.r * w; gew += w;
    }
    c *= mix(1.0, summe / gew, uAo);
  }
  c += texture2D(tSchein, vUv).rgb * uSchein / uBelichtung;
  // brauweg: c *= 1.0 + 0.55 * uDunkel (nachts heller, sonst lägen die Gassen im Mondschatten fast schwarz). Rückweg 23.12.: in der Werkstatt
  // leuchten die Laternen (laternen.ts) die Gassen aus – mit dem Zuschlag wurde die Nacht doppelt so hell wie vorher (Markt Mittel 94 statt 42)
  c *= 1.0 + 0.0 * uDunkel;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  // Farbkorrektur, bewusst zurückhaltend: etwas Zeichnung, warme Lichter, kühle Schatten. Tiefen werden nicht schwärzer (Zombies im Dunkeln!)
  vec3 e = gl_FragColor.rgb; float h = dot(e, vec3(0.2126, 0.7152, 0.0722));
  e = mix(vec3(h), e, 1.1);
  e *= mix(vec3(0.97, 0.995, 1.04), vec3(1.025, 1.0, 0.965), smoothstep(0.02, 0.6, h));
  e = max(mix(e, e * e * (3.0 - 2.0 * e), 0.16 * smoothstep(0.03, 0.25, h)), 0.0);
  vec2 r = vUv - 0.5; e *= 1.0 - 0.2 * (1.0 - uDunkel) * smoothstep(0.18, 0.62, dot(r, r));
  gl_FragColor.rgb = e;
  #include <colorspace_fragment>
  // halbe Farbstufe Rauschen: ohne das hat der Himmel nach dem Lichtschein sichtbare Streifen
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}`;

const bild = (name: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, dazu: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ name, vertexShader: ECKEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...dazu });

export class Nachbild {
  /** Zwischenbild der Szene (linear) – Vorab-Übersetzen muss hierhin zielen, sonst andere Programme */
  readonly ziel: THREE.WebGLRenderTarget;
  /** Schalter wie beim alten GTAOPass (Menü, dynamische Auflösung). Aus = Durchläufe entfallen, kein Programm ändert sich. */
  readonly ao = { enabled: true };
  /** Stärke des Lichtscheins am Tag, nachts das Doppelte; 0 schaltet ihn ab */
  schein = 0.16;
  private himmelslicht: THREE.HemisphereLight | undefined;
  private halb: THREE.WebGLRenderTarget[];
  private stufen: THREE.WebGLRenderTarget[] = [];
  private flaeche = new FullScreenQuad();
  private mVerdeckung; private mGlaetten; private mHelles; private mKleiner; private mGroesser; private mAbschluss;
  private g = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer, private szene: THREE.Scene, private kamera: THREE.PerspectiveCamera) {
    const g = renderer.getDrawingBufferSize(this.g), t = new THREE.DepthTexture(g.x, g.y, THREE.FloatType);
    this.ziel = new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: t });
    const ohne = { depthBuffer: false, type: THREE.HalfFloatType };
    this.halb = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...ohne, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    for (let i = 0; i < STUFEN; i++) this.stufen.push(new THREE.WebGLRenderTarget(1, 1, ohne));
    const nf = { value: new THREE.Vector2() }, belichtung = { value: 1 }, tTiefe = { value: t }, tBild = { value: this.ziel.texture };
    this.mVerdeckung = bild('nachbild-ao', VERDECKUNG, { tTiefe, uNahFern: nf, uStrahl: { value: new THREE.Vector2() }, uMassstab: { value: 1 } });
    this.mGlaetten = bild('nachbild-glatt', GLAETTEN, { tVerdeckung: { value: null }, uAchse: { value: new THREE.Vector2() } });
    this.mHelles = bild('nachbild-hell', HELLES, { tBild, uTexel: { value: new THREE.Vector2() }, uBelichtung: belichtung, uSchwelle: { value: 1.1 } });
    this.mKleiner = bild('nachbild-klein', KLEINER, { tBild: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mGroesser = bild('nachbild-gross', GROESSER, { tBild: { value: null }, uTexel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending });
    this.mAbschluss = bild('nachbild-schluss', ABSCHLUSS, { tBild, tTiefe, uNahFern: nf, tVerdeckung: { value: this.halb[0].texture },
      tSchein: { value: this.stufen[0].texture }, uAo: { value: 1 }, uSchein: { value: 0 }, uBelichtung: belichtung, uDunkel: { value: 0 } }, { toneMapped: true });
    this.groesse();
  }

  /** Nach renderer.setSize/setPixelRatio aufrufen – die Größe kommt vom Renderer, damit die dynamische Auflösung hier mitwirkt */
  groesse(_b?: number, _h?: number) {
    const g = this.renderer.getDrawingBufferSize(this.g);
    this.ziel.setSize(g.x, g.y);
    const hx = Math.max(1, Math.ceil(g.x / 2)), hy = Math.max(1, Math.ceil(g.y / 2));
    for (const h of this.halb) h.setSize(hx, hy);
    this.stufen.forEach((s, i) => s.setSize(Math.max(1, hx >> i), Math.max(1, hy >> i)));
  }

  private zug(m: THREE.ShaderMaterial, ziel: THREE.WebGLRenderTarget | null) {
    this.renderer.setRenderTarget(ziel); this.flaeche.material = m; this.flaeche.render(this.renderer);
  }

  /** 0 = Tag, 1 = tiefe Nacht – am Himmelslicht abgelesen, so braucht es keine Leitung zur Rundenuhr (Battle Royale hat eine eigene) */
  private dunkel() {
    const l = (this.himmelslicht ??= this.szene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight));
    return l ? 1 - THREE.MathUtils.smoothstep(l.intensity, 0.08, 0.7) : 0;
  }

  zeichnen() {
    const r = this.renderer, k = this.kamera, i = r.info, leeren = r.autoClear;
    i.autoReset = false; i.reset(); // Zählung je Bild statt je Durchgang (Lastprobe)
    r.setRenderTarget(this.ziel); r.render(this.szene, k);
    r.autoClear = false; // jeder Zug füllt sein Ziel ganz; beim Vergrößern wird addiert
    const p = k.projectionMatrix.elements, sx = 1 / p[0], sy = 1 / p[5];
    this.mVerdeckung.uniforms.uNahFern.value.set(k.near, k.far);
    this.mHelles.uniforms.uBelichtung.value = r.toneMappingExposure;
    const d = this.dunkel(); this.mHelles.uniforms.uSchwelle.value = 1.1 - 0.2 * d; // Rückweg 23.12.: vorher nachts 0,4 – da leuchtete schon die angestrahlte Hauswand neben der Laterne mit
    try {
      if (this.ao.enabled) {
        const u = this.mVerdeckung.uniforms, [a, b] = this.halb, gl = this.mGlaetten.uniforms;
        u.uStrahl.value.set(sx, sy); u.uMassstab.value = this.ziel.height * 0.5 * p[5];
        this.zug(this.mVerdeckung, a);
        gl.tVerdeckung.value = a.texture; gl.uAchse.value.set(1, 0); this.zug(this.mGlaetten, b);
        gl.tVerdeckung.value = b.texture; gl.uAchse.value.set(0, 1); this.zug(this.mGlaetten, a);
      }
      if (this.schein > 0) {
        const s = this.stufen, kl = this.mKleiner.uniforms, gr = this.mGroesser.uniforms;
        this.mHelles.uniforms.uTexel.value.set(1 / this.ziel.width, 1 / this.ziel.height); this.zug(this.mHelles, s[0]);
        for (let n = 1; n < STUFEN; n++) { kl.tBild.value = s[n - 1].texture; kl.uTexel.value.set(1 / s[n - 1].width, 1 / s[n - 1].height); this.zug(this.mKleiner, s[n]); }
        for (let n = STUFEN - 1; n > 0; n--) { gr.tBild.value = s[n].texture; gr.uTexel.value.set(1 / s[n].width, 1 / s[n].height); this.zug(this.mGroesser, s[n - 1]); }
      }
      const u = this.mAbschluss.uniforms;
      u.uAo.value = this.ao.enabled ? 0.8 : 0; u.uSchein.value = this.schein * (1 + d); u.uDunkel.value = d;
      this.zug(this.mAbschluss, null);
    } finally { r.autoClear = leeren; r.setRenderTarget(null); }
  }
}
