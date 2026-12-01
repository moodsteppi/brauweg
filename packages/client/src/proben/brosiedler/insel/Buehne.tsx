/**
 * Die 3D-Bühne der Brosiedler-Probe: Gelände, Wasser, Bäume, Straßen,
 * Gebäude (Weg A gemalt / Weg B gebaut) und Leute.
 *
 * Die Bühne hält keinen React-Zustand über die Karte: Sie bekommt die Karte
 * als Objekt und eine `stand`-Zahl, die bei jeder Änderung hochzählt. Nur an
 * dieser Zahl hängen die Neuaufbauten (CLAUDE.md: Effekte an einen Schlüssel,
 * nicht an ein Objekt).
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { BREITE, GEBAEUDE, HOEHE, index, wegDurchNetz, zufall, type Boden, type Gebaeude, type GebaeudeArt, type Karte } from './karte';
import { teileVon, type Teil } from './teile';

export type Weg = 'A' | 'B';

const ARTEN: GebaeudeArt[] = ['huette', 'buergerhaus', 'holzfaeller', 'fischer', 'muehle', 'kontor'];

/** Bodenhöhe der Stufen. Das Wasser steht bei 0, der Grund darunter bei -0,6. */
export const HOEHE_VON: Record<Boden, number> = { wasser: -0.6, strand: 0.12, wiese: 0.25, huegel: 0.6, berg: 1.0 };
export const BAUHOEHE = HOEHE_VON.wiese;

const OBEN: Record<Boden, string[]> = {
  wasser: ['#d9c58f'],
  strand: ['#ead59b', '#e5cf92', '#efdca6'],
  wiese: ['#86b84c', '#7db046', '#8fc055', '#7aa944'],
  huegel: ['#6f9c3e', '#68943a', '#76a443'],
  berg: ['#8f8b7c', '#857f70', '#9a947f', '#7f8a6a'],
};
const SEITE: Record<Boden, string> = { wasser: '#cdb983', strand: '#d4bd82', wiese: '#8d6b45', huegel: '#7c5e3d', berg: '#6d675c' };

const SCHNEE = ['#f4f6f8', '#e9eef2'];
const STUFENHOEHE = 0.4;

/** Höhe der Oberfläche eines Feldes — Berge steigen in Terrassen. */
export function feldHoehe(k: Karte, i: number): number {
  return HOEHE_VON[k.boden[i]] + k.stufe[i] * STUFENHOEHE;
}

/** Mitte eines Feldes in Weltkoordinaten. Die Insel liegt um den Ursprung. */
export function feldMitte(x: number, y: number): [number, number] {
  return [x - BREITE / 2 + 0.5, y - HOEHE / 2 + 0.5];
}

/** Weltpunkt → Feld. */
export function feldAn(wx: number, wz: number): [number, number] {
  return [Math.floor(wx + BREITE / 2), Math.floor(wz + HOEHE / 2)];
}

// ---------------------------------------------------------------------------
// Gelände
// ---------------------------------------------------------------------------

function baueGelaende(k: Karte): THREE.BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  const z = zufall(99);
  const c = new THREE.Color();
  const viereck = (a: number[], b: number[], cc: number[], d: number[], f: string, hell = 1) => {
    c.set(f).multiplyScalar(hell);
    for (const p of [a, b, cc, a, cc, d]) {
      pos.push(p[0], p[1], p[2]);
      farbe.push(c.r, c.g, c.b);
    }
  };
  const h = (x: number, y: number) => (x < 0 || y < 0 || x >= BREITE || y >= HOEHE ? HOEHE_VON.wasser : feldHoehe(k, index(x, y)));
  for (let y = 0; y < HOEHE; y++) {
    for (let x = 0; x < BREITE; x++) {
      const b = k.boden[index(x, y)];
      const [mx, mz] = feldMitte(x, y);
      const x0 = mx - 0.5;
      const x1 = mx + 0.5;
      const z0 = mz - 0.5;
      const z1 = mz + 0.5;
      const hh = feldHoehe(k, index(x, y));
      const reihe = k.stufe[index(x, y)] >= 4 ? SCHNEE : OBEN[b];
      viereck([x0, hh, z0], [x0, hh, z1], [x1, hh, z1], [x1, hh, z0], reihe[Math.floor(z() * reihe.length)], 0.97 + z() * 0.06);
      if (b === 'wasser') continue;
      // Seitenwände nur dort, wo der Nachbar tiefer liegt — sonst sieht man sie nie.
      const s = SEITE[b];
      const o = h(x, y - 1);
      if (o < hh) viereck([x1, hh, z0], [x1, o, z0], [x0, o, z0], [x0, hh, z0], s, 0.8);
      const u = h(x, y + 1);
      if (u < hh) viereck([x0, hh, z1], [x0, u, z1], [x1, u, z1], [x1, hh, z1], s, 1);
      const l = h(x - 1, y);
      if (l < hh) viereck([x0, hh, z0], [x0, l, z0], [x0, l, z1], [x0, hh, z1], s, 0.85);
      const r = h(x + 1, y);
      if (r < hh) viereck([x1, hh, z1], [x1, r, z1], [x1, r, z0], [x1, hh, z0], s, 0.95);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.computeVertexNormals();
  return g;
}

function Gelaende({ karte }: { karte: Karte }): React.JSX.Element {
  const form = useMemo(() => baueGelaende(karte), [karte]);
  useEffect(() => () => form.dispose(), [form]);
  return (
    <mesh geometry={form} receiveShadow>
      <meshStandardMaterial vertexColors flatShading roughness={0.95} />
    </mesh>
  );
}

/** Wasser: eine durchscheinende Fläche über dem Sandgrund, mit leichtem Wellengang im Shader. */
function Wasser(): React.JSX.Element {
  const zeit = useRef({ value: 0 });
  const stoff = useMemo(() => {
    const s = new THREE.MeshStandardMaterial({ color: '#2aa7b8', transparent: true, opacity: 0.78, roughness: 0.25, metalness: 0.05 });
    s.onBeforeCompile = (shader) => {
      shader.uniforms.uZeit = zeit.current;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uZeit;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.z += sin(position.x * 0.9 + uZeit * 1.3) * 0.03 + cos(position.y * 0.7 + uZeit) * 0.03;',
        );
    };
    return s;
  }, []);
  useFrame((_, d) => {
    zeit.current.value += d;
  });
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={0} material={stoff}>
        <planeGeometry args={[220, 220, 110, 110]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.61}>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color="#1b7f93" roughness={1} />
      </mesh>
    </>
  );
}

// ---------------------------------------------------------------------------
// Bäume und Straßen
// ---------------------------------------------------------------------------

const BAUM_STAMM = new THREE.CylinderGeometry(0.05, 0.07, 0.3, 5);
const BAUM_TANNE = new THREE.ConeGeometry(0.28, 0.75, 6);
const BAUM_LAUB = new THREE.IcosahedronGeometry(0.3, 0);
const STOFF_STAMM = new THREE.MeshStandardMaterial({ color: '#6b4a2b', flatShading: true });
const STOFF_TANNE = new THREE.MeshStandardMaterial({ color: '#3f7a3a', flatShading: true });
const STOFF_LAUB = new THREE.MeshStandardMaterial({ color: '#5c9a3c', flatShading: true });
const FELS = new THREE.DodecahedronGeometry(0.32, 0);
const STOFF_FELS = new THREE.MeshStandardMaterial({ color: '#8a857a', flatShading: true });

function Baeume({ karte, stand }: { karte: Karte; stand: number }): React.JSX.Element {
  const stamm = useRef<THREE.InstancedMesh>(null);
  const tanne = useRef<THREE.InstancedMesh>(null);
  const laub = useRef<THREE.InstancedMesh>(null);
  const fels = useRef<THREE.InstancedMesh>(null);
  const max = BREITE * HOEHE;
  useLayoutEffect(() => {
    const z = zufall(5);
    const o = new THREE.Object3D();
    let ns = 0;
    let nt = 0;
    let nl = 0;
    let nf = 0;
    for (let i = 0; i < max; i++) {
      const istBaum = karte.baum[i];
      const a = z();
      const b = z();
      const c = z();
      // Felsbrocken auf den Bergen: Ohne sie sind die Terrassen kahle Platten.
      if (karte.boden[i] === 'berg' && c < 0.35) {
        const [mx, mz] = feldMitte(i % BREITE, Math.floor(i / BREITE));
        o.position.set(mx + (a - 0.5) * 0.5, feldHoehe(karte, i) + 0.08, mz + (b - 0.5) * 0.5);
        o.rotation.set(a * 3, b * 6, c * 3);
        o.scale.set(0.7 + a * 0.8, 0.5 + b * 0.6, 0.7 + c * 0.8);
        o.updateMatrix();
        fels.current!.setMatrixAt(nf++, o.matrix);
      }
      if (!istBaum) continue;
      const [mx, mz] = feldMitte(i % BREITE, Math.floor(i / BREITE));
      const hh = HOEHE_VON[karte.boden[i]];
      const x = mx + (a - 0.5) * 0.4;
      const zz = mz + (b - 0.5) * 0.4;
      const s = 0.8 + c * 0.5;
      o.position.set(x, hh + 0.15 * s, zz);
      o.scale.setScalar(s);
      o.rotation.set(0, a * 6, 0);
      o.updateMatrix();
      stamm.current!.setMatrixAt(ns++, o.matrix);
      if (c < 0.55) {
        o.position.y = hh + 0.62 * s;
        o.updateMatrix();
        tanne.current!.setMatrixAt(nt++, o.matrix);
      } else {
        o.position.y = hh + 0.5 * s;
        o.updateMatrix();
        laub.current!.setMatrixAt(nl++, o.matrix);
      }
    }
    for (const [r, n] of [
      [stamm, ns],
      [tanne, nt],
      [laub, nl],
      [fels, nf],
    ] as const) {
      r.current!.count = n;
      r.current!.instanceMatrix.needsUpdate = true;
      r.current!.computeBoundingSphere();
    }
  }, [karte, stand, max]);
  return (
    <>
      <instancedMesh ref={stamm} args={[BAUM_STAMM, STOFF_STAMM, max]} castShadow />
      <instancedMesh ref={tanne} args={[BAUM_TANNE, STOFF_TANNE, max]} castShadow />
      <instancedMesh ref={laub} args={[BAUM_LAUB, STOFF_LAUB, max]} castShadow />
      <instancedMesh ref={fels} args={[FELS, STOFF_FELS, max]} castShadow receiveShadow />
    </>
  );
}

const STRASSE_FLECK = new THREE.PlaneGeometry(0.6, 0.6).rotateX(-Math.PI / 2);
const STRASSE_STUECK = new THREE.PlaneGeometry(0.42, 0.6).rotateX(-Math.PI / 2);
const STOFF_STRASSE = new THREE.MeshStandardMaterial({ color: '#b8925f', roughness: 1 });

function Strassen({ karte, stand }: { karte: Karte; stand: number }): React.JSX.Element {
  const fleck = useRef<THREE.InstancedMesh>(null);
  const stueck = useRef<THREE.InstancedMesh>(null);
  const max = BREITE * HOEHE;
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    let nf = 0;
    let ns = 0;
    for (let y = 0; y < HOEHE; y++) {
      for (let x = 0; x < BREITE; x++) {
        const i = index(x, y);
        if (!karte.strasse[i]) continue;
        const [mx, mz] = feldMitte(x, y);
        const hh = HOEHE_VON[karte.boden[i]] + 0.012;
        o.rotation.set(0, 0, 0);
        o.position.set(mx, hh, mz);
        o.updateMatrix();
        fleck.current!.setMatrixAt(nf++, o.matrix);
        // Verbindungsstücke nur nach rechts und unten — so liegt jedes genau einmal.
        if (x + 1 < BREITE && karte.strasse[i + 1]) {
          o.position.set(mx + 0.5, hh, mz);
          o.updateMatrix();
          stueck.current!.setMatrixAt(ns++, o.matrix);
        }
        if (y + 1 < HOEHE && karte.strasse[i + BREITE]) {
          o.position.set(mx, hh, mz + 0.5);
          o.rotation.set(0, Math.PI / 2, 0);
          o.updateMatrix();
          stueck.current!.setMatrixAt(ns++, o.matrix);
        }
      }
    }
    fleck.current!.count = nf;
    stueck.current!.count = ns;
    fleck.current!.instanceMatrix.needsUpdate = true;
    stueck.current!.instanceMatrix.needsUpdate = true;
    fleck.current!.computeBoundingSphere();
    stueck.current!.computeBoundingSphere();
  }, [karte, stand, max]);
  return (
    <>
      <instancedMesh ref={fleck} args={[STRASSE_FLECK, STOFF_STRASSE, max]} receiveShadow />
      <instancedMesh ref={stueck} args={[STRASSE_STUECK, STOFF_STRASSE, max * 2]} receiveShadow />
    </>
  );
}

// ---------------------------------------------------------------------------
// Gebäude — Weg B (gebaut)
// ---------------------------------------------------------------------------

function gebaeudeLage(g: { art: GebaeudeArt; x: number; y: number; drehung: number }): THREE.Matrix4 {
  const n = GEBAEUDE[g.art].groesse;
  const [mx, mz] = feldMitte(g.x, g.y);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(mx + (n - 1) / 2, BAUHOEHE, mz + (n - 1) / 2),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (g.drehung * Math.PI) / 2),
    new THREE.Vector3(1, 1, 1),
  );
}

function TeilInstanzen({ teil, lagen }: { teil: Teil; lagen: THREE.Matrix4[] }): React.JSX.Element {
  const ref = useRef<THREE.InstancedMesh>(null);
  const max = 400;
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const n = Math.min(lagen.length, max);
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(lagen[i], teil.lage));
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [lagen, teil]);
  useFrame(({ clock }) => {
    if (!teil.dreht || !ref.current) return;
    const dreh = new THREE.Matrix4().makeRotationZ(clock.elapsedTime * teil.dreht * Math.PI * 2);
    const n = Math.min(lagen.length, max);
    for (let i = 0; i < n; i++) {
      ref.current.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(lagen[i], teil.lage).multiply(dreh));
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[teil.form, teil.stoff, max]} castShadow receiveShadow frustumCulled={false} />;
}

function GebauteGebaeude({ karte, stand, weg }: { karte: Karte; stand: number; weg: (g: Gebaeude) => Weg }): React.JSX.Element {
  const jeArt = useMemo(() => {
    const m = new Map<GebaeudeArt, THREE.Matrix4[]>();
    for (const g of karte.gebaeude) {
      if (weg(g) !== 'B') continue;
      if (!m.has(g.art)) m.set(g.art, []);
      m.get(g.art)!.push(gebaeudeLage(g));
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karte, stand, weg]);
  return (
    <>
      {ARTEN.flatMap((art) => {
        const lagen = jeArt.get(art);
        if (!lagen?.length) return [];
        return teileVon(art).map((teil, i) => <TeilInstanzen key={`${art}-${i}`} teil={teil} lagen={lagen} />);
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Gebäude — Weg A (gemalt)
// ---------------------------------------------------------------------------

/** Seitenverhältnis (Höhe/Breite) der gelieferten Bilder, gemessen nach dem Zuschnitt. */
const BILD_HOCH: Record<GebaeudeArt, number> = {
  huette: 560 / 512,
  buergerhaus: 644 / 512,
  holzfaeller: 538 / 512,
  fischer: 589 / 512,
  muehle: 639 / 512,
  kontor: 539 / 512,
};

/** Wie breit das Motiv gegenüber der Diagonale seiner Grundfläche ist — nach Augenmaß aus den Bildern. */
const BILD_BREITE: Record<GebaeudeArt, number> = {
  huette: 0.8,
  buergerhaus: 0.72,
  holzfaeller: 0.85,
  fischer: 0.85,
  muehle: 0.85,
  kontor: 0.82,
};

const BILDFLAECHE = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

/**
 * Lädt die Bilder per `TextureLoader` im Effekt statt mit `useTexture`:
 * Bis eines da ist, steht eben nichts, und die Leinwand hängt nie an einer
 * Suspense (CLAUDE.md, Runner).
 */
function useBildstoffe(): Partial<Record<GebaeudeArt, THREE.MeshBasicMaterial>> {
  const [stoffe, setStoffe] = useState<Partial<Record<GebaeudeArt, THREE.MeshBasicMaterial>>>({});
  useEffect(() => {
    const lader = new THREE.TextureLoader();
    let aus = false;
    const fertig: THREE.MeshBasicMaterial[] = [];
    for (const art of ARTEN) {
      lader.load(`/brosiedler/probe/geb/${art}.webp`, (t) => {
        if (aus) return t.dispose();
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        const s = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.45, toneMapped: false });
        fertig.push(s);
        setStoffe((alt) => ({ ...alt, [art]: s }));
      });
    }
    return () => {
      aus = true;
      for (const s of fertig) {
        s.map?.dispose();
        s.dispose();
      }
    };
  }, []);
  return stoffe;
}

function BildInstanzen({ art, stoff, gebaeude }: { art: GebaeudeArt; stoff: THREE.Material; gebaeude: Karte['gebaeude'] }): React.JSX.Element {
  const ref = useRef<THREE.InstancedMesh>(null);
  const kamera = useThree((s) => s.camera);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const blick = new THREE.Vector3();
    kamera.getWorldDirection(blick);
    const zurKamera = new THREE.Vector3(-blick.x, 0, -blick.z).normalize();
    const m = new THREE.Matrix4();
    const n = GEBAEUDE[art].groesse;
    const breite = n * Math.SQRT2 * BILD_BREITE[art];
    const hoch = breite * BILD_HOCH[art];
    // Die Unterkante des Bildes sitzt auf der vorderen Ecke der Grundfläche:
    // So steht das Haus auf seinem Feld und wird nicht vom Boden davor
    // angeschnitten (die Fläche kippt mit der Kamera nach hinten).
    const ecke = (n * Math.SQRT2) / 2;
    for (let i = 0; i < gebaeude.length; i++) {
      const g = gebaeude[i];
      const [mx, mz] = feldMitte(g.x, g.y);
      const p = new THREE.Vector3(mx + (n - 1) / 2, BAUHOEHE, mz + (n - 1) / 2).addScaledVector(zurKamera, ecke * 0.8);
      // Die Fläche steht senkrecht zur Blickrichtung; ihr „oben" ist das der Kamera.
      m.compose(p, kamera.quaternion, new THREE.Vector3(breite, hoch, 1));
      mesh.setMatrixAt(i, m);
    }
    mesh.count = gebaeude.length;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[BILDFLAECHE, stoff, 400]} frustumCulled={false} />;
}

function GemalteGebaeude({ karte, stand, weg }: { karte: Karte; stand: number; weg: (g: Gebaeude) => Weg }): React.JSX.Element {
  const stoffe = useBildstoffe();
  const jeArt = useMemo(() => {
    const m = new Map<GebaeudeArt, Karte['gebaeude']>();
    for (const g of karte.gebaeude) {
      if (weg(g) !== 'A') continue;
      if (!m.has(g.art)) m.set(g.art, []);
      (m.get(g.art) as Karte['gebaeude'][number][]).push(g);
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karte, stand, weg]);
  return (
    <>
      {ARTEN.map((art) => {
        const liste = jeArt.get(art);
        const stoff = stoffe[art];
        if (!liste?.length || !stoff) return null;
        return <BildInstanzen key={art} art={art} stoff={stoff} gebaeude={liste} />;
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Leute
// ---------------------------------------------------------------------------

const KOERPER = new THREE.CylinderGeometry(0.045, 0.06, 0.16, 6).translate(0, 0.08, 0);
const KOPF = new THREE.SphereGeometry(0.045, 6, 4).translate(0, 0.2, 0);
const LAST = new THREE.CylinderGeometry(0.03, 0.03, 0.22, 5).rotateZ(Math.PI / 2).translate(0, 0.2, 0.05);
const STOFF_KOERPER = new THREE.MeshStandardMaterial({ flatShading: true });
const STOFF_KOPF = new THREE.MeshStandardMaterial({ color: '#f0c9a0', flatShading: true });
const KLEIDER = ['#8e3b2f', '#3d5a8a', '#6a7d3a', '#a0763a', '#5b4a7a', '#7a7a72'];

interface Laeufer {
  weg: number[];
  schritt: number;
  traegt: boolean;
  seite: number;
  tempo: number;
}

function Leute({ karte, stand, anzahl }: { karte: Karte; stand: number; anzahl: number }): React.JSX.Element {
  const koerper = useRef<THREE.InstancedMesh>(null);
  const kopf = useRef<THREE.InstancedMesh>(null);
  const last = useRef<THREE.InstancedMesh>(null);
  const laeufer = useRef<Laeufer[]>([]);
  const z = useMemo(() => zufall(31), []);
  const strassen = useMemo(() => {
    const liste: number[] = [];
    karte.strasse.forEach((s, i) => s && liste.push(i));
    return liste;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karte, stand]);

  useLayoutEffect(() => {
    const c = new THREE.Color();
    for (let i = 0; i < anzahl; i++) koerper.current!.setColorAt(i, c.set(KLEIDER[i % KLEIDER.length]));
    // Ohne einen einzigen setColorAt gibt es das Farbattribut gar nicht (anzahl 0).
    if (koerper.current!.instanceColor) koerper.current!.instanceColor.needsUpdate = true;
    laeufer.current = [];
  }, [anzahl, stand]);

  const neuerWeg = (): number[] => {
    if (strassen.length < 2) return [];
    for (let versuch = 0; versuch < 6; versuch++) {
      const von = strassen[Math.floor(z() * strassen.length)];
      const nach = strassen[Math.floor(z() * strassen.length)];
      const weg = von === nach ? null : wegDurchNetz(karte, von, nach);
      if (weg && weg.length > 2) return weg.slice(0, 40);
    }
    return [];
  };

  useFrame((_, d) => {
    const dt = Math.min(d, 0.1);
    const o = new THREE.Object3D();
    const n = Math.min(anzahl, strassen.length > 1 ? anzahl : 0);
    while (laeufer.current.length < n) {
      const weg = neuerWeg();
      laeufer.current.push({ weg, schritt: z() * Math.max(0, weg.length - 1), traegt: z() < 0.4, seite: z() < 0.5 ? -0.14 : 0.14, tempo: 0.7 + z() * 0.5 });
    }
    let sichtbar = 0;
    let lasten = 0;
    for (let i = 0; i < n; i++) {
      const l = laeufer.current[i];
      if (l.weg.length < 2 || l.schritt >= l.weg.length - 1 || l.weg.some((f) => !karte.strasse[f])) {
        l.weg = neuerWeg();
        l.schritt = 0;
        if (l.weg.length < 2) continue;
      }
      l.schritt += dt * l.tempo;
      const a = Math.min(Math.floor(l.schritt), l.weg.length - 2);
      const t = l.schritt - a;
      const [ax, az] = feldMitte(l.weg[a] % BREITE, Math.floor(l.weg[a] / BREITE));
      const [bx, bz] = feldMitte(l.weg[a + 1] % BREITE, Math.floor(l.weg[a + 1] / BREITE));
      const dx = bx - ax;
      const dz = bz - az;
      // Rechts gehen: seitlich zur Laufrichtung versetzt, damit sich niemand durchdringt.
      const x = ax + dx * t - dz * l.seite;
      const zz = az + dz * t + dx * l.seite;
      const hh = HOEHE_VON[karte.boden[l.weg[a]]] + Math.abs(Math.sin(l.schritt * 9)) * 0.025;
      o.position.set(x, hh, zz);
      o.rotation.set(0, Math.atan2(dx, dz), 0);
      o.updateMatrix();
      koerper.current!.setMatrixAt(sichtbar, o.matrix);
      kopf.current!.setMatrixAt(sichtbar, o.matrix);
      if (l.traegt) last.current!.setMatrixAt(lasten++, o.matrix);
      sichtbar++;
    }
    koerper.current!.count = sichtbar;
    kopf.current!.count = sichtbar;
    last.current!.count = lasten;
    koerper.current!.instanceMatrix.needsUpdate = true;
    kopf.current!.instanceMatrix.needsUpdate = true;
    last.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={koerper} args={[KOERPER, STOFF_KOERPER, 400]} castShadow frustumCulled={false} />
      <instancedMesh ref={kopf} args={[KOPF, STOFF_KOPF, 400]} frustumCulled={false} />
      <instancedMesh ref={last} args={[LAST, STOFF_STAMM, 400]} frustumCulled={false} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Geist (Bauvorschau) und Ganzes
// ---------------------------------------------------------------------------

export interface Geist {
  art: GebaeudeArt;
  x: number;
  y: number;
  drehung: number;
  erlaubt: boolean;
}

function GeistBild({ geist }: { geist: Geist }): React.JSX.Element {
  const n = GEBAEUDE[geist.art].groesse;
  const [mx, mz] = feldMitte(geist.x, geist.y);
  const lage = useMemo(() => gebaeudeLage(geist), [geist]);
  return (
    <>
      <mesh position={[mx + (n - 1) / 2, BAUHOEHE + 0.03, mz + (n - 1) / 2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[n, n]} />
        <meshBasicMaterial color={geist.erlaubt ? '#5be37a' : '#ff5a4e'} transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {geist.erlaubt && (
        <group matrixAutoUpdate={false} matrix={lage}>
          {teileVon(geist.art).map((t, i) => (
            <mesh key={i} geometry={t.form} material={t.stoff} matrixAutoUpdate={false} matrix={t.lage} />
          ))}
        </group>
      )}
    </>
  );
}

export interface BuehnenProps {
  karte: Karte;
  stand: number;
  weg: (g: Gebaeude) => Weg;
  geist: Geist | null;
  leute: number;
}

export function Buehne({ karte, stand, weg, geist, leute }: BuehnenProps): React.JSX.Element {
  const licht = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = licht.current;
    if (!l) return;
    const cam = l.shadow.camera as THREE.OrthographicCamera;
    cam.left = -30;
    cam.right = 30;
    cam.top = 30;
    cam.bottom = -30;
    cam.near = 1;
    cam.far = 120;
    cam.updateProjectionMatrix();
  }, []);
  return (
    <>
      <color attach="background" args={['#9fd6e6']} />
      <fog attach="fog" args={['#9fd6e6', 90, 200]} />
      <hemisphereLight args={['#fff4dc', '#6b8a5e', 1.4]} />
      <directionalLight
        ref={licht}
        position={[-10, 40, 24]}
        intensity={2.2}
        color="#fff1d6"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <Gelaende karte={karte} />
      <Wasser />
      <Baeume karte={karte} stand={stand} />
      <Strassen karte={karte} stand={stand} />
      <GebauteGebaeude karte={karte} stand={stand} weg={weg} />
      <GemalteGebaeude karte={karte} stand={stand} weg={weg} />
      <Leute karte={karte} stand={stand} anzahl={leute} />
      {geist && <GeistBild geist={geist} />}
    </>
  );
}
