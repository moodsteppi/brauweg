// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/wallstufen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Stufen der Wall-Treppen (OSM highway=steps aus gelaende.json), gemeinsam für Bild (client/treppen.ts) und Begehbarkeit
// (weltLaden.ts, 13.12. – vorher lief man über die Böschung darunter und steckte bis zu einer Steigung in den Stufen):
// gleich lange Stücke längs des Linienzugs, je ≤ 16 cm Steigung und ≤ 40 cm Auftritt, Oberkante 3 cm über dem höheren Ende.
import type { Gelaende } from './welt.js';
import type { Stufe } from './stufen.js';

/** Mitte (x,y), Laufrichtung (dx,dy) als Einheitsvektor, Auftritt lauf, Oberkante/Unterkante absolut, Breite b; k-te von n */
export interface WallStufe { x: number; y: number; dx: number; dy: number; lauf: number; oben: number; unten: number; b: number; k: number; n: number }

/** gelaende = reine Geländehöhe (ohne Stufen, sonst stiege jede Stufe auf die vorige); je Treppe eine Liste */
export function wallStufen(gel: Gelaende, gelaende: (x: number, y: number) => number): WallStufe[][] {
  const alle: WallStufe[][] = [];
  for (const t of gel.treppen ?? []) {
    // Linienzug in gleich lange Stücke; Stufenzahl nach dem Höhenunterschied
    const p = t.p; let L = 0; const seg: number[] = [];
    for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(l); L += l; }
    if (L < 1) continue;
    const bei = (s: number) => {
      for (let i = 0; i < seg.length; i++) {
        if (s <= seg[i] || i === seg.length - 1) {
          const f = Math.min(1, s / (seg[i] || 1));
          return { x: p[i][0] + (p[i + 1][0] - p[i][0]) * f, y: p[i][1] + (p[i + 1][1] - p[i][1]) * f, dx: (p[i + 1][0] - p[i][0]) / (seg[i] || 1), dy: (p[i + 1][1] - p[i][1]) / (seg[i] || 1) };
        }
        s -= seg[i];
      }
      return { x: p[0][0], y: p[0][1], dx: 1, dy: 0 };
    };
    const dh = Math.abs(gelaende(p[p.length - 1][0], p[p.length - 1][1]) - gelaende(p[0][0], p[0][1]));
    if (dh < 1) continue; // Treppen, die nicht über unsere Böschung führen (Wall dort flach gebacken), weglassen
    // fein genug, dass jede Stufe dem Hangprofil folgt (Böschung ist nicht linear)
    const n = Math.max(3, Math.min(120, Math.round(Math.max(dh / 0.16, L / 0.4))));
    const lauf = L / n, stufen: WallStufe[] = [];
    for (let k = 0; k < n; k++) {
      const a = bei(k * lauf), m = bei((k + 0.5) * lauf), e = bei((k + 1) * lauf);
      const ha = gelaende(a.x, a.y), he = gelaende(e.x, e.y);
      stufen.push({ x: m.x, y: m.y, dx: m.dx, dy: m.dy, lauf, oben: Math.max(ha, he) + 0.03, unten: Math.min(ha, he) - 0.12, b: t.b, k, n });
    }
    alle.push(stufen);
  }
  return alle;
}

/** Als begehbare Stufen-Rechtecke (stufen.ts): die Höhe nimmt dort die Stufenoberkante statt der Böschung */
export function wallStufenBegehbar(gel: Gelaende, gelaende: (x: number, y: number) => number): Stufe[] {
  const aus: Stufe[] = [];
  for (const reihe of wallStufen(gel, gelaende)) for (const s of reihe)
    aus.push({ mx: s.x, my: s.y, ux: s.dx, uy: s.dy, lang: s.lauf + 0.02, breit: s.b, z: s.oben });
  return aus;
}
