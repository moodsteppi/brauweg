/**
 * Die Schwungpose darf sich nicht aufsummieren (Robin, 29.11.2026: beim
 * Aufladen „dreht sich die ganze Zeit und gibt seinen Schläger aus der
 * Hand"). Der Mischer von three schreibt einen Knochen nur, wenn sich sein
 * Clip-Wert ändert — hier steht er ganz still, wie ein Stand-Clip, der die
 * Hüfte nicht bewegt.
 */
import { Bone, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { knochenVon, ruhelage, schwinge } from './GolfPinguin';

function skelett(): Bone {
  const wurzel = new Bone();
  const huefte = new Bone();
  huefte.name = 'hips';
  const ruecken = new Bone();
  ruecken.name = 'spine';
  ruecken.position.y = 0.4;
  const kopf = new Bone();
  kopf.name = 'head';
  kopf.position.y = 0.4;
  const flosse = new Bone();
  flosse.name = 'flipperR';
  flosse.position.set(0.2, 0.3, 0);
  wurzel.add(huefte);
  huefte.add(ruecken);
  ruecken.add(kopf);
  ruecken.add(flosse);
  return wurzel;
}

describe('Golf-Pinguin: Schwungpose', () => {
  it('bleibt beim gehaltenen Aufladen stehen, statt sich je Bild weiterzudrehen', () => {
    const figur = skelett();
    const k = knochenVon(figur);
    const griff = new Vector3(-0.3, 0.9, 0.5);
    const posen: number[][] = [];
    for (let bild = 0; bild < 30; bild += 1) {
      ruhelage(k);
      // (hier liefe mixer.update — er schreibt nichts, der Clip steht still)
      schwinge(k, -0.8, griff);
      posen.push([...k.ruecken!.quaternion.toArray(), ...k.flossen[0]!.quaternion.toArray()]);
    }
    for (const pose of posen) {
      pose.forEach((wert, i) => expect(wert).toBeCloseTo(posen[0]![i]!, 9));
    }
  });

  it('kehrt nach dem Schwung in die Ruhe zurück', () => {
    const figur = skelett();
    const k = knochenVon(figur);
    const ruhe = k.huefte!.quaternion.clone();
    ruhelage(k);
    schwinge(k, -1.2, new Vector3(-0.3, 1.4, 0.5));
    expect(k.huefte!.quaternion.angleTo(ruhe)).toBeGreaterThan(0.1);
    ruhelage(k);
    schwinge(k, 0, new Vector3(-0.3, 0.9, 0.5));
    expect(k.huefte!.quaternion.angleTo(ruhe)).toBeCloseTo(0, 9);
  });
});
