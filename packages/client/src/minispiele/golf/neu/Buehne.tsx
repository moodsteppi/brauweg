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
 * Drei Dinge sind mit Absicht so und nicht anders (CLAUDE.md, „Was
 * regelmäßig Zeit kostet"):
 *  - **Texturen laden über `TextureLoader` in einem Effekt**, nicht über
 *    `useTexture`. Es gibt nichts anzuhalten; bis das Bild da ist, steht eine
 *    Farbfläche, und fehlt es ganz, bleibt sie stehen.
 *  - **Eine Textur je Datei, nie `clone()`.** Wie oft sie kachelt, steht in
 *    den UV-Koordinaten der Geometrie (`weltUV`), nicht in `repeat` an der
 *    Textur — sonst bräuchte jede Wand ihre eigene Kopie.
 *  - **Keine Echtzeit-Schatten.** Unter Ball und Figur liegt ein weicher
 *    Fleck; das genügt und kostet nichts.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Sprite,
  TextureLoader,
  type PerspectiveCamera,
  type Texture,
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
import type { Lauf } from './lauf';
import type { Schmuck } from './probe-bahn';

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
  lauf: Lauf;
  schmuck: Schmuck;
  /** Der eigene Sitz. */
  sitz: number;
  /** Farbe je Sitz. */
  farben: readonly string[];
  /** Name je Sitz, für die Fähnchen der Mitspieler. */
  namen: readonly string[];
  ziel: React.MutableRefObject<Zielwissen>;
}

/* --------------------------------------------------------------------------
 * Texturen und Geometrie
 * ----------------------------------------------------------------------- */

const BILDER = '/golf/neu';

/** Lädt eine kachelbare Textur; `null`, solange (oder falls) sie fehlt. */
function useKachel(name: string): Texture | null {
  const [textur, setTextur] = useState<Texture | null>(null);
  useEffect(() => {
    let weg = false;
    new TextureLoader().load(
      `${BILDER}/${name}.webp`,
      (t) => {
        if (weg) {
          t.dispose();
          return;
        }
        t.wrapS = RepeatWrapping;
        t.wrapT = RepeatWrapping;
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 4;
        setTextur(t);
      },
      undefined,
      () => undefined,
    );
    return () => {
      weg = true;
    };
  }, [name]);
  useEffect(() => () => textur?.dispose(), [textur]);
  return textur;
}

/**
 * Schreibt die UV-Koordinaten aus den Ortskoordinaten: eine Kachel je
 * `1 / proEinheit` Einheiten, auf jeder Seite des Körpers gleich groß.
 */
function weltUV<T extends BufferGeometry>(geo: T, proEinheit: number): T {
  const ort = geo.getAttribute('position');
  const normale = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < ort.count; i += 1) {
    const ax = Math.abs(normale.getX(i));
    const ay = Math.abs(normale.getY(i));
    const az = Math.abs(normale.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = ort.getX(i);
      v = ort.getZ(i);
    } else if (ax >= az) {
      u = ort.getZ(i);
      v = ort.getY(i);
    } else {
      u = ort.getX(i);
      v = ort.getY(i);
    }
    uv.setXY(i, u * proEinheit, v * proEinheit);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Ein Material mit Kachel; ohne Kachel die Ersatzfarbe. Der Schlüssel erzwingt den Neubau, wenn das Bild kommt. */
function Stoff({
  kachel,
  farbe,
  rau = 0.9,
  ton = '#ffffff',
}: {
  kachel: Texture | null;
  farbe: string;
  rau?: number;
  /** Tönt das Bild ab (wird mit ihm malgenommen), etwa damit der Hof hinter der Bahn zurücktritt. */
  ton?: string;
}): React.JSX.Element {
  return (
    <meshStandardMaterial
      key={kachel ? 'bild' : 'farbe'}
      map={kachel ?? undefined}
      color={kachel ? ton : farbe}
      roughness={rau}
      metalness={0}
    />
  );
}

/** Messing: ohne Umgebungskarte sähe echtes Metall schwarz aus, deshalb etwas Eigenleuchten. */
function Messing(): React.JSX.Element {
  return <meshStandardMaterial color="#e2b25a" roughness={0.35} metalness={0.55} emissive="#6b4a12" emissiveIntensity={0.55} />;
}

/** Weicher dunkler Fleck als Schattenersatz. Einmal gemalt, von allen geteilt. */
function useSchattenfleck(): Texture {
  const textur = useMemo(() => {
    const leinwand = document.createElement('canvas');
    leinwand.width = 64;
    leinwand.height = 64;
    const g = leinwand.getContext('2d');
    if (g) {
      const verlauf = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      verlauf.addColorStop(0, 'rgba(0,0,0,0.5)');
      verlauf.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = verlauf;
      g.fillRect(0, 0, 64, 64);
    }
    return new CanvasTexture(leinwand);
  }, []);
  useEffect(() => () => textur.dispose(), [textur]);
  return textur;
}

/* --------------------------------------------------------------------------
 * Die Bahn
 * ----------------------------------------------------------------------- */

interface Kacheln {
  rasen: Texture | null;
  holz: Texture | null;
  stein: Texture | null;
  sand: Texture | null;
  wasser: Texture | null;
}

function Bahn({ karte, kacheln }: { karte: Karte; kacheln: Kacheln }): React.JSX.Element {
  const { breite, hoehe } = karte;

  const geo = useMemo(() => {
    const boden = weltUV(new PlaneGeometry(breite, hoehe), 1 / 3);
    const hof = weltUV(new PlaneGeometry(90, 90), 1 / 4);
    const rand = [
      // oben, unten, links, rechts — außen um die Bahn herum
      { g: weltUV(new BoxGeometry(breite + BANDE_T * 2, BANDE_H, BANDE_T), 1 / 2), p: [breite / 2, BANDE_H / 2, -BANDE_T / 2] },
      { g: weltUV(new BoxGeometry(breite + BANDE_T * 2, BANDE_H, BANDE_T), 1 / 2), p: [breite / 2, BANDE_H / 2, hoehe + BANDE_T / 2] },
      { g: weltUV(new BoxGeometry(BANDE_T, BANDE_H, hoehe), 1 / 2), p: [-BANDE_T / 2, BANDE_H / 2, hoehe / 2] },
      { g: weltUV(new BoxGeometry(BANDE_T, BANDE_H, hoehe), 1 / 2), p: [breite + BANDE_T / 2, BANDE_H / 2, hoehe / 2] },
    ] as { g: BoxGeometry; p: Vektor3 }[];
    const waende = karte.waende.map((w) => {
      if (istRechteck(w)) {
        return {
          g: weltUV(new BoxGeometry(w.w, MAUER_H, w.h), 1 / 2.5),
          p: [w.x + w.w / 2, MAUER_H / 2, w.y + w.h / 2] as Vektor3,
          dreh: 0,
          lang: Math.max(w.w, w.h),
          quer: w.w >= w.h,
          tief: Math.min(w.w, w.h),
        };
      }
      const lang = Math.hypot(w.bx - w.ax, w.by - w.ay);
      return {
        g: weltUV(new BoxGeometry(lang, MAUER_H, w.dicke), 1 / 2.5),
        p: [(w.ax + w.bx) / 2, MAUER_H / 2, (w.ay + w.by) / 2] as Vektor3,
        dreh: -Math.atan2(w.by - w.ay, w.bx - w.ax),
        lang,
        quer: true,
        tief: w.dicke,
      };
    });
    return { boden, hof, rand, waende };
  }, [karte, breite, hoehe]);

  useEffect(
    () => () => {
      geo.boden.dispose();
      geo.hof.dispose();
      for (const r of geo.rand) r.g.dispose();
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
      {/* Der Burghof rundherum, knapp unter der Bahn, damit nichts flimmert. */}
      <mesh geometry={geo.hof} rotation-x={-Math.PI / 2} position={[breite / 2, -0.02, hoehe / 2]}>
        <Stoff kachel={kacheln.stein} farbe="#8d8676" rau={1} ton="#a9a9a2" />
      </mesh>
      <mesh geometry={geo.boden} rotation-x={-Math.PI / 2} position={[breite / 2, 0, hoehe / 2]}>
        <Stoff kachel={kacheln.rasen} farbe="#4f9a4a" rau={1} />
      </mesh>

      {geo.rand.map((r, i) => (
        <mesh key={i} geometry={r.g} position={r.p}>
          <Stoff kachel={kacheln.holz} farbe="#8a5a2b" rau={0.8} />
        </mesh>
      ))}
      {ecken.map((e, i) => (
        <group key={i} position={e}>
          <mesh position={[0, BANDE_H / 2 + 0.06, 0]}>
            <cylinderGeometry args={[0.36, 0.4, BANDE_H + 0.12, 14]} />
            <Stoff kachel={kacheln.holz} farbe="#7a4d22" rau={0.8} />
          </mesh>
          <mesh position={[0, BANDE_H + 0.22, 0]}>
            <sphereGeometry args={[0.2, 14, 10]} />
            <Messing />
          </mesh>
        </group>
      ))}

      {geo.waende.map((w, i) => (
        <group key={i} position={w.p} rotation-y={w.dreh}>
          <mesh geometry={w.g}>
            <Stoff kachel={kacheln.stein} farbe="#9a958a" rau={1} />
          </mesh>
          {/* Zinnen: jede zweite Stelle ein Stein, wie auf einer Burgmauer. */}
          {Array.from({ length: Math.max(1, Math.floor(w.lang / 0.9)) }, (_, k) => k)
            .filter((k) => k % 2 === 0)
            .map((k) => {
              const anzahl = Math.max(1, Math.floor(w.lang / 0.9));
              const lage = -w.lang / 2 + (k + 0.5) * (w.lang / anzahl);
              return (
                <mesh key={k} position={w.quer ? [lage, MAUER_H / 2 + 0.11, 0] : [0, MAUER_H / 2 + 0.11, lage]}>
                  <boxGeometry args={w.quer ? [0.42, 0.22, w.tief] : [w.tief, 0.22, 0.42]} />
                  <Stoff kachel={kacheln.stein} farbe="#a8a397" rau={1} />
                </mesh>
              );
            })}
        </group>
      ))}

      {karte.zonen.map((zone, i) => {
        if (zone.art !== 'sand' && zone.art !== 'wasser' && zone.art !== 'eis') return null;
        const kachel = zone.art === 'sand' ? kacheln.sand : zone.art === 'wasser' ? kacheln.wasser : null;
        const farbe = zone.art === 'sand' ? '#e3c88a' : zone.art === 'wasser' ? '#3f8fd0' : '#cfeaf5';
        if (istKreis(zone)) {
          return (
            <group key={i} position={[zone.x, 0, zone.y]}>
              <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, 0]}>
                <circleGeometry args={[zone.r + 0.12, 40]} />
                <meshStandardMaterial color={zone.art === 'sand' ? '#b89a5c' : '#2c6aa0'} roughness={1} />
              </mesh>
              <Flaechenkreis r={zone.r} kachel={kachel} farbe={farbe} />
            </group>
          );
        }
        return (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[zone.x + zone.w / 2, 0.012, zone.y + zone.h / 2]}>
            <planeGeometry args={[zone.w, zone.h]} />
            <Stoff kachel={kachel} farbe={farbe} rau={1} />
          </mesh>
        );
      })}

      {/* Abschlagmatte */}
      <mesh rotation-x={-Math.PI / 2} position={[karte.abschlaege[0][0], 0.008, karte.abschlaege[0][1] + 0.3]}>
        <planeGeometry args={[6.2, 3.2]} />
        <meshStandardMaterial color="#2f6b35" roughness={1} transparent opacity={0.55} />
      </mesh>

      <Loch x={karte.loch[0]} y={karte.loch[1]} />
    </group>
  );
}

/** Kreisfläche mit gekachelter Textur. Eigene Geometrie, weil `weltUV` sie umschreibt. */
function Flaechenkreis({ r, kachel, farbe }: { r: number; kachel: Texture | null; farbe: string }): React.JSX.Element {
  const geo = useMemo(() => weltUV(new CircleGeometry(r, 40), 1 / 2.5), [r]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} rotation-x={-Math.PI / 2} position={[0, 0.012, 0]}>
      <Stoff kachel={kachel} farbe={farbe} rau={1} />
    </mesh>
  );
}

/** Das Loch mit Fahne. Die Fahne weht: Ihre Punkte schwingen, je weiter vom Mast, desto mehr. */
function Loch({ x, y }: { x: number; y: number }): React.JSX.Element {
  const fahne = useRef<Mesh>(null);
  const geo = useMemo(() => new PlaneGeometry(1.05, 0.62, 10, 4), []);
  const ruhe = useMemo(() => Float32Array.from(geo.getAttribute('position').array), [geo]);
  const stange = useMemo(() => new CylinderGeometry(0.035, 0.035, 2.5, 8), []);
  useEffect(
    () => () => {
      geo.dispose();
      stange.dispose();
    },
    [geo, stange],
  );
  useFrame(({ clock }) => {
    const ort = geo.getAttribute('position');
    const t = clock.elapsedTime;
    for (let i = 0; i < ort.count; i += 1) {
      const rx = ruhe[i * 3] + 0.525; // 0 am Mast, 1,05 außen
      ort.setZ(i, Math.sin(rx * 5 - t * 5) * 0.09 * rx);
    }
    ort.needsUpdate = true;
  });
  return (
    <group position={[x, 0, y]}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.014, 0]}>
        <circleGeometry args={[LOCH_R + 0.09, 36]} />
        <meshStandardMaterial color="#e9e4d2" roughness={0.8} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.018, 0]}>
        <circleGeometry args={[LOCH_R, 36]} />
        <meshBasicMaterial color="#0b120c" />
      </mesh>
      <mesh geometry={stange} position={[0, 1.25, 0]}>
        <meshStandardMaterial color="#f3efe2" roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.54, 0]}>
        <sphereGeometry args={[0.07, 10, 8]} />
        <Messing />
      </mesh>
      <mesh ref={fahne} geometry={geo} position={[0.56, 2.15, 0]}>
        <meshStandardMaterial color="#c8322b" roughness={0.8} side={DoubleSide} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Schmuck
 * ----------------------------------------------------------------------- */

function Turm({ x, y, kachel }: { x: number; y: number; kachel: Texture | null }): React.JSX.Element {
  const rumpf = useMemo(() => weltUV(new CylinderGeometry(0.62, 0.7, 2.3, 16), 1 / 2.5), []);
  useEffect(() => () => rumpf.dispose(), [rumpf]);
  return (
    <group position={[x, 0, y]}>
      <mesh geometry={rumpf} position={[0, 1.15, 0]}>
        <Stoff kachel={kachel} farbe="#9a958a" rau={1} />
      </mesh>
      <mesh position={[0, 2.85, 0]}>
        <coneGeometry args={[0.86, 1.15, 16]} />
        <meshStandardMaterial color="#a8372c" roughness={0.75} />
      </mesh>
      <mesh position={[0, 3.5, 0]}>
        <sphereGeometry args={[0.1, 10, 8]} />
        <Messing />
      </mesh>
    </group>
  );
}

/**
 * Die Burgmauer rund um den Hof: vier Mauern mit Zinnen und vier Ecktürme,
 * weit genug weg, dass die Kamera nie hindurchfährt. Sie gibt dem Bild einen
 * Abschluss — ohne sie endet der Hof im Nichts.
 */
function Burgmauer({ breite, hoehe, kachel }: { breite: number; hoehe: number; kachel: Texture | null }): React.JSX.Element {
  const ab = 15;
  const h = 4.2;
  const dick = 1.2;
  const lx = breite + ab * 2;
  const lz = hoehe + ab * 2;
  const geo = useMemo(
    () => ({
      quer: weltUV(new BoxGeometry(lx, h, dick), 1 / 3),
      laengs: weltUV(new BoxGeometry(dick, h, lz), 1 / 3),
      turm: weltUV(new CylinderGeometry(1.7, 1.9, h + 1.6, 18), 1 / 3),
    }),
    [lx, lz],
  );
  useEffect(
    () => () => {
      geo.quer.dispose();
      geo.laengs.dispose();
      geo.turm.dispose();
    },
    [geo],
  );
  const mx = breite / 2;
  const mz = hoehe / 2;
  const zinnen = (anzahl: number, laenge: number, quer: boolean): React.JSX.Element[] =>
    Array.from({ length: anzahl }, (_, k) => k)
      .filter((k) => k % 2 === 0)
      .map((k) => {
        const lage = -laenge / 2 + (k + 0.5) * (laenge / anzahl);
        return (
          <mesh key={k} position={quer ? [lage, h / 2 + 0.35, 0] : [0, h / 2 + 0.35, lage]}>
            <boxGeometry args={quer ? [laenge / anzahl, 0.7, dick] : [dick, 0.7, laenge / anzahl]} />
            <Stoff kachel={kachel} farbe="#9a958a" rau={1} ton="#c9c6bd" />
          </mesh>
        );
      });
  const nx = Math.round(lx / 1.4);
  const nz = Math.round(lz / 1.4);
  return (
    <group>
      {[-ab - dick / 2, hoehe + ab + dick / 2].map((z) => (
        <group key={z} position={[mx, h / 2, z]}>
          <mesh geometry={geo.quer}>
            <Stoff kachel={kachel} farbe="#9a958a" rau={1} ton="#c9c6bd" />
          </mesh>
          {zinnen(nx, lx, true)}
        </group>
      ))}
      {[-ab - dick / 2, breite + ab + dick / 2].map((x) => (
        <group key={x} position={[x, h / 2, mz]}>
          <mesh geometry={geo.laengs}>
            <Stoff kachel={kachel} farbe="#9a958a" rau={1} ton="#c9c6bd" />
          </mesh>
          {zinnen(nz, lz, false)}
        </group>
      ))}
      {[
        [-ab, -ab],
        [breite + ab, -ab],
        [-ab, hoehe + ab],
        [breite + ab, hoehe + ab],
      ].map(([x, z]) => (
        <group key={`${x}-${z}`} position={[x, 0, z]}>
          <mesh geometry={geo.turm} position={[0, (h + 1.6) / 2, 0]}>
            <Stoff kachel={kachel} farbe="#9a958a" rau={1} ton="#c9c6bd" />
          </mesh>
          <mesh position={[0, h + 1.6 + 1.3, 0]}>
            <coneGeometry args={[2.3, 2.6, 18]} />
            <meshStandardMaterial color="#a8372c" roughness={0.75} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Ein flaches Bild, das sich zur Kamera dreht und mit dem Fuß am Boden steht.
 * Erscheint erst, wenn die Datei da ist — nie ein leerer Kasten.
 */
function Randbild({ textur, x, y, hoehe }: { textur: Texture; x: number; y: number; hoehe: number }): React.JSX.Element {
  const ref = useRef<Sprite>(null);
  useEffect(() => {
    ref.current?.center.set(0.5, 0);
  }, []);
  const bildmass = textur.image as { width: number; height: number };
  const seite = bildmass.height > 0 ? bildmass.width / bildmass.height : 1;
  return (
    <sprite ref={ref} position={[x, 0, y]} scale={[hoehe * seite, hoehe, 1]}>
      <spriteMaterial map={textur} transparent alphaTest={0.08} />
    </sprite>
  );
}

/**
 * Lädt jedes Randbild EINMAL, egal wie oft es auf der Bahn steht: Vier
 * Laternen teilen sich eine Textur. Vorher lud jedes Bild seine eigene —
 * dreizehn Texturen für fünf Dateien.
 */
function useRandbilder(namen: readonly string[]): Readonly<Record<string, Texture>> {
  const schluessel = [...new Set(namen)].sort().join('|');
  const [bilder, setBilder] = useState<Record<string, Texture>>({});
  useEffect(() => {
    let weg = false;
    const geladen: Texture[] = [];
    for (const name of schluessel.split('|').filter(Boolean)) {
      new TextureLoader().load(
        `${BILDER}/${name}.webp`,
        (t) => {
          if (weg) {
            t.dispose();
            return;
          }
          t.colorSpace = SRGBColorSpace;
          geladen.push(t);
          setBilder((alt) => ({ ...alt, [name]: t }));
        },
        undefined,
        () => undefined,
      );
    }
    return () => {
      weg = true;
      for (const t of geladen) t.dispose();
      setBilder({});
    };
  }, [schluessel]);
  return bilder;
}

/* --------------------------------------------------------------------------
 * Bälle, Vorschau, Kamera
 * ----------------------------------------------------------------------- */

/** Namensschild über einem Mitspielerball, einmal auf eine kleine Leinwand gemalt. */
function useNamensbild(name: string, farbe: string): Texture {
  const textur = useMemo(() => {
    const leinwand = document.createElement('canvas');
    leinwand.width = 256;
    leinwand.height = 72;
    const g = leinwand.getContext('2d');
    if (g) {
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
    }
    const t = new CanvasTexture(leinwand);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [name, farbe]);
  useEffect(() => () => textur.dispose(), [textur]);
  return textur;
}

function Namensschild({ name, farbe }: { name: string; farbe: string }): React.JSX.Element {
  const textur = useNamensbild(name, farbe);
  return (
    <sprite position={[0, 1.15, 0]} scale={[1.9, 0.53, 1]}>
      <spriteMaterial map={textur} transparent depthTest={false} />
    </sprite>
  );
}

const VORSCHAU_PUNKTE = 14;

function Szene({ lauf, schmuck, sitz, farben, namen, ziel }: BuehneProps): React.JSX.Element {
  const karte = lauf.karte;
  const kacheln: Kacheln = {
    rasen: useKachel('burgrasen'),
    holz: useKachel('holz'),
    stein: useKachel('stein'),
    sand: useKachel('sand'),
    wasser: useKachel('wasser'),
  };
  const fleck = useSchattenfleck();
  const randbilder = useRandbilder(schmuck.bilder.map((b) => b.bild));
  const baelle = useRef<(Group | null)[]>([]);
  const punkte = useRef<(Mesh | null)[]>([]);
  const golfer = useRef<Group>(null);
  const ort = useRef<[number, number]>([0, 0]);
  const pfad = useRef<number[]>([]);
  const blick = useRef<Blick3 | null>(null);
  /* Fängt mit `true` an: Am Abschlag gilt der Winkel, den der Aufrufer
     mitgibt (auf dieser Bahn das Tor). Erst wenn der Ball nach einem Schlag
     wieder liegt, schaut man zum Loch — vorher zielte der erste Blick genau
     auf die rechte Torkante. */
  const lagVorher = useRef(true);
  const kamera = useThree((s) => s.camera) as PerspectiveCamera;
  const groesse = useThree((s) => s.size);

  /* Nach dem Aufbau ein `resize` am Fenster: Sonst bleibt die Leinwand beim
     ersten Öffnen leer, bis jemand die Fenstergröße ändert (CLAUDE.md). */
  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    return () => window.clearTimeout(t);
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    lauf.vor(dt * 1000);
    const z = lauf.z;
    const wissen = ziel.current;

    for (let s = 0; s < z.baelle.length; s += 1) {
      const gruppe = baelle.current[s];
      const b = z.baelle[s];
      if (!gruppe) continue;
      lauf.ort(s, ort.current);
      gruppe.position.set(ort.current[0], 0, ort.current[1]);
      /* Vor dem ersten Schlag liegen ALLE auf demselben Abschlag und sind
         Geister (`starteLoch`). Gezeigt wird dort nur der eigene Ball — acht
         Kugeln ineinander sähen aus wie ein Fehler. */
      gruppe.visible = b.dabei && !b.eingelocht && (s === sitz || b.geschlagen);
    }

    const eigen = z.baelle[sitz];
    if (!eigen) return;
    lauf.ort(sitz, ort.current);
    const bx = ort.current[0];
    const by = ort.current[1];
    const darf = lauf.darfSchlagen(sitz);

    // Kommt der Ball zur Ruhe, schaut man zuerst zum Loch.
    if (darf && !lagVorher.current && !wissen.zieht) {
      wissen.winkel = winkelZum(eigen.x, eigen.y, karte.loch[0], karte.loch[1]);
    }
    lagVorher.current = darf;

    // Vorschau: nur beim Ausholen, und aus der echten Physik.
    const zeigen = darf && wissen.zieht && wissen.kraft > 0;
    if (zeigen) {
      vorschau(z, sitz, Math.cos(wissen.winkel), Math.sin(wissen.winkel), wissen.kraft, lauf.karten, pfad.current, VORSCHAU_PUNKTE);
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
      <color attach="background" args={['#a9d3ee']} />
      <fog attach="fog" args={['#a9d3ee', 40, 90]} />
      <ambientLight intensity={0.95} />
      <hemisphereLight args={['#dff1ff', '#5f6b4a', 0.55]} />
      <directionalLight intensity={1.5} position={[-7, 16, 9]} />

      <Bahn karte={karte} kacheln={kacheln} />
      <Burgmauer breite={karte.breite} hoehe={karte.hoehe} kachel={kacheln.stein} />
      {schmuck.tuerme.map((t, i) => (
        <Turm key={i} x={t.x} y={t.y} kachel={kacheln.stein} />
      ))}
      {schmuck.bilder.map((b, i) => {
        const textur = randbilder[b.bild];
        return textur ? <Randbild key={i} textur={textur} x={b.x} y={b.y} hoehe={b.hoehe} /> : null;
      })}

      {farben.map((farbe, s) => (
        <group
          key={s}
          ref={(g) => {
            baelle.current[s] = g;
          }}
        >
          <mesh rotation-x={-Math.PI / 2} position={[0.06, 0.02, 0.08]}>
            <planeGeometry args={[BALL_R * 3.2, BALL_R * 3.2]} />
            <meshBasicMaterial map={fleck} transparent depthWrite={false} />
          </mesh>
          <mesh position={[0, BALL_R, 0]}>
            <sphereGeometry args={[BALL_R, 24, 18]} />
            <meshStandardMaterial color={farbe} roughness={0.28} metalness={0.05} />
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
        <GolfPinguin ziel={ziel} farbe={farben[sitz] ?? '#ffffff'} fleck={fleck} />
      </group>
    </>
  );
}

export function Buehne(props: BuehneProps): React.JSX.Element {
  return <Szene {...props} />;
}
