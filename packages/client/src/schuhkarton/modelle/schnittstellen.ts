/**
 * Was jedes Modell kann. Welche Datei eines liefert, steht allein in jagd/modelle/auswahl.ts.
 *
 * Für alle gilt: 1 Einheit = 1 m, y nach oben, Maße aus jagd/arena.ts und jagd/werte.ts im Kern.
 * `aktualisieren` läuft in jedem Bild mit dt in Sekunden. `entsorgen` gibt Geometrien, Materialien und
 * Texturen frei; aus der Szene nimmt der Aufrufer die Gruppe selbst.
 *
 * Funktionen stehen als Felder und nicht als Methoden hier: Nur dann meldet tsc ein Modell, das zum
 * Beispiel `null` nicht annimmt.
 */
import type { Object3D } from 'three';

export type Guete = 'hoch' | 'niedrig';
export interface Bauart { guete: Guete }

export interface Modell {
  gruppe: Object3D;
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
}
