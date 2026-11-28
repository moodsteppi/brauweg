/**
 * Der Golf-Pinguin — vorerst als PLATZHALTER.
 *
 * Bis das eigene Modell mit Skelett da ist (docs/GOLF-NEU-PLAN.md,
 * Abschnitt 5), steht hier der vorhandene `penguin_base.glb` mit einer
 * Schiebermütze und einem Schläger aus Grundkörpern. Er hat kein Skelett;
 * bewegt werden deshalb der ganze Körper (Wippen, Hüpfen) und der Schläger
 * als eigenes Teil.
 *
 * Aufstellung: Der Ursprung der Gruppe ist der Ball. Lokal zeigt +X in
 * Schussrichtung; der Pinguin steht seitlich daneben (−Z) und schaut auf
 * den Ball (+Z). Der Schläger schwingt um die Blickachse, sein Kopf läuft
 * also genau entlang der Schussrichtung.
 */

import { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import type { Group, Texture } from 'three';

import { BALL_R } from '../physik';
import type { Zielwissen } from './Buehne';

const MODELL = '/3d/penguin_base.glb';
/** Das Modell ist 1 Einheit hoch; der Ball hat 0,64 Durchmesser. */
const GROESSE = 1.5;
/** Seitlicher Abstand zum Ball. */
const ABSTAND = 0.95;
/** Länge des Schlägers vom Griff bis zum Kopf. */
const SCHAFT = 1.1;
/** So weit vor dem Ball (zum Pinguin hin) sitzt der Griff, und wie hoch. */
const GRIFF_VOR = 0.42;
const GRIFF_H = Math.sqrt(SCHAFT * SCHAFT - GRIFF_VOR * GRIFF_VOR) + 0.02;
/**
 * Der ganze Schläger steht ein Stück HINTER dem Ball (gegen die
 * Schussrichtung), der Kopf sitzt mittig am Schaft. Vorher hing der Schaft
 * über der Ballmitte und der Kopf schwebte lose daneben.
 */
const HINTER_BALL = BALL_R + 0.07;
/** So lange dauert der Durchschwung, in Millisekunden. */
const SCHWUNG_MS = 260;

function Koerper(): React.JSX.Element {
  const { scene } = useGLTF(MODELL);
  // Eine eigene Kopie der Szene: Dasselbe Objekt hängt sonst nur an einer Stelle.
  const figur = useMemo(() => scene.clone(true), [scene]);
  return <primitive object={figur} scale={GROESSE} />;
}

export function GolfPinguin({
  ziel,
  farbe,
  fleck,
}: {
  ziel: React.MutableRefObject<Zielwissen>;
  farbe: string;
  fleck: Texture;
}): React.JSX.Element {
  const dreh = useRef<Group>(null);
  const leib = useRef<Group>(null);
  const schlaeger = useRef<Group>(null);

  useFrame(({ clock }) => {
    const wissen = ziel.current;
    if (dreh.current) dreh.current.rotation.y = -wissen.winkel;
    const seit = wissen.schlagUm > 0 ? performance.now() - wissen.schlagUm : Infinity;

    // Schläger: beim Ziehen zurück, beim Schlag nach vorn durch, dann auspendeln.
    let ausschlag = 0.1;
    if (seit < SCHWUNG_MS) {
      const t = seit / SCHWUNG_MS;
      ausschlag = -1.25 + (1.25 + 1.35) * (1 - (1 - t) * (1 - t));
    } else if (seit < SCHWUNG_MS + 700) {
      const t = (seit - SCHWUNG_MS) / 700;
      ausschlag = 1.35 * (1 - t) + 0.1 * t;
    } else if (wissen.zieht) {
      ausschlag = 0.1 - wissen.kraft * 1.35;
    }
    if (schlaeger.current) schlaeger.current.rotation.z = ausschlag;

    // Körper: atmet im Stand, lehnt sich beim Ausholen zurück.
    if (leib.current) {
      const t = clock.elapsedTime;
      leib.current.position.y = Math.abs(Math.sin(t * 2.2)) * 0.03;
      leib.current.rotation.z = wissen.zieht ? -wissen.kraft * 0.18 : seit < SCHWUNG_MS + 300 ? 0.12 : 0;
    }
  });

  return (
    <group ref={dreh}>
      <group position={[0, 0, -ABSTAND]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <planeGeometry args={[1.7, 1.7]} />
          <meshBasicMaterial map={fleck} transparent depthWrite={false} />
        </mesh>
        <group ref={leib}>
          <Suspense fallback={null}>
            <Koerper />
          </Suspense>
          {/* Schiebermütze in Spielerfarbe: flache Kappe mit Schirm nach vorn. */}
          <group position={[0, GROESSE * 0.99, 0.02]} rotation-x={-0.12}>
            <mesh scale={[1, 0.34, 1.08]}>
              <sphereGeometry args={[0.44, 20, 14]} />
              <meshStandardMaterial color={farbe} roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.06, 0.4]} scale={[1, 0.16, 0.75]}>
              <sphereGeometry args={[0.34, 16, 10]} />
              <meshStandardMaterial color={farbe} roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.15, 0]}>
              <sphereGeometry args={[0.07, 10, 8]} />
              <meshStandardMaterial color="#f3e9cf" roughness={0.7} />
            </mesh>
          </group>
        </group>
        {/* Der Griff sitzt vor dem Bauch, der Schaft neigt sich zum Ball hin.
            Geschwungen wird die äußere Gruppe, die Neigung steckt in der inneren. */}
        <group ref={schlaeger} position={[-HINTER_BALL, GRIFF_H, ABSTAND - GRIFF_VOR]}>
          <group rotation-x={-Math.asin(GRIFF_VOR / SCHAFT)}>
            <mesh position={[0, -SCHAFT / 2, 0]}>
              <cylinderGeometry args={[0.03, 0.03, SCHAFT, 8]} />
              <meshStandardMaterial color="#d9d4c7" roughness={0.4} metalness={0.4} />
            </mesh>
            <mesh position={[0, -0.12, 0]}>
              <cylinderGeometry args={[0.045, 0.045, 0.3, 8]} />
              <meshStandardMaterial color="#3a2a1c" roughness={0.9} />
            </mesh>
            <mesh position={[0, -SCHAFT + 0.09, 0]}>
              <boxGeometry args={[0.1, 0.18, 0.36]} />
              <meshStandardMaterial color="#e2b25a" roughness={0.35} metalness={0.55} emissive="#6b4a12" emissiveIntensity={0.5} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

useGLTF.preload(MODELL);
