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
  /** Höhe der Figur in m (Modell wird darauf skaliert) */
  hoch: number;
  /** Drehung um die Hochachse; gespiegelt = Modell in x gespiegelt */
  drehung: number; gespiegelt?: boolean;
}

const FIGUREN: Figur[] = [
  // Brunnenmitte wie BRUNNEN_GAENSELIESEL, Säulenkopf 3,3 m; Blick nach Südwesten, gespiegelt, damit die Gans (nicht der Korb)
  // zum Markt zeigt (Foto markt_gaenseliesel.jpg)
  { datei: 'gaenseliesel', x: -135.79, y: 480.69, sockel: 3.3, hoch: 1.45, drehung: Math.PI, gespiegelt: true },
  // Schmiedeeiserne Laube über der Figur: von der Schale (2,25 m) bis zur Spitze (7,85 m), ersetzt die gebackene
  // (wahrzeichen.ts LAUBE_MODELL)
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
    const sk = f.hoch / (box.max.y - box.min.y);
    m.scale.set(f.gespiegelt ? -sk : sk, sk, sk);
    const halter = new THREE.Group();
    halter.add(m);
    halter.rotation.y = f.drehung;
    halter.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(halter);
    halter.position.set(f.x - (box.min.x + box.max.x) / 2, hoehe(f.x, f.y) + f.sockel - box.min.y, -f.y - (box.min.z + box.max.z) / 2);
    m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    szene.add(halter);
  }).catch(() => { /* ohne Modell bleibt nur der leere Sockel */ });
}

export function gaenseliesel(szene: THREE.Scene, hoehe: (x: number, y: number) => number): void {
  for (const f of FIGUREN) setzen(szene, hoehe, f);
}
