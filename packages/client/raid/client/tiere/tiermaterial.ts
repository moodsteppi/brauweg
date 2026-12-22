// Ein Material für alle Tiere: bewegt wird im Vertexshader über Teilnummer und Gelenk je Ecke und fünf Instanzwerte. Der Schatten ist die
// ferne Fassung, entlang der Sonne auf den Boden gedrückt: die Schattenkarte der Stadt (Normalenversatz 0,6 m) sieht nichts unter Kniehöhe.
import * as THREE from 'three';

/** Werte je Tier im gemeinsamen Puffer (5 × vec4) */
export const WERTE = 20;
/** iA Ort (three) und Kurs · iB Neigung, Rollen, Größe, Fellkachel · iC Schrittphase, Schrittweite, Kopf neigen, Kopf drehen
 *  iD Flügel offen (Maus: Auge raus), Flügelschlag Arm, Hand, Schwanz · iE Bodenhöhe, Gefälle x und z, Plustern/Ducken */
const POSE = /* glsl */`
attribute vec4 teil, gelenk, iA, iB, iC, iD, iE;
vec2 dreh2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void tierPose(inout vec3 p, inout vec3 n) {
  float b = teil.x, w = teil.y, seite = teil.z, auf = iD.x, ph = iC.x * 6.2831853;
  vec3 g = gelenk.xyz;
  bool vogel = b < 5.5;
  if (vogel && b < 1.5 && teil.w < 1.5) p += n * iE.w * 0.055 * abs(g.z + 0.09) * (1.0 - abs(w - 0.45)) * (1.0 - smoothstep(0.75, 1.0, w)); // plustern, Kopf bleibt glatt
  if (b < 0.5) {
  } else if (b < 1.5) { // Hals und Kopf: um den Halsansatz biegen, Kopf im Flug und beim Schauen gegendrehen
    float lang = abs(g.z); vec2 kopf = g.xy + vec2(0.32, 0.95) * lang; float wk = smoothstep(0.72, 1.0, w);
    float ruck = fract(iC.x * 2.0); ruck = ruck < 0.62 ? 1.0 - 2.0 * ruck / 0.62 : -1.0 + 2.0 * smoothstep(0.62, 1.0, ruck); // Kopf steht im Raum still, dann schnellt er vor
    float gegen = -(iC.z + iB.x) * auf * wk;
    p.xy = kopf + dreh2(p.xy - kopf, gegen); n.xy = dreh2(n.xy, gegen);
    vec2 q = dreh2(p.xz - vec2(kopf.x, 0.0), -iC.w * wk); p.x = kopf.x + q.x; p.z = q.y; n.xz = dreh2(n.xz, -iC.w * wk);
    float a = iC.z * w; p.xy = g.xy + dreh2(p.xy - g.xy, a); n.xy = dreh2(n.xy, a);
    p.x += ruck * iC.y * 0.55 * w * seite; p.xy += vec2(-0.16, -0.42) * lang * max(iE.w, 0.0) * w;
  } else if (b < 2.5) { // Schwanzfächer
    p.z *= 1.0 + iD.w * 2.3 * w; float a = -iD.w * 0.25 * w; p.xy = g.xy + dreh2(p.xy - g.xy, a); n.xy = dreh2(n.xy, a);
  } else if (b < 3.5) { // Vogelbein
    float c = fract(iC.x + seite), vor = c < 0.6 ? 1.0 - c / 0.3 : -1.0 + 2.0 * smoothstep(0.6, 1.0, c), hub = c < 0.6 ? 0.0 : sin((c - 0.6) * 7.854);
    p.x += vor * iC.y * w; p.y += hub * iC.y * 0.85 * w - p.y * 0.35 * max(iE.w, 0.0) * w;
    float a = -auf * 1.75; p.xy = g.xy + dreh2(p.xy - g.xy, a) * (1.0 - 0.25 * auf); n.xy = dreh2(n.xy, a);
  } else if (b < 4.5) { // offener Flügel: Arm und Hand schlagen getrennt, beim Aufziehen knickt die Hand nach hinten
    float d = abs(p.z - g.z), d1 = min(d, w), d2 = d - d1, a1 = iD.y, a2 = a1 + iD.z, o = smoothstep(0.12, 0.75, auf), knick = max(0.0, -iD.z);
    float tief = (p.x - g.x) * o, vorn = -d2 * (0.55 * knick + 0.9 * (1.0 - o)) - d1 * 0.5 * (1.0 - o);
    float oben = p.y - g.y - (p.x - g.x) * 0.33;
    d1 *= o; d2 *= o * (1.0 - 0.22 * knick);
    float an = mix(a1, a2, smoothstep(w * 0.7, w * 1.3, d));
    p = vec3(g.x + tief + vorn, g.y + sin(a1) * d1 + sin(a2) * d2 + (oben + tief * (0.33 + 0.25 * an * d)) * o, g.z + seite * (cos(a1) * d1 + cos(a2) * d2));
    n.yz = dreh2(n.yz, an * seite);
  } else if (b < 5.5) { // zugeklappter Flügel verschwindet beim Aufklappen
    p += n * iE.w * 0.0065; p = mix(p, g, smoothstep(0.08, 0.42, auf));
  } else { // Säuger
    float lauf = iC.y, welle = sin(ph + p.x * 28.0);
    if (b < 6.5) { // Pfote
      float c = fract(iC.x + seite), vor = c < 0.5 ? 1.0 - 4.0 * c : -1.0 + 4.0 * (c - 0.5), hub = c < 0.5 ? 0.0 : sin((c - 0.5) * 6.2831853);
      p.x += vor * lauf * w; p.y += hub * lauf * 0.6 * w;
    } else {
      if (b > 6.5 && b < 7.5) { // Rute: schlängelt, hebt sich
        float t = w * w; p.z += sin(ph * 0.5 - w * 5.0) * (0.10 * iD.y + 0.012) * w; p.y += iD.z * 0.07 * t + 0.004 * sin(ph + w * 7.0) * t;
      } else if (b > 8.5) { // Kopf wittert und zuckt
        float a = iC.z; vec2 q = dreh2(p.xy - g.xy, a); p.xy = g.xy + q; n.xy = dreh2(n.xy, a);
        vec2 r = dreh2(p.xz - vec2(g.x, 0.0), -iC.w); p.x = g.x + r.x; p.z = r.y; n.xz = dreh2(n.xz, -iC.w);
        if (b > 9.5) { float da = b < 10.5 ? step(0.5, auf) : step(auf, 0.5); if (b < 10.5) p.xz += vec2(sin(ph * 0.7), cos(ph * 0.9)) * 0.0035 * w; p = mix(g, p, da); }
      }
      p.y += lauf * 0.28 * welle - 0.25 * iE.w * max(p.y + 0.03, 0.0); p.z += lauf * 0.22 * sin(ph * 0.5 + p.x * 22.0); // zappelnder Rücken
    }
  }
  float neig = iB.x * (b > 2.5 && b < 3.5 ? auf : 1.0);
  p *= iB.z;
  p.yz = dreh2(p.yz, iB.y); n.yz = dreh2(n.yz, iB.y);
  p.xy = dreh2(p.xy, neig); n.xy = dreh2(n.xy, neig);
  p.xz = dreh2(p.xz, -iA.w); n.xz = dreh2(n.xz, -iA.w);
  p += iA.xyz;
}`;

/** gemeinsame Werte: Helligkeit der Schattenseiten, Nacht, Richtung zur Sonne */
export const TIERLICHT = { uHell: { value: 0.3 }, uTierNacht: { value: 0 }, uSonne: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uSchatten: { value: 0.55 } };

export function tierMaterial(bild: THREE.Texture): THREE.MeshStandardMaterial {
  // alphaTest > 0 hält die Tiere aus dem Normalendurchlauf der Umgebungsverdeckung heraus (der kennt die Bewegung nicht)
  const m = new THREE.MeshStandardMaterial({ map: bild, roughness: 0.78, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.01 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TIERLICHT);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${POSE}\nvarying vec4 vTier;`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = (uv + vec2(mod(iB.w, 4.0), floor(iB.w / 4.0))) * 0.25; vTier = vec4(teil.w, gelenk.w, 0.0, 0.0);')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, tierOrt = position; tierPose(tierOrt, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = tierOrt;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTier; uniform float uHell, uTierNacht;')
      .replace('#include <map_fragment>', `vec2 tuv = vMapUv; if (vTier.x < -0.5 && !gl_FrontFacing) tuv.x += 0.125; // Flügelunterseite
  diffuseColor.rgb *= texture2D(map, tuv).rgb * mix(0.45, 1.0, vTier.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vTier.x > 3.5 ? 0.5 : vTier.x > 1.5 ? 0.16 : roughness;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float schiller = vTier.x > 0.0 && vTier.x < 1.0 ? vTier.x : 0.0;
  if (schiller > 0.02) { // Hals: je nach Blickwinkel grün oder purpurn
    float q = dot(normal, normalize(vViewPosition)); vec3 f = mix(vec3(0.26, 0.08, 0.26), vec3(0.05, 0.26, 0.17), smoothstep(0.25, 0.75, fract(q * 1.35 + vMapUv.y * 9.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, f * (0.35 + 0.9 * pow(1.0 - abs(q - 0.55), 3.0)), schiller * 0.5); roughnessFactor = mix(roughnessFactor, 0.42, schiller); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * uHell * mix(0.35, 1.0, vTier.y);
  if (vTier.x > 2.5 && vTier.x < 3.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 1.0, 0.35) * (uTierNacht * 0.55);`);
  };
  m.customProgramCacheKey = () => 'tiere2';
  return m;
}

export function schattenMaterial(): THREE.ShadowMaterial {
  // Schwarz in einen Teil der Abtastpunkte statt Mischen (SAMPLE_COVERAGE, siehe Tiergruppe): übereinanderliegende Körperteile verdunkeln so
  // nicht doppelt, und anders als bei alphaToCoverage gibt es kein Punktraster
  const m = new THREE.ShadowMaterial({ transparent: false, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, fog: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TIERLICHT);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${POSE}\nuniform vec3 uSonne;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, tierOrt = position; tierPose(tierOrt, objectNormal); objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `vec3 transformed = tierOrt; vec2 ab = tierOrt.xz - iA.xz;
  float hoch = (tierOrt.y - iE.x - dot(iE.yz, ab)) / max(0.12, uSonne.y - dot(iE.yz, uSonne.xz));
  transformed -= uSonne * max(hoch, 0.0); transformed.y = iE.x + dot(iE.yz, transformed.xz - iA.xz) + 0.014;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>')
      .replace(/gl_FragColor\s*=\s*vec4\([^;]*;/, 'if (getShadowMask() < 0.5) discard; // liegt schon im Schatten\n\tgl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);');
  };
  m.customProgramCacheKey = () => 'tierschatten1';
  return m;
}

/** Netze und Höchstzahlen einer Art; fehlt eine Stufe, springt die nächste gröbere ein */
export interface Stufen { nah: [THREE.BufferGeometry, number]; fern?: [THREE.BufferGeometry, number]; weit?: [THREE.BufferGeometry, number]; schatten?: [THREE.BufferGeometry, number] }
export type Stufe = keyof Stufen;
/** Eine Tierart: bis zu drei Entfernungsstufen und Schatten, je ein Zeichenaufruf, alle aus Puffern mit WERTE Zahlen je Tier */
export class Tiergruppe {
  readonly gruppe = new THREE.Group();
  private netze: Partial<Record<Stufe, { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; puffer: THREE.InstancedInterleavedBuffer; n: number; zahl: number }>> = {};
  constructor(name: string, stufen: Stufen, mat: THREE.Material, schattenMat: THREE.Material | null) {
    for (const [art, q] of Object.entries(stufen) as [Stufe, [THREE.BufferGeometry, number] | undefined][]) {
      if (!q || (art === 'schatten' && !schattenMat)) continue; const [g, zahl] = q;
      const geo = new THREE.InstancedBufferGeometry(); geo.index = g.index; for (const k of Object.keys(g.attributes)) geo.setAttribute(k, g.attributes[k]);
      const puffer = new THREE.InstancedInterleavedBuffer(new Float32Array(zahl * WERTE), WERTE, 1); puffer.setUsage(THREE.DynamicDrawUsage);
      ['iA', 'iB', 'iC', 'iD', 'iE'].forEach((k, i) => geo.setAttribute(k, new THREE.InterleavedBufferAttribute(puffer, 4, i * 4)));
      geo.instanceCount = 0; const mesh = new THREE.Mesh(geo, art === 'schatten' ? schattenMat! : mat); mesh.name = `tiere-${name}-${art}`; mesh.frustumCulled = false; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true;
      if (art === 'schatten') {
        mesh.renderOrder = 4;
        mesh.onBeforeRender = (r) => { const gl = r.getContext(); gl.enable(gl.SAMPLE_COVERAGE); gl.sampleCoverage(TIERLICHT.uSchatten.value, false); };
        mesh.onAfterRender = (r) => { const gl = r.getContext(); gl.disable(gl.SAMPLE_COVERAGE); };
      }
      this.gruppe.add(mesh); this.netze[art] = { mesh, geo, puffer, n: 0, zahl };
    }
  }
  /** Netz einer Stufe gegen das gebackene tauschen */
  tauschen(art: Stufe, g: THREE.BufferGeometry | undefined) { const q = this.netze[art]; if (!q || !g) return; q.geo.dispose(); q.geo.setIndex(g.index); for (const k of Object.keys(g.attributes)) q.geo.setAttribute(k, g.attributes[k]); }
  beginnen() { for (const q of Object.values(this.netze)) q.n = 0; }
  /** Platz für ein Tier, ab `o` füllen; ist die Stufe voll, die nächste gröbere, sonst null */
  platz(art: Stufe): { a: Float32Array; o: number } | null {
    const q = this.netze[art]; if (q && q.n < q.zahl) return { a: q.puffer.array as Float32Array, o: q.n++ * WERTE };
    return art === 'nah' ? this.platz('fern') : art === 'fern' ? this.platz('weit') : null;
  }
  fertig() {
    for (const q of Object.values(this.netze)) { q.geo.instanceCount = q.n; q.mesh.visible = q.n > 0; if (!q.n) continue; q.puffer.clearUpdateRanges(); q.puffer.addUpdateRange(0, q.n * WERTE); q.puffer.needsUpdate = true; }
  }
}
