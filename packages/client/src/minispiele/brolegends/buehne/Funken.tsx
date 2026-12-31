/**
 * BroLegends, Bühne: zeichnet den Vorrat aus buehne/vorrat.ts — Teilchen als Bildtafeln, die immer zur Kamera
 * schauen, Bodenzeichen als gemalte Scheiben und Blitze als gezackte Ketten.
 *
 * Je Teilchenart ein einziger Zeichenaufruf: Ort, Größe, Drehung, Farbe und Deckkraft stehen je Teilchen in
 * einem Feld, den Rest rechnet die Grafikkarte.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, DynamicDrawUsage, type Group, InstancedBufferAttribute, InstancedBufferGeometry, type InstancedMesh, type Mesh, type MeshBasicMaterial, NormalBlending, Object3D, PlaneGeometry, ShaderMaterial } from 'three';

import { type Welt, einheit } from '../kern/welt';
import { BLITZE_MAX, TEILCHENARTEN, TEILCHEN_MAX, type Teilchenart, ZEICHEN_MAX, blitze, bodenzeichen, funkenSchritt, leereFunken, vorrat } from './vorrat';
import { BOGEN } from './effektbilder';
import { zauberbild } from './zauberbilder';

type WeltRef = React.RefObject<Welt>;

const SCHATTIERER_ECKE = /* glsl */ `
  attribute vec3 aOrt;
  attribute vec4 aForm;
  attribute vec3 aFarbe;
  uniform float teile;
  varying vec2 vUv;
  varying vec4 vFarbe;
  void main() {
    // Ein Bogen aus teile × teile Feldern, zeilenweise von links oben; aForm.w ist die Nummer des Felds. Ein
    // einzelnes Bild ist ein Bogen mit einem Feld.
    vUv = (vec2(mod(aForm.w, teile), teile - 1.0 - floor(aForm.w / teile)) + uv) / teile;
    vFarbe = vec4(aFarbe, aForm.z);
    float c = cos(aForm.y);
    float s = sin(aForm.y);
    vec2 p = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * aForm.x;
    vec4 mv = modelViewMatrix * vec4(aOrt, 1.0);
    mv.xy += p;
    gl_Position = projectionMatrix * mv;
  }
`;

const SCHATTIERER_FLAECHE = /* glsl */ `
  uniform sampler2D bild;
  varying vec2 vUv;
  varying vec4 vFarbe;
  void main() {
    vec4 t = texture2D(bild, vUv);
    gl_FragColor = vec4(t.rgb * vFarbe.rgb, t.a * vFarbe.a);
    if (gl_FragColor.a < 0.01) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Farben als Zahl → lineare Anteile; jede Farbe wird nur einmal umgerechnet. */
const farblager = new Map<number, readonly [number, number, number]>();
const hilf = new Color();
function anteile(hex: number): readonly [number, number, number] {
  let f = farblager.get(hex);
  if (!f) {
    hilf.setHex(hex);
    f = [hilf.r, hilf.g, hilf.b];
    farblager.set(hex, f);
  }
  return f;
}

function Wolke({ art }: { art: Teilchenart }): React.JSX.Element {
  const max = TEILCHEN_MAX[art];
  const teile = useMemo(() => {
    const flaeche = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = flaeche.index;
    geo.setAttribute('position', flaeche.getAttribute('position'));
    geo.setAttribute('uv', flaeche.getAttribute('uv'));
    const ort = new InstancedBufferAttribute(new Float32Array(max * 3), 3);
    const form = new InstancedBufferAttribute(new Float32Array(max * 4), 4);
    const farbe = new InstancedBufferAttribute(new Float32Array(max * 3), 3);
    for (const a of [ort, form, farbe]) a.setUsage(DynamicDrawUsage);
    geo.setAttribute('aOrt', ort);
    geo.setAttribute('aForm', form);
    geo.setAttribute('aFarbe', farbe);
    geo.instanceCount = 0;
    // Die gemalten Funken liegen als Bogen vor und leuchten: additiv gemischt, die Farbe steckt im Bild.
    const gemalt = art === 'gemalt';
    const mat = new ShaderMaterial({
      uniforms: { bild: { value: zauberbild(art) }, teile: { value: gemalt ? BOGEN.funken.teile : 1 } },
      vertexShader: SCHATTIERER_ECKE,
      fragmentShader: SCHATTIERER_FLAECHE,
      transparent: true,
      depthWrite: false,
      blending: gemalt ? AdditiveBlending : NormalBlending,
    });
    return { geo, mat, ort, form, farbe };
  }, [art, max]);
  useEffect(
    () => () => {
      teile.geo.dispose();
      teile.mat.dispose();
    },
    [teile],
  );
  useFrame(() => {
    const liste = vorrat[art];
    const n = Math.min(liste.length, max);
    const o = teile.ort.array as Float32Array;
    const f = teile.form.array as Float32Array;
    const c = teile.farbe.array as Float32Array;
    for (let i = 0; i < n; i += 1) {
      const t = liste[i]!;
      const k = t.alter / t.leben;
      o[i * 3] = t.x;
      o[i * 3 + 1] = t.y;
      o[i * 3 + 2] = t.z;
      f[i * 4] = t.g0 + (t.g1 - t.g0) * k;
      f[i * 4 + 1] = t.dreh;
      // Kurz einblenden, lange ausblenden.
      f[i * 4 + 2] = t.deck * Math.min(1, k / 0.08, (1 - k) / 0.5);
      f[i * 4 + 3] = t.feld;
      const a = anteile(t.f0);
      if (t.f1 === t.f0) {
        c[i * 3] = a[0];
        c[i * 3 + 1] = a[1];
        c[i * 3 + 2] = a[2];
      } else {
        const b = anteile(t.f1);
        c[i * 3] = a[0] + (b[0] - a[0]) * k;
        c[i * 3 + 1] = a[1] + (b[1] - a[1]) * k;
        c[i * 3 + 2] = a[2] + (b[2] - a[2]) * k;
      }
    }
    teile.geo.instanceCount = n;
    teile.ort.needsUpdate = true;
    teile.form.needsUpdate = true;
    teile.farbe.needsUpdate = true;
  });
  return <mesh geometry={teile.geo} material={teile.mat} frustumCulled={false} renderOrder={7} />;
}

/** Bodenzeichen: gemalte Scheiben, die wachsen, sich drehen und verblassen. */
function Scheiben({ welt }: { welt: WeltRef }): React.JSX.Element {
  const netze = useRef<(Mesh | null)[]>([]);
  const start = useMemo(() => zauberbild('stossring'), []);
  useFrame(() => {
    for (let i = 0; i < ZEICHEN_MAX; i += 1) {
      const m = netze.current[i];
      if (!m) continue;
      const z = bodenzeichen[i];
      m.visible = !!z;
      if (!z) continue;
      const k = z.alter / z.dauer;
      const weg = z.stoss ? 1 - (1 - k) * (1 - k) * (1 - k) : k;
      const r = z.r0 + (z.r1 - z.r0) * weg;
      let x = z.x;
      let zz = z.z;
      if (z.folgt >= 0) {
        const e = einheit(welt.current, z.folgt);
        if (e && !e.tot) {
          x = z.x = e.x;
          zz = z.z = e.z;
        }
      }
      // Jede Scheibe ein Haar höher als die vorige: sonst flimmern zwei übereinander.
      m.position.set(x, z.y + i * 0.004, zz);
      m.rotation.set(-Math.PI / 2, 0, z.dreh);
      m.scale.setScalar(r * 2);
      const mat = m.material as MeshBasicMaterial;
      const bild = zauberbild(z.bild);
      if (mat.map !== bild) mat.map = bild;
      mat.color.setHex(z.farbe);
      mat.opacity = z.deck * Math.min(1, k / Math.max(0.001, z.ein), (1 - k) / 0.45);
    }
  });
  return (
    <>
      {Array.from({ length: ZEICHEN_MAX }, (_, i) => (
        <mesh
          key={i}
          visible={false}
          renderOrder={5}
          ref={(m) => {
            netze.current[i] = m;
          }}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={start} transparent depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

const GLIEDER_MAX = BLITZE_MAX * 10;
const stelle = new Object3D();
const farbe = new Color();

/** Fester Zufall aus zwei Zahlen: Der Blitz zuckt alle paar Bilder neu, aber nicht in jedem. */
function wuerfel(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s) - 0.5;
}

/** Blitze: ein farbiger Schein und darin ein weißer Kern, beide aus kurzen Balken von Knick zu Knick. */
function Zacken(): React.JSX.Element {
  const schein = useRef<InstancedMesh>(null);
  const kern = useRef<InstancedMesh>(null);
  useFrame(() => {
    const s = schein.current;
    const k = kern.current;
    if (!s || !k) return;
    let n = 0;
    for (let bi = 0; bi < blitze.length; bi += 1) {
      const b = blitze[bi]!;
      const t = b.alter / b.dauer;
      const takt = Math.floor(b.alter / 0.045) + bi * 17 + Math.floor(b.x0 * 3);
      const dick = b.dick * Math.sqrt(1 - t) * (0.75 + Math.abs(wuerfel(takt, 3)) * 0.6);
      let px = b.x0;
      let py = b.y0;
      let pz = b.z0;
      for (let g = 1; g <= b.glieder && n < GLIEDER_MAX; g += 1) {
        const a = g / b.glieder;
        // Anfang und Ende stehen fest, dazwischen schlägt der Blitz aus.
        const aus = g === b.glieder ? 0 : b.zittern;
        const nx = b.x0 + (b.x1 - b.x0) * a + wuerfel(takt, g) * aus * 2;
        const ny = Math.max(0.15, b.y0 + (b.y1 - b.y0) * a + wuerfel(takt, g + 40) * aus);
        const nz = b.z0 + (b.z1 - b.z0) * a + wuerfel(takt, g + 80) * aus * 2;
        const lang = Math.hypot(nx - px, ny - py, nz - pz);
        stelle.position.set((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2);
        stelle.lookAt(nx, ny, nz);
        stelle.scale.set(dick * 2.6, dick * 2.6, lang + dick);
        stelle.updateMatrix();
        s.setMatrixAt(n, stelle.matrix);
        s.setColorAt(n, farbe.setHex(b.farbe));
        stelle.scale.set(dick, dick, lang + dick * 0.5);
        stelle.updateMatrix();
        k.setMatrixAt(n, stelle.matrix);
        n += 1;
        px = nx;
        py = ny;
        pz = nz;
      }
    }
    s.count = n;
    k.count = n;
    s.instanceMatrix.needsUpdate = true;
    k.instanceMatrix.needsUpdate = true;
    if (s.instanceColor) s.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={schein} args={[undefined, undefined, GLIEDER_MAX]} frustumCulled={false} renderOrder={6}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial transparent opacity={0.55} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={kern} args={[undefined, undefined, GLIEDER_MAX]} frustumCulled={false} renderOrder={7}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" />
      </instancedMesh>
    </>
  );
}

/** Alles aus dem Vorrat zeichnen. Rechnet ihn auch weiter — einmal je Bild, vor dem Zeichnen. */
export function Funken({ welt }: { welt: WeltRef }): React.JSX.Element {
  const gruppe = useRef<Group>(null);
  useEffect(() => {
    leereFunken();
    return leereFunken;
  }, []);
  // Vorrang −1: erst weiterrechnen, dann lesen die Wolken den frischen Stand.
  useFrame((_, dt) => funkenSchritt(Math.min(dt, 0.05)), -1);
  return (
    <group ref={gruppe}>
      <Scheiben welt={welt} />
      <Zacken />
      {TEILCHENARTEN.map((art) => (
        <Wolke key={art} art={art} />
      ))}
    </group>
  );
}
