// Tierstimmen ohne Dateien: leise, selten, mit Abstand und Richtung.
import { ausgang, knall, nachAbstand, ton, tonwerk } from '../klang.ts';
import type { UmweltBild } from '../umwelt/typen.ts';

const zuletzt = new Map<string, number>();
/** Ausgang für einen Ort; höchstens alle `pause` Sekunden je Laut */
function an(name: string, pause: number, x: number, y: number, b: UmweltBild, weit: number, laut: number): AudioNode | null {
  if ((zuletzt.get(name) ?? -1e9) + pause > b.zeit && (zuletzt.get(name) ?? 0) <= b.zeit) return null;
  const dx = x - b.kx, dy = y - b.ky, d = Math.hypot(dx, dy); if (d > weit || !tonwerk()) return null;
  const e = b.kamera.matrixWorld.elements; zuletzt.set(name, b.zeit);
  return ausgang(nachAbstand(d, weit) * laut, ((dx * e[0] - dy * e[2]) / (d || 1)) * 0.8);
}
/** Ton mit eigener Hüllkurve: Frequenzstützen [Zeit, Hz], weich an und aus */
function laut(ziel: AudioNode, stuetzen: [number, number][], art: OscillatorType, staerke: number, filter = 0, beben = 0) {
  const { ctx } = tonwerk()!, t = ctx.currentTime, ende = stuetzen[stuetzen.length - 1][0], o = ctx.createOscillator(), g = ctx.createGain(); o.type = art;
  stuetzen.forEach(([s, f], i) => (i ? o.frequency.linearRampToValueAtTime(f, t + s) : o.frequency.setValueAtTime(f, t)));
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(staerke, t + Math.min(0.04, ende * 0.3)); g.gain.setValueAtTime(staerke, t + ende * 0.65); g.gain.linearRampToValueAtTime(0.0001, t + ende);
  if (beben) { const l = ctx.createOscillator(), m = ctx.createGain(); l.frequency.value = beben; m.gain.value = staerke * 0.45; l.connect(m).connect(g.gain); l.start(t); l.stop(t + ende); }
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f).connect(g); } else o.connect(g);
  g.connect(ziel); o.start(t); o.stop(t + ende + 0.05);
}
export const stimmen = {
  /** „gru-gruuh-gru“: tief, rollend */
  gurren(x: number, y: number, b: UmweltBild) {
    const a = an('gurren', 2.5, x, y, b, 18, 0.32); if (!a) return; const f = 380 + Math.random() * 60;
    laut(a, [[0, f * 0.82], [0.18, f]], 'triangle', 0.35, 700, 24);
    setTimeout(() => tonwerk() && laut(a, [[0, f * 0.95], [0.25, f * 1.18], [0.62, f * 0.86]], 'triangle', 0.5, 750, 27), 230);
    setTimeout(() => tonwerk() && laut(a, [[0, f * 0.8], [0.22, f * 0.72]], 'triangle', 0.3, 600, 24), 930);
  },
  /** Auffliegen: trockene, schnelle Klatscher */
  klatschen(x: number, y: number, b: UmweltBild) {
    const a = an('klatschen', 0.05, x, y, b, 38, 0.5); if (!a) return;
    for (let i = 0; i < 6; i++) setTimeout(() => { if (tonwerk()) { knall(a, 0.045, 1500 - i * 90, 1.6, 0.5 * 0.82 ** i); ton(a, 0.03, 240, 130, 'sine', 0.12 * 0.8 ** i); } }, i * 108 + Math.random() * 14);
  },
  /** Mäuse: sehr hoch, kurz, leicht heiser */
  pfeifen(x: number, y: number, b: UmweltBild, angst = false) {
    const a = an('pfeifen', angst ? 0.12 : 1.4, x, y, b, 13, 0.16); if (!a) return; const n = angst ? 3 : 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) setTimeout(() => { if (tonwerk()) { const f = 3300 + Math.random() * 1100; laut(a, [[0, f * 0.8], [0.03, f * 1.15], [0.08, f * 0.85]], 'sawtooth', 0.3, 5200, 60); } }, i * 95);
  },
  /** Krähe: raues „krah“, je Ruf ein Bogen */
  kraechzen(x: number, y: number, b: UmweltBild, rufe: number) {
    const a = an('kraechzen', 1.6, x, y, b, 75, 0.4); if (!a) return; const f = 430 + Math.random() * 90;
    for (let i = 0; i < rufe; i++) setTimeout(() => { if (tonwerk()) { laut(a, [[0, f * 0.86], [0.07, f * 1.08], [0.24, f * 0.94], [0.34, f * 0.76]], 'sawtooth', 0.34, 2100, 78); knall(a, 0.26, 1500, 2.2, 0.12); } }, i * 550);
  },
  tschilpen(x: number, y: number, b: UmweltBild) {
    const a = an('tschilpen', 0.8, x, y, b, 20, 0.14); if (!a) return; const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) setTimeout(() => { if (tonwerk()) { const f = 3100 + Math.random() * 700; laut(a, [[0, f * 1.2], [0.03, f * 0.85], [0.07, f * 1.25], [0.11, f * 0.8]], 'triangle', 0.5); } }, i * (170 + Math.random() * 90));
  },
  /** Alarm beim Auffliegen: Amsel schimpft in schneller Reihe, Spatzen durcheinander */
  schimpfen(x: number, y: number, b: UmweltBild, amsel: boolean) {
    const a = an('schimpfen', 1.5, x, y, b, 30, 0.22); if (!a) return;
    for (let i = 0; i < (amsel ? 9 : 6); i++) setTimeout(() => { if (tonwerk()) { const f = (amsel ? 2500 : 3300) * (1 + (Math.random() - 0.5) * 0.12); laut(a, [[0, f * 0.8], [0.02, f * 1.2], [0.06, f * 0.9]], 'triangle', 0.5); } }, i * (amsel ? 92 : 60) + Math.random() * 20);
  },
  matsch(x: number, y: number, b: UmweltBild) { const a = an('matsch', 0.1, x, y, b, 12, 0.5); if (a) { knall(a, 0.13, 700, 3, 0.7); ton(a, 0.07, 2600, 900, 'sawtooth', 0.05); } },
};
