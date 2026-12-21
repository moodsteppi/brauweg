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
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  Color,
  Euler,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type Sprite,
  Quaternion,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as klonMitSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { BILDER, useGemalt } from '../../golf/neu/stoffe';
import { type Kart, RETTUNG, stufe, winkelDiff } from '../physik';
import { type Teilwahl } from '../baukasten';
import { WIND_VOLL, type Rennen } from '../rennen';
import { imWasser } from '../strecke';
import { MASS } from './abend';
import { baueKart, bauSchluessel, teilDatei, HOLZ_AUSPUFF, HOLZ_SITZ, HOLZ_RAD, KART_DATEI, type Kartteile, LENK_ACHSE, ladeTeil, type Teilvorlagen, useTeilvorlagen } from './bausatz';
import { flammenStoff, stossen, Tempolinien, Trefferkranz, useEffektpools } from './Effekte';

/** Trick-Rolle: Höhe der Kartmitte über dem Fußpunkt und Hilfsobjekte, damit je Bild nichts neu entsteht. */
const TRICK_MITTE = 0.75;
const TRICK_VERSATZ = new Vector3();
const TRICK_DREH = new Euler();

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

/** Die Bros, die man tragen kann (Spind seit #701, drei weitere seit 07.12. abends); Bots fahren die Kauf-Skins. */
export const FAHRER_SKINS = ['basis', 'lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'] as const;
export type Skin = (typeof FAHRER_SKINS)[number];
const istSkin = (s: string): s is Skin => (FAHRER_SKINS as readonly string[]).includes(s);

/** Je Skin die geladene Figur; fehlt eine (noch), fährt der Standard-Bro, bis sie da ist. */
export type Figurvorlage = Partial<Record<Skin, Object3D>>;

/**
 * Der Fahrer: seit dem 07.12.2026 der Tripo-Bro aus der Lobby (Robin: Die
 * alten Figuren gibt es als Skin nicht mehr, „lös das mit den Bots“). Die
 * gerigten Lobby-Bros (`entwuerfe/pinguin3d/tripo/rig/<skin>`) sind mit
 * 400k Flächen und 4K-Texturen viel zu schwer für acht Karts; das Skript
 * `entwuerfe/kartrennen/bros/kart-bro.py` reduziert sie auf ~10.000 Flächen
 * mit einer 1024er-Farbtextur und benennt die Knochen so wie beim alten
 * Werkstatt-Pinguin (wurzel, rumpf, kopf, flosse_l, flosse_r). Deshalb greift
 * `bewegeFahrer` unverändert: Lenkung, Lehnen und Jubel kommen weiter allein
 * aus dem Kartzustand.
 */
const FAHRER_ORDNER = '/kart/fahrer';

export function useFigur(): Figurvorlage | null {
  const [figur, setFigur] = useState<Figurvorlage | null>(null);
  useEffect(() => {
    let weg = false;
    const geladen: Figurvorlage = {};
    for (const skin of FAHRER_SKINS) {
      new GLTFLoader().load(
        `${FAHRER_ORDNER}/${skin}.glb`,
        (g) => {
          geladen[skin] = g.scene;
          if (!weg) setFigur({ ...geladen });
        },
        undefined,
        () => undefined,
      );
    }
    return () => {
      weg = true;
    };
  }, []);
  return figur;
}

/** Die Knochen eines Fahrers und ihre Ruhelage — `bewegeFahrer` dreht immer von der Ruhelage aus. */
interface Fahrerknochen {
  rumpf: Object3D;
  kopf: Object3D;
  flossen: [Object3D, Object3D];
  ruhe: Quaternion[];
}

/** Ort der Figur in der Fahrergruppe (die selbst bei x −0,3, y 0,32 im Kart steht). */
const FAHRER_SITZ = [-0.02, 0.4, 0] as const;


/** Der Fahrer im Kart. Fehlt das Modell noch, ein Pinguin aus Grundkörpern. */
function Fahrerfigur({
  vorlage,
  skin,
  knochen,
}: {
  vorlage: Figurvorlage | null;
  skin: string;
  knochen: { current: Fahrerknochen | null };
}): React.JSX.Element {
  // Unbekannte Figuren (alte Skins aus einem älteren Server) fahren als Standard-Bro.
  const szene = vorlage ? (vorlage[istSkin(skin) ? skin : 'basis'] ?? vorlage.basis) : undefined;
  const figur = useMemo(() => (szene ? klonMitSkelett(szene) : null), [szene]);
  const teile = useMemo(() => {
    if (!figur) return null;
    const n = (name: string): Object3D | undefined => figur.getObjectByName(name);
    const rumpf = n('rumpf');
    const kopf = n('kopf');
    const fl = n('flosse_l');
    const fr = n('flosse_r');
    if (!rumpf || !kopf || !fl || !fr) return null;
    return { rumpf, kopf, flossen: [fl, fr] as [Object3D, Object3D], ruhe: [rumpf, kopf, fl, fr].map((o) => o.quaternion.clone()) };
  }, [figur]);
  useEffect(() => {
    knochen.current = teile;
    return () => {
      knochen.current = null;
    };
  }, [teile, knochen]);
  if (figur)
    return (
      <>
        {/* Sitzhöhe und Abstand zum Lenkrad (Kart-Raum: Nabe x 0,165, y 1,32) so, dass die Flossen den Kranz
            erreichen, ohne dass der große Kopf hineinragt. */}
        <primitive object={figur} scale={1.6 / 1.8} rotation-y={Math.PI / 2} position={FAHRER_SITZ} />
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
 * Das Holzkart aus Tripo (Grafik-Plan G2, Robin 06.12.2026: „wirklich perfekt
 * so“) und seit dem 09.12.2026 die Baukasten-Teile daneben — zusammengesetzt
 * in `bausatz.ts`. Lokal zeigt +X nach vorn, der Boden liegt auf y = 0.
 */
export function useKartVorlage(): Object3D | null {
  const [kart, setKart] = useState<Object3D | null>(null);
  useEffect(() => {
    let weg = false;
    void ladeTeil(KART_DATEI).then((k) => {
      if (!weg) setKart(k);
    });
    return () => {
      weg = true;
    };
  }, []);
  return kart;
}

/** Lenkrad-Drehung um seine eigene Achse, ohne Hilfsobjekte. */
const lenkDreh = new Quaternion();

export function KartModell({
  vorlage,
  vorlagen,
  wahl,
  figur,
  skin,
  teile,
  knochen,
  ohneFahrer = false,
}: {
  vorlage: Object3D | null;
  vorlagen: Teilvorlagen;
  wahl: Teilwahl;
  ohneFahrer?: boolean;
  figur: Figurvorlage | null;
  skin: string;
  teile: React.RefObject<Kartteile | null>;
  knochen: { current: Fahrerknochen | null };
}): React.JSX.Element {
  // Neu gebaut wird nur, wenn sich Wahl oder Ladestand ändern — nicht bei jeder neuen Map der Vorlagen.
  const schluessel = bauSchluessel(wahl, vorlagen);
  const kart = useMemo(() => (vorlage ? baueKart(wahl, vorlage, vorlagen) : null), [vorlage, schluessel]);
  useEffect(() => {
    teile.current = kart;
    return () => {
      teile.current = null;
    };
  }, [kart, teile]);
  const sitz = kart?.sitz ?? [-0.32, 0.72, 0];
  return (
    <group>
      {kart && <primitive object={kart.wurzel} />}
      {/* Der Fahrer gehört nicht zum Glanz beim Schub: Seine Stoffe teilen sich alle Pinguine. Die Gruppe steht so,
          dass die Figur (in ihr bei FAHRER_SITZ) auf dem Polster der gewählten Karosserie sitzt. */}
      {!ohneFahrer && (
        <group userData={{ ohneGlanz: true }} position={[sitz[0] - FAHRER_SITZ[0], sitz[1] - FAHRER_SITZ[1], sitz[2]]}>
          <Fahrerfigur vorlage={figur} skin={skin} knochen={knochen} />
        </group>
      )}
    </group>
  );
}

/** Räder rollen, Vorderräder und Lenkrad schlagen ein. `einschlag` in Bogenmaß, positiv = links. */
/**
 * Höchstens so viel Raddrehung je Bild (Bogenmaß). Bei Vollgas drehte sich ein Rad pro Bild um gut 60°:
 * Das Profil sprang sichtbar von Stellung zu Stellung und lief scheinbar sogar rückwärts — die Räder
 * „sehen ruckelig aus“ (Robin, 07.12.2026). Darüber dreht es gleichmäßig schnell, das Auge liest es als Fahrt.
 */
const RAD_SCHRITT = 0.38;

function bewegeKart(k: Kartteile, rollen: number, einschlag: number): void {
  const schritt = (r: number) => Math.max(-RAD_SCHRITT, Math.min(RAD_SCHRITT, rollen / r));
  for (const r of k.raeder.hinten) r.rotation.z -= schritt(k.radR.h);
  for (const r of k.raeder.vorn) {
    r.rotation.z -= schritt(k.radR.v);
    r.rotation.y = einschlag;
  }
  if (k.lenkrad) k.lenkrad.quaternion.copy(k.lenkBasis).multiply(lenkDreh.setFromAxisAngle(LENK_ACHSE, -einschlag * 2.4));
}

/** Ab dieser Entfernung zur Kamera bleibt der Fahrer in der letzten Haltung: Knochen dreht man nur, wo man sie sieht. */
const FAHRER_SICHT = 45;

const KX = new Vector3(1, 0, 0);
const KY = new Vector3(0, 1, 0);
const KZ = new Vector3(0, 0, 1);
const qa = new Quaternion();
const qb = new Quaternion();

/** Dreht `o` aus der Ruhelage `ruhe` um Achsen im Raum des Elternknochens (Figurraum: y oben, z vorn, x links). */
function stelle(o: Object3D, ruhe: Quaternion, ...drehungen: [Vector3, number][]): void {
  qa.identity();
  for (const [achse, w] of drehungen) qa.premultiply(qb.setFromAxisAngle(achse, w));
  o.quaternion.copy(ruhe).premultiply(qa);
}

/**
 * Die Haltung des Fahrers, jedes Bild aus dem Kartzustand gerechnet (G3):
 * Die Flossen liegen am Lenkrad und gehen mit dem Einschlag gegenläufig auf
 * und ab, der Rumpf lehnt in die Kurve, der Kopf schaut hinein. Beim Jubel
 * (Trick, Ziel) fliegen beide Flossen hoch. Dazu ein leichtes Rütteln mit
 * dem Tempo — ein Kart auf Pflaster sitzt nie ganz still.
 */
function bewegeFahrer(f: Fahrerknochen, einschlag: number, lehnen: number, jubel: number, schub: boolean, zeit: number, tempo: number): void {
  const [rumpf, kopf, fl, fr] = f.ruhe as [Quaternion, Quaternion, Quaternion, Quaternion];
  const ruetteln = Math.sin(zeit * 31) * Math.min(1, Math.abs(tempo) / 30) * 0.025;
  // Vorzeichen im Figurraum: um z positiv kippt nach rechts, um y positiv schaut nach links, um x positiv nickt vor.
  stelle(f.rumpf, rumpf, [KZ, -lehnen * 0.55], [KX, 0.12 + ruetteln + (schub ? -0.1 : 0)]);
  stelle(f.kopf, kopf, [KY, einschlag * 0.9], [KZ, lehnen * 0.3], [KX, schub ? -0.12 : 0.04]);
  // Flossen nach vorn ans Lenkrad (um x), etwas zur Mitte (um y). Lenkt er links, geht die linke
  // Flosse am Kranz nach unten und die rechte nach oben. Beim Jubel hoch und winkend.
  const winken = Math.sin(zeit * 14) * 0.35 * jubel;
  const vor = -1.15 * (1 - jubel);
  const lenk = einschlag * 0.9 * (1 - jubel);
  // Jubeln: schräg nach vorn oben, nicht senkrecht — der Kopf ist breiter als die Schultern, senkrecht
  // hoch verschwanden die Flossen in ihm, waagerecht hinter der Sitzwange.
  stelle(f.flossen[0], fl, [KY, -0.35 * (1 - jubel)], [KX, vor + lenk - 1.1 * jubel], [KZ, jubel * (1.25 + winken)]);
  stelle(f.flossen[1], fr, [KY, 0.35 * (1 - jubel)], [KX, vor - lenk - 1.1 * jubel], [KZ, -jubel * (1.25 + winken)]);
}

/**
 * Der Gleitschirm: ein gewölbter, gestreifter Schirm in Kartfarbe mit vier
 * Leinen. Er klappt beim Öffnen auf (Maß 0 → 1 in einer Fünftelsekunde).
 */
function Gleitschirm({ farbe, regenbogen = false }: { farbe: string; regenbogen?: boolean }): React.JSX.Element {
  const streifen = useGemalt(128, 32, (g) => {
    for (let i = 0; i < 8; i += 1) {
      // Regenbogenschirm (Shop): sieben Farben statt Weiß und Kartfarbe — man erkennt ihn auch von Weitem.
      g.fillStyle = regenbogen ? REGENBOGEN[i % REGENBOGEN.length]! : i % 2 === 0 ? '#fbf6ea' : farbe;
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

const REGENBOGEN = ['#e8453c', '#f28c28', '#f6d23a', '#5cbf4a', '#3a9de0', '#5a5fd6', '#a45ad6', '#f6f2e8'];

/** Spannweite der Flügel-Gleiter (Möwe, Drache): so breit wie der Schirm, damit keiner im Bild mehr Platz braucht. */
const FLUEGEL_SPANNE = 4.2;

/**
 * Der Gleiter der Baukasten-Wahl. Schirm und Regenbogenschirm sind gemalt;
 * Möwenflügel und Papierdrache sind Tripo-Modelle mit Spannweite 1 und hängen
 * an zwei Streben über dem Fahrer. Fehlt das Modell (lädt noch), fliegt der
 * Schirm — ein Kart ohne Gleiter in der Luft sähe nach Fehler aus.
 */
export function Gleiter({ id, farbe, vorlagen }: { id: string; farbe: string; vorlagen: Teilvorlagen }): React.JSX.Element {
  const datei = teilDatei(id);
  const vorlage = datei ? vorlagen.get(datei) : undefined;
  const modell = useMemo(() => vorlage?.clone(true) ?? null, [vorlage]);
  if (!modell) return <Gleitschirm farbe={farbe} regenbogen={id === 'regenbogen'} />;
  // Möwe: im Bild hängen die Federn nach unten (so wurde sie gemalt) — um die Querachse kippen, dann zeigen sie nach
  // hinten wie bei einem Hängegleiter, mit etwas Anstellwinkel, damit die Kamera hinter dem Kart die Oberseite sieht.
  // Drache: Gesicht zeigt nach vorn (+x). Erst umdrehen (y), dann um die Querachse fast flach legen (z), Spitze vorn:
  // Reihenfolge ZYX, sonst kippt er nach unten weg und man sieht nur die Leiste.
  const lage: [number, number, number, 'ZYX'] = id === 'moewe' ? [0, 0, -Math.PI / 2 + 0.45, 'ZYX'] : [0, Math.PI, -1.15, 'ZYX'];
  return (
    <group position={[-0.15, 2.75, 0]}>
      <group rotation={lage} scale={FLUEGEL_SPANNE}>
        <primitive object={modell} />
      </group>
      {[-0.55, 0.55].map((z) => (
        <mesh key={z} position={[0, -0.95, z * 0.6]} rotation-x={z * 0.5}>
          <cylinderGeometry args={[0.03, 0.03, 1.9, 5]} />
          <meshStandardMaterial color="#6b4a2b" roughness={0.8} />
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

// Stufe 0 (Drift, noch nicht geladen) glimmt nur gelblich; danach die Farben vom Konzeptbild.
const STUFENFARBE = ['#ffe7a3', '#59b8ff', '#ffab3d', '#c46bff'];

/** Bis zu dieser Entfernung zur Kamera sprühen andere Karts Teilchen. */
const EFFEKT_SICHT = 60;

/** Neigung der Schubflamme um z: von der Öffnung schräg nach hinten oben (Kart-Raum, +X vorn). */
const FLAMME_WINKEL = 1.15;

/** Staub beim Landen an allen vier Rädern, dazu ein paar gelbe Fünkchen bei harten Landungen. */
function staubwolke(pools: ReturnType<typeof useEffektpools>, x: number, y: number, z: number, rich: number, je: number, staub: Color, gelb: Color, wucht: number): void {
  const vx = Math.cos(rich);
  const vz = Math.sin(rich);
  for (const [lx, lz] of [
    [0.67, -0.7],
    [0.67, 0.7],
    [-0.67, -0.7],
    [-0.67, 0.7],
  ] as const) {
    const rx = x + vx * lx - vz * lz;
    const rz = z + vz * lx + vx * lz;
    for (let m = 0; m < je; m += 1) {
      const w = Math.random() * Math.PI * 2;
      const v = 1 + Math.random() * 2.5;
      pools.wolke.setze(rx, y + 0.12, rz, Math.cos(w) * v, 0.3 + Math.random() * 0.9, Math.sin(w) * v, staub, 0.28 + Math.random() * 0.22, 0.35 + Math.random() * 0.3, -0.5, 1.3, 4);
    }
    if (wucht > 0.4)
      for (let m = 0; m < 3; m += 1) pools.glut.setze(rx, y + 0.2, rz, (Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6, gelb, 0.14, 0.3, 12);
  }
}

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
  /** Wasserstrecke: Propeller am Heck, dreht nur beim Tauchen. */
  propeller: Group | null;
  /** Tauchte das Kart im letzten Bild? (Spritzer beim Ein- und Auftauchen.) */
  tauchVorher: boolean;
  schirm: Group | null;
  moewe: Group | null;
  kart: { current: Kartteile | null };
  fahrerKnochen: { current: Fahrerknochen | null };
  /** Fahrerhaltung, geglättet: Lehnen in die Kurve und Jubel (0–1). */
  lehnen: number;
  jubel: number;
  /** Blickrichtung im letzten Bild und geglätteter Einschlag — daraus lenken Räder und Lenkrad, auch bei fernen Karts. */
  richVorher: number;
  einschlag: number;
  fluegel: (Group | null)[];
  schirmAuf: number;
  /** G4: Glühringe der Hinterräder im Drift, Sterne nach Treffern. */
  radglut: Group | null;
  kranz: Group | null;
  /** Federn beim Landen: Stauchung (0 = Ruhe) und ihre Geschwindigkeit; dazu, was im letzten Bild war. */
  feder: number;
  federV: number;
  luftVorher: boolean;
  vyVorher: number;
  dreherVorher: number;
  /** Treffer-Hopser (Sekunden seit dem Treffer, < 0 = keiner): Das Kart springt hoch und landet wieder. */
  hopser: number;
  /** Tempo im letzten Bild — bricht es schlagartig ein, ist das Kart in eine Wand gekracht. */
  tempoVorher: number;
  rettungVorher: number;
  /** Trick-Rolle fürs Bild (Bogenmaß, 0 = keine): läuft nach der Landung schnell zu Ende statt am Boden weiter. */
  trickWinkel: number;
}

export function Karts({ rennen, figur }: { rennen: React.RefObject<Rennen>; figur: Figurvorlage | null }): React.JSX.Element {
  const fahrer = rennen.current.fahrer;
  const vorlage = useKartVorlage();
  // Online kommt die Wahl der anderen erst kurz vor dem Start (`teileSetzen`): Bis „Los“ schaut jedes Bild nach,
  // ob sich eine geändert hat, und baut dann neu. Danach steht sie fest und kostet nichts mehr.
  const wahlSchluessel = (): string => fahrer.map((f) => `${f.teile.kart}/${f.teile.reifen}/${f.teile.gleiter}`).join(',');
  const [wahlStand, setWahlStand] = useState(wahlSchluessel);
  const wahlen = useMemo(() => fahrer.map((f) => f.teile), [wahlStand]);
  const vorlagen = useTeilvorlagen(wahlen);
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
      propeller: null,
      tauchVorher: false,
      schirm: null,
      moewe: null,
      kart: { current: null },
      fahrerKnochen: { current: null },
      lehnen: 0,
      jubel: 0,
      richVorher: Number.NaN,
      einschlag: 0,
      fluegel: [],
      schirmAuf: 0,
      radglut: null,
      kranz: null,
      feder: 0,
      federV: 0,
      luftVorher: false,
      vyVorher: 0,
      dreherVorher: 0,
      hopser: -1,
      tempoVorher: 0,
      rettungVorher: 0,
      trickWinkel: 0,
    })),
  );
  const pools = useEffektpools();
  // Zwei Flammenkegel für alle Karts: Sie unterscheiden sich nicht, und ein Stoff kompiliert nur einmal.
  const flamme = useMemo(() => ({ aussen: flammenStoff('#ffd27a', '#ff4a12'), innen: flammenStoff('#ffffff', '#ffc040') }), []);
  /** Schubanteil des eigenen Karts (0–1, weich) für die Tempolinien. */
  const linien = useRef(0);
  const c = useMemo(() => new Color(), []);
  const farben = useMemo(
    () => ({ staub: new Color('#d9c29a'), schnee: new Color('#ffffff'), wasser: new Color('#9fd8ff'), blase: new Color('#e8fbff'), gelb: new Color('#ffd84a'), glut: new Color('#ff9a3a') }),
    [],
  );
  const ort = useMemo<Anzeigeort>(() => ({ x: 0, y: 0, z: 0, rich: 0, rettung: -1 }), []);
  useFrame(({ clock, camera }, dtRoh) => {
    const dt = Math.min(dtRoh, 0.05);
    if (rennen.current.zeit < 0) {
      const neu = wahlSchluessel();
      if (neu !== wahlStand) setWahlStand(neu);
    }
    fahrer.forEach((f, i) => {
      const k = f.kart;
      const t = teile.current[i]!;
      const g = t.koerper;
      if (!g) return;
      anzeigeOrt(k, ort);
      const dreher = k.dreher > 0 ? k.dreher * 14 : 0;
      g.position.set(ort.x, ort.y, ort.z);
      // Reihenfolge YZX: Gieren, dann Nicken, dann Rollen um die eigene Längsachse. Mit der Vorgabe XYZ rollte
      // der Trick um die Welt-x-Achse, je nach Fahrtrichtung also mal als Rolle, mal als Überschlag.
      g.rotation.set(0, -(ort.rich + (ort.rettung < 0 ? k.quer + dreher : 0)), 0, 'YZX');
      // Nase hoch beim Sprung, sanft nach unten im Gleitflug; beim Trick einmal ganz um die Längsachse.
      g.rotation.z = k.gleiter ? -0.08 : k.luft ? Math.max(-0.3, Math.min(0.25, k.vy * 0.03)) : 0;
      g.rotation.x = ort.rettung >= 0 ? Math.sin(clock.elapsedTime * 3) * 0.12 : 0;
      // Bauchrutscher: Nase runter, flach und wackelnd übers Eis.
      if (f.rutsch > 0 && !k.luft) {
        g.rotation.z = -0.1;
        g.rotation.x = Math.sin(clock.elapsedTime * 18) * 0.07;
      }
      const ich = i === rennen.current.ich;
      // Teilchen nur, wo man sie sieht: Ein Kart am anderen Ende der Strecke sprüht ins Leere.
      const nahGenug = ich || camera.position.distanceToSquared(g.position) < EFFEKT_SICHT * EFFEKT_SICHT;

      // Landen: Das Kart staucht sich und federt nach (gedämpfte Feder), dazu Staub an den Rädern.
      if (t.luftVorher && !k.luft && ort.rettung < 0) {
        const wucht = Math.min(1, Math.abs(t.vyVorher) / 14);
        t.federV = -1.4 * (0.25 + wucht);
        // Staub nur nach echten Sprüngen: Der Hüpfer vor jedem Drift hätte sonst eine Dauerspur gezogen.
        if (nahGenug && wucht > 0.3) staubwolke(pools, k.x, k.boden, k.z, k.rich, 2 + Math.round(wucht * 5), farben.staub, farben.gelb, wucht);
        if (ich && wucht > 0.3) stossen(wucht * 0.6);
      }
      if (k.luft) t.vyVorher = k.vy;
      t.luftVorher = k.luft;
      t.federV += (-110 * t.feder - 9 * t.federV) * dt;
      t.feder = Math.max(-0.3, Math.min(0.2, t.feder + t.federV * dt));
      g.scale.set((1 - t.feder * 0.6) * MASS, (1 + t.feder) * MASS, (1 - t.feder * 0.6) * MASS);
      // Treffer-Hopser (Robin, 07.12.: „coole Treffer-Animationen“): 0,55 s hoch und wieder runter, dabei
      // kippt das Kart zur Seite. Nur fürs Bild — die Physik weiß davon nichts, Treffer bleiben fair.
      if (t.hopser >= 0) {
        t.hopser += dt;
        const p = Math.min(1, t.hopser / 0.55);
        g.position.y += Math.sin(p * Math.PI) * 1.3;
        g.rotation.z += Math.sin(p * Math.PI) * 0.35;
        if (p >= 1) {
          t.hopser = -1;
          t.federV = -1.2;
        }
      }

      // Trick: eine Rolle um die Längsachse. Bis 07.12. drehte sie um den Fußpunkt des Karts (die Gruppe steht
      // auf dem Boden), bei halber Drehung lag das Kart also kopfüber unter der Fahrbahn — und wer an einer
      // kleinen Schanze vor dem Ende landete, rollte im Boden weiter (Robin: „backt in den Boden“). Jetzt dreht
      // sie um die Kartmitte, hebt das Kart dabei etwas an und läuft nach der Landung in einer Zehntelsekunde aus.
      if (k.trick > 0 && k.luft) t.trickWinkel = Math.max(t.trickWinkel, (1 - k.trick / 0.45) * Math.PI * 2);
      else if (t.trickWinkel > 0) t.trickWinkel += dt * 30;
      if (t.trickWinkel >= Math.PI * 2 || ort.rettung >= 0) t.trickWinkel = 0;
      if (t.trickWinkel > 0) {
        const w = t.trickWinkel;
        g.rotation.x = w;
        // Mitte festhalten: Versatz, um den die Rolle die Kartmitte (0,75 über dem Fuß) verschöbe, zurückrechnen.
        TRICK_VERSATZ.set(0, TRICK_MITTE * MASS * (1 - Math.cos(w)), -TRICK_MITTE * MASS * Math.sin(w)).applyEuler(TRICK_DREH.set(0, g.rotation.y, g.rotation.z, 'YZX'));
        g.position.add(TRICK_VERSATZ);
        g.position.y += Math.sin(w / 2) * 0.45;
      }

      // Treffer: weiße Wolke, Sterne kreisen über dem Kopf, solange der Dreher läuft.
      if (k.dreher > t.dreherVorher + 0.05) {
        if (nahGenug)
          for (let m = 0; m < 14; m += 1) {
            const w = Math.random() * Math.PI * 2;
            const v = 2 + Math.random() * 3;
            pools.wolke.setze(k.x, k.y + 1.2, k.z, Math.cos(w) * v, 1 + Math.random() * 2.5, Math.sin(w) * v, farben.schnee, 0.7 + Math.random() * 0.5, 0.6 + Math.random() * 0.3, 2, 1.2, 3);
          }
        // Dazu ein Sternenregen nach oben und außen, der wieder herunterfällt.
        if (nahGenug)
          for (let m = 0; m < 12; m += 1) {
            const w = (m / 12) * Math.PI * 2 + Math.random() * 0.4;
            const v = 3 + Math.random() * 2.5;
            pools.stern.setze(k.x, k.y + 1.6, k.z, Math.cos(w) * v, 5 + Math.random() * 3, Math.sin(w) * v, farben.gelb, 0.45 + Math.random() * 0.25, 0.8 + Math.random() * 0.3, 14, 0, 1);
          }
        t.hopser = 0;
        if (ich) stossen(0.8);
      }
      t.dreherVorher = k.dreher;
      // Wandcrash (physik.ts: frontal bleiben höchstens 45 % vom Tempo): Staub und ein Stoß, damit man ihn spürt.
      // Nur am eigenen Kart: Fremde Karts kommen über den Funk, deren Tempo springt auch beim Angleichen.
      if (ich && !k.luft && k.dreher <= 0 && ort.rettung < 0 && t.tempoVorher - k.tempo > 9) {
        const wucht = Math.min(1, (t.tempoVorher - k.tempo) / 20);
        staubwolke(pools, k.x, k.boden, k.z, k.rich, 3 + Math.round(wucht * 5), farben.staub, farben.gelb, wucht);
        stossen(0.35 + wucht * 0.4);
      }
      t.tempoVorher = k.tempo;
      if (t.kranz) {
        t.kranz.visible = k.dreher > 0;
        if (k.dreher > 0) t.kranz.rotation.y = clock.elapsedTime * 7;
      }

      // Ins Wasser gefallen (die Möwe kommt): ein Platscher.
      if (k.rettung > 0 && t.rettungVorher <= 0 && nahGenug && imWasser(rennen.current.strecke, k.x, k.z)) {
        for (let m = 0; m < 30; m += 1) {
          const w = Math.random() * Math.PI * 2;
          const v = 1.5 + Math.random() * 3.5;
          pools.wolke.setze(k.x, rennen.current.strecke.wasser + 0.2, k.z, Math.cos(w) * v, 4 + Math.random() * 5, Math.sin(w) * v, farben.wasser, 0.35 + Math.random() * 0.4, 0.9 + Math.random() * 0.4, 14, 0.5);
        }
      }
      t.rettungVorher = k.rettung;
      const s = t.schatten;
      if (s) {
        const ueber = Math.max(0, ort.y - k.boden);
        s.visible = ort.rettung < 0;
        s.position.set(k.x, k.boden + 0.06, k.z);
        s.scale.setScalar(MASS / (1 + ueber * 0.25));
      }
      // Unter Wasser brennt keine Flamme: Dort schiebt der Propeller, und aus ihm perlen Blasen.
      const flamme = k.boost > 0 && !k.tauchen;
      if (t.flammen) {
        t.flammen.visible = flamme;
        // Die Flammen kommen dort heraus, wo die gewählte Karosserie ihren Auspuff hat.
        const au = t.kart.current?.auspuff ?? HOLZ_AUSPUFF;
        t.flammen.position.set(au[0], au[1], au[2]);
        // Die Länge zuckt; die Kegel liegen längs der y-Achse ihrer Gruppe.
        if (flamme) t.flammen.scale.set(1, 0.8 + Math.random() * 0.45, 1);
      }
      if (k.tauchen !== t.tauchVorher && nahGenug) {
        // Durch die Wasserlinie: ein Spritzer an der Oberfläche, beim Eintauchen kräftiger.
        staubwolke(pools, k.x, rennen.current.strecke.wasser, k.z, k.rich, k.tauchen ? 14 : 8, farben.wasser, farben.blase, k.tauchen ? 1 : 0.6);
      }
      t.tauchVorher = k.tauchen;
      if (t.propeller) {
        t.propeller.visible = k.tauchen;
        if (k.tauchen) t.propeller.rotation.x += dt * (6 + Math.abs(k.tempo) * (k.boost > 0 ? 1.6 : 1));
      }
      if (k.tauchen && nahGenug && Math.random() < dt * (k.boost > 0 ? 40 : 16)) {
        const vx = Math.cos(k.rich);
        const vz = Math.sin(k.rich);
        const bx = k.x - vx * 1.4 * MASS;
        const bz = k.z - vz * 1.4 * MASS;
        pools.glut.setze(bx, k.y + 0.75 * MASS, bz, -vx * 2 + (Math.random() - 0.5), 2 + Math.random() * 1.5, -vz * 2 + (Math.random() - 0.5), farben.blase, 0.1 + Math.random() * 0.12, 1.1, -2.5, 0.2, 1.5);
      }
      if (flamme && nahGenug && Math.random() < dt * 40) {
        // Glut aus dem Auspuff, die nach hinten wegfliegt.
        const vx = Math.cos(k.rich);
        const vz = Math.sin(k.rich);
        const au = t.kart.current?.auspuff ?? HOLZ_AUSPUFF;
        const ax = k.x + (vx * au[0] - vz * au[2]) * MASS;
        const az = k.z + (vz * au[0] + vx * au[2]) * MASS;
        pools.glut.setze(ax, k.y + (au[1] + 0.2) * MASS, az, -vx * 6 + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, -vz * 6 + (Math.random() - 0.5) * 2, farben.glut, 0.12 + Math.random() * 0.1, 0.35, 3, 0, 1);
      }
      // Windschatten lädt: schon leichte Tempolinien, die mit der Ladung dichter werden — man sieht, dass man richtig
      // hängt und halten muss; voll geladen folgt der Schub mit vollen Linien (Robin, 08.12.2026).
      const sog = k.boost > 0 ? 1 : f.windschatten > 0.1 ? 0.15 + 0.4 * Math.min(1, f.windschatten / WIND_VOLL) : 0;
      if (ich) linien.current += (sog - linien.current) * Math.min(1, dt * (k.boost > 0 ? 8 : 4));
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
        // Sitzt der Fahrer höher als im Holzkart, hängt auch der Gleiter höher — sonst steckt der Kopf darin.
        t.schirm.position.y = (t.kart.current?.sitz[1] ?? HOLZ_SITZ[1]) - HOLZ_SITZ[1];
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
      // Fahrer: lehnt sich in die Kurve (im Drift kräftiger), jubelt beim Trick und im Ziel.
      t.lehnen += (t.einschlag + (k.drift !== 0 ? -k.drift * 0.25 : 0) - t.lehnen) * Math.min(1, dt * 6);
      t.jubel += ((k.ziel !== null || k.trick > 0 ? 1 : 0) - t.jubel) * Math.min(1, dt * 8);
      if (t.fahrerKnochen.current && camera.position.distanceToSquared(g.position) < FAHRER_SICHT * FAHRER_SICHT)
        bewegeFahrer(t.fahrerKnochen.current, t.einschlag, t.lehnen, t.jubel, k.boost > 0, clock.elapsedTime + i * 1.7, k.luft ? 0 : k.tempo);

      // Drift: Die Hinterräder glühen in der Farbe der Stufe, Funken sprühen nach hinten und zur Seite,
      // je Stufe mehr und größer; in der lila Stufe fliegen Sterne mit (Effektblatt).
      const n = k.drift !== 0 ? stufe(k.ladung) : 0;
      const driftAmBoden = k.drift !== 0 && !k.luft;
      if (t.radglut) {
        t.radglut.visible = (driftAmBoden && n > 0);
        const kt = t.kart.current;
        if (t.radglut.visible && kt) {
          // Glühringe außen an den Hinterrädern der gewählten Teile: Achse, Radius und Spur je Kart.
          t.radglut.children.forEach((ring, j) => {
            ring.position.set(kt.hinten.x, kt.radR.h, (j === 0 ? -1 : 1) * (kt.hinten.aussen + 0.02));
            ring.scale.setScalar(kt.radR.h / HOLZ_RAD.h);
          });
        }
        if (t.radglut.visible) {
          for (const ring of t.radglut.children) {
            const m = (ring as Mesh).material as MeshBasicMaterial;
            m.color.set(STUFENFARBE[n]!);
            m.opacity = 0.65 + 0.35 * Math.sin(clock.elapsedTime * 30 + i);
          }
        }
      }
      if (driftAmBoden && nahGenug) {
        c.set(STUFENFARBE[n]!);
        const vorX = Math.cos(k.rich);
        const vorZ = Math.sin(k.rich);
        for (const seite of [-1, 1]) {
          for (let m = 0; m < (n > 0 ? 2 + n : 1); m += 1) {
            // An der Aufstandsfläche der Hinterräder (Tripo-Kart: Achse bei x −0,67, Spur ±0,7).
            const bx = k.x - vorX * 0.8 - vorZ * seite * 0.72;
            const bz = k.z - vorZ * 0.8 + vorX * seite * 0.72;
            const raus = 1 + Math.random() * 2.5;
            pools.glut.setze(
              bx,
              k.y + 0.12,
              bz,
              -vorX * (3 + Math.random() * 4) - vorZ * seite * raus,
              0.8 + Math.random() * 2.2,
              -vorZ * (3 + Math.random() * 4) + vorX * seite * raus,
              c,
              n > 0 ? 0.14 + n * 0.05 + Math.random() * 0.08 : 0.12,
              0.22 + Math.random() * 0.22,
              9,
              0,
              2,
            );
          }
        }
        if (n === 3 && Math.random() < dt * 9) {
          const seite = Math.random() < 0.5 ? -1 : 1;
          pools.stern.setze(k.x - vorX * 0.9 - vorZ * seite * 0.9, k.y + 0.5, k.z - vorZ * 0.9 + vorX * seite * 0.9, -vorX * 2, 1.5, -vorZ * 2, c, 0.3, 0.6, 2);
        }
      }
    });
    pools.glut.schritt(dt);
    pools.stern.schritt(dt);
    pools.wolke.schritt(dt);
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
              <KartModell vorlage={vorlage} vorlagen={vorlagen} wahl={f.teile} figur={figur} skin={f.figur} teile={t.kart} knochen={t.fahrerKnochen} />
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
              {/* Propeller am Heck für die Wasserstrecke: drei Messingblätter um eine Nabe, längs der Fahrtrichtung. */}
              <group
                ref={(g) => {
                  t.propeller = g;
                }}
                position={[-1.35, 0.72, 0]}
                visible={false}
              >
                <mesh rotation-z={Math.PI / 2}>
                  <cylinderGeometry args={[0.13, 0.18, 0.3, 10]} />
                  <meshStandardMaterial color="#c9a54a" metalness={0.7} roughness={0.3} />
                </mesh>
                {[0, 1, 2].map((n) => (
                  <group key={n} rotation-x={(n * Math.PI * 2) / 3}>
                    <mesh position={[0, 0.36, 0]} rotation-y={0.5}>
                      <boxGeometry args={[0.06, 0.6, 0.26]} />
                      <meshStandardMaterial color="#e0bd5c" metalness={0.75} roughness={0.25} />
                    </mesh>
                  </group>
                ))}
              </group>
              <group
                ref={(g) => {
                  t.flammen = g;
                }}
                visible={false}
              >
                {/* Aus der Auspufföffnung schräg nach hinten oben: Die Gruppe sitzt an der Öffnung, ihre y-Achse
                    zeigt die Flamme entlang; die Kegel stehen mit der breiten Seite an der Öffnung. */}
                <group rotation-z={FLAMME_WINKEL}>
                  <mesh position={[0, 0.8, 0]} material={flamme.aussen}>
                    <coneGeometry args={[0.3, 1.6, 14, 1, true]} />
                  </mesh>
                  <mesh position={[0, 0.5, 0]} material={flamme.innen}>
                    <coneGeometry args={[0.16, 1.0, 12, 1, true]} />
                  </mesh>
                </group>
              </group>
              <group
                ref={(g) => {
                  t.radglut = g;
                }}
                visible={false}
                userData={{ ohneGlanz: true }}
              >
                {/* Glühring außen an jedem Hinterrad, in der Ebene des Rads. */}
                {[-1, 1].map((seite) => (
                  <mesh key={seite} position={[-0.668, HOLZ_RAD.h, seite * 0.88]}>
                    <torusGeometry args={[HOLZ_RAD.h * 0.9, 0.06, 6, 28]} />
                    <meshBasicMaterial transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
                  </mesh>
                ))}
              </group>
              <Trefferkranz
                karte={pools.sternKarte}
                kranz={(g) => {
                  t.kranz = g;
                }}
              />
              <group
                ref={(g) => {
                  t.schirm = g;
                }}
                visible={false}
              >
                <Gleiter id={f.teile.gleiter} farbe={f.farbe} vorlagen={vorlagen} />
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
      <primitive object={pools.glut.punkte} />
      <primitive object={pools.stern.punkte} />
      <primitive object={pools.wolke.punkte} />
      <Tempolinien an={linien} />
    </group>
  );
}

/**
 * Ein stehendes Kart für Wahlphase und Prüfseite: Teile, Fahrer in
 * Fahrhaltung und — wenn `gleiterAuf` — der Gleiter darüber. Dreht sich
 * langsam, wenn `drehen` gesetzt ist. Dieselben Bausteine wie im Rennen,
 * damit die Vorschau nichts zeigt, was auf der Strecke anders aussieht.
 */
export function KartStand({
  wahl,
  skin,
  farbe = '#3d9a4a',
  figur,
  vorlagen,
  gleiterAuf = false,
  drehen = 0,
  richtung = 0,
  ohneFahrer = false,
}: {
  wahl: Teilwahl;
  skin: string;
  farbe?: string;
  figur: Figurvorlage | null;
  vorlagen: Teilvorlagen;
  gleiterAuf?: boolean;
  /** Bogenmaß je Sekunde. */
  drehen?: number;
  /** Ausgangsdrehung um die Hochachse. */
  richtung?: number;
  /** Nur das Kart (Teile-Bilder im Shop). */
  ohneFahrer?: boolean;
}): React.JSX.Element {
  const holz = useKartVorlage();
  const teile = useRef<Kartteile | null>(null);
  const knochen = useRef<Fahrerknochen | null>(null);
  const gruppe = useRef<Group>(null);
  const gleiter = useRef<Group>(null);
  useFrame(({ clock }, dt) => {
    if (gleiter.current) gleiter.current.position.y = (teile.current?.sitz[1] ?? HOLZ_SITZ[1]) - HOLZ_SITZ[1];
    if (gruppe.current && drehen) gruppe.current.rotation.y += drehen * Math.min(dt, 0.05);
    if (knochen.current) bewegeFahrer(knochen.current, 0, 0, 0, false, clock.elapsedTime, 0);
  });
  return (
    <group ref={gruppe} rotation-y={richtung}>
      <KartModell vorlage={holz} vorlagen={vorlagen} wahl={wahl} figur={figur} skin={skin} teile={teile} knochen={knochen} ohneFahrer={ohneFahrer} />
      {gleiterAuf && (
        <group ref={gleiter}>
          <Gleiter id={wahl.gleiter} farbe={farbe} vorlagen={vorlagen} />
        </group>
      )}
    </group>
  );
}
