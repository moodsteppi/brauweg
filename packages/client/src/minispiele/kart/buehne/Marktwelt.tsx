/**
 * Die Welt des Weihnachtsmarkts (Kartrennen, 09.12.2026, Robins Wahl; Bauplan docs/KART-WEIHNACHTSMARKT.md).
 *
 * Wie Hof, Bucht und Bergwerk ersetzt sie Deko, Weide, Festschmuck und Rand (`eigeneWelt`). Die Vorgabe war
 * „dicht bebaut wie eine Häuserschlucht: kein leeres Grün, den Horizont kaschieren, Häuserreihen lückenlos mit
 * Eck- und Endhäusern“. Darum:
 * - **Häuserzeilen** (`zeile`): Entlang jeder Gasse und jedes Platzes stehen die Tripo-Häuser Wand an Wand, gemessen
 *   an ihrer echten Breite; am Anfang und Ende einer Zeile ein Eck- bzw. Endhaus. Dahinter eine zweite, höhere Reihe
 *   und dann Dächer bis gut 100 von der Fahrbahn — vom Dachsteg und aus dem Startflug sieht man darüber hinweg.
 * - **Weihnachtspyramide** (`Pyramide`): Die Marktgasse fährt durch ihr Erdgeschoss zwischen sechs festen Pfosten;
 *   darüber drehen sich vier Stockwerke mit Figuren und Kerzen, oben das Flügelrad. Gebaut aus Kästen und Scharen,
 *   weil sich eine Tripo-Hülle weder durchfahren noch in Stockwerken drehen lässt.
 * - **Lebkuchenhaus und Stadttor** baut der Code um die Tunnel herum (wie Sofies Scheune): Wände mit gemaltem
 *   Lebkuchen und Zuckerguss, Schneedach; das Tor aus Stein mit Fachwerk-Obergeschoss.
 * - **Eisplatz**: gemaltes Eis über dem ganzen Marktplatz, der Christbaum auf einer Schneeinsel in der Mitte.
 * - **Licht**: Laternen (mit `Laternenlicht` wie am Burghof bei Nacht), Lichterketten quer über die Gassen und
 *   Schneefall um die Kamera; Fenster, Buden und Kerzen leuchten über `Abenddaemmer` (Abendlicht.tsx).
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  type Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Points,
  PointsMaterial,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { type Scharteil, useModelle } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { type Abtastung, type Strecke, abtastungBei, ortAufWeg } from '../strecke';
import { CHRISTBAUM, DACHSTEG, EISPLATZ, LEBKUCHENHAUS, PYRAMIDE } from '../strecken';
import { Laternenlicht, rundVerlauf } from './Abendlicht';
import { zufall } from './gemeinsam';
import { HD_BURGHOF, hdWuensche, ohneHd } from './hd';
import { naechsteAller } from './Hofwelt';
import { Kachelschar } from './Kachelschar';
import { QUALITAET } from './qualitaet';
import { type Fuss, fbm, miss, zu } from './welthelfer';

/* --------------------------------------------------------------------------
 * Maße
 * ------------------------------------------------------------------------ */

/** Lebkuchenhaus: Traufe und First. Der First bleibt unter dem Dachsteg (11), der über ihn läuft. */
const LEBKUCHEN_TRAUFE = 6.6;
const LEBKUCHEN_FIRST = DACHSTEG - 0.45;
/** Stadttor: lichte Höhe der Durchfahrt, Oberkante des Steinturms, First des Fachwerkaufsatzes. */
const TOR_LICHT = 7.5;
/** Länge des Torhauses längs der Fahrt. */
const TOR_LANG = 16;
const TOR_STEIN = 13;
const TOR_FACHWERK = 19;
/** Pyramide: Höhe der Stockwerke (Boden), Halbmesser, Figurenhöhe. Das unterste ist die Decke über der Fahrbahn. */
const STOCKWERKE = [
  { y: 8.5, r: PYRAMIDE.r, figur: 4.2, n: 10 },
  { y: 15.5, r: PYRAMIDE.r * 0.8, figur: 3.6, n: 8 },
  { y: 21.5, r: PYRAMIDE.r * 0.6, figur: 3.1, n: 6 },
  { y: 26.8, r: PYRAMIDE.r * 0.42, figur: 2.6, n: 4 },
] as const;
const PYRAMIDE_ACHSE = 35;
/** Drehzahl der Stockwerke (Bogenmaß je Sekunde) — gemächlich wie eine echte Pyramide; das Flügelrad schneller. */
const DREH_STOCK = 0.16;
const DREH_RAD = 0.42;

/** Liegt (x, z) im Eisplatz-Vieleck? */
function aufEis(x: number, z: number): boolean {
  let drin = false;
  for (let i = 0, j = EISPLATZ.length - 1; i < EISPLATZ.length; j = i, i += 1) {
    const a = EISPLATZ[i]!;
    const b = EISPLATZ[j]!;
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) drin = !drin;
  }
  return drin;
}

/** Flächen, auf denen nichts aus der Aufstellung stehen darf: Pyramide, Lebkuchenhaus, Eis. */
function gesperrt(x: number, z: number, rad: number): boolean {
  if (Math.hypot(x - PYRAMIDE.x, z - PYRAMIDE.z) < PYRAMIDE.r + 3 + rad) return true;
  const L = LEBKUCHENHAUS;
  if (Math.abs(x - L.x) < L.breit / 2 + 1 + rad && z > L.z0 - 1 - rad && z < L.z1 + 1 + rad) return true;
  return aufEis(x, z);
}

/* --------------------------------------------------------------------------
 * Gemalte Flächen (Schnee, Eis, Lebkuchen, Fachwerk)
 * ------------------------------------------------------------------------ */

function leinwand(b: number, h: number, male: (g: CanvasRenderingContext2D) => void, wiederholen = true): CanvasTexture {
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

/** Schnee: leicht bläulich mit weichen Verwehungen und Glitzerpunkten. */
function schneeBild(): CanvasTexture {
  return leinwand(256, 256, (g) => {
    g.fillStyle = '#eef3fb';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const n = fbm(x / 40, y / 40);
        g.fillStyle = `rgba(150,170,215,${(n - 0.45) * 0.5})`;
        g.fillRect(x, y, 4, 4);
      }
    }
    const r = zufall(91);
    for (let i = 0; i < 260; i += 1) {
      g.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`;
      g.fillRect(r() * 256, r() * 256, 1.2, 1.2);
    }
  });
}

/** Eis: helles Blau mit Kufenspuren und Rissen. */
function eisBild(): CanvasTexture {
  return leinwand(512, 512, (g) => {
    const v = g.createLinearGradient(0, 0, 512, 512);
    v.addColorStop(0, '#bfe0f2');
    v.addColorStop(0.5, '#d7eef8');
    v.addColorStop(1, '#b4d6ec');
    g.fillStyle = v;
    g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 8) {
      for (let x = 0; x < 512; x += 8) {
        const n = fbm(x / 70 + 3, y / 70 - 1);
        g.fillStyle = `rgba(90,150,200,${Math.max(0, n - 0.5) * 0.45})`;
        g.fillRect(x, y, 8, 8);
      }
    }
    const r = zufall(17);
    g.lineCap = 'round';
    // Kufenspuren: lange, weiße Bögen.
    for (let i = 0; i < 70; i += 1) {
      g.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.35})`;
      g.lineWidth = 0.8 + r() * 1.4;
      g.beginPath();
      const x = r() * 512;
      const y = r() * 512;
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 240, y + (r() - 0.5) * 240, x + (r() - 0.5) * 360, y + (r() - 0.5) * 360);
      g.stroke();
    }
    // Risse: kurze, dunklere Zacken.
    for (let i = 0; i < 18; i += 1) {
      g.strokeStyle = 'rgba(70,120,170,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      let x = r() * 512;
      let y = r() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k += 1) {
        x += (r() - 0.5) * 50;
        y += (r() - 0.5) * 50;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
}

/** Lebkuchenwand: brauner Teig mit Mandeln, oben eine Zuckerguss-Girlande, Herzen. 4 Einheiten je Kachel. */
function lebkuchenBild(): CanvasTexture {
  return leinwand(256, 256, (g) => {
    g.fillStyle = '#9a5a2c';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const n = fbm(x / 22, y / 22);
        g.fillStyle = `rgba(${n > 0.5 ? '70,35,15' : '190,120,70'},${Math.abs(n - 0.5) * 0.6})`;
        g.fillRect(x, y, 4, 4);
      }
    }
    const r = zufall(5);
    for (let i = 0; i < 14; i += 1) {
      g.fillStyle = '#e9d2a6';
      g.beginPath();
      g.ellipse(r() * 256, r() * 256, 7, 4, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // Zuckerguss: Wellenband und Tupfen.
    g.strokeStyle = '#fffaf2';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, 26 + Math.sin((x / 256) * Math.PI * 4) * 10);
    g.stroke();
    g.fillStyle = '#fffaf2';
    for (let x = 16; x < 256; x += 32) {
      g.beginPath();
      g.arc(x, 52, 4, 0, Math.PI * 2);
      g.fill();
    }
    // Ein Herz mit Zuckerrand.
    const herz = (cx: number, cy: number, s: number, farbe: string) => {
      g.fillStyle = farbe;
      g.beginPath();
      g.moveTo(cx, cy + s * 0.9);
      g.bezierCurveTo(cx - s * 1.4, cy, cx - s * 0.8, cy - s * 1.1, cx, cy - s * 0.35);
      g.bezierCurveTo(cx + s * 0.8, cy - s * 1.1, cx + s * 1.4, cy, cx, cy + s * 0.9);
      g.fill();
    };
    herz(128, 160, 44, '#fffaf2');
    herz(128, 160, 36, '#c8323a');
  });
}

/** Sandsteinquader für den Torturm (Kachel 4 Einheiten): versetzte Lagen, jeder Stein leicht anders getönt. */
function quaderBild(): CanvasTexture {
  return leinwand(256, 256, (g) => {
    g.fillStyle = '#8a6a52';
    g.fillRect(0, 0, 256, 256);
    let n = 7;
    const zahl = () => ((n = (n * 16807) % 2147483647) / 2147483647);
    for (let reihe = 0; reihe < 4; reihe += 1) {
      const versatz = reihe % 2 ? 64 : 0;
      for (let x = -versatz; x < 256; x += 128) {
        const t = 0.85 + zahl() * 0.25;
        g.fillStyle = `rgb(${Math.round(214 * t)}, ${Math.round(178 * t)}, ${Math.round(140 * t)})`;
        g.fillRect(x + 4, reihe * 64 + 4, 120, 56);
      }
    }
  });
}

/** Fachwerk für das Stadttor: weißer Putz zwischen dunklen Balken (Kachel 6 Einheiten). */
function fachwerkBild(): CanvasTexture {
  return leinwand(256, 256, (g) => {
    g.fillStyle = '#efe4d0';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#5a3a24';
    for (const x of [0, 128]) g.fillRect(x, 0, 16, 256);
    for (const y of [0, 120, 240]) g.fillRect(0, y, 256, 16);
    g.save();
    g.lineWidth = 14;
    g.strokeStyle = '#5a3a24';
    g.beginPath();
    g.moveTo(16, 16);
    g.lineTo(128, 120);
    g.moveTo(240, 16);
    g.lineTo(144, 120);
    g.stroke();
    g.restore();
    // Ein warm erleuchtetes Fenster unten je Feld.
    for (const x of [40, 168]) {
      g.fillStyle = '#ffcf6a';
      g.fillRect(x, 150, 48, 60);
      g.fillStyle = '#5a3a24';
      g.fillRect(x + 21, 150, 6, 60);
      g.fillRect(x, 177, 48, 6);
    }
  });
}

/* --------------------------------------------------------------------------
 * Boden und Eis
 * ------------------------------------------------------------------------ */

function Boden({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const { mitte, gross } = useMemo(() => {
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
    return { mitte: [(x0 + x1) / 2, (z0 + z1) / 2] as const, gross: Math.max(x1 - x0, z1 - z0) + 900 };
  }, [strecke]);
  const bild = useMemo(() => {
    const t = schneeBild();
    t.repeat.set(gross / 9, gross / 9);
    return t;
  }, [gross]);
  useEffect(() => () => bild.dispose(), [bild]);
  return (
    <mesh position={[mitte[0], -0.06, mitte[1]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[gross, gross]} />
      <meshStandardMaterial map={bild} roughness={0.9} color="#ffffff" />
    </mesh>
  );
}

/** Die Eisfläche des Marktplatzes, etwas über der Fahrbahn (das Eis hat in Strassenbau keinen Belag). */
function Eis(): React.JSX.Element {
  const { geo, bild } = useMemo(() => {
    const form = new Shape(EISPLATZ.map((p) => new Vector2(p.x, -p.z)));
    const g = new ShapeGeometry(form, 8);
    g.rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / 38, p.getZ(i) / 38);
    return { geo: g, bild: eisBild() };
  }, []);
  useEffect(() => () => [geo, bild].forEach((d) => d.dispose()), [geo, bild]);
  return (
    <group>
      <mesh geometry={geo} position={[0, 0.05, 0]} receiveShadow>
        <meshStandardMaterial map={bild} roughness={0.12} metalness={0.05} color="#ffffff" polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      {/* Schneeinsel unter dem Christbaum. */}
      <mesh position={[CHRISTBAUM.x, -0.6, CHRISTBAUM.z]} receiveShadow>
        <cylinderGeometry args={[9.5, 10.5, 1.5, 32]} />
        <meshStandardMaterial color="#f2f6fc" roughness={0.9} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Gebaute Häuser: Lebkuchenhaus, Stadttor, Pyramide
 * ------------------------------------------------------------------------ */

/** Achsparalleler Kasten mit Welt-UV (eine Kachel je `uvMass` Einheiten). */
function kasten(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, uvMass = 4): BufferGeometry {
  const g = new BoxGeometry(Math.max(0.01, x1 - x0), Math.max(0.01, y1 - y0), Math.max(0.01, z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const p = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i += 1) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const [u, v] = ax > 0.5 ? [p.getZ(i), p.getY(i)] : ay > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv.setXY(i, u / uvMass, v / uvMass);
  }
  return g.toNonIndexed();
}

/** Satteldach längs z (First über x), Traufe bei x0/x1 auf `traufe`, mit Überstand. */
function satteldachZ(x0: number, x1: number, z0: number, z1: number, traufe: number, first: number, dicke = 0.5, ueber = 1): BufferGeometry[] {
  const xm = (x0 + x1) / 2;
  const halb = (x1 - x0) / 2 + ueber;
  const winkel = Math.atan2(first - traufe, (x1 - x0) / 2);
  const schraeg = halb / Math.cos(winkel);
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const g = new BoxGeometry(schraeg, dicke, z1 - z0 + ueber * 2);
    g.rotateZ(-s * winkel);
    g.translate(xm + (s * Math.cos(winkel) * schraeg) / 2, first - (Math.sin(winkel) * schraeg) / 2 + dicke / 2, (z0 + z1) / 2);
    out.push(g.toNonIndexed());
  }
  return out;
}

/** Giebeldreieck quer zu z bei `z`. */
function giebelZ(z: number, x0: number, x1: number, traufe: number, first: number, dicke: number): BufferGeometry {
  const xm = (x0 + x1) / 2;
  const ort: number[] = [];
  const uv: number[] = [];
  for (const dz of [-dicke / 2, dicke / 2]) {
    ort.push(x0, traufe, z + dz, x1, traufe, z + dz, xm, first, z + dz);
    uv.push(x0 / 4, traufe / 4, x1 / 4, traufe / 4, xm / 4, first / 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([0, 1, 2, 3, 5, 4]);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function zusammen(gs: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(
    gs.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      if (!n.getAttribute('normal')) n.computeVertexNormals();
      return n;
    }),
  );
}

/**
 * Das Lebkuchenhaus um den Tunnel (Fahrt nach Süden): zwei Lebkuchenwände, Giebel mit Torbogen, ein Schneedach
 * mit bunten Zuckerdrops auf dem First. Der Dachsteg der Abkürzung läuft über den First — darum liegt er tiefer.
 */
function Lebkuchenhaus(): React.JSX.Element {
  const teile = useMemo(() => {
    const L = LEBKUCHENHAUS;
    const x0 = L.x - L.breit / 2;
    const x1 = L.x + L.breit / 2;
    const innen = 6 + 0.6;
    const D = 1.2;
    const wand: BufferGeometry[] = [];
    // Längswände innen (an der Fahrbahn) bis außen: dicke Lebkuchenplatten.
    for (const s of [-1, 1]) wand.push(kasten(s < 0 ? x0 : L.x + innen, s < 0 ? L.x - innen : x1, -0.5, LEBKUCHEN_TRAUFE, L.z0, L.z1));
    // Giebel: über dem Tor die Wand bis zur Traufe, darüber das Dreieck.
    const torHoch = 6.2;
    for (const z of [L.z0, L.z1]) {
      wand.push(kasten(L.x - innen, L.x + innen, torHoch, LEBKUCHEN_TRAUFE, z - D / 2, z + D / 2));
      wand.push(giebelZ(z, x0, x1, LEBKUCHEN_TRAUFE, LEBKUCHEN_FIRST, D));
    }
    // Decke über der Durchfahrt in Traufhöhe: Ohne sie sah man von innen die weiße Dachunterseite, und die las sich in
    // der Fahrt wie offener Himmel (dazu schneite es im Tunnel). Lebkuchen von unten macht daraus ein Haus.
    wand.push(kasten(L.x - innen, L.x + innen, LEBKUCHEN_TRAUFE - 0.4, LEBKUCHEN_TRAUFE, L.z0 + D / 2, L.z1 - D / 2));
    const dach = satteldachZ(x0, x1, L.z0, L.z1, LEBKUCHEN_TRAUFE, LEBKUCHEN_FIRST, 0.7, 1.4);
    // Zuckergusskanten: weiße Wülste an Traufen und Torbögen.
    const guss: BufferGeometry[] = [];
    for (const x of [x0 - 1.2, x1 + 1.2]) guss.push(kasten(x - 0.35, x + 0.35, LEBKUCHEN_TRAUFE - 0.7, LEBKUCHEN_TRAUFE - 0.1, L.z0 - 1.4, L.z1 + 1.4));
    for (const z of [L.z0, L.z1]) {
      guss.push(kasten(L.x - innen - 0.4, L.x + innen + 0.4, torHoch - 0.4, torHoch + 0.2, z - D / 2 - 0.3, z + D / 2 + 0.3));
      for (const s of [-1, 1]) guss.push(kasten(L.x + s * innen - 0.35, L.x + s * innen + 0.35, -0.4, torHoch, z - D / 2 - 0.3, z + D / 2 + 0.3));
    }
    // Zuckerdrops auf den Dachflächen.
    const drops: { x: number; y: number; z: number; farbe: string }[] = [];
    const farben = ['#e8413c', '#3fb34f', '#f2c230', '#3b7fe0', '#e86fb0'];
    const r = zufall(77);
    for (let z = L.z0 + 2; z < L.z1 - 1; z += 3.2) {
      for (const s of [-1, 1]) {
        for (const t of [0.35, 0.7]) {
          const x = L.x + s * (L.breit / 2) * t;
          const y = LEBKUCHEN_FIRST - (LEBKUCHEN_FIRST - LEBKUCHEN_TRAUFE) * t + 0.75;
          drops.push({ x, y, z: z + (r() - 0.5), farbe: farben[Math.floor(r() * farben.length)]! });
        }
      }
    }
    return { wand: zusammen(wand), dach: zusammen(dach), guss: zusammen(guss), drops };
  }, []);
  const bild = useMemo(() => lebkuchenBild(), []);
  const kugel = useMemo(() => new SphereGeometry(0.55, 12, 8), []);
  useEffect(() => () => [teile.wand, teile.dach, teile.guss, bild, kugel].forEach((d) => d.dispose()), [teile, bild, kugel]);
  return (
    <group>
      <mesh geometry={teile.wand} castShadow receiveShadow>
        <meshStandardMaterial map={bild} roughness={0.8} side={DoubleSide} />
      </mesh>
      <mesh geometry={teile.dach} castShadow receiveShadow>
        <meshStandardMaterial color="#f4f7fd" roughness={0.85} side={DoubleSide} />
      </mesh>
      <mesh geometry={teile.guss} castShadow>
        <meshStandardMaterial color="#fffaf2" roughness={0.6} />
      </mesh>
      {teile.drops.map((d, i) => (
        <mesh key={i} geometry={kugel} position={[d.x, d.y, d.z]}>
          <meshStandardMaterial color={d.farbe} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** Das innere Stadttor über dem zweiten Tunnel: Steinturm mit Durchfahrt, Fachwerkaufsatz, Zeltdach. */
function Stadttor({ strecke }: { strecke: Strecke }): React.JSX.Element | null {
  const teile = useMemo(() => {
    const tunnel = strecke.proben.filter((q) => q.art === 'tunnel' && q.z > -40);
    if (tunnel.length < 2) return null;
    // Ein kurzes Torhaus am Anfang des Abschnitts, ausgerichtet an der Fahrbahn dort. Über den ganzen Abschnitt
    // gespannt (73 lang, gerade) stand seine Steinwand in der Kurve bis zu 7,6 neben der Mitte, also mitten auf der
    // Fahrbahn: ein grauer Kasten auf der Strecke (Robin, 09.12.2026).
    const a = tunnel[Math.min(tunnel.length - 1, 4)]!;
    let b = a;
    for (const q of tunnel) if (Math.hypot(q.x - a.x, q.z - a.z) <= TOR_LANG) b = q;
    const mx = (a.x + b.x) / 2;
    const mz = (a.z + b.z) / 2;
    const laenge = Math.hypot(b.x - a.x, b.z - a.z);
    const innen = a.halb + 1.2;
    const breit = innen + 6;
    const stein: BufferGeometry[] = [];
    // Im eigenen Rahmen gebaut (Fahrt längs z), dann gedreht.
    for (const s of [-1, 1]) stein.push(kasten(s < 0 ? -breit : innen, s < 0 ? -innen : breit, -0.5, TOR_STEIN, -laenge / 2, laenge / 2));
    stein.push(kasten(-innen, innen, TOR_LICHT, TOR_STEIN, -laenge / 2, laenge / 2));
    const fach = [kasten(-breit + 0.6, breit - 0.6, TOR_STEIN, TOR_FACHWERK, -laenge / 2 + 0.6, laenge / 2 - 0.6, 6)];
    const dach: BufferGeometry[] = [new CylinderGeometry(0.3, (breit + 1.5) * Math.SQRT2, 9, 4, 1).rotateY(Math.PI / 4).translate(0, TOR_FACHWERK + 4.5, 0).toNonIndexed()];
    return { stein: zusammen(stein), fach: zusammen(fach), dach: zusammen(dach), x: mx, z: mz, dreh: Math.atan2(b.x - a.x, b.z - a.z) };
  }, [strecke]);
  const bild = useMemo(() => fachwerkBild(), []);
  const quader = useMemo(() => quaderBild(), []);
  useEffect(() => () => [bild, quader, ...(teile ? [teile.stein, teile.fach, teile.dach] : [])].forEach((d) => d.dispose()), [teile, bild, quader]);
  if (!teile) return null;
  return (
    <group position={[teile.x, 0, teile.z]} rotation={[0, teile.dreh, 0]}>
      <mesh geometry={teile.stein} castShadow receiveShadow>
        {/* Sandsteinquader: Das glatte kühle Grau wirkte im Abendlicht wie ein unfertiger Kasten. */}
        <meshStandardMaterial map={quader} roughness={0.95} side={DoubleSide} />
      </mesh>
      <mesh geometry={teile.fach} castShadow receiveShadow name="stadttor">
        <meshStandardMaterial map={bild} roughness={0.85} />
      </mesh>
      <mesh geometry={teile.dach} castShadow>
        <meshStandardMaterial color="#eef3fb" roughness={0.85} />
      </mesh>
    </group>
  );
}

/** Instanzen eines Modells in einer festen Gruppe (für die Figuren der Pyramide, die sich mit ihr drehen). */
function Drehschar({ modell, teile }: { modell: Object3D; teile: readonly { x: number; y: number; z: number; mass: number; dreh: number }[] }): React.JSX.Element {
  const netze = useMemo(() => {
    modell.updateMatrixWorld(true);
    const out: InstancedMesh[] = [];
    const M = new Matrix4();
    const Q = new Quaternion();
    const HOCH = new Vector3(0, 1, 0);
    modell.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const netz = new InstancedMesh(o.geometry as BufferGeometry, o.material as Material, teile.length);
      teile.forEach((t, i) => {
        Q.setFromAxisAngle(HOCH, t.dreh);
        M.compose(new Vector3(t.x, t.y, t.z), Q, new Vector3(t.mass, t.mass, t.mass)).multiply(o.matrixWorld);
        netz.setMatrixAt(i, M);
      });
      netz.castShadow = true;
      netz.frustumCulled = false;
      out.push(netz);
    });
    return out;
  }, [modell, teile]);
  useEffect(() => () => netze.forEach((n) => n.dispose()), [netze]);
  return (
    <group>
      {netze.map((n, i) => (
        <primitive key={i} object={n} />
      ))}
    </group>
  );
}

/**
 * Die Weihnachtspyramide (Robin: „Durchfahrt durch eine riesige, sich drehende Weihnachtspyramide; ihre Abschnitte
 * drehen sich mit“). Sechs feste Pfosten tragen den Lagerring; die Marktgasse fährt zwischen ihnen hindurch. Darüber
 * drehen sich vier Stockwerke um die Achse — jedes etwas anders schnell, wie bei einer echten Pyramide mit
 * Zahnrädern —, auf jedem stehen Figuren und am Rand Kerzen; oben das Flügelrad.
 */
function Pyramide({ modelle }: { modelle: Record<string, Object3D> }): React.JSX.Element {
  const stock = useRef<(Group | null)[]>([]);
  const rad = useRef<Group>(null);
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1);
    stock.current.forEach((g, i) => {
      if (g) g.rotation.y += d * DREH_STOCK * (i % 2 === 0 ? 1 : 1.25);
    });
    if (rad.current) rad.current.rotation.y += d * DREH_RAD;
  });
  const fest = useMemo(() => {
    const holz: BufferGeometry[] = [];
    // Sechs Pfosten außerhalb der Fahrbahn (die Gasse läuft längs z durch die Mitte).
    for (const w of [30, 90, 150, 210, 270, 330]) {
      const a = (w * Math.PI) / 180;
      const x = Math.cos(a) * (PYRAMIDE.r + 0.5);
      const z = Math.sin(a) * (PYRAMIDE.r + 0.5);
      if (Math.abs(x) < 13) continue;
      holz.push(new CylinderGeometry(1.1, 1.3, STOCKWERKE[0].y, 12).translate(x, STOCKWERKE[0].y / 2, z).toNonIndexed());
    }
    // Zwei weitere Paare an der Seite, damit der Ring nicht nur auf vier Beinen steht.
    for (const s of [-1, 1]) for (const dz of [-7, 7]) holz.push(new CylinderGeometry(1.1, 1.3, STOCKWERKE[0].y, 12).translate(s * 14.2, STOCKWERKE[0].y / 2, dz).toNonIndexed());
    // Lagerring unter dem untersten Stockwerk.
    holz.push(new CylinderGeometry(PYRAMIDE.r + 1.6, PYRAMIDE.r + 1.6, 0.9, 40, 1, true).translate(0, STOCKWERKE[0].y - 0.45, 0).toNonIndexed());
    return zusammen(holz);
  }, []);
  const drehteile = useMemo(() => {
    return STOCKWERKE.map((s, i) => {
      const teile: BufferGeometry[] = [];
      // Scheibe mit Zierkante, Säulen am Rand zum nächsten Stockwerk.
      teile.push(new CylinderGeometry(s.r, s.r, 0.7, 40).translate(0, 0, 0).toNonIndexed());
      teile.push(new CylinderGeometry(s.r + 0.4, s.r + 0.4, 0.35, 40, 1, true).translate(0, 0.45, 0).toNonIndexed());
      const naechst = STOCKWERKE[i + 1];
      if (naechst) {
        for (let k = 0; k < 8; k += 1) {
          const a = (k / 8) * Math.PI * 2 + 0.2;
          teile.push(new CylinderGeometry(0.28, 0.32, naechst.y - s.y, 8).translate(Math.cos(a) * naechst.r * 0.95, (naechst.y - s.y) / 2, Math.sin(a) * naechst.r * 0.95).toNonIndexed());
        }
      }
      return zusammen(teile);
    });
  }, []);
  const kerzen = useMemo(() => {
    const schaft: { x: number; y: number; z: number; h: number }[] = [];
    STOCKWERKE.forEach((s, i) => {
      const n = 8 - i;
      for (let k = 0; k < n; k += 1) {
        const a = (k / n) * Math.PI * 2;
        schaft.push({ x: Math.cos(a) * (s.r - 0.6), y: s.y, z: Math.sin(a) * (s.r - 0.6), h: 3 - i * 0.4 });
      }
    });
    return schaft;
  }, []);
  const achse = useMemo(() => new CylinderGeometry(0.7, 0.9, PYRAMIDE_ACHSE - STOCKWERKE[0].y, 16), []);
  const fluegel = useMemo(() => {
    const out: BufferGeometry[] = [];
    for (let k = 0; k < 8; k += 1) {
      const g = new BoxGeometry(PYRAMIDE.r * 0.95, 0.25, 3.2);
      g.rotateX(0.5);
      g.translate(PYRAMIDE.r * 0.55, 0, 0);
      g.rotateY((k / 8) * Math.PI * 2);
      out.push(g.toNonIndexed());
    }
    out.push(new CylinderGeometry(1.6, 1.6, 1, 16).toNonIndexed());
    return zusammen(out);
  }, []);
  const kerzeGeo = useMemo(() => new CylinderGeometry(0.42, 0.46, 1, 12).translate(0, 0.5, 0), []);
  const flammeGeo = useMemo(() => new SphereGeometry(0.32, 10, 8).scale(1, 1.8, 1), []);
  useEffect(() => () => [fest, ...drehteile, achse, fluegel, kerzeGeo, flammeGeo].forEach((g) => g.dispose()), [fest, drehteile, achse, fluegel, kerzeGeo, flammeGeo]);
  // Figuren je Stockwerk, im Wechsel; was als Modell fehlt, fällt aus der Liste.
  const figuren = useMemo(() => {
    const reihe = ['engel', 'bergmann', 'nussknacker', 'schaefer', 'rentier', 'engel', 'lebkuchenmann'].filter((m) => modelle[m]);
    const proModell: Record<string, { stock: number; x: number; y: number; z: number; mass: number; dreh: number }[]> = {};
    if (reihe.length === 0) return proModell;
    let n = 0;
    STOCKWERKE.forEach((s, i) => {
      for (let k = 0; k < s.n; k += 1) {
        const a = (k / s.n) * Math.PI * 2 + 0.35;
        const m = reihe[n++ % reihe.length]!;
        // Blick nach außen und etwas in Drehrichtung: So sieht man die Figuren vorbeiziehen.
        (proModell[m] ??= []).push({ stock: i, x: Math.cos(a) * s.r * 0.72, y: 0.35, z: Math.sin(a) * s.r * 0.72, mass: s.figur, dreh: -a + Math.PI / 2 });
      }
    });
    return proModell;
  }, [modelle]);
  return (
    <group position={[PYRAMIDE.x, 0, PYRAMIDE.z]}>
      <mesh geometry={fest} castShadow receiveShadow>
        <meshStandardMaterial color="#8a5630" roughness={0.75} />
      </mesh>
      {STOCKWERKE.map((s, i) => (
        <group key={i} ref={(g) => void (stock.current[i] = g)} position={[0, s.y, 0]}>
          <mesh geometry={drehteile[i]} castShadow receiveShadow>
            <meshStandardMaterial color={i % 2 === 0 ? '#b5733c' : '#9c5f30'} roughness={0.7} />
          </mesh>
          {kerzen
            .filter((k) => k.y === s.y)
            .map((k, j) => (
              <group key={j} position={[k.x, 0.35, k.z]}>
                <mesh geometry={kerzeGeo} scale={[1, k.h, 1]}>
                  <meshStandardMaterial color="#fbf3e2" roughness={0.6} emissive="#ffe8b0" emissiveIntensity={0.15} />
                </mesh>
                <mesh geometry={flammeGeo} position={[0, k.h + 0.45, 0]}>
                  <meshBasicMaterial color={new Color('#ffc060').multiplyScalar(3)} toneMapped={false} />
                </mesh>
              </group>
            ))}
          {Object.entries(figuren).map(([m, ts]) => {
            const modell = modelle[m];
            const hier = ts.filter((t) => t.stock === i);
            return modell && hier.length ? <Drehschar key={m} modell={modell} teile={hier} /> : null;
          })}
        </group>
      ))}
      <mesh geometry={achse} position={[0, (PYRAMIDE_ACHSE + STOCKWERKE[0].y) / 2, 0]} castShadow>
        <meshStandardMaterial color="#7a4a28" roughness={0.7} />
      </mesh>
      <group ref={rad} position={[0, PYRAMIDE_ACHSE, 0]}>
        <mesh geometry={fluegel} castShadow>
          <meshStandardMaterial color="#d79a4e" roughness={0.6} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Lichterketten und Schneefall
 * ------------------------------------------------------------------------ */

/** Leuchtpunkte entlang durchhängender Bögen quer über Gassen und Plätze — wie am Burghof die Laternengläser. */
function Lichterketten({ strecke }: { strecke: Strecke }): React.JSX.Element | null {
  const punkte = useMemo(() => {
    const pos: number[] = [];
    const farbe: number[] = [];
    const warm = new Color('#ffc874');
    const bunt = [new Color('#ff6a5a'), new Color('#ffd35a'), new Color('#7fe08a'), new Color('#6ab4ff')];
    let n = 0;
    for (let s = 6; s < strecke.laenge; s += 11) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'gasse' && q.art !== 'platz') continue;
      // Von Hauswand zu Hauswand: in der Gasse dicht an der Fahrbahn, am Platz über die Buden hinweg.
      const quer = q.art === 'gasse' ? q.halb + 2.4 : q.halb + 6;
      const hoch = q.y + (q.art === 'gasse' ? 7.5 : 8.5);
      const a = ortAufWeg(strecke, s, -quer);
      const b = ortAufWeg(strecke, s + (n % 2 ? 3 : -3), quer);
      const lang = Math.hypot(b.x - a.x, b.z - a.z);
      const k = Math.max(8, Math.round(lang / 0.8));
      const mitBunt = n % 3 === 1;
      for (let i = 0; i <= k; i += 1) {
        const t = i / k;
        pos.push(a.x + (b.x - a.x) * t, hoch - Math.sin(t * Math.PI) * 1.6, a.z + (b.z - a.z) * t);
        const c = mitBunt ? bunt[i % bunt.length]! : warm;
        // 2,6 → 1,9 (12.12.2026): Unter dem Bloom des Winterabends blendeten die Ketten in den Gassen mit.
        farbe.push(c.r * 1.9, c.g * 1.9, c.b * 1.9);
      }
      n += 1;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(farbe), 3));
    // Ohne runde Textur zeichnet WebGL jeden Punkt als Quadrat — in der ersten Probe hingen helle Kästen über
    // der Gasse statt Glühbirnen. Der Verlauf macht daraus einen weichen Lichtpunkt.
    const m = new PointsMaterial({ map: rundVerlauf(0.22), size: 0.7, vertexColors: true, sizeAttenuation: true, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: true });
    m.userData.leuchtet = true;
    const p = new Points(g, m);
    p.frustumCulled = false;
    return p;
  }, [strecke]);
  useEffect(() => () => {
    punkte.geometry.dispose();
    (punkte.material as PointsMaterial).map?.dispose();
    (punkte.material as Material).dispose();
  }, [punkte]);
  return <primitive object={punkte} />;
}

/** Schneefall in einem Kasten um die Kamera: Flocken sinken und treiben, der Kasten wandert mit. */
const FLOCKEN = QUALITAET.stufe === 'niedrig' ? 600 : 1800;
const FLOCKEN_KASTEN = 70;
function Schneefall(): React.JSX.Element {
  const { punkte, start } = useMemo(() => {
    const r = zufall(404);
    const pos = new Float32Array(FLOCKEN * 3);
    for (let i = 0; i < FLOCKEN; i += 1) pos.set([(r() - 0.5) * FLOCKEN_KASTEN, r() * 30, (r() - 0.5) * FLOCKEN_KASTEN], i * 3);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    // Runde Flocken statt Quadrate (siehe Lichterketten).
    const m = new PointsMaterial({ map: rundVerlauf(0.5), color: '#ffffff', size: 0.22, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, fog: true });
    m.userData.leuchtet = true;
    const p = new Points(g, m);
    p.frustumCulled = false;
    return { punkte: p, start: pos.slice() };
  }, []);
  useEffect(() => () => {
    punkte.geometry.dispose();
    (punkte.material as PointsMaterial).map?.dispose();
    (punkte.material as Material).dispose();
  }, [punkte]);
  const zeit = useRef(0);
  useFrame(({ camera }, dt) => {
    zeit.current += Math.min(dt, 0.1);
    const t = zeit.current;
    // Unter dem Lebkuchendach schneit es nicht — der Kasten wandert mit der Kamera und fiele sonst mitten in den Tunnel.
    const L = LEBKUCHENHAUS;
    punkte.visible = !(Math.abs(camera.position.x - L.x) < L.breit / 2 && camera.position.z > L.z0 && camera.position.z < L.z1 && camera.position.y < LEBKUCHEN_TRAUFE);
    const p = punkte.geometry.getAttribute('position') as BufferAttribute;
    const a = p.array as Float32Array;
    const K = FLOCKEN_KASTEN;
    for (let i = 0; i < FLOCKEN; i += 1) {
      const sx = start[i * 3]!;
      const sy = start[i * 3 + 1]!;
      const sz = start[i * 3 + 2]!;
      // Fallen mit 1,6 je Sekunde, dazu ein leichtes Taumeln; der Kasten liegt um die Kamera (mod K).
      const y = (((sy - t * 1.6) % 30) + 30) % 30;
      const x = sx + Math.sin(t * 0.7 + i) * 0.8 - camera.position.x;
      const z = sz + Math.cos(t * 0.5 + i * 1.3) * 0.8 - camera.position.z;
      a[i * 3] = camera.position.x + ((((x + K / 2) % K) + K) % K) - K / 2;
      a[i * 3 + 1] = camera.position.y - 8 + y;
      a[i * 3 + 2] = camera.position.z + ((((z + K / 2) % K) + K) % K) - K / 2;
    }
    p.needsUpdate = true;
  });
  return <primitive object={punkte} />;
}

/* --------------------------------------------------------------------------
 * Modelle und Aufstellung
 * ------------------------------------------------------------------------ */

/**
 * Markt-Modelle von Tripo (`public/kart/markt/modelle`, 09.12.2026), je in drei Fassungen: Handy, `_fern`, `_hd`.
 * Front bei +Z wie alle Kart-Modelle.
 */
const MARKT = [
  'haus_schmal', 'haus_breit', 'haus_eck', 'haus_ende', 'haus_stein', 'haus_barock', 'haus_blau', 'rathaus', 'kirche', 'stadttor',
  'weihnachtsbaum', 'tanne', 'stand_gluehwein', 'stand_lebkuchen', 'stand_mandeln', 'stand_kerzen', 'stand_wurst', 'stehtisch',
  'schneemann', 'nussknacker', 'engel', 'bergmann', 'rentier', 'schaefer', 'lebkuchenmann', 'zuckerstange', 'geschenke', 'schlitten',
  'karussell', 'brunnen', 'schwibbogen', 'kerze', 'stern', 'kranz', 'lichterkette', 'schornstein', 'holzstapel', 'eisbahnbande', 'krippe',
] as const;
type MarktModell = (typeof MARKT)[number];
const HD_MARKT: ReadonlySet<string> = new Set<string>(MARKT);
const WUENSCHE_MARKT = [...hdWuensche(MARKT, HD_MARKT), ...MARKT.filter((m) => m !== 'weihnachtsbaum').map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
/** Vom Burghof: die Laterne (ihr Glas kennt `Laternenlicht`) und Häuser als Ersatz, solange Markthäuser fehlen. */
const BURG = ['laterne', 'haus_hoch', 'haus_klein', 'taverne', 'gildehaus', 'baeckerei'] as const;
type BurgModell = (typeof BURG)[number];
const WUENSCHE_BURG = [...hdWuensche(BURG, HD_BURGHOF), ...['haus_hoch', 'haus_klein', 'taverne', 'gildehaus', 'baeckerei'].map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
// Der Christbaum steht einzeln mitten auf dem Eis und ist von überall zu sehen: Seine Fernfassung wirkte in der
// Probe wie zerknülltes Papier. Ein einziges Stück kostet die volle Fassung kaum etwas.
const MIT_FERN: ReadonlySet<string> = new Set<string>([...MARKT.filter((m) => m !== 'weihnachtsbaum'), 'haus_hoch', 'haus_klein', 'taverne', 'gildehaus', 'baeckerei']);
// Kleinkram steht zu Hunderten: Sein Schatten wäre ein Fleck, kostet aber jede Kachel ein zweites Mal.
const OHNE_SCHATTEN: ReadonlySet<string> = new Set(['stehtisch', 'geschenke', 'kerze', 'stern', 'kranz', 'lichterkette', 'schornstein', 'holzstapel', 'eisbahnbande', 'laterne']);
type Modell = MarktModell | BurgModell;
type Plan = Partial<Record<string, Scharteil[]>>;

/** Häuser für die Zeilen; Eck- und Endhaus stehen an den Enden. */
const HAEUSER: readonly MarktModell[] = ['haus_schmal', 'haus_breit', 'haus_blau', 'haus_stein', 'haus_schmal', 'haus_barock', 'haus_breit', 'haus_blau'];
const ERSATZ_HAEUSER: readonly BurgModell[] = ['haus_hoch', 'haus_klein', 'taverne', 'gildehaus', 'baeckerei'];
const BUDEN: readonly MarktModell[] = ['stand_gluehwein', 'stand_lebkuchen', 'stand_mandeln', 'stand_kerzen', 'stand_wurst', 'stand_gluehwein'];

function aufstellung(strecke: Strecke, fuss: Partial<Record<Modell, Fuss>>): Plan {
  const plan: Plan = {};
  const r = zufall(912);
  const da = (m: Modell) => fuss[m] !== undefined;
  const setze = (m: Modell, t: Scharteil) => {
    if (da(m)) (plan[m] ??= []).push(t);
  };
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number) => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  // Abstand zum Fahrbahnrand über Haupt- und Nebenweg — der Dachsteg zählt nur, wo er tief liegt (siehe `steg`).
  const randBoden = naechsteAller(strecke, (q) => q.y < 2.5 && q.art !== 'kante');
  const stegSucher = naechsteAller(strecke, (q) => q.y >= 2.5);
  /** Liegt hier der Dachsteg darüber? Dann seine Höhe — darunter darf nur stehen, was niedriger ist. */
  const steg = (x: number, z: number, rad: number): number | null => {
    const n = stegSucher(x, z, rad + 2);
    return n ? n.q.y : null;
  };
  const stelle = (m: Modell, x: number, z: number, hoch: number, rad: number, dreh = r() * 360, abstand = 1.5): boolean => {
    if (!da(m) || gesperrt(x, z, rad) || !frei(x, z, rad)) return false;
    if (randBoden(x, z, rad + abstand) !== null) return false;
    const oben = steg(x, z, rad);
    if (oben !== null && hoch > oben - 0.5) return false;
    merke(x, z, rad);
    setze(m, { x, y: z, boden: -0.1, mass: hoch, dreh });
    return true;
  };
  /** Wie `stelle`, sucht aber im Umkreis, bis das Teil passt (für Einzelstücke mit festem Ort). */
  const stelleNah = (m: Modell, x: number, z: number, hoch: number, rad: number, dreh: number, abstand = 1.5): boolean => {
    for (let k = 0; k < 40; k += 1) {
      const w = k * 2.4;
      const d = k * 1.6;
      if (stelle(m, x + Math.cos(w) * d, z + Math.sin(w) * d, hoch, rad, dreh, abstand)) return true;
    }
    return false;
  };
  const haus = (i: number): Modell => {
    if (da(HAEUSER[0]!)) return HAEUSER[i % HAEUSER.length]!;
    return ERSATZ_HAEUSER[i % ERSATZ_HAEUSER.length]!;
  };

  /* Pyramide: Krippe, Karussell und Rentiere auf dem Pyramidenplatz; Kerzen um den Fuß. */
  stelleNah('krippe', PYRAMIDE.x - 34, PYRAMIDE.z - 20, 6, 4, zu(1, 0), 3);
  stelleNah('karussell', PYRAMIDE.x + 34, PYRAMIDE.z + 10, 7, 5, zu(-1, 0), 3);
  for (let i = 0; i < 3; i += 1) stelleNah('rentier', PYRAMIDE.x - 28 + i * 3, PYRAMIDE.z + 24, 2.6, 1.3, zu(1, -0.4), 2);
  stelleNah('schlitten', PYRAMIDE.x - 22, PYRAMIDE.z + 28, 2, 2, zu(1, 0), 2);

  /* Start: der Schwibbogen über der Marktgasse. Gemessen ist das Modell erst, wenn es da ist — die lichte Weite
     schätzen wir auf 0,62 der Breite (wie ein Torbogen mit dicken Pfosten). */
  if (fuss.schwibbogen) {
    for (const s of [24]) {
      const o = ortAufWeg(strecke, s, 0);
      const q = abtastungBei(strecke, s);
      const hoch = (q.halb * 2 + 3) / (0.62 * fuss.schwibbogen.breite);
      setze('schwibbogen', { x: o.x, y: o.z, boden: -0.1, mass: hoch, dreh: zu(-o.tx, -o.tz) });
      merke(o.x, o.z, q.halb + 1);
    }
  }
  /* Christbaum mitten auf dem Eis, Geschenke darum. */
  setze('weihnachtsbaum', { x: CHRISTBAUM.x, y: CHRISTBAUM.z, boden: 0, mass: 24, dreh: 0 });
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    setze('geschenke', { x: CHRISTBAUM.x + Math.cos(a) * 7.2, y: CHRISTBAUM.z + Math.sin(a) * 7.2, boden: 0.1, mass: 1.6, dreh: r() * 360 });
  }
  /* Bande um die Eisfläche: Stücke entlang des Vielecks, ein Stück nach außen (die Fahrbahn reicht nicht bis dorthin). */
  if (fuss.eisbahnbande) {
    const lang = Math.max(1, fuss.eisbahnbande.breite * 1.1 * 0.98);
    for (let i = 0; i < EISPLATZ.length; i += 1) {
      const a = EISPLATZ[i]!;
      const b = EISPLATZ[(i + 1) % EISPLATZ.length]!;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      for (let t = lang / 2; t < d; t += lang) {
        const x = a.x + ((b.x - a.x) * t) / d;
        const z = a.z + ((b.z - a.z) * t) / d;
        if (randBoden(x, z, 2) !== null) continue;
        setze('eisbahnbande', { x, y: z, boden: 0, mass: 1.1, dreh: zu(-(b.z - a.z), b.x - a.x) });
        merke(x, z, 0.8);
      }
    }
  }
  /* Budendorf auf dem Eis. Der Platz ist rund 190 × 220 m groß, die Strecke streift nur seine Ostseite — in der
     ersten Probe lag der Rest als leere Fliesenfläche da, und genau dort schaut man beim Rutschen hin. Die Buden
     drehen sich zum Christbaum. `stelle` sperrt das Eis (dort soll sonst nichts stehen), deshalb hier ein eigener
     Weg mit größerem Abstand zur Fahrbahn: wer rausrutscht, soll nicht in einer Bude landen. */
  {
    const xs = EISPLATZ.map((p) => p.x);
    const zs = EISPLATZ.map((p) => p.z);
    const RASTER = 11;
    let i = 0;
    for (let x = Math.min(...xs) + 10; x < Math.max(...xs) - 10; x += RASTER) {
      for (let z = Math.min(...zs) + 10; z < Math.max(...zs) - 10; z += RASTER) {
        const px = x + (r() - 0.5) * 6;
        const pz = z + (r() - 0.5) * 6;
        // Weg vom Bandenrand (die Bande braucht ihren Kranz frei) und vom Christbaum mit seinen Geschenken.
        if (!aufEis(px, pz) || !aufEis(px + 8, pz) || !aufEis(px - 8, pz) || !aufEis(px, pz + 8) || !aufEis(px, pz - 8)) continue;
        if (Math.hypot(px - CHRISTBAUM.x, pz - CHRISTBAUM.z) < 16) continue;
        const wahl = r();
        const m: Modell = wahl < 0.5 ? BUDEN[i++ % BUDEN.length]! : wahl < 0.72 ? 'tanne' : wahl < 0.86 ? 'schneemann' : 'stehtisch';
        const rad = m === 'tanne' ? 1.6 : m === 'schneemann' ? 1 : m === 'stehtisch' ? 0.6 : 2.4;
        if (!da(m) || !frei(px, pz, rad) || randBoden(px, pz, rad + 7) !== null) continue;
        const hoch = m === 'tanne' ? 6 + r() * 3 : m === 'schneemann' ? 2.4 : m === 'stehtisch' ? 1.3 : 4.4 + r() * 0.6;
        merke(px, pz, rad);
        setze(m, { x: px, y: pz, boden: -0.05, mass: hoch, dreh: zu(CHRISTBAUM.x - px, CHRISTBAUM.z - pz) });
      }
    }
  }

  /* Häuserzeilen. Für jede Seite eine Linie im festen Abstand zur Fahrbahn; die Häuser stehen darauf Wand an Wand,
     gemessen an ihrer echten Breite. An Innenkurven drängen sie sich (dort fällt eines aus), außen öffnet sich ein
     Spalt — den schließt die zweite Reihe dahinter. */
  const zeile = (artVon: (q: Abtastung) => number | null, hoeheVon: () => number, reihe: number) => {
    const L = strecke.laenge;
    for (const seite of [-1, 1]) {
      let i = 0;
      let s = 0;
      let lauf = 0;
      while (s < L) {
        const q = abtastungBei(strecke, s);
        const ab = artVon(q);
        if (ab === null) {
          s += 2;
          lauf = 0;
          continue;
        }
        // Am Anfang einer Zeile und alle neun Häuser ein Eck- oder Endhaus.
        const ende = lauf === 0 || lauf % 9 === 8;
        const m: Modell = ende && da('haus_eck') ? (i % 2 ? 'haus_eck' : 'haus_ende') : haus(i + reihe * 3);
        const f = fuss[m];
        if (!f) {
          s += 4;
          continue;
        }
        const hoch = hoeheVon() * (m === 'haus_eck' ? 1.1 : 1);
        const breit = f.breite * hoch;
        const tief = f.tiefe * hoch;
        const o = ortAufWeg(strecke, s + breit / 2, seite * (ab + tief / 2));
        const qq = abtastungBei(strecke, s + breit / 2);
        if (artVon(qq) === null) {
          s += 2;
          continue;
        }
        if (stelle(m, o.x, o.z, hoch, Math.min(breit, tief) * 0.45, zu(-seite * -o.tz, -seite * o.tx), 0.2)) {
          lauf += 1;
          i += 1;
          s += breit * 0.97;
        } else {
          s += 2;
        }
      }
    }
  };
  // Vorne: in Gassen dicht an der Fahrbahn (Gehsteig 1,6), an Plätzen und am Eis hinter den Buden.
  const vorn = (q: Abtastung): number | null => (q.art === 'gasse' ? q.halb + 1.9 : q.art === 'platz' ? q.halb + 11 : q.art === 'eis' ? q.halb + 12 : null);
  zeile(vorn, () => 12 + r() * 4, 0);
  // Zweite Reihe dahinter, höher: Sie deckt die Spalten der ersten und den Himmel über den Dächern.
  const hinten = (q: Abtastung): number | null => {
    const v = vorn(q);
    return v === null ? (q.art === 'tunnel' ? q.halb + 16 : null) : v + 13;
  };
  zeile(hinten, () => 15 + r() * 5, 1);

  /* Buden an Platz und Eis: Front zur Fahrbahn, dazwischen Stehtische, Tannen, Schneemänner. */
  {
    let i = 0;
    for (let s = 8; s < strecke.laenge; s += 7.5 + r() * 2) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'platz' && q.art !== 'eis') continue;
      for (const seite of [-1, 1]) {
        const ab = q.halb + (q.art === 'eis' ? 6.5 : 6.2);
        const o = ortAufWeg(strecke, s, seite * ab);
        const dreh = zu(seite * o.tz, -seite * o.tx);
        const wahl = r();
        if (wahl < 0.62) stelle(BUDEN[i++ % BUDEN.length]!, o.x, o.z, 4.4 + r() * 0.6, 2.2, dreh, 3.5);
        else if (wahl < 0.75) stelle('tanne', o.x, o.z, 6 + r() * 3, 1.6, r() * 360, 3.5);
        else if (wahl < 0.85) stelle('schneemann', o.x, o.z, 2.4, 1, dreh, 3.5);
        else if (wahl < 0.93) stelle('nussknacker', o.x, o.z, 4, 1, dreh, 3.5);
        else stelle('stehtisch', o.x, o.z, 1.3, 0.6, 0, 3.5);
      }
    }
  }
  /* Stehtische und Geschenke vor den Buden (zur Fahrbahn hin, aber außerhalb der Bande). */
  for (let n = 0; n < 160; n += 1) {
    const s = r() * strecke.laenge;
    const q = abtastungBei(strecke, s);
    if (q.art !== 'platz' && q.art !== 'eis') continue;
    const seite = r() < 0.5 ? -1 : 1;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 4.9 + r() * 0.5));
    const m: Modell = r() < 0.55 ? 'stehtisch' : r() < 0.6 ? 'geschenke' : 'holzstapel';
    stelle(m, o.x, o.z, m === 'stehtisch' ? 1.3 : 1.2, 0.6, r() * 360, 4.6);
  }

  /* Laternen an allen Gassen und Plätzen (Glas zur Fahrbahn; das Modell hat den Arm bei +x). */
  for (let s = 3; s < strecke.laenge; s += 16) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'gasse' && q.art !== 'platz' && q.art !== 'eis') continue;
    for (const seite of [-1, 1]) {
      const ab = q.art === 'gasse' ? q.halb + 1.5 : q.halb + 4.75;
      const o = ortAufWeg(strecke, s + (seite > 0 ? 8 : 0), seite * ab);
      // Arm (+x im Modell) zur Fahrbahn: Drehung so, dass +x auf -seite·Normale zeigt.
      const dreh = (Math.atan2(seite * o.tx, seite * o.tz) * 180) / Math.PI;
      if (gesperrt(o.x, o.z, 0.3) || !frei(o.x, o.z, 0.4)) continue;
      merke(o.x, o.z, 0.4);
      setze('laterne', { x: o.x, y: o.z, boden: -0.05, mass: 5.2, dreh });
    }
  }

  /* Einzelstücke an festen Orten: Rathaus an der Ecke zum Eis, Kirche am Kirchplatz, Brunnen, Lebkuchenmänner und
     Zuckerstangen am Lebkuchenhaus, Tor-Modell als ferner Turm. */
  const L = LEBKUCHENHAUS;
  for (const s of [-1, 1]) {
    stelleNah('zuckerstange', L.x + s * (L.breit / 2 + 1.8), L.z0 - 1.5, 7, 0.8, 0, 0.4);
    stelleNah('lebkuchenmann', L.x + s * (L.breit / 2 + 4), L.z0 + 4, 5, 1.4, zu(0, -1), 0.6);
    stelleNah('zuckerstange', L.x + s * (L.breit / 2 + 1.8), L.z1 + 1.5, 7, 0.8, 0, 0.4);
    stelleNah('lebkuchenmann', L.x + s * (L.breit / 2 + 4), L.z1 - 4, 5, 1.4, zu(0, 1), 0.6);
  }
  const ecke = (x: number, z: number) => ({ x: x * 1.4, z: z * 1.4 });
  const rathaus = ecke(214, -2);
  stelleNah('rathaus', rathaus.x, rathaus.z, 24, 11, zu(-1, -0.6), 2);
  const kirche = ecke(-118, 160);
  stelleNah('kirche', kirche.x, kirche.z, 46, 13, zu(0.2, -1), 2);
  const brunnen = ecke(-120, -150);
  stelleNah('brunnen', brunnen.x, brunnen.z, 4.5, 2.5, 0, 2);

  /* Dachlandschaft: Häuser bis gut 100 von der Fahrbahn, damit von oben (Dachsteg, Startflug) kein Schnee-Feld
     bleibt. Unter dem Dachsteg nur, was niedriger ist (`stelle` prüft das); auf die Firste Schornsteine. */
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
    const schritt = QUALITAET.dichte < 0.5 ? 18 : 14;
    let i = 0;
    for (let x = x0 - 110; x < x1 + 110; x += schritt) {
      for (let z = z0 - 110; z < z1 + 110; z += schritt) {
        const px = x + (r() - 0.5) * 4;
        const pz = z + (r() - 0.5) * 4;
        const n = weit(px, pz, 110);
        if (!n || n.rand < 8) continue;
        // Front zur nächsten Fahrbahn: So stehen auch die hinteren Häuser wie in Reihen.
        const dx = n.q.x - px;
        const dz = n.q.z - pz;
        const unterSteg = steg(px, pz, 5);
        const hoch = unterSteg !== null ? Math.min(13, unterSteg - 0.7) : 13 + r() * 7 + Math.min(8, n.rand / 12);
        if (hoch < 5) {
          // Unter der Rampe: Buden statt Häuser.
          stelle(BUDEN[i++ % BUDEN.length]!, px, pz, Math.min(4.4, hoch), 2.2, zu(dx, dz), 1);
          continue;
        }
        stelle(haus(i++ + 5), px, pz, hoch, 4.5, zu(dx, dz), 1);
      }
    }
  }
  /* Tannen dort, wo noch Lücken sind, und Schneemänner an den Ecken. */
  for (let n = 0; n < 300; n += 1) {
    const s = r() * strecke.laenge;
    const q = abtastungBei(strecke, s);
    if (q.art === 'tunnel' || q.art === 'bruecke' || q.art === 'kante') continue;
    const seite = r() < 0.5 ? -1 : 1;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 5 + r() * 8));
    if (r() < 0.8) stelle('tanne', o.x, o.z, 5 + r() * 4, 1.5, r() * 360, 3.5);
    else stelle('schneemann', o.x, o.z, 2.2, 0.9, zu(seite * o.tz, -seite * o.tx), 3.5);
  }
  return plan;
}

export function Marktwelt({ strecke, rennen }: { strecke: Strecke; mitte: [number, number]; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const burg = useModelle(WUENSCHE_BURG, '/kart');
  const markt = useModelle(WUENSCHE_MARKT, '/kart/markt');
  const modelle = useMemo((): Record<string, Object3D> => ({ ...ohneHd(burg.modelle), ...ohneHd(markt.modelle) }), [burg.modelle, markt.modelle]);
  const plan = useMemo(() => {
    if (!burg.fertig || !markt.fertig) return null;
    const fuss: Partial<Record<Modell, Fuss>> = {};
    for (const m of [...BURG, ...MARKT]) {
      const o = modelle[m];
      if (o) fuss[m] = miss(o);
    }
    return aufstellung(strecke, fuss);
  }, [burg.fertig, markt.fertig, modelle, strecke]);
  return (
    <group>
      <Boden strecke={strecke} />
      <Eis />
      <Lebkuchenhaus />
      <Stadttor strecke={strecke} />
      <Pyramide modelle={modelle} />
      <Lichterketten strecke={strecke} />
      <Schneefall />
      {plan &&
        Object.entries(plan).map(([name, teile]) => {
          const modell = modelle[name];
          if (!modell || !teile || teile.length === 0) return null;
          const fern = MIT_FERN.has(name) ? modelle[`${name}_fern`] : undefined;
          return <Kachelschar key={name} name={name} modell={modell} fern={fern} teile={teile} sicht={QUALITAET.sicht} schatten={QUALITAET.alleSchatten || !OHNE_SCHATTEN.has(name)} />;
        })}
      {plan?.laterne && <Laternenlicht teile={plan.laterne} strecke={strecke} rennen={rennen} hell={0.5} />}
    </group>
  );
}
