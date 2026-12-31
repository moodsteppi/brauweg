// Was Tiere von der Stadt wissen müssen: freie Plätze, Dachkanten, Ritzen am Mauerfuß. Alles einmal beim Einrichten geprüft, nie je Bild.
import type { UmweltKontext } from '../umwelt/typen.ts';
import type { Stoerer } from '../umwelt/typen.ts';

export interface Kante { ax: number; ay: number; bx: number; by: number; /** Oberkante */ h: number; /** nach draußen */ nx: number; ny: number; lang: number }
const menge = new Set<number>();
const RICHT = 12;

/** freie Weite in zwölf Richtungen, höchstens r */
export function weiten(k: UmweltKontext, x: number, y: number, r: number, hoch = 0.4): number[] {
  const z = k.hoehe(x, y) + hoch, a: number[] = [];
  for (let i = 0; i < RICHT; i++) { const w = (i / RICHT) * Math.PI * 2; a.push(k.welt.strahl(x, y, x + Math.cos(w) * r, y + Math.sin(w) * r, z) * r); }
  return a;
}
/** Außenkanten von Häusern im Rechteck um (x, y) */
export function kanten(k: UmweltKontext, x: number, y: number, r: number, minLang: number): Kante[] {
  const w = k.welt, aus: Kante[] = [];
  for (const e of [...w.kantenIm(x - r, y - r, x + r, y + r, menge)]) {
    const g = w.kanteGeb[e]; if (g >= w.gebaeude || w.tuerHaus[e] >= 0) continue;
    const ax = w.kanten[e * 4], ay = w.kanten[e * 4 + 1], bx = w.kanten[e * 4 + 2], by = w.kanten[e * 4 + 3], lang = Math.hypot(bx - ax, by - ay); if (lang < minLang) continue;
    const mx = (ax + bx) / 2, my = (ay + by) / 2, nx = (by - ay) / lang, ny = -(bx - ax) / lang;
    if (Math.hypot(mx - x, my - y) > r * 1.3) continue;
    const a = w.dachBei(mx + nx * 0.4, my + ny * 0.4), b = w.dachBei(mx - nx * 0.4, my - ny * 0.4);
    if (!!a === !!b) continue; // Brandmauer zwischen zwei Häusern oder frei stehendes Stück
    const s = a ? -1 : 1; aus.push({ ax, ay, bx, by, h: w.oben[g], nx: nx * s, ny: ny * s, lang });
  }
  return aus;
}
/** nächster Störer; stehende Wagen (tempo 0) erschrecken niemanden */
export function naechster(st: readonly Stoerer[], x: number, y: number, bis: number): { s: Stoerer; d: number } | null {
  let b: Stoerer | null = null, bd = bis; for (const s of st) { if (s.art === 'auto' && !s.tempo) continue; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; b = s; } } return b ? { s: b, d: bd } : null;
}
export const winkel = (a: number) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const hin = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
/** Höhe der Baumkrone oben: dieselbe Größenrechnung wie in baeume.ts */
export function baumspitze(k: UmweltKontext, b: number[]): number {
  const s = Math.sin(b[0] * 12.9898 + b[1] * 78.233) * 43758.5453, z = Math.abs(s - Math.trunc(s)), g = (0.75 + z * 0.55) * (b[2] ?? 1);
  return k.hoehe(b[0], b[1]) + 12.2 * g * (0.9 + z * 0.2);
}
