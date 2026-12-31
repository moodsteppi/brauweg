/**
 * BroLegends, Bühne: was fliegt, liegt und aufblitzt — Geschosse, Felder
 * (Glut, Eisloch, Brocken, Wirbel), Eiswände, Ringe und Töne zu den
 * Ereignissen der Welt und die Zielhilfe unter dem Daumen. Teilchen,
 * Bodenzeichen und Blitze der Zauber setzt die Regie (Zauber.tsx).
 */

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, ConeGeometry, DoubleSide, type Group, type InstancedMesh, type Mesh, type MeshBasicMaterial, Object3D } from 'three';

import { FAEHIGKEITEN, PLATZ_ULT, ZUSTAENDE, type Zustand } from '../kern/faehigkeiten';
import { abstand } from '../kern/karte';
import { E, type Einheit, type GeschossArt, RINGFARBEN, type Welt, zustaende, einheit, heldReichweite, istBau, istMauer, ziele } from '../kern/welt';
import { klang } from '../klang';
import { TEAMFARBE, type Mausbefehl, type Zielhilfe } from '../zielhilfe';
import { frostHoehe } from './Eisturm';
import { zeige } from './sichtbar';
import { zauberbild } from './zauberbilder';

type WeltRef = React.RefObject<Welt>;

const stelle = new Object3D();
const farbe = new Color();

// ---------------------------------------------------------------------------
// Geschosse
// ---------------------------------------------------------------------------

const GESCHOSS_MAX = 96;
const GESCHOSS = {
  ball: { farbe: '#ffffff', gross: 0.32, hoch: 1.4 },
  pfeil: { farbe: '#bfe9ff', gross: 0.2, hoch: 1.0 },
  kugel: { farbe: '#ffb14a', gross: 0.34, hoch: 2.2 },
  zapfen: { farbe: '#7fe3ff', gross: 0.5, hoch: 1.2 },
  fisch: { farbe: '#ff9d4a', gross: 0.42, hoch: 1.3 },
  lawine: { farbe: '#ffffff', gross: 1.15, hoch: 1.1 },
  schnee: { farbe: '#f4fbff', gross: 0.62, hoch: 1.3 },
  // Der Donnerspeer (Geschossart `harpune`): ein Speer aus Blitz.
  harpune: { farbe: '#ffe94d', gross: 1, hoch: 1.5 },
  // Der Scherenhaken (Reserve): die Schere vorn; die Kette zieht die Regie (Zauber.tsx).
  haken: { farbe: '#ff7a5c', gross: 0.6, hoch: 1.4 },
  // Der Feuerball: eine glühende Kugel, die Flammen zieht die Regie (Zauber.tsx).
  feuer: { farbe: '#ff7a3d', gross: 0.7, hoch: 1.4 },
  // Der Frostbolzen der Eistürme: ein Eissplitter, der vom Kern im Bogen herabfährt (Höhe: `frostHoehe`).
  frost: { farbe: '#d8f6ff', gross: 0.42, hoch: 1.3 },
  // Die Auto-Angriffe (19.12.2026), je Element eine eigene Form: ein langer Eissplitter, der sich dreht; ein
  // pulsierender Glutbrocken; ein kleiner, zuckender Funke; ein schwerer Kiesel, der sich überschlägt; ein flacher
  // Schatten, der wabert. Die Kette ist der Funke, der vom Ziel auf den Nächsten überspringt. Spur und Einschlag
  // setzt die Regie dazu (Zauber.tsx).
  splitter: { farbe: '#c4f0ff', gross: 0.3, hoch: 1.4 },
  glut: { farbe: '#ff8a3d', gross: 0.36, hoch: 1.4 },
  funke: { farbe: '#fff27a', gross: 0.2, hoch: 1.5 },
  kiesel: { farbe: '#b89468', gross: 0.46, hoch: 1.6 },
  schatten: { farbe: '#8f5cff', gross: 0.4, hoch: 1.3 },
  schneewurf: { farbe: '#f4fbff', gross: 0.3, hoch: 1.6 },
  kette: { farbe: '#ffe94d', gross: 0.18, hoch: 1.5 },
} as const satisfies Record<GeschossArt, { farbe: string; gross: number; hoch: number }>;
/** Die Lawine ist eine Reihe rollender Schneebrocken: wo sie quer zur Richtung liegen, wie groß, wie hoch. */
const LAWINE_BROCKEN = [
  [-2.1, 0.75, 0],
  [-1.1, 1, 0.5],
  [0, 1.2, 0.2],
  [1.1, 0.95, 0.6],
  [2.1, 0.8, 0.1],
  [-0.6, 0.7, -1.1],
  [0.7, 0.75, -1.2],
] as const;

export function Geschosse({ welt }: { welt: WeltRef }): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  const speere = useRef<InstancedMesh>(null);
  const spitze = useMemo(() => new ConeGeometry(0.2, 3.4, 6).rotateX(Math.PI / 2), []);
  useFrame((s) => {
    const m = netz.current;
    const sp = speere.current;
    if (!m || !sp) return;
    const t = s.clock.elapsedTime;
    let n = 0;
    let ns = 0;
    for (const g of welt.current.geschosse) {
      if (n >= GESCHOSS_MAX - LAWINE_BROCKEN.length) break;
      const k = GESCHOSS[g.art];
      const rich = Math.atan2(g.dx, g.dz);
      if (g.art === 'harpune') {
        if (ns >= 8) continue;
        stelle.position.set(g.x, k.hoch, g.z);
        stelle.rotation.set(0, rich, t * 14);
        stelle.scale.setScalar(1);
        stelle.updateMatrix();
        sp.setMatrixAt(ns, stelle.matrix);
        ns += 1;
        continue;
      }
      if (g.art === 'lawine') {
        // Brocken an Brocken, jeder rollt in seinem Takt und hüpft ein wenig.
        LAWINE_BROCKEN.forEach(([quer, gross, zurueck], j) => {
          stelle.position.set(g.x + g.dz * quer + g.dx * zurueck, k.hoch * gross + Math.abs(Math.sin(t * 9 + j * 1.7)) * 0.5, g.z - g.dx * quer + g.dz * zurueck);
          stelle.rotation.set(t * (7 + j), rich, j);
          stelle.scale.setScalar(k.gross * gross);
          stelle.updateMatrix();
          m.setMatrixAt(n, stelle.matrix);
          m.setColorAt(n, farbe.set(j % 2 === 0 ? '#ffffff' : '#dcefff'));
          n += 1;
        });
        continue;
      }
      // Der Funke zuckt auf seinem Weg, der Schatten wabert.
      const zuck = g.art === 'funke' || g.art === 'kette' ? Math.sin(t * 70 + g.id) * 0.18 : g.art === 'schatten' ? Math.sin(t * 9 + g.id) * 0.12 : 0;
      stelle.position.set(g.x + g.dz * zuck, (g.art === 'frost' ? frostHoehe(welt.current, g.team, g.x, g.z) : k.hoch) + zuck, g.z - g.dx * zuck);
      stelle.rotation.set(g.art === 'schnee' ? t * 12 : g.art === 'kiesel' ? t * 11 + g.id : 0, rich, g.art === 'frost' ? t * 9 : g.art === 'splitter' ? t * 16 : g.art === 'kiesel' ? g.id : 0);
      // Zapfen, Fisch, Frostbolzen und Schere sind länglich — die Splitter und Funken der Auto-Angriffe auch.
      if (g.art === 'zapfen' || g.art === 'fisch' || g.art === 'frost') stelle.scale.set(k.gross * 0.7, k.gross * 0.7, k.gross * 2.6);
      else if (g.art === 'haken') stelle.scale.set(k.gross * 0.9, k.gross * 0.7, k.gross * 1.7);
      else if (g.art === 'splitter') stelle.scale.set(k.gross * 0.55, k.gross * 0.8, k.gross * 3.2);
      else if (g.art === 'funke' || g.art === 'kette') stelle.scale.set(k.gross * 0.7, k.gross * 0.7, k.gross * 2.4);
      else if (g.art === 'glut') stelle.scale.setScalar(k.gross * (1 + Math.sin(t * 24 + g.id) * 0.18));
      else if (g.art === 'kiesel') stelle.scale.set(k.gross, k.gross * 0.78, k.gross * 1.15);
      else if (g.art === 'schatten') stelle.scale.set(k.gross * 1.25, k.gross * 0.7, k.gross * 1.5);
      else stelle.scale.setScalar(k.gross);
      stelle.updateMatrix();
      m.setMatrixAt(n, stelle.matrix);
      m.setColorAt(n, farbe.set(k.farbe));
      n += 1;
    }
    m.count = n;
    sp.count = ns;
    m.instanceMatrix.needsUpdate = true;
    sp.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={netz} args={[undefined, undefined, GESCHOSS_MAX]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial emissive="#ffffff" emissiveIntensity={0.35} roughness={0.4} flatShading />
      </instancedMesh>
      {/* Der Donnerspeer: ein langer Speer aus Blitz, der sich um seine Achse dreht. */}
      <instancedMesh ref={speere} args={[spitze, undefined, 8]} frustumCulled={false}>
        <meshStandardMaterial color="#fffbe0" emissive="#ffd21f" emissiveIntensity={1.1} roughness={0.15} flatShading />
      </instancedMesh>
    </>
  );
}

// ---------------------------------------------------------------------------
// Felder: Glutfeld, Riesenbrocken, Eisloch, Eiswirbel
// ---------------------------------------------------------------------------

const FELDER_MAX = 8;
const WIRBEL_STUFEN = [
  [0.2, 1, 0.75],
  [1.4, 0.8, 0.55],
  [2.7, 0.6, 0.45],
  [4, 0.42, 0.35],
] as const;

/**
 * Was am Boden liegt und bleibt. Hier stehen nur die festen Teile — die Glut, das Wasser im Loch, der fallende
 * Brocken, die Scheiben des Wirbels. Flammen, Funken, Tropfen und Flocken dazu setzt die Regie (Zauber.tsx).
 */
export function Felder({ welt }: { welt: WeltRef }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  const feuer = useRef<(Group | null)[]>([]);
  const brocken = useRef<(Group | null)[]>([]);
  const anker = useRef<(Group | null)[]>([]);
  const wirbel = useRef<(Group | null)[]>([]);
  const steine = useRef<(Mesh | null)[]>([]);
  const schatten = useRef<(Mesh | null)[]>([]);
  const ringe = useRef<(Mesh | null)[]>([]);
  const strudel = useRef<(Mesh | null)[]>([]);
  const wasser = useRef<(Mesh | null)[]>([]);
  useFrame((s) => {
    const liste = welt.current.felder;
    const t = s.clock.elapsedTime;
    for (let i = 0; i < FELDER_MAX; i += 1) {
      const g = gruppen.current[i];
      if (!g) continue;
      const f = liste[i];
      g.visible = !!f;
      if (!f) continue;
      g.position.set(f.x, 0, f.z);
      const fe = feuer.current[i]!;
      const b = brocken.current[i]!;
      const a = anker.current[i]!;
      const wi = wirbel.current[i]!;
      fe.visible = f.art === 'feuer';
      b.visible = f.art === 'brocken';
      // Der Treibsand ist derselbe Strudel wie das Eisloch, nur so groß wie sein Feld und aus Sand statt Wasser.
      a.visible = f.art === 'anker' || f.art === 'strudel';
      a.scale.setScalar(f.art === 'strudel' ? f.r / 1.3 : 1);
      wi.visible = f.art === 'wirbel' || f.art === 'sturm';
      if (f.art === 'wirbel' || f.art === 'sturm') {
        // Der Wirbel wächst auf, dreht sich Scheibe für Scheibe schneller und atmet. Der Wirbelsturm ist derselbe
        // Trichter, doppelt so hoch, schneller und staubig-gelb statt eisblau.
        const sturm = f.art === 'sturm';
        const auf = Math.min(1, (f.dauer - f.uhr) / (sturm ? 0.15 : 0.3), sturm ? 1 : f.uhr / 0.4);
        wi.scale.set(f.r * auf, auf * (sturm ? 2.2 : 1), f.r * auf);
        wi.children.forEach((k, j) => {
          if (j < WIRBEL_STUFEN.length) {
            k.rotation.z = t * (sturm ? 11 + j * 4 : 5 + j * 2.5) + j;
            ((k as Mesh).material as MeshBasicMaterial).color.set(j === 0 ? (sturm ? '#d9c27a' : '#58b4f0') : sturm ? '#fff6c8' : '#ffffff');
          } else k.rotation.y = -t * (sturm ? 12 : 6);
        });
      } else if (f.art === 'feuer') {
        // Die Glut dreht sich träge und pulsiert; am Ende sinkt sie zusammen.
        const aus = Math.min(1, f.uhr / 0.4, (f.dauer - f.uhr) / 0.2);
        fe.scale.setScalar(f.r * aus);
        fe.children[0]!.rotation.z = t * 0.5;
        ((fe.children[1] as Mesh).material as MeshBasicMaterial).opacity = 0.28 + Math.sin(t * 7) * 0.12;
      } else if (f.art === 'brocken') {
        b.scale.setScalar(f.r);
        const fall = f.uhr / f.dauer;
        const stein = steine.current[i];
        // Der Meteor stürzt und dreht sich, sein Schatten wächst ihm am Boden entgegen.
        if (stein) {
          stein.position.y = fall * 26 + 0.4;
          stein.rotation.set(t * 5, t * 3, 0);
        }
        const sch = schatten.current[i];
        if (sch) {
          sch.scale.setScalar(0.25 + (1 - fall) * 0.6);
          (sch.material as MeshBasicMaterial).opacity = 0.15 + (1 - fall) * 0.4;
        }
      } else {
        const ring = ringe.current[i];
        if (ring) {
          ring.rotation.z = t * 1.5;
          (ring.material as MeshBasicMaterial).color.set(TEAMFARBE[f.team]);
        }
        const sand = f.art === 'strudel';
        const st = strudel.current[i];
        if (st) {
          st.rotation.z = -t * (sand ? 3.2 : 2.4);
          (st.material as MeshBasicMaterial).color.set(sand ? '#f0c987' : '#8fd4ff');
        }
        const wa = wasser.current[i];
        if (wa) (wa.material as MeshBasicMaterial).color.set(sand ? '#7a5428' : '#0d3558');
      }
    }
  });
  return (
    <>
      {Array.from({ length: FELDER_MAX }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
        >
          {/* Glutfeld: verkohlte Kruste mit glühenden Rissen, darüber ein Schein. */}
          <group
            ref={(g) => {
              feuer.current[i] = g;
            }}
          >
            <mesh rotation-x={-Math.PI / 2} position-y={0.09} scale={2.1}>
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial map={zauberbild('glutkreis')} transparent depthWrite={false} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.11}>
              <circleGeometry args={[0.8, 32]} />
              <meshBasicMaterial color="#ffb13a" transparent opacity={0.3} depthWrite={false} />
            </mesh>
          </group>
          {/* Meteor: Schatten am Boden, darüber der stürzende, glühende Fels. */}
          <group
            ref={(g) => {
              brocken.current[i] = g;
            }}
          >
            <mesh
              rotation-x={-Math.PI / 2}
              position-y={0.07}
              ref={(m) => {
                schatten.current[i] = m;
              }}
            >
              <circleGeometry args={[1, 40]} />
              <meshBasicMaterial color="#0b2440" transparent opacity={0.3} depthWrite={false} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.08}>
              <ringGeometry args={[0.93, 1, 56]} />
              <meshBasicMaterial color="#ff8a1f" transparent opacity={0.95} depthWrite={false} />
            </mesh>
            <mesh
              ref={(m) => {
                steine.current[i] = m;
              }}
              scale={[0.5, 0.62, 0.5]}
            >
              <icosahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color="#5a3424" emissive="#ff6a1f" emissiveIntensity={0.9} flatShading roughness={0.5} />
            </mesh>
          </group>
          {/* Eiswirbel: vier Scheiben übereinander, nach oben enger — ein Sturm, der um den Pinguin steht. */}
          <group
            ref={(g) => {
              wirbel.current[i] = g;
            }}
          >
            {WIRBEL_STUFEN.map(([hoch, breit, deck], j) => (
              <mesh key={j} rotation-x={-Math.PI / 2} position-y={hoch} scale={breit * 2}>
                <planeGeometry args={[1, 1]} />
                <meshBasicMaterial map={zauberbild('strudel')} color={j === 0 ? '#58b4f0' : '#ffffff'} transparent opacity={deck} depthWrite={false} side={DoubleSide} />
              </mesh>
            ))}
            <group>
              {Array.from({ length: 14 }, (_, j) => {
                const w = (j / 14) * Math.PI * 2;
                const d = 0.6 + (j % 3) * 0.17;
                return (
                  <mesh key={j} position={[Math.cos(w) * d, 0.4 + (j % 5) * 0.7, Math.sin(w) * d]} rotation={[0.5, -w, 0.9]} scale={[0.05, 0.2, 0.05]}>
                    <octahedronGeometry args={[1, 0]} />
                    <meshStandardMaterial color="#e8f7ff" emissive="#58b4f0" emissiveIntensity={0.7} flatShading />
                  </mesh>
                );
              })}
            </group>
          </group>
          {/* Eisloch: dunkles Wasser, in dem es strudelt, ein Rand aus Eis und ein Ring in Teamfarbe — beide sehen, wohin der andere zurückkann. */}
          <group
            ref={(g) => {
              anker.current[i] = g;
            }}
          >
            <mesh
              rotation-x={-Math.PI / 2}
              position-y={0.07}
              ref={(m) => {
                wasser.current[i] = m;
              }}
            >
              <circleGeometry args={[1.1, 28]} />
              <meshBasicMaterial color="#0d3558" />
            </mesh>
            <mesh
              rotation-x={-Math.PI / 2}
              position-y={0.08}
              scale={2.1}
              ref={(m) => {
                strudel.current[i] = m;
              }}
            >
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial map={zauberbild('strudel')} color="#8fd4ff" transparent opacity={0.7} depthWrite={false} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.085}>
              <ringGeometry args={[1.1, 1.3, 9]} />
              <meshBasicMaterial color="#e8f7ff" />
            </mesh>
            <mesh
              rotation-x={-Math.PI / 2}
              position-y={0.09}
              ref={(m) => {
                ringe.current[i] = m;
              }}
            >
              <ringGeometry args={[1.45, 1.7, 28, 1, 0, Math.PI * 1.5]} />
              <meshBasicMaterial transparent opacity={0.95} depthWrite={false} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Eiswände
// ---------------------------------------------------------------------------

const MAUERN_MAX = 6;
const BLOECKE = 9;

/**
 * Eiswände: eine Reihe spitzer Kristalle, jeder ein wenig anders geneigt. Sie schießen aus dem Boden, und mit dem
 * Leben bröckeln sie von außen weg.
 */
export function Mauern({ welt }: { welt: WeltRef }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const liste = welt.current.mauern;
    for (let i = 0; i < MAUERN_MAX; i += 1) {
      const g = gruppen.current[i];
      if (!g) continue;
      const m = liste[i];
      g.visible = !!m;
      if (!m) continue;
      g.position.set(m.x, 0, m.z);
      // Winkel der Längsachse → Drehung um Y (three dreht andersherum als die Achse gezählt wird).
      g.rotation.y = -m.rich;
      // Beim Wachsen schießen die Kristalle kurz über ihr Maß hinaus.
      const alter = m.dauer - m.uhr;
      const wuchs = alter < 0.2 ? (alter / 0.2) * 1.15 : alter < 0.35 ? 1.15 - (alter - 0.2) : 1;
      const hoch = Math.min(Math.max(0.05, wuchs), m.uhr / 0.4 + 0.05);
      const heil = Math.max(0, m.hp / m.maxHp);
      g.children.forEach((b, j) => {
        b.position.x = (-1 + (2 / (BLOECKE - 1)) * j) * (m.halb - 0.4);
        // Je weniger Leben, desto niedriger die Kristalle — von den Rändern her.
        const rand = Math.abs(j - (BLOECKE - 1) / 2) / ((BLOECKE - 1) / 2);
        b.scale.y = Math.max(0.08, hoch * (0.35 + 0.65 * Math.min(1, heil * 1.6 - rand * 0.6 + 0.6))) * (m.treffer > 0 ? 1.08 : 1);
      });
    }
  });
  return (
    <>
      {Array.from({ length: MAUERN_MAX }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
        >
          {Array.from({ length: BLOECKE }, (_, j) => (
            <mesh key={j} position-z={((j * 7) % 3) * 0.3 - 0.3} rotation={[((j * 5) % 4) * 0.08 - 0.12, j * 0.9, ((j * 3) % 5) * 0.09 - 0.18]}>
              <cylinderGeometry args={[0.06, 0.62 + (j % 3) * 0.14, 7.6 + ((j * 4) % 5) * 0.9, 6]} />
              <meshStandardMaterial color="#d2f1ff" emissive="#3f9fe8" emissiveIntensity={0.35} transparent opacity={0.9} roughness={0.08} metalness={0.15} flatShading />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Seelenstrahl
// ---------------------------------------------------------------------------

/**
 * Seelenstrahl und Seelenernte (Dunkel): Solange der Strahl hängt, zieht sich ein schwarz-violetter Strang vom
 * Werfer zum Ziel, der zuckt und pulsiert — Toms Dementor. Die Funken, die am Werfer ankommen, setzt die Regie.
 */
export function Seelenstrahlen({ welt }: { welt: WeltRef }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  useFrame((s) => {
    const w = welt.current;
    const t = s.clock.elapsedTime;
    for (let i = 0; i < 4; i += 1) {
      const g = gruppen.current[i];
      if (!g) continue;
      const h = w.helden[i];
      const ziel = h && h.saugUhr > 0 ? einheit(w, h.saugZiel) : null;
      g.visible = !!h && !!ziel && !h.tot && !ziel.tot && (zeige(w, h) || zeige(w, ziel));
      if (!g.visible || !h || !ziel) continue;
      const dx = ziel.x - h.x;
      const dz = ziel.z - h.z;
      const lang = Math.max(0.5, Math.hypot(dx, dz));
      g.position.set((h.x + ziel.x) / 2, 1.5, (h.z + ziel.z) / 2);
      g.rotation.set(0, Math.atan2(dx, dz), 0);
      const puls = 1 + Math.sin(t * 22 + i) * 0.18;
      g.children.forEach((k, j) => {
        k.scale.set(puls * (j === 0 ? 1 : 0.45), lang, puls * (j === 0 ? 1 : 0.45));
        k.rotation.z = Math.sin(t * 9 + j) * 0.01;
      });
    }
  });
  return (
    <>
      {Array.from({ length: 4 }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
        >
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.32, 0.32, 1, 8, 1, true]} />
            <meshBasicMaterial color="#1a0830" transparent opacity={0.55} depthWrite={false} side={DoubleSide} />
          </mesh>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.32, 0.32, 1, 8, 1, true]} />
            <meshBasicMaterial color="#b98cff" transparent opacity={0.85} depthWrite={false} blending={AdditiveBlending} side={DoubleSide} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Kombo-Marken
// ---------------------------------------------------------------------------

const KOMBOMARKEN_MAX = 40;
const MARKENFARBEN = new Map<Zustand, Color>();
function markenfarbe(z: Zustand): Color {
  let f = MARKENFARBEN.get(z);
  if (!f) MARKENFARBEN.set(z, (f = new Color(ZUSTAENDE[z].farbe)));
  return f;
}

/** Kombo-Marken über den Köpfen: gelb aufgeladen, hellblau gefroren, orange in Brand — so sieht man, worauf die zweite Fähigkeit lohnt. */
export function Kombomarken({ welt }: { welt: WeltRef }): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  useFrame((s) => {
    const m = netz.current;
    if (!m) return;
    const w = welt.current;
    let n = 0;
    const setze = (e: Einheit, hoch: number): void => {
      if (e.tot || n >= KOMBOMARKEN_MAX || !zeige(w, e)) return;
      const z = zustaende(e)[0];
      const f = z ? markenfarbe(z) : null;
      if (!f) return;
      stelle.position.set(e.x, hoch + Math.sin(s.clock.elapsedTime * 8 + e.x) * 0.15, e.z);
      stelle.rotation.set(0, s.clock.elapsedTime * 4, 0);
      stelle.scale.setScalar(0.3 + e.r * 0.25);
      stelle.updateMatrix();
      m.setMatrixAt(n, stelle.matrix);
      m.setColorAt(n, f);
      n += 1;
    };
    // Pinguine und Monster tragen ihre Zustände als Wort (Zustandsschilder); Vasallen bekommen nur die Farbe.
    for (const v of w.vasallen) setze(v, 2.7);
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={netz} args={[undefined, undefined, KOMBOMARKEN_MAX]} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}

// ---------------------------------------------------------------------------
// Ringe zu den Ereignissen, dazu der Ton
// ---------------------------------------------------------------------------

interface Ring {
  x: number;
  z: number;
  alter: number;
  dauer: number;
  r0: number;
  r1: number;
  farbe: string;
}

const RINGE_MAX = 48;

/** Liest die Ereignisse der Welt: zeichnet Ringe und spielt Töne (nur, was in Hörweite des eigenen Pinguins liegt). */
export function Ereignisse({ welt, ich }: { welt: WeltRef; ich: number }): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  const ringe = useRef<Ring[]>([]);
  const gelesen = useRef(0);
  const letzterTreffer = useRef(0);
  useFrame((s, dt) => {
    const w = welt.current;
    const h = w.helden[ich]!;
    const neu = (x: number, z: number, r0: number, r1: number, dauer: number, f: string): void => {
      if (ringe.current.length >= RINGE_MAX) ringe.current.shift();
      ringe.current.push({ x, z, alter: 0, dauer, r0, r1, farbe: f });
    };
    for (const e of w.ereignisse) {
      if (e.nr <= gelesen.current) continue;
      gelesen.current = e.nr;
      const nah = abstand(h.x, h.z, e.x, e.z) < 24;
      switch (e.art) {
        case E.treffer:
          if (!nah) break;
          neu(e.x, e.z, 0.2, 0.9, 0.22, '#ffffff');
          if (s.clock.elapsedTime - letzterTreffer.current > 0.09 && (e.a === h.id || e.b >= 40)) {
            letzterTreffer.current = s.clock.elapsedTime;
            klang.treffer();
          }
          break;
        case E.vasallTod:
          if (nah) neu(e.x, e.z, 0.3, 1.5, 0.35, '#cfe6f5');
          break;
        case E.heldTod:
          neu(e.x, e.z, 0.5, 5, 0.7, TEAMFARBE[(e.a % 2) as 0 | 1]);
          if (e.a === ich) klang.tod();
          else if (e.b === 1 && e.a % 2 !== ich % 2) klang.kill();
          break;
        case E.turmFall:
          neu(e.x, e.z, 1, 7, 0.9, '#ffd28a');
          klang.turm();
          break;
        case E.nexusFall:
          neu(e.x, e.z, 1, 12, 1.4, '#ffffff');
          klang.turm();
          break;
        case E.stufe:
          if (e.b > 0) {
            neu(e.x, e.z, 0.4, 3.2, 0.7, '#ffe27a');
            if (e.a === ich) klang.stufe();
          }
          break;
        case E.wurf: {
          // b ist die Nummer der Fähigkeit im Katalog; auf welchem Platz sie liegt, weiß das Kit des Werfers.
          const f = FAEHIGKEITEN[e.b];
          neu(e.x, e.z, 0.4, 2.4, 0.4, f?.farbe ?? '#ffffff');
          const platz = f ? (w.helden[e.a]?.kit.indexOf(f.id) ?? 0) : 0;
          // Drei Klänge: die Ult wuchtig, die erste Fähigkeit hell, alles dazwischen mittel.
          if (nah) klang.wurf(platz === PLATZ_ULT ? 2 : platz > 0 ? 1 : 0);
          break;
        }
        case E.wirkt: {
          // Ein Pinguin holt aus: der Ton steigt, solange die Wirkzeit läuft. Gegner im Verborgenen hört man nicht.
          const f = FAEHIGKEITEN[e.b];
          const von = w.helden[e.a];
          if (f && von && nah && zeige(w, von)) klang.aufbau(f.wirkzeit, von.kit.indexOf(f.id) === PLATZ_ULT);
          break;
        }
        case E.abbruch: {
          const von = w.helden[e.a];
          if (von && nah && zeige(w, von)) klang.abbruch();
          break;
        }
        case E.brocken:
          neu(e.x, e.z, 0.5, e.a * 1.25, 0.55, '#ffcf8a');
          if (nah) klang.brocken();
          break;
        case E.drache:
          neu(e.x, e.z, 1, 9, 1.2, '#b79cff');
          klang.drache();
          break;
        case E.monsterTod:
          if (nah) neu(e.x, e.z, 0.5, 3.5, 0.6, '#ffe27a');
          break;
        case E.schuss:
          // Der eigene Angriff klingt immer, der eines anderen nur aus der Nähe — und je Element anders.
          if (e.a === h.id || (e.b > 0 && abstand(e.x, e.z, h.x, h.z) < 14)) {
            if (e.b > 0) klang.auto(e.b - 1, e.a === h.id);
            else klang.schuss();
          }
          break;
        case E.autoWahl:
          if (e.a === ich) klang.stufe();
          break;
        case E.zap:
          neu(e.x, e.z, 0.3, e.a, 0.3, '#ffe94d');
          neu(e.x, e.z, 0.2, e.a * 0.6, 0.2, '#ffffff');
          break;
        case E.blitz:
          if (nah) klang.blitz();
          break;
        case E.mauerFall:
          if (nah) neu(e.x, e.z, 0.5, 4, 0.5, '#c4ecff');
          break;
        case E.ring:
          neu(e.x, e.z, 0.4, e.a, 0.35, RINGFARBEN[e.b] ?? '#ffffff');
          neu(e.x, e.z, 0.2, e.a * 0.7, 0.25, '#ffffff');
          break;
        case E.geblockt:
          neu(e.x, e.z, 2.6, 0.6, 0.35, '#e8f7ff');
          neu(e.x, e.z, 0.5, 4, 0.5, '#ffffff');
          if (nah) klang.blitz();
          break;
        case E.kauf:
          neu(e.x, e.z, 0.4, 2.6, 0.5, '#ffd23f');
          if (e.a === ich) klang.stufe();
          break;
        case E.versetzt:
          neu(e.x, e.z, 0.4, 3, 0.45, '#6fd0ff');
          break;
        default:
          break;
      }
    }
    const m = netz.current;
    if (!m) return;
    ringe.current = ringe.current.filter((r) => (r.alter += dt) < r.dauer);
    ringe.current.forEach((r, i) => {
      const t = r.alter / r.dauer;
      const gross = r.r0 + (r.r1 - r.r0) * (1 - (1 - t) * (1 - t));
      stelle.position.set(r.x, 0.12, r.z);
      stelle.rotation.set(-Math.PI / 2, 0, 0);
      stelle.scale.setScalar(gross);
      stelle.updateMatrix();
      m.setMatrixAt(i, stelle.matrix);
      // Additiv gezeichnet: Dunkler werden heißt verblassen.
      m.setColorAt(i, farbe.set(r.farbe).multiplyScalar(1 - t));
    });
    m.count = ringe.current.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={netz} args={[undefined, undefined, RINGE_MAX]} frustumCulled={false} renderOrder={5}>
      <ringGeometry args={[0.78, 1, 36]} />
      <meshBasicMaterial transparent blending={AdditiveBlending} depthWrite={false} />
    </instancedMesh>
  );
}

// ---------------------------------------------------------------------------
// Zielhilfe und Marken
// ---------------------------------------------------------------------------

const MARKEN_MAX = 40;

/**
 * Was der Daumen zielt: Reichweitenring um den Pinguin, darin je nach
 * Fähigkeit ein Pfeil (Richtung), ein Feld (Punkt) oder Ringe unter den
 * antippbaren Gegnern (Einheit). Dazu immer die Marke unter dem Ziel des
 * Grundangriffs und der Schussring eines nahen Gegnerturms.
 */
export function Zielzeichen({ welt, ich, zielhilfe, maus }: { welt: WeltRef; ich: number; zielhilfe: React.RefObject<Zielhilfe>; maus: React.RefObject<Mausbefehl> }): React.JSX.Element {
  const ring = useRef<Mesh>(null);
  const laufmarke = useRef<Group>(null);
  const laufNr = useRef(0);
  const laufSeit = useRef(0);
  const pfeil = useRef<Mesh>(null);
  const feld = useRef<Mesh>(null);
  const mauer = useRef<Mesh>(null);
  const marken = useRef<InstancedMesh>(null);
  const angriff = useRef<Mesh>(null);
  const turm = useRef<Mesh>(null);
  const gelb = useMemo(() => new Color('#ffe27a'), []);
  const weiss = useMemo(() => new Color('#ffffff'), []);

  useFrame((s) => {
    const w = welt.current;
    const h = w.helden[ich]!;
    const z = zielhilfe.current;
    const an = z.aktiv && !h.tot;
    if (ring.current) {
      ring.current.visible = an && z.zielart !== 'sofort';
      ring.current.position.set(h.x, 0.1, h.z);
      ring.current.scale.setScalar(z.reichweite);
    }
    let dx = z.x - h.x;
    let dz = z.z - h.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const weit = Math.min(d, z.reichweite);
    if (pfeil.current) {
      pfeil.current.visible = an && z.zielart === 'richtung' && z.gezielt;
      const breit = z.id === 'lawine' ? 4.4 : 1.8;
      pfeil.current.position.set(h.x + dx * (z.reichweite / 2), 0.11, h.z + dz * (z.reichweite / 2));
      // Die Fläche liegt nach der Drehung um X mit ihrer Längsseite auf −z; +π dreht sie in die Zielrichtung.
      pfeil.current.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz) + Math.PI);
      pfeil.current.scale.set(breit, z.reichweite, 1);
    }
    const punkt = an && z.zielart === 'punkt' && z.gezielt;
    if (feld.current) {
      feld.current.visible = punkt && z.id !== 'eiswand';
      feld.current.position.set(h.x + dx * weit, 0.11, h.z + dz * weit);
      feld.current.scale.setScalar(z.id === 'eisloch' ? 1.2 : z.radius);
    }
    if (mauer.current) {
      mauer.current.visible = punkt && z.id === 'eiswand';
      mauer.current.position.set(h.x + dx * weit, 0.11, h.z + dz * weit);
      // Quer zur Zielrichtung, wie die Mauer selbst (kern/welt.ts, `eismauer`).
      mauer.current.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz));
      mauer.current.scale.set(z.radius * 2, 1.4, 1);
    }
    const m = marken.current;
    if (m) {
      let n = 0;
      if (an && z.zielart === 'einheit') {
        for (const e of ziele(w, (ich % 2) as 0 | 1, false)) {
          if (n >= MARKEN_MAX || istBau(e) || istMauer(e) || abstand(h.x, h.z, e.x, e.z) > z.reichweite + e.r + 1) continue;
          const gewaehlt = e.id === z.ziel;
          stelle.position.set(e.x, 0.13, e.z);
          stelle.rotation.set(-Math.PI / 2, 0, s.clock.elapsedTime * 2);
          stelle.scale.setScalar((e.r + 0.55) * (gewaehlt ? 1.25 : 1));
          stelle.updateMatrix();
          m.setMatrixAt(n, stelle.matrix);
          m.setColorAt(n, gewaehlt ? gelb : weiss);
          n += 1;
        }
      }
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    // Laufziel der Maus: Ein Ring zieht sich beim Klick zusammen und bleibt dann klein stehen, bis der Pinguin da ist.
    const b = maus.current;
    if (laufmarke.current) {
      if (b.nr !== laufNr.current) {
        laufNr.current = b.nr;
        laufSeit.current = s.clock.elapsedTime;
      }
      const an2 = b.art === 'ort' && !h.tot;
      laufmarke.current.visible = an2;
      if (an2) {
        const t = Math.min(1, (s.clock.elapsedTime - laufSeit.current) / 0.28);
        laufmarke.current.position.set(b.x, 0.12, b.z);
        laufmarke.current.scale.setScalar(2.6 - 1.3 * t + Math.sin(s.clock.elapsedTime * 6) * 0.06);
        laufmarke.current.rotation.y = s.clock.elapsedTime * 1.5;
      }
    }
    if (angriff.current) {
      // Das Ziel, auf das gerade geschossen wird — oder das, dem der Pinguin per Mausklick nachläuft.
      const e = h.tot ? null : (einheit(w, h.ziel) ?? (b.art === 'ziel' ? einheit(w, b.id) : null));
      angriff.current.visible = !!e && !e.tot;
      if (e) {
        angriff.current.position.set(e.x, 0.12, e.z);
        angriff.current.scale.setScalar(e.r + 0.45);
        angriff.current.rotation.z = -s.clock.elapsedTime * 3;
      }
    }
    if (turm.current) {
      // Der Schussring des nächsten Gegnerturms, sobald man ihm nahe kommt — so sieht man, wo es wehtut.
      let nah: { x: number; z: number } | null = null;
      for (const t of w.tuerme) if (t.team !== ich % 2 && !t.tot && abstand(h.x, h.z, t.x, t.z) < 8.5 + heldReichweite(h)) nah = t;
      turm.current.visible = !!nah && !h.tot;
      if (nah) turm.current.position.set(nah.x, 0.09, nah.z);
    }
  });

  return (
    <>
      <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false} renderOrder={4}>
        <ringGeometry args={[0.975, 1, 72]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={pfeil} visible={false} renderOrder={4}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#ffe27a" transparent opacity={0.38} depthWrite={false} />
      </mesh>
      <mesh ref={feld} rotation-x={-Math.PI / 2} visible={false} renderOrder={4}>
        <circleGeometry args={[1, 48]} />
        <meshBasicMaterial color="#ffe27a" transparent opacity={0.38} depthWrite={false} />
      </mesh>
      <mesh ref={mauer} visible={false} renderOrder={4}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#bfe9ff" transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <instancedMesh ref={marken} args={[undefined, undefined, MARKEN_MAX]} frustumCulled={false} renderOrder={4}>
        <ringGeometry args={[0.8, 1, 24, 1, 0, Math.PI * 1.6]} />
        <meshBasicMaterial transparent opacity={0.95} depthWrite={false} />
      </instancedMesh>
      <mesh ref={angriff} rotation-x={-Math.PI / 2} visible={false} renderOrder={4}>
        <ringGeometry args={[0.85, 1, 24, 1, 0, Math.PI * 1.5]} />
        <meshBasicMaterial color="#ff4d3d" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <group ref={laufmarke} visible={false}>
        <mesh rotation-x={-Math.PI / 2} renderOrder={4}>
          <ringGeometry args={[0.52, 0.66, 4, 1]} />
          <meshBasicMaterial color="#7dffb0" transparent opacity={0.95} depthWrite={false} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} renderOrder={4}>
          <circleGeometry args={[0.16, 16]} />
          <meshBasicMaterial color="#eafff2" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      </group>
      <mesh ref={turm} rotation-x={-Math.PI / 2} visible={false} renderOrder={3}>
        <ringGeometry args={[8.35, 8.5, 80]} />
        <meshBasicMaterial color="#ff4d3d" transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </>
  );
}
