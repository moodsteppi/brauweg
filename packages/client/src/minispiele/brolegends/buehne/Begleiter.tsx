/**
 * BroLegends: die Begleiter auf der Bühne (kern/begleiter.ts) — Holzkrabben, Möwen, Schneemann.
 *
 * Sie stehen in `w.vasallen`, also kommen sie auch beim Gast an; `Vasallen.tsx` überspringt sie, gezeichnet werden
 * sie hier. Ein fester Vorrat an Plätzen, jedes Bild neu belegt: Wer im Nebel steht, wird nicht gezeichnet.
 *
 *  - Holzkrabbe: klein, aus Rinde und hellem Holz, schiebt sich beim Erscheinen aus dem Boden.
 *  - Möwe: ein Bild aus dem Bogen `wesen` (bilder/effekte/wesen.webp), das immer zur Kamera schaut; die zwei
 *    Flügelstellungen wechseln, im Sturzflug gilt das dritte Bild. Fehlt der Bogen, fliegt ein heller Keil.
 *  - Schneemann: drei Kugeln, Mohrrübe, Zweigarme; er ruckt beim Wurf.
 */

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, DoubleSide, type Group, SRGBColorSpace, type Sprite, type Texture, TextureLoader } from 'three';

import { effektUrl } from '../bilder';
import { type BegleiterArt, istBegleiterTyp } from '../kern/begleiter';
import type { Welt } from '../kern/welt';
import { feld } from './effektbilder';
import { zeige } from './sichtbar';

const MAX = 16;
const HOLZ = '#9a6b3c';
const RINDE = '#6b4526';
const HELL = '#d9b27c';

/** Ein Ausschnitt aus dem Bogen `wesen` als eigene Textur (der Bogen selbst wird nur einmal geladen). */
function ausschnitt(basis: Texture, name: string): Texture | null {
  const f = feld('wesen', name);
  if (!f) return null;
  const t = basis.clone();
  t.repeat.set(f.kante, f.kante);
  t.offset.set(f.u, f.v);
  t.needsUpdate = true;
  return t;
}

function Holzkrabbe(): React.JSX.Element {
  return (
    <group scale={0.9}>
      <mesh position={[0, 0.42, 0]} scale={[1, 0.5, 0.8]} castShadow>
        <sphereGeometry args={[0.62, 12, 8]} />
        <meshStandardMaterial color={HOLZ} roughness={0.9} flatShading />
      </mesh>
      {/* Maserung: ein dunkler Reif um den Panzer. */}
      <mesh position={[0, 0.46, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.8, 1]}>
        <torusGeometry args={[0.5, 0.05, 5, 14]} />
        <meshStandardMaterial color={RINDE} roughness={1} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          {[-0.3, 0, 0.3].map((z) => (
            <mesh key={z} position={[s * 0.66, 0.22, z]} rotation={[0, 0, s * 0.9]}>
              <boxGeometry args={[0.5, 0.09, 0.09]} />
              <meshStandardMaterial color={RINDE} roughness={1} />
            </mesh>
          ))}
          {/* Schere aus hellem Holz. */}
          <mesh position={[s * 0.5, 0.42, 0.62]} rotation={[0, s * 0.5, 0]}>
            <boxGeometry args={[0.3, 0.2, 0.42]} />
            <meshStandardMaterial color={HELL} roughness={0.8} flatShading />
          </mesh>
          <mesh position={[s * 0.2, 0.78, 0.36]}>
            <sphereGeometry args={[0.09, 6, 6]} />
            <meshStandardMaterial color="#1c1410" />
          </mesh>
        </group>
      ))}
      {/* Ein grünes Blatt obenauf: Sie kommt aus den Wurzeln. */}
      <mesh position={[0, 0.78, -0.1]} rotation={[0.5, 0.4, 0]} scale={[1, 0.15, 0.6]}>
        <sphereGeometry args={[0.22, 6, 4]} />
        <meshStandardMaterial color="#8fbf5a" roughness={0.8} />
      </mesh>
    </group>
  );
}

function Schneemann(): React.JSX.Element {
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow>
        <sphereGeometry args={[0.62, 14, 10]} />
        <meshStandardMaterial color="#f4fbff" roughness={0.95} />
      </mesh>
      <mesh position={[0, 1.32, 0]} castShadow>
        <sphereGeometry args={[0.44, 12, 10]} />
        <meshStandardMaterial color="#f4fbff" roughness={0.95} />
      </mesh>
      <mesh position={[0, 1.9, 0]} castShadow>
        <sphereGeometry args={[0.3, 12, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </mesh>
      <mesh position={[0, 1.9, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.07, 0.3, 6]} />
        <meshStandardMaterial color="#ff8a3c" roughness={0.7} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.11, 1.99, 0.26]}>
            <sphereGeometry args={[0.04, 6, 6]} />
            <meshStandardMaterial color="#1b1e2a" />
          </mesh>
          <mesh position={[s * 0.62, 1.42, 0.05]} rotation={[0, 0, s * -0.9]}>
            <cylinderGeometry args={[0.03, 0.04, 0.7, 5]} />
            <meshStandardMaterial color={RINDE} roughness={1} />
          </mesh>
        </group>
      ))}
      {[1.2, 1.38].map((y) => (
        <mesh key={y} position={[0, y, 0.42]}>
          <sphereGeometry args={[0.045, 6, 6]} />
          <meshStandardMaterial color="#1b1e2a" />
        </mesh>
      ))}
    </group>
  );
}

interface Merk {
  id: number;
  alter: number;
}

export function Begleiter({ welt }: { welt: React.RefObject<Welt> }): React.JSX.Element {
  const plaetze = useRef<(Group | null)[]>([]);
  const teile = useRef<Record<BegleiterArt, (Group | null)[]>>({ krabbe: [], moewe: [], schneemann: [], irrlicht: [], fledermaus: [] });
  const flatter = useRef<(Sprite | null)[]>([]);
  const bilder = useRef<(Sprite | null)[]>([]);
  const lichter = useRef<(Sprite | null)[]>([]);
  const merk = useRef<Merk[]>(Array.from({ length: MAX }, () => ({ id: -1, alter: 0 })));

  const moewe = useMemo(() => {
    const url = effektUrl('wesen');
    if (!url || typeof document === 'undefined') return null;
    const basis = new TextureLoader().load(url);
    basis.colorSpace = SRGBColorSpace;
    return { auf: ausschnitt(basis, 'moewe-auf'), ab: ausschnitt(basis, 'moewe-ab'), sturz: ausschnitt(basis, 'moewe-sturz'), licht: ausschnitt(basis, 'irrlicht'), offen: ausschnitt(basis, 'irrlicht-offen'), fAuf: ausschnitt(basis, 'fledermaus-auf'), fAb: ausschnitt(basis, 'fledermaus-ab') };
  }, []);

  useFrame((s, dt) => {
    const w = welt.current;
    const zeit = s.clock.elapsedTime;
    let n = 0;
    for (const v of w.vasallen) {
      if (n >= MAX) break;
      if (!istBegleiterTyp(v.typ) || v.tot || !zeige(w, v)) continue;
      const g = plaetze.current[n];
      const m = merk.current[n]!;
      if (!g) continue;
      if (m.id !== v.id) {
        m.id = v.id;
        m.alter = 0;
      }
      m.alter += dt;
      g.visible = true;
      for (const art of ['krabbe', 'moewe', 'schneemann', 'irrlicht', 'fledermaus'] as const) {
        const t = teile.current[art][n];
        if (t) t.visible = art === v.typ;
      }
      const schlag = v.schlag > 0 ? Math.sin((v.schlag / 0.25) * Math.PI) : 0;
      if (v.typ === 'krabbe') {
        // Aus dem Boden schieben, dann trippeln (ein kleines Wippen) und beim Biss vorschnellen.
        const raus = Math.min(1, m.alter / 0.5);
        g.position.set(v.x + Math.sin(v.rich) * schlag * 0.35, (raus - 1) * 0.55 + Math.abs(Math.sin(zeit * 14 + v.id)) * 0.05, v.z + Math.cos(v.rich) * schlag * 0.35);
        g.rotation.set(0, v.rich, Math.sin(zeit * 9 + v.id) * 0.08);
      } else if (v.typ === 'moewe') {
        const sturz = v.ziel >= 0 || schlag > 0;
        g.position.set(v.x, sturz ? 1.0 : 2.1 + Math.sin(zeit * 3 + v.id) * 0.18, v.z);
        g.rotation.set(0, v.rich, 0);
        const b = bilder.current[n];
        if (b && moewe) {
          const bild = sturz ? moewe.sturz : Math.floor(zeit * 7 + v.id) % 2 === 0 ? moewe.auf : moewe.ab;
          if (bild && b.material.map !== bild) {
            b.material.map = bild;
            b.material.needsUpdate = true;
          }
        }
      } else if (v.typ === 'fledermaus') {
        // Der Schwarm: drei Fledermäuse, die versetzt flattern.
        g.position.set(v.x, 1.5, v.z);
        g.rotation.set(0, 0, 0);
        for (let j = 0; j < 3; j += 1) {
          const b = flatter.current[n * 3 + j];
          if (!b || !moewe) continue;
          const bild = Math.floor(zeit * 9 + v.id + j * 0.5) % 2 === 0 ? moewe.fAuf : moewe.fAb;
          if (bild && b.material.map !== bild) {
            b.material.map = bild;
            b.material.needsUpdate = true;
          }
          b.position.set(Math.sin(zeit * 5 + j * 2.1) * 0.5, Math.sin(zeit * 7 + j * 1.3) * 0.3 + (j - 1) * 0.25, Math.cos(zeit * 4 + j * 2.1) * 0.5);
        }
      } else if (v.typ === 'irrlicht') {
        // Das Irrlicht flackert auf seiner Bahn und reißt im Anflug auf.
        g.position.set(v.x, 1.1 + Math.sin(zeit * 5 + v.id) * 0.15, v.z);
        g.rotation.set(0, 0, 0);
        const b = lichter.current[n];
        if (b && moewe) {
          const bild = v.ziel >= 0 || Math.floor(zeit * 6 + v.id) % 2 === 0 ? moewe.offen : moewe.licht;
          if (bild && b.material.map !== bild) {
            b.material.map = bild;
            b.material.needsUpdate = true;
          }
          const gross = 1.3 + Math.sin(zeit * 9 + v.id) * 0.12;
          b.scale.set(gross, gross, 1);
        }
      } else {
        // Der Schneemann ruckt beim Wurf nach vorn.
        g.position.set(v.x, 0, v.z);
        g.rotation.set(schlag * 0.22, v.rich, 0);
        const wuchs = Math.min(1, m.alter / 0.35);
        g.scale.setScalar((0.4 + wuchs * 0.6) * 1.15);
      }
      if (v.typ !== 'schneemann') g.scale.setScalar(1);
      n += 1;
    }
    for (; n < MAX; n += 1) {
      const g = plaetze.current[n];
      if (g) g.visible = false;
      merk.current[n]!.id = -1;
    }
  });

  return (
    <>
      {Array.from({ length: MAX }, (_, i) => (
        <group key={i} ref={(g) => void (plaetze.current[i] = g)} visible={false}>
          <group ref={(g) => void (teile.current.krabbe[i] = g)}>
            <Holzkrabbe />
          </group>
          <group ref={(g) => void (teile.current.moewe[i] = g)}>
            {moewe?.auf ? (
              <sprite ref={(b) => void (bilder.current[i] = b)} scale={[2.4, 2.4, 1]}>
                <spriteMaterial map={moewe.auf} transparent depthWrite={false} />
              </sprite>
            ) : (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.35, 0.8, 3]} />
                <meshStandardMaterial color="#f4f6fa" side={DoubleSide} flatShading />
              </mesh>
            )}
          </group>
          <group ref={(g) => void (teile.current.irrlicht[i] = g)}>
            {moewe?.licht ? (
              <sprite ref={(b) => void (lichter.current[i] = b)} scale={[1.3, 1.3, 1]}>
                <spriteMaterial map={moewe.licht} transparent depthWrite={false} blending={AdditiveBlending} />
              </sprite>
            ) : (
              <mesh>
                <sphereGeometry args={[0.28, 8, 8]} />
                <meshBasicMaterial color="#ff9a3c" />
              </mesh>
            )}
          </group>
          <group ref={(g) => void (teile.current.fledermaus[i] = g)}>
            {moewe?.fAuf ? (
              [0, 1, 2].map((j) => (
                <sprite key={j} ref={(b) => void (flatter.current[i * 3 + j] = b)} scale={[1.5, 1.5, 1]}>
                  <spriteMaterial map={moewe.fAuf} transparent depthWrite={false} />
                </sprite>
              ))
            ) : (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.35, 0.7, 3]} />
                <meshStandardMaterial color="#3a2a5c" side={DoubleSide} flatShading />
              </mesh>
            )}
          </group>
          <group ref={(g) => void (teile.current.schneemann[i] = g)}>
            <Schneemann />
          </group>
        </group>
      ))}
    </>
  );
}
