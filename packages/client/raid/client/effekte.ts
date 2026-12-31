// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/effekte.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Kurze Effekte: Leuchtspur, Mündungsfeuer (ein wiederverwendetes Licht), Treffer-Spritzer.
import * as THREE from 'three';
import { Teilchen } from './teilchen';

/** Leuchtspur: ein wandernder Streifen (dünner Zylinder) statt einer 1-Pixel-Linie, die man aus der Schulterkamera kaum sah */
interface Spur { linie: THREE.Mesh; rest: number; dauer: number; von: THREE.Vector3; richtung: THREE.Vector3; laenge: number; staerke: number; fahne?: boolean }

// 22.12.: Verlauf im Streifen – hinten durchsichtig, vorn glühend (vorher überall gleich hell: sah aus wie ein Laserstrahl)
const spurMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
/** dünne graue Luftspur hinter der Kugel, bleibt kurz stehen */
const fahnenMat = new THREE.MeshBasicMaterial({ color: 0xdcdad2, transparent: true, opacity: 0.2, depthWrite: false });
// Einheitszylinder entlang +z von 0 bis 1: hinten dünn, dick kurz vor der Spitze
const spurGeo = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 6, 6, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), p = g.attributes.position, f = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), r = z > 0.9 ? 0.45 : 0.25 + z * 0.9, h = z ** 1.7;
    p.setXY(i, p.getX(i) * r, p.getY(i) * r); f.set([h, h * (0.62 + 0.3 * z), h * (0.22 + 0.55 * z * z)], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g;
})();
const fahnenGeo = new THREE.CylinderGeometry(1, 0.5, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const STREIFEN = 7; // Meter sichtbarer Streifen
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _f = new THREE.Color(), VORN = new THREE.Vector3(0, 0, 1), HOCH = new THREE.Vector3(0, 1, 0);
const blitzMat = new THREE.SpriteMaterial({ color: 0xffd58a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

/** Rauchwolke aus vielen kleinen Ballen, außen zerfranst (22.12.: vorher sieben große weiche Kreise – wirkte wie eine graue Kugel) */
function rauchTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.random() ** 0.7 * 40, x = 64 + Math.cos(a) * e, y = 64 + Math.sin(a) * e, r = 7 + Math.random() * 15 * (1 - e / 60), h = 205 + Math.random() * 50;
    const v = g.createRadialGradient(x, y, 0, x, y, r);
    v.addColorStop(0, `rgba(${h},${h},${h},${0.34 * (1 - e / 62)})`); v.addColorStop(1, `rgba(${h},${h},${h},0)`);
    g.fillStyle = v; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

/** 12.12. spät (Robin: Video „A city you can blow up“ – Waffe schießt dort knackiger): Mündungsfeuer als Stern mit 5–7
 *  ungleichen Zacken um einen weißglühenden Kern statt weicher Kugel; je Aufruf neu gewürfelt (drei Fassungen im Wechsel) */
function blitzTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.globalCompositeOperation = 'lighter';
  const n = 5 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const w = (i / n) * Math.PI * 2 + Math.random() * 0.5, l = 34 + Math.random() * 28, b = 0.16 + Math.random() * 0.12;
    const v = g.createLinearGradient(64, 64, 64 + Math.cos(w) * l, 64 + Math.sin(w) * l);
    v.addColorStop(0, 'rgba(255,240,190,0.95)'); v.addColorStop(0.5, 'rgba(255,170,60,0.6)'); v.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = v; g.beginPath(); g.moveTo(64 + Math.cos(w - b) * 6, 64 + Math.sin(w - b) * 6);
    g.lineTo(64 + Math.cos(w) * l, 64 + Math.sin(w) * l); g.lineTo(64 + Math.cos(w + b) * 6, 64 + Math.sin(w + b) * 6); g.fill();
  }
  const k = g.createRadialGradient(64, 64, 0, 64, 64, 30);
  k.addColorStop(0, 'rgba(255,255,240,1)'); k.addColorStop(0.35, 'rgba(255,210,120,0.85)'); k.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = k; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const blitzMats = [0, 1, 2].map(() => new THREE.SpriteMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
let blitzNr = 0;
/** Flammenzunge: kurzer Kegel in Schussrichtung (additiv), Spitze vorn */
const zungeGeo = new THREE.ConeGeometry(1, 1, 7, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const zungeMat = new THREE.MeshBasicMaterial({ color: 0xffb350, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
/** Mündungsfeuer je Waffe: Stern-Größe, Länge und Dicke der Flammenzunge (m), fliegende Glutfunken */
const FEUER: Record<string, [number, number, number, number]> = {
  pistole: [0.62, 0.38, 0.055, 2], mp: [0.5, 0.34, 0.05, 1], sturm: [0.66, 0.6, 0.06, 2], revolver: [0.9, 0.55, 0.085, 5], schrot: [1.15, 0.75, 0.15, 9], gewehr: [0.85, 0.95, 0.075, 4], werfer: [1.2, 0.5, 0.16, 6],
};

/** Einschussloch: dunkler Kern, ausgefranster heller Abplatzer-Rand (Putz), feine Risse – Alpha außen 0 */
function lochTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  v.addColorStop(0, 'rgba(20,18,16,1)'); v.addColorStop(0.18, 'rgba(35,32,28,0.95)'); v.addColorStop(0.3, 'rgba(120,112,100,0.7)');
  v.addColorStop(0.55, 'rgba(190,182,168,0.35)'); v.addColorStop(1, 'rgba(190,182,168,0)');
  g.fillStyle = v; g.beginPath();
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2, r = 18 + Math.random() * 12; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.fill();
  g.strokeStyle = 'rgba(30,26,22,0.55)'; g.lineWidth = 1;
  for (let i = 0; i < 5; i++) { const a = Math.random() * Math.PI * 2; g.beginPath(); g.moveTo(32 + Math.cos(a) * 5, 32 + Math.sin(a) * 5); g.lineTo(32 + Math.cos(a + 0.2) * 14, 32 + Math.sin(a + 0.2) * 14); g.lineTo(32 + Math.cos(a - 0.1) * 24, 32 + Math.sin(a - 0.1) * 24); g.stroke(); }
  return new THREE.CanvasTexture(c);
}

function fleckTextur() {
  // unregelmäßiger dunkelroter Fleck aus mehreren Klecksen, Rand weich
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2, r = i === 0 ? 0 : 14 + Math.random() * 30, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, gr = i === 0 ? 34 : 8 + Math.random() * 14;
    const v = g.createRadialGradient(x, y, 0, x, y, gr);
    v.addColorStop(0, 'rgba(70,6,4,0.95)'); v.addColorStop(0.7, 'rgba(60,5,3,0.8)'); v.addColorStop(1, 'rgba(50,4,2,0)');
    g.fillStyle = v; g.beginPath(); g.arc(x, y, gr, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; // sonst als linear gelesen: leuchtend rot wie Farbe statt dunkel
  return t;
}
/** Aufkleber an Hauswänden: die gezeichnete Fassade steht 6–22 cm vor der Kollisionswand (gemessen 22.12.), Löcher und Blut lagen unsichtbar dahinter.
 *  Nur die Tiefe rückt 0,28 m zur Kamera, die Lage im Bild bleibt. Nicht für den Boden: dort läge der Fleck über Füßen und Toten. */
function vorDieFassade(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 vorn = projectionMatrix * vec4(mvPosition.xyz * max(0.2, 1.0 - 0.28 / length(mvPosition.xyz)), 1.0); gl_Position.z = vorn.z / vorn.w * gl_Position.w; }`); };
  m.customProgramCacheKey = () => 'vorDieFassade'; return m;
}
const FLECKEN = 60;
const FLECK_HALT = 60, FLECK_WEG = 20;

// ───────────── Hülsen ─────────────
/** Umriss je Hülse vom Boden zum Mund: [Radius, Höhe] in mm (Rand, Auszieherrille, Körper, bei Büchsen Schulter und Hals) */
const UMRISS: Record<string, [number, number][]> = {
  pistole: [[0, 0], [5, 0], [5, 1.2], [4.2, 1.6], [4.2, 2.6], [4.9, 3.2], [4.8, 19], [3.9, 19], [3.8, 5]],
  revolver: [[0, 0], [6.5, 0], [6.5, 1.4], [5.6, 1.6], [5.6, 33], [4.7, 33], [4.6, 6]],
  sturm: [[0, 0], [4.8, 0], [4.8, 1.2], [4, 1.6], [4, 2.8], [4.8, 3.4], [4.6, 36], [3.2, 39.5], [3.2, 45], [2.7, 45], [2.6, 34]],
  gewehr: [[0, 0], [6, 0], [6, 1.4], [5, 1.8], [5, 3.2], [6, 4], [5.8, 46], [4, 50], [4, 60], [3.4, 60], [3.3, 44]],
  schrot: [[0, 0], [11, 0], [11, 1.8], [10.2, 2.2], [10.2, 17], [10, 17.2], [10, 66], [9.2, 67], [8.8, 60]],
};
/** Welche Waffe welche Hülse wirft (MP und Pistole verschießen dasselbe) */
const SORTE: Record<string, string> = { pistole: 'pistole', mp: 'pistole', sturm: 'sturm', gewehr: 'gewehr', schrot: 'schrot', revolver: 'revolver' };
/** im Spiel größer als echt: in Echtgröße war die Hülse aus der Schulterkamera (3–4 m) kaum ein Bildpunkt breit */
const HUELSE_GROSS = 1.35;
/** höchstens so viele liegen herum (Handy die Hälfte); wird es mehr, verschwindet die älteste. Alle einer Sorte sind ein Zeichenaufruf. */
export const HUELSEN_MAX = 60, HUELSEN_MAX_HANDY = 30;
/** so lange liegen sie (s), die letzte halbe Sekunde schrumpfen sie weg */
export const HUELSE_LIEGT = 14;
/** Auswurf je Waffe: [zur Seite m/s, hoch m/s, nach hinten m/s] – die MP spuckt, das Jagdgewehr wirft hoch, die Pumpe lässt nach unten fallen */
const AUSWURF: Record<string, [number, number, number]> = { pistole: [1.7, 1.5, 0.5], mp: [2.5, 1.1, 0.2], sturm: [2.6, 1.6, -0.5], schrot: [1.4, 0.7, 0.3], gewehr: [1.3, 2.1, 0.7] };
export function huelsenForm(sorte: string): THREE.BufferGeometry {
  const u = UMRISS[sorte] ?? UMRISS.pistole!, h = u.reduce((m, p) => Math.max(m, p[1]), 0);
  const g = new THREE.LatheGeometry(u.map(([r, y]) => new THREE.Vector2(r * 0.001 * HUELSE_GROSS, (y - h / 2) * 0.001 * HUELSE_GROSS)), sorte === 'schrot' ? 12 : 9);
  // Farbe je Ecke: Messing, am Mund innen Ruß, bei der Schrotpatrone Messingfuß und roter Kunststoff
  const n = g.attributes.position.count, f = new Float32Array(n * 3), je = u.length, messing = new THREE.Color(0xd8a43c), rot = new THREE.Color(0xc02a1e), russ = new THREE.Color(0x2a2018);
  for (let i = 0; i < n; i++) { const k = i % je, c = k >= je - 2 ? russ : sorte === 'schrot' && u[k]![1] > 17 ? rot : messing; f.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g;
}
/** halbe Dicke der liegenden Hülse (m) */
export const huelsenRadius = (sorte: string) => (UMRISS[sorte] ?? UMRISS.pistole!).reduce((m, p) => Math.max(m, p[0]), 0) * 0.001 * HUELSE_GROSS;

interface Huelse { m: THREE.Object3D; rest: number; v: THREE.Vector3; dreh: THREE.Vector3; boden: number; liegt: boolean; mag?: boolean; warte?: number; sorte?: string; art?: string; r?: number }

export class Effekte {
  readonly gruppe = new THREE.Group();
  private spuren: Spur[] = [];
  /** 22.12.: Blut, Splitter und Brocken (beleuchtet) – und Funken (leuchten selbst) */
  private fest = new Teilchen(420, new THREE.MeshLambertMaterial({ color: 0xffffff }));
  private glut = new Teilchen(160, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  private blitze: { s: THREE.Sprite; rest: number }[] = [];
  /** Mündungsrauch: steigt, wächst, verblasst */
  private rauch: { s: THREE.Sprite; rest: number; dauer: number; v: THREE.Vector3; deck: number; wuchs: number }[] = [];
  /** Hülsen: fliegen rechts weg und fallen */
  private huelsen: Huelse[] = [];
  private huelsenMax = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? HUELSEN_MAX_HANDY : HUELSEN_MAX;
  /** je Sorte ein InstancedMesh, von Anfang an in der Szene (Programm wird hinter dem Ladebildschirm übersetzt) */
  private huelsenBild: Record<string, THREE.InstancedMesh> = {};
  /** Geländehöhe (Daten x, y) – damit Hülsen am Aufschlagpunkt liegen statt auf der Fußhöhe des Schützen */
  hoehe: ((x: number, y: number) => number) | null = null;
  /** Hülse schlägt auf (Daten x, y; staerke = Aufprallgeschwindigkeit m/s, art = Waffe) – für das Klingeln */
  aufschlag: ((x: number, y: number, staerke: number, art: string) => void) | null = null;
  /** 20.12.: Kamera, damit der Schrei-Puls zu ihr schaut */
  kamera: THREE.Camera | null = null;
  /** 20.12.: Magazin schlägt auf (Daten x, y, Aufprall m/s) */
  magAufschlag: ((x: number, y: number, staerke: number) => void) | null = null;
  private rauchMat = new THREE.SpriteMaterial({ color: 0xc4c2be, transparent: true, opacity: 0.35, depthWrite: false });
  private huelsenMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.32 });
  /** Schrotpatrone: Kunststoff */
  private schrotMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.45 });
  private licht = new THREE.PointLight(0xffc070, 0, 14, 1.6);
  private lichtRest = 0;
  private flecken: THREE.Mesh[] = [];
  private fleckNr = 0;
  /** Alter und Größe je Fleck: nach FLECK_HALT Sekunden trocknen sie in FLECK_WEG Sekunden ein und verschwinden */
  private fleckAlter: number[] = [];
  private fleckGroesse: number[] = [];
  private fleckLangsam: number[] = [];
  private fleckMat: THREE.MeshStandardMaterial | null = null;

  /** 21.12.: Rauch aus dem Vorrat – vorher je Schuss neue Materialien, nach dem Verlöschen war das Programm wieder weg und
   *  der nächste Einschlag übersetzte es neu */
  private rauchFrei: THREE.Sprite[] = [];
  private rauchHolen(r: number, g: number, b: number): THREE.Sprite {
    const s = this.rauchFrei.pop() ?? new THREE.Sprite(this.rauchMat.clone());
    s.material.color.setRGB(r, g, b); s.material.opacity = 0; s.material.rotation = Math.random() * Math.PI * 2;
    return s;
  }
  /** eine Wolke (three-Koordinaten): breitet sich erst schnell, dann langsam aus und verweht */
  private wolke(x: number, y: number, z: number, v: THREE.Vector3, farbe: [number, number, number], gross: number, deck: number, dauer: number, wuchs = 0.9) {
    if (this.rauch.length >= 70) return;
    const s = this.rauchHolen(...farbe); s.position.set(x, y, z); s.scale.setScalar(gross); this.gruppe.add(s);
    this.rauch.push({ s, rest: dauer, dauer, deck, v, wuchs });
  }
  constructor() {
    blitzMat.map = blitzTextur();
    for (const m of blitzMats) { m.map = blitzTextur(); m.rotation = Math.random() * Math.PI * 2; }
    this.rauchMat.map = rauchTextur();
    this.gruppe.add(this.licht);
    // Vorlagen, damit alle Programme hinter dem Ladebildschirm übersetzt werden (13.12., 21.12.)
    { const r = new THREE.Sprite(this.rauchMat), sp = new THREE.Mesh(spurGeo, spurMat), fa = new THREE.Mesh(fahnenGeo, fahnenMat); for (const o of [r, sp, fa]) { o.visible = false; this.gruppe.add(o); } }
    for (const sorte of Object.keys(UMRISS)) {
      const m = new THREE.InstancedMesh(huelsenForm(sorte), sorte === 'schrot' ? this.schrotMat : this.huelsenMat, this.huelsenMax);
      m.name = `huelsen_${sorte}`; m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; this.gruppe.add(this.huelsenBild[sorte] = m);
    }
    this.gruppe.add(this.fest.mesh, this.glut.mesh); this.klecksMaterial();
    this.lochMaterial();
  }

  /** Datenkoordinaten (x Ost, y Nord, z Höhe) */
  /** boden = Fußhöhe des Schützen (Daten-z), dort bleiben die Hülsen liegen */
  schuss(von: [number, number, number], bis: [number, number, number], stark = 1, boden = von[2] - 1.0, art = 'pistole') {
    this.streifen(von, bis, 0.09, 0.9);
    const [stern, zunge, dick, funken] = FEUER[art] ?? FEUER.pistole;
    const s = new THREE.Sprite(blitzMats[blitzNr++ % 3]);
    s.position.set(von[0], von[2], -von[1]);
    s.scale.setScalar(stern * (0.85 + Math.random() * 0.4)); // Stern, je Schuss etwas anders groß
    this.gruppe.add(s);
    this.blitze.push({ s, rest: 0.045 });
    // Flammenzunge in Schussrichtung, nur zwei Bilder lang
    { const z = new THREE.Mesh(zungeGeo, zungeMat); z.position.copy(s.position);
      z.lookAt(bis[0], bis[2], -bis[1]); z.scale.set(dick, dick, zunge * (0.8 + Math.random() * 0.5));
      this.gruppe.add(z); this.blitze.push({ s: z as unknown as THREE.Sprite, rest: 0.035 }); }
    this.licht.position.copy(s.position);
    this.licht.intensity = 14 * stark;
    this.lichtRest = 0.06;
    const p = s.position, dx = bis[0] - von[0], dy = bis[2] - von[2], dz = -(bis[1] - von[1]), dl = Math.hypot(dx, dy, dz) || 1, ux = dx / dl, uy = dy / dl, uz = dz / dl;
    const zf = (n: number) => (Math.random() - 0.5) * n;
    for (let i = 0; i < funken; i++) { const v = 7 + Math.random() * 9; this.glut.neu({ x: p.x, y: p.y, z: p.z, vx: ux * v + zf(4), vy: uy * v + zf(3), vz: uz * v + zf(4), dick: 0.006, dauer: 0.07 + Math.random() * 0.1, farbe: 0xffb050, streck: 0.022, bremse: 5 }); }
    // Rauch: ein Stoß nach vorn, der abbremst, und zwei dünne Schwaden an der Mündung (22.12.: vorher stand eine deckende graue Kugel ~1 s im Bild)
    for (let i = 0; i < 4; i++) {
      const vor = i < 2 ? 3.4 - i * 1.3 : 0.5, { r, g, b } = this.rauchMat.color;
      this.wolke(p.x + zf(0.05), p.y + zf(0.04), p.z + zf(0.05), new THREE.Vector3(ux * vor + zf(0.3), uy * vor + 0.18 + Math.random() * 0.2, uz * vor + zf(0.3)), [r, g, b], 0.13 * stark, Math.min(0.55, (i < 2 ? 0.44 : 0.34) * stark), 0.5 + Math.random() * 0.45, 0.85);
    }
    // Hülse nach rechts (vom Schuss aus gesehen) mit etwas Schwung nach oben; 20.12.: je Waffe – Revolver behält die Hülsen in der Trommel,
    // Flinte wirft die rote Patrone erst beim Repetieren (0,4 s), Jagdgewehr die lange Hülse nach dem Kammerverschluss (0,55 s)
    if (AUSWURF[art]) {
      const dx = bis[0] - von[0], dy = bis[1] - von[1], l = Math.hypot(dx, dy) || 1;
      const rx = dy / l, ry = -dx / l; // rechts in Daten
      // 20.12.: aus dem Auswurf statt aus der Mündung – je Waffe so weit zurück, wie der Lauf vor dem Verschluss liegt
      const zurueck = ({ pistole: 0.1, mp: 0.22, sturm: 0.38, schrot: 0.45, gewehr: 0.55 } as Record<string, number>)[art] ?? 0.15;
      const [seit, hoch, hinten] = AUSWURF[art]!, s1 = seit * (0.8 + Math.random() * 0.4), s2 = hinten * (0.7 + Math.random() * 0.6);
      this.huelseWerfen(art, new THREE.Vector3(p.x + rx * 0.05 - (dx / l) * zurueck, p.y - 0.03, p.z - ry * 0.05 + (dy / l) * zurueck),
        new THREE.Vector3(rx * s1 - (dx / l) * s2, hoch * (0.8 + Math.random() * 0.4), -ry * s1 + (dy / l) * s2), boden, art === 'schrot' ? 0.4 : art === 'gewehr' ? 0.55 : 0);
    }
  }
  /** eine Hülse in die Luft (three-Koordinaten); ist der Vorrat voll, geht die älteste */
  private huelseWerfen(art: string, ort: THREE.Vector3, v: THREE.Vector3, boden: number, warte = 0) {
    const sorte = SORTE[art] ?? 'pistole', r = huelsenRadius(sorte), m = new THREE.Object3D();
    m.position.copy(ort); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); m.visible = !warte;
    if (this.huelsen.reduce((n, h) => n + (h.mag ? 0 : 1), 0) >= this.huelsenMax) this.huelsen.splice(this.huelsen.findIndex((h) => !h.mag), 1);
    this.huelsen.push({ m, rest: HUELSE_LIEGT, v, dreh: new THREE.Vector3(8 + Math.random() * 14, Math.random() * 8, 8 + Math.random() * 14), boden: boden + r, liegt: false, warte, sorte, art, r });
  }
  /** Lage aller Hülsen in die InstancedMeshes schreiben */
  private huelsenZeichnen() {
    const n: Record<string, number> = {};
    for (const h of this.huelsen) {
      if (h.mag || !h.m.visible || !h.sorte) continue;
      const b = this.huelsenBild[h.sorte]!, i = n[h.sorte] = (n[h.sorte] ?? -1) + 1;
      h.m.scale.setScalar(Math.min(1, Math.max(0.001, h.rest / 0.5))); h.m.updateMatrix(); b.setMatrixAt(i, h.m.matrix);
    }
    for (const [sorte, b] of Object.entries(this.huelsenBild)) { const z = (n[sorte] ?? -1) + 1; if (z || b.count) b.instanceMatrix.needsUpdate = true; b.count = z; }
  }

  /** 20.12.: leeres Magazin fällt beim Nachladen aus der Waffe (Pistole/MP/Sturm) – gleiche Fallphysik wie die Hülsen, liegt ~5 s */
  private magMat = new THREE.MeshStandardMaterial({ color: 0x24272a, metalness: 0.6, roughness: 0.5 });
  private magGeo: Record<string, THREE.BufferGeometry> = {};
  magazinFaellt(pos: THREE.Vector3, boden: number, art: string) {
    // Revolver: beim Schuss bleiben die Hülsen in der Trommel, beim Nachladen fallen alle sechs auf einmal heraus
    if (art === 'revolver') { for (let i = 0; i < 6; i++) this.huelseWerfen(art, pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.05)), new THREE.Vector3((Math.random() - 0.5) * 0.9, -0.2 - Math.random() * 0.5, (Math.random() - 0.5) * 0.9), boden); return; }
    const masse: Record<string, [number, number, number]> = { pistole: [0.022, 0.1, 0.03], mp: [0.024, 0.19, 0.034], sturm: [0.026, 0.2, 0.06] };
    const m = masse[art]; if (!m) return;
    const geo = this.magGeo[art] ??= new THREE.BoxGeometry(...m);
    const h = new THREE.Mesh(geo, this.magMat); h.position.copy(pos); h.castShadow = false;
    this.gruppe.add(h);
    this.huelsen.push({ m: h, rest: 2.0, v: new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.4, (Math.random() - 0.5) * 0.4),
      dreh: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6), boden: boden + m[0] / 2, liegt: false, mag: true });
  }

  /** 20.12.: Schrei sichtbar – drei rote Ringe am Boden laufen vom Schreier bis zur Alarmweite (SCHREI_WEITE) und verblassen;
   *  dazu ein kurzer Puls um den Kopf. Vorher gab es den Schrei nur als Klang. */
  private wellen: { m: THREE.Mesh; t: number; bis: number; weit: number; start: number; kopf: boolean }[] = [];
  private wellenGeo = new THREE.RingGeometry(0.965, 1, 64, 1).rotateX(-Math.PI / 2);
  private pulsGeo = new THREE.RingGeometry(0.75, 1, 32, 1);
  schreiWelle(x: number, y: number, boden: number, weit: number) {
    if (this.wellen.length > 12) return;
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(this.wellenGeo, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(x, boden + 0.08, -y); m.scale.setScalar(0.5); m.renderOrder = 3; this.gruppe.add(m);
      this.wellen.push({ m, t: -i * 0.22, bis: 1.3, weit, start: 0.5, kopf: false });
    }
    const p = new THREE.Mesh(this.pulsGeo, new THREE.MeshBasicMaterial({ color: 0xff5030, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    p.position.set(x, boden + 1.65, -y); p.renderOrder = 3; this.gruppe.add(p);
    this.wellen.push({ m: p, t: 0, bis: 0.55, weit: 1.6, start: 0.2, kopf: true });
  }

  /** nur Leuchtspur (Schrotgarbe: weitere Kugeln neben der Hauptspur) */
  spur(von: [number, number, number], bis: [number, number, number]) {
    this.streifen(von, bis, 0.08, 0.6);
  }

  private spurFrei: THREE.Mesh[] = [];
  private streifen(von: [number, number, number], bis: [number, number, number], dauer: number, staerke: number) {
    const a = new THREE.Vector3(von[0], von[2], -von[1]), b = new THREE.Vector3(bis[0], bis[2], -bis[1]);
    const laenge = a.distanceTo(b);
    if (laenge < 0.3) return;
    const richtung = b.clone().sub(a).normalize();
    const m = this.spurFrei.pop() ?? new THREE.Mesh(spurGeo, spurMat.clone()); m.geometry = spurGeo; (m.material as THREE.MeshBasicMaterial).copy(spurMat);
    m.frustumCulled = false;
    this.gruppe.add(m);
    const s: Spur = { linie: m, rest: dauer, dauer, von: a, richtung, laenge, staerke };
    this.spuren.push(s); this.streifenSetzen(s);
    // graue Luftspur nur hinter der Hauptkugel, höchstens 12 gleichzeitig (Dauerfeuer)
    if (staerke > 0.8 && laenge > 2 && this.spuren.length < 24) {
      const f = new THREE.Mesh(fahnenGeo, fahnenMat.clone()); f.frustumCulled = false; f.position.copy(a); f.lookAt(b); this.gruppe.add(f);
      this.spuren.push({ linie: f, rest: 0.34, dauer: 0.34, von: a, richtung, laenge, staerke, fahne: true }); this.streifenSetzen(this.spuren[this.spuren.length - 1]);
    }
  }

  private streifenSetzen(s: Spur) {
    const t = 1 - s.rest / s.dauer;
    if (s.fahne) { const r = 0.007 + 0.018 * t; s.linie.scale.set(r, r, s.laenge); (s.linie.material as THREE.MeshBasicMaterial).opacity = 0.24 * (1 - t) ** 1.5; return; }
    // Kopf läuft in der Lebenszeit einmal die ganze Strecke ab (plus Streifenlänge), Schwanz folgt
    const kopf = Math.min(s.laenge, t * (s.laenge + STREIFEN) + 0.5), schwanz = Math.max(0, kopf - STREIFEN) * Math.min(1, Math.max(0, (t - 0.35) / 0.25)); // die ersten Bilder hängt die Spur noch an der Mündung
    _a.copy(s.richtung).multiplyScalar(schwanz).add(s.von);
    _b.copy(s.richtung).multiplyScalar(kopf).add(s.von);
    s.linie.position.copy(_a);
    s.linie.lookAt(_b);
    const r = 0.024 * (0.5 + s.staerke * 0.6);
    s.linie.scale.set(r, r, Math.max(0.01, kopf - schwanz));
    (s.linie.material as THREE.MeshBasicMaterial).opacity = s.staerke * (0.5 + 0.5 * Math.max(0, s.rest / s.dauer));
  }

  /** Splitter in alle Richtungen (Datenkoordinaten) – auch vom Battle Royale benutzt */
  treffer(x: number, y: number, z: number, farbe = 0x5a0d0a, n = 14) { this.splitter(x, y, z, 0, 0.35, 0, farbe, n, 2.6, 0.02); }

  /** Splitterkegel: Hauptrichtung (dx, dy, dz) in three-Koordinaten, Länge 0 = rundum */
  private splitter(x: number, y: number, z: number, dx: number, dy: number, dz: number, farbe: number, n: number, tempo: number, dick: number) {
    const boden = this.hoehe ? Math.min(z, this.hoehe(x, y)) : undefined, zf = () => (Math.random() - 0.5) * 1.5;
    for (let i = 0; i < n; i++) {
      const v = tempo * (0.4 + Math.random() * 0.9);
      this.fest.neu({ x, y: z, z: -y, vx: (dx + zf()) * v, vy: (dy + zf() * 0.8 + 0.35) * v, vz: (dz + zf()) * v, dick: dick * (0.4 + Math.random() * 0.9), dauer: 0.7 + Math.random() * 0.9, farbe, boden });
    }
  }

  /** Staubwolken (Kiste geht auf, Abwurf landet, Körper schlägt auf); Datenkoordinaten */
  staub(x: number, y: number, z: number, n = 4, gross = 0.35, deck = 0.4) {
    for (let i = 0; i < n; i++) { const w = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 0.9; this.wolke(x + Math.sin(w) * 0.15, z, -y + Math.cos(w) * 0.15, new THREE.Vector3(Math.sin(w) * v, 0.15 + Math.random() * 0.3, Math.cos(w) * v), [0.62, 0.57, 0.48], gross * (0.7 + Math.random() * 0.6), deck, 0.6 + Math.random() * 0.5, 0.9); }
  }

  /** 22.12.: Blut fliegt mit der Kugel: Hauptmenge hinten aus dem Körper (w = Schussrichtung, atan2(Ost, Nord)), ein kleiner Teil zurück zum
   *  Schützen, dazu feiner Nebel. Tropfen hinterlassen kleine Kleckse am Boden. Kopf: mehr und höher. */
  blut(x: number, y: number, z: number, w: number, farbe: number, stark = 1, kopf = false) {
    const ux = Math.sin(w), uz = -Math.cos(w), boden = this.hoehe ? this.hoehe(x, y) + 0.02 : z - 1.2, zf = (n: number) => (Math.random() - 0.5) * n;
    const n = Math.round((kopf ? 38 : 26) * Math.min(1.8, stark)), auf = kopf ? 1.7 : 0.9;
    for (let i = 0; i < n; i++) {
      const zurueck = i % 5 === 0, v = (zurueck ? -1.4 : 2.2 + Math.random() ** 2 * 5) * (0.75 + stark * 0.25), quer = zurueck ? 2 : 0.7 + v * 0.3;
      const dick = 0.004 + Math.random() ** 3 * 0.013;
      this.fest.neu({ x: x + ux * 0.1 + zf(0.08), y: z + zf(0.1), z: -y + uz * 0.1 + zf(0.08), vx: ux * v + zf(quer), vy: auf * Math.random() * 1.6 + zf(1.4), vz: uz * v + zf(quer), dick, dauer: 1.4, farbe, streck: 0.028, bremse: 1.2, boden, kleckst: true });
    }
    _f.setHex(farbe); const f: [number, number, number] = [_f.r * 1.5, _f.g * 1.3, _f.b * 1.3]; // Nebel: aus der Schulterkamera das, was man vom Treffer sieht
    for (let i = 0; i < (kopf ? 5 : 4); i++) this.wolke(x + ux * 0.15, z + zf(0.1), -y + uz * 0.15, new THREE.Vector3(ux * (0.6 + i) + zf(0.9), 0.2 + zf(0.6), uz * (0.6 + i) + zf(0.9)), f, 0.2 * Math.sqrt(stark), kopf ? 0.85 : 0.7, 0.28 + Math.random() * 0.2, 1.5);
  }

  /** kleine Blutkleckse (gelandete Tropfen) und Spritzer an Wänden: ein Vorrat, die ältesten werden überschrieben */
  private kleckse: THREE.InstancedMesh | null = null;
  private wandflecke: THREE.InstancedMesh | null = null;
  private klecksNr = 0; private wandNr = 0;
  private klecksMaterial() {
    if (!this.kleckse) {
      this.fleckMat = new THREE.MeshStandardMaterial({ map: fleckTextur(), transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }); // 0,35 glänzte in der Sonne 4,3 weiß
      // eigenes Material: eins für Instanzen und Einzelnetze zugleich ließe three jedes Bild das Programm wechseln
      this.kleckse = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.fleckMat.clone(), 260);
      { const v = new THREE.Mesh(this.kleckse.geometry, this.fleckMat); v.visible = false; this.gruppe.add(v); }
      this.kleckse.count = 0; this.kleckse.frustumCulled = false; this.kleckse.renderOrder = 1; this.gruppe.add(this.kleckse);
      this.wandflecke = new THREE.InstancedMesh(this.kleckse.geometry, vorDieFassade(this.fleckMat.clone()), 160);
      (this.wandflecke.material as THREE.MeshStandardMaterial).color.setRGB(2.6, 1.7, 1.6); // an der Wand fehlt die Sonne von oben, dort wirkte es schwarz
      this.wandflecke.count = 0; this.wandflecke.frustumCulled = false; this.wandflecke.renderOrder = 1; this.gruppe.add(this.wandflecke);
    }
    return this.kleckse;
  }
  private klecks(x: number, y: number, z: number, n: THREE.Vector3, breit: number, hoch: number, dreh = Math.random() * Math.PI * 2, wand = false) {
    const boden = this.klecksMaterial(), k = wand ? this.wandflecke! : boden;
    this.lochQ.setFromUnitVectors(VORN, n).multiply(_q.setFromAxisAngle(VORN, dreh));
    const i = wand ? this.wandNr++ % 160 : this.klecksNr++ % 260;
    k.setMatrixAt(i, this.lochM.compose(this.lochP.set(x, y, z), this.lochQ, this.lochS.set(breit, hoch, 1)));
    k.count = Math.max(k.count, i + 1); k.instanceMatrix.needsUpdate = true;
  }
  /** Blut an der Wand hinter dem Getroffenen: Datenkoordinaten und Wandnormale; ein großer Fleck, darum kleine */
  wandblut(x: number, y: number, z: number, nx: number, ny: number, gross = 1) {
    const n = new THREE.Vector3(nx, 0, -ny).normalize(), wx = x + nx * 0.025, wz = -y - ny * 0.025, tx = -n.z, tz = n.x;
    this.klecks(wx, z, wz, n, 0.5 * gross, 0.42 * gross, undefined, true);
    for (let i = 0; i < 9; i++) { const a = Math.random() * Math.PI * 2, r = (0.2 + Math.random() * 0.45) * gross, g = (0.04 + Math.random() * 0.1) * gross; this.klecks(wx + tx * Math.cos(a) * r, z + Math.sin(a) * r, wz + tz * Math.cos(a) * r, n, g, g * (1 + Math.random()), 0, true); }
  }

  /** 12.12. spät (Video „A city you can blow up“): Einschlag in Wand oder Boden – Staubwölkchen in Steinfarbe, kurze Funken,
   *  graue Splitter; Datenkoordinaten, von = Schützenposition (Staub stößt zurück zum Schützen hin) */
  /** Einschusslöcher (12.12. spät): 160 Stück gepoolt in einem InstancedMesh, die ältesten werden überschrieben */
  private loecher: THREE.InstancedMesh | null = null;
  private lochStoff: THREE.Material | null = null;
  private lochNr = 0;
  private lochM = new THREE.Matrix4(); private lochQ = new THREE.Quaternion(); private lochS = new THREE.Vector3(); private lochP = new THREE.Vector3();
  /** Loch an der Wand: Datenkoordinaten (x Ost, y Nord, z Höhe) und waagerechte Wandnormale (nx, ny) in Daten */
  /** Lochmaterial, auch für Löcher in Autos (autos.ts, gleiches Programm); legt das Wand-Pool an (13.12.: schon im Konstruktor,
   *  damit sein Programm hinter dem Ladebildschirm übersetzt wird statt beim ersten Treffer) */
  lochMaterial(): THREE.Material {
    if (!this.loecher) {
      const m = new THREE.MeshStandardMaterial({ map: lochTextur(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 });
      this.lochStoff = m; this.loecher = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), vorDieFassade(m.clone()), 160);
      this.loecher.count = 0; this.loecher.frustumCulled = false; this.loecher.renderOrder = 1;
      this.gruppe.add(this.loecher);
    }
    return this.lochStoff!;
  }
  loch(x: number, y: number, z: number, nx: number, ny: number, gross = 1) {
    this.lochMaterial();
    if (!this.loecher) return;
    const n = new THREE.Vector3(nx, 0, -ny).normalize();
    this.lochQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    this.lochQ.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * Math.PI * 2));
    const s = (0.13 + Math.random() * 0.06) * gross;
    this.lochS.set(s, s, 1); this.lochP.set(x + nx * 0.02, z, -y - ny * 0.02);
    this.lochM.compose(this.lochP, this.lochQ, this.lochS);
    const i = this.lochNr++ % 160;
    this.loecher.setMatrixAt(i, this.lochM); this.loecher.count = Math.max(this.loecher.count, i + 1);
    this.loecher.instanceMatrix.needsUpdate = true;
  }

  /** stoff (13.12.): Stein (Wand/Boden), Metall (Auto, Tresor, Automat), Holz (Möbel), Glas (Vitrine, Kühlregal, Spiegel, Bildschirm) */
  einschlag(x: number, y: number, z: number, von: [number, number, number], stark = 1, stoff: 'stein' | 'metall' | 'holz' | 'glas' | 'schild' = 'stein') {
    const metall = stoff === 'metall', glas = stoff === 'glas', holz = stoff === 'holz', schild = stoff === 'schild'; // schild: 20.12., blaue Funken
    const dx = von[0] - x, dy = von[2] - z, dz = -(von[1] - y), dl = Math.hypot(dx, dy, dz) || 1;
    // Metall: kurzer Funkenblitz (Stern wie das Mündungsfeuer, gleiches Programm), am Tag sah man sonst nur kleine Punkte
    if (metall) {
      const s = new THREE.Sprite(blitzMats[blitzNr++ % 3]);
      s.position.set(x + (dx / dl) * 0.05, z + (dy / dl) * 0.05, -y + (dz / dl) * 0.05);
      s.scale.setScalar((0.3 + Math.random() * 0.15) * stark);
      this.gruppe.add(s); this.blitze.push({ s, rest: 0.045 });
    }
    // Metall und Glas: kein Staub; Holz: brauner Staub. Der Stoß geht zum Schützen zurück, dahinter bleibt eine träge Wolke
    const ux = dx / dl, uy = dy / dl, uz = dz / dl, zf = (n: number) => (Math.random() - 0.5) * n;
    for (let i = 0; i < (metall || glas || schild ? 0 : 4); i++) {
      const sp = i < 2 ? 2.2 + Math.random() * 1.6 : 0.5;
      this.wolke(x + ux * 0.06, z + uy * 0.06, -y + uz * 0.06, new THREE.Vector3(ux * sp + zf(0.8), uy * sp + 0.25 + Math.random() * 0.3, uz * sp + zf(0.8)), holz ? [0.6, 0.46, 0.32] : [0.78, 0.74, 0.66], 0.18 * stark, 0.75, 0.55 + Math.random() * 0.7, 1.15);
    }
    // Funken: Striche, die vom Einschlag wegspringen
    const n = metall ? 16 : schild ? 16 : holz || glas ? 1 : 5, tempo = metall || schild ? 7.5 : 4.5;
    for (let i = 0; i < n; i++) { const v = tempo * (0.4 + Math.random()); this.glut.neu({ x, y: z, z: -y, vx: (ux + zf(1.7)) * v, vy: (uy + zf(1.4) + 0.3) * v, vz: (uz + zf(1.7)) * v, dick: 0.007, dauer: 0.12 + Math.random() * 0.22, farbe: schild ? 0x59b2ff : 0xffb04a, streck: 0.024, bremse: 2 }); }
    // Splitter: Lack, Holzspäne, Scherben, Stein
    this.splitter(x, y, z, ux * 0.9, uy * 0.9, uz * 0.9, metall ? 0x2a2624 : schild ? 0x5fb6ff : holz ? 0x9a7448 : glas ? 0xd0e6ee : 0xa89c8a, metall ? 4 : schild ? 6 : glas ? 18 : holz ? 12 : 11, glas ? 2.2 : 3, (glas ? 0.018 : 0.022) * stark);
  }

  /** Blutfleck am Boden (Datenkoordinaten, boden = Geländehöhe); die ältesten werden wiederverwendet */
  /** wartet: erscheint erst nach so vielen Sekunden und läuft dann auseinander (Lache unter einem Toten); sonst wächst er in 0,15 s */
  fleck(x: number, y: number, boden: number, groesse = 1, wartet = 0) {
    this.klecksMaterial();
    let m = this.flecken[this.fleckNr % FLECKEN];
    if (!m) {
      const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
      m = new THREE.Mesh(g, this.fleckMat!); m.renderOrder = 1;
      this.flecken.push(m); this.gruppe.add(m);
    }
    const i = this.fleckNr % FLECKEN;
    this.fleckNr++;
    m.position.set(x, boden + 0.03, -y);
    m.rotation.y = Math.random() * Math.PI * 2;
    this.fleckGroesse[i] = (0.6 + Math.random() * 0.6) * groesse;
    this.fleckAlter[i] = -wartet; this.fleckLangsam[i] = wartet > 0 ? 2.2 : 0.15;
    m.scale.setScalar(0.001);
    m.visible = true;
  }

  zeichnen(dt: number) {
    for (let i = this.wellen.length - 1; i >= 0; i--) {
      const w = this.wellen[i]; w.t += dt;
      if (w.t >= w.bis) { this.gruppe.remove(w.m); (w.m.material as THREE.Material).dispose(); this.wellen.splice(i, 1); continue; }
      if (w.t < 0) continue;
      const f = w.t / w.bis, mat = w.m.material as THREE.MeshBasicMaterial;
      w.m.scale.setScalar(w.start + (w.weit - w.start) * (1 - (1 - f) ** 2));        // schnell raus, am Rand langsamer
      mat.opacity = (w.kopf ? 0.7 : 0.55) * Math.min(1, f * 8) * (1 - f) ** 1.3;
      if (w.kopf && this.kamera) w.m.quaternion.copy(this.kamera.quaternion);       // Puls schaut zur Kamera
    }
    for (let i = 0; i < this.flecken.length; i++) {
      const m = this.flecken[i];
      if (!m.visible) continue;
      const a = (this.fleckAlter[i] += dt);
      if (a < 0) continue;
      if (a <= FLECK_HALT) { const w = Math.min(1, a / this.fleckLangsam[i]); m.scale.setScalar(this.fleckGroesse[i] * (0.25 + 0.75 * (1 - (1 - w) ** 2))); continue; }
      const k = 1 - (a - FLECK_HALT) / FLECK_WEG;
      if (k <= 0) { m.visible = false; continue; }
      m.scale.setScalar(this.fleckGroesse[i] * (0.35 + 0.65 * k));
    }
    for (let i = this.spuren.length - 1; i >= 0; i--) {
      const s = this.spuren[i]; s.rest -= dt;
      if (s.rest <= 0) { this.gruppe.remove(s.linie); if (s.fahne) (s.linie.material as THREE.Material).dispose(); else this.spurFrei.push(s.linie); this.spuren.splice(i, 1); continue; }
      this.streifenSetzen(s);
    }
    for (let i = this.rauch.length - 1; i >= 0; i--) {
      const r = this.rauch[i]; r.rest -= dt;
      if (r.rest <= 0) { this.gruppe.remove(r.s); this.rauchFrei.push(r.s); this.rauch.splice(i, 1); continue; }
      r.s.position.addScaledVector(r.v, dt);
      const brems = Math.max(0, 1 - dt * 3); r.v.x *= brems; r.v.z *= brems; r.v.y = r.v.y * brems + 0.35 * (1 - brems); // vorn abbremsen, dann aufsteigen
      const alt = 1 - r.rest / r.dauer;
      r.s.scale.setScalar(r.s.scale.x + dt * r.wuchs * (1.8 - 1.4 * alt));
      (r.s.material as THREE.SpriteMaterial).opacity = r.deck * Math.min(1, alt * 12 + 0.5) * (1 - alt) ** 1.4;
    }
    for (let i = this.huelsen.length - 1; i >= 0; i--) {
      const h = this.huelsen[i];
      if (h.warte && h.warte > 0) { h.warte -= dt; if (h.warte <= 0) h.m.visible = true; continue; }
      h.rest -= h.mag ? dt * 0.4 : dt; // Magazin ~5 s, Hülse HUELSE_LIEGT
      if (h.rest <= 0) { if (h.mag) this.gruppe.remove(h.m); this.huelsen.splice(i, 1); continue; }
      if (!h.liegt) h.v.y -= 9.8 * dt;
      h.m.position.addScaledVector(h.v, dt);
      // Boden am Ort der Hülse (Treppe/Kante: Gelände dort, sonst Fußhöhe des Schützen), höchstens 0,5 m über der Fußhöhe
      const b = this.hoehe ? Math.min(h.boden + 0.5, Math.max(h.boden - 3, this.hoehe(h.m.position.x, -h.m.position.z) + (h.r ?? 0.01))) : h.boden;
      if (!h.liegt && h.m.position.y < b) {
        h.m.position.y = b;
        if (h.mag) this.magAufschlag?.(h.m.position.x, -h.m.position.z, Math.abs(h.v.y)); else this.aufschlag?.(h.m.position.x, -h.m.position.z, Math.abs(h.v.y), h.art ?? 'pistole');
        if (Math.abs(h.v.y) > 1.2) { h.v.y = -h.v.y * 0.3; h.v.x *= 0.55; h.v.z *= 0.55; h.dreh.multiplyScalar(0.6); } // einmal aufspringen
        else { h.liegt = true; h.v.y = 0; h.m.rotation.set(Math.PI / 2, 0, Math.atan2(h.v.x, -h.v.z)); h.dreh.set(0, 0, 0); } // flach hinlegen, ausrollen
        if (h.liegt && h.mag) { h.v.set(0, 0, 0); h.m.rotation.set(Math.PI / 2, 0, h.m.rotation.y); } // Magazin rollt nicht, liegt flach
      }
      if (h.liegt) {
        h.m.position.y = b;
        const sp = Math.hypot(h.v.x, h.v.z), brems = Math.max(0, sp - 2.2 * dt);
        if (sp > 0) { h.v.x *= brems / sp; h.v.z *= brems / sp; }
        if (sp > 0) h.m.rotateY(sp * dt / (h.r ?? 0.006)); // rollt um die eigene Achse
      } else { h.m.rotation.x += h.dreh.x * dt; h.m.rotation.y += h.dreh.y * dt; h.m.rotation.z += h.dreh.z * dt; }
    }
    this.huelsenZeichnen();
    for (let i = this.blitze.length - 1; i >= 0; i--) {
      const b = this.blitze[i]; b.rest -= dt;
      if (b.rest <= 0) { this.gruppe.remove(b.s); this.blitze.splice(i, 1); }
    }
    if (this.lichtRest > 0) { this.lichtRest -= dt; if (this.lichtRest <= 0) this.licht.intensity = 0; }
    this.fest.zeichnen(dt, this.kamera, (x, y, z, g) => this.klecks(x, y + 0.012, z, HOCH, g, g));
    this.glut.zeichnen(dt, this.kamera);
  }
}
