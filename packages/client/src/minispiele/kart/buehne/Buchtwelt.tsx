/**
 * Die Welt der Piratenbucht (Robin, 07.12.2026: „Für den ersten vollen Cup
 * brauchen wir noch 2 Maps“ — gewählt: Piratenbucht und Bergwerk).
 *
 * Eine Insel im Meer bei Sonnenuntergang:
 * - **Meer** auf Höhe 0 bis zum gemalten Horizont des Golf-Panoramas, leicht
 *   durchscheinend, damit flacher Sand an der Küste türkis durchschimmert.
 * - **Inselboden** als Höhenfeld: an der Fahrbahn flach, innen Hügel mit
 *   Dschungel, außen am Strand flach ins Wasser auslaufend. Unter Steg und
 *   Gleitflug liegt Wasser, unter der Hängebrücke eine Schlucht.
 * - **Kulisse:** Hafengassen aus neuen Tripo-Modellen, die Galeone am Steg,
 *   der riesige Totenkopffelsen, durch dessen Maul die Strecke führt (wie die
 *   Wolkenburg: ein großes Ziel, das man vom Start an sieht), Palmen, Hütten,
 *   Boote und Kisten aus der Golf-Bucht, ein Leuchtturm mit kreisendem Licht.
 *
 * Neu erzeugt (Tripo, `public/kart/bucht/modelle`) sind nur Totenkopf,
 * Galeone und die vier Hafenhäuser — danach waren die Tripo-Credits alle.
 * Alles andere kommt aus der Golf-Piratenbucht (`/golf/neu/piratenbucht`)
 * bzw. ist hier gebaut (Leuchtturm, Seilzaun).
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type Object3D,
  Quaternion,
  RepeatWrapping,
  Vector3,
} from 'three';

import { kursVon } from '../../golf/neu/kurse3d';
import { type Scharteil, useGemalt, useKacheln, useModelle } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { type Abtastung, type Strecke, abtastungBei, ortAufWeg } from '../strecke';
import { freiVonStrecke, zufall } from './gemeinsam';
import { HD_BUCHT, hdWuensche, ohneHd } from './hd';
import { maulVon, unterSchaedel } from './maul';
import { Kachelschar } from './Kachelschar';
import { type Aufstellung, Aufsteller, fussAmHang } from './Aufsteller';
import { BUCHT_ATLAS } from './atlas';
import { type Fuss, Pfosten, fbm, glatt, innenTest, miss, naechsteSucher, zu } from './welthelfer';
import { eigenePalme, eigenerBusch } from './palme';
import { QUALITAET } from './qualitaet';
import { Riff, Unterwasserdunst } from './Riff';

export const BUCHT_KURS = kursVon('piratenbucht');

/** Meeresgrund weit draußen: dunkel genug, dass das Wasser dort tiefblau wirkt. */
const GRUND = -7;

/* --------------------------------------------------------------------------
 * Modelle
 * ------------------------------------------------------------------------ */

/** Neu für die Bucht erzeugt (`/kart/bucht`). */
// Felswand, Poller und Laterne sind reduzierte Fassungen der Golfmodelle (2400/700/1400 statt 8000/8000/6000
// Dreiecke): Golf zeigt eine Handvoll davon, die Bucht Hunderte — der Poller allein kostete am Steg 400 000.
// Umbau 07.12.2026 (Robin): Schädel mit Zunge statt Totenkopffels mit Steintunnel, Höhlengang und Hafentor
// statt Steinkästen, Reihenhäuser mit Eck- und Endhaus statt einzelner Häuser mit Lücken.
const NEU = [
  'schaedel',
  'gangstueck',
  'hafentor',
  'galeone',
  'haus_breit',
  'haus_schmal',
  'taverne',
  'ausguckhaus',
  'reihe_a',
  'reihe_b',
  'brandmauer',
  'eckhaus',
  'felswand',
  'poller',
  'laterne',
] as const;
const NEU_FERN = ['haus_breit', 'haus_schmal', 'taverne', 'ausguckhaus', 'reihe_a', 'reihe_b', 'brandmauer', 'eckhaus'] as const;
/** Aus der Golf-Piratenbucht geliehen (`/golf/neu/piratenbucht`). */
const GOLF = ['strandhuette', 'ruderboot', 'schiffswrack', 'schatztruhe', 'kisten', 'faesser', 'anker', 'fischernetz', 'wegweiser'] as const;
type Modell = (typeof NEU)[number] | (typeof GOLF)[number] | 'kanone' | 'palme' | 'busch';
type Leicht = `${(typeof NEU_FERN)[number]}_fern`;
type Plan = Partial<Record<Modell | Leicht, Scharteil[]>>;

const WUENSCHE_NEU = [...hdWuensche(NEU, HD_BUCHT), ...NEU_FERN.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
const WUENSCHE_GOLF = GOLF.map((m) => ({ modell: m, ersatz: '' }));
const WUENSCHE_WOLKE = [{ modell: 'kanone', ersatz: '' }];

/** Was man aus jeder Entfernung sehen soll. */
const IMMER: ReadonlySet<string> = new Set(['schaedel', 'gangstueck', 'hafentor', 'galeone']);
/** Werfen keinen Schatten: Kleinkram am Boden (der Schattendurchgang zeichnet sonst alles doppelt). */
const OHNE_SCHATTEN: ReadonlySet<string> = new Set(['poller', 'kisten', 'faesser', 'laterne', 'fischernetz', 'schatztruhe', 'anker', 'ruderboot', 'wegweiser', 'busch']);

/* --------------------------------------------------------------------------
 * Insel: innen oder außen, Höhenfeld
 * ------------------------------------------------------------------------ */

/** Abschnitte, neben denen Land liegt, auch außerhalb der Schleife (Gassen, Dschungelpfade). */
const LANDNAH = new Set(['stadt', 'weg', 'tunnel', 'platz', 'feld']);

export interface Inselboden {
  hoehe(x: number, z: number): number;
  geo: BufferGeometry;
}

const LAGER = new WeakMap<Strecke, Inselboden>();

/**
 * Das Höhenfeld der Insel. Je Gitterpunkt: wie weit zum nächsten
 * Fahrbahnrand, welcher Abschnitt dort liegt, innen oder außen. Daraus:
 * - an der Fahrbahn flach auf Fahrbahnhöhe (Häuser, Palmen, Karts stehen darauf),
 * - innen Hügel (Dschungel), außen neben Gassen und Pfaden ebenfalls Land, das nach
 *   ~60 ins Meer abfällt, außen am Strand und am Steg sofort flach ins Wasser,
 * - unter Steg und Gleitflug Wasser, unter der hohen Hängebrücke eine Schlucht.
 */
export function inselbodenVon(strecke: Strecke): Inselboden {
  const da = LAGER.get(strecke);
  if (da) return da;
  const innen = innenTest(strecke);
  const naechste = naechsteSucher(strecke);
  const maul = maulVon(strecke);
  const ZELLE = 4;
  const p = strecke.proben;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q.x);
    x1 = Math.max(x1, q.x);
    z0 = Math.min(z0, q.z);
    z1 = Math.max(z1, q.z);
  }
  const RAND = 140;
  x0 = Math.floor((x0 - RAND) / ZELLE) * ZELLE;
  z0 = Math.floor((z0 - RAND) / ZELLE) * ZELLE;
  const nx = Math.ceil((x1 + RAND - x0) / ZELLE) + 1;
  const nz = Math.ceil((z1 + RAND - z0) / ZELLE) + 1;
  const h = new Float32Array(nx * nz);
  /** 0 Sand, 1 Wiese/Dschungel, 2 Erde (Pfadrand), 3 Pflaster (Hafen). */
  const art = new Uint8Array(nx * nz);
  /** 1 = Boden unter und direkt neben der Fahrbahn: Den darf der Hangbegrenzer nicht absenken. */
  const fest = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const n = naechste(x, z, 96);
      const drin = innen(x, z);
      const huegel = 2.2 + fbm(x / 42, z / 42) * 15 + fbm(x / 11, z / 11) * 1.8;
      let fern: number;
      if (drin) fern = huegel;
      else if (n && LANDNAH.has(n.q.art)) fern = huegel * (1 - glatt(40, 90, n.rand)) + GRUND * glatt(40, 90, n.rand) * 0.6;
      else fern = GRUND * glatt(0, 50, n ? n.rand : 50);
      let wert = fern;
      let a: number = wert < 1.3 ? 0 : 1;
      if (n) {
        const { q, rand } = n;
        if (q.art === 'bruecke' && q.y < 4) {
          // Steg: darunter Wasser, daneben (innen) die Kaimauer der Stadt.
          wert = rand < 6 ? Math.min(fern, -1.6) : Math.min(fern, -1.6 + (rand - 6) * 0.4);
        } else if (q.art === 'bruecke') {
          // Hängebrücke: eine Schlucht darunter, an den Enden geht der Pfad weiter.
          wert = Math.min(fern, q.y - 11 + glatt(0, 26, rand) * 9);
        } else if (q.art === 'unterwasser' && q.y < 0) {
          // Wasserstrecke: der Meeresgrund auf Fahrbahnhöhe, nach außen eine flache Mulde, die in die Bucht übergeht.
          wert = Math.min(fern, q.y - 0.1 + glatt(7, 42, rand) * Math.max(0, fern - q.y));
          if (rand < 9) fest[j * nx + i] = 1;
          a = 0;
        } else if (q.art === 'gleiter') {
          // Unter dem Gleitflug liegt die Bucht.
          wert = Math.min(fern, -2.5 + glatt(8, 40, rand) * (fern + 2.5));
        } else {
          const flach = q.art === 'stadt' ? 14 : q.art === 'platz' ? 12 : q.art === 'tunnel' ? 6 : 5;
          const lang = q.art === 'strand' && !drin ? 26 : 16;
          const w = glatt(flach, flach + lang, rand);
          // Außen am Strand läuft der Sand flach ins Meer statt gleich abzubrechen.
          wert = (q.y - 0.12) * (1 - w) + fern * w;
          if (rand < flach + 2) fest[j * nx + i] = 1;
          if (rand < flach + 2) a = q.art === 'strand' ? 0 : q.art === 'weg' || q.art === 'tunnel' ? 2 : q.art === 'stadt' || q.art === 'platz' ? 3 : a;
          else if (q.art === 'strand' && rand < flach + lang * 0.7) a = 0;
        }
      }
      if (maul) {
        // Unter dem Schädel tiefer als sein Rachenboden, unter der Zunge tiefer als ihre Oberkante: Der
        // Boden folgt sonst der Fahrbahn (± 0,17 neben der Zunge) und stäche stellenweise durch.
        if (unterSchaedel(maul, x, z)) wert = Math.min(wert, maul.boden + 1);
        else if (n && n.q.s >= maul.von && n.q.s <= maul.bis && n.rand < 1) wert = Math.min(wert, n.q.y - 1.6);
      }
      h[j * nx + i] = wert;
      if (wert < 1.1) a = 0;
      art[j * nx + i] = a;
    }
  }
  // Hangbegrenzer: Kein Feld liegt mehr als STUFE über seinem Nachbarn. Wo das nächste Streckenstück
  // von Feld zu Feld wechselt (Dschungelpfad ↔ Strand in der Haarnadel), sprang der Boden sonst von
  // Meeresgrund auf Hügel — eine senkrechte Sandwand. Nur absenken, nie anheben; Fahrbahnboden bleibt.
  const STUFE = ZELLE * 0.75;
  const SCHRAEG = STUFE * Math.SQRT2;
  for (let lauf = 0; lauf < 2; lauf += 1) {
    for (const vor of [true, false]) {
      for (let jj = 0; jj < nz; jj += 1) {
        const j = vor ? jj : nz - 1 - jj;
        for (let ii = 0; ii < nx; ii += 1) {
          const i = vor ? ii : nx - 1 - ii;
          const k = j * nx + i;
          if (fest[k]) continue;
          let tief = h[k]!;
          for (let dj = -1; dj <= 1; dj += 1) {
            for (let di = -1; di <= 1; di += 1) {
              if ((di === 0 && dj === 0) || i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz) continue;
              tief = Math.min(tief, h[(j + dj) * nx + i + di]! + (di !== 0 && dj !== 0 ? SCHRAEG : STUFE));
            }
          }
          h[k] = tief;
          if (tief < 1.1 && art[k] === 1) art[k] = 0;
        }
      }
    }
  }
  // Geometrie mit Eckfarben: Sand, Wiese (nach Rauschen getönt), Erde, Pflaster; steile Hänge felsig.
  const ort = new Float32Array(nx * nz * 3);
  const farbe = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  const SAND = new Color('#f2dcae');
  const NASS = new Color('#c9ad7c');
  const WIESE = new Color('#6aa043');
  const DSCHUNGEL = new Color('#3f7a32');
  const ERDE = new Color('#b98d5c');
  const PFLASTER = new Color('#cdb894');
  const FELS = new Color('#8e7c6c');
  const c = new Color();
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const y = h[k]!;
      ort.set([x, y, z], k * 3);
      uv.set([x / 9, z / 9], k * 2);
      const a = art[k]!;
      // Hoher Sand sah in der Haarnadel wie eine Wanderdüne aus: über 2,6 wächst Strandgras darauf.
      if (a === 0) c.copy(y < 0.35 ? NASS : SAND).lerp(WIESE, glatt(2.6, 4.5, y) * 0.85);
      else if (a === 2) c.copy(ERDE);
      else if (a === 3) c.copy(PFLASTER);
      else c.copy(WIESE).lerp(DSCHUNGEL, fbm(x / 23, z / 23));
      // Steilheit aus den Nachbarn: Felsen an den Hängen der Hügel.
      const hx = h[j * nx + Math.min(nx - 1, i + 1)]! - h[j * nx + Math.max(0, i - 1)]!;
      const hz = h[Math.min(nz - 1, j + 1) * nx + i]! - h[Math.max(0, j - 1) * nx + i]!;
      const steil = Math.hypot(hx, hz) / (2 * ZELLE);
      if (a !== 3) c.lerp(FELS, glatt(a === 1 ? 0.55 : 0.8, a === 1 ? 1.1 : 1.4, steil));
      farbe.set([c.r, c.g, c.b], k * 3);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < nz - 1; j += 1) {
    for (let i = 0; i < nx - 1; i += 1) {
      const a = j * nx + i;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(ort, 3));
  geo.setAttribute('color', new BufferAttribute(farbe, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const hoehe = (x: number, z: number): number => {
    const fi = (x - x0) / ZELLE;
    const fj = (z - z0) / ZELLE;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fi)));
    const j = Math.max(0, Math.min(nz - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i));
    const v = Math.min(1, Math.max(0, fj - j));
    const a = h[j * nx + i]! * (1 - u) + h[j * nx + i + 1]! * u;
    const b = h[(j + 1) * nx + i]! * (1 - u) + h[(j + 1) * nx + i + 1]! * u;
    return a * (1 - v) + b * v;
  };
  const boden = { hoehe, geo };
  LAGER.set(strecke, boden);
  return boden;
}

function Boden({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const { geo } = useMemo(() => inselbodenVon(strecke), [strecke]);
  const kacheln = useKacheln(BUCHT_KURS, ['umland']);
  // Die Sandkachel der Golf-Bucht als Struktur, die Farbe kommt aus den Ecken (Wiese, Erde, Pflaster).
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors map={kacheln.umland.bild ?? undefined} color="#ffffff" roughness={0.95} />
    </mesh>
  );
}

/* --------------------------------------------------------------------------
 * Meer
 * ------------------------------------------------------------------------ */

/**
 * Das Meer endet knapp vor dem Panorama (Radius 360 um dieselbe Mitte). Reichte es
 * wie früher bis 1400, lag es vor dem unteren Teil des Bildes, und weil das Panorama
 * keine Tiefe schreibt, malte es die Inseln und Häuser darauf zu — der Hintergrund
 * sah aus, als stünde er unter Wasser (Robin, 07.12.2026). Jetzt geht das 3D-Wasser
 * am Zylinder in das gemalte Meer über.
 */
const MEER_R = 355;
/**
 * Farbe der Grundwand, so gewählt, dass das Wasser über ihr so aussieht wie das Wasser davor (am Bild gemessen,
 * ohne Dunst: Die Wand steht am Rand der Sichtweite, mit Dunst kam sie als dunkler Streifen heraus).
 */
const WANDFARBE = '#dd9364';

function Meer({ mitte }: { mitte: [number, number] }): React.JSX.Element {
  const kacheln = useKacheln(BUCHT_KURS, ['wasser']);
  const eigen = useMemo(() => {
    const t = kacheln.wasser.bild;
    if (!t) return null;
    const k = t.clone();
    k.wrapS = RepeatWrapping;
    k.wrapT = RepeatWrapping;
    // Eine Kachel bleibt 20 breit (früher 140 auf 2800 Durchmesser).
    k.repeat.set((2 * MEER_R) / 20, (2 * MEER_R) / 20);
    k.needsUpdate = true;
    return k;
  }, [kacheln.wasser.bild]);
  useEffect(() => () => eigen?.dispose(), [eigen]);
  useFrame((_, dt) => {
    if (!eigen) return;
    eigen.offset.x += dt * 0.004;
    eigen.offset.y += dt * 0.0025;
  });
  return (
    <group position={[mitte[0], 0, mitte[1]]}>
      {/* Durchscheinend: Über dem Strandsand wirkt das Wasser türkis, über dem Grund tiefblau. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0} renderOrder={1}>
        <circleGeometry args={[MEER_R, 96]} />
        <meshStandardMaterial key={eigen ? 'bild' : 'farbe'} map={eigen ?? undefined} color="#5cc4d4" transparent opacity={0.8} roughness={0.12} metalness={0.25} depthWrite={false} side={DoubleSide} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={GRUND - 0.3}>
        <circleGeometry args={[MEER_R, 48]} />
        <meshBasicMaterial color="#1d5f86" />
      </mesh>
      {/* Grundwand am Rand: Flache Blicke übers Wasser trafen hinter dem Meeresgrund (−7,3) nicht mehr auf ihn,
          sondern auf das Panorama — durch das halbdurchsichtige Wasser schien dann das gemalte Bild als blauer
          Streifen vor dem Horizont (Robin, 07.12.: „die Wasserkante ist immer noch da“). */}
      <mesh position-y={(GRUND - 0.3) / 2 - 0.03}>
        <cylinderGeometry args={[MEER_R - 0.5, MEER_R - 0.5, -(GRUND - 0.3) - 0.06, 96, 1, true]} />
        <meshBasicMaterial color={WANDFARBE} side={BackSide} fog={false} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Leuchtturm (gebaut, nicht geladen: dafür reichten die Credits nicht mehr)
 * ------------------------------------------------------------------------ */

function Leuchtturm({ x, z, boden }: { x: number; z: number; boden: number }): React.JSX.Element {
  const streifen = useGemalt(8, 64, (g) => {
    for (let i = 0; i < 4; i += 1) {
      g.fillStyle = i % 2 === 0 ? '#d8392f' : '#f6efe2';
      g.fillRect(0, i * 16, 8, 16);
    }
  });
  const strahl = useRef<Group>(null);
  useFrame((_, dt) => {
    if (strahl.current) strahl.current.rotation.y += dt * 0.9;
  });
  const H = 22;
  return (
    <group position={[x, boden, z]}>
      {/* Felssockel aus drei Brocken */}
      {[
        [0, 0, 0, 7.5],
        [4.5, -0.5, 3, 4.5],
        [-4, -0.8, -3.5, 5],
      ].map(([dx, dy, dz, r], i) => (
        <mesh key={i} position={[dx!, dy!, dz!]} scale={[r!, r! * 0.55, r!]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#8a7b6e" roughness={0.95} flatShading />
        </mesh>
      ))}
      <mesh position={[0, 2.4 + H / 2, 0]} castShadow>
        <cylinderGeometry args={[2.1, 3.1, H, 24, 1]} />
        <meshStandardMaterial map={streifen} roughness={0.6} />
      </mesh>
      {/* Umgang, Laternenhaus, Dach */}
      <mesh position={[0, 2.4 + H + 0.2, 0]} castShadow>
        <cylinderGeometry args={[3.1, 3.1, 0.5, 24]} />
        <meshStandardMaterial color="#3b3b44" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, 2.4 + H + 1.9, 0]}>
        <cylinderGeometry args={[1.7, 1.7, 3, 16]} />
        <meshStandardMaterial color="#fff2b0" emissive="#ffd060" emissiveIntensity={2.2} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.4 + H + 4.3, 0]} castShadow>
        <coneGeometry args={[2.4, 2.4, 16]} />
        <meshStandardMaterial color="#c3322a" roughness={0.5} />
      </mesh>
      {/* Kreisender Lichtkegel: Sieht man von der Strandgeraden und vom Dschungel aus. */}
      <group ref={strahl} position={[0, 2.4 + H + 1.9, 0]}>
        <mesh position={[18, 0, 0]} rotation-z={Math.PI / 2}>
          <coneGeometry args={[4, 36, 16, 1, true]} />
          <meshBasicMaterial color="#ffe6a0" transparent opacity={0.16} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} fog={false} />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Seilzaun am Strand: Die Fahrbahngrenze (Wand bei halb + 4,5) auf der Wasserseite
 * ------------------------------------------------------------------------ */

function seilzaun(strecke: Strecke, innen: (x: number, z: number) => boolean) {
  const pfosten: { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[] = [];
  const seile: typeof pfosten = [];
  const ABSTAND = 4;
  let vorher: { x: number; y: number; z: number } | null = null;
  for (let s = 0; s < strecke.laenge; s += ABSTAND) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'strand') {
      vorher = null;
      continue;
    }
    // Nur auf der Wasserseite: Innen stehen Palmen und Felsen.
    let seite = 0;
    for (const sg of [-1, 1]) {
      const o = ortAufWeg(strecke, s, sg * (q.halb + 9));
      if (!innen(o.x, o.z)) seite = sg;
    }
    if (seite === 0) {
      vorher = null;
      continue;
    }
    const o = ortAufWeg(strecke, s, seite * (q.halb + 4.6));
    const dreh = -Math.atan2(q.tz, q.tx);
    pfosten.push({ x: o.x, y: q.y + 0.5, z: o.z, sx: 0.28, sy: 1.4, sz: 0.28, dreh });
    if (vorher) {
      const dx = o.x - vorher.x;
      const dz = o.z - vorher.z;
      seile.push({ x: (o.x + vorher.x) / 2, y: q.y + 0.95, z: (o.z + vorher.z) / 2, sx: Math.hypot(dx, dz), sy: 0.09, sz: 0.09, dreh: -Math.atan2(dz, dx) });
    }
    vorher = { x: o.x, y: q.y, z: o.z };
  }
  return { pfosten, seile };
}

/* --------------------------------------------------------------------------
 * Aufstellung
 * ------------------------------------------------------------------------ */

interface Wahrzeichen {
  leuchtturm: { x: number; z: number; boden: number } | null;
}

function aufstellung(strecke: Strecke, fuss: Partial<Record<Modell, Fuss>>, boden: Inselboden, innen: (x: number, z: number) => boolean): { plan: Plan; mal: Wahrzeichen } {
  const plan: Plan = {};
  const r = zufall(907);
  const da = (m: Modell) => fuss[m] !== undefined;
  const setze = (m: Modell, t: Scharteil) => {
    if (da(m)) (plan[m] ??= []).push(t);
  };
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number) => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  const L = strecke.laenge;
  const zurStrasse = (o: { tx: number; tz: number }, seite: number) => zu(seite * o.tz, -seite * o.tx);
  const laengs = (o: { tx: number; tz: number }) => zu(o.tx, o.tz);
  const aussen = (s: number, abstand: number): number => {
    for (const sg of [-1, 1]) {
      const o = ortAufWeg(strecke, s, sg * abstand);
      if (!innen(o.x, o.z)) return sg;
    }
    return 1;
  };

  /* Totenkopf: Man fährt über die Zunge ins Maul (maul.ts), dahinter liegt die Schatzhöhle als Felsgang. */
  const maul = maulVon(strecke);
  const hoehleBis = maul ? maul.hoehleBis : -1;
  if (maul && da('schaedel')) {
    setze('schaedel', { x: maul.x, y: maul.z, boden: maul.boden, mass: maul.mass, dreh: maul.dreh });
    merke(maul.x, maul.z, maul.mass * 0.75);
  }
  if (maul && da('gangstueck')) {
    // Vom Rachen (im Hinterkopf versteckt) bis zum Höhlenausgang, schnurgerade wie die Höhle: mehrere
    // gleiche Gangstücke hintereinander statt eines langen, gestreckten Gangs. Der alte Gang war
    // gekrümmt und wurde hinten enger, der gerade Schnitt nahm dort Wand und Decke mit (Robin,
    // 07.12.: „bis die Außenwand hört dann irgendwann auf, da ist ein großes Loch“), und über die
    // ganze Höhle gezogen war seine Textur verschwommen. Das Stück ist an beiden Enden offen, die
    // Stöße liegen Rand an Rand.
    // Innen misst es an den Stützrahmen 0,70 der Höhe (Mitte bei x = −0,025), unter 0,48 der Höhe:
    // Bei Höhe 20 und 1,12-facher Breite sind das 15,7 Durchgang für 14 Fahrbahn plus Wände.
    const a = abtastungBei(strecke, maul.bis - 3);
    const b = abtastungBei(strecke, maul.hoehleBis + 2);
    const H = 20;
    const breit = 1.12;
    const laenge = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(2, Math.round(laenge / 22));
    const versatz = -0.025 * H * breit;
    const f = fuss.gangstueck!;
    // Leicht überlappend, damit an den Stößen kein Spalt aufgeht.
    const lang = ((laenge / n) * 1.04) / (f.tiefe * H);
    for (let i = 0; i < n; i += 1) {
      const u = (i + 0.5) / n;
      setze('gangstueck', {
        x: a.x + (b.x - a.x) * u + maul.tz * versatz,
        y: a.z + (b.z - a.z) * u - maul.tx * versatz,
        boden: Math.min(a.y, b.y) - 0.4,
        mass: H,
        breit,
        lang,
        dreh: maul.dreh,
      });
    }
    for (let s = maul.bis; s < maul.hoehleBis; s += 8) {
      const q = abtastungBei(strecke, s);
      merke(q.x, q.z, 13);
    }
  }

  /* Hafentor: ein Stadttor über der Einfahrt zum Steg, statt eines Steinkastens. */
  {
    let von = -1;
    let bis = -1;
    for (let s = 0; s < L; s += 1) {
      const q = abtastungBei(strecke, s);
      if (q.art === 'tunnel' && q.y <= 8) {
        if (von < 0) von = s;
        bis = s;
      } else if (von >= 0) break;
    }
    if (von >= 0 && da('hafentor')) {
      const q = abtastungBei(strecke, (von + bis) / 2);
      // Torbogen 0,45 der Höhe breit: bei 31 gut 14 für 12 Fahrbahn plus Tunnelwände.
      setze('hafentor', { x: q.x, y: q.z, boden: q.y - 0.3, mass: 31, dreh: laengs(q) });
      merke(q.x, q.z, 9);
    }
  }

  /*
   * Hafengassen und Oberstadt: geschlossene Häuserzeilen. Robin, 07.12.2026: Einzelhäuser mit Lücken,
   * durch die man durchsieht und die in Kurven wachsen, „stört mich auch auf allen Maps“ — „gegen
   * Reihenhäuser mit Eck- und Endständen habe ich gar nichts“.
   *
   * Darum beginnt und endet jede Zeile mit einem Haus, dessen Außenseite gestaltet ist (Eckhaus mit
   * Turm, Endhaus mit Ankerwand); dazwischen stehen Häuser Ecke an Ecke. Jedes Haus rückt so weit
   * zurück, dass es vorn UND hinten mit dem Vorgänger überlappt — in Außenkurven klafften sonst die
   * hinteren Ecken. Eine zweite, höhere Reihe dahinter füllt den Blick über die Dächer.
   *
   * Seitenlage der Modelle (Front +Z): Beim Eckhaus sitzt der Turm bei +x, die schlichte Brandwand bei −x;
   * beim Endhaus ist −x die geschmückte Seite. Auf der rechten Seite (+1) zeigt −x in Fahrtrichtung.
   */
  type Haus = { m: Modell; hoch: [number, number]; gewicht: number };
  const MITTE: readonly Haus[] = [
    { m: 'reihe_a', hoch: [13, 15], gewicht: 3 },
    { m: 'reihe_b', hoch: [13, 15], gewicht: 3 },
    { m: 'haus_breit', hoch: [12, 15], gewicht: 2 },
    { m: 'haus_schmal', hoch: [13, 16], gewicht: 2 },
    { m: 'taverne', hoch: [11, 13], gewicht: 1 },
    { m: 'ausguckhaus', hoch: [15, 19], gewicht: 1 },
  ];
  const summe = MITTE.filter((h) => da(h.m)).reduce((a, h) => a + h.gewicht, 0);
  const waehle = (nicht: Modell | null): Haus | null => {
    let wahl: Haus | null = null;
    for (let versuch = 0; versuch < 4 && (wahl === null || wahl.m === nicht); versuch += 1) {
      let x = r() * summe;
      for (const h of MITTE) {
        if (!da(h.m)) continue;
        x -= h.gewicht;
        if (x <= 0) {
          wahl = h;
          break;
        }
      }
    }
    return wahl;
  };
  type Ecke = { x: number; z: number };
  const ecken = (s: number, seite: number, vorn: number, w: number, d: number) => {
    const f = ortAufWeg(strecke, s, seite * vorn);
    const h = ortAufWeg(strecke, s, seite * (vorn + d));
    const tx = f.tx;
    const tz = f.tz;
    return {
      tx,
      tz,
      vorAnfang: { x: f.x - (tx * w) / 2, z: f.z - (tz * w) / 2 },
      hintAnfang: { x: h.x - (tx * w) / 2, z: h.z - (tz * w) / 2 },
      vorEnde: { x: f.x + (tx * w) / 2, z: f.z + (tz * w) / 2 },
      hintEnde: { x: h.x + (tx * w) / 2, z: h.z + (tz * w) / 2 },
    };
  };
  const UEBERLAPP = 0.4;
  /** Mitte eines Hauses (Breite w, Tiefe d), das vorn und hinten mindestens UEBERLAPP mit dem Vorgänger überlappt. */
  const anschliessen = (s0: number, seite: number, vorn: number, w: number, d: number, vor: Ecke, hint: Ecke): number => {
    let s = s0 + w / 2;
    for (let i = 0; i < 5; i += 1) {
      const e = ecken(s, seite, vorn, w, d);
      const vorweg = Math.max(
        (e.vorAnfang.x - vor.x) * e.tx + (e.vorAnfang.z - vor.z) * e.tz,
        (e.hintAnfang.x - hint.x) * e.tx + (e.hintAnfang.z - hint.z) * e.tz,
      );
      s -= vorweg + UEBERLAPP;
    }
    return s;
  };
  const zeile = (seite: number, vorn: (q: Abtastung) => number, tiefe: number, hoeher: number, mitEnden: boolean) => {
    // Wo darf die Zeile stehen? Stadtabschnitt, kein anderes Streckenstück, nichts Gesetztes im Weg, kein Abhang.
    const ok: boolean[] = [];
    for (let s = 0; s < L; s += 1) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'stadt') {
        ok.push(false);
        continue;
      }
      const v = vorn(q);
      const a = ortAufWeg(strecke, s, seite * (v + 1));
      const b = ortAufWeg(strecke, s, seite * (v + tiefe - 1));
      ok.push(
        freiVonStrecke(strecke, a.x, a.z, v - 0.2) &&
          freiVonStrecke(strecke, b.x, b.z, v - 0.2) &&
          frei(a.x, a.z, 1) &&
          frei(b.x, b.z, 1) &&
          boden.hoehe(b.x, b.z) > q.y - 3,
      );
    }
    const laeufe: [number, number][] = [];
    for (let s = 0; s < L; ) {
      if (!ok[s]) {
        s += 1;
        continue;
      }
      let e = s;
      while (e + 1 < L && ok[e + 1]) e += 1;
      if (e - s >= 12) laeufe.push([s, e]);
      s = e + 1;
    }
    const neu: { x: number; z: number; r: number }[] = [];
    const anfangsHaus: Modell = seite > 0 ? 'eckhaus' : 'brandmauer';
    const endHaus: Modell = seite > 0 ? 'brandmauer' : 'eckhaus';
    for (const [a, b] of laeufe) {
      let vor: Ecke | null = null;
      let hint: Ecke | null = null;
      let ende = a;
      let vorher: Modell | null = null;
      for (let n = 0; n < 60; n += 1) {
        const anfang = n === 0 && mitEnden && da(anfangsHaus);
        // Passt nach dem nächsten Mittelhaus noch das Endhaus? Sonst kommt jetzt das Endhaus.
        const endW = da(endHaus) ? fuss[endHaus]!.breite * 14 : 0;
        const schluss = mitEnden && n > 0 && da(endHaus) && b - ende < endW + 12;
        const h: Haus | null = anfang
          ? { m: anfangsHaus, hoch: [13, 15], gewicht: 0 }
          : schluss
            ? { m: endHaus, hoch: [13, 15], gewicht: 0 }
            : waehle(vorher);
        if (!h) break;
        const f = fuss[h.m]!;
        const mass = (h.hoch[0] + r() * (h.hoch[1] - h.hoch[0])) * hoeher;
        const w = f.breite * mass;
        const d = f.tiefe * mass;
        const v = vorn(abtastungBei(strecke, ende));
        const s = vor && hint ? anschliessen(ende, seite, v, w, d, vor, hint) : ende + w / 2;
        if (s + w / 2 > b + (schluss ? 3 : 0)) break;
        const q = abtastungBei(strecke, s);
        const o = ortAufWeg(strecke, s, seite * (v + d / 2));
        setze(h.m, { x: o.x, y: o.z, boden: q.y - 0.2, mass, dreh: zurStrasse(o, seite) });
        neu.push({ x: o.x, z: o.z, r: Math.min(w, d) * 0.5 });
        const e = ecken(s, seite, v, w, d);
        vor = e.vorEnde;
        hint = e.hintEnde;
        ende = s + w / 2;
        vorher = h.m;
        if (schluss) break;
      }
    }
    for (const t of neu) merke(t.x, t.z, t.r);
  };
  for (const seite of [-1, 1]) {
    zeile(seite, (q) => q.halb + 1.3, 7, 1, true);
    // Zweite Reihe: höher, damit ihre Dächer über die vordere schauen; ohne Eckhäuser (man sieht ihre Enden kaum).
    zeile(seite, (q) => q.halb + 1.3 + 7.2, 7.5, 1.25, false);
  }

  /* Hafenplatz: Fässer, Kisten, Laternen, ein Anker als Denkmal, Kanonen am Kai. */
  for (let s = 3, n = 0; s < L; s += 8, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'platz') continue;
    for (const seite of [-1, 1]) {
      const wahl: Modell = (['laterne', 'faesser', 'kisten', 'laterne', 'fischernetz'] as const)[(n + (seite > 0 ? 2 : 0)) % 5]!;
      const o = ortAufWeg(strecke, s, seite * (q.halb + 2.6));
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 2.2) || !frei(o.x, o.z, 1.4)) continue;
      merke(o.x, o.z, 1.4);
      setze(wahl, { x: o.x, y: o.z, boden: q.y - 0.05, mass: wahl === 'laterne' ? 4.2 : 2.2, dreh: zurStrasse(o, seite) });
    }
  }
  {
    const o = ortAufWeg(strecke, 30, -(abtastungBei(strecke, 30).halb + 7));
    if (frei(o.x, o.z, 2)) setze('anker', { x: o.x, y: o.z, boden: abtastungBei(strecke, 30).y, mass: 5, dreh: 30 });
  }

  /* Steg: Poller an beiden Kanten, Kisten und Fässer, Laternen; die Galeone liegt daneben vor Anker. */
  let stegVon = -1;
  let stegBis = -1;
  for (let s = 0, n = 0; s < L; s += 7, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'bruecke' || q.y > 5) continue;
    if (stegVon < 0) stegVon = s;
    stegBis = s;
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, s, seite * (q.halb + 1));
      setze('poller', { x: o.x, y: o.z, boden: q.y - 0.95, mass: 1.5, dreh: zurStrasse(o, seite) });
    }
    if (n % 3 === 1) {
      const sg = n % 2 === 0 ? 1 : -1;
      const o = ortAufWeg(strecke, s, sg * (q.halb + 0.6));
      setze('laterne', { x: o.x, y: o.z, boden: q.y - 0.9, mass: 4.4, dreh: zurStrasse(o, sg) });
    }
  }
  const galeonen: { x: number; z: number; dreh: number }[] = [];
  if (stegVon >= 0 && da('galeone')) {
    // Längsseits am geraden Nordstück des Stegs, auf der Meerseite.
    const s = stegVon + (stegBis - stegVon) * 0.62;
    const q = abtastungBei(strecke, s);
    const seite = aussen(s, q.halb + 20);
    const m = 30;
    const breit = fuss.galeone!.breite * m;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 3 + breit / 2));
    setze('galeone', { x: o.x, y: o.z, boden: -2.6, mass: m, dreh: laengs(q) });
    galeonen.push({ x: o.x, z: o.z, dreh: laengs(q) });
    // Ruderboote dümpeln zwischen Steg und Schiff und weiter draußen.
    for (let k = 0; k < 4; k += 1) {
      const ob = ortAufWeg(strecke, stegVon + 20 + k * 26, aussen(stegVon + 20 + k * 26, q.halb + 10) * (q.halb + 5 + r() * 6));
      setze('ruderboot', { x: ob.x, y: ob.z, boden: -0.35, mass: 1.6, dreh: r() * 360 });
    }
  }

  /* Strand: innen Palmen in zwei Reihen und Felsen, Strandhütten; außen Boote und das Wrack im Sand. */
  for (let s = 0, n = 0; s < L; s += 5.5, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'strand') continue;
    const auss = aussen(s, q.halb + 9);
    for (const reihe of [0, 1]) {
      const quer = -auss * (q.halb + 5.2 + reihe * 5 + r() * 2.5);
      const o = ortAufWeg(strecke, s + r() * 3, quer);
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 4.8) || !frei(o.x, o.z, 1.6)) continue;
      merke(o.x, o.z, 1.6);
      const huette = n % 13 === 6 && reihe === 1;
      const fels = !huette && n % 5 === 2;
      const modell: Modell = huette ? 'strandhuette' : fels ? 'felswand' : 'palme';
      setze(modell, { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.1, mass: huette ? 6 : fels ? 3.5 + r() * 3 : 11 + r() * 6, breit: huette || fels ? 1 : 0.9 + r() * 0.25, dreh: huette ? zurStrasse(o, -auss) : r() * 360 });
    }
    {
      const o = ortAufWeg(strecke, s + r() * 4, -auss * (q.halb + 4 + r() * 10));
      if (freiVonStrecke(strecke, o.x, o.z, q.halb + 3.6) && r() < 0.7) setze('busch', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.1, mass: 1.4 + r() * 1.4, breit: 0.45, dreh: r() * 360 });
    }
    if (n % 11 === 4) {
      const o = ortAufWeg(strecke, s, auss * (q.halb + 9 + r() * 4));
      if (frei(o.x, o.z, 2)) setze('ruderboot', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z), mass: 1.7, dreh: r() * 360 });
    }
  }
  {
    // Das Wrack liegt auf halber Strandgeraden im Sand, die Schatztruhe daneben.
    let strandVon = -1;
    let strandBis = -1;
    for (let s = 0; s < L; s += 2) {
      if (abtastungBei(strecke, s).art !== 'strand') continue;
      if (strandVon < 0) strandVon = s;
      strandBis = s;
    }
    if (strandVon >= 0) {
      const s = strandVon + (strandBis - strandVon) * 0.38;
      const q = abtastungBei(strecke, s);
      const auss = aussen(s, q.halb + 9);
      const o = ortAufWeg(strecke, s, auss * (q.halb + 15));
      setze('schiffswrack', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.4, mass: 7, dreh: laengs(q) + 25 });
      const t = ortAufWeg(strecke, s + 9, auss * (q.halb + 8.5));
      setze('schatztruhe', { x: t.x, y: t.z, boden: boden.hoehe(t.x, t.z), mass: 1.5, dreh: zurStrasse(t, auss) });
    }
  }

  /* Wasserstrecke (09.12.2026): Felsen als Riffkante zu beiden Seiten, ein zweites Wrack, Anker und eine offene
     Truhe auf dem Meeresgrund. Seegras und Korallen kommen als eigene Schar (`Riff`). */
  {
    let tauchVon = -1;
    let tauchBis = -1;
    for (let s = 0; s < L; s += 2) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'unterwasser' || q.y > -1) continue;
      if (tauchVon < 0) tauchVon = s;
      tauchBis = s;
    }
    if (tauchVon >= 0) {
      for (let s = tauchVon, n = 0; s <= tauchBis; s += 6, n += 1) {
        const q = abtastungBei(strecke, s);
        for (const seite of [-1, 1]) {
          const o = ortAufWeg(strecke, s + r() * 3, seite * (q.halb + 5 + r() * 3));
          if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 4) || !frei(o.x, o.z, 2)) continue;
          merke(o.x, o.z, 2);
          setze('felswand', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.3, mass: 3 + r() * 3, breit: 1, dreh: r() * 360 });
        }
      }
      const mitte = (tauchVon + tauchBis) / 2;
      const q = abtastungBei(strecke, mitte);
      const auss = aussen(mitte, q.halb + 9);
      const w = ortAufWeg(strecke, mitte - 4, auss * (q.halb + 12));
      setze('schiffswrack', { x: w.x, y: w.z, boden: boden.hoehe(w.x, w.z) - 0.6, mass: 8, dreh: laengs(q) - 20 });
      const a = ortAufWeg(strecke, tauchVon + 6, -auss * (q.halb + 6));
      if (frei(a.x, a.z, 2)) setze('anker', { x: a.x, y: a.z, boden: boden.hoehe(a.x, a.z), mass: 4, dreh: 70 });
      const t = ortAufWeg(strecke, tauchBis - 6, -auss * (q.halb + 4.5));
      if (frei(t.x, t.z, 1.5)) setze('schatztruhe', { x: t.x, y: t.z, boden: boden.hoehe(t.x, t.z), mass: 1.6, dreh: zurStrasse(t, -auss) });
    }
  }

  /* Leuchtturm an der Haarnadel am Strandende, außen vor dem Scheitel. */
  let mal: Wahrzeichen = { leuchtturm: null };
  {
    let best = { s: -1, w: 0 };
    for (let s = 0; s < L; s += 4) {
      const a = abtastungBei(strecke, s);
      const b = abtastungBei(strecke, s + 40);
      if (a.art !== 'strand' || b.art !== 'strand') continue;
      const w = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
      if (w > best.w) best = { s, w };
    }
    if (best.s >= 0) {
      // Innen in der Kehre stand er nur 6 von der Fahrbahnmitte (halbe Breite 8): Der Sockel ragte auf
      // die Strecke und füllte im Rundgang (07.12.) eine Sekunde lang das ganze Bild. Außen vor dem
      // Scheitel, 18 hinter dem Fahrbahnrand, steht er auf seinen Felsen am Wasser und bleibt im Blick.
      const a = abtastungBei(strecke, best.s);
      const b = abtastungBei(strecke, best.s + 40);
      const m = abtastungBei(strecke, best.s + 20);
      const cx = (a.x + b.x) / 2;
      const cz = (a.z + b.z) / 2;
      const d = Math.hypot(m.x - cx, m.z - cz) || 1;
      const weg = m.halb + 18;
      mal = { leuchtturm: { x: m.x + ((m.x - cx) / d) * weg, z: m.z + ((m.z - cz) / d) * weg, boden: m.y - 0.4 } };
      merke(mal.leuchtturm!.x, mal.leuchtturm!.z, 9);
    }
  }

  /* Dschungelpfade und Abfahrt: dichte Palmen und Felsen an beiden Seiten, ab und zu ein Wegweiser. */
  for (let s = 0, n = 0; s < L; s += 5, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'weg') continue;
    for (const seite of [-1, 1]) {
      for (const reihe of [0, 1, 2]) {
        // Die dritte Reihe nur lückenhaft: Die Wand aus Palmen steht auch so, und jede kostet gut 1000 Dreiecke.
        if (reihe === 2 && r() < 0.65) continue;
        const quer = seite * (q.halb + 5.4 + reihe * 4.6 + r() * 2);
        const o = ortAufWeg(strecke, s + r() * 2.5, quer);
        if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 5) || !frei(o.x, o.z, 1.5)) continue;
        merke(o.x, o.z, 1.5);
        const fels = (n + reihe) % 6 === 3;
        setze(fels ? 'felswand' : 'palme', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.15, mass: fels ? 3 + r() * 4 : 10 + r() * 7, breit: fels ? 1 : 0.9 + r() * 0.25, dreh: r() * 360 });
      }
    }
    // Unterholz: Farnbüsche zwischen Fahrbahnrand und Palmen und dahinter, damit kein kahler Rasen bleibt.
    for (const seite of [-1, 1]) {
      for (let k = 0; k < 2; k += 1) {
        const o = ortAufWeg(strecke, s + r() * 4, seite * (q.halb + 4 + r() * 14));
        // Der Busch ist gut sechsmal so breit wie hoch: mit 0,45 Breite ragen die Wedel nicht über die Fahrbahn.
        if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 3.6)) continue;
        setze('busch', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.1, mass: 1.6 + r() * 1.6, breit: 0.4 + r() * 0.2, dreh: r() * 360 });
      }
    }
    if (n % 40 === 12) {
      const o = ortAufWeg(strecke, s, q.halb + 3.2);
      if (frei(o.x, o.z, 1)) setze('wegweiser', { x: o.x, y: o.z, boden: q.y, mass: 2.6, dreh: zurStrasse(o, 1) });
    }
  }

  /* Schatzhöhle: Truhen an den Wänden zwischen den Fackeln. */
  if (maul) {
    for (let s = maul.bis + 4, n = 0; s < hoehleBis - 4; s += 7, n += 1) {
      const q = abtastungBei(strecke, s);
      const seite = n % 2 === 0 ? -1 : 1;
      const o = ortAufWeg(strecke, s, seite * (q.halb - 0.2));
      setze('schatztruhe', { x: o.x, y: o.z, boden: q.y, mass: 1.3, dreh: zurStrasse(o, seite) });
    }
  }

  /* Kanonen über dem Hafen: zwei Stück auf der Kaimauer, sie zielen aufs Meer. */
  if (stegVon >= 0) {
    for (const k of [0.15, 0.35]) {
      const s = stegVon + (stegBis - stegVon) * k;
      const q = abtastungBei(strecke, s);
      const innenSeite = -aussen(s, q.halb + 12);
      const o = ortAufWeg(strecke, s, innenSeite * (q.halb + 7));
      if (frei(o.x, o.z, 2)) setze('kanone', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z), mass: 3, dreh: zurStrasse(o, innenSeite) + 180 });
    }
  }

  return { plan, mal };
}

/* --------------------------------------------------------------------------
 * Segelschiffe draußen auf dem Meer
 * ------------------------------------------------------------------------ */

function Segler({ modell, mitte }: { modell: Object3D | undefined; mitte: [number, number] }): React.JSX.Element | null {
  const schiffe = useMemo(() => {
    if (!modell) return [];
    return [
      { r: 420, v: 0.012, w: 1.1, m: 26 },
      { r: 520, v: -0.009, w: 3.9, m: 30 },
    ].map((s) => ({ ...s, o: modell.clone() }));
  }, [modell]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (const s of schiffe) {
      const w = s.w + t * s.v;
      s.o.position.set(mitte[0] + Math.cos(w) * s.r, -2.4 + Math.sin(t * 0.7 + s.w) * 0.25, mitte[1] + Math.sin(w) * s.r);
      const dx = -Math.sin(w) * Math.sign(s.v);
      const dz = Math.cos(w) * Math.sign(s.v);
      // Die Länge des Schiffs liegt entlang Z: Bug in Fahrtrichtung, leichtes Schaukeln.
      s.o.rotation.set(Math.sin(t * 0.9 + s.w) * 0.03, Math.atan2(dx, dz), Math.sin(t * 0.6 + s.w) * 0.04);
      s.o.scale.setScalar(s.m);
    }
  });
  if (schiffe.length === 0) return null;
  return (
    <group>
      {schiffe.map((s, i) => (
        <primitive key={i} object={s.o} />
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Die Welt
 * ------------------------------------------------------------------------ */

/**
 * Gemalte Aufsteller im Inselinneren (Robin, 07.12.): Von oben war die Insel eine große, leere
 * Wiese zwischen den Fahrbahnen. Palmengruppen, Dschungelfelsen und Ruinen füllen sie, ohne
 * tausende Dreiecke — ab 26 neben jeder Fahrbahn, damit man an keinem davon nah vorbeifährt
 * und sieht, dass er flach ist. Teil 3 (Ruine) und 5 (Ausguck) sind Landmarken und seltener.
 */
function buchtAufsteller(strecke: Strecke, boden: Inselboden, innen: (x: number, z: number) => boolean): Aufstellung[] {
  const r = zufall(4242);
  const maul = maulVon(strecke);
  const p = strecke.proben;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q.x);
    x1 = Math.max(x1, q.x);
    z0 = Math.min(z0, q.z);
    z1 = Math.max(z1, q.z);
  }
  const aus: Aufstellung[] = [];
  const RASTER = 13;
  for (let x = x0 - 60; x < x1 + 60; x += RASTER) {
    for (let z = z0 - 60; z < z1 + 60; z += RASTER) {
      const px = x + (r() - 0.5) * RASTER * 0.9;
      const pz = z + (r() - 0.5) * RASTER * 0.9;
      const y = boden.hoehe(px, pz);
      // Nur auf Land (über dem Strand) und nicht unter dem Schädel.
      if (y < 1.6 || (maul && unterSchaedel(maul, px, pz)) || !freiVonStrecke(strecke, px, pz, 26)) continue;
      // Außerhalb der Schleife ist nur nahe den Gassen Land; dort dünner.
      if (!innen(px, pz) && r() < 0.5) continue;
      if (r() < 0.25) continue;
      const w = r();
      const teil = w < 0.3 ? 0 : w < 0.5 ? 2 : w < 0.68 ? 1 : w < 0.84 ? 4 : w < 0.94 ? 3 : 5;
      const roh = teil === 0 ? 15 + r() * 7 : teil === 2 ? 8 + r() * 4 : teil === 5 ? 13 + r() * 3 : 11 + r() * 8;
      const hoehe = Math.min(roh, 30 / BUCHT_ATLAS[teil]!.seiten);
      const fuss = fussAmHang((a, b) => boden.hoehe(a, b), px, pz, (hoehe * BUCHT_ATLAS[teil]!.seiten) / 2);
      aus.push({ x: px, z: pz, y: Math.min(y, fuss) - 0.8, teil, hoehe, spiegel: r() < 0.5 });
    }
  }
  return aus;
}

export function Buchtwelt({ strecke, mitte }: { strecke: Strecke; mitte: [number, number]; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const neu = useModelle(WUENSCHE_NEU, '/kart/bucht');
  const golf = useModelle(WUENSCHE_GOLF, BUCHT_KURS.ordner);
  const wolke = useModelle(WUENSCHE_WOLKE, '/kart/wolke');
  const fertig = neu.fertig && golf.fertig && wolke.fertig;
  // Die Palme kommt aus Code statt aus dem Golfkurs (Begründung in palme.ts).
  const modelle = useMemo((): Record<string, Object3D> => {
    const m: Record<string, Object3D> = { ...golf.modelle, ...wolke.modelle, ...ohneHd(neu.modelle), palme: eigenePalme(), busch: eigenerBusch() };
    // Schädel und Gang sieht man von innen: Tripo-Flächen zeigen dort teils nach außen, und von der
    // Rückseite gezeichnet wären das kleine Löcher in Rachen und Wand (Robin, 07.12.: „auch vorne sind kleinere“).
    for (const name of ['schaedel', 'gangstueck']) {
      m[name]?.traverse((o) => {
        const mat = (o as Mesh).material;
        for (const s of Array.isArray(mat) ? mat : mat ? [mat] : []) s.side = DoubleSide;
      });
    }
    return m;
  }, [neu.modelle, golf.modelle, wolke.modelle]);
  const boden = useMemo(() => inselbodenVon(strecke), [strecke]);
  const innen = useMemo(() => innenTest(strecke), [strecke]);
  const zaun = useMemo(() => seilzaun(strecke, innen), [strecke, innen]);
  const aufbau = useMemo(() => {
    if (!fertig) return null;
    const fuss: Partial<Record<Modell, Fuss>> = {};
    for (const m of [...NEU, ...GOLF, 'kanone', 'palme', 'busch'] as Modell[]) {
      const o = modelle[m];
      if (o) fuss[m] = miss(o);
    }
    return aufstellung(strecke, fuss, boden, innen);
  }, [fertig, modelle, strecke, boden, innen]);
  const aufsteller = useMemo(() => buchtAufsteller(strecke, boden, innen), [strecke, boden, innen]);
  return (
    <group>
      <Meer mitte={mitte} />
      <Boden strecke={strecke} />
      <Riff strecke={strecke} hoehe={boden.hoehe} />
      <Unterwasserdunst wasser={strecke.wasser} />
      <Pfosten orte={zaun.pfosten} farbe="#8a5a2b" />
      <Pfosten orte={zaun.seile} farbe="#d9c08a" />
      {aufbau?.mal.leuchtturm && <Leuchtturm {...aufbau.mal.leuchtturm} />}
      {aufbau &&
        (Object.entries(aufbau.plan) as [Modell | Leicht, Scharteil[]][]).map(([name, teile]) => {
          const modell = modelle[name];
          if (!modell || teile.length === 0) return null;
          const sicht = IMMER.has(name) ? 2000 : QUALITAET.sicht;
          const fern = (NEU_FERN as readonly string[]).includes(name) ? modelle[`${name}_fern`] : undefined;
          return <Kachelschar key={name} name={name} modell={modell} fern={fern} teile={teile} sicht={sicht} schatten={QUALITAET.alleSchatten || !OHNE_SCHATTEN.has(name)} />;
        })}
      <Segler modell={modelle.galeone} mitte={mitte} />
      <Aufsteller bild="/kart/bucht/kulisse/aufsteller.webp" atlas={BUCHT_ATLAS} orte={aufsteller} />
    </group>
  );
}
