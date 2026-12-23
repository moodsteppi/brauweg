// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/fahnen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Fassadenfahnen mit echten Ladennamen (21.12.). Vorher malte der Fassaden-Shader nur ein rundes Zeichen und Schriftblöcke auf das Tuch
// (Abnahme v24: wirkte künstlich, im Foto weender.jpg stehen die Namen der Läden auf den Fahnen). Das Backen schreibt die Fahnen nach
// public/welt/fahnen.json (Halter bleiben gebacken); hier je Kachel ein Mesh mit eigenem Textatlas, beide Seiten lesbar, weht wie vorher.
// 23.12. (Tom: mehr Göttingen, mehr Zombies): Nach Wochen der Apokalypse sind rund zwei Drittel der Tücher ausgeblichen, verdreckt, löchrig und unten
// ausgefranst, einige hängen nur noch an einer Ecke. Alles fest je Fahne aus Name und Ort, also bei allen gleich. Löcher sind Alpha-Test im selben
// Mesh: kein zusätzlicher Zeichenaufruf, keine Sortierung, auch der Schatten hat die Löcher.
import * as THREE from 'three';
import { KACHEL, RASTER, kachelName } from '../../../raid-kern/src/welt.ts';
import { imLaternenlicht } from './laternen.ts';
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
const ZW = 96, ZH = 288, JE_ZEILE = 8; // Atlaszelle: 96 × 288 Zeicheneinheiten (1 Einheit ≈ 1 cm), Tuch wird oben bündig hineingezeichnet

/** Handy und Onboard-Grafik sparen: gröberes Tuch, kleinerer Atlas, beide Seiten aus einer Zelle. Gleiche Erkennung wie in haupt.ts; der Name der
 *  Grafikkarte kommt aus dem schon vorhandenen Spielbild (kein weiterer WebGL-Kontext). */
let sparsamMerk: boolean | null = null;
function sparsam(): boolean {
  if (sparsamMerk !== null) return sparsamMerk;
  const p = new URLSearchParams(location.search);
  if (p.has('handy') || p.has('onboard') || (matchMedia('(pointer: coarse)').matches && !p.has('pc'))) return (sparsamMerk = true);
  const gl = document.querySelector<HTMLCanvasElement>('body > canvas')?.getContext('webgl2');
  if (!gl) return false;
  const ext = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return (sparsamMerk = /Intel|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d+ Graphics|Microsoft Basic|SwiftShader|llvmpipe/i.test(n) && !/NVIDIA|GeForce|Intel.*Arc|Radeon RX|Radeon Pro/i.test(n));
}

function hash(t: string) { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

/** Zufallsreihe mit festem Anfang (mulberry32) */
function reihe(s: number) {
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Zustand des Tuchs: 'heil', 'alt' (verwittert, hängt noch am Ausleger), 'aussen'/'innen' = hängt nur noch an der oberen Ecke am freien Ende / an der Wand */
export type Zustand = 'heil' | 'alt' | 'aussen' | 'innen';
const saat = (f: Fahne) => hash(`${f.t}|${f.x}|${f.y}`);
export function fahnenZustand(f: Fahne): Zustand {
  const w = reihe(saat(f))();
  return w < 0.33 ? 'heil' : w < 0.86 ? 'alt' : w < 0.94 ? 'aussen' : 'innen';
}

/** Name in Zeilen für ein schmales Hochformat: an Leerzeichen/Bindestrichen trennen, höchstens drei Zeilen */
function zeilen(t: string): string[] {
  const w = t.replace(/\s+/g, ' ').trim().split(/(?<=[ -])/).map((x) => x.trim()).filter(Boolean);
  if (w.length <= 1) return [t];
  const out: string[] = [];
  for (const x of w) { if (out.length && (out[out.length - 1] + ' ' + x).length <= 9) out[out.length - 1] += ' ' + x; else out.push(x); }
  return out.length > 3 ? [out.slice(0, -2).join(' '), ...out.slice(-2)] : out;
}

/** eine Fahne in die Atlaszelle malen (Höhe hPx entsprechend dem Seitenverhältnis); gibt Ober- und Unterkante des Namens zurück */
function malen(g: CanvasRenderingContext2D, f: Fahne, sx: number, sy: number, hPx: number): [number, number] {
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
  return [mitte - sy - (text.length / 2) * fs * 1.05, mitte - sy + (text.length / 2) * fs * 1.05];
}

/** Handabdruck aus getrocknetem Blut, nach unten verwischt; (0, 0) = Handteller, rund 20 cm hoch */
function hand(g: CanvasRenderingContext2D, x: number, y: number, dreh: number, spiegel: number, wisch: number) {
  g.save(); g.translate(x, y);
  const v = g.createLinearGradient(0, 0, 0, wisch); v.addColorStop(0, 'rgba(62,8,8,0.6)'); v.addColorStop(1, 'rgba(62,8,8,0)');
  g.fillStyle = v; for (const [dx, b, l] of [[-5, 3, 0.7], [-1, 4, 1], [4, 2.5, 0.8]]) g.fillRect(dx, 2, b, wisch * l);
  g.rotate(dreh); g.scale(spiegel, 1);
  g.fillStyle = g.strokeStyle = 'rgba(62,8,8,0.88)'; g.lineCap = 'round';
  g.beginPath(); g.ellipse(0, 0, 6, 6.6, 0, 0, Math.PI * 2); g.fill();
  for (const [x0, y0, x1, y1, b] of [[-4.6, -5, -7, -13, 2.8], [-1.6, -6, -2.2, -16, 3], [1.6, -6, 2.4, -15.5, 3], [4.4, -4.5, 6.6, -12, 2.6], [5, 1, 11, -4, 3.2]]) {
    g.lineWidth = b; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  g.restore();
}

/** Verwitterung über die fertig gemalte Fahne legen. Ursprung = obere Ecke am FREIEN Ende, x wächst zur Wand (Rückseite wird gespiegelt gemalt,
 *  so liegen Löcher und Fransen auf beiden Seiten an derselben Stelle des Tuchs). Danach ist im Kanal a wirklich ausgeschnitten. */
function altern(g: CanvasRenderingContext2D, f: Fahne, H: number, [n0, n1]: [number, number], hinten: boolean) {
  const r = reihe(saat(f) ^ 0x5bd1e995), zw = (a: number, b: number) => a + (b - a) * r();
  const lesbar = r() > 0.15;
  // ausgeblichen: oben (Sonne, Regen) stärker als unten
  const blass = zw(0.32, 0.6), v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, `rgba(196,188,166,${blass})`); v.addColorStop(0.7, `rgba(186,176,152,${blass * 0.75})`); v.addColorStop(1, `rgba(150,138,112,${blass * 0.8})`);
  g.fillStyle = v; g.fillRect(0, 0, ZW, H);
  // Schmutz steigt vom unteren Rand auf
  const u = g.createLinearGradient(0, H * 0.45, 0, H); u.addColorStop(0, 'rgba(52,42,30,0)'); u.addColorStop(1, `rgba(52,42,30,${zw(0.3, 0.6)})`);
  g.fillStyle = u; g.fillRect(0, H * 0.45, ZW, H * 0.55);
  // Stockflecken
  for (let k = 3 + Math.floor(r() * 4); k > 0; k--) {
    const x = r() * ZW, y = r() * H, q = zw(8, 26), a = zw(0.12, 0.3), w = g.createRadialGradient(x, y, 0, x, y, q);
    w.addColorStop(0, `rgba(58,50,34,${a})`); w.addColorStop(0.75, `rgba(58,50,34,${a * 0.8})`); w.addColorStop(1, 'rgba(58,50,34,0)');
    g.fillStyle = w; g.fillRect(x - q, y - q, q * 2, q * 2);
  }
  // Schmutzläufer vom Ausleger herab
  for (let k = 6 + Math.floor(r() * 5); k > 0; k--) {
    const x = r() * ZW, y = r() < 0.65 ? 0 : zw(0.1, 0.5) * H, l = zw(0.2, 0.7) * H, b = zw(1.5, 6), a = zw(0.2, 0.5);
    const w = g.createLinearGradient(0, y, 0, y + l); w.addColorStop(0, `rgba(40,31,22,${a})`); w.addColorStop(0.5, `rgba(40,31,22,${a * 0.6})`); w.addColorStop(1, 'rgba(40,31,22,0)');
    g.fillStyle = w; g.beginPath(); g.moveTo(x - b / 2, y); g.lineTo(x + b / 2, y); g.lineTo(x + b * 0.2, y + l); g.lineTo(x - b * 0.2, y + l); g.fill();
  }
  // Handabdrücke selten, nur auf einer Seite, unter dem Namen
  if (r() < 0.12) for (let k = r() < 0.3 ? 2 : 1; k > 0; k--) {
    const x = zw(20, ZW - 20), y = zw(Math.min(n1 + 34, H * 0.62), H * 0.72), d = zw(-0.5, 0.5), sp = r() < 0.5 ? 1 : -1, w = zw(18, 55);
    if (!hinten) hand(g, x, y, d, sp, w);
  }

  // Ausschnitte: erst dunkler Saum auf der Kante, dann ausstanzen
  const schnitte: { p: [number, number][]; brand: boolean }[] = [];
  // unterer Rand: vier bis sechs Fetzen verschiedener Länge, dazwischen Risse nach oben
  const streifen = 4 + Math.floor(r() * 3), tief = zw(0.12, 0.3) * H, rand: [number, number][] = [[-4, H + 6]];
  const kante = Math.max(n1 + 12, H * 0.5);
  let x0 = -4;
  for (let k = 0; k < streifen; k++) {
    const x1 = k === streifen - 1 ? ZW + 4 : ((k + 1 + zw(-0.28, 0.28)) / streifen) * ZW, y = Math.max(kante, H - 1 - r() * tief), schief = zw(-9, 9);
    for (let x = x0; x < x1 - 1; x += zw(2, 5)) rand.push([x, Math.min(H - 0.5, y + schief * ((x - x0) / (x1 - x0) - 0.5) * 2 + zw(-3.5, 3.5))]);
    if (k < streifen - 1) { // Riss zum nächsten Fetzen
      const b = zw(1.5, 4.5), oben = Math.max(kante, y - zw(0.05, 0.24) * H), dx = zw(-4, 4);
      rand.push([x1 - b, Math.min(H - 1, y + 2)], [x1 - b * 0.6 + dx * 0.5, (y + oben) / 2 + 2], [x1 + dx, oben], [x1 + b * 0.5 + dx * 0.6, (y + oben) / 2], [x1 + b, Math.min(H - 1, y)]);
      x0 = x1 + b;
    }
  }
  rand.push([ZW + 4, H + 6]); schnitte.push({ p: rand, brand: false });
  // Löcher: mal gerissen, mal eingebrannt; der Name bleibt bei den meisten verschont
  for (let k = 1 + Math.floor(r() * 4); k > 0; k--) {
    const q = zw(3.5, 6) + (r() < 0.4 ? zw(3, 8) : 0), hoch = zw(1, 1.9), x = zw(12, ZW - 12); let y = zw(0.06, 0.8) * H;
    if (lesbar && y > n0 - q * hoch - 3 && y < n1 + q * hoch + 3) y = n1 + q * hoch + 4 + r() * Math.max(0, H * 0.78 - n1 - q * hoch);
    const n = 9 + Math.floor(r() * 5), p: [number, number][] = [];
    for (let i = 0; i < n; i++) { const w = (i / n) * Math.PI * 2, e = q * zw(0.6, 1.25); p.push([x + Math.cos(w) * e, y + Math.sin(w) * e * hoch]); }
    schnitte.push({ p, brand: r() < 0.35 });
  }
  // Risse quer vom freien Rand herein
  for (let k = Math.floor(r() * 3); k > 0; k--) {
    let y = zw(0.1, 0.7) * H; if (lesbar && y > n0 - 10 && y < n1 + 10) y = n1 + 14;
    const l = zw(12, 38), b = zw(4, 9), fall = zw(2, 14);
    schnitte.push({ p: [[-4, y - b], [l * 0.35, y - b * 0.4 + fall * 0.3], [l * 0.6, y - b * 0.4 + fall * 0.7], [l, y + fall], [l * 0.55, y + b * 0.35 + fall * 0.6], [l * 0.3, y + b * 0.8 + fall * 0.4], [-4, y + b]], brand: false });
  }
  const pfad = (p: [number, number][]) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  g.lineJoin = 'round';
  for (const { p, brand } of schnitte) {
    pfad(p);
    g.strokeStyle = brand ? 'rgba(20,14,10,0.5)' : 'rgba(44,34,24,0.3)'; g.lineWidth = brand ? 11 : 6; g.stroke();
    g.strokeStyle = brand ? 'rgba(12,9,7,0.85)' : 'rgba(44,34,24,0.4)'; g.lineWidth = brand ? 5 : 2.5; g.stroke();
  }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (const { p } of schnitte) { pfad(p); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  // lose Fäden an den Fetzen
  g.strokeStyle = `rgb(${f.c.map((c) => Math.round(c * 0.45 + 62)).join()})`; g.lineCap = 'butt';
  for (const [x, y] of rand) if (r() < 0.22 && y < H - 14) { g.lineWidth = zw(0.9, 1.6); g.beginPath(); g.moveTo(x, y - 2); g.quadraticCurveTo(x + zw(-4, 4), y + 6, x + zw(-5, 5), Math.min(H - 2, y + zw(7, 18))); g.stroke(); }
}

/** Punkt des Tuchs: a = 0 an der Wand … 1 am freien Ende, q = 0 oben … 1 unten → Abstand von der Wand, Höhe unter der Oberkante, Versatz quer */
function tuchPunkt(z: Zustand, a: number, q: number, B: number, L: number, w: number): [number, number, number] {
  if (z === 'alt') return [ABSTAND + a * B, q * L, 0.05 * q * q * Math.sin(a * 5 + w * 6.28)];
  // an einer Ecke: das Tuch dreht sich, bis der Schwerpunkt unter der Ecke hängt, und rafft sich in Falten; u = Abstand von der haltenden Ecke
  const aussen = z === 'aussen', u = (aussen ? 1 - a : a) * B, h = q * L, phi = Math.atan2(B, L) * (aussen ? 0.95 : 0.45), raff = 0.42 + 0.25 * q;
  const seit = (u * Math.cos(phi) - h * Math.sin(phi)) * raff, tief = u * Math.sin(phi) + h * Math.cos(phi) + 0.55 * u * (1 - q) * (1 - q);
  const d = aussen ? ABSTAND + B - 0.04 - seit : Math.max(0.1, ABSTAND + 0.04 + seit);
  return [d, tief, 0.09 * Math.min(1, (u + h) * 2) * Math.sin((u / B) * 9 + w * 6.28 + q * 1.5)];
}

/** Mesh für alle Fahnen einer Kachel, oder null. Das Bild entsteht häppchenweise danach (userData.fertig), so lange ist das Mesh unsichtbar. */
export function fahnenMesh(name: string): THREE.Mesh | null {
  const liste = jeKachel?.get(name);
  if (!liste || !liste.length) return null;
  const spar = sparsam(), px = spar ? 1 : 1.5, NX = spar ? 3 : 6, NY = spar ? 6 : 12;
  const zustand = liste.map(fahnenZustand);
  // Zellen: alte Fahnen am PC je Seite eine (Rückseite mit gespiegelten Schäden), sonst eine für beide Seiten
  let zellen = 0; const zelle = zustand.map((z) => { const n = zellen; zellen += z !== 'heil' && !spar ? 2 : 1; return n; });
  const c = document.createElement('canvas');
  c.width = ZW * px * Math.min(JE_ZEILE, zellen); c.height = ZH * px * Math.ceil(zellen / JE_ZEILE);
  // bewusst ohne willReadFrequently: ein Bild im Hauptspeicher lädt je Kachel rund 24 statt 3 ms hoch (gemessen 23.12.)
  const g = c.getContext('2d')!, malereien: (() => void)[] = [];
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], weh: number[] = [], fetz: number[] = [], idx: number[] = [];
  liste.forEach((f, n) => {
    const z = zustand[n], heil = z === 'heil', breite = f.b - ABSTAND, hoehe = f.zo - f.zu;
    const hPx = Math.min(ZH, Math.round(ZW * hoehe / breite));
    const tx = -f.ny, ty = f.nx; // Wandrichtung (Tuch steht senkrecht zur Wand, seine Seiten zeigen entlang der Wand)
    const phase = (f.s * 2 % 1) * 6.28, nx = heil ? 1 : NX, ny = heil ? 1 : NY;
    [1, -1].forEach((seite, k) => {
      const zi = zelle[n] + (heil || spar ? 0 : k), sx = (zi % JE_ZEILE) * ZW, sy = Math.floor(zi / JE_ZEILE) * ZH;
      if (k === 0 || !(heil || spar)) {
        malereien.push(() => {
          g.save(); g.scale(px, px); g.beginPath(); g.rect(sx, sy, ZW, ZH); g.clip();
          const band = malen(g, f, sx, sy, hPx);
          // Seite 1 hat das freie Ende links, Seite −1 rechts
          if (!heil) { g.translate(sx + (k ? ZW : 0), sy); g.scale(k ? -1 : 1, 1); altern(g, f, hPx, band, k === 1); }
          g.restore();
        });
      }
      const u0 = (sx * px + 1) / c.width, u1 = ((sx + ZW) * px - 1) / c.width, v1 = 1 - (sy * px + 1) / c.height, v0 = 1 - ((sy + hPx) * px - 1) / c.height;
      // Seite zeigt nach seite·t; „rechts“ für den Betrachter = (−m.y, m.x) mit m = seite·t
      const mx = seite * tx, my = seite * ty, rx = -my, ry = mx;
      const rechtsRaus = rx * f.nx + ry * f.ny > 0; // läuft „rechts“ von der Wand weg?
      const b0 = pos.length / 3;
      const P = (a: number, q: number): [number, number, number, number] => {
        const [d, t, quer] = heil ? [ABSTAND + a * breite, q * hoehe, 0] : tuchPunkt(z, a, q, breite, hoehe, f.s * 2);
        return [f.x + f.nx * d + tx * quer, f.zo - t, -(f.y + f.ny * d + ty * quer), d];
      };
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const l = i / nx, a = rechtsRaus ? l : 1 - l, q = 1 - j / ny, [x, y, zz, d] = P(a, q); // Zeile 0 = Unterkante
        pos.push(x, y, zz); uv.push(u0 + (u1 - u0) * l, v0 + (v1 - v0) * (1 - q));
        if (heil) nor.push(mx, 0, -my);
        else { // Falten: Normale aus den Nachbarpunkten, zur Betrachterseite gedreht
          const e = 0.02, A = P(a - e, q), A1 = P(a + e, q), Q = P(a, q - e), Q1 = P(a, q + e);
          const ax = A1[0] - A[0], ay = A1[1] - A[1], az = A1[2] - A[2], bx = Q1[0] - Q[0], by = Q1[1] - Q[1], bz = Q1[2] - Q[2];
          let ux = ay * bz - az * by, uy = az * bx - ax * bz, uz = ax * by - ay * bx; const m = (Math.hypot(ux, uy, uz) || 1) * (ux * mx - uz * my < 0 ? -1 : 1);
          ux /= m; uy /= m; uz /= m; nor.push(ux, uy, uz);
        }
        // Wehen: Abstand vom wandseitigen Rand (0 an der Wand), Phase, Richtung (beide Seiten bewegen sich gleich)
        weh.push(d - ABSTAND, phase, tx, -ty);
        // Fetzen: Ausschlag in m am unteren Teil, eigene Phase je Spalte
        const frei = z === 'alt' ? Math.max(0, q - 0.4) / 0.6 : q;
        fetz.push(heil ? 0 : (z === 'alt' ? 0.15 : 0.12) * frei ** 1.5, a * 7.5);
        if (i < nx && j < ny) { const p = b0 + j * (nx + 1) + i, o = p + nx + 1; idx.push(p, p + 1, o + 1, p, o + 1, o); }
      }
    });
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('weh', new THREE.Float32BufferAttribute(weh, 4));
  geo.setAttribute('fetz', new THREE.Float32BufferAttribute(fetz, 2));
  geo.setIndex(idx); geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, alphaTest: 0.5 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uZeit = FASSADEN_ZEIT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uZeit; attribute vec4 weh; attribute vec2 fetz;')
      // gleiche Bewegung wie vorher im Fassaden-Shader: Ausschlag wächst zum freien Ende, 0,09 je Meter
      // 23.12.: Fetzen schlagen schneller und in Böen stärker
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float boe = 0.3 + 0.7 * smoothstep(-0.5, 1.3, sin(uZeit * 0.43 + weh.y * 0.3) + 0.6 * sin(uZeit * 0.97 + weh.y * 0.2));
transformed.xz += weh.zw * (sin(uZeit * 2.3 + weh.x * 2.6 + position.y * 1.4 + weh.y) * 0.09 * weh.x
  + fetz.x * boe * (sin(uZeit * 6.1 + fetz.y + position.y * 2.2 + weh.y) + 0.5 * sin(uZeit * 10.3 + fetz.y * 2.3 + weh.y)));`);
  };
  mat.customProgramCacheKey = () => 'fahnen2';
  imLaternenlicht(mat, 0.6); // erst hier: hängt sich an die Zeilen darüber. Ohne das blieb das Tuch nachts auch neben der Laterne schwarz. 0,6: volle Kraft ließ
  // das glatte Tuch heller stehen als die Wand daneben, als leuchte es selbst
  const m = new THREE.Mesh(geo, mat);
  m.name = 'fahnen';
  m.castShadow = true;
  // höchstens rund 2 ms am Stück malen, damit das Nachladen einer Kachel beim Laufen nicht ruckelt
  m.visible = false;
  m.userData.fertig = new Promise<void>((ok) => {
    const weiter = () => {
      const t0 = performance.now();
      while (malereien.length && performance.now() - t0 < 2) malereien.shift()!();
      if (malereien.length) { setTimeout(weiter, 8); return; }
      tex.needsUpdate = true; m.visible = true; ok();
    };
    weiter();
  });
  return m;
}
