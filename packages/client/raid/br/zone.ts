// Die lila Zone im Bild: eine Sturmwand am Kreisrand, dahinter dichter lila Dunst und Blitze (Tom 19.12.: „lila Zone, mit Blitzen
// und alles, auch wirklich dicht, dass man da nicht reinkommt“). Dazu das Flugzeug beim Abflug.
// Koordinaten: Daten (x Ost, y Nord, z hoch) wie im ganzen Raid; three.js bekommt (x, z, −y).
import * as THREE from 'three';

const WAND_HOEHE = 520;

const wandShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vWelt;
    void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWelt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform float zeit; uniform float dichte; uniform vec3 kam;
    varying vec2 vUv; varying vec3 vWelt;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float rauschen(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      // Sturm: zwei Rauschlagen ziehen gegeneinander um den Kreis, nach oben dünner
      vec2 p = vec2(vUv.x * 220.0, vUv.y * 26.0);
      float n = rauschen(p + vec2(zeit * 1.7, zeit * 0.4)) * 0.6 + rauschen(p * 2.3 - vec2(zeit * 2.9, 0.0)) * 0.4;
      float hoch = smoothstep(1.0, 0.25, vUv.y);
      float streifen = 0.5 + 0.5 * sin(vUv.y * 90.0 - zeit * 3.0 + n * 5.0);
      vec3 farbe = mix(vec3(0.34, 0.08, 0.62), vec3(0.78, 0.45, 1.0), n * 0.7 + streifen * 0.3);
      // aus der Nähe dichter (man soll nicht durchsehen), aus der Ferne eine leuchtende Wand am Horizont
      float nah = 1.0 - smoothstep(30.0, 260.0, distance(kam.xz, vWelt.xz));
      // von oben (Flugzeug, Gleiter) steil auf die Wand geschaut: durchsichtig, sonst färbt die gegenüberliegende Innenseite
      // die ganze Stadt im Kreis lila (Probe 19.12.)
      float steil = clamp((kam.y - vWelt.y) / max(1.0, distance(kam, vWelt)), 0.0, 1.0);
      float a = (0.38 + 0.32 * n + 0.18 * nah) * hoch * dichte * (1.0 - smoothstep(0.12, 0.5, steil));
      gl_FragColor = vec4(farbe, clamp(a, 0.0, 0.9));
    }`,
};

export class Zonenbild {
  readonly gruppe = new THREE.Group();
  private wand: THREE.Mesh;
  private ring: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private blitze: { obj: THREE.Object3D; t: number }[] = [];
  private blitzMat = new THREE.MeshBasicMaterial({ color: 0xf0e0ff, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  private glutMat = new THREE.SpriteMaterial({ color: 0xb070ff, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  private naechsterBlitz = 1;
  /** Blitz in der Nähe: haupt.ts lässt den Bildschirm aufhellen und donnern (Abstand in m, Richtung) */
  aufBlitz: ((abstand: number, x: number, y: number) => void) | null = null;

  constructor(private hoehe: (x: number, y: number) => number) {
    this.mat = new THREE.ShaderMaterial({ ...wandShader, uniforms: { zeit: { value: 0 }, dichte: { value: 1 }, kam: { value: new THREE.Vector3() } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.wand = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 160, 1, true), this.mat);
    this.wand.frustumCulled = false; this.wand.renderOrder = 3;
    // nächster Kreis als dünner weißer Ring am Boden (nur sichtbar, solange die Zone darauf zuläuft)
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.004, 4, 160), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, fog: false, depthWrite: false }));
    this.ring.rotation.x = Math.PI / 2; this.ring.frustumCulled = false;
    this.gruppe.add(this.wand, this.ring);
  }

  /** Zone setzen (Daten-Koordinaten); naechster = Zielkreis der laufenden Stufe */
  setzen(x: number, y: number, r: number, naechster: { x: number; y: number; r: number } | null) {
    const rr = Math.max(0.5, r);
    const boden = this.hoehe(x, y) - 60;
    this.wand.scale.set(rr, WAND_HOEHE, rr);
    this.wand.position.set(x, boden + WAND_HOEHE / 2, -y);
    this.wand.visible = r > 0.5;
    if (naechster && naechster.r > 1) {
      this.ring.visible = true;
      this.ring.scale.set(naechster.r, naechster.r, 1);
      // Ring etwas über dem Boden der Mitte; Gelände in Göttingen ist bewegt, deshalb großzügig über Dachhöhe
      this.ring.position.set(naechster.x, this.hoehe(naechster.x, naechster.y) + 45, -naechster.y);
    } else this.ring.visible = false;
    this.mitte = { x, y, r };
  }
  private mitte = { x: 0, y: 0, r: 0 };

  zeichnen(dt: number, kamera: THREE.Camera, ich: { x: number; y: number }, aktiv: boolean) {
    this.mat.uniforms.zeit.value += dt;
    this.mat.uniforms.kam.value.copy(kamera.position);
    // Blitze: draußen, nahe am Rand, bevorzugt in Sichtweite des Spielers
    this.naechsterBlitz -= dt;
    if (aktiv && this.naechsterBlitz <= 0 && this.mitte.r > 2) {
      this.naechsterBlitz = 0.35 + Math.random() * 1.1;
      const m = this.mitte;
      const zumIch = Math.atan2(ich.x - m.x, ich.y - m.y);
      const w = zumIch + (Math.random() - 0.5) * (Math.random() < 0.7 ? 1.4 : 6.3);
      const d = m.r + 6 + Math.random() * 70;
      this.blitz(m.x + Math.sin(w) * d, m.y + Math.cos(w) * d);
    }
    for (let i = this.blitze.length - 1; i >= 0; i--) {
      const b = this.blitze[i];
      b.t += dt;
      const sicht = b.t < 0.06 ? 1 : b.t < 0.1 ? 0.2 : b.t < 0.16 ? 0.9 : Math.max(0, 1 - (b.t - 0.16) / 0.25);
      b.obj.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm) mm.opacity = sicht; });
      if (b.t > 0.45) { this.gruppe.remove(b.obj); b.obj.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); if ((o as THREE.Mesh).material && (o as THREE.Mesh).material !== this.blitzMat) ((o as THREE.Mesh).material as THREE.Material).dispose(); }); this.blitze.splice(i, 1); }
    }
  }

  /** Ein Blitz an (x, y): gezackter Strahl aus 160 m Höhe mit zwei Verästelungen und einem Glühen am Einschlag */
  blitz(x: number, y: number) {
    const boden = this.hoehe(x, y);
    const g = new THREE.Group();
    const zweig = (von: THREE.Vector3, bis: THREE.Vector3, dicke: number, teile: number) => {
      const pkt: THREE.Vector3[] = [];
      for (let i = 0; i <= teile; i++) {
        const a = i / teile, p = von.clone().lerp(bis, a);
        if (i > 0 && i < teile) { const s = von.distanceTo(bis) * 0.06; p.x += (Math.random() - 0.5) * s; p.z += (Math.random() - 0.5) * s; p.y += (Math.random() - 0.5) * s * 0.4; }
        pkt.push(p);
      }
      const kurve = new THREE.CatmullRomCurve3(pkt, false, 'catmullrom', 0);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(kurve, teile * 2, dicke, 4, false), this.blitzMat.clone()));
      return pkt;
    };
    const oben = new THREE.Vector3(x + (Math.random() - 0.5) * 30, boden + 160, -y + (Math.random() - 0.5) * 30);
    const pkt = zweig(oben, new THREE.Vector3(x, boden, -y), 0.45, 14);
    for (let k = 0; k < 2; k++) {
      const ab = pkt[3 + Math.floor(Math.random() * 8)];
      const ziel = ab.clone().add(new THREE.Vector3((Math.random() - 0.5) * 50, -20 - Math.random() * 40, (Math.random() - 0.5) * 50));
      zweig(ab, ziel, 0.22, 6);
    }
    const glut = new THREE.Sprite(this.glutMat.clone());
    glut.scale.set(26, 26, 1); glut.position.set(x, boden + 3, -y);
    g.add(glut);
    this.gruppe.add(g);
    this.blitze.push({ obj: g, t: 0 });
    this.aufBlitz?.(0, x, y);
  }
}

/** Ein einfaches Transportflugzeug (Rumpf, Flügel, Leitwerk, zwei Propeller) */
export class Flugzeug {
  readonly gruppe = new THREE.Group();
  private propeller: THREE.Object3D[] = [];
  constructor() {
    const hell = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.55, metalness: 0.2 });
    const dunkel = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6 });
    const lila = new THREE.MeshStandardMaterial({ color: 0x7a3ad0, roughness: 0.5, emissive: 0x2a0a50 });
    const rumpf = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 15, 6, 12), hell);
    rumpf.rotation.x = Math.PI / 2;
    const fluegel = new THREE.Mesh(new THREE.BoxGeometry(26, 0.35, 3.2), hell); fluegel.position.set(0, 0.6, -1);
    const streifen = new THREE.Mesh(new THREE.BoxGeometry(26.1, 0.38, 0.6), lila); streifen.position.set(0, 0.62, -2.2);
    const hoehe = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 2), hell); hoehe.position.set(0, 0.8, 8.2);
    const seite = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 2.6), lila); seite.position.set(0, 2.6, 8.3);
    const fenster = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.2), dunkel); fenster.position.set(0, 0.9, -8.2);
    this.gruppe.add(rumpf, fluegel, streifen, hoehe, seite, fenster);
    for (const s of [-1, 1]) {
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 3.2, 10), dunkel);
      motor.rotation.x = Math.PI / 2; motor.position.set(s * 5.5, 0.3, -2.4);
      const p = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 0.08), dunkel);
      p.position.set(s * 5.5, 0.3, -4.1);
      this.propeller.push(p);
      this.gruppe.add(motor, p);
    }
    this.gruppe.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }
  /** Position (Daten), Kurs (0 = Nord, im Uhrzeigersinn) */
  setzen(x: number, y: number, z: number, kurs: number, dt: number) {
    this.gruppe.position.set(x, z, -y);
    // Modell schaut nach −z (Nase bei z −8): Drehung um y so, dass −z in Kursrichtung zeigt
    this.gruppe.rotation.set(0, -kurs, 0);
    for (const p of this.propeller) p.rotation.z += dt * 40;
  }
}
