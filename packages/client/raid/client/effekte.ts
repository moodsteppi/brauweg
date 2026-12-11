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

function blitzTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,230,1)'); v.addColorStop(0.25, 'rgba(255,200,90,0.9)'); v.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = v; g.fillRect(0, 0, 64, 64);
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

export class Effekte {
  readonly gruppe = new THREE.Group();
  private spuren: Spur[] = [];
  private spritzer: Spritzer[] = [];
  private blitze: { s: THREE.Sprite; rest: number }[] = [];
  private licht = new THREE.PointLight(0xffc070, 0, 14, 1.6);
  private lichtRest = 0;
  private flecken: THREE.Mesh[] = [];
  private fleckNr = 0;
  private fleckMat: THREE.MeshStandardMaterial | null = null;

  constructor() {
    blitzMat.map = blitzTextur();
    this.gruppe.add(this.licht);
  }

  /** Datenkoordinaten (x Ost, y Nord, z Höhe) */
  schuss(von: [number, number, number], bis: [number, number, number], stark = 1) {
    this.streifen(von, bis, 0.09, 0.9);
    const s = new THREE.Sprite(blitzMat);
    s.position.set(von[0], von[2], -von[1]);
    s.scale.setScalar(0.75 * stark); // vorher 0,45: aus der Schulterkamera kaum zu sehen
    this.gruppe.add(s);
    this.blitze.push({ s, rest: 0.06 });
    this.licht.position.copy(s.position);
    this.licht.intensity = 14 * stark;
    this.lichtRest = 0.06;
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
    const kopf = Math.min(s.laenge, t * (s.laenge + STREIFEN) + 0.5), schwanz = Math.max(0, kopf - STREIFEN);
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
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: farbe, size: 0.1, transparent: true, opacity: 0.95, depthWrite: false }));
    this.gruppe.add(p);
    this.spritzer.push({ punkte: p, v, rest: 0.5 });
  }

  /** Blutfleck am Boden (Datenkoordinaten, boden = Geländehöhe); die ältesten werden wiederverwendet */
  fleck(x: number, y: number, boden: number, groesse = 1) {
    if (!this.fleckMat) this.fleckMat = new THREE.MeshStandardMaterial({ map: fleckTextur(), transparent: true, depthWrite: false, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 });
    let m = this.flecken[this.fleckNr % FLECKEN];
    if (!m) {
      const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
      m = new THREE.Mesh(g, this.fleckMat); m.renderOrder = 1;
      this.flecken.push(m); this.gruppe.add(m);
    }
    this.fleckNr++;
    m.position.set(x, boden + 0.03, -y);
    m.rotation.y = Math.random() * Math.PI * 2;
    m.scale.setScalar((0.6 + Math.random() * 0.6) * groesse);
  }

  zeichnen(dt: number) {
    for (let i = this.spuren.length - 1; i >= 0; i--) {
      const s = this.spuren[i]; s.rest -= dt;
      if (s.rest <= 0) { this.gruppe.remove(s.linie); (s.linie.material as THREE.Material).dispose(); this.spuren.splice(i, 1); continue; }
      this.streifenSetzen(s);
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
      if (s.rest <= 0) { this.gruppe.remove(s.punkte); s.punkte.geometry.dispose(); this.spritzer.splice(i, 1); }
    }
  }
}
