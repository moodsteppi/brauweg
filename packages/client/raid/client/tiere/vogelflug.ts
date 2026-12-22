// Gemeinsames für alle Vögel: Flugsteuerung und das Eintragen in die Instanzpuffer.
import type { UmweltBild } from '../umwelt/typen.ts';
import type { Bodenflecken } from './bodenflecken.ts';
import type { Form } from './formen.ts';
import type { Tiergruppe } from './tiermaterial.ts';
import { hin, winkel } from './umgebung.ts';

export interface Flieger { x: number; y: number; h: number; kurs: number; vx: number; vy: number; vh: number; art: number; gross: number; phase: number; schritt: number; neig: number; roll: number; kopf: number; dreh: number; dick: number; auf: number; schlag: number; staerke: number; ab: number; saat: number }
export const flieger = (x: number, y: number, h: number, kurs: number, art: number, saat: number): Flieger => ({ x, y, h, kurs, vx: 0, vy: 0, vh: 0, art, gross: 1, phase: saat, schritt: 0, neig: 0, roll: 0, kopf: 0, dreh: 0, dick: 0, auf: 0, schlag: saat * 7, staerke: 1, ab: 0, saat });

/** Schläge je Sekunde beim Steigen und beim Reisen, Anteil des Gleitens 0…1, größte Kurvenrate, Steigen in m/s */
export interface Flugart { steig: number; reise: number; gleiten: number; wende: number; hoch: number }

/** auf (zx, zy, zh) zufliegen; nah 0…1 = Landeanflug: aufrichten, Schwanz spreizen, rütteln */
export function steuern(q: Flieger, zx: number, zy: number, zh: number, tempo: number, nah: number, dt: number, uhr: number, f: Flugart, boden: number) {
  const dx = zx - q.x, dy = zy - q.y, l = Math.hypot(dx, dy) || 1, a = Math.min(1, dt * (nah > 0 ? 7 : 2.6)), hoch = Math.max(-f.hoch * 0.8, Math.min(f.hoch, (zh - q.h) * 1.4));
  q.vx += ((dx / l) * tempo - q.vx) * a; q.vy += ((dy / l) * tempo - q.vy) * a; q.vh += (hoch - q.vh) * Math.min(1, dt * 4);
  q.x += q.vx * dt; q.y += q.vy * dt; q.h = Math.max(boden, q.h + q.vh * dt);
  const v = Math.hypot(q.vx, q.vy), alt = q.kurs; if (v > 0.4) q.kurs += Math.max(-f.wende * dt, Math.min(f.wende * dt, winkel(Math.atan2(q.vy, q.vx) - q.kurs)));
  const kurve = dt > 0 ? winkel(q.kurs - alt) / dt : 0; q.roll = hin(q.roll, Math.max(-0.9, Math.min(0.9, -kurve * 0.32)), dt * 6);
  q.neig = hin(q.neig, -0.3 + Math.max(-0.3, Math.min(0.55, q.vh * 0.11)) * (v < 4 ? 1.2 : 0.7) + nah * 0.75, dt * 6); q.kopf = hin(q.kopf, -0.75, dt * 6); q.dreh = q.dick = q.schritt = 0;
  const steigt = q.vh > 1.2 || nah > 0, gleitet = q.vh < 0.6 && nah === 0 && Math.sin(uhr * 1.1 + q.saat * 30) > 1 - 2 * f.gleiten;
  q.auf = Math.min(1, q.auf + dt * 7); q.staerke = hin(q.staerke, gleitet ? 0.06 : steigt ? 1.15 : 0.8, dt * 6); q.schlag += dt * (steigt ? f.steig : f.reise); q.ab = nah;
}
/** Flügel wieder anlegen, Haltung am Boden oder auf dem Sitz annähern */
export function haltung(q: Flieger, dt: number, kopf: number, neig: number, dick: number, schritt: number, dreh: number, rasch = 9) {
  q.auf = Math.max(0, q.auf - dt * 5); q.roll = hin(q.roll, 0, dt * 8); q.ab = 0;
  q.kopf = hin(q.kopf, kopf, dt * rasch); q.neig = hin(q.neig, neig, dt * rasch); q.dick = hin(q.dick, dick, dt * 3); q.schritt = hin(q.schritt, schritt, dt * 12); q.dreh = hin(q.dreh, dreh, dt * 14);
}

/** grob im Bild? Pyramide um die Blickrichtung mit Zugabe r */
export function sichtbar(b: UmweltBild, x: number, y: number, h: number, r: number): boolean {
  const m = b.kamera.matrixWorldInverse.elements, z = -(m[2] * x + m[6] * h - m[10] * y + m[14]); if (z < -r) return false;
  const p = b.kamera.projectionMatrix.elements, sx = m[0] * x + m[4] * h - m[8] * y + m[12], sy = m[1] * x + m[5] * h - m[9] * y + m[13];
  return Math.abs(sx * p[0]) < z + r * p[0] * 1.6 + 0.6 && Math.abs(sy * p[5]) < z + r * p[5] * 1.6 + 0.6;
}

/** Tier in nahe oder ferne Gruppe eintragen; schatten = Gruppe, deren Schattennetz benutzt wird (alle Vögel teilen sich das der Taube) */
export function eintragen(q: Flieger, form: Form, bild: Tiergruppe, b: UmweltBild, weit: number, nahBis: number, fernBis: number, boden: number, schatten: Tiergruppe | null, schattenGross = 1, flecken: Bodenflecken | null = null) {
  const e = Math.hypot(q.x - b.kx, q.y - b.ky, q.h - b.kh); if (e > weit || (e > 3 && !sichtbar(b, q.x, q.y, q.h, 0.7))) return;
  const s = q.gross, sitz = form.huefte * s, w = q.schlag * 6.2831853, y = q.h + sitz - q.dick * 0.35 * sitz * (1 - q.auf), arm = q.auf * (0.16 + Math.sin(w) * 0.95 * q.staerke), hand = q.auf * (Math.sin(w - 1.15) * 0.75 * q.staerke - 0.06);
  if (flecken && e < 26 && q.h - boden < 0.25) flecken.setzen(q.x, q.y, boden, q.kurs, sitz * 3.2, sitz * 1.7);
  for (let i = 0; i < 2; i++) {
    if (i && (!schatten || e > 32)) return; const p = i ? schatten!.platz('schatten') : bild.platz(e < nahBis ? 'nah' : e < fernBis ? 'fern' : 'weit'); if (!p) continue; const { a, o } = p;
    a[o] = q.x; a[o + 1] = y; a[o + 2] = -q.y; a[o + 3] = q.kurs; a[o + 4] = q.neig; a[o + 5] = q.roll; a[o + 6] = i ? s * schattenGross : s; a[o + 7] = q.art; a[o + 8] = q.phase % 64; a[o + 9] = q.schritt; a[o + 10] = q.kopf; a[o + 11] = q.dreh;
    a[o + 12] = q.auf; a[o + 13] = arm; a[o + 14] = hand; a[o + 15] = q.auf * (0.25 + q.ab * 0.75); a[o + 16] = boden; a[o + 17] = a[o + 18] = 0; a[o + 19] = q.dick;
  }
}
