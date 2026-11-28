/**
 * Der Golf-Pinguin am eigenen Ball.
 *
 * **Das eigene Modell** (`golf-pinguin.glb`, docs/ASSETS-GOLF-NEU.md,
 * Abschnitt 8) hat ein Skelett mit zehn Knochen und fünf Bewegungen vom
 * Tafelrunde-Weg: `stand`, `lauf`, `schlag`, `getroffen`, `tod`. Hier laufen
 * `stand` in der Schleife und `schlag` einmal je Schlag. Anders als bei
 * Tafelrunde wird nichts vorgerendert: Es gibt nur diese eine Figur, sie
 * steht als echtes Modell in der Bühne.
 *
 * **Solange das Modell lädt oder falls es fehlt**, steht der Platzhalter da:
 * der vorhandene `penguin_base.glb` mit einer Schiebermütze aus
 * Grundkörpern. Ein Golfer steht immer am Ball.
 *
 * **Der Schläger ist ein eigenes Teil**, kein Knochen: Er holt mit der Kraft
 * des Zugs aus, und das kann kein fertiger Clip.
 *
 * Aufstellung: Der Ursprung der Gruppe ist der Ball. Lokal zeigt +X in
 * Schussrichtung; der Pinguin steht seitlich daneben (−Z) und schaut auf
 * den Ball (+Z). Der Schläger schwingt um die Blickachse, sein Kopf läuft
 * also genau entlang der Schussrichtung.
 */

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { type AnimationAction, type AnimationClip, AnimationMixer, type Group, LoopOnce, LoopRepeat, Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { BALL_R } from '../physik';
import type { Zielwissen } from './Buehne';
import { BILDER } from './stoffe';

const PLATZHALTER = '/3d/penguin_base.glb';
const MODELL = `${BILDER}/modelle/golf-pinguin.glb`;
/** So groß steht der Golfer da, in Einheiten; der Ball hat 0,64 Durchmesser. */
const GROESSE = 1.5;
/** Höhe des gelieferten Modells (riggen.py normiert auf 1,8). */
const MODELL_HOCH = 1.8;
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

/** Der Platzhalter: das Avatar-Modell ohne Skelett, dazu eine Schiebermütze in Spielerfarbe. */
function Platzhalter({ farbe }: { farbe: string }): React.JSX.Element {
  const { scene } = useGLTF(PLATZHALTER);
  // Eine eigene Kopie der Szene: Dasselbe Objekt hängt sonst nur an einer Stelle.
  const figur = useMemo(() => {
    const kopie = scene.clone(true);
    kopie.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = true;
    });
    return kopie;
  }, [scene]);
  return (
    <>
      <primitive object={figur} scale={GROESSE} />
      <group position={[0, GROESSE * 0.99, 0.02]} rotation-x={-0.12}>
        <mesh scale={[1, 0.34, 1.08]} castShadow>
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
    </>
  );
}

interface Geladen {
  figur: Object3D;
  clips: AnimationClip[];
}

/** Lädt das Modell mit Skelett in einem Effekt; `null`, solange (oder falls) es fehlt. */
function useGolfmodell(): Geladen | null {
  const [geladen, setGeladen] = useState<Geladen | null>(null);
  useEffect(() => {
    let weg = false;
    new GLTFLoader().load(
      MODELL,
      (gltf) => {
        if (weg) return;
        gltf.scene.traverse((o) => {
          if (o instanceof Mesh) {
            o.castShadow = true;
            // Ein Netz mit Skelett bewegt sich aus seiner Ruhehülle heraus und würde sonst am Bildrand weggeschnitten.
            o.frustumCulled = false;
          }
        });
        setGeladen({ figur: gltf.scene, clips: gltf.animations });
      },
      undefined,
      () => undefined,
    );
    return () => {
      weg = true;
    };
  }, []);
  return geladen;
}

export function GolfPinguin({
  ziel,
  farbe,
}: {
  ziel: React.MutableRefObject<Zielwissen>;
  farbe: string;
}): React.JSX.Element {
  const dreh = useRef<Group>(null);
  const leib = useRef<Group>(null);
  const schlaeger = useRef<Group>(null);
  const modell = useGolfmodell();
  const letzterSchlag = useRef(0);

  const spiel = useMemo(() => {
    if (!modell) return null;
    const mixer = new AnimationMixer(modell.figur);
    const clip = (name: string): AnimationAction | null => {
      const c = modell.clips.find((k) => k.name === name);
      return c ? mixer.clipAction(c) : null;
    };
    const stand = clip('stand');
    const schlag = clip('schlag');
    stand?.setLoop(LoopRepeat, Infinity).play();
    if (schlag) {
      schlag.setLoop(LoopOnce, 1);
      schlag.clampWhenFinished = false;
    }
    return { mixer, stand, schlag };
  }, [modell]);
  useEffect(
    () => () => {
      spiel?.mixer.stopAllAction();
    },
    [spiel],
  );

  useFrame(({ clock }, delta) => {
    const wissen = ziel.current;
    if (dreh.current) dreh.current.rotation.y = -wissen.winkel;
    const seit = wissen.schlagUm > 0 ? performance.now() - wissen.schlagUm : Infinity;

    // Ein neuer Schlag: den Clip einmal von vorn, darüber läuft `stand` weiter.
    if (spiel && wissen.schlagUm !== letzterSchlag.current) {
      letzterSchlag.current = wissen.schlagUm;
      if (wissen.schlagUm > 0 && spiel.schlag) spiel.schlag.reset().fadeIn(0.05).play();
    }
    spiel?.mixer.update(Math.min(delta, 0.1));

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

    // Körper: lehnt sich beim Ausholen zurück. Das Wippen im Stand macht beim
    // Modell mit Skelett der Clip, beim Platzhalter die Gruppe.
    if (leib.current) {
      const t = clock.elapsedTime;
      leib.current.position.y = modell ? 0 : Math.abs(Math.sin(t * 2.2)) * 0.03;
      leib.current.rotation.z = wissen.zieht ? -wissen.kraft * 0.18 : seit < SCHWUNG_MS + 300 ? 0.12 : 0;
    }
  });

  return (
    <group ref={dreh}>
      <group position={[0, 0, -ABSTAND]}>
        <group ref={leib}>
          {modell ? (
            <primitive object={modell.figur} scale={GROESSE / MODELL_HOCH} />
          ) : (
            <Suspense fallback={null}>
              <Platzhalter farbe={farbe} />
            </Suspense>
          )}
        </group>
        {/* Der Griff sitzt vor dem Bauch, der Schaft neigt sich zum Ball hin.
            Geschwungen wird die äußere Gruppe, die Neigung steckt in der inneren. */}
        <group ref={schlaeger} position={[-HINTER_BALL, GRIFF_H, ABSTAND - GRIFF_VOR]}>
          <group rotation-x={-Math.asin(GRIFF_VOR / SCHAFT)}>
            <mesh position={[0, -SCHAFT / 2, 0]} castShadow>
              <cylinderGeometry args={[0.03, 0.03, SCHAFT, 8]} />
              <meshStandardMaterial color="#d9d4c7" roughness={0.4} metalness={0.4} />
            </mesh>
            {/* Der Griff trägt die Spielerfarbe: Daran erkennt man den eigenen Golfer. */}
            <mesh position={[0, -0.12, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.32, 8]} />
              <meshStandardMaterial color={farbe} roughness={0.8} />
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

useGLTF.preload(PLATZHALTER);
