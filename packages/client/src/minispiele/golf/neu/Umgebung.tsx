/**
 * Die Umgebung der 3D-Bühne: alles, was nicht Bahn ist.
 *
 * Aufgebaut wie ein Diorama (Robin nach der ersten Probe, 28.11.2026: „lieber
 * nähere Sachen und dahinter einfach eine Landschaft"). Von innen nach außen:
 *
 *  1. der **Hofplatz** — Pflaster nur rund um die Bahn, nicht bis zum Horizont;
 *  2. die **Kulisse** — echte 3D-Teile dicht an der Bahn (Schmuck der Bahn);
 *  3. die **Wiese** mit Grasbüscheln und Blumen;
 *  4. ein **gemaltes Panorama** rundherum (Hügel, Felder, Burg, Berge) —
 *     ein Bild auf einem großen Zylinder, viermal gespiegelt aneinander,
 *     damit es ohne Naht schließt;
 *  5. **Himmel** mit Verlauf und ein paar ziehenden Wolken.
 *
 * Bis zur dritten Fassung standen statt des Panoramas einfarbige Halbkugeln
 * als Hügel da. Robin: „grafisch deutlich detailreicher und schöner, sowohl
 * Hintergrund als auch die Burg". Gemalte Ferne trägt mehr Einzelheiten, als
 * sich aus Grundkörpern bauen lässt, und kostet eine Textur. Das Zielbild,
 * auf das hin gebaut wird, liegt im Archiv (`golf-neu/zielbild-tag.png`).
 *
 * Die erste Fassung hatte stattdessen Pflaster bis zum Horizont und eine
 * kahle Ringmauer in 15 Einheiten Abstand — von hinter dem Ball sah man fast
 * nur diese beiden Flächen.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  type Group,
  type InstancedMesh,
  Line,
  LineBasicMaterial,
  MirroredRepeatWrapping,
  Object3D,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  type Sprite,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';

import { Aufstellung, BILDER, Messing, Stoff, useGemalt, weltUV } from './stoffe';

/** Farbe des Dunstes am Horizont; Himmel und Nebel müssen dieselbe haben, sonst sieht man die Kante. */
export const DUNST = '#d4ecf7';
const HIMMEL_OBEN = '#4f9fe3';

/* --------------------------------------------------------------------------
 * Himmel, Hügel, Wolken
 * ----------------------------------------------------------------------- */

function Himmel({ oben }: { oben: string }): React.JSX.Element {
  const uniforms = useMemo(
    () => ({ oben: { value: new Color(HIMMEL_OBEN) }, unten: { value: new Color(DUNST) } }),
    [],
  );
  useEffect(() => {
    uniforms.oben.value.set(oben);
  }, [oben, uniforms]);
  return (
    <mesh scale={190} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        fog={false}
        uniforms={uniforms}
        vertexShader={
          'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
        }
        fragmentShader={
          'uniform vec3 oben; uniform vec3 unten; varying float h; void main(){ float t = smoothstep(0.0, 0.55, h); gl_FragColor = vec4(mix(unten, oben, t), 1.0); }'
        }
      />
    </mesh>
  );
}

/** Halbmesser des Panoramas. */
const PANORAMA_R = 96;
/** Anteil des Bildes von unten, der unter dem Boden verschwindet (die Baumreihe am unteren Bildrand). */
const PANORAMA_VERSENKT = 0.1;
/** Dreht das Panorama so, dass hinter dem Loch (Norden) die Burg steht und keine Spiegelnaht. */
const PANORAMA_DREH = 1.25;
/**
 * Die Streifen des Panoramas, jeder auf einem halben Zylinder und dort
 * einmal gespiegelt wiederholt. Zwei Streifen aus je zwei Tafeln ergeben
 * rundherum acht Tafelbreiten, von denen sich keine in Sichtweite wiederholt;
 * die erste Fassung hatte EINE Tafel achtmal, und beim Drehen kam alle 45°
 * dieselbe Burg vorbei. Wie die Streifen entstehen, steht im Archiv
 * (`golf-neu/panorama/streifen.mjs`).
 */
const PANORAMA_STREIFEN = ['panorama-1', 'panorama-2'];

/**
 * Das gemalte Panorama. Lädt wie die Kacheln in einem Effekt; fehlt ein
 * Streifen, bleibt dort der Himmel mit seinem Verlauf stehen.
 *
 * `onHimmel` meldet die Farbe der obersten Bildzeile, damit der Himmel über
 * dem Zylinder nahtlos weitergeht.
 */
function Panorama({ mx, mz, onHimmel }: { mx: number; mz: number; onHimmel: (farbe: string) => void }): React.JSX.Element {
  const [bilder, setBilder] = useState<Record<string, { textur: Texture; seite: number }>>({});
  useEffect(() => {
    let weg = false;
    const geladen: Texture[] = [];
    PANORAMA_STREIFEN.forEach((name, nr) => {
      new TextureLoader().load(
        `${BILDER}/${name}.webp`,
        (t) => {
          if (weg) {
            t.dispose();
            return;
          }
          t.colorSpace = SRGBColorSpace;
          t.wrapS = MirroredRepeatWrapping;
          t.repeat.set(2, 1);
          geladen.push(t);
          const quelle = t.image as HTMLImageElement;
          if (nr === 0) {
            // Farbe der obersten Zeilen ablesen: auf ein Pixel zusammengestaucht.
            const leinwand = document.createElement('canvas');
            leinwand.width = 1;
            leinwand.height = 1;
            const g = leinwand.getContext('2d');
            if (g) {
              g.drawImage(quelle, 0, 0, quelle.width, 4, 0, 0, 1, 1);
              const [r, gruen, b] = g.getImageData(0, 0, 1, 1).data;
              onHimmel(`rgb(${r},${gruen},${b})`);
            }
          }
          setBilder((alt) => ({ ...alt, [name]: { textur: t, seite: quelle.width / Math.max(1, quelle.height) } }));
        },
        undefined,
        () => undefined,
      );
    });
    return () => {
      weg = true;
      for (const t of geladen) t.dispose();
      setBilder({});
    };
    // `onHimmel` ist ein Setter und ändert sich nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const teil = (2 * Math.PI) / PANORAMA_STREIFEN.length;
  return (
    <group position={[mx, 0, mz]} rotation-y={PANORAMA_DREH}>
      {PANORAMA_STREIFEN.map((name, nr) => {
        const bild = bilder[name];
        if (!bild) return null;
        // Jeder Streifen liegt zweimal (gespiegelt) auf seinem Teil des Umfangs.
        const hoch = (PANORAMA_R * teil) / 2 / bild.seite;
        return (
          <mesh key={name} position={[0, hoch / 2 - hoch * PANORAMA_VERSENKT, 0]}>
            <cylinderGeometry args={[PANORAMA_R, PANORAMA_R, hoch, 48, 1, true, nr * teil, teil]} />
            <meshBasicMaterial map={bild.textur} side={BackSide} fog={false} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Fester Zufall aus einer Zahl — die Landschaft soll bei jedem Öffnen dieselbe sein. */
function fest(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function Wolken({ mx, mz }: { mx: number; mz: number }): React.JSX.Element {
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
  const wolken = useRef<(Sprite | null)[]>([]);
  const lage = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        w: (i / 9) * Math.PI * 2 + fest(i + 300),
        d: 70 + fest(i + 320) * 30,
        y: 26 + fest(i + 340) * 22,
        g: 26 + fest(i + 360) * 22,
      })),
    [],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.012;
    for (let i = 0; i < lage.length; i += 1) {
      const s = wolken.current[i];
      if (!s) continue;
      const l = lage[i];
      s.position.set(mx + Math.cos(l.w + t) * l.d, l.y, mz + Math.sin(l.w + t) * l.d);
    }
  });
  return (
    <group>
      {lage.map((l, i) => (
        <sprite
          key={i}
          ref={(s) => {
            wolken.current[i] = s;
          }}
          scale={[l.g, l.g * 0.5, 1]}
        >
          <spriteMaterial map={bild} transparent depthWrite={false} fog={false} opacity={0.9} />
        </sprite>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Boden
 * ----------------------------------------------------------------------- */

/** Rechteck mit runden Ecken in der XY-Ebene (wird flach gelegt). */
function rundeck(b: number, h: number, r: number): Shape {
  const f = new Shape();
  f.moveTo(-b / 2 + r, -h / 2);
  f.lineTo(b / 2 - r, -h / 2);
  f.quadraticCurveTo(b / 2, -h / 2, b / 2, -h / 2 + r);
  f.lineTo(b / 2, h / 2 - r);
  f.quadraticCurveTo(b / 2, h / 2, b / 2 - r, h / 2);
  f.lineTo(-b / 2 + r, h / 2);
  f.quadraticCurveTo(-b / 2, h / 2, -b / 2, h / 2 - r);
  f.lineTo(-b / 2, -h / 2 + r);
  f.quadraticCurveTo(-b / 2, -h / 2, -b / 2 + r, -h / 2);
  return f;
}

/** So weit reicht das Pflaster über die Bahn hinaus. */
export const PLATZ_RAND = 3.4;

function Boden({
  breite,
  hoehe,
  wiese,
  pflaster,
}: {
  breite: number;
  hoehe: number;
  wiese: Texture | null;
  pflaster: Texture | null;
}): React.JSX.Element {
  const geo = useMemo(() => {
    const b = breite + PLATZ_RAND * 2;
    const h = hoehe + PLATZ_RAND * 2;
    return {
      wiese: weltUV(new CircleGeometry(PANORAMA_R + 6, 56), 1 / 5),
      platz: weltUV(new ShapeGeometry(rundeck(b, h, 2.6), 10), 1 / 3.5),
      saum: new ShapeGeometry(rundeck(b + 0.7, h + 0.7, 2.9), 10),
    };
  }, [breite, hoehe]);
  useEffect(
    () => () => {
      geo.wiese.dispose();
      geo.platz.dispose();
      geo.saum.dispose();
    },
    [geo],
  );
  const mx = breite / 2;
  const mz = hoehe / 2;
  return (
    <group>
      <mesh geometry={geo.wiese} rotation-x={-Math.PI / 2} position={[mx, -0.06, mz]} receiveShadow>
        {/* Über 1 aufgehellt: Die Wiesenkachel ist dunkler gemalt als das Panorama
            dahinter, und ohne das lag zwischen Hof und Hügeln ein dunkles Band. */}
        <meshStandardMaterial
          key={wiese ? 'bild' : 'farbe'}
          map={wiese ?? undefined}
          color={wiese ? [1.55, 1.6, 1.3] : '#6fb548'}
          roughness={1}
          metalness={0}
        />
      </mesh>
      {/* Dunkler Saum aus Erde, damit das Pflaster nicht wie aufgeklebt auf der Wiese liegt. */}
      <mesh geometry={geo.saum} rotation-x={-Math.PI / 2} position={[mx, -0.045, mz]} receiveShadow>
        <meshStandardMaterial color="#5b4a37" roughness={1} />
      </mesh>
      <mesh geometry={geo.platz} rotation-x={-Math.PI / 2} position={[mx, -0.03, mz]} receiveShadow>
        <Stoff kachel={pflaster} farbe="#9c968a" rau={1} />
      </mesh>
    </group>
  );
}

/**
 * Grasbüschel und Blumen auf der Wiese, am Hofplatz am dichtesten.
 * Zwei `InstancedMesh`, also zwei Zeichenaufrufe für ein paar hundert Teile.
 * Ohne sie ist die Wiese eine glatte Fläche mit Muster — mit ihnen hat der
 * Rand des Platzes eine Kante, an der etwas wächst.
 */
const GRAS = 620;
const BLUMEN = 190;

function Wiesenleben({ breite, hoehe }: { breite: number; hoehe: number }): React.JSX.Element {
  const gras = useRef<InstancedMesh>(null);
  const blumen = useRef<InstancedMesh>(null);
  const halm = useMemo(() => new ConeGeometry(0.1, 0.3, 5), []);
  const bluete = useMemo(() => new SphereGeometry(0.075, 7, 5), []);
  useEffect(
    () => () => {
      halm.dispose();
      bluete.dispose();
    },
    [halm, bluete],
  );
  useEffect(() => {
    const hilf = new Object3D();
    const farbe = new Color();
    const mx = breite / 2;
    const mz = hoehe / 2;
    const halbB = breite / 2 + PLATZ_RAND + 0.5;
    const halbH = hoehe / 2 + PLATZ_RAND + 0.5;
    // Ein Ort auf der Wiese: außerhalb des Hofplatzes, innen dichter als außen.
    const ort = (n: number): [number, number] => {
      const w = fest(n * 3) * Math.PI * 2;
      const weit = fest(n * 7 + 1);
      const d = 0.4 + weit * weit * 26;
      // Vom Rand des Platzes nach außen: erst auf das Rechteck, dann um `d` weiter.
      const cx = Math.cos(w);
      const cz = Math.sin(w);
      const t = Math.min(halbB / Math.max(1e-6, Math.abs(cx)), halbH / Math.max(1e-6, Math.abs(cz)));
      return [mx + cx * (t + d), mz + cz * (t + d)];
    };
    const g = gras.current;
    if (g) {
      const gruen = ['#6fb548', '#82c556', '#93d063', '#62a83f', '#a3d96c'];
      for (let i = 0; i < GRAS; i += 1) {
        const [x, z] = ort(i);
        const s = 0.7 + fest(i + 900) * 0.9;
        hilf.position.set(x, 0.15 * s - 0.06, z);
        hilf.rotation.set((fest(i + 950) - 0.5) * 0.5, fest(i + 970) * 6, (fest(i + 990) - 0.5) * 0.5);
        hilf.scale.set(s, s, s);
        hilf.updateMatrix();
        g.setMatrixAt(i, hilf.matrix);
        g.setColorAt(i, farbe.set(gruen[i % gruen.length]));
      }
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
    }
    const b = blumen.current;
    if (b) {
      const bunt = ['#ffffff', '#ffd84a', '#ff6f6f', '#c58bff', '#ff9ecb', '#ffffff'];
      for (let i = 0; i < BLUMEN; i += 1) {
        const [x, z] = ort(i + 5000);
        hilf.position.set(x, 0.16 + fest(i + 6000) * 0.14, z);
        hilf.rotation.set(0, 0, 0);
        const s = 0.8 + fest(i + 6100) * 0.7;
        hilf.scale.set(s, s * 0.7, s);
        hilf.updateMatrix();
        b.setMatrixAt(i, hilf.matrix);
        b.setColorAt(i, farbe.set(bunt[i % bunt.length]));
      }
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
  }, [breite, hoehe]);
  return (
    <group>
      <instancedMesh ref={gras} args={[halm, undefined, GRAS]} frustumCulled={false}>
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={blumen} args={[bluete, undefined, BLUMEN]} frustumCulled={false}>
        <meshLambertMaterial />
      </instancedMesh>
    </group>
  );
}

const WIMPEL_FARBEN = ['#d9342b', '#f2c230', '#2f6fd0', '#f6f1e4', '#3d9a4a'];

/**
 * Eine Wimpelkette zwischen zwei Punkten: kleine Dreiecke an einer
 * durchhängenden Schnur. Eine einzige Geometrie mit Farbe je Ecke.
 */
function Wimpelkette({
  von,
  nach,
  durchhang = 0.7,
}: {
  von: [number, number, number];
  nach: [number, number, number];
  durchhang?: number;
}): React.JSX.Element {
  const teile = useMemo(() => {
    const lang = Math.hypot(nach[0] - von[0], nach[1] - von[1], nach[2] - von[2]);
    const anzahl = Math.max(4, Math.round(lang / 0.62));
    const orte: number[] = [];
    const farben: number[] = [];
    const schnur: number[] = [];
    const farbe = new Color();
    const punkt = (t: number): [number, number, number] => [
      von[0] + (nach[0] - von[0]) * t,
      von[1] + (nach[1] - von[1]) * t - Math.sin(t * Math.PI) * durchhang,
      von[2] + (nach[2] - von[2]) * t,
    ];
    for (let i = 0; i < anzahl; i += 1) {
      const a = punkt((i + 0.12) / anzahl);
      const b = punkt((i + 0.88) / anzahl);
      const m = punkt((i + 0.5) / anzahl);
      orte.push(a[0], a[1], a[2], b[0], b[1], b[2], m[0], m[1] - 0.46, m[2]);
      farbe.set(WIMPEL_FARBEN[i % WIMPEL_FARBEN.length]);
      for (let k = 0; k < 3; k += 1) farben.push(farbe.r, farbe.g, farbe.b);
    }
    for (let i = 0; i <= 24; i += 1) schnur.push(...punkt(i / 24));
    const tuch = new BufferGeometry();
    tuch.setAttribute('position', new BufferAttribute(new Float32Array(orte), 3));
    tuch.setAttribute('color', new BufferAttribute(new Float32Array(farben), 3));
    tuch.computeVertexNormals();
    const seilGeo = new BufferGeometry();
    seilGeo.setAttribute('position', new BufferAttribute(new Float32Array(schnur), 3));
    const seilStoff = new LineBasicMaterial({ color: '#5a4630' });
    // Als fertiges Objekt, weil `<line>` in JSX mit dem SVG-Element kollidiert.
    return { tuch, seilGeo, seilStoff, seil: new Line(seilGeo, seilStoff) };
  }, [von, nach, durchhang]);
  useEffect(
    () => () => {
      teile.tuch.dispose();
      teile.seilGeo.dispose();
      teile.seilStoff.dispose();
    },
    [teile],
  );
  return (
    <group>
      <mesh geometry={teile.tuch} castShadow>
        <meshLambertMaterial vertexColors side={DoubleSide} />
      </mesh>
      <primitive object={teile.seil} />
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Kulisse
 * ----------------------------------------------------------------------- */

/** Was um eine Bahn herum steht. Steht nur im Bild, die Physik kennt nichts davon. */
export interface Kulisse {
  /** 3D-Teile: Kennung der Datei unter `/golf/neu/modelle/`, Ort in Bahnkoordinaten, Höhe, Drehung in Grad. */
  teile: readonly { modell: string; x: number; y: number; hoehe: number; dreh?: number }[];
  /** Zuschauer: hüpfen, und jubeln, wenn der eigene Ball fällt. */
  zuschauer: readonly { x: number; y: number; dreh?: number }[];
  /** Fahnenmasten mit wehendem Tuch. */
  fahnen: readonly { x: number; y: number; farbe: string; hoehe?: number }[];
  /** Wimpelketten: von Ort zu Ort in Bahnkoordinaten, aufgehängt in `hoch` Einheiten. */
  wimpel: readonly { von: [number, number]; nach: [number, number]; hoch?: number }[];
}

/** Ein Mast mit Tuch. Das Tuch weht: Seine Punkte schwingen, je weiter vom Mast, desto mehr. */
export function Fahne({
  hoehe = 3.4,
  farbe,
  tuch = [1.3, 0.8],
}: {
  hoehe?: number;
  farbe: string;
  tuch?: [number, number];
}): React.JSX.Element {
  const geo = useMemo(() => new PlaneGeometry(tuch[0], tuch[1], 10, 4), [tuch]);
  const ruhe = useMemo(() => Float32Array.from(geo.getAttribute('position').array), [geo]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }) => {
    const ort = geo.getAttribute('position');
    const t = clock.elapsedTime;
    for (let i = 0; i < ort.count; i += 1) {
      const rx = ruhe[i * 3] + tuch[0] / 2; // 0 am Mast
      ort.setZ(i, Math.sin(rx * 5 - t * 5) * 0.09 * rx);
    }
    ort.needsUpdate = true;
  });
  return (
    <group>
      <mesh position={[0, hoehe / 2, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, hoehe, 8]} />
        <meshStandardMaterial color="#f3efe2" roughness={0.6} />
      </mesh>
      <mesh position={[0, hoehe + 0.05, 0]}>
        <sphereGeometry args={[0.08, 10, 8]} />
        <Messing />
      </mesh>
      <mesh geometry={geo} position={[tuch[0] / 2 + 0.04, hoehe - tuch[1] / 2 - 0.08, 0]} castShadow>
        <meshStandardMaterial color={farbe} roughness={0.8} side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** Ein Zuschauer: hüpft in seinem eigenen Takt, bei `jubel` höher und schneller. */
function Zuschauer({
  modell,
  x,
  y,
  dreh,
  nr,
  jubel,
}: {
  modell: Object3D;
  x: number;
  y: number;
  dreh: number;
  nr: number;
  jubel: React.MutableRefObject<boolean>;
}): React.JSX.Element {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const laut = jubel.current;
    const t = clock.elapsedTime * (laut ? 9 : 3.2) + nr * 1.7;
    const hub = Math.max(0, Math.sin(t));
    ref.current.position.y = hub * (laut ? 0.42 : 0.07);
    ref.current.rotation.z = Math.sin(t * 0.5) * (laut ? 0.12 : 0.04);
  });
  return (
    <group position={[x, 0, y]} rotation-y={dreh}>
      <group ref={ref}>
        <Aufstellung modell={modell} ort={[0, 0, 0]} hoehe={1.25} />
      </group>
    </group>
  );
}

const GRAD = Math.PI / 180;

export function Umgebung({
  breite,
  hoehe,
  kulisse,
  modelle,
  wiese,
  pflaster,
  jubel,
}: {
  breite: number;
  hoehe: number;
  kulisse: Kulisse;
  modelle: Readonly<Record<string, Object3D>>;
  wiese: Texture | null;
  pflaster: Texture | null;
  jubel: React.MutableRefObject<boolean>;
}): React.JSX.Element {
  const mx = breite / 2;
  const mz = hoehe / 2;
  const zuschauer = modelle.zuschauer;
  const [himmelOben, setHimmelOben] = useState(HIMMEL_OBEN);
  const ketten = useMemo(
    () =>
      kulisse.wimpel.map((w) => {
        const hoch = w.hoch ?? 3.1;
        return {
          von: [w.von[0], hoch, w.von[1]] as [number, number, number],
          nach: [w.nach[0], hoch, w.nach[1]] as [number, number, number],
        };
      }),
    [kulisse.wimpel],
  );
  return (
    <group>
      <Himmel oben={himmelOben} />
      <Panorama mx={mx} mz={mz} onHimmel={setHimmelOben} />
      <Wolken mx={mx} mz={mz} />
      <Boden breite={breite} hoehe={hoehe} wiese={wiese} pflaster={pflaster} />
      <Wiesenleben breite={breite} hoehe={hoehe} />
      {kulisse.teile.map((t, i) => {
        const modell = modelle[t.modell];
        return modell ? <Aufstellung key={i} modell={modell} ort={[t.x, 0, t.y]} hoehe={t.hoehe} dreh={(t.dreh ?? 0) * GRAD} /> : null;
      })}
      {zuschauer &&
        kulisse.zuschauer.map((z, i) => (
          <Zuschauer key={i} modell={zuschauer} x={z.x} y={z.y} dreh={(z.dreh ?? 0) * GRAD} nr={i} jubel={jubel} />
        ))}
      {kulisse.fahnen.map((f, i) => (
        <group key={i} position={[f.x, 0, f.y]}>
          <Fahne farbe={f.farbe} hoehe={f.hoehe} />
        </group>
      ))}
      {ketten.map((k, i) => (
        <Wimpelkette key={i} von={k.von} nach={k.nach} />
      ))}
    </group>
  );
}
