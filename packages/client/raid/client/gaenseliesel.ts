// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/gaenseliesel.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Figuren als Tripo-Modelle statt Kegeln und Klötzen aus dem Backen (seit 10.12.2026):
// Gänseliesel auf dem Brunnen am Markt (Brunnen, Schale, Säule, Laube bleiben gebacken, wahrzeichen.ts gaenseliesel)
// und der Sandsteinlöwe am Fuß der Rathaustreppe (Sockel gebacken, wahrzeichen.ts rathausTreppe).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

interface Figur {
  datei: string;
  /** Mitte (x Ost, y Nord) und Standhöhe über dem Gelände */
  x: number; y: number; sockel: number;
  /** Höhe der Figur in m (Modell wird darauf skaliert); oder statt dessen `breit` (größere Grundrissseite) */
  hoch?: number; breit?: number;
  /** Oberkante über dem Gelände statt Standhöhe `sockel` (für Teile, die oben anschließen müssen) */
  oben?: number;
  /** Drehung um die Hochachse; gespiegelt = Modell in x gespiegelt */
  drehung: number; gespiegelt?: boolean;
  /** Farbton, mit der Tripo-Textur multipliziert (z. B. Patina) */
  ton?: [number, number, number];
  /** zusätzliche Stauchung in der Höhe (1 = Seitenverhältnis des Modells) */
  stauch?: number;
}

const FIGUREN: Figur[] = [
  // Brunnenmitte wie BRUNNEN_GAENSELIESEL, Säulenkopf 3,3 m; Blick nach Südwesten, gespiegelt, damit die Gans (nicht der Korb)
  // zum Markt zeigt (Foto markt_gaenseliesel.jpg)
  { datei: 'gaenseliesel', x: -135.79, y: 480.69, sockel: 3.3, hoch: 1.45, drehung: Math.PI, gespiegelt: true, ton: [0.72, 0.86, 0.8] }, // Foto: dunkle, grünliche Patina
  // Schmiedeeiserne Laube über der Figur: von der Schale (2,25 m) bis zur Spitze (7,85 m), ersetzt die gebackene
  // (wahrzeichen.ts LAUBE_MODELL)
  // Brunnenschale mit Masken und Rollwerk: 2,6 m breit, Oberkante 2,25 m (dort sitzt die Laube), ersetzt die gebackene
  // (wahrzeichen.ts SCHALE_MODELL)
  { datei: 'lieselschale', x: -135.79, y: 480.69, sockel: 0, oben: 2.25, breit: 2.6, stauch: 0.8, drehung: 0.02, ton: [3.2, 3.1, 2.9] }, // Tripo-Stein sehr dunkel, Foto hellgrau
  { datei: 'liesellaube', x: -135.79, y: 480.69, sockel: 2.25, hoch: 5.6, drehung: 0 },
  // Löwe auf dem Sockel vor der Treppenwange (Sockeloberkante 1,1 m), sitzend, Blick nach Süden zum Markt
  // (Foto rathaus_gaenseliesel.jpg); Modell blickt in +x, -90° dreht den Blick nach Süden (+z)
  { datei: 'rathausloewe', x: -148.8, y: 475.85, sockel: 1.1, hoch: 0.95, drehung: -Math.PI / 2 },
];

function setzen(szene: THREE.Scene, hoehe: (x: number, y: number) => number, f: Figur): void {
  // Tripo-Export ist meshopt-gepackt (EXT_meshopt_compression)
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`modelle/${f.datei}.glb`).then((g) => {
    const m = g.scene;
    let box = new THREE.Box3().setFromObject(m);
    const sk = f.breit ? f.breit / Math.max(box.max.x - box.min.x, box.max.z - box.min.z) : (f.hoch ?? 1) / (box.max.y - box.min.y);
    m.scale.set(f.gespiegelt ? -sk : sk, sk * (f.stauch ?? 1), sk);
    const halter = new THREE.Group();
    halter.add(m);
    halter.rotation.y = f.drehung;
    halter.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(halter);
    const y0 = f.oben !== undefined ? hoehe(f.x, f.y) + f.oben - box.max.y : hoehe(f.x, f.y) + f.sockel - box.min.y;
    halter.position.set(f.x - (box.min.x + box.max.x) / 2, y0, -f.y - (box.min.z + box.max.z) / 2);
    m.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      me.castShadow = true; me.receiveShadow = true;
      if (f.ton) for (const mat of [me.material].flat() as THREE.MeshStandardMaterial[]) mat.color?.multiply(new THREE.Color(...f.ton));
    });
    szene.add(halter);
  }).catch(() => { /* ohne Modell bleibt nur der leere Sockel */ });
}

export function gaenseliesel(szene: THREE.Scene, hoehe: (x: number, y: number) => number): void {
  for (const f of FIGUREN) setzen(szene, hoehe, f);
}
