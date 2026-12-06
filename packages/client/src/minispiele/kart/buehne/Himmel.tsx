/**
 * Himmel und Wolken der Kart-Bühne: das Panorama des Golf-Kurses als
 * Zylinder um die Streckenmitte, dazu ein paar gemalte Wolken — im
 * Hochformat sieht man viel Himmel.
 */

import { useEffect, useMemo, useState } from 'react';
import { BackSide, MirroredRepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from 'three';

import { BILDER, useGemalt } from '../../golf/neu/stoffe';
import { KURS, zufall } from './gemeinsam';

export function Himmel({ mitte }: { mitte: [number, number] }): React.JSX.Element {
  const [bilder, setBilder] = useState<Texture[]>([]);
  useEffect(() => {
    let weg = false;
    const geladen: Texture[] = [];
    void Promise.all(
      KURS.panorama.streifen.map(
        (name) =>
          new Promise<Texture | null>((fertig) => {
            new TextureLoader().load(`${BILDER}/${name}.webp`, fertig, undefined, () => fertig(null));
          }),
      ),
    ).then((liste) => {
      for (const t of liste) {
        if (!t) continue;
        t.colorSpace = SRGBColorSpace;
        // Wie bei Golf: jeder Streifen zweimal gespiegelt auf seinem Bogen, keine Naht.
        t.wrapS = MirroredRepeatWrapping;
        t.repeat.set(2, 1);
        geladen.push(t);
      }
      if (weg) geladen.forEach((t) => t.dispose());
      else setBilder(geladen);
    });
    return () => {
      weg = true;
      geladen.forEach((t) => t.dispose());
    };
  }, []);
  const R = 360;
  const teil = (2 * Math.PI) / Math.max(1, bilder.length);
  // Die Streifen sind 3378 × 639: auf ihrem Bogen bleibt das Seitenverhältnis gewahrt.
  const hoch = (R * teil) / 2 / (3378 / 639);
  return (
    <group position={[mitte[0], 0, mitte[1]]}>
      {bilder.map((t, nr) => (
        <mesh key={nr} position={[0, hoch / 2 - hoch * 0.12, 0]}>
          <cylinderGeometry args={[R, R, hoch, 64, 1, true, nr * teil, teil]} />
          <meshBasicMaterial map={t} side={BackSide} fog={false} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Ein paar gemalte Wolken über dem Panorama — im Hochformat sieht man viel Himmel. */
export function Wolken({ mitte }: { mitte: [number, number] }): React.JSX.Element {
  const bild = useGemalt(256, 128, (g) => {
    const ballen: [number, number, number][] = [
      [70, 78, 42],
      [118, 60, 52],
      [170, 76, 44],
      [96, 88, 36],
      [146, 90, 38],
    ];
    for (const [x, y, r] of ballen) {
      const v = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      v.addColorStop(0, 'rgba(255,255,255,0.95)');
      v.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = v;
      g.fillRect(0, 0, 256, 128);
    }
  });
  const lage = useMemo(() => {
    const r = zufall(77);
    return Array.from({ length: 14 }, (_, i) => {
      const w = (i / 14) * Math.PI * 2 + r() * 0.3;
      const d = 230 + r() * 70;
      return { x: mitte[0] + Math.cos(w) * d, z: mitte[1] + Math.sin(w) * d, y: 70 + r() * 60, g: 70 + r() * 50 };
    });
  }, [mitte]);
  return (
    <group>
      {lage.map((l, i) => (
        <sprite key={i} position={[l.x, l.y, l.z]} scale={[l.g, l.g * 0.5, 1]}>
          <spriteMaterial map={bild} transparent depthWrite={false} fog={false} opacity={0.9} />
        </sprite>
      ))}
    </group>
  );
}
