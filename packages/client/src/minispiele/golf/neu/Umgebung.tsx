/**
 * Die Umgebung der 3D-Bühne: alles, was nicht Bahn ist.
 *
 * Aufgebaut wie ein Diorama (Robin nach der ersten Probe, 28.11.2026: „lieber
 * nähere Sachen und dahinter einfach eine Landschaft"). Von innen nach außen:
 *
 *  1. der **Platz** — Pflaster (Stegplanken, Schneeplatten) nur rund um die
 *     Bahn, nicht bis zum Horizont;
 *  2. die **Kulisse** — echte 3D-Teile dicht an der Bahn, aufgestellt von
 *     `kulisseFuer` (kulisse.ts);
 *  3. das **Umland** mit Grasbüscheln und Blumen (Dünengras, Schneehaufen);
 *  4. ein **gemaltes Panorama** rundherum — ein Bild auf einem großen
 *     Zylinder, gespiegelt aneinander, damit es ohne Naht schließt;
 *  5. **Himmel** mit Verlauf und ein paar ziehenden Wolken.
 *
 * Was davon wie aussieht, sagt der Kurs (kurse3d.ts): Kacheln, Panorama,
 * Himmelsfarben, was auf dem Umland wächst, ob die Laternen leuchten.
 *
 * Bis zur dritten Fassung standen statt des Panoramas einfarbige Halbkugeln
 * als Hügel da. Robin: „grafisch deutlich detailreicher und schöner, sowohl
 * Hintergrund als auch die Burg". Gemalte Ferne trägt mehr Einzelheiten, als
 * sich aus Grundkörpern bauen lässt, und kostet eine Textur. Die Zielbilder,
 * auf die hin gebaut wird, liegen im Archiv (`golf-neu/zielbild/`).
 *
 * **Die Kulisse steht als Schar** (ein `InstancedMesh` je Modell), nicht
 * mehr als Kopie je Teil: rund fünfzehn Zeichenaufrufe statt sechzig. Steht
 * ein Teil zwischen Kamera und Ball, schrumpft es weg (`faktoren`).
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  MeshBasicMaterial,
  type Material,
  Matrix4,
  Mesh,
  MirroredRepeatWrapping,
  Object3D,
  Path,
  PlaneGeometry,
  type PointLight,
  type PointsMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  type Sprite,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';

import type { Deckungsplan, Kulisse } from './kulisse';
import { type Kurs3d, kursVon } from './kurse3d';
import { BILDER, type Kacheln, Messing, Modellschar, type Scharteil, Stoff, kursordner, useGemalt, weltUV } from './stoffe';

/* --------------------------------------------------------------------------
 * Himmel, Panorama, Wolken
 * ----------------------------------------------------------------------- */

function Himmel({ oben, unten }: { oben: string; unten: string }): React.JSX.Element {
  // Einmal angelegt; die Farben schreibt der Effekt darunter nach.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const uniforms = useMemo(() => ({ oben: { value: new Color(oben) }, unten: { value: new Color(unten) } }), []);
  useEffect(() => {
    uniforms.oben.value.set(oben);
    uniforms.unten.value.set(unten);
  }, [oben, unten, uniforms]);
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

function ladeBild(url: string): Promise<Texture | null> {
  return new Promise((fertig) => {
    new TextureLoader().load(
      url,
      (t) => fertig(t),
      undefined,
      () => fertig(null),
    );
  });
}

/**
 * Das gemalte Panorama: die Streifen des Kurses, jeder auf seinem Teil des
 * Zylinders und dort einmal gespiegelt wiederholt. Zwei Streifen aus je zwei
 * Tafeln ergeben rundherum acht Tafelbreiten, von denen sich keine in
 * Sichtweite wiederholt; die erste Fassung hatte EINE Tafel achtmal, und beim
 * Drehen kam alle 45° dieselbe Burg vorbei.
 *
 * Lädt wie die Kacheln in einem Effekt. Fehlt ein Streifen des Kurses,
 * springt der des Burghofs ein, in die Stimmung des Kurses getönt; fehlt auch
 * der, bleibt dort der Himmel mit seinem Verlauf stehen.
 *
 * `onHimmel` meldet die Farbe der obersten Bildzeile, damit der Himmel über
 * dem Zylinder nahtlos weitergeht.
 */
function Panorama({ kurs, mx, mz, onHimmel }: { kurs: Kurs3d; mx: number; mz: number; onHimmel: (farbe: string) => void }): React.JSX.Element {
  const [bilder, setBilder] = useState<Record<string, { textur: Texture; seite: number; ton: string }>>({});
  const streifen = kurs.panorama.streifen;
  useEffect(() => {
    let weg = false;
    const geladen: Texture[] = [];
    const burghof = kursVon('burghof').panorama.streifen;
    streifen.forEach((name, nr) => {
      void ladeBild(`${kursordner(kurs.ordner)}/${name}.webp`)
        .then((t) => {
          if (t || kurs.ordner === '') return t ? { t, ton: '#ffffff' } : null;
          return ladeBild(`${BILDER}/${burghof[nr % burghof.length]}.webp`).then((e) => (e ? { t: e, ton: kurs.panorama.ersatzTon } : null));
        })
        .then((ergebnis) => {
          if (!ergebnis) return;
          const { t, ton } = ergebnis;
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
            // Farbe der obersten Zeilen ablesen: auf ein Pixel zusammengestaucht, samt dem Ton, der darüber liegt.
            const leinwand = document.createElement('canvas');
            leinwand.width = 1;
            leinwand.height = 1;
            const g = leinwand.getContext('2d');
            if (g) {
              g.drawImage(quelle, 0, 0, quelle.width, 4, 0, 0, 1, 1);
              const [r, gruen, b] = g.getImageData(0, 0, 1, 1).data;
              const farbe = new Color(`rgb(${r},${gruen},${b})`).multiply(new Color(ton));
              onHimmel(`#${farbe.getHexString()}`);
            }
          }
          setBilder((alt) => ({ ...alt, [name]: { textur: t, seite: quelle.width / Math.max(1, quelle.height), ton } }));
        });
    });
    return () => {
      weg = true;
      for (const t of geladen) t.dispose();
      setBilder({});
    };
    // `onHimmel` ist ein Setter und ändert sich nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kurs]);
  const teil = (2 * Math.PI) / streifen.length;
  return (
    <group position={[mx, 0, mz]} rotation-y={PANORAMA_DREH}>
      {streifen.map((name, nr) => {
        const bild = bilder[name];
        if (!bild) return null;
        // Jeder Streifen liegt zweimal (gespiegelt) auf seinem Teil des Umfangs.
        const hoch = (PANORAMA_R * teil) / 2 / bild.seite;
        return (
          <mesh key={name} position={[0, hoch / 2 - hoch * PANORAMA_VERSENKT, 0]}>
            <cylinderGeometry args={[PANORAMA_R, PANORAMA_R, hoch, 48, 1, true, nr * teil, teil]} />
            <meshBasicMaterial map={bild.textur} color={bild.ton} side={BackSide} fog={false} depthWrite={false} />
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

function Wolken({ mx, mz, farbe, deckkraft }: { mx: number; mz: number; farbe: string; deckkraft: number }): React.JSX.Element {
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
          <spriteMaterial map={bild} color={farbe} transparent depthWrite={false} fog={false} opacity={deckkraft} />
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
  f.quadraticCurveTo(-b / 2, -h / 2, -b / 2, -h / 2 + r);
  return f;
}

/**
 * Schneidet die Bahn aus einer Bodenfläche aus. Seit die Bahn Höhe hat, kann
 * ihr Boden UNTER dem Platz liegen (eine Mulde, eine Senke) — eine
 * durchgehende Platte verdeckte ihn dort. Das Loch reicht ein Stück unter
 * die Bande, damit an ihrer Kante nichts durchscheint.
 */
function mitBahnloch(form: Shape, breite: number, hoehe: number): Shape {
  const b = breite / 2 + 0.2;
  const h = hoehe / 2 + 0.2;
  const loch = new Path();
  loch.moveTo(-b, -h);
  loch.lineTo(-b, h);
  loch.lineTo(b, h);
  loch.lineTo(b, -h);
  loch.closePath();
  form.holes.push(loch);
  return form;
}

/** So weit reicht der Platz über die Bahn hinaus. */
export const PLATZ_RAND = 3.4;

function Boden({ breite, hoehe, kurs, kacheln }: { breite: number; hoehe: number; kurs: Kurs3d; kacheln: Kacheln }): React.JSX.Element {
  const geo = useMemo(() => {
    const b = breite + PLATZ_RAND * 2;
    const h = hoehe + PLATZ_RAND * 2;
    const rund = new Shape();
    rund.absarc(0, 0, PANORAMA_R + 6, 0, Math.PI * 2, false);
    return {
      umland: weltUV(new ShapeGeometry(mitBahnloch(rund, breite, hoehe), 56), 1 / 5),
      platz: weltUV(new ShapeGeometry(mitBahnloch(rundeck(b, h, 2.6), breite, hoehe), 10), 1 / 3.5),
      saum: new ShapeGeometry(mitBahnloch(rundeck(b + 0.7, h + 0.7, 2.9), breite, hoehe), 10),
    };
  }, [breite, hoehe]);
  useEffect(
    () => () => {
      geo.umland.dispose();
      geo.platz.dispose();
      geo.saum.dispose();
    },
    [geo],
  );
  const umland = kacheln.umland;
  // Der Ton des Kurses (der Burghof hellt seine dunkle Wiese auf) mal dem Ton einer Ersatzkachel.
  const umlandfarbe = useMemo(() => {
    const ton = new Color(umland.ton);
    return [kurs.umlandTon[0] * ton.r, kurs.umlandTon[1] * ton.g, kurs.umlandTon[2] * ton.b] as [number, number, number];
  }, [kurs, umland.ton]);
  const mx = breite / 2;
  const mz = hoehe / 2;
  return (
    <group>
      <mesh geometry={geo.umland} rotation-x={-Math.PI / 2} position={[mx, -0.06, mz]} receiveShadow>
        <meshStandardMaterial
          key={umland.bild ? 'bild' : 'farbe'}
          map={umland.bild ?? undefined}
          color={umland.bild ? umlandfarbe : umland.farbe}
          roughness={1}
          metalness={0}
        />
      </mesh>
      {/* Dunkler Saum, damit der Platz nicht wie aufgeklebt auf dem Umland liegt. */}
      <mesh geometry={geo.saum} rotation-x={-Math.PI / 2} position={[mx, -0.045, mz]} receiveShadow>
        <meshStandardMaterial color={kurs.licht.glitzer ? '#b9cfe0' : '#5b4a37'} roughness={1} />
      </mesh>
      <mesh geometry={geo.platz} rotation-x={-Math.PI / 2} position={[mx, -0.03, mz]} receiveShadow>
        <Stoff kachel={kacheln.platz} rau={1} />
      </mesh>
    </group>
  );
}

/**
 * Was auf dem Umland wächst und liegt, am Platz am dichtesten: Halme und
 * Blüten im Burghof, Dünengras und Muscheln am Strand, Schneeklumpen und
 * Eisstücke im Eisberg. Zwei `InstancedMesh`, also zwei Zeichenaufrufe für
 * ein paar hundert Teile. Ohne sie ist das Umland eine glatte Fläche mit
 * Muster — mit ihnen hat der Rand des Platzes eine Kante, an der etwas ist.
 */
const HALME = 620;
const TUPFEN = 190;

function Umlandleben({ breite, hoehe, kurs }: { breite: number; hoehe: number; kurs: Kurs3d }): React.JSX.Element {
  const halme = useRef<InstancedMesh>(null);
  const tupfen = useRef<InstancedMesh>(null);
  const klumpen = kurs.umland.form === 'klumpen';
  const halm = useMemo(() => (klumpen ? new SphereGeometry(0.2, 7, 5) : new ConeGeometry(0.1, 0.3, 5)), [klumpen]);
  const tupf = useMemo(() => new SphereGeometry(0.075, 7, 5), []);
  useEffect(
    () => () => {
      halm.dispose();
      tupf.dispose();
    },
    [halm, tupf],
  );
  const hatTupfen = kurs.umland.tupfen.length > 0;
  useLayoutEffect(() => {
    const hilf = new Object3D();
    const farbe = new Color();
    const mx = breite / 2;
    const mz = hoehe / 2;
    const halbB = breite / 2 + PLATZ_RAND + 0.5;
    const halbH = hoehe / 2 + PLATZ_RAND + 0.5;
    // Ein Ort auf dem Umland: außerhalb des Platzes, innen dichter als außen.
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
    const g = halme.current;
    if (g) {
      const farben = kurs.umland.farben;
      for (let i = 0; i < HALME; i += 1) {
        const [x, z] = ort(i);
        const s = 0.7 + fest(i + 900) * 0.9;
        if (klumpen) {
          // Flache Haufen, halb im Boden.
          hilf.position.set(x, -0.04, z);
          hilf.rotation.set(0, fest(i + 970) * 6, 0);
          hilf.scale.set(s * 1.4, s * 0.55, s * 1.2);
        } else {
          hilf.position.set(x, 0.15 * s - 0.06, z);
          hilf.rotation.set((fest(i + 950) - 0.5) * 0.5, fest(i + 970) * 6, (fest(i + 990) - 0.5) * 0.5);
          hilf.scale.set(s, s, s);
        }
        hilf.updateMatrix();
        g.setMatrixAt(i, hilf.matrix);
        g.setColorAt(i, farbe.set(farben[i % farben.length]));
      }
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
    }
    const b = tupfen.current;
    if (b && hatTupfen) {
      const bunt = kurs.umland.tupfen;
      for (let i = 0; i < TUPFEN; i += 1) {
        const [x, z] = ort(i + 5000);
        hilf.position.set(x, klumpen ? 0.02 : 0.16 + fest(i + 6000) * 0.14, z);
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
  }, [breite, hoehe, kurs, klumpen, hatTupfen]);
  return (
    <group>
      <instancedMesh ref={halme} args={[halm, undefined, HALME]} key={klumpen ? 'klumpen' : 'halme'} frustumCulled={false} receiveShadow={klumpen}>
        <meshLambertMaterial />
      </instancedMesh>
      {hatTupfen && (
        <instancedMesh ref={tupfen} args={[tupf, undefined, TUPFEN]} frustumCulled={false}>
          <meshLambertMaterial />
        </instancedMesh>
      )}
    </group>
  );
}

/**
 * Glitzern auf dem Schnee: zwei Scharen heller Punkte, die abwechselnd
 * aufleuchten. Kein Feld wird je Bild geschrieben — nur die Deckkraft der
 * beiden Materialien schwingt.
 */
function Glitzer({ breite, hoehe }: { breite: number; hoehe: number }): React.JSX.Element {
  const stoffe = useRef<(PointsMaterial | null)[]>([]);
  const geos = useMemo(
    () =>
      [0, 1].map((schar) => {
        const orte = new Float32Array(170 * 3);
        for (let i = 0; i < 170; i += 1) {
          const n = i + schar * 1000;
          const w = fest(n * 3 + 11) * Math.PI * 2;
          const d = 4.5 + fest(n * 5 + 3) * 30;
          orte[i * 3] = breite / 2 + Math.cos(w) * (breite / 2 + d);
          orte[i * 3 + 1] = 0.02;
          orte[i * 3 + 2] = hoehe / 2 + Math.sin(w) * (hoehe / 2 + d);
        }
        const geo = new BufferGeometry();
        geo.setAttribute('position', new BufferAttribute(orte, 3));
        return geo;
      }),
    [breite, hoehe],
  );
  useEffect(
    () => () => {
      for (const g of geos) g.dispose();
    },
    [geos],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < 2; i += 1) {
      const s = stoffe.current[i];
      if (s) s.opacity = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.3 + i * 1.57));
    }
  });
  return (
    <group>
      {geos.map((g, i) => (
        <points key={i} geometry={g} frustumCulled={false}>
          <pointsMaterial
            ref={(s) => {
              stoffe.current[i] = s;
            }}
            color="#ffffff"
            size={0.16}
            sizeAttenuation
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      ))}
    </group>
  );
}

/**
 * Eine Wimpelkette zwischen zwei Punkten: kleine Dreiecke an einer
 * durchhängenden Schnur. Eine einzige Geometrie mit Farbe je Ecke.
 */
function Wimpelkette({
  von,
  nach,
  farben,
  durchhang = 0.7,
  birnen,
}: {
  von: [number, number, number];
  nach: [number, number, number];
  farben: readonly string[];
  durchhang?: number;
  /** Im Advent: Lichterkette mit diesen Birnenfarben statt der Wimpel. */
  birnen?: readonly string[];
}): React.JSX.Element {
  if (birnen) return <Lichterkette von={von} nach={nach} birnen={birnen} durchhang={durchhang} />;
  return <Wimpel von={von} nach={nach} farben={farben} durchhang={durchhang} />;
}

function Wimpel({
  von,
  nach,
  farben,
  durchhang,
}: {
  von: [number, number, number];
  nach: [number, number, number];
  farben: readonly string[];
  durchhang: number;
}): React.JSX.Element {
  const teile = useMemo(() => {
    const lang = Math.hypot(nach[0] - von[0], nach[1] - von[1], nach[2] - von[2]);
    const anzahl = Math.max(4, Math.round(lang / 0.62));
    const orte: number[] = [];
    const toene: number[] = [];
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
      farbe.set(farben[i % farben.length]);
      for (let k = 0; k < 3; k += 1) toene.push(farbe.r, farbe.g, farbe.b);
    }
    for (let i = 0; i <= 24; i += 1) schnur.push(...punkt(i / 24));
    const tuch = new BufferGeometry();
    tuch.setAttribute('position', new BufferAttribute(new Float32Array(orte), 3));
    tuch.setAttribute('color', new BufferAttribute(new Float32Array(toene), 3));
    tuch.computeVertexNormals();
    const seilGeo = new BufferGeometry();
    seilGeo.setAttribute('position', new BufferAttribute(new Float32Array(schnur), 3));
    const seilStoff = new LineBasicMaterial({ color: '#5a4630' });
    // Als fertiges Objekt, weil `<line>` in JSX mit dem SVG-Element kollidiert.
    return { tuch, seilGeo, seilStoff, seil: new Line(seilGeo, seilStoff) };
  }, [von, nach, durchhang, farben]);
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

/** Ein Punkt auf einer durchhängenden Kette, `t` von 0 bis 1. */
function kettenpunkt(von: [number, number, number], nach: [number, number, number], durchhang: number, t: number): [number, number, number] {
  return [
    von[0] + (nach[0] - von[0]) * t,
    von[1] + (nach[1] - von[1]) * t - Math.sin(t * Math.PI) * durchhang,
    von[2] + (nach[2] - von[2]) * t,
  ];
}

const BIRNE = new SphereGeometry(0.075, 8, 6);
const HOF = new SphereGeometry(0.19, 8, 6);

/**
 * Eine Lichterkette (Weihnachtsmarkt, 15.12.2026): dunkles Kabel, alle 0,4
 * Einheiten eine Birne, darum ein schwacher Hof, der additiv leuchtet. Zwei
 * Scharen je Kette statt eines Punktlichts je Birne — Punktlichter rechnen in
 * jedem Bildpunkt mit, und es sind Hunderte Birnen. Die Birnen funkeln
 * gegeneinander versetzt über die Farbe, nicht über die Größe.
 */
function Lichterkette({
  von,
  nach,
  birnen,
  durchhang,
}: {
  von: [number, number, number];
  nach: [number, number, number];
  birnen: readonly string[];
  durchhang: number;
}): React.JSX.Element {
  const teile = useMemo(() => {
    const lang = Math.hypot(nach[0] - von[0], nach[1] - von[1], nach[2] - von[2]);
    const anzahl = Math.max(6, Math.round(lang / 0.4));
    const kern = new InstancedMesh(BIRNE, new MeshBasicMaterial({ toneMapped: false }), anzahl);
    const hof = new InstancedMesh(
      HOF,
      new MeshBasicMaterial({ transparent: true, opacity: 0.28, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
      anzahl,
    );
    const m = new Matrix4();
    const grund: Color[] = [];
    for (let i = 0; i < anzahl; i += 1) {
      const p = kettenpunkt(von, nach, durchhang, (i + 0.5) / anzahl);
      m.makeTranslation(p[0], p[1] - 0.09, p[2]);
      kern.setMatrixAt(i, m);
      hof.setMatrixAt(i, m);
      const farbe = new Color(birnen[i % birnen.length]);
      grund.push(farbe);
      kern.setColorAt(i, farbe);
      hof.setColorAt(i, farbe);
    }
    kern.frustumCulled = false;
    hof.frustumCulled = false;
    const schnur: number[] = [];
    for (let i = 0; i <= 24; i += 1) schnur.push(...kettenpunkt(von, nach, durchhang, i / 24));
    const seilGeo = new BufferGeometry();
    seilGeo.setAttribute('position', new BufferAttribute(new Float32Array(schnur), 3));
    const seilStoff = new LineBasicMaterial({ color: '#1f2a1c' });
    return { kern, hof, grund, seilGeo, seilStoff, seil: new Line(seilGeo, seilStoff), phase: Math.random() * 10 };
  }, [von, nach, durchhang, birnen]);
  useEffect(
    () => () => {
      (teile.kern.material as Material).dispose();
      (teile.hof.material as Material).dispose();
      teile.kern.dispose();
      teile.hof.dispose();
      teile.seilGeo.dispose();
      teile.seilStoff.dispose();
    },
    [teile],
  );
  const farbe = useMemo(() => new Color(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + teile.phase;
    for (let i = 0; i < teile.grund.length; i += 1) {
      const hell = 0.75 + 0.35 * Math.max(0, Math.sin(t * 2.1 + i * 1.7));
      farbe.copy(teile.grund[i]).multiplyScalar(hell);
      teile.kern.setColorAt(i, farbe);
    }
    if (teile.kern.instanceColor) teile.kern.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      <primitive object={teile.kern} />
      <primitive object={teile.hof} />
      <primitive object={teile.seil} />
    </group>
  );
}

/**
 * Ein Adventskranz auf dem Mast (Weihnachtsmarkt, 15.12.2026): Tannenring mit
 * roten Beeren, vier rote Kerzen, deren Flammen flackern. Aus Grundkörpern,
 * weil das Kranzmodell der Kartstrecke ein aufrechter Türkranz ist.
 */
function Adventskranz({ hoehe = 3.4 }: { hoehe?: number }): React.JSX.Element {
  const flammen = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flammen.current.forEach((f, i) => {
      if (!f) return;
      const z = 1 + 0.18 * Math.sin(t * 11 + i * 2.3) + 0.1 * Math.sin(t * 17 + i);
      f.scale.set(1, z, 1);
    });
  });
  const kerzen = [0, 1, 2, 3].map((i) => {
    const w = Math.PI / 4 + (i * Math.PI) / 2;
    return [Math.cos(w) * 0.55, Math.sin(w) * 0.55] as const;
  });
  const beeren = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const w = (i * Math.PI) / 4;
    return [Math.cos(w) * 0.62, Math.sin(w) * 0.62] as const;
  });
  const y = hoehe - 0.55;
  return (
    <group>
      <mesh position={[0, hoehe / 2, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.06, hoehe, 8]} />
        <meshStandardMaterial color="#6a4a2e" roughness={0.8} />
      </mesh>
      <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.55, 0.17, 10, 28]} />
        <meshStandardMaterial color="#2f6a38" roughness={0.9} />
      </mesh>
      {beeren.map(([bx, bz], i) => (
        <mesh key={i} position={[bx, y + 0.13, bz]}>
          <sphereGeometry args={[0.06, 8, 6]} />
          <meshStandardMaterial color="#c8282e" roughness={0.4} />
        </mesh>
      ))}
      {kerzen.map(([kx, kz], i) => (
        <group key={i} position={[kx, y + 0.12, kz]}>
          <mesh position={[0, 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 0.36, 10]} />
            <meshStandardMaterial color="#d8322b" roughness={0.5} />
          </mesh>
          <mesh
            ref={(f) => {
              flammen.current[i] = f;
            }}
            position={[0, 0.44, 0]}
          >
            <coneGeometry args={[0.045, 0.16, 8]} />
            <meshBasicMaterial color="#ffd27a" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <sphereGeometry args={[0.14, 8, 6]} />
            <meshBasicMaterial color="#ffb347" transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Fahne, Zuschauer, Laternenschein
 * ----------------------------------------------------------------------- */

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
  const [tb, th] = tuch;
  const geo = useMemo(() => new PlaneGeometry(tb, th, 10, 4), [tb, th]);
  const ruhe = useMemo(() => Float32Array.from(geo.getAttribute('position').array), [geo]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }) => {
    const ort = geo.getAttribute('position');
    const t = clock.elapsedTime;
    for (let i = 0; i < ort.count; i += 1) {
      const rx = ruhe[i * 3] + tb / 2; // 0 am Mast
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
      <mesh geometry={geo} position={[tb / 2 + 0.04, hoehe - th / 2 - 0.08, 0]} castShadow>
        <meshStandardMaterial color={farbe} roughness={0.8} side={DoubleSide} />
      </mesh>
    </group>
  );
}

const GRAD = Math.PI / 180;
const Z_TEIL = new Object3D();
const Z_GANZ = new Matrix4();

/**
 * Die Zuschauer als Schar: Jeder hüpft in seinem eigenen Takt, bei `jubel`
 * höher und schneller. Ein Zeichenaufruf für alle zusammen.
 */
function Zuschauerschar({
  modell,
  zuschauer,
  nummern,
  faktoren,
  jubel,
}: {
  modell: Object3D;
  zuschauer: Kulisse['zuschauer'];
  nummern: readonly number[];
  faktoren: Float32Array;
  jubel: React.MutableRefObject<boolean>;
}): React.JSX.Element | null {
  const netze = useMemo(() => {
    modell.updateMatrixWorld(true);
    const liste: { netz: InstancedMesh; grund: Matrix4 }[] = [];
    modell.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const netz = new InstancedMesh(o.geometry as BufferGeometry, o.material as Material | Material[], Math.max(1, zuschauer.length));
      netz.count = zuschauer.length;
      netz.castShadow = true;
      netz.frustumCulled = false;
      liste.push({ netz, grund: o.matrixWorld.clone() });
    });
    return liste;
  }, [modell, zuschauer.length]);
  useEffect(
    () => () => {
      for (const n of netze) n.netz.dispose();
    },
    [netze],
  );
  useFrame(({ clock }) => {
    const laut = jubel.current;
    for (let i = 0; i < zuschauer.length; i += 1) {
      const z = zuschauer[i];
      const t = clock.elapsedTime * (laut ? 9 : 3.2) + i * 1.7;
      const hub = Math.max(0, Math.sin(t));
      Z_TEIL.position.set(z.x, hub * (laut ? 0.42 : 0.07), z.y);
      Z_TEIL.rotation.set(0, z.dreh * GRAD, Math.sin(t * 0.5) * (laut ? 0.12 : 0.04), 'YXZ');
      Z_TEIL.scale.setScalar(z.mass * (faktoren[nummern[i]] ?? 1));
      Z_TEIL.updateMatrix();
      for (const n of netze) {
        Z_GANZ.multiplyMatrices(Z_TEIL.matrix, n.grund);
        n.netz.setMatrixAt(i, Z_GANZ);
      }
    }
    for (const n of netze) n.netz.instanceMatrix.needsUpdate = true;
  });
  if (zuschauer.length === 0) return null;
  return (
    <>
      {netze.map((n, i) => (
        <primitive key={i} object={n.netz} />
      ))}
    </>
  );
}

/** Mehr Punktlichter zünden die Laternen nicht an: Jedes rechnet in jedem Bildpunkt der Szene mit. */
const PUNKTLICHTER = 4;

/**
 * Der Abend: Um jeden Laternenkopf liegt ein weicher Schein, und ein paar
 * der Laternen werfen wirklich Licht auf Platz und Bahn.
 */
function Laternenschein({ lichter, farbe }: { lichter: Kulisse['lichter']; farbe: string }): React.JSX.Element {
  const schein = useGemalt(64, 64, (g) => {
    const v = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,255,255,1)');
    v.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
  });
  const lampen = useRef<(PointLight | null)[]>([]);
  // Gleichmäßig über die Laternen verteilt, damit nicht eine Ecke allein leuchtet.
  const hell = useMemo(() => {
    const zahl = Math.min(PUNKTLICHTER, lichter.length);
    return Array.from({ length: zahl }, (_, i) => lichter[Math.floor((i * lichter.length) / zahl)]);
  }, [lichter]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < hell.length; i += 1) {
      const l = lampen.current[i];
      // Ein leises Flackern, jede Laterne in ihrem Takt.
      if (l) l.intensity = 14 + Math.sin(t * 7 + i * 2.3) * 1.1 + Math.sin(t * 13.1 + i) * 0.6;
    }
  });
  return (
    <group>
      {lichter.map((l, i) => (
        <sprite key={i} position={[l.x, l.hoch, l.y]} scale={[2.6, 2.6, 1]}>
          <spriteMaterial map={schein} color={farbe} transparent blending={AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
      ))}
      {hell.map((l, i) => (
        <pointLight
          key={i}
          ref={(p) => {
            lampen.current[i] = p;
          }}
          position={[l.x, l.hoch, l.y]}
          color={farbe}
          intensity={14}
          distance={11}
          decay={1.8}
        />
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Alles zusammen
 * ----------------------------------------------------------------------- */

export function Umgebung({
  breite,
  hoehe,
  kurs,
  kulisse,
  plan,
  faktoren,
  modelle,
  kacheln,
  jubel,
}: {
  breite: number;
  hoehe: number;
  kurs: Kurs3d;
  kulisse: Kulisse;
  /** Welche Nummer jedes Teil im Feld der Faktoren hat (kulisse.ts). */
  plan: Deckungsplan;
  /** Je Teil, wie groß es gerade gezeigt wird; die Bühne schreibt, die Scharen lesen. */
  faktoren: Float32Array;
  modelle: Readonly<Record<string, Object3D>>;
  kacheln: Kacheln;
  jubel: React.MutableRefObject<boolean>;
}): React.JSX.Element {
  const mx = breite / 2;
  const mz = hoehe / 2;
  const [himmelOben, setHimmelOben] = useState(kurs.licht.himmelOben);
  useEffect(() => setHimmelOben(kurs.licht.himmelOben), [kurs]);
  const ketten = useMemo(
    () =>
      kulisse.wimpel.map((w) => ({
        von: [w.von[0], w.hoch, w.von[1]] as [number, number, number],
        nach: [w.nach[0], w.hoch, w.nach[1]] as [number, number, number],
      })),
    [kulisse.wimpel],
  );
  // Die Teile nach Modell sortiert: je Modell eine Schar.
  const scharen = useMemo(() => {
    const nach = new Map<string, Scharteil[]>();
    kulisse.teile.forEach((t, i) => {
      const liste = nach.get(t.modell) ?? [];
      liste.push({ x: t.x, y: t.y, mass: t.mass, dreh: t.dreh, nr: plan.teil[i] });
      nach.set(t.modell, liste);
    });
    return [...nach.entries()];
  }, [kulisse.teile, plan.teil]);
  const zuschauer = modelle[kurs.modelle.zuschauer.modell];
  return (
    <group>
      <Himmel oben={himmelOben} unten={kurs.licht.dunst} />
      <Panorama kurs={kurs} mx={mx} mz={mz} onHimmel={setHimmelOben} />
      {kurs.licht.wolken > 0 && <Wolken mx={mx} mz={mz} farbe={kurs.licht.wolkenfarbe} deckkraft={kurs.licht.wolken} />}
      <Boden breite={breite} hoehe={hoehe} kurs={kurs} kacheln={kacheln} />
      <Umlandleben breite={breite} hoehe={hoehe} kurs={kurs} />
      {kurs.licht.glitzer && <Glitzer breite={breite} hoehe={hoehe} />}
      {scharen.map(([name, teile]) => {
        const modell = modelle[name];
        return modell ? <Modellschar key={name} modell={modell} teile={teile} faktoren={faktoren} /> : null;
      })}
      {zuschauer && <Zuschauerschar modell={zuschauer} zuschauer={kulisse.zuschauer} nummern={plan.zuschauer} faktoren={faktoren} jubel={jubel} />}
      {kulisse.fahnen.map((f, i) => (
        <group key={i} position={[f.x, 0, f.y]}>
          {kurs.advent ? <Adventskranz hoehe={f.hoehe} /> : <Fahne farbe={f.farbe} hoehe={f.hoehe} />}
        </group>
      ))}
      {ketten.map((k, i) => (
        <Wimpelkette key={i} von={k.von} nach={k.nach} farben={kurs.wimpel} birnen={kurs.advent?.birnen} />
      ))}
      {kurs.licht.laternenAn && <Laternenschein lichter={kulisse.lichter} farbe={kurs.licht.laternenfarbe} />}
    </group>
  );
}
