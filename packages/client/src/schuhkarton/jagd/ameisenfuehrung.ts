/**
 * Verbindet Ameisenstadt, Ameisenstraße und ihren Klang mit der Szene: wer gerade da ist, wo die Kamera steht, und was sie aufschreckt. Kein Bild, keine Regel: Für den Kern
 * gibt es keine Ameisen, und dem Alien verraten sie nichts, weil sie auf seinem Gerät keine Menschen kennen.
 */
import type { Camera } from 'three';

import { HARZBODEN, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { EreignisSicht, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Ameisenklang } from './klang/ameisenklang';
import type { Klangmelder } from './klang';
import type { Ameisenmodell } from './modelle/wildgarten';

/** Schlägt das Alien näher als so (m, von der Mitte) an den Baum, bebt die ganze Stadt. */
const SCHLAGNAH = RIESENBAUM.wurzel + 1.6;
const vomBaum = (p: { x: number; z: number }): number => Math.hypot(p.x - RIESENBAUM.x, p.z - RIESENBAUM.z);

export class Ameisenfuehrung {
  private readonly klang: Ameisenklang;
  constructor(private readonly modell: Ameisenmodell, klinge: Klangmelder) { this.klang = new Ameisenklang(klinge); }

  /** Je Bild. `menschen`: alle, die dieses Gerät zeigt, wie sie im Bild stehen; leer fürs Alien. `null`: Von hier ist nichts zu sehen. */
  stelle(b: { zeit: number; startwert: number; kamera: Camera; eigen: Punkt3 | null; menschen: readonly Punkt3[] } | null, dt: number): void {
    this.modell.stadt.stelle(b && { ...b, figur: b.eigen }, dt);
    this.modell.strassen.stelle(b, dt);
    this.klang.stelle(dt, this.modell.stadt.unruhe(), b?.eigen ?? null);
  }
  /** Was sie aufschreckt: jemand landet auf dem Harz, oder die Faust trifft den Baum. `zeit` ist Spielzeit. */
  ereignis(e: EreignisSicht, zeit: number): void {
    if ((e.art === 'landung' && vomBaum(e) < HARZBODEN.r + 0.3 && Math.abs(e.y) < 0.6) || (e.art === 'schlag' && vomBaum(e) < SCHLAGNAH)) this.modell.stadt.erschrecke({ x: e.x, y: e.y, z: e.z }, zeit);
  }
}
