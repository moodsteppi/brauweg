// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/schilder.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Ladenschilder mit echten Namen (aus OSM, gebacken nach public/welt/schilder.json).
// Je Kachel ein Mesh mit eigenem Textatlas (4 Schilder je Zeile, 256 x 48 px), nachts leuchtend.
import * as THREE from 'three';
import { KACHEL, RASTER, kachelName } from '../../../raid-kern/src/welt.ts';

export interface Schild { x: number; y: number; z: number; ux: number; uy: number; b: number; t: string }

let jeKachel: Map<string, Schild[]> | null = null;
let laden: Promise<void> | null = null;
export function schilderLaden() {
  laden ??= fetch('welt/schilder.json').then((r) => (r.ok ? r.json() : [])).then((liste: Schild[]) => {
    jeKachel = new Map();
    for (const s of liste) {
      const k = kachelName(Math.floor((s.x - RASTER.x0) / KACHEL), Math.floor((s.y - RASTER.y0) / KACHEL));
      (jeKachel.get(k) ?? (jeKachel.set(k, []), jeKachel.get(k)!)).push(s);
    }
  }).catch(() => { jeKachel = new Map(); });
  return laden;
}

const FARBEN: [string, string][] = [
  ['#1d3b2a', '#f1e6c8'], ['#f2efe6', '#1b1b1b'], ['#7a1712', '#f6efe0'], ['#16263f', '#f0d58a'],
  ['#2b2b2b', '#ffffff'], ['#e9dcc0', '#5a2a14'], ['#0f4f5a', '#ffffff'], ['#6b4a1e', '#f7e9c6'],
];
function hash(t: string) { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

const SW = 256, SH = 48, JE_ZEILE = 4;

/** Mesh für alle Schilder einer Kachel, oder null */
export function schilderMesh(name: string): THREE.Mesh | null {
  const liste = jeKachel?.get(name);
  if (!liste || !liste.length) return null;
  const zeilen = Math.ceil(liste.length / JE_ZEILE);
  const c = document.createElement('canvas'); c.width = SW * JE_ZEILE; c.height = SH * zeilen;
  const g = c.getContext('2d')!;
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  liste.forEach((s, n) => {
    const sx = (n % JE_ZEILE) * SW, sy = Math.floor(n / JE_ZEILE) * SH;
    const [bg, fg] = FARBEN[hash(s.t) % FARBEN.length];
    g.fillStyle = bg; g.fillRect(sx, sy, SW, SH);
    g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 2; g.strokeRect(sx + 4, sy + 4, SW - 8, SH - 8); g.globalAlpha = 1;
    // Schrift passend zur Schildbreite: Seitenverhältnis b : 0,55 m auf 256 x 48 strecken wir über die UV-Breite
    const breitePx = Math.min(SW, Math.round((s.b / 0.55) * SH));
    const gross = hash(s.t + 'g') % 3 === 0;
    let fs = 30;
    g.font = `bold ${fs}px ${hash(s.t + 'f') % 2 ? 'Georgia, serif' : 'Arial, sans-serif'}`;
    const text = gross ? s.t.toUpperCase() : s.t;
    while (g.measureText(text).width > breitePx - 16 && fs > 12) { fs -= 2; g.font = g.font.replace(/\d+px/, `${fs}px`); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, sx + breitePx / 2, sy + SH / 2 + 1);
    // Quad: von außen gesehen links → rechts entlang (ux, uy)
    const h = 0.55, x0 = s.x - s.ux * s.b / 2, y0 = s.y - s.uy * s.b / 2, x1 = s.x + s.ux * s.b / 2, y1 = s.y + s.uy * s.b / 2;
    const b = pos.length / 3;
    pos.push(x0, s.z, -y0, x1, s.z, -y1, x1, s.z + h, -y1, x0, s.z + h, -y0);
    const u0 = sx / c.width, u1 = (sx + breitePx) / c.width, v0 = 1 - (sy + SH) / c.height, v1 = 1 - sy / c.height;
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    const nx = s.uy, ny = -s.ux; // nach außen
    for (let q = 0; q < 4; q++) nor.push(nx, 0, -ny);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6 }));
  m.name = 'schilder';
  return m;
}
