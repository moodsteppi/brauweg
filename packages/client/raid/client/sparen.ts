// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/sparen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
import type { Object3D } from 'three';
/** 23.12. (`objektzahl.cjs`: 3.077 Objekte je Bild, davon rund 1.000 unsichtbar): three rechnet auch verborgene Teilbäume jedes Bild durch.
 *  Diese hier ruhen, solange sie unsichtbar sind; beim Einblenden erneuert three sie im selben Bild (matrixAutoUpdate erzwingt es nach unten). */
export function ruhtUnsichtbar<T extends Object3D>(o: T): T {
  const alt = o.updateMatrixWorld;
  o.updateMatrixWorld = function (erzwingen?: boolean) { if (this.visible || erzwingen) alt.call(this, erzwingen); };
  return o;
}
