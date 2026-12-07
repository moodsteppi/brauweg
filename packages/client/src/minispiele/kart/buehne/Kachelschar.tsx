/**
 * Instanzscharen in Kacheln (Grafik-Plan G6).
 *
 * `Modellschar` aus dem Golf zeichnet ALLE Aufstellungen eines Modells in einem
 * Aufruf und schaltet das Frustum-Culling ab: Für einen Golfkurs mit ein paar
 * Dutzend Teilen genau richtig. Die Kartstrecke hat seit G5 über 2.000 Teile
 * rundherum. Ohne Culling rechnet die Grafikkarte jedes Bild alle Dreiecke,
 * auch die hinter der Kamera, und im Schattenpass gleich noch einmal.
 *
 * Hier bekommt jede Kachel (`KACHEL` × `KACHEL`) ihre eigene Schar mit echter
 * Hülle über ihre Instanzen. three wirft dann ganze Kacheln weg, die nicht im
 * Blick liegen, und der Schattenpass, dessen Kasten dem Kart folgt, zeichnet
 * nur die Kacheln rund ums Kart. Was weiter weg ist als `sicht`, wird gar
 * nicht gezeichnet; dort liegt dichter Dunst.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { type BufferGeometry, type Group, InstancedMesh, type Material, Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from 'three';

import { type Scharteil } from '../../golf/neu/stoffe';
import { QUALITAET } from './qualitaet';

/** Kantenlänge einer Kachel. Größer heißt weniger Zeichenaufrufe, kleiner heißt genaueres Culling. */
const KACHEL = 70;

const GRAD = Math.PI / 180;
const HOCH = new Vector3(0, 1, 0);
const ORT = new Vector3();
const DREH = new Quaternion();
const MASS = new Vector3();
const TEIL = new Matrix4();
const GANZ = new Matrix4();

/**
 * Ab dieser Entfernung (Kamera zur Kachelmitte) zeigt eine Kachel die leichte Fassung (`fern`).
 * Die nächste Instanz einer solchen Kachel steht dann mindestens ~65 entfernt, wo man an einem
 * Haus mit 2.000 statt 8.000 Dreiecken keinen Unterschied mehr sieht.
 */
const NAH_BIS = QUALITAET.nahBis;

interface Kachel {
  nah: Group | null;
  weit: Group | null;
  mx: number;
  mz: number;
  netze: InstancedMesh[];
  fernNetze: InstancedMesh[];
}

interface Vorlage {
  geo: BufferGeometry;
  stoff: Material | Material[];
  grund: Matrix4;
}

function vorlagen(modell: Object3D): Vorlage[] {
  modell.updateMatrixWorld(true);
  const out: Vorlage[] = [];
  modell.traverse((o) => {
    if (o instanceof Mesh) out.push({ geo: o.geometry as BufferGeometry, stoff: o.material as Material | Material[], grund: o.matrixWorld.clone() });
  });
  return out;
}

export function Kachelschar({
  name,
  modell,
  fern,
  teile,
  sicht,
  schatten = true,
}: {
  name: string;
  modell: Object3D;
  /** Leichte Fassung desselben Modells für ferne Kacheln; ohne sie bleibt es überall beim vollen Modell. */
  fern?: Object3D | undefined;
  teile: readonly Scharteil[];
  sicht: number;
  schatten?: boolean;
}): React.JSX.Element {
  const kacheln = useMemo(() => {
    const voll = vorlagen(modell);
    const leicht = fern ? vorlagen(fern) : [];
    const nach = new Map<string, Scharteil[]>();
    for (const t of teile) {
      const k = `${Math.floor(t.x / KACHEL)},${Math.floor(t.y / KACHEL)}`;
      (nach.get(k) ?? nach.set(k, []).get(k)!).push(t);
    }
    const baue = (ts: Scharteil[], vs: Vorlage[], wurf: boolean): InstancedMesh[] =>
      vs.map(({ geo, stoff, grund }) => {
        const netz = new InstancedMesh(geo, stoff, ts.length);
        ts.forEach((t, n) => {
          ORT.set(t.x, t.boden ?? 0, t.y);
          DREH.setFromAxisAngle(HOCH, t.dreh * GRAD);
          MASS.set(t.mass * (t.breit ?? 1), t.mass, t.mass * (t.lang ?? t.breit ?? 1));
          TEIL.compose(ORT, DREH, MASS);
          GANZ.multiplyMatrices(TEIL, grund);
          netz.setMatrixAt(n, GANZ);
        });
        netz.instanceMatrix.needsUpdate = true;
        // Name des Modells: Ohne ihn ist eine Schar in der Leistungsmessung nur eine Punktzahl.
        netz.name = name;
        // Hülle über alle Instanzen der Kachel: Erst damit darf three die Kachel wegwerfen.
        netz.computeBoundingSphere();
        netz.computeBoundingBox();
        netz.castShadow = wurf;
        // SchattenAn (Glanzlicht) schaltet sonst alles Feste wieder auf Schattenwurf.
        netz.userData.keinSchatten = !wurf;
        netz.receiveShadow = true;
        return netz;
      });
    const liste: Kachel[] = [];
    for (const [k, ts] of nach) {
      const [i, j] = k.split(',').map(Number) as [number, number];
      // Ferne Kacheln liegen ohnehin außerhalb des Schattenkastens (±34 ums Kart): kein Wurf.
      liste.push({ nah: null, weit: null, mx: (i + 0.5) * KACHEL, mz: (j + 0.5) * KACHEL, netze: baue(ts, voll, schatten), fernNetze: baue(ts, leicht, false) });
    }
    return liste;
  }, [name, modell, fern, teile, schatten]);
  useEffect(() => () => kacheln.forEach((k) => [...k.netze, ...k.fernNetze].forEach((n) => n.dispose())), [kacheln]);

  // Ferne Kacheln aus: Das Frustum allein behält alles bis zur fernen Ebene (1000) im Bild.
  const zuletzt = useRef(0);
  useFrame(({ camera, clock }) => {
    if (clock.elapsedTime - zuletzt.current < 0.25) return;
    zuletzt.current = clock.elapsedTime;
    const grenze = (sicht + KACHEL * 0.71) ** 2;
    for (const k of kacheln) {
      const d = (k.mx - camera.position.x) ** 2 + (k.mz - camera.position.z) ** 2;
      const nah = k.fernNetze.length === 0 || d < NAH_BIS ** 2;
      if (k.nah) k.nah.visible = d < grenze && nah;
      if (k.weit) k.weit.visible = d < grenze && !nah;
    }
  });

  return (
    <>
      {kacheln.map((k, i) => (
        <group key={i}>
          <group ref={(g) => void (k.nah = g)}>
            {k.netze.map((n, m) => (
              <primitive key={m} object={n} />
            ))}
          </group>
          <group ref={(g) => void (k.weit = g)} visible={false}>
            {k.fernNetze.map((n, m) => (
              <primitive key={m} object={n} />
            ))}
          </group>
        </group>
      ))}
    </>
  );
}
