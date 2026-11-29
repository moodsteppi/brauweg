/**
 * Kameraführung: Blickziel auf dem Boden, Drehung um die Hochachse, Abstand.
 * Die Neigung folgt dem Abstand (nah flach wie im Diorama, fern steil wie
 * auf einer Karte). Alles Ziehen und Zoomen setzt nur das Ziel; die Kamera
 * zieht weich nach. `fliegeZu` fliegt langsamer, mit leichtem Bogen nach oben.
 */

import * as THREE from 'three';

export interface Blick {
  x: number;
  z: number;
  /** Drehung um die Hochachse; 0 = Kamera steht südlich (+Z) und blickt nach Norden. */
  dreh: number;
  abstand: number;
}

export const FOV = 34;
export const ABSTAND_MIN = 5.5;
export const ABSTAND_MAX = 240;

/** Neigung (Höhenwinkel) je Abstand: nah 30°, im Spiel um 40°, fern 62°, ganz draußen bis 72°. */
export function neigung(abstand: number): number {
  const t = THREE.MathUtils.clamp((abstand - ABSTAND_MIN) / (95 - ABSTAND_MIN), 0, 1);
  const s = t * t * (3 - 2 * t);
  const fern = THREE.MathUtils.clamp((abstand - 95) / 140, 0, 1);
  return THREE.MathUtils.degToRad(30 + s * 32 + fern * 10);
}

export class Kamerafuehrung {
  ziel: Blick;
  glatt: Blick;
  /** Höhe des Bodens am Blickziel (weich). */
  bodenHoehe = 0.4;
  private flug = 0;
  private flugStart: Blick | null = null;
  private flugDauer = 1;
  breite: number;
  hoehe: number;

  constructor(start: Blick, breite: number, hoehe: number) {
    this.breite = breite;
    this.hoehe = hoehe;
    this.ziel = { ...start };
    this.glatt = { ...start };
  }

  begrenze(): void {
    const r = 6;
    const z = this.ziel;
    z.x = THREE.MathUtils.clamp(z.x, r, this.breite - r);
    z.z = THREE.MathUtils.clamp(z.z, r, this.hoehe - r);
    z.abstand = THREE.MathUtils.clamp(z.abstand, ABSTAND_MIN, ABSTAND_MAX);
  }

  /** Bildschirmpixel → Weltverschiebung am Blickziel. */
  verschiebe(dxPx: number, dyPx: number, hoehePx: number): void {
    this.flug = 0;
    const b = this.ziel;
    const k = (b.abstand * 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / Math.max(1, hoehePx);
    const ky = k / Math.sin(neigung(b.abstand));
    const rx = Math.cos(b.dreh);
    const rz = -Math.sin(b.dreh);
    const fx = -Math.sin(b.dreh);
    const fz = -Math.cos(b.dreh);
    b.x += -rx * dxPx * k + fx * dyPx * ky;
    b.z += -rz * dxPx * k + fz * dyPx * ky;
    this.begrenze();
  }

  /** Zoomen um einen Weltpunkt (Finger- oder Mausmitte), damit er unter dem Finger bleibt. */
  zoome(faktor: number, um?: { x: number; z: number }): void {
    this.flug = 0;
    const b = this.ziel;
    const alt = b.abstand;
    b.abstand = THREE.MathUtils.clamp(b.abstand * faktor, ABSTAND_MIN, ABSTAND_MAX);
    const f = b.abstand / alt;
    if (um) {
      b.x = um.x + (b.x - um.x) * f;
      b.z = um.z + (b.z - um.z) * f;
    }
    this.begrenze();
  }

  drehe(d: number): void {
    this.flug = 0;
    this.ziel.dreh += d;
  }

  fliegeZu(x: number, z: number, abstand?: number): void {
    this.flugStart = { ...this.glatt };
    this.ziel.x = x;
    this.ziel.z = z;
    if (abstand !== undefined) this.ziel.abstand = abstand;
    this.begrenze();
    const weg = Math.hypot(x - this.glatt.x, z - this.glatt.z);
    this.flugDauer = THREE.MathUtils.clamp(0.6 + weg / 90, 0.7, 2.4);
    this.flug = 1e-6;
  }

  /** Schreibt Lage und Blick in die Kamera. `hoeheAn` liefert die Bodenhöhe. */
  anwenden(kamera: THREE.PerspectiveCamera, dt: number, hoeheAn: (x: number, z: number) => number): void {
    const z = this.ziel;
    const g = this.glatt;
    if (this.flug > 0 && this.flugStart) {
      this.flug = Math.min(1, this.flug + dt / this.flugDauer);
      const t = this.flug;
      const s = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const a = this.flugStart;
      g.x = a.x + (z.x - a.x) * s;
      g.z = a.z + (z.z - a.z) * s;
      const weg = Math.hypot(z.x - a.x, z.z - a.z);
      const bogen = Math.sin(t * Math.PI) * Math.min(60, weg * 0.35);
      g.abstand = a.abstand + (z.abstand - a.abstand) * s + bogen;
      g.dreh = a.dreh + (z.dreh - a.dreh) * s;
      if (this.flug >= 1) this.flug = 0;
    } else {
      const k = 1 - Math.exp(-dt * 12);
      g.x += (z.x - g.x) * k;
      g.z += (z.z - g.z) * k;
      g.dreh += (z.dreh - g.dreh) * k;
      g.abstand += (z.abstand - g.abstand) * (1 - Math.exp(-dt * 10));
    }
    const boden = Math.max(0, hoeheAn(g.x, g.z));
    this.bodenHoehe += (boden - this.bodenHoehe) * (1 - Math.exp(-dt * 4));
    const n = neigung(g.abstand);
    const y0 = this.bodenHoehe;
    kamera.position.set(g.x + Math.sin(g.dreh) * Math.cos(n) * g.abstand, y0 + Math.sin(n) * g.abstand, g.z + Math.cos(g.dreh) * Math.cos(n) * g.abstand);
    // Nie unter das Gelände tauchen.
    const unter = hoeheAn(kamera.position.x, kamera.position.z) + 1.2;
    if (kamera.position.y < unter) kamera.position.y = unter;
    kamera.lookAt(g.x, y0, g.z);
    kamera.updateMatrixWorld();
  }
}
