import type * as THREE from 'three';

import type { Qualitaet, WeltDaten } from './welt';

/** Was jedes Bühnenteil in jedem Bild bekommt. */
export interface Bild {
  zeit: number;
  dt: number;
  kamera: THREE.PerspectiveCamera;
  /** Sichtpyramide der Kamera, leicht geweitet (Schatten von knapp außerhalb). */
  frustum: THREE.Frustum;
  kameraPos: THREE.Vector3;
  /** Blickziel der Kamera auf dem Boden. */
  ziel: THREE.Vector3;
  abstand: number;
  qualitaet: Qualitaet;
  welt: WeltDaten;
}

export interface Teil {
  objekt: THREE.Object3D;
  aktualisiere(b: Bild): void;
  /**
   * Die Karte hat sich geändert: `felder` = geänderte Feldindizes oder null
   * (alles). `hoehen` sagt, ob dabei Eckhöhen anders geworden sind.
   */
  karteGeaendert?(w: WeltDaten, felder: number[] | null, hoehen: boolean): void;
  entsorge(): void;
}
