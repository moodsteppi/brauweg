/**
 * Damit nichts springt: Wechselt etwas Gezeigtes seine Vorgabe, etwa die Hand von der Stelle des Schlags zurück zum Finger, gleitet es in einem Zug hinüber. Sein Tempo
 * ändert sich dabei stetig, und über das Ziel schießt es nicht hinaus, auch wenn das inzwischen weiterläuft. Nur Rechnen.
 */
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

/** So lange dauert ein Übergang, Sekunden. */
export const GLEITZEIT = 0.22;

/**
 * Folgt seiner Vorgabe genau und legt nur beim Wechsel (`quelle` ist eine andere als im letzten Bild) den Rest des Wegs darüber: Der verschwindet als Polynom
 * fünften Grades, mit Ort und Tempo, wie sie eben zu sehen waren, am Anfang und nichts davon am Ende.
 */
export class Gleiter {
  private ort: Punkt | null = null;
  private v: Punkt = { x: 0, z: 0 };
  private quelle = '';
  private vorgabe: Punkt = { x: 0, z: 0 };
  /** Rest von Ort und Tempo beim Wechsel; `offen`: Das Tempo der neuen Vorgabe zeigt erst das nächste Bild. */
  private rest: { e: Punkt; v: Punkt; t: number; dauer: number; offen: boolean } | null = null;

  /** Das nächste Bild stellt sofort hin. */
  neu(): void { this.ort = this.rest = null; this.v = { x: 0, z: 0 }; }

  bild(soll: Punkt, quelle: string, dt: number, dauer = GLEITZEIT): Punkt {
    const war = this.ort;
    if (!war) { this.quelle = quelle; this.vorgabe = { x: soll.x, z: soll.z }; return this.ort = { x: soll.x, z: soll.z }; }
    if (dt <= 0) return war;
    if (quelle !== this.quelle) {
      this.quelle = quelle;
      const ort = { x: war.x + this.v.x * dt, z: war.z + this.v.z * dt };
      this.rest = { e: { x: ort.x - soll.x, z: ort.z - soll.z }, v: { x: 0, z: 0 }, t: 0, dauer, offen: true };
      this.vorgabe = { x: soll.x, z: soll.z };
      return this.ort = ort;
    }
    const r = this.rest;
    let x = soll.x, z = soll.z;
    if (r) {
      if (r.offen) { r.offen = false; r.v = { x: this.v.x - (soll.x - this.vorgabe.x) / dt, z: this.v.z - (soll.z - this.vorgabe.z) / dt }; }
      r.t += dt;
      const s = r.t / r.dauer;
      if (s >= 1) this.rest = null;
      else {
        const h = 1 - s ** 3 * (10 - 15 * s + 6 * s * s), g = s * (1 - s) ** 3 * (1 + 3 * s) * r.dauer;
        x += r.e.x * h + r.v.x * g;
        z += r.e.z * h + r.v.z * g;
      }
    }
    this.vorgabe = { x: soll.x, z: soll.z };
    this.v = { x: (x - war.x) / dt, z: (z - war.z) / dt };
    return this.ort = { x, z };
  }
}

/** Eine Zahl, die ihrem Ziel ohne Ruck folgt und ohne Überschwingen ankommt: für Höhen und Größen, die sich auf einen Schlag ändern. `straff` je Sekunde. */
export class Feder {
  private v = 0;
  wert: number | null = null;
  neu(): void { this.wert = null; this.v = 0; }
  bild(ziel: number, dt: number, straff: number): number {
    if (this.wert === null) return this.wert = ziel;
    // Kritisch gedämpft und für jedes `dt` genau gelöst; Schritt für Schritt schaukelte sie sich bei wenig Bildern auf.
    const d = this.wert - ziel, k = (this.v + straff * d) * dt, f = Math.exp(-straff * dt);
    this.v = (this.v - straff * k) * f;
    return this.wert = ziel + (d + k) * f;
  }
}
