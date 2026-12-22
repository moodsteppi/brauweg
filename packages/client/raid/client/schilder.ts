// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/schilder.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Ladenschilder mit echten Namen (aus OSM, gebacken nach public/welt/schilder.json).
// Je Kachel ein Mesh mit eigenem Textatlas (4 Schilder je Zeile, 256 x 48 px), nachts leuchtend.
import * as THREE from 'three';
import { KACHEL, RASTER, kachelName } from '../../../raid-kern/src/welt.ts';

/** f: festes Farbpaar (Index in FARBEN, ohne Rahmenlinie), Text mit 
 zweizeilig */
export interface Schild { x: number; y: number; z: number; ux: number; uy: number; b: number; /** Höhe der Tafel (m), sonst 0,55 */ h?: number; t: string; f?: number }

let jeKachel: Map<string, Schild[]> | null = null;
let laden: Promise<void> | null = null;
export function schilderLaden() {
  laden ??= fetch('welt/schilder.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((liste: Schild[]) => {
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
  // 8: nur Schrift (Grund durchsichtig, liegt auf gebauter Schildscheibe), gebrochene Schrift – Wirtshausschilder
  ['transparent', '#1b1712'],
  // 9: Signalrot mit weißer Schrift (DB-Schild am Bahnhof)
  ['#b8080f', '#ffffff'],
  // 10: weiße Einzelbuchstaben auf der Wand, 11: weinrot (Studienkreis)
  ['transparent', '#f4f2ec'], ['#7d0f2b', '#ffffff'],
  // 12: hellblaues Antiquitätenschild, 13: Buchstaben auf dem Banner
  ['#b9cfe4', '#17181c'], ['transparent', '#8d5f74'],
  // 14: dunkle Buchstaben direkt auf der Wand
  ['transparent', '#2a2726'],
  // 15: goldene Leuchtbuchstaben (Handelshof)
  ['transparent', '#9a7a35'],
  // 16: dunkle serifenlose Einzelbuchstaben (Behörden)
  ['transparent', '#23211f'],
];
const OHNE_SERIFEN = new Set([9, 16]);
/** Fraktur, wo vorhanden (Old English Text MT kommt mit Office), sonst Serifenschrift */
const FRAKTUR = '"Old English Text MT", "UnifrakturMaguntia", "Blackadder ITC", Georgia, serif';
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
    const [bg, fg] = FARBEN[s.f ?? hash(s.t) % 8];
    if (bg !== 'transparent') { g.fillStyle = bg; g.fillRect(sx, sy, SW, SH); }
    if (s.f === undefined) { g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 2; g.strokeRect(sx + 4, sy + 4, SW - 8, SH - 8); g.globalAlpha = 1; }
    // Schrift passend zur Schildbreite: Seitenverhältnis b : 0,55 m auf 256 x 48 strecken wir über die UV-Breite
    const breitePx = Math.min(SW, Math.round((s.b / (s.h ?? 0.55)) * SH));
    const gross = s.f === undefined && hash(s.t + 'g') % 3 === 0;
    const teile = s.t.split('\n');
    let fs = teile.length > 1 ? 21 : 30;
    if (s.f === 8) fs += 3;
    if (s.f === 9) fs = 40; // DB-Schild: große Blockschrift, Fläche 0,86 m hoch (Foto bahnhof_front.jpg)
    g.font = s.f === 8 ? `${fs}px ${FRAKTUR}` : `bold ${fs}px ${(s.f !== undefined || hash(s.t + 'f') % 2) && !OHNE_SERIFEN.has(s.f ?? -1) ? 'Georgia, serif' : 'Arial, sans-serif'}`;
    const texte = teile.map((z) => (gross ? z.toUpperCase() : z));
    const rand = s.f === 8 ? 2 : s.h ? 6 : 16; // Wirtshausschild: Schrift bis an den Rand der (größeren) Scheibe
    while (Math.max(...texte.map((z) => g.measureText(z).width)) > breitePx - rand && fs > 10) { fs -= 2; g.font = g.font.replace(/\d+px/, `${fs}px`); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    texte.forEach((z, k) => g.fillText(z, sx + breitePx / 2, sy + SH / 2 + 1 + (k - (texte.length - 1) / 2) * fs * 0.95));
    // Quad: von außen gesehen links → rechts entlang (ux, uy)
    const h = s.h ?? (s.f === 9 ? 0.86 : 0.55), x0 = s.x - s.ux * s.b / 2, y0 = s.y - s.uy * s.b / 2, x1 = s.x + s.ux * s.b / 2, y1 = s.y + s.uy * s.b / 2;
    const b = pos.length / 3;
    pos.push(x0, s.z, -y0, x1, s.z, -y1, x1, s.z + h, -y1, x0, s.z + h, -y0);
    const ein = s.f === 8 ? 2 : 0; // durchsichtiger Grund: Atlas-Nachbarn nicht einbluten lassen
    const u0 = (sx + ein) / c.width, u1 = (sx + breitePx - ein) / c.width, v0 = 1 - (sy + SH - ein) / c.height, v1 = 1 - (sy + ein) / c.height;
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
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6, alphaTest: 0.4 }));
  m.name = 'schilder';
  return m;
}
