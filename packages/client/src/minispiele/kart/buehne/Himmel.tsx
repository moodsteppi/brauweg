/**
 * Himmel und Wolken der Kart-Bühne: das Panorama des Golf-Kurses als
 * Zylinder um die Streckenmitte, dazu ein paar gemalte Wolken — im
 * Hochformat sieht man viel Himmel.
 */

import { useEffect, useMemo, useState } from 'react';
import { BackSide, Color, MirroredRepeatWrapping, ShaderMaterial, SRGBColorSpace, type Texture, TextureLoader, Vector3 } from 'three';

import type { Kurs3d } from '../../golf/neu/kurse3d';
import { kursordner, useGemalt } from '../../golf/neu/stoffe';
import { KURS, zufall } from './gemeinsam';

/** Farben des Abendhimmels: Kuppel oben, über dem Horizont, Sonnenschein. */
export interface Abendhimmel {
  oben: string;
  mitte: string;
  horizont: string;
  sonne: string;
  /** Richtung zur Sonne (wird normiert). */
  richtung: [number, number, number];
  /** Abend: Das gemalte Panorama ist mittags gemalt; mit dieser Farbe multipliziert wird es Dämmerung. */
  nacht?: string;
}

/**
 * Himmelskuppel als Verlauf mit Sonnenschein. Das gemalte Golf-Panorama ist
 * mittagsblau; die Kart-Bühne steht in der goldenen Stunde (Grafik-Plan G1).
 * Statt eine Farbfläche darüberzulegen (sah aus wie ein Lachs-Deckel), wird
 * der Himmelsteil des Panoramas in den Verlauf eingefärbt und läuft oben
 * weich in die Kuppel aus.
 */
function Kuppel({ h }: { h: Abendhimmel }): React.JSX.Element {
  const stoff = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          oben: { value: new Color(h.oben) },
          mitte: { value: new Color(h.mitte) },
          horizont: { value: new Color(h.horizont) },
          sonne: { value: new Color(h.sonne) },
          richtung: { value: new Vector3(...h.richtung).normalize() },
        },
        vertexShader: 'varying vec3 vR; void main(){ vR = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `
          uniform vec3 oben; uniform vec3 mitte; uniform vec3 horizont; uniform vec3 sonne; uniform vec3 richtung; varying vec3 vR;
          void main(){
            float y = max(vR.y, 0.0);
            vec3 c = mix(horizont, mitte, smoothstep(0.0, 0.25, y));
            c = mix(c, oben, smoothstep(0.2, 0.75, y));
            float s = max(dot(normalize(vR), richtung), 0.0);
            c += sonne * (pow(s, 6.0) * 0.5 + pow(s, 60.0) * 1.2);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [h],
  );
  useEffect(() => () => stoff.dispose(), [stoff]);
  return (
    <mesh material={stoff} renderOrder={-2}>
      <sphereGeometry args={[480, 32, 16]} />
    </mesh>
  );
}

/** Stoff für einen Panoramastreifen: Himmel oben in den Abendverlauf tönen, oberen Rand ausblenden. */
function panoramaStoff(t: Texture, h: Abendhimmel, toenen: number, meer?: { farbe: string; horizont: number }): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    transparent: true,
    fog: false,
    uniforms: {
      bild: { value: t },
      mitte: { value: new Color(h.mitte) },
      horizont: { value: new Color(h.horizont) },
      toenen: { value: toenen },
      meerFarbe: { value: new Color(meer?.farbe ?? '#000000') },
      meerHorizont: { value: meer ? meer.horizont : -1 },
      nacht: { value: new Color(h.nacht ?? '#ffffff') },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D bild; uniform vec3 mitte; uniform vec3 horizont; uniform float toenen; uniform vec3 meerFarbe; uniform float meerHorizont; uniform vec3 nacht; varying vec2 vUv;
      void main(){
        // Wie bei Golf: jeder Streifen zweimal gespiegelt auf seinem Bogen (MirroredRepeat).
        vec4 t = texture2D(bild, vec2(vUv.x * 2.0, vUv.y));
        float l = dot(t.rgb, vec3(0.2126, 0.7152, 0.0722));
        // Oberes Drittel ist gemalter Himmel: dort Abendfarbe, Wolken bleiben über die Helligkeit sichtbar.
        float himmel = smoothstep(0.5, 0.82, vUv.y);
        vec3 abend = mix(horizont, mitte, smoothstep(0.6, 1.0, vUv.y)) * (0.45 + 0.9 * l);
        vec3 c = mix(t.rgb * mix(vec3(1.0), vec3(1.06, 0.95, 0.86), toenen), abend, himmel * 0.88 * toenen);
        // Gemaltes Meer unter dem Horizont zur Unterkante hin in die Farbe des 3D-Wassers ziehen (Bucht): Dort
        // stößt das echte Meer an das Bild, und jeder Farbsprung stand als harte Wasserkante da (Robin, 07.12.).
        // Ein Teil der Bildhelligkeit bleibt erhalten, damit Glitzer und Wellen nicht ganz verschwinden.
        if (meerHorizont > 0.0) {
          // smoothstep mit vertauschten Grenzen ist in GLSL undefiniert, deshalb 1 − smoothstep.
          float unter = 1.0 - smoothstep(meerHorizont - 0.012, meerHorizont - 0.001, vUv.y);
          vec3 wasser = meerFarbe * (0.85 + 0.3 * l);
          c = mix(c, wasser, unter);
        }
        // Abend: Gelände dunkel und kühl, der getönte Himmelsteil nur halb — dort liegt das Abendrot.
        c *= mix(nacht, mix(nacht, vec3(1.0), 0.5), himmel * toenen);
        gl_FragColor = vec4(c, 1.0 - smoothstep(0.86, 1.0, vUv.y));
      }`,
  });
}

/**
 * `kurs`: wessen Panorama (Vorgabe Burghof). `horizont`: Steht im Bild ein
 * Meereshorizont (Piratenbucht), dann liegt er auf dieser Bildhöhe (0 unten,
 * 1 oben) — der Zylinder wird so gesetzt, dass er auf Augenhöhe liegt und das
 * Meer der Bühne nahtlos in das gemalte übergeht. `toenen`: wie stark der
 * gemalte Himmel in den Abendverlauf gezogen wird (das Bucht-Panorama ist
 * schon abendlich gemalt).
 */
export function Himmel({
  mitte,
  abend,
  panorama = true,
  kurs = KURS,
  horizont,
  toenen = 1,
  radius = 360,
  streifen,
  meer,
}: {
  mitte: [number, number];
  abend: Abendhimmel;
  panorama?: boolean;
  kurs?: Kurs3d;
  horizont?: number;
  toenen?: number;
  /** Abstand des Panoramas zur Mitte. Fährt ein Kart näher als ~40 heran, steht die Windmühle groß neben der Fahrbahn. */
  radius?: number;
  /** Eigene Bildadressen statt der Streifen des Kurses (Bucht: Fischerdorf auf einer Sandinsel statt auf Pfählen). */
  streifen?: readonly string[];
  /** Farbe des 3D-Wassers an der Naht; das gemalte Meer unter `horizont` wird zur Unterkante hin dahin gezogen. */
  meer?: string;
}): React.JSX.Element {
  const [bilder, setBilder] = useState<Texture[]>([]);
  useEffect(() => {
    // Über den Wolken gibt es kein Land am Horizont (Wolkeninsel): nur Kuppel und Wolkenmeer.
    if (!panorama) return;
    let weg = false;
    const geladen: Texture[] = [];
    void Promise.all(
      (streifen ?? kurs.panorama.streifen.map((name) => `${kursordner(kurs.ordner)}/${name}.webp`)).map(
        (url) =>
          new Promise<Texture | null>((fertig) => {
            new TextureLoader().load(url, fertig, undefined, () => fertig(null));
          }),
      ),
    ).then((liste) => {
      for (const t of liste) {
        if (!t) continue;
        t.colorSpace = SRGBColorSpace;
        // Wie bei Golf: jeder Streifen zweimal gespiegelt auf seinem Bogen, keine Naht.
        t.wrapS = MirroredRepeatWrapping;
        geladen.push(t);
      }
      if (weg) geladen.forEach((t) => t.dispose());
      else setBilder(geladen);
    });
    return () => {
      weg = true;
      geladen.forEach((t) => t.dispose());
    };
    // streifen als Schlüssel, nicht als Feld: Ein neu gebautes Feld je Aufruf lüde die Bilder bei jedem Rendern neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panorama, kurs, streifen?.join('|')]);
  const R = radius;
  const teil = (2 * Math.PI) / Math.max(1, bilder.length);
  // Auf ihrem Bogen bleibt das Seitenverhältnis gewahrt. Die Golf-Streifen sind 3378 × 639; gemalte Kart-Panoramen
  // (Bergwerk) sind höher, deshalb aus dem ersten Bild gelesen statt fest.
  const erstes = bilder[0]?.image as { width: number; height: number } | undefined;
  const hoch = (R * teil) / 2 / (erstes ? erstes.width / erstes.height : 3378 / 639);
  const stoffe = useMemo(
    () => bilder.map((t) => panoramaStoff(t, abend, toenen, meer && horizont !== undefined ? { farbe: meer, horizont } : undefined)),
    [bilder, abend, toenen, meer, horizont],
  );
  // Mit Meereshorizont: die Bildzeile `horizont` auf Höhe 3 (etwa Augenhöhe hinter dem Kart).
  const mitteY = horizont === undefined ? hoch / 2 - hoch * 0.12 : 3 - (horizont - 0.5) * hoch;
  useEffect(() => () => stoffe.forEach((m) => m.dispose()), [stoffe]);
  return (
    <group position={[mitte[0], 0, mitte[1]]}>
      <Kuppel h={abend} />
      {stoffe.map((m, nr) => (
        <mesh key={nr} material={m} position={[0, mitteY, 0]} renderOrder={-1}>
          <cylinderGeometry args={[R, R, hoch, 64, 1, true, nr * teil, teil]} />
        </mesh>
      ))}
    </group>
  );
}

/** Ein paar gemalte Wolken über dem Panorama — im Hochformat sieht man viel Himmel. */
export function Wolken({ mitte, tief = false }: { mitte: [number, number]; tief?: boolean }): React.JSX.Element {
  const bild = useGemalt(256, 128, (g) => {
    const ballen: [number, number, number][] = [
      [70, 78, 42],
      [118, 60, 52],
      [170, 76, 44],
      [96, 88, 36],
      [146, 90, 38],
    ];
    for (const [x, y, r] of ballen) {
      const v = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      v.addColorStop(0, 'rgba(255,255,255,0.95)');
      v.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = v;
      g.fillRect(0, 0, 256, 128);
    }
  });
  const lage = useMemo(() => {
    const r = zufall(77);
    const hoch = Array.from({ length: 14 }, (_, i) => {
      const w = (i / 14) * Math.PI * 2 + r() * 0.3;
      const d = 230 + r() * 70;
      return { x: mitte[0] + Math.cos(w) * d, z: mitte[1] + Math.sin(w) * d, y: 70 + r() * 60, g: 70 + r() * 50 };
    });
    if (!tief) return hoch;
    // Wolkeninsel: dazu Wolkenbänke auf Höhe der Inseln und darunter — man fährt zwischen ihnen,
    // nicht unter ihnen. Weiter draußen als die Strecke (sonst fährt man mitten hindurch).
    const tiefe = Array.from({ length: 22 }, (_, i) => {
      const w = (i / 22) * Math.PI * 2 + r() * 0.25;
      // Die Strecke reicht bis gut 300 um ihre Mitte: Darunter fuhr man durch weiße Wände (erste Probe, 06.12.).
      const d = 440 + r() * 180;
      return { x: mitte[0] + Math.cos(w) * d, z: mitte[1] + Math.sin(w) * d, y: -20 + r() * 34, g: 70 + r() * 80 };
    });
    return [...hoch, ...tiefe];
  }, [mitte, tief]);
  return (
    <group>
      {lage.map((l, i) => (
        <sprite key={i} position={[l.x, l.y, l.z]} scale={[l.g, l.g * 0.5, 1]}>
          <spriteMaterial map={bild} transparent depthWrite={false} fog={false} opacity={0.9} />
        </sprite>
      ))}
    </group>
  );
}
