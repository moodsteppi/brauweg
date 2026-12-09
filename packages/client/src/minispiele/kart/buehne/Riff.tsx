/**
 * Die Wasserstrecke unter der Bucht (09.12.2026): Seegras, das sich wiegt, bunte Korallen am Fahrbahnrand,
 * aufsteigende Blasen und der Unterwasserdunst. Alles aus Code (drei instanzierte Scharen), weil es Dutzende
 * Stück sind und sich bewegen soll — Modelle stehen daneben (Wrack, Truhe, Felsen in `Buchtwelt`).
 *
 * Der Dunst: Taucht die Kamera unter die Wasserlinie, wird der Szenennebel kurz und blaugrün; darüber kommt der
 * gewohnte Abenddunst zurück. Die Anzeige legt zusätzlich einen Schimmer darüber (`.unterwasser`, Rennbild).
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, type Fog, type InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';

import { abtastungBei, ortAufWeg, type Strecke } from '../strecke';

interface Halm {
  x: number;
  y: number;
  z: number;
  hoch: number;
  phase: number;
}

/** Zufall mit festem Keim: Das Riff sieht bei jedem Öffnen gleich aus. */
function keim(n: number): () => number {
  let s = n;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const KORALLENFARBEN = ['#ff6f91', '#ff9f43', '#c56cf0', '#ffd23f', '#ff4d6d', '#7bed9f'];

export function Riff({ strecke, hoehe }: { strecke: Strecke; hoehe: (x: number, z: number) => number }): React.JSX.Element | null {
  const plan = useMemo(() => {
    const r = keim(4711);
    const halme: Halm[] = [];
    const korallen: { x: number; y: number; z: number; gross: number; farbe: string; dreh: number }[] = [];
    const blasen: { x: number; z: number; boden: number; phase: number; tempo: number }[] = [];
    for (let s = 0; s < strecke.laenge; s += 1.6) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'unterwasser' || q.y > -0.8) continue;
      for (const seite of [-1, 1]) {
        // Seegras in Büscheln neben der Fahrbahn, Korallen dazwischen, etwas weiter draußen.
        const quer = seite * (q.halb + 1.2 + r() * 9);
        const o = ortAufWeg(strecke, s + r() * 1.5, quer);
        const boden = hoehe(o.x, o.z);
        if (boden > -0.6) continue;
        if (r() < 0.62) {
          for (let k = 0; k < 3; k += 1) halme.push({ x: o.x + (r() - 0.5) * 1.4, y: boden, z: o.z + (r() - 0.5) * 1.4, hoch: Math.min(-boden - 0.3, 1.6 + r() * 2.6), phase: r() * 6.3 });
        } else {
          korallen.push({ x: o.x, y: boden, z: o.z, gross: 0.5 + r() * 0.9, farbe: KORALLENFARBEN[Math.floor(r() * KORALLENFARBEN.length)]!, dreh: r() * 6.3 });
        }
      }
      if (r() < 0.35) {
        const o = ortAufWeg(strecke, s, (r() - 0.5) * (q.halb * 2 + 14));
        blasen.push({ x: o.x, z: o.z, boden: hoehe(o.x, o.z), phase: r() * 10, tempo: 0.8 + r() * 0.9 });
      }
    }
    return { halme, korallen, blasen, oben: strecke.wasser };
  }, [strecke, hoehe]);

  const gras = useRef<InstancedMesh>(null);
  const koralle = useRef<InstancedMesh>(null);
  const blase = useRef<InstancedMesh>(null);
  const m = useMemo(() => new Matrix4(), []);
  const hilf = useMemo(() => new Object3D(), []);

  // Korallen stehen still: einmal setzen.
  useEffect(() => {
    const k = koralle.current;
    if (!k) return;
    const c = new Color();
    plan.korallen.forEach((p, i) => {
      hilf.position.set(p.x, p.y + p.gross * 0.4, p.z);
      hilf.rotation.set(0, p.dreh, 0);
      hilf.scale.set(p.gross, p.gross * 1.3, p.gross);
      hilf.updateMatrix();
      k.setMatrixAt(i, hilf.matrix);
      k.setColorAt(i, c.set(p.farbe));
    });
    k.instanceMatrix.needsUpdate = true;
    if (k.instanceColor) k.instanceColor.needsUpdate = true;
  }, [plan, hilf]);

  const achse = useMemo(() => new Vector3(1, 0, 0), []);
  const q = useMemo(() => new Quaternion(), []);
  const pos = useMemo(() => new Vector3(), []);
  const mass = useMemo(() => new Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const g = gras.current;
    if (g) {
      plan.halme.forEach((h, i) => {
        // Wiegen um den Fuß: kleine Neigung hin und her, jeder Halm im eigenen Takt.
        q.setFromAxisAngle(achse, Math.sin(t * 1.3 + h.phase) * 0.22);
        pos.set(h.x, h.y, h.z);
        mass.set(0.35, h.hoch, 0.35);
        m.compose(pos, q, mass);
        g.setMatrixAt(i, m);
      });
      g.instanceMatrix.needsUpdate = true;
    }
    const b = blase.current;
    if (b) {
      plan.blasen.forEach((p, i) => {
        const tief = plan.oben - p.boden;
        const h = ((t * p.tempo + p.phase) % 6) / 6;
        hilf.position.set(p.x + Math.sin(t * 2 + p.phase) * 0.25, p.boden + h * tief, p.z);
        hilf.rotation.set(0, 0, 0);
        hilf.scale.setScalar(0.08 + h * 0.12);
        hilf.updateMatrix();
        b.setMatrixAt(i, hilf.matrix);
      });
      b.instanceMatrix.needsUpdate = true;
    }
  });

  if (plan.halme.length === 0 && plan.korallen.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={gras} args={[undefined, undefined, plan.halme.length]} frustumCulled={false}>
        {/* Ein Halm: schmaler Kegel, unten am Boden (die Spitze zeigt nach oben). */}
        <coneGeometry args={[0.5, 1, 5, 1]} onUpdate={(geo) => geo.translate(0, 0.5, 0)} />
        <meshStandardMaterial color="#3d9a5c" emissive="#0f3a24" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={koralle} args={[undefined, undefined, plan.korallen.length]} frustumCulled={false}>
        <icosahedronGeometry args={[0.8, 0]} />
        <meshStandardMaterial roughness={0.55} emissive="#2a0f1f" />
      </instancedMesh>
      <instancedMesh ref={blase} args={[undefined, undefined, plan.blasen.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#e6fbff" transparent opacity={0.55} roughness={0.1} emissive="#5fb8d6" emissiveIntensity={0.4} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

/** Unter der Wasserlinie: Nebel kurz und blaugrün; darüber der Nebel der Welt, wie er war. */
export function Unterwasserdunst({ wasser }: { wasser: number }): null {
  const { scene, camera } = useThree();
  const alt = useRef<{ farbe: Color; von: number; bis: number } | null>(null);
  const blau = useMemo(() => new Color('#1f7f9a'), []);
  useFrame(() => {
    const fog = scene.fog as Fog | null;
    if (!fog || !('near' in fog)) return;
    const unten = camera.position.y < wasser - 0.05;
    if (unten && !alt.current) {
      alt.current = { farbe: fog.color.clone(), von: fog.near, bis: fog.far };
      fog.color.copy(blau);
      fog.near = 2;
      fog.far = 55;
    } else if (!unten && alt.current) {
      fog.color.copy(alt.current.farbe);
      fog.near = alt.current.von;
      fog.far = alt.current.bis;
      alt.current = null;
    }
  });
  // Beim Verlassen der Welt den alten Nebel zurückgeben.
  useEffect(
    () => () => {
      const fog = scene.fog as Fog | null;
      if (fog && alt.current) {
        fog.color.copy(alt.current.farbe);
        fog.near = alt.current.von;
        fog.far = alt.current.bis;
      }
    },
    [scene],
  );
  return null;
}
