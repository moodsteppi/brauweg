/**
 * Stoffe der 3D-Bühne: Kacheln laden, Körper bekacheln, Modelle laden.
 *
 * Drei Regeln aus `CLAUDE.md` („Was regelmäßig Zeit kostet") stecken hier,
 * damit sie nicht in jedem Bauteil neu bedacht werden müssen:
 *  - **Geladen wird in einem Effekt**, nicht über `useTexture`/`useGLTF`.
 *    Es gibt nichts anzuhalten; bis das Bild da ist, steht eine Farbfläche,
 *    und ein Modell, das fehlt, erscheint einfach nicht.
 *  - **Eine Textur je Datei, nie `clone()` je Instanz.** Wie oft sie kachelt,
 *    steht in den UV-Koordinaten der Geometrie (`weltUV`), nicht in `repeat`.
 *    Springt für zwei Rollen dieselbe Ersatzdatei ein, teilen sie sich EINE
 *    Textur.
 *  - **Ein Modell je Datei.** Vielfaches steht als `InstancedMesh` da
 *    (`Modellschar`): ein Zeichenaufruf je Modell statt einer je Aufstellung.
 *
 * Seit es mehrere Kurse gibt, kommt jede Datei aus dem Ordner ihres Kurses
 * (kurse3d.ts) — und fehlt sie dort, springt die genannte Burghof-Datei oder
 * eine Farbe ein. Ein Kurs, dessen Grafik noch nicht geliefert ist, steht
 * also trotzdem ordentlich da.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  SkinnedMesh,
  Texture,
  TextureLoader,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import type { Netzdaten } from './gelaendenetz';
import { KACHELROLLEN, type Kachelrolle, type Kurs3d, kursVon } from './kurse3d';

export const BILDER = '/golf/neu';

/**
 * Ordner eines Kurses unter `/golf/neu`; der Burghof liegt direkt darin.
 * Ein Ordner mit führendem `/` gilt absolut. Das Kartrennen lädt so seine eigenen
 * Modelle aus `/kart/modelle` über `useModelle`, ohne einen Golfkurs zu sein.
 */
export function kursordner(ordner: string): string {
  if (ordner.startsWith('/')) return ordner;
  return ordner === '' ? BILDER : `${BILDER}/${ordner}`;
}

/* --------------------------------------------------------------------------
 * Kacheln
 * ----------------------------------------------------------------------- */

/** Eine Kachel, wie die Bühne sie braucht: das Bild (falls da), der Ton darüber und die Farbe ohne Bild. */
export interface Kachel {
  bild: Texture | null;
  ton: string;
  farbe: string;
}

export type Kacheln = Readonly<Record<Kachelrolle, Kachel>>;

function ladeBild(url: string): Promise<Texture | null> {
  return new Promise((fertig) => {
    new TextureLoader().load(
      url,
      (t) => fertig(t),
      undefined,
      // Fehlt die Datei, ist das kein Fehler: Dann springt der Ersatz ein.
      () => fertig(null),
    );
  });
}

/**
 * Lädt die Kacheln eines Kurses, jede Datei einmal. Solange (oder falls) ein
 * Bild fehlt, trägt die Kachel nur ihre Farbe.
 *
 * `rollen` nennt, was gebraucht wird — das Dach zum Beispiel nur, wenn ein
 * Turm aus Grundkörpern gebaut werden muss.
 */
export function useKacheln(kurs: Kurs3d, rollen: readonly Kachelrolle[] = KACHELROLLEN): Kacheln {
  const [bilder, setBilder] = useState<Partial<Record<Kachelrolle, { bild: Texture; ersatz: boolean }>>>({});
  // Schräg gesehen (Zielblick) verschwimmt eine Bodenkachel ohne das hier schon nach wenigen Metern.
  const scharf = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  const schluessel = rollen.join('|');
  useEffect(() => {
    let weg = false;
    const lager = new Map<string, Promise<Texture | null>>();
    const hole = (url: string): Promise<Texture | null> => {
      let p = lager.get(url);
      if (!p) {
        p = ladeBild(url).then((t) => {
          if (t) {
            t.wrapS = RepeatWrapping;
            t.wrapT = RepeatWrapping;
            t.colorSpace = SRGBColorSpace;
            t.anisotropy = Math.min(8, scharf);
          }
          return t;
        });
        lager.set(url, p);
      }
      return p;
    };
    for (const rolle of schluessel.split('|') as Kachelrolle[]) {
      const wahl = kurs.kacheln[rolle];
      if (!wahl) continue;
      const eigen = wahl.datei === null ? Promise.resolve(null) : hole(`${kursordner(kurs.ordner)}/${wahl.datei}.webp`);
      void eigen
        .then((t) => {
          if (t) return { bild: t, ersatz: false };
          if (wahl.ersatz === undefined) return null;
          return hole(`${BILDER}/${wahl.ersatz}.webp`).then((e) => (e ? { bild: e, ersatz: true } : null));
        })
        .then((ergebnis) => {
          if (weg || !ergebnis) return;
          setBilder((alt) => ({ ...alt, [rolle]: ergebnis }));
        });
    }
    return () => {
      weg = true;
      for (const p of lager.values()) void p.then((t) => t?.dispose());
      setBilder({});
    };
  }, [kurs, schluessel, scharf]);

  return useMemo(() => {
    const k = {} as Record<Kachelrolle, Kachel>;
    for (const rolle of KACHELROLLEN) {
      const wahl = kurs.kacheln[rolle];
      const da = bilder[rolle];
      k[rolle] = {
        bild: da?.bild ?? null,
        ton: da ? (da.ersatz ? (wahl.ersatzTon ?? '#ffffff') : (wahl.ton ?? '#ffffff')) : '#ffffff',
        farbe: wahl.farbe,
      };
    }
    return k;
  }, [kurs, bilder]);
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

/** Aus Zahlenfeldern (gelaendenetz.ts) wird eine Geometrie. Wer sie baut, entsorgt sie. */
export function netzGeometrie(daten: Netzdaten): BufferGeometry {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(daten.orte, 3));
  geo.setAttribute('normal', new BufferAttribute(daten.normalen, 3));
  geo.setAttribute('uv', new BufferAttribute(daten.uv, 2));
  geo.setIndex(new BufferAttribute(daten.index, 1));
  return geo;
}

const TON_A = new Color();
const TON_B = new Color();

/** Zwei Töne malgenommen, als Farbe für ein Material. */
function gemischt(a: string, b: string): string {
  TON_A.set(a);
  TON_B.set(b);
  return `#${TON_A.multiply(TON_B).getHexString()}`;
}

/**
 * Ein Material mit Kachel; ohne Bild die Ersatzfarbe. Der Schlüssel erzwingt
 * den Neubau, wenn das Bild kommt.
 */
export function Stoff({
  kachel,
  farbe,
  rau = 0.9,
  ton = '#ffffff',
  metall = 0,
  durchsicht,
  beidseitig = false,
}: {
  kachel: Kachel;
  /** Farbe ohne Bild; ohne Angabe die der Kachel. */
  farbe?: string;
  rau?: number;
  /** Tönt das Bild zusätzlich ab (wird mit ihm malgenommen). */
  ton?: string;
  metall?: number;
  /** Deckkraft unter 1 macht die Fläche durchsichtig (Wasser). */
  durchsicht?: number;
  beidseitig?: boolean;
}): React.JSX.Element {
  const hatBild = kachel.bild !== null;
  const tonung = useMemo(() => gemischt(kachel.ton, ton), [kachel.ton, ton]);
  return (
    <meshStandardMaterial
      key={hatBild ? 'bild' : 'farbe'}
      map={kachel.bild ?? undefined}
      color={hatBild ? tonung : (farbe ?? kachel.farbe)}
      roughness={rau}
      metalness={metall}
      transparent={durchsicht !== undefined && durchsicht < 1}
      opacity={durchsicht ?? 1}
      depthWrite={durchsicht === undefined || durchsicht >= 1}
      side={beidseitig ? DoubleSide : FrontSide}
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

/**
 * Gibt ein geladenes Modell restlos frei: jede Geometrie, jedes Material,
 * JEDE Textur daran (nicht nur `map` — ein GLTF bringt oft Normalen-,
 * Rauheits- oder Leuchtkarten mit) und die Knochentextur eines Skeletts.
 * Bis zum 29.11.2026 ging nur `map` weg; der Rest blieb bei jedem
 * Kurswechsel im Grafikspeicher liegen.
 *
 * Jedes Stück genau einmal: Materialien und Texturen teilen sich in einem
 * GLTF oft mehrere Netze.
 */
export function entsorgeModell(wurzel: Object3D): void {
  const geometrien = new Set<BufferGeometry>();
  const stoffe = new Set<Material>();
  const texturen = new Set<Texture>();
  wurzel.traverse((o) => {
    if (o instanceof SkinnedMesh) o.skeleton.dispose();
    if (!(o instanceof Mesh)) return;
    geometrien.add(o.geometry as BufferGeometry);
    for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as Material[]) stoffe.add(m);
  });
  for (const m of stoffe) {
    // Texturen hängen unter wechselnden Namen am Material (map, normalMap, emissiveMap …) — also jede Eigenschaft ansehen.
    for (const wert of Object.values(m)) if (wert instanceof Texture) texturen.add(wert);
  }
  for (const g of geometrien) g.dispose();
  for (const m of stoffe) m.dispose();
  for (const t of texturen) t.dispose();
}

/**
 * Hält ein geladenes Ding über die Lebenszeit eines Effekts: Kommt es an,
 * geht es an `setze`; beim Abbau wird es entsorgt — auch dann, wenn es erst
 * NACH dem Abbau eintrifft (sonst bliebe es für immer im Grafikspeicher).
 * Gibt die Abbaufunktion zurück.
 */
export function halteGeladen<T>(laden: Promise<T | null>, setze: (ding: T) => void, entsorge: (ding: T) => void): () => void {
  let abgebaut = false;
  let gehalten: T | null = null;
  void laden.then((ding) => {
    if (ding === null) return;
    if (abgebaut) {
      entsorge(ding);
      return;
    }
    gehalten = ding;
    setze(ding);
  });
  return () => {
    abgebaut = true;
    if (gehalten !== null) entsorge(gehalten);
    gehalten = null;
  };
}

function ladeModell(url: string): Promise<Object3D | null> {
  return new Promise((fertig) => {
    new GLTFLoader().load(
      url,
      (gltf) => {
        gltf.scene.traverse((o) => {
          if (o instanceof Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        fertig(gltf.scene);
      },
      undefined,
      () => fertig(null),
    );
  });
}

export interface Modellstand {
  /** Die geladenen Modelle unter dem Namen, unter dem der Kurs sie führt. */
  modelle: Readonly<Record<string, Object3D>>;
  /** Jeder Wunsch ist erledigt — geladen, durch den Ersatz gedeckt oder gescheitert. */
  fertig: boolean;
}

/**
 * Lädt die genannten Modelle aus dem Ordner des Kurses, jede Datei einmal.
 * Fehlt eines, springt sein Ersatz aus dem Burghof ein; fehlt auch der (oder
 * ist keiner genannt), steht das Modell einfach nicht in der Antwort — die
 * Bühne zeigt dann an der Stelle nichts, statt anzuhalten.
 */
export function useModelle(wuensche: readonly { modell: string; ersatz?: string }[], ordner: string): Modellstand {
  const schluessel = `${ordner}#${wuensche.map((w) => `${w.modell}>${w.ersatz ?? ''}`).join('|')}`;
  const [stand, setStand] = useState<{ schluessel: string; modelle: Record<string, Object3D>; offen: number }>({
    schluessel: '',
    modelle: {},
    offen: 1,
  });
  useEffect(() => {
    let weg = false;
    const [ordnerTeil, liste] = schluessel.split('#');
    const paare = liste
      .split('|')
      .filter(Boolean)
      .map((p) => p.split('>') as [string, string]);
    const lager = new Map<string, Promise<Object3D | null>>();
    const hole = (url: string): Promise<Object3D | null> => {
      let p = lager.get(url);
      if (!p) {
        p = ladeModell(url);
        lager.set(url, p);
      }
      return p;
    };
    setStand({ schluessel, modelle: {}, offen: paare.length });
    for (const [name, ersatz] of paare) {
      void hole(`${kursordner(ordnerTeil)}/modelle/${name}.glb`)
        .then((m) => {
          if (m || ersatz === '') return m;
          // `kurs/name` leiht bei einem anderen Kurs (kurse3d.ts, Vorratsteil.ersatz) — über dessen
          // Ordner, denn der Burghof hat keinen eigenen Unterordner.
          const [geliehenAus, geliehen] = ersatz.split('/');
          return hole(geliehen ? `${kursordner(kursVon(geliehenAus).ordner)}/modelle/${geliehen}.glb` : `${BILDER}/modelle/${ersatz}.glb`);
        })
        .then((m) => {
          if (weg) return;
          setStand((alt) => ({
            schluessel: alt.schluessel,
            modelle: m ? { ...alt.modelle, [name]: m } : alt.modelle,
            offen: alt.offen - 1,
          }));
        });
    }
    return () => {
      weg = true;
      const gesehen = new Set<Object3D>();
      for (const p of lager.values()) {
        void p.then((m) => {
          if (m && !gesehen.has(m)) {
            gesehen.add(m);
            entsorgeModell(m);
          }
        });
      }
    };
  }, [schluessel]);
  const aktuell = stand.schluessel === schluessel;
  return useMemo(
    () => ({ modelle: aktuell ? stand.modelle : {}, fertig: aktuell && stand.offen <= 0 }),
    [aktuell, stand.modelle, stand.offen],
  );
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

/** Ein Platz in einer Schar: Ort in Bahnkoordinaten, Maßstab, Drehung in Grad. */
export interface Scharteil {
  x: number;
  y: number;
  /** Höhe des Bodens, auf dem es steht. */
  boden?: number;
  mass: number;
  dreh: number;
  /** Breite im Verhältnis zur Höhe (1 = wie modelliert). Bisher nur die Kachelschar des Kartrennens wertet es aus:
   * Die Golfpalme ist für Bahnen gebaut, die man von oben sieht, und wirkt neben der Fahrbahn wie eine Ananas. */
  breit?: number;
  /** Tiefe (Modell-z) im Verhältnis zur Höhe, wenn sie von `breit` abweichen soll. Nur die Kachelschar des
   * Kartrennens wertet es aus: Der Höhlengang der Piratenbucht muss genau so lang sein wie die Höhle. */
  lang?: number;
  /** Stelle in `faktoren`, an der steht, wie groß das Teil gerade gezeigt wird (1 = ganz). */
  nr?: number;
}

const GRAD = Math.PI / 180;
const HOCHACHSE = new Vector3(0, 1, 0);
const M_ORT = new Vector3();
const M_DREH = new Quaternion();
const M_MASS = new Vector3();
const M_TEIL = new Matrix4();
const M_GANZ = new Matrix4();

/**
 * Viele Aufstellungen EINES Modells als `InstancedMesh`: ein Zeichenaufruf je
 * Netz des Modells, egal wie oft es dasteht.
 *
 * `faktoren` lässt einzelne Teile schrumpfen (die Kamera duckt weg, was den
 * Ball verdeckt). Geschrieben wird nur, wenn sich ein Faktor wirklich ändert;
 * im Ruhezustand kostet die Schar je Bild einen Vergleich je Teil.
 */
export function Modellschar({
  modell,
  teile,
  faktoren,
}: {
  modell: Object3D;
  teile: readonly Scharteil[];
  faktoren?: Float32Array;
}): React.JSX.Element | null {
  const netze = useMemo(() => {
    modell.updateMatrixWorld(true);
    const liste: { netz: InstancedMesh; grund: Matrix4 }[] = [];
    modell.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const netz = new InstancedMesh(o.geometry as BufferGeometry, o.material as Material | Material[], Math.max(1, teile.length));
      netz.count = teile.length;
      netz.castShadow = true;
      netz.receiveShadow = true;
      // Die Hülle der Schar ist die EINES Netzes am Ursprung; ohne das fiele die ganze Kulisse aus dem Bild, sobald der Ursprung es tut.
      netz.frustumCulled = false;
      liste.push({ netz, grund: o.matrixWorld.clone() });
    });
    return liste;
  }, [modell, teile.length]);
  const gesetzt = useRef<Float32Array>(new Float32Array(0));

  const setze = (i: number, faktor: number): void => {
    const t = teile[i];
    M_ORT.set(t.x, t.boden ?? 0, t.y);
    M_DREH.setFromAxisAngle(HOCHACHSE, t.dreh * GRAD);
    M_MASS.setScalar(t.mass * faktor);
    M_TEIL.compose(M_ORT, M_DREH, M_MASS);
    for (const n of netze) {
      M_GANZ.multiplyMatrices(M_TEIL, n.grund);
      n.netz.setMatrixAt(i, M_GANZ);
    }
  };

  /* Vor dem ersten Bild: Eine frische Schar stellt alle Teile in voller
     Größe an den Ursprung, und ein Bild lang stünde dort ein Haufen Häuser. */
  useLayoutEffect(() => {
    gesetzt.current = new Float32Array(teile.length).fill(1);
    for (let i = 0; i < teile.length; i += 1) setze(i, 1);
    for (const n of netze) n.netz.instanceMatrix.needsUpdate = true;
    // `setze` hängt nur an `netze` und `teile`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netze, teile]);
  useEffect(
    () => () => {
      for (const n of netze) n.netz.dispose();
    },
    [netze],
  );

  useFrame(() => {
    if (!faktoren || gesetzt.current.length !== teile.length) return;
    let neu = false;
    for (let i = 0; i < teile.length; i += 1) {
      const nr = teile[i].nr;
      if (nr === undefined) continue;
      const f = faktoren[nr];
      if (Math.abs(f - gesetzt.current[i]) < 0.004) continue;
      gesetzt.current[i] = f;
      setze(i, f);
      neu = true;
    }
    if (neu) for (const n of netze) n.netz.instanceMatrix.needsUpdate = true;
  });

  if (teile.length === 0) return null;
  return (
    <>
      {netze.map((n, i) => (
        <primitive key={i} object={n.netz} />
      ))}
    </>
  );
}
