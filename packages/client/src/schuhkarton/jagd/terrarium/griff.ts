/**
 * Die eine Art, am Terrarium etwas zu führen: mit dem Finger wie auf einem Tastfeld, mit Pfeiltasten oder dem Stick. Der Finger verdeckt nichts, denn er muss nicht dort liegen, wo gearbeitet
 * wird: Es zählt nur, wie weit er sich bewegt.
 */
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Finger, Ort } from '../minispiele/Buehne';

/** So schnell kommt eine Taste auf Tempo und wieder herunter (je Sekunde). */
const ANLAUF = 9;

/** Führt eine Stelle. `ort` ist, wo sie gerade steht. */
export class Fuehrung {
  ort: Stelle;
  /** Der Finger liegt darauf, oder eine Taste ist unten. */
  haelt = false;
  private griff: { finger: Ort; ort: Stelle } | null = null;
  private tempo: Ort = { x: 0, y: 0 };
  readonly finger: Finger = {
    runter: (o) => { this.griff = { finger: o, ort: this.ort }; this.haelt = true; },
    zieht: (o) => { if (this.griff) this.ort = this.halte([this.griff.ort[0] + o.x - this.griff.finger.x, this.griff.ort[1] + o.y - this.griff.finger.y]); },
    hoch: () => { this.griff = null; this.haelt = false; },
  };
  /** `halte`: Weiter als hier kommt sie nie. */
  constructor(ort: Stelle, private readonly halte: (o: Stelle) => Stelle = (o) => o) { this.ort = [...ort]; }
  /** Es ging daneben: Der Finger muss neu aufsetzen, sonst risse er es gleich noch einmal mit. */
  setze(ort: Stelle): void { this.ort = [...ort]; this.griff = null; this.haelt = false; this.tempo = { x: 0, y: 0 }; }
  /** Ein Bild lang mit Tasten oder Stick. `schnell`: Einheiten je Sekunde bei vollem Ausschlag. */
  fahre(r: Ort, schnell: number, dt: number): void {
    const k = 1 - Math.exp(-ANLAUF * dt);
    this.tempo = { x: this.tempo.x + (r.x * schnell - this.tempo.x) * k, y: this.tempo.y + (r.y * schnell - this.tempo.y) * k };
    if (this.griff) return;
    this.haelt = r.x !== 0 || r.y !== 0;
    if (Math.hypot(this.tempo.x, this.tempo.y) < 0.5) return;
    this.ort = this.halte([this.ort[0] + this.tempo.x * dt, this.ort[1] + this.tempo.y * dt]);
  }
}
