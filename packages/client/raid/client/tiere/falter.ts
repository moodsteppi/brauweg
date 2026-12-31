// Tagfalter über Wiesen und Beeten, nur bei Tag. Die Bahn ist reine Rechnung aus Lage und Uhr: kein Zustand je Tier, kein Weg durch Wände
// (Ausschlag höchstens so weit, wie es rundherum frei ist).
import { h2, type UmweltBild, type UmweltKontext } from '../umwelt/typen.ts';
import type { Form } from './formen.ts';
import type { Tiergruppe } from './tiermaterial.ts';
import { weiten } from './umgebung.ts';
import { eintragen, flieger, type Flieger } from './vogelflug.ts';

const WIESE = 13, NAH = 24;
interface Falter { q: Flieger; x: number; y: number; r: number; takt: number }

export class Faltervolk {
  private falter = new Map<string, Falter | null>(); private suche = 0;
  constructor(private k: UmweltKontext, private bild: Tiergruppe, private form: Form) {}
  get liste() { return [...this.falter.values()].filter((f): f is Falter => !!f); }
  private neuFalter(i: number, j: number): Falter | null | undefined {
    if (h2(i * 13 + 7, j * 17 + 3) > 0.5) return null; const k = this.k;
    for (let v = 0; v < 4; v++) {
      const x = (i + h2(i + v * 5, j)) * WIESE, y = (j + h2(i, j + v * 7)) * WIESE, kl = k.klasse(x, y); if (kl < 0) return undefined;
      if ((kl !== 4 && kl !== 10) || k.frei(x, y)) continue; const r = Math.min(...weiten(k, x, y, 4.5, 0.5)); if (r < 1.8) continue;
      const s = h2(i * 3, j * 5); return { q: { ...flieger(x, y, 0, 0, h2(i, j * 3) < 0.55 ? 15 : 15.25, s), gross: 1.05 + s * 0.25, auf: 1 }, x, y, r: r - 0.5, takt: 9 + s * 7 };
    }
    return null;
  }
  aktualisieren(b: UmweltBild) {
    if (this.k.nacht.value > 0.35) return; const { kx, ky } = b, s = this.suche++ % 25, i = Math.floor(kx / WIESE) + (s % 5) - 2, j = Math.floor(ky / WIESE) + Math.floor(s / 5) - 2, name = i + ',' + j;
    if (!this.falter.has(name)) { const w = this.neuFalter(i, j); if (w !== undefined) this.falter.set(name, w); }
    if (s === 0 && this.falter.size > 160) for (const a of this.falter.keys()) { const [p, q] = a.split(',').map(Number); if (Math.hypot((p + 0.5) * WIESE - kx, (q + 0.5) * WIESE - ky) > NAH * 2.5) this.falter.delete(a); }
    for (const f of this.falter.values()) if (f && Math.hypot(f.x - kx, f.y - ky) < NAH + 4) this.flattern(f, b);
  }
  private flattern(f: Falter, b: UmweltBild) {
    const { q } = f, s = q.saat * 50, t = b.zeit + s, runde = Math.floor(t / f.takt), u = t / f.takt - runde;
    // je Runde ein neuer Rastplatz; das letzte Drittel sitzt er dort und klappt langsam die Flügel
    const rast = (r: number): [number, number] => { const w = h2(r, s) * 6.283, d = Math.sqrt(h2(s, r)) * f.r * 0.8; return [f.x + Math.cos(w) * d, f.y + Math.sin(w) * d]; };
    const [ax, ay] = rast(runde), [zx, zy] = rast(runde + 1), sitzt = u > 0.68, v = Math.min(1, u / 0.68), e = v * v * (3 - 2 * v), frei = Math.sin(v * Math.PI);
    const wo = (z: number): [number, number] => { const d = z - t, g = Math.min(1, Math.max(0, v + d / (f.takt * 0.68))), m = g * g * (3 - 2 * g); return [ax + (zx - ax) * m + (Math.sin(z * 1.9 + s) * 0.55 + Math.sin(z * 4.3) * 0.16) * frei, ay + (zy - ay) * m + (Math.cos(z * 1.6 + s) * 0.55 + Math.sin(z * 3.7 + 1) * 0.16) * frei]; };
    [q.x, q.y] = wo(t); const boden = this.k.hoehe(q.x, q.y); q.h = boden + 0.16 + frei * (0.55 + 0.3 * Math.sin(t * 1.3) + 0.1 * Math.sin(t * 9 + s)) + (sitzt ? 0 : 0.05 * Math.min(1, e * 8));
    if (!sitzt) { const [nx, ny] = wo(t + 0.15); if (Math.hypot(nx - q.x, ny - q.y) > 0.01) q.kurs = Math.atan2(ny - q.y, nx - q.x); q.schlag = t * 9.5; q.staerke = 1.05; q.roll = Math.sin(t * 2.3) * 0.3; q.neig = 0.15; }
    else { q.schlag = 0.25; q.staerke = 0.55 + 0.6 * Math.sin(t * 1.5 + s); q.roll = 0; q.neig = 0.1; }
    eintragen(q, this.form, this.bild, b, NAH, NAH, NAH, boden, null);
  }
}
