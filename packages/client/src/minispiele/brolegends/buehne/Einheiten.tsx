/**
 * BroLegends, Bühne: alles, was kämpft — Champions, Vasallen, Monster, Türme,
 * Nexus und die Lebensbalken darüber. Jede Gruppe liest die Welt im
 * `useFrame` und stellt ihre Körper; React rendert hier nie im Takt.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, type Group, type InstancedMesh, type Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as klonMitSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { CHAMPION, champion } from '../kern/champions';
import { E, type Einheit, type Held, type Welt } from '../kern/welt';
import { TEAMFARBE } from '../zielhilfe';
import { type Gang, Giraffe, Krabbe, Panda } from './Figuren';
import { flughoehe } from './huepfer';
import { zeige } from './sichtbar';
import { zauberbild } from './zauberbilder';

type WeltRef = React.RefObject<Welt>;

/** Skins, zu denen es ein leichtes 3D-Modell gibt (die Fahrer des Kartrennens, Tom: „Skins von Mario Kart übernehmen“). */
const SKINS = ['basis', 'lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'];
export const skinDatei = (figur: string): string => `/kart/fahrer/${SKINS.includes(figur) ? figur : 'basis'}.glb`;

/** Ein GLB laden; `null`, bis es da ist oder wenn es fehlt (dann zeichnet der Aufrufer Grundkörper). */
export function useGlb(url: string): Object3D | null {
  const [szene, setSzene] = useState<Object3D | null>(null);
  useEffect(() => {
    let weg = false;
    new GLTFLoader().load(
      url,
      (g) => {
        if (!weg) setSzene(g.scene);
      },
      undefined,
      () => undefined,
    );
    return () => {
      weg = true;
    };
  }, [url]);
  return szene;
}

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const hilfQ = new Quaternion();

function winkelZu(von: number, nach: number, t: number): number {
  let d = nach - von;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return von + d * Math.min(1, t);
}

// ---------------------------------------------------------------------------
// Champions
// ---------------------------------------------------------------------------

/** Der Pinguin ist im Modell 1,8 m hoch; von schräg oben braucht er mehr, um neben Turm und Yeti zu bestehen. */
const GROESSE = 1.7;
/** So lange fliegt der Panda beim Bambussprung (die Regie in Zauber.tsx zeigt den Einschlag genauso spät). */
const SPRUNG_DAUER = 0.3;
/** Wie stark der Körper beim Laufen von Fuß zu Fuß kippt und wie schnell die Schritte kommen — je Champion. */
const WACKELN = [0.13, 0.09, 0.025, 0.05];
const SCHRITTTEMPO = [11, 9, 8, 17];

interface Knochen {
  teile: Object3D[];
  ruhe: Quaternion[];
}

/** Der Körper des Pinguins: der Skin aus der Lobby (Tom, 08.12.2026: „der Charakter ist ab jetzt der, den man aus
 *  der Lobby wählt"), ohne Rüstung darüber. Das Team zeigen Ring und Lebensbalken. */
function Pinguinkoerper({ welt, sitz, gang }: { welt: WeltRef; sitz: number; gang: React.RefObject<Gang> }): React.JSX.Element {
  const figurName = welt.current.helden[sitz]!.figur;
  const vorlage = useGlb(skinDatei(figurName));
  const figur = useMemo(() => (vorlage ? klonMitSkelett(vorlage) : null), [vorlage]);
  const knochen = useMemo<Knochen | null>(() => {
    if (!figur) return null;
    // Der Lader macht aus „leg.L“ den Namen „legL“; beide Schreibweisen probieren.
    const n = (...namen: string[]): Object3D | undefined => namen.map((x) => figur.getObjectByName(x)).find(Boolean);
    const teile = [n('rumpf'), n('flosse_l'), n('flosse_r'), n('legL', 'leg.L'), n('legR', 'leg.R'), n('kopf')];
    if (teile.some((t) => !t)) return null;
    return { teile: teile as Object3D[], ruhe: (teile as Object3D[]).map((t) => t.quaternion.clone()) };
  }, [figur]);
  useFrame(() => {
    if (!knochen) return;
    const { schritt, hieb } = gang.current;
    const [, fl, fr, bl, br] = knochen.teile;
    const stelle = (o: Object3D, i: number, achse: Vector3, w: number): void => {
      o.quaternion.copy(knochen.ruhe[i]!).multiply(hilfQ.setFromAxisAngle(achse, w));
    };
    stelle(fl!, 1, Z, -hieb * 1.5 - schritt * 0.25);
    stelle(fr!, 2, Z, hieb * 1.5 - schritt * 0.25);
    stelle(bl!, 3, X, schritt * 0.55);
    stelle(br!, 4, X, -schritt * 0.55);
  });
  return figur ? (
    <primitive object={figur} />
  ) : (
    <>
      <mesh position={[0, 0.8, 0]} scale={[0.75, 1, 0.75]}>
        <sphereGeometry args={[0.6, 20, 16]} />
        <meshStandardMaterial color="#25304a" />
      </mesh>
      <mesh position={[0, 0.75, 0.2]} scale={[0.5, 0.8, 0.5]}>
        <sphereGeometry args={[0.6, 20, 16]} />
        <meshStandardMaterial color="#f6f2e8" />
      </mesh>
    </>
  );
}

/** Ein Champion auf der Bühne: Ort, Blick, Größe und alles, was um ihn schwebt. Den Körper zeichnet je Champion ein
 *  eigenes Stück — der Pinguin sein Modell, Panda, Giraffe und Krabbe ihre Grundkörper (Figuren.tsx). */
function Figur({ welt, sitz, ich }: { welt: WeltRef; sitz: number; ich: number }): React.JSX.Element {
  // Welcher Champion hier steht, entscheidet sich erst auf dem Startblatt (und online erst mit „bereit“) — die Bühne
  // steht da schon. Deshalb schaut jedes Bild nach und tauscht den Körper, sobald die Welt einen anderen meldet.
  const [art, setArt] = useState(() => welt.current.helden[sitz]!.champion);
  const gruppe = useRef<Group>(null);
  const luft = useRef<Group>(null);
  const koerper = useRef<Group>(null);
  const eis = useRef<Mesh>(null);
  const schild = useRef<Mesh>(null);
  const krone = useRef<Group>(null);
  const kreis = useRef<Mesh>(null);
  const spiegel = useRef<Group>(null);
  const scholle = useRef<Mesh>(null);
  const gang = useRef<Gang>({ schritt: 0, phase: 0, hieb: 0, atem: sitz * 1.7, eile: false });
  /** Bambussprung: wann er losging und wo die Figur da stand. */
  const sprung = useRef({ ab: -9, x: 0, z: 0 });
  const stand = useRef({ x: 0, z: 0 });
  const gelesen = useRef<number | null>(null);
  const farbe = TEAMFARBE[(sitz % 2) as 0 | 1];

  useFrame((s, dt) => {
    const w = welt.current;
    const h: Held = w.helden[sitz]!;
    if (h.champion !== art) setArt(h.champion);
    const g = gruppe.current;
    const l = luft.current;
    const k = koerper.current;
    if (!g || !l || !k) return;
    const jetzt = s.clock.elapsedTime;
    // Der Kern setzt den Panda beim Bambussprung sofort ans Ziel. Damit er im Bild springt statt zu verschwinden und
    // wieder aufzutauchen, merkt sich die Figur den Absprung und fliegt den Bogen nach. (Was schon vor dem ersten
    // Bild gemeldet war, ist alt und zählt nicht.)
    if (gelesen.current === null) gelesen.current = w.ereignisse.reduce((m, e) => Math.max(m, e.nr), 0);
    for (const e of w.ereignisse) {
      if (e.nr <= gelesen.current) continue;
      gelesen.current = e.nr;
      if (e.art === E.sprung && e.a === sitz) sprung.current = { ab: jetzt, x: stand.current.x, z: stand.current.z };
    }
    // Gegner außer Sicht (hinter Felsen, im Busch) zeichnet die Bühne nicht.
    g.visible = !h.tot && zeige(w, h);
    const flug = (jetzt - sprung.current.ab) / SPRUNG_DAUER;
    const springt = g.visible && flug >= 0 && flug < 1;
    if (!springt) {
      stand.current.x = h.x;
      stand.current.z = h.z;
    }
    if (!g.visible) return;
    const x = springt ? sprung.current.x + (h.x - sprung.current.x) * flug : h.x;
    const z = springt ? sprung.current.z + (h.z - sprung.current.z) * flug : h.z;
    g.position.set(x, 0, z);
    // Ring und Schatten bleiben am Boden; nur der Körper hebt ab — beim Sprung und wenn ihn ein Stampfer hochwirft.
    l.position.y = flughoehe(h.id, jetzt) + (springt ? Math.sin(flug * Math.PI) * 3.2 : 0);
    g.rotation.y = winkelZu(g.rotation.y, h.rich, dt * 14);

    const typ = champion(art);
    const hoch = typ.hoehe / 3.9;
    const rutscht = h.rutschUhr > 0;
    const eilt = h.eile > 0;
    const gg = gang.current;
    if (h.bewegt && !rutscht) gg.phase += dt * (SCHRITTTEMPO[art] ?? 11) * (eilt ? 1.5 : 1);
    gg.schritt = h.bewegt && !rutscht ? Math.sin(gg.phase) : 0;
    gg.hieb = h.schlag > 0 ? Math.sin((1 - h.schlag / 0.25) * Math.PI) : 0;
    gg.eile = eilt;
    // Im Stand atmet er: ein leichtes Wippen, damit niemand wie eine Statue dasteht.
    gg.atem += dt * 2.6;
    const schritt = gg.schritt;
    const gross = (art === CHAMPION.pinguin ? GROESSE : 1) * (h.kaiserUhr > 0 ? 1.35 : 1);
    k.scale.setScalar(k.scale.x + (gross - k.scale.x) * Math.min(1, dt * 8));
    // Watscheln: der ganze Körper kippt von Fuß zu Fuß und hüpft dabei ein wenig.
    k.rotation.z = schritt * (WACKELN[art] ?? 0.1);
    const ruhe = h.bewegt || h.betaeubt > 0 ? 0 : Math.sin(gg.atem);
    k.position.y = Math.abs(schritt) * 0.09 + (rutscht ? 0.25 : 0) + ruhe * 0.035;
    k.scale.y *= 1 + ruhe * 0.018;
    // Pinguin und Panda lehnen sich beim Ausholen zurück; Giraffe und Krabbe schlagen mit Hals und Schere.
    const lehnt = art === CHAMPION.pinguin || art === CHAMPION.panda;
    k.rotation.x = rutscht ? 1.35 : lehnt && h.schlag > 0 ? -0.18 * (h.schlag / 0.25) : 0;
    // Der Eisblock nur, wenn er wirklich eingefroren ist (Frostschock); sonst kreisen Sterne um den Kopf (Zauber.tsx).
    if (eis.current) {
      eis.current.visible = h.betaeubt > 0 && h.gefroren > 0;
      const breit = art === CHAMPION.krabbe ? 2 : 1.5;
      eis.current.scale.set(breit, 2.3 * hoch, breit);
      eis.current.position.y = 1.7 * hoch;
    }
    if (schild.current) {
      schild.current.visible = h.schild > 0;
      schild.current.scale.y = Math.max(1, hoch);
      schild.current.position.y = 1.4 * Math.max(1, hoch);
    }
    if (spiegel.current) {
      spiegel.current.visible = h.bann > 0;
      spiegel.current.rotation.y += dt * 2.6;
      spiegel.current.scale.y = hoch;
      // Die Scherben kippeln, jede in ihrem Takt: So blitzt immer eine andere auf.
      spiegel.current.children.forEach((k, j) => {
        k.rotation.z = Math.sin(gg.atem * 2.2 + j * 1.3) * 0.35;
      });
    }
    if (scholle.current) scholle.current.visible = h.wurzel > 0 && h.betaeubt <= 0;
    if (krone.current) {
      // Die Krone gehört dem Kaiserpinguin; der Riesenpanda wächst nur (und steht im selben goldenen Kreis).
      krone.current.visible = h.kaiserUhr > 0 && art === CHAMPION.pinguin;
      krone.current.rotation.y += dt * 2;
      krone.current.position.y = 5.3 + Math.sin(gg.atem * 1.6) * 0.12;
    }
    if (kreis.current) {
      kreis.current.visible = h.kaiserUhr > 0;
      kreis.current.rotation.z += dt * 0.9;
    }
  });

  return (
    <group ref={gruppe}>
      {/* Teamring: der eigene dicker, damit man sich im Gewühl wiederfindet. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
        <ringGeometry args={[sitz === ich ? 1.15 : 1.3, 1.6, 40]} />
        <meshBasicMaterial color={farbe} transparent opacity={sitz === ich ? 0.95 : 0.75} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
        <circleGeometry args={[1.15, 24]} />
        <meshBasicMaterial color="#0b1a2a" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <group ref={luft}>
        <group ref={koerper}>
          {art === CHAMPION.panda ? <Panda gang={gang} /> : art === CHAMPION.giraffe ? <Giraffe gang={gang} /> : art === CHAMPION.krabbe ? <Krabbe gang={gang} /> : <Pinguinkoerper welt={welt} sitz={sitz} gang={gang} />}
        </group>
        {/* Eingefroren: ein kantiger Eiskristall um die ganze Figur. */}
        <mesh ref={eis} position-y={1.7} scale={[1.5, 2.3, 1.5]} rotation-y={0.4} visible={false}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#cfeeff" emissive="#3f86ff" emissiveIntensity={0.35} transparent opacity={0.55} roughness={0.05} metalness={0.2} flatShading depthWrite={false} />
        </mesh>
        <mesh ref={schild} position-y={1.4} visible={false}>
          <sphereGeometry args={[1.9, 24, 16]} />
          <meshBasicMaterial color="#ffe27a" transparent opacity={0.22} depthWrite={false} />
        </mesh>
        {/* Spiegeleis und Krabbenpanzer: ein kantiger Panzer, an dem die nächste Fähigkeit abprallt. */}
        <group ref={spiegel} visible={false}>
          {Array.from({ length: 8 }, (_, j) => {
            const w = (j / 8) * Math.PI * 2;
            return (
              <mesh key={j} position={[Math.sin(w) * 1.9, 1.1 + (j % 3) * 0.75, Math.cos(w) * 1.9]} rotation-y={w}>
                <circleGeometry args={[0.62, 6]} />
                <meshStandardMaterial color="#f4fbff" emissive="#9fdcff" emissiveIntensity={0.8} transparent opacity={0.72} roughness={0.02} metalness={0.6} side={2} flatShading depthWrite={false} />
              </mesh>
            );
          })}
        </group>
        {/* Kaiserpinguin: eine Krone mit Zacken und Kugeln. */}
        <group ref={krone} position-y={5.3} visible={false}>
          <mesh>
            <cylinderGeometry args={[0.62, 0.52, 0.34, 10, 1, true]} />
            <meshStandardMaterial color="#ffd23f" emissive="#c8860b" emissiveIntensity={0.7} metalness={0.5} roughness={0.25} side={2} />
          </mesh>
          {Array.from({ length: 5 }, (_, j) => {
            const w = (j / 5) * Math.PI * 2;
            return (
              <group key={j} position={[Math.sin(w) * 0.58, 0.36, Math.cos(w) * 0.58]}>
                <mesh>
                  <coneGeometry args={[0.15, 0.5, 4]} />
                  <meshStandardMaterial color="#ffd23f" emissive="#c8860b" emissiveIntensity={0.7} metalness={0.5} roughness={0.25} flatShading />
                </mesh>
                <mesh position-y={0.3}>
                  <sphereGeometry args={[0.09, 8, 6]} />
                  <meshStandardMaterial color={j % 2 === 0 ? '#ff4d6d' : '#4dc3ff'} emissive={j % 2 === 0 ? '#ff4d6d' : '#4dc3ff'} emissiveIntensity={0.8} />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>
      {/* Festgefroren: Eis um die Füße. */}
      <mesh ref={scholle} position-y={0.35} visible={false}>
        <cylinderGeometry args={[1.05, 1.35, 0.7, 7]} />
        <meshStandardMaterial color="#bfe9ff" transparent opacity={0.75} flatShading roughness={0.1} />
      </mesh>
      {/* Kaiserpinguin und Riesenpanda: ein goldener Kreis unter den Füßen. */}
      <mesh ref={kreis} rotation-x={-Math.PI / 2} position-y={0.08} scale={5.4} visible={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={zauberbild('kronenkreis')} color="#ffc83a" transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function Pinguine({ welt, ich }: { welt: WeltRef; ich: number }): React.JSX.Element {
  return (
    <>
      {welt.current.helden.map((h) => (
        <Figur key={h.sitz} welt={welt} sitz={h.sitz} ich={ich} />
      ))}
    </>
  );
}

// Die Vasallen stehen in buehne/Vasallen.tsx.

const stelle = new Object3D();

// ---------------------------------------------------------------------------
// Monster
// ---------------------------------------------------------------------------

function Robbe(): React.JSX.Element {
  return (
    <group>
      <mesh position={[0, 0.6, 0]} scale={[0.85, 0.7, 1.5]}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshLambertMaterial color="#8d99a6" />
      </mesh>
      <mesh position={[0, 0.95, 1.1]}>
        <sphereGeometry args={[0.55, 16, 12]} />
        <meshLambertMaterial color="#9aa6b3" />
      </mesh>
      <mesh position={[0, 0.85, 1.6]}>
        <sphereGeometry args={[0.16, 8, 6]} />
        <meshLambertMaterial color="#1c2530" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.85, 0.3, 0.3]} rotation={[0, 0, s * 0.5]} scale={[0.55, 0.12, 0.35]}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshLambertMaterial color="#77838f" />
        </mesh>
      ))}
    </group>
  );
}

function Yeti(): React.JSX.Element {
  return (
    <group>
      <mesh position={[0, 1.3, 0]} scale={[1.1, 1.3, 0.95]}>
        <sphereGeometry args={[1, 18, 14]} />
        <meshLambertMaterial color="#f7fbff" />
      </mesh>
      <mesh position={[0, 2.75, 0.1]}>
        <sphereGeometry args={[0.7, 16, 12]} />
        <meshLambertMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 2.7, 0.55]} scale={[0.75, 0.6, 0.4]}>
        <sphereGeometry args={[0.6, 12, 10]} />
        <meshLambertMaterial color="#7fb2d9" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 1.25, 1.5, 0.15]} rotation={[0, 0, s * 0.35]} scale={[0.42, 1, 0.42]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshLambertMaterial color="#eef5fb" />
          </mesh>
          <mesh position={[s * 0.2, 2.82, 0.72]}>
            <sphereGeometry args={[0.09, 8, 6]} />
            <meshBasicMaterial color="#10202e" />
          </mesh>
          <mesh position={[s * 0.45, 3.4, 0]} rotation={[0, 0, -s * 0.5]}>
            <coneGeometry args={[0.14, 0.5, 8]} />
            <meshLambertMaterial color="#c9d8e6" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Drache({ fluegel }: { fluegel: React.RefObject<(Group | null)[]> }): React.JSX.Element {
  const haut = '#5b46c9';
  const bauch = '#cfc2ff';
  const kamm = '#9ffcff';
  return (
    <group>
      {/* Rumpf, Hals und Kopf; darauf ein leuchtender Eiskamm, damit er auch von oben nach Drache aussieht. */}
      <mesh position={[0, 1.7, -0.3]} scale={[1.35, 1.1, 2.2]}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshStandardMaterial color={haut} roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.35, -0.2]} scale={[1.05, 0.9, 1.9]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color={bauch} roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.6, 1.7]} rotation={[-0.75, 0, 0]} scale={[0.6, 0.6, 1.4]}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshStandardMaterial color={haut} roughness={0.45} />
      </mesh>
      <mesh position={[0, 3.5, 2.8]} scale={[0.85, 0.65, 1.2]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#7a62e8" roughness={0.4} />
      </mesh>
      <mesh position={[0, 3.3, 3.8]} scale={[0.55, 0.4, 0.6]}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial color="#8d78f0" roughness={0.4} />
      </mesh>
      {[-2.2, -1.3, -0.4, 0.5].map((z, i) => (
        <mesh key={z} position={[0, 2.85 - i * 0.02, z]} rotation={[-0.5, 0, 0]}>
          <coneGeometry args={[0.28, 0.95, 4]} />
          <meshStandardMaterial color={kamm} emissive={kamm} emissiveIntensity={0.9} flatShading />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.45, 3.85, 3.2]}>
            <sphereGeometry args={[0.17, 8, 6]} />
            <meshBasicMaterial color={kamm} />
          </mesh>
          <mesh position={[s * 0.5, 4.25, 2.3]} rotation={[-0.7, 0, s * 0.3]}>
            <coneGeometry args={[0.18, 1.1, 6]} />
            <meshStandardMaterial color="#efe6ff" flatShading />
          </mesh>
          <group
            position={[s * 1.0, 2.5, -0.1]}
            ref={(g) => {
              if (fluegel.current) fluegel.current[s === -1 ? 0 : 1] = g;
            }}
          >
            {/* Flügel: eine große und eine kleine Schwinge, hell abgesetzt — von oben das Auffälligste am Drachen. */}
            <mesh position={[s * 2.3, 0, 0.2]} rotation={[Math.PI / 2, 0, s * 0.25]} scale={[1.25, 1, 1]}>
              <circleGeometry args={[2.3, 3, s === 1 ? -0.6 : Math.PI - 0.6, 1.2]} />
              <meshStandardMaterial color="#b3a1ff" side={2} roughness={0.7} />
            </mesh>
            <mesh position={[s * 1.6, 0.02, -0.9]} rotation={[Math.PI / 2, 0, s * 0.7]}>
              <circleGeometry args={[1.9, 3, s === 1 ? -0.6 : Math.PI - 0.6, 1.2]} />
              <meshStandardMaterial color="#8f7af2" side={2} roughness={0.7} />
            </mesh>
          </group>
        </group>
      ))}
      <mesh position={[0, 1.15, -3.0]} rotation={[1.4, 0, 0]}>
        <coneGeometry args={[0.6, 3.0, 10]} />
        <meshStandardMaterial color={haut} roughness={0.45} />
      </mesh>
    </group>
  );
}

export function Monsterschar({ welt }: { welt: WeltRef }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  const fluegel = useRef<(Group | null)[]>([]);
  useFrame((s, dt) => {
    welt.current.monster.forEach((m, i) => {
      const g = gruppen.current[i];
      if (!g) return;
      g.visible = !m.tot;
      if (m.tot) return;
      const stoss = m.schlag > 0 ? Math.sin((1 - m.schlag / 0.3) * Math.PI) * 0.8 : 0;
      g.position.set(m.x + Math.sin(m.rich) * stoss, (m.typ === 'drache' ? 0.5 + Math.sin(s.clock.elapsedTime * 2) * 0.25 : 0) + flughoehe(m.id, s.clock.elapsedTime), m.z + Math.cos(m.rich) * stoss);
      g.rotation.y = winkelZu(g.rotation.y, m.rich, dt * 8);
      const blitz = m.treffer > 0 ? 1.08 : 1;
      g.scale.setScalar(blitz);
    });
    const schlag = Math.sin(s.clock.elapsedTime * 5) * 0.5;
    if (fluegel.current[0]) fluegel.current[0].rotation.z = -schlag;
    if (fluegel.current[1]) fluegel.current[1].rotation.z = schlag;
  });
  return (
    <>
      {welt.current.monster.map((m, i) => (
        <group
          key={m.id}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
          visible={false}
        >
          <mesh rotation-x={-Math.PI / 2} position-y={0.05}>
            <circleGeometry args={[m.r + 0.3, 24]} />
            <meshBasicMaterial color="#0b1a2a" transparent opacity={0.25} depthWrite={false} />
          </mesh>
          {m.typ === 'robbe' ? <Robbe /> : m.typ === 'yeti' ? <Yeti /> : <Drache fluegel={fluegel} />}
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Türme und Nexus
// ---------------------------------------------------------------------------

function Truemmer({ r }: { r: number }): React.JSX.Element {
  return (
    <group>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.9) * r * 0.5, 0.25 + (i % 2) * 0.2, Math.sin(i * 1.9) * r * 0.5]} rotation={[i, i * 2, i * 0.7]}>
          <boxGeometry args={[0.9, 0.6, 0.7]} />
          <meshLambertMaterial color="#7d8792" />
        </mesh>
      ))}
    </group>
  );
}

export function Bauten({ welt }: { welt: WeltRef }): React.JSX.Element {
  const vorlage = useGlb('/kart/modelle/turm.glb');
  const tuerme = useMemo(() => welt.current.tuerme.map(() => (vorlage ? vorlage.clone(true) : null)), [vorlage, welt]);
  const heil = useRef<(Group | null)[]>([]);
  const kaputt = useRef<(Group | null)[]>([]);
  const kristall = useRef<(Mesh | null)[]>([]);
  const nexusHeil = useRef<(Group | null)[]>([]);
  const nexusKaputt = useRef<(Group | null)[]>([]);
  const stein = useRef<(Mesh | null)[]>([]);

  useFrame((s, dt) => {
    const w = welt.current;
    w.tuerme.forEach((t, i) => {
      if (heil.current[i]) heil.current[i]!.visible = !t.tot;
      if (kaputt.current[i]) kaputt.current[i]!.visible = t.tot;
      const k = kristall.current[i];
      if (k) k.scale.setScalar(1 + (t.schlag > 0 ? 0.6 * (t.schlag / 0.25) : 0) + (t.treffer > 0 ? 0.2 : 0));
    });
    w.nexus.forEach((n, i) => {
      if (nexusHeil.current[i]) nexusHeil.current[i]!.visible = !n.tot;
      if (nexusKaputt.current[i]) nexusKaputt.current[i]!.visible = n.tot;
      const k = stein.current[i];
      if (k) {
        k.rotation.y += dt * 0.8;
        k.position.y = 3.6 + Math.sin(s.clock.elapsedTime * 1.6 + i) * 0.25;
        const p = n.treffer > 0 ? 1.12 : 1;
        k.scale.set(p, 1.7 * p, p);
      }
    });
  });

  return (
    <>
      {welt.current.tuerme.map((t, i) => (
        <group key={t.id} position={[t.x, 0, t.z]}>
          <mesh rotation-x={-Math.PI / 2} position-y={0.05}>
            <ringGeometry args={[1.9, 2.3, 40]} />
            <meshBasicMaterial color={TEAMFARBE[t.team as 0 | 1]} transparent opacity={0.8} depthWrite={false} />
          </mesh>
          <group
            ref={(g) => {
              heil.current[i] = g;
            }}
          >
            {tuerme[i] ? (
              <primitive object={tuerme[i]!} scale={5.6} rotation-y={t.team === 0 ? 0 : Math.PI} />
            ) : (
              <mesh position-y={2.6}>
                <cylinderGeometry args={[1.2, 1.6, 5.2, 10]} />
                <meshLambertMaterial color="#aab4bf" />
              </mesh>
            )}
            <mesh
              position-y={6.3}
              ref={(m) => {
                kristall.current[i] = m;
              }}
            >
              <octahedronGeometry args={[0.55]} />
              <meshStandardMaterial color={TEAMFARBE[t.team as 0 | 1]} emissive={TEAMFARBE[t.team as 0 | 1]} emissiveIntensity={1.4} />
            </mesh>
          </group>
          <group
            visible={false}
            ref={(g) => {
              kaputt.current[i] = g;
            }}
          >
            <Truemmer r={1.6} />
          </group>
        </group>
      ))}
      {welt.current.nexus.map((n, i) => (
        <group key={n.id} position={[n.x, 0, n.z]}>
          {/* Sockel aus Eis mit Teamring; darüber schwebt der Kristall — hoch und schlank, damit er von oben nicht wie ein Würfel aussieht. */}
          <mesh position-y={0.3}>
            <cylinderGeometry args={[2.7, 3.0, 0.6, 24]} />
            <meshStandardMaterial color="#dff1ff" roughness={0.25} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position-y={0.62}>
            <ringGeometry args={[1.9, 2.6, 40]} />
            <meshBasicMaterial color={TEAMFARBE[i as 0 | 1]} transparent opacity={0.9} />
          </mesh>
          <group
            ref={(g) => {
              nexusHeil.current[i] = g;
            }}
          >
            {[0, 1, 2, 3].map((j) => (
              <mesh key={j} position={[Math.cos(j * 1.57 + 0.78) * 2.1, 1.1, Math.sin(j * 1.57 + 0.78) * 2.1]} rotation={[0.25 * Math.cos(j), j, 0.25 * Math.sin(j)]}>
                <coneGeometry args={[0.45, 1.9, 5]} />
                <meshStandardMaterial color="#bfe6ff" roughness={0.15} flatShading />
              </mesh>
            ))}
            <mesh
              position-y={3.6}
              scale={[1, 1.7, 1]}
              ref={(m) => {
                stein.current[i] = m;
              }}
            >
              <octahedronGeometry args={[1.45]} />
              <meshStandardMaterial color={TEAMFARBE[i as 0 | 1]} emissive={TEAMFARBE[i as 0 | 1]} emissiveIntensity={1.3} roughness={0.15} flatShading />
            </mesh>
          </group>
          <group
            visible={false}
            ref={(g) => {
              nexusKaputt.current[i] = g;
            }}
          >
            <Truemmer r={2.4} />
          </group>
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Lebensbalken
// ---------------------------------------------------------------------------

const BALKEN_MAX = 110;
const GRUEN = new Color('#3ddc84');
const ROT = new Color('#ff5a4a');
const GELB = new Color('#ffcf40');
const rechts = new Vector3();

/** Lebensbalken über allem, was Leben hat: grün die eigenen, rot die Gegner, gelb der Dschungel. */
export function Balken({ welt, ich }: { welt: WeltRef; ich: number }): React.JSX.Element {
  const hinten = useRef<InstancedMesh>(null);
  const vorn = useRef<InstancedMesh>(null);
  const kamera = useThree((s) => s.camera);
  useFrame((s) => {
    const jetzt = s.clock.elapsedTime;
    const a = hinten.current;
    const b = vorn.current;
    if (!a || !b) return;
    const w = welt.current;
    rechts.setFromMatrixColumn(kamera.matrixWorld, 0);
    let n = 0;
    const setze = (e: Einheit, breit: number, hoch: number, dick: number, immer: boolean): void => {
      if (e.tot || n >= BALKEN_MAX || (!immer && e.hp >= e.maxHp) || !zeige(w, e)) return;
      const f = Math.max(0, Math.min(1, e.hp / e.maxHp));
      stelle.quaternion.copy(kamera.quaternion);
      // Wen der Stampfer hochwirft, der nimmt seinen Balken mit.
      stelle.position.set(e.x, hoch + flughoehe(e.id, jetzt), e.z);
      stelle.scale.set(breit + 0.12, dick + 0.1, 1);
      stelle.updateMatrix();
      a.setMatrixAt(n, stelle.matrix);
      stelle.position.addScaledVector(rechts, -(breit * (1 - f)) / 2);
      stelle.position.y += 0.001;
      stelle.scale.set(Math.max(0.001, breit * f), dick, 1);
      stelle.updateMatrix();
      b.setMatrixAt(n, stelle.matrix);
      b.setColorAt(n, e.team === 2 ? GELB : e.team === ich % 2 ? GRUEN : ROT);
      n += 1;
    };
    // Der Balken hängt knapp über dem Kopf: je Champion anders hoch, gewachsen (Kaiser, Riesenpanda) noch höher.
    for (const h of w.helden) setze(h, 2.8, champion(h.champion).hoehe * (h.kaiserUhr > 0 ? 1.35 : 1) + 0.9, 0.34, true);
    for (const t of w.tuerme) setze(t, 3, 7.4, 0.3, true);
    for (const x of w.nexus) setze(x, 4.2, 7.6, 0.36, true);
    for (const m of w.monster) setze(m, m.typ === 'drache' ? 3.6 : 2, m.typ === 'drache' ? 6 : m.typ === 'yeti' ? 4.2 : 2.3, 0.26, true);
    for (const v of w.vasallen) setze(v, 1.1, v.typ === 'belagerer' ? 2.9 : 2.0, 0.16, true);
    for (const m of w.mauern) setze(m, 3, 6.2, 0.26, true);
    for (const p of w.posten) setze(p, 1.3, 3.1, 0.16, true);
    a.count = n;
    b.count = n;
    a.instanceMatrix.needsUpdate = true;
    b.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={hinten} args={[undefined, undefined, BALKEN_MAX]} frustumCulled={false} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#0c1622" transparent opacity={0.8} depthTest={false} />
      </instancedMesh>
      <instancedMesh ref={vorn} args={[undefined, undefined, BALKEN_MAX]} frustumCulled={false} renderOrder={11}>
        <planeGeometry args={[1, 1]} />
        {/* Auch „durchsichtig“: Sonst zeichnet three den Balken vor seinem Hintergrund, und der deckt ihn zu. */}
        <meshBasicMaterial transparent depthTest={false} />
      </instancedMesh>
    </>
  );
}
