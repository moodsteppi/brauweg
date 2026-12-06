/**
 * Die 3D-Bühne des Pinguin-Kartrennens (Probe, erster Schnitt).
 *
 * **Golf-Welten wiederverwenden** (Robin, 06.12.2026: Strecken in den
 * Golf-Welten): Kacheln, Panorama, Licht und Modelle kommen aus
 * `golf/neu/kurse3d.ts` und `stoffe.tsx`. Neu gebaut ist nur, was es dort
 * nicht gibt: die Fahrbahn entlang der Kurve, Randsteine, Strohballenwand,
 * Startbogen, Turbofelder, Item-Würfel, die Schanze und die Karts.
 *
 * **Eine Leinwand, Scharen statt Kopien** (CLAUDE.md, „Context Lost"): Die
 * Deko steht als `Modellschar`, Funken sind ein einziges `Points`.
 *
 * Gerechnet wird in `useFrame` mit festem Takt (1/60 s, höchstens sechs
 * Nachholschritte) — dieselbe Regel wie bei BroRemote. Die Anzeige über der
 * Leinwand bekommt alle 120 ms einen Stand.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  type AnimationClip,
  AnimationMixer,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  type Group,
  type Mesh,
  MirroredRepeatWrapping,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  type Points,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as klonMitSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { kursVon } from '../golf/neu/kurse3d';
import { BILDER, Modellschar, type Scharteil, Stoff, useGemalt, useKacheln, useModelle, weltUV } from '../golf/neu/stoffe';
import { WAND, stufe, winkelDiff } from './physik';
import { type Rennen, rennenSchritt } from './rennen';
import { lageAuf, ortVon, type Strecke } from './strecke';

const KURS = kursVon('burghof');
const TAKT = 1 / 60;

export interface Steuerung {
  lenken: number;
  drift: boolean;
  bremse: boolean;
  /** Wird von der Bühne nach dem Takt zurückgesetzt. */
  zuenden: boolean;
}

export interface Anzeigestand {
  zeit: number;
  tempo: number;
  boost: boolean;
  driftStufe: number;
  /** Ein Wort zum letzten Kunststück („Raketenstart!", „Trick!"), sonst leer. */
  ansage: string;
}

/* --------------------------------------------------------------------------
 * Fester Zufall für die Deko
 * ----------------------------------------------------------------------- */

function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --------------------------------------------------------------------------
 * Fahrbahn und Randsteine
 * ----------------------------------------------------------------------- */

/** Ein Band entlang der Strecke von `innen` bis `aussen` (Abstand zur Mitte), beide Seiten oder eine. */
function band(strecke: Strecke, von: number, bis: number, hoehe: number, uvBreite: number, uvLaenge: number): BufferGeometry {
  const p = strecke.proben;
  const n = p.length + 1;
  const ort = new Float32Array(n * 2 * 3);
  const uv = new Float32Array(n * 2 * 2);
  for (let i = 0; i < n; i += 1) {
    const q = p[i % p.length]!;
    const s = i === p.length ? strecke.laenge : q.s;
    const nx = -q.tz;
    const nz = q.tx;
    ort.set([q.x + nx * von, hoehe, q.z + nz * von, q.x + nx * bis, hoehe, q.z + nz * bis], i * 6);
    uv.set([von / uvBreite, s / uvLaenge, bis / uvBreite, s / uvLaenge], i * 4);
  }
  const index: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const a = i * 2;
    // Von oben gesehen gegen den Uhrzeiger, sonst zeigt die Fläche nach unten.
    if (bis > von) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(ort, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function Fahrbahn({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['platz', 'umland', 'bande']);
  const h = strecke.halb;
  const bahn = useMemo(() => band(strecke, -h, h, 0.03, 4, 4), [strecke, h]);
  const randL = useMemo(() => band(strecke, -h - 1, -h, 0.05, 1, 2), [strecke, h]);
  const randR = useMemo(() => band(strecke, h, h + 1, 0.05, 1, 2), [strecke, h]);
  const boden = useMemo(() => weltUV(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2), 1 / 7), []);
  useEffect(() => () => [bahn, randL, randR, boden].forEach((g) => g.dispose()), [bahn, randL, randR, boden]);
  // Rot-weiße Randsteine: zwei Felder je Kachel, die Kachel 2 Einheiten lang.
  const rand = useGemalt(8, 64, (g) => {
    g.fillStyle = '#f4efe4';
    g.fillRect(0, 0, 8, 64);
    g.fillStyle = '#d23a2e';
    g.fillRect(0, 0, 8, 32);
  });
  useEffect(() => {
    rand.wrapS = RepeatWrapping;
    rand.wrapT = RepeatWrapping;
    rand.needsUpdate = true;
  }, [rand]);
  const umlandTon = useMemo(() => new Color(...KURS.umlandTon), []);
  return (
    <group>
      <mesh geometry={boden} position={[0, -0.02, 0]} receiveShadow>
        {/* Der Schlüssel baut das Material neu, wenn das Bild kommt — sonst bleibt der Shader ohne Karte und die Wiese weiß. */}
        <meshStandardMaterial
          key={kacheln.umland.bild ? 'bild' : 'farbe'}
          map={kacheln.umland.bild ?? undefined}
          color={kacheln.umland.bild ? umlandTon : kacheln.umland.farbe}
          roughness={1}
        />
      </mesh>
      <mesh geometry={bahn} receiveShadow>
        <Stoff kachel={kacheln.platz} rau={0.95} />
      </mesh>
      <mesh geometry={randL}>
        <meshStandardMaterial map={rand} roughness={0.8} />
      </mesh>
      <mesh geometry={randR}>
        <meshStandardMaterial map={rand} roughness={0.8} />
      </mesh>
      <Startlinie strecke={strecke} />
    </group>
  );
}

/** Schachbrett auf der Fahrbahn und ein Holzbogen mit Zielbanner darüber. */
function Startlinie({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const o = ortVon(strecke, 0);
  const dreh = -Math.atan2(o.tz, o.tx);
  const karo = useGemalt(256, 32, (g) => {
    for (let x = 0; x < 16; x += 1) {
      for (let y = 0; y < 2; y += 1) {
        g.fillStyle = (x + y) % 2 === 0 ? '#1d1d1d' : '#f6f2e8';
        g.fillRect(x * 16, y * 16, 16, 16);
      }
    }
  });
  const breite = strecke.plan.breite + 2;
  const hoch = 6.2;
  return (
    <group position={[o.x, 0, o.z]} rotation-y={dreh}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 0]}>
        <planeGeometry args={[1.6, breite]} />
        <meshStandardMaterial map={karo} roughness={0.9} />
      </mesh>
      {[-1, 1].map((seite) => (
        <mesh key={seite} position={[0, hoch / 2, (seite * (breite + 1)) / 2]} castShadow>
          <boxGeometry args={[0.7, hoch, 0.7]} />
          <meshStandardMaterial color="#8a5a2b" roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, hoch - 0.6, 0]}>
        <boxGeometry args={[0.3, 1.4, breite + 1.6]} />
        <meshStandardMaterial map={karo} roughness={0.8} />
      </mesh>
      {[-1, 1].map((seite) => (
        <mesh key={`w${seite}`} position={[0, hoch + 0.5, (seite * (breite + 1)) / 2]}>
          <coneGeometry args={[0.55, 1.1, 4]} />
          <meshStandardMaterial color="#d9a12a" roughness={0.5} metalness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Felder: Turbo, Schanze, Item-Würfel
 * ----------------------------------------------------------------------- */

function Turbofelder({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const pfeile = useGemalt(128, 128, (g) => {
    g.fillStyle = '#ff9d1c';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#ffe35a';
    g.lineWidth = 14;
    g.lineJoin = 'round';
    for (const y of [28, 68, 108]) {
      g.beginPath();
      g.moveTo(22, y);
      g.lineTo(64, y - 26);
      g.lineTo(106, y);
      g.stroke();
    }
  });
  const stoffe = useRef<Texture>(pfeile);
  stoffe.current = pfeile;
  useEffect(() => {
    pfeile.wrapT = RepeatWrapping;
    pfeile.needsUpdate = true;
  }, [pfeile]);
  useFrame((_, dt) => {
    stoffe.current.offset.y -= dt * 1.6;
  });
  return (
    <group>
      {strecke.plan.turbos.map((t, i) => {
        const o = ortVon(strecke, t.anteil, t.quer);
        // Die Pfeile zeigen in Fahrtrichtung: Die Fläche liegt längs (Bild-oben = vorwärts).
        return (
          <mesh key={i} position={[o.x, 0.07, o.z]} rotation={[-Math.PI / 2, 0, Math.atan2(-o.tx, -o.tz)]}>
            <planeGeometry args={[4.2, 5]} />
            <meshStandardMaterial map={pfeile} emissive="#ff8a00" emissiveMap={pfeile} emissiveIntensity={0.9} roughness={0.6} />
          </mesh>
        );
      })}
    </group>
  );
}

function Schanzen({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['bande']);
  return (
    <group>
      {strecke.plan.schanzen.map((s, i) => {
        // Die Schanze endet genau an ihrem Ort: Rampe davor, Abflugkante am Streckenpunkt.
        const o = ortVon(strecke, s.anteil - 1.6 / strecke.laenge, s.quer);
        return (
          <group key={i} position={[o.x, 0, o.z]} rotation-y={-Math.atan2(o.tz, o.tx)}>
            <mesh rotation-z={0.3} position={[0, 0.25, 0]} castShadow receiveShadow>
              <boxGeometry args={[3.4, 0.25, 7]} />
              <Stoff kachel={kacheln.bande} rau={0.8} />
            </mesh>
            <mesh position={[0.2, 0.62, 0]}>
              <boxGeometry args={[0.25, 0.12, 7.2]} />
              <meshStandardMaterial color="#ffd75a" emissive="#ff9d1c" emissiveIntensity={0.6} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Wuerfel({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  const flocke = useGemalt(128, 128, (g) => {
    g.translate(64, 64);
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    g.lineWidth = 8;
    for (let k = 0; k < 6; k += 1) {
      g.rotate(Math.PI / 3);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -50);
      g.moveTo(0, -30);
      g.lineTo(-14, -42);
      g.moveTo(0, -30);
      g.lineTo(14, -42);
      g.stroke();
    }
  });
  const anzahl = rennen.current.wuerfel.length;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    rennen.current.wuerfel.forEach((w, i) => {
      const g = gruppen.current[i];
      if (!g) return;
      // Nach dem Einsammeln wächst er wieder heran.
      const da = w.weg <= 0 ? 1 : w.weg < 0.5 ? (0.5 - w.weg) / 0.5 : 0;
      g.visible = da > 0.01;
      g.scale.setScalar(Math.max(0.01, da));
      g.position.set(w.x, 1.25 + Math.sin(t * 2.2 + i) * 0.18, w.z);
      g.rotation.set(0.35, t * 1.4 + i, 0.2);
    });
  });
  return (
    <group>
      {Array.from({ length: anzahl }, (_, i) => (
        <group
          key={i}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
        >
          <mesh>
            <boxGeometry args={[1.3, 1.3, 1.3]} />
            <meshStandardMaterial color="#bfe9ff" emissive="#3fa9ff" emissiveIntensity={0.55} transparent opacity={0.62} roughness={0.1} metalness={0.1} depthWrite={false} />
          </mesh>
          <sprite scale={[1, 1, 1]}>
            <spriteMaterial map={flocke} transparent depthWrite={false} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Deko am Rand
 * ----------------------------------------------------------------------- */

interface Dekoplan {
  stroh: Scharteil[];
  laternen: Scharteil[];
  zuschauer: Scharteil[];
  weitere: Record<string, Scharteil[]>;
}

/** Wie weit weg ist (x, z) von JEDER Stelle der Strecke? (Andere Streckenteile liegen manchmal nah.) */
function freiVonStrecke(strecke: Strecke, x: number, z: number, abstand: number): boolean {
  const l = lageAuf(strecke, x, z);
  return Math.abs(l.quer) >= abstand;
}

function dekoplan(strecke: Strecke): Dekoplan {
  const r = zufall(2026);
  const wand = strecke.halb + WAND + 0.6;
  const stroh: Scharteil[] = [];
  const laternen: Scharteil[] = [];
  const zuschauer: Scharteil[] = [];
  const weitere: Record<string, Scharteil[]> = {};
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number): boolean => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);

  // Strohballenwand: dort, wo die Fahrer an die Wand stoßen, auf beiden Seiten, Ballen an Ballen.
  for (let s = 0; s < strecke.laenge; s += 2.4) {
    for (const seite of [-1, 1]) {
      const o = ortVon(strecke, s / strecke.laenge, seite * wand);
      // Innen in engen Kurven würden die Ballen der Gegenseite ineinander stehen: dort lieber keinen.
      if (!freiVonStrecke(strecke, o.x, o.z, wand - 0.5)) continue;
      if (!frei(o.x, o.z, 0.9)) continue;
      belegt.push({ x: o.x, z: o.z, r: 0.9 });
      stroh.push({ x: o.x, y: o.z, mass: 1.15 + r() * 0.1, dreh: (-Math.atan2(o.tz, o.tx) * 180) / Math.PI + 90 + (r() - 0.5) * 8 });
    }
  }
  // Laternen alle 22 Einheiten gleich hinter der Wand.
  for (let s = 5; s < strecke.laenge; s += 22) {
    const seite = Math.floor(s / 22) % 2 === 0 ? -1 : 1;
    const o = ortVon(strecke, s / strecke.laenge, seite * (wand + 1.6));
    if (!freiVonStrecke(strecke, o.x, o.z, wand + 1) || !frei(o.x, o.z, 0.6)) continue;
    belegt.push({ x: o.x, z: o.z, r: 0.6 });
    laternen.push({ x: o.x, y: o.z, mass: 2.9, dreh: 0 });
  }
  // Zuschauer rund um Start und Ziel.
  for (let s = -40; s < 40; s += 1.6) {
    for (const seite of [-1, 1]) {
      const o = ortVon(strecke, s / strecke.laenge, seite * (wand + 2.2 + r() * 1.6));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 1.5) || !frei(o.x, o.z, 0.55)) continue;
      belegt.push({ x: o.x, z: o.z, r: 0.55 });
      zuschauer.push({ x: o.x, y: o.z, mass: 1.2 + r() * 0.12, dreh: (-Math.atan2(o.tz, o.tx) * 180) / Math.PI - seite * 90 });
    }
  }
  // Häuser, Stände, Bäume weiter draußen, Kisten und Fässer dazwischen.
  const vorrat = [
    ...KURS.modelle.gross.map((v) => ({ ...v, ring: [11, 26] as const, rad: 3.4 })),
    ...KURS.modelle.mittel.map((v) => ({ ...v, ring: [6, 12] as const, rad: 1.6 })),
  ];
  for (let s = 0; s < strecke.laenge; s += 4.5) {
    for (const seite of [-1, 1]) {
      const v = vorrat[Math.floor(r() * vorrat.length)]!;
      const quer = seite * (wand + v.ring[0] + r() * (v.ring[1] - v.ring[0]));
      const o = ortVon(strecke, s / strecke.laenge, quer);
      if (!freiVonStrecke(strecke, o.x, o.z, wand + v.rad + 1) || !frei(o.x, o.z, v.rad)) continue;
      belegt.push({ x: o.x, z: o.z, r: v.rad });
      const hoehe = v.hoehe[0] + r() * (v.hoehe[1] - v.hoehe[0]);
      // Häuser und Stände drehen ihre Front zur Strecke, Bäume beliebig.
      const zurStrecke = (-Math.atan2(o.tz, o.tx) * 180) / Math.PI - seite * 90;
      (weitere[v.modell] ??= []).push({ x: o.x, y: o.z, mass: hoehe, dreh: 'baum' in v && v.baum ? r() * 360 : zurStrecke + (r() - 0.5) * 20 });
    }
  }
  return { stroh, laternen, zuschauer, weitere };
}

function Deko({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const plan = useMemo(() => dekoplan(strecke), [strecke]);
  const namen = useMemo(() => ['strohballen', 'laterne', 'zuschauer', 'torhaus', 'turm', ...Object.keys(plan.weitere)], [plan]);
  const wuensche = useMemo(() => [...new Set(namen)].map((modell) => ({ modell })), [namen]);
  const { modelle } = useModelle(wuensche, '');
  // Blickfang: Burgtor und Türme in der Haarnadel und hinter der Startgeraden.
  const tor = useMemo<Scharteil[]>(() => {
    const o = ortVon(strecke, 0.24, -(strecke.halb + WAND + 15));
    return [{ x: o.x, y: o.z, mass: 9, dreh: (-Math.atan2(o.tz, o.tx) * 180) / Math.PI + 90 }];
  }, [strecke]);
  const tuerme = useMemo<Scharteil[]>(
    () =>
      [0.12, 0.47, 0.72].map((a, i) => {
        const o = ortVon(strecke, a, (i % 2 === 0 ? 1 : -1) * (strecke.halb + WAND + 9));
        return { x: o.x, y: o.z, mass: 8.5, dreh: i * 40 };
      }),
    [strecke],
  );
  return (
    <group>
      {modelle.strohballen && <Modellschar modell={modelle.strohballen} teile={plan.stroh} />}
      {modelle.laterne && <Modellschar modell={modelle.laterne} teile={plan.laternen} />}
      {modelle.zuschauer && <Modellschar modell={modelle.zuschauer} teile={plan.zuschauer} />}
      {modelle.torhaus && <Modellschar modell={modelle.torhaus} teile={tor} />}
      {modelle.turm && <Modellschar modell={modelle.turm} teile={tuerme} />}
      {Object.entries(plan.weitere).map(([name, teile]) => {
        const m = modelle[name];
        return m ? <Modellschar key={name} modell={m} teile={teile} /> : null;
      })}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Himmel
 * ----------------------------------------------------------------------- */

function Himmel({ mitte }: { mitte: [number, number] }): React.JSX.Element {
  const [bilder, setBilder] = useState<Texture[]>([]);
  useEffect(() => {
    let weg = false;
    const geladen: Texture[] = [];
    void Promise.all(
      KURS.panorama.streifen.map(
        (name) =>
          new Promise<Texture | null>((fertig) => {
            new TextureLoader().load(`${BILDER}/${name}.webp`, fertig, undefined, () => fertig(null));
          }),
      ),
    ).then((liste) => {
      for (const t of liste) {
        if (!t) continue;
        t.colorSpace = SRGBColorSpace;
        // Wie bei Golf: jeder Streifen zweimal gespiegelt auf seinem Bogen, keine Naht.
        t.wrapS = MirroredRepeatWrapping;
        t.repeat.set(2, 1);
        geladen.push(t);
      }
      if (weg) geladen.forEach((t) => t.dispose());
      else setBilder(geladen);
    });
    return () => {
      weg = true;
      geladen.forEach((t) => t.dispose());
    };
  }, []);
  const R = 360;
  const teil = (2 * Math.PI) / Math.max(1, bilder.length);
  // Die Streifen sind 3378 × 639: auf ihrem Bogen bleibt das Seitenverhältnis gewahrt.
  const hoch = (R * teil) / 2 / (3378 / 639);
  return (
    <group position={[mitte[0], 0, mitte[1]]}>
      {bilder.map((t, nr) => (
        <mesh key={nr} position={[0, hoch / 2 - hoch * 0.12, 0]}>
          <cylinderGeometry args={[R, R, hoch, 64, 1, true, nr * teil, teil]} />
          <meshBasicMaterial map={t} side={BackSide} fog={false} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Ein paar gemalte Wolken über dem Panorama — im Hochformat sieht man viel Himmel. */
function Wolken({ mitte }: { mitte: [number, number] }): React.JSX.Element {
  const bild = useGemalt(256, 128, (g) => {
    const ballen: [number, number, number][] = [
      [70, 78, 42],
      [118, 60, 52],
      [170, 76, 44],
      [96, 88, 36],
      [146, 90, 38],
    ];
    for (const [x, y, r] of ballen) {
      const v = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      v.addColorStop(0, 'rgba(255,255,255,0.95)');
      v.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = v;
      g.fillRect(0, 0, 256, 128);
    }
  });
  const lage = useMemo(() => {
    const r = zufall(77);
    return Array.from({ length: 14 }, (_, i) => {
      const w = (i / 14) * Math.PI * 2 + r() * 0.3;
      const d = 230 + r() * 70;
      return { x: mitte[0] + Math.cos(w) * d, z: mitte[1] + Math.sin(w) * d, y: 70 + r() * 60, g: 70 + r() * 50 };
    });
  }, [mitte]);
  return (
    <group>
      {lage.map((l, i) => (
        <sprite key={i} position={[l.x, l.y, l.z]} scale={[l.g, l.g * 0.5, 1]}>
          <spriteMaterial map={bild} transparent depthWrite={false} fog={false} opacity={0.9} />
        </sprite>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Karts
 * ----------------------------------------------------------------------- */

interface Figurvorlage {
  szene: Object3D;
  clips: AnimationClip[];
}

function useFigur(): Figurvorlage | null {
  const [figur, setFigur] = useState<Figurvorlage | null>(null);
  useEffect(() => {
    let weg = false;
    new GLTFLoader().load(
      `${BILDER}/modelle/golf-pinguin.glb`,
      (g) => {
        if (!weg) setFigur({ szene: g.scene, clips: g.animations });
      },
      undefined,
      () => undefined,
    );
    return () => {
      weg = true;
    };
  }, []);
  return figur;
}

/** Der Fahrer im Kart: das Golf-Modell mit Skelett, in Ruhe atmend. Fehlt es noch, ein Pinguin aus Grundkörpern. */
function Fahrerfigur({ vorlage }: { vorlage: Figurvorlage | null }): React.JSX.Element {
  const figur = useMemo(() => (vorlage ? klonMitSkelett(vorlage.szene) : null), [vorlage]);
  const mischer = useMemo(() => (figur ? new AnimationMixer(figur) : null), [figur]);
  useEffect(() => {
    if (!mischer || !vorlage) return;
    const clip = vorlage.clips.find((c) => c.name === 'stand') ?? vorlage.clips[0];
    if (clip) mischer.clipAction(clip).play();
    return () => {
      mischer.stopAllAction();
    };
  }, [mischer, vorlage]);
  useFrame((_, dt) => mischer?.update(dt));
  if (figur) return <primitive object={figur} scale={1.6 / 1.8} rotation-y={Math.PI / 2} position={[-0.22, 0.3, 0]} />;
  return (
    <group position={[-0.25, 0.3, 0]}>
      <mesh position={[0, 0.55, 0]} scale={[0.75, 1, 0.8]}>
        <sphereGeometry args={[0.45, 20, 16]} />
        <meshStandardMaterial color="#25304a" />
      </mesh>
      <mesh position={[0.2, 0.5, 0]} scale={[0.45, 0.8, 0.65]}>
        <sphereGeometry args={[0.45, 20, 16]} />
        <meshStandardMaterial color="#f6f2e8" />
      </mesh>
    </group>
  );
}

function Rad({ ort, r, breit }: { ort: [number, number, number]; r: number; breit: number }): React.JSX.Element {
  return (
    <group position={ort}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[r, r, breit, 18]} />
        <meshStandardMaterial color="#2a2522" roughness={0.9} />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[r * 0.5, r * 0.5, breit + 0.02, 12]} />
        <meshStandardMaterial color="#e2b25a" roughness={0.35} metalness={0.55} emissive="#6b4a12" emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
}

/**
 * Ein Kart wie auf dem Konzeptbild: Holzwanne mit Messing, dicke Reifen,
 * vorn ein goldener Fisch. Lokal zeigt +X nach vorn.
 */
function KartModell({ farbe, figur, vorderrad }: { farbe: string; figur: Figurvorlage | null; vorderrad: React.RefObject<(Group | null)[]> }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['bande']);
  return (
    <group>
      {/* Wanne */}
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[2.1, 0.42, 1.25]} />
        <Stoff kachel={kacheln.bande} rau={0.75} />
      </mesh>
      {/* Lackierte Haube vorn */}
      <mesh position={[0.95, 0.5, 0]} castShadow>
        <boxGeometry args={[0.75, 0.36, 1.1]} />
        <meshStandardMaterial color={farbe} roughness={0.45} metalness={0.1} />
      </mesh>
      {/* Seitenkästen in Lack */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[-0.1, 0.5, s * 0.68]}>
          <boxGeometry args={[1.5, 0.3, 0.12]} />
          <meshStandardMaterial color={farbe} roughness={0.45} />
        </mesh>
      ))}
      {/* Sitzlehne: niedrig, sonst verdeckt sie von hinten den ganzen Pinguin. */}
      <mesh position={[-0.78, 0.76, 0]}>
        <boxGeometry args={[0.14, 0.36, 0.86]} />
        <meshStandardMaterial color="#6b3b1d" roughness={0.6} />
      </mesh>
      {/* Lenkrad */}
      <mesh position={[0.35, 0.95, 0]} rotation-z={-0.9}>
        <torusGeometry args={[0.2, 0.04, 8, 20]} />
        <meshStandardMaterial color="#6b3b1d" />
      </mesh>
      {/* Messingstoßstange und Auspuff */}
      <mesh position={[-1.12, 0.38, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.08, 0.08, 1.5, 10]} />
        <meshStandardMaterial color="#e2b25a" roughness={0.35} metalness={0.55} emissive="#6b4a12" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[-1.05, 0.72, 0.42]} rotation-z={Math.PI / 2 + 0.35}>
        <cylinderGeometry args={[0.09, 0.12, 0.5, 10]} />
        <meshStandardMaterial color="#e2b25a" roughness={0.35} metalness={0.55} emissive="#6b4a12" emissiveIntensity={0.5} />
      </mesh>
      {/* Goldfisch auf der Haube */}
      <group position={[1.15, 0.8, 0]}>
        <mesh scale={[1.6, 0.9, 0.55]}>
          <sphereGeometry args={[0.13, 14, 10]} />
          <meshStandardMaterial color="#f2c230" roughness={0.3} metalness={0.5} emissive="#7a5a10" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[-0.24, 0, 0]} rotation-z={Math.PI / 2}>
          <coneGeometry args={[0.1, 0.16, 3]} />
          <meshStandardMaterial color="#f2c230" roughness={0.3} metalness={0.5} />
        </mesh>
      </group>
      {/* Scheinwerfer */}
      {[-1, 1].map((s) => (
        <mesh key={`l${s}`} position={[1.33, 0.55, s * 0.38]}>
          <sphereGeometry args={[0.1, 10, 8]} />
          <meshStandardMaterial color="#fff3c4" emissive="#ffd36b" emissiveIntensity={1.2} />
        </mesh>
      ))}
      {/* Räder: hinten dicker */}
      <Rad ort={[-0.72, 0.44, 0.78]} r={0.44} breit={0.42} />
      <Rad ort={[-0.72, 0.44, -0.78]} r={0.44} breit={0.42} />
      {[0.78, -0.78].map((z, i) => (
        <group
          key={z}
          position={[0.78, 0.36, z]}
          ref={(g) => {
            vorderrad.current[i] = g;
          }}
        >
          <Rad ort={[0, 0, 0]} r={0.36} breit={0.34} />
        </group>
      ))}
      <Fahrerfigur vorlage={figur} />
    </group>
  );
}

const FUNKEN = 360;
// Stufe 0 (Drift, noch nicht geladen) glimmt nur gelblich; danach die Farben vom Konzeptbild.
const STUFENFARBE = ['#ffe7a3', '#59b8ff', '#ffab3d', '#c46bff'];

function Karts({ rennen, figur }: { rennen: React.RefObject<Rennen>; figur: Figurvorlage | null }): React.JSX.Element {
  const fahrer = rennen.current.fahrer;
  const koerper = useRef<(Group | null)[]>([]);
  const schatten = useRef<(Mesh | null)[]>([]);
  const flammen = useRef<(Group | null)[]>([]);
  const raeder = useRef<(Group | null)[][]>(fahrer.map(() => []));
  const funken = useRef<Points>(null);
  const daten = useMemo(() => {
    const ort = new Float32Array(FUNKEN * 3).fill(-999);
    const farbe = new Float32Array(FUNKEN * 3);
    const tempo = new Float32Array(FUNKEN * 3);
    const leben = new Float32Array(FUNKEN);
    return { ort, farbe, tempo, leben, naechster: 0 };
  }, []);
  const c = useMemo(() => new Color(), []);
  useFrame((_, dtRoh) => {
    const dt = Math.min(dtRoh, 0.05);
    fahrer.forEach((f, i) => {
      const k = f.kart;
      const g = koerper.current[i];
      if (!g) return;
      const dreher = k.dreher > 0 ? k.dreher * 14 : 0;
      g.position.set(k.x, k.y + k.hupf, k.z);
      g.rotation.set(0, -(k.rich + k.quer + dreher), 0);
      // Nase hoch beim Sprung; beim Trick einmal ganz um die Längsachse.
      g.rotation.z = k.y > 0 ? Math.min(0.25, k.vy * 0.03) : 0;
      g.rotation.x = k.trick > 0 ? (1 - k.trick / 0.45) * Math.PI * 2 : 0;
      const s = schatten.current[i];
      if (s) {
        s.position.set(k.x, 0.05, k.z);
        s.scale.setScalar(1 / (1 + k.y * 0.25));
      }
      const fl = flammen.current[i];
      if (fl) {
        fl.visible = k.boost > 0;
        fl.scale.set(0.8 + Math.random() * 0.5, 1, 1);
      }
      const vr = raeder.current[i];
      // Die Vorderräder zeigen, wohin gelenkt wird (beim Drift in die Kurve).
      const einschlag = k.drift !== 0 ? k.drift * 0.35 : 0;
      for (const r of vr) if (r) r.rotation.y = -einschlag;

      // Funken: im Drift an den Hinterrädern, in der Farbe der Stufe.
      const n = k.drift !== 0 ? stufe(k.ladung) : 0;
      if (k.drift !== 0 && k.y <= 0) {
        c.set(STUFENFARBE[n]!);
        const vorX = Math.cos(k.rich);
        const vorZ = Math.sin(k.rich);
        for (const seite of [-1, 1]) {
          for (let m = 0; m < (n > 0 ? 3 : 1); m += 1) {
            const p = daten.naechster;
            daten.naechster = (p + 1) % FUNKEN;
            const bx = k.x - vorX * 1.1 - vorZ * seite * 0.8;
            const bz = k.z - vorZ * 1.1 + vorX * seite * 0.8;
            daten.ort.set([bx, 0.15, bz], p * 3);
            daten.tempo.set([-vorX * 3 + (Math.random() - 0.5) * 4, 1.5 + Math.random() * 2.5, -vorZ * 3 + (Math.random() - 0.5) * 4], p * 3);
            daten.farbe.set([c.r, c.g, c.b], p * 3);
            daten.leben[p] = 0.25 + Math.random() * 0.2;
          }
        }
      }
    });
    for (let p = 0; p < FUNKEN; p += 1) {
      if (daten.leben[p]! <= 0) {
        daten.ort[p * 3 + 1] = -999;
        continue;
      }
      daten.leben[p] -= dt;
      daten.tempo[p * 3 + 1] -= 9 * dt;
      daten.ort[p * 3] += daten.tempo[p * 3]! * dt;
      daten.ort[p * 3 + 1] += daten.tempo[p * 3 + 1]! * dt;
      daten.ort[p * 3 + 2] += daten.tempo[p * 3 + 2]! * dt;
    }
    const geo = funken.current?.geometry;
    if (geo) {
      (geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
      (geo.getAttribute('color') as BufferAttribute).needsUpdate = true;
    }
  });
  // Runde, weiche Funken statt der eckigen Standardpunkte.
  const glut = useGemalt(32, 32, (g) => {
    const v = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    v.addColorStop(0, 'rgba(255,255,255,1)');
    v.addColorStop(0.4, 'rgba(255,255,255,0.7)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 32, 32);
  });
  const fleck = useGemalt(64, 64, (g) => {
    const v = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    v.addColorStop(0, 'rgba(0,0,0,0.55)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
  });
  return (
    <group>
      {fahrer.map((f, i) => (
        <group key={i}>
          <mesh
            ref={(m) => {
              schatten.current[i] = m;
            }}
            rotation-x={-Math.PI / 2}
          >
            <planeGeometry args={[3.2, 2.4]} />
            <meshBasicMaterial map={fleck} transparent depthWrite={false} />
          </mesh>
          <group
            ref={(g) => {
              koerper.current[i] = g;
            }}
          >
            <KartModell farbe={f.farbe} figur={figur} vorderrad={{ current: raeder.current[i]! }} />
            <group
              ref={(g) => {
                flammen.current[i] = g;
              }}
              visible={false}
            >
              {[-0.42, 0.42].map((z) => (
                <mesh key={z} position={[-1.55, 0.72, z]} rotation-z={Math.PI / 2}>
                  <coneGeometry args={[0.2, 1.1, 10]} />
                  <meshBasicMaterial color="#7fd0ff" transparent opacity={0.85} blending={AdditiveBlending} depthWrite={false} />
                </mesh>
              ))}
            </group>
          </group>
        </group>
      ))}
      <points ref={funken} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[daten.ort, 3]} />
          <bufferAttribute attach="attributes-color" args={[daten.farbe, 3]} />
        </bufferGeometry>
        <pointsMaterial map={glut} size={0.26} vertexColors transparent blending={AdditiveBlending} depthWrite={false} />
      </points>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Kamera und Takt
 * ----------------------------------------------------------------------- */

const VORNE = new Vector3();
const KAMERA_ZIEL = new Vector3();
const BLICK = new Vector3();

/**
 * Kamera direkt hinter dem eigenen Kart (Robin, 06.12.2026: nur von hinten,
 * keine Ego-Sicht). Sie zieht weich nach und weitet sich beim Schub.
 */
function Kamera({ rennen, laeuft }: { rennen: React.RefObject<Rennen>; laeuft: boolean }): null {
  const kamera = useThree((s) => s.camera) as PerspectiveCamera;
  const groesse = useThree((s) => s.size);
  const blick = useRef<Vector3 | null>(null);
  useFrame(({ clock }, dtRoh) => {
    const dt = Math.min(dtRoh, 0.05);
    const k = rennen.current.fahrer[rennen.current.ich]!.kart;
    if (!laeuft && rennen.current.zeit < 0) {
      // Vor dem Start kreist die Kamera um das eigene Kart wie in einer Garage. Der Blick zielt unter
      // das Kart, damit es in der oberen Hälfte steht — unten liegt das Startblatt.
      const w = clock.elapsedTime * 0.35;
      kamera.position.set(k.x + Math.cos(w) * 7, 2.8, k.z + Math.sin(w) * 7);
      kamera.lookAt(k.x, -1.2, k.z);
      blick.current = null;
      return;
    }
    // Hochformat: weiter Blickwinkel, sonst sieht man am Handy nur einen Streifen Strecke.
    const hoch = groesse.height > groesse.width;
    const grund = hoch ? 78 : 60;
    const fov = grund + (k.boost > 0 ? 9 : 0);
    if (Math.abs(kamera.fov - fov) > 0.05) {
      kamera.fov += (fov - kamera.fov) * Math.min(1, dt * 4);
      kamera.updateProjectionMatrix();
    }
    // Die Kamera folgt der Fahrt und nur zu einem Viertel der Nase: Im Drift zeigt die Nase in die Kurve,
    // und eine Kamera, die mitschwenkt, nimmt einem am Handy die Orientierung.
    const sicht = k.fahrt + winkelDiff(k.rich, k.fahrt) * 0.25;
    VORNE.set(Math.cos(sicht), 0, Math.sin(sicht));
    const abstand = hoch ? 7.4 : 7.8;
    KAMERA_ZIEL.set(k.x - VORNE.x * abstand, 3.4 + k.y * 0.6, k.z - VORNE.z * abstand);
    BLICK.set(k.x + VORNE.x * 5, 1.1 + k.y * 0.8, k.z + VORNE.z * 5);
    if (!blick.current) {
      kamera.position.copy(KAMERA_ZIEL);
      blick.current = BLICK.clone();
    }
    const zug = 1 - Math.exp(-dt * 7);
    kamera.position.lerp(KAMERA_ZIEL, zug);
    blick.current.lerp(BLICK, 1 - Math.exp(-dt * 10));
    kamera.lookAt(blick.current);
  });
  return null;
}

function Takt({
  rennen,
  steuerung,
  onStand,
  laeuft,
}: {
  rennen: React.RefObject<Rennen>;
  steuerung: React.RefObject<Steuerung>;
  onStand: (s: Anzeigestand) => void;
  laeuft: boolean;
}): null {
  const rest = useRef(0);
  const meldung = useRef(0);
  useFrame((_, dt) => {
    // Vor dem Start (Startblatt) steht alles; die Bühne zeigt nur die Aufstellung.
    if (!laeuft) return;
    rest.current += Math.min(dt, 0.1);
    let n = 0;
    while (rest.current >= TAKT && n < 6) {
      const st = steuerung.current;
      rennenSchritt(rennen.current, { lenken: st.lenken, drift: st.drift, bremse: st.bremse }, st.zuenden, TAKT);
      st.zuenden = false;
      rest.current -= TAKT;
      n += 1;
    }
    if (n === 6) rest.current = 0;
    meldung.current += dt;
    if (meldung.current > 0.12) {
      meldung.current = 0;
      const ich = rennen.current.fahrer[rennen.current.ich]!;
      const k = ich.kart;
      onStand({
        zeit: rennen.current.zeit,
        tempo: k.tempo,
        boost: k.boost > 0,
        driftStufe: k.drift !== 0 ? stufe(k.ladung) : -1,
        ansage: ich.ansageUhr > 0 ? ich.ansage : '',
      });
    }
  });
  return null;
}

/* --------------------------------------------------------------------------
 * Die Bühne
 * ----------------------------------------------------------------------- */

export function KartBuehne({
  rennen,
  steuerung,
  onStand,
  laeuft,
}: {
  rennen: React.RefObject<Rennen>;
  steuerung: React.RefObject<Steuerung>;
  onStand: (s: Anzeigestand) => void;
  laeuft: boolean;
}): React.JSX.Element {
  const strecke = rennen.current.strecke;
  const figur = useFigur();
  const mitte = useMemo<[number, number]>(() => {
    let x = 0;
    let z = 0;
    for (const p of strecke.proben) {
      x += p.x;
      z += p.z;
    }
    return [x / strecke.proben.length, z / strecke.proben.length];
  }, [strecke]);
  const licht = KURS.licht;
  return (
    <Canvas dpr={[1, 1.75]} camera={{ fov: 70, near: 0.3, far: 900, position: [0, 5, 10] }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
      <color attach="background" args={[licht.himmelOben]} />
      <fog attach="fog" args={[licht.dunst, 70, 330]} />
      <hemisphereLight args={[licht.halbkugel.oben, licht.halbkugel.unten, licht.halbkugel.staerke + 0.25]} />
      <ambientLight color={licht.umgebung.farbe} intensity={licht.umgebung.staerke} />
      <directionalLight color={licht.sonne.farbe} intensity={licht.sonne.staerke} position={licht.sonne.von as [number, number, number]} />
      <Himmel mitte={mitte} />
      <Wolken mitte={mitte} />
      <Fahrbahn strecke={strecke} />
      <Turbofelder strecke={strecke} />
      <Schanzen strecke={strecke} />
      <Wuerfel rennen={rennen} />
      <Deko strecke={strecke} />
      <Karts rennen={rennen} figur={figur} />
      <Kamera rennen={rennen} laeuft={laeuft} />
      <Takt rennen={rennen} steuerung={steuerung} onStand={onStand} laeuft={laeuft} />
    </Canvas>
  );
}
