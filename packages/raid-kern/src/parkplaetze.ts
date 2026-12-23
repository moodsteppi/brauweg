// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/parkplaetze.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Parkende Autos (22.12., Tom: „mach alle Autos fahrbar, dafür weniger, manche kaputt“).
// In den gebackenen Kacheln stehen 2.571 Kulissenautos samt Grundriss in der Kollision. Beim Laden werden sie erkannt, herausgenommen und
// ein Teil ihrer Plätze mit echten Fahrzeugen besetzt. Die Weltdaten bleiben dabei, wie sie sind: Ein neuer Abgleich mit der Werkstatt
// bringt die Kulissenautos wieder mit, und sie verschwinden genauso.
// Server, Offline-Runde und Client rechnen dieselbe Liste aus denselben Daten – ohne Zufall, damit nur geänderte Wagen durchs Netz müssen.
import type { Paket } from './kachelformat.js';
import type { Grundrisse } from './kollision.js';
import type { Strasse } from './wegnetz.js';
import { FORMEN, FARBEN, FZ } from './fahrzeuge.js';

/** Kulissenauto: Mitte, Höhe des Bodens, Längsachse (Kurs wie überall: 0 = Norden), Länge, Breite, Höhe */
export interface Kulisse { x: number; y: number; z: number; kurs: number; l: number; b: number; h: number }
export interface Autoplatz { x: number; y: number; z: number; kurs: number; form: number; farbe: number; kaputt: boolean }

/** die drei Grundrisse, die das Backwerkzeug für Autos benutzt: Breite × Länge × Höhe */
const MASSE = [[1.8, 4.3, 1.75], [1.65, 3.7, 1.8], [1.95, 5.0, 2.5]] as const;
/** Anteil der Plätze, die besetzt bleiben, und Anteil kaputter Wagen darunter */
const BESETZT = 0.27, KAPUTT = 0.26;
/** liegengebliebene Wagen mitten auf der Straße: höchstens so viele, mindestens so weit auseinander */
const LIEGEN = 70, LIEGEN_ABSTAND = 75;
const FAHRBAHN = new Set(['residential', 'living_street', 'tertiary', 'secondary', 'primary', 'unclassified', 'secondary_link', 'tertiary_link']);

/** Streuwert 0–1 aus zwei Zahlen: gleich auf jedem Rechner */
function wert(x: number, y: number, n: number) {
  let h = Math.imul(Math.round(x * 10), 374761393) ^ Math.imul(Math.round(y * 10), 668265263) ^ Math.imul(n + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Kulissenautos im Grundriss-Paket finden: Gebäude mit genau einem viereckigen Ring in einem der drei Automaße */
export function kulissenFinden(p: Paket): { ringe: Set<number>; autos: Kulisse[] } {
  const pos = p.felder.rpos as Float32Array, start = p.felder.rstart as Uint32Array, geb = p.felder.rgeb as Uint32Array;
  const dach = p.felder.gdach as Float32Array, boden = p.felder.gboden as Float32Array, je = new Uint16Array(dach.length);
  for (const g of geb) je[g]++;
  const ringe = new Set<number>(), autos: Kulisse[] = [];
  for (let r = 0; r < start.length; r++) {
    const a = start[r], e = r + 1 < start.length ? start[r + 1] : pos.length / 2, g = geb[r];
    if (e - a !== 4 || je[g] !== 1) continue;
    const ax = pos[a * 2], ay = pos[a * 2 + 1], ux = pos[a * 2 + 2] - ax, uy = pos[a * 2 + 3] - ay, vx = pos[a * 2 + 4] - pos[a * 2 + 2], vy = pos[a * 2 + 5] - pos[a * 2 + 3];
    const u = Math.hypot(ux, uy), v = Math.hypot(vx, vy), b = Math.min(u, v), l = Math.max(u, v), h = dach[g] - boden[g];
    if (!MASSE.some((m) => Math.abs(m[0] - b) < 0.03 && Math.abs(m[1] - l) < 0.03 && Math.abs(m[2] - h) < 0.06)) continue;
    let x = 0, y = 0; for (let i = a; i < e; i++) { x += pos[i * 2] / 4; y += pos[i * 2 + 1] / 4; }
    ringe.add(r); autos.push({ x, y, z: boden[g], kurs: u > v ? Math.atan2(ux, uy) : Math.atan2(vx, vy), l, b, h });
  }
  return { ringe, autos };
}

/** Plätze auswählen und mit Form, Farbe und Zustand besetzen. welt: Kollision ohne Kulissenautos und noch ohne Fahrzeuge */
export function autosAufstellen(kulissen: readonly Kulisse[], welt: Grundrisse, hoehe: (x: number, y: number) => number, strassen?: readonly Strasse[]): Autoplatz[] {
  const aus: Autoplatz[] = [], raster = new Map<number, Autoplatz[]>(), key = (x: number, y: number) => (Math.floor(x / 80) + 512) * 1024 + Math.floor(y / 80) + 512;
  const nah = (x: number, y: number, d: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of raster.get(key(x + i * 80, y + j * 80)) ?? []) if (Math.hypot(q.x - x, q.y - y) < d) return true;
    return false;
  };
  const dazu = (x: number, y: number, kurs: number, form: number, kaputt: boolean) => {
    const f = FORMEN[form], nx = Math.sin(kurs), ny = Math.cos(kurs);
    // steckt er mit einer Ecke in einer Wand? Dann etwas herausrücken; geht das nicht, bleibt der Platz leer
    const m = { x, y };
    for (let n = 0; n < 3; n++) for (const s of [0, f.lang / 2 - FZ.RADIUS, FZ.RADIUS - f.lang / 2]) {
      const q = { x: m.x + nx * s, y: m.y + ny * s }, qx = q.x, qy = q.y;
      welt.schieben(q, 0, 0, f.breit / 2 + 0.05, hoehe(m.x, m.y) + 0.1); m.x += q.x - qx; m.y += q.y - qy;
    }
    if (Math.hypot(m.x - x, m.y - y) > 0.8) return;
    const platz = { x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100, z: 0, kurs: Math.round(Math.atan2(Math.sin(kurs), Math.cos(kurs)) * 1000) / 1000, form, farbe: Math.floor(wert(x, y, 4) * FARBEN), kaputt };
    platz.z = Math.round(hoehe(platz.x, platz.y) * 100) / 100;
    aus.push(platz); const k = key(platz.x, platz.y); (raster.get(k) ?? (raster.set(k, []), raster.get(k)!)).push(platz);
  };
  for (const k of kulissen) {
    // 5,6 m Abstand: jeder kommt aus seiner Lücke heraus, und man kommt an die Tür
    if (wert(k.x, k.y, 1) > BESETZT || nah(k.x, k.y, 5.6)) continue;
    const kaputt = wert(k.x, k.y, 2) < KAPUTT, w = wert(k.x, k.y, 3);
    const form = k.l > 4.9 ? 4 : k.l < 3.9 ? (w < 0.75 ? 5 : 0) : w < 0.38 ? 0 : w < 0.62 ? 1 : w < 0.8 ? 2 : 3;
    // kaputte stehen schief: angefahren, weggerollt, beim Fliehen stehen gelassen
    dazu(k.x, k.y, k.kurs + (wert(k.x, k.y, 5) < 0.5 ? Math.PI : 0) + (kaputt ? (wert(k.x, k.y, 6) - 0.5) * 0.7 : 0), form, kaputt);
  }
  // Mitten auf der Straße liegengeblieben: quer, mit Platz zum Vorbeifahren
  const liegen: Autoplatz[] = [];
  for (const s of strassen ?? []) {
    if (!FAHRBAHN.has(s.k)) continue;
    for (let i = 0; i + 1 < s.p.length && liegen.length < LIEGEN; i++) {
      const [x1, y1] = s.p[i], [x2, y2] = s.p[i + 1], l = Math.hypot(x2 - x1, y2 - y1); if (l < 14 || wert(x1 + x2, y1 + y2, 7) > 0.35) continue;
      const ux = (x2 - x1) / l, uy = (y2 - y1) / l, q = wert(x1, y1, 8) < 0.5 ? -1 : 1, x = (x1 + x2) / 2 + uy * 1.5 * q, y = (y1 + y2) / 2 - ux * 1.5 * q, z = hoehe(x, y) + 0.5;
      if (nah(x, y, 8) || liegen.some((a) => Math.hypot(a.x - x, a.y - y) < LIEGEN_ABSTAND)) continue;
      if (welt.strahl(x, y, x - uy * 5.2 * q, y + ux * 5.2 * q, z) < 0.999 || welt.strahl(x, y, x + uy * 2.4 * q, y - ux * 2.4 * q, z) < 0.999 || welt.strahl(x - ux * 6, y - uy * 6, x + ux * 6, y + uy * 6, z) < 0.999) continue;
      const vorher = aus.length, w = wert(x, y, 3);
      dazu(x, y, Math.atan2(ux, uy) + (q > 0 ? 0 : Math.PI) + (wert(x, y, 6) - 0.5) * 1.3, w < 0.3 ? 0 : w < 0.5 ? 1 : w < 0.7 ? 2 : w < 0.87 ? 3 : 4, wert(x, y, 2) < 0.55);
      if (aus.length > vorher) liegen.push(aus[vorher]);
    }
  }
  return aus;
}
