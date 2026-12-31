// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/kisten.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Kisten (Robin 13.12.: „statt Items, die überall rumliegen, Kisten, die man öffnet, mit Animation“).
// Server/Raum führt Kisten als Dinge 'kiste' (zu) und 'kiste_offen' (gemeinsam/kampf.ts: Merkmale in Ding.n). Hier nur das Bild:
// drei Sorten (Lattenkiste, Munitionskiste, beschlagene Truhe), groß draußen / klein drinnen auf Möbeln, Deckel am hinteren Scharnier.
// Öffnen (Ereignis 'ding+' einer offenen Kiste): kurzes Rütteln, Deckel schnellt auf und federt nach, Staub, bei Waffe/Wertvollem
// ein warmer Lichtschein aus dem Kasten. Kasten und Deckel je Sorte als InstancedMesh (6 Meshes).
// 23.12. (Niklas: Abwürfe und Kisten sollen sich nach großer Beute anfühlen): Deckel schlägt mit Schwung an den Anschlag und prallt
// zweimal zurück; Schein, Funken und (nur PC) ein Punktlicht in der Farbe der besten Seltenheit im Inhalt (gemeinsam/seltenheit.ts);
// offene Kisten dunkel und matt (geplündert), Abwurf-Truhen olivgrau. Leuchtbilder, Funken und der Abwurf-Rauch laufen über
// Wolkenteile: EIN Zeichenaufruf statt eines Sprites je Schein/Puff.
import * as THREE from 'three';
import { STUFEN, MAX_STUFE } from '../../../raid-kern/src/seltenheit.ts';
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

/** Ein Teil der Wolkenteile: Lage (three), Größe (m), Farbe (Anzeige-RGB 0…1) und Deckkraft, Art (0 Rauch/Staub deckt,
 *  1 Leuchtbild weich, 2 Funke hart – beide addieren), Drehung (rad), Glut (Rauch: glimmt nachts von innen) */
export interface Wolkenteil { x: number; y: number; z: number; gross: number; r: number; g: number; b: number; a: number; art: number; dreh: number; glut: number }

const WOLKE_VS = /* glsl */ `
attribute vec4 tPos; attribute vec4 tFarbe; attribute vec4 tForm;
uniform float uNebelDichte;
varying vec2 vUv; varying vec4 vFarbe; varying vec3 vForm; varying float vNebel;
void main() {
  vec4 mv = modelViewMatrix * vec4(tPos.xyz, 1.0);
  float c = cos(tForm.y), s = sin(tForm.y);
  mv.xy += vec2(c * position.x - s * position.y, s * position.x + c * position.y) * tPos.w;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy * 2.0; vFarbe = tFarbe; vForm = tForm.xyz;
  float d = uNebelDichte * length(mv.xyz); vNebel = 1.0 - exp(-d * d);
}`;
const WOLKE_FS = /* glsl */ `
uniform vec3 uNebelFarbe; uniform float uKistenHell;
varying vec2 vUv; varying vec4 vFarbe; varying vec3 vForm; varying float vNebel;
void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  if (vForm.x < 0.5) {
    // Rauch/Staub: weicher Rand, etwas Klumpen, oben heller; Tageslicht aus KISTEN_HELL (haupt.ts senkt es nachts), Glut von innen
    float hell = clamp((uKistenHell - 0.06) / 0.39, 0.0, 1.0);
    float klumpen = 0.8 + 0.2 * sin(vUv.x * 4.1 + vForm.y * 7.0) * sin(vUv.y * 3.7 - vForm.y * 5.0);
    float a = smoothstep(1.0, 0.15, r) * klumpen * vFarbe.a;
    vec3 rgb = vFarbe.rgb * (0.13 + 0.87 * hell) * (0.84 + 0.2 * vUv.y);
    rgb += vec3(1.0, 0.3, 0.08) * vForm.z * (1.0 - 0.85 * hell) * (1.0 - r);
    rgb = mix(rgb, uNebelFarbe, vNebel);
    gl_FragColor = vec4(rgb * a, a);
  } else {
    float k = 1.0 - r;
    float a = vForm.x < 1.5 ? k * k : smoothstep(0.0, 0.7, k);
    gl_FragColor = vec4(vFarbe.rgb * a * vFarbe.a * (1.0 - 0.8 * vNebel), 0.0);
  }
}`;

/** Wolkenteile (23.12.): Rauch, Staub, Leuchtbilder und Funken als ein InstancedBufferGeometry-Viereck je Teil, im Shader zur
 *  Kamera gedreht – EIN Zeichenaufruf für alle (vorher ein Sprite und ein Material je Puff/Schein, bis 110 Aufrufe). Vormultipliziertes
 *  Alpha: Rauch deckt (a > 0), Leuchtendes addiert (Alpha 0) – beides im selben Aufruf. Leinwand-Alpha bleibt unberührt.
 *  Jedes Bild: anfangen(), neu() je Teil, fertig(kamera) (sortiert Rauch von hinten nach vorn). Ohne Teile unsichtbar (kein Aufruf). */
export class Wolkenteile {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private aPos: THREE.InstancedBufferAttribute; private aFarbe: THREE.InstancedBufferAttribute; private aForm: THREE.InstancedBufferAttribute;
  private liste: Wolkenteil[] = []; private vorrat: Wolkenteil[] = [];
  private uni = { uNebelFarbe: { value: new THREE.Color() }, uNebelDichte: { value: 0 }, uKistenHell: KISTEN_HELL };
  constructor(private max = 192) {
    const q = new THREE.PlaneGeometry(1, 1);
    this.geo.index = q.index; this.geo.setAttribute('position', q.getAttribute('position'));
    const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('tPos', this.aPos = attr()); this.geo.setAttribute('tFarbe', this.aFarbe = attr()); this.geo.setAttribute('tForm', this.aForm = attr());
    this.geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ vertexShader: WOLKE_VS, fragmentShader: WOLKE_FS, uniforms: this.uni, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    // Nebel der Szene (FogExp2) mitnehmen – Farbe in Anzeige-RGB, weil der Shader ohne Farbraum-Umrechnung schreibt
    mat.onBeforeRender = (_r, szene) => {
      const f = szene.fog as THREE.FogExp2 | null;
      this.uni.uNebelDichte.value = f && 'density' in f ? f.density : 0;
      if (f) this.uni.uNebelFarbe.value.copy(f.color).convertLinearToSRGB();
    };
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }
  get zahl() { return this.liste.length; }
  anfangen() { for (const t of this.liste) this.vorrat.push(t); this.liste.length = 0; }
  /** neues Teil (Standard: Rauch, ohne Drehung und Glut); null, wenn voll */
  neu(x: number, y: number, z: number, gross: number, r: number, g: number, b: number, a: number, art = 0, dreh = 0, glut = 0): Wolkenteil | null {
    if (this.liste.length >= this.max) return null;
    const t = this.vorrat.pop() ?? { x: 0, y: 0, z: 0, gross: 0, r: 0, g: 0, b: 0, a: 0, art: 0, dreh: 0, glut: 0 };
    t.x = x; t.y = y; t.z = z; t.gross = gross; t.r = r; t.g = g; t.b = b; t.a = a; t.art = art; t.dreh = dreh; t.glut = glut;
    this.liste.push(t); return t;
  }
  fertig(kamera?: THREE.Vector3) {
    const L = this.liste;
    if (kamera && L.length > 1) L.sort((p, q) => (q.x - kamera.x) ** 2 + (q.y - kamera.y) ** 2 + (q.z - kamera.z) ** 2 - ((p.x - kamera.x) ** 2 + (p.y - kamera.y) ** 2 + (p.z - kamera.z) ** 2));
    const P = this.aPos.array as Float32Array, F = this.aFarbe.array as Float32Array, O = this.aForm.array as Float32Array;
    for (let i = 0; i < L.length; i++) {
      const t = L[i], o = i * 4;
      P[o] = t.x; P[o + 1] = t.y; P[o + 2] = t.z; P[o + 3] = t.gross;
      F[o] = t.r; F[o + 1] = t.g; F[o + 2] = t.b; F[o + 3] = t.a;
      O[o] = t.art; O[o + 1] = t.dreh; O[o + 2] = t.glut; O[o + 3] = 0;
    }
    this.geo.instanceCount = L.length; this.mesh.visible = L.length > 0;
    if (L.length) { this.aPos.needsUpdate = this.aFarbe.needsUpdate = this.aForm.needsUpdate = true; }
  }
}

/** Anzeigefarbe einer Seltenheit, zum Leuchten aufgehellt (0 = Gewöhnlich) */
function stufeFarbe(stufe: number, weiss = 0.25): [number, number, number] {
  const c = STUFEN[Math.max(0, Math.min(MAX_STUFE, stufe))].farbe;
  return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map((v) => v + (1 - v) * weiss) as [number, number, number];
}
/** Abwurf-Truhe: als Munitionskiste gezeichnet (Sorte 1, olivgrünes Militärgut statt Schatztruhe), etwas verstaubt (Instanzfarbe) */
export const ABWURF_FARBE = new THREE.Color(0.93, 0.92, 0.86);
/** gezeichnete Sorte: Abwurf-Truhen (Sorte 2 mit Abwurf-Bit) als Munitionskiste */
const bildSorte = (n: number) => { const s = kisteSorte(n); return s === 2 && kisteAbwurf(n) ? 1 : s; };
/** offene Kiste: geplündert – dunkler und matter (Faktor auf die Instanzfarbe) */
const LEER = 0.52;
const glatt = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

interface Kiste { x: number; y: number; z: number; n: number; offen: boolean; /** Öffnungszeit (s, eigene Uhr); -1 = war schon offen */ ab: number; sicht: boolean;
  /** beste Seltenheit im Inhalt (aus den 'ding+' direkt nach dem Öffnen); -1 = noch nichts gesehen */ stufe?: number; funken?: boolean }
interface Funke { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dauer: number; r: number; g: number; b: number; gross: number }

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
  /** Leuchtbilder (Schein beim Öffnen, Glimmen geschlossener Kisten) und Funken: ein Zeichenaufruf (23.12., vorher bis 11 Sprites) */
  readonly teile = new Wolkenteile(160);
  /** 23.12.: EIN Punktlicht für die gerade aufgehende Kiste (nur PC; immer in der Szene, Stärke 0 – sonst neue Shader beim ersten Öffnen) */
  private licht?: THREE.PointLight;
  /** in den letzten 1,6 s geöffnete Kisten (Schein, Funken, Licht, Seltenheit aus dem Inhalt) */
  private frisch: Kiste[] = [];
  private funken: Funke[] = [];
  /** 19.12.: geschlossene Waffen-/Wertkisten glimmen (Licht dringt aus der Deckelfuge, pulsiert) – die nächsten 8 in 35 m */
  private glimmZahl = 8;
  private glimmZiele: Kiste[] = []; private glimmUhr = 0;
  /** 19.12. Abend: nächste glimmende (geschlossene Waffen-/Wert-)Kiste – für das Glitzern im Ohr */
  naechsteGlimmend(): { x: number; y: number; wache: boolean } | null { const k = this.glimmZiele.find((k) => !k.offen); return k ? { x: k.x, y: k.y, wache: (k.n & 128) !== 0 } : null; }
  /** 19.12. Abend: geschlossene, von einem Koloss bewachte Truhen (Karte) – nur nach Änderungen neu gesucht */
  private bewachtListe: { x: number; y: number }[] = []; private bewachtAlt = -1; private stand = 0;
  /** 19.12. Nacht: Teile der Truhe (Sorte 2) für den Versorgungsabwurf am Fallschirm */
  truheTeile() {
    // 23.12.: wie die gelandete Abwurf-Truhe – Munitionskiste, Kasten auf Truhenhöhe gestreckt, Großmaß
    return { kasten: this.kaesten[1].geometry, deckel: this.deckel[1].geometry, mat: this.kaesten[1].material, hoehe: HS[2], tiefe: T, farbe: ABWURF_FARBE,
      streck: HS[2] / HS[1], mass: kisteMass(2 << 1) };
  }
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
        im.setColorAt(0, WEISS); // Instanzfarbe von Anfang an (Spindlack, Abwurf oliv, offen dunkel) – sonst neues Programm beim ersten Mal
        liste.push(im); this.gruppe.add(im);
      }
    }
    for (const km of KISTEN_MODELLE) new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(km.datei).then((m) => {
      const t = truheTeilen(m.scene, km.dreh, km.fuge, km.hoch, HS[km.sorte], km.innen); if (!t) return;
      this.kaesten[km.sorte].geometry = t.kasten; this.deckel[km.sorte].geometry = t.deckel;
      this.kaesten[km.sorte].material = t.mat; this.deckel[km.sorte].material = t.mat;
    }).catch(() => { /* ohne Modell: Kiste aus Grundformen */ });
    this.gruppe.add(this.teile.mesh);
    if (!handy) { this.licht = new THREE.PointLight(0xffffff, 0, 6, 2); this.licht.castShadow = false; this.gruppe.add(this.licht); }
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
      const k: Kiste = { x, y, z, n: e[3] as number, offen, ab: offen ? this.zeit : -1, sicht: false, stufe: -1 };
      this.eintragen(e[1] as number, k);
      if (offen) {
        this.frisch.push(k);
        this.neuOffen.push({ x, y, z, t: this.zeit });
        this.aufgegangen?.(x, y, z);
        if (this.staub) setTimeout(() => this.staub!(x, y, z + kisteHoehe(e[3] as number)), 160);
        this.klang?.(x, y);
      }
    } else if (e[0] === 'ding+' && this.frisch.length) {
      // 23.12.: Inhalt einer eben geöffneten Kiste (der Server legt ihn gleich nach 'kiste_offen' aus, bis 2,5 m davor) – beste Seltenheit
      // merken; Seltenheit steht in Feld 7 (nur Waffen, sonst 0)
      const x = e[4] as number, y = e[5] as number, z = e[6] as number, st = Number(e[7] ?? 0) | 0;
      for (const k of this.frisch) if (this.zeit - k.ab < 0.6 && Math.abs(k.z - z) < 2.5 && Math.hypot(k.x - x, k.y - y) < 3.2) { k.stufe = Math.max(k.stufe ?? -1, st); break; }
    } else if (e[0] === 'ding-') this.austragen(e[1] as number);
  }

  /** Deckelwinkel (rad, negativ = nach hinten auf) nach Sekunden seit dem Öffnen (23.12.): Schloss klemmt und springt, Deckel schwingt
   *  beschleunigt auf, schlägt an den Anschlag und prallt zweimal kleiner zurück */
  private winkel(t: number): number {
    const AUF = -1.95, LOS = 0.12, SCHWUNG = 0.26;
    if (t < LOS) return -0.06 * Math.abs(Math.sin(t * 80)); // klemmt, Schloss springt
    const u = t - LOS;
    if (u < SCHWUNG) { const s = u / SCHWUNG; return -0.06 + (AUF + 0.06) * (0.3 * s + 0.7 * s * s); } // schneller werdend bis an den Anschlag
    const v = u - SCHWUNG;
    if (v > 1.2) return AUF;
    // Rückprall vom Anschlag: erst 0,27 rad, dann ein kleiner zweiter Bogen
    return AUF + 0.34 * Math.exp(-4.2 * v) * Math.abs(Math.sin(Math.PI * Math.sqrt(v / 0.05) * 0.5));
  }

  zeichnen(dt: number, x: number, y: number) {
    this.zeit += dt;
    const T_ = this.teile; T_.anfangen();
    // Glimmen: Liste alle 0,5 s neu (aus den sichtbaren), Puls jedes Bild
    this.glimmUhr -= dt;
    if (this.glimmUhr <= 0) {
      this.glimmUhr = 0.5;
      // bewachte Kisten (Bit 7) zuerst und bis 70 m
      const ab = (k: Kiste) => Math.hypot(k.x - x, k.y - y) - (k.n & 128 ? 1000 : 0);
      this.glimmZiele = this.sichtbar.filter((k) => !k.offen && (kisteSorte(k.n) === 1 || kisteSorte(k.n) === 2) && Math.hypot(k.x - x, k.y - y) < (k.n & 128 ? 70 : 35))
        .sort((a, b) => ab(a) - ab(b)).slice(0, this.glimmZahl);
    }
    for (const k of this.glimmZiele) {
      if (k.offen) continue;
      const g = kisteMass(k.n), puls = 0.5 + 0.5 * Math.sin(this.zeit * 2.6 + k.x * 1.7), s = kisteSorte(k.n);
      // über dem Deckel (Truhe gewölbt), damit der Deckel das Leuchtbild nicht halb verdeckt
      const wache = (k.n & 128) !== 0; // bewacht: groß, kräftig, rotgold – sichtbarer Lohn für den Koloss
      const a = (wache ? 1 : s === 2 ? 0.95 : 0.7) * (0.5 + 0.5 * puls);
      T_.neu(k.x, k.z + (HS[s] + (s === 2 ? 0.26 : 0.14)) * g + (wache ? 0.25 : 0), -k.y, (wache ? 2.4 : 1.0) * (1 + 0.35 * puls) * g,
        1, wache ? 0.69 : 0.92, wache ? 0.44 : 0.75, a, 1);
    }
    // 23.12.: frisch geöffnete Kisten – Schein aus dem Kasten in der Farbe der besten Seltenheit, Funken über der Kante, EIN Punktlicht (PC)
    this.frisch = this.frisch.filter((k) => this.zeit - k.ab < 1.6);
    let hell = 0, lichtK: Kiste | null = null;
    for (const k of this.frisch) {
      const s = kisteSorte(k.n), g = kisteMass(k.n), t = this.zeit - k.ab, st = Math.max(0, k.stufe ?? 0);
      if (s === 3) continue; // Spind verrät den Inhalt nicht
      const [r, gg, b] = stufeFarbe(st), oben = k.z + HS[s] * g;
      if (t < 1.2) {
        const a = Math.sin(Math.min(1, t / 1.2) * Math.PI) * (t < 0.12 ? 0 : 1);
        T_.neu(k.x, oben + 0.18, -k.y, (1.1 + 0.6 * a) * g * (1 + 0.15 * st), r, gg, b, a * (0.7 + 0.08 * st), 1);
        if (a > hell) { hell = a; lichtK = k; }
      }
      // Funken erst, wenn der Inhalt (Seltenheit) da ist – sonst sprühen sie grau, obwohl eine legendäre Waffe drin liegt
      if (!k.funken && t >= 0.14 && ((k.stufe ?? -1) >= 0 || t >= 0.45)) {
        k.funken = true;
        const zahl = 6 + 5 * st, dr = kisteDrehung(k.n);
        for (let i = 0; i < zahl; i++) {
          // von der vorderen Kastenkante (Deckel geht hinten auf), nach oben und etwas nach vorn
          const quer = (Math.random() - 0.5) * L * g, vor = (Math.random() * 0.5) * T * g, c = Math.cos(dr), sn = Math.sin(dr);
          const ox = c * quer + sn * vor, oz = -sn * quer + c * vor; // three-Lage: x, -y
          const sp = 0.4 + Math.random() * 1.1, wi = Math.random() * Math.PI * 2;
          this.funken.push({ x: k.x + ox, y: oben + 0.05, z: -k.y + oz, vx: Math.cos(wi) * sp, vy: 2 + Math.random() * 2 + 0.3 * st, vz: Math.sin(wi) * sp,
            t: 0, dauer: 0.5 + Math.random() * 0.6, r, g: gg, b, gross: (0.035 + Math.random() * 0.035) * (1 + 0.1 * st) });
        }
      }
    }
    if (this.funken.length > 70) this.funken.splice(0, this.funken.length - 70);
    this.funken = this.funken.filter((f) => {
      f.t += dt; if (f.t > f.dauer) return false;
      f.vy -= 7 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const k = f.t / f.dauer;
      T_.neu(f.x, f.y, f.z, f.gross * (1 - 0.5 * k), Math.min(1, f.r * 1.2 + 0.2), Math.min(1, f.g * 1.2 + 0.2), Math.min(1, f.b * 1.2 + 0.2), 1.6 * (1 - k * k), 2);
      return true;
    });
    if (this.licht) {
      if (lichtK) {
        const st = Math.max(0, lichtK.stufe ?? 0), [r, gg, b] = stufeFarbe(st, 0.1), g = kisteMass(lichtK.n);
        this.licht.color.setRGB(r, gg, b, THREE.SRGBColorSpace); this.licht.intensity = hell * (3 + 2 * st);
        this.licht.position.set(lichtK.x, lichtK.z + (HS[kisteSorte(lichtK.n)] + 0.45) * g, -lichtK.y);
      } else this.licht.intensity = 0;
    }
    if (this.warm > 0) { this.warm--; T_.neu(this.warmPos.x, this.warmPos.y, this.warmPos.z, 0.2, 1, 1, 1, 0.003, 1); }
    T_.fertig();
    while (this.neuOffen.length && this.zeit - this.neuOffen[0].t > 1.5) this.neuOffen.shift();
    const bewegt = Math.max(Math.abs(x - this.letzt.x), Math.abs(y - this.letzt.y)) > 4;
    if (!this.neu && !bewegt && !this.laeuft) return;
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
    for (const k of sichtbar) zahl[bildSorte(k.n)]++;
    for (let s = 0; s < 4; s++) {
      if (zahl[s] > this.kaesten[s].instanceMatrix.count) { // wachsen
        let neu = this.kaesten[s].instanceMatrix.count; while (neu < zahl[s]) neu *= 2;
        for (const liste of [this.kaesten, this.deckel]) {
          const alt = liste[s], im = new THREE.InstancedMesh(alt.geometry, alt.material, neu);
          im.castShadow = alt.castShadow; im.receiveShadow = true; im.frustumCulled = false; im.setColorAt(0, WEISS);
          this.gruppe.remove(alt); alt.dispose(); this.gruppe.add(im); liste[s] = im;
        }
      }
      this.kaesten[s].count = 0; this.deckel[s].count = 0;
    }
    const f = this.farbe;
    for (const k of sichtbar) {
      // b: gezeichnete Sorte – Abwurf-Truhen als hohe Munitionskiste (Militärgut statt Schatztruhe, 23.12.), Kasten auf Truhenhöhe gestreckt
      const s = kisteSorte(k.n), b = bildSorte(k.n), g = kisteMass(k.n), streck = b !== s ? HS[s] / HS[b] : 1;
      this.q.setFromAxisAngle(this.achse, kisteDrehung(k.n));
      // 19.12.: Hüpfer beim Aufschnappen: Kiste staucht, springt hoch, federt nach (nicht beim Spind); 23.12. an den Deckelanschlag gelegt
      const tk = k.ab < 0 ? 9 : this.zeit - k.ab, u = tk - 0.36;
      const hops = k.offen && s !== 3 && u > 0 && u < 0.3 ? Math.sin((u / 0.3) * Math.PI) : 0;
      const quetsch = k.offen && s !== 3 && tk > 0.02 && u < 0.36 ? (tk < 0.12 ? -0.05 * Math.sin((tk / 0.12) * Math.PI) : u < 0 ? 0 : 0.07 * Math.sin((u / 0.36) * Math.PI * 2) * (1 - u / 0.36)) : 0;
      this.m.compose(this.p.set(k.x, k.z + hops * 0.06 * g, -k.y), this.q, this.s.set(g * (1 - quetsch * 0.5), g * (1 + quetsch), g * (1 - quetsch * 0.5)));
      this.mk.copy(this.m); if (streck !== 1) this.mk.multiply(this.dreh.makeScale(1, streck, 1)); // Deckel bleibt ungestreckt
      // Instanzfarbe (23.12.): Spindlack; Abwurf-Truhe oliv (Militärgut); offen = geplündert, dunkel und matt
      f.copy(s === 3 ? LACK[(k.n * 7 + Math.floor(k.x * 3)) & 3] : WEISS);
      if (s !== 3 && kisteAbwurf(k.n)) f.multiply(ABWURF_FARBE);
      if (k.offen) { const leer = s === 3 ? 0.75 : LEER, w = k.ab < 0 ? 1 : glatt(0.6, 1.6, tk); f.multiplyScalar(1 + (leer - 1) * w); }
      this.kaesten[b].setColorAt(this.kaesten[b].count, f); this.deckel[b].setColorAt(this.deckel[b].count, f);
      this.kaesten[b].setMatrixAt(this.kaesten[b].count++, this.mk);
      const w = k.offen ? this.winkel(tk) : 0;
      if (k.offen && tk < 1.7) this.laeuft = true;
      // Deckel: zur Hinterkante (z = -T/2, Kastenhöhe) und dort um die Querachse drehen; Spindtür: linke Vorderkante, Hochachse
      if (s === 3) this.md.makeTranslation(-SB / 2, 0, SD / 2).multiply(this.dreh.makeRotationAxis(this.achse, w * 0.95));
      else this.md.makeTranslation(0, HS[s], -T / 2).multiply(this.dreh.makeRotationAxis(this.quer, w));
      this.deckel[b].setMatrixAt(this.deckel[b].count++, this.md.premultiply(this.m));
    }
    for (const liste of [this.kaesten, this.deckel]) for (const im of liste) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  private farbe = new THREE.Color(); private mk = new THREE.Matrix4();

  /** Leuchtbild-Programm hinter dem Ladebildschirm übersetzen: drei Bilder ein fast unsichtbares Teil an pos (Welt) */
  private warm = 0; private warmPos = new THREE.Vector3();
  vorwaermen(pos: THREE.Vector3) { this.warm = 3; this.warmPos.copy(pos); }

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
