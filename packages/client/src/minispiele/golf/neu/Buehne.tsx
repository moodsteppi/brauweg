/**
 * Die 3D-Bühne von „Golf neu": baut aus einer `Karte` eine Bahn zum Anfassen.
 *
 * **Die Bühne rechnet keine Regel.** Sie liest Ballorte, Zustand und
 * Bahngeometrie und stellt sie in den Raum; wo der Ball hinrollt, weiß allein
 * die Physik. Auch die gepunktete Vorschau kommt aus `vorschau` (eingabe.ts),
 * also aus derselben `schritt`-Funktion wie die Partie. Was sie vom Zustand
 * braucht, liest sie an EINER Stelle (zustandslese.ts).
 *
 * **Aufruf** (Probe und Partie gleich):
 *
 *     <Buehne quelle={…} karte={…} sitz={…} farben={…} namen={…} ziel={…} />
 *
 * Die Bühne füllt das Element, in dem sie steht, und bringt ihre Leinwand
 * selbst mit. Die Kulisse stellt sie aus `karte.kurs` auf (kurse3d.ts,
 * kulisse.ts) — der Aufrufer gibt keine Koordinaten mehr mit.
 *
 * **Lochwechsel:** Wechselt `karte` oder `loch`, baut die Bühne ihre Szene
 * neu auf — die Leinwand bleibt dieselbe. Der Aufrufer gibt der Bühne
 * deshalb KEINEN `key` je Loch: Eine neue Leinwand je Loch wäre je Loch ein
 * neuer WebGL-Kontext, und davon verträgt ein Handy nur wenige („Context
 * Lost", CLAUDE.md).
 *
 * **Ohne WebGL** (oder nach „Context Lost") zeigt sie eine schlichte
 * Draufsicht mit demselben Zielen (Rueckfall.tsx) und meldet das über
 * `onRueckfall`. Geprüft wird, BEVOR die Leinwand gebaut wird — und noch
 * einmal beim Bau des Renderers, denn der Vortest auf eigener Leinwand kann
 * gelingen, wo der echte Kontext scheitert. Wirft die Szene selbst, fängt
 * eine Fehlergrenze um die Leinwand das ab (Grund `'fehler'`).
 *
 * Achsen: Bahn-x ist Welt-X, Bahn-y ist Welt-Z, Welt-Y zeigt nach oben
 * (siehe kamera3d.ts).
 *
 * Aufteilung: Hier stehen Bälle, Mauern, Türme, Loch, Vorschau, Licht und
 * Kamera. Der Boden mit Höhe und Rand steht in `gelaende.tsx`, die Zonen in
 * `zonen3d.tsx`, Kisten, Wetter und Funken in `effekte3d.tsx`, alles
 * drumherum in `Umgebung.tsx`, das Laden in `stoffe.tsx`.
 *
 * **Schatten:** EIN Richtungslicht wirft echte Schatten über die ganze Bahn.
 * Die erste Fassung kam mit weichen Flecken unter Ball und Figur aus und sah
 * dadurch flach aus (Robin: „nicht detailreich genug"). Die Schattenkarte
 * bleibt bei 2048.
 *
 * **Leistung:** Im laufenden Bild wird nichts angelegt — Blicke, Orte und
 * Faktoren liegen in festen Feldern, Vielfaches steht als Schar da.
 */

import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, context as FiberKontext, useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  type DirectionalLight,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
  type WebGLRendererParameters,
} from 'three';

import { vorschau } from '../eingabe';
import { hoehenspanne } from '../hoehe';
import { type Karte, istRechteck } from '../karte';
import { BALL_R, LOCH_R, MAUER_HOCH } from '../physik';
import { Ballzauber, Bombe, FAEHIGKEITSFARBE, Faehigkeitsziel, Funkenflug, Kisten, Wetter } from './effekte3d';
import { Gelaende, flaecheKreis, flaecheRechteck } from './gelaende';
import { gelaendenetz } from './gelaendenetz';
import { type Golffiguren, GolfPinguin, useGolfFiguren } from './GolfPinguin';
import {
  folgeAnteil,
  fuehreNach,
  haltAmRand,
  neuerBlick,
  rollBlick,
  sichtHoehe,
  uebersichtBlick,
  verdeckt,
  winkelZum,
  zielBlick,
} from './kamera3d';
import { deckungsplan, kulisseFuer } from './kulisse';
import { type Kachelrolle, KACHELROLLEN, type Kurs3d, kursVon, modellwuensche } from './kurse3d';
import type { Buehnenquelle } from './quelle';
import { Leinwandwache, Rueckfall, fehlerfest, hatWebgl } from './Rueckfall';
import { Aufstellung, type Kacheln, Messing, Stoff, rundUV, useGemalt, useKacheln, useModelle, weltUV } from './stoffe';
import { Fahne, Umgebung } from './Umgebung';
import { Zonen } from './zonen3d';
import { ballMass, bodenAn, eingefroren, haelt, huepfer, scharf, wirkung, zuschauSitz } from './zustandslese';

/** Länge, die ein Mauermodul in der Reihe ungefähr bekommt. */
const MODUL_LANG = 1.3;
/** Höhe der Quadermauer, die steht, solange das Mauermodul fehlt. */
const QUADER_H = 0.75;
/** So klein wird, was zwischen Kamera und Ball steht. */
const GEDUCKT = 0.22;

/** Was die Eingabe der Bühne mitteilt. Ein Ref, kein Zustand: Es ändert sich in jedem Bild. */
export interface Zielwissen {
  winkel: number;
  kraft: number;
  /** Der Finger liegt auf. */
  zieht: boolean;
  /** Zeitpunkt des letzten Schlags (`performance.now()`), 0 = nie. */
  schlagUm: number;
  /** Übersicht wird gehalten. */
  uebersicht: boolean;
  /**
   * Das Ziehen zielt eine Fähigkeit statt eines Schlags (Bombe, an alten
   * Bahnen auch das Klebefeld) — ihre Kennung, sonst `null`. Gesetzt von der
   * Partie, wenn der Knopf aufs Zielen stellt. Die Bühne zeigt dann statt
   * der Schlagvorschau den Kreis, den sie träfe (`Faehigkeitsziel`); bis zum
   * 29.11.2026 stand dort die Bahn eines Schlags, den es gar nicht gab.
   * Optional, weil Proben und Tests ohne Fähigkeiten zielen.
   */
  zieltFaehigkeit?: string | null;
  /**
   * Um so viel ist der Blick um den Ball gedreht (Bogenmaß, zwei Finger bzw.
   * rechte Maustaste, `Zielflaeche`). Die Schussrichtung bleibt `winkel`;
   * erst wer zu zielen beginnt, übernimmt die Drehung in den Winkel.
   * Optional, weil Proben und Tests nicht drehen.
   */
  blickDreh?: number;
  /**
   * Wem man nach dem Einlochen zuschauen möchte (Sitz), gesetzt von den
   * Wechselknöpfen der Partie. Welcher Ball es wirklich ist, entscheidet
   * `zuschauSitz` — ein Wunsch, der schon eingelocht hat, zählt nicht.
   */
  zuschauWunsch?: number | null;
}

/**
 * Warum die Bühne die Draufsicht zeigt. `'fehler'`: Die 3D-Szene selbst hat
 * geworfen — lieber spielbar flach als eine leere Fläche.
 */
export type Rueckfallgrund = 'kein-webgl' | 'kontext-verloren' | 'gewuenscht' | 'fehler';

/** So oft versucht die Bühne nach einem verlorenen Kontext eine neue Leinwand (je am nächsten Loch). */
export const NEUVERSUCHE = 2;

export interface BuehneProps {
  /** Die Partie (quelle.ts): örtlicher Lauf oder echter Tisch. */
  quelle: Buehnenquelle;
  /**
   * Die Bahn, die gerade gespielt wird. Eigens gereicht und nicht aus der
   * Quelle gelesen, damit die Bühne beim Lochwechsel neu aufbaut. Ihr `kurs`
   * bestimmt Kacheln, Licht und Kulisse; ohne Angabe steht der Burghof da.
   */
  karte: Karte;
  /**
   * Der Lochindex. Wechselt er (oder die Bahn), baut die Bühne ihre Szene
   * neu auf; die Leinwand bleibt. Ohne Angabe zählt nur die Bahn — das
   * genügt, solange keine Bahn zweimal hintereinander gespielt wird.
   */
  loch?: number;
  /** Der eigene Sitz. */
  sitz: number;
  /** Farbe je Sitz. */
  farben: readonly string[];
  /** Name je Sitz, für die Fähnchen der Mitspieler. */
  namen: readonly string[];
  /** Was die Eingabe gerade will (Winkel, Kraft, Übersicht). Die Bühne schreibt nur den Winkel, wenn der Ball neu liegt. */
  ziel: React.MutableRefObject<Zielwissen>;
  /**
   * Die Bühne zeigt die Draufsicht statt der 3D-Ansicht — gemeldet mit dem
   * Grund, und mit `null`, wenn 3D nach einem verlorenen Kontext zurückkommt
   * (Neuversuch am nächsten Loch). Gespielt wird in beiden Fällen weiter.
   */
  onRueckfall?: (grund: Rueckfallgrund | null) => void;
  /** Die Bühne steht: Die Modelle des Kurses sind geladen (oder durch ihren Ersatz gedeckt). Fürs Ladebild. */
  onBereit?: () => void;
  /** Erzwingt die Draufsicht (Probe, Sparschalter). */
  flach?: boolean;
}

/* --------------------------------------------------------------------------
 * Mauern, Türme, Loch, Abschlag
 * ----------------------------------------------------------------------- */

interface Wandmass {
  /** Mitte der Wand in Bahnkoordinaten und der tiefste Boden unter ihr. */
  x: number;
  z: number;
  boden: number;
  dreh: number;
  lang: number;
  tief: number;
}

function wandmasse(karte: Karte): Wandmass[] {
  return karte.waende.map((w) => {
    let x: number;
    let z: number;
    let dreh: number;
    let lang: number;
    let tief: number;
    if (istRechteck(w)) {
      const quer = w.w >= w.h;
      lang = Math.max(w.w, w.h);
      tief = Math.min(w.w, w.h);
      x = w.x + w.w / 2;
      z = w.y + w.h / 2;
      // Immer längs der lokalen X-Achse gebaut und gedreht, damit die Steinlagen waagerecht laufen.
      dreh = quer ? 0 : Math.PI / 2;
    } else {
      lang = Math.hypot(w.bx - w.ax, w.by - w.ay);
      tief = w.dicke;
      x = (w.ax + w.bx) / 2;
      z = (w.ay + w.by) / 2;
      dreh = -Math.atan2(w.by - w.ay, w.bx - w.ax);
    }
    // Der tiefste Boden unter der Wand: Von dort aus stehen ihre Stücke, und dorthin duckt sie sich.
    let boden = Infinity;
    const proben = Math.max(2, Math.ceil(lang / 0.5));
    for (let i = 0; i <= proben; i += 1) {
      const l = -lang / 2 + (lang * i) / proben;
      boden = Math.min(boden, bodenAn(karte, x + Math.cos(dreh) * l, z - Math.sin(dreh) * l));
    }
    return { x, z, boden, dreh, lang, tief };
  });
}

/** Die Mauer als Quader mit Zinnen — der Rückfall, solange das Mauermodul fehlt. */
function Quadermauer({ wand: w, kacheln }: { wand: Wandmass; kacheln: Kacheln }): React.JSX.Element {
  const geo = useMemo(() => weltUV(new BoxGeometry(w.lang, QUADER_H, w.tief), 1 / 2), [w.lang, w.tief]);
  useEffect(() => () => geo.dispose(), [geo]);
  const anzahl = Math.max(1, Math.floor(w.lang / 0.8));
  return (
    <group position={[0, QUADER_H / 2, 0]}>
      <mesh geometry={geo} castShadow receiveShadow>
        <Stoff kachel={kacheln.mauer} rau={1} ton="#f0d9ac" />
      </mesh>
      {/* Zinnen: jede zweite Stelle ein Stein, wie auf einer Burgmauer. */}
      {Array.from({ length: anzahl }, (_, k) => k)
        .filter((k) => k % 2 === 0)
        .map((k) => (
          <mesh key={k} position={[-w.lang / 2 + (k + 0.5) * (w.lang / anzahl), QUADER_H / 2 + 0.12, 0]} castShadow>
            <boxGeometry args={[(w.lang / anzahl) * 0.92, 0.24, w.tief]} />
            <Stoff kachel={kacheln.mauer} rau={1} ton="#f7e3b9" />
          </mesh>
        ))}
    </group>
  );
}

/**
 * Die Mauer aus dem gelieferten Modul (`bahnmauer.glb`), so oft gereiht, wie
 * die Wand lang ist, und auf ihre Dicke gestreckt. Die Physik kennt nur den
 * Quader darunter: Länge und Dicke der Reihe sind genau die der Wand, damit
 * der Ball dort abprallt, wo man die Mauer sieht.
 *
 * Die Reihe liegt längs der lokalen X-Achse; die schöne Seite des Moduls
 * (+Z) zeigt bei einer Quermauer zum Abschlag. Auf geneigtem Boden steht
 * jedes Stück auf seiner eigenen Höhe, mit einem gemauerten Fuß darunter,
 * wo der Boden unter ihm abfällt.
 */
function Mauerreihe({ karte, modul, wand: w, kacheln }: { karte: Karte; modul: Object3D; wand: Wandmass; kacheln: Kacheln }): React.JSX.Element {
  const stuecke = useMemo(() => {
    const huelle = new Box3().setFromObject(modul);
    const mass = huelle.getSize(new Vector3());
    const anzahl = Math.max(1, Math.round(w.lang / MODUL_LANG));
    const jeStueck = w.lang / anzahl;
    // Ein Hauch Überlappung, damit zwischen zwei Modulen kein Spalt blitzt.
    const sx = (jeStueck * 1.02) / Math.max(1e-6, mass.x);
    const sy = MAUER_HOCH / Math.max(1e-6, mass.y);
    const sz = w.tief / Math.max(1e-6, mass.z);
    const hoch = (l: number): number => bodenAn(karte, w.x + Math.cos(w.dreh) * l, w.z - Math.sin(w.dreh) * l) - w.boden;
    return Array.from({ length: anzahl }, (_, k) => {
      const mitte = -w.lang / 2 + (k + 0.5) * jeStueck;
      const fuss = hoch(mitte);
      const kopie = modul.clone(true);
      kopie.position.set(mitte, fuss, 0);
      // Jedes zweite Stück gespiegelt, damit sich das Fugenbild nicht stur wiederholt.
      kopie.scale.set(k % 2 === 0 ? sx : -sx, sy, sz);
      const tiefster = Math.min(hoch(mitte - jeStueck / 2), hoch(mitte + jeStueck / 2));
      return { kopie, mitte, fuss, sockel: fuss - tiefster > 0.03 ? fuss - tiefster + 0.05 : 0, jeStueck };
    });
  }, [karte, modul, w]);
  return (
    <>
      {stuecke.map((st, k) => (
        <group key={k}>
          <primitive object={st.kopie} />
          {st.sockel > 0 && (
            <mesh position={[st.mitte, st.fuss - st.sockel / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[st.jeStueck, st.sockel, w.tief]} />
              <Stoff kachel={kacheln.mauer} rau={1} />
            </mesh>
          )}
        </group>
      ))}
    </>
  );
}

/**
 * Alle Mauern der Bahn. Steht eine zwischen Kamera und Ball, duckt sie sich
 * (`faktoren`): Man sieht den Ball über sie hinweg und weiß trotzdem, wo sie
 * steht.
 */
function Mauern({
  karte,
  kacheln,
  modul,
  nummern,
  faktoren,
}: {
  karte: Karte;
  kacheln: Kacheln;
  modul: Object3D | undefined;
  nummern: readonly number[];
  faktoren: Float32Array;
}): React.JSX.Element {
  const waende = useMemo(() => wandmasse(karte), [karte]);
  const gruppen = useRef<(Group | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < waende.length; i += 1) {
      const g = gruppen.current[i];
      if (g) g.scale.y = faktoren[nummern[i]] ?? 1;
    }
  });
  return (
    <group>
      {waende.map((w, i) => (
        <group
          key={i}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
          position={[w.x, w.boden, w.z]}
          rotation-y={w.dreh}
        >
          {modul ? <Mauerreihe karte={karte} modul={modul} wand={w} kacheln={kacheln} /> : <Quadermauer wand={w} kacheln={kacheln} />}
        </group>
      ))}
    </group>
  );
}

/**
 * Turm an einem freien Wandende. Mit dem gelieferten Modell, sonst aus
 * Grundkörpern — ein Turm steht immer da, weil die Mauer ohne ihn mitten im
 * Nichts endet.
 */
function Turm({ modell, mass, kacheln }: { modell: Object3D | undefined; mass: number; kacheln: Kacheln }): React.JSX.Element {
  const geo = useMemo(() => {
    const rumpfH = 2.1;
    return {
      rumpfH,
      // `rundUV` statt `weltUV`: Auf dem Rund verschmierte die Steintextur (Robin: „die Türme wirken weird").
      rumpf: rundUV(new CylinderGeometry(0.6, 0.68, rumpfH, 20), 2 * Math.PI * 0.64, rumpfH, 1 / 2),
      kranz: rundUV(new CylinderGeometry(0.76, 0.62, 0.34, 20), 2 * Math.PI * 0.7, 0.34, 1 / 2),
      dach: rundUV(new ConeGeometry(0.92, 1.2, 20), 2 * Math.PI * 0.6, 1.2, 1 / 1.5),
    };
  }, []);
  useEffect(
    () => () => {
      geo.rumpf.dispose();
      geo.kranz.dispose();
      geo.dach.dispose();
    },
    [geo],
  );
  if (modell) return <Aufstellung modell={modell} ort={[0, 0, 0]} hoehe={mass} />;
  const { rumpfH } = geo;
  // Der Turm aus Grundkörpern ist für Maß 2,7 gebaut.
  return (
    <group scale={mass / 2.7}>
      <mesh geometry={geo.rumpf} position={[0, rumpfH / 2, 0]} castShadow receiveShadow>
        <Stoff kachel={kacheln.mauer} farbe="#b9b3a4" rau={1} />
      </mesh>
      <mesh geometry={geo.kranz} position={[0, rumpfH + 0.17, 0]} castShadow>
        <Stoff kachel={kacheln.mauer} farbe="#c6c0b2" rau={1} ton="#f3efe6" />
      </mesh>
      {Array.from({ length: 8 }, (_, k) => {
        const w = (k / 8) * Math.PI * 2;
        return (
          <mesh key={k} position={[Math.cos(w) * 0.66, rumpfH + 0.46, Math.sin(w) * 0.66]} rotation-y={-w} castShadow>
            <boxGeometry args={[0.2, 0.26, 0.3]} />
            <Stoff kachel={kacheln.mauer} farbe="#c6c0b2" rau={1} ton="#f3efe6" />
          </mesh>
        );
      })}
      <mesh geometry={geo.dach} position={[0, rumpfH + 0.34 + 0.6, 0]} castShadow>
        <Stoff kachel={kacheln.dach} rau={0.8} />
      </mesh>
      <mesh position={[0, rumpfH + 0.34 + 1.26, 0]}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <Messing />
      </mesh>
      {/* Schießscharte nach vorn und hinten */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, rumpfH * 0.62, s * 0.62]}>
          <boxGeometry args={[0.14, 0.44, 0.08]} />
          <meshBasicMaterial color="#1b1712" />
        </mesh>
      ))}
    </group>
  );
}

function Tuerme({
  karte,
  tuerme,
  modell,
  kacheln,
  nummern,
  faktoren,
}: {
  karte: Karte;
  tuerme: readonly { x: number; y: number; mass: number }[];
  modell: Object3D | undefined;
  kacheln: Kacheln;
  nummern: readonly number[];
  faktoren: Float32Array;
}): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < tuerme.length; i += 1) {
      const g = gruppen.current[i];
      if (g) g.scale.setScalar(faktoren[nummern[i]] ?? 1);
    }
  });
  return (
    <group>
      {tuerme.map((t, i) => (
        <group
          key={i}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
          position={[t.x, bodenAn(karte, t.x, t.y), t.y]}
        >
          <Turm modell={modell} mass={t.mass} kacheln={kacheln} />
        </group>
      ))}
    </group>
  );
}

/** Das Loch mit Becherrand und Fahne, dem Boden nachgeformt. */
function Loch({ karte, farbe }: { karte: Karte; farbe: string }): React.JSX.Element {
  const [x, y] = karte.loch;
  const geo = useMemo(
    () => ({
      rand: flaecheKreis(karte, x, y, LOCH_R + 0.1, 0.014, 0, 0, 36),
      loch: flaecheKreis(karte, x, y, LOCH_R, 0.018, 0, 0, 36),
      // Ein hellerer Ring am Rand täuscht die Wand des Bechers vor.
      wand: flaecheKreis(karte, x, y, LOCH_R * 0.99, 0.02, 0, LOCH_R * 0.78, 36),
    }),
    [karte, x, y],
  );
  useEffect(
    () => () => {
      geo.rand.dispose();
      geo.loch.dispose();
      geo.wand.dispose();
    },
    [geo],
  );
  return (
    <group>
      <mesh geometry={geo.rand}>
        <meshStandardMaterial color="#efe9d6" roughness={0.7} />
      </mesh>
      <mesh geometry={geo.loch}>
        <meshBasicMaterial color="#0b120c" />
      </mesh>
      <mesh geometry={geo.wand}>
        <meshBasicMaterial color="#26352a" />
      </mesh>
      <group position={[x, bodenAn(karte, x, y), y]}>
        <Fahne hoehe={2.6} farbe={farbe} tuch={[1.05, 0.62]} />
      </group>
    </group>
  );
}

/** Abschlagmatte mit heller Kante — auf die Bahn beschnitten, damit sie an einem Abschlag nahe der Bande nicht darüber hinausragt. */
function Abschlagmatte({ karte, farben }: { karte: Karte; farben: readonly [string, string] }): React.JSX.Element | null {
  const start = karte.abschlaege[0];
  const geo = useMemo(() => {
    if (!start) return null;
    const rechteck = (b: number, h: number, hub: number) => {
      const x0 = Math.max(0, start[0] - b / 2);
      const x1 = Math.min(karte.breite, start[0] + b / 2);
      const y0 = Math.max(0, start[1] + 0.2 - h / 2);
      const y1 = Math.min(karte.hoehe, start[1] + 0.2 + h / 2);
      return flaecheRechteck(karte, x0, y0, Math.max(0.1, x1 - x0), Math.max(0.1, y1 - y0), hub, 0);
    };
    return { rand: rechteck(3.5, 2.5, 0.006), matte: rechteck(3.3, 2.3, 0.01) };
  }, [karte, start]);
  useEffect(
    () => () => {
      geo?.rand.dispose();
      geo?.matte.dispose();
    },
    [geo],
  );
  if (!geo) return null;
  return (
    <group>
      <mesh geometry={geo.rand} receiveShadow>
        <meshStandardMaterial color={farben[0]} roughness={1} />
      </mesh>
      <mesh geometry={geo.matte} receiveShadow>
        <meshStandardMaterial color={farben[1]} roughness={1} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Bälle, Vorschau, Kamera
 * ----------------------------------------------------------------------- */

function Namensschild({ name, farbe }: { name: string; farbe: string }): React.JSX.Element {
  const textur = useGemalt(
    256,
    72,
    (g) => {
      g.font = '800 38px system-ui, sans-serif';
      const breit = Math.min(240, g.measureText(name).width + 44);
      const links = (256 - breit) / 2;
      g.fillStyle = 'rgba(28,20,12,0.82)';
      g.beginPath();
      g.roundRect(links, 8, breit, 56, 18);
      g.fill();
      g.strokeStyle = farbe;
      g.lineWidth = 5;
      g.stroke();
      g.fillStyle = '#fff4dc';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, 128, 38, 200);
    },
    `${name}|${farbe}`,
  );
  return (
    <sprite position={[0, 1.15, 0]} scale={[1.9, 0.53, 1]}>
      <spriteMaterial map={textur} transparent depthTest={false} />
    </sprite>
  );
}

const VORSCHAU_PUNKTE = 14;

/**
 * Treibt die Partie an. Steht als ERSTES Bauteil in der Szene: Bauteile
 * melden sich in der Reihenfolge an, in der sie im Baum stehen, und so ist
 * die Zeit schon weitergelaufen, wenn alle anderen in diesem Bild den
 * Zustand und die Effekte lesen.
 */
function Uhrwerk({ quelle }: { quelle: Buehnenquelle }): null {
  useFrame((_, delta) => {
    quelle.vor(Math.min(delta, 0.1) * 1000);
  });
  return null;
}

/** Sonne, Himmelslicht und Nebel des Kurses. Der Schattenkasten deckt Bahn und Kulisse. */
function Licht({ kurs, breite, hoehe }: { kurs: Kurs3d; breite: number; hoehe: number }): React.JSX.Element {
  const licht = useRef<DirectionalLight>(null);
  const mx = breite / 2;
  const mz = hoehe / 2;
  const halb = Math.max(breite, hoehe) / 2 + 13;
  // Bei großen Bahnen rückt die Sonne weiter weg, damit sie außerhalb ihres eigenen Schattenkastens bleibt.
  const weit = Math.max(1, halb / 24);
  const s = kurs.licht;
  useEffect(() => {
    const l = licht.current;
    if (!l) return;
    l.target.position.set(mx, 0, mz);
    l.target.updateMatrixWorld();
  }, [mx, mz]);
  return (
    <>
      <fog attach="fog" args={[s.dunst, s.nebel[0], s.nebel[1]]} />
      <ambientLight color={s.umgebung.farbe} intensity={s.umgebung.staerke} />
      <hemisphereLight args={[s.halbkugel.oben, s.halbkugel.unten, s.halbkugel.staerke]} />
      <directionalLight
        ref={licht}
        castShadow
        intensity={s.sonne.staerke}
        color={s.sonne.farbe}
        position={[mx + s.sonne.von[0] * weit, s.sonne.von[1] * weit, mz + s.sonne.von[2] * weit]}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={70 * weit}
        shadow-camera-left={-halb}
        shadow-camera-right={halb}
        shadow-camera-top={halb}
        shadow-camera-bottom={-halb}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
    </>
  );
}

type Kernprops = Pick<BuehneProps, 'quelle' | 'karte' | 'loch' | 'sitz' | 'farben' | 'namen' | 'ziel' | 'onBereit'>;

interface Szenenprops extends Omit<Kernprops, 'loch'> {
  kurs: Kurs3d;
  kacheln: Kacheln;
  modelle: Readonly<Record<string, Object3D>>;
  /** Die Modelle des Kurses sind geladen (oder durch ihren Ersatz gedeckt). */
  fertig: boolean;
  /** Der Golfer, geladen vom Kern — er überdauert den Lochwechsel. */
  figuren: Golffiguren;
}

const OHNE_DACH: readonly Kachelrolle[] = KACHELROLLEN.filter((r) => r !== 'dach');
const NUR_DACH: readonly Kachelrolle[] = ['dach'];
const KEINE_ROLLEN: readonly Kachelrolle[] = [];

/**
 * Lädt, was dem KURS gehört (Kacheln, Modelle), und stellt darin die Szene
 * des laufenden Lochs auf. Der Kern bleibt über den Lochwechsel stehen: Die
 * sechs Bahnen eines Kurses teilen sich ihre Grafik, und sie je Loch neu zu
 * laden hieße, zwanzig Modelle und acht 1024er-Kacheln sechsmal in den
 * Grafikspeicher zu schieben. Neu gebaut wird je Loch nur die Szene.
 */
function Kern({ quelle, karte, loch, sitz, farben, namen, ziel, onBereit }: Kernprops): React.JSX.Element {
  const kurs = useMemo(() => kursVon(karte.kurs), [karte.kurs]);
  const wuensche = useMemo(() => modellwuensche(kurs), [kurs]);
  const { modelle, fertig } = useModelle(wuensche, kurs.ordner);
  const haupt = useKacheln(kurs, OHNE_DACH);
  // Das Dach braucht nur ein Turm aus Grundkörpern — also erst, wenn feststeht, dass das Turmmodell fehlt.
  const turmFehlt = fertig && modelle[kurs.modelle.hindernisturm.modell] === undefined;
  const dach = useKacheln(kurs, turmFehlt ? NUR_DACH : KEINE_ROLLEN);
  const kacheln = useMemo<Kacheln>(() => ({ ...haupt, dach: dach.dach }), [haupt, dach]);
  // Der Golfer gehört wie die Modelle der Leinwand, nicht dem Loch: einmal geladen, beim Abbau freigegeben.
  const figuren = useGolfFiguren();
  return (
    <Szene
      key={`${loch ?? 0}:${karte.id}`}
      quelle={quelle}
      karte={karte}
      sitz={sitz}
      farben={farben}
      namen={namen}
      ziel={ziel}
      onBereit={onBereit}
      kurs={kurs}
      kacheln={kacheln}
      modelle={modelle}
      fertig={fertig}
      figuren={figuren}
    />
  );
}

function Szene({ quelle, karte, sitz, farben, namen, ziel, onBereit, kurs, kacheln, modelle, fertig, figuren }: Szenenprops): React.JSX.Element {
  const kulisse = useMemo(() => kulisseFuer(karte, kurs), [karte, kurs]);
  const plan = useMemo(() => deckungsplan(kulisse, karte), [kulisse, karte]);
  /** Wie groß jedes Teil gerade gezeigt wird (1 = ganz) und wie groß es sein soll. */
  const faktoren = useMemo(() => new Float32Array(Math.max(1, plan.anzahl)).fill(1), [plan]);
  const gewollt = useMemo(() => new Float32Array(Math.max(1, plan.anzahl)).fill(1), [plan]);
  const netz = useMemo(() => gelaendenetz(karte), [karte]);
  const gipfel = useMemo(() => hoehenspanne(karte).hoch, [karte]);
  const boden = useMemo(() => (x: number, z: number): number => bodenAn(karte, x, z), [karte]);

  // Gemeldet je Loch: Die Szene ist neu, auch wenn die Grafik des Kurses schon vom letzten Loch da ist.
  const bereit = useRef(onBereit);
  bereit.current = onBereit;
  useEffect(() => {
    if (fertig) bereit.current?.();
  }, [fertig]);

  const baelle = useRef<(Group | null)[]>([]);
  const leiber = useRef<(Group | null)[]>([]);
  const ballstoffe = useRef<(MeshStandardMaterial | null)[]>([]);
  const blasen = useRef<(Mesh | null)[]>([]);
  const auren = useRef<(Mesh | null)[]>([]);
  /** Welche Farbe jede Aura gerade trägt — gesetzt wird nur bei einem Wechsel. */
  const aurenArt = useRef<(string | null)[]>([]);
  const eisbloecke = useRef<(Mesh | null)[]>([]);
  const schatten = useRef<(Mesh | null)[]>([]);
  const punkte = useRef<(Mesh | null)[]>([]);
  const golfer = useRef<Group>(null);
  const ort = useRef<[number, number]>([0, 0]);
  /** Nach dem Einlochen: wem die Kamera folgt (je Bild neu bestimmt, ohne neue Felder). */
  const zuschauOrt = useRef<[number, number]>([0, 0]);
  const zuschauDabei = useRef<boolean[]>([]);
  const zuschauLoch = useRef<boolean[]>([]);
  const pfad = useRef<number[]>([]);
  const pfadHoch = useRef<number[]>([]);
  const blick = useMemo(() => neuerBlick(), []);
  const soll = useMemo(() => neuerBlick(), []);
  const blickSteht = useRef(false);
  const jubel = useRef(false);
  /* Fängt mit `true` an: Am Abschlag gilt der Winkel, den der Aufrufer
     mitgibt. Erst wenn der Ball nach einem Schlag wieder liegt, schaut man
     zum Loch — vorher zielte der erste Blick auf der Torbahn genau auf die
     rechte Torkante. */
  const lagVorher = useRef(true);
  const kamera = useThree((s) => s.camera) as PerspectiveCamera;
  const groesse = useThree((s) => s.size);

  // Geometrien, die sich alle Bälle teilen.
  const formen = useMemo(
    () => ({
      ball: new SphereGeometry(BALL_R, 28, 20),
      blase: new SphereGeometry(BALL_R * 1.6, 22, 16),
      eis: new BoxGeometry(BALL_R * 2.5, BALL_R * 2.45, BALL_R * 2.5),
      fleck: new CircleGeometry(BALL_R * 1.05, 20),
      // Kein voller Ring: Die Lücken lassen ihn sichtbar kreisen.
      aura: new TorusGeometry(BALL_R * 1.5, 0.035, 6, 28, Math.PI * 1.55),
      punkt: new CircleGeometry(0.13, 14),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(formen)) g.dispose();
    },
    [formen],
  );

  /* Nach dem Aufbau ein `resize` am Fenster: Sonst bleibt die Leinwand beim
     ersten Öffnen leer, bis jemand die Fenstergröße ändert (CLAUDE.md). */
  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    return () => window.clearTimeout(t);
  }, []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const z = quelle.zustand();
    const wissen = ziel.current;
    const anteil = quelle.anteil?.() ?? 1;
    // Riesen- und Miniball: Die Größe kommt aus der Physik.
    const mass = ballMass(z, karte) / BALL_R;

    for (let s = 0; s < farben.length; s += 1) {
      const gruppe = baelle.current[s];
      const fleck = schatten.current[s];
      const b = z.baelle[s];
      if (!gruppe) continue;
      /* Vor dem ersten Schlag liegen ALLE auf demselben Abschlag und sind
         Geister (`starteLoch`). Gezeigt wird dort nur der eigene Ball — acht
         Kugeln ineinander sähen aus wie ein Fehler. */
      const da = b !== undefined && b.dabei && !b.eingelocht && (s === sitz || b.geschlagen);
      gruppe.visible = da;
      if (!da || b === undefined) {
        if (fleck) fleck.visible = false;
        continue;
      }
      quelle.ort(s, ort.current);
      const grund = boden(ort.current[0], ort.current[1]);
      let hoch = quelle.hoch(s);
      // Das alte Sprungfeld kennt keine Höhe: Die Bühne zeigt dafür einen Bogen (reines Bild).
      if (hoch - grund < 0.02) hoch += huepfer(z, b, karte, anteil);
      gruppe.position.set(ort.current[0], hoch, ort.current[1]);
      leiber.current[s]?.scale.setScalar(mass);

      // Geist: halb durchsichtig, solange er wirkt.
      const stoff = ballstoffe.current[s];
      if (stoff) {
        const geist = wirkung(b) === 'geist';
        if (stoff.transparent !== geist) {
          stoff.transparent = geist;
          stoff.opacity = geist ? 0.42 : 1;
          stoff.depthWrite = !geist;
          stoff.needsUpdate = true;
        }
      }
      // Schild: eine Blase, die leise atmet.
      const blase = blasen.current[s];
      if (blase) {
        blase.visible = haelt(b) === 'schild';
        if (blase.visible) blase.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3 + s) * 0.05);
      }
      const eis = eisbloecke.current[s];
      if (eis) eis.visible = eingefroren(b);
      // Scharf geschaltet (wirkt mit dem nächsten Schlag): ein Ring am Boden in der Farbe der Fähigkeit.
      const aura = auren.current[s];
      if (aura) {
        const art = scharf(b);
        aura.visible = art !== null;
        if (art !== null) {
          if (aurenArt.current[s] !== art) {
            aurenArt.current[s] = art;
            (aura.material as MeshBasicMaterial).color.set(FAEHIGKEITSFARBE[art] ?? '#ffffff');
          }
          aura.rotation.z = clock.elapsedTime * 2.2;
          aura.scale.setScalar(1 + Math.sin(clock.elapsedTime * 5 + s) * 0.08);
        }
      }

      // Im Flug ein Fleck am Boden: Daran sieht man, wie hoch der Ball ist und wo er herunterkommt.
      if (fleck) {
        const flug = hoch - grund;
        fleck.visible = flug > 0.06;
        if (fleck.visible) {
          fleck.position.set(ort.current[0], grund + 0.025, ort.current[1]);
          fleck.scale.setScalar(mass * (1 + Math.min(flug, 3) * 0.22));
          (fleck.material as MeshBasicMaterial).opacity = 0.42 / (1 + flug * 0.55);
        }
      }
    }

    const eigen = z.baelle[sitz];
    if (!eigen) return;
    quelle.ort(sitz, ort.current);
    const bx = ort.current[0];
    const by = ort.current[1];
    const grund = boden(bx, by);
    const ballHoch = quelle.hoch(sitz);
    const darf = quelle.darfSchlagen(sitz);
    jubel.current = eigen.eingelocht;

    // Kommt der Ball zur Ruhe, schaut man zuerst zum Loch.
    if (darf && !lagVorher.current && !wissen.zieht) {
      wissen.winkel = winkelZum(eigen.x, eigen.y, karte.loch[0], karte.loch[1]);
    }
    lagVorher.current = darf;

    // Vorschau: nur beim Ausholen, und aus der echten Physik. Die Punkte liegen auf dem Gelände.
    // Zielt der Finger eine Fähigkeit, wird nicht geschlagen — dann steht der Zielkreis da (Faehigkeitsziel).
    const zeigen = darf && wissen.zieht && wissen.kraft > 0 && !wissen.zieltFaehigkeit;
    if (zeigen) {
      vorschau(z, sitz, Math.cos(wissen.winkel), Math.sin(wissen.winkel), wissen.kraft, quelle.karten, pfad.current, VORSCHAU_PUNKTE, pfadHoch.current);
    }
    for (let i = 0; i < VORSCHAU_PUNKTE; i += 1) {
      const punkt = punkte.current[i];
      if (!punkt) continue;
      const sichtbar = zeigen && i * 2 + 1 < pfad.current.length;
      punkt.visible = sichtbar;
      if (sichtbar) {
        const px = pfad.current[i * 2];
        const py = pfad.current[i * 2 + 1];
        // Im Flug liegt der Punkt in der Luft: So sieht man den Bogen über Stufe und Schanze.
        punkt.position.set(px, Math.max(boden(px, py), pfadHoch.current[i] ?? -Infinity) + 0.03, py);
      }
    }

    /* Der Golfer läuft dem Ball nicht hinterher: Er bleibt am Abschlagort
       stehen und schaut dem Ball nach. Liegt der Ball wieder, steht er mit
       einem kleinen Hüpfer am neuen Ort — auf dem Gelände. */
    if (golfer.current) {
      const g = golfer.current;
      g.visible = !eigen.eingelocht && eigen.dabei;
      if (darf) {
        const neuDa = Math.abs(g.position.x - bx) > 0.01 || Math.abs(g.position.z - by) > 0.01;
        g.position.set(bx, grund, by);
        if (neuDa) g.scale.setScalar(0.6);
      }
      const s = g.scale.x;
      if (s < 1) g.scale.setScalar(Math.min(1, s + dt * 2.6));
    }

    // Kamera: auf dem Boden unter dem Ball, in der Schrägsicht am Bahnrand gehalten, und über jedem Gelände in der Sichtlinie.
    let halbzeit = 0.16;
    // Eingelocht: der Blick folgt einem Ball, der noch spielt — von hinten, mit Sicht aufs Loch.
    const dabeiJe = zuschauDabei.current;
    const lochJe = zuschauLoch.current;
    dabeiJe.length = z.baelle.length;
    lochJe.length = z.baelle.length;
    for (let s = 0; s < z.baelle.length; s += 1) {
      dabeiJe[s] = z.baelle[s]?.dabei ?? false;
      lochJe[s] = z.baelle[s]?.eingelocht ?? false;
    }
    const zuschau = darf ? null : zuschauSitz(dabeiJe, lochJe, sitz, wissen.zuschauWunsch);
    if (wissen.uebersicht) {
      uebersichtBlick(karte.breite, karte.hoehe, groesse.width / Math.max(1, groesse.height), kamera.fov, gipfel, soll);
      halbzeit = 0.12;
    } else if (zuschau !== null) {
      quelle.ort(zuschau, zuschauOrt.current);
      const wx = zuschauOrt.current[0];
      const wy = zuschauOrt.current[1];
      const wGrund = boden(wx, wy);
      const richtung = winkelZum(wx, wy, karte.loch[0], karte.loch[1]) + (wissen.blickDreh ?? 0);
      haltAmRand(rollBlick(wx, wy, richtung, wGrund, soll), karte.breite, karte.hoehe);
      soll.ort[1] = sichtHoehe(soll, wx, wy, wGrund, boden);
      halbzeit = 0.3;
    } else if (darf) {
      zielBlick(bx, by, wissen.winkel + (wissen.blickDreh ?? 0), wissen.kraft, grund, soll);
      soll.ort[1] = sichtHoehe(soll, bx, by, grund, boden);
      halbzeit = wissen.zieht ? 0.07 : 0.2;
    } else {
      haltAmRand(rollBlick(bx, by, wissen.winkel + (wissen.blickDreh ?? 0), grund, soll), karte.breite, karte.hoehe);
      soll.ort[1] = sichtHoehe(soll, bx, by, grund, boden);
      halbzeit = 0.28;
    }
    if (!blickSteht.current) {
      blickSteht.current = true;
      fuehreNach(blick, soll, 1);
    } else {
      fuehreNach(blick, soll, folgeAnteil(dt, halbzeit));
    }
    kamera.position.set(blick.ort[0], blick.ort[1], blick.ort[2]);
    kamera.lookAt(blick.ziel[0], blick.ziel[1], blick.ziel[2]);

    /* Was zwischen Kamera und Ball steht, duckt sich weg: Kulisse und Türme
       schrumpfen, Mauern werden flach. In der Übersicht steht alles. */
    gewollt.fill(1);
    if (!wissen.uebersicht) {
      const liste = plan.verdecker;
      for (let i = 0; i < liste.length; i += 1) {
        const v = liste[i];
        if (verdeckt(blick.ort[0], blick.ort[1], blick.ort[2], bx, ballHoch + BALL_R, by, v.x, v.y, v.radius, v.oben)) gewollt[v.gruppe] = GEDUCKT;
      }
    }
    const zug = folgeAnteil(dt, 0.08);
    for (let i = 0; i < plan.anzahl; i += 1) faktoren[i] += (gewollt[i] - faktoren[i]) * zug;
  });

  const m = kurs.modelle;
  return (
    <>
      <Uhrwerk quelle={quelle} />
      <Licht kurs={kurs} breite={karte.breite} hoehe={karte.hoehe} />

      <Umgebung
        breite={karte.breite}
        hoehe={karte.hoehe}
        kurs={kurs}
        kulisse={kulisse}
        plan={plan}
        faktoren={faktoren}
        modelle={modelle}
        kacheln={kacheln}
        jubel={jubel}
      />
      <Gelaende karte={karte} netz={netz} kacheln={kacheln} deckleiste={kurs.deckleiste} />
      <Mauern karte={karte} kacheln={kacheln} modul={modelle[m.bahnmauer.modell]} nummern={plan.wand} faktoren={faktoren} />
      <Tuerme karte={karte} tuerme={kulisse.tuerme} modell={modelle[m.hindernisturm.modell]} kacheln={kacheln} nummern={plan.turm} faktoren={faktoren} />
      <Zonen karte={karte} kacheln={kacheln} quelle={quelle} />
      <Abschlagmatte karte={karte} farben={kurs.matte} />
      <Loch karte={karte} farbe={kurs.lochfahne} />
      <Kisten karte={karte} quelle={quelle} />
      <Bombe karte={karte} quelle={quelle} />
      <Faehigkeitsziel karte={karte} quelle={quelle} sitz={sitz} ziel={ziel} />
      <Wetter karte={karte} quelle={quelle} />
      <Ballzauber karte={karte} quelle={quelle} sitze={farben.length} />
      <Funkenflug karte={karte} quelle={quelle} farben={farben} />

      {farben.map((farbe, s) => (
        <group key={s}>
          <group
            ref={(g) => {
              baelle.current[s] = g;
            }}
            visible={false}
          >
            {/* Der Leib wächst und schrumpft um den Punkt, an dem der Ball den Boden berührt. */}
            <group
              ref={(g) => {
                leiber.current[s] = g;
              }}
            >
              <mesh geometry={formen.ball} position={[0, BALL_R, 0]} castShadow>
                <meshStandardMaterial
                  ref={(st) => {
                    ballstoffe.current[s] = st;
                  }}
                  color={farbe}
                  roughness={0.22}
                  metalness={0.05}
                />
              </mesh>
              <mesh
                ref={(b) => {
                  blasen.current[s] = b;
                }}
                geometry={formen.blase}
                position={[0, BALL_R, 0]}
                visible={false}
              >
                <meshBasicMaterial color={FAEHIGKEITSFARBE.schild} transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
              </mesh>
              <mesh
                ref={(e) => {
                  eisbloecke.current[s] = e;
                }}
                geometry={formen.eis}
                position={[0, BALL_R * 1.2, 0]}
                rotation-y={0.4}
                visible={false}
              >
                <meshStandardMaterial color="#bfe9ff" transparent opacity={0.58} roughness={0.08} metalness={0.2} depthWrite={false} />
              </mesh>
              <mesh
                ref={(a) => {
                  auren.current[s] = a;
                }}
                geometry={formen.aura}
                position={[0, 0.05, 0]}
                rotation-x={-Math.PI / 2}
                visible={false}
              >
                <meshBasicMaterial transparent opacity={0.9} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
              </mesh>
            </group>
            {s !== sitz && <Namensschild name={namen[s] ?? ''} farbe={farbe} />}
          </group>
          <mesh
            ref={(f) => {
              schatten.current[s] = f;
            }}
            geometry={formen.fleck}
            rotation-x={-Math.PI / 2}
            visible={false}
          >
            <meshBasicMaterial color="#000000" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {Array.from({ length: VORSCHAU_PUNKTE }, (_, i) => (
        <mesh
          key={i}
          ref={(p) => {
            punkte.current[i] = p;
          }}
          geometry={formen.punkt}
          rotation-x={-Math.PI / 2}
          scale={1 - i * 0.03}
          visible={false}
        >
          <meshBasicMaterial color="#fff6d8" transparent opacity={0.9 - i * 0.04} depthWrite={false} />
        </mesh>
      ))}

      <group ref={golfer}>
        <GolfPinguin ziel={ziel} farbe={farben[sitz] ?? '#ffffff'} figuren={figuren} />
      </group>
    </>
  );
}

/* --------------------------------------------------------------------------
 * Die Bühne
 * ----------------------------------------------------------------------- */

/** Die Bühne mit eigener Leinwand — oder die Draufsicht, wenn es kein WebGL gibt. */
function Rahmen(props: BuehneProps): React.JSX.Element {
  const { quelle, karte, loch, sitz, farben, namen, ziel, onRueckfall, onBereit, flach } = props;
  /** Was der Leinwand unterwegs zugestoßen ist: verlorener Kontext, gescheiterter Renderer, Fehler in der Szene. */
  const [panne, setPanne] = useState<Rueckfallgrund | null>(null);
  // Geprüft, bevor die Leinwand entsteht: Ein gescheiterter Aufbau ließe eine leere Fläche zurück.
  const webgl = useMemo(() => hatWebgl(), []);
  const grund: Rueckfallgrund | null = flach ? 'gewuenscht' : !webgl ? 'kein-webgl' : panne;
  /* Der Renderer wird hier gebaut statt in der Leinwand: Scheitert sein
     Kontext trotz bestandenem Vortest, kommt die Draufsicht (fehlerfest).
     Dieselben Grundwerte wie sonst, die die Leinwand mitgibt. */
  const bauen = useMemo(
    () =>
      fehlerfest(
        (standard: WebGLRendererParameters) => new WebGLRenderer(standard),
        () => setPanne((alt) => alt ?? 'kein-webgl'),
      ),
    [],
  );
  const melde = useRef(onRueckfall);
  melde.current = onRueckfall;
  const bereit = useRef(onBereit);
  bereit.current = onBereit;
  /* Gemeldet wird auch die Rückkehr (`null`), damit der Hinweis „von oben"
     wieder verschwindet, wenn 3D nach einem verlorenen Kontext zurückkommt. */
  const gemeldet = useRef<Rueckfallgrund | null>(null);
  useEffect(() => {
    if (grund === gemeldet.current) return;
    gemeldet.current = grund;
    melde.current?.(grund);
    // Die Draufsicht braucht nichts zu laden.
    if (grund !== null) bereit.current?.();
  }, [grund]);

  /*
   * Ein verlorener Kontext ist oft vorübergehend: iOS nimmt ihn einer App,
   * die eine Weile im Hintergrund lag, und gibt danach gern einen neuen.
   * Bis zum 04.12.2026 blieb die Partie dann bis zum letzten Loch in der
   * Draufsicht. Jetzt versucht das nächste Loch eine frische Leinwand — am
   * Lochwechsel, weil dort die Szene ohnehin neu entsteht und die
   * Scorepause das Laden verdeckt. Höchstens `NEUVERSUCHE`-mal: Ein Gerät,
   * dem der Speicher wirklich fehlt, verlöre ihn sonst an jedem Loch neu.
   */
  const versuche = useRef(0);
  const lochBeiPanne = useRef(loch);
  useEffect(() => {
    if (panne !== 'kontext-verloren') {
      lochBeiPanne.current = loch;
      return;
    }
    if (loch === lochBeiPanne.current || versuche.current >= NEUVERSUCHE) return;
    versuche.current += 1;
    lochBeiPanne.current = loch;
    setPanne(null);
  }, [panne, loch]);

  const abbau = useRef<(() => void) | null>(null);
  useEffect(() => () => abbau.current?.(), []);

  if (grund !== null) return <Rueckfall quelle={quelle} karte={karte} sitz={sitz} farben={farben} ziel={ziel} />;
  return (
    <Leinwandwache onFehler={() => setPanne((alt) => alt ?? 'fehler')}>
      <Canvas
        gl={bauen}
        /* „percentage" (PCFShadowMap) statt des bloßen `shadows`: Das setzt
           PCFSoftShadowMap, das three seit r18x verwirft — es zeichnet dann
           ohnehin PCF, warnt aber bei jedem Neuaufbau der Leinwand in die
           Konsole und markiert die Schattenkarte jedes Mal als neu. */
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: 68, near: 0.1, far: 260, position: [karte.breite / 2, 9, karte.hoehe + 8] }}
        onCreated={({ gl }) => {
          /* Geht der Grafikkontext verloren (knapper Speicher, lange im
             Hintergrund), bliebe die Leinwand schwarz. Dann lieber die
             Draufsicht: Die Partie läuft weiter. */
          const leinwand = gl.domElement;
          const weg = (e: Event): void => {
            e.preventDefault();
            setPanne((alt) => alt ?? 'kontext-verloren');
          };
          leinwand.addEventListener('webglcontextlost', weg);
          // Nach einem Neuversuch ist es eine neue Leinwand; die alte gibt ihren Händler ab.
          abbau.current?.();
          abbau.current = () => leinwand.removeEventListener('webglcontextlost', weg);
        }}
      >
        {/* Je Loch wird im Kern die SZENE neu gebaut, nicht die Leinwand. */}
        <Kern quelle={quelle} karte={karte} loch={loch} sitz={sitz} farben={farben} namen={namen} ziel={ziel} onBereit={onBereit} />
      </Canvas>
    </Leinwandwache>
  );
}

/**
 * Die Bühne. Steht sie schon IN einer Leinwand von `@react-three/fiber`
 * (so war die erste Stilprobe gebaut), zeichnet sie nur die Szene — einen
 * Rückfall kann sie dann nicht zeigen, den muss der bauen, dem die Leinwand
 * gehört. Der übliche Weg ist der ohne: Sie bringt ihre Leinwand selbst mit.
 */
export function Buehne(props: BuehneProps): React.JSX.Element {
  const inLeinwand = useContext(FiberKontext) != null;
  if (inLeinwand) {
    const { quelle, karte, loch, sitz, farben, namen, ziel, onBereit } = props;
    return <Kern quelle={quelle} karte={karte} loch={loch} sitz={sitz} farben={farben} namen={namen} ziel={ziel} onBereit={onBereit} />;
  }
  return <Rahmen {...props} />;
}
