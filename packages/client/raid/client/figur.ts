// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/figur.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Spielfigur: Bro-Skin aus dem Spind (GLB), gewatschelt statt animiert, bis die Tripo-Rigs da sind.
import * as THREE from 'three';
import { rutschPose } from './rutschbild.ts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelettKlon } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ARTEN, DINGE, type Art } from '../../../raid-kern/src/kampf.ts';
import { waffeGebacken, waffeTripo } from './dinge.ts';
import { STUFEN } from '../../../raid-kern/src/seltenheit.ts';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Object3D>>();
export const GROESSE = 1.6;

function laden(skin: string) {
  if (!cache.has(skin)) cache.set(skin, lader.loadAsync(`modelle/${skin}.glb`).then((g) => {
    const m = g.scene;
    const box = new THREE.Box3().setFromObject(m);
    const s = GROESSE / (box.max.y - box.min.y);
    m.scale.setScalar(s);
    m.position.y = -box.min.y * s;
    m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    m.userData.armFarbe = flossenFarbe(m);
    return m;
  }));
  return cache.get(skin)!;
}

/** 12.12. abends: Fernfassung je Skin (werkzeug/figur_fern.mjs, ~1.500 statt 10.000 Dreiecke, ohne Textur und Skelett) – gleiche
 *  Lage wie das volle Modell; das Material kommt von der Figur */
const fernCache = new Map<string, Promise<THREE.Object3D | null>>();
function fernLaden(skin: string) {
  if (!fernCache.has(skin)) fernCache.set(skin, Promise.all([laden(skin), lader.loadAsync(`modelle/${skin}_fern.glb`)]).then(([m, g]) => {
    const f = g.scene;
    f.scale.copy(m.scale); f.position.copy(m.position); f.rotation.copy(m.rotation);
    return f;
  }).catch(() => null));
  return fernCache.get(skin)!;
}

/** Gleitschirm (12.12. spät, Robin „Flug-Animation komisch“: der umgebaute Kart-Gleiter sah von unten aus wie ein Maul mit Zähnen).
 *  Gebaut statt geladen: gewölbte Kappe (Bogen ±52°, 3,6 m Spannweite, elliptischer Grundriss) mit Profil (oben gewölbt, unten flach),
 *  21 Zellen in zwei Farben, Rippen dunkler, offene Eintrittskante; 16 Leinen zu zwei Tragegurten an den Schultern. Vorn = +z. */
let gleiterVorlage: Promise<THREE.Group> | null = null;
function gleiterLaden() {
  gleiterVorlage ??= Promise.resolve(gleiterBauen());
  return gleiterVorlage;
}
function gleiterBauen(): THREE.Group {
  const SPANN = 3.6, TIEFE = 1.15, BOGEN = 0.9, HOCH = 1.45, NU = 42, NV = 12, ZELLEN = 21;
  const R = SPANN / 2 / Math.sin(BOGEN);
  const farbeA = new THREE.Color(0xe8572a), farbeB = new THREE.Color(0xf3ede2), rippe = 0.72;
  // Punkt auf der Kappe: u −1..1 (Spannweite), v 0..1 (vorn → hinten), seite +1 oben / −1 unten
  const punkt = (u: number, v: number, seite: number) => {
    const c = TIEFE * Math.sqrt(Math.max(0.05, 1 - 0.8 * u * u));
    const th = u * BOGEN;
    const dick = c * 0.14 * (2.97 * Math.sqrt(v) - 1.26 * v - 3.52 * v * v + 2.84 * v ** 3 - 1.0 * v ** 4);
    const off = seite > 0 ? dick * 0.75 : -dick * 0.25 * (v < 0.08 ? 0 : 1);
    const r = R + off, y = HOCH + r * Math.cos(th) - R, x = r * Math.sin(th);
    const z = (0.3 - v) * c - (1 - Math.cos(th)) * 0.12; // Enden etwas zurückgepfeilt
    return new THREE.Vector3(x, y, z);
  };
  // je Viereck eine Farbe (nicht je Ecke, sonst verlaufen die Bahnen ineinander): 4 Vierecke je Zelle, das erste ist die Rippe
  const pos: number[] = [], col: number[] = [];
  const NUZ = ZELLEN * 4;
  for (const seite of [1, -1]) for (let j = 0; j < NV; j++) for (let i = 0; i < NUZ; i++) {
    const u0 = (i / NUZ) * 2 - 1, u1 = ((i + 1) / NUZ) * 2 - 1, v0 = j / NV, v1 = (j + 1) / NV;
    const p00 = punkt(u0, v0, seite), p10 = punkt(u1, v0, seite), p01 = punkt(u0, v1, seite), p11 = punkt(u1, v1, seite);
    const tri = seite > 0 ? [p00, p01, p10, p10, p01, p11] : [p00, p10, p01, p10, p11, p01];
    for (const q of tri) pos.push(q.x, q.y, q.z);
    const zelle = Math.floor(i / 4), grund = (zelle % 4 === 1 || zelle % 4 === 2) ? farbeB : farbeA;
    const k = (seite > 0 ? 1 : 0.6) * (i % 4 === 0 ? rippe : 1) * (0.9 + 0.1 * Math.sin(((v0 + v1) / 2) * Math.PI));
    for (let n = 0; n < 6; n++) col.push(grund.r * k, grund.g * k, grund.b * k);
  }
  void NU;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const kappe = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
  kappe.castShadow = true;
  // Leinen: je Seite 8 Ansatzpunkte unten (4 Spannweiten × vorn/hinten) zum Tragegurt an der Schulter
  const lp: number[] = [];
  for (const s of [-1, 1]) {
    const gurt = new THREE.Vector3(s * 0.28, -0.55, 0.02);
    for (const u of [0.15, 0.4, 0.65, 0.88]) for (const v of [0.12, 0.55]) {
      const p = punkt(s * u, v, -1);
      lp.push(gurt.x, gurt.y, gurt.z, p.x, p.y, p.z);
    }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const leinen = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x3a3530, transparent: true, opacity: 0.75 }));
  const h = new THREE.Group(); h.add(kappe, leinen);
  return h;
}

/** Farbe der rechten Flosse/des Arms aus der Textur: die 60 äußersten Punkte (−x) auf Höhe 0,5–0,8 m, das obere Viertel nach Helligkeit
 *  (Mittelwert und Median machten die gefleckte Kuh grau; Flecken sind die Ausnahme, nicht der Grundton) */
function flossenFarbe(m: THREE.Object3D) {
  m.updateMatrixWorld(true);
  const v = new THREE.Vector3(), kand: { x: number; mesh: THREE.Mesh; i: number }[] = [];
  m.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); if (v.y > 0.5 && v.y < 0.8) kand.push({ x: v.x, mesh, i }); }
  });
  kand.sort((a, b) => a.x - b.x);
  const farben: THREE.Color[] = [];
  const leinwand = document.createElement('canvas'), ctx = leinwand.getContext('2d', { willReadFrequently: true });
  for (const k of kand.slice(0, 60)) {
    const mat = k.mesh.material as THREE.MeshStandardMaterial, uv = k.mesh.geometry.attributes.uv, bild = mat.map?.image as CanvasImageSource & { width: number; height: number } | undefined;
    let c = mat.color.clone();
    if (bild && uv && ctx) {
      if (leinwand.width !== bild.width) { leinwand.width = bild.width; leinwand.height = bild.height; ctx.drawImage(bild, 0, 0); }
      const px = ctx.getImageData(Math.min(bild.width - 1, Math.max(0, Math.floor(uv.getX(k.i) * bild.width))), Math.min(bild.height - 1, Math.max(0, Math.floor(uv.getY(k.i) * bild.height))), 1, 1).data;
      c = new THREE.Color().setRGB(px[0] / 255, px[1] / 255, px[2] / 255, THREE.SRGBColorSpace).multiply(mat.color);
    }
    farben.push(c);
  }
  farben.sort((a, b) => a.r + a.g + a.b - (b.r + b.g + b.b));
  return farben.length ? farben[Math.floor(farben.length * 0.75)].multiplyScalar(0.85) : new THREE.Color(0.2, 0.2, 0.25); // 0,85: Textur hat eingebackene Schattierung, der glatte Arm wirkte sonst heller als der Körper
}

export class Figur {
  readonly wurzel = new THREE.Group();
  private koerper = new THREE.Group();
  private phase = 0;
  private richtung = 0;
  geladen = false;

  /** Waffe in der rechten Flosse */
  private hand = new THREE.Group();
  /** Arm von der Schulter zur Hand (die Modelle haben kein Armskelett): nur beim Zielen und Schlagen sichtbar,
   *  damit die Waffe nicht frei neben dem Kopf schwebt; Farbe aus der Flossentextur des Skins */
  private arm = new THREE.Group();
  /** zweiter Arm (linke Flosse) zum Vorderschaft bzw. an den Pistolengriff – 12.12. Nacht, Robin: Waffen „fliegen vor den Charakteren“ */
  private arm2 = new THREE.Group();
  private armMat = new THREE.MeshStandardMaterial({ color: 0x333344, roughness: 0.85 });
  private waffeArt: Art = 'faust';
  private schlag = 0;
  /** Treffer-Zucken: 0..1, klingt in ~0,3 s ab */
  private zuck = 0;
  private zielt = 0;
  liegt = false;
  /** 22.12.: umgehauen – kriecht auf dem Bauch */
  /** 22.12.: rutscht auf dem Bauch (rutschbild.ts); im Sprung daraus steigt/fällt er mit rutschVz */
  rutscht = false; rutschVz = 0; private rutschK = 0; private rutschZeit = 0;
  kriecht = false; private kriechPhase = 0; private warKriechend = false;
  private get amBoden() { return this.liegt || this.kriecht; }
  /** Absprung: 0 Boden, 1 Fall (Bauchlage), 2 Gleiter offen */
  luft = 0;
  /** im Auto: tiefer gesetzt, aufrecht, kein Watscheln */
  sitzt = false;
  private warSitzend = false;
  private gleiter: THREE.Object3D | null = null;
  private gleiterAuf = 0;
  private schraeg = 0;
  /** Uniforms der Flossen-Drehung (alle Teilmeshes dieser Figur teilen sie) */
  private flosse = { uHeb: { value: 0 }, uKoerper: { value: new THREE.Matrix4() }, uKoerperInv: { value: new THREE.Matrix4() }, uArmDreh: { value: new THREE.Matrix4() }, uHeb2: { value: 0 }, uArmDreh2: { value: new THREE.Matrix4() } };
  private heb = 0;
  private heb2 = 0;
  /** 12.12. Nacht (Robin: Waffen sehen simpel aus; Machetenhieb aus der Spielkamera kaum zu sehen – der eigentliche Hieb dauert
   *  ~0,07 s, zwei Bilder): helle Wischspur entlang der Klinge über die letzten 0,14 s, blendet aus, nur Machete */
  private spurPunkte: { b: THREE.Vector3; s: THREE.Vector3; alter: number }[] = [];
  private spurGeo = new THREE.BufferGeometry();
  private spur = new THREE.Mesh(this.spurGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));

  private nahK: THREE.Object3D | null = null;
  private fernK: THREE.Object3D | null = null;
  private fernAn = false;
  private fernLaedt = false;
  /** weit weg: vereinfachtes Modell zeigen (lädt beim ersten Mal nach) */
  fern(an: boolean) {
    if (an === this.fernAn) return;
    this.fernAn = an;
    if (an && !this.fernLaedt) {
      this.fernLaedt = true;
      void fernLaden(this.skin).then((f) => {
        if (!f) return;
        const k = skelettKlon(f);
        let mat: THREE.Material | null = null, tiefe: THREE.Material | undefined;
        const nachMat = () => this.nahK?.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && !mat) { mat = me.material as THREE.Material; tiefe = me.customDepthMaterial; } });
        nachMat();
        const setzen = () => k.traverse((o) => { const me = o as THREE.Mesh; if (!me.isMesh) return; if (mat) me.material = mat; me.customDepthMaterial = tiefe; me.castShadow = true; me.receiveShadow = true; });
        setzen();
        this.fernK = k; this.koerper.add(k);
        if (!mat) this.fernMat = () => { nachMat(); setzen(); };
        this.sichtbarkeit();
      });
    }
    this.sichtbarkeit();
  }
  private fernMat: (() => void) | null = null;
  private sichtbarkeit() {
    const fern = this.fernAn && !!this.fernK;
    if (this.nahK) this.nahK.visible = !fern;
    if (this.fernK) this.fernK.visible = fern;
  }

  /** 20.12.: Schutzweste am Körper – Hülle, die sich an den Rumpf des geladenen Skins anschmiegt (Querschnitte aus den Modellpunkten) */
  private westeG: THREE.Group | null = null;
  private westeAn = false;
  /** 20.12.: zweite Fernwaffe schräg auf dem Rücken (Lauf nach oben, über die rechte Schulter) – Tiefe aus westeBauen */
  private rueckenG = new THREE.Group(); private rueckenArt = 0; private rueckenStufe = 0; private rueckenTiefe = 0.3;
  ruecken(nr: number, stufe = 0) {
    if (nr === this.rueckenArt && stufe === this.rueckenStufe) return;
    this.rueckenArt = nr; this.rueckenStufe = stufe;
    const innen = this.rueckenG.children[0] as THREE.Group; innen.clear();
    const art = ARTEN[nr];
    if (!nr || !art || art === 'faust') return;
    // Mitte der Waffe (Box) auf den Haltepunkt – sonst hing der lange Werfer vom Boden bis über den Kopf (runde27/ruecken)
    const mitte = (w: THREE.Object3D) => { w.position.set(0, 0, 0); w.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(w); if (!b.isEmpty()) w.position.copy(b.getCenter(new THREE.Vector3()).negate()); };
    const gb = waffeGebacken(art, 1.6); this.stufeFaerben(gb, stufe); mitte(gb); innen.add(gb);
    void waffeTripo(art, 1.6).then((w) => { if (w && this.rueckenArt === nr && this.rueckenStufe === stufe) { this.stufeFaerben(w, stufe); mitte(w); innen.clear(); innen.add(w); } });
  }
  weste(an: boolean) { if (an === this.westeAn) return; this.westeAn = an; if (this.westeG) this.westeG.visible = an; }
  private westeBauen(k: THREE.Object3D) {
    this.koerper.updateMatrixWorld(true);
    const inv = this.koerper.matrixWorld.clone().invert(), v = new THREE.Vector3(), mw = new THREE.Matrix4();
    const N = 8, y0 = 0.34, y1 = 0.76, vorn = new Array(N).fill(0), hinten = new Array(N).fill(0), seite = new Array(N).fill(0);
    k.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      const p = me.geometry.attributes.position as THREE.BufferAttribute; mw.multiplyMatrices(inv, me.matrixWorld);
      for (let i = 0; i < p.count; i += 2) {
        v.fromBufferAttribute(p, i).applyMatrix4(mw);
        const s = Math.round(((v.y - y0) / (y1 - y0)) * (N - 1)); if (s < 0 || s >= N) continue;
        if (Math.abs(v.x) < 0.1) { if (v.z > 0) vorn[s] = Math.max(vorn[s], v.z); else hinten[s] = Math.max(hinten[s], -v.z); }
        if (Math.abs(v.z) < 0.1) seite[s] = Math.max(seite[s], Math.abs(v.x));
      }
    });
    { const h = Math.max(...hinten.slice(2, 6)); if (h > 0.05) { this.rueckenTiefe = h + 0.05; this.rueckenG.position.z = -this.rueckenTiefe; } } // Rückenholster anliegen
    if (vorn.some((r) => r < 0.05)) return; // Skin ohne Rumpf in dieser Höhe – keine Weste
    const M = 32, pos: number[] = [], idx: number[] = [];
    const ring = (s: number, dazu: number) => { for (let j = 0; j <= M; j++) { const a = (j / M) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const rx = Math.min(seite[s], Math.max(vorn[s], hinten[s]) * 1.05) + dazu, rz = (c > 0 ? vorn[s] : hinten[s]) + dazu;
      // oberster Ring: vorn V-Ausschnitt (bis 0,1 m tiefer in der Mitte), sonst wirkte die Hülle wie ein Ringelpulli
      const v = s === N - 1 ? 0.1 * Math.max(0, c) ** 6 : s === N - 2 ? 0.04 * Math.max(0, c) ** 6 : 0;
      pos.push(sn * rx, y0 + (s / (N - 1)) * (y1 - y0) - v, c * rz); } };
    for (let s = 0; s < N; s++) ring(s, 0.022);
    for (let s = 0; s < N - 1; s++) for (let j = 0; j < M; j++) { const a = s * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const g = new THREE.Group();
    const huelle = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x2b3f66, roughness: 0.8, side: THREE.DoubleSide })); huelle.castShadow = true;
    // Reflexstreifen: zwei schmale Bänder etwas außerhalb der Hülle
    const band = (s: number) => { const bp: number[] = [], bi: number[] = []; const h = 0.018;
      for (let j = 0; j <= M; j++) { const a = (j / M) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const rx = Math.min(seite[s], Math.max(vorn[s], hinten[s]) * 1.05) + 0.028, rz = (c > 0 ? vorn[s] : hinten[s]) + 0.028, y = y0 + (s / (N - 1)) * (y1 - y0);
        bp.push(sn * rx, y - h, c * rz, sn * rx, y + h, c * rz); }
      for (let j = 0; j < M; j++) bi.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3);
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals();
      return new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide })); };
    g.add(huelle, band(1), band(4));
    g.visible = this.westeAn; this.westeG = g; this.koerper.add(g);
  }

  constructor(private skin = 'kuh') {
    this.wurzel.add(this.koerper);
    this.koerper.add(this.hand);
    { const innen = new THREE.Group(); innen.rotation.x = -Math.PI / 2; innen.scale.setScalar(0.6);
      this.rueckenG.add(innen); this.rueckenG.rotation.z = -0.62; this.rueckenG.position.set(0, 0.6, -this.rueckenTiefe); this.koerper.add(this.rueckenG); }
    const SN = 16;
    this.spurGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 2 * 3), 3));
    this.spurGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SN * 2 * 4), 4));
    const si: number[] = []; for (let i = 0; i < SN - 1; i++) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.spurGeo.setIndex(si);
    this.spur.frustumCulled = false; this.spur.visible = false; this.spur.renderOrder = 5;
    this.wurzel.add(this.spur);
    const roehre = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1, 10, 1, true).translate(0, 0.5, 0), this.armMat);
    const faust = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this.armMat);
    roehre.castShadow = faust.castShadow = true; roehre.name = 'roehre'; faust.name = 'faust';
    this.arm.add(roehre, faust); this.arm.visible = false; this.koerper.add(this.arm);
    const roehre2 = roehre.clone(), faust2 = faust.clone();
    this.arm2.add(roehre2, faust2); this.arm2.visible = false; this.koerper.add(this.arm2);
    laden(skin).then((m) => {
      const k = skelettKlon(m);
      // Flosse als Pseudo-Knochen: Punkte rechts außen unterhalb der Schulter (Körperraum x < −0,34, y < 0,8) drehen beim Zielen/
      // Schlagen um die Schulter in Armrichtung – sonst hängt die Modellflosse weiter herab und man sieht drei Arme (11.12.)
      k.traverse((o) => {
        const me = o as THREE.Mesh; if (!me.isMesh) return;
        const mat = (me.material as THREE.MeshStandardMaterial).clone();
        const heben = (sh: THREE.WebGLProgramParametersWithUniforms) => {
          Object.assign(sh.uniforms, this.flosse);
          sh.vertexShader = 'uniform float uHeb; uniform mat4 uKoerper; uniform mat4 uKoerperInv; uniform mat4 uArmDreh; uniform float uHeb2; uniform mat4 uArmDreh2;' + String.fromCharCode(10) + sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
          if (uHeb > 0.0 || uHeb2 > 0.0) {
            vec4 fk = uKoerperInv * modelMatrix * vec4(transformed, 1.0);
            float fy = smoothstep(0.3, 0.38, fk.y) * (1.0 - smoothstep(0.72, 0.84, fk.y)); // nicht die Füße
            float wf = uHeb * smoothstep(-0.32, -0.42, fk.x) * fy;
            float wf2 = uHeb2 * smoothstep(0.32, 0.42, fk.x) * fy; // linke Flosse (12.12.)
            if (wf > 0.0) { fk = mix(fk, uArmDreh * fk, wf); transformed = (inverse(modelMatrix) * uKoerper * fk).xyz; }
            else if (wf2 > 0.0) { fk = mix(fk, uArmDreh2 * fk, wf2); transformed = (inverse(modelMatrix) * uKoerper * fk).xyz; }
          }`);
        };
        mat.onBeforeCompile = heben;
        me.material = mat;
        // Schatten mit derselben Drehung (sonst wirft die Flosse weiter einen hängenden Schatten)
        const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        tiefe.onBeforeCompile = heben;
        me.customDepthMaterial = tiefe;
      });
      this.koerper.add(k); this.armMat.color.copy(m.userData.armFarbe); this.geladen = true; this.westeBauen(k);
      this.nahK = k; if (this.fernMat) { this.fernMat(); this.fernMat = null; } this.sichtbarkeit();
    });
  }

  /** Waffe nach Art-Nummer (aus den Zustandsbits) */
  /** 20.12. (BR: Seltenheit sichtbar wie bei Fortnite): Waffe in der Hand bekommt einen Schimmer in der Stufenfarbe – Materialien
   *  werden je (Material, Stufe) einmal geklont, Grundfarbe 22–40 % zur Stufenfarbe gezogen, dazu schwaches Eigenleuchten */
  private static stufenMat = new Map<string, THREE.Material>();
  private waffeStufe = 0;
  private stufeFaerben(o: THREE.Object3D, stufe: number) {
    if (stufe <= 0) return;
    const farbe = new THREE.Color(STUFEN[Math.min(stufe, STUFEN.length - 1)].farbe), anteil = [0, 0.22, 0.28, 0.34, 0.4][Math.min(stufe, 4)];
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      const tausch = (mat: THREE.Material) => {
        if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;
        const k = mat.uuid + ':' + stufe;
        let n = Figur.stufenMat.get(k) as THREE.MeshStandardMaterial | undefined;
        if (!n) { n = mat.clone(); n.onBeforeCompile = mat.onBeforeCompile; n.customProgramCacheKey = mat.customProgramCacheKey; n.color.lerp(farbe, anteil); n.emissive = farbe.clone(); n.emissiveIntensity = 0.06 + 0.05 * stufe; if (stufe >= 4) { n.metalness = Math.max(n.metalness, 0.75); n.roughness = Math.min(n.roughness, 0.35); } Figur.stufenMat.set(k, n); }
        return n;
      };
      m.material = Array.isArray(m.material) ? m.material.map(tausch) : tausch(m.material);
    });
  }

  /** 20.12.: Raketenwerfer – Sprengkopf vorn im Rohr nur, solange eine Rakete im Magazin ist */
  private kopf: THREE.Object3D | null = null; private kopfDa = true;
  geladen1(an: boolean) { this.kopfDa = an; if (this.kopf) this.kopf.visible = an; }
  waffe(nr: number, stufe = 0) {
    const art = ARTEN[nr] ?? 'faust';
    if (art === this.waffeArt && stufe === this.waffeStufe) return;
    if (art === this.waffeArt) { this.waffeStufe = stufe; this.waffeArt = 'faust'; this.waffeGesetzt = false; } // nur die Stufe hat gewechselt: neu bauen, ohne Zieh-Bewegung
    this.waffeStufe = stufe;
    if (this.waffeGesetzt) this.zieh = 1; // 20.12.: Waffe ziehen (nicht beim ersten Setzen)
    this.waffeGesetzt = true;
    this.waffeArt = art;
    this.hand.clear(); this.muendungL = null; this.trommel = null; this.trommelZiel = 0; this.hahn = null; this.kopf = null;
    if (art !== 'faust') {
      const gb = waffeGebacken(art, 1.6); this.stufeFaerben(gb, stufe); this.hand.add(gb); this.muendungMessen(); this.trommel = gb.userData.trommel ?? null; this.hahn = gb.userData.hahn ?? null; this.kopf = gb.userData.kopf ?? null; if (this.kopf) this.kopf.visible = this.kopfDa;
      // Tripo-Modell (falls vorhanden) ersetzt die gebaute Waffe, sobald es geladen ist – nur wenn die Figur sie noch hält
      void waffeTripo(art, 1.6).then((w) => { if (w && this.waffeArt === art && this.waffeStufe === stufe) { this.stufeFaerben(w, stufe); this.hand.clear(); this.hand.add(w); this.muendungMessen(); } });
    }
  }
  /** 12.12.: Mündung im Raum der Hand = Vorderkante (größtes z) der Waffen-Box, etwas über der Mitte (Lauf liegt oben) */
  private muendungL: THREE.Vector3 | null = null;
  private muendungMessen() {
    const box = new THREE.Box3(), inv = new THREE.Matrix4();
    this.hand.updateWorldMatrix(true, true); inv.copy(this.hand.matrixWorld).invert();
    this.hand.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry; if (!g.boundingBox) g.computeBoundingBox();
      box.union(g.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
    });
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), gr = box.getSize(new THREE.Vector3());
    this.muendungL = new THREE.Vector3(c.x, c.y + gr.y * 0.2, box.max.z);
  }
  /** Mündung in Spielkoordinaten (x Ost, y Nord, z Höhe) oder null (keine Feuerwaffe/noch nicht gemessen) */
  muendung(): [number, number, number] | null {
    if (!this.muendungL) return null;
    this.hand.updateWorldMatrix(true, false);
    const v = this.muendungL.clone().applyMatrix4(this.hand.matrixWorld);
    return [v.x, -v.z, v.y];
  }
  schlagen() { this.schlag = 0.28; }
  /** Rückstoß beim Schuss */
  /** 22.12. (Robin: „schüsse kommen nicht aus der waffe“): beim Schuss ohne Zielen hing die Waffe weiter an der Seite. Jetzt steht die Figur
   *  sofort in Schussrichtung (rad, 0 = Norden), hebt die Waffe in den Anschlag und hält sie dort noch kurz; ohne Richtung nur der Rückstoß (so ruft es das Battle Royale auf) */
  private anschlag = 0; private anschlagW = 0;
  get imAnschlag() { return this.anschlag > 0; }
  schiessen(w?: number) { if (w !== undefined) { this.anschlag = 0.7; this.anschlagW = w; if (!this.sitzt) this.richtung = Math.PI - w; } this.schlag = -0.12; if (this.trommel) this.trommelZiel -= Math.PI / 3; this.hahnT = 0; }
  /** Revolverhahn (19.12. Abend): schnellt beim Schuss nach vorn (+0,55 rad) und wird in ~0,3 s wieder gespannt */
  private hahn: THREE.Object3D | null = null;
  private hahnT = 9;
  /** Revolvertrommel der gehaltenen Waffe: dreht je Schuss um eine Kammer (60°) weiter, schnell eingeschwungen */
  private trommel: THREE.Object3D | null = null;
  private trommelZiel = 0;
  /** 19.12. Abend (Robin: BR-Gefühl): Nachladen sichtbar – Waffe vor die Brust, auf die Seite gekippt, linke Flosse am Magazin, am Ende zurückschnappen */
  laedt = false;
  private ladeK = 0; private ladeZeit = 0; private ladeVorher = false;
  /** 20.12.: Rucke beim Nachladen im Takt der Geräusche (klang.nachladen): [Anteil der Ladedauer, hoch (m), zurück (m)] */
  /** 20.12.: Ziehen nach dem Waffenwechsel – 1 → 0 über 0,32 s, Waffe kommt von unten hoch und schnappt in die Lage */
  private zieh = 0; private waffeGesetzt = false;
  private ladeRucke: [number, number, number][] = []; private ladeDauer = 1.5;
  /** 20.12.: Weltlage der Waffenhand (fürs fallende Magazin) */
  handLage(ziel: THREE.Vector3) { return this.hand.getWorldPosition(ziel); }
  ladeStart(art: string, dauer: number, fehlend = 6) {
    const n = Math.max(1, Math.min(8, Math.round(fehlend)));
    this.ladeDauer = Math.max(0.3, dauer);
    const R: Record<string, [number, number, number][]> = {
      pistole: [[0.55, 0.05, 0], [0.8, 0, 0.06]],
      mp: [[0.5, 0.06, 0], [0.78, 0, 0.07]],
      sturm: [[0.48, 0.07, 0], [0.56, 0.03, 0], [0.8, 0, 0.08]],
      revolver: [[0.02, -0.03, 0], ...Array.from({ length: n }, (_, i): [number, number, number] => [0.25 + i * (0.6 / Math.max(n, 3)), 0.015, 0]), [0.92, 0.05, 0]],
      schrot: [...Array.from({ length: n }, (_, i): [number, number, number] => [0.06 + i * (0.72 / Math.max(n, 3)), 0.025, 0]), [0.82, 0, 0.08], [0.9, 0, -0.07]],
      gewehr: [[0.02, 0, 0.05], ...Array.from({ length: Math.min(n, 5) }, (_, i): [number, number, number] => [0.3 + i * (0.4 / Math.max(Math.min(n, 5), 3)), 0.015, 0]), [0.82, 0, 0.06], [0.92, 0, -0.05]],
    };
    this.ladeRucke = R[art] ?? R.pistole;
  }
  zielen(an: boolean) { this.zielt = an ? 1 : 0; }

  /** x Ost, y Nord, z Höhe; blick 0 = Norden; tempo in m/s */
  /** gebissen/getroffen: kurz nach hinten zucken und einsacken */
  zucken() { this.zuck = 1; }

  private spurAktualisieren(dt: number) {
    const LEBEN = 0.14, SN = 16;
    for (const q of this.spurPunkte) q.alter += dt;
    this.spurPunkte = this.spurPunkte.filter((q) => q.alter < LEBEN);
    if (this.waffeArt === 'machete' && this.schlag > 0 && !this.amBoden) {
      this.wurzel.updateMatrixWorld(true);
      const zuW = (zz: number) => this.wurzel.worldToLocal(this.hand.localToWorld(new THREE.Vector3(0, 0, zz)));
      this.spurPunkte.unshift({ b: zuW(0.3), s: zuW(0.92), alter: 0 });
      if (this.spurPunkte.length > SN) this.spurPunkte.length = SN;
    }
    const n = this.spurPunkte.length;
    this.spur.visible = n >= 2;
    if (n < 2) return;
    const pos = this.spurGeo.getAttribute('position') as THREE.BufferAttribute, col = this.spurGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < SN; i++) {
      const q = this.spurPunkte[Math.min(i, n - 1)];
      // weiche Vorderkante (sonst stand die neueste Klingenlage als harter weißer Stab im Bild), Maximum kurz dahinter
      const a = i < n ? 0.75 * (1 - q.alter / LEBEN) * Math.sin(Math.PI * Math.min(1, (i + 0.35) / n)) : 0;
      pos.setXYZ(i * 2, q.b.x, q.b.y, q.b.z); pos.setXYZ(i * 2 + 1, q.s.x, q.s.y, q.s.z);
      col.setXYZW(i * 2, 0.5 * a, 0.55 * a, 0.6 * a, 0.0); col.setXYZW(i * 2 + 1, 0.95 * a, 0.97 * a, 1.0 * a, a);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }

  setzen(x: number, y: number, z: number, blick: number, tempo: number, dt: number, amBoden: boolean) {
    this.wurzel.position.set(x, z, -y);
    // Figur dreht sich weich in die Blickrichtung (Modell schaut nach +z, Norden ist -z)
    let d = (Math.PI - (this.anschlag > 0.45 && !this.sitzt ? this.anschlagW : blick)) - this.richtung;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.richtung += d * Math.min(1, dt * 12);
    this.wurzel.rotation.y = this.richtung;
    const t = Math.min(1, tempo / 4);
    this.phase += dt * (6 + tempo * 1.6) * (t > 0.05 ? 1 : 0);
    this.koerper.rotation.z = Math.sin(this.phase) * 0.14 * t;
    this.koerper.rotation.x = 0.12 * Math.min(1, tempo / 7);
    this.koerper.position.y = Math.abs(Math.sin(this.phase)) * 0.09 * t + (amBoden ? 0 : 0.05);
    // Hand: Waffe seitlich tragen, beim Zielen vor die Brust, beim Schlag nach vorn schwingen
    const fern = DINGE[this.waffeArt].typ === 'fern';
    if (this.anschlag > 0) this.anschlag = Math.max(0, this.anschlag - dt);
    const zt = Math.max(this.zielt, fern ? Math.min(1, this.anschlag / 0.2) : 0);
    // Zielen mit Fernwaffe: Arm gestreckt nach vorn auf Augenhöhe, damit die Waffe neben dem Kopf zu sehen ist
    // 12.12. Nacht (Robin: Waffen fliegen vor den Figuren): in Ruhe sitzt der Griff an der Spitze der hängenden Flosse
    // (Messung flossen.cjs ~(−0,55 | 0,42)), Lauf/Klinge schräg nach vorn unten; vorher 0,3 m darüber frei neben dem Bauch.
    // Zielen: Langwaffe mit dem Kolben an der Schulter, etwas tiefer und näher am Körper; die linke Flosse fasst nach (arm2)
    const lang = this.waffeArt === 'schrot' || this.waffeArt === 'gewehr' || this.waffeArt === 'sturm' || this.waffeArt === 'mp' || this.waffeArt === 'werfer';
    const ruhe = { x: -0.56, y: 0.44, z: 0.1, rx: lang ? -0.38 : fern ? 1.05 : 0.95 }; // Langwaffe in Ruhe schräg nach vorn oben (sonst steckt der Lauf im Pflaster)
    const ziel = fern ? { x: lang ? -0.5 : -0.56, y: lang ? 1.0 : 1.02, z: lang ? 0.45 : 0.62 } : { x: -0.36, y: 0.9, z: 0.42 }; // x so weit rechts, dass die Waffe aus der Schulterkamera neben dem Kopf bleibt
    this.hand.position.set(ruhe.x + (ziel.x - ruhe.x) * zt, ruhe.y + (ziel.y - ruhe.y) * zt, ruhe.z + (ziel.z - ruhe.z) * zt);
    // 20.12.: Langwaffe in Ruhe etwas nach außen gedreht – aus der Schulterkamera (von hinten) sah man sonst nur einen senkrechten Strich
    const aussen = lang ? -0.55 : 0; // Vergleich +0,55 / −0,55: `runde27/aussen_vergleich.jpg` (+ verschwindet hinter dem Körper)
    this.hand.rotation.set(ruhe.rx * (1 - zt), (zt ? 0.04 : 0) + aussen * (1 - zt), 0);
    this.koerper.rotation.y = 0;
    if (this.schlag > 0) {
      // Schwung in drei Abschnitten: ausholen (Waffe quer vor die linke Schulter, Oberkörper dreht ein), schnell flach nach
      // rechts vorn durchziehen (Oberkörper dreht mit und lehnt sich hinein), dann zurück in die Ruhelage
      const p = 1 - this.schlag / 0.28;
      const R = { rx: this.hand.rotation.x, rz: 0, x: this.hand.position.x, y: this.hand.position.y, z: this.hand.position.z, tw: 0, le: 0 };
      const A = { rx: -1.9, rz: -0.9, x: 0.12, y: 0.98, z: 0.1, tw: 0.45, le: -0.04 };
      const S = { rx: 0.05, rz: 1.35, x: -0.95, y: 1.2, z: 0.8, tw: -0.5, le: 0.12 }; // Rückhand nach rechts vorn: endet aus der Spielkamera rechts vom Kopf beim Fadenkreuz
      const mix = (u: typeof R, v: typeof R, t: number) => ({ rx: u.rx + (v.rx - u.rx) * t, rz: u.rz + (v.rz - u.rz) * t, x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t, z: u.z + (v.z - u.z) * t, tw: u.tw + (v.tw - u.tw) * t, le: u.le + (v.le - u.le) * t });
      const q = p < 0.3 ? mix(R, A, Math.sin((p / 0.3) * Math.PI / 2)) : p < 0.55 ? mix(A, S, 1 - (1 - (p - 0.3) / 0.25) ** 3) : mix(S, R, ((p - 0.55) / 0.45) ** 2 * (3 - 2 * ((p - 0.55) / 0.45)));
      this.hand.rotation.set(q.rx, 0, q.rz);
      this.hand.position.set(q.x, q.y, q.z);
      this.koerper.rotation.y = q.tw;
      this.koerper.rotation.x += q.le;
      this.schlag -= dt;
    } else if (this.schlag < 0) {
      this.hand.rotation.x = -0.25; this.hand.position.z -= 0.05;
      this.schlag = Math.min(0, this.schlag + dt);
    }
    if (this.trommel) { const r = this.trommel.rotation; r.z += (this.trommelZiel - r.z) * Math.min(1, dt * 22); }
    if (this.hahn) { this.hahnT += dt; const t = this.hahnT; this.hahn.rotation.x = t < 0.03 ? 0.55 * (t / 0.03) : t < 0.1 ? 0.55 : 0.55 * Math.max(0, 1 - (t - 0.1) / 0.22); }
    {
      const an = this.laedt && fern && !this.amBoden;
      if (this.ladeVorher && !this.laedt && fern && !this.amBoden) this.schlag = -0.09; // fertig: Waffe schnappt hoch (wie Rückstoß, kurz)
      this.ladeVorher = this.laedt;
      this.ladeK += ((an ? 1 : 0) - this.ladeK) * Math.min(1, dt * (an ? 9 : 14));
      this.ladeZeit = an ? this.ladeZeit + dt : 0;
      if (this.ladeK > 0.01) {
        const k = this.ladeK, w = Math.sin(this.ladeZeit * 10) * 0.06 * Math.min(1, this.ladeZeit * 3); // Rütteln am Magazin
        // Langwaffe vor der Brust, Lauf etwas nach unten und innen, auf die Seite gekippt; kurze Waffe (Probe ladeschau.cjs SPIEL=1: vor der
        // Brust aus der Schulterkamera hinter dem Kopf versteckt) weiter rechts neben dem Kopf, Mündung leicht hoch – wie Magazin unten raus
        const h = this.hand.position, vor = lang ? { x: -0.4, y: 0.8, z: 0.36 } : { x: -0.54, y: 0.96, z: 0.44 };
        // Rucke: je Ereignis 0,14 s, schnell hin, weich zurück
        let ruH = 0, ruZ = 0;
        for (const [an, hoch, zur] of this.ladeRucke) {
          const alter = this.ladeZeit - an * this.ladeDauer;
          if (alter >= 0 && alter < 0.14) { const f = alter < 0.03 ? alter / 0.03 : 1 - (alter - 0.03) / 0.11; ruH += hoch * f; ruZ -= zur * f; }
        }
        h.set(h.x + (vor.x - h.x) * k, h.y + (vor.y - h.y) * k + w * 0.3 * k + ruH * k, h.z + (vor.z - h.z) * k + ruZ * k);
        const rr = this.hand.rotation;
        if (lang) rr.set(rr.x * (1 - k) + (0.35 + w) * k, -0.45 * k, 0.85 * k);
        else rr.set(rr.x * (1 - k) + (-0.4 + w) * k, -0.2 * k, 0.6 * k);
      }
    }
    if (this.zieh > 0 && !this.amBoden) {
      // von unten rechts hoch (Lauf zeigt erst nach unten), am Ende kurzer Schnapp über den Rückstoß-Weg
      const k = this.zieh * this.zieh;
      this.hand.position.y -= 0.34 * k; this.hand.position.x -= 0.08 * k; this.hand.position.z -= 0.12 * k;
      this.hand.rotation.x += 1.1 * k; this.hand.rotation.z += 0.35 * k;
      this.zieh = Math.max(0, this.zieh - dt / 0.32);
      if (this.zieh === 0) this.schlag = -0.06;
    }
    this.spurAktualisieren(dt);
    if (this.zuck > 0) {
      const k = Math.sin(this.zuck * Math.PI) * (this.zuck > 0.5 ? 1 : this.zuck * 2);
      this.koerper.rotation.x -= 0.32 * k;
      this.koerper.scale.set(1 + 0.05 * k, 1 - 0.09 * k, 1 + 0.05 * k);
      this.zuck = Math.max(0, this.zuck - dt / 0.3);
      if (this.zuck === 0) this.koerper.scale.set(1, 1, 1);
    }
    // Absprung: im Fall Bauchlage mit leichtem Flattern, am Gleiter hängend leicht vorgebeugt und in Kurven schräg
    if (this.luft && !this.gleiter) { this.gleiter = new THREE.Group(); gleiterLaden().then((g) => { this.gleiter!.add(g.clone()); }); this.wurzel.add(this.gleiter); }
    this.gleiterAuf += ((this.luft >= 2 ? 1 : 0) - this.gleiterAuf) * Math.min(1, dt * 6);
    if (this.gleiter) {
      this.gleiter.visible = this.gleiterAuf > 0.02;
      this.gleiter.position.set(0, 1.6, -0.05);
      this.gleiter.scale.setScalar(Math.max(0.02, this.gleiterAuf));
    }
    if (this.luft) {
      this.schraeg += (Math.max(-0.5, Math.min(0.5, -d * 3)) - this.schraeg) * Math.min(1, dt * 4);
      // Bauchlage: Kopf nach vorn, Bauch nach unten (vorher −1,25 = Rückenlage mit dem Gesicht zur Kamera, Robin 12.12. „Fluganimation komisch“)
      this.koerper.rotation.set(this.luft === 1 ? 1.25 + Math.sin(this.phase * 0.7) * 0.05 : 0.18, 0, this.luft === 1 ? Math.sin(this.phase) * 0.08 : this.schraeg);
      this.koerper.position.y = this.luft === 1 ? 0.6 : 0;
      if (this.gleiter) this.gleiter.rotation.z = this.schraeg * 0.6;
      this.phase += dt * 4;
    }
    // im Auto: kleiner (Pinguine sind fast 1 m breit, sonst ragt die Flosse aus der Tür – Probe autofahrt.cjs), Kopf im Fenster
    if (this.sitzt) { this.koerper.rotation.set(0, 0, 0); this.koerper.position.y = 0.12; this.koerper.scale.setScalar(0.68); this.warSitzend = true; }
    else if (this.warSitzend) { this.warSitzend = false; if (this.zuck === 0) this.koerper.scale.set(1, 1, 1); }
    // erledigt: umkippen
    this.koerper.rotation.x = this.liegt ? -1.45 : this.koerper.rotation.x;
    if (this.kriecht && !this.liegt) { // Bauchlage, robbt beim Bewegen links/rechts
      this.kriechPhase += dt * (1.2 + tempo * 5);
      this.koerper.rotation.set(1.32, Math.sin(this.kriechPhase) * (tempo > 0.2 ? 0.16 : 0.03), Math.sin(this.kriechPhase) * (tempo > 0.2 ? 0.1 : 0.02));
      this.koerper.position.y = 0.3 + Math.abs(Math.sin(this.kriechPhase)) * (tempo > 0.2 ? 0.05 : 0.01); this.warKriechend = true;
    } else if (this.warKriechend) { this.warKriechend = false; this.koerper.rotation.y = this.koerper.rotation.z = 0; this.koerper.position.y = 0; }
    this.rutschK += ((this.rutscht && !this.liegt && !this.luft && !this.sitzt ? 1 : 0) - this.rutschK) * Math.min(1, dt * (this.rutscht ? 13 : 9));
    if (this.rutschK > 0.01) { this.rutschZeit += dt; rutschPose(this.koerper, this.hand, this.rutschK, zt, !amBoden, this.rutschVz, this.rutschZeit); }
    // Arm: Röhre von der Schulter (im Körper) bis zur Hand, Kugel um den Griff
    const zeigen = !this.amBoden && this.waffeArt !== 'faust' && (zt > 0.5 || this.schlag > 0 || this.ladeK > 0.3);
    this.arm.visible = zeigen;
    // Modellflosse mitdrehen: Ruherichtung Schulter → Flossenspitze (Messung flossen.cjs: Spitze bei ~(−0,55 | 0,42)) auf Schulter → Hand
    this.heb += ((zeigen ? 1 : 0) - this.heb) * Math.min(1, dt * 14);
    this.flosse.uHeb.value = this.heb;
    if (this.heb > 0.001) {
      const h = this.hand.position, ziel = new THREE.Vector3(h.x - FLOSSE_DREH.x, h.y - FLOSSE_DREH.y, h.z - FLOSSE_DREH.z).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(FLOSSE_RUHE, ziel);
      const m = this.flosse.uArmDreh.value.makeTranslation(FLOSSE_DREH.x, FLOSSE_DREH.y, FLOSSE_DREH.z);
      m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-FLOSSE_DREH.x, -FLOSSE_DREH.y, -FLOSSE_DREH.z));
      this.koerper.updateMatrixWorld(true);
      this.flosse.uKoerper.value.copy(this.koerper.matrixWorld); this.flosse.uKoerperInv.value.copy(this.koerper.matrixWorld).invert();
    }
    // linke Flosse: beim Zielen mit Fernwaffe an den Vorderschaft (Langwaffe) bzw. als zweite Hand an den Pistolengriff
    const zeigen2 = !this.amBoden && fern && (zt > 0.5 || this.ladeK > 0.4) && this.schlag >= 0;
    this.arm2.visible = zeigen2;
    this.heb2 += ((zeigen2 ? 1 : 0) - this.heb2) * Math.min(1, dt * 14);
    this.flosse.uHeb2.value = this.heb2;
    const h2 = new THREE.Vector3(lang ? 0.0 : 0.03, lang ? -0.02 : -0.04, lang ? (this.waffeArt === 'gewehr' ? 0.5 : 0.42) : 0.0);
    // beim Nachladen greift die linke Flosse ans Magazin (unter dem Gehäuse vor dem Abzug bzw. unten am Pistolengriff)
    if (this.ladeK > 0.01) h2.lerp(new THREE.Vector3(0, lang ? -0.16 : -0.14, lang ? 0.1 : -0.02), this.ladeK);
    this.hand.updateMatrix(); h2.applyMatrix4(this.hand.matrix);
    if (this.heb2 > 0.001) {
      const ziel = new THREE.Vector3(h2.x - FLOSSE_DREH2.x, h2.y - FLOSSE_DREH2.y, h2.z - FLOSSE_DREH2.z).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(FLOSSE_RUHE2, ziel);
      const m = this.flosse.uArmDreh2.value.makeTranslation(FLOSSE_DREH2.x, FLOSSE_DREH2.y, FLOSSE_DREH2.z);
      m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-FLOSSE_DREH2.x, -FLOSSE_DREH2.y, -FLOSSE_DREH2.z));
      this.koerper.updateMatrixWorld(true);
      this.flosse.uKoerper.value.copy(this.koerper.matrixWorld); this.flosse.uKoerperInv.value.copy(this.koerper.matrixWorld).invert();
    }
    if (zeigen2) {
      const s2 = SCHULTERPUNKT2, dx = h2.x - s2.x, dy = h2.y - s2.y, dz = h2.z - s2.z, l = Math.hypot(dx, dy, dz) || 1;
      const [roehre2, faust2] = this.arm2.children;
      roehre2.position.copy(s2); roehre2.scale.set(1, l, 1);
      roehre2.quaternion.setFromUnitVectors(OBEN, new THREE.Vector3(dx / l, dy / l, dz / l));
      faust2.position.copy(h2);
    }
    if (zeigen) {
      const schulter = SCHULTERPUNKT, h = this.hand.position, dx = h.x - schulter.x, dy = h.y - schulter.y, dz = h.z - schulter.z, l = Math.hypot(dx, dy, dz) || 1;
      const roehre = this.arm.getObjectByName('roehre')!, faust = this.arm.getObjectByName('faust')!;
      roehre.position.copy(schulter); roehre.scale.set(1, l, 1);
      roehre.quaternion.setFromUnitVectors(OBEN, new THREE.Vector3(dx / l, dy / l, dz / l));
      faust.position.copy(h);
    }
  }
}
const SCHULTERPUNKT = new THREE.Vector3(-0.3, 0.9, 0.04), OBEN = new THREE.Vector3(0, 1, 0);
const FLOSSE_DREH = new THREE.Vector3(-0.36, 0.74, 0), FLOSSE_RUHE = new THREE.Vector3(-0.19, -0.32, 0).normalize();
const SCHULTERPUNKT2 = new THREE.Vector3(0.3, 0.9, 0.04), FLOSSE_DREH2 = new THREE.Vector3(0.36, 0.74, 0), FLOSSE_RUHE2 = new THREE.Vector3(0.19, -0.32, 0).normalize();
