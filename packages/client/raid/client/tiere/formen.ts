// Alle Tierformen mit naher und ferner Fassung.
import type * as THREE from 'three';
import { KACHEL } from './fell.ts';
import { falter } from './falterform.ts';
import { MAUS_HUEFTE, zombieMaus } from './mausform.ts';
import { KRAEHE, SPATZ, TAUBE, vogel } from './vogelform.ts';

export interface Form { nah: THREE.BufferGeometry; fern: THREE.BufferGeometry; /** ganz grob, für weit weg und als Schatten */ weit: THREE.BufferGeometry; huefte: number; kachel: number }
export type Art = 'taube' | 'maus' | 'kraehe' | 'spatz' | 'falter';
export function formen(): Record<Art, Form> {
  const f = falter();
  return {
    taube: { nah: vogel(TAUBE, 2), fern: vogel(TAUBE, 1), weit: vogel(TAUBE, 0), huefte: TAUBE.huefte[1] / 100, kachel: KACHEL.taubeBlau },
    maus: { nah: zombieMaus(1), fern: zombieMaus(0), weit: zombieMaus(0), huefte: MAUS_HUEFTE, kachel: KACHEL.maus },
    kraehe: { nah: vogel(KRAEHE, 2), fern: vogel(KRAEHE, 1), weit: vogel(KRAEHE, 0), huefte: KRAEHE.huefte[1] / 100, kachel: KACHEL.kraehe },
    spatz: { nah: vogel(SPATZ, 1), fern: vogel(SPATZ, 0), weit: vogel(SPATZ, 0), huefte: SPATZ.huefte[1] / 100, kachel: KACHEL.spatz },
    falter: { nah: f, fern: f, weit: f, huefte: 0.002, kachel: KACHEL.falter },
  };
}
