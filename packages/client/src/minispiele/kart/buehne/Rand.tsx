/**
 * Dichtere Ränder am Burghof-Ring (Robin, 06.12.2026 abends: „die Map, die
 * Umrandung … da fehlt auch noch schon einiges"). Im Konzeptbild stehen
 * hinter den Strohballen Blumenbüsche, und die Felder säumt ein Holzzaun;
 * bei uns lag hinter dem Stroh nur leere Wiese.
 *
 * - **Blumenbüsche** in der Strohreihe (jeder dritte Platz, `blumenLuecke`):
 *   ein grüner Busch, darauf ein paar Blüten in Rot, Weiß, Gelb und Rosa.
 *   Hinter den Ballen sah man sie aus der Fahrersicht gar nicht.
 * - **Holzzaun an den Feldern**, hinter den Büschen (derselbe wie auf der
 *   Weide, `zaunPlan` in Weide.tsx).
 *
 * Alles als Instanzenscharen, je Teil ein Zeichenaufruf (CLAUDE.md „Context Lost").
 */

import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';

import { WAND } from '../physik';
import { abtastungBei, imWasser, ortAufWeg, randVon, type Strecke } from '../strecke';
import { STROH_ABSTAND, blumenLuecke, freiVonStrecke, zufall } from './gemeinsam';
import { Zaun, zaunPlan } from './Weide';

const BLUETEN = ['#e0412f', '#f6f1e4', '#f2c63a', '#ef8fb0', '#e0412f', '#f6f1e4'];
const BLATT = ['#4f8f3a', '#5c9c40', '#467f33', '#6aa84a'];

interface Busch {
  x: number;
  y: number;
  z: number;
  gross: number;
  dreh: number;
}

/** Am Start stehen Zuschauer: Dort kein Zaun. */
function frei(s: number, L: number): boolean {
  return s > 40 && s < L - 40;
}

function buschPlan(strecke: Strecke): { buesche: Busch[]; blueten: { x: number; y: number; z: number; farbe: string }[] } {
  const r = zufall(1312);
  const buesche: Busch[] = [];
  const blueten: { x: number; y: number; z: number; farbe: string }[] = [];
  const L = strecke.laenge;
  for (let s = 0; s < L; s += STROH_ABSTAND) {
    const q = abtastungBei(strecke, s);
    if (!randVon(q.art).gras || !blumenLuecke(s, L, q.art, q.y)) continue;
    for (const seite of [-1, 1]) {
      // In der Lücke der Strohreihe, auf dem Grasstreifen in Fahrbahnhöhe.
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * wand);
      if (!freiVonStrecke(strecke, o.x, o.z, wand - 0.5) || imWasser(strecke, o.x, o.z)) continue;
      const y = o.y;
      const gross = 0.95 + r() * 0.35;
      buesche.push({ x: o.x, y, z: o.z, gross, dreh: r() * Math.PI * 2 });
      const n = 4 + Math.floor(r() * 3);
      const farbe = BLUETEN[Math.floor(r() * BLUETEN.length)]!;
      for (let i = 0; i < n; i += 1) {
        const w = r() * Math.PI * 2;
        const a = r() * 0.5 * gross;
        // Auf der Buschoberfläche (Kugel 0.6, um 0.8 gestaucht, Mitte 0.35 hoch) — vorher lagen die Blüten im Laub.
        const oben = 0.35 + 0.48 * Math.sqrt(Math.max(0, 1 - (a / (0.6 * gross)) ** 2));
        blueten.push({ x: o.x + Math.cos(w) * a, y: y + gross * oben + 0.04, z: o.z + Math.sin(w) * a, farbe: r() < 0.75 ? farbe : BLUETEN[Math.floor(r() * BLUETEN.length)]! });
      }
    }
  }
  return { buesche, blueten };
}

const M = new Matrix4();
const Q = new Quaternion();
const POS = new Vector3();
const MASS = new Vector3();
const OBEN = new Vector3(0, 1, 0);

function Blumen({ strecke }: { strecke: Strecke }): React.JSX.Element | null {
  const plan = useMemo(() => buschPlan(strecke), [strecke]);
  const busch = useRef<InstancedMesh>(null);
  const bluete = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const b = busch.current;
    const f = bluete.current;
    if (!b || !f) return;
    const c = new Color();
    const r = zufall(77);
    plan.buesche.forEach((o, i) => {
      Q.setFromAxisAngle(OBEN, o.dreh);
      M.compose(POS.set(o.x, o.y + o.gross * 0.35, o.z), Q, MASS.set(o.gross, o.gross * 0.8, o.gross));
      b.setMatrixAt(i, M);
      b.setColorAt(i, c.set(BLATT[Math.floor(r() * BLATT.length)]!));
    });
    plan.blueten.forEach((o, i) => {
      M.compose(POS.set(o.x, o.y, o.z), Q.identity(), MASS.set(1, 0.7, 1));
      f.setMatrixAt(i, M);
      f.setColorAt(i, c.set(o.farbe));
    });
    b.instanceMatrix.needsUpdate = true;
    f.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    if (f.instanceColor) f.instanceColor.needsUpdate = true;
  }, [plan]);
  if (plan.buesche.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={busch} args={[undefined, undefined, plan.buesche.length]}>
        <icosahedronGeometry args={[0.6, 1]} />
        <meshStandardMaterial roughness={0.95} flatShading />
      </instancedMesh>
      <instancedMesh ref={bluete} args={[undefined, undefined, plan.blueten.length]}>
        <icosahedronGeometry args={[0.18, 0]} />
        <meshStandardMaterial roughness={0.7} emissive="#3a2a10" emissiveIntensity={0.25} />
      </instancedMesh>
    </group>
  );
}

export function Rand({ strecke }: { strecke: Strecke }): React.JSX.Element {
  // Felder und Feldweg: Zaun hinter den Büschen.
  const zaun = useMemo(
    () => zaunPlan(strecke, (q, s) => (q.art === 'feld' || q.art === 'weg') && frei(s, strecke.laenge), (q) => q.halb + WAND + 2.9),
    [strecke],
  );
  return (
    <group>
      <Blumen strecke={strecke} />
      {zaun.pfosten.length > 0 && <Zaun plan={zaun} />}
    </group>
  );
}
