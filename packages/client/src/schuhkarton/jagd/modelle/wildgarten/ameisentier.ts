/**
 * Die Ameisen und was sie tragen. Die Grafikkarte zeichnet alle auf einmal, je Ameise gibt es nur Ort, Richtung, „oben“ und Farbe (`Ameisenschar`). Beine und Fühler
 * bewegt der Stoff: je drei Beine zugleich, wie echte Ameisen laufen, und genau so schnell, wie sie vorankommen, sonst rutschten sie über den Boden.
 *
 * Jede trägt einen Anzug in der Farbe ihres Berufs, und ihr Hinterleib leuchtet darin. Wechselt sie den Beruf, wechselt das Licht mit.
 */
import { BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Group } from 'three';

import { LICHT_GLSL, MISCHT, SCHLUSS, type Ameisenuniformen } from './ameisenstoff';
import { LASTEN, type Last } from './schwarm';

/** Je Beruf, in der Reihenfolge von BERUFE: Sammeln, Brut, Pilze, Müll, Bau, Wache, Hofstaat. */
export const ANZUG = ['#ffb52e', '#ff7fae', '#a86bff', '#8fe04a', '#4fb0ff', '#ff4a3a', '#ffe9a8'].map((f) => new Color(f));
/** So lang ist eine ausgewachsene Arbeiterin in Metern. */
export const AMEISE = 0.2;

/** Rollen einer Fläche: Leib, Anzug, Leuchten, Auge. */
const LEIB = 0, ANZUG_ROLLE = 1, LICHT = 2, AUGE = 3;
type Drei = readonly [number, number, number];
class Klein {
  ort: number[] = []; norm: number[] = []; farbe: number[] = []; rolle: number[] = []; glied: number[] = []; index: number[] = [];
  ecke(p: Drei, n: Drei, f: Color, rolle: number, glied = 0, teil = 0): number { this.ort.push(...p); this.norm.push(...n); this.farbe.push(f.r, f.g, f.b); this.rolle.push(rolle); this.glied.push(glied, teil); return this.rolle.length - 1; }
  kugel(m: Drei, r: Drei, ecken: number, reihen: number, f: string, rolle: number, wo: (y: number, z: number) => number = () => rolle, beul = 0): void {
    const c = new Color(f), ab = this.rolle.length;
    for (let j = 0; j <= reihen; j++) for (let i = 0; i < ecken; i++) {
      // Der Pol zeigt nach hinten und vorn: So laufen die Ringe quer um den Leib.
      const a = (j / reihen) * Math.PI, b = ((i + 0.5) / ecken) * 2 * Math.PI, s = Math.sin(a) * (1 + beul * Math.sin(b * 3 + a * 2)), x = Math.sin(b) * s, y = Math.cos(b) * s, z = Math.cos(a), l = Math.hypot(x / r[0], y / r[1], z / r[2]);
      this.ecke([m[0] + x * r[0], m[1] + y * r[1], m[2] + z * r[2]], [x / r[0] / l, y / r[1] / l, z / r[2] / l], c, wo(y, z));
    }
    for (let j = 0; j < reihen; j++) for (let i = 0; i < ecken; i++) { const p = ab + j * ecken + i, q = ab + j * ecken + ((i + 1) % ecken); if (j) this.index.push(p, q, p + ecken); if (j < reihen - 1) this.index.push(q, q + ecken, p + ecken); }
  }
  /** Ein Bein- oder Fühlerstück: ein flacher Streifen, dessen Enden sich verschieden weit mitbewegen. */
  stab(a: Drei, b: Drei, dick: number, f: string, glied: number, ta: number, tb: number, rolle = LEIB): void {
    const c = new Color(f), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, qx = (-dz / l) * dick, qz = (dx / l) * dick, n: Drei = [0, 1, 0];
    const e = [this.ecke([a[0] + qx, a[1], a[2] + qz], n, c, rolle, glied, ta), this.ecke([a[0] - qx, a[1], a[2] - qz], n, c, rolle, glied, ta), this.ecke([b[0] - qx * 0.6, b[1], b[2] - qz * 0.6], n, c, rolle, glied, tb), this.ecke([b[0] + qx * 0.6, b[1], b[2] + qz * 0.6], n, c, rolle, glied, tb)];
    this.index.push(e[0]!, e[1]!, e[2]!, e[0]!, e[2]!, e[3]!);
  }
  flaeche(p: readonly Drei[], n: Drei, f: string, rolle: number): void { const c = new Color(f), e = p.map((q) => this.ecke(q, n, c, rolle)); for (let i = 1; i + 1 < e.length; i++) this.index.push(e[0]!, e[i]!, e[i + 1]!); }
  geometrie(): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry();
    for (const [name, w, l] of [['position', this.ort, 3], ['normal', this.norm, 3], ['color', this.farbe, 3], ['aRolle', this.rolle, 1], ['aGlied', this.glied, 2]] as const) g.setAttribute(name, new Float32BufferAttribute(w, l));
    g.setIndex(this.index); g.instanceCount = 0;
    return g;
  }
}

/** Eine Ameise der Länge 1, Kopf nach +z. */
function ameise(k: Klein, fein: boolean): void {
  const haut = '#6a2c22', dunkel = '#451a1c', e = fein ? 7 : 5;
  k.kugel([0, 0.25, -0.3], [0.17, 0.155, 0.25], e, fein ? 5 : 4, haut, LEIB, (_, z) => (z < -0.15 && z > -0.95 ? LICHT : LEIB));
  k.kugel([0, 0.23, 0.06], [0.095, 0.095, 0.17], fein ? 5 : 4, fein ? 3 : 2, haut, ANZUG_ROLLE);
  k.kugel([0, 0.27, 0.34], [0.145, 0.12, 0.15], e, fein ? 4 : 3, haut, LEIB, (y, z) => (y > 0.35 && z < 0.4 ? ANZUG_ROLLE : LEIB));
  for (const s of [-1, 1]) {
    if (fein) k.flaeche([[s * 0.092, 0.345, 0.43], [s * 0.128, 0.325, 0.385], [s * 0.118, 0.368, 0.36], [s * 0.082, 0.378, 0.395]], [s * 0.5, 0.8, 0.3], '#fff4da', AUGE);
    // Fühler mit Knie, Zangen.
    const f = s < 0 ? 7 : 8;
    k.stab([s * 0.06, 0.34, 0.45], [s * 0.17, 0.46, 0.56], 0.022, dunkel, f, 0, 0.55); k.stab([s * 0.17, 0.46, 0.56], [s * 0.15, 0.38, 0.82], 0.02, dunkel, f, 0.55, 1);
    k.stab([s * 0.05, 0.22, 0.46], [s * 0.02, 0.21, 0.6], 0.026, dunkel, 0, 0, 0);
    ([[0.15, 0.4, 0.34], [0.05, 0.46, 0.02], [-0.04, 0.42, -0.34]] as const).forEach(([z, weit, hinten], i) => {
      const nr = (s < 0 ? 1 : 4) + i, knie: Drei = [s * weit * 0.6, 0.34, z + hinten * 0.45];
      k.stab([s * 0.06, 0.2, z], knie, 0.03, dunkel, nr, 0, 0.5); k.stab(knie, [s * weit, 0, z + hinten], 0.024, dunkel, nr, 0.5, 1);
    });
  }
}
/** Was sie tragen, in Ameisenlängen, über dem Kopf. `HOECHSTENS`: So viel davon ist nie zugleich zu sehen. */
const HOECHSTENS: Readonly<Record<Last, number>> = { nichts: 0, honig: 150, blatt: 50, larve: 30, muell: 50, erde: 120, bluete: 80, spore: 50, kruemel: 60 };
function last(k: Klein, art: Last): void {
  const bau: Partial<Record<Last, () => void>> = {
    honig: () => k.kugel([0, 0.5, 0.42], [0.15, 0.17, 0.15], 6, 4, '#ffb42e', LICHT),
    blatt: () => {
      // Wie ein Segel hochkant getragen.
      const u: Drei[] = [[0, 0.34, 0.5], [0, 0.6, 0.86], [0, 1.02, 0.8], [0, 1.32, 0.38], [0, 1.16, -0.06], [0, 0.78, -0.12], [0, 0.46, 0.14]];
      k.flaeche(u, [1, 0.2, 0], '#6fce4a', LEIB); k.stab([0.012, 0.36, 0.48], [0.012, 1.24, 0.34], 0.02, '#c9f08a', 0, 0, 0); k.flaeche([[0.012, 0.62, 0.44], [0.012, 0.9, 0.74], [0.012, 0.87, 0.76]], [1, 0, 0], '#c9f08a', LEIB); k.flaeche([[0.012, 0.8, 0.42], [0.012, 1.0, 0.08], [0.012, 0.96, 0.06]], [1, 0, 0], '#c9f08a', LEIB);
    },
    larve: () => { k.kugel([0, 0.44, 0.4], [0.27, 0.13, 0.13], 6, 4, '#fff1d8', LEIB, undefined, 0.08); k.kugel([0.24, 0.47, 0.42], [0.08, 0.09, 0.09], 5, 3, '#ffd9b0', LEIB); },
    muell: () => { k.kugel([0, 0.48, 0.42], [0.17, 0.12, 0.14], 5, 3, '#8d8a55', LEIB, undefined, 0.35); k.flaeche([[0.05, 0.5, 0.4], [0.26, 0.72, 0.36], [0.2, 0.52, 0.5]], [0, 1, 0.4], '#c9c4b4', LEIB); },
    erde: () => k.kugel([0, 0.48, 0.42], [0.14, 0.13, 0.14], 6, 4, '#c98a56', LEIB, undefined, 0.12),
    bluete: () => { for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * Math.PI, b = 0.52; k.flaeche([[0, 0.58, 0.42], [Math.sin(a - b) * 0.2, 0.66, 0.42 + Math.cos(a - b) * 0.2], [Math.sin(a) * 0.31, 0.68, 0.42 + Math.cos(a) * 0.31], [Math.sin(a + b) * 0.2, 0.66, 0.42 + Math.cos(a + b) * 0.2]], [Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3], i % 2 ? '#ff8fc4' : '#ffa9d4', LEIB); } k.kugel([0, 0.62, 0.42], [0.075, 0.06, 0.075], 5, 3, '#ffd84a', LICHT); },
    spore: () => { k.kugel([0, 0.56, 0.42], [0.18, 0.09, 0.18], 6, 3, '#7ff0ff', LICHT); k.stab([0, 0.36, 0.42], [0, 0.54, 0.421], 0.06, '#fdf0dc', 0, 0, 0); },
    kruemel: () => k.kugel([0, 0.5, 0.42], [0.2, 0.15, 0.18], 5, 4, '#e2b06a', LEIB, undefined, 0.25),
  };
  bau[art]?.();
}

const ECKE = /* glsl */ `
  attribute vec4 iOrt, iVor, iHoch;
  #ifndef LAST
    attribute vec4 iTon;
  #endif
  attribute float aRolle;
  attribute vec2 aGlied;
  uniform float uZeit;
  varying vec3 vOrt, vNorm, vFarbe, vTon;
  varying float vRolle, vAlarm;
  void main() {
    vec3 p = position;
    #ifdef LAST
      p.y += 0.02 * sin(iVor.w * 2.0);
    #else
      float glied = aGlied.x, teil = aGlied.y, g = iVor.w;
      if (glied > 0.5 && glied < 6.5) {
        float a = g + 3.14159 * mod(glied, 2.0);
        p.z += sin(a) * 0.12 * teil; p.y += max(0.0, cos(a)) * 0.1 * teil * iTon.a;
      } else if (glied > 6.5) {
        float s = glied < 7.5 ? -1.0 : 1.0, k = fract(iHoch.w), w = sin(uZeit * (5.0 + 16.0 * k) + iOrt.x * 31.0 + s * 1.3);
        p.x += s * teil * (0.05 * w - 0.07 * k); p.y += teil * (0.05 * cos(uZeit * 4.1 + iOrt.z * 23.0 + s) - 0.08 * k); p.z += teil * 0.1 * k;
      } else p.y += 0.012 * sin(g * 2.0);
      // Wer arbeitet, wippt.
      if (iHoch.w >= 1.0) { float w = sin(uZeit * 7.0 + iOrt.x * 40.0); if (glied > 6.5 || p.z > 0.2) p.y += 0.035 * w; else if (p.z < -0.1 && glied < 0.5) p.y += 0.02 * w; }
    #endif
    vec3 hoch = normalize(iHoch.xyz), vor = normalize(iVor.xyz - hoch * dot(iVor.xyz, hoch)), quer = cross(hoch, vor);
    mat3 m = mat3(quer, hoch, vor);
    vOrt = iOrt.xyz + m * p * iOrt.w; vNorm = m * normal; vFarbe = color; vRolle = aRolle; vAlarm = 0.0;
    #ifndef LAST
      vTon = iTon.rgb;
    #else
      vTon = vec3(1.0);
    #endif
    vec4 o = modelViewMatrix * vec4(vOrt, 1.0);
    o.xyz *= 1.0 - min(0.1, 0.004 / max(0.05, -o.z));
    gl_Position = projectionMatrix * o;
  }`;
const PUNKT = /* glsl */ `${LICHT_GLSL}
  varying vec3 vOrt, vNorm, vFarbe, vTon;
  varying float vRolle, vAlarm;
  void main() {
    vec3 n = normalize(vNorm), zu = normalize(uAuge - vOrt);
    if (dot(n, zu) < 0.0) n = -n;
    float rolle = floor(vRolle + 0.5), kipp = dot(n, zu);
    vec3 farbe = vFarbe; vec2 eigen = vec2(0.0);
    #ifndef LAST
      if (rolle == 1.0) farbe = vTon * 0.82; else if (rolle == 2.0) { farbe = vTon; eigen.x = 0.55 + 0.12 * sin(uZeit * 3.0 + vOrt.x * 17.0); } else if (rolle == 3.0) eigen.x = 0.4;
    #else
      if (rolle == 2.0) eigen.x = 0.75;
    #endif
    #ifdef DRAUSSEN
      // Im Garten scheint die Sonne: drei Stufen wie auf allem anderen dort.
      float sonne = dot(n, normalize(vec3(0.35, 0.85, 0.4)));
      vec3 aus = farbe * (0.62 + 0.3 * smoothstep(-0.05, 0.15, sonne) + 0.3 * smoothstep(0.45, 0.62, sonne) + 0.4 * (eigen.x + eigen.y));
    #else
      vec3 aus = lichtet(farbe, vOrt, n, eigen);
    #endif
    // Ein Glanzpunkt auf dem Panzer und ein dunkler Saum statt der Tusche: Bei dieser Größe wäre ein Strich dicker als das Bein.
    aus += vec3(1.0, 0.92, 0.8) * smoothstep(0.93, 0.98, dot(n, normalize(vec3(0.2, 1.0, 0.25)))) * 0.22;
    aus *= 0.5 + 0.5 * smoothstep(0.12, 0.42, kipp);
    #ifndef DRAUSSEN
      aus = dunst(aus, vOrt);
    #endif
    gl_FragColor = vec4(aus, 1.0);${SCHLUSS}
  }`;
const SCHATTEN_ECKE = /* glsl */ `
  attribute vec4 iOrt, iVor, iHoch;
  varying vec2 vF;
  void main() {
    vF = position.xz;
    vec3 hoch = normalize(iHoch.xyz), vor = normalize(iVor.xyz - hoch * dot(iVor.xyz, hoch)), quer = cross(hoch, vor);
    vec3 p = iOrt.xyz + (quer * position.x * 0.34 + vor * position.z * 0.62) * iOrt.w + hoch * 0.006;
    vec4 o = modelViewMatrix * vec4(p, 1.0);
    o.xyz *= 1.0 - min(0.1, 0.002 / max(0.05, -o.z));
    gl_Position = projectionMatrix * o;
  }`;

/** `kontakt`: 0 bis 1, wie sehr sie gerade tastet; `tut`: Sie arbeitet an Ort und Stelle. */
export class Ameisenschar {
  readonly netze: Mesh[] = [];
  private readonly ort: Float32Array; private readonly vor: Float32Array; private readonly hoch: Float32Array; private readonly ton: Float32Array;
  /** Je Last ein Netz: So kostet eine Blüte nur ihre eigenen Dreiecke. */
  private readonly lasten: { zahl: number; ort: Float32Array; vor: Float32Array; hoch: Float32Array; g: InstancedBufferGeometry; netz: Mesh; platz: number }[] = [];
  private readonly tier: InstancedBufferGeometry; private readonly schatten: InstancedBufferGeometry;
  private n = 0;

  constructor(eltern: Group, u: Ameisenuniformen, private readonly platz: number, fein: boolean, draussen = false) {
    const k = new Klein(); ameise(k, fein); this.tier = k.geometrie();
    const feld = (g: InstancedBufferGeometry[], name: string, zahl: number): Float32Array => { const f = new Float32Array(zahl * 4), a = new InstancedBufferAttribute(f, 4); a.setUsage(DynamicDrawUsage); for (const e of g) e.setAttribute(name, a); return f; };
    this.schatten = new InstancedBufferGeometry(); this.schatten.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); this.schatten.setIndex([0, 2, 1, 0, 3, 2]); this.schatten.instanceCount = 0;
    const tiere = [this.tier, this.schatten];
    this.ort = feld(tiere, 'iOrt', platz); this.vor = feld(tiere, 'iVor', platz); this.hoch = feld(tiere, 'iHoch', platz); this.ton = feld([this.tier], 'iTon', platz);
    const stoff = (defines: Record<string, number>): ShaderMaterial => new ShaderMaterial({ uniforms: { ...u }, vertexColors: true, side: DoubleSide, defines: draussen ? { ...defines, DRAUSSEN: 1 } : defines, vertexShader: ECKE, fragmentShader: PUNKT });
    const dunkel = new ShaderMaterial({ ...(draussen ? { transparent: true } : MISCHT), depthWrite: false, vertexShader: SCHATTEN_ECKE, fragmentShader: /* glsl */ `varying vec2 vF; void main() { gl_FragColor = vec4(0.06, 0.02, 0.08, 0.42 * (1.0 - smoothstep(0.3, 1.0, length(vF)))); }` });
    const haenge = (g: BufferGeometry, s: ShaderMaterial, name: string, nach: number): Mesh => { const m = new Mesh(g, s); m.name = name; m.frustumCulled = false; m.renderOrder = nach; m.raycast = () => {}; eltern.add(m); this.netze.push(m); return m; };
    haenge(this.tier, stoff({}), 'ameisen', 0); haenge(this.schatten, dunkel, 'ameisenschatten', draussen ? -1 : 2);
    const lastig = stoff({ LAST: 1 });
    for (const art of LASTEN) { const q = new Klein(), platz2 = HOECHSTENS[art]; last(q, art); const g = q.geometrie(); this.lasten.push({ zahl: 0, platz: platz2, g, ort: feld([g], 'iOrt', platz2), vor: feld([g], 'iVor', platz2), hoch: feld([g], 'iHoch', platz2), netz: haenge(g, lastig, `last-${art}`, 0) }); }
  }
  beginne(): void { this.n = 0; for (const l of this.lasten) l.zahl = 0; }
  /** `gang`: wie weit die Beine sind; `eilt`: 0 steht, 1 läuft. */
  setze(x: number, y: number, z: number, gross: number, vx: number, vy: number, vz: number, gang: number, ox: number, oy: number, oz: number, kontakt: number, tut: boolean, c: { r: number; g: number; b: number }, eilt: number): void {
    if (this.n >= this.platz) return;
    const i = this.n++ * 4, { ort, vor, hoch, ton } = this;
    ort[i] = x; ort[i + 1] = y; ort[i + 2] = z; ort[i + 3] = gross; vor[i] = vx; vor[i + 1] = vy; vor[i + 2] = vz; vor[i + 3] = gang;
    hoch[i] = ox; hoch[i + 1] = oy; hoch[i + 2] = oz; hoch[i + 3] = (tut ? 1 : 0) + Math.min(0.99, kontakt); ton[i] = c.r; ton[i + 1] = c.g; ton[i + 2] = c.b; ton[i + 3] = eilt;
  }
  /** Was sie trägt oder was irgendwo liegt. Liegt es, hebt es niemand über den Kopf: `y` dann entsprechend tiefer. */
  trage(art: number, x: number, y: number, z: number, gross: number, vx: number, vy: number, vz: number, gang: number, ox = 0, oy = 1, oz = 0): void {
    const l = this.lasten[art]!; if (art <= 0 || l.zahl >= l.platz) return;
    const i = l.zahl++ * 4, { ort, vor, hoch } = l;
    ort[i] = x; ort[i + 1] = y; ort[i + 2] = z; ort[i + 3] = gross; vor[i] = vx; vor[i + 1] = vy; vor[i + 2] = vz; vor[i + 3] = gang; hoch[i] = ox; hoch[i + 1] = oy; hoch[i + 2] = oz;
  }
  fertig(): void {
    const schicke = (g: InstancedBufferGeometry, zahl: number, namen: readonly string[]): void => { g.instanceCount = zahl; if (zahl) for (const name of namen) { const a = g.getAttribute(name) as InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, zahl * 4); a.needsUpdate = true; } };
    schicke(this.tier, this.n, ['iOrt', 'iVor', 'iHoch', 'iTon']); this.schatten.instanceCount = this.n; this.netze[0]!.visible = this.netze[1]!.visible = this.n > 0;
    for (const l of this.lasten) { schicke(l.g, l.zahl, ['iOrt', 'iVor', 'iHoch']); l.netz.visible = l.zahl > 0; }
  }
  entsorgen(): void { for (const m of this.netze) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); } }
}
