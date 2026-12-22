// Fahrende Autos aus Sicht der Tiere: Fahrtrichtung aus zwei Bildern (die Störerliste kennt nur Ort und Tempo) und die Frage, ob ein Ort auf
// ihrem Weg liegt. Stehende Wagen (tempo 0) sind Hindernisse, um die Tiere herumgehen.
import type { Stoerer } from '../umwelt/typen.ts';

export interface Wagen { x: number; y: number; z: number; tempo: number; /** Fahrtrichtung, 0 0 solange unbekannt */ rx: number; ry: number }
/** halbe Breite und halbe Länge samt Spielraum */
const BREIT = 1.05, LANG = 2.4;

export class Fahrwege {
  liste: Wagen[] = [];
  merken(st: readonly Stoerer[], dt: number) {
    const neu: Wagen[] = [];
    for (const s of st) {
      if (s.art !== 'auto') continue; const tempo = s.tempo ?? 0; let alt: Wagen | null = null, bd = tempo * Math.max(dt, 0.016) * 2.5 + 0.4;
      for (const w of this.liste) { const d = Math.hypot(w.x - s.x, w.y - s.y); if (d < bd) { bd = d; alt = w; } }
      let rx = alt?.rx ?? 0, ry = alt?.ry ?? 0; if (alt && tempo > 0.8) { const dx = s.x - alt.x, dy = s.y - alt.y, l = Math.hypot(dx, dy); if (l > 0.02) { rx = dx / l; ry = dy / l; } }
      neu.push({ x: s.x, y: s.y, z: s.z, tempo, rx, ry });
    }
    this.liste = neu;
  }
  /** Fährt in den nächsten `zeit` Sekunden (mindestens `min` m) ein Wagen näher als `breit` m an (x, y) vorbei? Liefert die nächste Stelle seiner Spur */
  droht(x: number, y: number, breit: number, zeit: number, min: number): { x: number; y: number; in: number } | null {
    let b: { x: number; y: number; in: number } | null = null;
    for (const w of this.liste) {
      if (w.tempo < 1) continue; const dx = x - w.x, dy = y - w.y, weit = Math.max(min, w.tempo * zeit) + LANG; if (Math.abs(dx) > weit + breit || Math.abs(dy) > weit + breit) continue;
      const vor = dx * w.rx + dy * w.ry; if (w.rx || w.ry ? vor < -LANG || vor > weit || Math.abs(dx * w.ry - dy * w.rx) > breit : Math.hypot(dx, dy) > 9) continue;
      const t = Math.max(0, vor - LANG) / w.tempo; if (!b || t < b.in) b = { x: w.x + w.rx * vor, y: w.y + w.ry * vor, in: t };
    }
    return b;
  }
  /** steht oder fährt ein Wagen auf (x, y)? */
  darauf(x: number, y: number, rand = 0): Wagen | null {
    for (const w of this.liste) { const dx = x - w.x, dy = y - w.y; if (Math.abs(dx) > 4 || Math.abs(dy) > 4) continue; if (w.rx || w.ry ? Math.abs(dx * w.rx + dy * w.ry) < LANG + rand && Math.abs(dx * w.ry - dy * w.rx) < BREIT + rand : Math.hypot(dx, dy) < 1.7 + rand) return w; }
    return null;
  }
}
