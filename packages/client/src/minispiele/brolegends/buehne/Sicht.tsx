/**
 * BroLegends, Bühne: Sicht (Tom, 08.12.2026: „dass man Vision braucht").
 *
 * - **Nebel:** Der Boden liegt im Dunkeln, wo das eigene Team nichts sieht. Ein kleines Bild der ganzen Karte
 *   wird ein paarmal je Sekunde neu gemalt — dunkel, mit einem weichen Loch um jede Sichtquelle — und liegt als
 *   durchsichtige Fläche knapp über dem Boden.
 * - **Wachposten:** ein Pfahl mit leuchtendem Auge in Teamfarbe.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, type Group, LinearFilter, type Mesh, type MeshBasicMaterial } from 'three';

import { sichtquellen } from '../kern/blick';
import { BILD_X, BILD_Z, bildU, bildV } from '../kern/kartenbild';
import type { Welt } from '../kern/welt';
import { TEAMFARBE } from '../zielhilfe';
import { zeige, zuschauerTeam } from './sichtbar';

type WeltRef = React.RefObject<Welt>;

/** Bildpunkte je Meter im Nebelbild — grob genügt, die Kanten sind ohnehin weich. */
const DICHTE = 2;
const NEBEL_B = BILD_X * 2 * DICHTE;
const NEBEL_H = BILD_Z * 2 * DICHTE;

export function Nebel({ welt }: { welt: WeltRef }): React.JSX.Element {
  const bild = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = NEBEL_B;
    c.height = NEBEL_H;
    const t = new CanvasTexture(c);
    t.minFilter = LinearFilter;
    t.magFilter = LinearFilter;
    return { c, t };
  }, []);
  useEffect(() => () => bild.t.dispose(), [bild]);
  const uhr = useRef(0);
  useFrame((_, dt) => {
    uhr.current -= dt;
    if (uhr.current > 0) return;
    uhr.current = 0.12;
    const g = bild.c.getContext('2d');
    if (!g) return;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, NEBEL_B, NEBEL_H);
    g.fillStyle = 'rgba(6, 18, 34, 0.62)';
    g.fillRect(0, 0, NEBEL_B, NEBEL_H);
    // Löcher stanzen: voll durchsichtig bis 70 % der Sichtweite, dann weich auslaufend.
    g.globalCompositeOperation = 'destination-out';
    for (const q of sichtquellen(welt.current, zuschauerTeam())) {
      const x = bildU(q.x) * NEBEL_B;
      const y = bildV(q.z) * NEBEL_H;
      const r = q.r * DICHTE * 1.08;
      const v = g.createRadialGradient(x, y, r * 0.65, x, y, r);
      v.addColorStop(0, 'rgba(0,0,0,1)');
      v.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = v;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    bild.t.needsUpdate = true;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.16} renderOrder={2}>
      <planeGeometry args={[BILD_X * 2, BILD_Z * 2]} />
      <meshBasicMaterial map={bild.t} transparent depthWrite={false} />
    </mesh>
  );
}

const POSTEN_MAX = 8;

export function Wachposten({ welt }: { welt: WeltRef }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  const augen = useRef<(Mesh | null)[]>([]);
  useFrame((s) => {
    const w = welt.current;
    for (let i = 0; i < POSTEN_MAX; i += 1) {
      const g = gruppen.current[i];
      if (!g) continue;
      const p = w.posten[i];
      g.visible = !!p && !p.tot && zeige(w, p);
      if (!p || !g.visible) continue;
      g.position.set(p.x, 0, p.z);
      const auge = augen.current[i];
      if (auge) {
        // Das Auge schaut sich um und pulst.
        auge.rotation.y = s.clock.elapsedTime * 1.4 + i;
        auge.scale.setScalar(1 + Math.sin(s.clock.elapsedTime * 3 + i) * 0.08 + (p.treffer > 0 ? 0.3 : 0));
        (auge.material as MeshBasicMaterial).color.set(TEAMFARBE[p.team as 0 | 1]);
      }
    }
  });
  return (
    <>
      {Array.from({ length: POSTEN_MAX }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
        >
          <mesh position-y={1.1}>
            <cylinderGeometry args={[0.1, 0.16, 2.2, 6]} />
            <meshStandardMaterial color="#6b4a2e" roughness={0.9} />
          </mesh>
          <mesh position-y={0.12}>
            <cylinderGeometry args={[0.45, 0.6, 0.24, 7]} />
            <meshStandardMaterial color="#8fa6b8" flatShading />
          </mesh>
          <mesh
            position-y={2.4}
            ref={(m) => {
              augen.current[i] = m;
            }}
          >
            <octahedronGeometry args={[0.42, 0]} />
            <meshBasicMaterial />
          </mesh>
          <mesh position-y={2.4}>
            <sphereGeometry args={[0.7, 10, 8]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.18} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}
