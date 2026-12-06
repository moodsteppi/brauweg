/**
 * Der eigene Spind-Skin als Fahrer (Schnitt 5).
 *
 * Die Skins gibt es nur als 2D-Bildfolgen (`public/start/gruppe/2d/`), im
 * Kart sitzt aber ein 3D-Pinguin — und der wird von hinten gesehen, wo ein
 * Frontbild nichts taugt. Also bekommt der Fahrer das, woran man jeden
 * Skin auf einen Blick erkennt, als kleine Körper: Zylinder und Fliege,
 * Schiebermütze (der Pulli war als Ring um den Bauch nicht zu erkennen), Blume und Schal, Fliegerkappe mit Brille, Bommelmütze,
 * Dreispitz. Sie hängen an den Knochen `kopf` und `rumpf` des Fahrers und
 * gehen mit Lenken und Lehnen mit (`bewegeFahrer` in `Karts.tsx`).
 *
 * Maße im Raum des jeweiligen Knochens (vor der Figurskalierung): Der Kopf
 * hat seine Mitte etwa 0,35 über dem Kopfknochen, Halbmesser ~0,47, vorn ist
 * +Z (Schnabel). Gemessen an `golf-pinguin.glb` am 06.12.2026. Seit dem
 * Werkstatt-Pinguin (G3) gleicht `Fahrerfigur` den Unterschied mit einer
 * Versatzgruppe aus, statt hier jedes Maß neu zu setzen.
 */

import { DoubleSide } from 'three';

/** Kennungen wie in `startseite/lobby.ts` (`FIGUREN`); hier als Zeichenkette, damit die Bühne die Lobby nicht nachzieht. */
export type Fahrerfigur = 'basis' | 'eisvogel' | 'robin' | 'mia' | 'tom' | 'lea' | 'jonas';

const STOFF = { roughness: 0.85, metalness: 0 } as const;

function Zylinder(): React.JSX.Element {
  return (
    <group position={[0, 0.78, -0.02]} rotation-x={-0.12}>
      <mesh>
        <cylinderGeometry args={[0.5, 0.5, 0.05, 28]} />
        <meshStandardMaterial color="#1a1a1f" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.3, 0.29, 0.5, 26]} />
        <meshStandardMaterial color="#1a1a1f" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.305, 0.305, 0.1, 26]} />
        <meshStandardMaterial color="#c0262b" roughness={0.5} />
      </mesh>
    </group>
  );
}

/** Fliege am Hals — gehört an `spine`. */
function Fliege(): React.JSX.Element {
  return (
    <group position={[0, 0.16, 0.4]}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.1, 0, 0]} rotation-z={(s * Math.PI) / 2}>
          <coneGeometry args={[0.08, 0.18, 4]} />
          <meshStandardMaterial color="#f0b52c" roughness={0.4} metalness={0.3} />
        </mesh>
      ))}
      <mesh>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial color="#d99a1c" />
      </mesh>
    </group>
  );
}

function Schiebermuetze(): React.JSX.Element {
  return (
    <group position={[0, 0.66, 0]}>
      <mesh scale={[1.05, 0.42, 1.12]} position={[0, 0, 0.04]}>
        <sphereGeometry args={[0.5, 24, 14]} />
        <meshStandardMaterial color="#8a5a34" {...STOFF} />
      </mesh>
      {/* Schirm nach vorn, flach und leicht gesenkt. */}
      <mesh position={[0, -0.04, 0.48]} rotation-x={0.25} scale={[1, 0.18, 0.6]}>
        <sphereGeometry args={[0.36, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#76492a" {...STOFF} side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0.2, 0.04]}>
        <sphereGeometry args={[0.06, 10, 8]} />
        <meshStandardMaterial color="#6b4022" {...STOFF} />
      </mesh>
    </group>
  );
}

/** Schal in einer Farbe, mit einem hängenden Ende vorn — gehört an `spine`. */
function Schal({ farbe }: { farbe: string }): React.JSX.Element {
  return (
    <group position={[0, 0.14, 0]}>
      <mesh rotation-x={Math.PI / 2} scale={[1, 0.95, 1]}>
        <torusGeometry args={[0.4, 0.11, 10, 26]} />
        <meshStandardMaterial color={farbe} {...STOFF} />
      </mesh>
      <mesh position={[0.16, -0.2, 0.42]} rotation-z={0.15} rotation-x={0.2}>
        <boxGeometry args={[0.18, 0.4, 0.08]} />
        <meshStandardMaterial color={farbe} {...STOFF} />
      </mesh>
    </group>
  );
}

function Blume(): React.JSX.Element {
  return (
    <group position={[0.3, 0.68, 0.18]} rotation-z={-0.5}>
      {[0, 1, 2, 3, 4].map((n) => {
        const w = (n / 5) * Math.PI * 2;
        return (
          <mesh key={n} position={[Math.cos(w) * 0.09, 0, Math.sin(w) * 0.09]} scale={[1, 0.45, 1]}>
            <sphereGeometry args={[0.08, 10, 8]} />
            <meshStandardMaterial color="#e0262f" roughness={0.6} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.03, 0]}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial color="#f5c430" />
      </mesh>
    </group>
  );
}

function Fliegerkappe(): React.JSX.Element {
  return (
    <group>
      <mesh position={[0, 0.4, -0.03]} scale={[1.06, 1.02, 1.06]}>
        <sphereGeometry args={[0.5, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color="#7a4a26" roughness={0.6} side={DoubleSide} />
      </mesh>
      {/* Ohrenklappen */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.47, 0.25, 0]} scale={[0.35, 1, 0.8]}>
          <sphereGeometry args={[0.2, 12, 10]} />
          <meshStandardMaterial color="#6d4020" roughness={0.65} />
        </mesh>
      ))}
      {/* Brille auf der Stirn: zwei Messingringe mit Glas. */}
      {[-1, 1].map((s) => (
        <group key={`b${s}`} position={[s * 0.17, 0.66, 0.4]} rotation-x={-0.5}>
          <mesh>
            <torusGeometry args={[0.12, 0.035, 8, 18]} />
            <meshStandardMaterial color="#c8973c" roughness={0.3} metalness={0.7} />
          </mesh>
          <mesh>
            <circleGeometry args={[0.11, 16]} />
            <meshStandardMaterial color="#9ed3ea" roughness={0.1} metalness={0.3} transparent opacity={0.75} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Bommelmuetze(): React.JSX.Element {
  return (
    <group>
      <mesh position={[0, 0.5, -0.02]} scale={[1.04, 1.1, 1.04]}>
        <sphereGeometry args={[0.49, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        <meshStandardMaterial color="#1f8a86" {...STOFF} side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0.5, -0.02]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.5, 0.08, 10, 28]} />
        <meshStandardMaterial color="#1a7672" {...STOFF} />
      </mesh>
      <mesh position={[0, 1.08, -0.02]}>
        <sphereGeometry args={[0.15, 14, 10]} />
        <meshStandardMaterial color="#2aa39e" roughness={1} />
      </mesh>
    </group>
  );
}

function Dreispitz(): React.JSX.Element {
  return (
    <group position={[0, 0.8, -0.02]}>
      {/* Drei hochgeschlagene Krempen als flacher Dreiecksring, Spitze nach vorn. */}
      <mesh rotation-y={Math.PI / 6} scale={[1, 1, 1]}>
        <cylinderGeometry args={[0.66, 0.6, 0.18, 3, 1, true]} />
        <meshStandardMaterial color="#2b2018" roughness={0.7} side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0.09, 0]} rotation-y={Math.PI / 6}>
        <torusGeometry args={[0.64, 0.025, 4, 3]} />
        <meshStandardMaterial color="#d6a84a" roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.06, 0]} scale={[1, 0.62, 1]}>
        <sphereGeometry args={[0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#2b2018" roughness={0.7} />
      </mesh>
      {/* Weiße Feder nach hinten rechts. */}
      <mesh position={[0.3, 0.3, -0.25]} rotation={[-0.7, 0, -0.5]} scale={[0.35, 1, 0.12]}>
        <sphereGeometry args={[0.32, 12, 10]} />
        <meshStandardMaterial color="#f7f3ea" roughness={0.9} />
      </mesh>
    </group>
  );
}

/** Was an den Kopf gehört. */
export function Kopfteile({ figur }: { figur: Fahrerfigur }): React.JSX.Element | null {
  switch (figur) {
    case 'eisvogel':
      return <Zylinder />;
    case 'robin':
      return <Schiebermuetze />;
    case 'mia':
      return <Blume />;
    case 'tom':
      return <Fliegerkappe />;
    case 'lea':
      return <Bommelmuetze />;
    case 'jonas':
      return <Dreispitz />;
    default:
      return null;
  }
}

/** Was an den Oberkörper gehört. */
export function Rumpfteile({ figur }: { figur: Fahrerfigur }): React.JSX.Element | null {
  switch (figur) {
    case 'eisvogel':
      return <Fliege />;
    case 'mia':
      return <Schal farbe="#d6312e" />;
    case 'tom':
      return <Schal farbe="#f3ecdc" />;
    default:
      return null;
  }
}
