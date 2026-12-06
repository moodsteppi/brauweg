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

import { BILDER, useGemalt } from '../../golf/neu/stoffe';
import { type Kart, RETTUNG, stufe, winkelDiff } from '../physik';
import type { Rennen } from '../rennen';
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

/**
 * Das Kart aus Tripo (Grafik-Plan G2, Robin 06.12.2026: „wirklich perfekt
 * so“): aus dem Kart-Blatt `entwuerfe/kartrennen/roh/z1-kart-blatt.png` per
 * Mehransicht erzeugt, in Blender auf ~15.000 Dreiecke reduziert und in
 * Karosserie, vier Räder, Lenkrad und Auspuff getrennt (Ablauf in
 * `docs/KART-PLAN.md`, Abschnitt Grafik). Lokal zeigt +X nach vorn, der
 * Boden liegt auf y = 0, die Räder haben ihren Ursprung in der Nabe.
 */
const KART_DATEI = '/kart/kart.glb';

/** Radien aus Blender (`kart-info.json`): vorn kleiner als hinten, wie beim Blatt. */
const RAD_R = { v: 0.42, h: 0.474 } as const;
/** Achse des Lenkrads (Normale der Kranzebene) im Kart-Raum. */
const LENK_ACHSE = new Vector3(0.8, -0.6, 0).normalize();
/** Wo die Auspufföffnung sitzt — dort kommen beim Schub die Flammen raus. */
export const AUSPUFF: [number, number, number] = [-1.06, 1.36, 0.6];

export function useKartVorlage(): Object3D | null {
  const [kart, setKart] = useState<Object3D | null>(null);
  useEffect(() => {
    let weg = false;
    new GLTFLoader().load(
      KART_DATEI,
      (g) => {
        if (!weg) setKart(g.scene);
      },
      undefined,
      () => undefined,
    );
    return () => {
      weg = true;
    };
  }, []);
  return kart;
}

/**
 * Spielerfarbe als Lasur aufs Holz: Der Shader erkennt Holz an seinem
 * Farbton (orange-braun, nicht metallisch) und tönt nur dort — Messing,
 * Leder und Reifen bleiben, die Maserung scheint durch. Jede Farbe braucht
 * einen eigenen Programmschlüssel: Teilen sich zwei Stoffe ein Programm,
 * ruft three `onBeforeCompile` für den zweiten nicht mehr auf, und sein
 * Lack-Uniform fehlte.
 */
function lackieren(stoff: MeshStandardMaterial, farbe: string): void {
  const lack = { value: new Color(farbe) };
  stoff.onBeforeCompile = (s) => {
    s.uniforms.lack = lack;
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 lack;\nvoid main() {').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb;
        float mt = texture2D(metalnessMap, vMapUv).b;
        float r = max(c.r, 0.001);
        float gr = c.g / r;
        float holz = smoothstep(0.08, 0.2, gr) * (1.0 - smoothstep(0.62, 0.85, gr))
          * (1.0 - smoothstep(0.22, 0.4, c.b / r)) * smoothstep(0.03, 0.09, c.r) * (1.0 - smoothstep(0.35, 0.6, mt));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(c, lack * (0.3 + l * 2.6), holz * 0.66);
      }`,
    );
  };
  stoff.customProgramCacheKey = () => `kartlack-${farbe}`;
}

interface Kartteile {
  wurzel: Object3D;
  raeder: { vorn: Object3D[]; hinten: Object3D[] };
  lenkrad: Object3D | null;
  lenkBasis: Quaternion;
}

function baueKart(vorlage: Object3D, farbe: string): Kartteile {
  const wurzel = vorlage.clone(true);
  // Ein Stoff je Kart (geteilte Texturen): Lack und das Aufblitzen beim Schub gelten nur für dieses Kart.
  let stoff: MeshStandardMaterial | null = null;
  wurzel.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    if (!stoff) {
      stoff = (m.material as MeshStandardMaterial).clone();
      lackieren(stoff, farbe);
      // Leuchtstärke fürs Aufblitzen beim Schub (`leuchte`): Mit 1 wurde das ganze Kart mit dem Bloom weiß.
      stoff.emissiveIntensity = 0.5;
    }
    m.material = stoff;
  });
  const teil = (n: string): Object3D | null => wurzel.getObjectByName(n) ?? null;
  // Räder: erst um die Achse drehen (z), dann lenken (y) — Reihenfolge YZX heißt R = Ry · Rz.
  const raeder = { vorn: [teil('rad_vl'), teil('rad_vr')], hinten: [teil('rad_hl'), teil('rad_hr')] };
  for (const r of [...raeder.vorn, ...raeder.hinten]) if (r) r.rotation.order = 'YZX';
  const lenkrad = teil('lenkrad');
  return {
    wurzel,
    raeder: { vorn: raeder.vorn.filter((r): r is Object3D => r !== null), hinten: raeder.hinten.filter((r): r is Object3D => r !== null) },
    lenkrad,
    lenkBasis: lenkrad ? lenkrad.quaternion.clone() : new Quaternion(),
  };
}

/** Lenkrad-Drehung um seine eigene Achse, ohne Hilfsobjekte. */
const lenkDreh = new Quaternion();

function KartModell({
  vorlage,
  farbe,
  figur,
  skin,
  teile,
}: {
  vorlage: Object3D | null;
  farbe: string;
  figur: Figurvorlage | null;
  skin: Skin;
  teile: React.RefObject<Kartteile | null>;
}): React.JSX.Element {
  const kart = useMemo(() => (vorlage ? baueKart(vorlage, farbe) : null), [vorlage, farbe]);
  useEffect(() => {
    teile.current = kart;
    return () => {
      teile.current = null;
    };
  }, [kart, teile]);
  return (
    <group>
      {kart && <primitive object={kart.wurzel} />}
      {/* Der Fahrer gehört nicht zum Glanz beim Schub: Seine Stoffe teilen sich alle Pinguine. */}
      <group userData={{ ohneGlanz: true }} position={[-0.3, 0.32, 0]}>
        <Fahrerfigur vorlage={figur} skin={skin} />
      </group>
    </group>
  );
}

/** Räder rollen, Vorderräder und Lenkrad schlagen ein. `einschlag` in Bogenmaß, positiv = links. */
function bewegeKart(k: Kartteile, rollen: number, einschlag: number): void {
  for (const r of k.raeder.hinten) r.rotation.z -= rollen / RAD_R.h;
  for (const r of k.raeder.vorn) {
    r.rotation.z -= rollen / RAD_R.v;
    r.rotation.y = einschlag;
  }
  if (k.lenkrad) k.lenkrad.quaternion.copy(k.lenkBasis).multiply(lenkDreh.setFromAxisAngle(LENK_ACHSE, -einschlag * 2.4));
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
  kart: { current: Kartteile | null };
  /** Blickrichtung im letzten Bild und geglätteter Einschlag — daraus lenken Räder und Lenkrad, auch bei fernen Karts. */
  richVorher: number;
  einschlag: number;
  fluegel: (Group | null)[];
  schirmAuf: number;
}

export function Karts({ rennen, figur }: { rennen: React.RefObject<Rennen>; figur: Figurvorlage | null }): React.JSX.Element {
  const fahrer = rennen.current.fahrer;
  const vorlage = useKartVorlage();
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
      kart: { current: null },
      richVorher: Number.NaN,
      einschlag: 0,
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
      // Einschlag aus der Drehgeschwindigkeit (gilt auch für ferne Karts, deren Lenkung niemand funkt);
      // im Drift zusätzlich in die Kurve.
      const gier = Number.isNaN(t.richVorher) || dt <= 0 ? 0 : winkelDiff(k.rich, t.richVorher) / dt;
      t.richVorher = k.rich;
      const ziel = Math.max(-0.5, Math.min(0.5, -gier * 0.28 - (k.drift !== 0 ? k.drift * 0.25 : 0)));
      t.einschlag += (ziel - t.einschlag) * Math.min(1, dt * 10);
      if (t.kart.current) bewegeKart(t.kart.current, k.luft ? 0 : k.tempo * dt, t.einschlag);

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
            // An der Aufstandsfläche der Hinterräder (Tripo-Kart: Achse bei x −0,67, Spur ±0,7).
            const bx = k.x - vorX * 0.8 - vorZ * seite * 0.72;
            const bz = k.z - vorZ * 0.8 + vorX * seite * 0.72;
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
              <KartModell vorlage={vorlage} farbe={f.farbe} figur={figur} skin={f.figur as Skin} teile={t.kart} />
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
                {/* Aus der Auspufföffnung, schräg nach hinten oben. */}
                <mesh position={[AUSPUFF[0] - 0.3, AUSPUFF[1] + 0.25, AUSPUFF[2]]} rotation-z={Math.PI / 2 + 0.75}>
                  <coneGeometry args={[0.2, 0.9, 10]} />
                  <meshBasicMaterial color="#7fd0ff" transparent opacity={0.85} blending={AdditiveBlending} depthWrite={false} />
                </mesh>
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
