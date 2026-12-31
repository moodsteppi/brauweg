/**
 * Effekte fürs Kartrennen (Grafik-Plan G4, Vorlage
 * `entwuerfe/kartrennen/roh/z3-effekte.png`): Teilchen für Driftfunken,
 * Sterne, Staub, Schnee und Wasser, das Glühen der Hinterräder im Drift, die
 * Schubflamme, Tempolinien und der Kamerastoß.
 *
 * Alle Teilchen laufen über drei Pools mit je EINEM Zeichenaufruf, egal wie
 * viele Karts fahren — fürs iPhone zählt die Zahl der Aufrufe mehr als die
 * der Punkte. Die Pools sind schlichte three-Objekte ohne React: Karts.tsx
 * schreibt jedes Bild hinein, statt für jedes Fünkchen etwas zu rendern.
 */

import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  type Group,
  InstancedMesh,
  MeshBasicMaterial,
  NormalBlending,
  Object3D,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
  BoxGeometry,
  type Texture,
} from 'three';

// ---------------------------------------------------------------------------
// Kamerastoß
// ---------------------------------------------------------------------------

/**
 * Wie stark die Kamera gerade wackelt (0–1). Karts.tsx setzt ihn beim Landen
 * und bei Treffern des eigenen Karts, Kamera.tsx klingt ihn ab. Ein schlichtes
 * Modulobjekt statt Zustand: Er ändert sich jedes Bild, React soll davon
 * nichts merken.
 */
export const kameraStoss = { staerke: 0 };

export function stossen(staerke: number): void {
  kameraStoss.staerke = Math.min(1, Math.max(kameraStoss.staerke, staerke));
}

// ---------------------------------------------------------------------------
// Teilchen
// ---------------------------------------------------------------------------

const PUNKT_VERTEX = /* glsl */ `
attribute vec3 farbe;
attribute float groesse;
attribute float alpha;
uniform float halbeHoehe;
varying vec3 vFarbe;
varying float vAlpha;
void main() {
  vFarbe = farbe;
  vAlpha = alpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // Größe in Weltmetern: so groß wie ein Ball dieses Durchmessers an dieser Stelle.
  gl_PointSize = alpha > 0.0 ? groesse * projectionMatrix[1][1] * halbeHoehe / max(0.1, -mv.z) : 0.0;
}`;

const PUNKT_FRAGMENT = /* glsl */ `
uniform sampler2D karte;
uniform float deckkraft;
varying vec3 vFarbe;
varying float vAlpha;
void main() {
  vec4 t = texture2D(karte, gl_PointCoord);
  gl_FragColor = vec4(vFarbe * t.rgb, t.a * vAlpha * deckkraft);
  if (gl_FragColor.a < 0.01) discard;
}`;

export interface Teilchenpool {
  punkte: Points;
  /** Ein Teilchen setzen; der älteste Platz wird überschrieben, wenn alles voll ist. */
  setze(x: number, y: number, z: number, vx: number, vy: number, vz: number, farbe: Color, groesse: number, leben: number, schwere?: number, wachsen?: number, bremsen?: number): void;
  schritt(dt: number): void;
}

/**
 * Ein Pool aus `anzahl` Punkten mit eigener Farbe, Größe und Ausblendung je
 * Punkt (PointsMaterial kennt nur eine Größe für alle). `additiv` für alles,
 * was leuchtet; sonst normal gemischt für Staub, Schnee und Wasser.
 */
export function baueTeilchenpool(anzahl: number, karte: Texture, additiv: boolean, deckkraft = 1): Teilchenpool {
  const ort = new Float32Array(anzahl * 3);
  const farbe = new Float32Array(anzahl * 3);
  const groesse = new Float32Array(anzahl);
  const alpha = new Float32Array(anzahl);
  const tempo = new Float32Array(anzahl * 3);
  const leben = new Float32Array(anzahl);
  const lebenVoll = new Float32Array(anzahl).fill(1);
  const schwere = new Float32Array(anzahl);
  const wachsen = new Float32Array(anzahl);
  const bremsen = new Float32Array(anzahl);
  const groesse0 = new Float32Array(anzahl);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(ort, 3));
  geo.setAttribute('farbe', new BufferAttribute(farbe, 3));
  geo.setAttribute('groesse', new BufferAttribute(groesse, 1));
  geo.setAttribute('alpha', new BufferAttribute(alpha, 1));
  const stoff = new ShaderMaterial({
    vertexShader: PUNKT_VERTEX,
    fragmentShader: PUNKT_FRAGMENT,
    uniforms: { karte: { value: karte }, halbeHoehe: { value: 400 }, deckkraft: { value: deckkraft } },
    transparent: true,
    depthWrite: false,
    blending: additiv ? AdditiveBlending : NormalBlending,
  });
  const punkte = new Points(geo, stoff);
  // Die Punkte liegen über die ganze Strecke verteilt: Eine Hüllkugel aus dem ersten Bild wäre falsch.
  punkte.frustumCulled = false;
  // Durchsichtiges zuletzt, Staub vor dem Leuchten (das Leuchten addiert sich darüber).
  punkte.renderOrder = additiv ? 3 : 2;
  let naechster = 0;
  let aktiv = 0;
  return {
    punkte,
    setze(x, y, z, vx, vy, vz, f, g, l, sw = 0, wa = 0, br = 0) {
      const p = naechster;
      naechster = (p + 1) % anzahl;
      ort[p * 3] = x;
      ort[p * 3 + 1] = y;
      ort[p * 3 + 2] = z;
      tempo[p * 3] = vx;
      tempo[p * 3 + 1] = vy;
      tempo[p * 3 + 2] = vz;
      farbe[p * 3] = f.r;
      farbe[p * 3 + 1] = f.g;
      farbe[p * 3 + 2] = f.b;
      groesse0[p] = g;
      groesse[p] = g;
      leben[p] = l;
      lebenVoll[p] = l;
      schwere[p] = sw;
      wachsen[p] = wa;
      bremsen[p] = br;
      alpha[p] = 1;
      aktiv = anzahl;
    },
    schritt(dt) {
      // Nichts unterwegs: auch nichts hochladen.
      if (aktiv === 0) return;
      let lebendig = 0;
      for (let p = 0; p < anzahl; p += 1) {
        if (leben[p]! <= 0) {
          alpha[p] = 0;
          continue;
        }
        lebendig += 1;
        leben[p] -= dt;
        const rest = Math.max(0, leben[p]! / lebenVoll[p]!);
        const daempf = Math.exp(-bremsen[p]! * dt);
        tempo[p * 3] *= daempf;
        tempo[p * 3 + 1] = tempo[p * 3 + 1]! * daempf - schwere[p]! * dt;
        tempo[p * 3 + 2] *= daempf;
        ort[p * 3] += tempo[p * 3]! * dt;
        ort[p * 3 + 1] += tempo[p * 3 + 1]! * dt;
        ort[p * 3 + 2] += tempo[p * 3 + 2]! * dt;
        groesse[p] = groesse0[p]! * (1 + wachsen[p]! * (1 - rest));
        // Kurz einblenden, lange ausklingen: Funken sollen nicht wie Pixel aufploppen.
        alpha[p] = Math.min(1, (1 - rest) * 8) * Math.sqrt(rest);
      }
      if (lebendig === 0) aktiv = 0;
      geo.attributes.position!.needsUpdate = true;
      geo.attributes.groesse!.needsUpdate = true;
      geo.attributes.alpha!.needsUpdate = true;
      geo.attributes.farbe!.needsUpdate = true;
    },
  };
}

function leinwand(groesse: number, male: (g: CanvasRenderingContext2D, s: number) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = groesse;
  c.height = groesse;
  const g = c.getContext('2d');
  if (g) male(g, groesse);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Runder Glutpunkt mit hellem Kern. */
function glutKarte(): CanvasTexture {
  return leinwand(64, (g, s) => {
    const v = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    v.addColorStop(0, 'rgba(255,255,255,1)');
    v.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    v.addColorStop(0.6, 'rgba(255,255,255,0.25)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, s, s);
  });
}

/** Fünfzackiger Stern mit weichem Schein, wie auf dem Effektblatt. */
function sternKarte(): CanvasTexture {
  return leinwand(64, (g, s) => {
    const v = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    v.addColorStop(0, 'rgba(255,255,255,0.5)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, s, s);
    g.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? s * 0.42 : s * 0.18;
      const w = -Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(s / 2 + Math.cos(w) * r, s / 2 + Math.sin(w) * r);
    }
    g.closePath();
    g.fillStyle = 'rgba(255,255,255,1)';
    g.fill();
  });
}

/** Weiche Wolke mit etwas Schattierung unten — liest sich als Staub-, Schnee- oder Wasserballen. */
function wolkeKarte(): CanvasTexture {
  return leinwand(64, (g, s) => {
    for (const [x, y, r, a] of [
      [0.5, 0.52, 0.42, 0.9],
      [0.36, 0.44, 0.24, 0.8],
      [0.64, 0.46, 0.22, 0.8],
      [0.5, 0.36, 0.22, 0.8],
    ] as const) {
      const v = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
      v.addColorStop(0, `rgba(255,255,255,${a})`);
      v.addColorStop(0.7, `rgba(240,240,240,${a * 0.6})`);
      v.addColorStop(1, 'rgba(230,230,230,0)');
      g.fillStyle = v;
      g.fillRect(0, 0, s, s);
    }
  });
}

export interface Effektpools {
  glut: Teilchenpool;
  stern: Teilchenpool;
  wolke: Teilchenpool;
  sternKarte: Texture;
}

/** Die drei Pools für alle Karts zusammen. */
export function useEffektpools(): Effektpools {
  const pools = useMemo(() => {
    const sk = sternKarte();
    return { glut: baueTeilchenpool(700, glutKarte(), true), stern: baueTeilchenpool(80, sk, true), // Staub halb durchsichtig: Voll deckend sah er aus wie Wattebäusche auf der Fahrbahn.
      wolke: baueTeilchenpool(260, wolkeKarte(), false, 0.55), sternKarte: sk };
  }, []);
  // Punktgröße hängt an der Bildhöhe in Gerätepixeln; ändert sich die Leinwand, wächst sie mit.
  useFrame(({ gl }) => {
    const h = gl.domElement.height / 2;
    for (const p of [pools.glut, pools.stern, pools.wolke]) (p.punkte.material as ShaderMaterial).uniforms.halbeHoehe!.value = h;
  });
  return pools;
}

// ---------------------------------------------------------------------------
// Schubflamme
// ---------------------------------------------------------------------------

const FLAMME_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FLAMME_FRAGMENT = /* glsl */ `
uniform float zeit;
uniform vec3 kern;
uniform vec3 rand;
uniform float staerke;
varying vec2 vUv;
void main() {
  // Am Kegel läuft uv.y von der breiten Seite an der Öffnung (0) zur Spitze (1).
  float v = vUv.y;
  float zucken = 0.85 + 0.15 * sin(zeit * 47.0 + vUv.x * 18.0) * sin(zeit * 31.0 - v * 9.0);
  float a = pow(1.0 - v, 1.6) * zucken * staerke;
  vec3 f = mix(kern, rand, smoothstep(0.05, 0.7, v));
  gl_FragColor = vec4(f * (1.6 - v), a);
}`;

/** Ein Kegel mit Verlauf vom hellen Kern zum Rand, additiv, flackernd. */
export function flammenStoff(kern: string, rand: string): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: FLAMME_VERTEX,
    fragmentShader: FLAMME_FRAGMENT,
    uniforms: { zeit: { value: 0 }, kern: { value: new Color(kern) }, rand: { value: new Color(rand) }, staerke: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Tempolinien
// ---------------------------------------------------------------------------

const LINIEN = 28;
const hilfe = new Object3D();

/**
 * Weiße Striche, die beim eigenen Schub an der Kamera vorbeiziehen. Sie
 * liegen im Kameraraum parallel zur Blickachse; die Perspektive lässt sie
 * von selbst strahlenförmig aus der Bildmitte laufen. Ein InstancedMesh,
 * also ein Zeichenaufruf.
 */
export function Tempolinien({ an }: { an: { current: number } }): React.JSX.Element {
  const kamera = useThree((s) => s.camera) as PerspectiveCamera;
  const { netz, linien } = useMemo(() => {
    const stoff = new MeshBasicMaterial({ color: '#fff4dc', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false });
    const n = new InstancedMesh(new BoxGeometry(0.018, 0.018, 1), stoff, LINIEN);
    n.frustumCulled = false;
    n.renderOrder = 10;
    const l = Array.from({ length: LINIEN }, () => ({ w: Math.random() * Math.PI * 2, r: 0, z: 0, laenge: 0, tempo: 0 }));
    for (const x of l) neueLinie(x, true);
    return { netz: n, linien: l };
  }, []);
  useFrame((_, dtRoh) => {
    const dt = Math.min(dtRoh, 0.05);
    const st = an.current;
    netz.visible = st > 0.01;
    if (!netz.visible) return;
    (netz.material as MeshBasicMaterial).opacity = st * 0.55;
    netz.position.copy(kamera.position);
    netz.quaternion.copy(kamera.quaternion);
    linien.forEach((x, i) => {
      x.z += x.tempo * dt;
      if (x.z > -0.5) neueLinie(x, false);
      hilfe.position.set(Math.cos(x.w) * x.r, Math.sin(x.w) * x.r * 0.6, x.z);
      hilfe.scale.set(1, 1, x.laenge);
      hilfe.updateMatrix();
      netz.setMatrixAt(i, hilfe.matrix);
    });
    netz.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={netz} />;
}

function neueLinie(x: { w: number; r: number; z: number; laenge: number; tempo: number }, irgendwo: boolean): void {
  // Nicht durch die Bildmitte und nicht unten (dort fährt das eigene Kart), sondern am Rand und oben.
  do x.w = Math.random() * Math.PI * 2;
  while (Math.sin(x.w) < -0.35);
  x.r = 1.3 + Math.random() * 1.6;
  x.z = irgendwo ? -2 - Math.random() * 10 : -9 - Math.random() * 4;
  x.laenge = 1.2 + Math.random() * 1.8;
  x.tempo = 18 + Math.random() * 14;
}

// ---------------------------------------------------------------------------
// Treffer-Sterne
// ---------------------------------------------------------------------------

/** Fünf Sterne, die nach einem Treffer um den Kopf des Fahrers kreisen (vorher drei kleine, kaum zu sehen). */
export function Trefferkranz({ karte, kranz }: { karte: Texture; kranz: (g: Group | null) => void }): React.JSX.Element {
  return (
    <group ref={kranz} position={[-0.3, 2.35, 0]} visible={false} userData={{ ohneGlanz: true }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <sprite key={i} position={[Math.cos((i * Math.PI * 2) / 5) * 0.7, Math.sin(i * 2.1) * 0.08, Math.sin((i * Math.PI * 2) / 5) * 0.7]} scale={0.46}>
          <spriteMaterial map={karte} color="#ffd84a" transparent depthWrite={false} blending={AdditiveBlending} />
        </sprite>
      ))}
    </group>
  );
}
