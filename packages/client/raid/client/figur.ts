// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/figur.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Spielfigur: Bro-Skin aus dem Spind (GLB), gewatschelt statt animiert, bis die Tripo-Rigs da sind.
import * as THREE from 'three';
import { rutschPose } from './rutschbild.ts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelettKlon } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ARTEN, DINGE, HEILEN, type HeilArt, type Art } from '../../../raid-kern/src/kampf.ts';
import { waffeGebacken, waffeTripo } from './dinge.ts';
import { STUFEN } from '../../../raid-kern/src/seltenheit.ts';
import { imLaternenlicht } from './laternen.ts';
import { ruhtUnsichtbar } from './sparen.ts';
import { Haltungslauf, ladeBild, ruheLage, ziehLage, ZIEH_DAUER, FLOSSE_SPITZE, type Lage, type Zusatz } from './waffenhaltung.ts';
import { rasterbar, type SichtWeg } from './sichtfrei.ts';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Object3D>>();
export const GROESSE = 1.6;

function laden(skin: string): Promise<THREE.Object3D> {
  if (!cache.has(skin)) cache.set(skin, lader.loadAsync(`modelle/${skin}.glb`).then((g) => {
    const m = g.scene;
    const box = new THREE.Box3().setFromObject(m);
    const s = GROESSE / (box.max.y - box.min.y);
    m.scale.setScalar(s);
    m.position.y = -box.min.y * s;
    m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    m.userData.armFarbe = flossenFarbe(m);
    return m as THREE.Object3D;
  }).catch((e) => { if (skin === 'basis') throw e; return laden('basis'); })); // Skin ohne Raid-Modell: Grundfigur statt unsichtbar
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

const _lq = new THREE.Quaternion(), _aq = new THREE.Quaternion(), _ae = new THREE.Euler(), _ablage = new THREE.Vector3();
export class Figur {
  readonly wurzel = ruhtUnsichtbar(new THREE.Group());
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
  /** 23.12.: 0 = da … 1 = weg, gerastert (Mitspieler im Blick, setzt andere.ts) */
  readonly sichtWeg: SichtWeg = { value: 0, an: false };
  private armMat = rasterbar(imLaternenlicht(new THREE.MeshStandardMaterial({ color: 0x333344, roughness: 0.85 })), this.sichtWeg);
  private waffeArt: Art = 'faust';
  private schlag = 0;
  /** Treffer-Zucken: 0..1, klingt in ~0,3 s ab */
  private zuck = 0;
  private zielt = 0;
  liegt = false;
  /** 22.12.: umgehauen – kriecht auf dem Bauch */
  /** 22.12.: rutscht auf dem Bauch (rutschbild.ts); im Sprung daraus steigt/fällt er mit rutschVz */
  rutscht = false; rutschVz = 0; private rutschK = 0; private rutschZeit = 0;
  kriecht = false; private kriechPhase = 0;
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
  private ell1 = new THREE.Vector3(); private ell2 = new THREE.Vector3();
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
  /** 23.12. (Mangel „Weste springt am Ende auf den Körper“): Weste gleitet beim Anlegen von oben über den Körper – Halbbreite oben für die Hände */
  private westeR = 0.3; private westeGleitet = false;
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
    this.westeR = Math.min(seite[N - 1], Math.max(vorn[N - 1], hinten[N - 1]) * 1.05) + 0.04;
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
    // 23.12.: Arm aus Oberarm, Ellbogen und Unterarm (vorher eine gerade Röhre von der Schulter zur Hand, `runde38/h*.jpg`):
    // Reihenfolge der Kinder: Oberarm, Unterarm, Ellbogen, Faust (armSetzen)
    for (const a of [this.arm, this.arm2]) {
      const ober = new THREE.Mesh(OBERARM_GEO, this.armMat), unter = new THREE.Mesh(UNTERARM_GEO, this.armMat);
      const ell = new THREE.Mesh(ELLBOGEN_GEO, this.armMat), faust = new THREE.Mesh(FAUST_GEO, this.armMat);
      for (const m of [ober, unter, ell, faust]) m.castShadow = true;
      a.add(ober, unter, ell, faust); a.visible = false; this.koerper.add(a);
    }
    this.ladeTeil.visible = false; this.ladeTeil.castShadow = true; this.koerper.add(this.ladeTeil);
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
            mat3 fn = mat3(1.0); float fw = 0.0;
            if (wf > 0.0) { fn = mat3(uArmDreh); fw = wf; fk = mix(fk, uArmDreh * fk, wf); transformed = (inverse(modelMatrix) * uKoerper * fk).xyz; }
            else if (wf2 > 0.0) { fn = mat3(uArmDreh2); fw = wf2; fk = mix(fk, uArmDreh2 * fk, wf2); transformed = (inverse(modelMatrix) * uKoerper * fk).xyz; }
            #if defined(STANDARD) && !defined(FLAT_SHADED)
              // 23.12.: Normalen mitdrehen, sonst war die gehobene Flosse beleuchtet, als hinge sie noch (Tiefenmaterial hat keine)
              if (fw > 0.0) { mat3 fv = mat3(viewMatrix) * mat3(uKoerper); vNormal = normalize(mix(vNormal, fv * fn * (mat3(uKoerperInv) * (transpose(mat3(viewMatrix)) * vNormal)), fw)); }
            #endif
          }`);
        };
        mat.onBeforeCompile = heben;
        me.material = rasterbar(imLaternenlicht(mat), this.sichtWeg);
        // Schatten mit derselben Drehung (sonst wirft die Flosse weiter einen hängenden Schatten)
        const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        tiefe.onBeforeCompile = heben;
        me.customDepthMaterial = tiefe;
      });
      this.koerper.add(k); this.armMat.color.copy(m.userData.armFarbe); this.geladen = true; this.westeBauen(k);
      this.liegePunkte = koerperPunkte(this.koerper, k); if (this.lage === 1) this.lageHoch = liegeHoehe(this.liegePunkte, this.lageZiel);
      this.westeG?.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) rasterbar(me.material as THREE.Material, this.sichtWeg); });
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
  geladen1(an: boolean) { this.kopfDa = an; if (this.kopf && !this.laedt) this.kopf.visible = an; } // beim Laden entscheidet ladeTeile()
  /** 23.12. (Mangel „Magazin bleibt bei Revolver, Gewehr und Werfer sichtbar“): bewegte Teile beim Laden. Revolver: Trommel klappt links aus,
   *  sechs Hülsenböden zeigen, was schon geladen ist, dahinter das dunkle Rahmenfenster. Jagdgewehr: eigener Verschluss, steht beim Laden
   *  zurück (der Hebel im Modell wird solange verworfen, MAG_KISTE). Werfer: Rakete erst ab dem Einsetzen im Rohr. */
  private trommelOrt = new THREE.Vector3(); private patronen: THREE.Object3D[] = []; private fenster: THREE.Object3D | null = null;
  private verschluss: THREE.Object3D | null = null; private kopfOrt = 0; private ladeFehlt = 6;
  private ladeTeileBauen(art: Art) {
    this.patronen = []; this.fenster = null; this.verschluss = null;
    if (this.kopf) this.kopfOrt = this.kopf.position.z;
    if (art === 'revolver' && this.trommel) {
      const t = this.trommel; this.trommelOrt.copy(t.position);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, m = new THREE.Mesh(HUELSE_GEO, HUELSE_MAT); m.position.set(Math.sin(a) * 0.016, Math.cos(a) * 0.016, -0.0235); m.visible = false; t.add(m); this.patronen.push(m); }
      const f = new THREE.Mesh(MAGAZIN_GEO, FENSTER_MAT); f.scale.set(0.034, 0.066, 0.074); f.position.copy(t.position); f.visible = false; this.hand.add(f); this.fenster = f;
    } else if (art === 'gewehr') {
      const g = new THREE.Group(), stange = new THREE.Mesh(PATRONE_GEO, STAHL_MAT), hebel = new THREE.Mesh(PATRONE_GEO, STAHL_MAT), knauf = new THREE.Mesh(FAUST_GEO, STAHL_MAT);
      stange.scale.set(0.034, 0.034, 0.17); stange.position.z = 0.02;
      hebel.scale.set(0.016, 0.016, 0.1); hebel.position.set(-0.045, -0.03, -0.045); hebel.quaternion.setFromUnitVectors(_lv.set(0, 0, 1), new THREE.Vector3(-0.75, -0.66, 0).normalize());
      knauf.scale.setScalar(0.28); knauf.position.set(-0.084, -0.064, -0.045);
      for (const m of [stange, hebel, knauf]) { m.castShadow = true; g.add(m); }
      g.visible = false; this.hand.add(g); this.verschluss = g;
    }
  }
  /** Teile auf den Stand des Ladens setzen; ohne Laden alles in Ruhe */
  private ladeTeile(an: boolean) {
    const b = ladeBild(this.waffeArt, an ? this.ladeZeit / this.ladeDauer : -1, this.ladeRucke.map((r) => r[0]), this.ladeFehlt);
    if (this.trommel && this.patronen.length) {
      this.trommel.position.set(this.trommelOrt.x + 0.06 * b.offen, this.trommelOrt.y - 0.012 * b.offen, this.trommelOrt.z);
      this.patronen.forEach((m, i) => { m.visible = b.offen > 0 && i < b.patronen; }); if (this.fenster) this.fenster.visible = b.offen > 0.35;
    }
    if (this.verschluss) { this.verschluss.visible = b.offen > 0; this.verschluss.position.set(0, 0.118, 0.02 - 0.13 * b.offen); }
    if (this.kopf) { this.kopf.visible = b.rakete === null ? this.kopfDa : b.rakete > 0; this.kopf.position.z = this.kopfOrt + (b.rakete ? (1 - b.rakete) * 0.3 : 0); }
    return b;
  }
  waffe(nr: number, stufe = 0) {
    const art = ARTEN[nr] ?? 'faust';
    if (art === this.waffeArt && stufe === this.waffeStufe) return;
    if (art === this.waffeArt) { this.waffeStufe = stufe; this.waffeArt = 'faust'; this.waffeGesetzt = false; } // nur die Stufe hat gewechselt: neu bauen, ohne Zieh-Bewegung
    this.waffeStufe = stufe;
    if (this.waffeGesetzt) this.zieh = 1; // 20.12.: Waffe ziehen (nicht beim ersten Setzen)
    this.waffeGesetzt = true;
    this.waffeArt = art;
    this.hand.clear(); this.muendungL = null; this.trommel = null; this.trommelZiel = 0; this.hahn = null; this.kopf = null; this.patronen = []; this.fenster = null; this.verschluss = null;
    this.magFrei();
    if (art !== 'faust') {
      const gb = waffeGebacken(art, 1.6); this.stufeFaerben(gb, stufe); this.magKlemmen(gb, art); this.hand.add(gb); this.muendungMessen(); this.trommel = gb.userData.trommel ?? null; this.hahn = gb.userData.hahn ?? null; this.kopf = gb.userData.kopf ?? null; if (this.kopf) this.kopf.visible = this.kopfDa;
      this.ladeTeileBauen(art);
      // Tripo-Modell (falls vorhanden) ersetzt die gebaute Waffe, sobald es geladen ist – nur wenn die Figur sie noch hält
      void waffeTripo(art, 1.6).then((w) => { if (w && this.waffeArt === art && this.waffeStufe === stufe) { this.stufeFaerben(w, stufe); this.magFrei(); this.magKlemmen(w, art); this.hand.clear(); this.hand.add(w); this.muendungMessen(); this.ladeTeileBauen(art); } });
    }
  }
  /** 23.12. (Mangel „Magazin in der Waffe bleibt sichtbar, Modell aus einem Stück“): die Waffenmaterialien der Figur werden geklont und
   *  verwerfen beim Nachladen alle Pixel in einer schrägen Kiste um den Magazinschacht (Handraum, MAG_KISTE) – vom Auswerfen bis zum Einsetzen */
  private magU = { uMagWeg: { value: 0 }, uMagInv: { value: new THREE.Matrix4() }, uMagKiste: { value: new THREE.Vector4() }, uMagVor: { value: 0 }, uMagX: { value: 0 } };
  private magMats: THREE.Material[] = [];
  private magFrei() { for (const m of this.magMats) m.dispose(); this.magMats = []; this.magU.uMagWeg.value = 0; }
  private magKlemmen(o: THREE.Object3D, art: Art) {
    const k = MAG_KISTE[art]; if (!k) return;
    this.magU.uMagKiste.value.set(k[0], k[1], k[2], k[3]); this.magU.uMagVor.value = k[4]; this.magU.uMagX.value = k[5] ?? 0;
    const U = this.magU, neu = new Map<THREE.Material, THREE.Material>();
    const tausch = (mat: THREE.Material) => {
      let n = neu.get(mat);
      if (!n) {
        n = mat.clone(); const alt = mat.onBeforeCompile, altKey = mat.customProgramCacheKey.bind(mat);
        n.onBeforeCompile = (sh, r) => {
          alt.call(mat, sh, r);
          Object.assign(sh.uniforms, U);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMagW;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMagW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMagW;\nuniform float uMagWeg, uMagVor, uMagX;\nuniform mat4 uMagInv;\nuniform vec4 uMagKiste;')
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
              if (uMagWeg > 0.5) { vec3 mp = (uMagInv * vec4(vMagW, 1.0)).xyz; float f = (uMagKiste.x - mp.y) / (uMagKiste.x - uMagKiste.y);
                if (f >= 0.0 && f <= 1.0 && abs(mp.x) < 0.15 && abs(mp.x) >= uMagX && mp.z > uMagKiste.z + uMagVor * f && mp.z < uMagKiste.w + uMagVor * f) discard; }`);
        };
        n.customProgramCacheKey = () => altKey() + '|mag';
        neu.set(mat, n); this.magMats.push(n);
      }
      return n;
    };
    o.traverse((m) => { if (m instanceof THREE.Mesh) m.material = Array.isArray(m.material) ? m.material.map(tausch) : tausch(m.material); });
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
  schiessen(w?: number) { if (w !== undefined) { this.anschlag = 0.7; this.anschlagW = w; if (!this.sitzt) this.richtung = Math.PI - w; } this.schlag = -0.12; if (this.trommel) this.trommelZiel -= Math.PI / 3; this.hahnT = 0; this.zieh = 0; this.hl.schuss(this.waffeArt); } // 23.12.: Schuss bricht Ziehen, Stand-Kleinigkeiten, Nicken und Heldenpose sofort ab
  /** 23.12. (Waffenhaltung): Haltung je Waffe, Rückstoß mit dem Körper, Trägheit, Stand, Nicken, Heldenpose – Werte in waffenhaltung.ts */
  private hl = new Haltungslauf(); private ruheL: Lage = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; private ziehL: Lage = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  /** Waffe unten, Hände frei, steht oder geht langsam: nur dann hält eine Heldenpose (sonst bräche schritt() sie im nächsten Bild ab) */
  poseFrei = false;
  /** nach einem Kill (haupt.ts über posenwunsch.ts): kurze Heldenpose, selten – gibt zurück, ob sie kommt */
  heldenpose(erzwingen = false) { return !this.amBoden && !this.sitzt && !this.luft && this.hl.heldenpose(erzwingen); }
  /** für Proben: laufende Stand-Kleinigkeit */
  get standBewegung() { return this.hl.standJetzt; }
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
  /** 23.12.: verbindet sich, öffnet den Kasten oder zieht die Weste über (Bit HEILT) – vorher stand die Figur dabei still (`runde38/haltung_alt3.jpg`) */
  heilt = false; private heilK = 0; private heilZeit = 0; private heilHand2 = new THREE.Vector3(); private westeVorher = false; private westeNeu = false; private heilArtZuletzt: HeilArt = 'verband';
  /** 23.12.: linke Hand beim Nachladen: holt an der Hüfte ein Magazin oder je Schuss eine Patrone, setzt ein, zieht durch (vorher klebte sie am Magazin) */
  private ladeTeil: THREE.Mesh = new THREE.Mesh(MAGAZIN_GEO, new THREE.MeshStandardMaterial({ roughness: 0.6 })); private ladeBereit = false;
  /** Weg der linken Hand: huefte 0 (an der Waffe) … 1 (Hüfte), durch 0 (Magazin/Kammer) … 1 (Schlitten), traegt = Neues in der Hand */
  private ladeHand(p: number): { huefte: number; durch: number; traegt: boolean } {
    const w = (a: number, b: number) => { const u = Math.max(0, Math.min(1, (p - a) / (b - a))); return u * u * (3 - 2 * u); };
    const R = this.ladeRucke.map((r) => r[0]), einzeln = { schrot: [0, 2], revolver: [1, 1], gewehr: [1, 2] }[this.waffeArt as 'schrot'], rein = einzeln ? R.slice(einzeln[0], R.length - einzeln[1]) : R.slice(0, 1), letzte = rein[rein.length - 1] ?? 0.5, zug = R[R.length - 1] ?? 0.8;
    if (p > letzte) return { huefte: 0, durch: w(letzte + 0.04, Math.max(letzte + 0.1, zug - 0.05)), traegt: false };
    let von = 0; for (const e of rein) { if (p <= e) { const m = von + (e - von) * 0.45; return { huefte: (einzeln ? 0.8 : 1) * (p < m ? w(von + (einzeln ? 0 : 0.08), m) : 1 - w(m + (e - m) * 0.15, e)), durch: 0, traegt: p > m }; } von = e; }
    return { huefte: 0, durch: 0, traegt: false };
  }
  ladeStart(art: string, dauer: number, fehlend = 6) {
    this.ladeBereit = true;
    const n = this.ladeFehlt = Math.max(1, Math.min(8, Math.round(fehlend)));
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
  zielen(an: boolean) { this.zielt = an ? 1 : 0; if (an) this.hl.abbrechen(); }

  /** x Ost, y Nord, z Höhe; blick 0 = Norden; tempo in m/s */
  /** gebissen/getroffen: kurz nach hinten zucken und einsacken */
  /** w = Richtung, in die die Kugel fliegt (Welt, atan2(Ost, Nord)); ohne Angabe von vorn */
  zucken(w?: number, stark = 1) {
    this.zuck = 1; this.zuckStark = Math.min(1.6, stark); this.zuckX = 0; this.zuckZ = -1; this.zuckZeit = performance.now();
    if (w !== undefined) { const x = Math.sin(w), z = -Math.cos(w), c = Math.cos(this.richtung), s = Math.sin(this.richtung); this.zuckX = x * c - z * s; this.zuckZ = x * s + z * c; }
  }
  private zuckStark = 1; private zuckX = 0; private zuckZ = -1; private zuckZeit = -1e9;
  /** 22.12.: Umfallen, Kriechen und Aufstehen gehen ineinander über (vorher von einem Bild aufs nächste, `runde35/kampf/v_spieler.jpg`): 0 steht, 1 liegt, 2 kriecht */
  private lage = 0; private lageT = 9; private lageVonQ = new THREE.Quaternion(); private lageVonY = 0; private lageZiel = new THREE.Euler(); private letztQ = new THREE.Quaternion(); private letztY = 0; private gequetscht = false;
  /** Körper schlägt auf (three-Lage der Füße) – haupt: Staub */
  static aufschlag: ((p: THREE.Vector3) => void) | null = null;
  /** 23.12. (Mangel „Tote überlappen sich und liegen bis 9 cm zu tief“): Höhe aus den Körperpunkten des Skins statt fest 0,34 m */
  private liegePunkte: Float32Array = new Float32Array(0); private lageHoch = 0.34;
  /** Liegende Figuren: Wer fällt, weicht ihnen mit der Sturzrichtung aus (der Ort bleibt, er kommt vom Server) */
  private static liegende = new Set<Figur>();
  private liegeAchse(rx: number, rz: number): [number, number] {
    const x = -Math.sin(rz), z = Math.cos(rz) * Math.sin(rx), c = Math.cos(this.wurzel.rotation.y), s = Math.sin(this.wurzel.rotation.y); return [x * c + z * s, z * c - x * s];
  }
  private liegeFrei(nurBauch: boolean) {
    const p = this.wurzel.position, e = this.lageZiel, andere: Liegt[] = [];
    for (const f of Figur.liegende) {
      if (f === this || !f.wurzel.parent) { Figur.liegende.delete(f); continue; } // entfernte Figuren nicht festhalten
      const q = f.wurzel.position; if (Math.abs(q.y - p.y) < 1 && Math.hypot(q.x - p.x, q.z - p.z) < 2.6) andere.push({ x: q.x, z: q.z, a: f.liegeAchse(f.lageZiel.x, f.lageZiel.z) });
    }
    const grund = (a: [number, number]) => liegeGrund((w) => this.bodenBei(a[0] * w, a[1] * w));
    const wahl = liegeWahl({ x: p.x, z: p.z }, e.x, e.z, andere, (rx, rz) => this.liegeAchse(rx, rz), nurBauch, Figur.boden ? (a) => Math.max(0, grund(a).heben - 0.03) : undefined);
    e.x = wahl[0]; e.z = wahl[1]; Figur.liegende.add(this);
    this.lageHoch = liegeHoehe(this.liegePunkte, e); this.lageGrund = 0;
    if (Figur.boden) { const g = grund(this.liegeAchse(e.x, e.z)); this.lageGrund = g.heben; e.x = Math.sign(e.x) * (Math.abs(e.x) - Math.atan(g.steigung)); } // mit dem Hang
    this.waffeDick = this.hand.visible ? this.waffeSeite() : 0; const [ax, az] = this.ablageOrt(), c = Math.cos(this.wurzel.rotation.y), s = Math.sin(this.wurzel.rotation.y);
    const [lx, lz] = this.liegeAchse(e.x, e.z); // auf Stufen: höchste Stelle unter Schaft, Mitte und Lauf
    this.waffeGrund = Math.max(...[-0.45, 0, 0.45].map((w) => this.bodenBei(ax * c + az * s + lx * w, az * c - ax * s + lz * w)));
  }
  /** Bodenhöhe (three: x, −Nord) für Hang und Stufen unter Toten – setzt haupt.ts; ohne sie liegen sie eben auf der Höhe der Füße */
  static boden: ((x: number, nord: number) => number) | null = null;
  private lageGrund = 0; private waffeGrund = 0;
  private bodenBei(dx: number, dz: number) { const p = this.wurzel.position; return Figur.boden ? Math.max(-1, Math.min(1, Figur.boden(p.x + dx, -(p.z + dz)) - p.y)) : 0; }
  /** Platz der Waffe neben dem Liegenden (Raum der Wurzel) */
  private ablageOrt(): [number, number] {
    const e = this.lageZiel, ax = -Math.sin(e.z), az = Math.cos(e.z) * Math.sign(e.x), quer = az > 0 ? 1 : -1; // rechte Hand: Seite mit kleinerem x
    return [ax * 0.45 - az * quer * 0.66, az * 0.45 + ax * quer * 0.66];
  }
  /** Tiefster Punkt der Waffe, wenn sie auf ihrer rechten Seite liegt (echte Punkte: die Box der schräg liegenden Machete war 20 cm zu groß) */
  private waffeSeite() {
    this.hand.updateWorldMatrix(true, true); const inv = this.hand.matrixWorld.clone().invert(), m = new THREE.Matrix4(); let x = 0;
    this.hand.traverseVisible((o) => { if (!(o instanceof THREE.Mesh)) return; m.multiplyMatrices(inv, o.matrixWorld); const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) x = Math.min(x, _lv.fromBufferAttribute(a, i).applyMatrix4(m).x); });
    return -x;
  }
  /** 23.12.: Waffe eines Toten liegt flach neben dem Körper auf dem Boden (vorher hing sie in der Ruhehaltung 0,65 m darüber oder steckte 0,7 m darin) */
  private waffeAblegen(anteil: number) {
    const k = this.koerper, e = this.lageZiel, ax = -Math.sin(e.z), az = Math.cos(e.z) * Math.sign(e.x), h = this.hand, [ox, oz] = this.ablageOrt();
    _lq.copy(k.quaternion).invert();
    _ablage.set(ox, this.waffeGrund + this.waffeDick + 0.01, oz).sub(k.position).applyQuaternion(_lq);
    _aq.setFromEuler(_ae.set(0, Math.atan2(ax, az) - 0.35 * (az > 0 ? 1 : -1), Math.PI / 2, 'YXZ')).premultiply(_lq);
    h.position.lerp(_ablage, anteil); h.quaternion.slerp(_aq, anteil);
  }
  private waffeDick = 0.05;
  private lageSetzen(dt: number, tempo: number) {
    const soll = this.liegt ? 1 : this.kriecht ? 2 : 0, k = this.koerper;
    if (soll !== this.lage) {
      // Sturzrichtung: weg vom letzten Treffer, sonst nach hinten; wer schon kroch, bleibt auf dem Bauch und rollt nur weg
      const neu = performance.now() - this.zuckZeit < 600, vorn = this.lage === 2 || (neu && this.zuckZ > 0.25), quer = neu ? this.zuckX : 0;
      if (soll === 1) {
        this.lageZiel.set(vorn ? 1.42 : -1.42, 0, this.lage === 2 ? (Math.random() < 0.5 ? -0.5 : 0.5) : (vorn ? -1 : 1) * Math.max(-0.7, Math.min(0.7, quer)));
        this.liegeFrei(this.lage === 2);
      } else Figur.liegende.delete(this);
      this.lageVonQ.copy(this.letztQ); this.lageVonY = this.letztY; this.lage = soll; this.lageT = 0;
    }
    if (soll === 0 && this.lageT > 1) return;
    this.lageT += dt;
    const T = soll === 1 ? 0.48 : soll === 2 ? 0.42 : 0.5, p = Math.min(1, this.lageT / T);
    let y = k.position.y;
    if (soll === 1) { k.rotation.copy(this.lageZiel); y = this.lageHoch + this.lageGrund; }
    else if (soll === 2) { // Bauchlage, robbt beim Bewegen links/rechts
      this.kriechPhase += dt * (1.2 + tempo * 5); const s = Math.sin(this.kriechPhase), an = tempo > 0.2;
      k.rotation.set(1.32, s * (an ? 0.16 : 0.03), s * (an ? 0.1 : 0.02)); y = 0.3 + Math.abs(s) * (an ? 0.05 : 0.01);
    }
    // Fallen wird immer schneller, Aufstehen läuft weich an und aus
    const e = soll ? p ** 2.2 : p * p * (3 - 2 * p);
    if (p < 1) { _lq.copy(k.quaternion); k.quaternion.copy(this.lageVonQ).slerp(_lq, e); y = this.lageVonY + (y - this.lageVonY) * e + (soll === 1 ? Math.sin(Math.PI * p) * 0.1 : 0); }
    k.position.y = y;
    if (soll === 1 && this.waffeArt !== 'faust') this.waffeAblegen(p * p);
    // Aufprall: runder Körper wird kurz platt und federt zurück
    const nach = this.lageT - T;
    if (soll && nach > 0 && nach < 0.4) {
      if (nach <= dt) Figur.aufschlag?.(this.wurzel.position);
      const q = Math.sin(nach * 17) * Math.exp(-nach * 8); k.scale.set(1 + 0.1 * q, 1 + 0.06 * q, 1 - 0.17 * q); k.position.y -= 0.05 * q; this.gequetscht = true;
    } else if (this.gequetscht) { this.gequetscht = false; k.scale.set(1, 1, 1); }
  }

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

  /** Körper: Rückstoß (zurück, Füße rutschen mit), Nicken, Heldenpose, Schulterblick, tiefer Stand */
  private zusatzKoerper(zu: Zusatz) {
    const k = this.koerper; k.rotation.x += zu.rx; k.rotation.y += zu.ry; k.rotation.z += zu.rz; k.position.y += zu.y; k.position.z = zu.z;
  }
  /** Hand: Stand-Kleinigkeit oder Heldenpose (Anteil), Trägheit beim Anlaufen und Anhalten */
  private zusatzHand(zu: Zusatz) {
    const h = this.hand.position, r = this.hand.rotation, a = zu.handAnteil, z = zu.hand;
    if (a > 0) { h.set(h.x + (z.x - h.x) * a, h.y + (z.y - h.y) * a, h.z + (z.z - h.z) * a); r.set(r.x + (z.rx - r.x) * a, r.y + (z.ry - r.y) * a, r.z + (z.rz - r.z) * a); }
    h.z += zu.traegZ; r.x += zu.traegRx;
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
    const zt = this.amBoden ? 0 : Math.max(this.zielt, fern ? Math.min(1, this.anschlag / 0.2) : 0);
    // Zielen mit Fernwaffe: Arm gestreckt nach vorn auf Augenhöhe, damit die Waffe neben dem Kopf zu sehen ist
    // 12.12. Nacht (Robin: Waffen fliegen vor den Figuren): in Ruhe sitzt der Griff an der Spitze der hängenden Flosse
    // (Messung flossen.cjs ~(−0,55 | 0,42)), Lauf/Klinge schräg nach vorn unten; vorher 0,3 m darüber frei neben dem Bauch.
    // Zielen: Langwaffe mit dem Kolben an der Schulter, etwas tiefer und näher am Körper; die linke Flosse fasst nach (arm2)
    const lang = this.waffeArt === 'schrot' || this.waffeArt === 'gewehr' || this.waffeArt === 'sturm' || this.waffeArt === 'mp' || this.waffeArt === 'werfer';
    // 23.12.: Ruhelage je Waffe (Stand, Laufen, Rennen) aus waffenhaltung.ts; ohne Eintrag wie vorher (Griff an der Flossenspitze)
    const ruhe = ruheLage(this.waffeArt, this.amBoden ? 0 : tempo, this.phase, this.ruheL, this.rutschK); // rutschPose rechnet auf die alte Ruhelage
    const ziel = fern ? { x: lang ? -0.5 : -0.56, y: lang ? 1.0 : 1.02, z: lang ? 0.45 : 0.62 } : { x: -0.36, y: 0.9, z: 0.42 }; // x so weit rechts, dass die Waffe aus der Schulterkamera neben dem Kopf bleibt
    this.hand.position.set(ruhe.x + (ziel.x - ruhe.x) * zt, ruhe.y + (ziel.y - ruhe.y) * zt, ruhe.z + (ziel.z - ruhe.z) * zt);
    // 20.12.: Langwaffe in Ruhe etwas nach außen gedreht (ruhe.ry) – Vergleich +0,55 / −0,55: `runde27/aussen_vergleich.jpg`; beim Zielen wie vorher
    this.hand.rotation.set(ruhe.rx * (1 - zt), (zt ? 0.04 : 0) + ruhe.ry * (1 - zt), ruhe.rz * (1 - zt));
    this.koerper.rotation.y = 0;
    // 23.12.: Rückstoß mit dem Körper, Trägheit, Stand-Kleinigkeiten, Nicken, Heldenpose (beim Zielen und im Schussbild 0)
    const frei = !this.amBoden && !this.rutscht && this.rutschK < 0.01 && !this.luft && !this.sitzt && this.schlag === 0 && !this.laedt && this.ladeK < 0.01 && !this.heilt && this.heilK < 0.01 && this.zieh === 0;
    this.poseFrei = frei && zt === 0 && tempo <= 0.8;
    const zu = this.hl.schritt({ art: this.waffeArt, tempo: this.amBoden ? 0 : tempo, dt, zt, frei });
    if (!this.amBoden) this.zusatzKoerper(zu); else this.koerper.position.z = 0;
    if (this.schlag > 0) {
      // Schwung in drei Abschnitten: ausholen (Waffe quer vor die linke Schulter, Oberkörper dreht ein), schnell flach nach
      // rechts vorn durchziehen (Oberkörper dreht mit und lehnt sich hinein), dann zurück in die Ruhelage
      const p = 1 - this.schlag / 0.28;
      const R = { rx: this.hand.rotation.x, ry: this.hand.rotation.y, rz: 0, x: this.hand.position.x, y: this.hand.position.y, z: this.hand.position.z, tw: 0, le: 0 };
      const A = { rx: -1.9, ry: 0, rz: -0.9, x: 0.12, y: 0.98, z: 0.1, tw: 0.45, le: -0.04 };
      const S = { rx: -0.45, ry: -0.6, rz: 1.35, x: -0.95, y: 1.2, z: 0.8, tw: -0.5, le: 0.12 }; // 23.12.: Klinge am Ende hoch und nach rechts – genau nach vorn (rx 0,05, ry 0) war sie aus der Spielkamera stark verkürzt; // Rückhand nach rechts vorn: endet aus der Spielkamera rechts vom Kopf beim Fadenkreuz
      const mix = (u: typeof R, v: typeof R, t: number) => ({ rx: u.rx + (v.rx - u.rx) * t, ry: u.ry + (v.ry - u.ry) * t, rz: u.rz + (v.rz - u.rz) * t, x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t, z: u.z + (v.z - u.z) * t, tw: u.tw + (v.tw - u.tw) * t, le: u.le + (v.le - u.le) * t });
      const q = p < 0.3 ? mix(R, A, Math.sin((p / 0.3) * Math.PI / 2)) : p < 0.55 ? mix(A, S, 1 - (1 - (p - 0.3) / 0.25) ** 3) : mix(S, R, ((p - 0.55) / 0.45) ** 2 * (3 - 2 * ((p - 0.55) / 0.45)));
      this.hand.rotation.set(q.rx, q.ry, q.rz);
      this.hand.position.set(q.x, q.y, q.z);
      this.koerper.rotation.y = q.tw;
      this.koerper.rotation.x += q.le;
      this.schlag -= dt;
    } else if (this.schlag < 0) {
      this.hand.rotation.x = -0.25; this.hand.position.z -= 0.05;
      this.schlag = Math.min(0, this.schlag + dt);
    }
    if (!this.amBoden) this.zusatzHand(zu);
    if (this.trommel) { const r = this.trommel.rotation; r.z += (this.trommelZiel - r.z) * Math.min(1, dt * 22); }
    if (this.hahn) { this.hahnT += dt; const t = this.hahnT; this.hahn.rotation.x = t < 0.03 ? 0.55 * (t / 0.03) : t < 0.1 ? 0.55 : 0.55 * Math.max(0, 1 - (t - 0.1) / 0.22); }
    {
      const an = this.laedt && fern && !this.amBoden;
      if (an && !this.ladeBereit) this.ladeStart(this.waffeArt, DINGE[this.waffeArt].waffe?.nachladen ?? 1.5); // Mitspieler und Bots: Dauer aus der Waffe
      if (!this.laedt) this.ladeBereit = false;
      if (this.ladeVorher && !this.laedt && fern && !this.amBoden) { this.schlag = -0.09; this.hl.ladeEnde(); } // fertig: Waffe schnappt hoch (wie Rückstoß, kurz)
      this.ladeVorher = this.laedt;
      this.ladeK += ((an ? 1 : 0) - this.ladeK) * Math.min(1, dt * (an ? 9 : 14));
      this.ladeZeit = an ? this.ladeZeit + dt : 0;
      if (this.ladeK > 0.01) {
        const k = this.ladeK, w = Math.sin(this.ladeZeit * 10) * 0.06 * Math.min(1, this.ladeZeit * 3); // Rütteln am Magazin
        // Langwaffe vor der Brust, Lauf etwas nach unten und innen, auf die Seite gekippt; kurze Waffe (Probe ladeschau.cjs SPIEL=1: vor der
        // Brust aus der Schulterkamera hinter dem Kopf versteckt) weiter rechts neben dem Kopf, Mündung leicht hoch – wie Magazin unten raus
        const h = this.hand.position, vor = lang ? { x: -0.4, y: 0.68, z: 0.44 } : { x: -0.5, y: 0.72, z: 0.52 }; // 23.12.: tiefer und weiter vorn, damit der linke Arm vor Brust und Hals vorbeigeht (armkopf.cjs)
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
        this.koerper.rotation.y -= 0.4 * k;
      }
    }
    let westeU = -1;
    const heilJetzt = this.waffeArt as HeilArt, heilAn = this.heilt && !this.amBoden && !this.sitzt && !!HEILEN[heilJetzt];
    // 23.12.: beim Ausklingen zählt die Art, mit der geheilt wurde – nach dem letzten Verband steht schon die Faust in der Hand, und der
    // Westen-Zweig ließ dann kurz eine Weste über den Körper gleiten (haltungrest.cjs, verband anwenden 2,4)
    if (heilAn) this.heilArtZuletzt = heilJetzt;
    const heilArt = heilAn ? heilJetzt : this.heilArtZuletzt;
    // 23.12.: Weste angelegt, aber noch eine im Stapel (Art bleibt 'weste', waffe() zieht dann nicht neu): die benutzte ist am Körper,
    // die Hand ist kurz leer und zieht die nächste von unten – vorher hing dieselbe Weste sofort wieder in der Hand (paar_weste anwenden 5/6)
    const westeJetzt = heilAn && heilArt === 'weste';
    if (this.westeVorher && !westeJetzt && this.waffeArt === 'weste') { this.zieh = 1; this.westeNeu = true; }
    this.westeVorher = westeJetzt;
    this.heilK += ((heilAn ? 1 : 0) - this.heilK) * Math.min(1, dt * 9); if (heilAn) this.heilZeit += dt; else if (this.heilK < 0.02) this.heilZeit = 0;
    if (this.heilK > 0.01) {
      const k = this.heilK, z = this.heilZeit, h = this.hand.position, r = this.hand.rotation, h2 = this.heilHand2, vor = { x: -0.14, y: 0.6, z: 0.56 };
      if (heilArt === 'verband') { h2.set(0.2, 0.74, 0.5); vor.x = 0.06; vor.y = 0.74 + Math.sin(z * 8.5) * 0.13; vor.z = 0.54 + Math.cos(z * 8.5) * 0.12; } // wickelt um den linken Arm
      else if (heilArt === 'medkit') { const u = 0.5 - 0.5 * Math.cos(z * 7.5); h2.set(0.1 + 0.26 * u, 0.98 - 0.4 * u, 0.62 - 0.14 * u); } // greift in den Kasten, tupft am Bauch
      else { const q = Math.min(1, z / HEILEN.weste.dauer), hoch = q < 0.35 ? Math.sin((q / 0.35) * Math.PI / 2) : 1 - Math.min(1, (q - 0.35) / 0.45) ** 2; vor.y = 0.5 + 0.62 * hoch + Math.sin(z * 14) * 0.02; vor.x = -0.04; vor.z = 0.55 - 0.08 * q; h2.set(0.22, vor.y + 0.1, 0.5); // über den Kopf, dann herunterziehen
        // 23.12.: ab 38 % hängt die Weste (noch nicht angelegt) über dem Kopf und wird an der Oberkante beidseitig heruntergezogen
        if (!this.westeAn && this.westeG && q > WESTE_AB) {
          const u = Math.min(1, (q - WESTE_AB) / 0.5); westeU = u * u * (3 - 2 * u);
          const o = 1 - westeU, rand = 0.76 + WESTE_HOCH * o, r = this.westeR * (1 + 0.25 * o), m = Math.min(1, (q - WESTE_AB) / 0.06);
          vor.x += (-r - vor.x) * m; vor.y += (rand - vor.y) * m; vor.z += (0.06 - vor.z) * m; h2.lerp(_lv.set(r, rand, 0.06), m);
        }
      }
      h.set(h.x + (vor.x - h.x) * k, h.y + (vor.y - h.y) * k, h.z + (vor.z - h.z) * k); r.set(r.x * (1 - k) + (heilArt === 'weste' ? 1.45 : 0) * k, r.y * (1 - k), r.z * (1 - k)); // Weste steht aufrecht, Vorderseite nach außen
      this.koerper.rotation.y += (Math.sin(z * 4.2) * 0.05 - 0.95) * k; // zur rechten Seite gedreht: aus der Spielkamera verdeckte der Rücken sonst alles
      this.koerper.rotation.x += 0.05 * k;
    }
    if (westeU >= 0 || this.westeGleitet) {
      const wg = this.westeG!, o = westeU >= 0 ? 1 - westeU : 0;
      this.westeGleitet = westeU >= 0; wg.visible = this.westeGleitet || this.westeAn;
      wg.position.y = WESTE_HOCH * o; wg.scale.set(1 + 0.25 * o, 1, 1 + 0.25 * o);
    }
    if (this.westeNeu && (this.zieh <= 0 || this.waffeArt !== 'weste')) this.westeNeu = false;
    this.hand.visible = westeU < 0 && !(this.westeNeu && this.zieh > 0.4); // Weste in der Hand weg, sobald sie über dem Kopf hängt; nach dem Anlegen erst die nächste ziehen
    if (this.zieh > 0 && !this.amBoden) {
      // 23.12.: je Waffe eigenes Ziehen (waffenhaltung.ts): ausholen, Schwung über die Lage hinaus, hart einrasten; Dauer wie vorher 0,32 s
      const h = this.hand.position, r = this.hand.rotation, e = this.ziehL;
      e.x = h.x; e.y = h.y; e.z = h.z; e.rx = r.x; e.ry = r.y; e.rz = r.z;
      const k = ziehLage(this.waffeArt, 1 - this.zieh, e, this.ruheL);
      h.set(this.ruheL.x, this.ruheL.y, this.ruheL.z); r.set(this.ruheL.rx, this.ruheL.ry, this.ruheL.rz);
      this.koerper.rotation.y += k.dreh; this.koerper.rotation.x += k.nick;
      this.zieh = Math.max(0, this.zieh - dt / ZIEH_DAUER);
      if (this.zieh === 0) this.schlag = -0.06;
    }
    this.spurAktualisieren(dt);
    if (this.zuck > 0) {
      const k = Math.sin(this.zuck * Math.PI) * (this.zuck > 0.5 ? 1 : this.zuck * 2);
      this.koerper.rotation.x += 0.34 * k * this.zuckZ * this.zuckStark; this.koerper.rotation.z -= 0.34 * k * this.zuckX * this.zuckStark;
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
    if (this.luft || this.sitzt) { this.lage = 0; this.lageT = 9; this.koerper.position.z = 0; } else this.lageSetzen(dt, tempo);
    this.rutschK += ((this.rutscht && !this.liegt && !this.luft && !this.sitzt ? 1 : 0) - this.rutschK) * Math.min(1, dt * (this.rutscht ? 13 : 9));
    if (this.rutschK > 0.01) { this.rutschZeit += dt; rutschPose(this.koerper, this.hand, this.rutschK, zt, !amBoden, this.rutschVz, this.rutschZeit); }
    this.letztQ.copy(this.koerper.quaternion); this.letztY = this.koerper.position.y;
    // Arm: Oberarm von der Schulter (im Körper) zum Ellbogen, Unterarm zur Hand, Kugel um den Griff
    // 23.12.: auch, wenn die Hand nicht an der Flossenspitze liegt (Haltung je Waffe, Ziehen, Stand) – sonst schwebte die Waffe
    const abseits = Math.hypot(this.hand.position.x - FLOSSE_SPITZE.x, this.hand.position.y - FLOSSE_SPITZE.y, this.hand.position.z - FLOSSE_SPITZE.z) > 0.08;
    const zeigen = !this.amBoden && this.waffeArt !== 'faust' && (zt > 0.5 || this.schlag > 0 || this.ladeK > 0.3 || this.heilK > 0.3 || (abseits && this.hand.visible));
    this.arm.visible = zeigen;
    // Modellflosse mitdrehen: Ruherichtung Schulter → Flossenspitze (Messung flossen.cjs: Spitze bei ~(−0,55 | 0,42)) auf Schulter → Hand
    this.heb += ((zeigen ? 1 : 0) - this.heb) * Math.min(1, dt * 14);
    this.flosse.uHeb.value = this.heb;
    // 23.12.: Flosse zeigt den Oberarm entlang (Richtung Ellbogen, etwas zum Unterarm hin) statt gerade auf die Hand
    const e1 = ellbogen(SCHULTERPUNKT, this.hand.position, -1, this.ell1);
    if (this.heb > 0.001) {
      const h = _lv.copy(e1).lerp(this.hand.position, 0.3), ziel = new THREE.Vector3(h.x - FLOSSE_DREH.x, h.y - FLOSSE_DREH.y, h.z - FLOSSE_DREH.z).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(FLOSSE_RUHE, ziel);
      const m = this.flosse.uArmDreh.value.makeTranslation(FLOSSE_DREH.x, FLOSSE_DREH.y, FLOSSE_DREH.z);
      m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-FLOSSE_DREH.x, -FLOSSE_DREH.y, -FLOSSE_DREH.z));
      // 23.12.: nur die Körpermatrix (vorher ganzer Teilbaum mit Modell und Waffe – seit der Arm auch in Ruhe zu sehen ist, verdoppelte das die Rechenzeit; three erneuert die Kinder beim Zeichnen)
      this.koerper.updateWorldMatrix(true, false);
      this.flosse.uKoerper.value.copy(this.koerper.matrixWorld); this.flosse.uKoerperInv.value.copy(this.koerper.matrixWorld).invert();
    }
    // linke Flosse: beim Zielen mit Fernwaffe an den Vorderschaft (Langwaffe) bzw. als zweite Hand an den Pistolengriff
    const zeigen2 = !this.amBoden && ((fern && (zt > 0.5 || this.ladeK > 0.4 || zu.linksAnteil > 0.3) && this.schlag >= 0) || this.heilK > 0.4);
    this.arm2.visible = zeigen2;
    this.heb2 += ((zeigen2 ? 1 : 0) - this.heb2) * Math.min(1, dt * 14);
    this.flosse.uHeb2.value = this.heb2;
    const h2 = new THREE.Vector3(lang ? 0.0 : 0.03, lang ? -0.02 : -0.04, lang ? (this.waffeArt === 'gewehr' ? 0.5 : 0.42) : 0.0);
    // beim Nachladen greift die linke Flosse ans Magazin (unter dem Gehäuse vor dem Abzug bzw. unten am Pistolengriff)
    const lh = this.ladeK > 0.01 ? this.ladeHand(this.ladeZeit / this.ladeDauer) : null, griff = LADE_GRIFF[this.waffeArt] ?? (lang ? [0, -0.16, 0.1] : [0, -0.14, -0.02]);
    if (lh) h2.lerp(_lv.set(griff[0] + (0.05 - griff[0]) * lh.durch, griff[1] + (0.07 - griff[1]) * lh.durch, griff[2] + ((lang ? 0.04 : -0.04) - griff[2]) * lh.durch), this.ladeK);
    this.hand.updateMatrix(); h2.applyMatrix4(this.hand.matrix);
    if (lh) h2.lerp(_lv.set(0.4, 0.5, 0.3), lh.huefte * this.ladeK); // Tasche an der linken Hüfte
    if (this.heilK > 0.01) h2.lerp(this.heilHand2, this.heilK);
    if (zu.linksAnteil > 0) h2.lerp(_lv.set(zu.links.x, zu.links.y, zu.links.z), zu.linksAnteil); // Stand: Magazin prüfen
    const lt = this.ladeTeil; lt.visible = !!lh?.traegt && zeigen2;
    if (lt.visible) {
      const [form, farbe, gx, gy, gz] = LADE_TEIL[this.waffeArt] ?? LADE_TEIL.pistole!; lt.geometry = form ? PATRONE_GEO : MAGAZIN_GEO; (lt.material as THREE.MeshStandardMaterial).color.setHex(farbe);
      lt.scale.set(gx, gy, gz); lt.quaternion.copy(this.hand.quaternion); lt.position.set(0, form ? 0.05 : 0.07, 0.03).applyQuaternion(this.hand.quaternion).add(h2);
    }
    const e2 = ellbogen(SCHULTERPUNKT2, h2, 1, this.ell2, this.ladeK);
    if (this.heb2 > 0.001) {
      const f = _lv.copy(e2).lerp(h2, 0.3), ziel = new THREE.Vector3(f.x - FLOSSE_DREH2.x, f.y - FLOSSE_DREH2.y, f.z - FLOSSE_DREH2.z).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(FLOSSE_RUHE2, ziel);
      const m = this.flosse.uArmDreh2.value.makeTranslation(FLOSSE_DREH2.x, FLOSSE_DREH2.y, FLOSSE_DREH2.z);
      m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-FLOSSE_DREH2.x, -FLOSSE_DREH2.y, -FLOSSE_DREH2.z));
      this.koerper.updateWorldMatrix(true, false);
      this.flosse.uKoerper.value.copy(this.koerper.matrixWorld); this.flosse.uKoerperInv.value.copy(this.koerper.matrixWorld).invert();
    }
    if (zeigen2) armSetzen(this.arm2, SCHULTERPUNKT2, e2, h2);
    if (zeigen) armSetzen(this.arm, SCHULTERPUNKT, e1, this.hand.position);
    // Magazin weg ab dem Auswerfen (haupt.ts: fallendes Magazin nach min(0,26 s, 16 % der Dauer)) bis zum Einsetzen (erster Ruck)
    const teile = this.ladeTeile(this.laedt && fern && !this.amBoden);
    const magWeg = this.waffeArt === 'gewehr' ? teile.offen > 0 : this.ladeK > 0.3 && !!MAG_KISTE[this.waffeArt] && this.ladeZeit >= Math.min(0.26, this.ladeDauer * 0.16) && this.ladeZeit < (this.ladeRucke[0]?.[0] ?? 0.5) * this.ladeDauer;
    this.magU.uMagWeg.value = magWeg ? 1 : 0;
    if (magWeg) { this.hand.updateWorldMatrix(true, false); this.magU.uMagInv.value.copy(this.hand.matrixWorld).invert(); }
  }
}
/** Rund 3000 Punkte des Modells im Körperraum (Ruhehaltung) für die Höhe beim Liegen */
function koerperPunkte(koerper: THREE.Object3D, k: THREE.Object3D): Float32Array {
  koerper.updateMatrixWorld(true);
  const inv = koerper.matrixWorld.clone().invert(), mw = new THREE.Matrix4(), v = new THREE.Vector3(), aus: number[] = []; let n = 0;
  k.traverse((o) => { if ((o as THREE.Mesh).isMesh) n += (o as THREE.Mesh).geometry.attributes.position.count; });
  const weite = Math.max(1, Math.floor(n / 3000));
  k.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh) return;
    mw.multiplyMatrices(inv, me.matrixWorld); const zahl = me.geometry.attributes.position.count;
    for (let i = 0; i < zahl; i += weite) { me.getVertexPosition(i, v).applyMatrix4(mw); aus.push(v.x, v.y, v.z); }
  });
  return new Float32Array(aus);
}
/** Höhe des Körperursprungs, damit der gedrehte Körper aufliegt: Das unterste Hundertstel berührt den Boden, kein Punkt sinkt mehr als 2 cm ein.
 *  Ohne Punkte (Modell lädt noch) die alte feste Höhe */
export function liegeHoehe(punkte: ArrayLike<number>, dreh: THREE.Euler): number {
  if (punkte.length < 3) return 0.34;
  const e = new THREE.Matrix4().makeRotationFromEuler(dreh).elements, h: number[] = [];
  for (let i = 0; i + 2 < punkte.length; i += 3) h.push(e[1] * punkte[i] + e[5] * punkte[i + 1] + e[9] * punkte[i + 2]);
  h.sort((a, b) => a - b); return Math.max(-h[Math.floor(h.length * 0.01)], -h[0] - 0.02);
}
interface Liegt { x: number; z: number; a: [number, number] }
/** Wie sehr zwei liegende Körper ineinander liegen (0 = frei): Punkte entlang der Achse von den Füßen zum Kopf, Halbmesser zusammen 0,7 m */
export function liegeUeber(p: Liegt, q: Liegt): number {
  let n = 0; for (const u of [0.15, 0.5, 0.85]) for (const w of [0.15, 0.5, 0.85]) n += Math.max(0, 0.7 - Math.hypot(p.x + p.a[0] * u - q.x - q.a[0] * w, p.z + p.a[1] * u - q.z - q.a[1] * w)); return n;
}
/** Sturzrichtung [rx, rz]: die gewünschte, wenn dort niemand liegt und der Boden eben ist, sonst die freieste (vorn, hinten, schräg oder auf die Seite);
 *  wer kroch, bleibt auf dem Bauch. stufe = Unebenheit unter dem Körper in m */
export function liegeWahl(ort: { x: number; z: number }, rx: number, rz: number, andere: Liegt[], achse: (rx: number, rz: number) => [number, number], nurBauch = false, stufe: (a: [number, number]) => number = () => 0): [number, number] {
  const last = (a: number, b: number) => { const w = achse(a, b); return andere.reduce((n, q) => n + liegeUeber({ ...ort, a: w }, q), 0) + 4 * stufe(w); };
  let best: [number, number] = [rx, rz], wert = last(rx, rz); if (wert <= 0) return best;
  for (const a of nurBauch ? [rx] : [rx, -rx]) for (const b of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.45, -1.45]) { const w = last(a, b); if (w < wert - 0.02) { wert = w; best = [a, b]; } }
  return best;
}
/** Boden unter dem liegenden Körper: Steigung entlang der Achse und wie weit er darüber angehoben werden muss, damit keine Stufenkante hineinragt */
export function liegeGrund(hoehe: (weg: number) => number): { steigung: number; heben: number } {
  const wege = [0, 0.2, 0.4, 0.6, 0.8, 1, 1.15], h = wege.map(hoehe), steigung = Math.max(-0.7, Math.min(0.7, (h[6] - h[0]) / 1.15));
  return { steigung, heben: Math.max(...h.map((v, i) => v - steigung * wege[i])) };
}
const SCHULTERPUNKT = new THREE.Vector3(-0.3, 0.9, 0.04), OBEN = new THREE.Vector3(0, 1, 0);
/** 23.12.: Arm mit Ellbogen – Längen (Körperraum, m) und Teile; Röhren laufen von 0 bis 1 entlang y und werden auf die Länge gestreckt */
export const OBERARM = 0.25, UNTERARM = 0.27;
const OBERARM_GEO = new THREE.CylinderGeometry(0.062, 0.075, 1, 10, 1, true).translate(0, 0.5, 0);
const UNTERARM_GEO = new THREE.CylinderGeometry(0.056, 0.064, 1, 10, 1, true).translate(0, 0.5, 0);
const ELLBOGEN_GEO = new THREE.SphereGeometry(0.066, 10, 8), FAUST_GEO = new THREE.SphereGeometry(0.075, 10, 8);
const _ea = new THREE.Vector3(), _eb = new THREE.Vector3(), _ec = new THREE.Vector3();
/** Ellbogen zwischen Schulter s und Hand h (Zwei-Knochen-Lösung): knickt nach unten, außen (seite −1 rechts, +1 links) und etwas nach hinten.
 *  Ist die Hand weiter weg als der gestreckte Arm, liegt der Ellbogen auf der Geraden (die Röhren strecken sich dann mit) */
export function ellbogen(s: THREE.Vector3, h: THREE.Vector3, seite: number, ziel: THREE.Vector3, vorn = 0) {
  const d = _ea.subVectors(h, s), l = d.length() || 1e-6; d.divideScalar(l);
  const a = OBERARM, b = UNTERARM;
  if (l >= a + b - 1e-4) {
    if (vorn <= 0) return ziel.copy(s).addScaledVector(d, l * a / (a + b));
    // gestreckt quer vor dem Körper: Oberarm trotzdem nach vorn unten (nicht auf geradem Weg am Hals entlang), Unterarm überbrückt den Rest
    return ziel.copy(_ec.copy(d).add(_eb.set(0, -0.385 * vorn, 0.595 * vorn)).normalize()).multiplyScalar(a).add(s);
  }
  const x = (a * a - b * b + l * l) / (2 * l), y = Math.sqrt(Math.max(0, a * a - x * x));
  const pol = _eb.set(seite * 0.55 * (1 - vorn * 0.6), -1, -0.35 + vorn * 1.15); // vorn 1: Ellbogen tief und nach vorn (Arm quer vor der Brust)
  pol.addScaledVector(d, -pol.dot(d)); // senkrecht zur Armrichtung, sonst stimmen Ober- und Unterarmlänge nicht
  if (pol.lengthSq() < 1e-6) pol.set(seite, 0, 0).addScaledVector(d, -d.x * seite);
  pol.normalize();
  return ziel.copy(s).addScaledVector(d, x).addScaledVector(pol, y);
}
/** Röhre (0..1 entlang y) von p nach q legen */
function roehreLegen(m: THREE.Object3D, p: THREE.Vector3, q: THREE.Vector3) {
  const d = _ec.subVectors(q, p), l = d.length() || 1e-6;
  m.position.copy(p); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(OBEN, d.divideScalar(l));
}
/** Arm-Gruppe (Oberarm, Unterarm, Ellbogen, Faust) auf Schulter, Ellbogen und Hand setzen */
function armSetzen(arm: THREE.Group, s: THREE.Vector3, e: THREE.Vector3, h: THREE.Vector3) {
  const [ober, unter, ell, faust] = arm.children;
  roehreLegen(ober, s, e); roehreLegen(unter, e, h); ell.position.copy(e); faust.position.copy(h);
}
const FLOSSE_DREH = new THREE.Vector3(-0.36, 0.74, 0), FLOSSE_RUHE = new THREE.Vector3(-0.19, -0.32, 0).normalize();
const SCHULTERPUNKT2 = new THREE.Vector3(0.3, 0.9, 0.04), FLOSSE_DREH2 = new THREE.Vector3(0.36, 0.74, 0), FLOSSE_RUHE2 = new THREE.Vector3(0.19, -0.32, 0).normalize();
/** Was die linke Hand beim Nachladen bringt: rund?, Farbe, Maße (m) */
const MAGAZIN_GEO = new THREE.BoxGeometry(1, 1, 1), PATRONE_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2), _lv = new THREE.Vector3();
const LADE_TEIL: Record<string, [boolean, number, number, number, number]> = { pistole: [false, 0x23262b, 0.05, 0.15, 0.07], mp: [false, 0x23262b, 0.055, 0.24, 0.08], sturm: [false, 0x23262b, 0.06, 0.26, 0.1], schrot: [true, 0xb02a20, 0.06, 0.06, 0.13], revolver: [true, 0xc79a3c, 0.04, 0.04, 0.1], gewehr: [true, 0xc79a3c, 0.04, 0.04, 0.14], werfer: [true, 0x55602c, 0.13, 0.13, 0.42] };
/** Wo sie ansetzt (Raum der Waffenhand), wenn nicht am Magazin unten */
/** 23.12.: Weste – ab welchem Anteil der Anlegedauer sie über dem Körper hängt und wie hoch (m) über der Endlage */
const WESTE_AB = 0.38, WESTE_HOCH = 0.5;
/** 23.12.: Magazinkiste im Handraum (Messung magseite.cjs an Tripo- und gebauter Waffe): [y oben, y unten, z hinten, z vorn, z-Versatz unten] */
const MAG_KISTE: Partial<Record<Art, [number, number, number, number, number, number?]>> = { pistole: [-0.118, -0.155, -0.065, 0.045, 0], mp: [-0.03, -0.34, 0.075, 0.2, 0.06], sturm: [-0.06, -0.48, 0.09, 0.29, 0.06],
  gewehr: [0.108, -0.005, -0.05, 0.035, 0.03, 0.05] }; // Jagdgewehr hat kein Kastenmagazin: hier der Verschlusshebel, nur außen am Schaft (|x| ab dem 6. Wert)
const HUELSE_GEO = new THREE.CylinderGeometry(0.0068, 0.0068, 0.003, 10).rotateX(Math.PI / 2), HUELSE_MAT = new THREE.MeshStandardMaterial({ color: 0xc79a3c, roughness: 0.4, metalness: 0.5 });
const FENSTER_MAT = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 1 }), STAHL_MAT = new THREE.MeshStandardMaterial({ color: 0x8a9099, roughness: 0.35, metalness: 0.6 });
const LADE_GRIFF: Record<string, [number, number, number]> = { schrot: [0.02, -0.1, 0.16], revolver: [0.1, 0.05, -0.05], gewehr: [0.05, 0.08, 0.1], werfer: [0, 0, 0.5] };
