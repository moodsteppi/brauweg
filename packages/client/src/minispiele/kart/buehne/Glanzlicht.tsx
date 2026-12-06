/**
 * PROBE (nicht für staging gedacht): der „Glanz"-Look für das Kartrennen,
 * eingeschaltet mit `?look`. Er zeigt, was Licht und Nachbearbeitung allein
 * bringen, bevor Kart, Fahrer und Strecke neu entstehen (Grafik-Plan,
 * 06.12.2026). Was hier steht, wird nach Robins Zusage sauber in die Bühne
 * übernommen:
 *
 * - Sonne mit echtem Schatten, deren Schattenkasten dem eigenen Kart folgt
 *   (Spiele machen es genauso: ein enger Kasten, statt die ganze Strecke).
 * - Umgebungskarte aus Lichtflächen: Lack und Messing glänzen statt zu
 *   leuchten.
 * - Bläuliches Umgebungslicht, damit Schatten farbig statt grau wirken.
 * - Bloom auf allem, was hell ist (Funken, Boost, Sonne im Lack), und eine
 *   Farbkorrektur mit etwas Sättigung, Kontrast und Vignette.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BackSide,
  BoxGeometry,
  Color,
  type DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Vector2,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import type { Rennen } from '../rennen';

export const LOOK = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('look');

/** Sättigung, Kontrast, warme Lichter, kühle Tiefen, Vignette — ein kleiner Farbkorrektur-Pass. */
const Farbkorrektur = {
  uniforms: { tDiffuse: { value: null }, saett: { value: 1.25 }, kontrast: { value: 1.12 }, vignette: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saett; uniform float kontrast; uniform float vignette; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saett);
      c.rgb = (c.rgb - 0.5) * kontrast + 0.5;
      // Lichter etwas wärmer, Tiefen etwas kühler (goldene Stunde).
      c.rgb += mix(vec3(-0.015, -0.005, 0.03), vec3(0.03, 0.012, -0.02), smoothstep(0.2, 0.8, l));
      float d = distance(vUv, vec2(0.5));
      c.rgb *= 1.0 - vignette * smoothstep(0.45, 0.85, d);
      gl_FragColor = c;
    }`,
};

function Nachbearbeitung(): null {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    // Bloom in halber Auflösung: der größte Spartrick auf dem Handy.
    c.addPass(new UnrealBloomPass(new Vector2(size.width / 2, size.height / 2), 0.55, 0.45, 0.82));
    c.addPass(new OutputPass());
    c.addPass(new ShaderPass(Farbkorrektur));
    return c;
  }, [gl, scene, camera, size.width, size.height]);
  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  // Priorität 1: Ab jetzt zeichnet der Composer, nicht mehr R3F selbst.
  useFrame(() => composer.render(), 1);
  return null;
}

/** Schalter für Schatten: Alles wirft und empfängt — für die Probe genügt das; Modelle kommen später nach. */
function SchattenAn(): null {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const an = (): void =>
      scene.traverse((o: Object3D) => {
        if (!(o instanceof Mesh)) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        // Himmel, Wolken, Glut und Funken (Basic/additiv) bleiben ohne Schatten.
        if (!m) return;
        // Das gemalte Panorama ist schon fertig belichtet — ACES würde es ein zweites Mal verwaschen.
        if (m.type === 'MeshBasicMaterial') {
          m.toneMapped = false;
          return;
        }
        if (m.transparent) return;
        o.castShadow = true;
        o.receiveShadow = true;
      });
    const t = [setTimeout(an, 500), setTimeout(an, 2500), setTimeout(an, 6000)];
    return () => t.forEach(clearTimeout);
  }, [scene]);
  return null;
}

/**
 * Umgebungskarte aus ein paar leuchtenden Flächen, einmal gerendert.
 * drei's `<Environment>` mit Kindern stürzt hier ab („Hooks can only be used
 * within the Canvas"), weil sein Portal eine eigene Fiber-Kopie erwischt —
 * der PMREM-Weg kommt ohne Portal aus und kostet pro Bild nichts.
 */
function Umgebung(): null {
  const { gl, scene } = useThree();
  useEffect(() => {
    const raum = new Scene();
    // Innen ein Himmelsblau — Lack spiegelt so Himmel, Sonne und Wiese.
    raum.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: new Color('#5f86b8'), side: BackSide })));
    const flaeche = (farbe: string, staerke: number, pos: [number, number, number], gr: [number, number]): void => {
      const m = new Mesh(new PlaneGeometry(gr[0], gr[1]), new MeshBasicMaterial({ color: new Color(farbe).multiplyScalar(staerke) }));
      m.position.set(...pos);
      m.lookAt(0, 0, 0);
      raum.add(m);
    };
    flaeche('#ffd9a0', 6, [-12, 8, 10], [14, 8]); // Sonne, warm, schräg
    flaeche('#bcd8ff', 1.6, [0, 19, 0.01], [36, 36]); // Himmel
    flaeche('#6f8f45', 0.8, [0, -19, 0.01], [36, 36]); // Wiese
    flaeche('#ffffff', 3, [14, 6, -12], [5, 5]); // Glanzpunkt
    const pmrem = new PMREMGenerator(gl);
    const rt = pmrem.fromScene(raum, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.7;
    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

export function Glanzlicht({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const sonne = useRef<DirectionalLight>(null);
  const ziel = useMemo(() => new Object3D(), []);
  useFrame(() => {
    const s = sonne.current;
    if (!s) return;
    const k = rennen.current.fahrer[rennen.current.ich]!.kart;
    // Tiefe, warme Sonne von schräg hinten links; der Schattenkasten wandert mit dem Kart.
    s.position.set(k.x - 34, k.y + 30, k.z + 22);
    ziel.position.set(k.x, k.y, k.z);
    ziel.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={ziel} />
      <directionalLight
        ref={sonne}
        color="#ffd08a"
        intensity={2.4}
        target={ziel}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      {/* Kühles Füllicht: Was im Schatten liegt, wird bläulich statt grau. */}
      <ambientLight color="#8fa8ff" intensity={0.22} />
      <hemisphereLight args={['#ffe2b8', '#5d6b45', 0.3]} />
      <Umgebung />
      <SchattenAn />
      <Nachbearbeitung />
    </>
  );
}
