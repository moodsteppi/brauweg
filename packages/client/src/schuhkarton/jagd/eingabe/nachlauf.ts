/**
 * Die Figur läuft dem Finger nach, so wie die Hand des Alien. Reine Rechnung: Wo der Finger im Haus hinzeigt, sagt die Szene.
 *
 * Solange er liegt, läuft sie zu ihm hin, und weil die Kamera mitfährt, hört sie damit nicht auf. Hebt er ab, steht sie sofort: Sonst wäre
 * niemand rechtzeitig still, wenn das Alien horcht. Nur ein kurzer Tipp schickt sie allein los, und dann bis zu dieser Stelle.
 */
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { LEISE, SCHLEICHEN } from './stick';

/**
 * Worauf ein Finger zeigt. `weit`: so weit neben den Füßen der Figur, auf dem Bildschirm gemessen, in Metern am Ort der Figur. Nicht am Boden
 * gemessen: Den sieht man flach von hinten, dort wären zwei Meter nach vorn kaum ein Fingerbreit und zwei zur Seite das halbe Bild.
 */
export interface Fingerzeig { boden: Punkt; weit: number }

/** Bis hierhin steht sie, bis hierhin schleicht sie, und ab dort rennt sie. */
const STEHT = 0.27, SCHLEICHT = 0.75, RENNT = 1.1;
export function lauftempo(weit: number): number {
  if (weit < STEHT) return 0;
  if (weit <= SCHLEICHT) return SCHLEICHEN;
  return Math.min(1, LEISE + ((1 - LEISE) * (weit - SCHLEICHT)) / (RENNT - SCHLEICHT));
}
/** So nah am Ziel (m) ist sie da. */
const DA = 0.3;
/** Kommt sie so lange (s) nicht wenigstens so viel (m) näher, steht etwas im Weg, und sie lässt es. */
const STOCKT = 0.4, NAEHER = 0.12;

export class Nachlauf {
  private hin: (Punkt & { tempo: number; bisher: number; seit: number }) | null = null;
  private zeigt: (Punkt & { leise: boolean }) | null = null;

  /** Wohin sie gerade läuft, für den Ring am Boden. */
  get ziel(): (Punkt & { leise: boolean }) | null { return this.zeigt; }
  halt(): void { this.hin = this.zeigt = null; }
  /** Getippt. Direkt auf die Figur heißt stehen bleiben. */
  geheZu({ boden, weit }: Fingerzeig): void {
    const tempo = lauftempo(weit);
    this.hin = tempo > 0 ? { ...boden, tempo, bisher: Infinity, seit: 0 } : null;
  }

  /** Einmal je Schritt der Figur, `dt` lang. Länge höchstens 1. `langsam`: Umschalt ist gedrückt. */
  richtung(figur: Punkt, finger: Fingerzeig | null, langsam = false, dt = DT): Punkt {
    if (finger) this.hin = null;
    const h = this.hin, nach = finger?.boden ?? h, tempo = finger ? lauftempo(finger.weit) : h?.tempo ?? 0;
    const dx = nach ? nach.x - figur.x : 0, dz = nach ? nach.z - figur.z : 0, d = Math.hypot(dx, dz);
    if (h && nach === h) {
      if (d < h.bisher - NAEHER) Object.assign(h, { bisher: d, seit: 0 }); else h.seit += dt;
      if (d < DA || h.seit > STOCKT) this.hin = null;
    }
    if (!nach || tempo === 0 || d < 1e-3 || (h && !this.hin)) { this.zeigt = null; return { x: 0, z: 0 }; }
    const t = langsam ? Math.min(tempo, SCHLEICHEN) : tempo;
    this.zeigt = { x: nach.x, z: nach.z, leise: t < LEISE };
    return { x: (dx / d) * t, z: (dz / d) * t };
  }
}
