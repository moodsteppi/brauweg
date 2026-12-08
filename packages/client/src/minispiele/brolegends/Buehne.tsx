/**
 * BroLegends: die 3D-Bühne (Tom, 08.12.2026).
 *
 * Hochkant von schräg oben, die eigene Basis immer unten: Für Team 1 steht
 * die Kamera auf der anderen Seite. Die Bühne liest die Welt nur — gerechnet
 * wird im Kern (`kern/welt.ts`), gezielt im Bildschirm (`Spielbild.tsx`).
 */

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, Color, type InstancedMesh, type Mesh, NeutralToneMapping, Object3D, SRGBColorSpace, Vector3 } from 'three';

import { HINDERNISSE, BRUNNEN } from './kern/karte';
import { BILD_X, BILD_Z, maleKarte } from './kern/kartenbild';
import type { Welt } from './kern/welt';
import { Balken, Bauten, Monsterschar, Pinguine, useGlb, Vasallen } from './buehne/Einheiten';
import { Blitze, Ereignisse, Felder, Geschosse, Kombomarken, Mauern, Zielzeichen } from './buehne/Wirkungen';
import { TEAMFARBE, type Zielhilfe } from './zielhilfe';

type WeltRef = React.RefObject<Welt>;

const blick = new Vector3();
const ort = new Vector3();

/** Die Kamera folgt dem eigenen Pinguin, weich, und schaut ein Stück voraus in Richtung Gegner. */
function Kamera({ welt, ich }: { welt: WeltRef; ich: number }): null {
  const kamera = useThree((s) => s.camera);
  const groesse = useThree((s) => s.size);
  const erst = useRef(true);
  useFrame((_, dt) => {
    const h = welt.current.helden[ich]!;
    const vor = ich === 0 ? 1 : -1;
    // Im Querformat (Rechner) näher heran: Dort ist das Bild breit genug.
    const hochkant = groesse.height > groesse.width;
    const hoch = hochkant ? 30 : 22;
    const zurueck = hochkant ? 15 : 13;
    const x = Math.max(-17, Math.min(17, h.x));
    ort.set(x, hoch, h.z - vor * zurueck);
    blick.set(x, 0, h.z + vor * (hochkant ? 5 : 2));
    if (erst.current) {
      kamera.position.copy(ort);
      erst.current = false;
    } else kamera.position.lerp(ort, Math.min(1, dt * 6));
    kamera.up.set(0, 1, 0);
    kamera.lookAt(blick.x + (kamera.position.x - ort.x), 0, blick.z + (kamera.position.z - ort.z));
  });
  return null;
}

/** Boden: das gemalte Kartenbild auf einer Fläche. Ein Tipp darauf geht als Weltpunkt an den Bildschirm. */
function Boden({ onBoden }: { onBoden: (x: number, z: number) => void }): React.JSX.Element {
  const textur = useMemo(() => {
    const c = document.createElement('canvas');
    maleKarte(c, 1024, 2048);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
  useEffect(() => () => textur.dispose(), [textur]);
  return (
    <>
      <mesh
        rotation-x={-Math.PI / 2}
        onPointerDown={(e) => {
          e.stopPropagation();
          onBoden(e.point.x, e.point.z);
        }}
      >
        <planeGeometry args={[BILD_X * 2, BILD_Z * 2]} />
        <meshLambertMaterial map={textur} />
      </mesh>
      {/* Das Meer um die Scholle, weit über den Bildrand hinaus. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}>
        <planeGeometry args={[400, 500]} />
        <meshLambertMaterial color="#2b6f9e" />
      </mesh>
    </>
  );
}

const stelle = new Object3D();

/** Tannen und Felsen auf den Hindernissen; die Tanne ist das Modell des Kartrennens, je Netz einmal instanziert. */
function Kulisse(): React.JSX.Element {
  const tanne = useGlb('/kart/modelle/tanne.glb');
  const netze = useMemo(() => {
    const r: Mesh[] = [];
    tanne?.traverse((o) => {
      if ((o as Mesh).isMesh) r.push(o as Mesh);
    });
    return r;
  }, [tanne]);
  const baeume = useMemo(
    () =>
      HINDERNISSE.flatMap((h, i) =>
        [0, 1, 2].map((j) => {
          const w = i * 1.7 + j * 2.1;
          return { x: h.x + Math.cos(w) * h.r * 0.45, z: h.z + Math.sin(w) * h.r * 0.45, gross: 3.3 + ((i * 7 + j * 3) % 5) * 0.35, dreh: w };
        }),
      ),
    [],
  );
  const baumNetze = useRef<(InstancedMesh | null)[]>([]);
  const felsen = useRef<InstancedMesh>(null);
  useEffect(() => {
    baumNetze.current.forEach((m) => {
      if (!m) return;
      baeume.forEach((b, i) => {
        stelle.position.set(b.x, 0, b.z);
        stelle.rotation.set(0, b.dreh, 0);
        stelle.scale.setScalar(b.gross);
        stelle.updateMatrix();
        m.setMatrixAt(i, stelle.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    });
    const f = felsen.current;
    if (f) {
      HINDERNISSE.forEach((h, i) => {
        stelle.position.set(h.x, h.r * 0.28, h.z);
        stelle.rotation.set(i * 0.7, i * 1.3, i * 0.4);
        stelle.scale.set(h.r * 0.95, h.r * 0.6, h.r * 0.95);
        stelle.updateMatrix();
        f.setMatrixAt(i, stelle.matrix);
      });
      f.instanceMatrix.needsUpdate = true;
    }
  }, [baeume, netze]);
  return (
    <>
      <instancedMesh ref={felsen} args={[undefined, undefined, HINDERNISSE.length]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#b9cfe0" flatShading roughness={0.85} />
      </instancedMesh>
      {netze.map((n, i) => (
        <instancedMesh
          key={i}
          ref={(m) => {
            baumNetze.current[i] = m;
          }}
          args={[n.geometry, n.material, baeume.length]}
          frustumCulled={false}
        />
      ))}
      {/* Brunnen: leuchtende Scheibe, auf der man heilt. */}
      {BRUNNEN.map((b, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[b.x, 0.06, b.z]}>
          <circleGeometry args={[2.2, 32]} />
          <meshBasicMaterial color={TEAMFARBE[i as 0 | 1]} transparent opacity={0.45} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

/** Meldet einmal, sobald das erste Bild gezeichnet ist — vorher bleibt „Bereit“ gesperrt. */
function Geladen({ onGeladen }: { onGeladen?: () => void }): null {
  const gemeldet = useRef(false);
  useFrame(() => {
    if (gemeldet.current) return;
    gemeldet.current = true;
    onGeladen?.();
  });
  return null;
}

export function Buehne({
  welt,
  ich,
  zielhilfe,
  onBoden,
  onGeladen,
}: {
  welt: WeltRef;
  ich: number;
  zielhilfe: React.RefObject<Zielhilfe>;
  onBoden: (x: number, z: number) => void;
  onGeladen?: () => void;
}): React.JSX.Element {
  const himmel = useMemo(() => new Color('#2b6f9e'), []);
  return (
    <Canvas
      // Ohne Schatten und mit dpr höchstens 1,5: Die Bühne soll auf dem Handy 60 Bilder halten (wie Kart, G6).
      dpr={[1, 1.5]}
      camera={{ fov: 60, near: 0.5, far: 300, position: [0, 30, -60] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
    >
      <color attach="background" args={[himmel]} />
      <hemisphereLight args={['#ffffff', '#9db8d0', 1.5]} />
      <directionalLight position={[20, 40, -10]} intensity={1.6} color="#fff4e0" />
      <Kamera welt={welt} ich={ich} />
      <Boden onBoden={onBoden} />
      <Kulisse />
      <Bauten welt={welt} />
      <Vasallen welt={welt} />
      <Monsterschar welt={welt} />
      <Pinguine welt={welt} ich={ich} />
      <Felder welt={welt} />
      <Mauern welt={welt} />
      <Blitze welt={welt} />
      <Kombomarken welt={welt} />
      <Geschosse welt={welt} />
      <Zielzeichen welt={welt} ich={ich} zielhilfe={zielhilfe} />
      <Ereignisse welt={welt} ich={ich} />
      <Balken welt={welt} ich={ich} />
      <Geladen onGeladen={onGeladen} />
    </Canvas>
  );
}
