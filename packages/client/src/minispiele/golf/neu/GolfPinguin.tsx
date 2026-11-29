/**
 * Der Golf-Pinguin am eigenen Ball.
 *
 * **Das eigene Modell** (`golf-pinguin.glb`, docs/ASSETS-GOLF-NEU.md,
 * Abschnitt 8) hat ein Skelett mit zehn Knochen und fünf Bewegungen vom
 * Tafelrunde-Weg: `stand`, `lauf`, `schlag`, `getroffen`, `tod`. Hier laufen
 * `stand` in der Schleife und `schlag` einmal je Schlag. Anders als bei
 * Tafelrunde wird nichts vorgerendert: Es gibt nur diese eine Figur, sie
 * steht als echtes Modell in der Bühne.
 *
 * **Solange das Modell lädt oder falls es fehlt**, steht der Platzhalter da:
 * der vorhandene `penguin_base.glb` mit einer Schiebermütze aus
 * Grundkörpern — und fehlt auch der, ein Pinguin ganz aus Grundkörpern. Ein
 * Golfer steht immer am Ball.
 *
 * **Der Schläger ist ein eigenes Teil**, kein Knochen: Er holt mit der Kraft
 * des Zugs aus, und das kann kein fertiger Clip.
 *
 * **Der Schwung geht durch den ganzen Körper** (Robin, 29.11.2026: „aktuell
 * nur Schläger"): Über den Stand-Clip legt `schwinge` je Bild eine Pose —
 * Hüfte und Oberkörper drehen mit dem Ausholen weg und im Durchschwung zum
 * Ziel, der Kopf bleibt beim Ball, beide Flossen greifen den Schläger, und
 * der Griff wandert auf einem Bogen um die Schultern. Der Tafelrunde-Clip
 * `schlag` (ein Hieb) läuft dafür nicht mehr; er passte nicht zum Golf.
 *
 * Aufstellung: Der Ursprung der Gruppe ist der Ball. Lokal zeigt +X in
 * Schussrichtung; der Pinguin steht seitlich daneben (−Z) und schaut auf
 * den Ball (+Z). Der Schläger schwingt um die Blickachse, sein Kopf läuft
 * also genau entlang der Schussrichtung.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Group,
  LoopRepeat,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { BALL_R } from '../physik';
import type { Zielwissen } from './Buehne';
import { BILDER, entsorgeModell, halteGeladen } from './stoffe';

const PLATZHALTER = '/3d/penguin_base.glb';
const MODELL = `${BILDER}/modelle/golf-pinguin.glb`;
/** So groß steht der Golfer da, in Einheiten; der Ball hat 0,64 Durchmesser. */
const GROESSE = 1.5;
/** Höhe des gelieferten Modells (riggen.py normiert auf 1,8). */
const MODELL_HOCH = 1.8;
/** Seitlicher Abstand zum Ball. */
const ABSTAND = 0.95;
/** Länge des Schlägers vom Griff bis zum Kopf. */
const SCHAFT = 1.1;
/** So weit vor dem Ball (zum Pinguin hin) sitzt der Griff, und wie hoch. */
const GRIFF_VOR = 0.42;
const GRIFF_H = Math.sqrt(SCHAFT * SCHAFT - GRIFF_VOR * GRIFF_VOR) + 0.02;
/**
 * Der ganze Schläger steht ein Stück HINTER dem Ball (gegen die
 * Schussrichtung), der Kopf sitzt mittig am Schaft. Vorher hing der Schaft
 * über der Ballmitte und der Kopf schwebte lose daneben.
 */
const HINTER_BALL = BALL_R + 0.07;
/** So lange dauert der Durchschwung, in Millisekunden. */
const SCHWUNG_MS = 260;
/** Wo der Griff in Ruhe sitzt — vom Pinguin aus (er steht bei z = 0). */
const GRIFF_RUHE = new Vector3(-HINTER_BALL, GRIFF_H, ABSTAND - GRIFF_VOR);
/** Schulterhöhe des Modells (Hüfte 0,468 + Rücken 0,378 + Flossenansatz 0,072), in Bühneneinheiten. */
const SCHULTER = new Vector3(0, ((0.468 + 0.378 + 0.072) * GROESSE) / MODELL_HOCH, 0);
/** Der Schlägerausschlag in Ruhe; Pose und Bogen rechnen davon aus. */
const RUHE = 0.1;
/** Welchen Teil des Ausschlags die Arme tragen (der Rest ist das Handgelenk). */
const ARM_ANTEIL = 0.55;
/** Wie weit Oberkörper und Hüfte je Bogenmaß Ausschlag mitdrehen; der Kopf hält dagegen. */
const DREH_RUECKEN = 0.38;
const DREH_HUEFTE = 0.16;
const DREH_KOPF = -0.75;
/** Wie weit die Flossen zum Griff drehen (1 = ganz). */
const FLOSSE_ZUM_GRIFF = 0.4;

const ACHSE_Y = new Vector3(0, 1, 0);
const ACHSE_Z = new Vector3(0, 0, 1);

/** Die Knochen, die der Schwung bewegt. GLTFLoader streicht den Punkt aus „flipper.R". */
export interface Knochen {
  huefte: Object3D | null;
  ruecken: Object3D | null;
  kopf: Object3D | null;
  flossen: Object3D[];
  /**
   * Die Drehung jedes bewegten Knochens VOR der Schwungpose des letzten
   * Bilds. Der Mischer von three schreibt einen Knochen nämlich nur, wenn
   * sich sein Clip-Wert gegenüber dem letzten Bild ändert
   * (`PropertyMixer.apply`) — hält der Stand-Clip Hüfte oder Rücken still,
   * bleibt die Pose des Vorbilds liegen, und `schwinge` rechnet die nächste
   * obendrauf. Beim Aufladen drehte sich der Pinguin so immer weiter um sich
   * selbst und ließ den Schläger los (Robin, 29.11.2026). Darum setzt
   * `ruhelage` vor dem Mischer zurück, was `schwinge` verdreht hat.
   */
  vorher: Map<Object3D, Quaternion>;
}

export function knochenVon(figur: Object3D): Knochen {
  const finde = (...namen: string[]): Object3D | null => {
    for (const n of namen) {
      const o = figur.getObjectByName(n);
      if (o) return o;
    }
    return null;
  };
  const flossen = [finde('flipperR', 'flipper.R'), finde('flipperL', 'flipper.L')].filter(
    (o): o is Object3D => o !== null,
  );
  return { huefte: finde('hips'), ruecken: finde('spine'), kopf: finde('head'), flossen, vorher: new Map() };
}

/** Holt die Knochen auf den Stand vor der letzten Schwungpose zurück — vor `mixer.update` aufrufen. */
export function ruhelage(k: Knochen): void {
  for (const [knochen, q] of k.vorher) knochen.quaternion.copy(q);
}

function merke(k: Knochen, knochen: Object3D | null): void {
  if (!knochen) return;
  const q = k.vorher.get(knochen);
  if (q) q.copy(knochen.quaternion);
  else k.vorher.set(knochen, knochen.quaternion.clone());
}

/** Wiederverwendet je Bild — ein `new` im Bildtakt füttert nur den Müllsammler. */
const tmp = {
  q: new Quaternion(),
  qEltern: new Quaternion(),
  ziel: new Vector3(),
  ansatz: new Vector3(),
  richtung: new Vector3(),
  jetzt: new Vector3(),
};

/**
 * Legt die Schwungpose über das, was der Mischer gerade gesetzt hat.
 * `bogen` ist der Ausschlag gegen die Ruhe: negativ beim Ausholen, positiv im
 * Durchschwung. `griffWelt` ist der Griff in Weltkoordinaten — dorthin
 * zeigen beide Flossen.
 */
export function schwinge(k: Knochen, bogen: number, griffWelt: Vector3): void {
  merke(k, k.huefte);
  merke(k, k.ruecken);
  merke(k, k.kopf);
  for (const flosse of k.flossen) merke(k, flosse);
  // Drehen um die senkrechte Achse des Modells. Hüfte und Rücken haben in
  // Ruhe keine eigene Drehung, ihre Achsen sind also die des Modells:
  // +Z schaut zum Ball, ein positiver Winkel dreht zum Ziel (+X).
  k.huefte?.quaternion.premultiply(tmp.q.setFromAxisAngle(ACHSE_Y, bogen * DREH_HUEFTE));
  k.ruecken?.quaternion.premultiply(tmp.q.setFromAxisAngle(ACHSE_Y, bogen * DREH_RUECKEN));
  k.kopf?.quaternion.premultiply(tmp.q.setFromAxisAngle(ACHSE_Y, bogen * DREH_RUECKEN * DREH_KOPF));
  for (const flosse of k.flossen) {
    const eltern = flosse.parent;
    if (!eltern) continue;
    eltern.updateWorldMatrix(true, false);
    flosse.getWorldPosition(tmp.ansatz);
    // Richtung zum Griff, in den Raum des Rückens geholt.
    tmp.richtung.subVectors(griffWelt, tmp.ansatz);
    if (tmp.richtung.lengthSq() < 1e-6) continue;
    eltern.getWorldQuaternion(tmp.qEltern).invert();
    tmp.richtung.applyQuaternion(tmp.qEltern).normalize();
    // Ein Knochen zeigt entlang seiner +Y-Achse.
    tmp.jetzt.copy(ACHSE_Y).applyQuaternion(flosse.quaternion);
    // Nur ein Teil des Wegs: Ganz zum Griff gedreht, lagen die Flossen beim
    // Ausholen quer übers Gesicht (der Griff steigt dabei über den Kopf).
    tmp.q.setFromUnitVectors(tmp.jetzt, tmp.richtung);
    tmp.qEltern.identity().slerp(tmp.q, FLOSSE_ZUM_GRIFF);
    flosse.quaternion.premultiply(tmp.qEltern);
  }
}

/** Die Schiebermütze in Spielerfarbe, auf dem Platzhalter und auf der Figur aus Grundkörpern. */
function Muetze({ farbe }: { farbe: string }): React.JSX.Element {
  return (
    <group position={[0, GROESSE * 0.99, 0.02]} rotation-x={-0.12}>
      <mesh scale={[1, 0.34, 1.08]} castShadow>
        <sphereGeometry args={[0.44, 20, 14]} />
        <meshStandardMaterial color={farbe} roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.06, 0.4]} scale={[1, 0.16, 0.75]}>
        <sphereGeometry args={[0.34, 16, 10]} />
        <meshStandardMaterial color={farbe} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.15, 0]}>
        <sphereGeometry args={[0.07, 10, 8]} />
        <meshStandardMaterial color="#f3e9cf" roughness={0.7} />
      </mesh>
    </group>
  );
}

/**
 * Der letzte Rückfall: ein Pinguin aus Grundkörpern, falls auch
 * `penguin_base.glb` nicht kommt. Ein Golfer steht immer am Ball — ein leerer
 * Platz neben dem Ball sähe nach Fehler aus.
 */
function Grundpinguin(): React.JSX.Element {
  return (
    <group>
      <mesh position={[0, GROESSE * 0.42, 0]} scale={[1, 1.25, 0.92]} castShadow>
        <sphereGeometry args={[GROESSE * 0.3, 18, 14]} />
        <meshStandardMaterial color="#20232b" roughness={0.7} />
      </mesh>
      {/* Der weiße Bauch schaut zum Ball (+Z). */}
      <mesh position={[0, GROESSE * 0.4, GROESSE * 0.12]} scale={[0.82, 1.1, 0.6]}>
        <sphereGeometry args={[GROESSE * 0.27, 16, 12]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.8} />
      </mesh>
      <mesh position={[0, GROESSE * 0.84, 0]} castShadow>
        <sphereGeometry args={[GROESSE * 0.19, 16, 12]} />
        <meshStandardMaterial color="#20232b" roughness={0.7} />
      </mesh>
      <mesh position={[0, GROESSE * 0.82, GROESSE * 0.2]} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.07, 0.2, 10]} />
        <meshStandardMaterial color="#f0a030" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Der Platzhalter: das Avatar-Modell ohne Skelett (oder die Figur aus Grundkörpern), dazu eine Schiebermütze in Spielerfarbe. */
function Platzhalter({ figur, farbe }: { figur: Object3D | null; farbe: string }): React.JSX.Element {
  return (
    <>
      {figur ? <primitive object={figur} scale={GROESSE} /> : <Grundpinguin />}
      <Muetze farbe={farbe} />
    </>
  );
}

interface Geladen {
  figur: Object3D;
  clips: AnimationClip[];
}

/**
 * Was der Golfer zum Stehen braucht. Geladen wird es EINMAL je Leinwand
 * (`useGolfFiguren` im Kern der Bühne), nicht je Loch: Die Szene wird je
 * Loch neu gebaut, und bis zum 29.11.2026 lud der Pinguin dabei sein Modell
 * jedes Mal neu und gab das alte nie frei — Geometrien, Materialien,
 * Texturen und Knochentextur sammelten sich über die Löcher an.
 */
export interface Golffiguren {
  /** Das Modell mit Skelett; `null`, solange (oder falls) es fehlt. */
  modell: Geladen | null;
  /** `penguin_base.glb` für die Zwischenzeit; `null`, solange (oder falls) es fehlt — dann steht die Figur aus Grundkörpern. */
  platzhalter: Object3D | null;
}

function ladeGltf(url: string): Promise<GLTF | null> {
  return new Promise((fertig) => {
    new GLTFLoader().load(
      url,
      (gltf) => fertig(gltf),
      undefined,
      // Fehlt die Datei, ist das kein Fehler: Dann steht der Rückfall.
      () => fertig(null),
    );
  });
}

/**
 * Lädt beide Figuren in einem Effekt — nicht über `useGLTF`: Der Hook wirft,
 * wenn der Abruf scheitert, und keine Suspense fängt einen Fehler; die ganze
 * Bühne wäre an einer fehlenden Platzhalterdatei zerbrochen (CLAUDE.md, „In
 * `<Canvas>` nichts laden, was anhalten kann"). Beim Abbau wird beides
 * freigegeben, auch was erst danach ankommt.
 */
export function useGolfFiguren(): Golffiguren {
  const [modell, setModell] = useState<Geladen | null>(null);
  const [platzhalter, setPlatzhalter] = useState<Object3D | null>(null);
  useEffect(() => {
    const abbauModell = halteGeladen(
      ladeGltf(MODELL).then((gltf) => {
        if (!gltf) return null;
        gltf.scene.traverse((o) => {
          if (o instanceof Mesh) {
            o.castShadow = true;
            // Ein Netz mit Skelett bewegt sich aus seiner Ruhehülle heraus und würde sonst am Bildrand weggeschnitten.
            o.frustumCulled = false;
          }
        });
        return { figur: gltf.scene, clips: gltf.animations };
      }),
      setModell,
      (m) => entsorgeModell(m.figur),
    );
    const abbauPlatzhalter = halteGeladen(
      ladeGltf(PLATZHALTER).then((gltf) => {
        if (!gltf) return null;
        gltf.scene.traverse((o) => {
          if (o instanceof Mesh) o.castShadow = true;
        });
        return gltf.scene;
      }),
      setPlatzhalter,
      entsorgeModell,
    );
    return () => {
      abbauModell();
      abbauPlatzhalter();
      setModell(null);
      setPlatzhalter(null);
    };
  }, []);
  return useMemo(() => ({ modell, platzhalter }), [modell, platzhalter]);
}

export function GolfPinguin({
  ziel,
  farbe,
  figuren,
}: {
  ziel: React.MutableRefObject<Zielwissen>;
  farbe: string;
  /** Die Figuren des Kerns (`useGolfFiguren`) — sie überdauern den Lochwechsel, der Pinguin nicht. */
  figuren: Golffiguren;
}): React.JSX.Element {
  const dreh = useRef<Group>(null);
  const leib = useRef<Group>(null);
  const schlaeger = useRef<Group>(null);
  const { modell } = figuren;

  const spiel = useMemo(() => {
    if (!modell) return null;
    const mixer = new AnimationMixer(modell.figur);
    const clip = (name: string): AnimationAction | null => {
      const c = modell.clips.find((k) => k.name === name);
      return c ? mixer.clipAction(c) : null;
    };
    const stand = clip('stand');
    stand?.setLoop(LoopRepeat, Infinity).play();
    return { mixer, stand, knochen: knochenVon(modell.figur) };
  }, [modell]);
  useEffect(
    () => () => {
      if (!spiel || !modell) return;
      spiel.mixer.stopAllAction();
      // Die Figur lebt im Kern weiter; der Mischer der nächsten Szene soll keine alten Bindungen an ihr vorfinden.
      spiel.mixer.uncacheRoot(modell.figur);
    },
    [spiel, modell],
  );

  useFrame(({ clock }, delta) => {
    const wissen = ziel.current;
    if (dreh.current) dreh.current.rotation.y = -wissen.winkel;
    const seit = wissen.schlagUm > 0 ? performance.now() - wissen.schlagUm : Infinity;

    if (spiel) {
      ruhelage(spiel.knochen);
      spiel.mixer.update(Math.min(delta, 0.1));
    }

    // Schläger: beim Ziehen zurück, beim Schlag nach vorn durch, dann auspendeln.
    let ausschlag = RUHE;
    if (seit < SCHWUNG_MS) {
      const t = seit / SCHWUNG_MS;
      ausschlag = -1.25 + (1.25 + 1.35) * (1 - (1 - t) * (1 - t));
    } else if (seit < SCHWUNG_MS + 700) {
      const t = (seit - SCHWUNG_MS) / 700;
      ausschlag = 1.35 * (1 - t) + RUHE * t;
    } else if (wissen.zieht) {
      ausschlag = RUHE - wissen.kraft * 1.35;
    }
    const bogen = ausschlag - RUHE;
    const griff = schlaeger.current;
    if (griff) {
      // Die Arme tragen einen Teil des Bogens: Der Griff wandert um die
      // Schultern, der Rest ist das Abknicken am Griff.
      tmp.ziel.subVectors(GRIFF_RUHE, SCHULTER).applyAxisAngle(ACHSE_Z, bogen * ARM_ANTEIL).add(SCHULTER);
      griff.position.copy(tmp.ziel);
      griff.rotation.z = ausschlag;
      if (spiel) {
        griff.updateWorldMatrix(true, false);
        griff.getWorldPosition(tmp.ziel);
        schwinge(spiel.knochen, bogen, tmp.ziel);
      }
    }

    // Körper: lehnt sich beim Ausholen zurück. Das Wippen im Stand macht beim
    // Modell mit Skelett der Clip, beim Platzhalter die Gruppe.
    if (leib.current) {
      const t = clock.elapsedTime;
      leib.current.position.y = modell ? 0 : Math.abs(Math.sin(t * 2.2)) * 0.03;
      leib.current.rotation.z = wissen.zieht ? -wissen.kraft * 0.18 : seit < SCHWUNG_MS + 300 ? 0.12 : 0;
    }
  });

  return (
    <group ref={dreh}>
      <group position={[0, 0, -ABSTAND]}>
        <group ref={leib}>
          {modell ? (
            <primitive object={modell.figur} scale={GROESSE / MODELL_HOCH} />
          ) : (
            <Platzhalter figur={figuren.platzhalter} farbe={farbe} />
          )}
        </group>
        {/* Der Griff sitzt vor dem Bauch, der Schaft neigt sich zum Ball hin.
            Geschwungen wird die äußere Gruppe, die Neigung steckt in der inneren. */}
        <group ref={schlaeger} position={GRIFF_RUHE.toArray()}>
          <group rotation-x={-Math.asin(GRIFF_VOR / SCHAFT)}>
            <mesh position={[0, -SCHAFT / 2, 0]} castShadow>
              <cylinderGeometry args={[0.03, 0.03, SCHAFT, 8]} />
              <meshStandardMaterial color="#d9d4c7" roughness={0.4} metalness={0.4} />
            </mesh>
            {/* Der Griff trägt die Spielerfarbe: Daran erkennt man den eigenen Golfer. */}
            <mesh position={[0, -0.12, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.32, 8]} />
              <meshStandardMaterial color={farbe} roughness={0.8} />
            </mesh>
            <mesh position={[0, -SCHAFT + 0.09, 0]}>
              <boxGeometry args={[0.1, 0.18, 0.36]} />
              <meshStandardMaterial color="#e2b25a" roughness={0.35} metalness={0.55} emissive="#6b4a12" emissiveIntensity={0.5} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

