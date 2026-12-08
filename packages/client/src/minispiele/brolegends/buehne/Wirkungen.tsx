/**
 * BroLegends, Bühne: was fliegt, liegt und aufblitzt — Geschosse, Felder
 * (Mauer, Sturm, Brocken), Ringe zu den Ereignissen der Welt und die
 * Zielhilfe unter dem Daumen.
 */

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, type Group, type InstancedMesh, type Mesh, Object3D } from 'three';

import { FAEHIGKEITEN } from '../kern/faehigkeiten';
import { abstand } from '../kern/karte';
import { E, type Welt, einheit, heldReichweite, istBau, ziele } from '../kern/welt';
import { klang } from '../klang';
import { TEAMFARBE, type Zielhilfe } from '../zielhilfe';

type WeltRef = React.RefObject<Welt>;

const stelle = new Object3D();
const farbe = new Color();

// ---------------------------------------------------------------------------
// Geschosse
// ---------------------------------------------------------------------------

const GESCHOSS_MAX = 64;
const GESCHOSS = {
  ball: { farbe: '#ffffff', gross: 0.32, hoch: 1.4 },
  pfeil: { farbe: '#bfe9ff', gross: 0.2, hoch: 1.0 },
  kugel: { farbe: '#ffb14a', gross: 0.34, hoch: 2.2 },
  zapfen: { farbe: '#7fe3ff', gross: 0.5, hoch: 1.2 },
  fisch: { farbe: '#ff9d4a', gross: 0.42, hoch: 1.3 },
  lawine: { farbe: '#ffffff', gross: 2.3, hoch: 1.6 },
} as const;

export function Geschosse({ welt }: { welt: WeltRef }): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  useFrame((s) => {
    const m = netz.current;
    if (!m) return;
    const liste = welt.current.geschosse;
    const n = Math.min(liste.length, GESCHOSS_MAX);
    for (let i = 0; i < n; i += 1) {
      const g = liste[i]!;
      const k = GESCHOSS[g.art];
      stelle.position.set(g.x, k.hoch, g.z);
      stelle.rotation.set(0, Math.atan2(g.dx, g.dz), g.art === 'lawine' ? s.clock.elapsedTime * 6 : 0);
      // Zapfen und Fisch sind länglich; die Lawine ein breiter, flacher Wulst.
      if (g.art === 'zapfen' || g.art === 'fisch') stelle.scale.set(k.gross * 0.7, k.gross * 0.7, k.gross * 2.6);
      else if (g.art === 'lawine') stelle.scale.set(k.gross * 1.25, k.gross * 0.75, k.gross * 0.8);
      else stelle.scale.setScalar(k.gross);
      stelle.updateMatrix();
      m.setMatrixAt(i, stelle.matrix);
      m.setColorAt(i, farbe.set(k.farbe));
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={netz} args={[undefined, undefined, GESCHOSS_MAX]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial emissive="#ffffff" emissiveIntensity={0.35} roughness={0.4} flatShading />
    </instancedMesh>
  );
}

// ---------------------------------------------------------------------------
// Felder
// ---------------------------------------------------------------------------

const FELDER_MAX = 6;
const BLOECKE = 7;

export function Felder({ welt }: { welt: WeltRef }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  const mauern = useRef<(Group | null)[]>([]);
  const stuerme = useRef<(Group | null)[]>([]);
  const brocken = useRef<(Group | null)[]>([]);
  const steine = useRef<(Mesh | null)[]>([]);
  useFrame((s) => {
    const liste = welt.current.felder;
    for (let i = 0; i < FELDER_MAX; i += 1) {
      const g = gruppen.current[i];
      if (!g) continue;
      const f = liste[i];
      g.visible = !!f;
      if (!f) continue;
      g.position.set(f.x, 0, f.z);
      const m = mauern.current[i]!;
      const st = stuerme.current[i]!;
      const b = brocken.current[i]!;
      m.visible = f.art === 'mauer';
      st.visible = f.art === 'sturm';
      b.visible = f.art === 'brocken';
      if (f.art === 'mauer') {
        // Winkel der Längsachse → Drehung um Y (three dreht andersherum als atan2(x, z) zählt).
        m.rotation.y = -f.rich;
        // Wächst aus dem Boden und sinkt am Ende wieder ein.
        const hoch = Math.min(1, (f.dauer - f.uhr) / 0.2, f.uhr / 0.3);
        m.scale.set(f.r / 4, Math.max(0.05, hoch), 1);
      } else if (f.art === 'sturm') {
        st.scale.setScalar(f.r);
        st.rotation.y = s.clock.elapsedTime * 2.2;
      } else {
        b.scale.setScalar(f.r);
        const stein = steine.current[i];
        // Der Brocken fällt, während der Ring am Boden zuläuft.
        if (stein) stein.position.y = (f.uhr / f.dauer) * 26 + 0.4;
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
          <group
            ref={(g) => {
              mauern.current[i] = g;
            }}
          >
            {Array.from({ length: BLOECKE }, (_, j) => (
              <mesh key={j} position={[-4 + (8 / (BLOECKE - 1)) * j, 1.1 + (j % 2) * 0.25, 0]} rotation-y={j * 0.4}>
                <boxGeometry args={[1.35, 2.2 + (j % 3) * 0.4, 1.3]} />
                <meshStandardMaterial color="#c4ecff" transparent opacity={0.82} roughness={0.08} metalness={0.1} />
              </mesh>
            ))}
          </group>
          <group
            ref={(g) => {
              stuerme.current[i] = g;
            }}
          >
            <mesh rotation-x={-Math.PI / 2} position-y={0.08}>
              <circleGeometry args={[1, 40]} />
              <meshBasicMaterial color="#dff4ff" transparent opacity={0.3} depthWrite={false} />
            </mesh>
            {Array.from({ length: 14 }, (_, j) => (
              <mesh key={j} position={[Math.cos(j * 2.4) * (0.25 + (j % 5) * 0.16), 0.25 + (j % 4) * 0.22, Math.sin(j * 2.4) * (0.25 + (j % 5) * 0.16)]}>
                <sphereGeometry args={[0.07, 6, 5]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            ))}
          </group>
          <group
            ref={(g) => {
              brocken.current[i] = g;
            }}
          >
            <mesh rotation-x={-Math.PI / 2} position-y={0.08}>
              <ringGeometry args={[0.9, 1, 48]} />
              <meshBasicMaterial color="#ffb14a" transparent opacity={0.9} depthWrite={false} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.07}>
              <circleGeometry args={[1, 40]} />
              <meshBasicMaterial color="#ff7a2a" transparent opacity={0.22} depthWrite={false} />
            </mesh>
            <mesh
              ref={(m) => {
                steine.current[i] = m;
              }}
              scale={0.45}
            >
              <icosahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color="#d8f1ff" flatShading roughness={0.3} />
            </mesh>
          </group>
        </group>
      ))}
    </>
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
          neu(e.x, e.z, 0.5, 5, 0.7, TEAMFARBE[e.a as 0 | 1]);
          if (e.a === ich) klang.tod();
          else if (e.b === 1) klang.kill();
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
          const f = FAEHIGKEITEN.find((x) => x.platz === Math.floor(e.b / 10) && FAEHIGKEITEN.filter((y) => y.platz === x.platz).indexOf(x) === e.b % 10);
          neu(e.x, e.z, 0.4, 2.4, 0.4, f?.farbe ?? '#ffffff');
          if (nah) klang.wurf(Math.floor(e.b / 10));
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
          if (e.a === h.id) klang.schuss();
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
export function Zielzeichen({ welt, ich, zielhilfe }: { welt: WeltRef; ich: number; zielhilfe: React.RefObject<Zielhilfe> }): React.JSX.Element {
  const ring = useRef<Mesh>(null);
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
      const breit = z.id === 'lawine' ? 4.4 : z.id === 'rutscher' ? 2.6 : 1.4;
      pfeil.current.position.set(h.x + dx * (z.reichweite / 2), 0.11, h.z + dz * (z.reichweite / 2));
      // Die Fläche liegt nach der Drehung um X mit ihrer Längsseite auf −z; +π dreht sie in die Zielrichtung.
      pfeil.current.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz) + Math.PI);
      pfeil.current.scale.set(breit, z.reichweite, 1);
    }
    const punkt = an && z.zielart === 'punkt' && z.gezielt;
    if (feld.current) {
      feld.current.visible = punkt && z.id !== 'eismauer';
      feld.current.position.set(h.x + dx * weit, 0.11, h.z + dz * weit);
      feld.current.scale.setScalar(z.radius);
    }
    if (mauer.current) {
      mauer.current.visible = punkt && z.id === 'eismauer';
      mauer.current.position.set(h.x + dx * weit, 0.11, h.z + dz * weit);
      // Quer zur Zielrichtung, wie die Mauer selbst (kern/welt.ts, `eismauer`).
      mauer.current.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz));
      mauer.current.scale.set(z.radius * 2, 1.4, 1);
    }
    const m = marken.current;
    if (m) {
      let n = 0;
      if (an && z.zielart === 'einheit') {
        for (const e of ziele(w, ich as 0 | 1, false)) {
          if (n >= MARKEN_MAX || istBau(e) || abstand(h.x, h.z, e.x, e.z) > z.reichweite + e.r + 1) continue;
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
    if (angriff.current) {
      const e = h.tot ? null : einheit(w, h.ziel);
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
      for (const t of w.tuerme) if (t.team !== ich && !t.tot && abstand(h.x, h.z, t.x, t.z) < 8.5 + heldReichweite()) nah = t;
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
      <mesh ref={turm} rotation-x={-Math.PI / 2} visible={false} renderOrder={3}>
        <ringGeometry args={[8.35, 8.5, 80]} />
        <meshBasicMaterial color="#ff4d3d" transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </>
  );
}
