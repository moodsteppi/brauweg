// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/autos.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Fahrbare Autos zeichnen (12.12. abends): Tripo-Kleinwagen (rot, verstaubt) – rot heißt fahrbar, die grauen/bunten Kulissenautos
// in den Kacheln fahren nicht. Fremde Wagen werden wie die anderen Spieler mit 110 ms Verzug zwischen zwei Ständen geglättet; den
// eigenen (am Steuer) zeichnet haupt.ts aus der Vorhersage.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FZ, sitzPunkt, type FahrzeugZeile } from '../../../raid-kern/src/fahrzeuge.ts';

const VERZUG = 110;
/** Länge des Modells in m (Kleinwagen ~3,9 m) */
const LAENGE = 3.9;
/** Tripo-Modell: Länge entlang z; Front nach MODELL_VORN (+1 = +z) – per Bild geprüft (`runde19/auto_*.png`) */
export const MODELL_VORN = -1;
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Lichtkegel auf der Fahrbahn (nachts, Wagen mit Fahrer): additives Trapez 1,9–16 m vor der Mitte, kein echtes Licht (Handy) */
const kegelMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uStaerke: { value: 0 } },
  vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uStaerke; varying vec2 vU;
    void main() {
      float l = vU.y, b = abs(vU.x - 0.5) * 2.0;
      float a = smoothstep(0.0, 0.08, l) * pow(1.0 - l, 1.6) * (1.0 - smoothstep(0.55, 1.0, b));
      gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * a * uStaerke * 0.55, 1.0);
    }`,
});
const kegelGeo = (() => {
  // Trapez: hinten 1,4 m breit, vorn 7 m; leicht über dem Boden gegen Flimmern
  const g = new THREE.BufferGeometry();
  const v = [-0.7, 0.06, 1.9, 0.7, 0.06, 1.9, 3.5, 0.06, 16, -3.5, 0.06, 16];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0.3, 0, 0.7, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  return g;
})();
const vornMat = new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const hintenMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const leuchtGeo = new THREE.CircleGeometry(0.16, 12);

export interface Lage { x: number; y: number; z: number; kurs: number }

// 12.12. spät (Robin: Video „A city you can blow up“): Schaden sichtbar – angeschlagen raucht der Motor, brennend schlagen Flammen aus
// dem Motorraum (additive Sprites, flackernd) mit dicker schwarzer Rauchsäule, als Wrack verkohlt (eigenes dunkles Material) und
// qualmt noch eine Weile; bei der Explosion springt der Wagen hoch und dreht sich (nur Bild, der Server lässt ihn stehen)
function weichTextur(innen: string, aussen: string) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 6; i++) {
    const x = 32 + (Math.random() - 0.5) * 16, y = 32 + (Math.random() - 0.5) * 16, r = 12 + Math.random() * 14;
    const v = g.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, innen); v.addColorStop(1, aussen);
    g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}
// Flammen: deckend orange (additiv verschwanden sie im Tageslicht), darüber ein kleiner additiver Glutkern
function flammenTextur() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 5; i++) {
    const x = 32 + (Math.random() - 0.5) * 14, y = 80 - i * 12, r = 26 - i * 4;
    const v = g.createRadialGradient(x, y, 0, x, y, r);
    v.addColorStop(0, 'rgba(255,200,80,0.95)'); v.addColorStop(0.5, 'rgba(255,110,20,0.75)'); v.addColorStop(1, 'rgba(200,40,0,0)');
    g.fillStyle = v; g.fillRect(0, 0, 64, 128);
  }
  return new THREE.CanvasTexture(c);
}
const flammeMat = new THREE.SpriteMaterial({ map: flammenTextur(), color: 0xffffff, transparent: true, depthWrite: false });
const glutMat = new THREE.SpriteMaterial({ map: weichTextur('rgba(255,240,200,1)', 'rgba(255,150,40,0)'), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const qualmTex = weichTextur('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');
interface Qualm { s: THREE.Sprite; v: THREE.Vector3; alter: number; dauer: number; gross: number }

const lochStrahl = new THREE.Raycaster(), lochGeo = new THREE.PlaneGeometry(1, 1);
export class Autos {
  readonly gruppe = new THREE.Group();
  private vorlage: THREE.Object3D | null = null;
  private wagen = new Map<number, THREE.Object3D>();
  private verlauf: { zeit: number; f: Map<number, FahrzeugZeile> }[] = [];
  private gezeichnet = new Map<number, Lage>();
  /** Teilnehmer-Id → [Fahrzeug-Id, Platz] aus dem letzten Stand */
  readonly sitzt = new Map<number, [number, number]>();
  /** letzte Zeilen nach Id */
  readonly zeilen = new Map<number, FahrzeugZeile>();

  // Handy: Last am Markt +0,8 ms mit allen 36 Wagen und Schatten – daher dort ohne Schatten
  private lichter = new Map<number, THREE.Object3D>();
  /** Rauchwolken aller Wagen (gepoolt), Flammen je brennendem Wagen, Wrack-Material, Hüpfer nach der Explosion */
  private qualm: Qualm[] = [];
  private qualmFrei: THREE.Sprite[] = [];
  private flammen = new Map<number, THREE.Sprite[]>();
  private wrackMat: THREE.Material | null = null;
  private hopp = new Map<number, number>();
  private qualmTakt = new Map<number, number>();
  /** Explosion am Wagen (Ereignis 'bumm'): Hüpfer starten */
  bumm(id: number) { this.hopp.set(id, 0); }

  /** handy: Schatten aus, nur bis 120 m sichtbar; nacht: Nachtanteil der Stadt (0..1) für die Lichter */
  constructor(private handy = false, private nacht: { value: number } = { value: 0 }) {
    this.fernAb = handy ? 30 : 80;
    lader.loadAsync('modelle/auto.glb').then((g) => {
      const m = g.scene;
      const box = new THREE.Box3().setFromObject(m), groesse = box.getSize(new THREE.Vector3());
      const s = LAENGE / groesse.z;
      m.scale.setScalar(s);
      const mitte = box.getCenter(new THREE.Vector3());
      m.position.set(-mitte.x * s, -box.min.y * s, -mitte.z * s);
      m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = !this.handy; o.receiveShadow = !this.handy; } });
      const h = new THREE.Group(); h.add(m);
      if (MODELL_VORN < 0) { m.rotation.y = Math.PI; m.position.x *= -1; m.position.z *= -1; }
      this.vorlage = h; this.wrackAnlegen(m);
      for (const w of this.wagen.values()) this.modellRein(w);
      // 12.12. abends: Fernfassung (meshoptimizer, 1.308 statt 7.310 Dreiecke, ohne eigene Textur – nimmt das Material des
      // Hauptmodells). Handy-Last am Markt: ~19 Wagen kosteten 140.000 Dreiecke
      let mat: THREE.Material | null = null;
      m.traverse((o) => { if (!mat && (o as THREE.Mesh).isMesh) mat = (o as THREE.Mesh).material as THREE.Material; });
      lader.loadAsync('modelle/auto_fern.glb').then((gf) => {
        const mf = gf.scene;
        mf.scale.copy(m.scale); mf.position.copy(m.position); mf.rotation.copy(m.rotation);
        mf.traverse((o) => { if ((o as THREE.Mesh).isMesh) { if (mat) (o as THREE.Mesh).material = mat; o.castShadow = false; o.receiveShadow = !this.handy; } });
        const hf = new THREE.Group(); hf.add(mf);
        this.fernVorlage = hf;
        for (const w of this.wagen.values()) this.modellRein(w);
      }).catch(() => { /* ohne Fernfassung: immer das volle Modell */ });
    });
  }

  private fernVorlage: THREE.Object3D | null = null;
  /** ab hier die Fernfassung (Proben stellen 0 für den Vergleich) */
  fernAb = 80;
  /** volles Modell und Fernfassung einhängen, sobald geladen (vorher fehlte das Modell, wenn die Lichter zuerst kamen) */
  private modellRein(w: THREE.Object3D) {
    if (this.vorlage && !w.userData.nah) { w.userData.nah = this.vorlage.clone(); w.add(w.userData.nah); }
    if (this.fernVorlage && !w.userData.fern) { w.userData.fern = this.fernVorlage.clone(); w.userData.fern.visible = false; w.add(w.userData.fern); }
  }

  stand(f: FahrzeugZeile[] | undefined, zeit: number) {
    if (!f) return;
    const m = new Map<number, FahrzeugZeile>();
    this.sitzt.clear();
    for (const r of f) {
      m.set(r[0], r); this.zeilen.set(r[0], r);
      for (let p = 0; p < FZ.SITZE; p++) if (r[8 + p] >= 0) this.sitzt.set(r[8 + p], [r[0], p]);
    }
    this.verlauf.push({ zeit, f: m });
    if (this.verlauf.length > 30) this.verlauf.shift();
  }

  /** gezeichnete Lage eines Wagens (Figuren darin, Kamera der Mitfahrer) */
  lage(id: number): Lage | undefined { return this.gezeichnet.get(id); }

  /** Sitz in Weltkoordinaten (Daten-x/y) für eine Figur im Wagen */
  sitzLage(id: number): Lage | undefined {
    const s = this.sitzt.get(id); if (!s) return undefined;
    const l = this.gezeichnet.get(s[0]); if (!l) return undefined;
    return { ...sitzPunkt(l, s[1]), z: l.z, kurs: l.kurs };
  }

  /** Bodenhöhe des Wagens am Punkt (näher als r), sonst null */
  wagenZ(x: number, y: number, r: number): number | null {
    for (const l of this.gezeichnet.values()) if (Math.hypot(l.x - x, l.y - y) < r) return l.z;
    return null;
  }

  /** steht ein Wagen (gezeichnete Lage) näher als r am Punkt? – Einschlag als Metall */
  naheWagen(x: number, y: number, z: number, r: number): boolean {
    for (const l of this.gezeichnet.values()) if (Math.abs(l.x - x) < r && Math.abs(l.y - y) < r && Math.abs(l.z + 0.7 - z) < 1.5 && Math.hypot(l.x - x, l.y - y) < r) return true;
    return false;
  }

  /** Einschussloch im Blech (13.12.): Strahl vom Schützen gegen das Modell des nahen Wagens, Loch als Kind des Wagens (fährt mit),
   *  12 je Wagen, gleiches Material wie die Wandlöcher; Datenkoordinaten. true, wenn ein Wagen getroffen wurde */
  einschuss(von: [number, number, number], bis: [number, number, number], mat: THREE.Material, gross = 1): boolean {
    const a = new THREE.Vector3(von[0], von[2], -von[1]), b = new THREE.Vector3(bis[0], bis[2], -bis[1]), r = b.clone().sub(a), len = r.length();
    if (len < 0.01) return false;
    for (const [id, l] of this.gezeichnet) {
      if (Math.hypot(l.x - bis[0], l.y - bis[1]) > 3.5) continue;
      const w = this.wagen.get(id); if (!w || !w.visible || !w.userData.nah) continue;
      w.updateMatrixWorld(true);
      lochStrahl.set(a, r.clone().divideScalar(len)); lochStrahl.far = len + 0.8;
      const hit = lochStrahl.intersectObject(w.userData.nah, true)[0];
      if (!hit || !hit.face) continue;
      const inv = w.matrixWorld.clone().invert(), n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (n.dot(r) > 0) n.negate();
      const p = hit.point.clone().applyMatrix4(inv), nl = n.transformDirection(inv);
      let im = w.userData.loecher as THREE.InstancedMesh | undefined;
      if (!im) { im = new THREE.InstancedMesh(lochGeo, mat, 12); im.count = 0; im.frustumCulled = false; im.renderOrder = 1; w.add(im); w.userData.loecher = im; w.userData.lochNr = 0; }
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nl).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * Math.PI * 2));
      const s = (0.08 + Math.random() * 0.03) * gross, i = (w.userData.lochNr++) % 12;
      im.setMatrixAt(i, new THREE.Matrix4().compose(p.addScaledVector(nl, 0.008), q, new THREE.Vector3(s, s, 1)));
      im.count = Math.max(im.count, i + 1); im.instanceMatrix.needsUpdate = true;
      return true;
    }
    return false;
  }

  /** nächster Wagen zu Fuß (HUD-Hinweis): Abstand und freier Platz (−1 voll) */
  naechstes(x: number, y: number, z: number): { id: number; d: number; platz: number } | null {
    let best: { id: number; d: number; platz: number } | null = null;
    for (const r of this.zeilen.values()) {
      const d = Math.hypot(r[1] - x, r[2] - y);
      if (d < FZ.REICHWEITE && Math.abs(r[3] - z) < 2 && (!best || d < best.d)) best = { id: r[0], d, platz: [r[8], r[9], r[10], r[11]].indexOf(-1) };
    }
    return best;
  }

  /** Scheinwerfer (zwei helle Scheiben vorn), Rücklichter, Lichtkegel auf der Fahrbahn – Wagenkoordinaten: +z vorn */
  private lichtBauen(): THREE.Object3D {
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const v = new THREE.Mesh(leuchtGeo, vornMat); v.position.set(s * 0.58, 0.72, 1.97); g.add(v);
      const h = new THREE.Mesh(leuchtGeo, hintenMat); h.scale.setScalar(0.5); h.position.set(s * 0.55, 0.88, -1.96); h.rotation.y = Math.PI; g.add(h);
    }
    const k = new THREE.Mesh(kegelGeo, kegelMat); k.renderOrder = 2; g.add(k);
    return g;
  }

  /** eigen: der Wagen, den man selbst fährt, mit vorhergesagter Lage */
  zeichnen(dt: number, eigen?: { id: number } & Lage, um?: { x: number; y: number }) {
    const weit = this.handy ? 120 : 260;
    if (this.verlauf.length === 0) return;
    const ziel = performance.now() - VERZUG;
    let a = this.verlauf[0], b = this.verlauf[this.verlauf.length - 1];
    for (let i = 0; i + 1 < this.verlauf.length; i++) {
      if (this.verlauf[i].zeit <= ziel && this.verlauf[i + 1].zeit >= ziel) { a = this.verlauf[i]; b = this.verlauf[i + 1]; break; }
    }
    const n = Math.min(1, Math.max(0, (this.nacht.value - 0.15) / 0.5));
    kegelMat.uniforms.uStaerke.value = n; vornMat.opacity = n; hintenMat.opacity = 0.8 * n;
    const t = b.zeit > a.zeit ? Math.min(1, Math.max(0, (ziel - a.zeit) / (b.zeit - a.zeit))) : 1;
    for (const rb of b.f.values()) {
      const ra = a.f.get(rb[0]) ?? rb;
      let l: Lage;
      if (eigen && eigen.id === rb[0]) l = { x: eigen.x, y: eigen.y, z: eigen.z, kurs: eigen.kurs };
      else {
        let dk = rb[4] - ra[4]; dk = Math.atan2(Math.sin(dk), Math.cos(dk));
        l = { x: ra[1] + (rb[1] - ra[1]) * t, y: ra[2] + (rb[2] - ra[2]) * t, z: ra[3] + (rb[3] - ra[3]) * t, kurs: ra[4] + dk * t };
      }
      this.gezeichnet.set(rb[0], l);
      let w = this.wagen.get(rb[0]);
      if (!w) {
        w = new THREE.Group();
        this.modellRein(w);
        this.wagen.set(rb[0], w); this.gruppe.add(w);
      }
      // Daten (x Ost, y Nord) → three (x, z = −y); Kurs 0 = Norden (−z in three), im Uhrzeigersinn
      const dw = um ? Math.hypot(l.x - um.x, l.y - um.y) : 0;
      w.visible = dw < weit;
      // nah das volle Modell, weiter weg die Fernfassung (Handy ab 30 m, PC ab 80 m)
      if (w.userData.fern) { const nah = dw < this.fernAb; w.userData.nah.visible = nah; w.userData.fern.visible = !nah; }
      // Licht an, sobald jemand am Steuer sitzt (Motor läuft) – nur nachts sichtbar
      const an = rb[8] >= 0 && n > 0.05 && w.visible;
      let li = this.lichter.get(rb[0]);
      if (an && !li) { li = this.lichtBauen(); this.lichter.set(rb[0], li); w.add(li); }
      if (li) li.visible = an;
      w.position.set(l.x, l.z, -l.y);
      w.rotation.y = Math.PI - l.kurs;
      w.rotation.x = 0; w.rotation.z = 0;
      const zustand = rb[12] ?? 0;
      if (w.visible) this.schadenZeigen(rb[0], w, zustand, dt);
      // Hüpfer nach der Explosion: 1,1 s, bis 1,6 m hoch, kippt und dreht sich, landet wieder
      const h = this.hopp.get(rb[0]);
      if (h !== undefined) {
        const tt = h / 1.1, hoch = Math.sin(Math.min(1, tt) * Math.PI) * 1.6;
        w.position.y += hoch; w.rotation.z += Math.sin(Math.min(1, tt) * Math.PI) * 0.7; w.rotation.x += Math.sin(Math.min(1, tt) * Math.PI * 2) * 0.25;
        if (h + dt > 1.1) this.hopp.delete(rb[0]); else this.hopp.set(rb[0], h + dt);
      }
      if (zustand === 3) { w.position.y -= 0.12; w.rotation.z += 0.04; } // Reifen verbrannt: sackt ab
      // leichtes Nicken beim Beschleunigen/Bremsen wäre schön – bisher starr
    }
    // Rauch weiterrechnen
    for (let i = this.qualm.length - 1; i >= 0; i--) {
      const q = this.qualm[i]; q.alter += dt;
      if (q.alter >= q.dauer) { q.s.visible = false; this.qualmFrei.push(q.s); this.qualm.splice(i, 1); continue; }
      q.s.position.addScaledVector(q.v, dt); q.v.y *= 1 - dt * 0.15;
      const k = q.alter / q.dauer;
      q.s.scale.setScalar(q.gross * (0.6 + k * 2.2));
      (q.s.material as THREE.SpriteMaterial).opacity = Math.min(1, q.alter * 4) * (1 - k) ** 1.3 * 0.85;
    }
  }

  private qualmDazu(x: number, y: number, z: number, dunkel: number, gross: number, dauer: number, steigen = 1) {
    if (this.qualm.length > (this.handy ? 70 : 160)) return;
    let s = this.qualmFrei.pop();
    if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: qualmTex, transparent: true, depthWrite: false })); this.gruppe.add(s); }
    s.visible = true; (s.material as THREE.SpriteMaterial).color.setScalar(dunkel); (s.material as THREE.SpriteMaterial).rotation = Math.random() * 6.28;
    s.position.set(x + (Math.random() - 0.5) * 0.4, z, -y + (Math.random() - 0.5) * 0.4);
    this.qualm.push({ s, v: new THREE.Vector3((Math.random() - 0.5) * 0.4 + 0.25, (1.4 + Math.random() * 0.8) * steigen, (Math.random() - 0.5) * 0.4), alter: 0, dauer, gross });
  }

  /** verkohlter Lack – gleich nach dem Laden angelegt und mit übersetzt (21.12.: entstand erst bei der ersten Explosion = Standbild) */
  private wrackAnlegen(vorlage: THREE.Object3D) {
    let me: THREE.Mesh | null = null;
    vorlage.traverse((o) => { if (!me && (o as THREE.Mesh).isMesh) me = o as THREE.Mesh; });
    if (!me) return;
    const m = ((me as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
    m.color.setRGB(0.3, 0.28, 0.27); m.roughness = 1; m.metalness = 0.1;
    // Lack verkohlt: Textur entsättigt (sonst blieb der Wagen dunkelrot), stellenweise fast schwarz
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  { float gr = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = vec3(gr) * vec3(0.55, 0.5, 0.46); }'); };
    m.customProgramCacheKey = () => 'wrack';
    this.wrackMat = m;
    const v = new THREE.Mesh((me as THREE.Mesh).geometry, m); v.visible = false; v.castShadow = v.receiveShadow = !this.handy; this.gruppe.add(v);
  }

  /** Rauch/Flammen/Wrack je Zustand (1 angeschlagen, 2 brennt, 3 Wrack) */
  private schadenZeigen(id: number, w: THREE.Object3D, zustand: number, dt: number) {
    // Motorraum vorn: Wagenmitte + 1,3 m in Fahrtrichtung (Daten), 0,9 m hoch
    const vx = -Math.sin(w.rotation.y - Math.PI) , vz = -Math.cos(w.rotation.y - Math.PI);
    const mx = w.position.x + vx * 1.3, mz = w.position.z + vz * 1.3, my = w.position.y + 0.9;
    let fl = this.flammen.get(id);
    if (zustand === 2 || zustand === 3) {
      if (!fl) { fl = [0, 1, 2, 3, 4].map((i) => { const s = new THREE.Sprite(i === 4 ? glutMat : flammeMat); this.gruppe.add(s); return s; }); this.flammen.set(id, fl); }
      const t = performance.now() / 1000, stark = zustand === 2 ? 1 : 0.45;
      fl.forEach((s, i) => {
        const fx = (i - 1.5) * 0.35, f = 0.75 + 0.35 * Math.sin(t * (9 + i * 3) + i * 2) + 0.2 * Math.sin(t * 23 + i);
        if (i === 4) { s.position.set(mx, my + 0.15, mz); s.scale.setScalar((1.1 + 0.3 * Math.sin(t * 17)) * stark); s.visible = true; return; }
        s.position.set(mx + vz * fx * 0.5 - vx * (i % 2) * 0.6, my + 0.35 + f * 0.45 * stark, mz - vx * fx * 0.5 - vz * (i % 2) * 0.6);
        s.scale.set((0.8 * f + 0.3) * stark, (1.7 * f + 0.4) * stark, 1);
        s.visible = true;
      });
    } else if (fl) fl.forEach((s) => { s.visible = false; });
    if (zustand >= 1) {
      // Rauch: angeschlagen grau und dünn, brennend schwarz und dicht, Wrack noch eine Weile dunkel
      const takt = zustand === 2 ? 0.09 : zustand === 3 ? 0.35 : 0.5;
      const r = (this.qualmTakt.get(id) ?? 0) + dt;
      if (r > takt) { this.qualmTakt.set(id, 0); this.qualmDazu(mx, -mz, my + (zustand === 2 ? 1.0 : 0.4), zustand === 1 ? 0.5 : zustand === 2 ? 0.06 : 0.1, zustand === 2 ? 2.4 : 1.0, zustand === 2 ? 6 : 3, zustand === 2 ? 1.7 : 1); }
      else this.qualmTakt.set(id, r);
    }
    if (zustand === 3 && !w.userData.verkohlt && w.userData.nah && this.wrackMat) {
      w.traverse((o) => { if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && !(o as THREE.Mesh).material.hasOwnProperty('uniforms') && (o as THREE.Mesh).material !== vornMat && (o as THREE.Mesh).material !== hintenMat) (o as THREE.Mesh).material = this.wrackMat!; });
      w.userData.verkohlt = true;
    }
  }
}
