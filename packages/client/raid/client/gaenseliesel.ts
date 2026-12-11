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
  /** Höhen sind absolut (Weltkoordinate wie LoD2), nicht über dem Gelände */
  absolut?: boolean;
  /** Faktor auf die Modell-x-Achse nach dem Einpassen (z. B. Relief zu tief) */
  quetschX?: number;
  /** nur auf PC (Handy = einfache Grafik) */
  nurPc?: boolean;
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
  { datei: 'liesellaube', x: -135.79, y: 480.69, sockel: 2.25, hoch: 5.4, stauch: 1.2, drehung: 0 }, // Tripo v2 (11.12.): Ranken, Goldkrone; im Foto schlanker und höher → gestreckt
  // Löwe auf dem Sockel vor der Treppenwange (Sockeloberkante 1,1 m), sitzend, Blick nach Süden zum Markt
  // (Foto rathaus_gaenseliesel.jpg); Modell blickt in +x, -90° dreht den Blick nach Süden (+z)
  { datei: 'rathausloewe', x: -148.8, y: 475.85, sockel: 1.1, hoch: 0.95, drehung: -Math.PI / 2 },
  // Giebelrelief der Aula (Foto aula.jpg): Maße aus LoD2 DENILD5500003BZ4 (Giebelfuß A = 50,53/614,88, Front nach (0,40/-0,92),
  // Breite 16,93 m, Traufe 16,09 m und First 19,29 m über Boden 11,47); Relief 15,4 m breit, 2,6 m hoch, knapp vor dem Giebelfeld;
  // Tripo-Modell liegt längs z mit der Bildseite nach x, daher Drehung -1,157 (x → Giebelnormale) und Tiefe auf 0,7 m gequetscht
  { datei: 'aularelief', x: 58.35, y: 618.04, sockel: 11.47 + 16.09 + 0.12, absolut: true, breit: 13.6, hoch: 2.65, quetschX: 0.2, drehung: -1.157, ton: [2.0, 1.95, 1.8] },
  // Junkernschänke (Foto junkernschaenke.jpg): Steinportal am fernen Ende der Langseite (u = 21,3 m, LoD2 DENILD5500003Aca),
  // Tripo-Modell längs z mit der Bildseite nach x → Drehung 0,275 (x → Wandnormale 0,96/0,27), Tiefe gequetscht
  { datei: 'junkernportal', x: -30.94, y: 605.89, sockel: -0.05, hoch: 3.4, quetschX: 0.4, drehung: 0.275 },
  // geschnitzte, bunt gefasste Figuren in den Nischen des Eckerkers (1. OG), Lage aus dem Feldraster des Fachwerk-Shaders
  // (Felder mit fi mod 4 = 0/3 im Schmuckbereich, Erkerplatte 0,4 m vor der Wand); Füße über Nischensockel = Boden 10,4 + 4,79
  ...([[-25.01, 586.04, 1.847], [-25.99, 589.49, 1.847], [-26.31, 590.64, 1.847], [-26.73, 584.3, 0.367], [-25.66, 584.71, 0.367]] as const).map(
    ([x, y, drehung]): Figur => ({ datei: 'junkernfigur', x, y, sockel: 15.17, absolut: true, hoch: 1.3, drehung, ton: [1.7, 1.6, 1.5], nurPc: true })),
];

function setzen(szene: THREE.Scene, hoehe: (x: number, y: number) => number, f: Figur): void {
  // Tripo-Export ist meshopt-gepackt (EXT_meshopt_compression)
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`modelle/${f.datei}.glb`).then((g) => {
    const m = g.scene;
    let box = new THREE.Box3().setFromObject(m);
    const sk = f.breit ? f.breit / Math.max(box.max.x - box.min.x, box.max.z - box.min.z) : (f.hoch ?? 1) / (box.max.y - box.min.y);
    // Breite und Höhe beide gegeben: Höhe getrennt einpassen (Giebelrelief)
    const sy = f.breit && f.hoch ? f.hoch / (box.max.y - box.min.y) : sk * (f.stauch ?? 1);
    m.scale.set((f.gespiegelt ? -sk : sk) * (f.quetschX ?? 1), sy, sk);
    const halter = new THREE.Group();
    halter.add(m);
    halter.rotation.y = f.drehung;
    halter.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(halter);
    const g0 = f.absolut ? 0 : hoehe(f.x, f.y);
    const y0 = f.oben !== undefined ? g0 + f.oben - box.max.y : g0 + f.sockel - box.min.y;
    halter.position.set(f.x - (box.min.x + box.max.x) / 2, y0, -f.y - (box.min.z + box.max.z) / 2);
    m.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      me.castShadow = true; me.receiveShadow = true;
      if (f.ton) for (const mat of [me.material].flat() as THREE.MeshStandardMaterial[]) mat.color?.multiply(new THREE.Color(...f.ton));
    });
    szene.add(halter);
  }).catch(() => { /* ohne Modell bleibt nur der leere Sockel */ });
}

export function gaenseliesel(szene: THREE.Scene, hoehe: (x: number, y: number) => number, handy = false): void {
  for (const f of FIGUREN) if (!(handy && f.nurPc)) setzen(szene, hoehe, f);
}
