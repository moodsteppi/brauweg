// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/abwurf.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Versorgungsabwurf (19.12. Nacht, Robin: Truhen und Waffen wie im Battle Royale): eine Truhe schwebt am Fallschirm aus 90 m herab
// (Server: Ereignis 'abwurf' mit Fallzeit), landet mit Staub; danach steigt Rauchzeichen auf, bis die Truhe offen ist (höchstens
// 120 s). Die gelandete Truhe selbst zeichnet kisten.ts.
// 23.12. (Niklas: „Abwürfe und Kisten sollen sich nach großer Beute anfühlen“): Lastschirm aus verblichenen Bahnen (orange/naturweiß,
// ein olivgrüner Flicken, Schmutz), Leinen laufen über einen Knoten auf die vier Ecken; die Last pendelt unter dem Schirm. Nach dem
// Aufsetzen sackt der Schirm windabwärts zusammen und bleibt flach liegen. Aufprall: Staubring. Rauch: orangerotes Signalrauchzeichen
// als EIN Zeichenaufruf (Wolkenteile aus kisten.ts, vorher ein Sprite je Puff, bis 110 Aufrufe), dicht und hoch genug für 120 m,
// in Kopfhöhe dünn (verdeckt keine Gegner); nachts glimmt die Fackel am Fuß und färbt den Rauch darüber schwach.
// Flugzeug: Positionslichter (rot links, grün rechts, weiß Heck, Blitzer, Rundumleuchten) und die vier Propellerscheiben als je EIN
// Zeichenaufruf (vorher vier), Rumpf mit etwas Eigenhelligkeit (war von unten nur ein schwarzer Schattenriss).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { kisteDrehung } from '../../../raid-kern/src/kampf.ts';
import { Wolkenteile, KISTEN_HELL } from './kisten.ts';

const HOCH = 90, SCHIRM_R = 3.2, LEINE = 4.2;
/** Abstand Schirmrand – Boden der Last */
const P = LEINE + 0.6;
/** Transportflugzeug (Tripo, 19.12. Nacht): Spannweite/Länge ~30 m, fliegt 70 m/s knapp über der Abwurfhöhe; Nase im Modell zeigt nach FLUG_NASE */
const FLUG_GROSS = 30, FLUG_TEMPO = 70, FLUG_HOCH = HOCH + 8, FLUG_NASE = Math.PI;
/** Wind (Datenkoordinaten, m/s): treibt Rauch und den liegenden Schirm nach Ostnordost */
const WIND_X = 0.9, WIND_Y = 0.25;

const glatt = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
/** 0 am Tag … 1 tiefe Nacht (haupt.ts setzt KISTEN_HELL jedes Bild aus der Nacht) */
const nachtAnteil = () => 1 - Math.min(1, Math.max(0, (KISTEN_HELL.value - 0.06) / 0.39));

interface Fall {
  x: number; y: number; z: number; dauer: number; t: number; dreh: number; phase: number;
  gruppe: THREE.Group; pendel: THREE.Group; schirm: THREE.Mesh; leinen: THREE.LineSegments; kiste: THREE.Group;
  gelandet: boolean; weg: number;
}
interface Flug { obj: THREE.Object3D; t: number; x: number; y: number; z: number; dx: number; dy: number }
interface Rauch { x: number; y: number; z: number; t: number; uhr: number }
/** Rauch- oder Staubteil (three-Koordinaten) */
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dauer: number; gross: number; dreh: number; staub: boolean; boden: number; ton: number }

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
  /** Rauch, Staub und Fackel: ein Zeichenaufruf, nur solange etwas da ist */
  private teile = new Wolkenteile(240);
  private fluege: Flug[] = [];
  private flugzeug?: THREE.Object3D;
  /** geteilt von allen Flugzeugkopien (auch dem Absprung-Flieger): Uhr für Propeller und Blitzer, Bildpunktgröße, Nachtanteil */
  private flugUni = { uZeit: { value: 0 }, uPixel: { value: 0.002 }, uNacht: { value: 0 } };
  private flugMats: THREE.MeshStandardMaterial[] = [];
  /** Modell ist da (haupt.ts: Flieger zum Absprung) */
  modellDa?: (vorlage: THREE.Object3D) => void;
  /** Klang des Überflugs: (Sekunden bis zum nächsten Punkt, Abstand dort, Seite −1…1) – haupt.ts hängt klang.flugzeug an */
  flugKlang?: (bis: number, nah: number, pan: number) => void;
  /** Hörer (Kamera) für den Überflugklang: Lage und Blickrichtung (gier) in Datenkoordinaten */
  hoerer?: () => { x: number; y: number; z: number; gier: number };
  private schirmGeo: THREE.BufferGeometry;
  private schirmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, transparent: true });
  private leineMat = new THREE.LineBasicMaterial({ color: 0x3a3a30, transparent: true });
  /** Rückrufe: Staub bei der Landung, Klang, offene Kiste in der Nähe? */
  staub?: (x: number, y: number, z: number) => void;
  landeKlang?: (x: number, y: number) => void;
  offenBei?: (x: number, y: number) => boolean;
  /** Teile der Truhe (aus kisten.ts, sobald das Modell geladen ist) */
  truhe?: () => { kasten: THREE.BufferGeometry; deckel: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; hoehe: number; tiefe: number; farbe?: THREE.Color; streck?: number; mass?: number };

  constructor() {
    this.schirmGeo = schirmForm();
    this.gruppe.add(this.teile.mesh);
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/flugzeug.glb').then((m) => {
      const b = new THREE.Box3().setFromObject(m.scene), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      const k = FLUG_GROSS / Math.max(s.x, s.z), huelle = new THREE.Group();
      m.scene.position.set(-c.x, -c.y, -c.z); m.scene.rotation.set(0, 0, 0);
      const innen = new THREE.Group(); innen.add(m.scene); innen.scale.setScalar(k); innen.rotation.y = FLUG_NASE;
      m.scene.traverse((o) => {
        const me = o as THREE.Mesh; if (!me.isMesh) return;
        me.castShadow = false;
        // etwas Eigenhelligkeit aus der eigenen Textur: von unten gegen den Himmel sonst ein schwarzer Schattenriss
        for (const mat of (Array.isArray(me.material) ? me.material : [me.material]) as THREE.MeshStandardMaterial[]) {
          if (!mat.isMeshStandardMaterial || this.flugMats.includes(mat)) continue;
          if (mat.map) { mat.emissiveMap = mat.map; mat.emissive.setRGB(1, 1, 1); } else mat.emissive.copy(mat.color);
          mat.emissiveIntensity = 0.3; this.flugMats.push(mat);
        }
      });
      huelle.add(innen);
      huelle.updateMatrixWorld(true);
      // drehende Propellerscheiben (Lage aus den Modellpunkten gemessen, daten/tripo_flugzeug_1912/punkte.json: Nase −z,
      // Propeller außen x ±6,25 / z −6,1, innen x ±3,75 / z −6,8, Höhe y −1,7) – 23.12.: alle vier in einem Netz, Drehung im Shader
      huelle.add(propeller([[-6.25, -6.25], [-3.75, -6.95], [3.75, -6.95], [6.25, -6.25]], this.flugUni.uZeit));
      huelle.add(positionsLichter(huelle, this.flugUni));
      this.flugzeug = huelle; this.modellDa?.(huelle);
    }).catch(() => { /* ohne Flugzeug: Truhe fällt einfach vom Himmel */ });
  }

  /** Ereignis 'abwurf': x, y, z (Boden), Fallzeit in s, Drehung (0…15) */
  /** vergangen: schon gefallene Zeit (wer später dazukommt) – ohne Flugzeug, Schirm offen */
  start(x: number, y: number, z: number, dauer: number, dreh: number, vergangen = 0) {
    const gruppe = new THREE.Group(), pendel = new THREE.Group();
    const schirm = new THREE.Mesh(this.schirmGeo, seide(this.schirmMat.clone()));
    schirm.castShadow = true;
    const kiste = new THREE.Group(), drehW = kisteDrehung(dreh << 3);
    const teile = this.truhe?.();
    let hoehe = 0.75, tiefe = 0.6, mass = 1;
    if (teile) {
      // als Instanz mit Instanzfarbe – dasselbe Programm wie die Kisten am Boden (kein Übersetzen beim ersten Abwurf)
      hoehe = teile.hoehe; tiefe = teile.tiefe; mass = teile.mass ?? 1;
      const k = new THREE.InstancedMesh(teile.kasten, teile.mat, 1), d = new THREE.InstancedMesh(teile.deckel, teile.mat, 1), f = teile.farbe ?? new THREE.Color(1, 1, 1);
      k.setMatrixAt(0, new THREE.Matrix4().makeScale(1, teile.streck ?? 1, 1)); d.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, teile.hoehe, -teile.tiefe / 2));
      k.setColorAt(0, f); d.setColorAt(0, f);
      k.castShadow = d.castShadow = true; kiste.add(k, d); // Sichtprüfung bleibt an (Hülle aus der einen Instanz)
    } else {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.6).translate(0, 0.375, 0), new THREE.MeshStandardMaterial({ color: 0x5f6648, roughness: 0.9 }));
      k.castShadow = true; kiste.add(k);
    }
    kiste.rotation.y = drehW; kiste.position.y = -P; kiste.scale.setScalar(mass); hoehe *= mass; tiefe *= mass;
    // Leinen: 16 vom Schirmrand (Nähte) zum Knoten 1,3 m über der Last, von dort vier Gurte auf die Deckelecken
    const pkt: number[] = [], rand = SCHIRM_R * Math.sin(Math.PI * 0.36) * 0.95, knoten = -P + hoehe + 1.3, c = Math.cos(drehW), s = Math.sin(drehW);
    for (let i = 0; i < 16; i++) { const w = (i / 16) * Math.PI * 2; pkt.push(Math.cos(w) * rand, -0.05, Math.sin(w) * rand, 0, knoten, 0); }
    for (const [ex, ez] of [[0.45, 0.27], [-0.45, 0.27], [0.45, -0.27], [-0.45, -0.27]]) {
      const ex2 = ex * mass, ez2 = ez * (tiefe / 0.6);
      pkt.push(0, knoten, 0, c * ex2 + s * ez2, -P + hoehe + 0.08, -s * ex2 + c * ez2);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pkt, 3));
    const leinen = new THREE.LineSegments(lg, this.leineMat.clone());
    pendel.add(schirm, leinen, kiste);
    gruppe.add(pendel);
    gruppe.position.set(x, z + HOCH + P, -y);
    this.gruppe.add(gruppe);
    this.bekannt.push({ x, y });
    this.faelle.push({ x, y, z, dauer: Math.max(1, dauer), t: Math.max(0, vergangen), dreh, phase: Math.random() * 6.28, gruppe, pendel, schirm, leinen, kiste, gelandet: false, weg: 0 });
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

  /** Staubring beim Aufsetzen (zusätzlich zum Staub aus effekte.ts) */
  private aufprall(f: Fall) {
    for (let i = 0; i < 20; i++) {
      const w = (i / 20) * Math.PI * 2 + Math.random() * 0.3, v = 3.5 + Math.random() * 2.5;
      this.puffs.push({ x: f.x + Math.cos(w) * 0.5, y: f.z + 0.25, z: -f.y - Math.sin(w) * 0.5, vx: Math.cos(w) * v, vy: 0.3 + Math.random() * 0.6, vz: -Math.sin(w) * v,
        t: 0, dauer: 1.8 + Math.random() * 1.2, gross: 1.0 + Math.random() * 0.5, dreh: Math.random() * 6.28, staub: true, boden: f.z, ton: Math.random() });
    }
  }

  zeichnen(dt: number, kamera?: THREE.Vector3) {
    const nacht = nachtAnteil();
    this.flugUni.uZeit.value += dt; this.flugUni.uNacht.value = nacht;
    for (const m of this.flugMats) m.emissiveIntensity = 0.05 + 0.75 * (1 - nacht);
    for (let i = this.faelle.length - 1; i >= 0; i--) {
      const f = this.faelle[i];
      f.t += dt;
      if (!f.gelandet) {
        const u = Math.min(1, f.t / f.dauer);
        // fast gleichmäßig, die letzten 15 % etwas gebremst
        const h = HOCH * (u < 0.85 ? 1 - u * (0.93 / 0.85) : 0.07 * Math.max(0, 1 - (u - 0.85) / 0.15) ** 1.4); // max: (−1e−16) ** 1,4 wäre NaN
        f.gruppe.visible = f.t >= 0.8 || this.fluege.length === 0; // erst wenn das Flugzeug über dem Platz ist
        // Schirm geht in der ersten Sekunde auf (erst schmal und lang, dann rund), danach atmet er leicht
        const auf = Math.min(1, 0.12 + f.t / 1.1), atem = Math.sin(f.t * 3.1 + f.phase) * 0.03 * auf;
        f.schirm.scale.set(auf * (1 + atem), (0.4 + 0.6 * auf) * (1 - atem * 1.3), auf * (1 + atem));
        // Last pendelt unter dem Schirm (Drehpunkt am Schirm, ~4,3 s Schwingdauer, ±12°), nach dem Öffnungsruck kräftiger, kurz vor dem Boden ruhig
        const ruhe = 1 - glatt(0.8, 0.97, u), ruck = 1 + 1.4 * Math.max(0, 1 - f.t / 3);
        const a = 0.2 * ruck * ruhe;
        f.pendel.rotation.set(a * 0.6 * Math.sin(f.t * 1.21 + f.phase + 1), 0.3 * Math.sin(f.t * 0.27 + f.phase) * ruhe, a * Math.sin(f.t * 1.45 + f.phase));
        f.gruppe.position.set(f.x + Math.sin(f.t * 0.6) * 0.8 * (1 - u), f.z + h + P, -f.y);
        if (u >= 1) {
          f.gelandet = true;
          f.gruppe.position.set(f.x, f.z, -f.y); f.pendel.rotation.set(0, 0, 0); f.pendel.position.y = P;
          f.kiste.visible = false; // ab jetzt die echte Kiste aus kisten.ts
          this.staub?.(f.x, f.y, f.z + 0.3); this.landeKlang?.(f.x, f.y);
          this.aufprall(f);
          this.rauche.push({ x: f.x, y: f.y, z: f.z, t: 0, uhr: 0 });
        }
      } else {
        // Schirm verliert die Last: schwebt noch kurz, kippt windabwärts, fällt in sich zusammen und bleibt flach liegen (25 s), dann weg
        f.weg += dt;
        const k = glatt(0, 2.6, f.weg), wab = Math.sin(f.weg * 8 + f.phase) * 0.07 * (1 - k);
        const wl = Math.hypot(WIND_X, WIND_Y), wx = WIND_X / wl, wy = WIND_Y / wl, weit = 3.2 * k;
        f.pendel.position.set(wx * weit, P * (1 - Math.min(1, (f.weg / 2.2) ** 1.6)) + 0.03, -wy * weit);
        f.pendel.rotation.set(0, Math.atan2(wy, wx) * k, 0); // lokales +x dreht allmählich in den Wind
        f.schirm.rotation.set(0, 0, -0.55 * Math.sin(Math.PI * k) - 0.12 * k); // kippt mit der Kuppe in den Wind
        f.schirm.scale.set(1 + 0.35 * k, Math.max(0.08, (1 - k) ** 1.5) * (1 + wab), 1 + 0.12 * k - wab);
        f.leinen.visible = f.weg < 0.35;
        f.schirm.castShadow = f.weg < 2.6; // flach liegend wirft er keinen sichtbaren Schatten – spart den Schattenaufruf
        const m = f.schirm.material as THREE.MeshStandardMaterial;
        m.opacity = 1 - glatt(25, 27, f.weg); m.depthWrite = m.opacity > 0.98;
        if (f.weg >= 27) {
          this.gruppe.remove(f.gruppe); m.dispose(); (f.leinen.material as THREE.Material).dispose(); f.leinen.geometry.dispose();
          for (const c of f.kiste.children) if ((c as THREE.InstancedMesh).isInstancedMesh) (c as THREE.InstancedMesh).dispose();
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
      if (fl.t > 16) { this.gruppe.remove(fl.obj); this.fluege.splice(i, 1); }
    }
    const T_ = this.teile; T_.anfangen();
    // Rauchzeichen: alle 0,14 s ein Puff, bis die Truhe offen ist (oder 120 s); Fackel am Fuß
    for (let i = this.rauche.length - 1; i >= 0; i--) {
      const r = this.rauche[i];
      r.t += dt; r.uhr -= dt;
      if (r.t > 120 || (r.t > 1 && this.offenBei?.(r.x, r.y))) { this.rauche.splice(i, 1); continue; }
      const qx = r.x + 0.7, qy = r.z + 0.35, qz = -r.y;
      if (r.uhr <= 0 && this.puffs.length < 200) {
        r.uhr = 0.14;
        this.puffs.push({ x: qx + (Math.random() - 0.5) * 0.2, y: qy + 0.1, z: qz + (Math.random() - 0.5) * 0.2,
          vx: WIND_X + (Math.random() - 0.5) * 0.5, vy: 0, vz: -(WIND_Y + (Math.random() - 0.5) * 0.5),
          t: 0, dauer: 13 + Math.random() * 3, gross: 0.9 + Math.random() * 0.45, dreh: Math.random() * 6.28, staub: false, boden: r.z, ton: Math.random() });
      }
      // Fackel: flackert, tags nur ein heller Punkt, nachts ein warmer Schein am Boden (kein Strahl in den Himmel)
      const fl = 0.75 + 0.25 * Math.sin(r.t * 31) * Math.sin(r.t * 17.3 + 1);
      T_.neu(qx, qy, qz, (0.45 + 0.6 * nacht) * fl, 1, 0.55, 0.35, (0.8 + 0.6 * nacht) * fl, 1);
      if (nacht > 0.05) T_.neu(qx, qy + 0.6, qz, 5.5, 1, 0.38, 0.16, 0.22 * nacht * fl, 1);
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.t += dt;
      const k = p.t / p.dauer;
      if (k >= 1) { this.puffs.splice(i, 1); continue; }
      let gross: number, a: number, rr: number, gg: number, bb: number, glut = 0;
      if (p.staub) {
        // Staub: schießt flach nach außen, bremst stark, quillt auf, sinkt zurück
        const bremse = Math.exp(-3.2 * dt);
        p.vx *= bremse; p.vz *= bremse; p.vy -= 0.4 * dt;
        p.x += p.vx * dt; p.y = Math.max(p.boden + 0.15, p.y + p.vy * dt); p.z += p.vz * dt;
        gross = p.gross * (1 + 3 * Math.sqrt(k)); a = 0.85 * Math.min(1, p.t * 8) * (1 - k) ** 1.3;
        rr = 0.55 + 0.08 * p.ton; gg = 0.49 + 0.06 * p.ton; bb = 0.4 + 0.05 * p.ton;
      } else {
        // Rauch: steigt erst schnell gerade, dann treibt der Wind; quillt auf; oben verblasst er, in Kopfhöhe bleibt er dünn
        const w = Math.min(1, p.t / 2.5);
        p.x += p.vx * w * dt; p.z += p.vz * w * dt; p.y += (2.6 - 1.9 * k) * dt;
        gross = p.gross * (0.35 + 5.6 * Math.sqrt(k));
        const ueber = p.y - p.boden;
        const boden = 0.3 + 0.7 * glatt(1.2, 4, ueber); // in Kopfhöhe durchsichtig: verdeckt keine Gegner
        a = 0.62 * Math.min(1, p.t * 3) * (1 - k * k) * boden;
        // frisch kräftig orangerot, alt blasser und gräulich
        const alt = 0.55 * k;
        rr = 0.93 + (0.74 - 0.93) * alt + 0.04 * p.ton; gg = 0.38 + (0.52 - 0.38) * alt; bb = 0.22 + (0.48 - 0.22) * alt;
        glut = nacht * (0.35 + 0.65 * (1 - glatt(0, 6, ueber)));
      }
      // nahe der Kamera ausblenden (sonst wird an der Truhe das ganze Bild bunt – Clip clip4, 19.12. Nacht)
      if (kamera) a *= Math.min(1, Math.max(0, (Math.hypot(p.x - kamera.x, p.y - kamera.y, p.z - kamera.z) - gross * 0.35 - 1) / 4));
      if (a > 0.004) T_.neu(p.x, p.y, p.z, gross, rr, gg, bb, a, 0, p.dreh + p.t * 0.15, glut);
    }
    T_.fertig(kamera);
  }
}

/** Schirmseide lässt Tageslicht durch: von unten leuchten die Bahnen in ihrer Farbe, statt gegen den Himmel schwarzblau zu stehen (23.12.) –
 *  so ist der Schirm schon aus 120 m als orange-weiß zu erkennen. KISTEN_HELL senkt es nachts. (Nach clone() neu setzen: three kopiert das nicht mit.) */
function seide(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uKistenHell = KISTEN_HELL;
    sh.fragmentShader = 'uniform float uKistenHell;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  // nachts eigenes Leuchten, damit der Abwurf am dunklen Himmel auffällt; weicher Übergang in der Dämmerung
  totalEmissiveRadiance += diffuseColor.rgb * max(uKistenHell * (gl_FrontFacing ? 0.5 : 2.0), 0.34 * (1.0 - smoothstep(0.08, 0.3, uKistenHell)));`);
  };
  m.customProgramCacheKey = () => 'schirmseide';
  return m;
}

/** Lastschirm: flache Kugelkappe mit Scheitelloch, 16 Bahnen (Nähte eingezogen → die Bahnen bauchen aus), Farbe je Dreieck:
 *  verblichenes Orange und Naturweiß im Wechsel, eine olivgrüne Ersatzbahn, Schmutz, dunklerer Saum */
function schirmForm(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(SCHIRM_R, 32, 6, 0, Math.PI * 2, Math.PI * 0.04, Math.PI * 0.32);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), w = Math.atan2(z, x), r = Math.hypot(x, z);
    const naht = Math.abs(Math.cos(w * 8)); // 1 an den Nähten, 0 in Bahnmitte
    const f = 1 - 0.045 * naht;
    pos.setXYZ(i, x * f, pos.getY(i) - 0.05 * naht * (r / SCHIRM_R), z * f);
  }
  const ng = g.toNonIndexed(), p = ng.getAttribute('position'), farbe = new Float32Array(p.count * 3), c = new THREE.Color();
  const orange = [0.74, 0.38, 0.19], weiss = [0.8, 0.77, 0.68], oliv = [0.42, 0.44, 0.3];
  const unten = SCHIRM_R * Math.cos(Math.PI * 0.36), oben = SCHIRM_R * Math.cos(Math.PI * 0.04);
  for (let i = 0; i < p.count; i += 3) {
    const mx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, my = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, mz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const bahn = Math.floor(((Math.atan2(mz, mx) + Math.PI) / (Math.PI * 2)) * 16 + 0.001) % 16;
    const grund = bahn === 5 ? oliv : bahn % 2 ? orange : weiss;
    const hoch = (my - unten) / (oben - unten); // 0 Saum … 1 Scheitel
    const zufall = Math.abs((Math.sin(i * 12.9898 + bahn * 4.1) * 43758.5453) % 1);
    const schmutz = 0.84 + 0.16 * zufall, saum = hoch < 0.14 ? 0.7 : 0.9 + 0.1 * hoch;
    c.setRGB(grund[0] * schmutz * saum, grund[1] * schmutz * saum, grund[2] * schmutz * saum * 0.96, THREE.SRGBColorSpace);
    for (let k = 0; k < 3; k++) { farbe[(i + k) * 3] = c.r; farbe[(i + k) * 3 + 1] = c.g; farbe[(i + k) * 3 + 2] = c.b; }
  }
  ng.setAttribute('color', new THREE.BufferAttribute(farbe, 3));
  ng.scale(1, 0.75, 1); ng.translate(0, -SCHIRM_R * 0.75 * Math.cos(Math.PI * 0.36), 0); // Rand auf y = 0
  ng.computeVertexNormals();
  return ng;
}

/** Propellerscheiben: drei weich auslaufende dunkle Blattschlieren (Canvas) – alle Scheiben in einem Netz, Drehung im Vertex-Shader */
function propeller(lagen: number[][], uZeit: { value: number }): THREE.Mesh {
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
  const teile: THREE.BufferGeometry[] = [];
  for (const [px, pz] of lagen) {
    const s = new THREE.CircleGeometry(1.45, 24).toNonIndexed(); s.translate(px, -1.7, pz);
    const n = s.getAttribute('position').count, m = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { m[i * 3] = px; m[i * 3 + 1] = -1.7; m[i * 3 + 2] = px; } // Mitte (x, y) und Anfangswinkel
    s.setAttribute('mitte', new THREE.BufferAttribute(m, 3)); teile.push(s);
  }
  const geo = zusammenfuegen(teile);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]), fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec3 mitte; uniform float uZeit; varying vec2 vUv;
      void main() {
        float w = -uZeit * 21.0 + mitte.z, c = cos(w), s = sin(w);
        vec2 d = position.xy - mitte.xy;
        vec4 mvPosition = modelViewMatrix * vec4(mitte.xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y), position.z, 1.0);
        gl_Position = projectionMatrix * mvPosition; vUv = uv;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D map; varying vec2 vUv;
      void main() {
        gl_FragColor = texture2D(map, vUv);
        if (gl_FragColor.a < 0.005) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.map.value = tex; mat.uniforms.uZeit = uZeit;
  geo.computeBoundingSphere(); // Drehung um die Scheibenmitte bleibt in der Hülle → Sichtprüfung bleibt an
  const me = new THREE.Mesh(geo, mat); me.name = 'propeller';
  return me;
}

/** nicht indizierte Teile mit gleichen Attributen zu einem Netz zusammenlegen */
function zusammenfuegen(teile: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of Object.keys(teile[0].attributes)) {
    const it = teile[0].getAttribute(name).itemSize, alle = teile.map((t) => t.getAttribute(name).array as Float32Array);
    const a = new Float32Array(alle.reduce((n, x) => n + x.length, 0)); let o = 0;
    for (const x of alle) { a.set(x, o); o += x.length; }
    g.setAttribute(name, new THREE.BufferAttribute(a, it));
  }
  return g;
}

/** Positionslichter als Leuchtpunkte (ein Netz, additiv, im Shader zur Kamera gedreht, mindestens ~6 Bildpunkte groß): rot an der
 *  linken, grün an der rechten Flügelspitze, weiß am Heck; weiße Doppelblitze an den Spitzen, rote Rundumleuchten oben und unten.
 *  Lage aus den äußersten Modellpunkten (Nase −z). Tags klein und blass, nachts kräftig. */
function positionsLichter(huelle: THREE.Object3D, uni: { uZeit: { value: number }; uPixel: { value: number }; uNacht: { value: number } }): THREE.Mesh {
  const v = new THREE.Vector3();
  const links = new THREE.Vector3(1e9, 0, 0), rechts = new THREE.Vector3(-1e9, 0, 0), heck = new THREE.Vector3(0, 0, -1e9);
  const oben = new THREE.Vector3(0, -1e9, 0), unten = new THREE.Vector3(0, 1e9, 0);
  huelle.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh) return;
    const p = me.geometry.getAttribute('position') as THREE.BufferAttribute; const schritt = Math.max(1, Math.floor(p.count / 6000));
    for (let i = 0; i < p.count; i += schritt) {
      v.fromBufferAttribute(p, i).applyMatrix4(me.matrixWorld);
      if (v.x < links.x) links.copy(v);
      if (v.x > rechts.x) rechts.copy(v);
      if (v.z > heck.z) heck.copy(v);
      if (Math.abs(v.x) < 1.5 && Math.abs(v.z) < 4) { if (v.y > oben.y) oben.copy(v); if (v.y < unten.y) unten.copy(v); }
    }
  });
  if (links.x > 1e8) { links.set(-15, 0, 0); rechts.set(15, 0, 0); heck.set(0, 0, 14); }
  if (oben.y < -1e8) { oben.set(0, 2, 0); unten.set(0, -2, 0); }
  const d = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // [Lage, Farbe, Art: 0 Dauer, 1 Rundumleuchte, 2 Blitz, Größe]
  const lichter: [THREE.Vector3, number[], number, number][] = [
    [links.clone().add(d(0.25, 0, 0)), [1, 0.12, 0.08], 0, 1], [rechts.clone().add(d(-0.25, 0, 0)), [0.15, 1, 0.3], 0, 1],
    [heck.clone().add(d(0, 0, -0.2)), [1, 0.95, 0.85], 0, 0.8],
    [links.clone().add(d(0.6, 0, 0.3)), [1, 1, 1], 2, 1.6], [rechts.clone().add(d(-0.6, 0, 0.3)), [1, 1, 1], 2, 1.6],
    [oben.clone().add(d(0, 0.1, 0)), [1, 0.15, 0.05], 1, 1.1], [unten.clone().add(d(0, -0.1, 0)), [1, 0.15, 0.05], 1, 1.1],
  ];
  const pos: number[] = [], mitte: number[] = [], farbe: number[] = [], idx: number[] = [];
  lichter.forEach(([l, f, art, gross], i) => {
    for (const [ex, ey] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { pos.push(ex, ey, 0); mitte.push(l.x, l.y, l.z); farbe.push(f[0], f[1], f[2], art + gross * 0.1); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('mitte', new THREE.Float32BufferAttribute(mitte, 3));
  geo.setAttribute('farbe', new THREE.Float32BufferAttribute(farbe, 4)); geo.setIndex(idx);
  // Hülle aus den Lichtpunkten (die Position-Ecken sind nur ±0,5) – damit Flugzeuge außer Sicht keinen Aufruf kosten
  geo.boundingSphere = new THREE.Sphere().setFromPoints(lichter.map(([l]) => l)); geo.boundingSphere.radius += 6; // Mindestgröße in Bildpunkten wächst mit dem Abstand
  const mat = new THREE.ShaderMaterial({
    uniforms: uni as unknown as Record<string, THREE.IUniform>, transparent: true, depthWrite: false,
    // additiv, Leinwand-Alpha unberührt
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `
      attribute vec3 mitte; attribute vec4 farbe; uniform float uZeit, uPixel, uNacht; varying vec2 vUv; varying vec3 vFarbe;
      void main() {
        vec4 mv = modelViewMatrix * vec4(mitte, 1.0);
        float art = floor(farbe.w + 0.01), gross = (farbe.w - art) * 10.0, an = 1.0;
        float ph = fract(uZeit * 0.9);
        if (art > 1.5) an = step(ph, 0.04) + step(abs(ph - 0.12), 0.02);       // Doppelblitz
        else if (art > 0.5) an = 0.15 + 0.85 * smoothstep(0.25, 0.0, abs(fract(uZeit * 0.75 + 0.5) - 0.5)); // Rundumleuchte
        float tief = -mv.z, s = max(0.5 * gross, uPixel * tief * 6.0 * gross) * (0.35 + 0.65 * uNacht) * (art > 1.5 ? an : 1.0);
        mv.xy += position.xy * s;
        gl_Position = projectionMatrix * mv;
        vUv = position.xy * 2.0; vFarbe = farbe.rgb * an * (0.45 + 0.9 * uNacht);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vFarbe;
      void main() {
        float r = length(vUv); if (r >= 1.0) discard;
        float k = 1.0 - r; float a = k * k + 0.6 * smoothstep(0.65, 0.95, k);
        gl_FragColor = vec4(vFarbe * a, 0.0);
      }`,
  });
  // Bildpunktgröße in Kameraabstand 1 (für die Mindestgröße): 2 / (P11 · Bildhöhe)
  const groesse = new THREE.Vector2();
  mat.onBeforeRender = (r, _s, kamera) => { r.getSize(groesse); uni.uPixel.value = 2 / (kamera.projectionMatrix.elements[5] * Math.max(1, groesse.y)); };
  const me = new THREE.Mesh(geo, mat); me.name = 'positionslichter'; me.renderOrder = 3;
  return me;
}
