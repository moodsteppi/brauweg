// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/rutschen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rutschen (Tom, 22.12.): Taste halten, der Pinguin wirft sich auf den Bauch – kurzer Schub, bergab immer schneller, auf ebener Straße
// nach gut zehn Metern zu Ende. Ein Sprung daraus fliegt weit und nimmt das Tempo mit. Gleiche Rechnung auf Client und Server.
import type { Absicht, Koerper } from './bewegung.js';

export const RUTSCH = {
  /** ab diesem Tempo (m/s) kann man loslegen, darunter ist Schluss */
  AB: 3.4, ENDE: 2.4,
  /** Schub beim Loslegen und Tempo, bis zu dem er wirkt */
  KICK: 2.3, KICK_MAX: 9.2,
  /** Reibung (m/s²) und Luftwiderstand (je m²/s²) */
  REIB: 2.8, LUFT: 0.009,
  /** Hangabtrieb: echte Physik (~10) spürt man in Göttingen nicht, die Straßen fallen meist nur 2–6 % – deshalb kräftig überhöht */
  HANG: 78, STEIL: 0.6, MAX: 16,
  /** einmal angetippt rutscht man mindestens so lange; danach so lange Pause bis zum nächsten Mal */
  MIND: 0.55, PAUSE: 0.8,
  /** Lenken: am Boden und im Flug (m/s² quer), Bremsen mit „zurück“ */
  LENK: 9, LENK_LUFT: 4, BREMSE: 9,
  /** Sprung daraus: Absprung (m/s), Zuschlag je m/s Tempo, Obergrenze; Schub nach vorn; Schwere im Flug */
  HOCH: 5.6, HOCH_TEMPO: 0.11, HOCH_MAX: 7.2, WEIT: 0.8, SCHWERE: 0.72,
  /** so viel Tempo bleibt nach der Landung in der Ebene (bergab mehr) – sonst hüpfte man sich dauerhaft schneller als jeder Läufer */
  LANDUNG: 0.8,
} as const;

/** rutscht gerade (am Boden oder im Sprung daraus)? */
export const rutscht = (k: Pick<Koerper, 'rutsch'>) => (k.rutsch ?? 0) > 0;

/** Beginn, Ende und Pause; true = dieser Takt rechnet mit rutschTempo statt mit Laufen */
export function rutschStand(k: Koerper, a: Absicht, dt: number): boolean {
  const r = k.rutsch ?? 0, v = Math.hypot(k.vx, k.vy);
  if (k.kriecht) { k.rutsch = 0; return false; }
  if (r < 0) { k.rutsch = r + dt < -1e-6 ? r + dt : 0; return false; }
  if (r === 0) {
    if (!a.rutschen || !k.amBoden || v < RUTSCH.AB) return false;
    const neu = Math.max(v, Math.min(v + RUTSCH.KICK, RUTSCH.KICK_MAX));
    k.vx *= neu / v; k.vy *= neu / v; k.rutsch = dt; return true;
  }
  k.rutsch = r + dt;
  if (k.amBoden && (v < RUTSCH.ENDE || (!a.rutschen && k.rutsch > RUTSCH.MIND))) { k.rutsch = -RUTSCH.PAUSE; return false; }
  return true;
}

/** Gefälle an der Stelle: Vektor bergab, Betrag = Meter Fall je Meter (gemessen über 1,6 m, damit Bordsteine nicht rütteln) */
export function gefaelle(x: number, y: number, hoehe: (x: number, y: number) => number): [number, number] {
  let gx = (hoehe(x - 0.8, y) - hoehe(x + 0.8, y)) / 1.6, gy = (hoehe(x, y - 0.8) - hoehe(x, y + 0.8)) / 1.6;
  const l = Math.hypot(gx, gy); if (l > RUTSCH.STEIL) { gx *= RUTSCH.STEIL / l; gy *= RUTSCH.STEIL / l; }
  return [gx, gy];
}

/** Tempo beim Rutschen; wx/wy = gewünschte Richtung (Welt, Länge ≤ 1) */
export function rutschTempo(k: Koerper, wx: number, wy: number, dt: number, hoehe: (x: number, y: number) => number) {
  let v = Math.hypot(k.vx, k.vy); if (v < 1e-3) return;
  let nx = k.vx / v, ny = k.vy / v;
  const laengs = wx * nx + wy * ny, quer = -wx * ny + wy * nx; // quer > 0 = nach links von der Fahrt
  let dreh = quer * (k.amBoden ? RUTSCH.LENK : RUTSCH.LENK_LUFT);
  if (k.amBoden) {
    const [gx, gy] = gefaelle(k.x, k.y, hoehe);
    // der Hang zieht auch zur Seite, aber schwächer – sonst kommt man auf einer schrägen Straße nicht geradeaus
    dreh += (-gx * ny + gy * nx) * RUTSCH.HANG * 0.35;
    v += ((gx * nx + gy * ny) * RUTSCH.HANG - RUTSCH.REIB - RUTSCH.LUFT * v * v - (laengs < -0.3 ? RUTSCH.BREMSE : 0)) * dt;
    v = Math.max(0, Math.min(RUTSCH.MAX, v));
  }
  const w = Math.max(-2.4, Math.min(2.4, dreh / Math.max(3, v))) * dt, c = Math.cos(w), s = Math.sin(w);
  [nx, ny] = [nx * c - ny * s, nx * s + ny * c];
  k.vx = nx * v; k.vy = ny * v;
}

/** Sprung aus dem Rutschen: höher als sonst und mit Schwung nach vorn */
export function rutschSprung(k: Koerper) {
  const v = Math.hypot(k.vx, k.vy), neu = Math.min(RUTSCH.MAX, v + RUTSCH.WEIT);
  if (v > 1e-3) { k.vx *= neu / v; k.vy *= neu / v; }
  k.vz = Math.min(RUTSCH.HOCH_MAX, RUTSCH.HOCH + RUTSCH.HOCH_TEMPO * neu); k.amBoden = false;
}

/** Landung nach dem Flug */
export function rutschLandung(k: Koerper, hoehe: (x: number, y: number) => number) {
  const v = Math.hypot(k.vx, k.vy); if (v < 1e-3) return;
  const [gx, gy] = gefaelle(k.x, k.y, hoehe), m = Math.max(0.5, Math.min(1, RUTSCH.LANDUNG + ((gx * k.vx + gy * k.vy) / v) * 1.5));
  k.vx *= m; k.vy *= m;
}
