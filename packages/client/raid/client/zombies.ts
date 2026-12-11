// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/zombies.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Zombies zeichnen: Tripo-Modell mit Animationen (Stehen, Schlurfen, Rennen, Schlagen, Fallen),
// zwischen zwei Ständen geglättet. Bis das Modell geladen ist, stehen graue Platzhalter da.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelettKlon } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ZombieZeile } from '../../../raid-kern/src/protokoll.ts';
import type { Stand } from './netz.ts';

const VERZUG = 110;
const HOEHE = 1.8;
/** Reihenfolge der Clips im Export */
const CLIPS = ['stehen', 'gehen', 'rennen', 'schlagen', 'fallen', 'treffer'] as const;
type Clip = (typeof CLIPS)[number];

interface Vorlage { szene: THREE.Object3D; clips: Map<Clip, THREE.AnimationClip> }
interface Untoter {
  obj: THREE.Object3D; mixer?: THREE.AnimationMixer; aktionen: Map<Clip, THREE.AnimationAction>; jetzt?: Clip;
  gesehen: number; phase: number; trefferBis?: number; liegen: number; kipp: number;
  /** Sekunden seit dem letzten Schlag (negativ: holt noch aus), undefined außerhalb des Angriffs */
  seit?: number;
}

// Schlag-Clip „slash“ (6,6 s): Ausholen 1,2–1,9 s, Treffer ~2,05 s, ab 2,6 s nur noch Erholung
const SCHLAG_T = 2.05, SCHLAG_TEMPO = 1.28, SCHLAG_PAUSE = 1.25;

export class Zombies {
  readonly gruppe = new THREE.Group();
  private vorlage: Vorlage | null = null;
  private platzhalter: THREE.Mesh;
  private liste = new Map<number, Untoter>();
  private verlauf: Stand[] = [];
  geladen = false;

  constructor() {
    const g = new THREE.CapsuleGeometry(0.25, 1.2, 4, 8); g.translate(0, 0.85, 0);
    this.platzhalter = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6a7560, roughness: 0.9 }));
    this.platzhalter.castShadow = true;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/zombie.glb').then((g) => {
      const box = new THREE.Box3().setFromObject(g.scene);
      const s = HOEHE / (box.max.y - box.min.y);
      g.scene.scale.setScalar(s);
      g.scene.position.y = -box.min.y * s;
      g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; (o as THREE.Mesh).frustumCulled = false; } });
      const wurzel = new THREE.Group(); wurzel.add(g.scene);
      const clips = new Map<Clip, THREE.AnimationClip>();
      g.animations.forEach((c, i) => {
        const n = c.name.toLowerCase();
        const name: Clip | undefined = /idle|wait/.test(n) ? 'stehen' : /walk/.test(n) ? 'gehen' : /run/.test(n) ? 'rennen' : /slash|attack/.test(n) ? 'schlagen'
          : /fall|death|die/.test(n) ? 'fallen' : /hit|hurt/.test(n) ? 'treffer' : CLIPS[i];
        if (name) clips.set(name, c);
      });
      this.vorlage = { szene: wurzel, clips };
      // vorhandene Platzhalter ersetzen
      for (const [id, u] of this.liste) { this.gruppe.remove(u.obj); this.liste.delete(id); }
      this.geladen = true;
    }).catch((e) => { console.error('Zombie-Modell', e); this.geladen = true; });
  }

  /** Probe: Handbahn eines Clips abtasten (Zeit, je Hand x/y/z in Modellmetern) – für den Trefferzeitpunkt des Schlags */
  handbahn(c: Clip, n = 60) {
    const clip = this.vorlage?.clips.get(c);
    if (!this.vorlage || !clip) return null;
    const o = skelettKlon(this.vorlage.szene), m = new THREE.AnimationMixer(o);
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
    if (u) u.seit = -VERZUG / 1000;
  }

  stand(s: Stand) {
    this.verlauf.push(s);
    if (this.verlauf.length > 30) this.verlauf.shift();
  }

  private neu(): Untoter {
    if (!this.vorlage) return { obj: this.platzhalter.clone(), aktionen: new Map(), gesehen: 0, phase: Math.random() * 6, liegen: 0, kipp: 0 };
    const obj = skelettKlon(this.vorlage.szene);
    const mixer = new THREE.AnimationMixer(obj);
    const aktionen = new Map<Clip, THREE.AnimationAction>();
    for (const [n, c] of this.vorlage.clips) {
      const a = mixer.clipAction(c);
      if (n === 'fallen') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      aktionen.set(n, a);
    }
    return { obj, mixer, aktionen, gesehen: 0, phase: Math.random() * 6, liegen: 0, kipp: Math.random() < 0.5 ? 1 : -1 };
  }

  private spielen(u: Untoter, c: Clip, tempo = 1) {
    const a = u.aktionen.get(c) ?? u.aktionen.get('gehen');
    if (!a) return;
    a.timeScale = tempo;
    if (u.jetzt === c) return;
    const alt = u.jetzt ? u.aktionen.get(u.jetzt) : undefined;
    a.reset().play();
    if (alt) a.crossFadeFrom(alt, 0.25, false);
    else a.time = Math.random() * a.getClip().duration;
    u.jetzt = c;
  }

  zeichnen(dt: number, kamera: THREE.Camera) {
    if (!this.verlauf.length) return;
    const ziel = performance.now() - VERZUG;
    let a = this.verlauf[0], b = this.verlauf[this.verlauf.length - 1];
    for (let i = 0; i + 1 < this.verlauf.length; i++) {
      if (this.verlauf[i].zeit <= ziel && this.verlauf[i + 1].zeit >= ziel) { a = this.verlauf[i]; b = this.verlauf[i + 1]; break; }
    }
    const t = b.zeit > a.zeit ? Math.min(1, Math.max(0, (ziel - a.zeit) / (b.zeit - a.zeit))) : 1;
    const ia = new Map<number, ZombieZeile>(a.z.map((z) => [z[0], z]));
    const jetzt = performance.now();
    const kx = kamera.position.x, kz = kamera.position.z;
    for (const zb of b.z) {
      let u = this.liste.get(zb[0]);
      if (!u) { u = this.neu(); u.obj.rotation.order = 'YXZ'; this.liste.set(zb[0], u); this.gruppe.add(u.obj); }
      u.gesehen = jetzt;
      const za = ia.get(zb[0]) ?? zb;
      const l = (i: number) => za[i] + (zb[i] - za[i]) * t;
      let w = zb[4] - za[4]; w = Math.atan2(Math.sin(w), Math.cos(w));
      const blick = za[4] + w * t;
      u.obj.position.set(l(1), l(3), -l(2));
      u.obj.rotation.y = Math.PI - blick;
      // tot: nach hinten umkippen und liegen bleiben (Tripo-„fall“ ist ein Sturz in der Luft)
      u.liegen = zb[6] === 4 ? Math.min(1, u.liegen + dt * 2.6) : 0;
      const k = u.liegen * u.liegen;
      u.obj.rotation.x = -k * 1.5;
      u.obj.rotation.z = k * 0.25 * u.kipp;
      u.obj.position.y += k * 0.12;
      const tempo = zb[5], zustand = zb[6];
      // weit weg: Animation seltener rechnen
      const fern = Math.hypot(u.obj.position.x - kx, u.obj.position.z - kz) > 60;
      if (zustand !== 3) u.seit = undefined;
      if (u.mixer) {
        if (zustand === 4) this.spielen(u, 'treffer', u.liegen < 1 ? 1 : 0.001);
        else if ((u.trefferBis ?? 0) > jetzt) this.spielen(u, 'treffer', 1.6);
        else if (zustand === 3) {
          // Schlag aus dem Clip-Abschnitt Ausholen → Treffer → Nachschwung, zeitlich am Server-Biss ausgerichtet
          if (u.seit === undefined) u.seit = -0.6;
          else u.seit += dt;
          if (u.seit > SCHLAG_PAUSE) u.seit -= SCHLAG_PAUSE;
          const s = u.seit, ct = s < 0 ? SCHLAG_T + s * SCHLAG_TEMPO : s < 0.42 ? SCHLAG_T + s * SCHLAG_TEMPO : SCHLAG_T - (SCHLAG_PAUSE - s) * SCHLAG_TEMPO;
          this.spielen(u, 'schlagen', 0);
          const a = u.aktionen.get('schlagen'); if (a) a.time = Math.max(0.9, ct);
          // Ausfallschritt zum Treffer hin
          const vor = Math.exp(-((s - 0.02) ** 2) / 0.02) * 0.28;
          u.obj.position.x += Math.sin(blick) * vor; u.obj.position.z -= Math.cos(blick) * vor;
        }
        else if (tempo > 2.6) this.spielen(u, 'rennen', 0.72);
        else if (tempo > 0.25) this.spielen(u, 'gehen', 0.45 + tempo * 0.18);
        else this.spielen(u, 'stehen', 0.7);
        u.phase += dt;
        if (!fern || u.phase > 0.1) { u.mixer.update(fern ? u.phase : dt); u.phase = 0; }
      } else {
        // Platzhalter wanken lassen
        u.phase += dt * (2 + tempo * 2);
        u.obj.rotation.z = Math.sin(u.phase) * 0.12;
        u.obj.rotation.x = zustand === 4 ? -1.5 : 0.15;
      }
    }
    for (const [id, u] of this.liste) if (jetzt - u.gesehen > 1500) { this.gruppe.remove(u.obj); this.liste.delete(id); }
  }

  getroffen(id: number) { const u = this.liste.get(id); if (u) u.trefferBis = performance.now() + 350; }
  /** für Geräusche: Zombies in der Nähe, die gerade jagen */
  *naheJaeger(x: number, y: number, r: number) {
    const s = this.verlauf[this.verlauf.length - 1];
    if (!s) return;
    for (const z of s.z) if (z[6] === 2 || z[6] === 3) { const d = Math.hypot(z[1] - x, z[2] - y); if (d < r) yield { x: z[1], y: z[2], d }; }
  }

  get anzahl() { return this.liste.size; }
}
