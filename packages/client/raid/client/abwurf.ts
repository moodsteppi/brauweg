// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/abwurf.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Versorgungsabwurf (19.12. Nacht, Robin: Truhen und Waffen wie im Battle Royale): eine Truhe schwebt am rot-weißen Fallschirm
// aus 90 m herab (Server: Ereignis 'abwurf' mit Fallzeit), pendelt leicht, landet mit Staub; der Schirm sackt zur Seite weg und
// verblasst. Danach steigt rotes Rauchzeichen auf, bis die Truhe offen ist (höchstens 120 s). Die Truhe selbst zeichnet kisten.ts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { kisteDrehung } from '../../../raid-kern/src/kampf.ts';

const HOCH = 90, SCHIRM_R = 3.2, LEINE = 4.2;
/** Transportflugzeug (Tripo, 19.12. Nacht): Spannweite/Länge ~30 m, fliegt 70 m/s knapp über der Abwurfhöhe; Nase im Modell zeigt nach FLUG_NASE */
const FLUG_GROSS = 30, FLUG_TEMPO = 70, FLUG_HOCH = HOCH + 8, FLUG_NASE = Math.PI;

interface Fall {
  x: number; y: number; z: number; dauer: number; t: number; dreh: number;
  gruppe: THREE.Group; schirm: THREE.Mesh; leinen: THREE.LineSegments; kiste: THREE.Group;
  gelandet: boolean; weg: number;
}
interface Flug { obj: THREE.Object3D; t: number; x: number; y: number; z: number; dx: number; dy: number }
interface Rauch { x: number; y: number; z: number; t: number; uhr: number }
interface Puff { s: THREE.Sprite; t: number; vx: number; vy: number; dauer: number; gross: number }

/** weiche runde Wolke als Leinwand-Bild */
function wolkenBild(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, v = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  v.addColorStop(0, 'rgba(255,255,255,0.9)'); v.addColorStop(0.5, 'rgba(255,255,255,0.45)'); v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Abwurf {
  readonly gruppe = new THREE.Group();
  private faelle: Fall[] = [];
  private rauche: Rauch[] = [];
  /** Plätze, für die schon ein Fall oder Rauch lief – rauchSicher startet nur für unbekannte */
  private bekannt: { x: number; y: number }[] = [];
  /** 20.12. Nacht: gelandeter, noch geschlossener Abwurf ohne eigenen Fall (wer später dazukam) bekommt sein Rauchzeichen */
  rauchSicher(x: number, y: number, z: number) {
    if (this.bekannt.some((b) => Math.abs(b.x - x) < 2 && Math.abs(b.y - y) < 2)) return;
    this.bekannt.push({ x, y }); this.rauche.push({ x, y, z, t: 0, uhr: 0 });
  }
  private puffs: Puff[] = [];
  private fluege: Flug[] = [];
  private flugzeug?: THREE.Object3D;
  /** Modell ist da (haupt.ts: Flieger zum Absprung) */
  modellDa?: (vorlage: THREE.Object3D) => void;
  /** Klang des Überflugs: (Sekunden bis zum nächsten Punkt, Abstand dort, Seite −1…1) – haupt.ts hängt klang.flugzeug an */
  flugKlang?: (bis: number, nah: number, pan: number) => void;
  /** Hörer (Kamera) für den Überflugklang: Lage und Blickrichtung (gier) in Datenkoordinaten */
  hoerer?: () => { x: number; y: number; z: number; gier: number };
  private schirmGeo: THREE.BufferGeometry;
  private schirmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, transparent: true });
  private leineMat = new THREE.LineBasicMaterial({ color: 0x2a2a2a, transparent: true });
  private puffMat: THREE.SpriteMaterial;
  /** Rückrufe: Staub bei der Landung, Klang, offene Kiste in der Nähe? */
  staub?: (x: number, y: number, z: number) => void;
  landeKlang?: (x: number, y: number) => void;
  offenBei?: (x: number, y: number) => boolean;
  /** Teile der Truhe (aus kisten.ts, sobald das Modell geladen ist) */
  truhe?: () => { kasten: THREE.BufferGeometry; deckel: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; hoehe: number; tiefe: number };

  constructor() {
    // Kuppel: Kugelkappe, 16 Bahnen abwechselnd rot/weiß (Farbe je Dreieck – nicht indiziert)
    const g = new THREE.SphereGeometry(SCHIRM_R, 16, 5, 0, Math.PI * 2, 0, Math.PI * 0.36).toNonIndexed();
    const p = g.getAttribute('position'), f = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 3) {
      const mx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, mz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const bahn = Math.floor(((Math.atan2(mz, mx) + Math.PI) / (Math.PI * 2)) * 16 + 0.001) % 2;
      const [r, gr, b] = bahn ? [0.86, 0.16, 0.12] : [0.95, 0.93, 0.9];
      for (let k = 0; k < 3; k++) { f[(i + k) * 3] = r; f[(i + k) * 3 + 1] = gr; f[(i + k) * 3 + 2] = b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(f, 3));
    g.scale(1, 0.75, 1); g.translate(0, -SCHIRM_R * 0.75 * Math.cos(Math.PI * 0.36), 0); // Rand auf y = 0
    g.computeVertexNormals();
    this.schirmGeo = g;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/flugzeug.glb').then((m) => {
      const b = new THREE.Box3().setFromObject(m.scene), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      const k = FLUG_GROSS / Math.max(s.x, s.z), huelle = new THREE.Group();
      m.scene.position.set(-c.x, -c.y, -c.z); m.scene.rotation.set(0, 0, 0);
      const innen = new THREE.Group(); innen.add(m.scene); innen.scale.setScalar(k); innen.rotation.y = FLUG_NASE;
      m.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = false; });
      huelle.add(innen);
      // drehende Propellerscheiben (Lage aus den Modellpunkten gemessen, daten/tripo_flugzeug_1912/punkte.json: Nase −z,
      // Propeller außen x ±6,25 / z −6,1, innen x ±3,75 / z −6,8, Höhe y −1,7) – das Modell selbst ist ein Stück
      const scheibe = propellerScheibe();
      for (const [px, pz] of [[-6.25, -6.25], [-3.75, -6.95], [3.75, -6.95], [6.25, -6.25]]) {
        const s = new THREE.Mesh(scheibe.geo, scheibe.mat); s.name = 'propeller'; s.position.set(px, -1.7, pz); s.rotation.z = px; huelle.add(s);
      }
      this.flugzeug = huelle; this.modellDa?.(huelle);
    }).catch(() => { /* ohne Flugzeug: Truhe fällt einfach vom Himmel */ });
    this.puffMat = new THREE.SpriteMaterial({ map: wolkenBild(), color: 0xe8503a, transparent: true, depthWrite: false, opacity: 0.6 });
  }

  /** Ereignis 'abwurf': x, y, z (Boden), Fallzeit in s, Drehung (0…15) */
  /** vergangen: schon gefallene Zeit (wer später dazukommt) – ohne Flugzeug, Schirm offen */
  start(x: number, y: number, z: number, dauer: number, dreh: number, vergangen = 0) {
    const gruppe = new THREE.Group();
    const schirm = new THREE.Mesh(this.schirmGeo, this.schirmMat.clone());
    schirm.position.y = LEINE + 0.6; schirm.castShadow = true;
    // Leinen: 8 vom Schirmrand zu den vier oberen Ecken der Truhe
    const pkt: number[] = [], rand = SCHIRM_R * Math.sin(Math.PI * 0.36);
    for (let i = 0; i < 8; i++) {
      const w = (i / 8) * Math.PI * 2, ex = (i % 4 < 2 ? 0.45 : -0.45), ez = (i % 2 ? 0.28 : -0.28);
      pkt.push(Math.cos(w) * rand, LEINE + 0.6, Math.sin(w) * rand, ex, 0.75, ez);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pkt, 3));
    const leinen = new THREE.LineSegments(lg, this.leineMat.clone());
    const kiste = new THREE.Group();
    const teile = this.truhe?.();
    if (teile) {
      const k = new THREE.Mesh(teile.kasten, teile.mat), d = new THREE.Mesh(teile.deckel, teile.mat);
      d.position.set(0, teile.hoehe, -teile.tiefe / 2);
      k.castShadow = d.castShadow = true; kiste.add(k, d);
    } else {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.6).translate(0, 0.375, 0), new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.8 }));
      k.castShadow = true; kiste.add(k);
    }
    kiste.rotation.y = kisteDrehung(dreh << 3);
    gruppe.add(schirm, leinen, kiste);
    gruppe.position.set(x, z + HOCH, -y);
    this.gruppe.add(gruppe);
    this.bekannt.push({ x, y });
    this.faelle.push({ x, y, z, dauer: Math.max(1, dauer), t: Math.max(0, vergangen), dreh, gruppe, schirm, leinen, kiste, gelandet: false, weg: 0 });
    // Flugzeug: kommt aus Richtung dreh, ist nach 0,8 s über dem Platz (dann geht der Schirm auf), fliegt 14 s weiter
    if (this.flugzeug && vergangen < 0.5) {
      const w = (dreh / 16) * Math.PI * 2, dx = Math.sin(w), dy = Math.cos(w), obj = this.flugzeug.clone();
      obj.rotation.y = Math.atan2(dx, -dy) + Math.PI; // Modell-+z entlang der Flugrichtung (Datenkoordinaten: y Nord = −z)
      this.gruppe.add(obj);
      this.fluege.push({ obj, t: 0, x, y, z: z + FLUG_HOCH, dx, dy });
      const h = this.hoerer?.();
      if (h && this.flugKlang) {
        // nächster Punkt der Flugbahn zum Hörer: Bahn läuft durch (x,y) zur Zeit 0,8 s mit FLUG_TEMPO in Richtung (dx,dy)
        const s = (h.x - x) * dx + (h.y - y) * dy, quer = (h.x - x) * dy - (h.y - y) * dx;
        const bis = 0.8 + s / FLUG_TEMPO, nah = Math.hypot(quer, z + FLUG_HOCH - h.z);
        // Seite: Querabstand gegen die Blickrichtung (rechts positiv)
        const px = x + dx * s - h.x, py = y + dy * s - h.y, w = Math.atan2(px, py) - h.gier;
        if (bis > -6 && nah < 450) this.flugKlang(Math.max(0.3, bis), nah, Math.sin(w) * 0.7);
      }
    }
  }

  /** Punkte für die Karte: noch fallende Abwürfe */
  punkte(): { x: number; y: number; faellt: boolean }[] { return this.faelle.filter((f) => !f.gelandet).map((f) => ({ x: f.x, y: f.y, faellt: true })); }

  zeichnen(dt: number, kamera?: THREE.Vector3) {
    for (let i = this.faelle.length - 1; i >= 0; i--) {
      const f = this.faelle[i];
      f.t += dt;
      if (!f.gelandet) {
        const u = Math.min(1, f.t / f.dauer);
        // fast gleichmäßig, die letzten 15 % etwas gebremst
        const h = HOCH * (u < 0.85 ? 1 - u * (0.93 / 0.85) : 0.07 * Math.max(0, 1 - (u - 0.85) / 0.15) ** 1.4); // max: (−1e−16) ** 1,4 wäre NaN
        const pendel = Math.sin(f.t * 1.25) * 0.11 * (1 - u * 0.6);
        f.gruppe.visible = f.t >= 0.8 || this.fluege.length === 0; // erst wenn das Flugzeug über dem Platz ist
        // Schirm geht in der ersten Sekunde auf
        const auf = Math.min(1, 0.12 + f.t / 1.1); f.schirm.scale.set(auf, 0.4 + 0.6 * auf, auf);
        f.gruppe.position.set(f.x + Math.sin(f.t * 0.6) * 0.8 * (1 - u), f.z + h, -f.y);
        f.gruppe.rotation.set(pendel * 0.5, f.t * 0.12, pendel);
        if (u >= 1) {
          f.gelandet = true;
          f.gruppe.position.set(f.x, f.z, -f.y); f.gruppe.rotation.set(0, 0, 0);
          f.kiste.visible = false; // ab jetzt die echte Kiste aus kisten.ts
          this.staub?.(f.x, f.y, f.z + 0.3); this.landeKlang?.(f.x, f.y);
          this.rauche.push({ x: f.x, y: f.y, z: f.z, t: 0, uhr: 0 });
        }
      } else {
        // Schirm sackt zur Seite weg und verblasst
        f.weg += dt;
        const k = Math.min(1, f.weg / 2.6);
        f.schirm.position.set(k * 2.4, LEINE + 0.6 - k * (LEINE + 0.2), 0);
        f.schirm.rotation.z = -k * 1.2;
        f.leinen.visible = k < 0.3;
        (f.schirm.material as THREE.MeshStandardMaterial).opacity = 1 - Math.max(0, k - 0.5) * 2;
        if (k >= 1) {
          this.gruppe.remove(f.gruppe); (f.schirm.material as THREE.Material).dispose(); (f.leinen.material as THREE.Material).dispose(); f.leinen.geometry.dispose();
          this.faelle.splice(i, 1);
        }
      }
    }
    for (let i = this.fluege.length - 1; i >= 0; i--) {
      const fl = this.fluege[i];
      fl.t += dt;
      const s = -0.8 * FLUG_TEMPO + fl.t * FLUG_TEMPO;
      fl.obj.position.set(fl.x + fl.dx * s, fl.z + Math.sin(fl.t * 0.9) * 0.6, -(fl.y + fl.dy * s));
      fl.obj.rotation.z = Math.sin(fl.t * 0.7) * 0.04;
      for (const c of fl.obj.children) if (c.name === 'propeller') c.rotation.z -= dt * 21;
      if (fl.t > 16) { this.gruppe.remove(fl.obj); this.fluege.splice(i, 1); }
    }
    // Rauchzeichen: alle 0,16 s ein Puff, bis die Truhe offen ist (oder 120 s)
    for (let i = this.rauche.length - 1; i >= 0; i--) {
      const r = this.rauche[i];
      r.t += dt; r.uhr -= dt;
      if (r.t > 120 || (r.t > 1 && this.offenBei?.(r.x, r.y))) { this.rauche.splice(i, 1); continue; }
      if (r.uhr <= 0 && this.puffs.length < 110) {
        r.uhr = 0.2;
        const s = new THREE.Sprite(this.puffMat.clone());
        s.position.set(r.x + 0.7 + (Math.random() - 0.5) * 0.3, r.z + 0.5, -r.y + (Math.random() - 0.5) * 0.3);
        this.gruppe.add(s);
        // Wind schiebt die Fahne gleichmäßig zur Seite (Wind aus West), etwas Streuung je Puff
        this.puffs.push({ s, t: 0, vx: 0.9 + (Math.random() - 0.5) * 0.5, vy: 0.25 + (Math.random() - 0.5) * 0.5, dauer: 9 + Math.random() * 3, gross: 1.1 + Math.random() * 0.6 });
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.t += dt;
      const k = p.t / p.dauer;
      if (k >= 1) { this.gruppe.remove(p.s); p.s.material.dispose(); this.puffs.splice(i, 1); continue; }
      const w = Math.min(1, p.t / 2.5); // erst steigt er gerade, dann treibt der Wind
      p.s.position.x += p.vx * w * dt; p.s.position.z -= p.vy * w * dt; p.s.position.y += (1.6 - k * 1.0) * dt;
      // groß anfangen und schnell aufquellen; Deckkraft über die Lebenszeit fast gleich (vorher: junge kleine Puffs dicht, alte große
      // unsichtbar – das ergab einen schmalen roten Strich statt einer Fahne)
      p.s.scale.setScalar(p.gross * (1.4 + 4.6 * Math.sqrt(k)));
      // nahe der Kamera ausblenden (sonst wird an der Truhe das ganze Bild rot – Clip clip4, 19.12. Nacht)
      const nah = kamera ? Math.min(1, Math.max(0, (p.s.position.distanceTo(kamera) - p.s.scale.x * 0.35 - 1) / 4)) : 1;
      p.s.material.opacity = 0.42 * Math.min(1, p.t * 2) * (1 - k * k) * nah;
    }
  }
}

/** Propellerscheibe: drei weich auslaufende dunkle Blattschlieren auf durchsichtigem Grund (Canvas), dreht im Bild schnell */
function propellerScheibe() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let b = 0; b < 3; b++) for (let k = 0; k < 14; k++) {
    const w = (b / 3) * Math.PI * 2 + k * 0.05;
    g.strokeStyle = `rgba(30,32,34,${0.32 * (1 - k / 14)})`; g.lineWidth = 7;
    g.beginPath(); g.moveTo(64 + Math.cos(w) * 8, 64 + Math.sin(w) * 8); g.lineTo(64 + Math.cos(w) * 62, 64 + Math.sin(w) * 62); g.stroke();
  }
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(40,40,40,0.25)'); r.addColorStop(0.9, 'rgba(40,40,40,0.08)'); r.addColorStop(1, 'rgba(40,40,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return { geo: new THREE.CircleGeometry(1.45, 24), mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true }) };
}

