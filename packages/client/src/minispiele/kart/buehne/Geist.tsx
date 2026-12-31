/**
 * Der Geist im Zeitfahren (geist.ts): dasselbe Kart wie das eigene, aber durchsichtig eisblau und ohne Schatten
 * oder Funken. Er fährt die Bestzeit nach, so wie sie aufgenommen wurde, und verschwindet im Ziel.
 */

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, type Group, type Mesh, MeshStandardMaterial } from 'three';

import { geistLage } from '../geist';
import type { Rennen } from '../rennen';
import { MASS } from './abend';
import { useKartVorlage } from './Karts';

export function Geist({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const vorlage = useKartVorlage();
  const stoff = useMemo(
    () =>
      new MeshStandardMaterial({
        color: '#bdefff',
        emissive: '#59c8ff',
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      }),
    [],
  );
  const modell = useMemo(() => {
    if (!vorlage) return null;
    const w = vorlage.clone(true);
    w.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.material = stoff;
      m.castShadow = false;
      m.receiveShadow = false;
    });
    return w;
  }, [vorlage, stoff]);
  const g = useRef<Group>(null);
  const ort = useMemo(() => ({ x: 0, y: 0, z: 0, rich: 0 }), []);
  useFrame(({ clock }) => {
    const k = g.current;
    if (!k) return;
    const r = rennen.current;
    const da = !!r.geist && geistLage(r.geist, Math.max(0, r.zeit), ort);
    k.visible = da;
    if (!da) return;
    k.position.set(ort.x, ort.y, ort.z);
    k.rotation.set(0, -ort.rich, 0);
    k.scale.setScalar(MASS);
    // Leichtes Flimmern, damit man ihn nicht für einen Gegner hält.
    stoff.opacity = 0.32 + Math.sin(clock.elapsedTime * 6) * 0.06;
  });
  return (
    <group ref={g} visible={false}>
      {modell && <primitive object={modell} />}
      {/* Ein Schemen von Fahrer: genug, um ihn als Bro zu lesen, ohne die schwere Figur zweimal zu laden. */}
      <mesh position={[-0.3, 1.05, 0]} scale={[0.55, 0.75, 0.55]}>
        <sphereGeometry args={[0.7, 16, 12]} />
        <meshBasicMaterial color="#9fe4ff" transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}
