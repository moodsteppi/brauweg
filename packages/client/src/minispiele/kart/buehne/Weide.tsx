/**
 * Die Kuhweide am Burghof-Ring (Robin, 06.12.2026: „Felder mit Weiden …
 * die Kühe"): Kühe, die über den Weg trotten, eine Herde hinter dem Zaun,
 * der Holzzaun selbst und die Windmühle an der Haarnadel.
 *
 * Es gibt kein Kuh-Modell im Golf-Satz; die Kuh ist aus Grundkörpern
 * gebaut — rund und freundlich wie die Pinguine. Alle Kühe teilen sich
 * ihre Stoffe (eine gemalte Fleckentextur für alle, CLAUDE.md „Context
 * Lost"), der Zaun ist eine Instanzenschar.
 */

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  type Group,
  type InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { hindernisStand } from '../hindernisse';
import { WAND } from '../physik';
import type { Rennen } from '../rennen';
import { type Abtastung, abtastungBei, type Hindernis, imWasser, ortAufWeg, type Strecke } from '../strecke';
import { freiVonStrecke, zufall } from './gemeinsam';
import { gelaendeVon } from './Gelaende';

// ---------------------------------------------------------------------------
// Stoffe (einmal für alle Kühe)
// ---------------------------------------------------------------------------

let stoffe: ReturnType<typeof baueStoffe> | null = null;

function baueStoffe() {
  const leinwand = document.createElement('canvas');
  leinwand.width = 256;
  leinwand.height = 128;
  const g = leinwand.getContext('2d');
  if (g) {
    g.fillStyle = '#fbf8f1';
    g.fillRect(0, 0, 256, 128);
    // Große, weiche Flecken — fest verteilt, damit jede Kuh gleich gescheckt ist.
    g.fillStyle = '#2b2522';
    const r = zufall(77);
    for (let i = 0; i < 9; i += 1) {
      const x = r() * 256;
      const y = 20 + r() * 88;
      g.beginPath();
      for (let k = 0; k < 7; k += 1) {
        const w = (k / 7) * Math.PI * 2;
        const rad = 14 + r() * 14;
        const px = x + Math.cos(w) * rad * 1.3;
        const py = y + Math.sin(w) * rad * 0.8;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
    }
  }
  // Oben eine sicher weiße Leiste: Dorthin zeigen die Teile ohne Fell (Kuhgeometrie, G6).
  if (g) {
    g.fillStyle = '#fbf8f1';
    g.fillRect(0, 0, 256, 4);
  }
  const flecken = new CanvasTexture(leinwand);
  flecken.colorSpace = SRGBColorSpace;
  return {
    // Die ganze Kuh in einem Stoff: Farbe je Ecke, Fell über die Fleckentextur (G6).
    kuh: new MeshStandardMaterial({ map: flecken, vertexColors: true, roughness: 0.8 }),
    pfosten: new MeshStandardMaterial({ color: '#8a6038', roughness: 0.9 }),
    latte: new MeshStandardMaterial({ color: '#a77a4c', roughness: 0.9 }),
  };
}

function useStoffe() {
  stoffe ??= baueStoffe();
  return stoffe;
}

// ---------------------------------------------------------------------------
// Die Kuh
// ---------------------------------------------------------------------------

interface Kuhteile {
  koerper: Group | null;
  kopf: Group | null;
  beine: (Group | null)[];
  schwanz: Group | null;
}

/** Ein Grundkörper als Teil einer Kuhgeometrie: an seinen Platz gerückt, Farbe je Ecke. */
function stueck(
  geo: BufferGeometry,
  farbe: string,
  fell: boolean,
  pos: [number, number, number],
  dreh: [number, number, number] = [0, 0, 0],
  mass: [number, number, number] = [1, 1, 1],
): BufferGeometry {
  const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(
    new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(...dreh)), new Vector3(...mass)),
  );
  const n = g.attributes.position!.count;
  const c = new Color(farbe);
  const farben = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) farben.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new BufferAttribute(farben, 3));
  // Ohne Fell zeigt das Teil auf die weiße Leiste oben in der Fleckentextur.
  if (!fell) {
    const uv = g.attributes.uv as BufferAttribute;
    for (let i = 0; i < n; i += 1) uv.setXY(i, 0.5, 0.995);
  }
  return g;
}

const WEISS = '#fbf8f1';
const DUNKEL = '#2b2522';
const ROSA = '#f3a7b4';

let kuhgeo: { rumpf: BufferGeometry; bein: BufferGeometry; kopf: BufferGeometry; schwanz: BufferGeometry } | null = null;

/**
 * Die Kuh in vier Geometrien statt 23 Einzelteilen (G6): Je Teil kostete ein
 * Zeichenaufruf, die Herde allein kam so auf über 200 — fürs Handy zu viel.
 * Getrennt bleiben nur die Teile, die sich bewegen (Rumpf, Bein, Kopf, Schwanz).
 */
function useKuhgeometrie() {
  kuhgeo ??= {
    rumpf: mergeGeometries([
      stueck(new SphereGeometry(1, 22, 14), '#ffffff', true, [0, 1.25, 0], [0, 0, 0], [1.25, 0.68, 0.66]),
      // Euter
      stueck(new SphereGeometry(0.24, 12, 8), ROSA, false, [-0.35, 0.62, 0], [0, 0, 0], [1, 0.7, 1]),
    ])!,
    // Bein um die Hüfte, Huf dunkel.
    bein: mergeGeometries([
      stueck(new CylinderGeometry(0.14, 0.12, 0.8, 10), WEISS, false, [0, -0.42, 0]),
      stueck(new CylinderGeometry(0.13, 0.15, 0.16, 10), DUNKEL, false, [0, -0.86, 0]),
    ])!,
    kopf: mergeGeometries([
      stueck(new SphereGeometry(0.42, 16, 12), WEISS, false, [0.45, 0.12, 0], [0, 0, 0], [1.05, 0.85, 0.8]),
      // Maul
      stueck(new SphereGeometry(0.3, 14, 10), ROSA, false, [0.82, -0.02, 0], [0, 0, 0], [0.7, 0.7, 1]),
      ...[-1, 1].flatMap((seite) => [
        // Nüstern, Augen, Hörner, Ohren
        stueck(new SphereGeometry(0.04, 6, 6), DUNKEL, false, [1.02, 0, seite * 0.1]),
        stueck(new SphereGeometry(0.07, 10, 8), '#111111', false, [0.72, 0.3, seite * 0.25]),
        stueck(new ConeGeometry(0.07, 0.3, 8), '#efe3c2', false, [0.35, 0.52, seite * 0.22], [seite * -0.5, 0, 0.2]),
        stueck(new SphereGeometry(0.2, 10, 8), '#ffffff', true, [0.3, 0.35, seite * 0.42], [seite * 0.6, 0, 0], [0.6, 0.25, 1]),
      ]),
      // Glocke am Hals
      stueck(new ConeGeometry(0.13, 0.22, 10), '#e6b33c', false, [0.15, -0.38, 0]),
    ])!,
    // Schwanz mit Quaste
    schwanz: mergeGeometries([
      stueck(new CylinderGeometry(0.035, 0.035, 0.8, 6), WEISS, false, [-0.08, -0.4, 0], [0, 0, -0.2]),
      stueck(new SphereGeometry(0.09, 8, 6), DUNKEL, false, [-0.16, -0.82, 0]),
    ])!,
  };
  return kuhgeo;
}

/**
 * Eine Kuh aus Grundkörpern. Lokal zeigt +X nach vorn (wie beim Kart).
 * `teile` bekommt die beweglichen Gruppen, damit der Aufrufer sie bewegt.
 */
function Kuhkoerper({ teile }: { teile: React.RefObject<Kuhteile> }): React.JSX.Element {
  const s = useStoffe();
  const geo = useKuhgeometrie();
  return (
    <group ref={(g) => void (teile.current.koerper = g)}>
      <mesh geometry={geo.rumpf} material={s.kuh} />
      {/* Beine: um die Hüfte drehbar. */}
      {[
        [0.75, 0.33],
        [0.75, -0.33],
        [-0.75, 0.33],
        [-0.75, -0.33],
      ].map(([x, z], i) => (
        <group key={i} position={[x!, 0.95, z!]} ref={(g) => void (teile.current.beine[i] = g)}>
          <mesh geometry={geo.bein} material={s.kuh} />
        </group>
      ))}
      {/* Kopf am Hals: zum Grasen senkt er sich. */}
      <group position={[1.1, 1.45, 0]} ref={(g) => void (teile.current.kopf = g)}>
        <mesh geometry={geo.kopf} material={s.kuh} />
      </group>
      <group position={[-1.2, 1.5, 0]} ref={(g) => void (teile.current.schwanz = g)}>
        <mesh geometry={geo.schwanz} material={s.kuh} />
      </group>
    </group>
  );
}

function neueTeile(): Kuhteile {
  return { koerper: null, kopf: null, beine: [], schwanz: null };
}

/** Bewegt eine Kuh: Beine im Schritt, Kopf beim Grasen unten, Schwanz pendelt immer. */
function bewege(t: Kuhteile, zeit: number, laeuft: number, versatz: number): void {
  const schritt = Math.sin(zeit * 7 + versatz) * 0.45 * laeuft;
  t.beine.forEach((b, i) => {
    if (b) b.rotation.z = i === 0 || i === 3 ? schritt : -schritt;
  });
  if (t.koerper) t.koerper.position.y = Math.abs(Math.sin(zeit * 7 + versatz)) * 0.05 * laeuft;
  if (t.kopf) {
    // Grasen: Kopf weit nach unten, dabei leise kauen.
    const unten = (1 - laeuft) * (0.95 + Math.sin(zeit * 2.2 + versatz) * 0.05);
    t.kopf.rotation.z = -unten;
    t.kopf.position.y = 1.45 - unten * 0.25;
  }
  if (t.schwanz) t.schwanz.rotation.x = Math.sin(zeit * 2.6 + versatz * 2) * 0.35;
}

/** Eine Kuh als Hindernis: Ort und Haltung kommen aus der Rennuhr. */
export function Kuh({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const teile = useRef<Kuhteile>(neueTeile());
  const strecke = rennen.current.strecke;
  const laeuft = useRef(1);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const st = hindernisStand(h, strecke, Math.max(0, rennen.current.zeit));
    g.position.set(st.x, st.y, st.z);
    g.rotation.y = -st.rich;
    // Weich zwischen Gehen und Grasen wechseln, sonst schnappt der Kopf.
    laeuft.current += (st.wert - laeuft.current) * Math.min(1, dt * 5);
    bewege(teile.current, clock.elapsedTime, laeuft.current, h.s);
  });
  return (
    <group ref={ref} scale={1.15}>
      <Kuhkoerper teile={teile} />
    </group>
  );
}

/** Eine grasende Kuh der Herde hinter dem Zaun: hebt ab und zu den Kopf und schaut. */
function Herdenkuh({ x, y, z, dreh, versatz }: { x: number; y: number; z: number; dreh: number; versatz: number }): React.JSX.Element {
  const teile = useRef<Kuhteile>(neueTeile());
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + versatz;
    // Alle paar Sekunden kurz aufschauen, sonst grasen.
    const schaut = Math.sin(t * 0.35) > 0.75 ? 1 : 0;
    bewege(teile.current, t, 0, versatz);
    if (teile.current.kopf && schaut) {
      teile.current.kopf.rotation.z = 0.1;
      teile.current.kopf.position.y = 1.45;
    }
  });
  return (
    <group position={[x, y, z]} rotation-y={dreh} scale={1.1}>
      <Kuhkoerper teile={teile} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Zaun, Herde, Mühle
// ---------------------------------------------------------------------------

export interface Zaunplan {
  pfosten: { x: number; y: number; z: number }[];
  latten: { x: number; y: number; z: number; laenge: number; winkel: number }[];
}

interface Weideplan extends Zaunplan {
  herde: { x: number; y: number; z: number; dreh: number; versatz: number }[];
  muehle: { x: number; y: number; z: number; dreh: number } | null;
}

/** Abstand der Zaunpfosten. */
const PFOSTEN = 3.2;

/**
 * Ein Holzzaun auf beiden Seiten, wo `nimm` gilt, im Abstand `quer` zur
 * Mitte. Auch die Felder nutzen ihn (Rand.tsx), dort hinter dem Stroh.
 */
export function zaunPlan(strecke: Strecke, nimm: (q: Abtastung, s: number) => boolean, quer: (q: Abtastung) => number): Zaunplan {
  const plan: Zaunplan = { pfosten: [], latten: [] };
  for (const seite of [-1, 1]) {
    let vorher: { x: number; y: number; z: number } | null = null;
    for (let s = 0; s < strecke.laenge; s += PFOSTEN) {
      const q = abtastungBei(strecke, s);
      if (!nimm(q, s)) {
        vorher = null;
        continue;
      }
      const wand = quer(q);
      const o = ortAufWeg(strecke, s, seite * wand);
      if (!freiVonStrecke(strecke, o.x, o.z, wand - 0.5) || imWasser(strecke, o.x, o.z)) {
        vorher = null;
        continue;
      }
      // Der Zaun steht auf dem Grasstreifen in Fahrbahnhöhe, weiter draußen auf dem Boden.
      const p = { x: o.x, y: wand > q.halb + WAND + 1.5 ? 0 : o.y, z: o.z };
      plan.pfosten.push(p);
      if (vorher) {
        const dx = p.x - vorher.x;
        const dz = p.z - vorher.z;
        const laenge = Math.hypot(dx, dz);
        // Nur benachbarte Pfosten verbinden; in engen Innenkurven springen die Orte.
        if (laenge < PFOSTEN * 2.2) plan.latten.push({ x: (p.x + vorher.x) / 2, y: (p.y + vorher.y) / 2, z: (p.z + vorher.z) / 2, laenge, winkel: Math.atan2(dz, dx) });
      }
      vorher = p;
    }
  }
  return plan;
}

function weideplan(strecke: Strecke): Weideplan {
  const r = zufall(4711);
  const plan: Weideplan = { pfosten: [], latten: [], herde: [], muehle: null };
  const L = strecke.laenge;
  // Zaun auf beiden Seiten, wo die Strecke Weide ist — dort, wo sonst die Strohballen stünden.
  const zaun = zaunPlan(strecke, (q) => q.art === 'weide', (q) => q.halb + WAND + 0.6);
  plan.pfosten = zaun.pfosten;
  plan.latten = zaun.latten;
  // Die Herde: hinter dem Zaun verstreut, nie im Fluss und nie auf der Fahrbahn.
  let letzte = -Infinity;
  for (let s = 0; s < L; s += 9) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'weide' || s - letzte < 18) continue;
    const seite = r() < 0.5 ? -1 : 1;
    const wand = q.halb + WAND + 0.6;
    const o = ortAufWeg(strecke, s, seite * (wand + 4 + r() * 14));
    if (!freiVonStrecke(strecke, o.x, o.z, wand + 3) || imWasser(strecke, o.x, o.z)) continue;
    letzte = s;
    plan.herde.push({ x: o.x, y: gelaendeVon(strecke).hoehe(o.x, o.z), z: o.z, dreh: r() * Math.PI * 2, versatz: r() * 20 });
  }
  // Die Mühle: außen an der Haarnadel, dort wo die Weide am weitesten nach Westen reicht.
  let westen: { s: number; x: number } | null = null;
  for (let s = 0; s < L; s += 4) {
    const q = abtastungBei(strecke, s);
    if (q.art === 'weide' && (!westen || q.x < westen.x)) westen = { s, x: q.x };
  }
  if (westen) {
    const q = abtastungBei(strecke, westen.s);
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, westen.s, seite * (q.halb + WAND + 16));
      if (o.x < q.x && freiVonStrecke(strecke, o.x, o.z, q.halb + WAND + 8)) {
        // Auf den Hang gestellt, eine Spur eingesenkt: Der Turm ist breit, der Boden darunter nicht eben.
        plan.muehle = { x: o.x, y: gelaendeVon(strecke).hoehe(o.x, o.z) - 0.4, z: o.z, dreh: Math.atan2(o.z - q.z, o.x - q.x) };
        break;
      }
    }
  }
  return plan;
}

const M = new Matrix4();
const Q = new Quaternion();
const POS = new Vector3();
const MASS = new Vector3(1, 1, 1);
const OBEN = new Vector3(0, 1, 0);

/** Der Holzzaun als zwei Instanzenscharen: Pfosten und je zwei Latten. */
export function Zaun({ plan }: { plan: Zaunplan }): React.JSX.Element {
  const s = useStoffe();
  const pfosten = useRef<InstancedMesh>(null);
  const latten = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const p = pfosten.current;
    if (p) {
      plan.pfosten.forEach((o, i) => {
        M.compose(POS.set(o.x, o.y + 0.65, o.z), Q.identity(), MASS.set(1, 1, 1));
        p.setMatrixAt(i, M);
      });
      p.instanceMatrix.needsUpdate = true;
    }
    const l = latten.current;
    if (l) {
      plan.latten.forEach((o, i) => {
        Q.setFromAxisAngle(OBEN, -o.winkel);
        for (const [n, h] of [
          [0, 0.45],
          [1, 0.95],
        ] as const) {
          M.compose(POS.set(o.x, o.y + h, o.z), Q, MASS.set(o.laenge, 1, 1));
          l.setMatrixAt(i * 2 + n, M);
        }
      });
      l.instanceMatrix.needsUpdate = true;
    }
  }, [plan]);
  return (
    <group>
      <instancedMesh ref={pfosten} args={[undefined, s.pfosten, plan.pfosten.length]}>
        <boxGeometry args={[0.22, 1.3, 0.22]} />
      </instancedMesh>
      <instancedMesh ref={latten} args={[undefined, s.latte, plan.latten.length * 2]}>
        <boxGeometry args={[1, 0.14, 0.08]} />
      </instancedMesh>
    </group>
  );
}

/** Die Windmühle: Steinturm, Spitzdach, vier Flügel, die sich gemächlich drehen. */
function Muehle({ x, y, z, dreh }: { x: number; y: number; z: number; dreh: number }): React.JSX.Element {
  const fluegel = useRef<Group>(null);
  useFrame((_, dt) => {
    if (fluegel.current) fluegel.current.rotation.x += dt * 0.6;
  });
  return (
    <group position={[x, y, z]} rotation-y={-dreh + Math.PI}>
      <mesh position={[0, 5, 0]}>
        <cylinderGeometry args={[2.4, 3.3, 10, 18]} />
        <meshStandardMaterial color="#e9dcc3" roughness={0.9} />
      </mesh>
      <mesh position={[0, 11.4, 0]}>
        <coneGeometry args={[3, 3, 18]} />
        <meshStandardMaterial color="#b4472f" roughness={0.7} />
      </mesh>
      {/* Tür und Fenster, zur Strecke hin. */}
      <mesh position={[3.05, 1.2, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[1.4, 2.4]} />
        <meshStandardMaterial color="#6b4022" roughness={0.8} />
      </mesh>
      <mesh position={[2.62, 6.5, 0]} rotation-y={Math.PI / 2}>
        <circleGeometry args={[0.55, 16]} />
        <meshStandardMaterial color="#ffd77a" emissive="#ffb84a" emissiveIntensity={0.6} />
      </mesh>
      <group position={[2.9, 9, 0]} ref={fluegel}>
        <mesh rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.35, 0.35, 0.8, 12]} />
          <meshStandardMaterial color="#5a3a20" />
        </mesh>
        {[0, 1, 2, 3].map((n) => (
          <group key={n} rotation-x={(n * Math.PI) / 2}>
            <mesh position={[0.4, 3.6, 0]}>
              <boxGeometry args={[0.12, 7, 0.18]} />
              <meshStandardMaterial color="#5a3a20" />
            </mesh>
            <mesh position={[0.42, 4.1, 0.65]}>
              <boxGeometry args={[0.05, 5.6, 1.2]} />
              <meshStandardMaterial color="#f4ead2" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/** Alles Weide-Beiwerk, das nicht über die Strecke läuft. */
export function WeideDeko({ strecke }: { strecke: Strecke }): React.JSX.Element | null {
  const plan = useMemo(() => weideplan(strecke), [strecke]);
  if (plan.pfosten.length === 0) return null;
  return (
    <group>
      <Zaun plan={plan} />
      {plan.herde.map((k, i) => (
        <Herdenkuh key={i} {...k} />
      ))}
      {plan.muehle && <Muehle {...plan.muehle} />}
    </group>
  );
}
