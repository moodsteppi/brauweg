// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/bewegung.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Laufen, Rennen, Springen: gleiche Rechnung auf Client (Vorhersage) und Server.
import type { Grundrisse } from './kollision.js';

export const LAUF = 4.2, RENNEN = 6.8, SPRUNG = 5.2, SCHWERE = 16, RADIUS = 0.38, BESCHL = 30;

export interface Koerper { x: number; y: number; z: number; vx: number; vy: number; vz: number; blick: number; amBoden: boolean }
export interface Absicht {
  /** gewünschte Richtung relativ zum Blick: vor (+1) / zurück, rechts (+1) / links */
  vor: number; seit: number; rennen: boolean; springen: boolean; blick: number;
}

export const neuerKoerper = (x: number, y: number, z: number): Koerper => ({ x, y, z, vx: 0, vy: 0, vz: 0, blick: 0, amBoden: true });

export function bewegen(k: Koerper, a: Absicht, dt: number, welt: Grundrisse, hoehe: (x: number, y: number) => number, team = -1) {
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
