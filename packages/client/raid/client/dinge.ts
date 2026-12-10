// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/dinge.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Gegenstände in der Welt: kleine Modelle (aus Grundformen gebaut) mit Leuchtring je Sorte.
// Nur was in der Nähe liegt, bekommt ein Modell; der Rest ist nur eine Zeile in der Liste.
import * as THREE from 'three';
import { ARTEN, DINGE, type Art, type DingZeile } from '../../../raid-kern/src/kampf.ts';

const RING_FARBE: Record<string, number> = { nah: 0xc8c8c8, fern: 0xff9a3c, muni: 0xf2d24b, heil: 0x6fe07a, wert: 0xffd36b, bau: 0xb08050 };

const mat = (farbe: number, rau = 0.6, metall = 0) => new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, metalness: metall });
const M = {
  stahl: mat(0x2a2c30, 0.35, 0.8), dunkel: mat(0x18191b, 0.5, 0.4), holz: mat(0x6b4426, 0.7), rot: mat(0xb3221b, 0.45, 0.3),
  messing: mat(0xc9a046, 0.35, 0.8), weiss: mat(0xeeeeea, 0.7), gruen: mat(0x2f7a3a, 0.6), silber: mat(0xc0c4c8, 0.3, 0.9),
  gold: mat(0xe0b040, 0.25, 1), papier: mat(0x5d8a4c, 0.9), griff: mat(0x222222, 0.8), orange: mat(0xe07a20, 0.6), blau: mat(0x2b5b9a, 0.5),
};

function kreuzTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#c4231c'; g.fillRect(24, 10, 16, 44); g.fillRect(10, 24, 44, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let kreuz: THREE.Texture | null = null;

function box(w: number, h: number, t: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), m); o.position.set(x, y, z); o.castShadow = true; return o;
}
function zyl(r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, liegend = false) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), m); o.position.set(x, y, z); if (liegend) o.rotation.z = Math.PI / 2; o.castShadow = true; return o;
}

/** Modell für eine Sorte; Waffen zeigen entlang +z (Lauf nach vorn) */
export function modellFuer(art: Art): THREE.Object3D {
  const g = new THREE.Group();
  switch (art) {
    case 'pistole':
      g.add(box(0.035, 0.05, 0.2, M.stahl, 0, 0.03, 0.04), box(0.03, 0.1, 0.045, M.griff, 0, -0.03, -0.03));
      break;
    case 'schrot':
      g.add(zyl(0.018, 0.55, M.stahl, 0, 0.03, 0.25), zyl(0.016, 0.4, M.dunkel, 0, 0.0, 0.2), box(0.045, 0.07, 0.36, M.holz, 0, -0.01, -0.18));
      g.children[0].rotation.x = Math.PI / 2; g.children[1].rotation.x = Math.PI / 2;
      break;
    case 'gewehr': {
      const lauf = zyl(0.012, 0.7, M.stahl, 0, 0.035, 0.3); lauf.rotation.x = Math.PI / 2;
      const zf = zyl(0.02, 0.22, M.dunkel, 0, 0.08, 0.05); zf.rotation.x = Math.PI / 2;
      g.add(lauf, zf, box(0.045, 0.075, 0.55, M.holz, 0, 0, -0.1));
      break;
    }
    case 'brecheisen': {
      const s = zyl(0.012, 0.7, M.rot, 0, 0, 0.3); s.rotation.x = Math.PI / 2;
      const h = box(0.02, 0.02, 0.09, M.rot, 0, 0.035, 0.66); h.rotation.x = -0.9;
      g.add(s, h);
      break;
    }
    case 'machete':
      g.add(box(0.008, 0.06, 0.48, M.silber, 0, 0.01, 0.3), box(0.03, 0.035, 0.13, M.griff, 0, 0, 0));
      break;
    case 'faust': break;
    case 'muni_p': case 'muni_s': case 'muni_g': {
      const f = art === 'muni_p' ? M.messing : art === 'muni_s' ? M.rot : M.gruen;
      g.add(box(0.14, 0.07, 0.09, M.dunkel, 0, 0.035, 0), box(0.142, 0.03, 0.092, f, 0, 0.05, 0));
      break;
    }
    case 'verband': g.add(zyl(0.04, 0.09, M.weiss, 0, 0.04, 0, true), zyl(0.04, 0.09, M.weiss, 0.06, 0.04, 0.05, true)); break;
    case 'medkit': {
      kreuz ??= kreuzTextur();
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.2), new THREE.MeshStandardMaterial({ map: kreuz, roughness: 0.6 }));
      k.position.y = 0.06; k.castShadow = true; g.add(k);
      break;
    }
    case 'konserve': g.add(zyl(0.04, 0.1, M.silber, -0.05, 0.05, 0), zyl(0.041, 0.06, M.orange, -0.05, 0.05, 0), zyl(0.04, 0.1, M.silber, 0.05, 0.05, 0.02), zyl(0.041, 0.06, M.blau, 0.05, 0.05, 0.02)); break;
    case 'medizin': g.add(zyl(0.03, 0.08, M.orange, 0, 0.04, 0), zyl(0.032, 0.02, M.weiss, 0, 0.09, 0), box(0.1, 0.04, 0.06, M.weiss, 0.08, 0.02, 0)); break;
    case 'elektronik': g.add(box(0.3, 0.02, 0.21, M.dunkel, 0, 0.01, 0), box(0.07, 0.01, 0.14, M.stahl, 0.2, 0.005, 0.05)); break;
    case 'schmuck': {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20), M.gold); r.position.y = 0.05; r.rotation.x = 1.2;
      g.add(r, box(0.08, 0.05, 0.06, M.rot, 0.09, 0.025, 0));
      break;
    }
    case 'bargeld': g.add(box(0.16, 0.03, 0.08, M.papier, 0, 0.015, 0), box(0.16, 0.03, 0.08, M.papier, 0.02, 0.045, 0.01)); break;
    case 'bretter': {
      const holz = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.9 });
      for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 1.1), holz); b.position.set(-0.17 + i * 0.17, 0.0125 + (i % 2) * 0.026, (i - 1) * 0.04); b.rotation.y = (i - 1) * 0.08; b.castShadow = true; g.add(b); }
      break;
    }
    case 'koffer': {
      kreuz ??= kreuzTextur();
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.8, roughness: 0.3 }));
      k.position.y = 0.18; k.castShadow = true;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: kreuz }));
      s.position.set(0, 0.2, 0.071);
      g.add(k, s, box(0.16, 0.04, 0.03, M.dunkel, 0, 0.38, 0));
      break;
    }
    case 'marke': {
      const p = box(0.05, 0.004, 0.08, M.silber, 0, 0.004, 0);
      const k = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 6, 24), M.silber); k.rotation.x = Math.PI / 2; k.position.set(0, 0.004, 0.1);
      g.add(p, k);
      break;
    }
  }
  return g;
}

const ringGeo = new THREE.RingGeometry(0.28, 0.42, 28).rotateX(-Math.PI / 2);
const ringMat = new Map<string, THREE.MeshBasicMaterial>();

interface Platz { zeile: DingZeile; obj?: THREE.Object3D; phase: number }

export class Dinge {
  readonly gruppe = new THREE.Group();
  private liste = new Map<number, Platz>();
  private zeit = 0;
  /** Sichtweite: ab nah wird gebaut, ab fern abgebaut (Handy kürzer) */
  constructor(private nah = 55, private fern = 70) {}

  setzen(zeilen: DingZeile[]) { for (const z of zeilen) this.liste.set(z[0], { zeile: z, phase: Math.random() * 6 }); }

  ereignis(e: (string | number)[]) {
    if (e[0] === 'ding+') { const z = e.slice(1) as DingZeile; this.liste.set(z[0], { zeile: z, phase: 0 }); }
    else if (e[0] === 'ding-') {
      const p = this.liste.get(e[1] as number);
      if (p?.obj) this.gruppe.remove(p.obj);
      this.liste.delete(e[1] as number);
    }
  }

  /** nächstes Ding in Reichweite (gleiche Regel wie der Server) */
  naechstes(x: number, y: number, z: number, r = 1.8): { art: Art; n: number } | null {
    let best: DingZeile | null = null, bd = r;
    for (const { zeile: q } of this.liste.values()) {
      if (Math.abs(q[3] - x) > r || Math.abs(q[4] - y) > r) continue;
      const d = Math.hypot(q[3] - x, q[4] - y);
      if (d < bd && Math.abs(q[5] - z) < 2) { bd = d; best = q; }
    }
    return best ? { art: ARTEN[best[1]], n: best[2] } : null;
  }

  zeichnen(dt: number, x: number, y: number) {
    this.zeit += dt;
    for (const p of this.liste.values()) {
      const q = p.zeile;
      const d = Math.max(Math.abs(q[3] - x), Math.abs(q[4] - y));
      if (!p.obj && d < this.nah) {
        const art = ARTEN[q[1]], typ = DINGE[art].typ;
        const o = new THREE.Group();
        const m = modellFuer(art);
        // Waffen flach hinlegen
        if (typ === 'nah' || typ === 'fern') { m.rotation.z = Math.PI / 2; m.position.y = 0.05; }
        m.scale.setScalar(typ === 'fern' || typ === 'nah' ? 1.15 : 1.6);
        let rm = ringMat.get(typ);
        if (!rm) { rm = new THREE.MeshBasicMaterial({ color: RING_FARBE[typ], transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }); ringMat.set(typ, rm); }
        const ring = new THREE.Mesh(ringGeo, rm); ring.position.y = 0.03;
        o.add(m, ring);
        o.position.set(q[3], q[5], -q[4]);
        o.rotation.y = (q[0] * 2.399) % (Math.PI * 2);
        o.userData.modell = m;
        p.obj = o;
        this.gruppe.add(o);
      } else if (p.obj && d > this.fern) { this.gruppe.remove(p.obj); p.obj = undefined; }
      if (p.obj) {
        const m = p.obj.userData.modell as THREE.Object3D;
        m.position.y = 0.06 + Math.sin(this.zeit * 2 + p.phase) * 0.025;
      }
    }
  }

  get anzahl() { return this.liste.size; }
}
