/**
 * Stoffe der 3D-Bühne: Kacheln laden, Körper bekacheln, Modelle laden.
 *
 * Drei Regeln aus `CLAUDE.md` („Was regelmäßig Zeit kostet") stecken hier,
 * damit sie nicht in jedem Bauteil neu bedacht werden müssen:
 *  - **Geladen wird in einem Effekt**, nicht über `useTexture`/`useGLTF`.
 *    Es gibt nichts anzuhalten; bis das Bild da ist, steht eine Farbfläche,
 *    und ein Modell, das fehlt, erscheint einfach nicht.
 *  - **Eine Textur je Datei, nie `clone()`.** Wie oft sie kachelt, steht in
 *    den UV-Koordinaten der Geometrie (`weltUV`), nicht in `repeat`.
 *  - **Ein Modell je Datei.** Jede Aufstellung ist eine Kopie des
 *    Szenenbaums, die sich Geometrie und Material mit dem Original teilt.
 */

import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import {
  type BufferGeometry,
  CanvasTexture,
  type Material,
  Mesh,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const BILDER = '/golf/neu';

/** Lädt eine kachelbare Textur; `null`, solange (oder falls) sie fehlt. */
export function useKachel(name: string): Texture | null {
  const [textur, setTextur] = useState<Texture | null>(null);
  // Schräg gesehen (Zielblick) verschwimmt eine Bodenkachel ohne das hier schon nach wenigen Metern.
  const scharf = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  useEffect(() => {
    let weg = false;
    let geladen: Texture | null = null;
    new TextureLoader().load(
      `${BILDER}/${name}.webp`,
      (t) => {
        if (weg) {
          t.dispose();
          return;
        }
        t.wrapS = RepeatWrapping;
        t.wrapT = RepeatWrapping;
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = Math.min(8, scharf);
        geladen = t;
        setTextur(t);
      },
      undefined,
      () => undefined,
    );
    return () => {
      weg = true;
      geladen?.dispose();
      setTextur(null);
    };
  }, [name, scharf]);
  return textur;
}

/**
 * Schreibt die UV-Koordinaten aus den Ortskoordinaten: eine Kachel je
 * `1 / proEinheit` Einheiten, auf jeder ebenen Seite gleich groß.
 *
 * Nur für Körper mit ebenen Seiten (Quader, Flächen). Auf einem Rund
 * verschmiert diese Projektion — dafür gibt es `rundUV`.
 */
export function weltUV<T extends BufferGeometry>(geo: T, proEinheit: number): T {
  const ort = geo.getAttribute('position');
  const normale = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < ort.count; i += 1) {
    const ax = Math.abs(normale.getX(i));
    const ay = Math.abs(normale.getY(i));
    const az = Math.abs(normale.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = ort.getX(i);
      v = ort.getZ(i);
    } else if (ax >= az) {
      u = ort.getZ(i);
      v = ort.getY(i);
    } else {
      u = ort.getX(i);
      v = ort.getY(i);
    }
    uv.setXY(i, u * proEinheit, v * proEinheit);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Bekachelt einen Zylinder oder Kegel rundherum: Die vorhandenen UV (0 bis 1
 * um den Umfang, 0 bis 1 über die Höhe) werden auf echte Längen gestreckt.
 * So laufen die Steinlagen einer Mauer waagerecht um den Turm, statt wie bei
 * `weltUV` an zwei Seiten zu verschmieren.
 */
export function rundUV<T extends BufferGeometry>(geo: T, umfang: number, hoehe: number, proEinheit: number): T {
  const uv = geo.getAttribute('uv');
  // Ganze Kacheln um den Umfang, sonst klafft an der Naht eine halbe.
  const rund = Math.max(1, Math.round(umfang * proEinheit));
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * rund, uv.getY(i) * hoehe * proEinheit);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Ein Material mit Kachel; ohne Kachel die Ersatzfarbe. Der Schlüssel erzwingt den Neubau, wenn das Bild kommt. */
export function Stoff({
  kachel,
  farbe,
  rau = 0.9,
  ton = '#ffffff',
}: {
  kachel: Texture | null;
  farbe: string;
  rau?: number;
  /** Tönt das Bild ab (wird mit ihm malgenommen). */
  ton?: string;
}): React.JSX.Element {
  return (
    <meshStandardMaterial
      key={kachel ? 'bild' : 'farbe'}
      map={kachel ?? undefined}
      color={kachel ? ton : farbe}
      roughness={rau}
      metalness={0}
    />
  );
}

/** Messing: ohne Umgebungskarte sähe echtes Metall schwarz aus, deshalb etwas Eigenleuchten. */
export function Messing(): React.JSX.Element {
  return <meshStandardMaterial color="#e2b25a" roughness={0.35} metalness={0.55} emissive="#6b4a12" emissiveIntensity={0.55} />;
}

/** Eine kleine Leinwand als Textur, einmal gemalt und beim Abbau entsorgt. */
export function useGemalt(breite: number, hoehe: number, male: (g: CanvasRenderingContext2D) => void, schluessel = ''): Texture {
  const textur = useMemo(() => {
    const leinwand = document.createElement('canvas');
    leinwand.width = breite;
    leinwand.height = hoehe;
    const g = leinwand.getContext('2d');
    if (g) male(g);
    const t = new CanvasTexture(leinwand);
    t.colorSpace = SRGBColorSpace;
    return t;
    // `male` ist bei jedem Aufruf eine neue Funktion; was sich wirklich ändert, sagt `schluessel`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breite, hoehe, schluessel]);
  useEffect(() => () => textur.dispose(), [textur]);
  return textur;
}

/* --------------------------------------------------------------------------
 * Modelle
 * ----------------------------------------------------------------------- */

function entsorge(wurzel: Object3D): void {
  wurzel.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    (o.geometry as BufferGeometry).dispose();
    const stoffe = (Array.isArray(o.material) ? o.material : [o.material]) as (Material & { map?: Texture | null })[];
    for (const m of stoffe) {
      m.map?.dispose();
      m.dispose();
    }
  });
}

/**
 * Lädt die genannten Modelle aus `/golf/neu/modelle/<name>.glb`, jedes
 * einmal. Was fehlt oder nicht lädt, steht einfach nicht in der Antwort —
 * die Bühne zeigt dann an der Stelle nichts, statt anzuhalten.
 */
export function useModelle(namen: readonly string[]): Readonly<Record<string, Object3D>> {
  const schluessel = [...new Set(namen)].sort().join('|');
  const [modelle, setModelle] = useState<Record<string, Object3D>>({});
  useEffect(() => {
    let weg = false;
    const geladen: Object3D[] = [];
    const lader = new GLTFLoader();
    for (const name of schluessel.split('|').filter(Boolean)) {
      lader.load(
        `${BILDER}/modelle/${name}.glb`,
        (gltf) => {
          if (weg) {
            entsorge(gltf.scene);
            return;
          }
          gltf.scene.traverse((o) => {
            if (o instanceof Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          geladen.push(gltf.scene);
          setModelle((alt) => ({ ...alt, [name]: gltf.scene }));
        },
        undefined,
        () => undefined,
      );
    }
    return () => {
      weg = true;
      for (const m of geladen) entsorge(m);
      setModelle({});
    };
  }, [schluessel]);
  return modelle;
}

/** Eine Aufstellung eines geladenen Modells. Teilt Geometrie und Material mit dem Original. */
export function Aufstellung({
  modell,
  ort,
  hoehe,
  dreh = 0,
}: {
  modell: Object3D;
  ort: [number, number, number];
  /** Die Modelle sind auf Höhe 1 genormt; das ist die Höhe in Einheiten. */
  hoehe: number;
  /** Drehung um die Hochachse, in Bogenmaß. */
  dreh?: number;
}): React.JSX.Element {
  const kopie = useMemo(() => modell.clone(true), [modell]);
  return <primitive object={kopie} position={ort} rotation-y={dreh} scale={hoehe} />;
}
