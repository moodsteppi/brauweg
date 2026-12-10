// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/moebelbild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Möbel zeichnen: jedes Stück aus mehreren Quadern mit Farbe je Ecke, ein Netz je Haus.
// Gebaut nur für Häuser in der Nähe, weiter weg wieder abgebaut.
import * as THREE from 'three';
import type { Haeuser, Kasten } from '../../../raid-kern/src/haeuser.ts';

type Farbe = [number, number, number];
const hex = (h: number): Farbe => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const HOLZ = [0x8a6240, 0x6b4a30, 0xb08a60, 0x4a3524, 0xc9a77c, 0x5d4636, 0x9b7653, 0x3c2a1e].map(hex);
const STOFF = [0x6d7b8c, 0x8c5a4a, 0x4f6b52, 0x7a6a8c, 0xa08a6a, 0x3f4a5c, 0x9c4f4f, 0x58606a].map(hex);
const WEISS = hex(0xe8e6e0), GRAU = hex(0x9a9c9e), DUNKEL = hex(0x2a2c2e), METALL = hex(0xb8bcc0), GLAS = hex(0x9fc4d4), SCHWARZ = hex(0x151617);
const WARE = [0xd84a3a, 0x3a7bd8, 0xe8c040, 0x48a858, 0xe88a30, 0xf0f0e8, 0x8a4ab8, 0x30a0a0, 0xc05080, 0x7a5a3a].map(hex);

class Bauer {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  /** Quader in Daten-Koordinaten: Mitte (x,y), Richtung (ux,uy), Breite w, Tiefe t, z0..z1 */
  quader(x: number, y: number, ux: number, uy: number, w: number, t: number, z0: number, z1: number, c: Farbe, hell = 1) {
    const px = -uy, py = ux, hw = w / 2, ht = t / 2;
    const P = (a: number, b: number, z: number) => [x + ux * a * hw + px * b * ht, y + uy * a * hw + py * b * ht, z];
    const seite = (p: number[][], n: number[], k = 1) => {
      const b = this.pos.length / 3;
      for (const q of p) { this.pos.push(q[0], q[2], -q[1]); this.nor.push(n[0], n[2], -n[1]); this.col.push(c[0] * hell * k, c[1] * hell * k, c[2] * hell * k); }
      this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    seite([P(-1, -1, z1), P(1, -1, z1), P(1, 1, z1), P(-1, 1, z1)], [0, 0, 1], 1.05);
    seite([P(-1, -1, z0), P(-1, -1, z1), P(1, -1, z1), P(1, -1, z0)], [-px, -py, 0]);
    seite([P(1, 1, z0), P(1, 1, z1), P(-1, 1, z1), P(-1, 1, z0)], [px, py, 0]);
    seite([P(-1, 1, z0), P(-1, 1, z1), P(-1, -1, z1), P(-1, -1, z0)], [-ux, -uy, 0], 0.92);
    seite([P(1, -1, z0), P(1, -1, z1), P(1, 1, z1), P(1, 1, z0)], [ux, uy, 0], 0.92);
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

function zufallAus(saat: number) { let s = (saat * 48271) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** Ein Möbelstück aus Quadern. (x,y) Mitte, u Breitenrichtung, p = nach vorn (vom Wandrücken weg) */
function stueck(b: Bauer, k: Kasten, z: number, zufall: () => number) {
  const { x, y, ux, uy, w, t, h } = k;
  const px = -uy, py = ux;
  // „vorn“ ist bei Wandmöbeln die Seite zur Raummitte; wir wissen sie nicht sicher, also symmetrisch bauen
  const at = (a: number, c: number) => [x + ux * a + px * c, y + uy * a + py * c];
  const Q = (a: number, c: number, ww: number, tt: number, z0: number, z1: number, f: Farbe, hell = 1) => { const [qx, qy] = at(a, c); b.quader(qx, qy, ux, uy, ww, tt, z + z0, z + z1, f, hell); };
  const holz = HOLZ[k.v % HOLZ.length], stoff = STOFF[k.v % STOFF.length];
  switch (k.art) {
    case 'regal': case 'gondel': {
      const gondel = k.art === 'gondel';
      const rahmen = gondel ? GRAU : k.v % 2 ? holz : WEISS;
      Q(0, 0, w, gondel ? 0.06 : t, 0, h, rahmen, gondel ? 1 : 0.85); // Rückwand
      Q(-w / 2 + 0.02, 0, 0.04, t, 0, h, rahmen); Q(w / 2 - 0.02, 0, 0.04, t, 0, h, rahmen);
      const boeden = Math.max(3, Math.floor(h / 0.42));
      for (let i = 0; i < boeden; i++) {
        const zb = 0.08 + (i * (h - 0.15)) / (boeden - 1);
        Q(0, 0, w - 0.06, t, zb, zb + 0.03, rahmen);
        if (i === boeden - 1) continue;
        // Waren auf beiden Seiten
        for (const seite of gondel ? [-1, 1] : [-1, 1]) {
          let a = -w / 2 + 0.08;
          while (a < w / 2 - 0.12) {
            const bw = 0.08 + zufall() * 0.22, bh = 0.12 + zufall() * 0.22;
            if (zufall() < 0.85) Q(a + bw / 2, seite * t * 0.25, bw - 0.01, t * 0.42, zb + 0.03, zb + 0.03 + Math.min(bh, 0.36), WARE[Math.floor(zufall() * WARE.length)]);
            a += bw;
          }
        }
      }
      break;
    }
    case 'kuehl':
      Q(0, 0, w, t, 0, h, METALL);
      Q(0, 0, w - 0.1, t + 0.02, 0.15, h - 0.15, GLAS, 1.15);
      for (let i = 1; i < 4; i++) Q(-w / 2 + (i * w) / 4, 0, 0.04, t + 0.04, 0.15, h - 0.15, METALL);
      break;
    case 'theke': case 'kasse':
      Q(0, 0, w, t, 0, h - 0.05, k.art === 'kasse' ? GRAU : holz, 0.9);
      Q(0, 0, w + 0.08, t + 0.08, h - 0.05, h, k.art === 'kasse' ? DUNKEL : HOLZ[(k.v + 3) % 8]);
      if (k.art === 'kasse') { Q(w * 0.25, 0, 0.35, 0.3, h, h + 0.18, SCHWARZ); Q(-w * 0.15, 0, w * 0.5, t * 0.6, h, h + 0.01, SCHWARZ); }
      else Q(w * 0.3, 0, 0.3, 0.25, h, h + 0.22, DUNKEL);
      break;
    case 'tisch': case 'schreibtisch':
      Q(0, 0, w, t, h - 0.04, h, holz);
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Q(a * (w / 2 - 0.05), c * (t / 2 - 0.05), 0.05, 0.05, 0, h - 0.04, k.art === 'schreibtisch' ? METALL : holz, 0.8);
      if (k.art === 'schreibtisch') { Q(0, t * 0.2, 0.55, 0.05, h, h + 0.36, SCHWARZ); Q(0, -t * 0.15, 0.45, 0.16, h, h + 0.02, DUNKEL); }
      break;
    case 'stuhl': case 'hocker': {
      const sitz = k.art === 'hocker' ? h : 0.46;
      Q(0, 0, w, t, sitz - 0.05, sitz, k.art === 'hocker' ? DUNKEL : holz);
      if (k.art === 'hocker') Q(0, 0, 0.06, 0.06, 0, sitz - 0.05, METALL);
      else {
        for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Q(a * (w / 2 - 0.03), c * (t / 2 - 0.03), 0.04, 0.04, 0, sitz - 0.05, holz, 0.8);
        Q(0, t / 2 - 0.03, w, 0.05, sitz, h, holz);
      }
      break;
    }
    case 'sofa':
      Q(0, 0, w, t, 0.1, 0.42, stoff); Q(0, t / 2 - 0.1, w, 0.2, 0.42, h, stoff, 0.9);
      Q(-w / 2 + 0.1, 0, 0.2, t, 0.42, 0.62, stoff, 0.95); Q(w / 2 - 0.1, 0, 0.2, t, 0.42, 0.62, stoff, 0.95);
      for (let i = 0; i < 3; i++) Q(-w / 3 + (i * w) / 3, -0.05, w / 3 - 0.04, t - 0.3, 0.42, 0.5, stoff, 1.08);
      break;
    case 'bett':
      Q(0, 0, w, t, 0, 0.32, holz); Q(0, 0, w - 0.06, t - 0.06, 0.32, 0.5, WEISS);
      Q(-w / 2 + 0.25, 0, 0.35, t - 0.3, 0.5, 0.6, WEISS, 1.05); Q(w * 0.12, 0, w * 0.7, t - 0.02, 0.5, 0.56, stoff);
      Q(-w / 2 - 0.02, 0, 0.06, t, 0, 0.95, holz);
      break;
    case 'schrank': case 'kommode':
      Q(0, 0, w, t, 0, h, holz);
      if (k.art === 'schrank') { Q(-w / 4, -t / 2, w / 2 - 0.04, 0.02, 0.05, h - 0.05, holz, 1.1); Q(w / 4, -t / 2, w / 2 - 0.04, 0.02, 0.05, h - 0.05, holz, 1.1); Q(-w / 4, t / 2, w / 2 - 0.04, 0.02, 0.05, h - 0.05, holz, 1.1); Q(w / 4, t / 2, w / 2 - 0.04, 0.02, 0.05, h - 0.05, holz, 1.1); }
      else for (let i = 0; i < 3; i++) { Q(0, -t / 2, w - 0.06, 0.02, 0.06 + i * 0.28, 0.3 + i * 0.28, holz, 1.1); Q(0, t / 2, w - 0.06, 0.02, 0.06 + i * 0.28, 0.3 + i * 0.28, holz, 1.1); }
      break;
    case 'kueche':
      Q(0, 0, w, t, 0, 0.86, WEISS, 0.95); Q(0, 0, w + 0.02, t + 0.02, 0.86, 0.9, k.v % 2 ? DUNKEL : holz);
      Q(w * 0.2, 0, 0.5, t * 0.6, 0.9, 0.91, METALL);
      Q(0, 0, w, t * 0.55, 1.5, 2.2, WEISS, 0.95);
      break;
    case 'liege':
      Q(0, 0, w, t, 0.55, 0.65, WEISS); for (const a of [-1, 1]) Q(a * (w / 2 - 0.1), 0, 0.08, t - 0.1, 0, 0.55, METALL);
      break;
    case 'vitrine':
      Q(0, 0, w, t, 0, h * 0.55, DUNKEL); Q(0, 0, w, t, h * 0.55, h, GLAS, 1.2);
      for (let i = 0; i < 4; i++) Q(-w / 2 + 0.15 + i * (w - 0.3) / 3, 0, 0.06, 0.06, h * 0.55, h * 0.55 + 0.05, hex(0xe0b040));
      break;
    case 'stange':
      for (const a of [-1, 1]) Q(a * (w / 2 - 0.03), 0, 0.04, 0.04, 0, h, METALL);
      Q(0, 0, w, 0.03, h - 0.04, h, METALL);
      for (let a = -w / 2 + 0.1; a < w / 2 - 0.1; a += 0.09) Q(a, 0, 0.05, 0.42, h - 0.75 - zufall() * 0.2, h - 0.06, STOFF[Math.floor(zufall() * STOFF.length)], 1.1);
      break;
    case 'tresor':
      Q(0, 0, w, t, 0, h, hex(0x3a3d40)); Q(0, -t / 2, 0.2, 0.06, h * 0.5, h * 0.5 + 0.2, METALL); Q(0, t / 2, 0.2, 0.06, h * 0.5, h * 0.5 + 0.2, METALL);
      break;
    case 'spiegel':
      Q(0, 0, w, t, 0.75, 0.8, WEISS); Q(0, 0, w, 0.04, 0.8, 1.9, hex(0xd8e0e8), 1.25);
      Q(0, -0.5, 0.55, 0.55, 0.4, 0.55, DUNKEL); Q(0, -0.5, 0.1, 0.1, 0, 0.4, METALL);
      break;
    case 'fernseher':
      Q(0, 0, w, t, 0, 0.45, holz); Q(0, 0, w * 0.8, 0.06, 0.5, 1.15, SCHWARZ);
      break;
    default:
      Q(0, 0, w, t, 0, h, holz);
  }
}

export class Moebelbild {
  readonly gruppe = new THREE.Group();
  private gebaut = new Map<number, THREE.Mesh>();
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });

  constructor(private haeuser: Haeuser, private radius = 38) {
    // gleiches Streulicht wie die Innenwände
    this.mat.emissive = new THREE.Color(0x000000);
    this.mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.14, 0.13, 0.11);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vec3(0.42, 0.38, 0.34); reflectedLight.indirectSpecular *= 0.3;');
    };
  }

  aktualisieren(x: number, y: number) {
    const nahe = new Set(this.haeuser.nahe(x, y, this.radius));
    let neu = 0;
    for (const h of nahe) {
      if (this.gebaut.has(h) || neu > 6) continue;
      const e = this.haeuser.einrichtung(h);
      const b = new Bauer(), zufall = zufallAus(h + 1);
      for (const k of e.kaesten) stueck(b, k, this.haeuser.boden[h], zufall);
      const m = new THREE.Mesh(b.geometrie(), this.mat);
      m.receiveShadow = true;
      this.gruppe.add(m);
      this.gebaut.set(h, m);
      neu++;
    }
    for (const [h, m] of this.gebaut) {
      if (nahe.has(h)) continue;
      // etwas weiter weg erst abbauen, damit es am Rand nicht flackert
      const t = this.haeuser.tuerVon(h);
      if (Math.hypot(t.x - x, t.y - y) < this.radius + 25) continue;
      this.gruppe.remove(m); m.geometry.dispose(); this.gebaut.delete(h);
    }
  }

  get anzahl() { return this.gebaut.size; }
}
