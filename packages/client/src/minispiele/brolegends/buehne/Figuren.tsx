/**
 * BroLegends, Bühne: die Körper der Champions, für die es kein fertiges 3D-Modell gibt — Panda, Giraffe und Krabbe.
 *
 * Der Pinguin trägt den Skin aus der Lobby (ein Modell aus dem Kartrennen). Für die drei neuen Champions
 * (Tom, 12.12.2026) gibt es noch keine Modelle; bis welche bestellt sind, stehen sie hier aus Grundkörpern.
 * Jede Figur ist in Metern gebaut, steht mit den Füßen auf y = 0 und schaut nach +z. Ihre Glieder bewegt sie
 * selbst; Ort, Blickrichtung, Größe und alles, was um sie schwebt (Schild, Eisblock), stellt `Figur` in
 * Einheiten.tsx. Damit Körper und Glieder im selben Takt laufen, rechnet `Figur` den Gang einmal aus und
 * reicht ihn hier herein.
 */

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';

/** Der Gang einer Figur in diesem Bild — von `Figur` geschrieben, von den Körpern gelesen. */
export interface Gang {
  /** Schrittwelle von −1 bis 1; 0, wenn die Figur steht. */
  schritt: number;
  /** Der Winkel hinter der Schrittwelle — für Glieder, die versetzt laufen (die Beine der Krabbe). */
  phase: number;
  /** Ausholen und Zuschlagen: steigt von 0 auf 1 und fällt zurück, solange ein Angriff oder Zauber läuft. */
  hieb: number;
  /** Läuft immer weiter: Atmen, Wippen, Schnappen. */
  atem: number;
  /** Rennt gerade (Galopp). */
  eile: boolean;
}

type GangRef = React.RefObject<Gang>;
type V3 = [number, number, number];

/** Eine Kugel mit Radius 1, über `g` in Form gezogen. */
function Ball({ p, g, f, d }: { p: V3; g: V3 | number; f: string; d?: V3 }): React.JSX.Element {
  return (
    <mesh position={p} scale={g} rotation={d}>
      <sphereGeometry args={[1, 18, 14]} />
      <meshStandardMaterial color={f} roughness={0.8} />
    </mesh>
  );
}

/** Ein Rohr, das nach oben steht: unten `r`, oben `oben` breit, `l` lang. */
function Rohr({ p, r, oben, l, f, d }: { p: V3; r: number; oben?: number; l: number; f: string; d?: V3 }): React.JSX.Element {
  return (
    <mesh position={p} rotation={d}>
      <cylinderGeometry args={[oben ?? r, r, l, 12]} />
      <meshStandardMaterial color={f} roughness={0.8} />
    </mesh>
  );
}

/** Ein Kegel, dessen Spitze ohne Drehung nach oben zeigt. */
function Kegel({ p, r, l, f, d }: { p: V3; r: number; l: number; f: string; d?: V3 }): React.JSX.Element {
  return (
    <mesh position={p} rotation={d}>
      <coneGeometry args={[r, l, 10]} />
      <meshStandardMaterial color={f} roughness={0.8} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Panda
// ---------------------------------------------------------------------------

const PANDA_WEISS = '#f7f4ec';
const PANDA_SCHWARZ = '#22232b';
const BAMBUS = '#86c25c';
const BAMBUS_KNOTEN = '#4f8f3a';

/** Der Panda: rund, schwarz-weiß, mit einem Bambusstab in der rechten Pfote — damit schlägt er zu. */
export function Panda({ gang }: { gang: GangRef }): React.JSX.Element {
  const beinL = useRef<Group>(null);
  const beinR = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const kopf = useRef<Group>(null);
  useFrame(() => {
    const g = gang.current;
    if (beinL.current) beinL.current.rotation.x = g.schritt * 0.6;
    if (beinR.current) beinR.current.rotation.x = -g.schritt * 0.6;
    if (armL.current) armL.current.rotation.x = -g.schritt * 0.5;
    // Der Stab schwingt von hinten oben nach vorn.
    if (armR.current) armR.current.rotation.x = g.schritt * 0.4 - g.hieb * 1.7;
    if (kopf.current) kopf.current.rotation.z = Math.sin(g.atem * 0.7) * 0.04 + g.schritt * 0.05;
  });
  return (
    <group>
      <group ref={beinL} position={[-0.45, 0.8, 0]}>
        <Ball p={[0, -0.38, 0.05]} g={[0.4, 0.46, 0.46]} f={PANDA_SCHWARZ} />
      </group>
      <group ref={beinR} position={[0.45, 0.8, 0]}>
        <Ball p={[0, -0.38, 0.05]} g={[0.4, 0.46, 0.46]} f={PANDA_SCHWARZ} />
      </group>
      <Ball p={[0, 1.3, 0]} g={[0.98, 0.95, 0.86]} f={PANDA_WEISS} />
      {/* Das schwarze Band über die Schultern, das jeden Panda ausmacht. */}
      <Ball p={[0, 1.7, -0.02]} g={[0.95, 0.5, 0.82]} f={PANDA_SCHWARZ} />
      <group ref={armL} position={[-0.86, 1.78, 0.05]}>
        <Ball p={[-0.1, -0.42, 0.08]} g={[0.3, 0.58, 0.32]} f={PANDA_SCHWARZ} />
      </group>
      <group ref={armR} position={[0.86, 1.78, 0.05]}>
        <Ball p={[0.1, -0.42, 0.08]} g={[0.3, 0.58, 0.32]} f={PANDA_SCHWARZ} />
        <group position={[0.16, -0.86, 0.22]} rotation={[0.3, 0, -0.08]}>
          <Rohr p={[0, 0.55, 0]} r={0.075} l={2.8} f={BAMBUS} />
          {[-0.6, 0.1, 0.8, 1.5].map((y) => (
            <Rohr key={y} p={[0, y, 0]} r={0.1} l={0.07} f={BAMBUS_KNOTEN} />
          ))}
          <Ball p={[0.16, 1.62, 0]} g={[0.22, 0.07, 0.1]} f={BAMBUS_KNOTEN} d={[0, 0, 0.6]} />
          <Ball p={[-0.14, 1.3, 0]} g={[0.2, 0.06, 0.09]} f={BAMBUS_KNOTEN} d={[0, 0, -0.7]} />
        </group>
      </group>
      <group ref={kopf} position={[0, 2.32, 0.08]}>
        <Ball p={[0, 0, 0]} g={[0.72, 0.66, 0.66]} f={PANDA_WEISS} />
        <Ball p={[-0.5, 0.5, -0.05]} g={0.23} f={PANDA_SCHWARZ} />
        <Ball p={[0.5, 0.5, -0.05]} g={0.23} f={PANDA_SCHWARZ} />
        {/* Die Augenflecken hängen außen etwas herab — das macht den Blick freundlich. */}
        <Ball p={[-0.27, 0.06, 0.55]} g={[0.17, 0.23, 0.1]} f={PANDA_SCHWARZ} d={[0, 0, -0.4]} />
        <Ball p={[0.27, 0.06, 0.55]} g={[0.17, 0.23, 0.1]} f={PANDA_SCHWARZ} d={[0, 0, 0.4]} />
        <Ball p={[-0.25, 0.1, 0.63]} g={0.06} f="#ffffff" />
        <Ball p={[0.25, 0.1, 0.63]} g={0.06} f="#ffffff" />
        <Ball p={[0, -0.15, 0.55]} g={[0.25, 0.18, 0.18]} f={PANDA_WEISS} />
        <Ball p={[0, -0.09, 0.71]} g={[0.09, 0.065, 0.06]} f={PANDA_SCHWARZ} />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Giraffe
// ---------------------------------------------------------------------------

const GIRAFFE_GELB = '#f0bf4c';
const GIRAFFE_FLECK = '#a8642c';
const GIRAFFE_HELL = '#f8e2a8';
const HUF = '#5a3b22';

/** Flecken auf dem Rumpf: Kugeln, die halb im Fell stecken, sodass nur eine Kappe herausschaut. */
const RUMPF_FLECKEN: V3[] = [
  [0.56, 2.3, 0.35],
  [-0.56, 2.22, -0.3],
  [0.52, 2.0, -0.55],
  [-0.54, 2.38, 0.5],
  [0.1, 2.62, -0.3],
  [-0.15, 2.6, 0.45],
  [0.45, 1.72, 0.2],
  [-0.48, 1.75, -0.65],
];
const HALS_FLECKEN: V3[] = [
  [0.19, 0.45, 0.1],
  [-0.2, 0.8, 0.02],
  [0.05, 1.1, 0.2],
  [0.17, 1.45, -0.02],
  [-0.14, 1.75, 0.1],
];
/** Die vier Beine: vorn links, vorn rechts, hinten links, hinten rechts. */
const GIRAFFE_BEINE: [number, number][] = [
  [-0.4, 0.68],
  [0.4, 0.68],
  [-0.4, -0.68],
  [0.4, -0.68],
];
/** Wie weit der Hals in Ruhe nach vorn geneigt ist. */
const HALS_RUHE = 0.2;

/** Die Giraffe: lange Beine, noch längerer Hals. Beim Zuschlagen saust der Kopf nach vorn herab — die Kopfnuss. */
export function Giraffe({ gang }: { gang: GangRef }): React.JSX.Element {
  const beine = useRef<(Group | null)[]>([]);
  const hals = useRef<Group>(null);
  const schwanz = useRef<Group>(null);
  useFrame(() => {
    const g = gang.current;
    const weit = g.eile ? 0.8 : 0.5;
    // Kreuzgang: vorn links läuft mit hinten rechts.
    beine.current.forEach((b, i) => {
      if (b) b.rotation.x = g.schritt * weit * (i === 0 || i === 3 ? 1 : -1);
    });
    if (hals.current) {
      hals.current.rotation.x = HALS_RUHE + Math.sin(g.atem * 0.6) * 0.025 + g.schritt * 0.04 + (g.eile ? 0.25 : 0) + g.hieb * 1.05;
      hals.current.rotation.z = Math.sin(g.atem * 0.45) * 0.03;
    }
    if (schwanz.current) schwanz.current.rotation.z = Math.sin(g.atem * 1.8) * 0.35;
  });
  return (
    <group>
      {GIRAFFE_BEINE.map(([x, z], i) => (
        <group
          key={i}
          position={[x, 1.8, z]}
          ref={(b) => {
            beine.current[i] = b;
          }}
        >
          <Rohr p={[0, -0.82, 0]} r={0.12} oben={0.16} l={1.64} f={GIRAFFE_GELB} />
          <Rohr p={[0, -1.69, 0]} r={0.17} l={0.22} f={HUF} />
        </group>
      ))}
      <Ball p={[0, 2.08, 0]} g={[0.72, 0.68, 1.15]} f={GIRAFFE_GELB} />
      {RUMPF_FLECKEN.map((p, i) => (
        <Ball key={i} p={p} g={0.2} f={GIRAFFE_FLECK} />
      ))}
      <group ref={schwanz} position={[0, 2.2, -1.08]}>
        <Rohr p={[0, -0.38, -0.12]} r={0.04} l={0.8} f={GIRAFFE_GELB} d={[0.3, 0, 0]} />
        <Ball p={[0, -0.8, -0.25]} g={[0.09, 0.16, 0.09]} f={GIRAFFE_FLECK} />
      </group>
      <group ref={hals} position={[0, 2.4, 0.8]} rotation-x={HALS_RUHE}>
        <Rohr p={[0, 1.0, 0]} r={0.28} oben={0.19} l={2.15} f={GIRAFFE_GELB} />
        {/* Die Mähne den Nacken hinab. */}
        <mesh position={[0, 1.05, -0.22]} scale={[0.07, 1.9, 0.14]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={GIRAFFE_FLECK} roughness={0.8} />
        </mesh>
        {HALS_FLECKEN.map((p, i) => (
          <Ball key={i} p={p} g={0.13} f={GIRAFFE_FLECK} />
        ))}
        {/* Der Kopf schaut geradeaus, auch wenn der Hals schräg steht. */}
        <group position={[0, 2.15, 0.1]} rotation-x={0.1}>
          <Ball p={[0, 0, 0.12]} g={[0.3, 0.3, 0.46]} f={GIRAFFE_GELB} />
          <Ball p={[0, -0.06, 0.5]} g={[0.24, 0.2, 0.26]} f={GIRAFFE_HELL} />
          <Ball p={[-0.25, 0.08, 0.2]} g={0.065} f="#1a1208" />
          <Ball p={[0.25, 0.08, 0.2]} g={0.065} f="#1a1208" />
          <Ball p={[-0.36, 0.12, -0.12]} g={[0.2, 0.08, 0.1]} f={GIRAFFE_GELB} d={[0, 0, 0.4]} />
          <Ball p={[0.36, 0.12, -0.12]} g={[0.2, 0.08, 0.1]} f={GIRAFFE_GELB} d={[0, 0, -0.4]} />
          {/* Die beiden Hörnchen mit ihren dunklen Knubbeln. */}
          <Rohr p={[-0.12, 0.4, -0.02]} r={0.045} l={0.34} f={GIRAFFE_GELB} />
          <Rohr p={[0.12, 0.4, -0.02]} r={0.045} l={0.34} f={GIRAFFE_GELB} />
          <Ball p={[-0.12, 0.6, -0.02]} g={0.085} f={GIRAFFE_FLECK} />
          <Ball p={[0.12, 0.6, -0.02]} g={0.085} f={GIRAFFE_FLECK} />
        </group>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Krabbe
// ---------------------------------------------------------------------------

const KRABBE_ROT = '#e0523c';
const KRABBE_DUNKEL = '#b5382a';
const KRABBE_HELL = '#ffc9a8';

/** Sechs Laufbeine: je Seite drei, von vorn nach hinten. */
const KRABBE_BEINE: [number, number][] = [
  [-1, 0.4],
  [-1, 0],
  [-1, -0.4],
  [1, 0.4],
  [1, 0],
  [1, -0.4],
];

/** Eine Schere: der dicke Ballen, ein fester Finger unten und einer oben, der auf- und zuschnappt. */
function Schere({ seite, gross, gang }: { seite: -1 | 1; gross: number; gang: GangRef }): React.JSX.Element {
  const arm = useRef<Group>(null);
  const finger = useRef<Group>(null);
  useFrame(() => {
    const g = gang.current;
    // In Ruhe schnappt die Schere ab und zu ins Leere; beim Zuschlagen stößt sie vor und schließt sich.
    const klappern = Math.max(0, Math.sin(g.atem * 1.3 + seite)) ** 6;
    if (arm.current) {
      arm.current.rotation.x = -g.hieb * 0.5 + g.schritt * 0.05 * seite;
      arm.current.position.z = 0.5 + g.hieb * 0.45;
    }
    if (finger.current) finger.current.rotation.x = -0.5 + klappern * 0.4 + g.hieb * 0.5;
  });
  return (
    <group ref={arm} position={[seite * 0.95, 1.05, 0.5]}>
      <Rohr p={[seite * 0.22, 0.14, 0.32]} r={0.11} l={0.85} f={KRABBE_ROT} d={[1.05, 0, seite * -0.5]} />
      <group position={[seite * 0.42, 0.32, 0.78]} scale={gross}>
        <Ball p={[0, 0, 0]} g={[0.3, 0.27, 0.36]} f={KRABBE_ROT} />
        <Kegel p={[0, -0.12, 0.48]} r={0.13} l={0.52} f={KRABBE_DUNKEL} d={[Math.PI / 2 + 0.15, 0, 0]} />
        <group ref={finger} position={[0, 0.1, 0.2]}>
          <Kegel p={[0, 0, 0.34]} r={0.17} l={0.66} f={KRABBE_ROT} d={[Math.PI / 2, 0, 0]} />
        </group>
      </group>
    </group>
  );
}

/** Die Krabbe: flach und breit, Augen auf Stielen, sechs flinke Beine — und rechts die große Schere für den Haken. */
export function Krabbe({ gang }: { gang: GangRef }): React.JSX.Element {
  const beine = useRef<(Group | null)[]>([]);
  const augen = useRef<Group>(null);
  useFrame(() => {
    const g = gang.current;
    const lauf = g.schritt === 0 ? 0 : 1;
    // Die Beine trippeln der Reihe nach, nie alle gleichzeitig.
    beine.current.forEach((b, i) => {
      if (!b) return;
      const seite = KRABBE_BEINE[i]![0];
      b.rotation.z = Math.sin(g.phase + i * 2.1) * 0.28 * lauf * seite;
      b.rotation.y = Math.cos(g.phase + i * 2.1) * 0.22 * lauf;
    });
    if (augen.current) augen.current.rotation.x = Math.sin(g.atem * 0.9) * 0.06 - g.hieb * 0.15;
  });
  return (
    <group>
      {KRABBE_BEINE.map(([seite, z], i) => (
        <group
          key={i}
          position={[seite * 0.95, 0.9, z]}
          ref={(b) => {
            beine.current[i] = b;
          }}
        >
          <Rohr p={[seite * 0.3, 0.12, 0]} r={0.09} l={0.72} f={KRABBE_ROT} d={[0, 0, seite * -1.15]} />
          <Kegel p={[seite * 0.72, -0.34, 0]} r={0.1} l={1.12} f={KRABBE_DUNKEL} d={[0, 0, Math.PI + seite * 0.2]} />
        </group>
      ))}
      <Ball p={[0, 0.98, 0]} g={[1.2, 0.56, 0.86]} f={KRABBE_ROT} />
      <Ball p={[0, 0.84, 0.14]} g={[1.0, 0.42, 0.76]} f={KRABBE_HELL} />
      {/* Zwei Buckel auf dem Panzer, damit er von oben nicht wie ein glattes Ei aussieht. */}
      <Ball p={[-0.5, 1.38, -0.15]} g={[0.3, 0.16, 0.26]} f={KRABBE_DUNKEL} />
      <Ball p={[0.5, 1.38, -0.15]} g={[0.3, 0.16, 0.26]} f={KRABBE_DUNKEL} />
      <group ref={augen} position={[0, 1.3, 0.5]}>
        {([-1, 1] as const).map((seite) => (
          <group key={seite} position={[seite * 0.36, 0, 0]}>
            <Rohr p={[0, 0.3, 0]} r={0.06} l={0.6} f={KRABBE_ROT} />
            <Ball p={[0, 0.66, 0]} g={0.2} f="#ffffff" />
            <Ball p={[0, 0.68, 0.15]} g={0.095} f="#141414" />
          </group>
        ))}
      </group>
      <Schere seite={-1} gross={0.95} gang={gang} />
      <Schere seite={1} gross={1.3} gang={gang} />
    </group>
  );
}
