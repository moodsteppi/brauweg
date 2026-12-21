/**
 * Die Welt von Göttingen (Kartrennen, 09.12.2026, Robins Wahl; Bauplan docs/KART-GOETTINGEN.md): die
 * Universitätsstadt an einem sonnigen Sommertag, vierte Strecke des Stern-Cups (nach Sofie, Weihnachtsmarkt und Eisberg).
 *
 * Wie Hof und Weihnachtsmarkt ersetzt sie Deko, Weide, Festschmuck und Rand (`eigeneWelt`). Was sie trägt:
 * - **Höhenfeld** (`goebodenVon`, nach dem Muster von Sofies Hof): Der Boden folgt der Fahrbahn. So entsteht der
 *   Stadtwall von selbst als grüner Damm unter der Lindenallee (Krone 8), Becken und Kiessee sind Mulden unter dem
 *   Wasser. Ab rund 90 von der Strecke steigen bewaldete Hügel an (Hainberg), damit der Rand nie zu sehen ist.
 * - **Die Zentrale** (Brauweg 23): das Tripo-Modell nach dem Street-View-Bild, davor ein Vorgarten mit grauem
 *   Stabzaun ohne Tor (Robin: „vorne ist kein Eingangstor“), links die Garage mit gepflasterter Zufahrt nach
 *   hinten, und an der Fassade das Schild „ZENTRALE“ — gemalt im Code, weil Tripo keine Schrift kann.
 * - **Freibad**: türkise Becken mit Fliesenrand und Bahnleinen, Sprungturm, Rutsche, Liegewiese mit Schirmen.
 * - **Palmenhaus** über der Abkürzung: ein Glasgewölbe aus Code (durchfahren lässt sich kein Tripo-Modell).
 * - **Häuser**: Villen am Brauweg, Fachwerk in Weender Straße und am Markt Wand an Wand (wie `zeile` der
 *   Marktwelt), dahinter Dächer bis gut 100 von der Fahrbahn; vom Wall aus sieht man über sie hinweg.
 */

import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, type Object3D, RepeatWrapping, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { type Scharteil, useKacheln, useModelle } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { type Abtastung, type Strecke, abtastungBei, imWasser, ortAufWeg } from '../strecke';
import { BECKEN, GAENSELIESEL, PALMENHAUS, WALLKRONE, ZENTRALE } from '../strecken';
import { KURS, zufall } from './gemeinsam';
import { HD_BURGHOF, hdWuensche, ohneHd } from './hd';
import { naechsteAller } from './Hofwelt';
import { Kachelschar, type Lebendig } from './Kachelschar';
import { QUALITAET } from './qualitaet';
import { type Fuss, Pfosten, fbm, glatt, miss, zu } from './welthelfer';

/* --------------------------------------------------------------------------
 * Maße
 * ------------------------------------------------------------------------ */

/** Höhe der Zentrale: drei Geschosse auf Sandsteinsockel plus Walmdach, wie die Villen ringsum. */
const ZENTRALE_HOCH = 15;
/** Tiefe des Vorgartens zwischen Hausfront und Fahrbahnrand (Gehsteig und Zaun eingeschlossen). */
const VORGARTEN = 9;
/** Tiefe der Becken unter dem Wasserspiegel (man sieht sie nicht, das Wasser deckt — aber der Rand muss passen). */
const BECKEN_TIEF = 1.8;
/** Breite des Fliesenrands um die Becken. */
const BECKEN_RAND = 1.4;

function imBecken(x: number, z: number, rand = 0): boolean {
  return BECKEN.some((b) => x > b.x0 - rand && x < b.x1 + rand && z > b.z0 - rand && z < b.z1 + rand);
}

/** Liegt (x, z) im Palmenhaus (mit Rand)? Das Haus steht schräg, darum im gedrehten Rahmen gemessen. */
function palmenhausRichtung(strecke: Strecke): { tx: number; tz: number } {
  // Richtung der Abkürzung an der Hausmitte: Das Glasgewölbe liegt genau längs der Fahrt.
  let best: Abtastung | null = null;
  let bestD = Infinity;
  for (const nw of strecke.nebenwege) {
    for (const q of nw.proben) {
      const d = Math.hypot(q.x - PALMENHAUS.x, q.z - PALMENHAUS.z);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
  }
  return best ? { tx: best.tx, tz: best.tz } : { tx: -Math.SQRT1_2, tz: Math.SQRT1_2 };
}
function imPalmenhaus(x: number, z: number, r: { tx: number; tz: number }, rand = 0): boolean {
  const dx = x - PALMENHAUS.x;
  const dz = z - PALMENHAUS.z;
  const laengs = dx * r.tx + dz * r.tz;
  const quer = -dx * r.tz + dz * r.tx;
  return Math.abs(laengs) < PALMENHAUS.laenge / 2 + rand && Math.abs(quer) < PALMENHAUS.breit / 2 + rand;
}

/* --------------------------------------------------------------------------
 * Höhenfeld
 * ------------------------------------------------------------------------ */

interface Goeboden {
  hoehe(x: number, z: number): number;
  geo: BufferGeometry;
}
const LAGER = new WeakMap<Strecke, Goeboden>();

/**
 * Höhenfeld wie auf Sofies Hof: Nahe der Fahrbahn folgt der Boden ihr (der Wall wird so zum Damm), weiter weg ist
 * er eben, ab rund 90 steigen Hügel. Becken und See sind Mulden. Danach ein Hangbegrenzer (nur absenken), damit der
 * Damm eine gleichmäßige Böschung bekommt statt einer Stufe.
 */
function goebodenVon(strecke: Strecke): Goeboden {
  const da = LAGER.get(strecke);
  if (da) return da;
  // Brücken und Stege deckeln das Gelände nur; die Absprungkante soll keinen Erdkeil unter sich haben.
  const naechste = naechsteAller(strecke, (q) => q.art !== 'bruecke' && q.art !== 'kante');
  // Der Markt ist gepflastert: ein Rund um das Gänseliesel und der Weg von dort zur Fahrbahn (dieselbe Sichtachse,
  // die aufstellung() von Häusern freihält). Als Wiese sah der Platz aus wie ein Vorgarten.
  const marktRand = naechste(GAENSELIESEL.x, GAENSELIESEL.z, 90);
  const amMarkt = (x: number, z: number): boolean => {
    if (Math.hypot(x - GAENSELIESEL.x, z - GAENSELIESEL.z) < 17) return true;
    if (!marktRand) return false;
    const ax = marktRand.q.x - GAENSELIESEL.x;
    const az = marktRand.q.z - GAENSELIESEL.z;
    const t = Math.max(0, Math.min(1, ((x - GAENSELIESEL.x) * ax + (z - GAENSELIESEL.z) * az) / (ax * ax + az * az)));
    return Math.hypot(x - GAENSELIESEL.x - ax * t, z - GAENSELIESEL.z - az * t) < 10;
  };
  const ZELLE = 4;
  let tx0 = Infinity;
  let tx1 = -Infinity;
  let tz0 = Infinity;
  let tz1 = -Infinity;
  for (const q of strecke.proben) {
    tx0 = Math.min(tx0, q.x);
    tx1 = Math.max(tx1, q.x);
    tz0 = Math.min(tz0, q.z);
    tz1 = Math.max(tz1, q.z);
  }
  const RAND = 190;
  const x0 = Math.floor((tx0 - RAND) / ZELLE) * ZELLE;
  const z0 = Math.floor((tz0 - RAND) / ZELLE) * ZELLE;
  const nx = Math.ceil((tx1 + RAND - x0) / ZELLE) + 1;
  const nz = Math.ceil((tz1 + RAND - z0) / ZELLE) + 1;
  const h = new Float32Array(nx * nz);
  /** 0 Wiese, 1 Kies, 2 Pflaster, 3 Fliesen (Beckenrand), 4 Rasen (Liegewiese), 5 Ufer, 6 Wald. */
  const art = new Uint8Array(nx * nz);
  const fest = new Uint8Array(nx * nz);
  const grob = strecke.proben.filter((_, i) => i % 10 === 0);
  for (const nw of strecke.nebenwege) grob.push(...nw.proben.filter((_, i) => i % 10 === 0));
  const natur = (x: number, z: number): { y: number; wald: number } => {
    let weit = Infinity;
    for (const q of grob) weit = Math.min(weit, (q.x - x) ** 2 + (q.z - z) ** 2);
    const aus = glatt(90, 200, Math.sqrt(weit) + (fbm(x / 50 - 7, z / 50 + 3) - 0.5) * 40);
    return { y: (fbm(x / 38, z / 38) - 0.5) * 0.5 + aus * (12 + fbm(x / 70 + 3, z / 70 - 2) * 26), wald: aus };
  };
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const nat = natur(x, z);
      let wert = nat.y;
      let a = nat.wald > 0.35 ? 6 : 0;
      if (imBecken(x, z)) {
        wert = strecke.wasser - BECKEN_TIEF;
        fest[k] = 1;
        h[k] = wert;
        art[k] = 3;
        continue;
      }
      if (imWasser(strecke, x, z)) {
        // Mulde unter dem Kiessee: tief genug, dass am Ufer kein Gras durchs Wasser sticht.
        wert = Math.min(wert, strecke.wasser - 1.6);
        a = 5;
      } else if (imBecken(x, z, 7)) {
        wert = -0.05;
        fest[k] = 1;
        a = 3;
      }
      const n = naechste(x, z, 60);
      if (n) {
        const { q, rand } = n;
        // Auf dem Wall nur ein schmaler ebener Streifen, dann die Böschung; in der Stadt weit eben.
        const wall = q.y > 2;
        const flach = wall ? 3.5 : q.art === 'platz' ? 12 : 7;
        const w = glatt(flach, flach + (wall ? 9 : 16), rand);
        if (!imWasser(strecke, x, z) || q.y > strecke.wasser) wert = (q.y - 0.12) * (1 - w) + wert * w;
        if (rand < flach + 2) {
          fest[k] = 1;
          // Gehsteig an Gassen und Plätzen, Kies am Wall und im Botanischen Garten, Rasen an der Liegewiese.
          if (q.art === 'gasse' || (q.art === 'platz' && rand < 5)) a = 2;
          else if (q.art === 'garten' && rand < 3) a = 1;
          else if (q.art === 'weg' && rand < 2.5) a = 1;
          else if (a !== 3) a = 0;
        }
        if (imBecken(x, z, 7) && q.y < 1) a = 3;
      }
      if (amMarkt(x, z)) {
        a = 2;
        fest[k] = 1;
      }
      h[k] = wert;
      art[k] = a;
    }
  }
  // Hangbegrenzer: kein Feld mehr als STUFE über einem Nachbarn — nur absenken. Ergibt die Wallböschung.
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
        }
      }
    }
  }
  const ort = new Float32Array(nx * nz * 3);
  const farbe = new Float32Array(nx * nz * 3);
  // 1 = gewachsener Boden (trägt die Grastextur), 0 = Pflaster, Kies, Fliesen (nur deren Helligkeit), siehe Boden.
  // Dazwischen: Wald am Weltrand.
  const gras = new Float32Array(nx * nz);
  const uv = new Float32Array(nx * nz * 2);
  // Sommer: frisches, sattes Grün (kein Spätsommer-Gelb), heller Kies, warmes Sandsteinpflaster.
  const WIESE = new Color('#6fae45');
  const DUNKEL = new Color('#4f8d34');
  const HELL = new Color('#8cc257');
  const KIES = new Color('#d8ccb0');
  const PFLASTER = new Color('#b0a48f');
  const FLIESEN = new Color('#e4e2da');
  const RASEN = new Color('#62b24a');
  const UFER = new Color('#7d7a52');
  // Hell genug, dass die Hügel am Weltrand unter der Grastextur nicht schwarz vor dem Panorama stehen (Probe 09.12.).
  const WALD = new Color('#86b45c');
  const c = new Color();
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      ort.set([x, h[k]!, z], k * 3);
      uv.set([x / 9, z / 9], k * 2);
      const a = art[k]!;
      if (a === 1) c.copy(KIES);
      else if (a === 2) c.copy(PFLASTER);
      else if (a === 3) c.copy(FLIESEN);
      else if (a === 4) c.copy(RASEN);
      else if (a === 5) c.copy(UFER);
      else if (a === 6) c.copy(WALD).lerp(DUNKEL, fbm(x / 19, z / 19) * 0.6);
      else c.copy(WIESE).lerp(DUNKEL, fbm(x / 23, z / 23) * 0.6).lerp(HELL, fbm(x / 41 + 2, z / 41) * 0.45);
      farbe.set([c.r, c.g, c.b], k * 3);
      // Wald am Weltrand nur halb: Mit der vollen, dunklen Grastextur stand er als schwarzer Gürtel vor dem Panorama.
      gras[k] = a === 1 || a === 2 || a === 3 ? 0 : a === 6 ? 0.45 : 1;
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
  geo.setAttribute('gras', new BufferAttribute(gras, 1));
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

/**
 * Die Grastextur liegt über dem ganzen Gelände, getönt von der Eckfarbe. Auf Pflaster, Kies und Fliesen nimmt der
 * Stoff von ihr nur die Helligkeit: Mit der vollen Textur sahen Markt, Gehsteige und Beckenrand aus wie dunkler
 * Rasen, so beige die Eckfarbe auch war (Probe 09.12.).
 */
function grasNurAufWiese(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float gras;\nvarying float vGras;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGras = gras;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGras;')
    .replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 bildFarbe = texture2D(map, vMapUv);
        float hell = dot(bildFarbe.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb *= mix(vec3(0.78 + 0.6 * hell), bildFarbe.rgb, vGras);
      #endif`,
    );
}

function Boden({ boden }: { boden: Goeboden }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['umland']);
  return (
    <mesh geometry={boden.geo} receiveShadow>
      {/* key: Der Stoff wird gebaut, bevor die Textur geladen ist, und ohne neuen Schlüssel nie neu übersetzt — dann
          lag das ganze Gelände in flacher Eckfarbe da (Probe 09.12.). */}
      <meshStandardMaterial
        key={kacheln.umland.bild ? 'mit' : 'ohne'}
        vertexColors
        map={kacheln.umland.bild ?? undefined}
        color="#ffffff"
        roughness={0.95}
        onBeforeCompile={grasNurAufWiese}
      />
    </mesh>
  );
}

/* --------------------------------------------------------------------------
 * Gemalte Flächen und Schilder
 * ------------------------------------------------------------------------ */

function leinwand(b: number, h: number, male: (g: CanvasRenderingContext2D) => void, wiederholen = false): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = b;
  c.height = h;
  male(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (wiederholen) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Das Schild der Zentrale: dunkelgrün mit Goldrand, groß „ZENTRALE“, darunter klein die Hausnummer. */
function zentraleBild(): CanvasTexture {
  return leinwand(1024, 256, (g) => {
    g.fillStyle = '#1f4a34';
    g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#d9b35a';
    g.lineWidth = 14;
    g.strokeRect(14, 14, 996, 228);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 132px "Trebuchet MS", Arial, sans-serif';
    g.fillText('ZENTRALE', 512, 112);
    g.fillStyle = '#e9d39a';
    g.font = 'bold 40px "Trebuchet MS", Arial, sans-serif';
    g.fillText('BRAUWEG 23', 512, 206);
  });
}

/** Ein Straßenschild nach DIN: weiß, schwarzer Rand, schwarze Schrift. */
function strassenschildBild(text: string): CanvasTexture {
  return leinwand(512, 128, (g) => {
    g.fillStyle = '#f6f6f2';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#1c1c1c';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 492, 108);
    g.fillStyle = '#1c1c1c';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 72px Arial, sans-serif';
    g.fillText(text, 256, 68);
  });
}

/** Blaues Hinweisschild mit weißer Schrift (Freibad, Kiessee). */
function hinweisBild(text: string): CanvasTexture {
  return leinwand(512, 160, (g) => {
    g.fillStyle = '#1d5fae';
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 8;
    g.strokeRect(12, 12, 488, 136);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 70px Arial, sans-serif';
    g.fillText(text, 256, 84);
  });
}

/** Bahnleine: rot-weiße Schwimmer im Wechsel. */
function leineBild(): CanvasTexture {
  return leinwand(64, 8, (g) => {
    for (let i = 0; i < 8; i += 1) {
      g.fillStyle = i % 2 ? '#ffffff' : '#d8312c';
      g.fillRect(i * 8, 0, 8, 8);
    }
  }, true);
}

interface Schild {
  x: number;
  y: number;
  z: number;
  dreh: number;
  breit: number;
  hoch: number;
  bild: CanvasTexture;
  pfosten?: number;
}

function Schilder({ schilder }: { schilder: readonly Schild[] }): React.JSX.Element {
  useEffect(() => () => schilder.forEach((s) => s.bild.dispose()), [schilder]);
  return (
    <group>
      {schilder.map((s, i) => (
        <group key={i} position={[s.x, s.y, s.z]} rotation={[0, s.dreh, 0]}>
          <mesh castShadow>
            <boxGeometry args={[s.breit, s.hoch, 0.12]} />
            <meshStandardMaterial attach="material-0" color="#2a2a2a" />
            <meshStandardMaterial attach="material-1" color="#2a2a2a" />
            <meshStandardMaterial attach="material-2" color="#2a2a2a" />
            <meshStandardMaterial attach="material-3" color="#2a2a2a" />
            <meshStandardMaterial attach="material-4" map={s.bild} roughness={0.5} />
            <meshStandardMaterial attach="material-5" color="#3a3a3a" />
          </mesh>
          {s.pfosten !== undefined && (
            <mesh position={[0, -s.pfosten / 2, -0.1]} castShadow>
              <cylinderGeometry args={[0.07, 0.07, s.pfosten, 8]} />
              <meshStandardMaterial color="#8a8f94" metalness={0.5} roughness={0.4} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Freibad: Becken, Rand, Bahnleinen
 * ------------------------------------------------------------------------ */

function Freibad({ wasser }: { wasser: number }): React.JSX.Element {
  const { rand, leinen } = useMemo(() => {
    const teile: BufferGeometry[] = [];
    const leinen: { x: number; z: number; lang: number }[] = [];
    for (const b of BECKEN) {
      const u = -BECKEN_TIEF - 0.4;
      const o = 0.16;
      const r = BECKEN_RAND;
      // Vier Randsteine, halb über dem Becken: Sie decken auch die Kante des Höhenfelds, die durchs Wasser stechen würde.
      const kasten = (xa: number, xb: number, za: number, zb: number) => {
        const g = new BoxGeometry(xb - xa, o - u, zb - za);
        g.translate((xa + xb) / 2, (o + u) / 2, (za + zb) / 2);
        teile.push(g);
      };
      kasten(b.x0 - 0.6, b.x1 + 0.6, b.z0 - 0.6, b.z0 + r);
      kasten(b.x0 - 0.6, b.x1 + 0.6, b.z1 - r, b.z1 + 0.6);
      kasten(b.x0 - 0.6, b.x0 + r, b.z0, b.z1);
      kasten(b.x1 - r, b.x1 + 0.6, b.z0, b.z1);
      // Bahnleinen längs (Schwimmerbecken: alle 2,6 eine Bahn; im Sprungbecken keine).
      if (b.art === 'schwimmer') {
        for (let x = b.x0 + r + 2.6; x < b.x1 - r - 1; x += 2.6) leinen.push({ x, z: (b.z0 + b.z1) / 2, lang: b.z1 - b.z0 - 2 * r });
      }
    }
    return { rand: mergeGeometries(teile.map((g) => g.toNonIndexed())), leinen };
  }, []);
  const leine = useMemo(() => {
    const t = leineBild();
    t.repeat.set(1, 1);
    return t;
  }, []);
  useEffect(() => () => {
    rand.dispose();
    leine.dispose();
  }, [rand, leine]);
  return (
    <group>
      <mesh geometry={rand} castShadow receiveShadow position={[0, wasser, 0]}>
        <meshStandardMaterial color="#eef1f0" roughness={0.6} />
      </mesh>
      {/* Türkises Beckenwasser knapp über dem Seewasser der Strassenbau-Ebene, das darunter liegt. */}
      {BECKEN.map((b, i) => (
        <mesh key={i} position={[(b.x0 + b.x1) / 2, wasser + 0.05, (b.z0 + b.z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[b.x1 - b.x0 - 0.2, b.z1 - b.z0 - 0.2]} />
          <meshStandardMaterial color={b.art === 'springer' ? '#2fb4d2' : '#4fd0e0'} roughness={0.15} metalness={0.1} />
        </mesh>
      ))}
      {leinen.map((l, i) => (
        <mesh key={i} position={[l.x, wasser + 0.12, l.z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.09, 0.09, l.lang, 6, 1, true]} />
          <meshStandardMaterial map={leine} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Palmenhaus: Glasgewölbe über der Abkürzung
 * ------------------------------------------------------------------------ */

function Palmenhaus({ strecke, boden }: { strecke: Strecke; boden: Goeboden }): React.JSX.Element {
  const { glas, rippen, sockel, dreh, y } = useMemo(() => {
    const r = palmenhausRichtung(strecke);
    const L = PALMENHAUS.laenge;
    const R = PALMENHAUS.breit / 2;
    // Das Gewölbe ist ein halber Zylinder längs x (wird dann zur Fahrtrichtung gedreht), gestreckt auf 0,9 Höhe:
    // innen hoch genug für Kamera und Palmen, außen von weitem als Glashaus zu erkennen.
    const glas = new CylinderGeometry(R, R, L, 28, 1, true, -Math.PI / 2, Math.PI);
    glas.rotateZ(Math.PI / 2);
    glas.scale(1, 0.9, 1);
    const rippen: BufferGeometry[] = [];
    for (let i = 0; i <= 8; i += 1) {
      const t = new CylinderGeometry(R + 0.08, R + 0.08, 0.35, 28, 1, true, -Math.PI / 2, Math.PI);
      t.rotateZ(Math.PI / 2);
      t.scale(1, 0.9, 1);
      t.translate(-L / 2 + (i * L) / 8, 0, 0);
      rippen.push(t.toNonIndexed());
    }
    // Firststreben längs, oben und auf halber Höhe.
    for (const w of [0, 0.7, -0.7]) {
      const s = new BoxGeometry(L, 0.3, 0.3);
      s.translate(0, Math.cos(w) * R * 0.9, Math.sin(w) * R);
      rippen.push(s.toNonIndexed());
    }
    const sockel: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const g = new BoxGeometry(L, 1.1, 0.8);
      g.translate(0, 0.55, s * (R - 0.4));
      sockel.push(g.toNonIndexed());
    }
    return {
      glas,
      rippen: mergeGeometries(rippen),
      sockel: mergeGeometries(sockel),
      dreh: -Math.atan2(r.tz, r.tx),
      y: boden.hoehe(PALMENHAUS.x, PALMENHAUS.z) - 0.1,
    };
  }, [strecke, boden]);
  useEffect(() => () => [glas, rippen, sockel].forEach((g) => g.dispose()), [glas, rippen, sockel]);
  return (
    <group position={[PALMENHAUS.x, y, PALMENHAUS.z]} rotation={[0, dreh, 0]}>
      <mesh geometry={glas} renderOrder={2}>
        <meshStandardMaterial color="#cfeee6" transparent opacity={0.28} roughness={0.05} metalness={0.3} side={DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={rippen} castShadow>
        <meshStandardMaterial color="#f4f4ee" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh geometry={sockel} castShadow receiveShadow>
        <meshStandardMaterial color="#c9b48e" roughness={0.9} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Aufstellung der Modelle
 * ------------------------------------------------------------------------ */

/**
 * Göttingen-Modelle von Tripo (`public/kart/goettingen/modelle`, 09.12.2026), je in drei Fassungen: Handy,
 * `_fern`, `_hd`. Front bei +Z wie alle Kart-Modelle. Fehlt eines noch, bleibt sein Platz leer.
 */
const GOE = [
  'zentrale', 'villa_rot', 'villa_hell', 'garage', 'wohnblock', 'haus_fachwerk_a', 'haus_fachwerk_b', 'junkernschaenke', 'haus_altstadt', 'haus_eck',
  'altes_rathaus', 'gaenseliesel', 'johanniskirche', 'aula', 'sternwarte', 'rutsche', 'sprungturm', 'freibad_kiosk', 'freibad_haus', 'sonnenschirm',
  'bootsverleih', 'tretboot', 'kastanie', 'fahrradstaender', 'bank', 'laterne_alt', 'litfasssaeule', 'cafe_tisch', 'doktorwagen', 'eiswagen',
  'kaktus', 'tropenpflanze', 'schwan',
] as const;
type GoeModell = (typeof GOE)[number];
const HD_GOE: ReadonlySet<string> = new Set<string>(GOE);
const WUENSCHE_GOE = [...hdWuensche(GOE, HD_GOE), ...GOE.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
/** Von Sofies Hof: Linden für die Wallallee, Trauerweiden, Schilf und Enten am See, Hecken und Blumen. */
const HOF = ['linde', 'trauerweide', 'ente', 'schilf', 'blumenbusch', 'hecke'] as const;
type HofModell = (typeof HOF)[number];
const WUENSCHE_HOF = [...hdWuensche(HOF, new Set<string>(HOF)), ...HOF.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
/** Vom Burghof: Eichen für Park und Hügel, Blumen, Ruderboote. */
const KART = ['eiche', 'blumen', 'boot'] as const;
type KartModell = (typeof KART)[number];
const WUENSCHE_KART = [...hdWuensche(KART, HD_BURGHOF), { modell: 'eiche_fern', ersatz: '' }];
const MIT_FERN: ReadonlySet<string> = new Set<string>([...GOE, ...HOF, 'eiche']);
// Kleinkram steht zu Dutzenden: Sein Schatten wäre ein Fleck, kostet aber jede Kachel ein zweites Mal.
const OHNE_SCHATTEN: ReadonlySet<string> = new Set(['blumen', 'blumenbusch', 'hecke', 'schilf', 'ente', 'schwan', 'bank', 'cafe_tisch', 'fahrradstaender', 'kaktus', 'sonnenschirm', 'tretboot', 'boot']);
const LEBENDIG: Partial<Record<string, Lebendig>> = { ente: 'picken' };
type Modell = GoeModell | HofModell | KartModell;
type Plan = Partial<Record<string, Scharteil[]>>;

const VILLEN: readonly GoeModell[] = ['villa_rot', 'villa_hell', 'villa_rot', 'haus_eck', 'villa_hell'];
const ALTSTADT: readonly GoeModell[] = ['haus_fachwerk_a', 'haus_altstadt', 'haus_fachwerk_b', 'haus_fachwerk_a', 'junkernschaenke', 'haus_altstadt', 'haus_fachwerk_b'];
const BAEUME: readonly Modell[] = ['linde', 'kastanie', 'eiche', 'linde', 'kastanie'];

interface Aufstellung {
  plan: Plan;
  schilder: Schild[];
  zaun: { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[];
  zufahrt: { x: number; z: number; laenge: number; breit: number; y: number } | null;
}

function aufstellung(strecke: Strecke, fuss: Partial<Record<Modell, Fuss>>, boden: Goeboden): Aufstellung {
  const plan: Plan = {};
  const schilder: Schild[] = [];
  const zaun: Aufstellung['zaun'] = [];
  let zufahrt: Aufstellung['zufahrt'] = null;
  const r = zufall(1737);
  const da = (m: Modell) => fuss[m] !== undefined;
  const ersterDa = (...ms: Modell[]): Modell | null => ms.find(da) ?? null;
  const setze = (m: Modell, t: Scharteil) => {
    if (da(m)) (plan[m] ??= []).push(t);
  };
  const ph = palmenhausRichtung(strecke);
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number) => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  // Abstand zum Fahrbahnrand über Haupt- und Nebenweg; die Absprungkante zählt nicht (darunter ist Luft).
  const rand = naechsteAller(strecke, (q) => q.art !== 'kante');
  const gesperrt = (x: number, z: number, rad: number) => imBecken(x, z, rad + 1.5) || imPalmenhaus(x, z, ph, rad + 1) || imWasser(strecke, x, z);
  /** `eben`: nur auf ebenem Grund (Häuser); Schilf und Weiden dürfen an die Uferböschung. */
  const stelle = (m: Modell, x: number, z: number, hoch: number, rad: number, dreh = r() * 360, abstand = 1.5, eben = true): boolean => {
    if (!da(m) || gesperrt(x, z, rad) || !frei(x, z, rad)) return false;
    if (rand(x, z, rad + abstand) !== null) return false;
    const y = boden.hoehe(x, z);
    // Häuser nur auf ebenem Grund: Am Wall stünden sie sonst halb in der Böschung.
    if (eben && Math.abs(boden.hoehe(x + rad, z) - boden.hoehe(x - rad, z)) + Math.abs(boden.hoehe(x, z + rad) - boden.hoehe(x, z - rad)) > 1.2) return false;
    merke(x, z, rad);
    setze(m, { x, y: z, boden: y - 0.1, mass: hoch, dreh });
    return true;
  };
  const stelleNah = (m: Modell, x: number, z: number, hoch: number, rad: number, dreh: number, abstand = 1.5): boolean => {
    for (let k = 0; k < 50; k += 1) {
      const w = k * 2.4;
      const d = k * 1.6;
      if (stelle(m, x + Math.cos(w) * d, z + Math.sin(w) * d, hoch, rad, dreh, abstand)) return true;
    }
    return false;
  };
  const aufsWasser = (m: Modell, x: number, z: number, hoch: number, rad: number) => {
    if (!da(m) || !imWasser(strecke, x, z) || imBecken(x, z, 2) || !frei(x, z, rad) || rand(x, z, rad + 3) !== null) return;
    merke(x, z, rad);
    setze(m, { x, y: z, boden: strecke.wasser - 0.08, mass: hoch, dreh: r() * 360 });
  };

  /* --- Die Zentrale (Brauweg 23): Front zur Straße, Vorgarten mit Stabzaun ohne Tor, links Garage mit Zufahrt. --- */
  const zf = fuss.zentrale;
  if (zf) {
    const breit = zf.breite * ZENTRALE_HOCH;
    const tief = zf.tiefe * ZENTRALE_HOCH;
    // Der Straßenrand vor dem Haus. Das Haus rückt bis auf einen Vorgarten an ihn heran: Stand es am
    // geplanten Punkt, lag zwischen Front und Straße so viel Platz, dass die Villenreihe ihn zustellte
    // und vom Schild nur ein Zipfel zwischen zwei Nachbarhäusern zu sehen war.
    const n = rand(ZENTRALE.x, ZENTRALE.z + tief / 2 + 4, 60);
    const strasse = n ? n.q.z - n.q.halb : ZENTRALE.z + tief / 2 + 12;
    const zz = strasse - VORGARTEN - tief / 2;
    const y = boden.hoehe(ZENTRALE.x, zz);
    setze('zentrale', { x: ZENTRALE.x, y: zz, boden: y - 0.1, mass: ZENTRALE_HOCH, dreh: 0 });
    merke(ZENTRALE.x, zz, Math.max(breit, tief) * 0.5);
    // Der Zaun steht 2 vor dem Fahrbahnrand (Gehsteig).
    const zaunZ = strasse - 2;
    const front = zz + tief / 2;
    // Das Schild an der Fassade über dem Hochparterre, ein Hauch vor der vordersten Stelle des Modells.
    schilder.push({ x: ZENTRALE.x, y: y + 4.6, z: front + 0.12, dreh: 0, breit: 5.6, hoch: 1.4, bild: zentraleBild() });
    // Garage links (von der Straße gesehen, also −x), zurückgesetzt: Die Zufahrt führt am Haus vorbei nach hinten.
    const gx = ZENTRALE.x - breit / 2 - 6.5;
    const gz = zz - tief * 0.25;
    const gf = fuss.garage;
    const gHoch = 3.6;
    if (gf) {
      setze('garage', { x: gx, y: gz, boden: boden.hoehe(gx, gz) - 0.1, mass: gHoch, dreh: 0 });
      merke(gx, gz, Math.max(gf.breite, gf.tiefe) * gHoch * 0.5);
    }
    const gFront = gz + (gf ? (gf.tiefe * gHoch) / 2 : 3);
    zufahrt = { x: gx, z: (gFront + strasse) / 2, laenge: strasse - gFront + 0.5, breit: 3.8, y: y + 0.04 };
    merke(gx, (gFront + strasse) / 2, 2.2);
    // Stabzaun vom Rand der Zufahrt bis über die rechte Hauskante: Pfosten alle 2,4, Stäbe alle 0,16, zwei Holme.
    const za = gx + 2.3;
    const zb = ZENTRALE.x + breit / 2 + 3;
    const zy = boden.hoehe((za + zb) / 2, zaunZ);
    for (let x = za; x <= zb + 0.01; x += 0.16) zaun.push({ x, y: zy + 0.6, z: zaunZ, sx: 0.04, sy: 1.2, sz: 0.04, dreh: 0 });
    for (let x = za; x <= zb + 0.01; x += 2.4) zaun.push({ x, y: zy + 0.65, z: zaunZ, sx: 0.1, sy: 1.3, sz: 0.1, dreh: 0 });
    for (const hy of [0.15, 1.1]) zaun.push({ x: (za + zb) / 2, y: zy + hy, z: zaunZ, sx: zb - za, sy: 0.06, sz: 0.06, dreh: 0 });
    // Vorgarten: Büsche hinter dem Zaun, ein Fahrrad an der Zufahrt.
    for (let x = za + 2; x < zb - 1; x += 3.2 + r() * 1.5) stelle('blumenbusch', x, zaunZ - 1.6 - r(), 1.2 + r() * 0.5, 0.6, r() * 360, 0.5);
    stelle('fahrradstaender', gx + 2.6, strasse - 4, 1.3, 0.8, zu(1, 0), 0.4);
    // Der Vorgarten gehört dazu, sonst stellt die Villenreihe ihn zu (erst jetzt: Büsche und Rad stehen schon).
    for (let x = ZENTRALE.x - breit / 2 - 8; x <= ZENTRALE.x + breit / 2 + 3; x += 4) merke(x, strasse - VORGARTEN / 2, VORGARTEN / 2);
  }
  /* Straßenschild „Brauweg“ am Start, rechts der Fahrbahn. */
  {
    const o = ortAufWeg(strecke, 6, (abtastungBei(strecke, 6).halb + 2.2));
    schilder.push({ x: o.x, y: boden.hoehe(o.x, o.z) + 2.9, z: o.z, dreh: Math.atan2(o.tz, -o.tx) + Math.PI / 2, breit: 2.6, hoch: 0.65, bild: strassenschildBild('Brauweg'), pfosten: 2.9 });
  }

  /* --- Freibad: Sprungturm am Sprungbecken, Rutsche ins Schwimmerbecken, Haus und Kiosk, Schirme. --- */
  const schw = BECKEN.find((b) => b.art === 'schwimmer')!;
  const spr = BECKEN.find((b) => b.art === 'springer')!;
  stelleNah('sprungturm', spr.x1 + 7, (spr.z0 + spr.z1) / 2, 11, 4, zu(-1, 0), 1);
  stelleNah('rutsche', schw.x0 - 8, (schw.z0 + schw.z1) / 2 - 12, 10, 5, zu(1, 0), 1);
  stelleNah('freibad_haus', schw.x0 - 22, schw.z0 + 22, 8, 10, zu(1, 0), 2);
  stelleNah('freibad_kiosk', spr.x1 + 12, spr.z1 + 18, 5, 3.5, zu(-1, -0.4), 2);
  stelleNah('eiswagen', spr.x1 + 4, spr.z1 + 30, 3.4, 2.5, zu(-1, 0), 2);
  // Die Liegewiese: rund um beide Becken, bis kurz vor den See.
  const lx0 = schw.x0 - 26;
  const lx1 = spr.x1 + 26;
  const lz0 = Math.min(schw.z0, spr.z0) - 10;
  const lz1 = Math.max(schw.z1, spr.z1) + 22;
  // Ein paar Schattenbäume am Rand, der Rest ist offene Wiese mit Schirmen.
  for (let n = 0; n < 10; n += 1) {
    const links = r() < 0.5;
    stelle(BAEUME[n % BAEUME.length]!, links ? lx0 + r() * 8 : lx1 - r() * 8, lz0 + r() * (lz1 - lz0), 10 + r() * 4, 2.5, r() * 360, 2, false);
  }
  for (let n = 0; n < 160; n += 1) {
    const x = lx0 + r() * (lx1 - lx0);
    const z = lz0 + r() * (lz1 - lz0);
    stelle(r() < 0.7 ? 'sonnenschirm' : 'bank', x, z, r() < 0.7 ? 3 : 1.1, 1.3, r() * 360, 2);
  }
  // Danach die ganze Wiese sperren: Sonst füllten Häuserreihe und Parkbäume sie auf, die Schirme standen im Wald
  // und eine Villa ragte über den Beckenrand (Probe 09.12.).
  for (let x = lx0; x <= lx1; x += 6) for (let z = lz0; z <= lz1; z += 6) merke(x, z, 3);
  schilder.push({ x: schw.x1 + 4, y: 3.4, z: schw.z0 - 4, dreh: 0, breit: 3.6, hoch: 1.1, bild: hinweisBild('Freibad'), pfosten: 3.4 });

  /* --- Kiessee: Bootsverleih am Westufer, Tretboote und Ruderboote, Schwäne und Enten, Schilf, Trauerweiden. --- */
  {
    const see = strecke.seen[0] ?? [];
    let sx0 = Infinity;
    let sx1 = -Infinity;
    let sz0 = Infinity;
    let sz1 = -Infinity;
    for (const p of see) {
      sx0 = Math.min(sx0, p.x);
      sx1 = Math.max(sx1, p.x);
      sz0 = Math.min(sz0, p.z);
      sz1 = Math.max(sz1, p.z);
    }
    stelleNah('bootsverleih', sx0 - 4, (sz0 + sz1) / 2 + 20, 5, 4, zu(1, 0), 2);
    for (let n = 0; n < 60; n += 1) {
      const x = sx0 + r() * (sx1 - sx0);
      const z = sz0 + r() * (sz1 - sz0);
      const w = r();
      if (w < 0.35) aufsWasser('tretboot', x, z, 2.2, 2);
      else if (w < 0.5) aufsWasser('boot', x, z, 1.6, 2);
      else if (w < 0.75) aufsWasser('schwan', x, z, 1.4, 1);
      else aufsWasser('ente', x, z, 0.7, 0.6);
    }
    // Ufer: Schilf und Weiden rundum, wo Platz ist.
    for (let i = 0; i < see.length; i += 1) {
      const a = see[i]!;
      const b = see[(i + 1) % see.length]!;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      for (let t = 0; t < d; t += 5) {
        const x = a.x + ((b.x - a.x) * t) / d;
        const z = a.z + ((b.z - a.z) * t) / d;
        // Nach außen (Vieleck im Uhrzeigersinn von oben: links ist außen) ein Stück zurück.
        const nx = (b.z - a.z) / d;
        const nz = -(b.x - a.x) / d;
        const aus = 2 + r() * 3;
        if (r() < 0.55) stelle('schilf', x - nx * aus, z - nz * aus, 1.8 + r() * 0.8, 0.9, r() * 360, 1.5, false);
        if (r() < 0.12) stelle('trauerweide', x - nx * (aus + 6), z - nz * (aus + 6), 9 + r() * 3, 3.5, r() * 360, 2, false);
      }
    }
  }

  /* --- Wall: Lindenallee beidseits auf der Krone, Bänke dazwischen; unten Häuser bis knapp an die Böschung. --- */
  for (let s = 0; s < strecke.laenge; s += 9) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'garten' || q.y < WALLKRONE - 0.5) continue;
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, s + (seite > 0 ? 4.5 : 0), seite * (q.halb + 2.4));
      if (!frei(o.x, o.z, 1.2)) continue;
      merke(o.x, o.z, 1.2);
      setze(ersterDa('linde', 'kastanie', 'eiche') ?? 'linde', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.2, mass: 10 + r() * 3, dreh: r() * 360 });
      // Hecke als Saum der Krone: Die Wand des Kieswegs ist 1,6 hoch und sonst unsichtbar.
      const h = ortAufWeg(strecke, s + 2.2, seite * (q.halb + 0.9));
      setze('hecke', { x: h.x, y: h.z, boden: boden.hoehe(h.x, h.z) - 0.1, mass: 1.3, dreh: zu(h.tx, h.tz) + 90 });
      if (r() < 0.25) {
        const b = ortAufWeg(strecke, s + 2.2, seite * (q.halb + 1.8));
        setze('bank', { x: b.x, y: b.z, boden: boden.hoehe(b.x, b.z) - 0.05, mass: 1.1, dreh: zu(-seite * -b.tz, -seite * b.tx) });
      }
    }
  }

  /* --- Häuserzeilen: Fachwerk Wand an Wand in Weender Straße und am Markt, Villen am Brauweg (mit Vorgarten). --- */
  const zeile = (artVon: (q: Abtastung) => number | null, hausVon: (i: number) => Modell, hoeheVon: () => number) => {
    const L = strecke.laenge;
    for (const seite of [-1, 1]) {
      let i = 0;
      let s = 0;
      while (s < L) {
        const q = abtastungBei(strecke, s);
        const ab = artVon(q);
        if (ab === null) {
          s += 2;
          continue;
        }
        const m = hausVon(i);
        const f = fuss[m];
        if (!f) {
          s += 4;
          i += 1;
          continue;
        }
        const hoch = hoeheVon();
        const breit = f.breite * hoch;
        const tief = f.tiefe * hoch;
        const o = ortAufWeg(strecke, s + breit / 2, seite * (ab + tief / 2));
        if (artVon(abtastungBei(strecke, s + breit / 2)) === null) {
          s += 2;
          continue;
        }
        if (stelle(m, o.x, o.z, hoch, Math.min(breit, tief) * 0.45, zu(-seite * -o.tz, -seite * o.tx), 0.2)) {
          i += 1;
          s += breit * 0.98;
        } else {
          s += 2;
        }
      }
    }
  };
  const altstadtHaus = (i: number): Modell => {
    for (let k = 0; k < ALTSTADT.length; k += 1) {
      const m = ALTSTADT[(i + k) % ALTSTADT.length]!;
      if (da(m)) return m;
    }
    return ersterDa('haus_eck', 'villa_hell') ?? 'haus_eck';
  };
  const villa = (i: number): Modell => {
    for (let k = 0; k < VILLEN.length; k += 1) {
      const m = VILLEN[(i + k) % VILLEN.length]!;
      if (da(m)) return m;
    }
    return 'villa_rot';
  };
  /* --- Wahrzeichen an festen Orten — vor den Häuserreihen, sonst nehmen die ihnen den Platz. --- */
  stelleNah('gaenseliesel', GAENSELIESEL.x, GAENSELIESEL.z, 8, 3, zu(0.3, 1), 2);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    stelle('blumen', GAENSELIESEL.x + Math.cos(a) * 5.2, GAENSELIESEL.z + Math.sin(a) * 5.2, 1, 0.6, r() * 360, 1);
  }
  // Der Markt bleibt offen: ein Platz um den Brunnen und eine Sichtachse bis zur Fahrbahn. Ohne das stellten die
  // Häuserreihen und die Füllung den ganzen Kurveninnenraum zu, und vom Gänseliesel war nichts zu sehen (Probe 09.12.).
  merke(GAENSELIESEL.x, GAENSELIESEL.z, 13);
  {
    const n = rand(GAENSELIESEL.x, GAENSELIESEL.z, 90);
    if (n) {
      const schritte = Math.ceil(n.rand / 4);
      for (let k = 1; k < schritte; k += 1) {
        const t = k / schritte;
        merke(GAENSELIESEL.x + (n.q.x - GAENSELIESEL.x) * t, GAENSELIESEL.z + (n.q.z - GAENSELIESEL.z) * t, 7);
      }
    }
  }
  stelleNah('altes_rathaus', GAENSELIESEL.x - 4, GAENSELIESEL.z - 30, 20, 11, zu(0.2, 1), 2);
  stelleNah('johanniskirche', GAENSELIESEL.x - 52, GAENSELIESEL.z - 52, 40, 12, zu(0.6, 1), 2);
  // Auch vor dem Rathaus (erst nach ihm, er stünde sonst selbst im Weg): Dort stand sonst eine Kastanie vor der Fassade.
  merke(GAENSELIESEL.x - 2, GAENSELIESEL.z - 17, 9);
  // Aula am Wilhelmsplatz (westlich der Fahrbahn), die Sternwarte außen am Bogen, beide mit Front zur Fahrbahn.
  {
    const q = naechsteAller(strecke, (p) => p.art === 'platz' && p.x < -240 && p.x > -300 && p.z < -150)(-280, -160, 80);
    if (q) {
      const o = { x: q.q.x - q.q.tz * -(q.q.halb + 22), z: q.q.z + q.q.tx * -(q.q.halb + 22) };
      stelleNah('aula', o.x, o.z, 17, 12, zu(q.q.x - o.x, q.q.z - o.z), 2);
    }
  }
  stelleNah('sternwarte', -395, -300, 15, 10, zu(0.2, 1), 2);
  stelleNah('doktorwagen', GAENSELIESEL.x + 22, GAENSELIESEL.z - 6, 3.2, 2.5, zu(-1, 0), 2);

  // Brauweg: Villen mit Vorgarten (Abstand 9), gegenüber der Zentrale der Wohnblock.
  stelleNah('wohnblock', ZENTRALE.x + 4, ZENTRALE.z + 68, 13, 10, zu(0, -1), 6);
  const brauweg = (q: Abtastung) => q.art === 'platz' && q.z > 40 && q.x < -90;
  zeile((q) => (brauweg(q) ? q.halb + 9 : null), villa, () => 14 + r() * 2);
  // Weender Straße und Markt: Fachwerk dicht an der Fahrbahn (Gasse: Gehsteig 1,8; Markt: 9 Platz für Cafés).
  const altstadt = (q: Abtastung) => (q.art === 'gasse' ? q.halb + 1.9 : q.art === 'platz' && q.z < -60 && q.x > -250 ? q.halb + 9 : null);
  zeile(altstadt, altstadtHaus, () => 12 + r() * 3);
  zeile((q) => {
    const v = altstadt(q);
    return v === null ? null : v + 14;
  }, (i) => altstadtHaus(i + 3), () => 14 + r() * 4);

  /* Cafés am Markt: Tische und Schirme vor den Häusern. */
  for (let s = 0; s < strecke.laenge; s += 4) {
    const q = abtastungBei(strecke, s);
    if (!(q.art === 'platz' && q.z < -60 && q.x > -250)) continue;
    for (const seite of [-1, 1]) {
      if (r() < 0.45) continue;
      const o = ortAufWeg(strecke, s, seite * (q.halb + 4 + r() * 2.5));
      if (r() < 0.5) stelle('cafe_tisch', o.x, o.z, 1.3, 1, r() * 360, 2.5);
      else stelle('sonnenschirm', o.x, o.z, 3, 1.3, r() * 360, 2.5);
    }
  }
  /* Laternen, Fahrräder und Litfaßsäulen an Straßen und Plätzen. */
  for (let s = 5; s < strecke.laenge; s += 18) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'gasse' && q.art !== 'platz' && q.art !== 'weg') continue;
    for (const seite of [-1, 1]) {
      const ab = q.art === 'gasse' ? q.halb + 1.2 : q.halb + 3;
      const o = ortAufWeg(strecke, s + (seite > 0 ? 9 : 0), seite * ab);
      if (gesperrt(o.x, o.z, 0.3) || !frei(o.x, o.z, 0.4)) continue;
      merke(o.x, o.z, 0.4);
      const dreh = (Math.atan2(seite * o.tx, seite * o.tz) * 180) / Math.PI;
      setze('laterne_alt', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.05, mass: 4.8, dreh });
    }
    if (q.art !== 'weg' && r() < 0.35) {
      const seite = r() < 0.5 ? -1 : 1;
      const o = ortAufWeg(strecke, s + 4, seite * (q.halb + (q.art === 'gasse' ? 1.3 : 3.5)));
      stelle(r() < 0.6 ? 'fahrradstaender' : 'litfasssaeule', o.x, o.z, r() < 0.6 ? 1.3 : 3.6, 0.9, zu(seite * o.tz, -seite * o.tx), 0.3);
    }
  }
  /* Straßenbäume am Brauweg: alte Linden und Kastanien zwischen Fahrbahn und Vorgarten. */
  for (let s = 4; s < strecke.laenge; s += 14) {
    const q = abtastungBei(strecke, s);
    if (!brauweg(q)) continue;
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, s + (seite > 0 ? 7 : 0), seite * (q.halb + 4.2));
      stelle(BAEUME[Math.floor(r() * BAEUME.length)]!, o.x, o.z, 11 + r() * 4, 1.4, r() * 360, 2.5);
    }
  }

  /* --- Botanischer Garten: Beete mit Tropen- und Wüstenpflanzen, Blumen, Hecken, alte Bäume. --- */
  const garten = naechsteAller(strecke, (q) => q.art === 'garten' && q.y < 2);
  const nwGarten = strecke.nebenwege[0];
  for (let n = 0; nwGarten && n < 500; n += 1) {
    const nw = nwGarten;
    const q = nw.proben[Math.floor(r() * nw.proben.length)]!;
    if (q.art !== 'garten' && q.art !== 'tunnel') continue;
    const seite = r() < 0.5 ? -1 : 1;
    const ab = q.halb + 2 + r() * 26;
    const x = q.x - q.tz * seite * ab;
    const z = q.z + q.tx * seite * ab;
    if (!garten(x, z, 40)) continue;
    const w = r();
    if (w < 0.3) stelle('tropenpflanze', x, z, 2.5 + r() * 2.5, 1.2, r() * 360, 1);
    else if (w < 0.45) stelle('kaktus', x, z, 1.6 + r() * 1.4, 0.8, r() * 360, 1);
    else if (w < 0.7) stelle('blumenbusch', x, z, 1.1 + r() * 0.5, 0.7, r() * 360, 0.8);
    else if (w < 0.85) stelle('blumen', x, z, 1, 0.6, r() * 360, 0.8);
    else stelle('eiche', x, z, 10 + r() * 4, 2.5, r() * 360, 2);
  }
  /* Im Palmenhaus: Palmen und Tropenpflanzen beidseits der Fahrbahn unter dem Glas. */
  {
    const nw = strecke.nebenwege[0];
    for (const q of nw?.proben ?? []) {
      if (q.art !== 'tunnel' || r() < 0.6) continue;
      for (const seite of [-1, 1]) {
        const ab = q.halb + 1.5 + r() * 2;
        const x = q.x - q.tz * seite * ab;
        const z = q.z + q.tx * seite * ab;
        if (!frei(x, z, 0.9)) continue;
        merke(x, z, 0.9);
        setze('tropenpflanze', { x, y: z, boden: boden.hoehe(x, z) - 0.05, mass: 3 + r() * 3, dreh: r() * 360 });
      }
    }
  }
  /* --- Füllung: Dächer und Bäume bis gut 100 von der Fahrbahn, je nach Viertel. --- */
  {
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const q of strecke.proben) {
      x0 = Math.min(x0, q.x);
      x1 = Math.max(x1, q.x);
      z0 = Math.min(z0, q.z);
      z1 = Math.max(z1, q.z);
    }
    const weit = naechsteAller(strecke, () => true);
    const schritt = QUALITAET.dichte < 0.5 ? 17 : 13;
    let i = 0;
    for (let x = x0 - 120; x < x1 + 120; x += schritt) {
      for (let z = z0 - 120; z < z1 + 120; z += schritt) {
        const px = x + (r() - 0.5) * 5;
        const pz = z + (r() - 0.5) * 5;
        const n = weit(px, pz, 120);
        if (!n || n.rand < 9) continue;
        const q = n.q;
        const y = boden.hoehe(px, pz);
        const dx = q.x - px;
        const dz = q.z - pz;
        // Hügel und Seeufer: Wald. Freibad und Garten: Parkbäume. Stadt: Häuser.
        const hang = y > 1.5;
        const amWasser = q.art === 'bruecke' || q.art === 'weg' || (q.art === 'platz' && q.z > 200);
        const imGarten = q.art === 'garten' && q.y < 2;
        const amWall = q.art === 'garten' && q.y >= 2;
        const amBogen = q.art === 'platz' && q.x < -300 && q.z < 40;
        if (hang || amWasser || imGarten || (amBogen && r() < 0.5) || (amWall && r() < 0.35)) {
          stelle(BAEUME[i++ % BAEUME.length]!, px, pz, 10 + r() * 6, 2.5, r() * 360, 2, false);
          continue;
        }
        const stadt = pz < -40 && px > -330;
        const hoch = stadt ? 12 + r() * 5 + Math.min(5, n.rand / 20) : 13 + r() * 3;
        const m = stadt ? altstadtHaus(i++ + 2) : villa(i++);
        if (!stelle(m, px, pz, hoch, 5, zu(dx, dz), 1)) stelle(BAEUME[i % BAEUME.length]!, px, pz, 10 + r() * 5, 2.5, r() * 360, 2);
      }
    }
  }
  return { plan, schilder, zaun, zufahrt };
}

/** Gepflasterte Zufahrt zur Garage der Zentrale. */
function Zufahrt({ z }: { z: NonNullable<Aufstellung['zufahrt']> }): React.JSX.Element {
  return (
    <mesh position={[z.x, z.y, z.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[z.breit, z.laenge]} />
      <meshStandardMaterial color="#a9a49a" roughness={0.9} />
    </mesh>
  );
}

export function Goettingenwelt({ strecke }: { strecke: Strecke; mitte: [number, number]; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const kart = useModelle(WUENSCHE_KART, '/kart');
  const hof = useModelle(WUENSCHE_HOF, '/kart/hof');
  const goe = useModelle(WUENSCHE_GOE, '/kart/goettingen');
  const boden = useMemo(() => goebodenVon(strecke), [strecke]);
  const modelle = useMemo((): Record<string, Object3D> => ({ ...ohneHd(kart.modelle), ...ohneHd(hof.modelle), ...ohneHd(goe.modelle) }), [kart.modelle, hof.modelle, goe.modelle]);
  const auf = useMemo(() => {
    if (!kart.fertig || !hof.fertig || !goe.fertig) return null;
    const fuss: Partial<Record<Modell, Fuss>> = {};
    for (const m of [...KART, ...HOF, ...GOE]) {
      const o = modelle[m];
      if (o) fuss[m] = miss(o);
    }
    return aufstellung(strecke, fuss, boden);
  }, [kart.fertig, hof.fertig, goe.fertig, modelle, strecke, boden]);
  return (
    <group>
      <Boden boden={boden} />
      <Freibad wasser={strecke.wasser} />
      <Palmenhaus strecke={strecke} boden={boden} />
      {auf && <Schilder schilder={auf.schilder} />}
      {auf && <Pfosten orte={auf.zaun} farbe="#5d6266" />}
      {auf?.zufahrt && <Zufahrt z={auf.zufahrt} />}
      {auf &&
        Object.entries(auf.plan).map(([name, teile]) => {
          const modell = modelle[name];
          if (!modell || !teile || teile.length === 0) return null;
          const fern = MIT_FERN.has(name) ? modelle[`${name}_fern`] : undefined;
          return <Kachelschar key={name} name={name} modell={modell} fern={fern} teile={teile} sicht={QUALITAET.sicht} schatten={QUALITAET.alleSchatten || !OHNE_SCHATTEN.has(name)} lebendig={LEBENDIG[name]} />;
        })}
    </group>
  );
}
