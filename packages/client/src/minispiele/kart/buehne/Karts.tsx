/**
 * Die Karts samt Fahrer, Funken, Schubflammen und Schatten — dazu, was die
 * Strecke 2.0 neu verlangt: der Gleitschirm über dem Kart und die
 * Rettungsmöwe, die ein abgestürztes Kart zurück auf die Fahrbahn trägt.
 *
 * Die Physik hält ein Kart während der Rettung einfach an (`k.rettung`); wo
 * es im Bild schwebt, rechnet `anzeigeOrt` aus Start, Ziel und Restzeit.
 * Kamera und Karts nutzen dieselbe Funktion, sonst springt das Bild.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  type AnimationClip,
  AnimationMixer,
  type BufferAttribute,
  Color,
  type Group,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  type Points,
  type Sprite,
  Quaternion,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as klonMitSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { BILDER, type Kachel, Stoff, useGemalt, useKacheln } from '../../golf/neu/stoffe';
import { type Kart, RETTUNG, stufe, winkelDiff } from '../physik';
import type { Rennen } from '../rennen';
import { KURS } from './gemeinsam';
import { type Fahrerfigur as Skin, Kopfteile, kappeAb, Rumpfteile } from './Skinteile';

/** Wie hoch die Möwe das Kart auf halbem Weg trägt. */
const MOEWE_BOGEN = 7;

export interface Anzeigeort {
  x: number;
  y: number;
  z: number;
  rich: number;
  /** 0–1 während der Rettung, sonst −1. */
  rettung: number;
}

/** Wo das Kart im Bild steht — während der Rettung auf dem Bogen der Möwe. */
export function anzeigeOrt(k: Kart, aus: Anzeigeort): Anzeigeort {
  if (k.rettung <= 0) {
    aus.x = k.x;
    aus.y = k.y;
    aus.z = k.z;
    aus.rich = k.rich;
    aus.rettung = -1;
    return aus;
  }
  const p = 1 - k.rettung / RETTUNG;
  // Weich an- und abfahren, damit die Möwe nicht ruckt.
  const w = p * p * (3 - 2 * p);
  const a = k.rettungVon;
  const b = k.rettungNach;
  aus.x = a.x + (b.x - a.x) * w;
  aus.z = a.z + (b.z - a.z) * w;
  aus.y = a.y + (b.y - a.y) * w + Math.sin(p * Math.PI) * MOEWE_BOGEN;
  aus.rich = k.rich + winkelDiff(b.rich, k.rich) * w;
  aus.rettung = p;
  return aus;
}

export interface Figurvorlage {
  szene: Object3D;
  clips: AnimationClip[];
}

export function useFigur(): Figurvorlage | null {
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
function Fahrerfigur({ vorlage, skin }: { vorlage: Figurvorlage | null; skin: Skin }): React.JSX.Element {
  const figur = useMemo(() => {
    if (!vorlage) return null;
    const klon = klonMitSkelett(vorlage.szene);
    if (skin !== 'basis') kappeAb(klon);
    return klon;
  }, [vorlage, skin]);
  // Die Skin-Teile hängen an den Knochen, damit sie mit der Atemanimation mitgehen.
  const knochen = useMemo(() => (figur ? { kopf: figur.getObjectByName('head'), rumpf: figur.getObjectByName('spine') } : null), [figur]);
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
  if (figur)
    return (
      <>
        <primitive object={figur} scale={1.6 / 1.8} rotation-y={Math.PI / 2} position={[-0.22, 0.3, 0]} />
        {knochen?.kopf && createPortal(<Kopfteile figur={skin} />, knochen.kopf)}
        {knochen?.rumpf && createPortal(<Rumpfteile figur={skin} />, knochen.rumpf)}
      </>
    );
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

function Rad({ ort, r, breit, seite }: { ort: [number, number, number]; r: number; breit: number; seite: number }): React.JSX.Element {
  return (
    <group position={ort}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[r, r, breit, 20]} />
        <meshStandardMaterial color="#2a2522" roughness={0.9} />
      </mesh>
      {/* Messingfelge mit Ring, nach außen gewölbt wie im Konzeptbild. */}
      <mesh rotation-x={Math.PI / 2} position={[0, 0, seite * 0.02]}>
        <cylinderGeometry args={[r * 0.52, r * 0.52, breit + 0.02, 14]} />
        <meshStandardMaterial {...MESSING} />
      </mesh>
      <mesh position={[0, 0, seite * (breit / 2 + 0.02)]}>
        <torusGeometry args={[r * 0.62, r * 0.09, 6, 18]} />
        <meshStandardMaterial {...MESSING} />
      </mesh>
    </group>
  );
}

const MESSING = { color: '#e2b25a', roughness: 0.35, metalness: 0.55, emissive: '#6b4a12', emissiveIntensity: 0.5 } as const;
const LEDER = { color: '#6b3b1d', roughness: 0.6 } as const;

/** Holzkotflügel über einem Rad: eine halbe Röhre, darauf eine Messingleiste. */
function Kotfluegel({ ort, r, breit, holz }: { ort: [number, number, number]; r: number; breit: number; holz: Kachel }): React.JSX.Element {
  return (
    <group position={ort}>
      {/* Ein Bogen über dem Rad (gut 130°, nicht die ganze obere Hälfte), Achse quer (z):
          Als volle Halbröhre sahen die Kotflügel von hinten wie Fässer aus. */}
      <mesh rotation-x={-Math.PI / 2}>
        <cylinderGeometry args={[r + 0.07, r + 0.07, breit + 0.06, 14, 1, true, -Math.PI * 0.37, Math.PI * 0.74]} />
        <Stoff kachel={holz} rau={0.75} beidseitig />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0, s * (breit / 2 + 0.03)]} rotation-z={Math.PI * 0.13}>
          <torusGeometry args={[r + 0.07, 0.03, 6, 14, Math.PI * 0.74]} />
          <meshStandardMaterial {...MESSING} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Ein Kart wie auf dem Konzeptbild (06.12. abends nachgeschärft): Holzwanne
 * mit Kotflügeln über jedem Rad, runde Motorhaube in Fahrerfarbe,
 * Messinggrill mit Stäben, Scheinwerfer in Messingringen, Lenkrad, goldener
 * Fisch auf der Haube, hinten Messingachse und zwei Auspuffrohre. Lokal
 * zeigt +X nach vorn.
 *
 * Sparsam mit Teilen: Jedes ist ein Zeichenaufruf, und es fahren vier Karts.
 */
function KartModell({ farbe, figur, skin, vorderrad }: { farbe: string; figur: Figurvorlage | null; skin: Skin; vorderrad: React.RefObject<(Group | null)[]> }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['bande']);
  return (
    <group>
      {/* Wanne */}
      <mesh position={[-0.15, 0.44, 0]}>
        <boxGeometry args={[1.75, 0.4, 1.08]} />
        <Stoff kachel={kacheln.bande} rau={0.75} />
      </mesh>
      {/* Seitenleisten in Fahrerfarbe mit Messingkante */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[-0.2, 0.52, s * 0.56]}>
            <boxGeometry args={[1.45, 0.24, 0.08]} />
            <meshStandardMaterial color={farbe} roughness={0.45} />
          </mesh>
          <mesh position={[-0.2, 0.66, s * 0.57]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.035, 0.035, 1.45, 6]} />
            <meshStandardMaterial {...MESSING} />
          </mesh>
        </group>
      ))}
      {/* Runde Motorhaube */}
      <mesh position={[0.72, 0.56, 0]} rotation-z={Math.PI / 2} scale={[0.8, 1, 1.45]}>
        <capsuleGeometry args={[0.32, 0.42, 6, 14]} />
        <meshStandardMaterial color={farbe} roughness={0.4} metalness={0.1} />
      </mesh>
      {/* Grill: Messingrahmen, dunkle Stäbe */}
      <mesh position={[1.27, 0.52, 0]}>
        <boxGeometry args={[0.1, 0.4, 0.6]} />
        <meshStandardMaterial {...MESSING} />
      </mesh>
      <mesh position={[1.325, 0.52, 0]}>
        <boxGeometry args={[0.02, 0.3, 0.48]} />
        <meshStandardMaterial color="#2b1d14" roughness={0.8} />
      </mesh>
      {[-0.16, 0, 0.16].map((z) => (
        <mesh key={z} position={[1.34, 0.52, z]}>
          <boxGeometry args={[0.03, 0.3, 0.04]} />
          <meshStandardMaterial {...MESSING} />
        </mesh>
      ))}
      {/* Scheinwerfer in Messingringen */}
      {[-1, 1].map((s) => (
        <group key={`l${s}`} position={[1.18, 0.62, s * 0.4]} rotation-y={Math.PI / 2}>
          <mesh>
            <torusGeometry args={[0.12, 0.04, 6, 16]} />
            <meshStandardMaterial {...MESSING} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.1, 12, 8]} />
            <meshStandardMaterial color="#fff3c4" emissive="#ffd36b" emissiveIntensity={1.4} />
          </mesh>
        </group>
      ))}
      {/* Stoßstange */}
      <mesh position={[1.38, 0.3, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.06, 0.06, 1.25, 8]} />
        <meshStandardMaterial {...MESSING} />
      </mesh>
      {/* Goldener Fisch auf einem Stiel */}
      <group position={[0.95, 0.98, 0]}>
        <mesh position={[0, -0.1, 0]}>
          <cylinderGeometry args={[0.025, 0.04, 0.16, 6]} />
          <meshStandardMaterial {...MESSING} />
        </mesh>
        <mesh scale={[1.6, 0.9, 0.55]}>
          <sphereGeometry args={[0.12, 14, 10]} />
          <meshStandardMaterial color="#f2c230" roughness={0.3} metalness={0.5} emissive="#7a5a10" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[-0.22, 0, 0]} rotation-z={Math.PI / 2}>
          <coneGeometry args={[0.09, 0.14, 3]} />
          <meshStandardMaterial color="#f2c230" roughness={0.3} metalness={0.5} />
        </mesh>
      </group>
      {/* Lenkrad: Kranz, Speichen, Säule — schräg zum Fahrer hin */}
      <group position={[0.36, 0.98, 0]} rotation-z={0.55}>
        <mesh rotation-y={Math.PI / 2}>
          <torusGeometry args={[0.2, 0.035, 8, 20]} />
          <meshStandardMaterial {...LEDER} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.03, 0.38, 0.03]} />
          <meshStandardMaterial {...MESSING} />
        </mesh>
        <mesh position={[0.2, 0, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.03, 0.03, 0.4, 6]} />
          <meshStandardMaterial {...MESSING} />
        </mesh>
      </group>
      {/* Sitzlehne aus Leder: niedrig, sonst verdeckt sie von hinten den ganzen Pinguin. */}
      <mesh position={[-0.8, 0.8, 0]}>
        <boxGeometry args={[0.16, 0.42, 0.82]} />
        <meshStandardMaterial {...LEDER} />
      </mesh>
      <mesh position={[-0.8, 1.01, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.08, 0.08, 0.82, 10]} />
        <meshStandardMaterial {...LEDER} />
      </mesh>
      {/* Heck: Messingleiste, Achse mit Trommel, zwei Auspuffrohre */}
      <mesh position={[-1.04, 0.62, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.05, 0.05, 1.1, 8]} />
        <meshStandardMaterial {...MESSING} />
      </mesh>
      <mesh position={[-0.72, 0.44, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.07, 0.07, 1.5, 8]} />
        <meshStandardMaterial color="#5b5048" roughness={0.5} metalness={0.6} />
      </mesh>
      <mesh position={[-0.98, 0.36, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.17, 0.17, 0.5, 14]} />
        <meshStandardMaterial {...MESSING} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={`a${s}`} position={[-1.2, 0.68, s * 0.42]} rotation-z={Math.PI / 2 - 0.3}>
          <mesh>
            <cylinderGeometry args={[0.08, 0.11, 0.55, 10]} />
            <meshStandardMaterial {...MESSING} />
          </mesh>
          <mesh position={[0, 0.28, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.08, 0.025, 6, 12]} />
            <meshStandardMaterial color="#3a2a1a" roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* Räder mit Kotflügeln; die vorderen lenken mit. */}
      {[0.78, -0.78].map((z) => (
        <group key={`h${z}`}>
          <Rad ort={[-0.72, 0.44, z]} r={0.44} breit={0.42} seite={Math.sign(z)} />
          <Kotfluegel ort={[-0.72, 0.44, z]} r={0.44} breit={0.42} holz={kacheln.bande} />
        </group>
      ))}
      {[0.78, -0.78].map((z, i) => (
        <group key={z}>
          <group
            position={[0.78, 0.36, z]}
            ref={(g) => {
              vorderrad.current[i] = g;
            }}
          >
            <Rad ort={[0, 0, 0]} r={0.36} breit={0.34} seite={Math.sign(z)} />
          </group>
          <Kotfluegel ort={[0.78, 0.36, z]} r={0.36} breit={0.34} holz={kacheln.bande} />
        </group>
      ))}
      {/* Der Fahrer gehört nicht zum Glanz beim Schub: Seine Stoffe teilen sich alle Pinguine. */}
      <group userData={{ ohneGlanz: true }}>
        <Fahrerfigur vorlage={figur} skin={skin} />
      </group>
    </group>
  );
}

/**
 * Der Gleitschirm: ein gewölbter, gestreifter Schirm in Kartfarbe mit vier
 * Leinen. Er klappt beim Öffnen auf (Maß 0 → 1 in einer Fünftelsekunde).
 */
function Gleitschirm({ farbe }: { farbe: string }): React.JSX.Element {
  const streifen = useGemalt(128, 32, (g) => {
    for (let i = 0; i < 8; i += 1) {
      g.fillStyle = i % 2 === 0 ? '#fbf6ea' : farbe;
      g.fillRect(i * 16, 0, 16, 32);
    }
  });
  return (
    <group position={[-0.1, 2.9, 0]}>
      {/* Eine flache Kugelkappe, quer gestreckt: Spannweite quer zur Fahrt. Die Kappe sitzt tiefer,
          als die Kamera hängt, sonst sieht man von hinten nur Leinen ins Leere. */}
      <mesh position={[0, -0.9, 0]} scale={[0.9, 0.55, 1.6]}>
        <sphereGeometry args={[1.6, 24, 8, 0, Math.PI * 2, 0, 0.95]} />
        <meshStandardMaterial map={streifen} side={2} roughness={0.7} />
      </mesh>
      {LEINEN.map((l, i) => (
        <mesh key={i} position={l.mitte} quaternion={l.dreh}>
          <cylinderGeometry args={[0.025, 0.025, l.lang, 4]} />
          <meshBasicMaterial color="#3b2a1d" />
        </mesh>
      ))}
    </group>
  );
}

/** Vier Leinen vom Schirmrand (oben) zum Sitz (unten), im Schirm-Raum. */
const LEINEN = [
  [0.8, 2.2],
  [0.8, -2.2],
  [-0.8, 2.2],
  [-0.8, -2.2],
].map(([x, z]) => {
  const oben = new Vector3(x!, 0.05, z!);
  const unten = new Vector3(x! * 0.35, -2.2, z! * 0.25);
  const weg = unten.clone().sub(oben);
  return {
    mitte: oben.clone().add(unten).multiplyScalar(0.5),
    lang: weg.length(),
    dreh: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), weg.normalize()),
  };
});

/** Die Rettungsmöwe: weißer Körper, graue Flügel, die schlagen. Hält das Kart an den Füßen. */
function Moewe({ fluegel }: { fluegel: React.RefObject<(Group | null)[]> }): React.JSX.Element {
  return (
    <group position={[0, 2.6, 0]} scale={1.3}>
      <mesh scale={[1.6, 0.7, 0.7]}>
        <sphereGeometry args={[0.45, 16, 10]} />
        <meshStandardMaterial color="#f7f7f2" roughness={0.7} />
      </mesh>
      <mesh position={[0.7, 0.2, 0]}>
        <sphereGeometry args={[0.28, 14, 10]} />
        <meshStandardMaterial color="#f7f7f2" roughness={0.7} />
      </mesh>
      <mesh position={[0.98, 0.15, 0]} rotation-z={-Math.PI / 2}>
        <coneGeometry args={[0.08, 0.3, 8]} />
        <meshStandardMaterial color="#f2a530" roughness={0.5} />
      </mesh>
      {[-1, 1].map((s, i) => (
        <group
          key={s}
          position={[0, 0.1, s * 0.25]}
          ref={(g) => {
            fluegel.current[i] = g;
          }}
        >
          <mesh position={[0, 0, s * 0.85]} scale={[0.55, 0.06, 1]}>
            <boxGeometry args={[1, 1, 1.7]} />
            <meshStandardMaterial color="#b9c2cb" roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* Beine zum Kart hinunter. */}
      {[-0.2, 0.2].map((z) => (
        <mesh key={z} position={[0, -0.75, z]}>
          <cylinderGeometry args={[0.03, 0.03, 1.1, 4]} />
          <meshStandardMaterial color="#f2a530" />
        </mesh>
      ))}
    </group>
  );
}

const FUNKEN = 360;
// Stufe 0 (Drift, noch nicht geladen) glimmt nur gelblich; danach die Farben vom Konzeptbild.
const STUFENFARBE = ['#ffe7a3', '#59b8ff', '#ffab3d', '#c46bff'];

/** So lange blitzt ein Kart auf, wenn ein Schub einsetzt (Sekunden). */
const BLITZ = 0.5;

/**
 * Lässt die Kartteile in `farbe` aufleuchten (`wirk` 0–1) und stellt sie bei 0
 * wieder her. Robin (06.12.): Beim Schub „blinkt man so ein bisschen auf" —
 * man soll ihn nicht nur an den Düsen sehen. Der Fahrer bleibt aus: Seine
 * Stoffe teilen sich alle Pinguine, er würde bei jedem Schub überall blinken.
 */
function leuchte(o: Object3D, wirk: number, farbe: Color): void {
  if (o.userData.ohneGlanz) return;
  const m = (o as Mesh).material;
  if (m instanceof MeshStandardMaterial) {
    const basis = (m.userData.basis ??= { farbe: m.emissive.clone(), staerke: m.emissiveIntensity }) as { farbe: Color; staerke: number };
    m.emissive.copy(basis.farbe).lerp(farbe, wirk);
    m.emissiveIntensity = wirk > 0 ? Math.max(basis.staerke, 0.8) : basis.staerke;
  }
  for (const kind of o.children) leuchte(kind, wirk, farbe);
}

interface Teile {
  koerper: Group | null;
  schein: Sprite | null;
  /** Restzeit des Aufblitzens, die Farbe dazu, und was im letzten Bild war (um den Einsatz zu erkennen). */
  blitz: number;
  blitzFarbe: Color;
  boostVorher: number;
  stufeVorher: number;
  glanzAn: boolean;
  schatten: Mesh | null;
  flammen: Group | null;
  schirm: Group | null;
  moewe: Group | null;
  raeder: (Group | null)[];
  fluegel: (Group | null)[];
  schirmAuf: number;
}

export function Karts({ rennen, figur }: { rennen: React.RefObject<Rennen>; figur: Figurvorlage | null }): React.JSX.Element {
  const fahrer = rennen.current.fahrer;
  const teile = useRef<Teile[]>(
    fahrer.map(() => ({
      koerper: null,
      schein: null,
      blitz: 0,
      blitzFarbe: new Color('#ffd25a'),
      boostVorher: 0,
      stufeVorher: 0,
      glanzAn: false,
      schatten: null,
      flammen: null,
      schirm: null,
      moewe: null,
      raeder: [],
      fluegel: [],
      schirmAuf: 0,
    })),
  );
  const funken = useRef<Points>(null);
  const daten = useMemo(() => {
    const ort = new Float32Array(FUNKEN * 3).fill(-999);
    const farbe = new Float32Array(FUNKEN * 3);
    const tempo = new Float32Array(FUNKEN * 3);
    const leben = new Float32Array(FUNKEN);
    return { ort, farbe, tempo, leben, naechster: 0 };
  }, []);
  const c = useMemo(() => new Color(), []);
  const ort = useMemo<Anzeigeort>(() => ({ x: 0, y: 0, z: 0, rich: 0, rettung: -1 }), []);
  useFrame(({ clock, camera }, dtRoh) => {
    const dt = Math.min(dtRoh, 0.05);
    fahrer.forEach((f, i) => {
      const k = f.kart;
      const t = teile.current[i]!;
      const g = t.koerper;
      if (!g) return;
      anzeigeOrt(k, ort);
      const dreher = k.dreher > 0 ? k.dreher * 14 : 0;
      g.position.set(ort.x, ort.y, ort.z);
      g.rotation.set(0, -(ort.rich + (ort.rettung < 0 ? k.quer + dreher : 0)), 0);
      // Nase hoch beim Sprung, sanft nach unten im Gleitflug; beim Trick einmal ganz um die Längsachse.
      g.rotation.z = k.gleiter ? -0.08 : k.luft ? Math.max(-0.3, Math.min(0.25, k.vy * 0.03)) : 0;
      g.rotation.x = k.trick > 0 ? (1 - k.trick / 0.45) * Math.PI * 2 : ort.rettung >= 0 ? Math.sin(clock.elapsedTime * 3) * 0.12 : 0;
      const s = t.schatten;
      if (s) {
        const ueber = Math.max(0, ort.y - k.boden);
        s.visible = ort.rettung < 0;
        s.position.set(k.x, k.boden + 0.06, k.z);
        s.scale.setScalar(1 / (1 + ueber * 0.25));
      }
      if (t.flammen) {
        t.flammen.visible = k.boost > 0;
        t.flammen.scale.set(0.8 + Math.random() * 0.5, 1, 1);
      }
      // Schub setzt ein: kurz aufblitzen, in der Farbe der Driftstufe (sonst Gold), danach flackern, solange er läuft.
      if (k.boost > t.boostVorher + 0.05) {
        t.blitz = BLITZ;
        t.blitzFarbe.set(t.stufeVorher > 0 ? STUFENFARBE[t.stufeVorher]! : '#ffd25a');
      }
      t.boostVorher = k.boost;
      t.stufeVorher = k.drift !== 0 ? stufe(k.ladung) : 0;
      t.blitz = Math.max(0, t.blitz - dt);
      const frisch = t.blitz / BLITZ;
      const flackern = k.boost > 0 ? 0.1 + 0.12 * Math.sin(clock.elapsedTime * 38) : 0;
      // „Ein bisschen aufblinken“: nie ganz weiß, das Kart soll erkennbar bleiben.
      const wirk = Math.min(0.55, frisch * 0.42 + flackern);
      if (wirk > 0 || t.glanzAn) {
        leuchte(g, wirk, t.blitzFarbe);
        t.glanzAn = wirk > 0;
      }
      if (t.schein) {
        t.schein.visible = wirk > 0.02;
        // Der Schein wächst beim Einsatz auf und verblasst; solange der Schub läuft, glimmt er weiter.
        t.schein.scale.setScalar(2.6 + (1 - frisch) * 1.6 * (frisch > 0 ? 1 : 0));
        const sm = t.schein.material;
        sm.color.copy(t.blitzFarbe);
        sm.opacity = Math.min(0.6, frisch * 0.6 + flackern * 0.4);
      }
      // Der Schirm klappt auf und wieder zu, statt zu springen.
      t.schirmAuf += ((k.gleiter ? 1 : 0) - t.schirmAuf) * Math.min(1, dt * 9);
      if (t.schirm) {
        // Fliegt ein anderer knapp hinter einem, hinge sein Schirm mitten im Bild: dann lieber ausblenden.
        const nah = i !== rennen.current.ich && camera.position.distanceToSquared(g.position) < 8 * 8;
        t.schirm.visible = t.schirmAuf > 0.03 && !nah;
        t.schirm.scale.set(t.schirmAuf, t.schirmAuf, t.schirmAuf);
      }
      if (t.moewe) {
        t.moewe.visible = ort.rettung >= 0;
        const schlag = Math.sin(clock.elapsedTime * 16) * 0.7;
        t.fluegel.forEach((fl, j) => {
          if (fl) fl.rotation.x = (j === 0 ? -1 : 1) * schlag;
        });
      }
      // Die Vorderräder zeigen, wohin gelenkt wird (beim Drift in die Kurve).
      const einschlag = k.drift !== 0 ? k.drift * 0.35 : 0;
      for (const r of t.raeder) if (r) r.rotation.y = -einschlag;

      // Funken: im Drift an den Hinterrädern, in der Farbe der Stufe — nur am Boden.
      const n = k.drift !== 0 ? stufe(k.ladung) : 0;
      if (k.drift !== 0 && !k.luft) {
        c.set(STUFENFARBE[n]!);
        const vorX = Math.cos(k.rich);
        const vorZ = Math.sin(k.rich);
        for (const seite of [-1, 1]) {
          for (let m = 0; m < (n > 0 ? 3 : 1); m += 1) {
            const p = daten.naechster;
            daten.naechster = (p + 1) % FUNKEN;
            const bx = k.x - vorX * 1.1 - vorZ * seite * 0.8;
            const bz = k.z - vorZ * 1.1 + vorX * seite * 0.8;
            daten.ort.set([bx, k.y + 0.15, bz], p * 3);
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
      {fahrer.map((f, i) => {
        const t = teile.current[i]!;
        return (
          <group key={i}>
            <mesh
              ref={(m) => {
                t.schatten = m;
              }}
              rotation-x={-Math.PI / 2}
            >
              <planeGeometry args={[3.2, 2.4]} />
              <meshBasicMaterial map={fleck} transparent depthWrite={false} />
            </mesh>
            <group
              ref={(g) => {
                t.koerper = g;
              }}
            >
              <KartModell farbe={f.farbe} figur={figur} skin={f.figur as Skin} vorderrad={{ current: t.raeder }} />
              <sprite
                ref={(sp) => {
                  t.schein = sp;
                }}
                position={[0, 0.8, 0]}
                visible={false}
                userData={{ ohneGlanz: true }}
              >
                <spriteMaterial map={glut} transparent blending={AdditiveBlending} depthWrite={false} opacity={0} />
              </sprite>
              <group
                ref={(g) => {
                  t.flammen = g;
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
              <group
                ref={(g) => {
                  t.schirm = g;
                }}
                visible={false}
              >
                <Gleitschirm farbe={f.farbe} />
              </group>
              <group
                ref={(g) => {
                  t.moewe = g;
                }}
                visible={false}
              >
                <Moewe fluegel={{ current: t.fluegel }} />
              </group>
            </group>
          </group>
        );
      })}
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
