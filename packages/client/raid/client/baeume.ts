// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/baeume.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Straßenbäume aus OpenStreetMap als Instanzen: Stamm + Krone aus Klumpen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function krone(seed: number, detail = 3): THREE.BufferGeometry {
  const teile: THREE.BufferGeometry[] = [];
  let s = seed;
  const zufall = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 7; k++) {
    const g = new THREE.IcosahedronGeometry(1.6 + zufall() * 1.1, detail);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const f = 0.82 + 0.28 * Math.abs(Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + y * 1.9));
      p.setXYZ(i, x * f, y * f * 0.85, z * f);
    }
    const w = (k / 7) * Math.PI * 2;
    const r = k === 0 ? 0 : 1.7 + zufall();
    g.translate(Math.cos(w) * r, 6.2 + zufall() * 2.2 + (k === 0 ? 1.4 : 0), Math.sin(w) * r);
    teile.push(g.index ? g.toNonIndexed() : g);
  }
  const g = mergeGeometries(teile)!;
  const farben = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) {
    const y = g.attributes.position.getY(i);
    const v = 0.75 + zufall() * 0.3 + (y - 7) * 0.04;
    const gelb = zufall() * 0.15;
    farben.set([(0.16 + gelb) * v, (0.27 + gelb * 0.6) * v, 0.09 * v], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  // Normalen von der Kronenmitte weg: wirkt weich wie Laub statt kantig
  const nor = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) {
    const x = g.attributes.position.getX(i), y = g.attributes.position.getY(i) - 7.2, z = g.attributes.position.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    nor.set([x / l, y / l, z / l], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

/**
 * Zweigtextur: links ein deckender Streifen (dort holen sich die Äste ihre Farbe), rechts feines Reisig auf transparentem Grund.
 * Wird mit der Rindenfarbe (Vertexfarben) multipliziert, Alpha-Test statt Sortierung.
 */
let zweigBild: THREE.Texture | null = null;
function zweigTextur(): THREE.Texture {
  if (zweigBild) return zweigBild;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 256); // breiter deckender Streifen: bleibt auch in kleinen Mipmaps deckend
  let s = 7;
  const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  const zweig = (x: number, y: number, w: number, l: number, d: number) => {
    const x2 = x + Math.sin(w) * l, y2 = y - Math.cos(w) * l;
    g.lineWidth = Math.max(0.8, d * 0.9); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    if (d <= 0.4) return;
    const n = 2 + Math.floor(z() * 2);
    for (let i = 0; i < n; i++) zweig(x + (x2 - x) * (0.4 + z() * 0.6), y + (y2 - y) * (0.4 + z() * 0.6), w + (z() - 0.5) * 1.5, l * (0.5 + z() * 0.25), d * 0.6);
  };
  for (let k = 0; k < 3; k++) zweig(162 + (k - 1) * 12, 254, (k - 1) * 0.2, 90, 3.2);
  zweigBild = new THREE.CanvasTexture(c);
  zweigBild.colorSpace = THREE.SRGBColorSpace;
  zweigBild.anisotropy = 4;
  return zweigBild;
}

/**
 * Laubtextur: links derselbe deckende Streifen (Äste, Füllkörper), rechts ein Büschel aus vielen kleinen Blättern
 * in Grautönen (Licht/Schatten im Büschel), Farbe kommt aus den Vertexfarben.
 */
let laubBild: THREE.Texture | null = null;
export function laubTextur(): THREE.Texture {
  if (laubBild) return laubBild;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 256);
  let s = 11;
  const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // Büschel im Feld x 72–256: dichter Kern, ausgefranster Rand
  for (let i = 0; i < 520; i++) {
    const w = z() * Math.PI * 2, rr = Math.pow(z(), 0.65) * 88;
    const x = 164 + Math.cos(w) * rr, y = 128 + Math.sin(w) * rr * 1.25;
    if (x < 76) continue;
    const hell = Math.round(150 + 105 * (1 - rr / 88) * (0.6 + 0.4 * z()) + (y < 128 ? 20 : -10));
    g.fillStyle = `rgb(${hell},${hell},${hell})`;
    g.save(); g.translate(x, y); g.rotate(z() * Math.PI * 2);
    g.beginPath(); g.ellipse(0, 0, 3.2 + z() * 2.6, 1.8 + z() * 1.4, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  laubBild = new THREE.CanvasTexture(c);
  laubBild.colorSpace = THREE.SRGBColorSpace;
  laubBild.anisotropy = 4;
  return laubBild;
}

/** Kahler Winterbaum: Äste in drei Ordnungen als dünne, sich verjüngende Zylinder (Rinde graubraun), an den Spitzen Reisig-Karten */
// form: 0 rund (Linde), 1 schlank-säulig (Hainbuche/Säulenahorn), 2 breit ausladend (Platane/Kastanie)
/** Nadelbaum (Fichte/Tanne, 13.12.): Kegel aus hängenden Zweigkarten in Etagen bis ~12,5 m, Mittelstamm bis zur Spitze; Winter wie Sommer */
function nadelKrone(seed: number, detail = 3): THREE.BufferGeometry {
  let s = seed; const zufall = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const teile: THREE.BufferGeometry[] = [];
  const stamm = new THREE.CylinderGeometry(0.06, 0.2, 8, detail > 0 ? 5 : 3, 1, true); stamm.translate(0, 8.6, 0);
  const sn = stamm.toNonIndexed(); const suv = sn.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < suv.count; i++) suv.setXY(i, 0.12, 0.5);
  teile.push(sn);
  const stammEcken = sn.attributes.position.count;
  const unten = 1.6, spitze = 12.6, etagen = detail > 0 ? 11 : 6;
  for (let e = 0; e < etagen; e++) {
    const y = unten + (spitze - unten) * (e / etagen) + zufall() * 0.3;
    const r = 3.0 * Math.pow(1 - (y - unten) / (spitze - unten), 0.9) + 0.35;
    const n = detail > 0 ? 7 : 4, w0 = zufall() * 6.28;
    for (let k = 0; k < n; k++) {
      const w = w0 + (k / n) * Math.PI * 2 + (zufall() - 0.5) * 0.4;
      const dx = Math.cos(w), dz = Math.sin(w), qx = -dz, qz = dx;
      const breit = (0.9 + r * 0.35) * (detail > 0 ? 1 : 1.5), haengen = 0.35 + r * 0.18;
      // innen am Stamm, außen hängend: Karte von der Achse bis r, nach außen abfallend
      const a = new THREE.Vector3(dx * 0.1, y + 0.15, dz * 0.1), b = new THREE.Vector3(dx * r, y - haengen, dz * r);
      const p = [a.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), -breit * 0.25), a.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), breit * 0.25),
        b.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), breit / 2), b.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), -breit / 2)];
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const nv = new THREE.Vector3(dx * 0.55, 0.8, dz * 0.55).normalize(), nor = new Float32Array(18); for (let i = 0; i < 6; i++) nor.set(nv.toArray(), i * 3);
      kg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]), 2));
      teile.push(kg);
    }
  }
  const g = mergeGeometries(teile)!;
  const farben = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) {
    if (i < stammEcken) { farben.set([0.11, 0.08, 0.06], i * 3); continue; }
    const t = 0.75 + zufall() * 0.3; farben.set([0.09 * t, 0.2 * t, 0.12 * t], i * 3); // dunkles Blaugrün
  }
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return g;
}

function kahleKrone(seed: number, detail = 3, laub = false, form = 0): THREE.BufferGeometry {
  if (form === 3) return nadelKrone(seed, detail);
  const teile: THREE.BufferGeometry[] = [];
  const spitzen: [THREE.Vector3, THREE.Vector3, number][] = [];
  const zweige: THREE.Vector3[] = [];
  let s = seed;
  const zufall = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const seiten = detail > 0 ? 5 : 3;
  const oben = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion();
  const ast = (von: THREE.Vector3, richtung: THREE.Vector3, laenge: number, r: number, ordnung: number) => {
    const g = new THREE.CylinderGeometry(r * 0.6, r, laenge, seiten, 1, true);
    g.translate(0, laenge / 2, 0);
    q.setFromUnitVectors(oben, richtung);
    g.applyQuaternion(q); g.translate(von.x, von.y, von.z);
    const ng = g.index ? g.toNonIndexed() : g;
    const uv = ng.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.12, 0.5); // deckender Streifen der Zweigtextur
    teile.push(ng);
    if (ordnung === 2) zweige.push(von.clone().addScaledVector(richtung, laenge * 0.8));
    if (ordnung >= (detail > 0 ? 3 : 2)) { spitzen.push([von.clone().addScaledVector(richtung, laenge), richtung.clone(), laenge]); return; }
    const n = ordnung === 0 ? 3 : 2 + Math.floor(zufall() * 2);
    for (let i = 0; i < n; i++) {
      const t = 0.45 + zufall() * 0.5;
      const start = von.clone().addScaledVector(richtung, laenge * t);
      const w = zufall() * Math.PI * 2, neig = form === 1 ? 0.3 + zufall() * 0.3 : form === 2 ? 0.85 + zufall() * 0.7 : 0.55 + zufall() * 0.6;
      v.set(Math.cos(w) * neig, 1, Math.sin(w) * neig).normalize();
      const neu = richtung.clone().multiplyScalar(0.7).add(v).normalize();
      ast(start, neu, laenge * (form === 1 ? 0.45 + zufall() * 0.15 : 0.5 + zufall() * 0.2), r * 0.55, ordnung + 1);
    }
  };
  // vier bis fünf Hauptäste ab 2,8–4 m
  const haupt = 4 + Math.floor(zufall() * 2);
  for (let k = 0; k < haupt; k++) {
    const w = (k / haupt) * Math.PI * 2 + zufall() * 0.6;
    const neig = form === 1 ? 0.22 + zufall() * 0.2 : form === 2 ? 1.2 + zufall() * 0.6 : 0.7 + zufall() * 0.5;
    const von = new THREE.Vector3(0, (form === 2 ? 2.4 : 2.8) + zufall() * 1.4, 0);
    const lang = (3.4 + zufall() * 1.6) * (form === 1 ? 1.3 : form === 2 ? 1.15 : 1);
    ast(von, new THREE.Vector3(Math.cos(w) * neig, 1, Math.sin(w) * neig).normalize(), lang, 0.17, 1);
  }
  ast(new THREE.Vector3(0, 4.9, 0), new THREE.Vector3(0.05, 1, 0).normalize(), 3.8, 0.17, 1); // setzt im Stamm an (endet bei 5,2 m), sonst Lücke
  if (laub) return laubKrone(teile, spitzen, zweige, detail, zufall);
  // Reisig: je Spitze zwei gekreuzte Karten entlang der Astrichtung
  const astEcken = teile.reduce((n, t) => n + t.attributes.position.count, 0);
  const gross = detail > 0 ? 1.0 : 1.5;
  for (const [ende, dir] of spitzen) {
    const quer1 = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0.3).normalize()).normalize();
    const quer2 = new THREE.Vector3().crossVectors(dir, quer1).normalize();
    for (const quer of [quer1, quer2]) {
      const lang = 1.9 * gross, breit = 1.7 * gross;
      const a = ende.clone().addScaledVector(dir, -0.45 * gross), b = ende.clone().addScaledVector(dir, lang - 0.45 * gross);
      const p = [a.clone().addScaledVector(quer, -breit / 2), a.clone().addScaledVector(quer, breit / 2), b.clone().addScaledVector(quer, breit / 2), b.clone().addScaledVector(quer, -breit / 2)];
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const uvs = new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]);
      const n = new THREE.Vector3(0, 1, 0); // Reisig hell wie von oben beleuchtet, beidseitig gleich (siehe kroneM)
      const nor = new Float32Array(18); for (let i = 0; i < 6; i++) nor.set(n.toArray(), i * 3);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      kg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      teile.push(kg);
    }
  }
  const g = mergeGeometries(teile)!;
  const farben = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) {
    const t = (0.8 + zufall() * 0.25) * (i < astEcken ? 1 : 0.42); // Reisig dunkler: Karten fangen sonst volles Licht
    farben.set([0.26 * t, 0.235 * t, 0.21 * t], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return g;
}

/**
 * Sommerkrone auf dem Astgerüst: dunkle Füllkörper an den Zweigen geben Dichte, darüber Blattbüschel-Karten
 * (drei Lagen je Spitze). Normalen von der Kronenmitte weg: oben hell, unten im Schatten wie echtes Laub.
 */
function laubKrone(teile: THREE.BufferGeometry[], spitzen: [THREE.Vector3, THREE.Vector3, number][], zweige: THREE.Vector3[], detail: number, zufall: () => number): THREE.BufferGeometry {
  const astEcken = teile.reduce((n, t) => n + t.attributes.position.count, 0);
  const mitte = new THREE.Vector3();
  for (const [e] of spitzen) mitte.add(e);
  mitte.divideScalar(spitzen.length || 1); mitte.y -= 0.8;
  const fern = detail === 0;
  // Keine geschlossenen Füllkörper mehr (wirkten von unten wie flache Scheiben): Dichte nur aus Blattbüscheln,
  // an den Spitzen und als Wolke um die Zweige verteilt, jede Karte zufällig gedreht
  const gross = fern ? 2.4 : 1.0; // fern: wenige, aber große Büschel, sonst wirken die Kronen am Horizont wie Palmen
  const achsen = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const buesche: THREE.Vector3[] = [];
  for (const [e, d] of spitzen) buesche.push(e.clone().addScaledVector(d, 0.35));
  const wolke = fern ? 1 : 4;
  for (const p of zweige) for (let k = 0; k < wolke; k++) {
    const w = zufall() * Math.PI * 2, r = fern ? 1.2 + zufall() * 1.2 : 0.6 + zufall() * 1.3;
    buesche.push(p.clone().add(new THREE.Vector3(Math.cos(w) * r, (zufall() - 0.3) * 1.4, Math.sin(w) * r)));
  }
  for (const zentrum of buesche) {
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(zufall() * 3, zufall() * 3, zufall() * 3));
    const lagen = fern ? 2 : 3;
    for (let k = 0; k < lagen; k++) {
      const a = achsen[k].clone().applyQuaternion(rot), b = achsen[(k + 1) % 3].clone().applyQuaternion(rot);
      const gr = (2.5 + zufall() * 0.9) * gross;
      const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => zentrum.clone().addScaledVector(a, (u * gr) / 2).addScaledVector(b, (v * gr) / 2));
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const uvs = new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      kg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18), 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      teile.push(kg);
    }
  }
  const g = mergeGeometries(teile)!;
  const pos = g.attributes.position, nor = g.attributes.normal as THREE.BufferAttribute;
  const farben = new Float32Array(pos.count * 3);
  // Baumton: von sattem zu gelblichem Grün
  const ton = zufall();
  const blatt = [0.25 + ton * 0.1, 0.4 + ton * 0.05, 0.1 + ton * 0.02];
  for (let i = 0; i < pos.count; i++) {
    // Äste dunkel wie der Stamm (hellgraue Äste wirkten unter der Krone wie Kunststoff)
    if (i < astEcken) { const t = 0.8 + zufall() * 0.3; farben.set([0.11 * t, 0.085 * t, 0.06 * t], i * 3); continue; }
    // Normale halb von der Kronenmitte weg, halb nach oben: Unterseite bleibt grün statt fast schwarz (durchscheinendes Laub)
    const x = pos.getX(i) - mitte.x, y = pos.getY(i) - mitte.y, zz = pos.getZ(i) - mitte.z, l = Math.hypot(x, y, zz) || 1;
    const nx = (x / l) * 0.6, ny = (y / l) * 0.6 + 0.4, nz = (zz / l) * 0.6, nl = Math.hypot(nx, ny, nz) || 1;
    nor.setXYZ(i, nx / nl, ny / nl, nz / nl);
    const t = (0.95 + zufall() * 0.35) * (0.9 + 0.12 * Math.min(1, Math.max(-1, y / 4)));
    farben.set([blatt[0] * t, blatt[1] * t, blatt[2] * t], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return g;
}

/**
 * Bäume mit zwei Stufen: nah die volle Krone mit Schatten, fern eine grobe Krone ohne Schatten,
 * außerhalb der Sichtweite gar nicht. aktualisieren() sortiert neu, wenn man sich bewegt hat.
 */
export class Baeume {
  readonly gruppe = new THREE.Group();
  private stufen: { stamm: THREE.InstancedMesh; kronen: THREE.InstancedMesh[] }[] = [];
  private matrizen: THREE.Matrix4[] = [];
  private sorte: number[] = [];
  private toene: THREE.Color[] = [];
  private stammFarbe: THREE.Color[] = [];
  private lx = 1e9; private ly = 1e9;

  constructor(private punkte: ([number, number] | [number, number, number])[], hoehe: (x: number, y: number) => number, schatten: boolean, private nah = 90, private weit = 900, winter = false) {
    // Stammfarbe je Baum über Instanzfarbe (Birken weiß), Grundfarbe deshalb weiß
    const stammM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const stammBraun = new THREE.Color(winter ? 0x514a42 : 0x5c4c3e), stammBirke = new THREE.Color(0xcfcac0);
    const kroneM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, map: winter ? zweigTextur() : laubTextur(), alphaTest: 0.4 });
    // Karten beidseitig: Rückseiten nicht umdrehen, sonst ist eine Seite schwarz
    kroneM.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    // Nachbarn je Baum (Raster 18 m) – trennt Park-/Waldgruppen von Straßenreihen
    const raster = new Map<string, number[]>();
    punkte.forEach(([x, y], i) => { const k = Math.floor(x / 18) + ',' + Math.floor(y / 18); (raster.get(k) ?? raster.set(k, []).get(k)!).push(i); });
    const dicht = punkte.map(([x, y]) => { let c = 0; const i0 = Math.floor(x / 18), j0 = Math.floor(y / 18);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of raster.get((i0 + a) + ',' + (j0 + b)) ?? []) { const [ox, oy] = punkte[o]; const d = Math.hypot(ox - x, oy - y); if (d > 0 && d < 18) c++; }
      return c; });
    punkte.forEach(([x, y, faktor], n) => {
      const h = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const z = Math.abs(h);
      const groesse = (0.75 + z * 0.55) * (faktor ?? 1); // Faktor: alte Platzbäume aus Luftbild/Foto
      e.set((z - 0.5) * 0.06, z * 6.28, 0);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, hoehe(x, y) - 0.1, -y), q, new THREE.Vector3(groesse, groesse * (0.9 + z * 0.2), groesse));
      this.matrizen.push(m.clone());
      // Art je 50-m-Feld (Alleen einheitlich), alte Platzbäume breit ausladend
      const feld = Math.abs(Math.sin(Math.floor(x / 50) * 7.13 + Math.floor(y / 50) * 3.71) * 1000) % 1;
      // 13.12. (Robin: Parks „sehr low“): je Art zwei Kronen (Index form*2+Variante) und eigener Laubton je Baum –
      // vorher waren alle Bäume einer Art deckungsgleich und gleich grün
      // Nadelbäume nur in dichten Gruppen (Park/Wald, ≥ 6 Nachbarn in 18 m), nie in Alleen; dort jedes dritte 50-m-Feld
      const birke = !(faktor && faktor > 1.2) && Math.abs(Math.sin(x * 0.917 + y * 0.311) * 5531) % 1 < 0.1; // jede zehnte, einzeln gestreut
      const form = birke ? 4 : faktor && faktor > 1.2 ? 2 : dicht[n] >= 6 && feld > 0.66 ? 3 : feld < 0.5 ? 0 : feld < 0.75 ? 1 : 2;
      this.stammFarbe.push(birke ? stammBirke : stammBraun);
      const v = Math.abs(Math.sin(x * 3.17 + y * 9.71) * 9973) % 1;
      this.sorte.push(form * 2 + (v < 0.5 ? 0 : 1)); void n;
      const t2 = Math.abs(Math.sin(x * 5.3 + y * 1.9) * 4271) % 1, hell = 0.82 + Math.abs(Math.sin(x * 0.7 - y * 2.3) * 811) % 1 * 0.32;
      // Ton: gelbgrün (Linde/Birke) … neutral … blaugrün-dunkel (Eiche/Buche); im Winter nur Helligkeit
      const ton = winter ? new THREE.Color(hell, hell, hell)
        : form === 4 ? new THREE.Color().setRGB(hell * 1.25, hell * 1.12, hell * 0.62) // Birke: helles Gelbgrün
        : new THREE.Color().setRGB(hell * (0.92 + t2 * 0.22), hell * (1.02 - t2 * 0.04), hell * (0.78 + (1 - t2) * 0.3));
      this.toene.push(ton);
    });
    for (const [detail, stammSeiten, mitSchatten] of [[3, 7, schatten], [0, 4, false]] as const) {
      const stammG = new THREE.CylinderGeometry(0.17, 0.27, 5.2, stammSeiten);
      stammG.translate(0, 2.6, 0);
      const stamm = new THREE.InstancedMesh(stammG, stammM, punkte.length);
      stamm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(punkte.length * 3).fill(1), 3);
      stamm.castShadow = mitSchatten; stamm.count = 0;
      const kronen = [11, 53, 23, 71, 37, 89, 41, 97, 61, 83].map((seed, i) => {
        // Form 4 = Birke: schlankes Gerüst (wie 1), eigene Kronen
        const im = new THREE.InstancedMesh(kahleKrone(seed, detail, !winter, (i >> 1) === 4 ? 1 : i >> 1), kroneM, punkte.length);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(punkte.length * 3).fill(1), 3);
        im.castShadow = mitSchatten; im.receiveShadow = mitSchatten; im.count = 0;
        return im;
      });
      this.gruppe.add(stamm, ...kronen);
      this.stufen.push({ stamm, kronen });
    }
  }

  /** Spielerposition (x Ost, y Nord): nah/fern neu verteilen, wenn mehr als 12 m bewegt */
  aktualisieren(x: number, y: number) {
    if (Math.hypot(x - this.lx, y - this.ly) < 12) return;
    this.lx = x; this.ly = y;
    for (const st of this.stufen) { st.stamm.count = 0; for (const k of st.kronen) k.count = 0; }
    this.punkte.forEach(([px, py], i) => {
      const d = Math.hypot(px - x, py - y);
      if (d > this.weit) return;
      const st = this.stufen[d < this.nah ? 0 : 1];
      st.stamm.setColorAt(st.stamm.count, this.stammFarbe[i]);
      st.stamm.setMatrixAt(st.stamm.count++, this.matrizen[i]);
      const k = st.kronen[this.sorte[i]];
      k.setColorAt(k.count, this.toene[i]);
      k.setMatrixAt(k.count++, this.matrizen[i]);
    });
    for (const st of this.stufen) for (const im of [st.stamm, ...st.kronen]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); }
  }
}
