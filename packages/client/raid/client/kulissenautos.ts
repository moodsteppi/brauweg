// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/kulissenautos.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Eingebackene Autos aus den Kacheln nehmen (22.12.): Ihre Plätze kennt raid-kern/parkplaetze.ts, die Dreiecke stecken in den Wänden der
// Kachel. Beim Laden fallen alle Dreiecke weg, die ganz in einem solchen Platz liegen, samt ihren Punkten (spart Grafikspeicher).
import type { Kulisse } from '../../../raid-kern/src/parkplaetze.ts';

type Feld = Float32Array | Uint8Array | Uint16Array | Uint32Array | Int16Array;
const ZELLE = 16, RAND = 0.22;
const key = (cx: number, cy: number) => (cx + 4096) * 8192 + cy + 4096;

export class Kulissenautos {
  private raster = new Map<number, Kulisse[]>();
  constructor(autos: readonly Kulisse[]) {
    for (const a of autos) {
      const r = a.l / 2 + 0.5;
      for (let cx = Math.floor((a.x - r) / ZELLE); cx <= Math.floor((a.x + r) / ZELLE); cx++) for (let cy = Math.floor((a.y - r) / ZELLE); cy <= Math.floor((a.y + r) / ZELLE); cy++) {
        const k = key(cx, cy); (this.raster.get(k) ?? (this.raster.set(k, []), this.raster.get(k)!)).push(a);
      }
    }
  }
  private drin(x: number, y: number, z: number) {
    for (const a of this.raster.get(key(Math.floor(x / ZELLE), Math.floor(y / ZELLE))) ?? []) {
      const dx = x - a.x, dy = y - a.y, s = Math.sin(a.kurs), c = Math.cos(a.kurs);
      if (Math.abs(dx * s + dy * c) < a.l / 2 + RAND && Math.abs(dx * c - dy * s) < a.b / 2 + RAND && z > a.z - 1 && z < a.z + a.h + 0.4) return true;
    }
    return false;
  }
  /** Felder einer Kachel ohne die Autos; ohne Treffer dieselben Felder zurück */
  raus(f: Record<string, Feld>): Record<string, Feld> {
    const pos = f.wpos, idx = f.widx; if (!pos || !idx) return f;
    const n = pos.length / 3, weg = new Uint8Array(n); let zahl = 0;
    for (let i = 0; i < n; i++) if (this.drin(pos[i * 3], -pos[i * 3 + 2], pos[i * 3 + 1])) { weg[i] = 1; zahl++; }
    if (!zahl) return f;
    const nummer = new Int32Array(n).fill(-1), neu: number[] = []; let m = 0;
    for (let d = 0; d < idx.length; d += 3) {
      const a = idx[d], b = idx[d + 1], c = idx[d + 2];
      if (weg[a] && weg[b] && weg[c]) continue;
      for (const i of [a, b, c]) { if (nummer[i] < 0) nummer[i] = m++; neu.push(nummer[i]); }
    }
    const aus = { ...f }, um = (feld: Feld | undefined, w: number) => {
      if (!feld) return feld;
      const g = new (feld.constructor as { new (l: number): Feld })(m * w);
      for (let i = 0; i < n; i++) { const j = nummer[i]; if (j >= 0) for (let q = 0; q < w; q++) g[j * w + q] = feld[i * w + q]; }
      return g;
    };
    for (const [name, w] of [['wpos', 3], ['wnor', 3], ['wfass', 3], ['wstil', 4], ['wart', 1]] as const) aus[name] = um(f[name], w)!;
    aus.widx = new (idx.constructor as { new (l: number[]): Feld })(neu);
    return aus;
  }
}
