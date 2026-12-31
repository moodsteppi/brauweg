// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/feuerstellen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Feuertonnen der Überlebenden (Plätze: gemeinsam/feuertonnen.ts): Tag und Nacht am Brennen (Flammen, Glut, Rauchsäule, nachts Feuerlicht an
// den Fassaden über stimmung.ts von Codex). Nur Bild, keine Spiellogik: Lage fest aus den Straßen (gleicher Zufall bei allen Spielern).
import * as THREE from 'three';
import type { Stimmung } from './stimmung.ts';

/** orte: aus weltAus (gemeinsam/feuertonnen.ts, auch Kollision); brennen: Handy nur jede zweite (Feuer kosten Teilchen) */
export function feuertonnenSetzen(szene: THREE.Scene, stimmung: Stimmung, orte: [number, number][], hoehe: (x: number, y: number) => number, brennen = 1) {
  let s = 777; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // Tonnen als ein InstancedMesh (Mantel offen, Rost innen sichtbar) plus Ringe
  const mantel = new THREE.CylinderGeometry(0.42, 0.39, 0.88, 14, 1, true); mantel.translate(0, 0.44, 0);
  const blech = new THREE.MeshStandardMaterial({ color: 0x6a4434, roughness: 0.8, metalness: 0.3, side: THREE.DoubleSide });
  const ring = new THREE.TorusGeometry(0.415, 0.03, 5, 14); ring.rotateX(Math.PI / 2);
  const rand = new THREE.MeshStandardMaterial({ color: 0x4a3a36, roughness: 0.7, metalness: 0.4 });
  const tonnen = new THREE.InstancedMesh(mantel, blech, orte.length), ringe = new THREE.InstancedMesh(ring, rand, orte.length * 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  orte.forEach(([x, y], n) => {
    const h = hoehe(x, y);
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, z() * 6.28);
    tonnen.setMatrixAt(n, m.compose(new THREE.Vector3(x, h, -y), q, new THREE.Vector3(1, 1, 1)));
    [0.1, 0.46, 0.87].forEach((ry, k) => ringe.setMatrixAt(n * 3 + k, m.makeTranslation(x, h + ry, -y)));
    if (n % brennen === 0) stimmung.feuer(new THREE.Vector3(x, h + 0.82, -y), 0.75);
  });
  tonnen.castShadow = ringe.castShadow = true; tonnen.receiveShadow = true;
  szene.add(tonnen, ringe);
  return orte;
}
