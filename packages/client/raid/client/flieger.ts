// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/flieger.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Flieger zum Absprung (21.12.): zeichnet die Maschine auf ihrer Linie (gemeinsam/flug.ts). Wer drin sitzt, sieht sie an seiner eigenen
// vorhergesagten Lage; wer draußen ist (Lobby vorbei, schon gesprungen), an der Rundenzeit. Modell = Transportflugzeug vom Versorgungsabwurf.
// 23.12.: Propeller und Positionslichter drehen/blinken im Shader (abwurf.ts zählt deren Uhr) – hier nichts mehr je Bild.
import * as THREE from 'three';
import { flugLage, type Flug } from '../../../raid-kern/src/flug.ts';

export class Flieger {
  readonly gruppe = new THREE.Group();
  private uhr = -1; private t = 0;
  /** laufende Rundenzeit, zwischen zwei Ständen weitergezählt; -1 = kein Flieger am Himmel */
  get zeit() { return this.uhr; }
  constructor(private flug: Flug) { this.gruppe.visible = false; }
  modell(o: THREE.Object3D) { this.gruppe.add(o); }

  zeichnen(dt: number, rundenZeit: number, sitz: { x: number; y: number; z: number } | null) {
    const f = this.flug;
    this.t += dt;
    if (!sitz && (rundenZeit <= 0 || rundenZeit > f.zu + 9)) { this.uhr = -1; this.gruppe.visible = false; return; }
    // Stände kommen 10–30-mal je Sekunde: weich nachziehen, bei großem Sprung setzen
    this.uhr = Math.abs(this.uhr - rundenZeit) > 1 ? rundenZeit : this.uhr + dt + (rundenZeit - this.uhr) * Math.min(1, dt * 2);
    const l = sitz ?? { ...flugLage(f, this.uhr), z: f.z };
    this.gruppe.visible = true;
    this.gruppe.position.set(l.x, l.z + Math.sin(this.t * 0.9) * 0.4, -l.y);
    this.gruppe.rotation.set(0, Math.atan2(f.dx, -f.dy) + Math.PI, Math.sin(this.t * 0.7) * 0.03);
  }
}
