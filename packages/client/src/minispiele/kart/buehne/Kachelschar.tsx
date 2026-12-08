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
  /** Die Aufstellungen dieser Kachel — nur für `lebendig` gebraucht, das die Matrizen je Bild neu setzt. */
  ts: Scharteil[];
  grund: Matrix4[];
}

/**
 * Leichte Bewegung für Tiere (Robin, 08.12.2026: Die Tiere sah man aus dem Kart kaum — sie standen wie
 * ausgestopft). Kein Skelett, nur das ganze Modell um seinen Fuß: Grasen nickt langsam und dreht sich ein
 * wenig, Picken nickt schnell und kurz, Hüpfen hebt kleine Tiere ab und zu an. Jede Instanz hat ihre eigene
 * Phase aus ihrer Lage, sonst nickte die ganze Herde im Gleichtakt.
 */
export type Lebendig = 'grasen' | 'picken' | 'huepfen';
/** Nur Kacheln in dieser Nähe bewegen sich: Weiter weg sieht man die paar Grad nicht, und jede Matrix kostet. */
const LEBEN_BIS = 90;
const QUER = new Vector3(1, 0, 0);
const NICK = new Quaternion();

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

/** Setzt die Matrizen der nahen Kacheln für dieses Bild neu (nur die volle Fassung — ferne Kacheln stehen still). */
function bewege(kacheln: readonly Kachel[], art: Lebendig, kx: number, kz: number, t: number): void {
  for (const k of kacheln) {
    if (!k.nah?.visible || (k.mx - kx) ** 2 + (k.mz - kz) ** 2 > (LEBEN_BIS + KACHEL * 0.71) ** 2) continue;
    k.ts.forEach((teil, n) => {
      const phase = (teil.x * 12.9898 + teil.y * 78.233) % 6.283;
      let gier = 0;
      let nick = 0;
      let hub = 0;
      if (art === 'grasen') {
        gier = Math.sin(t * 0.35 + phase) * 7;
        // Meist steht der Kopf oben; nur in einem Teil des Takts senkt er sich (hoch gepotenzt → kurze Senke).
        nick = Math.max(0, Math.sin(t * 0.6 + phase * 2)) ** 6 * 7;
      } else if (art === 'picken') {
        gier = Math.sin(t * 0.8 + phase) * 20;
        nick = Math.max(0, Math.sin(t * 3.2 + phase * 3)) ** 8 * 22;
      } else {
        gier = Math.sin(t * 0.5 + phase) * 12;
        hub = Math.max(0, Math.sin(t * 2.4 + phase * 2)) ** 10 * 0.28 * teil.mass;
      }
      ORT.set(teil.x, (teil.boden ?? 0) + hub, teil.y);
      DREH.setFromAxisAngle(HOCH, (teil.dreh + gier) * GRAD);
      NICK.setFromAxisAngle(QUER, nick * GRAD);
      DREH.multiply(NICK);
      // Atmen: kaum sichtbar, aber es nimmt dem Stillstand das Ausgestopfte.
      const atem = 1 + Math.sin(t * 1.3 + phase) * 0.012;
      MASS.set(teil.mass * (teil.breit ?? 1) * atem, teil.mass * (2 - atem), teil.mass * (teil.lang ?? teil.breit ?? 1) * atem);
      TEIL.compose(ORT, DREH, MASS);
      k.netze.forEach((netz, m) => {
        GANZ.multiplyMatrices(TEIL, k.grund[m]!);
        netz.setMatrixAt(n, GANZ);
      });
    });
    for (const netz of k.netze) netz.instanceMatrix.needsUpdate = true;
  }
}

export function Kachelschar({
  name,
  modell,
  fern,
  teile,
  sicht,
  schatten = true,
  lebendig,
}: {
  name: string;
  modell: Object3D;
  /** Leichte Fassung desselben Modells für ferne Kacheln; ohne sie bleibt es überall beim vollen Modell. */
  fern?: Object3D | undefined;
  teile: readonly Scharteil[];
  sicht: number;
  schatten?: boolean;
  lebendig?: Lebendig | undefined;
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
      liste.push({ nah: null, weit: null, mx: (i + 0.5) * KACHEL, mz: (j + 0.5) * KACHEL, netze: baue(ts, voll, schatten), fernNetze: baue(ts, leicht, false), ts, grund: voll.map((v) => v.grund) });
    }
    return liste;
  }, [name, modell, fern, teile, schatten]);
  useEffect(() => () => kacheln.forEach((k) => [...k.netze, ...k.fernNetze].forEach((n) => n.dispose())), [kacheln]);

  // Ferne Kacheln aus: Das Frustum allein behält alles bis zur fernen Ebene (1000) im Bild.
  const zuletzt = useRef(0);
  useFrame(({ camera, clock }) => {
    if (lebendig) bewege(kacheln, lebendig, camera.position.x, camera.position.z, clock.elapsedTime);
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
