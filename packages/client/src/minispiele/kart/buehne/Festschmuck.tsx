/**
 * Festschmuck am Burghof-Ring (06.12.2026, nach dem Vergleich mit dem
 * Konzeptbild): Wimpelketten quer über Gasse, Marktplatz und Vorplatz,
 * dazu Fahnenmasten mit wehenden Bannern rund um den Start. Im Konzeptbild
 * sind die Ränder dicht und bunt; bei uns war zwischen Häusern und Ständen
 * zu viel leeres Grün.
 *
 * Alles als Instanzenscharen (Seil, Wimpel, Masten, Banner) mit geteilten
 * Stoffen — wie Zaun und Deko, CLAUDE.md „Context Lost".
 */

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, type InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';

import { WAND } from '../physik';
import { abtastungBei, ortAufWeg, type Strecke } from '../strecke';
import { freiVonStrecke } from './gemeinsam';

/** Wimpelfarben: kräftig, aber nicht grell — dieselben Töne wie die Markisen der Stände. */
const FARBEN = ['#d9412f', '#f2c12e', '#2f7fd1', '#f4efe2', '#3fa35a', '#e2793a'];
/** Abstand der Wimpel auf dem Seil. */
const WIMPEL_ABSTAND = 0.95;
/** So weit hängt ein Seil in der Mitte durch, je Einheit Spannweite. */
const DURCHHANG = 0.045;

interface Punkt {
  x: number;
  y: number;
  z: number;
}

interface Kette {
  a: Punkt;
  b: Punkt;
}

interface Mast {
  x: number;
  z: number;
  boden: number;
  hoch: number;
  /** Richtung, in die das Banner weht (Bogenmaß um y). */
  wind: number;
  farbe: string;
}

interface Schmuckplan {
  ketten: Kette[];
  masten: Mast[];
}

/** Ist der Abschnitt ein ebenerdiger Platz (Markt)? Der erhöhte Burghof hat Mauern statt Ständen. */
const ebenerPlatz = (art: string, y: number) => art === 'platz' && y <= 1;

function schmuckplan(strecke: Strecke): Schmuckplan {
  const ketten: Kette[] = [];
  const masten: Mast[] = [];
  const L = strecke.laenge;

  // Gasse: Ketten von Hausfront zu Hausfront. Die Häuser stehen bei halb + 4,6 (Deko.tsx), ihre Front etwa 2 davor.
  let letzte = -Infinity;
  for (let s = 0; s < L; s += 2) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'gasse' || s - letzte < 14) continue;
    letzte = s;
    const weit = q.halb + 2.2;
    const l = ortAufWeg(strecke, s, -weit);
    const r = ortAufWeg(strecke, s + 3, weit);
    ketten.push({ a: { x: l.x, y: q.y + 7.4, z: l.z }, b: { x: r.x, y: q.y + 7.4, z: r.z } });
  }

  // Markt und Vorplatz: Masten links und rechts, Ketten quer darüber und an den Seiten entlang.
  // Der Vorplatz reicht über die Ziellinie hinweg (Weg < 0 ist das Rundenende), deshalb
  // laufen die Bereiche über `ortAufWeg`, das den Weg um die Runde herum faltet.
  const bereiche: [number, number][] = [[-30, 36]];
  let anfang: number | null = null;
  for (let s = 40; s <= L - 34; s += 2) {
    const q = abtastungBei(strecke, s);
    const ja = ebenerPlatz(q.art, q.y);
    if (ja && anfang === null) anfang = s;
    if (!ja && anfang !== null) {
      bereiche.push([anfang, s]);
      anfang = null;
    }
  }
  let mastNr = 0;
  for (const [von, bis] of bereiche) {
    let vorher: [Punkt, Punkt] | null = null;
    for (let sRoh = von + 4; sRoh < bis - 2; sRoh += 11) {
      // Am Startbogen selbst kein Mast: Er hat seine eigenen Pfeiler.
      if (Math.abs(sRoh) < 5) continue;
      const s = ortAufWeg(strecke, sRoh).s;
      const q = abtastungBei(strecke, s);
      const weit = q.halb + WAND + 1.2;
      const orte = [ortAufWeg(strecke, s, -weit), ortAufWeg(strecke, s, weit)];
      // Nur paarweise: Ein einzelner Mast ohne Gegenüber sieht vergessen aus.
      if (!orte.every((o) => freiVonStrecke(strecke, o.x, o.z, weit - 0.6))) {
        vorher = null;
        continue;
      }
      const hoch = 8.4;
      const paar = orte.map((o): Punkt => {
        // Das Banner weht vom Platz weg nach außen: Über der Fahrbahn verdeckte es die Sicht.
        const wind = Math.atan2(-(o.z - q.z), o.x - q.x);
        masten.push({ x: o.x, z: o.z, boden: q.y, hoch, wind, farbe: FARBEN[mastNr++ % 3]! });
        return { x: o.x, y: q.y + hoch - 0.6, z: o.z };
      });
      ketten.push({ a: paar[0]!, b: paar[1]! });
      // An den Seiten entlang zum vorigen Mastpaar: Die Ketten bilden ein Dach über dem Platz.
      if (vorher) {
        ketten.push({ a: vorher[0], b: paar[0]! });
        ketten.push({ a: vorher[1], b: paar[1]! });
      }
      vorher = [paar[0]!, paar[1]!];
    }
  }
  return { ketten, masten };
}

/** Ein Punkt auf der durchhängenden Kette, t von 0 bis 1. */
function aufKette(k: Kette, t: number, aus: Vector3): Vector3 {
  const spann = Math.hypot(k.b.x - k.a.x, k.b.z - k.a.z);
  return aus.set(k.a.x + (k.b.x - k.a.x) * t, k.a.y + (k.b.y - k.a.y) * t - 4 * t * (1 - t) * spann * DURCHHANG, k.a.z + (k.b.z - k.a.z) * t);
}

/** Ein Wimpel: Dreieck mit der Spitze nach unten, die Oberkante liegt auf dem Seil (lokal x). */
function wimpelForm(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-0.34, 0, 0, 0.34, 0, 0, 0, -0.78, 0], 3));
  g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  return g;
}

/** Ein Banner: hohes Rechteck mit Schwalbenschwanz, hängt vom Mast (lokal x = vom Mast weg). */
function bannerForm(): BufferGeometry {
  const g = new BufferGeometry();
  const b = 1.5;
  const h = 2.6;
  const p = [0, 0, 0, b, 0, 0, b, -h, 0, 0, 0, 0, b, -h, 0, b / 2, -h + 0.6, 0, 0, 0, 0, b / 2, -h + 0.6, 0, 0, -h, 0];
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

const OBJ = new Object3D();
const M = new Matrix4();
const Q = new Quaternion();
const V = new Vector3();
const W = new Vector3();
const OBEN = new Vector3(0, 1, 0);

function Ketten({ ketten }: { ketten: readonly Kette[] }): React.JSX.Element | null {
  const seil = useRef<InstancedMesh>(null);
  const wimpel = useRef<InstancedMesh>(null);
  const { stuecke, fahnen } = useMemo(() => {
    const st: { mitte: Vector3; laenge: number; richtung: Vector3 }[] = [];
    const fa: { ort: Vector3; winkel: number; farbe: string }[] = [];
    let nr = 0;
    for (const k of ketten) {
      const spann = Math.hypot(k.b.x - k.a.x, k.b.z - k.a.z);
      const teile = Math.max(4, Math.round(spann / 3));
      for (let i = 0; i < teile; i += 1) {
        const a = aufKette(k, i / teile, new Vector3());
        const b = aufKette(k, (i + 1) / teile, new Vector3());
        st.push({ mitte: a.clone().add(b).multiplyScalar(0.5), laenge: a.distanceTo(b), richtung: b.clone().sub(a).normalize() });
      }
      const winkel = Math.atan2(-(k.b.z - k.a.z), k.b.x - k.a.x);
      const anzahl = Math.floor(spann / WIMPEL_ABSTAND);
      for (let i = 1; i < anzahl; i += 1) {
        fa.push({ ort: aufKette(k, i / anzahl, new Vector3()), winkel, farbe: FARBEN[nr++ % FARBEN.length]! });
      }
    }
    return { stuecke: st, fahnen: fa };
  }, [ketten]);
  const form = useMemo(() => wimpelForm(), []);
  useLayoutEffect(() => {
    const s = seil.current;
    if (s) {
      stuecke.forEach((t, i) => {
        Q.setFromUnitVectors(OBEN, t.richtung);
        M.compose(t.mitte, Q, V.set(1, t.laenge, 1));
        s.setMatrixAt(i, M);
      });
      s.instanceMatrix.needsUpdate = true;
    }
    const w = wimpel.current;
    if (w) {
      const farbe = new Color();
      fahnen.forEach((f, i) => {
        OBJ.position.copy(f.ort);
        OBJ.rotation.set(0, f.winkel, 0);
        OBJ.updateMatrix();
        w.setMatrixAt(i, OBJ.matrix);
        w.setColorAt(i, farbe.set(f.farbe));
      });
      w.instanceMatrix.needsUpdate = true;
      if (w.instanceColor) w.instanceColor.needsUpdate = true;
    }
  }, [stuecke, fahnen]);
  useLayoutEffect(() => () => form.dispose(), [form]);
  if (ketten.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={seil} args={[undefined, undefined, stuecke.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.03, 0.03, 1, 4]} />
        <meshStandardMaterial color="#4a3423" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={wimpel} args={[form, undefined, fahnen.length]} frustumCulled={false}>
        <meshStandardMaterial side={DoubleSide} roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

function Masten({ masten }: { masten: readonly Mast[] }): React.JSX.Element | null {
  const stange = useRef<InstancedMesh>(null);
  const knauf = useRef<InstancedMesh>(null);
  const banner = useRef<InstancedMesh>(null);
  const form = useMemo(() => bannerForm(), []);
  useLayoutEffect(() => () => form.dispose(), [form]);
  useLayoutEffect(() => {
    const s = stange.current;
    const k = knauf.current;
    const b = banner.current;
    if (!s || !k || !b) return;
    const farbe = new Color();
    masten.forEach((m, i) => {
      M.compose(V.set(m.x, m.boden + m.hoch / 2, m.z), Q.identity(), W.set(1, m.hoch, 1));
      s.setMatrixAt(i, M);
      M.compose(V.set(m.x, m.boden + m.hoch + 0.15, m.z), Q.identity(), W.set(1, 1, 1));
      k.setMatrixAt(i, M);
      b.setColorAt(i, farbe.set(m.farbe));
    });
    s.instanceMatrix.needsUpdate = true;
    k.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  }, [masten]);
  // Die Banner wehen: jedes schwingt um seinen Mast, versetzt, damit sie nicht im Gleichschritt gehen.
  useFrame(({ clock }) => {
    const b = banner.current;
    if (!b) return;
    const t = clock.elapsedTime;
    masten.forEach((m, i) => {
      OBJ.position.set(m.x, m.boden + m.hoch - 0.3, m.z);
      OBJ.rotation.set(0, m.wind + Math.sin(t * 1.7 + i * 1.3) * 0.25, Math.sin(t * 2.3 + i) * 0.04);
      OBJ.updateMatrix();
      b.setMatrixAt(i, OBJ.matrix);
    });
    b.instanceMatrix.needsUpdate = true;
  });
  if (masten.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={stange} args={[undefined, undefined, masten.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.09, 0.12, 1, 6]} />
        <meshStandardMaterial color="#6b4a2b" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={knauf} args={[undefined, undefined, masten.length]} frustumCulled={false}>
        <sphereGeometry args={[0.2, 8, 6]} />
        <meshStandardMaterial color="#e8b93a" metalness={0.4} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={banner} args={[form, undefined, masten.length]} frustumCulled={false}>
        <meshStandardMaterial side={DoubleSide} roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

export function Festschmuck({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const plan = useMemo(() => schmuckplan(strecke), [strecke]);
  return (
    <group>
      <Ketten ketten={plan.ketten} />
      <Masten masten={plan.masten} />
    </group>
  );
}
