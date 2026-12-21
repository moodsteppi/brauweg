// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/fahnen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Fassadenfahnen mit echten Ladennamen (21.12.). Vorher malte der Fassaden-Shader nur ein rundes Zeichen und Schriftblöcke auf das Tuch
// (Abnahme v24: wirkte künstlich, im Foto weender.jpg stehen die Namen der Läden auf den Fahnen). Das Backen schreibt die Fahnen nach
// public/welt/fahnen.json (Halter bleiben gebacken); hier je Kachel ein Mesh mit eigenem Textatlas, beide Seiten lesbar, weht wie vorher.
import * as THREE from 'three';
import { KACHEL, RASTER, kachelName } from '../../../raid-kern/src/welt.ts';
import { FASSADEN_ZEIT } from './stadt.ts';

/** Wandpunkt (x, y), Normale nach außen, Unter-/Oberkante, Tuchbreite bis zum freien Ende, Farbe 0..255, Name, Wehphase */
export interface Fahne { x: number; y: number; nx: number; ny: number; zu: number; zo: number; b: number; c: [number, number, number]; t: string; s: number }

let jeKachel: Map<string, Fahne[]> | null = null;
let laden: Promise<void> | null = null;
export function fahnenLaden() {
  laden ??= fetch('welt/fahnen.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((liste: Fahne[]) => {
    jeKachel = new Map();
    for (const f of liste) {
      const k = kachelName(Math.floor((f.x - RASTER.x0) / KACHEL), Math.floor((f.y - RASTER.y0) / KACHEL));
      (jeKachel.get(k) ?? (jeKachel.set(k, []), jeKachel.get(k)!)).push(f);
    }
  }).catch(() => { jeKachel = new Map(); });
  return laden;
}

const ABSTAND = 0.25; // Tuch beginnt 0,25 m vor der Wand (wie vorher gebacken)
const ZW = 96, ZH = 288, JE_ZEILE = 8; // Atlaszelle: 96 × 288 px, Tuch wird oben bündig hineingezeichnet

function hash(t: string) { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

/** Name in Zeilen für ein schmales Hochformat: an Leerzeichen/Bindestrichen trennen, höchstens drei Zeilen */
function zeilen(t: string): string[] {
  const w = t.replace(/\s+/g, ' ').trim().split(/(?<=[ -])/).map((x) => x.trim()).filter(Boolean);
  if (w.length <= 1) return [t];
  const out: string[] = [];
  for (const x of w) { if (out.length && (out[out.length - 1] + ' ' + x).length <= 9) out[out.length - 1] += ' ' + x; else out.push(x); }
  return out.length > 3 ? [out.slice(0, -2).join(' '), ...out.slice(-2)] : out;
}

/** eine Fahne in die Atlaszelle malen (Höhe hPx entsprechend dem Seitenverhältnis) */
function malen(g: CanvasRenderingContext2D, f: Fahne, sx: number, sy: number, hPx: number) {
  const [r, gg, b] = f.c, hell = (r * 0.3 + gg * 0.59 + b * 0.11) / 255 > 0.6;
  const grund = `rgb(${r},${gg},${b})`, kon = hell ? '#1e1e22' : '#f3f1ea';
  g.fillStyle = grund; g.fillRect(sx, sy, ZW, hPx);
  const v = hash(f.t);
  // Saumbänder oben und unten (Foto: Fahnen haben oft einen Rand in der Kontrastfarbe)
  g.fillStyle = kon;
  if (v % 3 !== 0) { g.fillRect(sx, sy + 6, ZW, 3); g.fillRect(sx, sy + hPx - 9, ZW, 3); }
  // Name: groß, waagerecht, so breit wie möglich; lange Namen auf mehrere Zeilen
  const z = zeilen(f.t), grot = v % 2 === 0;
  const schrift = (px: number) => `${v % 5 === 0 ? '' : 'bold '}${px}px ${v % 4 === 1 ? 'Georgia, serif' : 'Arial, Helvetica, sans-serif'}`;
  let fs = 34;
  g.font = schrift(fs);
  const text = z.map((x) => (grot ? x.toUpperCase() : x));
  while (Math.max(...text.map((x) => g.measureText(x).width)) > ZW - 12 && fs > 11) { fs -= 1; g.font = schrift(fs); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = kon;
  const mitte = sy + hPx * (hPx > 250 ? 0.3 : 0.36);
  text.forEach((x, k) => g.fillText(x, sx + ZW / 2, mitte + (k - (text.length - 1) / 2) * fs * 1.05));
  // darunter ein schlichtes Element je Laden (Balken oder Punkt) – kein erfundener Text
  const unten = mitte + (text.length / 2) * fs * 1.05 + 18;
  if (v % 4 === 0) { g.fillRect(sx + 22, unten, ZW - 44, 4); }
  else if (v % 4 === 1) { g.beginPath(); g.arc(sx + ZW / 2, unten + 14, 9, 0, Math.PI * 2); g.fill(); }
  else if (v % 4 === 2) { g.fillRect(sx + 14, unten, ZW - 28, 2); g.fillRect(sx + 14, unten + 6, ZW - 28, 2); }
}

/** Mesh für alle Fahnen einer Kachel, oder null */
export function fahnenMesh(name: string): THREE.Mesh | null {
  const liste = jeKachel?.get(name);
  if (!liste || !liste.length) return null;
  const c = document.createElement('canvas');
  c.width = ZW * Math.min(JE_ZEILE, liste.length); c.height = ZH * Math.ceil(liste.length / JE_ZEILE);
  const g = c.getContext('2d')!;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], weh: number[] = [], idx: number[] = [];
  liste.forEach((f, n) => {
    const sx = (n % JE_ZEILE) * ZW, sy = Math.floor(n / JE_ZEILE) * ZH;
    const breite = f.b - ABSTAND, hoehe = f.zo - f.zu;
    const hPx = Math.min(ZH, Math.round(ZW * hoehe / breite));
    malen(g, f, sx, sy, hPx);
    const u0 = (sx + 1) / c.width, u1 = (sx + ZW - 1) / c.width, v1 = 1 - (sy + 1) / c.height, v0 = 1 - (sy + hPx - 1) / c.height;
    const tx = -f.ny, ty = f.nx; // Wandrichtung (Tuch steht senkrecht zur Wand, seine Seiten zeigen entlang der Wand)
    const phase = (f.s * 2 % 1) * 6.28;
    for (const seite of [1, -1]) {
      // Seite zeigt nach seite·t; „rechts“ für den Betrachter = (−m.y, m.x) mit m = seite·t
      const mx = seite * tx, my = seite * ty, rx = -my, ry = mx;
      const rechtsRaus = rx * f.nx + ry * f.ny > 0; // läuft „rechts“ von der Wand weg?
      const dL = rechtsRaus ? ABSTAND : f.b, dR = rechtsRaus ? f.b : ABSTAND;
      const P = (d: number, z: number) => [f.x + f.nx * d, z, -(f.y + f.ny * d)];
      const b0 = pos.length / 3;
      pos.push(...P(dL, f.zu), ...P(dR, f.zu), ...P(dR, f.zo), ...P(dL, f.zo));
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      for (let q = 0; q < 4; q++) nor.push(mx, 0, -my);
      // Wehen: Abstand vom wandseitigen Rand (0 an der Wand), Phase, Richtung (beide Seiten bewegen sich gleich)
      for (const d of [dL, dR, dR, dL]) weh.push(d - ABSTAND, phase, seite);
      idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('weh', new THREE.Float32BufferAttribute(weh, 3));
  geo.setIndex(idx); geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uZeit = FASSADEN_ZEIT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uZeit; attribute vec3 weh;')
      // gleiche Bewegung wie vorher im Fassaden-Shader: Ausschlag wächst zum freien Ende, 0,09 je Meter
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += objectNormal * weh.z * sin(uZeit * 2.3 + weh.x * 2.6 + position.y * 1.4 + weh.y) * 0.09 * weh.x;');
  };
  mat.customProgramCacheKey = () => 'fahnen1';
  const m = new THREE.Mesh(geo, mat);
  m.name = 'fahnen';
  m.castShadow = true;
  return m;
}
