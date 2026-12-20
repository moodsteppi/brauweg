// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/bewegung.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Laufen, Rennen, Springen: gleiche Rechnung auf Client (Vorhersage) und Server.
import type { Grundrisse } from './kollision.js';
import { fahren } from './fahrzeuge.js';

export const LAUF = 4.2, RENNEN = 6.8, SPRUNG = 5.2, SCHWERE = 16, RADIUS = 0.38, BESCHL = 30;

/** luft: 0 = am Boden/Springen, 1 = Fall nach dem Absprung, 2 = Gleiter offen, 3 = Abstieg nach Dachberührung (zur Straße, dann senkrecht)
 *  (12.12., Robin: Absprung mit Gleiter wie im Kart) */
export interface Koerper { x: number; y: number; z: number; vx: number; vy: number; vz: number; blick: number; amBoden: boolean; luft?: number;
  /** im Auto (fahrzeuge.ts): Fahrzeug-Id (fehlt/−1 = zu Fuß), Platz (0 Fahrer), Kurs des Wagens, Aufprall des letzten Takts */
  fz?: number; platz?: number; kurs?: number; rumms?: number }

// Absprung: Höhe, Fall (Endgeschwindigkeit, Steuern), Gleiter (Tempo vor/zurück, Sinken), automatisch offen unter GLEIT_AUTO
export const DACH_LUFT = 1.5, ABSPRUNG_HOEHE = 200, FALL_MAX = 38, FALL_STEUER = 11, GLEIT_AUTO = 45, GLEIT_TEMPO = 13, GLEIT_SINK = 4.5;
export interface Absicht {
  /** gewünschte Richtung relativ zum Blick: vor (+1) / zurück, rechts (+1) / links */
  vor: number; seit: number; rennen: boolean; springen: boolean; blick: number;
}

export const neuerKoerper = (x: number, y: number, z: number): Koerper => ({ x, y, z, vx: 0, vy: 0, vz: 0, blick: 0, amBoden: true, luft: 0 });

/** Fallen und Gleiten. Über Dächern zählen Wände nicht (schieben mit Fußhöhe); wer aufs Dach kommt, rutscht zur nächsten Kante. */
function fliegen(k: Koerper, a: Absicht, dt: number, welt: Grundrisse, hoehe: (x: number, y: number) => number, team: number) {
  k.blick = a.blick;
  if (k.luft === 3) { absteigen(k, dt, welt, hoehe); return; }
  const sin = Math.sin(a.blick), cos = Math.cos(a.blick);
  const boden0 = hoehe(k.x, k.y), ueber = k.z - boden0;
  let tvx: number, tvy: number, tvz: number, beschl: number;
  if (k.luft === 1) {
    if ((a.springen && ueber < ABSPRUNG_HOEHE - 15) || ueber < GLEIT_AUTO) k.luft = 2;
    let wx = a.vor * sin + a.seit * cos, wy = a.vor * cos - a.seit * sin;
    const l = Math.hypot(wx, wy); if (l > 1) { wx /= l; wy /= l; }
    tvx = wx * FALL_STEUER; tvy = wy * FALL_STEUER; tvz = -FALL_MAX; beschl = 9;
  } else {
    // Gleiter: fliegt in Blickrichtung; vor = schneller und steiler, zurück = langsamer und flacher; seitlich leicht versetzen
    const v = GLEIT_TEMPO + 5 * a.vor;
    tvx = sin * v + cos * a.seit * 3; tvy = cos * v - sin * a.seit * 3;
    tvz = -(GLEIT_SINK + 2.5 * Math.max(0, a.vor) - 1.2 * Math.max(0, -a.vor)); beschl = 7;
  }
  const dvx = tvx - k.vx, dvy = tvy - k.vy, dl = Math.hypot(dvx, dvy), b = beschl * dt;
  if (dl <= b) { k.vx = tvx; k.vy = tvy; } else { k.vx += (dvx / dl) * b; k.vy += (dvy / dl) * b; }
  // senkrecht: Gleiter bremst den Fall kräftig (Schirm geht auf), sonst Schwere bis zur Endgeschwindigkeit
  if (k.vz > tvz) k.vz = Math.max(tvz, k.vz - SCHWERE * dt); else k.vz = Math.min(tvz, k.vz + (k.luft === 2 ? 30 : 6) * dt);
  welt.schieben(k, k.vx * dt, k.vy * dt, RADIUS, k.z, team);
  k.z += k.vz * dt;
  k.amBoden = false;
  const dach = welt.dachBei(k.x, k.y, k.z);
  if (dach && k.z <= dach.h + DACH_LUFT && dach.h > hoehe(k.x, k.y) + 0.5) {
    // über einem Dach trägt der Gleiter knapp darüber weiter, bis man es verlassen hat (Dächer sind nicht begehbar; erster Versuch
    // „zur nächsten Kante rutschen“ pendelte in Häuserblöcken ewig zwischen aneinandergebauten Häusern – Probe absprung.cjs 12.12.)
    // Zweiter Versuch (geradeaus weiter) hing an höheren Nachbarwänden fest, der dritte (zur Straße, dann wieder gleiten) pendelte
    // zwischen Dach und Straße: jetzt Abstieg – zur nächsten Straße tragen, dort senkrecht runter
    k.z = dach.h + DACH_LUFT; k.vz = 0; k.luft = 3;
    absteigen(k, dt, welt, hoehe);
    return;
  }
  const boden = hoehe(k.x, k.y);
  if (k.z <= boden) { k.z = boden; k.vz = 0; k.amBoden = true; k.luft = 0; k.vx *= 0.3; k.vy *= 0.3; }
}

/** Abstieg: über Dächern knapp darüber zur nächsten Straße (Wände zählen nicht), über der Straße senkrecht mit 8 m/s runter */
function absteigen(k: Koerper, dt: number, welt: Grundrisse, hoehe: (x: number, y: number) => number) {
  const s = welt.strasseBei?.(k.x, k.y);
  const dx = s ? s.x - k.x : 0, dy = s ? s.y - k.y : 0, l = Math.hypot(dx, dy);
  const v = Math.min(9, l * 2);
  k.vx = l > 1e-3 ? (dx / l) * v : 0; k.vy = l > 1e-3 ? (dy / l) * v : 0;
  k.x += k.vx * dt; k.y += k.vy * dt;
  const dach = welt.dachBei(k.x, k.y, k.z);
  // am Straßenpunkt angekommen, aber trotzdem „Dach“ (Laube, Durchgang): dann eben durch – sonst schwebt man dort ewig
  if (l > 1 && dach && dach.h > hoehe(k.x, k.y) + 0.5 && k.z <= dach.h + DACH_LUFT) { k.z = dach.h + DACH_LUFT; k.vz = 0; return; }
  k.vz = -8; k.z += k.vz * dt;
  const boden = hoehe(k.x, k.y);
  if (k.z <= boden) { k.z = boden; k.vz = 0; k.amBoden = true; k.luft = 0; k.vx = k.vy = 0; }
}

export function bewegen(k: Koerper, a: Absicht, dt: number, welt: Grundrisse, hoehe: (x: number, y: number) => number, team = -1) {
  if (k.fz !== undefined && k.fz >= 0) {
    // am Steuer: der Körper ist das Auto; Mitfahrer setzt der Raum auf ihren Platz
    if (k.platz === 0) k.rumms = fahren(k, a, dt, welt, hoehe, team); else k.blick = a.blick;
    return;
  }
  if (k.luft) { fliegen(k, a, dt, welt, hoehe, team); return; }
  k.blick = a.blick;
  // Blick 0 = Norden (+y), positiv im Uhrzeigersinn
  const sin = Math.sin(a.blick), cos = Math.cos(a.blick);
  let wx = a.vor * sin + a.seit * cos, wy = a.vor * cos - a.seit * sin;
  const l = Math.hypot(wx, wy);
  if (l > 1) { wx /= l; wy /= l; }
  const ziel = a.rennen && a.vor > 0.3 ? RENNEN : LAUF;
  const tvx = wx * ziel, tvy = wy * ziel;
  const b = (k.amBoden ? BESCHL : BESCHL * 0.25) * dt;
  const dvx = tvx - k.vx, dvy = tvy - k.vy, dl = Math.hypot(dvx, dvy);
  if (dl <= b) { k.vx = tvx; k.vy = tvy; } else { k.vx += (dvx / dl) * b; k.vy += (dvy / dl) * b; }
  const vorher = { x: k.x, y: k.y };
  welt.schieben(k, k.vx * dt, k.vy * dt, RADIUS, k.z, team);
  // tatsächliche Geschwindigkeit nach dem Rutschen an Wänden
  if (dt > 0) { k.vx = (k.x - vorher.x) / dt; k.vy = (k.y - vorher.y) / dt; }
  if (a.springen && k.amBoden) { k.vz = SPRUNG; k.amBoden = false; }
  k.vz -= SCHWERE * dt;
  k.z += k.vz * dt;
  const boden = hoehe(k.x, k.y);
  if (k.z <= boden) { k.z = boden; k.vz = 0; k.amBoden = true; }
  else if (k.z - boden > 0.05 && k.vz <= 0 && k.amBoden) {
    // Treppen/Bordsteine runter: am Boden kleben, wenn es nur wenig ist
    if (k.z - boden < 0.6) k.z = boden; else k.amBoden = false;
  }
}
