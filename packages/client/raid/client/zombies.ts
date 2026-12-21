// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/zombies.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Zombies zeichnen: Tripo-Modell mit Animationen (Stehen, Schlurfen, Rennen, Schlagen, Fallen),
// zwischen zwei Ständen geglättet. Bis das Modell geladen ist, stehen graue Platzhalter da.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelettKlon } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ZombieZeile } from '../../../raid-kern/src/protokoll.ts';
import { ZOMBIE_ARTEN, SCHREIER, BLAEHER, POLIZIST, RIESE, STAMPF_R, STAMPF_LAUERN, WURF_R, WURF_AUSHOLEN } from '../../../raid-kern/src/zombies.ts';
import { hauptachsen } from './dinge.ts';
import type { Stand } from './netz.ts';
import { TaktAchse } from './taktachse.ts';

/** 12.12. Zombiearten im Bild: Größe (Koloss zusätzlich breiter), Farbton des Tripo-Modells je Art und Variante, Tempo der Clips.
 *  Schlurfer in vier Tönen (wie bisher, grünlich, warm, fahl), Läufer heller und schmaler, Axtmann dunkler mit Axt, Koloss
 *  dunkel graugrün, breit und schwer. */
const ART_BILD: { breite: number; toene: [number, number, number][]; clip: number }[] = [
  // Töne deutlicher (12.12. 12:50, v2 kaum unterscheidbar): grünstichig, warm/verdreckt, bläulich-fahl
  { breite: 1, toene: [[1, 1, 1], [0.78, 0.96, 0.7], [1.14, 0.9, 0.74], [0.76, 0.84, 1.04]], clip: 1 },
  { breite: 0.92, toene: [[1.22, 1.16, 1.04], [1.1, 1.18, 1.14]], clip: 1.12 },
  { breite: 1.06, toene: [[0.82, 0.76, 0.68], [0.78, 0.8, 0.72]], clip: 0.92 },
  { breite: 1.18, toene: [[0.62, 0.7, 0.58]], clip: 0.72 },
  // Schreier (13.12.): fahl-rötlich, etwas schmaler; 07:30 nach Bild schreier_v1 (kaum vom Schlurfer zu unterscheiden):
  // deutlich blasser und kräftiger rot, schmaler und hager
  { breite: 0.84, toene: [[1.5, 0.92, 0.88]], clip: 1.05 },
  // Bläher (13.12.): aufgedunsen breit, gelbgrün-fahl, schwerfällig
  { breite: 1.42, toene: [[1.08, 1.22, 0.62]], clip: 0.8 },
  // Polizist (19.12. Abend): kühl-bläulich, dazu Weste mit Schriftzug und Mütze (westeAnziehen)
  { breite: 1.04, toene: [[0.74, 0.82, 1.1]], clip: 0.98 },
  // Riese (19.12. Abend, Boss): dunkel rotbraun-grau, sehr breit, schwerfällig; glühende Augen und Eisenträger (rieseAusstatten)
  { breite: 1.28, toene: [[0.58, 0.44, 0.42]], clip: 0.6 },
];

const VERZUG = 110;
/** Vorbeugen des Koloss im Stapf-Gang (rad, um die Querachse der Hüfte) */
const KOLOSS_BEUGE = -0.3;
const HOEHE = 1.8;
/** Drehung des eigenen Riesenmodells um y, damit es entlang +z schaut (Tripo-Ausgabe; nach dem ersten Bild festgelegt) */
const RIESE_DREH = -Math.PI / 2;
/** Anhebung des liegenden Riesenmodells (Rumpfdicke über dem Drehpunkt an den Füßen) */
const RIESE_LIEGT = 0.5;
/** Dauer des Durchschwungs nach dem Abwurf (s) */
const WURF_DURCH = 0.38;
/** Reihenfolge der Clips im Export */
/** Root Motion entfernen: linearen Trend der Hüftspur (erster → letzter Schlüssel) abziehen, das Wippen bleibt (13.12. Stapfen, 19.12. Gehen/Rennen) */
function ohneWurzel(c: THREE.AnimationClip, mitte = false) {
  for (const tr of c.tracks) {
    if (!/hip\.position$/i.test(tr.name)) continue;
    const v = tr.values, n = tr.times.length, T = tr.times[n - 1] || 1;
    const d = [v[(n - 1) * 3] - v[0], v[(n - 1) * 3 + 1] - v[1], v[(n - 1) * 3 + 2] - v[2]];
    for (let i = 0; i < n; i++) { const f = tr.times[i] / T; for (let k = 0; k < 3; k++) v[i * 3 + k] -= d[k] * f; }
    // mitte: auch den festen Versatz der Hüfte (Mittel über den Clip) abziehen – Rennen stand sonst ~1,5 m vor der Lage
    if (mitte) for (let k = 0; k < 3; k++) { let s = 0; for (let i = 0; i < n; i++) s += v[i * 3 + k]; s /= n; for (let i = 0; i < n; i++) v[i * 3 + k] -= s; }
  }
}
const CLIPS = ['stehen', 'gehen', 'rennen', 'schlagen', 'fallen', 'treffer', 'hacken', 'stapfen'] as const;
type Clip = (typeof CLIPS)[number];

interface Vorlage { szene: THREE.Object3D; clips: Map<Clip, THREE.AnimationClip> }
interface Untoter {
  /** 19.12.: Feuer-Nummer in stimmung, solange er brennt */
  feuer?: number;
  /** 19.12. Abend: Merkmale der letzten Zeile (Bits, siehe ZombieZeile) */
  merk?: number;
  obj: THREE.Object3D; mixer?: THREE.AnimationMixer; aktionen: Map<Clip, THREE.AnimationAction>; jetzt?: Clip;
  gesehen: number; phase: number; trefferBis?: number; liegen: number; kipp: number;
  /** 20.12.: Tod vom Server gemeldet (performance.now) – fällt sofort, nicht erst, wenn die um 110 ms verzögerte Zeile „tot“ zeigt */
  totSeit?: number;
  /** 20.12.: Schreier – rechter Arm (Oberarm, Unterarm, Hand) plus Kopf und Hals für das Megafon am Mund; Schreibeginn (s) */
  armKette?: THREE.Object3D[]; schreiT?: number;
  /** Riese: hat glühende Augen bekommen */
  augen?: boolean;
  /** Material der glühenden Augen (verlöscht beim Tod) */
  augMat?: THREE.MeshBasicMaterial;
  /** eigene Vorlage (Riese mit eigenem Modell, 19.12. Abend) – sonst die Zombie-Vorlage */
  vorlage?: { szene: THREE.Object3D; clips: Map<Clip, THREE.AnimationClip>; dreh: number };
  /** Riese: Brocken in der linken Hand, sichtbar nur beim Ausholen zum Wurf (19.12. Abend) */
  handBrocken?: THREE.Object3D;
  /** Zeitpunkt des letzten Wurfs (Handbrocken bleibt danach aus, auch wenn das verzögerte Bild noch ausholt) */
  wurfZeit?: number;
  /** Polizist: Dienstmütze (fällt beim Tod vom Kopf, 19.12. Abend) */
  muetze?: { o: THREE.Object3D; v?: THREE.Vector3; w?: number; boden?: number };
  /** Riese: seit wann (ms) die Stampf-Ankündigung / das Ausholen zum Wurf läuft, 0 = keine */
  stampfSeit?: number; wurfSeit?: number;
  /** Sekunden seit dem letzten Schlag (negativ: holt noch aus), undefined außerhalb des Angriffs */
  seit?: number;
  /** performance.now() des letzten Server-Bisses bzw. des Angriffsbeginns – ohne Biss danach drängelt er statt Luftschläge */
  bissZeit?: number;
  art: number;
  /** Bläher (13.12.): [unterster Rumpfknochen, oberster] – Bauch nach jedem Mixer-Schritt aufblähen, Brust/Arme/Kopf zurückrechnen */
  bauch?: THREE.Object3D[];
  /** Koloss (13.12.): Hüfte/Nacken, um den Stapf-Gang („swagger“ lehnt sich zurück) nach vorn zu beugen */
  beuge?: [THREE.Object3D, THREE.Object3D | undefined];
}

// Schlag-Clip „slash“ (6,6 s): Ausholen 1,2–1,9 s, Treffer ~2,05 s, ab 2,6 s nur noch Erholung
const SCHLAG_T = 2.05, SCHLAG_TEMPO = 1.28;
// Hackschlag „chop“ (6,6 s, Probe handbahn.cjs): Hände ab 1,3 s über den Kopf (1,87 m bei 1,9 s), Einschlag ~2,12 s (Hände 0,63 m)
const HACK_T = 2.12; // Schlagpause je Art aus ZOMBIE_ARTEN (Schlurfer 1,25 s)
/** Drehung der Axt im Raum des rechten Handknochens (Euler xyz), per Probe zombiearten.cjs eingestellt */
const AXT_DREHUNG: [number, number, number] = [Math.PI / 2, 0, 0]; // hängt in der Hand nach unten, Blatt am Knie (axt_probe1.png, 2. von links)

export class Zombies {
  readonly gruppe = new THREE.Group();
  private vorlage: Vorlage | null = null;
  private platzhalter: THREE.Mesh;
  private liste = new Map<number, Untoter>();
  /** 19.12.: Feuer an brennenden Zombies (haupt hängt stimmung.feuer/feuerWeg/feuerSetzen an) */
  feuerAn?: (pos: THREE.Vector3) => number; feuerWeg?: (id: number) => void; feuerSetzen?: (id: number, pos: THREE.Vector3) => void;
  private brennende = 0; private feuerPos = new THREE.Vector3();
  /** 19.12. Abend: Warnstreifen am Boden in Ansturm-Richtung (während des Lauerns), höchstens 4 gleichzeitig */
  private warnung = (() => {
    const geo = new THREE.PlaneGeometry(1.3, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5); // Länge entlang +z (= Blick vorwärts wie das Modell)
    const mat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    return Array.from({ length: 4 }, () => { const m = new THREE.Mesh(geo, mat.clone()); m.visible = false; m.renderOrder = 3; return m; });
  })();
  private warnN = 0;
  /** 19.12. Abend: Riese – roter Ring am Boden während der Stampf-Ankündigung (Radius = Schadenskreis), Schockwellen, Lebensbalken */
  private stampfRing = (() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const f = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3010, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.add(f); m.visible = false; m.renderOrder = 3; return m;
  })();
  private wellen: { o: THREE.Mesh; t: number }[] = [];
  /** zuletzt gesehener Riese: Leben in Prozent, Lage (Welt x/y) */
  boss: { pct: number; x: number; y: number; zeit: number } | null = null;
  /** Brocken im Flug (19.12. Abend): Pflasterklumpen auf einer Wurfparabel, darunter ein roter Zielkreis am Einschlagort */
  private flug: { o: THREE.Mesh; ziel: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; T: number; t: number; ab?: THREE.Vector3 }[] = [];
  // 19.12. Abend: Brocken aus der Pflasterung – Versatz nach der Lage (vorher nach Eckenindex: die Ecken des nicht indizierten
  // Ikosaeders gehören je drei Flächen, die dann auseinanderliefen → Spalten), feiner unterteilt, Flächen einzeln getönt
  // (Grauwacke, Sandstein, ein paar Erdreste unten); Farben als Eckfarben, ein Material
  private brockenGeo = (() => {
    const g = new THREE.IcosahedronGeometry(0.42, 1), p = g.attributes.position, farbe = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.16 * Math.sin(x * 9 + y * 5) * Math.cos(z * 7 - y * 3) + 0.08 * Math.sin(x * 23 - z * 17);
      p.setXYZ(i, x * f * 1.05, y * f * 0.74, z * f * 0.95);
    }
    const toene = [[0.47, 0.45, 0.42], [0.55, 0.52, 0.47], [0.6, 0.5, 0.38], [0.4, 0.39, 0.38], [0.52, 0.44, 0.36]];
    for (let f = 0; f < p.count / 3; f++) {
      const ym = (p.getY(f * 3) + p.getY(f * 3 + 1) + p.getY(f * 3 + 2)) / 3;
      const h = Math.abs(Math.sin(f * 12.9898) * 43758.5453) % 1, k = 0.85 + (h * 7 % 1) * 0.3;
      const c = ym < -0.18 && h < 0.6 ? [0.3, 0.24, 0.18] : toene[Math.floor(h * toene.length)];
      // Töne sind sRGB-Werte, Eckfarben rechnet three linear – sonst wirkte der Stein hell wie Brot (Bild riese_wurf_v4)
      for (let j = 0; j < 3; j++) farbe.set([(c[0] * k) ** 2.2, (c[1] * k) ** 2.2, (c[2] * k) ** 2.2], (f * 3 + j) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(farbe, 3)); g.computeVertexNormals(); return g;
  })();
  private brockenMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  brockenWurf(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, T: number) {
    const o = new THREE.Mesh(this.brockenGeo, this.brockenMat); o.castShadow = true;
    const ziel = new THREE.Mesh(new THREE.CircleGeometry(WURF_R, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3018, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ziel.position.set(x1, z1 + 0.06, -y1); ziel.renderOrder = 3;
    this.gruppe.add(o, ziel);
    const a = new THREE.Vector3(x0, z0, -y0);
    // 19.12. Abend: Der Brocken sprang beim Loslassen von der Hand zum Startpunkt des Servers. Jetzt startet er an der Hand,
    // und der Versatz klingt im ersten Drittel des Flugs aus (quadratisch). Die Hand-Kopie geht sofort aus.
    let ab: THREE.Vector3 | undefined, best = 36;
    for (const u of this.liste.values()) {
      if (!u.handBrocken) continue;
      const p = u.handBrocken.getWorldPosition(new THREE.Vector3()), d = p.distanceToSquared(a);
      if (d < best) { best = d; ab = p.sub(a); u.wurfZeit = performance.now(); u.handBrocken.visible = false; }
    }
    if (ab) o.position.copy(a).add(ab);
    this.flug.push({ o, ziel, a, b: new THREE.Vector3(x1, z1, -y1), T, t: 0, ab });
  }
  /** Schockwelle beim Stampfen: heller Ring läuft bis STAMPF_R + 1 aus, Staubscheibe darunter */
  stampfWelle(x: number, y: number, z: number) {
    const o = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf0d8b0, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    o.position.set(x, z + 0.08, -y); o.renderOrder = 3; this.gruppe.add(o); this.wellen.push({ o, t: 0 });
  }
  /** 19.12. Abend: Koloss setzt zum Ansturm an (haupt: Brüllen) */
  ansturm?: (x: number, y: number) => void;
  private loeschen(u: Untoter) {
    if (u.muetze) { u.muetze.o.removeFromParent(); this.muetzen = this.muetzen.filter((m) => m !== u.muetze); u.muetze = undefined; } if (u.feuer !== undefined) { this.feuerWeg?.(u.feuer); u.feuer = undefined; this.brennende--; } }
  /** Materialklone je Art und Ton (Original → Klon), damit nicht jeder Zombie eigene Materialien hat */
  private toene = new Map<string, Map<THREE.Material, THREE.Material>>();
  private rieseVorlage: NonNullable<Untoter['vorlage']> | null = null;
  private axt: THREE.Object3D | null = null;
  private verlauf: Stand[] = [];
  /** Modell und Axt da (13.12.: die Axt kam sonst erst mit dem ersten Axtmann, ihr Programm übersetzte dann im Spiel – 200 ms) */
  get geladen() { return this.modellDa && this.axtDa && this.rieseDa; }
  private modellDa = false; private axtDa = false; private rieseDa = false;

  constructor() {
    const g = new THREE.CapsuleGeometry(0.25, 1.2, 4, 8); g.translate(0, 0.85, 0);
    this.platzhalter = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6a7560, roughness: 0.9 }));
    this.platzhalter.castShadow = true;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie.glb').then((g) => {
      const box = new THREE.Box3().setFromObject(g.scene);
      const s = HOEHE / (box.max.y - box.min.y);
      g.scene.scale.setScalar(s);
      g.scene.position.y = -box.min.y * s;
      // 13.12.: statt frustumCulled = false (jeder Zombie wurde gezeichnet, auch hinter der Kamera – am Markt 176 Tsd. Dreiecke am Handy)
      // eine feste Hüllkugel je Skinned-Mesh: Bindepose-Kugel doppelt so groß, deckt Ausholen, Fallen und Liegen ab; SkeletonUtils.clone übernimmt sie
      g.scene.traverse((o) => {
        const me = o as THREE.SkinnedMesh; if (!me.isMesh) return;
        me.castShadow = true; me.receiveShadow = true;
        if (me.isSkinnedMesh) { me.geometry.computeBoundingSphere(); const k = me.geometry.boundingSphere!.clone(); k.radius *= 2; me.boundingSphere = k; me.frustumCulled = true; }
        else me.frustumCulled = false;
      });
      const wurzel = new THREE.Group(); wurzel.add(g.scene);
      const clips = new Map<Clip, THREE.AnimationClip>();
      g.animations.forEach((c, i) => {
        const n = c.name.toLowerCase();
        const name: Clip | undefined = /idle|wait/.test(n) ? 'stehen' : /walk/.test(n) ? 'gehen' : /run/.test(n) ? 'rennen' : /slash|attack/.test(n) ? 'schlagen'
          : /fall|death|die/.test(n) ? 'fallen' : /hit|hurt/.test(n) ? 'treffer' : CLIPS[i];
        if (name) clips.set(name, c);
      });
      // 19.12. Abend: auch Gehen und Rennen tragen Root Motion (Hüfte wandert je Schleife, gemessen 1,4/0,4/0,8 bzw. 2,7/0,6/1,6 Einheiten) –
      // das Modell lief seiner Lage voraus und sprang je Schleife zurück (beim Koloss-Ansturm bis 10 m sichtbar). Trend abziehen wie beim Stapfen.
      for (const n of ['gehen', 'rennen'] as const) { const c = clips.get(n); if (c) ohneWurzel(c, n === 'rennen'); }
      this.vorlage = { szene: wurzel, clips };
      // 19.12. Abend: eigenes Riesenmodell (Tripo, eigenes Rig, eigene Clips); fehlende Clips nimmt neu() von den Zombies,
      // falls das Skelett dieselben Knochennamen trägt. Ohne Datei bleibt der Riese der vergrößerte Zombie.
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/riese.glb').then((r) => {
        const rb = new THREE.Box3().setFromObject(r.scene), rs = HOEHE / (rb.max.y - rb.min.y);
        r.scene.scale.setScalar(rs); r.scene.position.y = -rb.min.y * rs;
        r.scene.traverse((o) => {
          const me = o as THREE.SkinnedMesh; if (!me.isMesh) return;
          me.castShadow = true; me.receiveShadow = true;
          if (me.isSkinnedMesh) { me.geometry.computeBoundingSphere(); const k = me.geometry.boundingSphere!.clone(); k.radius *= 2; me.boundingSphere = k; me.frustumCulled = true; }
          else me.frustumCulled = false;
        });
        const rw = new THREE.Group(); rw.add(r.scene);
        const rc = new Map<Clip, THREE.AnimationClip>();
        for (const c of r.animations) {
          const n = c.name.toLowerCase();
          const name: Clip | undefined = /idle|wait/.test(n) ? 'stehen' : /swagger/.test(n) ? 'stapfen' : /walk/.test(n) ? 'gehen' : /run/.test(n) ? 'rennen'
            : /chop|shovel/.test(n) ? 'hacken' : /slash|attack/.test(n) ? 'schlagen' : /fall|death|die/.test(n) ? 'fallen' : /hit|hurt/.test(n) ? 'treffer' : undefined;
          if (name && !rc.has(name)) rc.set(name, c);
        }
        for (const n of ['gehen', 'rennen', 'stapfen'] as const) { const c = rc.get(n); if (c) ohneWurzel(c, n === 'rennen'); }
        this.rieseVorlage = { szene: rw, clips: rc, dreh: RIESE_DREH };
        // wie bei der Axt: unsichtbare Kopie in der Szene, damit Material und Textur hinter dem Ladebildschirm übersetzt werden
        const warm = skelettKlon(rw); warm.visible = false; warm.position.set(0, -500, 0); this.gruppe.add(warm);
        this.rieseDa = true;
      }).catch(() => { this.rieseDa = true; /* kein eigenes Modell */ });
      // eigener Hackschlag für den Axtmann (Tripo-Vorlage „chop“ auf dasselbe Skelett, 12.12. abends) – kommt getrennt, nur Knochenspuren
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie_hacken.glb').then((h) => {
        if (h.animations[0]) clips.set('hacken', h.animations[0]);
      }).catch(() => { /* ohne: Axtmann schlägt wie die anderen */ });
      // 13.12.: eigener Gang für den Koloss – Tripo-Vorlage „swagger“ auf dasselbe Skelett (breitbeinig, schwer). Der Clip trägt
      // Root Motion (Hüfte wandert ~2,3 m): linearen Trend der Hüftspur abziehen, das Wippen bleibt
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie_stapfen.glb').then((h) => {
        const c = h.animations[0];
        if (!c) return;
        ohneWurzel(c);
        clips.set('stapfen', c);
      }).catch(() => { /* ohne: Koloss geht wie die anderen */ });
      // vorhandene Platzhalter ersetzen
      for (const [id, u] of this.liste) { this.loeschen(u); this.gruppe.remove(u.obj); this.liste.delete(id); }
      this.modellDa = true;
    }).catch((e) => { console.error('Zombie-Modell', e); this.modellDa = true; this.rieseDa = true; });
    // Axt für den Axtmann (Tripo, 12.12.): längste Achse nach z, Stielende = Griff, 0,95 m lang
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie_axt.glb').then((g) => {
      const m = g.scene, h = new THREE.Group();
      m.quaternion.copy(hauptachsen(m)); h.add(m); h.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(h), gr = box.getSize(new THREE.Vector3());
      // dickes Ende (Blatt) liegt bei −z; gegriffen wird kurz vor dem Stielende (+z)
      m.position.set(-(box.min.x + gr.x * 0.5), -(box.min.y + gr.y * 0.5), -(box.min.z + gr.z * 0.88));
      h.scale.setScalar(0.95 / Math.max(gr.x, gr.y, gr.z));
      m.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      this.axt = h;
      for (const u of this.liste.values()) if (u.art === 2) this.axtAnhaengen(u);
      // unsichtbare Vorlage in der Szene: das Vorwärmen am Ladebildschirm schaltet Verstecktes kurz sichtbar und übersetzt sie mit
      const vorlage = h.clone(); vorlage.visible = false; vorlage.position.set(0, -500, 0); this.gruppe.add(vorlage);
      this.axtDa = true;
    }).catch(() => { this.axtDa = true; /* ohne Axt: Axtmann nur dunkler */ });
  }

  /** Axt an den rechten Handknochen; die Knochen erben die Modellskalierung, daher hier gegenrechnen */
  /** 19.12. Abend: Schutzweste (Kasten am oberen Rücken-Knochen, vorn/hinten „POLIZEI“) und Dienstmütze am Kopf – einmal gebaute Teile, geteilt */
  private westeTeile?: { weste: THREE.BufferGeometry; mats: THREE.Material[]; muetze: THREE.Object3D; haut: THREE.Material };
  /** Hautweste je Modell nur einmal bauen (alle Polizisten teilen Skelett-Aufbau und Bindung) */
  private westeGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  /** Rumpf-Dreiecke der Haut (Hauptknochen Wirbelsäule/Hüfte/Schlüsselbein, Höhe y0…y1 in Welt, ohne Arme) entlang der Normalen
   *  um ~2,5 cm aufgeblasen, mit eigener Planprojektion als UV (vorn linke, hinten rechte Texturhälfte). Je Hautgeometrie einmal. */
  private hautWeste(haut: THREE.SkinnedMesh, y0: number, y1: number, speicher = this.westeGeo, dicke = 0.025, arme = false): THREE.BufferGeometry | null {
    const alt = speicher.get(haut.geometry); if (alt !== undefined) return alt;
    const g = haut.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (!pos || !nor || !si || !sw) { speicher.set(g, null); return null; }
    haut.updateMatrixWorld(true);
    const namen = haut.skeleton.bones.map((b) => b.name), rumpf = /spine|waist|pelvis|hip|clavicle|neck/i, arm = /arm|hand|elbow|shoulder|finger|thumb/i;
    const n = pos.count, welt: THREE.Vector3[] = [], ok = new Uint8Array(n), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      haut.getVertexPosition(i, v); v.applyMatrix4(haut.matrixWorld); welt.push(v.clone());
      let best = 0, bi = 0, armAnteil = 0;
      for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k), nm = namen[si.getComponent(i, k)] ?? ''; if (wk > best) { best = wk; bi = k; } if (arm.test(nm)) armAnteil += wk; }
      // arme (20.12., Koloss-Schulterplatten): Haut, die vor allem an Oberarm/Schlüsselbein hängt, statt Rumpf
      const haupt = namen[si.getComponent(i, bi)] ?? '';
      ok[i] = v.y >= y0 && v.y <= y1 && (arme ? /upperarm|clavicle/i.test(haupt) : rumpf.test(haupt) && armAnteil < 0.25) ? 1 : 0;
    }
    const idx = g.index, tri: number[] = [];
    const anz = idx ? idx.count : n;
    for (let t = 0; t < anz; t += 3) { const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2; if (ok[a] && ok[b] && ok[c]) tri.push(a, b, c); }
    if (tri.length < 300) { speicher.set(g, null); return null; }
    // Planprojektion im Raum des Zombies (Weltbox der Auswahl): u nach x (hinten gespiegelt, damit lesbar), v nach Höhe
    let xmin = 9, xmax = -9, mx = 0, mz = 0, k = 0;
    for (let i = 0; i < n; i++) if (ok[i]) { const w = welt[i]; xmin = Math.min(xmin, w.x); xmax = Math.max(xmax, w.x); mx += w.x; mz += w.z; k++; }
    mz /= k; mx = (xmin + xmax) / 2; const halb = Math.max(0.05, (xmax - xmin) / 2); // Mitte der Breite (Mittelwert lag links: Arme/Schultern ungleich verteilt)
    const neu = new THREE.BufferGeometry(), p2 = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const s = haut.matrixWorld.getMaxScaleOnAxis() || 1, auf = dicke / s; // 2,5 cm (Koloss-Panzer 4 cm) in Weltmaß
    const nl = new THREE.Vector3(), nw = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(haut.matrixWorld);
    for (let i = 0; i < n; i++) {
      nl.fromBufferAttribute(nor, i);
      p2[i * 3] = pos.getX(i) + nl.x * auf; p2[i * 3 + 1] = pos.getY(i) + nl.y * auf; p2[i * 3 + 2] = pos.getZ(i) + nl.z * auf;
      const w = welt[i]; nw.copy(nl).applyMatrix3(nm);
      const hinten = w.z - mz < 0 || nw.z < -0.3; // Modell schaut nach +z
      const ux = Math.max(-1, Math.min(1, (w.x - mx) / halb)) * 0.5; // −0,5 … 0,5
      uv[i * 2] = hinten ? 0.75 - ux * 0.5 : 0.25 + ux * 0.5;
      uv[i * 2 + 1] = Math.max(0, Math.min(1, (w.y - y0) / (y1 - y0)));
    }
    neu.setAttribute('position', new THREE.BufferAttribute(p2, 3));
    neu.setAttribute('normal', nor.clone()); neu.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    neu.setAttribute('skinIndex', si.clone()); neu.setAttribute('skinWeight', sw.clone());
    neu.setIndex(tri);
    speicher.set(g, neu);
    return neu;
  }
  private westeAnziehen(u: Untoter, innen: THREE.Object3D) {
    if (!this.westeTeile) {
      // 19.12. Abend: Textur für die Hautweste – linke Hälfte vorn, rechte hinten (u nach Planprojektion, v = Höhe von unten);
      // Schrift im oberen Drittel, Reflexstreifen darunter, unten Taschen angedeutet
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!; x.fillStyle = '#1b2433'; x.fillRect(0, 0, 512, 256);
      for (const [mx, gross] of [[128, 34], [384, 46]] as const) {
        x.fillStyle = '#e8ecf2'; x.font = `bold ${gross}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLIZEI', mx, 62);
        x.fillStyle = '#c9d63a'; x.fillRect(mx - 128, 104, 256, 12); // Reflexstreifen rundum
      }
      x.fillStyle = '#141a25'; for (const tx of [40, 150]) x.fillRect(tx, 160, 62, 52); // Taschen vorn unten
      x.strokeStyle = '#0e131b'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke(); // Reißverschluss vorn
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const stoff = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.85 }), schrift = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
      const m = new THREE.Group();
      const kappe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.075, 14), stoff); kappe.position.y = 0.0375; // reicht bis zum Boden des Bands
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.022, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xc9d63a, roughness: 0.6, side: THREE.DoubleSide })); // offener Ring: umgedreht sieht man innen den dunklen Stoff
      band.position.y = 0.012;
      const schirm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.01, 0.07), new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.4 })); schirm.position.set(0, 0.002, 0.1);
      m.add(kappe, band, schirm);
      // Kastenflächen: +x, -x, +y, -y, +z (vorn), -z (hinten)
      this.westeTeile = { weste: new RoundedBoxGeometry(1, 1, 1, 2, 0.08), mats: [stoff, stoff, stoff, stoff, schrift, schrift], muetze: m, haut: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 }) };
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, kopf: THREE.Object3D | undefined; const sp: THREE.Object3D[] = [];
    innen.traverse((b) => { if (!(b as THREE.Bone).isBone) return; if (b.name === 'Waist') wa = b; if (b.name === 'NeckTwist01') ne = b; if (/head$/i.test(b.name) && !kopf) kopf = b; if (/spine/i.test(b.name)) sp.push(b); });
    // zweiteilig (Probe polizist.cjs): oben mit Schrift an Spine02, unten an Spine01 – eine starre Weste bis zur Hüfte stand beim Rennen
    // (Rumpf vorgebeugt) wie ein Rucksack vom Rücken ab
    const oben = sp.find((b) => b.name === 'Spine02') ?? sp[sp.length - 1], unten = sp.find((b) => b.name === 'Spine01') ?? oben;
    if (!wa || !ne || !oben) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3()), po = oben.getWorldPosition(new THREE.Vector3());
    const g = (ZOMBIE_ARTEN[POLIZIST]?.groesse ?? 1) * (ART_BILD[POLIZIST]?.breite ?? 1);
    // gemessen: Rumpf z −0,24…0,05 in Ruhelage
    const teil = (y0: number, y1: number, mats: THREE.Material | THREE.Material[], knochen: THREE.Object3D) => {
      const w = new THREE.Mesh(this.westeTeile!.weste, mats);
      w.scale.set(0.42 * g, Math.max(0.08, y1 - y0), 0.32 * g); w.position.set((pw.x + pn.x) / 2, (y0 + y1) / 2, (pw.z + pn.z) / 2 + 0.015); w.castShadow = true;
      innen.parent!.add(w); w.updateMatrixWorld(true); knochen.attach(w);
    };
    // 19.12. Abend: Weste als aufgeblasene Kopie der Rumpfhaut am selben Skelett – biegt sich mit (die Kästen standen beim Gehen
    // wie ein Rucksack ab, Probe polizist.cjs RENNEN=1). Rückfall auf die zwei Kästen, falls keine Haut gefunden wird.
    let haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && (!haut || s.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = s; });
    const hg = haut && this.hautWeste(haut, pw.y - 0.07, pn.y - 0.05);
    if (haut && hg) {
      const w = new THREE.SkinnedMesh(hg, this.westeTeile.haut); w.castShadow = true; w.frustumCulled = false;
      haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
    } else {
      const mitte = po.y - 0.06;
      teil(mitte, pn.y - 0.04, this.westeTeile.mats, oben);
      teil(pw.y - 0.06, mitte + 0.01, this.westeTeile.mats[0], unten);
    }
    if (kopf) {
      const k = this.westeTeile.muetze.clone(); k.scale.setScalar(g);
      k.position.set(pn.x, pn.y + 0.2 * g, pn.z + 0.01);
      innen.parent!.add(k); k.updateMatrixWorld(true); kopf.attach(k);
      u.muetze = { o: k };
    }
  }

  /** 20.12.: Koloss sah im Bild aus wie ein aufgeblasener Schlurfer (`runde27/zombiehoehe.png`). Jetzt: Panzer aus vernieteten
   *  Rostblechen über dem Rumpf (aufgeblasene Rumpfhaut wie die Polizeiweste, biegt sich mit) und glühende Augen. */
  private kolossTeile?: { haut: THREE.Material; auge: THREE.Mesh };
  private kolossGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private kolossSchulter = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private kolossRuesten(innen: THREE.Object3D) {
    if (!this.kolossTeile) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!;
      let s = 11; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      x.fillStyle = '#26211c'; x.fillRect(0, 0, 512, 256);
      // Bleche: je Hälfte (vorn/hinten) ein Raster schiefer Platten, Rost fleckig, Kanten dunkel, Nieten hell
      for (const h0 of [0, 256]) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) {
        const bx = h0 + 6 + k * 82 + (z() - 0.5) * 10, by = 8 + r * 80 + (z() - 0.5) * 10, bw = 78 + z() * 12, bh = 72 + z() * 10;
        // v2 (Bild blatt_v1: las sich als orange Schwimmweste): Grundton graues Stahlblech, Rost nur fleckig, Schrammen hell
        const ton = 62 + z() * 26;
        x.fillStyle = `rgb(${ton + 6},${ton + 2},${ton - 4})`; x.fillRect(bx, by, bw, bh);
        for (let f = 0; f < 7; f++) { x.fillStyle = `rgba(${95 + z() * 40},${48 + z() * 22},${22 + z() * 10},${0.35 + z() * 0.35})`; x.beginPath(); x.ellipse(bx + z() * bw, by + z() * bh, 4 + z() * 16, 3 + z() * 10, z() * 3, 0, 6.3); x.fill(); }
        x.strokeStyle = 'rgba(170,165,155,0.5)'; x.lineWidth = 1.2; for (let f = 0; f < 4; f++) { const sx = bx + z() * bw, sy = by + z() * bh; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (z() - 0.5) * 30, sy + (z() - 0.5) * 14); x.stroke(); }
        x.strokeStyle = '#1c130e'; x.lineWidth = 4; x.strokeRect(bx, by, bw, bh);
        x.fillStyle = '#8f8a80'; for (const [nx, ny] of [[6, 6], [bw - 6, 6], [6, bh - 6], [bw - 6, bh - 6]]) { x.beginPath(); x.arc(bx + nx, by + ny, 3.2, 0, 6.3); x.fill(); }
      }
      // Gurt quer über die Brust (vorn) und Schweißnaht
      x.strokeStyle = '#3b2616'; x.lineWidth = 18; x.beginPath(); x.moveTo(10, 30); x.lineTo(246, 220); x.stroke();
      x.strokeStyle = '#6b5a48'; x.lineWidth = 3; x.beginPath(); x.moveTo(10, 30); x.lineTo(246, 220); x.stroke();
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const auge = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.12, 0.04).multiplyScalar(3), toneMapped: false }));
      this.kolossTeile = { haut: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.6 }), auge };
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, kopf: THREE.Object3D | undefined;
    innen.traverse((b) => { if (!(b as THREE.Bone).isBone) return; if (b.name === 'Waist') wa = b; if (b.name === 'NeckTwist01') ne = b; if (/head$/i.test(b.name) && !kopf) kopf = b; });
    if (!wa || !ne) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3());
    let haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && (!haut || s.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = s; });
    const hg = haut && this.hautWeste(haut, pw.y - 0.02, pn.y - 0.02, this.kolossGeo, 0.04);
    if (haut && hg) {
      const w = new THREE.SkinnedMesh(hg, this.kolossTeile.haut); w.castShadow = true; w.frustumCulled = false;
      haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
    }
    // Augen an den Augenknochen (L_Eye/R_Eye), etwas vor die Augenhöhle; Rückfall: geschätzt vom Kopfknochen aus (Probe koloss/b_kopf_mark.png)
    const g = ZOMBIE_ARTEN[3]?.groesse ?? 1;
    const augen: THREE.Object3D[] = []; innen.traverse((b) => { if ((b as THREE.Bone).isBone && /^[LR]_Eye$/.test(b.name)) augen.push(b); });
    const pk = kopf?.getWorldPosition(new THREE.Vector3());
    const lagen = augen.length === 2 ? augen.map((b) => b.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, Number((globalThis as any).__augeZ ?? 0.018) * g)))
      : pk ? [-1, 1].map((sx) => new THREE.Vector3(pk.x + sx * 0.03 * g, pk.y + 0.05 * g, pk.z + 0.14 * g)) : [];
    lagen.forEach((p, i) => {
      const a = this.kolossTeile!.auge.clone(); a.scale.setScalar(g); a.position.copy(p);
      innen.parent!.add(a); a.updateMatrixWorld(true); (augen[i] ?? kopf)!.attach(a);
    });
    // Schulterplatten: Haut an Oberarm/Schlüsselbein oberhalb der Achsel, 5 cm aufgedickt
    if (haut) {
      const sg = this.hautWeste(haut, pn.y - 0.2 * g, pn.y + 0.06 * g, this.kolossSchulter, 0.05, true);
      if (sg) { const w = new THREE.SkinnedMesh(sg, this.kolossTeile.haut); w.castShadow = true; w.frustumCulled = false; haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix); }
    }
  }

  /** 20.12.: Bläher war in der Reihe nur „breiter, gelbgrüner Schlurfer“ (`runde27/arten_reihe.png`) – jetzt Beulen und Adern über
   *  Bauch und Brust, die giftig gelbgrün leuchten und pulsieren (er platzt beim Tod). Dünne Hautschicht (1,2 cm), sonst durchsichtig. */
  private beulenMat?: THREE.MeshStandardMaterial;
  private beulenGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private beulenZeit = 0;
  private beulenSetzen(innen: THREE.Object3D) {
    if (!this.beulenMat) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!; let s = 23; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      x.clearRect(0, 0, 512, 256);
      // Adern: dunkelgrüne verzweigte Linien
      x.strokeStyle = 'rgba(40,70,20,0.75)'; x.lineCap = 'round';
      for (let k = 0; k < 26; k++) { let px = z() * 512, py = z() * 256; x.lineWidth = 1.5 + z() * 2.5; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 5; j++) { px += (z() - 0.5) * 50; py += (z() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
      // Beulen: runde Blasen, innen hell gelbgrün, Rand dunkler; vorn (linke Hälfte) mehr, um den Bauch (unten) dichter
      for (let k = 0; k < 46; k++) {
        const vorn = k < 30, bx = (vorn ? 0 : 256) + 20 + z() * 216, by = 30 + Math.pow(z(), 0.6) * 210, r = 5 + z() * 13;
        const gr = x.createRadialGradient(bx - r * 0.3, by - r * 0.3, 1, bx, by, r);
        gr.addColorStop(0, 'rgba(235,255,140,1)'); gr.addColorStop(0.55, 'rgba(170,215,60,0.95)'); gr.addColorStop(1, 'rgba(70,95,25,0.0)');
        x.fillStyle = gr; x.beginPath(); x.arc(bx, by, r, 0, 6.3); x.fill();
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.beulenMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0.75, 1.0, 0.2), emissiveIntensity: 0.8, transparent: true, alphaTest: 0.05, depthWrite: false, roughness: 0.35 });
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { if (o.name === 'Waist') wa = o; if (o.name === 'NeckTwist01') ne = o; const sk = o as THREE.SkinnedMesh; if (sk.isSkinnedMesh && (!haut || sk.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = sk; });
    if (!wa || !ne || !haut) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3());
    const hg = this.hautWeste(haut, pw.y - 0.12, pn.y - 0.06, this.beulenGeo, 0.012);
    if (!hg) return;
    const w = new THREE.SkinnedMesh(hg, this.beulenMat); w.frustumCulled = false; w.renderOrder = 2;
    haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
  }

  /** 20.12.: Läufer (schnell) war nur am blassen Ton zu erkennen – jetzt zerrissenes Neon-Laufshirt mit Startnummer vom Stadtlauf,
   *  über dem Hemd (aufgedickte Rumpfhaut wie die Polizeiweste), Ränder ausgefranst (Alpha) */
  private laufMat?: THREE.MeshStandardMaterial;
  private laufGeo = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  private laufshirtAnziehen(innen: THREE.Object3D) {
    if (!this.laufMat) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!; let s = 41; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      x.clearRect(0, 0, 512, 256);
      for (const h0 of [0, 256]) {
        // Shirt: Neongelb mit dunklen Schmutzflecken, unten ausgefranst (Zacken), Seitenstreifen
        x.fillStyle = '#c8e62a'; x.beginPath(); x.moveTo(h0, 256); for (let k = 0; k <= 16; k++) x.lineTo(h0 + k * 16, 34 + z() * 26); x.lineTo(h0 + 256, 256); x.closePath(); x.fill();
        x.globalCompositeOperation = 'source-atop';
        for (let f = 0; f < 14; f++) { x.fillStyle = `rgba(${60 + z() * 50},${40 + z() * 30},20,${0.25 + z() * 0.35})`; x.beginPath(); x.ellipse(h0 + z() * 256, 60 + z() * 196, 6 + z() * 22, 4 + z() * 14, z() * 3, 0, 6.3); x.fill(); }
        x.fillStyle = 'rgba(110,20,15,0.55)'; for (let f = 0; f < 5; f++) { x.beginPath(); x.ellipse(h0 + z() * 256, 120 + z() * 130, 4 + z() * 10, 3 + z() * 16, 0, 0, 6.3); x.fill(); }
        x.fillStyle = '#1d2a6a'; x.fillRect(h0, 60, 14, 196); x.fillRect(h0 + 242, 60, 14, 196);
        // Startnummer: weißes Feld, schief, eine Ecke abgerissen
        x.save(); x.translate(h0 + 128, 150); x.rotate((z() - 0.5) * 0.15);
        x.fillStyle = '#f1efe8'; x.beginPath(); x.moveTo(-62, -40); x.lineTo(62, -40); x.lineTo(62, 22); x.lineTo(44, 40); x.lineTo(-62, 40); x.closePath(); x.fill();
        x.fillStyle = '#c0281e'; x.fillRect(-62, -40, 124, 14);
        x.fillStyle = '#f1efe8'; x.font = 'bold 10px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STADTLAUF GÖTTINGEN', 0, -33);
        x.fillStyle = '#16181c'; x.font = 'bold 44px system-ui, sans-serif'; x.fillText(h0 ? '742' : '742', 0, 8);
        x.restore();
        x.globalCompositeOperation = 'source-over';
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.laufMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.75 });
    }
    innen.updateMatrixWorld(true);
    let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined, haut: THREE.SkinnedMesh | undefined;
    innen.traverse((o) => { if (o.name === 'Waist') wa = o; if (o.name === 'NeckTwist01') ne = o; const sk = o as THREE.SkinnedMesh; if (sk.isSkinnedMesh && (!haut || sk.geometry.attributes.position.count > haut.geometry.attributes.position.count)) haut = sk; });
    if (!wa || !ne || !haut) return;
    const pw = wa.getWorldPosition(new THREE.Vector3()), pn = ne.getWorldPosition(new THREE.Vector3());
    const hg = this.hautWeste(haut, pw.y - 0.1, pn.y - 0.03, this.laufGeo, 0.014);
    if (!hg) return;
    const w = new THREE.SkinnedMesh(hg, this.laufMat); w.castShadow = true; w.frustumCulled = false;
    haut.parent!.add(w); w.bind(haut.skeleton, haut.bindMatrix);
  }

  /** 20.12.: Schreier war still nur am Rotton zu erkennen – jetzt ein zerschrammtes Megafon (weiß-rot) in der rechten Hand.
   *  Lage in der Bindepose in Weltrichtungen gebaut (Trichter nach vorn, Griff in der Faust), dann an den Handknochen gehängt. */
  /** 20.12.: beim Schrei (1,6 s) den rechten Arm per zweigliedriger CCD-IK zum Mund führen – Knochenachsen der Tripo-Skelette sind
   *  beliebig, deshalb alles in Weltrichtungen; Ergebnis mit dem Clip überblendet (rein 0,25 s, raus 0,4 s) */
  private ikA = new THREE.Vector3(); private ikB = new THREE.Vector3(); private ikC = new THREE.Vector3(); private ikZiel = new THREE.Vector3();
  private ikQ = new THREE.Quaternion(); private ikQ2 = new THREE.Quaternion(); private ikAlt = [new THREE.Quaternion(), new THREE.Quaternion()];
  private megafonAnMund(u: Untoter, blick: number) {
    const a = this.uhr - u.schreiT!;
    if (a > 1.6 || u.jetzt === 'schlagen') { u.schreiT = undefined; return; } // beim Schlag sofort aus, sonst hält er das Megafon statt zuzuschlagen
    const w = Math.min(1, a / 0.25, (1.6 - a) / 0.4);
    const [ober, unter, hand, kopf, hals] = u.armKette!;
    u.obj.updateMatrixWorld(true);
    const pk = kopf.getWorldPosition(this.ikA), ph = hals.getWorldPosition(this.ikB), e = pk.distanceTo(ph) || 0.12;
    this.ikZiel.set(Math.sin(blick), 0, -Math.cos(blick)).multiplyScalar(e * 1.5).add(pk); this.ikZiel.y -= e * 0.45;
    this.ikAlt[0].copy(ober.quaternion); this.ikAlt[1].copy(unter.quaternion);
    for (let it = 0; it < 3; it++) for (const b of [unter, ober]) {
      hand.updateWorldMatrix(true, false);
      const pj = b.getWorldPosition(this.ikA), pe = hand.getWorldPosition(this.ikB);
      const v1 = pe.sub(pj).normalize(), v2 = this.ikC.copy(this.ikZiel).sub(pj).normalize();
      this.ikQ.setFromUnitVectors(v1, v2);
      b.getWorldQuaternion(this.ikQ2); this.ikQ.multiply(this.ikQ2);           // neue Weltdrehung
      b.parent!.getWorldQuaternion(this.ikQ2).invert(); b.quaternion.copy(this.ikQ2.multiply(this.ikQ));
    }
    // Hand drehen, bis der Trichter (+z des Megafons) nach vorn und leicht nach oben zeigt
    const m = u.obj.userData.megafon as THREE.Object3D | undefined;
    const handAlt = this.ikQ2.copy(hand.quaternion).clone();
    if (m) {
      m.updateWorldMatrix(true, false);
      const achse = m.getWorldDirection(this.ikA), vorn = this.ikC.set(Math.sin(blick), 0.25, -Math.cos(blick)).normalize();
      this.ikQ.setFromUnitVectors(achse, vorn);
      const hw = hand.getWorldQuaternion(new THREE.Quaternion());
      this.ikQ.multiply(hw);
      hand.quaternion.copy(hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.ikQ));
    }
    ober.quaternion.slerpQuaternions(this.ikAlt[0], ober.quaternion.clone(), w);
    unter.quaternion.slerpQuaternions(this.ikAlt[1], unter.quaternion.clone(), w);
    hand.quaternion.slerpQuaternions(handAlt, hand.quaternion.clone(), w);
  }

  /** 20.12.: Spielzeit für die Schrei-Pose (nicht performance.now: Proben laufen schneller als echt) */
  private uhr = 0;
  private megafon?: THREE.Group;
  private megafonAnhaengen(u: Untoter, innen: THREE.Object3D) {
    if (!this.megafon) {
      const g = new THREE.Group();
      const weiss = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.55 }), rot = new THREE.MeshStandardMaterial({ color: 0xb8261c, roughness: 0.5 }), dunkel = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.7 });
      const trichter = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.035, 0.2, 16, 1, true), weiss); trichter.material.side = THREE.DoubleSide; trichter.rotation.x = Math.PI / 2; trichter.position.z = 0.1;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.008, 6, 16), rot); ring.position.z = 0.2;
      const koerper = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.12, 12), rot); koerper.rotation.x = Math.PI / 2; koerper.position.z = -0.05;
      const griff = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.035), dunkel); griff.position.set(0, -0.06, -0.04); griff.rotation.x = 0.25;
      g.add(trichter, ring, koerper, griff);
      this.megafon = g;
    }
    let hand: THREE.Object3D | undefined;
    innen.traverse((b) => { if ((b as THREE.Bone).isBone && b.name === 'R_Hand') hand = b; });
    if (!hand) return;
    const kette: THREE.Object3D[] = [];
    for (const n of ['R_Upperarm', 'R_Forearm', 'R_Hand', 'Head', 'NeckTwist01']) { let b: THREE.Object3D | undefined; innen.traverse((o) => { if (o.name === n && !b) b = o; }); if (b) kette.push(b); }
    if (kette.length === 5) u.armKette = kette;
    innen.updateMatrixWorld(true);
    const ph = hand.getWorldPosition(new THREE.Vector3());
    const gr = (ZOMBIE_ARTEN[SCHREIER]?.groesse ?? 1);
    const m = this.megafon.clone(); m.scale.setScalar(gr);
    // Griff in der Faust: Gruppe so verschieben, dass der Griff auf dem Handknochen sitzt; Trichter zeigt nach vorn (+z des Modells)
    const dreh = Number((globalThis as any).__megaDreh ?? 0);
    m.rotation.set(dreh, 0, 0);
    m.position.set(ph.x, ph.y + 0.06 * gr, ph.z + 0.04 * gr);
    innen.parent!.add(m); m.updateMatrixWorld(true); hand.attach(m);
    u.obj.userData.megafon = m;
  }

  private axtAnhaengen(u: Untoter) {
    if (!this.axt || u.obj.userData.axt) return;
    let hand: THREE.Object3D | null = null, notfall: THREE.Object3D | null = null;
    u.obj.traverse((b) => {
      if (!(b as THREE.Bone).isBone) return;
      if (/right.*hand$|hand.*r$|r.?hand$/i.test(b.name) && !hand) hand = b;
      else if (/hand$/i.test(b.name)) notfall = b;
    });
    const knochen = (hand ?? notfall) as THREE.Object3D | null;
    if (!knochen) return;
    u.obj.updateMatrixWorld(true);
    const ws = knochen.getWorldScale(new THREE.Vector3()), os = u.obj.getWorldScale(new THREE.Vector3());
    const a = this.axt.clone();
    a.scale.multiplyScalar(os.y / ws.y);
    a.rotation.set(AXT_DREHUNG[0], AXT_DREHUNG[1], AXT_DREHUNG[2]);
    knochen.add(a); u.obj.userData.axt = a;
  }

  /** Riese (19.12. Abend): zwei glühende Augen am Kopf und ein verbogener Eisenträger (Doppel-T, rostig) in der rechten Hand */
  private rieseAusstatten(u: Untoter, innen: THREE.Object3D) {
    let kopf: THREE.Object3D | null = null, hand: THREE.Object3D | null = null, links: THREE.Object3D | null = null;
    innen.traverse((b) => {
      if (!(b as THREE.Bone).isBone) return;
      if (/head$/i.test(b.name) && !kopf) kopf = b;
      if (/right.*hand$|hand.*r$|r.?hand$/i.test(b.name) && !hand) hand = b;
      if (/left.*hand$|hand.*l$|l.?hand$/i.test(b.name) && !links) links = b;
    });
    innen.updateMatrixWorld(true);
    // Lagen in der Ruhepose aus Weltrichtungen bestimmen (Knochen-Achsen des Tripo-Skeletts sind beliebig gedreht):
    // vorn = +x der Modellgruppe innen, oben = +y; danach in Knochen-Koordinaten umrechnen, damit alles mitläuft
    const vorn = new THREE.Vector3(1, 0, 0).transformDirection(innen.matrixWorld), oben = new THREE.Vector3(0, 1, 0), seite = new THREE.Vector3().crossVectors(vorn, oben).normalize();
    const g = innen.getWorldScale(new THREE.Vector3()).y;
    const aug = new THREE.MeshBasicMaterial({ color: 0xff4a18 }); u.augMat = aug;
    // eigenes Modell (19.12. Abend): glühende Augen an den Augenknochen des Skeletts, leicht vor die Augenhöhle gesetzt –
    // die festen Versätze unten passen nur zum Zombiekopf (am Riesenmodell saßen die Kugeln auf der Stirn)
    const augenKn: THREE.Object3D[] = [];
    if (u.vorlage) innen.traverse((b) => { if ((b as THREE.Bone).isBone && /^[LR]_Eye$/.test(b.name)) augenKn.push(b); });
    if (augenKn.length === 2) {
      for (const b of augenKn) {
        const bs = b.getWorldScale(new THREE.Vector3()).y, m = new THREE.Mesh(new THREE.SphereGeometry(0.02 * g / bs, 8, 6), aug);
        const p = b.getWorldPosition(new THREE.Vector3()).addScaledVector(vorn, 0.018 * g);
        m.position.copy(b.worldToLocal(p)); b.add(m);
      }
      u.augen = true;
    } else if (kopf) {
      const k = kopf as THREE.Object3D, kw = k.getWorldPosition(new THREE.Vector3()), ks = k.getWorldScale(new THREE.Vector3()).y;
      for (const q of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.021 * g / ks, 8, 6), aug);
        const p = kw.clone().addScaledVector(vorn, 0.142 * g).addScaledVector(oben, 0.07 * g).addScaledVector(seite, q * 0.033 * g);
        m.position.copy(k.worldToLocal(p)); k.add(m);
      }
      u.augen = true;
    }
    if (hand) {
      const h = hand as THREE.Object3D, hs = h.getWorldScale(new THREE.Vector3()).y, s = g / hs;
      const mat = new THREE.MeshStandardMaterial({ color: 0x4a3a32, roughness: 0.85, metalness: 0.55 });
      const tr = new THREE.Group();
      // Doppel-T entlang y: zwei Flansche (breit in x, dünn in z) und der Steg dazwischen (dünn in x, tief in z); Griff am oberen Ende
      const L = 1.15, b = 0.1, st = 0.018, hoch = 0.12;
      for (const [w, d, z] of [[b, st, hoch / 2], [b, st, -hoch / 2], [st, hoch, 0]] as const) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w * s, L * s, d * s), mat);
        m.position.set(0, -L * 0.42 * s, z * s); tr.add(m);
      }
      // Weltlage in der Ruhepose: hängt nach unten, leicht nach vorn gekippt, Profil quer zur Laufrichtung
      const qw = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(seite, oben, vorn.clone().negate()))
        .premultiply(new THREE.Quaternion().setFromAxisAngle(seite, -0.25));
      tr.quaternion.copy(h.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qw));
      h.add(tr);
    }
    if (links) {
      // derselbe Brocken wie im Flug (Maß in Weltmetern: Knochenmaß herausrechnen), etwas vor der Handfläche
      const h = links as THREE.Object3D, s = 1 / h.getWorldScale(new THREE.Vector3()).y;
      const b = new THREE.Mesh(this.brockenGeo, this.brockenMat); b.castShadow = true; b.scale.setScalar(s);
      const p = h.getWorldPosition(new THREE.Vector3()).addScaledVector(vorn, 0.12 * g).addScaledVector(oben, -0.05 * g);
      b.position.copy(h.worldToLocal(p)); b.visible = false; h.add(b); u.handBrocken = b;
    }
  }

  private toenen(obj: THREE.Object3D, art: number, id: number) {
    const tn = ART_BILD[art]?.toene ?? [[1, 1, 1]];
    const ti = id % tn.length, schl = `${art}:${ti}`;
    if (art === 0 && ti === 0) return;
    let karte = this.toene.get(schl);
    if (!karte) { karte = new Map(); this.toene.set(schl, karte); }
    obj.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh) return;
      const alt = me.material as THREE.Material;
      let neu = karte!.get(alt);
      if (!neu) {
        neu = alt.clone();
        if ((neu as THREE.MeshStandardMaterial).color) (neu as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(...tn[ti]));
        karte!.set(alt, neu);
      }
      me.material = neu;
    });
  }

  /** Probe: Handbahn eines Clips abtasten (Zeit, je Hand x/y/z in Modellmetern) – für den Trefferzeitpunkt des Schlags */
  handbahn(c: Clip, n = 60, riese = false) {
    const v = riese ? this.rieseVorlage : this.vorlage;
    const clip = v?.clips.get(c);
    if (!v || !clip) return null;
    const o = skelettKlon(v.szene), m = new THREE.AnimationMixer(o);
    m.clipAction(clip).play();
    const haende: THREE.Object3D[] = [];
    o.traverse((b) => { if ((b as THREE.Bone).isBone && /hand$/i.test(b.name)) haende.push(b); });
    const p = new THREE.Vector3(), aus: number[][] = [];
    for (let i = 0; i <= n; i++) {
      m.setTime((clip.duration * i) / n); o.updateMatrixWorld(true);
      aus.push([+((clip.duration * i) / n).toFixed(2), ...haende.flatMap((h) => { h.getWorldPosition(p); return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]; })]);
    }
    return { namen: haende.map((h) => h.name), dauer: clip.duration, aus };
  }

  /** Server meldet einen Biss dieses Zombies: Clip auf den Trefferzeitpunkt ziehen (Bild läuft 110 ms hinterher) */
  biss(id: number) {
    const u = this.liste.get(id);
    if (u) { u.seit = -this.achse.verzug / 1000; u.bissZeit = performance.now(); }
  }

  /** 20.12.: Server-Takt, in dem die Zombies gerade gezeigt werden */
  sichtTick = 0;
  /** 20.12. (`notizen/zombieuebersetzen.cjs`: eine Art, die zum ersten Mal nah auftauchte, übersetzte 0–3 Programme, alle Arten zusammen 11 –
   *  mitten im Spiel, meist im Kampf): beim Einlaufen hinter dem Ladebildschirm je Art einen Zombie vor die Kamera stellen. Danach aus der
   *  Gruppe, aber nicht entsorgen (sonst gibt three die Programme wieder frei). false, solange das Modell noch nicht geladen ist. */
  private warm: Untoter[] = [];
  vorwaermen(kamera: THREE.Camera): boolean {
    if (!this.vorlage) return false;
    if (this.warm.length) return true;
    const n = ZOMBIE_ARTEN.length;
    for (let art = 0; art < n; art++) {
      const u = this.neu(art, 900000 + art);
      u.obj.position.copy(new THREE.Vector3((art - n / 2) * 1.2, -1.6, -7).applyQuaternion(kamera.quaternion).add(kamera.position));
      this.spielen(u, 'gehen'); u.mixer?.update(0.016);
      this.gruppe.add(u.obj); this.warm.push(u);
    }
    return true;
  }
  vorwaermenEnde() { for (const u of this.warm) this.gruppe.remove(u.obj); }

  /** 20.12. abends: Zeitachse aus dem Server-Takt; ohne Schwankung wie bisher 110 ms, bei Schwankung bis 260 ms (taktachse.ts) */
  private achse = new TaktAchse(VERZUG, 260, 1.65, VERZUG, 66);
  private letzteAnkunft?: number;
  get verzug() { return this.achse.verzug; }
  stand(s: Stand) {
    let vor: Stand | undefined = this.verlauf[this.verlauf.length - 1];
    if (vor && s.tick < vor.tick) { this.achse.neu(); vor = undefined; this.letzteAnkunft = undefined; } // neue Runde
    const ankunft = s.zeit;
    this.verlauf.push({ ...s, zeit: this.achse.einordnen(s.tick, ankunft, vor?.zeit, this.letzteAnkunft) });
    this.letzteAnkunft = ankunft;
    if (this.verlauf.length > 30) this.verlauf.shift();
  }

  private neu(art: number, id: number): Untoter {
    if (!this.vorlage) {
      const p = this.platzhalter.clone(); const g = ZOMBIE_ARTEN[art]?.groesse ?? 1; p.scale.set(g * (ART_BILD[art]?.breite ?? 1), g, g * (ART_BILD[art]?.breite ?? 1));
      return { obj: p, aktionen: new Map(), gesehen: 0, phase: Math.random() * 6, liegen: 0, kipp: 0, art };
    }
    const eigen = art === RIESE && this.rieseVorlage ? this.rieseVorlage : null;
    const innen = skelettKlon((eigen ?? this.vorlage).szene);
    // Größe und Breite der Art in einer eigenen Gruppe (obj selbst wird gedreht/gekippt)
    const g = ZOMBIE_ARTEN[art]?.groesse ?? 1, br = eigen ? 1 : ART_BILD[art]?.breite ?? 1;
    innen.scale.set(g * br, g, g * br);
    // Das Tripo-Modell schaut in Ruhelage entlang +x (Rumpf x ±0,13, Arme z ±0,5), alles andere hier nimmt +z als vorn an –
    // ohne diese Drehung liefen alle Zombies seit dem 9.12. um 90° verdreht seitwärts (13.12. aufgefallen, `runde24/ichblick`)
    innen.rotation.y = eigen ? eigen.dreh : -Math.PI / 2;
    if (!eigen) this.toenen(innen, art, id);
    const obj = new THREE.Group(); obj.add(innen);
    const mixer = new THREE.AnimationMixer(obj);
    const aktionen = new Map<Clip, THREE.AnimationAction>();
    const clipsHier = eigen ? new Map([...this.vorlage.clips, ...eigen.clips]) : this.vorlage.clips;
    for (const [n, c] of clipsHier) {
      const a = mixer.clipAction(c);
      if (n === 'fallen') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      aktionen.set(n, a);
    }
    const u: Untoter = { obj, mixer, aktionen, gesehen: 0, phase: Math.random() * 6, liegen: 0, kipp: Math.random() < 0.5 ? 1 : -1, art, ...(eigen ? { vorlage: eigen } : {}) };
    if (art === RIESE) this.rieseAusstatten(u, innen);
    if (art === 3 || art === RIESE) {
      let wa: THREE.Object3D | undefined, ne: THREE.Object3D | undefined;
      innen.traverse((b) => { if (b.name === 'Waist') wa = b; if (b.name === 'NeckTwist01') ne = b; });
      if (wa) u.beuge = [wa, ne];
    }
    if (art === BLAEHER) {
      const sp: THREE.Object3D[] = [];
      // 13.12.: Hüfte „Waist“ aufblähen (Bauch unter dem Brustkorb), Spine01 gleicht aus, damit Brust/Arme normal bleiben
      let wa: THREE.Object3D | undefined;
      innen.traverse((b) => { if (b.name === 'Waist') wa = b; if ((b as THREE.Bone).isBone && /spine/i.test(b.name)) sp.push(b); });
      if (wa && sp.length) u.bauch = [wa, sp[0]];
      else if (sp.length) u.bauch = sp.length > 1 ? [sp[0], sp[sp.length - 1]] : [sp[0]];
    }
    if (art === BLAEHER) this.beulenSetzen(innen);
    if (art === 1) this.laufshirtAnziehen(innen);
    if (art === SCHREIER) this.megafonAnhaengen(u, innen);
    if (art === 2) this.axtAnhaengen(u);
    if (art === POLIZIST) this.westeAnziehen(u, innen);
    if (art === 3) this.kolossRuesten(innen);
    return u;
  }

  private spielen(u: Untoter, c: Clip, tempo = 1) {
    let a = u.aktionen.get(c);
    // später geladene Clips (Hackschlag) erst bei Bedarf anlegen
    const nach = !a && u.mixer ? (u.vorlage?.clips.get(c) ?? this.vorlage?.clips.get(c)) : undefined;
    if (nach) { a = u.mixer!.clipAction(nach); u.aktionen.set(c, a); }
    a ??= u.aktionen.get('gehen');
    if (!a) return;
    a.timeScale = tempo;
    if (u.jetzt === c) return;
    const alt = u.jetzt ? u.aktionen.get(u.jetzt) : undefined;
    a.reset().play();
    if (alt) a.crossFadeFrom(alt, 0.25, false);
    else a.time = Math.random() * a.getClip().duration;
    u.jetzt = c;
  }

  /** fallende Mützen: Wurf, Schwerkraft, Drall, bleiben am Boden liegen */
  private muetzen: NonNullable<Untoter['muetze']>[] = [];
  zeichnen(dt: number, kamera: THREE.Camera) {
    this.uhr += dt;
    if (this.beulenMat) { this.beulenZeit += dt; this.beulenMat.emissiveIntensity = 0.55 + 0.45 * Math.max(0, Math.sin(this.beulenZeit * 3.2)); } // Beulen pulsieren
    for (const m of this.muetzen) {
      if (!m.v) continue;
      m.v.y -= 9.8 * dt; m.o.position.addScaledVector(m.v, dt); m.o.rotation.x += m.w! * dt; m.o.rotation.z += m.w! * 0.6 * dt;
      // liegt: aufrecht oder umgedreht (dann ragt die Krone 7,8 cm unter den Bezugspunkt → um so viel anheben)
      if (m.o.position.y <= m.boden!) { const um = m.w! < 0; m.o.position.y = m.boden! + (um ? 0.078 * m.o.scale.y : 0); m.o.rotation.set(um ? Math.PI - 0.08 : 0.08, m.o.rotation.y, 0); m.v = undefined; }
    }
    if (!this.verlauf.length) return;
    const ziel = performance.now() - this.achse.verzug;
    let a = this.verlauf[0], b = this.verlauf[this.verlauf.length - 1];
    for (let i = 0; i + 1 < this.verlauf.length; i++) {
      if (this.verlauf[i].zeit <= ziel && this.verlauf[i + 1].zeit >= ziel) { a = this.verlauf[i]; b = this.verlauf[i + 1]; break; }
    }
    const t = b.zeit > a.zeit ? Math.min(1, Math.max(0, (ziel - a.zeit) / (b.zeit - a.zeit))) : 1;
    this.sichtTick = a.tick + (b.tick - a.tick) * t; // 20.12.: gezeigter Server-Takt der Zombies (Verzögerungsausgleich)
    const ia = new Map<number, ZombieZeile>(a.z.map((z) => [z[0], z]));
    const jetzt = performance.now();
    const kx = kamera.position.x, kz = kamera.position.z;
    for (const w of this.warnung) w.visible = false; this.warnN = 0;
    this.stampfRing.visible = false;
    for (const w of this.wellen) {
      w.t += dt; const k = Math.min(1, w.t / 0.45);
      w.o.scale.setScalar(0.5 + (STAMPF_R + 0.5) * (1 - (1 - k) ** 2)); (w.o.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
      if (k >= 1) { this.gruppe.remove(w.o); w.o.geometry.dispose(); (w.o.material as THREE.Material).dispose(); }
    }
    this.wellen = this.wellen.filter((w) => w.t < 0.45);
    for (const f of this.flug) {
      f.t += dt; const k = Math.min(1, f.t / f.T);
      // Parabel: Scheitel ~ 1/4 der Wurfweite über der höheren Stelle
      const scheitel = Math.max(f.a.y, f.b.y) + 2 + f.a.distanceTo(f.b) * 0.22;
      f.o.position.lerpVectors(f.a, f.b, k); f.o.position.y = (1 - k) * (1 - k) * f.a.y + 2 * (1 - k) * k * (2 * scheitel - (f.a.y + f.b.y) / 2) + k * k * f.b.y;
      if (f.ab) { const r = Math.max(0, 1 - k * 3); f.o.position.addScaledVector(f.ab, r * r); }
      f.o.rotation.set(f.t * 7, f.t * 4, 0);
      (f.ziel.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.3 * k + 0.1 * Math.sin(f.t * 30);
      if (k >= 1) { this.gruppe.remove(f.o, f.ziel); f.ziel.geometry.dispose(); (f.ziel.material as THREE.Material).dispose(); }
    }
    this.flug = this.flug.filter((f) => f.t < f.T);
    for (const zb of b.z) {
      let u = this.liste.get(zb[0]);
      const art = zb[7] ?? 0;
      // nach dem Tod kommt dieselbe Nummer woanders als andere Art wieder
      if (u && u.art !== art) { this.loeschen(u); this.gruppe.remove(u.obj); this.liste.delete(zb[0]); u = undefined; }
      if (!u) { u = this.neu(art, zb[0]); u.obj.rotation.order = 'YXZ'; this.liste.set(zb[0], u); this.gruppe.add(u.obj); }
      const A = ZOMBIE_ARTEN[art] ?? ZOMBIE_ARTEN[0], cf = ART_BILD[art]?.clip ?? 1, pause = A.pause;
      u.gesehen = jetzt;
      const za = ia.get(zb[0]) ?? zb;
      const l = (i: number) => za[i]! + (zb[i]! - za[i]!) * t;
      let w = zb[4] - za[4]; w = Math.atan2(Math.sin(w), Math.cos(w));
      const blick = za[4] + w * t;
      u.obj.position.set(l(1), l(3), -l(2));
      u.obj.rotation.y = Math.PI - blick;
      // tot: nach hinten umkippen und liegen bleiben (Tripo-„fall“ ist ein Sturz in der Luft)
      if (zb[6] === 4) u.totSeit = undefined;
      const totBild = zb[6] === 4 || (u.totSeit !== undefined && jetzt - u.totSeit < 700);
      u.liegen = totBild ? Math.min(1, u.liegen + dt * 2.6) : 0;
      // Mütze fliegt beim Umkippen vom Kopf (einmal), nach hinten-oben mit Drall
      if (u.muetze && !u.muetze.boden && u.liegen > 0.2) {
        const m = u.muetze; this.gruppe.attach(m.o);
        const bw = Math.PI - u.obj.rotation.y; // Blick (Welt): Mütze fliegt nach hinten
        // zur Seite (1,6–2,2 m/s) und etwas nach hinten – genau nach hinten landete sie unter dem Kopf des Liegenden (Probe polizist.cjs TOD)
        const sd = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 0.6), cx = Math.cos(bw), sx = Math.sin(bw);
        m.v = new THREE.Vector3(-sx * 0.9 + cx * sd, 2.4, cx * 0.9 + sx * sd);
        m.w = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 4); m.boden = u.obj.position.y + 0.035; this.muetzen.push(m);
      }
      const k = u.liegen * u.liegen;
      u.obj.rotation.x = -k * 1.5;
      u.obj.rotation.z = k * 0.25 * u.kipp;
      // eigenes Riesenmodell: breiter Rumpf (Bauch) – ohne mehr Anhebung lag er bis zur Hüfte im Pflaster (`runde26/riese/riese_tod.jpg`)
      u.obj.position.y += k * (u.vorlage ? RIESE_LIEGT : 0.12);
      // Augen verlöschen beim Fallen (glühten im Liegen weiter, `riese_tod_v2.jpg`)
      if (u.augMat) u.augMat.color.setHex(0xff4a18).multiplyScalar(1 - 0.85 * u.liegen);
      // 19.12.: brennt (Molotow) – Flamme folgt dem Zombie, ein Feuer je Brennendem, höchstens 10
      const merk = zb[8] ?? 0, brennt = (merk & 1) !== 0;
      // Ansturm beginnt: Brüllen (einmal je Lauern)
      if ((merk & 2) && !((u.merk ?? 0) & 2)) this.ansturm?.(l(1), l(2));
      u.merk = merk;
      if (art === RIESE && zb[6] !== 4) this.boss = { pct: Math.max(0, ((merk >> 5) & 127) - 1), x: l(1), y: l(2), zeit: jetzt };
      // Stampf-Ankündigung: Ring in Schadensgröße, füllt sich bis zum Stampfen (Zeit zum Wegspringen)
      if (merk & 16) {
        if (!(u.stampfSeit)) u.stampfSeit = jetzt;
        const k = Math.min(1, (jetzt - u.stampfSeit) / (STAMPF_LAUERN * 1000));
        if (!this.stampfRing.parent) this.gruppe.add(this.stampfRing);
        this.stampfRing.visible = true; this.stampfRing.position.set(l(1), l(3) + 0.07, -l(2)); this.stampfRing.scale.setScalar(STAMPF_R);
        (this.stampfRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * Math.abs(Math.sin(jetzt / 90));
        const f = this.stampfRing.children[0] as THREE.Mesh; f.scale.setScalar(Math.max(0.02, k)); (f.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.18 * k;
      } else u.stampfSeit = 0;
      if (!(merk & 4096)) u.wurfSeit = 0;
      if (u.handBrocken) u.handBrocken.visible = (merk & 4096) !== 0 && jetzt - (u.wurfZeit ?? -1e9) > 600;
      if (brennt && u.feuer === undefined && this.feuerAn && this.brennende < 10) { u.feuer = this.feuerAn(u.obj.position); this.brennende++; }
      if (u.feuer !== undefined) {
        if (!brennt) { this.feuerWeg?.(u.feuer); u.feuer = undefined; this.brennende--; }
        else this.feuerSetzen?.(u.feuer, this.feuerPos.copy(u.obj.position).setY(u.obj.position.y + 0.9));
      }
      const tempo = zb[5], zustand = u.totSeit !== undefined && jetzt - u.totSeit < 700 ? 4 : zb[6];
      // weit weg: Animation seltener rechnen
      const fern = Math.hypot(u.obj.position.x - kx, u.obj.position.z - kz) > 60;
      if (zustand !== 3) u.seit = undefined;
      if (u.mixer) {
        // Riesenmodell: sein Treffer-Clip kauert (Beine und Arme ragten beim Liegen in die Luft) – gestreckter Stand liegt sauber
        if (zustand === 4) this.spielen(u, u.vorlage ? 'stehen' : 'treffer', u.vorlage ? 0.001 : u.liegen < 1 ? 1 : 0.001);
        else if ((u.trefferBis ?? 0) > jetzt) this.spielen(u, 'treffer', 1.6);
        // 19.12. Abend: Koloss-Ansturm – lauert (geduckt, stampft auf der Stelle), rennt (schneller Rennclip, vorgebeugt), benommen (wankt)
        else if (merk & 2) {
          this.spielen(u, this.vorlage?.clips.has('stapfen') ? 'stapfen' : 'stehen', 1.5 * cf); u.obj.rotation.x = 0.25; u.obj.position.y -= 0.1;
          // Warnstreifen: 11 m in Blickrichtung, wächst und pulsiert
          if (this.warnN < this.warnung.length) {
            const w = this.warnung[this.warnN++]; if (!w.parent) this.gruppe.add(w);
            w.visible = true; w.position.set(l(1), l(3) + 0.06, -l(2)); w.rotation.y = Math.PI - blick;
            w.scale.set(1, 1, 11); (w.material as THREE.MeshBasicMaterial).opacity = 0.28 + 0.22 * Math.sin(jetzt / 70);
          }
        }
        else if (merk & 8192) {
          // 20.12.: Hinterhalt im Haus – kauert vornübergebeugt und sackt etwas ein, atmet langsam (Stand-Clip 0,35-fach)
          this.spielen(u, 'stehen', 0.35); u.obj.rotation.x = 0.42; u.obj.position.y -= 0.22;
        }
        else if (merk & 16) {
          // Riese holt zum Stampfen aus: richtet sich auf, lehnt zurück, hebt sich (Bein hoch) – im letzten Fünftel kracht er herunter
          const k = Math.min(1, (jetzt - (u.stampfSeit || jetzt)) / (STAMPF_LAUERN * 1000));
          this.spielen(u, 'stehen', 0.4); const hub = k < 0.8 ? k / 0.8 : 1 - (k - 0.8) / 0.2;
          u.obj.rotation.x = -0.22 * hub; u.obj.position.y += 0.35 * hub; u.obj.rotation.z = 0.08 * hub * u.kipp;
        }
        else if (u.wurfZeit && jetzt - u.wurfZeit < WURF_DURCH * 1000) {
          // 19.12. Abend: Abwurf – Hacken-Clip vom Scheitel (1,95 s) bis Brusthöhe (2,11 s; bis 2,3 s hackte er fast in den Boden), Oberkörper nach vorn;
          // vorher blieb er mit erhobenen Armen stehen und der Brocken flog ohne Bewegung los (Handbahn gemessen, `notizen/hackbahn.cjs`)
          const k = (jetzt - u.wurfZeit) / (WURF_DURCH * 1000);
          this.spielen(u, 'hacken', 0);
          const a = u.aktionen.get('hacken'); if (a) a.time = 1.95 + k * 0.16;
          u.obj.rotation.x = -0.18 + 0.32 * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5) * (1 - k * 0.6);
        }
        else if (merk & 4096) {
          // Riese holt zum Wurf aus: Schlag-Clip bis zu den erhobenen Armen ziehen, Oberkörper nach hinten
          if (!u.wurfSeit) u.wurfSeit = jetzt;
          const k = Math.min(1, (jetzt - u.wurfSeit) / (WURF_AUSHOLEN * 1000));
          const sc: Clip = this.vorlage?.clips.has('hacken') ? 'hacken' : 'schlagen'; this.spielen(u, sc, 0);
          const a = u.aktionen.get(sc); if (a) a.time = 1.0 + k * 0.9;
          u.obj.rotation.x = -0.18 * k;
        }
        else if (merk & 4) { this.spielen(u, 'rennen', 1.25 * cf); u.obj.rotation.x = 0.22; }
        else if (merk & 8) { this.spielen(u, 'treffer', 0.5); u.obj.rotation.z = Math.sin(jetzt / 140) * 0.12; }
        else if (zustand === 3) {
          // Schlag aus dem Clip-Abschnitt Ausholen → Treffer → Nachschwung, zeitlich am Server-Biss ausgerichtet
          if (u.seit === undefined) { u.seit = -A.ausholen; u.bissZeit = jetzt; }
          else u.seit += dt;
          if (u.seit > pause) u.seit -= pause;
          // Im Gedränge beißt nur einer je 0,55 s (Server BISS_LUECKE): wer seit 1,6 s nicht gebissen hat, schlägt nicht mehr
          // ins Leere, sondern drängelt (langsames Gehen auf der Stelle, Oberkörper wankt nach vorn); der nächste Biss setzt den Schlag
          if (jetzt - (u.bissZeit ?? jetzt) > 1600 && u.seit > 0.42) {
            u.seit = 0.42;
            this.spielen(u, 'gehen', 0.4);
            const w = Math.sin(jetzt / 260 + u.kipp * 3) * 0.08;
            u.obj.position.x += Math.sin(blick) * w; u.obj.position.z -= Math.cos(blick) * w;
            u.obj.rotation.x = 0.12 + Math.abs(w);
          } else {
          // Ausholen länger als 0,6 s (Axt, Koloss): Clip langsamer durch das Ausholen ziehen
          const s = u.seit, ah = Math.min(1, 0.6 / A.ausholen);
          const hack = (art === 2 || art === 3 || art === RIESE) && !!this.vorlage?.clips.has('hacken'), T = hack ? HACK_T : SCHLAG_T, sc: Clip = hack ? 'hacken' : 'schlagen';
          const ct = s < 0 ? T + s * SCHLAG_TEMPO * ah : s < 0.42 ? T + s * SCHLAG_TEMPO : T - (pause - s) * SCHLAG_TEMPO;
          this.spielen(u, sc, 0);
          const a = u.aktionen.get(sc); if (a) a.time = Math.max(0.9, ct);
          // Ausfallschritt zum Treffer hin
          const vor = Math.exp(-((s - 0.02) ** 2) / 0.02) * 0.28;
          u.obj.position.x += Math.sin(blick) * vor; u.obj.position.z -= Math.cos(blick) * vor;
          }
        }
        // Riese rennt nur beim Ansturm (Bit 4); beim Jagen stapft er schneller – im Renn-Clip lief er in Zeitlupe tief gebeugt (19.12. Abend)
        else if (tempo > 2.6 * A.tempo && u.art !== RIESE) this.spielen(u, 'rennen', 0.72 * cf * Math.min(1.5, Math.max(1, tempo / (3.7 * A.tempo)))); // 20.12.: Läufer-Sprint – Schritte mit schneller, sonst rutschen die Füße
        else if (tempo > 0.25 && (u.art === 3 || u.art === RIESE) && this.vorlage?.clips.has('stapfen')) this.spielen(u, 'stapfen', (0.55 + tempo * 0.22) * cf);
        else if (tempo > 0.25) this.spielen(u, 'gehen', (0.45 + tempo * 0.18) * cf);
        else this.spielen(u, 'stehen', 0.7 * cf);
        u.phase += dt;
        if (!fern || u.phase > 0.1) {
          u.mixer.update(fern ? u.phase : dt); u.phase = 0;
          // nur direkt nach dem Mixer (der setzt die Knochen neu), sonst summiert sich die Drehung
          if (u.beuge && u.jetzt === 'stapfen') { u.beuge[0].rotateZ(KOLOSS_BEUGE); u.beuge[1]?.rotateZ(-KOLOSS_BEUGE * 0.6); }
          if (u.armKette && u.schreiT !== undefined) this.megafonAnMund(u, blick);
        }
        // Bläher-Bauch: Spine01 lokal x = vorn (13.12. per Seitenbild bestimmt: z 1,7 → schmal von der Seite, x 1,7 → tief), Spine02 hebt es wieder auf
        if (u.bauch) { const sx = 1.6, sz = 1.15; u.bauch[0].scale.set(sx, 1, sz); if (u.bauch[1]) u.bauch[1].scale.set(1 / sx, 1, 1 / sz); }
      } else {
        // Platzhalter wanken lassen
        u.phase += dt * (2 + tempo * 2);
        u.obj.rotation.z = Math.sin(u.phase) * 0.12;
        u.obj.rotation.x = zustand === 4 ? -1.5 : 0.15;
      }
    }
    for (const [id, u] of this.liste) if (jetzt - u.gesehen > 1500) { this.loeschen(u); this.gruppe.remove(u.obj); this.liste.delete(id); }
  }

  getroffen(id: number, tot = false) { const u = this.liste.get(id); if (u) { u.trefferBis = performance.now() + 350; if (tot) u.totSeit = performance.now(); } }
  /** für Geräusche: Zombies in der Nähe, die gerade jagen */
  /** 20.12.: alle nicht toten Zombies der letzten Zeile (für das Ziel unter dem Fadenkreuz) */
  *lebende() {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (z[6] !== 4) yield { x: z[1], y: z[2] };
  }

  /** 20.12.: lebende Zombies dort, wo sie gerade gezeigt werden (Fadenkreuz rot – passt zum Verzögerungsausgleich) */
  *gezeigte() { for (const u of this.liste.values()) if (u.obj.visible && u.liegen === 0) { const p = u.obj.position; yield { x: p.x, y: -p.z, z: p.y }; } }

  /** 20.12.: für die Geräusch-Anzeige – jagende/angreifende (stark 1) und suchende (stark 0,55) Zombies im Umkreis */
  *naheUnruhige(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (z[6] === 1 || z[6] === 2 || z[6] === 3) { const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d, stark: z[6] === 1 ? 0.55 : 1 }; }
  }

  *naheJaeger(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (z[6] === 2 || z[6] === 3) { const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d }; }
  }

  /** Schreier, die seit dem letzten Aufruf zu jagen begonnen haben (13.12., für den Schrei-Klang; der Server schickt kein Ereignis,
   *  der Wechsel in Jagen/Angriff reicht) */
  private schrieen = new Set<number>();
  /** 20.12.: Läufer, die gerade losjagen (Rudel) – je Läufer einmal je Jagd */
  private jagtL = new Set<number>();
  *neueLaeufer(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) {
      if ((z[7] ?? 0) !== 1) continue;
      if (!(z[6] === 2 || z[6] === 3)) { this.jagtL.delete(z[0]); continue; }
      if (this.jagtL.has(z[0])) continue;
      this.jagtL.add(z[0]);
      const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d };
    }
  }
  /** 20.12.: lauernde Haus-Zombies im Umkreis (Bit 8192) – leises Knurren als faire Vorwarnung */
  *lauernde(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (((z[8] ?? 0) & 8192) !== 0) { const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d }; }
  }
  *neueSchreie(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) {
      if ((z[7] ?? 0) !== SCHREIER) continue;
      const jagt = z[6] === 2 || z[6] === 3;
      if (!jagt) { this.schrieen.delete(z[0]); continue; }
      if (this.schrieen.has(z[0])) continue;
      this.schrieen.add(z[0]);
      const su = this.liste.get(z[0]); if (su) su.schreiT = this.uhr;
      const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d };
    }
  }

  /** steht ein Zombie (letzter Stand) näher als r am Punkt? – Einschlagstaub nur an Wand/Boden, nicht im Zombie */
  istNah(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return false;
    for (const z of s.z) if (Math.abs(z[1] - x) < r && Math.abs(z[2] - y) < r && Math.hypot(z[1] - x, z[2] - y) < r) return true;
    return false;
  }

  get anzahl() { return this.liste.size; }
}
