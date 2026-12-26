// Zeichenschicht der Apokalypse: drei Instanzstapel (Laub, Stränge, Flaches), je ein Zeichenaufruf für alles in der Nähe.
// Schatten wirft hier nichts: die Sonne arbeitet mit normalBias 0,6 m, was näher an der Wand liegt, hinterließe ohnehin keinen. Die
// Tiefe an der Wand kommt aus gemalten Schattenflecken (FLACH.schatten) und aus der eingebackenen Verdeckung im Laubbild.
import * as THREE from 'three';
import { imLaternenlicht } from '../laternen.ts';

/** Ausschnitte in pflanzen.webp (2048 × 1024) */
export const LAUB = { efeuA: 0, efeuB: 1, efeuRand: 2, weinA: 3, weinRand: 4, haengA: 5, haengB: 6, haengC: 7, blattE: 8, blattW: 9, gras: 10, trocken: 11, loewenzahn: 12, ampfer: 13, nessel: 14, klee: 15 } as const;
const LAUB_FELD = [[0, 0, 512, 512], [512, 0, 512, 512], [1024, 0, 512, 512], [1536, 0, 512, 512], [0, 512, 512, 512], [512, 512, 128, 512], [640, 512, 128, 512], [768, 512, 128, 512],
  [896, 512, 256, 256], [896, 768, 256, 256], [1152, 512, 256, 256], [1152, 768, 256, 256], [1408, 512, 256, 256], [1408, 768, 256, 256], [1664, 512, 192, 512], [1856, 512, 192, 192]];
/** Ausschnitte in boden.webp (2048 × 3072) */
export const FLACH = { riss0: 0, riss1: 1, riss2: 2, fugen: 3, moos: 4, kraut: 5, fleck: 6, brand: 7, weheA: 8, weheB: 9, schleif: 10, staub: 11, russ: 12, kreuz: 13, kreis: 14, striche: 15, muell: 16, schotter: 17, reifen: 18, schatten: 19, schrift: 20 } as const;
const FLACH_FELD = [[0, 0, 512, 512], [512, 0, 512, 512], [1024, 0, 512, 512], [1536, 0, 512, 512], [0, 512, 512, 512], [512, 512, 512, 512], [1024, 512, 512, 512], [1536, 512, 512, 512],
  [0, 1024, 1024, 256], [0, 1280, 1024, 256], [1024, 1024, 1024, 256], [1024, 1280, 1024, 256], [0, 1536, 512, 512], [512, 1536, 512, 512], [1024, 1536, 512, 512], [1536, 1536, 512, 512],
  [0, 2048, 512, 512], [512, 2048, 512, 512], [1024, 2048, 1024, 256], [1024, 2304, 256, 256], ...Array.from({ length: 8 }, (_, i) => [(i % 4) * 512, 2560 + (i >> 2) * 256, 512, 256])];
const felder = (l: number[][], b: number, h: number) => ({ value: l.map(([x, y, w, t]) => new THREE.Vector4((x + 1) / b, 1 - (y + t - 1) / h, (w - 2) / b, (t - 2) / h)) });

/** weiteste Sicht, auf die das Byte „weit“ abgebildet ist (m) */
export const WEIT = 140;
/** Ein Fleck Natur: gepackte Instanzen, nach Wichtigkeit sortiert (Wichtiges sieht man weiter) */
export interface Pack { x: number; y: number; z: number; r: number; weit: number; n: number; lage: Float32Array; dreh: Int16Array; art: Uint8Array; form: Uint8Array }

/** sammelt Instanzen: Lage in three-Koordinaten, Drehung als Quaternion, Ton 0…2, Sichtweite in m, Feld, Wind, Breite/Höhe */
export class Packer {
  private l: number[] = []; private d: number[] = []; private a: number[] = []; private f: number[] = []; private w: number[] = [];
  /** Handy: von allem, was nur nah wirkt, bleibt ein Viertel */
  static sparsam = false; private nr = 0;
  get n() { return this.w.length; }
  dazu(x: number, y: number, z: number, gr: number, q: THREE.Quaternion, r: number, g: number, b: number, weit: number, feld: number, wind: number, breite = 1, hoehe = 1) {
    if (Packer.sparsam && weit < 58 && this.nr++ % 4) return;
    this.l.push(x, y, z, gr); this.d.push(q.x * 32767, q.y * 32767, q.z * 32767, q.w * 32767);
    const k = (v: number) => Math.max(0, Math.min(255, Math.round(v))); this.a.push(k(r * 127.5), k(g * 127.5), k(b * 127.5), k((weit / WEIT) * 255)); this.f.push(feld, k(wind * 255), k(breite * 60), k(hoehe * 60)); this.w.push(weit);
  }
  /** in Würfel der Kante k geteilt: was hinter der Kamera oder zu weit weg ist, fällt so in kleinen Stücken weg */
  *fertig(k: number): Generator<void, Pack[]> {
    const teile = new Map<number, number[]>(), l = this.l, aus: Pack[] = [];
    for (let i = 0; i < this.w.length; i++) { const s = Math.floor(l[i * 4] / k) * 1e6 + Math.floor(l[i * 4 + 2] / k) * 1e3 + Math.floor(l[i * 4 + 1] / k), t = teile.get(s); if (t) t.push(i); else teile.set(s, [i]); }
    for (const f of teile.values()) { aus.push(this.pack(f)); yield; } return aus;
  }
  private pack(folge: number[]): Pack {
    const n = folge.length; folge.sort((p, q) => this.w[q] - this.w[p]);
    const lage = new Float32Array(n * 4), dreh = new Int16Array(n * 4), art = new Uint8Array(n * 4), form = new Uint8Array(n * 4);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    folge.forEach((i, j) => { for (let k = 0; k < 4; k++) { lage[j * 4 + k] = this.l[i * 4 + k]; dreh[j * 4 + k] = this.d[i * 4 + k]; art[j * 4 + k] = this.a[i * 4 + k]; form[j * 4 + k] = this.f[i * 4 + k]; }
      const x = this.l[i * 4], y = this.l[i * 4 + 1], z = this.l[i * 4 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, weit: this.w[folge[0]], n, lage, dreh, art, form };
  }
}

/** Mengenbremse eines Stapels: 1 = volle Sichtweiten, kleiner = alles endet entsprechend früher */
export const bremse = () => ({ value: 1 });
/** nacht 0 Tag … 1 Nacht; lampen: die nächsten Lampen der Szenen (x, y, z, Art; Art 0 = aus), acht Plätze wie LAMPEN in dinge.ts */
export const LICHT = { zeit: { value: 0 }, hell: { value: 0.2 }, kamera: { value: new THREE.Vector3() }, nacht: { value: 0 }, lampen: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, lampenBoden: { value: new Float32Array(8) } };

const ECKE = /* glsl */ `
attribute vec4 iLage; attribute vec4 iDreh; attribute vec4 iArt; attribute vec4 iForm;
uniform vec4 uFelder[NFELD]; uniform float uZeit; uniform vec3 uKam; uniform float uNaeher;
varying vec2 vF; varying vec3 vTon; varying vec3 vTx, vTy; varying float vSicht;
vec3 qd(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
/** gemeinsamer Teil der Eckpunkte: Größe nach Entfernung, Wind, Drehung, Bildausschnitt */
const ECKE_N = /* glsl */ `
vec4 iq = normalize(iDreh); vec3 objectNormal = qd(iq, normal); vTx = normalize(mat3(viewMatrix) * qd(iq, vec3(1.0, 0.0, 0.0))); vTy = normalize(mat3(viewMatrix) * qd(iq, vec3(0.0, 1.0, 0.0)));`;
const ECKE_P = /* glsl */ `
vec3 transformed = position; {
  float weit = iArt.a * ${WEIT.toFixed(1)} * uNaeher, d = distance(iLage.xyz, uKam); vSicht = 1.0 - smoothstep(weit * 0.72, weit, d);
  int fi = int(iForm.x + 0.5); vec4 fe = uFelder[fi]; vF = fe.xy + uv * fe.zw; vTon = iArt.rgb * 2.0;
  vec2 mass = iForm.zw / 60.0; transformed.xy *= mass; transformed *= iLage.w * SCHRUMPF; transformed.xy *= 1.0 + step(0.61, iArt.a) * 0.5 * smoothstep(22.0, 65.0, d); // was weit zu sehen ist, wächst in der Ferne und schließt die Lücken der weggelassenen kleinen Kissen
  float wi = iForm.y / 255.0, ph = iLage.x * 0.9 + iLage.z * 0.7;
  if (wi > 0.004) { float an = wi > 0.5 ? (wi - 0.5) * 2.0 * (0.5 - position.y) : wi * 2.0 * (position.y + 0.5); an *= abs(an);
    float boe = 0.55 + 0.45 * sin(uZeit * 0.37 + iLage.x * 0.05);
    transformed.x += an * iLage.w * mass.y * 0.16 * boe * (sin(uZeit * 1.5 + ph) + 0.4 * sin(uZeit * 3.7 + ph * 2.3));
    transformed.z += an * iLage.w * mass.y * 0.13 * boe * (sin(uZeit * 1.9 + ph * 1.7) + 0.5 * sin(uZeit * 4.3 + ph)); }
  transformed = qd(iq, transformed) + iLage.xyz; }`;

/** Laub: Kissen, Triebe, Blätter und Kräuter teilen sich Programm und Bild */
export function laubMaterial(bild: THREE.Texture, normal: THREE.Texture, naeher: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: bild, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.7, metalness: 0 });
  // weiche Blattkanten über die Mehrfachabtastung; der Alphawert des Ziels bleibt dabei unberührt (sonst schiene die Seite durch)
  m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFelder: felder(LAUB_FELD, 2048, 1024), uZeit: LICHT.zeit, uKam: LICHT.kamera, uNaeher: naeher, uHell: LICHT.hell, uNormal: { value: normal } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#define NFELD 16\n#define SCHRUMPF vSicht' + ECKE).replace('#include <beginnormal_vertex>', ECKE_N).replace('#include <begin_vertex>', ECKE_P);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uHell; uniform sampler2D uNormal; varying vec2 vF; varying vec3 vTon; varying vec3 vTx, vTy; varying float vSicht;`)
      .replace('#include <map_fragment>', `{ vec4 t = texture2D(map, vF); vec2 px = vF * vec2(2048.0, 1024.0); float stufe = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
  t.a *= 1.0 + stufe * 0.28; diffuseColor = vec4(t.rgb * vTon, min(1.0, t.a)); }`) // kleine Mipstufen verlieren Deckung, Ranken würden in der Ferne dünn
      .replace('#include <normal_fragment_maps>', `{ vec3 nk = texture2D(uNormal, vF).xyz * 2.0 - 1.0; normal = normalize(vTx * nk.x + vTy * nk.y + normal * faceDirection * max(0.25, nk.z)); if (faceDirection < 0.0) normal = -normal; }`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
// Blätter lassen Licht durch: gegen die Sonne leuchten sie gelbgrün
void RE_Direct_Laub(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float durch = saturate(-dot(geometryNormal, directLight.direction)) * 0.5 + 0.06;
  reflectedLight.directDiffuse += directLight.color * durch * BRDF_Lambert(material.diffuseContribution) * vec3(1.15, 1.25, 0.45);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Laub`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.45;') // voller Glanz macht das Laub in der Sonne milchig
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell;');
  };
  m.customProgramCacheKey = () => 'apo-laub4'; return m;
}
/** Flaches auf Boden und Wand: weich gemischt, ohne Tiefe */
export function flachMaterial(bild: THREE.Texture, naeher: { value: number }, laub: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: bild, transparent: true, depthWrite: false, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFelder: felder(FLACH_FELD, 2048, 3072), uZeit: LICHT.zeit, uKam: LICHT.kamera, uNaeher: naeher, uLaub: laub, uHell: LICHT.hell });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#define NFELD 28\n#define SCHRUMPF 1.0\nuniform float uLaub;' + ECKE).replace('#include <beginnormal_vertex>', ECKE_N).replace('#include <begin_vertex>', ECKE_P.replace('* uNaeher', '* (iForm.x == 19.0 ? min(uNaeher, uLaub) : uNaeher)') + '\nif (iForm.x < 2.5) vSicht *= 0.4; // gemalte Risse nur noch als Schmutzsaum: die echten mit Tiefe kommen aus bodendetail.ts') // Schattenflecken enden mit dem Laub, das sie wirft;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHell; varying vec2 vF; varying vec3 vTon; varying vec3 vTx, vTy; varying float vSicht;')
      .replace('#include <map_fragment>', '{ vec4 t = texture2D(map, vF); diffuseColor = vec4(t.rgb * vTon, t.a * vSicht); if (diffuseColor.a < 0.004) discard; }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell * 0.6;');
  };
  m.customProgramCacheKey = () => 'apo-flach3'; return imLaternenlicht(m); // Papier und Laub am Boden so hell wie das Pflaster darunter
}
/** Stränge: jede Instanz ein sich verjüngendes Rohrstück von iA nach iB (xyz, Halbmesser) */
export function strangMaterial(): THREE.MeshStandardMaterial {
  // alphaTest nur, damit der Verdeckungs-Durchlauf sie auslässt: der kennt diese Eckpunktrechnung nicht (grafik/nachbild.ts)
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, alphaTest: 0.01 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uKam: LICHT.kamera, uHell: LICHT.hell });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA; attribute vec4 iB; uniform vec3 uKam; varying vec3 vHolz; varying vec2 vRinde;')
      .replace('#include <beginnormal_vertex>', `vec3 sd = iB.xyz - iA.xyz; float sl = max(1e-4, length(sd)); sd /= sl; vec3 sq = normalize(abs(sd.y) > 0.9 ? cross(sd, vec3(1.0, 0.0, 0.0)) : cross(sd, vec3(0.0, 1.0, 0.0))); vec3 sr = cross(sq, sd);
vec3 objectNormal = sq * position.x + sr * position.z;`)
      .replace('#include <begin_vertex>', `float rad = mix(iA.w, iB.w, position.y) * (1.0 - smoothstep(0.75, 1.0, distance(iA.xyz, uKam) / min(42.0, 5.0 + iA.w * 1700.0)));
vec3 transformed = mix(iA.xyz - sd * iA.w * 0.6, iB.xyz + sd * iB.w * 0.6, position.y) + objectNormal * rad;
vHolz = mix(vec3(0.16, 0.13, 0.06), vec3(0.17, 0.115, 0.075), smoothstep(0.004, 0.014, iA.w)) * 1.15; vRinde = vec2(atan(position.z, position.x) * 2.0, (iA.y + iA.x + position.y * sl) * 38.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHell; varying vec3 vHolz; varying vec2 vRinde;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vHolz * (0.78 + 0.3 * sin(vRinde.x * 3.0 + sin(vRinde.y) * 0.8) + 0.16 * sin(vRinde.y * 2.7));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell;');
  };
  m.customProgramCacheKey = () => 'apo-strang2'; return m;
}

/** Karte als flache Pyramide: von der Seite steht ein Kissen, kein Brett – mit nur vier Dreiecken */
export function kissenForm(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), s = 0.62, l = Math.hypot(s, s, 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, -0.02, 0.5, -0.5, -0.02, 0.5, 0.5, -0.02, -0.5, 0.5, -0.02, 0, 0, 0.2], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([-s / l, -s / l, 1 / l, s / l, -s / l, 1 / l, s / l, s / l, 1 / l, -s / l, s / l, 1 / l, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0.5, 0.5], 2)); g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]); return g;
}
/** einzelnes Blatt mit Mittelrippe, hängenden Lappen und Spitze; Stiel im Ursprung, Spitze bei y = 1 */
export function blattForm(): THREE.BufferGeometry {
  const P = [[0, 0.03, 0], [0, 0.42, 0.06], [0, 1.02, -0.2], [0.25, -0.13, -0.05], [0.42, 0.09, 0.03], [0.68, 0.28, -0.12], [0.3, 0.48, 0.05]], pos: number[] = [], uv: number[] = [];
  const alle = [...P, ...P.slice(3).map(([x, y, z]) => [-x, y, z])]; for (const [x, y, z] of alle) { pos.push(x, y, z); uv.push(0.5 + (x / 1.5) * 0.953, 0.5 + ((y - 0.46) / 1.32) * 0.953); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 3, 4, 0, 4, 1, 4, 5, 6, 4, 6, 1, 1, 6, 2, 0, 8, 7, 0, 1, 8, 8, 10, 9, 8, 1, 10, 1, 2, 10]); g.computeVertexNormals(); return g;
}

/** Stapel aus Packs: beim Füllen werden nur Speicherblöcke kopiert */
export class Stapel {
  readonly netz: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private at: THREE.InstancedBufferAttribute[]; private n = 0;
  soll = 1;
  constructor(form: THREE.BufferGeometry, material: THREE.Material, readonly max: number, readonly naeher: { value: number }) {
    this.g.setIndex(form.index); for (const k of ['position', 'normal', 'uv']) if (form.attributes[k]) this.g.setAttribute(k, form.attributes[k]);
    this.at = [new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), new THREE.InstancedBufferAttribute(new Int16Array(max * 4), 4, true), new THREE.InstancedBufferAttribute(new Uint8Array(max * 4), 4, true), new THREE.InstancedBufferAttribute(new Uint8Array(max * 4), 4)];
    ['iLage', 'iDreh', 'iArt', 'iForm'].forEach((k, i) => { this.at[i].setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, this.at[i]); });
    this.netz = new THREE.Mesh(this.g, material); this.netz.frustumCulled = false; this.netz.receiveShadow = true; this.g.instanceCount = 1; // eine Instanz der Größe 0: so wird das Programm schon beim Laden übersetzt
  }
  /** passt nicht alles hinein, endet alles früher – gleichmäßig in jede Richtung, statt dass hinten ganze Wände kahl bleiben */
  fuellen(l: { p: Pack; d: number }[], sofort: boolean) {
    const zahl = (g: number) => { let n = 0; for (const { p, d } of l) if (d < p.weit * g) n += Stapel.sichtbar(p, d / g); return n; };
    let nah = Math.min(1, this.soll); if (zahl(nah) > this.max) while (nah > 0.12 && zahl(nah *= 0.9) > this.max); else while (nah < 1 && zahl(Math.min(1, nah / 0.9)) <= this.max) nah = Math.min(1, nah / 0.9);
    this.soll = nah; if (sofort) this.naeher.value = nah; this.n = 0; for (const { p, d } of l) if (d < p.weit * nah) this.dazu(p, d / nah); this.fertig();
  }
  /** Sichtweite fällt innerhalb des Packs: so viele vom Anfang sind aus dieser Entfernung noch zu sehen */
  static sichtbar(p: Pack, d: number) { let lo = 0, hi = p.n; const g = (d / WEIT) * 255; while (lo < hi) { const m = (lo + hi) >> 1; if (p.art[m * 4 + 3] > g) lo = m + 1; else hi = m; } return lo; }
  dazu(p: Pack, d: number) {
    const k = Math.min(Stapel.sichtbar(p, d), this.max - this.n); if (k <= 0) return; const o = this.n * 4, e = k * 4;
    [p.lage, p.dreh, p.art, p.form].forEach((q, i) => (this.at[i].array as Float32Array).set(q.subarray(0, e), o)); this.n += k;
  }
  fertig() { for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.g.instanceCount = this.n; this.netz.visible = this.n > 0; }
  get zahl() { return this.n; }
}
/** Rohrstücke, dicke zuerst: dünne Triebe sieht man nur aus der Nähe */
export interface StrangPack { x: number; y: number; z: number; r: number; n: number; a: Float32Array }
const STRANG_WEIT = (r: number) => Math.min(42, 5 + r * 1700);
export function* strangPacks(s: number[], k: number): Generator<void, StrangPack[]> {
  const teile = new Map<number, number[]>(), aus: StrangPack[] = [];
  for (let i = 0; i < s.length / 8; i++) { const n = Math.floor(s[i * 8] / k) * 1e6 + Math.floor(s[i * 8 + 2] / k) * 1e3 + Math.floor(s[i * 8 + 1] / k), t = teile.get(n); if (t) t.push(i); else teile.set(n, [i]); }
  for (const f of teile.values()) {
    f.sort((p, q) => s[q * 8 + 3] - s[p * 8 + 3]); const a = new Float32Array(f.length * 8); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    f.forEach((i, j) => { for (let q = 0; q < 8; q++) a[j * 8 + q] = s[i * 8 + q]; x0 = Math.min(x0, s[i * 8]); x1 = Math.max(x1, s[i * 8]); y0 = Math.min(y0, s[i * 8 + 1]); y1 = Math.max(y1, s[i * 8 + 1]); z0 = Math.min(z0, s[i * 8 + 2]); z1 = Math.max(z1, s[i * 8 + 2]); });
    aus.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.3, n: f.length, a }); yield;
  }
  return aus;
}
export class Strangstapel {
  readonly netz: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private b: THREE.InstancedInterleavedBuffer; private n = 0;
  constructor(readonly max: number) {
    const z = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true); z.translate(0, 0.5, 0); this.g.setIndex(z.index); this.g.setAttribute('position', z.attributes.position); this.g.setAttribute('normal', z.attributes.normal);
    this.b = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 8), 8); this.b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.b, 4, 0)); this.g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.b, 4, 4));
    this.netz = new THREE.Mesh(this.g, strangMaterial()); this.netz.frustumCulled = false; this.netz.receiveShadow = true; this.g.instanceCount = 1;
  }
  leeren() { this.n = 0; }
  dazu(p: StrangPack, d: number) { let lo = 0, hi = p.n; while (lo < hi) { const m = (lo + hi) >> 1; if (STRANG_WEIT(p.a[m * 8 + 3]) > d) lo = m + 1; else hi = m; } const k = Math.min(lo, this.max - this.n); if (k <= 0) return; (this.b.array as Float32Array).set(p.a.subarray(0, k * 8), this.n * 8); this.n += k; }
  fertig() { this.b.clearUpdateRanges(); this.b.addUpdateRange(0, this.n * 8); this.b.needsUpdate = true; this.g.instanceCount = this.n; this.netz.visible = this.n > 0; }
}
