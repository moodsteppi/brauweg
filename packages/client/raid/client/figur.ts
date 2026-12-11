// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/figur.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Spielfigur: Bro-Skin aus dem Spind (GLB), gewatschelt statt animiert, bis die Tripo-Rigs da sind.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelettKlon } from 'three/addons/utils/SkeletonUtils.js';
import { ARTEN, DINGE, type Art } from '../../../raid-kern/src/kampf.ts';
import { modellFuer } from './dinge.ts';

const lader = new GLTFLoader();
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
    return m;
  }));
  return cache.get(skin)!;
}

export class Figur {
  readonly wurzel = new THREE.Group();
  private koerper = new THREE.Group();
  private phase = 0;
  private richtung = 0;
  geladen = false;

  /** Waffe in der rechten Flosse */
  private hand = new THREE.Group();
  private waffeArt: Art = 'faust';
  private schlag = 0;
  /** Treffer-Zucken: 0..1, klingt in ~0,3 s ab */
  private zuck = 0;
  private zielt = 0;
  liegt = false;

  constructor(skin = 'kuh') {
    this.wurzel.add(this.koerper);
    this.koerper.add(this.hand);
    laden(skin).then((m) => { this.koerper.add(skelettKlon(m)); this.geladen = true; });
  }

  /** Waffe nach Art-Nummer (aus den Zustandsbits) */
  waffe(nr: number) {
    const art = ARTEN[nr] ?? 'faust';
    if (art === this.waffeArt) return;
    this.waffeArt = art;
    this.hand.clear();
    if (art !== 'faust') { const m = modellFuer(art); m.scale.setScalar(1.6); this.hand.add(m); }
  }
  schlagen() { this.schlag = 0.28; }
  /** Rückstoß beim Schuss */
  schiessen() { this.schlag = -0.12; }
  zielen(an: boolean) { this.zielt = an ? 1 : 0; }

  /** x Ost, y Nord, z Höhe; blick 0 = Norden; tempo in m/s */
  /** gebissen/getroffen: kurz nach hinten zucken und einsacken */
  zucken() { this.zuck = 1; }

  setzen(x: number, y: number, z: number, blick: number, tempo: number, dt: number, amBoden: boolean) {
    this.wurzel.position.set(x, z, -y);
    // Figur dreht sich weich in die Blickrichtung (Modell schaut nach +z, Norden ist -z)
    let d = (Math.PI - blick) - this.richtung;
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
    const zt = this.zielt;
    // Zielen mit Fernwaffe: Arm gestreckt nach vorn auf Augenhöhe, damit die Waffe neben dem Kopf zu sehen ist
    const zf = fern ? zt : 0;
    this.hand.position.set(-0.52 + zt * 0.16 - zf * 0.12, 0.68 + zt * 0.22 + zf * 0.2 + (fern ? 0 : 0.05), 0.12 + zt * 0.3 + zf * 0.35);
    this.hand.rotation.set(zt ? 0 : fern ? 0.5 : -0.6, zt ? 0.04 : 0, 0);
    if (this.schlag > 0) {
      const k = this.schlag / 0.28;
      this.hand.rotation.x = -1.6 + (1 - k) * 2.4;
      this.hand.position.z += Math.sin(k * Math.PI) * 0.25;
      this.schlag -= dt;
    } else if (this.schlag < 0) {
      this.hand.rotation.x = -0.25; this.hand.position.z -= 0.05;
      this.schlag = Math.min(0, this.schlag + dt);
    }
    if (this.zuck > 0) {
      const k = Math.sin(this.zuck * Math.PI) * (this.zuck > 0.5 ? 1 : this.zuck * 2);
      this.koerper.rotation.x -= 0.32 * k;
      this.koerper.scale.set(1 + 0.05 * k, 1 - 0.09 * k, 1 + 0.05 * k);
      this.zuck = Math.max(0, this.zuck - dt / 0.3);
      if (this.zuck === 0) this.koerper.scale.set(1, 1, 1);
    }
    // erledigt: umkippen
    this.koerper.rotation.x = this.liegt ? -1.45 : this.koerper.rotation.x;
  }
}
