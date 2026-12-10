// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/effekte.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Kurze Effekte: Leuchtspur, Mündungsfeuer (ein wiederverwendetes Licht), Treffer-Spritzer.
import * as THREE from 'three';

interface Spur { linie: THREE.Line; rest: number }
interface Spritzer { punkte: THREE.Points; v: Float32Array; rest: number }

const spurMat = new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
const blitzMat = new THREE.SpriteMaterial({ color: 0xffd58a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

function blitzTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,230,1)'); v.addColorStop(0.25, 'rgba(255,200,90,0.9)'); v.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Effekte {
  readonly gruppe = new THREE.Group();
  private spuren: Spur[] = [];
  private spritzer: Spritzer[] = [];
  private blitze: { s: THREE.Sprite; rest: number }[] = [];
  private licht = new THREE.PointLight(0xffc070, 0, 14, 1.6);
  private lichtRest = 0;

  constructor() {
    blitzMat.map = blitzTextur();
    this.gruppe.add(this.licht);
  }

  /** Datenkoordinaten (x Ost, y Nord, z Höhe) */
  schuss(von: [number, number, number], bis: [number, number, number], stark = 1) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(von[0], von[2], -von[1]), new THREE.Vector3(bis[0], bis[2], -bis[1])]);
    const l = new THREE.Line(g, spurMat.clone());
    this.gruppe.add(l);
    this.spuren.push({ linie: l, rest: 0.07 });
    const s = new THREE.Sprite(blitzMat);
    s.position.set(von[0], von[2], -von[1]);
    s.scale.setScalar(0.45 * stark);
    this.gruppe.add(s);
    this.blitze.push({ s, rest: 0.05 });
    this.licht.position.copy(s.position);
    this.licht.intensity = 9 * stark;
    this.lichtRest = 0.06;
  }

  treffer(x: number, y: number, z: number, farbe = 0x5a0d0a, n = 14) {
    const pos = new Float32Array(n * 3), v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([x, z, -y], i * 3);
      v.set([(Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: farbe, size: 0.07, transparent: true, opacity: 0.95, depthWrite: false }));
    this.gruppe.add(p);
    this.spritzer.push({ punkte: p, v, rest: 0.5 });
  }

  zeichnen(dt: number) {
    for (let i = this.spuren.length - 1; i >= 0; i--) {
      const s = this.spuren[i]; s.rest -= dt;
      (s.linie.material as THREE.LineBasicMaterial).opacity = Math.max(0, s.rest / 0.07) * 0.9;
      if (s.rest <= 0) { this.gruppe.remove(s.linie); s.linie.geometry.dispose(); this.spuren.splice(i, 1); }
    }
    for (let i = this.blitze.length - 1; i >= 0; i--) {
      const b = this.blitze[i]; b.rest -= dt;
      if (b.rest <= 0) { this.gruppe.remove(b.s); this.blitze.splice(i, 1); }
    }
    if (this.lichtRest > 0) { this.lichtRest -= dt; if (this.lichtRest <= 0) this.licht.intensity = 0; }
    for (let i = this.spritzer.length - 1; i >= 0; i--) {
      const s = this.spritzer[i]; s.rest -= dt;
      const a = s.punkte.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < s.v.length; k += 3) {
        s.v[k + 1] -= 9 * dt;
        a.array[k] += s.v[k] * dt; a.array[k + 1] += s.v[k + 1] * dt; a.array[k + 2] += s.v[k + 2] * dt;
      }
      a.needsUpdate = true;
      (s.punkte.material as THREE.PointsMaterial).opacity = Math.min(1, s.rest * 3);
      if (s.rest <= 0) { this.gruppe.remove(s.punkte); s.punkte.geometry.dispose(); this.spritzer.splice(i, 1); }
    }
  }
}
