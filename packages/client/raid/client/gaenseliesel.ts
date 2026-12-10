// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/gaenseliesel.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Gänseliesel auf dem Brunnen am Markt: Bronzefigur als Tripo-Modell (10.12.2026) statt der Kegel und Achtecke aus dem Backen.
// Brunnen, Schale, Säule und Laube bleiben gebacken (wahrzeichen.ts, gaenseliesel); hier nur die Figur auf dem Säulenkopf.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Brunnenmitte wie in wahrzeichen.ts (BRUNNEN_GAENSELIESEL), Säulenkopf 3,3 m über dem Boden */
const X = -135.79, Y = 480.69, SOCKEL = 3.3, HOCH = 1.45;
/** Blick nach Südwesten zum Rathaus; gespiegelt, damit die Gans (nicht der Korb) zum Markt zeigt (Foto markt_gaenseliesel.jpg) */
const DREHUNG = Math.PI, GESPIEGELT = true;

export function gaenseliesel(szene: THREE.Scene, hoehe: (x: number, y: number) => number): void {
  // Tripo-Export ist meshopt-gepackt (EXT_meshopt_compression)
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/gaenseliesel.glb').then((g) => {
    const m = g.scene;
    let box = new THREE.Box3().setFromObject(m);
    const sk = HOCH / (box.max.y - box.min.y);
    m.scale.set(GESPIEGELT ? -sk : sk, sk, sk);
    const halter = new THREE.Group();
    halter.add(m);
    halter.rotation.y = DREHUNG;
    halter.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(halter);
    halter.position.set(X - (box.min.x + box.max.x) / 2, hoehe(X, Y) + SOCKEL - box.min.y, -Y - (box.min.z + box.max.z) / 2);
    m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    szene.add(halter);
  }).catch(() => { /* ohne Modell steht nur der leere Säulenkopf */ });
}
