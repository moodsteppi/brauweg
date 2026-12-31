// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/teilchen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 22.12.: Teilchen-Vorrat für Blut, Splitter und Funken – ein InstancedMesh je Sorte, längliche Körper entlang der Flugrichtung.
// Vorher je Treffer eine neue Punktwolke mit eigenem Material: runde Punkte, die in alle Richtungen flogen (`runde35/kampf/v_seite.jpg`).
import * as THREE from 'three';

export interface Teil {
  /** Lage und Tempo in three-Koordinaten */
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Dicke in m, Lebenszeit in s */
  dick: number; dauer: number; farbe: number;
  /** Streckung je m/s Tempo (0 = Brocken, taumelt statt sich auszurichten) */
  streck?: number;
  schwer?: number; bremse?: number;
  /** Bodenhöhe: dort landet das Teil (Blut kleckst, Splitter springen einmal auf und bleiben liegen) */
  boden?: number; kleckst?: boolean;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _f = new THREE.Color(), VORN = new THREE.Vector3(0, 0, 1);

export class Teilchen {
  readonly mesh: THREE.InstancedMesh;
  private liste: (Teil & { t: number; dreh: number; achse: THREE.Vector3; liegt: boolean })[] = [];
  private frei: Teilchen['liste'] = [];
  constructor(private max: number, stoff: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stoff, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); // von Anfang an, sonst übersetzt der erste Treffer neu
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = this.mesh.receiveShadow = false;
  }
  get zahl() { return this.liste.length; }
  neu(a: Teil) {
    if (this.liste.length >= this.max) this.frei.push(this.liste.shift()!);
    const w = this.frei.pop() ?? { ...a, t: 0, dreh: 0, achse: new THREE.Vector3(), liegt: false };
    w.streck = w.schwer = w.bremse = w.boden = undefined; w.kleckst = false;
    Object.assign(w, a); w.t = 0; w.liegt = false; w.dreh = (Math.random() - 0.5) * 24;
    w.achse.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    this.liste.push(w);
  }
  /** kleckst: Blutstropfen ist gelandet (three-x/z, Bodenhöhe, Größe) */
  zeichnen(dt: number, kamera: THREE.Camera | null, kleckst?: (x: number, y: number, z: number, gross: number) => void) {
    const L = this.liste;
    let j = 0;
    for (let i = 0; i < L.length; i++) {
      const w = L[i]; w.t += dt;
      if (w.t >= w.dauer) { this.frei.push(w); continue; }
      if (!w.liegt) {
        w.vy -= (w.schwer ?? 9.8) * dt;
        if (w.bremse) { const b = Math.max(0, 1 - w.bremse * dt); w.vx *= b; w.vy *= b; w.vz *= b; }
        w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt;
        if (w.boden !== undefined && w.y < w.boden && w.vy < 0) {
          if (w.kleckst) { kleckst?.(w.x, w.boden, w.z, w.dick * (5 + Math.random() * 6)); this.frei.push(w); continue; }
          w.y = w.boden + w.dick * 0.4;
          if (w.vy < -1.6) { w.vy *= -0.32; w.vx *= 0.5; w.vz *= 0.5; w.dreh *= 0.5; } else w.liegt = true;
        }
      }
      L[j++] = w;
    }
    L.length = j;
    const kp = kamera?.position;
    for (let i = 0; i < j; i++) {
      const w = L[i], rest = 1 - w.t / w.dauer;
      _p.set(w.x, w.y, w.z);
      // von weitem nicht dünner als ~1,5 Bildpunkte, sonst flimmern die Teile weg
      const d = kp ? _p.distanceTo(kp) : 5, k = Math.max(w.dick, Math.min(0.03, d * 0.0009)) * Math.min(1, rest * 3.5);
      _v.set(w.vx, w.vy, w.vz); const v = _v.length();
      if (w.streck && v > 0.01) { _q.setFromUnitVectors(VORN, _v.multiplyScalar(1 / v)); _s.set(k, k, Math.max(k, Math.min(0.55, v * w.streck) * 0.5 * Math.min(1, rest * 2))); }
      else { if (!w.liegt) _q.setFromAxisAngle(w.achse, w.dreh * w.t); else _q.setFromAxisAngle(w.achse, w.dreh); _s.set(k, k * 0.6, k * 1.3); }
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
      this.mesh.setColorAt(i, _f.setHex(w.farbe));
    }
    this.mesh.count = j;
    if (j) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  }
}
