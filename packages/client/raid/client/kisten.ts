// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/kisten.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Kisten (Robin 13.12.: „statt Items, die überall rumliegen, Kisten, die man öffnet, mit Animation“).
// Server/Raum führt Kisten als Dinge 'kiste' (zu) und 'kiste_offen' (gemeinsam/kampf.ts: Merkmale in Ding.n). Hier nur das Bild:
// drei Sorten (Lattenkiste, Munitionskiste, beschlagene Truhe), groß draußen / klein drinnen auf Möbeln, Deckel am hinteren Scharnier.
// Öffnen (Ereignis 'ding+' einer offenen Kiste): kurzes Rütteln, Deckel schnellt auf und federt nach, Staub, bei Waffe/Wertvollem
// ein warmer Lichtschein aus dem Kasten. Kasten und Deckel je Sorte als InstancedMesh (6 Meshes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Grundrisse } from '../../../raid-kern/src/kollision.ts';
import { ARTEN, kisteAbwurf, kisteDrehung, kisteFestSetzen, kisteHoehe, kisteMass, kisteSorte, type DingZeile } from '../../../raid-kern/src/kampf.ts';

const NR_ZU = ARTEN.indexOf('kiste'), NR_OFFEN = ARTEN.indexOf('kiste_offen');
export const istKiste = (artNr: number) => artNr === NR_ZU || artNr === NR_OFFEN;

// Maße der großen Kiste (im Spiel mal kisteMass): Länge x, Tiefe z, Kastenhöhe y
const L = 0.95, T = 0.6, DECKEL = 0.07;
/** Kastenhöhe je Sorte (groß): Munitionskiste flacher (19.12. Abend) */
const HS = [0, 1, 2, 3].map((s) => kisteHoehe(s << 1));
/** 19.12. Abend: eigenes Truhenmodell (Tripo, `modelle/truhe.glb`). Drehung um y, damit das Schloss nach +z (vorn) zeigt,
 *  und Anteil der Modellhöhe, an dem die Deckelfuge liegt – beides nach dem ersten Bild festgelegt */
const MUNI_DREH = Math.PI, MUNI_FUGE = 0.82, MUNI_HOCH = 1.0 / 0.82;
const TRUHE_DREH = Math.PI, TRUHE_FUGE = 0.62, TRUHE_HOCH = 1.42;
/** eigene Modelle je Sorte: Datei, Drehung, Fugenanteil, Gesamthöhe / H (19.12. Abend; Munitionskiste mit flachem Deckel) */
const KISTEN_MODELLE: { sorte: number; datei: string; dreh: number; fuge: number; hoch: number; innen?: [number, number, number] }[] = [
  { sorte: 2, datei: 'modelle/truhe.glb', dreh: TRUHE_DREH, fuge: TRUHE_FUGE, hoch: TRUHE_HOCH },
  // innen: feste Farbe (linear) der Innenseiten – die Schablonenschrift stand sonst gespiegelt im Deckel (20.12.)
  { sorte: 1, datei: 'modelle/munitionskiste.glb', dreh: MUNI_DREH, fuge: MUNI_FUGE, hoch: MUNI_HOCH, innen: [0.055, 0.06, 0.028] },
  { sorte: 0, datei: 'modelle/lattenkiste.glb', dreh: 0, fuge: 0.8, hoch: 1.25 }, // Modell 1,0 × 0,64 × 0,69 – kaum gestreckt
];

/** Tripo-Truhe in Kasten und Deckel teilen: Dreiecke über der Fuge → Deckel (Ursprung am hinteren Scharnier wie deckel()),
 *  Rest → Kasten (Mitte unten). Breite/Tiefe auf L × T, Höhe so, dass die Fuge auf H liegt; Gesamthöhe H × TRUHE_HOCH. */
function truheTeilen(szene: THREE.Object3D, dreh = TRUHE_DREH, fugeAnteil = TRUHE_FUGE, hoch = TRUHE_HOCH, H = HS[2], innen?: [number, number, number]): { kasten: THREE.BufferGeometry; deckel: THREE.BufferGeometry; mat: THREE.Material } | null {
  let mesh: THREE.Mesh | undefined;
  szene.updateMatrixWorld(true);
  szene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
  if (!mesh) return null;
  const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
  g.rotateY(dreh); g.computeBoundingBox();
  const b = g.boundingBox!, gr = b.getSize(new THREE.Vector3());
  // längere Seite nach x
  if (gr.z > gr.x) { g.rotateY(Math.PI / 2); g.computeBoundingBox(); b.copy(g.boundingBox!); b.getSize(gr); }
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(L / gr.x, (H * hoch) / gr.y, T / gr.z);
  const fuge = H * hoch * fugeAnteil, pos = g.getAttribute('position'), n = pos.count / 3;
  const unten: number[] = [], oben: number[] = [];
  for (let i = 0; i < n; i++) ((pos.getY(3 * i) + pos.getY(3 * i + 1) + pos.getY(3 * i + 2)) / 3 > fuge ? oben : unten).push(i);
  const teil = (tris: number[], dy: number, dz: number, sy: number) => {
    const neu = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) {
      const a = g.getAttribute(name) as THREE.BufferAttribute, arr = new Float32Array(tris.length * 3 * a.itemSize);
      tris.forEach((tr, k) => { for (let v = 0; v < 3; v++) for (let c = 0; c < a.itemSize; c++) arr[(k * 3 + v) * a.itemSize + c] = a.getComponent(tr * 3 + v, c); });
      neu.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
    }
    neu.scale(1, sy, 1); neu.translate(0, dy, dz); neu.computeBoundingSphere(); return neu;
  };
  // Kasten: Fuge auf H strecken; Deckel: Fuge auf 0, Hinterkante (z = -T/2) als Ursprung, liegt in +z
  const kasten = teil(unten, 0, 0, H / fuge);
  const deckel = teil(oben, -fuge, T / 2, 1);
  const alt = mesh.material as THREE.MeshStandardMaterial;
  // beidseitig: das Modell ist nur Außenhülle – offen sah man ohne Innenseiten durch den fehlenden Boden aufs Pflaster (`runde26/truhe8/oben.png`)
  const mat = aufhellen(new THREE.MeshStandardMaterial({ map: alt.map ?? null, roughness: 0.8, metalness: 0.1, side: THREE.DoubleSide }));
  // Tripo-Textur trägt Alpha < 1 – auf der durchsichtigen Leinwand schien dann der Seitenhintergrund durch (Truhe unten milchig)
  const vorher = mat.onBeforeCompile;
  // 20.12.: Innenseiten (Rückflächen) – helle Aufdrucke standen dort spiegelverkehrt (Schablonenschrift im Munitionsdeckel):
  // mit innen eine feste Farbe, die nur die Helligkeit der Textur (gedeckelt) mitnimmt, sonst Helligkeit gedeckelt; dazu innen dunkler (Kasten schattet)
  const innenGlsl = innen
    ? `diffuseColor.rgb = diffuse * vec3(${innen.map((v) => v.toFixed(4)).join(', ')}) * (0.7 + 3.0 * min(il, 0.1));`
    : 'diffuseColor.rgb = diffuse * iz * min(1.0, 0.09 / max(il, 0.001));';
  mat.onBeforeCompile = (sh, r) => {
    vorher.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.a = 1.0;
  if (!gl_FrontFacing) { vec3 iz = texture2D(map, vMapUv, 1.5).rgb; float il = dot(iz, vec3(0.3, 0.59, 0.11)); ${innenGlsl} }`)
      .replace('#include <opaque_fragment>', 'if (!gl_FrontFacing) outgoingLight *= 0.6;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'kistenhell-truhe' + (innen ? innen.join() : '');
  return { kasten, deckel, mat };
}

/** Quader mit Vertexfarbe (Datenmaße, Mitte unten bei (x, y0, z)). UV aus der Lage (0,6 m je Bildbreite), damit die Maserung
 *  über alle Teile gleich groß läuft und auf Stirnflächen quer liegt; metall = eigenes Material (Bänder, Griffe, Schloss) */
function quader(w: number, h: number, d: number, x: number, y0: number, z: number, farbe: THREE.Color, metall = false): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y0 + h / 2, z);
  return faerben(g, farbe, metall, x * 7.3 + y0 * 13.1 + z * 5.7);
}
/** gewölbter Truhendeckel bzw. Band darüber: Halbzylinder längs x, flach gedrückt, Unterkante auf y0 */
function wölbung(laenge: number, r: number, flach: number, x: number, y0: number, z: number, farbe: THREE.Color, metall = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, laenge, 14, 1, false, 0, Math.PI).toNonIndexed();
  g.rotateZ(Math.PI / 2); g.scale(1, flach, 1); g.translate(x, y0, z);
  return faerben(g, farbe, metall, x * 3.1 + z);
}
function faerben(g: THREE.BufferGeometry, farbe: THREE.Color, metall: boolean, saat: number): THREE.BufferGeometry {
  const n = g.attributes.position.count, pos = g.attributes.position, nor = g.attributes.normal;
  const f = new Float32Array(n * 3), uv = new Float32Array(n * 2), S = 1 / 0.6;
  // leichte Farbstreuung je Brett (nicht je Ecke: sonst Verläufe über eine Fläche)
  const streu = 0.9 + ((((saat) * 0.618) % 1) + 1) % 1 * 0.16;
  for (let i = 0; i < n; i++) {
    f.set([farbe.r * streu, farbe.g * streu, farbe.b * streu], i * 3);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i));
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    if (ay > 0.5) uv.set([pz * S, px * S], i * 2); // Deckelfugen längs der Leisten (sonst Gittermuster)
    else if (ax > 0.5) uv.set([pz * S, py * S + 0.37], i * 2); else uv.set([px * S, py * S], i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.userData.metall = metall;
  return g;
}
/** Holzteile zuerst, Metall danach – zwei Gruppen für [Holz, Metall] */
function zusammen(t: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const holz = t.filter((g) => !g.userData.metall), metall = t.filter((g) => g.userData.metall);
  if (!holz.length) { const g = mergeGeometries(metall)!; g.clearGroups(); g.addGroup(0, g.index ? g.index.count : g.attributes.position.count, 1); return g; }
  const teile = [mergeGeometries(holz)!]; if (metall.length) teile.push(mergeGeometries(metall)!);
  return mergeGeometries(teile, true)!;
}
/** Holzmaserung (Graustufen, multipliziert mit der Vertexfarbe): Jahresringe längs, Brettfugen alle 0,15 m, ein paar Äste */
function maserung(): THREE.CanvasTexture {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d')!, bild = g.createImageData(N, N);
  let s = 77; const zf = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const aeste = Array.from({ length: 5 }, () => [zf() * N, zf() * N, 3 + zf() * 5]);
  for (let y = 0; y < N; y++) {
    const brett = Math.floor(y / 64), fuge = Math.min(y % 64, 63 - (y % 64));
    for (let x = 0; x < N; x++) {
      let w = y + Math.sin(x * 0.021 + brett * 2.1) * 6 + Math.sin(x * 0.07 + brett) * 1.5;
      for (const [ax, ay, ar] of aeste) { const dx = x - ax, dy = y - ay, d = Math.hypot(dx * 0.5, dy); if (d < ar * 4) w += (ar * 4 - d) * 0.5 * Math.sign(dy || 1); }
      const ring = 0.5 + 0.5 * Math.sin(w * 0.9 + brett * 3), fein = 0.5 + 0.5 * Math.sin(w * 3.1 + x * 0.002);
      let v = 0.78 + ring * 0.14 + fein * 0.06 + (zf() - 0.5) * 0.05 + (brett % 2) * 0.03;
      for (const [ax, ay, ar] of aeste) if (Math.hypot((x - ax) * 0.8, y - ay) < ar) v *= 0.62;
      if (fuge < 1.5) v *= 0.45; else if (fuge < 3) v *= 0.8;
      const k = Math.max(0, Math.min(255, v * 255)), o = (y * N + x) * 4;
      bild.data[o] = k; bild.data[o + 1] = k * 0.97; bild.data[o + 2] = k * 0.93; bild.data[o + 3] = 255;
    }
  }
  g.putImageData(bild, 0, 0);
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return tx;
}

/** Kasten: Boden + vier Wände (offen nach oben, Inhalt sichtbar), dazu je Sorte Latten/Griffe/Beschläge */
function kasten(sorte: number): THREE.BufferGeometry {
  const H = HS[sorte];
  const holz = new THREE.Color(0xbb9566), dunkel = new THREE.Color(0x4a3726), oliv = new THREE.Color(0x88995a), blech = new THREE.Color(0x8a8e92);
  const haupt = sorte === 1 ? oliv : sorte === 2 ? new THREE.Color(0x93603a) : holz, w = 0.045;
  const t: THREE.BufferGeometry[] = [
    quader(L, w, T, 0, 0, 0, haupt),
    quader(L, H, w, 0, 0, T / 2 - w / 2, haupt), quader(L, H, w, 0, 0, -T / 2 + w / 2, haupt),
    quader(w, H, T - 2 * w, L / 2 - w / 2, 0, 0, haupt), quader(w, H, T - 2 * w, -L / 2 + w / 2, 0, 0, haupt),
    quader(L - 2 * w, 0.01, T - 2 * w, 0, w, 0, dunkel), // dunkler Innenboden
  ];
  if (sorte === 0) { // Latten: dunkle Fugen und Eckleisten
    for (const y of [H * 0.33, H * 0.66]) for (const s of [1, -1]) t.push(quader(L + 0.004, 0.012, 0.012, 0, y, s * (T / 2 + 0.002), dunkel));
    for (const sx of [1, -1]) for (const sz of [1, -1]) t.push(quader(0.07, H, 0.07, sx * (L / 2 - 0.03), 0, sz * (T / 2 - 0.03), holz.clone().multiplyScalar(0.8)));
  } else if (sorte === 1) { // Munitionskiste: Griffe an den Stirnseiten, Verschlussbügel vorne, Schablonenstreifen
    for (const sx of [1, -1]) t.push(quader(0.03, 0.04, 0.2, sx * (L / 2 + 0.015), H * 0.6, 0, blech, true));
    for (const x of [-0.25, 0.25]) t.push(quader(0.06, 0.1, 0.02, x, H - 0.1, T / 2 + 0.01, blech, true));
    t.push(quader(0.3, 0.05, 0.004, 0, H * 0.4, T / 2 + 0.003, new THREE.Color(0xd8c98a)));
  } else { // Truhe: Eisenbänder und Schloss
    for (const x of [-0.3, 0, 0.3]) t.push(quader(0.05, H + 0.004, T + 0.008, x, -0.002, 0, blech, true));
    t.push(quader(0.1, 0.12, 0.02, 0, H - 0.13, T / 2 + 0.012, new THREE.Color(0xb08a3a), true));
  }
  return zusammen(t);
}

// Spind (Sorte 3, 13.12.): lackiertes Blech, Breite SB (x), Tiefe SD (z), Höhe SH; Tür vorn, Scharnier links (lokal −x)
const SB = 0.5, SD = 0.5, SH = 1.85;
// Lack je Spind als Instanzfarbe (Geometrie trägt Weiß bzw. Helligkeit)
const LACK = [0x6f8582, 0x8a8770, 0x5f7488, 0x9a9890].map((h) => new THREE.Color(h));
const WEISS = new THREE.Color(1, 1, 1);
function spindKorpus(): THREE.BufferGeometry {
  const lack = WEISS, innen = new THREE.Color(0x7a828a), sockel = new THREE.Color(0x2a2c2e), b = 0.018;
  return zusammen([
    quader(SB, 0.06, SD, 0, 0, 0, sockel, true),
    quader(SB, b, SD, 0, SH - b, 0, lack, true), quader(SB, SH, b, 0, 0, -SD / 2 + b / 2, lack, true),
    quader(b, SH, SD, SB / 2 - b / 2, 0, 0, lack, true), quader(b, SH, SD, -SB / 2 + b / 2, 0, 0, lack, true),
    quader(SB - 2 * b, SH - 0.1, 0.004, 0, 0.06, -SD / 2 + b + 0.002, innen, true), // dunkle Rückwand innen
    quader(SB - 2 * b, 0.015, SD - b, 0, 0.06, b / 2, innen.clone().multiplyScalar(1.3), true),
    quader(SB - 2 * b, 0.015, SD - b - 0.02, 0, 0.885, 0, lack.clone().multiplyScalar(0.8), true), // Mittelboden (Beute)
    quader(SB - 2 * b, 0.015, SD - b - 0.02, 0, 1.5, 0, lack.clone().multiplyScalar(0.8), true), // Hutablage
    quader(0.012, 0.012, SD - 0.1, 0, 1.38, 0, new THREE.Color(0x9a9ea2), true), // Kleiderstange
    quader(SB + 0.004, 0.02, 0.02, 0, SH - 0.02, SD / 2 - 0.01, lack.clone().multiplyScalar(0.85), true), // Rahmen oben
  ]);
}
function spindTuer(): THREE.BufferGeometry {
  const lack = WEISS, dunkel = new THREE.Color(0x1d2224), blech = new THREE.Color(0xa8acb0), d = 0.02;
  const t = [quader(SB - 0.008, SH - 0.08, d, SB / 2, 0.06, d / 2, lack, true),
    quader(SB - 0.1, 0.02, 0.006, SB / 2, 0.25, d + 0.003, lack.clone().multiplyScalar(0.9), true), // Sicke unten
    quader(0.03, 0.13, 0.035, SB - 0.06, 0.95, d + 0.012, blech, true), // Griff
    quader(0.11, 0.05, 0.004, SB / 2, 1.62, d + 0.002, new THREE.Color(0xd9d4c4), true)]; // Namensschild
  for (let i = 0; i < 6; i++) t.push(quader(0.26, 0.012, 0.004, SB / 2, 1.38 + i * 0.03, d + 0.002, dunkel, true)); // Lüftungsschlitze oben
  for (let i = 0; i < 4; i++) t.push(quader(0.26, 0.012, 0.004, SB / 2, 0.12 + i * 0.03, d + 0.002, dunkel, true)); // und unten
  return zusammen(t);
}

/** Deckel: Scharnier an der Hinterkante (Ursprung), liegt geschlossen in +z über dem Kasten */
function deckel(sorte: number): THREE.BufferGeometry {
  const holz = new THREE.Color(0xbb9566), blech = new THREE.Color(0x8a8e92);
  const haupt = sorte === 1 ? new THREE.Color(0x88995a) : sorte === 2 ? new THREE.Color(0x93603a) : holz;
  const t = [quader(L + 0.02, DECKEL, T + 0.02, 0, 0, T / 2, haupt)];
  if (sorte === 0) for (const x of [-0.3, 0, 0.3]) t.push(quader(0.012, 0.01, T + 0.02, x, DECKEL, T / 2, new THREE.Color(0x4a3726)));
  else if (sorte === 2) { // gewölbter Truhendeckel angedeutet + Bänder
    t.push(wölbung(L + 0.02, T / 2 + 0.01, 0.42, 0, DECKEL, T / 2, haupt));
    for (const x of [-0.3, 0, 0.3]) t.push(wölbung(0.05, T / 2 + 0.022, 0.45, x, DECKEL - 0.004, T / 2, blech, true), quader(0.05, DECKEL + 0.004, T + 0.044, x, -0.002, T / 2, blech, true));
  } else t.push(quader(L * 0.8, 0.015, T * 0.7, 0, DECKEL, T / 2, haupt.clone().multiplyScalar(0.85)));
  return zusammen(t);
}

/** Aufhellung der Schattenseiten (Anteil der eigenen Farbe): die Szene hat nur schwaches Himmelslicht, die Stadt-Shader hellen
 *  Wände selbst auf – ohne das wären Kisten im Schatten fast schwarz (13.12.). haupt.ts senkt sie nachts. */
export const KISTEN_HELL = { value: 0.45 };
function aufhellen(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uKistenHell = KISTEN_HELL;
    sh.fragmentShader = `uniform float uKistenHell;
${sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  // Seitenflächen (Blicknormale kaum nach oben) bekommen fast doppelt so viel: die Front der Munitionskiste/Truhe war im Schatten schwarz
  totalEmissiveRadiance += diffuseColor.rgb * uKistenHell * (1.0 + 0.9 * (1.0 - clamp(normal.y, 0.0, 1.0)));`)}`;
  };
  m.customProgramCacheKey = () => 'kistenhell';
  return m;
}

interface Kiste { x: number; y: number; z: number; n: number; offen: boolean; /** Öffnungszeit (s, eigene Uhr); -1 = war schon offen */ ab: number; sicht: boolean }

export class Kisten {
  readonly gruppe = new THREE.Group();
  private liste = new Map<number, Kiste>();
  /** 16-m-Raster der Kisten (13.12.: vorher liefen zeichnen und naechsteZu jedes Bild über alle ~6.900 Kisten, je ~0,2 ms) */
  private raster = new Map<number, Set<number>>();
  private sichtbar: Kiste[] = [];
  private letzt = { x: 1e9, y: 1e9 };
  /** Liste geändert / Deckel federt noch → Matrizen neu */
  private neu = true; private laeuft = false;
  private dreh = new THREE.Matrix4();
  private kaesten: THREE.InstancedMesh[] = [];
  private deckel: THREE.InstancedMesh[] = [];
  private zeit = 0;
  private m = new THREE.Matrix4(); private md = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  private achse = new THREE.Vector3(0, 1, 0); private quer = new THREE.Vector3(1, 0, 0);
  /** Lichtschein beim Öffnen (Waffe/Wertvolles): additive Leuchtbilder statt Punktlichter (die kosten in jedem Pixel) */
  private schein: THREE.Sprite[] = [];
  /** 19.12.: geschlossene Waffen-/Wertkisten glimmen (Licht dringt aus der Deckelfuge, pulsiert) – die nächsten 8 in 35 m */
  private glimm: THREE.Sprite[] = [];
  private glimmZiele: Kiste[] = []; private glimmUhr = 0;
  /** 19.12. Abend: nächste glimmende (geschlossene Waffen-/Wert-)Kiste – für das Glitzern im Ohr */
  naechsteGlimmend(): { x: number; y: number; wache: boolean } | null { const k = this.glimmZiele.find((k) => !k.offen); return k ? { x: k.x, y: k.y, wache: (k.n & 128) !== 0 } : null; }
  /** 19.12. Abend: geschlossene, von einem Koloss bewachte Truhen (Karte) – nur nach Änderungen neu gesucht */
  private bewachtListe: { x: number; y: number }[] = []; private bewachtAlt = -1; private stand = 0;
  /** 19.12. Nacht: Teile der Truhe (Sorte 2) für den Versorgungsabwurf am Fallschirm */
  truheTeile() { return { kasten: this.kaesten[2].geometry, deckel: this.deckel[2].geometry, mat: this.kaesten[2].material, hoehe: HS[2], tiefe: T }; }
  /** geschlossene Abwurf-Truhen (für die Karte) */
  abwuerfe(): { x: number; y: number; z: number }[] {
    if (this.abwurfAlt !== this.stand) { this.abwurfAlt = this.stand; this.abwurfListe = [...this.liste.values()].filter((k) => kisteAbwurf(k.n) && !k.offen).map((k) => ({ x: k.x, y: k.y, z: k.z })); }
    return this.abwurfListe;
  }
  private abwurfAlt = -1; private abwurfListe: { x: number; y: number; z: number }[] = [];
  /** ist bei (x, y) eine Kiste offen? (Rauchzeichen aus) */
  offenBei(x: number, y: number) { for (const k of this.liste.values()) if (k.offen && Math.abs(k.x - x) < 0.5 && Math.abs(k.y - y) < 0.5) return true; return false; }
  bewacht(): { x: number; y: number }[] {
    if (this.bewachtAlt !== this.stand) { this.bewachtAlt = this.stand; this.bewachtListe = [...this.liste.values()].filter((k) => (k.n & 128) && !k.offen).map((k) => ({ x: k.x, y: k.y })); }
    return this.bewachtListe;
  }
  /** Öffnungen der letzten Sekunde (für Staub, Inhalt-Auftauchen in dinge.ts) */
  readonly neuOffen: { x: number; y: number; z: number; t: number }[] = [];
  /** 19.12. Nacht: Rückruf, wenn eine Kiste aufgeht (Kistenblick der Kamera) */
  aufgegangen?: (x: number, y: number, z: number) => void;

  constructor(handy: boolean, private nah = 55, private fern = 70, private staub?: (x: number, y: number, z: number) => void, private klang?: (x: number, y: number) => void) {
    const mat = [aufhellen(new THREE.MeshStandardMaterial({ vertexColors: true, map: maserung(), roughness: 0.85, metalness: 0 })),
      aufhellen(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 }))];
    for (let s = 0; s < 4; s++) {
      for (const [liste, geo] of [[this.kaesten, s === 3 ? spindKorpus() : kasten(s)], [this.deckel, s === 3 ? spindTuer() : deckel(s)]] as const) {
        const im = new THREE.InstancedMesh(geo, mat, 64); im.count = 0; im.castShadow = !handy; im.receiveShadow = true; im.frustumCulled = false;
        if (s === 3) im.setColorAt(0, WEISS); // Instanzfarbe von Anfang an – sonst neues Programm beim ersten Spind
        liste.push(im); this.gruppe.add(im);
      }
    }
    for (const km of KISTEN_MODELLE) new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(km.datei).then((m) => {
      const t = truheTeilen(m.scene, km.dreh, km.fuge, km.hoch, HS[km.sorte], km.innen); if (!t) return;
      this.kaesten[km.sorte].geometry = t.kasten; this.deckel[km.sorte].geometry = t.deckel;
      this.kaesten[km.sorte].material = t.mat; this.deckel[km.sorte].material = t.mat;
    }).catch(() => { /* ohne Modell: Kiste aus Grundformen */ });
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,230,160,1)'); v.addColorStop(0.35, 'rgba(255,170,60,0.45)'); v.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = v; g.fillRect(0, 0, 64, 64);
    const sm = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < 3; i++) { const sp = new THREE.Sprite(sm.clone()); sp.visible = false; this.schein.push(sp); this.gruppe.add(sp); }
    for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(sm.clone()); sp.visible = false; sp.renderOrder = 2; this.glimm.push(sp); this.gruppe.add(sp); }
  }

  private zelle(x: number, y: number) { return Math.floor(x / 16) * 100003 + Math.floor(y / 16); }
  /** Kollision der Vorhersage: der Raid setzt sie, damit große Kisten auch im Client fest sind (Battle Royale: ohne, wie sein Server) */
  fest?: Grundrisse;
  private eintragen(id: number, k: Kiste) {
    this.austragen(id);
    this.liste.set(id, k); this.stand++; if (this.fest) kisteFestSetzen(this.fest, id, k.n, k.x, k.y, k.z);
    const c = this.zelle(k.x, k.y); (this.raster.get(c) ?? this.raster.set(c, new Set()).get(c)!).add(id);
    this.neu = true;
  }
  private austragen(id: number) {
    const alt = this.liste.get(id); if (!alt) return;
    this.raster.get(this.zelle(alt.x, alt.y))?.delete(id); this.liste.delete(id); this.stand++; this.fest?.kisteFrei(id);
    this.neu = true;
  }

  setzen(zeilen: DingZeile[]) {
    for (const z of zeilen) if (istKiste(z[1])) this.eintragen(z[0], { x: z[3], y: z[4], z: z[5], n: z[2], offen: z[1] === NR_OFFEN, ab: -1, sicht: false });
  }

  ereignis(e: (string | number)[]) {
    if (e[0] === 'ding+' && istKiste(e[2] as number)) {
      const offen = e[2] === NR_OFFEN, x = e[4] as number, y = e[5] as number, z = e[6] as number;
      this.eintragen(e[1] as number, { x, y, z, n: e[3] as number, offen, ab: offen ? this.zeit : -1, sicht: false });
      if (offen) {
        this.neuOffen.push({ x, y, z, t: this.zeit });
        this.aufgegangen?.(x, y, z);
        if (this.staub) setTimeout(() => this.staub!(x, y, z + kisteHoehe(e[3] as number)), 160);
        this.klang?.(x, y);
      }
    } else if (e[0] === 'ding-') this.austragen(e[1] as number);
  }

  /** Deckelwinkel (rad, negativ = nach hinten auf) nach Sekunden seit dem Öffnen: Rütteln, Aufschnellen, Nachfedern */
  private winkel(t: number): number {
    const AUF = -1.95;
    if (t < 0.14) return -0.05 * Math.abs(Math.sin(t * 90)); // klemmt kurz
    const u = t - 0.14;
    if (u > 1.4) return AUF;
    // gedämpfte Feder von 0 auf AUF, überschwingt einmal deutlich
    return AUF * (1 - Math.exp(-7 * u) * Math.cos(11 * u));
  }

  zeichnen(dt: number, x: number, y: number) {
    this.zeit += dt;
    // Glimmen: Liste alle 0,5 s neu (aus den sichtbaren), Puls jedes Bild
    this.glimmUhr -= dt;
    if (this.glimmUhr <= 0) {
      this.glimmUhr = 0.5;
      // bewachte Kisten (Bit 7) zuerst und bis 70 m
      const ab = (k: Kiste) => Math.hypot(k.x - x, k.y - y) - (k.n & 128 ? 1000 : 0);
      this.glimmZiele = this.sichtbar.filter((k) => !k.offen && (kisteSorte(k.n) === 1 || kisteSorte(k.n) === 2) && Math.hypot(k.x - x, k.y - y) < (k.n & 128 ? 70 : 35))
        .sort((a, b) => ab(a) - ab(b)).slice(0, this.glimm.length);
    }
    this.glimm.forEach((sp, i) => {
      const k = this.glimmZiele[i];
      if (!k || k.offen) { sp.visible = false; return; }
      const g = kisteMass(k.n), puls = 0.5 + 0.5 * Math.sin(this.zeit * 2.6 + k.x * 1.7);
      // über dem Deckel (Truhe gewölbt), damit der Deckel das Leuchtbild nicht halb verdeckt; am Tag kräftig genug
      const wache = (k.n & 128) !== 0; // bewacht: groß, kräftig, rotgold – sichtbarer Lohn für den Koloss
      sp.visible = true; sp.position.set(k.x, k.z + (HS[kisteSorte(k.n)] + (kisteSorte(k.n) === 2 ? 0.26 : 0.14)) * g + (wache ? 0.25 : 0), -k.y); sp.scale.setScalar((wache ? 2.4 : 1.0) * (1 + 0.35 * puls) * g);
      const m = sp.material as THREE.SpriteMaterial; m.color.setHex(wache ? 0xffb070 : 0xffffff);
      m.opacity = (wache ? 1 : kisteSorte(k.n) === 2 ? 0.95 : 0.7) * (0.5 + 0.5 * puls);
    });
    while (this.neuOffen.length && this.zeit - this.neuOffen[0].t > 1.5) this.neuOffen.shift();
    const bewegt = Math.max(Math.abs(x - this.letzt.x), Math.abs(y - this.letzt.y)) > 4;
    if (!this.neu && !bewegt && !this.laeuft && this.warm === 0) return;
    // Sichtbarkeit nur nach Bewegung/Änderung neu: Zellen bis zur Fern-Grenze (Hysterese nah/fern wie vorher)
    if (this.neu || bewegt) {
      this.letzt.x = x; this.letzt.y = y;
      for (const k of this.sichtbar) k.sicht = false;
      const alt = new Set(this.sichtbar); this.sichtbar = [];
      const r = Math.ceil(this.fern / 16);
      for (let gy = Math.floor(y / 16) - r; gy <= Math.floor(y / 16) + r; gy++) for (let gx = Math.floor(x / 16) - r; gx <= Math.floor(x / 16) + r; gx++) {
        const ids = this.raster.get(gx * 100003 + gy); if (!ids) continue;
        for (const id of ids) {
          const k = this.liste.get(id)!, d = Math.max(Math.abs(k.x - x), Math.abs(k.y - y));
          k.sicht = d < this.nah || (alt.has(k) && d <= this.fern);
          if (k.sicht) this.sichtbar.push(k);
        }
      }
    }
    this.neu = false; this.laeuft = false;
    const sichtbar = this.sichtbar;
    const zahl = [0, 0, 0, 0];
    for (const k of sichtbar) zahl[kisteSorte(k.n)]++;
    for (let s = 0; s < 4; s++) {
      if (zahl[s] > this.kaesten[s].instanceMatrix.count) { // wachsen
        let neu = this.kaesten[s].instanceMatrix.count; while (neu < zahl[s]) neu *= 2;
        for (const liste of [this.kaesten, this.deckel]) {
          const alt = liste[s], im = new THREE.InstancedMesh(alt.geometry, alt.material, neu);
          im.castShadow = alt.castShadow; im.receiveShadow = true; im.frustumCulled = false; if (s === 3) im.setColorAt(0, WEISS);
          this.gruppe.remove(alt); alt.dispose(); this.gruppe.add(im); liste[s] = im;
        }
      }
      this.kaesten[s].count = 0; this.deckel[s].count = 0;
    }
    let licht = 0;
    for (const l of this.schein) l.visible = false;
    for (const k of sichtbar) {
      const s = kisteSorte(k.n), g = kisteMass(k.n);
      this.q.setFromAxisAngle(this.achse, kisteDrehung(k.n));
      // 19.12.: Hüpfer beim Aufschnappen (0,14–0,5 s): Kiste staucht, springt 6 cm hoch, federt nach (nicht beim Spind)
      const tk = k.ab < 0 ? 9 : this.zeit - k.ab, u = tk - 0.14;
      const hops = k.offen && s !== 3 && u > 0 && u < 0.36 ? Math.sin((u / 0.36) * Math.PI) : 0;
      const quetsch = k.offen && s !== 3 && u > -0.1 && u < 0.36 ? (u < 0 ? -0.06 * (1 + u / 0.1) : 0.07 * Math.sin((u / 0.36) * Math.PI * 2) * (1 - u / 0.36)) : 0;
      this.m.compose(this.p.set(k.x, k.z + hops * 0.06 * g, -k.y), this.q, this.s.set(g * (1 - quetsch * 0.5), g * (1 + quetsch), g * (1 - quetsch * 0.5)));
      if (s === 3) { const f = LACK[(k.n * 7 + Math.floor(k.x * 3)) & 3]; this.kaesten[3].setColorAt(this.kaesten[3].count, f); this.deckel[3].setColorAt(this.deckel[3].count, f); }
      this.kaesten[s].setMatrixAt(this.kaesten[s].count++, this.m);
      const t = k.ab < 0 ? 9 : this.zeit - k.ab;
      const w = k.offen ? this.winkel(t) : 0;
      if (k.offen && t < 1.6) this.laeuft = true;
      // Deckel: zur Hinterkante (z = -T/2, Kastenhöhe) und dort um die Querachse drehen; Spindtür: linke Vorderkante, Hochachse
      if (s === 3) this.md.makeTranslation(-SB / 2, 0, SD / 2).multiply(this.dreh.makeRotationAxis(this.achse, w * 0.95));
      else this.md.makeTranslation(0, HS[s], -T / 2).multiply(this.dreh.makeRotationAxis(this.quer, w));
      this.deckel[s].setMatrixAt(this.deckel[s].count++, this.md.premultiply(this.m));
      // Lichtschein aus dem Kasten: 1,2 s, warm, nur Waffe/Wertvolles
      if (k.offen && t < 1.2 && (s === 1 || s === 2) && licht < this.schein.length) { // Spind verrät den Inhalt nicht
        const l = this.schein[licht++], a = Math.sin(Math.min(1, t / 1.2) * Math.PI);
        l.visible = true; l.position.set(k.x, k.z + HS[s] * g + 0.15, -k.y); l.scale.setScalar((1.1 + 0.6 * a) * g);
        (l.material as THREE.SpriteMaterial).opacity = a * (s === 2 ? 1 : 0.75);
      }
    }
    for (const liste of [this.kaesten, this.deckel]) for (const im of liste) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    if (this.warm > 0 && licht === 0) { this.warm--; this.schein[0].visible = true; (this.schein[0].material as THREE.SpriteMaterial).opacity = 0.01; }
  }

  /** Schein-Programm hinter dem Ladebildschirm übersetzen: ein Leuchtbild kurz an pos (Welt) zeigen */
  private warm = 0;
  vorwaermen(pos: THREE.Vector3) { this.warm = 3; this.schein[0].position.copy(pos); }

  /** nächste geschlossene Kiste in Reichweite (gleiche Regel wie der Server, der lose Dinge 0,5 m vorzieht) */
  /** Sorte der zuletzt von naechsteZu gefundenen Kiste (3 = Spind) */
  naechsteSorte = 0;
  naechsteZu(x: number, y: number, z: number, r = 1.8): number {
    let bd = r, best = -1;
    for (let gy = Math.floor((y - r) / 16); gy <= Math.floor((y + r) / 16); gy++) for (let gx = Math.floor((x - r) / 16); gx <= Math.floor((x + r) / 16); gx++) {
      const ids = this.raster.get(gx * 100003 + gy); if (!ids) continue;
      for (const id of ids) {
        const k = this.liste.get(id)!;
        if (k.offen || Math.abs(k.x - x) > r || Math.abs(k.y - y) > r || Math.abs(k.z - z) > 2) continue;
        const d = Math.hypot(k.x - x, k.y - y);
        if (d < bd) { bd = d; best = id; this.naechsteSorte = kisteSorte(k.n); }
      }
    }
    return best >= 0 ? bd : -1;
  }
}
