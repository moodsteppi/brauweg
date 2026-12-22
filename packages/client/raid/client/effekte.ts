// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/effekte.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Kurze Effekte: Leuchtspur, Mündungsfeuer (ein wiederverwendetes Licht), Treffer-Spritzer.
import * as THREE from 'three';

/** Leuchtspur: ein wandernder Streifen (dünner Zylinder) statt einer 1-Pixel-Linie, die man aus der Schulterkamera kaum sah */
interface Spur { linie: THREE.Mesh; rest: number; dauer: number; von: THREE.Vector3; richtung: THREE.Vector3; laenge: number; staerke: number }
interface Spritzer { punkte: THREE.Points; v: Float32Array; rest: number }

const spurMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
// Einheitszylinder entlang +z von 0 bis 1, vorne spitz zulaufend
const spurGeo = new THREE.CylinderGeometry(0.35, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const STREIFEN = 7; // Meter sichtbarer Streifen
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const blitzMat = new THREE.SpriteMaterial({ color: 0xffd58a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

/** weiche graue Wolke mit leichter Körnung (die Blitztextur färbte den Rauch orange-braun) */
function rauchTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 7; i++) {
    const x = 32 + (Math.random() - 0.5) * 18, y = 32 + (Math.random() - 0.5) * 18, r = 14 + Math.random() * 12;
    const v = g.createRadialGradient(x, y, 0, x, y, r);
    v.addColorStop(0, 'rgba(255,255,255,0.75)'); v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v; g.fillRect(0, 0, 64, 64);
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
/** runde, weiche Punktform (13.12.: Staub/Blut waren eckige Quadrate) */
const rundPunkt = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d')!, v = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.5, 'rgba(255,255,255,0.8)'); v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
})();
const funkenMat = new THREE.PointsMaterial({ color: 0xffd080, size: 0.05, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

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
const FLECKEN = 60;
const FLECK_HALT = 60, FLECK_WEG = 20;

export class Effekte {
  readonly gruppe = new THREE.Group();
  private spuren: Spur[] = [];
  private spritzer: Spritzer[] = [];
  private blitze: { s: THREE.Sprite; rest: number }[] = [];
  /** Mündungsrauch: steigt, wächst, verblasst */
  private rauch: { s: THREE.Sprite; rest: number; v: THREE.Vector3; deck: number }[] = [];
  /** Hülsen: fliegen rechts weg und fallen */
  private huelsen: { m: THREE.Mesh; rest: number; v: THREE.Vector3; dreh: THREE.Vector3; boden: number; liegt: boolean; mag?: boolean; warte?: number }[] = [];
  /** Geländehöhe (Daten x, y) – damit Hülsen am Aufschlagpunkt liegen statt auf der Fußhöhe des Schützen */
  hoehe: ((x: number, y: number) => number) | null = null;
  /** Hülse schlägt auf (Daten x, y; staerke = Aufprallgeschwindigkeit m/s) – für das Klingeln */
  aufschlag: ((x: number, y: number, staerke: number) => void) | null = null;
  /** 20.12.: Kamera, damit der Schrei-Puls zu ihr schaut */
  kamera: THREE.Camera | null = null;
  /** 20.12.: Magazin schlägt auf (Daten x, y, Aufprall m/s) */
  magAufschlag: ((x: number, y: number, staerke: number) => void) | null = null;
  private rauchMat = new THREE.SpriteMaterial({ color: 0xc4c2be, transparent: true, opacity: 0.35, depthWrite: false });
  private huelsenGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6);
  private huelsenMat = new THREE.MeshStandardMaterial({ color: 0xc8a040, metalness: 0.9, roughness: 0.35 });
  /** 20.12.: Hülsen je Waffe – Flinte rote Patrone (Kunststoff, Messingboden angedeutet durch Farbe), Gewehr lange Messinghülse */
  private schrotGeo = new THREE.CylinderGeometry(0.0105, 0.0105, 0.062, 8);
  private schrotMat = new THREE.MeshStandardMaterial({ color: 0xb3261e, metalness: 0.1, roughness: 0.5 });
  private gewehrGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.058, 6);
  private licht = new THREE.PointLight(0xffc070, 0, 14, 1.6);
  private lichtRest = 0;
  private flecken: THREE.Mesh[] = [];
  private fleckNr = 0;
  /** Alter und Größe je Fleck: nach FLECK_HALT Sekunden trocknen sie in FLECK_WEG Sekunden ein und verschwinden */
  private fleckAlter: number[] = [];
  private fleckGroesse: number[] = [];
  private fleckMat: THREE.MeshStandardMaterial | null = null;

  /** 21.12.: Rauch und Funken aus dem Vorrat – vorher je Schuss neue Materialien, nach dem Verlöschen war das Programm wieder weg und
   *  der nächste Einschlag übersetzte es neu */
  private rauchFrei: THREE.Sprite[] = [];
  private funkenFrei: THREE.PointsMaterial[] = [];
  private rauchHolen(r: number, g: number, b: number): THREE.Sprite {
    const s = this.rauchFrei.pop() ?? new THREE.Sprite(this.rauchMat.clone());
    s.material.color.setRGB(r, g, b); s.material.opacity = this.rauchMat.opacity;
    return s;
  }
  constructor() {
    blitzMat.map = blitzTextur();
    for (const m of blitzMats) { m.map = blitzTextur(); m.rotation = Math.random() * Math.PI * 2; }
    this.rauchMat.map = rauchTextur();
    this.gruppe.add(this.licht);
    // bleibende, unsichtbare Vorlage der runden Treffer-Punkte: ihr Programm wird hinter dem Ladebildschirm mit übersetzt (13.12.)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1000, 0]), 3));
    const vorlage = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, map: rundPunkt, alphaTest: 0.02, transparent: true, opacity: 0, depthWrite: false }));
    vorlage.frustumCulled = false; this.gruppe.add(vorlage);
    { const f = new THREE.Points(g, funkenMat), r = new THREE.Sprite(this.rauchMat); f.visible = r.visible = false; this.gruppe.add(f, r); } // ebenso Funken und Rauch
    this.lochMaterial();
  }

  /** Datenkoordinaten (x Ost, y Nord, z Höhe) */
  /** boden = Fußhöhe des Schützen (Daten-z), dort bleiben die Hülsen liegen */
  schuss(von: [number, number, number], bis: [number, number, number], stark = 1, boden = von[2] - 1.0, art = 'pistole') {
    this.streifen(von, bis, 0.09, 0.9);
    const s = new THREE.Sprite(blitzMats[blitzNr++ % 3]);
    s.position.set(von[0], von[2], -von[1]);
    s.scale.setScalar((0.6 + Math.random() * 0.35) * stark); // Stern, je Schuss etwas anders groß
    this.gruppe.add(s);
    this.blitze.push({ s, rest: 0.05 });
    // Flammenzunge 0,35–0,6 m in Schussrichtung, nur zwei Bilder lang
    { const z = new THREE.Mesh(zungeGeo, zungeMat); z.position.copy(s.position);
      z.lookAt(bis[0], bis[2], -bis[1]); const zl = (0.35 + Math.random() * 0.25) * stark; z.scale.set(0.07 * stark, 0.07 * stark, zl);
      this.gruppe.add(z); this.blitze.push({ s: z as unknown as THREE.Sprite, rest: 0.035 }); }
    this.licht.position.copy(s.position);
    this.licht.intensity = 14 * stark;
    this.lichtRest = 0.06;
    // Rauch: drei weiche Wolken an der Mündung, die erste schießt in Schussrichtung vor und bremst ab (Pistole war kaum zu sehen)
    const p = s.position, dx = bis[0] - von[0], dy = bis[2] - von[2], dz = -(bis[1] - von[1]), dl = Math.hypot(dx, dy, dz) || 1;
    for (let i = 0; i < 3 && this.rauch.length < 45; i++) {
      const { r: cr, g: cg, b: cb } = this.rauchMat.color, r = this.rauchHolen(cr, cg, cb);
      r.position.set(p.x + (Math.random() - 0.5) * 0.08, p.y + (Math.random() - 0.5) * 0.05, p.z + (Math.random() - 0.5) * 0.08);
      r.scale.setScalar(0.24 * stark);
      this.gruppe.add(r);
      const vor = i === 0 ? 2.4 : 0.5;
      this.rauch.push({ s: r, rest: 1.2 + Math.random() * 0.5, deck: Math.min(0.65, 0.5 * stark), v: new THREE.Vector3((dx / dl) * vor + (Math.random() - 0.5) * 0.2, 0.3 + Math.random() * 0.2 + (dy / dl) * vor, (dz / dl) * vor + (Math.random() - 0.5) * 0.2) });
    }
    // Hülse nach rechts (vom Schuss aus gesehen) mit etwas Schwung nach oben; 20.12.: je Waffe – Revolver behält die Hülsen in der Trommel,
    // Flinte wirft die rote Patrone erst beim Repetieren (0,4 s), Jagdgewehr die lange Hülse nach dem Kammerverschluss (0,55 s)
    if (this.huelsen.length < 30 && art !== 'revolver') {
      const dx = bis[0] - von[0], dy = bis[1] - von[1], l = Math.hypot(dx, dy) || 1;
      const rx = dy / l, ry = -dx / l; // rechts in Daten
      const h = new THREE.Mesh(art === 'schrot' ? this.schrotGeo : art === 'gewehr' ? this.gewehrGeo : this.huelsenGeo, art === 'schrot' ? this.schrotMat : this.huelsenMat);
      // 20.12.: aus dem Auswurf statt aus der Mündung – je Waffe so weit zurück, wie der Lauf vor dem Verschluss liegt
      const zurueck = ({ pistole: 0.1, revolver: 0.1, mp: 0.22, sturm: 0.38, schrot: 0.45, gewehr: 0.55 } as Record<string, number>)[art] ?? 0.15;
      h.position.set(p.x + rx * 0.05 - (dx / l) * zurueck, p.y - 0.03, p.z - ry * 0.05 + (dy / l) * zurueck);
      const warte = art === 'schrot' ? 0.4 : art === 'gewehr' ? 0.55 : 0;
      if (warte) h.visible = false;
      h.castShadow = false;
      this.gruppe.add(h);
      this.huelsen.push({ m: h, rest: 0.9, v: new THREE.Vector3(rx * (1.6 + Math.random()), 1.4 + Math.random() * 0.6, -ry * (1.6 + Math.random())),
        dreh: new THREE.Vector3(Math.random() * 20, Math.random() * 20, Math.random() * 20), boden: boden + 0.01, liegt: false, warte });
    }
  }

  /** 20.12.: leeres Magazin fällt beim Nachladen aus der Waffe (Pistole/MP/Sturm) – gleiche Fallphysik wie die Hülsen, liegt ~5 s */
  private magMat = new THREE.MeshStandardMaterial({ color: 0x24272a, metalness: 0.6, roughness: 0.5 });
  private magGeo: Record<string, THREE.BufferGeometry> = {};
  magazinFaellt(pos: THREE.Vector3, boden: number, art: string) {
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

  private streifen(von: [number, number, number], bis: [number, number, number], dauer: number, staerke: number) {
    const a = new THREE.Vector3(von[0], von[2], -von[1]), b = new THREE.Vector3(bis[0], bis[2], -bis[1]);
    const laenge = a.distanceTo(b);
    if (laenge < 0.3) return;
    const m = new THREE.Mesh(spurGeo, spurMat.clone());
    m.frustumCulled = false;
    this.gruppe.add(m);
    this.spuren.push({ linie: m, rest: dauer, dauer, von: a, richtung: b.sub(a).normalize(), laenge, staerke });
    this.streifenSetzen(this.spuren[this.spuren.length - 1]);
  }

  private streifenSetzen(s: Spur) {
    const t = 1 - s.rest / s.dauer;
    // Kopf läuft in der Lebenszeit einmal die ganze Strecke ab (plus Streifenlänge), Schwanz folgt
    const kopf = Math.min(s.laenge, t * (s.laenge + STREIFEN) + 0.5), schwanz = Math.max(0, kopf - STREIFEN) * Math.min(1, Math.max(0, (t - 0.35) / 0.25)); // die ersten Bilder hängt die Spur noch an der Mündung
    _a.copy(s.richtung).multiplyScalar(schwanz).add(s.von);
    _b.copy(s.richtung).multiplyScalar(kopf).add(s.von);
    s.linie.position.copy(_a);
    s.linie.lookAt(_b);
    const r = 0.018 * (0.6 + s.staerke * 0.6);
    s.linie.scale.set(r, r, Math.max(0.01, kopf - schwanz));
    (s.linie.material as THREE.MeshBasicMaterial).opacity = s.staerke * (0.5 + 0.5 * Math.max(0, s.rest / s.dauer));
  }

  treffer(x: number, y: number, z: number, farbe = 0x5a0d0a, n = 14) {
    const pos = new Float32Array(n * 3), v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([x, z, -y], i * 3);
      v.set([(Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: farbe, size: 0.13, map: rundPunkt, alphaTest: 0.02, transparent: true, opacity: 0.95, depthWrite: false }));
    this.gruppe.add(p);
    this.spritzer.push({ punkte: p, v, rest: 0.5 });
  }

  /** 12.12. spät (Video „A city you can blow up“): Einschlag in Wand oder Boden – Staubwölkchen in Steinfarbe, kurze Funken,
   *  graue Splitter; Datenkoordinaten, von = Schützenposition (Staub stößt zurück zum Schützen hin) */
  /** Einschusslöcher (12.12. spät): 160 Stück gepoolt in einem InstancedMesh, die ältesten werden überschrieben */
  private loecher: THREE.InstancedMesh | null = null;
  private lochNr = 0;
  private lochM = new THREE.Matrix4(); private lochQ = new THREE.Quaternion(); private lochS = new THREE.Vector3(); private lochP = new THREE.Vector3();
  /** Loch an der Wand: Datenkoordinaten (x Ost, y Nord, z Höhe) und waagerechte Wandnormale (nx, ny) in Daten */
  /** Lochmaterial, auch für Löcher in Autos (autos.ts, gleiches Programm); legt das Wand-Pool an (13.12.: schon im Konstruktor,
   *  damit sein Programm hinter dem Ladebildschirm übersetzt wird statt beim ersten Treffer) */
  lochMaterial(): THREE.Material {
    if (!this.loecher) {
      const m = new THREE.MeshStandardMaterial({ map: lochTextur(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 });
      this.loecher = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, 160);
      this.loecher.count = 0; this.loecher.frustumCulled = false; this.loecher.renderOrder = 1;
      this.gruppe.add(this.loecher);
    }
    return this.loecher.material as THREE.Material;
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
    // Metall und Glas: kein Staub; Holz: brauner Staub
    for (let i = 0; i < (metall || glas || schild ? 0 : 2) && this.rauch.length < 60; i++) {
      const r = holz ? this.rauchHolen(0.6, 0.46, 0.32) : this.rauchHolen(0.72, 0.68, 0.6);
      r.position.set(x + (dx / dl) * 0.08, z + (dy / dl) * 0.08, -y + (dz / dl) * 0.08);
      r.scale.setScalar(0.18 * stark);
      this.gruppe.add(r);
      const sp = 0.9 + Math.random() * 0.8;
      this.rauch.push({ s: r, rest: 0.9 + Math.random() * 0.6, deck: 0.55, v: new THREE.Vector3((dx / dl) * sp + (Math.random() - 0.5) * 0.6, (dy / dl) * sp + 0.2, (dz / dl) * sp + (Math.random() - 0.5) * 0.6) });
    }
    if (this.spritzer.length < 40) {
      // Funken (additiv, schnell, kurz)
      const n = metall ? 12 : schild ? 14 : holz || glas ? 2 : 6, pos = new Float32Array(n * 3), v = new Float32Array(n * 3), sf = metall || schild ? 1.6 : 1;
      for (let i = 0; i < n; i++) { pos.set([x, z, -y], i * 3); v.set([((dx / dl) * 4 + (Math.random() - 0.5) * 6) * sf, ((dy / dl) * 4 + Math.random() * 3) * sf, ((dz / dl) * 4 + (Math.random() - 0.5) * 6) * sf], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const fm = this.funkenFrei.pop() ?? funkenMat.clone(); if (schild) fm.color.setRGB(0.35, 0.7, 1); else fm.color.copy(funkenMat.color);
      const p = new THREE.Points(g, fm); this.gruppe.add(p);
      this.spritzer.push({ punkte: p, v, rest: 0.18 });
    }
    this.treffer(x, y, z, metall ? 0x2a2624 : schild ? 0x5fb6ff : holz ? 0x9a7448 : glas ? 0xd0e6ee : 0x6e6a62, metall ? 5 : schild ? 14 : glas ? 16 : holz ? 12 : 10); // Splitter: Lack, Holzspäne, Scherben, Stein
  }

  /** Blutfleck am Boden (Datenkoordinaten, boden = Geländehöhe); die ältesten werden wiederverwendet */
  fleck(x: number, y: number, boden: number, groesse = 1) {
    if (!this.fleckMat) this.fleckMat = new THREE.MeshStandardMaterial({ map: fleckTextur(), transparent: true, depthWrite: false, roughness: 0.8, // 0,35 glänzte in der Sonne 4,3 weiß
      polygonOffset: true, polygonOffsetFactor: -2 });
    let m = this.flecken[this.fleckNr % FLECKEN];
    if (!m) {
      const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
      m = new THREE.Mesh(g, this.fleckMat); m.renderOrder = 1;
      this.flecken.push(m); this.gruppe.add(m);
    }
    const i = this.fleckNr % FLECKEN;
    this.fleckNr++;
    m.position.set(x, boden + 0.03, -y);
    m.rotation.y = Math.random() * Math.PI * 2;
    this.fleckGroesse[i] = (0.6 + Math.random() * 0.6) * groesse;
    this.fleckAlter[i] = 0;
    m.scale.setScalar(this.fleckGroesse[i]);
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
      if (a <= FLECK_HALT) continue;
      const k = 1 - (a - FLECK_HALT) / FLECK_WEG;
      if (k <= 0) { m.visible = false; continue; }
      m.scale.setScalar(this.fleckGroesse[i] * (0.35 + 0.65 * k));
    }
    for (let i = this.spuren.length - 1; i >= 0; i--) {
      const s = this.spuren[i]; s.rest -= dt;
      if (s.rest <= 0) { this.gruppe.remove(s.linie); (s.linie.material as THREE.Material).dispose(); this.spuren.splice(i, 1); continue; }
      this.streifenSetzen(s);
    }
    for (let i = this.rauch.length - 1; i >= 0; i--) {
      const r = this.rauch[i]; r.rest -= dt;
      if (r.rest <= 0) { this.gruppe.remove(r.s); this.rauchFrei.push(r.s); this.rauch.splice(i, 1); continue; }
      r.s.position.addScaledVector(r.v, dt);
      const brems = Math.max(0, 1 - dt * 3); r.v.x *= brems; r.v.z *= brems; r.v.y = r.v.y * brems + 0.35 * (1 - brems); // vorn abbremsen, dann aufsteigen
      r.s.scale.setScalar(r.s.scale.x + dt * 0.8);
      (r.s.material as THREE.SpriteMaterial).opacity = Math.min(r.deck, r.rest * 0.35);
    }
    for (let i = this.huelsen.length - 1; i >= 0; i--) {
      const h = this.huelsen[i];
      if (h.warte && h.warte > 0) { h.warte -= dt; if (h.warte <= 0) h.m.visible = true; continue; }
      h.rest -= dt * 0.4; // liegen ~2 s
      if (h.rest <= 0) { this.gruppe.remove(h.m); this.huelsen.splice(i, 1); continue; }
      if (!h.liegt) h.v.y -= 9.8 * dt;
      h.m.position.addScaledVector(h.v, dt);
      // Boden am Ort der Hülse (Treppe/Kante: Gelände dort, sonst Fußhöhe des Schützen), höchstens 0,5 m über der Fußhöhe
      const b = this.hoehe ? Math.min(h.boden + 0.5, Math.max(h.boden - 3, this.hoehe(h.m.position.x, -h.m.position.z) + 0.01)) : h.boden;
      if (!h.liegt && h.m.position.y < b) {
        h.m.position.y = b;
        if (h.mag) this.magAufschlag?.(h.m.position.x, -h.m.position.z, Math.abs(h.v.y)); else this.aufschlag?.(h.m.position.x, -h.m.position.z, Math.abs(h.v.y));
        if (Math.abs(h.v.y) > 1.2) { h.v.y = -h.v.y * 0.3; h.v.x *= 0.55; h.v.z *= 0.55; h.dreh.multiplyScalar(0.6); } // einmal aufspringen
        else { h.liegt = true; h.v.y = 0; h.m.rotation.set(Math.PI / 2, 0, Math.atan2(h.v.x, -h.v.z)); h.dreh.set(0, 0, 0); } // flach hinlegen, ausrollen
        if (h.liegt && h.mag) { h.v.set(0, 0, 0); h.m.rotation.set(Math.PI / 2, 0, h.m.rotation.y); } // Magazin rollt nicht, liegt flach
      }
      if (h.liegt) {
        h.m.position.y = b;
        const sp = Math.hypot(h.v.x, h.v.z), brems = Math.max(0, sp - 2.2 * dt);
        if (sp > 0) { h.v.x *= brems / sp; h.v.z *= brems / sp; }
        h.m.rotateY(sp * dt / 0.006); // rollt um die eigene Achse
      } else { h.m.rotation.x += h.dreh.x * dt; h.m.rotation.y += h.dreh.y * dt; h.m.rotation.z += h.dreh.z * dt; }
    }
    for (let i = this.blitze.length - 1; i >= 0; i--) {
      const b = this.blitze[i]; b.rest -= dt;
      if (b.rest <= 0) { this.gruppe.remove(b.s); this.blitze.splice(i, 1); }
    }
    if (this.lichtRest > 0) { this.lichtRest -= dt; if (this.lichtRest <= 0) this.licht.intensity = 0; }
    for (let i = this.spritzer.length - 1; i >= 0; i--) {
      const s = this.spritzer[i]; s.rest -= dt;
      const a = s.punkte.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < s.v.length; k += 3) {
        s.v[k + 1] -= 9 * dt;
        a.array[k] += s.v[k] * dt; a.array[k + 1] += s.v[k + 1] * dt; a.array[k + 2] += s.v[k + 2] * dt;
      }
      a.needsUpdate = true;
      (s.punkte.material as THREE.PointsMaterial).opacity = Math.min(1, s.rest * 3);
      if (s.rest <= 0) { this.gruppe.remove(s.punkte); s.punkte.geometry.dispose(); this.funkenFrei.push(s.punkte.material as THREE.PointsMaterial); this.spritzer.splice(i, 1); }
    }
  }
}
