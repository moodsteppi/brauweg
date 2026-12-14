/**
 * BroLegends, Bühne: die Eistürme (Tom, 14.12.2026: „richtig geile Tower … richtig epische Ice-Tower").
 *
 * Ein Turm von unten nach oben: ein bereifter Felssockel mit Schneehaube, um ihn ein Runenband in Teamfarbe und
 * ein Kranz aus Eisspitzen im Boden; darauf eine gedrehte, sechskantige Eissäule mit angewachsenen Kristallen und
 * drei leuchtenden Adern in Teamfarbe;
 * oben eine Krone aus fünf Eisdornen, die den leuchtenden Kern in Teamfarbe hält; über dem Kern schwebt eine
 * Spitze, um ihn kreisen vier Splitter. Schießt der Turm, pulsiert der Kern und die Krone spreizt sich. Fällt er,
 * bleibt ein geborstener Stumpf mit erloschenem Kern, Krone und Splitter fliegen auseinander und liegen im Schnee.
 *
 * Alles gezeichnet, nichts geladen, und für das Handy gebaut: Jedes Teil ist ein Instanznetz über alle acht Türme
 * (zehn Zeichenaufrufe für alle zusammen), die Formen werden einmal gerechnet, Farben stecken in den Ecken.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  DodecahedronGeometry,
  Float32BufferAttribute,
  type InstancedMesh,
  Matrix4,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { Turm, Welt } from '../kern/welt';
import { TEAMFARBE } from '../zielhilfe';

type WeltRef = React.RefObject<Welt>;

/** Wie hoch der Kern schwebt — die Frostbolzen des Turms kommen von dort (`frostHoehe`). */
export const KERN_Y = 6.05;
/** Bis hier reicht der Turm mit seiner Spitze; der Lebensbalken hängt knapp darüber. */
export const TURM_HOEHE = 8.5;

/**
 * Wie hoch ein Frostbolzen fliegt: am Turm auf Höhe des Kerns, dann im Bogen hinab zum Ziel. Rechnet nur mit dem
 * nächsten Turm des eigenen Teams — die Bühne kennt beim Gast nicht, wer geschossen hat.
 */
export function frostHoehe(w: Welt, team: number, x: number, z: number): number {
  let d = Infinity;
  for (const t of w.tuerme) if (t.team === team) d = Math.min(d, Math.hypot(t.x - x, t.z - z));
  const rest = Math.max(0, 1 - d / 10);
  return 1.3 + (KERN_Y - 1.3) * rest * rest;
}

// ---------------------------------------------------------------------------
// Formen: einmal gerechnet, mit Farbe in den Ecken
// ---------------------------------------------------------------------------

/** Fester „Zufall“ — jeder Turm sieht bei jedem Start gleich aus. */
function rausch(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Dreiecke aus Ecken und Eckfarben; jedes Dreieck bekommt seine eigene Normale (kantig wie Eis und Fels). */
function form(dreiecke: readonly (readonly [Vector3, Vector3, Vector3, Color, Color, Color])[]): BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  for (const [a, b, c, fa, fb, fc] of dreiecke) {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    farbe.push(fa.r, fa.g, fa.b, fb.r, fb.g, fb.b, fc.r, fc.g, fc.b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(farbe, 3));
  g.computeVertexNormals();
  return g;
}

interface Ring {
  y: number;
  r: number;
  farbe: Color;
}

/**
 * Ein Körper aus Ringen übereinander (je `ecken` Ecken, jeder Ring um `drall` weiter gedreht), oben mit einer Spitze
 * auf Höhe `spitze`. `zacken` rüttelt die Ecken des obersten Rings auf und ab — so sieht ein Bruch aus.
 */
function saeule(ringe: readonly Ring[], ecken: number, drall: number, spitze: { y: number; farbe: Color }, wackel = 0, zacken = 0, saat = 0): BufferGeometry {
  const punkt = (ri: number, k: number): Vector3 => {
    const ring = ringe[ri]!;
    const w = (k / ecken) * Math.PI * 2 + ri * drall;
    const r = ring.r * (1 + (rausch(saat + ri, k) - 0.5) * wackel);
    const y = ring.y + (ri === ringe.length - 1 && zacken > 0 ? (k % 2 === 0 ? zacken : -zacken * 0.4) * (0.5 + rausch(saat + k, 9)) : 0);
    return new Vector3(Math.cos(w) * r, y, Math.sin(w) * r);
  };
  const tris: [Vector3, Vector3, Vector3, Color, Color, Color][] = [];
  for (let ri = 0; ri < ringe.length - 1; ri += 1) {
    for (let k = 0; k < ecken; k += 1) {
      const a = punkt(ri, k);
      const b = punkt(ri, k + 1);
      const c = punkt(ri + 1, k);
      const d = punkt(ri + 1, k + 1);
      const fu = ringe[ri]!.farbe;
      const fo = ringe[ri + 1]!.farbe;
      tris.push([a, c, b, fu, fo, fu], [b, c, d, fu, fo, fo]);
    }
  }
  const oben = ringe.length - 1;
  const s = new Vector3(0, spitze.y, 0);
  for (let k = 0; k < ecken; k += 1) tris.push([punkt(oben, k), s, punkt(oben, k + 1), ringe[oben]!.farbe, spitze.farbe, ringe[oben]!.farbe]);
  return form(tris);
}

/** Ein Splitter: sechskantige Doppelpyramide, Fuß im Ursprung, 1 hoch, Radius 0,2 — unten tiefblau, oben weiß. */
function splitterForm(saat: number): BufferGeometry {
  const fuss = new Color('#2f6fb8');
  const mitte = new Color('#93dcff');
  const kopf = new Color('#ffffff');
  const ring = Array.from({ length: 6 }, (_, k) => {
    const w = (k / 6) * Math.PI * 2;
    const r = 0.2 * (0.85 + rausch(saat, k) * 0.3);
    return new Vector3(Math.cos(w) * r, 0.28 + (rausch(saat, k + 7) - 0.5) * 0.08, Math.sin(w) * r);
  });
  const unten = new Vector3(0, 0, 0);
  const oben = new Vector3(0, 1, 0);
  const tris: [Vector3, Vector3, Vector3, Color, Color, Color][] = [];
  for (let k = 0; k < 6; k += 1) {
    const a = ring[k]!;
    const b = ring[(k + 1) % 6]!;
    tris.push([unten, a, b, fuss, mitte, mitte], [a, oben, b, mitte, kopf, mitte]);
  }
  return form(tris);
}

/** Eine Form gedreht, gestreckt und versetzt — für Teile, die fest an einer anderen Form hängen. */
function gesetzt(g: BufferGeometry, x: number, y: number, z: number, kipp: number, richtung: number, breit: number, hoch: number): BufferGeometry {
  const o = new Object3D();
  o.position.set(x, y, z);
  // Nach außen kippen: um die Achse quer zur Richtung.
  o.quaternion.setFromAxisAngle(new Vector3(Math.sin(richtung), 0, -Math.cos(richtung)), kipp);
  o.scale.set(breit, hoch, breit);
  o.updateMatrix();
  return g.clone().applyMatrix4(o.matrix);
}

/** Einfarbig: eine fertige Form aus three bekommt ihre Eckfarben, von unten dunkel nach oben hell. */
function eingefaerbt(g: BufferGeometry, unten: Color, oben: Color, y0: number, y1: number): BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  const p = n.getAttribute('position');
  const f: number[] = [];
  const c = new Color();
  for (let i = 0; i < p.count; i += 1) {
    const u = Math.max(0, Math.min(1, (p.getY(i) - y0) / (y1 - y0)));
    c.copy(unten).lerp(oben, u);
    f.push(c.r, c.g, c.b);
  }
  n.setAttribute('color', new Float32BufferAttribute(f, 3));
  n.computeVertexNormals();
  return n;
}

interface Formen {
  sockel: BufferGeometry;
  saeule: BufferGeometry;
  adern: BufferGeometry;
  stumpf: BufferGeometry;
  splitter: BufferGeometry;
  kern: BufferGeometry;
  band: BufferGeometry;
  flaeche: BufferGeometry;
  scheibe: BufferGeometry;
}

function baueFormen(): Formen {
  const fels = [new Color('#34485c'), new Color('#5a6f86'), new Color('#7d92a8')] as const;
  const schnee = new Color('#eef6ff');
  // Der Sockel: ein grober Felsklotz, oben eine Schneehaube; am Fuß ein paar Brocken.
  const klotz = saeule(
    [
      { y: -0.05, r: 2.3, farbe: fels[0] },
      { y: 0.5, r: 2.2, farbe: fels[1] },
      { y: 0.95, r: 1.86, farbe: fels[2] },
      { y: 1.12, r: 1.72, farbe: schnee },
    ],
    10,
    0.12,
    { y: 1.2, farbe: schnee },
    0.12,
  );
  const brocken = [0.4, 2.3, 4.4].map((w, i) => {
    const b = eingefaerbt(new DodecahedronGeometry(0.5 + i * 0.08, 0), fels[0], schnee, -0.4, 0.55);
    const o = new Object3D();
    o.position.set(Math.cos(w) * 2.35, 0.12, Math.sin(w) * 2.35);
    o.rotation.set(i, i * 2, 0);
    o.scale.set(1.2, 0.8, 1);
    o.updateMatrix();
    return b.applyMatrix4(o.matrix);
  });
  const sockel = mergeGeometries([klotz, ...brocken])!;

  // Die Säule: sechskantig, gedreht, nach oben schlanker und heller; an ihrem Fuß drei angewachsene Kristalle.
  const eis = [new Color('#22599c'), new Color('#4f9fe0'), new Color('#a6e4ff'), new Color('#e9fbff')] as const;
  const schaft = saeule(
    [
      { y: 0.95, r: 0.98, farbe: eis[0] },
      { y: 2.6, r: 0.9, farbe: eis[1] },
      { y: 4.35, r: 0.7, farbe: eis[2] },
    ],
    6,
    0.16,
    { y: 5.15, farbe: eis[3] },
  );
  const anbau = [0.3, 2.4, 4.3].map((w, i) => gesetzt(splitterForm(20 + i), Math.cos(w) * 0.75, 0.95, Math.sin(w) * 0.75, 0.32 + i * 0.06, w, 1.9 + i * 0.2, 2.1 + ((i * 7) % 3) * 0.45));
  const saeuleForm = mergeGeometries([schaft, ...anbau])!;

  // Der Stumpf nach dem Fall: dieselbe Säule, oben abgebrochen, das Eis trüb.
  const trueb = [new Color('#3f6890'), new Color('#7fa6c8'), new Color('#bcd6ea')] as const;
  const stumpf = saeule(
    [
      { y: 0.95, r: 0.98, farbe: trueb[0] },
      { y: 1.9, r: 0.93, farbe: trueb[1] },
      { y: 2.55, r: 0.9, farbe: trueb[2] },
    ],
    6,
    0.16,
    { y: 2.0, farbe: trueb[0] },
    0.08,
    0.55,
    3,
  );

  // Der Kern: ein Doppelkegel, dessen Flächen je nach Lage heller oder dunkler sind — er leuchtet von selbst
  // (kein Licht nötig) und sieht trotzdem geschliffen aus. Die Teamfarbe kommt je Turm dazu.
  const kern = new OctahedronGeometry(0.55, 0).scale(1, 1.45, 1).toNonIndexed();
  kern.computeVertexNormals();
  const nk = kern.getAttribute('normal');
  const licht = new Vector3(0.35, 0.8, 0.45).normalize();
  const kf: number[] = [];
  for (let i = 0; i < nk.count; i += 1) {
    const hell = 0.55 + 0.45 * Math.max(0, nk.getX(i) * licht.x + nk.getY(i) * licht.y + nk.getZ(i) * licht.z);
    kf.push(hell, hell, hell);
  }
  kern.setAttribute('color', new Float32BufferAttribute(kf, 3));

  const band = new TorusGeometry(1, 0.085, 5, 40).rotateX(Math.PI / 2);
  const flaeche = new PlaneGeometry(1, 1);
  const scheibe = new CircleGeometry(0.5, 40).rotateX(-Math.PI / 2);
  return { sockel, saeule: saeuleForm, adern: adernForm(), stumpf, splitter: splitterForm(1), kern, band, flaeche, scheibe };
}

/**
 * Leuchtende Adern in Teamfarbe: drei schmale Bänder an jeder zweiten Kante der Säule, mit ihrem Drall nach oben.
 * Die Ringe sind dieselben wie bei der Säule (`baueFormen`), knapp außen aufgelegt.
 */
function adernForm(): BufferGeometry {
  const ringe = [
    { y: 1.15, r: 0.975 },
    { y: 2.6, r: 0.9 },
    { y: 4.3, r: 0.705 },
  ];
  const weiss = new Color('#ffffff');
  const tris: [Vector3, Vector3, Vector3, Color, Color, Color][] = [];
  for (const k of [0, 2, 4]) {
    const kante = ringe.map((ring, ri) => {
      const w = (k / 6) * Math.PI * 2 + ri * 0.16;
      // Die Ecke liegt auf dem Ring; die Ader liegt ein Stück außen und ist quer zur Kante 0,12 m breit.
      return { p: new Vector3(Math.cos(w) * (ring.r + 0.03), ring.y, Math.sin(w) * (ring.r + 0.03)), q: new Vector3(-Math.sin(w), 0, Math.cos(w)).multiplyScalar(0.06) };
    });
    for (let i = 0; i < kante.length - 1; i += 1) {
      const a = kante[i]!;
      const b = kante[i + 1]!;
      const a1 = a.p.clone().add(a.q);
      const a2 = a.p.clone().sub(a.q);
      const b1 = b.p.clone().add(b.q);
      const b2 = b.p.clone().sub(b.q);
      tris.push([a1, b1, a2, weiss, weiss, weiss], [a2, b1, b2, weiss, weiss, weiss]);
    }
  }
  return form(tris);
}

/** Ein weicher Lichtfleck (für das Leuchten um den Kern und am Boden). */
function glanzBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  v.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** Der Reif um den Turm: Eisblumen, die vom Sockel aus nach außen wachsen. */
function reifBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  const ast = (x: number, y: number, w: number, l: number, dick: number, tiefe: number, saat: number): void => {
    const x1 = x + Math.cos(w) * l;
    const y1 = y + Math.sin(w) * l;
    g.strokeStyle = `rgba(235,250,255,${0.35 + tiefe * 0.2})`;
    g.lineWidth = dick;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x1, y1);
    g.stroke();
    if (tiefe <= 0) return;
    for (const s of [-1, 1]) ast(x + Math.cos(w) * l * 0.55, y + Math.sin(w) * l * 0.55, w + s * (0.6 + rausch(saat, s) * 0.3), l * 0.45, dick * 0.65, tiefe - 1, saat * 3 + s);
  };
  for (let i = 0; i < 26; i += 1) {
    const w = (i / 26) * Math.PI * 2 + rausch(i, 2) * 0.15;
    const r0 = 52 + rausch(i, 3) * 6;
    ast(128 + Math.cos(w) * r0, 128 + Math.sin(w) * r0, w + (rausch(i, 4) - 0.5) * 0.3, 32 + rausch(i, 5) * 34, 3.2, 2, i + 1);
  }
  // Ein heller Saum innen am Sockel und ein Hauch Raureif darüber.
  const v = g.createRadialGradient(128, 128, 50, 128, 128, 128);
  v.addColorStop(0, 'rgba(230,248,255,0.65)');
  v.addColorStop(0.35, 'rgba(210,240,255,0.22)');
  v.addColorStop(1, 'rgba(210,240,255,0)');
  g.fillStyle = v;
  g.beginPath();
  g.arc(128, 128, 128, 0, Math.PI * 2);
  g.arc(128, 128, 50, 0, Math.PI * 2, true);
  g.fill();
  return new CanvasTexture(c);
}

// ---------------------------------------------------------------------------
// Die Splitter eines Turms: wo sie stehen, wenn er steht — und wo sie liegen, wenn er fällt
// ---------------------------------------------------------------------------

const KRONE = 5;
const KREISER = 4;
const ANSATZ = 3;
const SPIESSE = 9;
/** Krone, Spitze, Kreiser: Das fliegt beim Fall davon. Ansatz und Spieße bleiben stehen. */
const FLIEGT = KRONE + 1 + KREISER;
const JE_TURM = FLIEGT + ANSATZ + SPIESSE;

interface Lage {
  pos: Vector3;
  rot: Quaternion;
  gross: Vector3;
}

const OBEN = new Vector3(0, 1, 0);
const achse = new Vector3();
const hilf = new Quaternion();

/** Eine Lage: Fuß bei (x, y, z), um `kipp` nach außen in Richtung `w` geneigt, um sich selbst gedreht. */
function lage(ziel: Lage, x: number, y: number, z: number, w: number, kipp: number, eigen: number, breit: number, hoch: number): Lage {
  ziel.pos.set(x, y, z);
  ziel.rot.setFromAxisAngle(achse.set(Math.sin(w), 0, -Math.cos(w)), kipp).multiply(hilf.setFromAxisAngle(OBEN, eigen));
  ziel.gross.set(breit, hoch, breit);
  return ziel;
}

const neueLage = (): Lage => ({ pos: new Vector3(), rot: new Quaternion(), gross: new Vector3() });

/** Wo ein Splitter nach dem Fall liegt: flach im Schnee rund um den Sockel, je Turm anders verstreut. */
function liegend(ziel: Lage, turm: number, j: number, breit: number, hoch: number): Lage {
  const w = rausch(turm, j + 40) * Math.PI * 2;
  const r = 2.6 + rausch(turm, j + 50) * 2.4;
  lage(ziel, Math.cos(w) * r, 0.12, Math.sin(w) * r, w + 0.6, 1.35 + rausch(turm, j + 60) * 0.3, rausch(turm, j + 70) * 6, breit * 0.9, hoch * 0.75);
  return ziel;
}

// ---------------------------------------------------------------------------
// Die Türme
// ---------------------------------------------------------------------------

const stelle = new Object3D();
const m4 = new Matrix4();
const farbe = new Color();
const WEISS = new Color('#ffffff');
const ERLOSCHEN = new Color('#3a4856');
const TRUEB = new Color('#a9bccd');
const lageA = neueLage();
const lageB = neueLage();
const nullMatrix = new Matrix4().makeScale(0, 0, 0);

/** So lange fliegen die Splitter, wenn ein Turm fällt (die Funken dazu kommen aus Zauber.tsx). */
const FALL_DAUER = 0.75;

export function Eistuerme({ welt }: { welt: WeltRef }): React.JSX.Element {
  const kamera = useThree((s) => s.camera);
  const formen = useMemo(baueFormen, []);
  const glanz = useMemo(glanzBild, []);
  const reif = useMemo(reifBild, []);
  useEffect(
    () => () => {
      for (const g of Object.values(formen)) (g as BufferGeometry).dispose();
      glanz.dispose();
      reif.dispose();
    },
    [formen, glanz, reif],
  );
  const anzahl = welt.current.tuerme.length;
  const sockel = useRef<InstancedMesh>(null);
  const saeulen = useRef<InstancedMesh>(null);
  const stuempfe = useRef<InstancedMesh>(null);
  const splitter = useRef<InstancedMesh>(null);
  const kerne = useRef<InstancedMesh>(null);
  const adern = useRef<InstancedMesh>(null);
  const baender = useRef<InstancedMesh>(null);
  const leuchten = useRef<InstancedMesh>(null);
  const bodenglanz = useRef<InstancedMesh>(null);
  const reifringe = useRef<InstancedMesh>(null);
  /** Wann ein Turm gefallen ist (Uhr der Bühne); −1: war schon gefallen, als die Bühne kam — dann ohne Flug. */
  const fall = useRef<(number | undefined)[]>([]);

  // Was sich nie bewegt, einmal setzen: Sockel und Reif drehen sich je Turm anders, damit nicht alle gleich aussehen.
  useEffect(() => {
    const w = welt.current;
    w.tuerme.forEach((t, i) => {
      const dreh = rausch(t.id, 1) * Math.PI * 2;
      stelle.position.set(t.x, 0, t.z);
      stelle.rotation.set(0, dreh, 0);
      stelle.scale.setScalar(1);
      stelle.updateMatrix();
      sockel.current?.setMatrixAt(i, stelle.matrix);
      stelle.position.y = 0.06;
      stelle.scale.set(7.6, 1, 7.6);
      stelle.rotation.set(-Math.PI / 2, 0, dreh);
      stelle.updateMatrix();
      reifringe.current?.setMatrixAt(i, stelle.matrix);
      farbe.set(TEAMFARBE[t.team as 0 | 1]);
      bodenglanz.current?.setColorAt(i, farbe);
      leuchten.current?.setColorAt(i, farbe);
      saeulen.current?.setColorAt(i, farbe.lerp(WEISS, 0.82));
    });
    for (const m of [sockel.current, reifringe.current]) if (m) m.instanceMatrix.needsUpdate = true;
    for (const m of [bodenglanz.current, leuchten.current, saeulen.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, [welt, formen]);

  useFrame((s) => {
    const w = welt.current;
    const jetzt = s.clock.elapsedTime;
    const sp = splitter.current;
    const ke = kerne.current;
    const ba = baender.current;
    const le = leuchten.current;
    const bo = bodenglanz.current;
    const sa = saeulen.current;
    const st = stuempfe.current;
    const re = reifringe.current;
    const ad = adern.current;
    if (!sp || !ke || !ba || !le || !bo || !sa || !st || !re || !ad) return;
    w.tuerme.forEach((t: Turm, i) => {
      const dreh = rausch(t.id, 1) * Math.PI * 2;
      const team = TEAMFARBE[t.team as 0 | 1];
      // Schuss: Der Kern pulsiert, die Krone spreizt sich; ein Treffer lässt den Turm kurz zittern.
      const puls = t.schlag > 0 ? Math.min(1, t.schlag / 0.25) : 0;
      const zittern = t.treffer > 0 ? Math.sin(jetzt * 70) * 0.04 : 0;
      if (!t.tot) fall.current[i] = undefined;
      else if (fall.current[i] === undefined) fall.current[i] = jetzt < 0.5 ? -1 : jetzt;
      const ab = fall.current[i];
      const flug = ab === undefined ? 0 : ab < 0 ? 1 : Math.min(1, (jetzt - ab) / FALL_DAUER);
      const atem = Math.sin(jetzt * 1.7 + t.id);

      // Säule oder Stumpf.
      stelle.position.set(t.x + zittern, 0, t.z);
      stelle.rotation.set(0, dreh, 0);
      stelle.scale.setScalar(1);
      stelle.updateMatrix();
      sa.setMatrixAt(i, t.tot ? nullMatrix : stelle.matrix);
      ad.setMatrixAt(i, t.tot ? nullMatrix : stelle.matrix);
      st.setMatrixAt(i, t.tot ? stelle.matrix : nullMatrix);
      // Die Adern glimmen im Atem des Turms und flammen beim Schuss auf.
      ad.setColorAt(i, farbe.set(team).lerp(WEISS, 0.2 + puls * 0.5).multiplyScalar(0.85 + (atem + 1) * 0.08));

      // Das Runenband: hell in Teamfarbe, beim Schuss fast weiß; erloschen, wenn der Turm fällt.
      stelle.position.set(t.x, 0.72, t.z);
      stelle.rotation.set(0, 0, 0);
      stelle.scale.set(1.98, 1, 1.98);
      stelle.updateMatrix();
      ba.setMatrixAt(i, stelle.matrix);
      ba.setColorAt(i, t.tot ? ERLOSCHEN : farbe.set(team).lerp(WEISS, puls * 0.55).multiplyScalar(0.9 + (atem + 1) * 0.05));

      // Der Kern: schwebt, dreht sich, pulsiert. Nach dem Fall liegt er dunkel auf dem Stumpf.
      if (t.tot) {
        stelle.position.set(t.x + 0.25, 2.55, t.z - 0.2);
        stelle.rotation.set(0.9, dreh, 0.4);
        stelle.scale.setScalar(0.7);
      } else {
        stelle.position.set(t.x + zittern, KERN_Y + Math.sin(jetzt * 1.3 + t.id) * 0.12, t.z);
        stelle.rotation.set(0, jetzt * 0.9 + dreh, 0);
        stelle.scale.setScalar(1 + puls * 0.45 + atem * 0.04);
      }
      stelle.updateMatrix();
      ke.setMatrixAt(i, stelle.matrix);
      ke.setColorAt(i, t.tot ? ERLOSCHEN : farbe.set(team).lerp(WEISS, puls * 0.5));

      // Leuchten um den Kern (zeigt immer zur Kamera) und Glanz am Boden — beides aus, wenn er fällt.
      if (t.tot) le.setMatrixAt(i, nullMatrix);
      else {
        stelle.position.set(t.x, KERN_Y, t.z);
        stelle.quaternion.copy(kamera.quaternion);
        stelle.scale.setScalar(3.6 * (1 + puls * 0.8 + atem * 0.06));
        stelle.updateMatrix();
        le.setMatrixAt(i, stelle.matrix);
        stelle.rotation.set(0, 0, 0);
      }
      stelle.position.set(t.x, 0.07, t.z);
      stelle.rotation.set(0, 0, 0);
      stelle.scale.setScalar(t.tot ? 0 : 7.2 * (1 + puls * 0.25));
      stelle.updateMatrix();
      bo.setMatrixAt(i, stelle.matrix);

      // Der Reif dreht sich langsam — als würde der Frost weiterwachsen.
      stelle.position.set(t.x, 0.06, t.z);
      stelle.rotation.set(-Math.PI / 2, 0, dreh + jetzt * 0.05);
      stelle.scale.set(t.tot ? 6.2 : 7.6, t.tot ? 6.2 : 7.6, 1);
      stelle.updateMatrix();
      re.setMatrixAt(i, stelle.matrix);

      // Die Splitter.
      let n = i * JE_TURM;
      // Krone, Spitze und Kreiser tragen einen Hauch der Teamfarbe; nach dem Fall sind sie trüb.
      const toenung = t.tot ? TRUEB : farbe.set(team).lerp(WEISS, 0.62 - puls * 0.2);
      const setze = (l: Lage, getoent = false): void => {
        m4.compose(l.pos.set(l.pos.x + t.x, l.pos.y, l.pos.z + t.z), l.rot, l.gross);
        sp.setMatrixAt(n, m4);
        sp.setColorAt(n, getoent ? toenung : WEISS);
        n += 1;
      };
      /** Stehend (a) oder im Flug hin zu liegend (b): ein Bogen nach oben und außen, dann in den Schnee. */
      const fliegt = (a: Lage, j: number): void => {
        if (!t.tot) return setze(a, true);
        const b = liegend(lageB, t.id, j, a.gross.x, a.gross.y);
        if (flug >= 1) return setze(b, true);
        const u = 1 - (1 - flug) * (1 - flug);
        a.pos.lerp(b.pos, u);
        a.pos.y += Math.sin(flug * Math.PI) * (2.2 + rausch(t.id, j) * 1.5);
        a.rot.slerp(b.rot, u);
        a.gross.lerp(b.gross, u);
        setze(a, true);
      };
      const spreiz = 0.42 + puls * 0.22 + zittern;
      for (let k = 0; k < KRONE; k += 1) {
        const wk = (k / KRONE) * Math.PI * 2 + dreh;
        fliegt(lage(lageA, Math.cos(wk) * 0.5, 4.75, Math.sin(wk) * 0.5, wk, spreiz + ((k * 3) % 2) * 0.06, wk, 1.6, 2.25 + (k % 2) * 0.25), k);
      }
      fliegt(lage(lageA, 0, 6.95 + Math.sin(jetzt * 1.1 + t.id) * 0.1, 0, 0, 0, jetzt * 0.4 + dreh, 1.9, 1.55), KRONE);
      for (let k = 0; k < KREISER; k += 1) {
        const wk = (k / KREISER) * Math.PI * 2 + jetzt * (0.7 + puls * 2.5) + dreh;
        const r = 1.95 + Math.sin(jetzt * 0.9 + k) * 0.12;
        fliegt(lage(lageA, Math.cos(wk) * r, KERN_Y - 0.35 + Math.sin(jetzt * 1.3 + k * 1.7) * 0.28, Math.sin(wk) * r, wk + Math.PI / 2, 0.5, jetzt + k, 1.05, 0.8), KRONE + 1 + k);
      }
      for (let k = 0; k < ANSATZ; k += 1) {
        const wk = ((k + 0.3) / ANSATZ) * Math.PI * 2 + dreh;
        setze(lage(lageA, Math.cos(wk) * 1.25, 0.95, Math.sin(wk) * 1.25, wk, 0.62, wk, 1.5 + (k % 2) * 0.3, 1.4 + k * 0.25));
      }
      for (let k = 0; k < SPIESSE; k += 1) {
        const wk = (k / SPIESSE) * Math.PI * 2 + rausch(t.id, k + 80) * 0.4 + dreh;
        const r = 2.6 + rausch(t.id, k + 90) * 0.4;
        setze(lage(lageA, Math.cos(wk) * r, -0.08, Math.sin(wk) * r, wk, 0.5 + rausch(t.id, k + 95) * 0.25, wk * 3, 1.2 + rausch(t.id, k + 99) * 0.5, 0.6 + rausch(t.id, k + 85) * 0.55));
      }
    });
    for (const m of [sp, ke, ba, le, bo, sa, st, re, ad]) m.instanceMatrix.needsUpdate = true;
    for (const m of [ke, ba, ad, sp]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={reifringe} args={[formen.flaeche, undefined, anzahl]} frustumCulled={false} renderOrder={1}>
        <meshBasicMaterial map={reif} transparent depthWrite={false} color="#e6f8ff" />
      </instancedMesh>
      <instancedMesh ref={bodenglanz} args={[formen.scheibe, undefined, anzahl]} frustumCulled={false} renderOrder={2}>
        <meshBasicMaterial map={glanz} transparent opacity={0.55} blending={AdditiveBlending} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={sockel} args={[formen.sockel, undefined, anzahl]} frustumCulled={false}>
        <meshStandardMaterial vertexColors flatShading roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={baender} args={[formen.band, undefined, anzahl]} frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* Eis: eigenes leichtes Leuchten, damit es auch auf der Schattenseite nach Eis aussieht und nicht nach Glas. */}
      <instancedMesh ref={saeulen} args={[formen.saeule, undefined, anzahl]} frustumCulled={false}>
        <meshStandardMaterial vertexColors flatShading roughness={0.12} metalness={0.1} emissive="#1d5fa8" emissiveIntensity={0.45} />
      </instancedMesh>
      <instancedMesh ref={stuempfe} args={[formen.stumpf, undefined, anzahl]} frustumCulled={false}>
        <meshStandardMaterial vertexColors flatShading roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={splitter} args={[formen.splitter, undefined, anzahl * JE_TURM]} frustumCulled={false}>
        <meshStandardMaterial vertexColors flatShading roughness={0.1} metalness={0.1} emissive="#2a74c4" emissiveIntensity={0.5} />
      </instancedMesh>
      <instancedMesh ref={adern} args={[formen.adern, undefined, anzahl]} frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={kerne} args={[formen.kern, undefined, anzahl]} frustumCulled={false}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={leuchten} args={[formen.flaeche, undefined, anzahl]} frustumCulled={false} renderOrder={5}>
        <meshBasicMaterial map={glanz} transparent opacity={0.45} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  );
}
