/**
 * Die 3D-Bühne von „Golf neu": baut aus einer `Karte` eine Bahn zum Anfassen.
 *
 * **Die Bühne rechnet keine Regel.** Sie liest Ballorte und Bahngeometrie und
 * stellt sie in den Raum; wo der Ball hinrollt, weiß allein die Physik. Auch
 * die gepunktete Vorschau kommt aus `vorschau` (eingabe.ts), also aus
 * derselben `schritt`-Funktion wie die Partie.
 *
 * Achsen: Bahn-x ist Welt-X, Bahn-y ist Welt-Z, Welt-Y zeigt nach oben
 * (siehe kamera3d.ts).
 *
 * Aufteilung: Hier stehen Bahn, Bälle, Vorschau, Licht und Kamera. Alles
 * drumherum (Himmel, Hügel, Hofplatz, Kulisse) steht in `Umgebung.tsx`, das
 * Laden von Kacheln und Modellen in `stoffe.tsx`.
 *
 * **Schatten:** Seit der zweiten Fassung wirft EIN Richtungslicht echte
 * Schatten über die ganze Bahn. Die erste Fassung kam mit weichen Flecken
 * unter Ball und Figur aus und sah dadurch flach aus (Robin: „nicht
 * detailreich genug"). Die Szene ist klein und steht still; eine
 * Schattenkarte von 2048 trägt das auch auf dem Handy.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Box3,
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  type DirectionalLight,
  type Group,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  type Texture,
  Vector3,
} from 'three';

import { vorschau } from '../eingabe';
import { type Karte, istKreis, istRechteck } from '../karte';
import { BALL_R, LOCH_R } from '../physik';
import { GolfPinguin } from './GolfPinguin';
import {
  type Blick3,
  type Vektor3,
  folgeAnteil,
  naehere,
  rollBlick,
  uebersichtBlick,
  winkelZum,
  zielBlick,
} from './kamera3d';
import type { Buehnenquelle } from './quelle';
import { Aufstellung, Messing, Stoff, rundUV, useGemalt, useKachel, useModelle, weltUV } from './stoffe';
import { DUNST, Fahne, type Kulisse, Umgebung } from './Umgebung';

/** Höhe der Holzbande am Rand und der Mauern in der Bahn. */
const BANDE_H = 0.5;
const MAUER_H = 0.75;
const BANDE_T = 0.5;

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
}

export interface BuehneProps {
  /** Die Partie (quelle.ts): örtlicher Lauf oder echter Tisch. */
  quelle: Buehnenquelle;
  /**
   * Die Bahn, die gerade gespielt wird. Eigens gereicht und nicht aus der
   * Quelle gelesen, damit die Bühne beim Lochwechsel neu aufbaut: Der
   * Aufrufer gibt ihr dann einen neuen `key`.
   */
  karte: Karte;
  kulisse: Kulisse;
  /** Türme auf Wandenden (Mittelpunkt in Bahnkoordinaten). */
  tuerme: readonly { x: number; y: number }[];
  /** Der eigene Sitz. */
  sitz: number;
  /** Farbe je Sitz. */
  farben: readonly string[];
  /** Name je Sitz, für die Fähnchen der Mitspieler. */
  namen: readonly string[];
  ziel: React.MutableRefObject<Zielwissen>;
}

interface Kacheln {
  rasen: Texture | null;
  holz: Texture | null;
  mauer: Texture | null;
  sand: Texture | null;
  wasser: Texture | null;
  dach: Texture | null;
}

/* --------------------------------------------------------------------------
 * Die Bahn
 * ----------------------------------------------------------------------- */

function Bahn({ karte, kacheln, mauermodul }: { karte: Karte; kacheln: Kacheln; mauermodul: Object3D | undefined }): React.JSX.Element {
  const { breite, hoehe } = karte;

  const geo = useMemo(() => {
    // Eine Kachel je 4 Einheiten: Die Mähstreifen der Kachel werden so rund eine Einheit breit.
    const boden = weltUV(new PlaneGeometry(breite, hoehe), 1 / 4);
    const rand = [
      // oben, unten, links, rechts — außen um die Bahn herum
      { g: weltUV(new BoxGeometry(breite + BANDE_T * 2, BANDE_H, BANDE_T), 1 / 2), p: [breite / 2, BANDE_H / 2, -BANDE_T / 2], quer: true, lang: breite + BANDE_T * 2 },
      { g: weltUV(new BoxGeometry(breite + BANDE_T * 2, BANDE_H, BANDE_T), 1 / 2), p: [breite / 2, BANDE_H / 2, hoehe + BANDE_T / 2], quer: true, lang: breite + BANDE_T * 2 },
      { g: weltUV(new BoxGeometry(BANDE_T, BANDE_H, hoehe), 1 / 2), p: [-BANDE_T / 2, BANDE_H / 2, hoehe / 2], quer: false, lang: hoehe },
      { g: weltUV(new BoxGeometry(BANDE_T, BANDE_H, hoehe), 1 / 2), p: [breite + BANDE_T / 2, BANDE_H / 2, hoehe / 2], quer: false, lang: hoehe },
    ].map((r) => ({
      ...r,
      // Deckleiste: quer zur Bande gekachelt, damit sie sich von den Bohlen darunter absetzt.
      deckel: weltUV(
        r.quer ? new BoxGeometry(r.lang + 0.06, 0.08, BANDE_T + 0.14) : new BoxGeometry(BANDE_T + 0.14, 0.08, r.lang + 0.06),
        1 / 1.2,
      ),
    })) as { g: BoxGeometry; deckel: BoxGeometry; p: Vektor3; quer: boolean; lang: number }[];
    const waende = karte.waende.map((w) => {
      if (istRechteck(w)) {
        const quer = w.w >= w.h;
        const lang = Math.max(w.w, w.h);
        const tief = Math.min(w.w, w.h);
        return {
          // Immer längs der lokalen X-Achse gebaut und gedreht, damit die Steinlagen waagerecht laufen.
          g: weltUV(new BoxGeometry(lang, MAUER_H, tief), 1 / 2),
          p: [w.x + w.w / 2, MAUER_H / 2, w.y + w.h / 2] as Vektor3,
          dreh: quer ? 0 : Math.PI / 2,
          lang,
          tief,
        };
      }
      const lang = Math.hypot(w.bx - w.ax, w.by - w.ay);
      return {
        g: weltUV(new BoxGeometry(lang, MAUER_H, w.dicke), 1 / 2),
        p: [(w.ax + w.bx) / 2, MAUER_H / 2, (w.ay + w.by) / 2] as Vektor3,
        dreh: -Math.atan2(w.by - w.ay, w.bx - w.ax),
        lang,
        tief: w.dicke,
      };
    });
    return { boden, rand, waende };
  }, [karte, breite, hoehe]);

  useEffect(
    () => () => {
      geo.boden.dispose();
      for (const r of geo.rand) {
        r.g.dispose();
        r.deckel.dispose();
      }
      for (const w of geo.waende) w.g.dispose();
    },
    [geo],
  );

  const ecken: Vektor3[] = [
    [-BANDE_T / 2, 0, -BANDE_T / 2],
    [breite + BANDE_T / 2, 0, -BANDE_T / 2],
    [-BANDE_T / 2, 0, hoehe + BANDE_T / 2],
    [breite + BANDE_T / 2, 0, hoehe + BANDE_T / 2],
  ];

  return (
    <group>
      <mesh geometry={geo.boden} rotation-x={-Math.PI / 2} position={[breite / 2, 0, hoehe / 2]} receiveShadow>
        <Stoff kachel={kacheln.rasen} farbe="#4f9a4a" rau={1} />
      </mesh>

      {geo.rand.map((r, i) => {
        const nieten = Math.max(1, Math.round(r.lang / 2.4));
        return (
          <group key={i} position={r.p}>
            <mesh geometry={r.g} castShadow receiveShadow>
              <Stoff kachel={kacheln.holz} farbe="#8a5a2b" rau={0.8} />
            </mesh>
            {/* Deckleiste: etwas breiter und heller, wie ein Handlauf. */}
            <mesh geometry={r.deckel} position={[0, BANDE_H / 2 + 0.04, 0]} castShadow receiveShadow>
              <Stoff kachel={kacheln.holz} farbe="#b98850" rau={0.7} ton="#f6d9ae" />
            </mesh>
            {/* Messingnieten in gleichem Abstand. */}
            {Array.from({ length: nieten }, (_, k) => {
              const lage = -r.lang / 2 + (k + 0.5) * (r.lang / nieten);
              return (
                <mesh key={k} position={r.quer ? [lage, BANDE_H / 2 + 0.09, 0] : [0, BANDE_H / 2 + 0.09, lage]}>
                  <sphereGeometry args={[0.07, 8, 6]} />
                  <Messing />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {ecken.map((e, i) => (
        <group key={i} position={e}>
          <mesh position={[0, BANDE_H / 2 + 0.1, 0]} castShadow>
            <cylinderGeometry args={[0.38, 0.42, BANDE_H + 0.2, 14]} />
            <meshStandardMaterial color="#6f4522" roughness={0.8} />
          </mesh>
          <mesh position={[0, BANDE_H + 0.27, 0]}>
            <sphereGeometry args={[0.2, 14, 10]} />
            <Messing />
          </mesh>
        </group>
      ))}

      {geo.waende.map((w, i) =>
        mauermodul ? (
          <group key={i} position={[w.p[0], 0, w.p[2]]} rotation-y={w.dreh}>
            <Mauerreihe modul={mauermodul} lang={w.lang} tief={w.tief} />
          </group>
        ) : (
          <Quadermauer key={i} wand={w} kachel={kacheln.mauer} />
        ),
      )}

      {karte.zonen.map((zone, i) => {
        if (zone.art !== 'sand' && zone.art !== 'wasser' && zone.art !== 'eis') return null;
        const kachel = zone.art === 'sand' ? kacheln.sand : zone.art === 'wasser' ? kacheln.wasser : null;
        const farbe = zone.art === 'sand' ? '#e6d3a3' : zone.art === 'wasser' ? '#3f8fd0' : '#cfeaf5';
        const saum = zone.art === 'sand' ? '#b9a26b' : '#2c6aa0';
        if (istKreis(zone)) {
          return (
            <group key={i} position={[zone.x, 0, zone.y]}>
              <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, 0]} receiveShadow>
                <circleGeometry args={[zone.r + 0.12, 40]} />
                <meshStandardMaterial color={saum} roughness={1} />
              </mesh>
              <Flaechenkreis r={zone.r} kachel={kachel} farbe={farbe} ton={zone.art === 'sand' ? '#efdfbb' : '#ffffff'} />
            </group>
          );
        }
        return (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[zone.x + zone.w / 2, 0.012, zone.y + zone.h / 2]} receiveShadow>
            <planeGeometry args={[zone.w, zone.h]} />
            <Stoff kachel={kachel} farbe={farbe} rau={1} />
          </mesh>
        );
      })}

      {/* Abschlagmatte mit heller Kante */}
      <group position={[karte.abschlaege[0][0], 0, karte.abschlaege[0][1] + 0.2]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, 0]} receiveShadow>
          <planeGeometry args={[3.5, 2.5]} />
          <meshStandardMaterial color="#e8dfc6" roughness={1} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} receiveShadow>
          <planeGeometry args={[3.3, 2.3]} />
          <meshStandardMaterial color="#2c6a36" roughness={1} />
        </mesh>
      </group>

      <Loch x={karte.loch[0]} y={karte.loch[1]} />
    </group>
  );
}

interface Wandmass {
  g: BoxGeometry;
  p: Vektor3;
  dreh: number;
  lang: number;
  tief: number;
}

/** Die Mauer als Quader mit Zinnen — der Rückfall, solange das Mauermodul fehlt. */
function Quadermauer({ wand: w, kachel }: { wand: Wandmass; kachel: Texture | null }): React.JSX.Element {
  const anzahl = Math.max(1, Math.floor(w.lang / 0.8));
  return (
    <group position={w.p} rotation-y={w.dreh}>
      <mesh geometry={w.g} castShadow receiveShadow>
        <Stoff kachel={kachel} farbe="#c9b48a" rau={1} ton="#f0d9ac" />
      </mesh>
      {/* Zinnen: jede zweite Stelle ein Stein, wie auf einer Burgmauer. */}
      {Array.from({ length: anzahl }, (_, k) => k)
        .filter((k) => k % 2 === 0)
        .map((k) => (
          <mesh key={k} position={[-w.lang / 2 + (k + 0.5) * (w.lang / anzahl), MAUER_H / 2 + 0.12, 0]} castShadow>
            <boxGeometry args={[(w.lang / anzahl) * 0.92, 0.24, w.tief]} />
            <Stoff kachel={kachel} farbe="#d6c39c" rau={1} ton="#f7e3b9" />
          </mesh>
        ))}
    </group>
  );
}

/** Höhe der gereihten Mauer samt Zinnen und Länge, die ein Modul ungefähr bekommt. */
const MODUL_HOCH = 1.0;
const MODUL_LANG = 1.3;

/**
 * Die Mauer aus dem gelieferten Modul (`bahnmauer.glb`), so oft gereiht, wie
 * die Wand lang ist, und auf ihre Dicke gestreckt. Die Physik kennt nur den
 * Quader darunter: Länge und Dicke der Reihe sind genau die der Wand, damit
 * der Ball dort abprallt, wo man die Mauer sieht.
 *
 * Die Reihe liegt längs der lokalen X-Achse; die schöne Seite des Moduls
 * (+Z) zeigt bei einer Quermauer zum Abschlag.
 */
function Mauerreihe({ modul, lang, tief }: { modul: Object3D; lang: number; tief: number }): React.JSX.Element {
  const stuecke = useMemo(() => {
    const huelle = new Box3().setFromObject(modul);
    const mass = huelle.getSize(new Vector3());
    const anzahl = Math.max(1, Math.round(lang / MODUL_LANG));
    const jeStueck = lang / anzahl;
    // Ein Hauch Überlappung, damit zwischen zwei Modulen kein Spalt blitzt.
    const sx = (jeStueck * 1.02) / Math.max(1e-6, mass.x);
    const sy = MODUL_HOCH / Math.max(1e-6, mass.y);
    const sz = tief / Math.max(1e-6, mass.z);
    return Array.from({ length: anzahl }, (_, k) => {
      const kopie = modul.clone(true);
      kopie.position.set(-lang / 2 + (k + 0.5) * jeStueck, 0, 0);
      // Jedes zweite Stück gespiegelt, damit sich das Fugenbild nicht stur wiederholt.
      kopie.scale.set(k % 2 === 0 ? sx : -sx, sy, sz);
      return kopie;
    });
  }, [modul, lang, tief]);
  return (
    <>
      {stuecke.map((st, k) => (
        <primitive key={k} object={st} />
      ))}
    </>
  );
}

/** Kreisfläche mit gekachelter Textur. Eigene Geometrie, weil `weltUV` sie umschreibt. */
function Flaechenkreis({ r, kachel, farbe, ton }: { r: number; kachel: Texture | null; farbe: string; ton: string }): React.JSX.Element {
  const geo = useMemo(() => weltUV(new CircleGeometry(r, 48), 1 / 3), [r]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} rotation-x={-Math.PI / 2} position={[0, 0.012, 0]} receiveShadow>
      <Stoff kachel={kachel} farbe={farbe} rau={1} ton={ton} />
    </mesh>
  );
}

/** Das Loch mit Becherrand und Fahne. */
function Loch({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <group position={[x, 0, y]}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.014, 0]}>
        <circleGeometry args={[LOCH_R + 0.1, 36]} />
        <meshStandardMaterial color="#efe9d6" roughness={0.7} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.018, 0]}>
        <circleGeometry args={[LOCH_R, 36]} />
        <meshBasicMaterial color="#0b120c" />
      </mesh>
      {/* Ein hellerer Ring am Rand täuscht die Wand des Bechers vor. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
        <ringGeometry args={[LOCH_R * 0.78, LOCH_R * 0.99, 36]} />
        <meshBasicMaterial color="#26352a" />
      </mesh>
      <Fahne hoehe={2.6} farbe="#c8322b" tuch={[1.05, 0.62]} />
    </group>
  );
}

/**
 * Turm am Tor. Mit dem gelieferten Modell, sonst aus Grundkörpern — ein Turm
 * steht immer da, weil die Mauer ohne ihn mitten im Nichts endet.
 */
function Torturm({ x, y, modell, kacheln }: { x: number; y: number; modell: Object3D | undefined; kacheln: Kacheln }): React.JSX.Element {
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
  if (modell) return <Aufstellung modell={modell} ort={[x, 0, y]} hoehe={2.7} />;
  const { rumpfH } = geo;
  return (
    <group position={[x, 0, y]}>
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
        <Stoff kachel={kacheln.dach} farbe="#a8372c" rau={0.8} />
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
/** Modelle, die die Bühne selbst braucht; die der Kulisse kommen dazu. */
const EIGENE_MODELLE = ['turm', 'zuschauer', 'bahnmauer'];

function Szene({ quelle, karte, kulisse, tuerme, sitz, farben, namen, ziel }: BuehneProps): React.JSX.Element {
  const kacheln: Kacheln = {
    rasen: useKachel('burgrasen'),
    holz: useKachel('holz'),
    mauer: useKachel('mauer'),
    sand: useKachel('sand'),
    wasser: useKachel('wasser'),
    dach: useKachel('dach'),
  };
  const wiese = useKachel('wiese');
  const pflaster = useKachel('pflaster');
  const modelle = useModelle([...EIGENE_MODELLE, ...kulisse.teile.map((t) => t.modell)]);
  const baelle = useRef<(Group | null)[]>([]);
  const punkte = useRef<(Mesh | null)[]>([]);
  const golfer = useRef<Group>(null);
  const licht = useRef<DirectionalLight>(null);
  const ort = useRef<[number, number]>([0, 0]);
  const pfad = useRef<number[]>([]);
  const blick = useRef<Blick3 | null>(null);
  const jubel = useRef(false);
  /* Fängt mit `true` an: Am Abschlag gilt der Winkel, den der Aufrufer
     mitgibt (auf dieser Bahn das Tor). Erst wenn der Ball nach einem Schlag
     wieder liegt, schaut man zum Loch — vorher zielte der erste Blick genau
     auf die rechte Torkante. */
  const lagVorher = useRef(true);
  const kamera = useThree((s) => s.camera) as PerspectiveCamera;
  const groesse = useThree((s) => s.size);
  const mx = karte.breite / 2;
  const mz = karte.hoehe / 2;

  /* Nach dem Aufbau ein `resize` am Fenster: Sonst bleibt die Leinwand beim
     ersten Öffnen leer, bis jemand die Fenstergröße ändert (CLAUDE.md). */
  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    return () => window.clearTimeout(t);
  }, []);

  // Das Licht zielt auf die Bahnmitte; sein Schattenkasten deckt Bahn und Kulisse.
  useEffect(() => {
    const l = licht.current;
    if (!l) return;
    l.target.position.set(mx, 0, mz);
    l.target.updateMatrixWorld();
  }, [mx, mz]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    quelle.vor(dt * 1000);
    const z = quelle.zustand();
    const wissen = ziel.current;

    for (let s = 0; s < z.baelle.length; s += 1) {
      const gruppe = baelle.current[s];
      const b = z.baelle[s];
      if (!gruppe) continue;
      quelle.ort(s, ort.current);
      gruppe.position.set(ort.current[0], quelle.hoch(s), ort.current[1]);
      /* Vor dem ersten Schlag liegen ALLE auf demselben Abschlag und sind
         Geister (`starteLoch`). Gezeigt wird dort nur der eigene Ball — acht
         Kugeln ineinander sähen aus wie ein Fehler. */
      gruppe.visible = b.dabei && !b.eingelocht && (s === sitz || b.geschlagen);
    }

    const eigen = z.baelle[sitz];
    if (!eigen) return;
    quelle.ort(sitz, ort.current);
    const bx = ort.current[0];
    const by = ort.current[1];
    const darf = quelle.darfSchlagen(sitz);
    jubel.current = eigen.eingelocht;

    // Kommt der Ball zur Ruhe, schaut man zuerst zum Loch.
    if (darf && !lagVorher.current && !wissen.zieht) {
      wissen.winkel = winkelZum(eigen.x, eigen.y, karte.loch[0], karte.loch[1]);
    }
    lagVorher.current = darf;

    // Vorschau: nur beim Ausholen, und aus der echten Physik.
    const zeigen = darf && wissen.zieht && wissen.kraft > 0;
    if (zeigen) {
      vorschau(z, sitz, Math.cos(wissen.winkel), Math.sin(wissen.winkel), wissen.kraft, quelle.karten, pfad.current, VORSCHAU_PUNKTE);
    }
    for (let i = 0; i < VORSCHAU_PUNKTE; i += 1) {
      const punkt = punkte.current[i];
      if (!punkt) continue;
      const da = zeigen && i * 2 + 1 < pfad.current.length;
      punkt.visible = da;
      if (da) punkt.position.set(pfad.current[i * 2], 0.03, pfad.current[i * 2 + 1]);
    }

    /* Der Golfer läuft dem Ball nicht hinterher: Er bleibt am Abschlagort
       stehen und schaut dem Ball nach. Liegt der Ball wieder, steht er mit
       einem kleinen Hüpfer am neuen Ort. */
    if (golfer.current) {
      const g = golfer.current;
      g.visible = !eigen.eingelocht && eigen.dabei;
      if (darf) {
        const neuDa = Math.abs(g.position.x - bx) > 0.01 || Math.abs(g.position.z - by) > 0.01;
        if (neuDa) {
          g.position.set(bx, 0, by);
          g.scale.setScalar(0.6);
        }
      }
      const s = g.scale.x;
      if (s < 1) g.scale.setScalar(Math.min(1, s + dt * 2.6));
    }

    // Kamera
    let soll: Blick3;
    let halbzeit = 0.16;
    if (wissen.uebersicht) {
      soll = uebersichtBlick(karte.breite, karte.hoehe, groesse.width / Math.max(1, groesse.height), kamera.fov);
      halbzeit = 0.12;
    } else if (darf) {
      soll = zielBlick(bx, by, wissen.winkel, wissen.kraft);
      halbzeit = wissen.zieht ? 0.07 : 0.2;
    } else {
      soll = rollBlick(bx, by, wissen.winkel);
      halbzeit = 0.28;
    }
    const jetzt = blick.current;
    if (!jetzt) {
      blick.current = soll;
    } else {
      const a = folgeAnteil(dt, halbzeit);
      blick.current = { ort: naehere(jetzt.ort, soll.ort, a), ziel: naehere(jetzt.ziel, soll.ziel, a) };
    }
    const b3 = blick.current;
    kamera.position.set(b3.ort[0], b3.ort[1], b3.ort[2]);
    kamera.lookAt(b3.ziel[0], b3.ziel[1], b3.ziel[2]);
  });

  return (
    <>
      <fog attach="fog" args={[DUNST, 55, 170]} />
      <ambientLight intensity={0.75} />
      <hemisphereLight args={['#e6f3ff', '#6c7a4e', 0.6]} />
      <directionalLight
        ref={licht}
        castShadow
        intensity={1.9}
        color="#fff3dc"
        position={[mx - 11, 21, mz + 9]}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={70}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />

      <Umgebung
        breite={karte.breite}
        hoehe={karte.hoehe}
        kulisse={kulisse}
        modelle={modelle}
        wiese={wiese}
        pflaster={pflaster}
        jubel={jubel}
      />
      <Bahn karte={karte} kacheln={kacheln} mauermodul={modelle.bahnmauer} />
      {tuerme.map((t, i) => (
        <Torturm key={i} x={t.x} y={t.y} modell={modelle.turm} kacheln={kacheln} />
      ))}

      {farben.map((farbe, s) => (
        <group
          key={s}
          ref={(g) => {
            baelle.current[s] = g;
          }}
        >
          <mesh position={[0, BALL_R, 0]} castShadow>
            <sphereGeometry args={[BALL_R, 28, 20]} />
            <meshStandardMaterial color={farbe} roughness={0.22} metalness={0.05} />
          </mesh>
          {s !== sitz && <Namensschild name={namen[s] ?? ''} farbe={farbe} />}
        </group>
      ))}

      {Array.from({ length: VORSCHAU_PUNKTE }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            punkte.current[i] = m;
          }}
          rotation-x={-Math.PI / 2}
          visible={false}
        >
          <circleGeometry args={[0.13 - i * 0.004, 14]} />
          <meshBasicMaterial color="#fff6d8" transparent opacity={0.9 - i * 0.04} depthWrite={false} />
        </mesh>
      ))}

      <group ref={golfer}>
        <GolfPinguin ziel={ziel} farbe={farben[sitz] ?? '#ffffff'} />
      </group>
    </>
  );
}

export function Buehne(props: BuehneProps): React.JSX.Element {
  return <Szene {...props} />;
}
