/**
 * Der eigene Spind-Skin als Fahrer (Schnitt 5).
 *
 * Die Skins gibt es nur als 2D-Bildfolgen (`public/start/gruppe/2d/`), im
 * Kart sitzt aber ein 3D-Pinguin — und der wird von hinten gesehen, wo ein
 * Frontbild nichts taugt. Also bekommt der Golf-Pinguin das, woran man jeden
 * Skin auf einen Blick erkennt, als kleine Körper: Zylinder und Fliege,
 * Schiebermütze (der Pulli war als Ring um den Bauch nicht zu erkennen), Blume und Schal, Fliegerkappe mit Brille, Bommelmütze,
 * Dreispitz. Sie hängen an den Knochen `head` und `spine`, wackeln also mit
 * der Atemanimation mit.
 *
 * Maße im Raum des jeweiligen Knochens (vor der Figurskalierung): Der Kopf
 * hat seine Mitte etwa 0,35 über dem Kopfknochen, Halbmesser ~0,47, vorn ist
 * +Z (Schnabel). Gemessen an `golf-pinguin.glb` am 06.12.2026 — wer das
 * Modell tauscht, misst hier nach.
 */

import { BufferAttribute, type BufferGeometry, DoubleSide, type Material, type MeshStandardMaterial, type Object3D, type SkinnedMesh } from 'three';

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

// ---------------------------------------------------------------------------
// Die Golfkappe weg
// ---------------------------------------------------------------------------

/** Mitte des Kopfes im Modellraum und sein Halbmesser (gemessen, siehe oben). */
const KOPF_MITTE = { x: 0, y: 1.3, z: 0 };
const KOPF_RADIUS = 0.46;
/** Wohin die Kappenschale gezogen wird — knapp unter die Kopfhaut. */
const KAPPE_INNEN = 0.43;
/** Ab hier gehört Rot zur Kappe; darunter liegt die rote Weste, die bleibt. */
const KAPPE_AB = 1.22;
/** Ab hier wird der Schirm in den Kopf gezogen. */
const SCHIRM_AB = 1.4;
/** Kopffarbe des Pinguins (sRGB), auf die die Kappe umgefärbt wird. */
const KOPF_FARBE = [0.16, 0.19, 0.29] as const;

const umgeformt = new Map<string, BufferGeometry>();
const umgefaerbt = new Map<string, Material>();

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Die Textur als Pixelfeld, um die Farbe unter einer Ecke nachzusehen. */
function texel(stoff: MeshStandardMaterial): ((u: number, v: number) => [number, number, number]) | null {
  const bild = stoff.map?.image as CanvasImageSource & { width: number; height: number };
  if (!bild?.width) return null;
  const leinwand = document.createElement('canvas');
  leinwand.width = bild.width;
  leinwand.height = bild.height;
  const g = leinwand.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(bild, 0, 0);
  const d = g.getImageData(0, 0, bild.width, bild.height).data;
  return (u, v) => {
    // glTF-Texturen stehen ungespiegelt (flipY = false): v zählt von oben.
    const x = Math.min(bild.width - 1, Math.max(0, Math.floor(u * bild.width)));
    const y = Math.min(bild.height - 1, Math.max(0, Math.floor(v * bild.height)));
    const i = (y * bild.width + x) * 4;
    return [d[i]! / 255, d[i + 1]! / 255, d[i + 2]! / 255];
  };
}

/**
 * Der Golf-Pinguin trägt eine weinrote Kappe — fest im Modell und in
 * derselben Textur wie die Weste, also nicht einfach abnehmbar. Für jeden
 * Skin außer `basis` wird sie deshalb entfernt: Der Schirm wird auf die
 * Kopfkugel gezogen, und jede rote Ecke am Kopf bekommt eine Eckfarbe, die
 * mit der Textur multipliziert genau die Kopffarbe ergibt. Ohne diesen
 * Schritt saß der Zylinder auf der Golfkappe.
 *
 * Geometrie und Stoff entstehen je Vorlage einmal und werden von allen
 * Karts geteilt — die Textur selbst wird nie kopiert (CLAUDE.md „Context Lost").
 */
export function kappeAb(figur: Object3D): void {
  figur.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const alt = m.geometry;
    const stoffAlt = m.material as MeshStandardMaterial;
    let neu = umgeformt.get(alt.uuid);
    if (!neu) {
      const farbeBei = texel(stoffAlt);
      neu = alt.clone();
      const pos = neu.getAttribute('position') as BufferAttribute;
      const uv = neu.getAttribute('uv') as BufferAttribute | undefined;
      const farbe = new Float32Array(pos.count * 3).fill(1);
      const ziel = KOPF_FARBE.map(linear);
      for (let i = 0; i < pos.count; i += 1) {
        const y = pos.getY(i);
        if (y < KAPPE_AB) continue;
        const dx = pos.getX(i) - KOPF_MITTE.x;
        const dy = y - KOPF_MITTE.y;
        const dz = pos.getZ(i) - KOPF_MITTE.z;
        const r = Math.hypot(dx, dy, dz);
        if (y >= SCHIRM_AB && r > KOPF_RADIUS) {
          const f = KOPF_RADIUS / r;
          pos.setXYZ(i, KOPF_MITTE.x + dx * f, KOPF_MITTE.y + dy * f, KOPF_MITTE.z + dz * f);
        }
        if (!farbeBei || !uv) continue;
        const [rot, gruen, blau] = farbeBei(uv.getX(i), uv.getY(i));
        // Weinrot: kräftig rot, wenig Grün und Blau. Augen, Schnabel und Gesicht bleiben unberührt.
        if (rot < 0.35 || gruen > 0.3 || blau > 0.33 || rot < gruen * 1.8) continue;
        // Die Kappe ist eine Schale über dem Kopf: Sie wird knapp unter die Kopfhaut gezogen, sonst bleibt ein Wulst.
        if (r > KAPPE_INNEN) {
          const f = KAPPE_INNEN / r;
          pos.setXYZ(i, KOPF_MITTE.x + dx * f, KOPF_MITTE.y + dy * f, KOPF_MITTE.z + dz * f);
        }
        const quelle = [linear(rot), linear(gruen), linear(blau)];
        for (let k = 0; k < 3; k += 1) farbe[i * 3 + k] = Math.min(12, ziel[k]! / Math.max(quelle[k]!, 0.01));
      }
      neu.setAttribute('color', new BufferAttribute(farbe, 3));
      neu.computeBoundingSphere();
      umgeformt.set(alt.uuid, neu);
    }
    m.geometry = neu;
    let stoff = umgefaerbt.get(stoffAlt.uuid);
    if (!stoff) {
      const kopie = stoffAlt.clone();
      kopie.vertexColors = true;
      stoff = kopie;
      umgefaerbt.set(stoffAlt.uuid, stoff);
    }
    m.material = stoff;
  });
}
