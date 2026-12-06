/**
 * Was sich auf der Strecke bewegt, ohne ein Kart zu sein: Item-Würfel,
 * Fallgitter, rollende Fässer und der Heuwagen. Der Stand kommt allein aus
 * der Rennuhr (`hindernisStand`) — die Bühne rechnet nichts selbst.
 */

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';

import { useGemalt, useModelle } from '../../golf/neu/stoffe';
import { hindernisStand } from '../hindernisse';
import type { Rennen } from '../rennen';
import type { Hindernis } from '../strecke';
import { Kuh } from './Weide';

export function Wuerfel({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  const flocke = useGemalt(128, 128, (g) => {
    g.translate(64, 64);
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    g.lineWidth = 8;
    for (let k = 0; k < 6; k += 1) {
      g.rotate(Math.PI / 3);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -50);
      g.moveTo(0, -30);
      g.lineTo(-14, -42);
      g.moveTo(0, -30);
      g.lineTo(14, -42);
      g.stroke();
    }
  });
  const anzahl = rennen.current.wuerfel.length;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    rennen.current.wuerfel.forEach((w, i) => {
      const g = gruppen.current[i];
      if (!g) return;
      // Nach dem Einsammeln wächst er wieder heran.
      const da = w.weg <= 0 ? 1 : w.weg < 0.5 ? (0.5 - w.weg) / 0.5 : 0;
      g.visible = da > 0.01;
      g.scale.setScalar(Math.max(0.01, da));
      g.position.set(w.x, w.y + 0.15 + Math.sin(t * 2.2 + i) * 0.18, w.z);
      g.rotation.set(0.35, t * 1.4 + i, 0.2);
    });
  });
  return (
    <group>
      {Array.from({ length: anzahl }, (_, i) => (
        <group
          key={i}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
        >
          <mesh>
            <boxGeometry args={[1.3, 1.3, 1.3]} />
            <meshStandardMaterial color="#bfe9ff" emissive="#3fa9ff" emissiveIntensity={0.55} transparent opacity={0.62} roughness={0.1} metalness={0.1} depthWrite={false} />
          </mesh>
          <sprite scale={[1, 1, 1]}>
            <spriteMaterial map={flocke} transparent depthWrite={false} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/** Höhe, um die das Fallgitter hochgezogen ist (knapp unter der Tunneldecke). */
const GITTER_HUB = 4.3;
const GITTER_HOCH = 4.4;

/** Ein Eisengitter quer zur Fahrbahn, das zittert, fällt, unten bleibt und wieder hochgeht. */
function Fallgitter({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const r = rennen.current.strecke;
  const breit = h.halb + 0.4;
  const staebe = useMemo(() => {
    const n = Math.max(3, Math.round(breit / 0.55));
    return Array.from({ length: n + 1 }, (_, i) => -breit / 2 + (i * breit) / n);
  }, [breit]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = hindernisStand(h, r, Math.max(0, rennen.current.zeit));
    const zittern = st.warnung > 0 ? Math.sin(rennen.current.zeit * 80) * 0.06 * (0.3 + st.warnung) : 0;
    g.position.set(st.x, st.y + (1 - st.wert) * GITTER_HUB + zittern, st.z);
    g.rotation.y = -st.rich;
  });
  return (
    <group ref={ref}>
      {staebe.map((z) => (
        <mesh key={z} position={[0, GITTER_HOCH / 2, z]}>
          <boxGeometry args={[0.16, GITTER_HOCH, 0.16]} />
          <meshStandardMaterial color="#3a3a40" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      {[0.5, 1.6, 2.7, 3.8].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[0.2, 0.14, breit]} />
          <meshStandardMaterial color="#3a3a40" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      {/* Spitzen unten: Man soll sehen, dass das Ding wehtut. */}
      {staebe.map((z) => (
        <mesh key={`s${z}`} position={[0, -0.15, z]} rotation-x={Math.PI}>
          <coneGeometry args={[0.12, 0.35, 6]} />
          <meshStandardMaterial color="#5a5a62" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/** Ein Holzfass, das quer liegend den Hang hinabrollt. Wartet es oben, sieht man es nicht. */
function Fass({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const rolle = useRef<Group>(null);
  const r = rennen.current.strecke;
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = hindernisStand(h, r, Math.max(0, rennen.current.zeit));
    g.visible = st.scharf;
    g.position.set(st.x, st.y, st.z);
    g.rotation.y = -st.rich;
    // Es rollt gegen die Fahrtrichtung: um die Querachse rückwärts.
    if (rolle.current) rolle.current.rotation.z = st.wert;
  });
  return (
    <group ref={ref}>
      <group ref={rolle}>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.72, 0.72, 1.5, 16]} />
          <meshStandardMaterial color="#9a6232" roughness={0.8} />
        </mesh>
        {[-0.5, 0.5].map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <torusGeometry args={[0.73, 0.05, 6, 20]} />
            <meshStandardMaterial color="#4a4a4a" metalness={0.6} roughness={0.5} />
          </mesh>
        ))}
        {/* Ein heller Streifen, damit man das Rollen sieht. */}
        <mesh position={[0.68, 0, 0]}>
          <boxGeometry args={[0.1, 0.25, 1.52]} />
          <meshStandardMaterial color="#d9b27a" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}

function Heuwagen({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const r = rennen.current.strecke;
  const wuensche = useMemo(() => [{ modell: 'heuwagen' }], []);
  const { modelle } = useModelle(wuensche, '');
  const eigen = useMemo(() => modelle.heuwagen?.clone() ?? null, [modelle.heuwagen]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = hindernisStand(h, r, Math.max(0, rennen.current.zeit));
    g.position.set(st.x, st.y, st.z);
    g.rotation.y = -st.rich;
  });
  return (
    <group ref={ref}>
      {eigen ? (
        <primitive object={eigen} scale={2.4} rotation-y={Math.PI / 2} />
      ) : (
        <mesh position={[0, 1.1, 0]}>
          <boxGeometry args={[2.6, 1.6, 4.8]} />
          <meshStandardMaterial color="#d9b44a" roughness={1} />
        </mesh>
      )}
    </group>
  );
}

export function Hindernisse({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const liste = rennen.current.strecke.hindernisse;
  return (
    <group>
      {liste.map((h, i) =>
        h.plan.art === 'fallgitter' ? (
          <Fallgitter key={i} h={h} rennen={rennen} />
        ) : h.plan.art === 'fass' ? (
          <Fass key={i} h={h} rennen={rennen} />
        ) : h.plan.art === 'kuh' ? (
          <Kuh key={i} h={h} rennen={rennen} />
        ) : (
          <Heuwagen key={i} h={h} rennen={rennen} />
        ),
      )}
    </group>
  );
}
