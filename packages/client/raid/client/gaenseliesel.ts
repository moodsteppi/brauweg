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
  /** Türloch (m, nach dem Einpassen): Dreiecke mittig quer zur Bildseite (|z| < breit/2) unterhalb `hoch` über der Unterkante
   *  entfernen – für Portale, hinter denen eine begehbare Tür liegt (Türblatt des Modells stand sonst geschlossen davor) */
  tuerLoch?: { breit: number; hoch: number };
  /** Laubenform: Krone ab Höhenanteil `ab` gestreckt (beginnt bei `neu`), unten um `weit` ausgestellt, oben spitz */
  laterne?: { ab: number; neu: number; weit: number };
}

const FIGUREN: Figur[] = [
  // „Der Tanz“ (Bernd Altenstein, 1982) am Nabel, Kreuzung Weender-/Prinzen-/Theaterstraße: Paar nimmt sich die Masken ab, Kind drängt
  // dazwischen. Ort und Höhe aus dem Foto weender.jpg zurückgerechnet; Kollision in wahrzeichen.ts (handelshof)
  { datei: 'nabel', x: -135.4, y: 677.3, sockel: -0.03, hoch: 2.95, drehung: 1.85, ton: [1.9, 1.75, 1.5] },
  // Brunnenmitte wie BRUNNEN_GAENSELIESEL, Säulenkopf 3,3 m; Blick nach Südwesten, gespiegelt, damit die Gans (nicht der Korb)
  // zum Markt zeigt (Foto markt_gaenseliesel.jpg)
  { datei: 'gaenseliesel', x: -135.79, y: 480.69, sockel: 3.3, hoch: 1.45, drehung: Math.PI, gespiegelt: true, ton: [0.72, 0.86, 0.8] }, // Foto: dunkle, grünliche Patina
  // Schmiedeeiserne Laube über der Figur: von der Schale (2,25 m) bis zur Spitze (7,85 m), ersetzt die gebackene
  // (wahrzeichen.ts LAUBE_MODELL)
  // Brunnenschale mit Masken und Rollwerk: 2,6 m breit, Oberkante 2,25 m (dort sitzt die Laube), ersetzt die gebackene
  // (wahrzeichen.ts SCHALE_MODELL)
  { datei: 'lieselschale', x: -135.79, y: 480.69, sockel: 0, oben: 2.25, breit: 2.6, stauch: 0.8, drehung: 0.02, ton: [3.2, 3.1, 2.9] }, // Tripo-Stein sehr dunkel, Foto hellgrau
  // Tripo v2 (11.12.): Ranken, Goldkrone. 11.12. abends: im Foto markt_gaenseliesel.jpg ist die Krone kaum breiter als die Schale
  // (Stützen ~0,85 × Schalenbreite), unsere war ~1,6-mal so breit → Breite fest 3,0 m, Höhe 6,5 m wie vorher (5,4 × 1,2)
  { datei: 'liesellaube', x: -135.79, y: 480.69, sockel: 2.25, hoch: 6.48, breit: 2.8, drehung: 0, laterne: { ab: 0.56, neu: 0.4, weit: 0.15 } }, // 19:30: schlanker (Foto: Krone kaum breiter als die Schale)
  // Löwe auf dem Sockel vor der Treppenwange (Sockeloberkante 1,1 m), sitzend, Blick nach Süden zum Markt
  // (Foto rathaus_gaenseliesel.jpg); Modell blickt in +x, -90° dreht den Blick nach Süden (+z)
  { datei: 'rathausloewe', x: -150.45, y: 474.45, sockel: 10.76, absolut: true, hoch: 1.5, drehung: -Math.PI / 2 },
  { datei: 'rathausloewe', x: -149.75, y: 511.25, sockel: 10.76, absolut: true, hoch: 1.5, drehung: -Math.PI / 2 },
  // Giebelrelief der Aula (Foto aula.jpg): Maße aus LoD2 DENILD5500003BZ4 (Giebelfuß A = 50,53/614,88, Front nach (0,40/-0,92),
  // Breite 16,93 m, First 19,29 m über Boden 11,47, Giebelfuß 15,5 m laut Foto); die Fußleiste des Modells (0,7 m) ist abgeschnitten;
  // Tripo-Modell liegt längs z mit der Bildseite nach x, daher Drehung -1,157 (x → Giebelnormale) und Tiefe auf 0,7 m gequetscht
  { datei: 'aularelief', x: 58.35, y: 618.04, sockel: 11.47 + 15.5 - 0.84, absolut: true, breit: 14.8, hoch: 4.2, quetschX: 0.2, drehung: -1.157, tuerLoch: { breit: 30, hoch: 0.86 }, ton: [2.0, 2.1, 2.4] },
  // Junkernschänke (Foto junkernschaenke.jpg): Steinportal auf der kurzen Südseite an der Barfüßerstraße (13.12. umgezogen: die
  // Portalseite im Foto trägt das Straßenschild „Barfüßerstr.“ und ist die kurze; vorher am fernen Ende der Langseite an der Jüdenstraße),
  // 22.12. in den Westflügel gerückt (LoD2 DENILD5500003Aca (-34,97/581,62)–(-38,29/580,34), 1,4 m neben der Fuge; im Foto steht es dort),
  // Mitte 0,24 m vor der Wand (Rückseite sonst 7 cm in der Gaststube), Türblatt ausgeschnitten (dahinter die begehbare Tür); Tripo-Modell längs z mit der Bildseite nach x → Drehung atan2(-0,93; 0,36) = -1,204, Tiefe gequetscht
  { datei: 'junkernportal', x: -36.19, y: 580.89, sockel: -0.05, hoch: 3.4, quetschX: 0.4, drehung: -1.204, tuerLoch: { breit: 1.34, hoch: 2.17 } },
  // geschnitzte, bunt gefasste Figuren in den Nischen des Eckerkers (1. OG), Lage aus dem Feldraster des Fachwerk-Shaders
  // (Felder mit fi mod 4 = 0/3 im Schmuckbereich, Erkerplatte 0,4 m vor der Wand); Füße über Nischensockel = Boden 10,4 + 4,79
  // 12.12.: Foto (runde16/jk_fig_foto.jpg) – Figuren stehen klein auf den bunten Pilastern neben den Tafeln, nicht mitten in den Feldern:
  // je ein halbes Feld (0,59 m) von der Feldmitte nach außen, 0,72 m statt ~1 m hoch, 0,3 m höher auf dem Pilaster
  ...([[-25.21, 586.76, 1.847], [-25.97, 589.46, 1.847], [-26.73, 592.15, 1.847], [-27.19, 584.17, 0.367], [-25.13, 584.92, 0.367], [-28.73, 583.58, 0.367], [-29.89, 583.13, 0.367]] as const).map(
    // ein Tripo-Modell für alle: Größe, Farbfassung und Spiegelung je Nische verschieden, damit sie nicht wie Klone wirken;
    // im Foto kleiner als die Nische (vorher 1,3 m)
    ([x, y, drehung], i): Figur => ({ datei: 'junkernfigur', x, y, sockel: 15.47, absolut: true, hoch: [0.76, 0.7, 0.74, 0.68, 0.72, 0.75, 0.7][i], drehung: drehung + [0, 0.25, -0.2, 0.15, -0.3, 0.2, -0.1][i],
      ton: ([[1.7, 1.6, 1.5], [1.35, 1.75, 1.6], [1.9, 1.45, 1.3], [1.5, 1.5, 1.85], [1.85, 1.75, 1.2], [1.4, 1.7, 1.35], [1.8, 1.45, 1.5]] as const)[i] as [number, number, number], gespiegelt: i % 2 === 1, nurPc: true })),
  // Foto junkernschaenke.jpg (Erdgeschoss-Ausschnitt `junk_eg_foto.png`): am Eckständer unter dem Erker eine geschnitzte, bunt gefasste
  // Figur über Kopfhöhe; Ecke aus den Nischenreihen beider Seiten geschnitten und um die Erkertiefe 0,4 m zurück, Blick über Eck
  { datei: 'junkernfigur', x: -25.13, y: 585.26, sockel: 1.95, hoch: 1.05, drehung: 1.107, ton: [1.8, 1.55, 1.35], nurPc: true },
  // Bahnhofsplatz (Frontfoto bahnhof_front.jpg): vier Dattelpalmen in Holzkübeln 8 m vor dem Eingangsvorbau, je zwei innen
  // (±9 m) und außen (±25 m); Kollision der Kübel in wahrzeichen.ts bahnhof (BAHNHOF_PALMEN). Je Palme andere Drehung/Größe.
  ...([[-714.52, 874.83], [-706.52, 888.69], [-697.52, 904.27], [-689.52, 918.13]] as const).map(([x, y], i): Figur =>
    ({ datei: 'palme2', x, y, sockel: 0, hoch: [7.2, 7.8, 7.5, 7.0][i], drehung: [0.3, 1.9, 3.4, 5.0][i], gespiegelt: i % 2 === 1, ton: [1.35, 1.45, 1.25] })), // Foto: Krone reicht bis ans Flügelgesims (~8 m)
];

/**
 * Gänseliesel-Laube (11.12. abends): Tripo liefert dreimal eine runde Pavillonkuppel, im Foto markt_gaenseliesel.jpg steigen die
 * Stützen auf, die Krone weitet sich knapp darüber aus und läuft hoch und spitz zur Goldkrone zu. Verformung im Modellraum:
 * Stützenteil [0, ab] → [0, neu] (kürzer), Kuppel [ab, 1] → [neu, 1] (gestreckt), Radius × (1 + weit·sin(π·u)^0,7·(1 − u)) mit
 * u = Anteil in der Kuppel – unten ausgestellt, oben unverändert schmal. Gesamthöhe und Stützenkreis bleiben, die Normalen des Modells auch.
 */
function laterneFormen(wurzel: THREE.Object3D, box: THREE.Box3, l: { ab: number; neu: number; weit: number }) {
  wurzel.updateMatrixWorld(true);
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, y0 = box.min.y, H = box.max.y - box.min.y;
  const v = new THREE.Vector3();
  wurzel.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh) return;
    const geo = me.geometry, pos = geo.attributes.position;
    const M = me.matrixWorld, Mi = M.clone().invert();
    const neu = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      const t = (v.y - y0) / H;
      let t2 = t, f = 1;
      if (t <= l.ab) t2 = t * (l.neu / l.ab);
      else { const u = (t - l.ab) / (1 - l.ab); t2 = l.neu + u * (1 - l.neu); f = 1 + l.weit * Math.pow(Math.sin(Math.PI * u), 0.7) * (1 - u); }
      v.set(cx + (v.x - cx) * f, y0 + t2 * H, cz + (v.z - cz) * f).applyMatrix4(Mi);
      neu[i * 3] = v.x; neu[i * 3 + 1] = v.y; neu[i * 3 + 2] = v.z;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(neu, 3));
    geo.computeBoundingBox(); geo.computeBoundingSphere(); // Normalen bleiben (neu berechnet war das Eisen tiefschwarz: Tripo-Netz mit gemischter Windung)
  });
}

/** Türloch ins Modell schneiden (13.12., Junkernschänke): Box in Modellkoordinaten, sk/sy = spätere Skalierung (z bzw. y) */
function tuerLochSchneiden(m: THREE.Object3D, box: THREE.Box3, loch: { breit: number; hoch: number }, sk: number, sy: number): void {
  const cz = (box.min.z + box.max.z) / 2, hz = loch.breit / 2 / sk, yo = box.min.y + loch.hoch / sy;
  m.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  m.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh) return;
    const geo = me.geometry as THREE.BufferGeometry, pos = geo.getAttribute('position');
    const M = me.matrixWorld;
    const drin = (i: number) => { v.fromBufferAttribute(pos, i).applyMatrix4(M); return Math.abs(v.z - cz) < hz && v.y < yo; };
    const idx = geo.index ? Array.from(geo.index.array) : [...Array(pos.count).keys()];
    const neu: number[] = [];
    for (let k = 0; k + 2 < idx.length; k += 3) if (!(drin(idx[k]) && drin(idx[k + 1]) && drin(idx[k + 2]))) neu.push(idx[k], idx[k + 1], idx[k + 2]);
    geo.setIndex(neu);
  });
}

/** jede Datei nur einmal laden (21.12.: Laternen, Schalen … lagen je Exemplar samt Texturen im Speicher, ~45 MB) */
const geladen = new Map<string, Promise<THREE.Object3D>>();
function modell(datei: string, handy: boolean): Promise<THREE.Object3D> {
  let v = geladen.get(datei);
  if (!v) {
    const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), voll = () => lader.loadAsync(`modelle/${datei}.glb`);
    v = (handy ? lader.loadAsync(`modelle/${datei}_handy.glb`).catch(voll) : voll()).then((g) => g.scene);
    geladen.set(datei, v);
  }
  return v.then((s) => s.clone());
}

function setzen(szene: THREE.Scene, hoehe: (x: number, y: number) => number, f: Figur, handy = false): void {
  // Tripo-Export ist meshopt-gepackt (EXT_meshopt_compression); Handy nimmt die vereinfachte Fassung (werkzeug/figuren_handy.mjs,
  // ~30 % der Dreiecke, 13.12.), fehlt sie, das volle Modell
  modell(f.datei, handy).then((m) => {
    // was an Netz oder Farbe geändert wird, vorher trennen – die Datei teilen sich alle Exemplare
    if (f.laterne || f.tuerLoch || f.ton) m.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      if (f.laterne || f.tuerLoch) me.geometry = me.geometry.clone();
      if (f.ton) me.material = Array.isArray(me.material) ? me.material.map((x) => x.clone()) : me.material.clone();
    });
    let box = new THREE.Box3().setFromObject(m);
    const sk = f.breit ? f.breit / Math.max(box.max.x - box.min.x, box.max.z - box.min.z) : (f.hoch ?? 1) / (box.max.y - box.min.y);
    // Breite und Höhe beide gegeben: Höhe getrennt einpassen (Giebelrelief)
    const sy = f.breit && f.hoch ? f.hoch / (box.max.y - box.min.y) : sk * (f.stauch ?? 1);
    if (f.laterne) laterneFormen(m, box, f.laterne);
    if (f.tuerLoch) tuerLochSchneiden(m, box, f.tuerLoch, sk, f.breit && f.hoch ? f.hoch / (box.max.y - box.min.y) : sk * (f.stauch ?? 1));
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
  for (const f of FIGUREN) if (!(handy && f.nurPc)) setzen(szene, hoehe, f, handy);
}
