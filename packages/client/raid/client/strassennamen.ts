// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/strassennamen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Nächster Straßenname zur Position (für die Ortsanzeige oben links).
interface Strasse { k: string; n: string; p: [number, number][] }
const ZELLE = 30;

export class Strassennamen {
  private raster = new Map<string, { n: string; a: [number, number]; b: [number, number] }[]>();
  constructor(strassen: Strasse[]) {
    for (const s of strassen) {
      if (!s.n) continue;
      for (let i = 0; i + 1 < s.p.length; i++) {
        const a = s.p[i], b = s.p[i + 1];
        const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / ZELLE) + 1;
        const gesehen = new Set<string>();
        for (let t = 0; t <= steps; t++) {
          const x = a[0] + ((b[0] - a[0]) * t) / steps, y = a[1] + ((b[1] - a[1]) * t) / steps;
          const k = `${Math.floor(x / ZELLE)},${Math.floor(y / ZELLE)}`;
          if (gesehen.has(k)) continue;
          gesehen.add(k);
          (this.raster.get(k) ?? (this.raster.set(k, []), this.raster.get(k)!)).push({ n: s.n, a, b });
        }
      }
    }
  }
  bei(x: number, y: number): string {
    let best = '', bd = 40;
    const cx = Math.floor(x / ZELLE), cy = Math.floor(y / ZELLE);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const s of this.raster.get(`${cx + i},${cy + j}`) ?? []) {
        const ex = s.b[0] - s.a[0], ey = s.b[1] - s.a[1], l2 = ex * ex + ey * ey || 1;
        const t = Math.max(0, Math.min(1, ((x - s.a[0]) * ex + (y - s.a[1]) * ey) / l2));
        const d = Math.hypot(x - s.a[0] - ex * t, y - s.a[1] - ey * t);
        if (d < bd) { bd = d; best = s.n; }
      }
    }
    return best;
  }
}
