/** Die Figurenwache blendet aus, was hinter einer Mauer steht, und sonst nichts. */
import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';

import { Figurenwache, umFuesse } from './figurenwache';
import { auskunft } from './modelle/raumblick';

/** Im Schlafzimmer, mit Blick nach Osten auf die Mauer zum Flur, an einer Stelle ohne Tür. */
function wache(x: number, y: number): boolean {
  const kamera = new PerspectiveCamera(80, 844 / 390, 0.12, 460);
  kamera.position.set(26, 2.4, 19);
  kamera.lookAt(MAUER.x, 7, 19);
  kamera.updateMatrixWorld();
  auskunft(kamera).weg = 0;
  const figur = new Object3D(), netz = new Object3D();
  figur.position.set(x, y, 19);
  figur.updateMatrixWorld();
  new Figurenwache(() => [{ netze: [netz], da: umFuesse(figur, 0, 2) }]).update(kamera);
  return netz.visible;
}

describe('Die Figurenwache', () => {
  it('hinter der Mauer aus, davor an', () => {
    expect(wache(MAUER.x + 2.5, 1.5)).toBe(false);
    expect(wache(MAUER.x - 4, 1.5)).toBe(true);
  });
  it('wer dahinter über die Mauer hinausragt, bleibt an', () => {
    expect(wache(MAUER.x + 2.5, MAUER.hoehe - 1)).toBe(true);
  });
});
