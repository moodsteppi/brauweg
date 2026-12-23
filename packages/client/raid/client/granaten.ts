// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/granaten.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Granaten im Flug (19.12.): der Server schickt den Wurf (Start + Geschwindigkeit), der Client rechnet den Bogen selbst nach
// (Schwerkraft, Boden-Abprall wie der Server; Wände kennt er nicht) und dreht das Modell; beim Zünden kommt die echte Lage vom Server.
import * as THREE from 'three';
import { modellFuer } from './dinge.ts';
import { GRANATE_R, MOLOTOW_R, ZUENDUNG, wurfStart, wurfSchritt } from '../../../raid-kern/src/kampf.ts';

interface Flug { o: THREE.Object3D; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dreh: number; boden: number; molotow: boolean; aus: boolean }

export class Granaten {
  readonly gruppe = new THREE.Group();
  private fluege = new Map<number, Flug>();
  private vorlage = modellFuer('granate'); private flasche = modellFuer('molotow');
  /** Wurfvorschau (F halten): gestrichelte Bahn bis zur Zündung, Ring mit dem Wirkungskreis am Zündort */
  private bahn: THREE.InstancedMesh; private ring: THREE.Line; private flaeche: THREE.Mesh;
  private m4 = new THREE.Matrix4();
  /** 20.12.: Raketen (Raketenwerfer) – fliegen gerade, Flamme hinten, Rauchspur aus einem Vorrat an Kugeln */
  private raketen = new Map<number, { o: THREE.Object3D; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; puff: number }>();
  /** 23.12.: Rauchspur als EIN Netz mit 48 Instanzen (vorher 48 Kugeln mit je eigenem Material = bis 48 Zeichenaufrufe je Rakete);
   *  Deckkraft je Instanz über das Attribut `deck` */
  private rauch: { x: number; y: number; z: number; t: number }[] = []; private rauchNr = 0;
  private rauchNetz: THREE.InstancedMesh; private rauchDeck: THREE.InstancedBufferAttribute;
  /** 19.12.: wie der Server – Wände prallen ab (welt.strahl, Anteil < 1 = blockiert), im Obergeschoss ist der eigene Fußboden der Boden */
  constructor(private hoehe: (x: number, y: number) => number, private strahl?: (x0: number, y0: number, x1: number, y1: number, z: number) => number) {
    this.vorlage.scale.setScalar(1.4); this.flasche.scale.setScalar(1.3);
    // Punkte statt Linie: WebGL-Linien sind immer 1 px dünn (v1 kaum zu sehen)
    this.bahn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthTest: false }), 41);
    this.bahn.frustumCulled = false; this.bahn.renderOrder = 5; this.bahn.visible = false;
    this.flaeche = new THREE.Mesh(new THREE.CircleGeometry(GRANATE_R, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.13, depthWrite: false, depthTest: false }));
    this.flaeche.renderOrder = 4; this.flaeche.visible = false;
    const kreis: THREE.Vector3[] = []; for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2; kreis.push(new THREE.Vector3(Math.sin(a) * GRANATE_R, 0, Math.cos(a) * GRANATE_R)); }
    this.ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(kreis), new THREE.LineBasicMaterial({ color: 0xff6a3a, transparent: true, opacity: 0.75, depthTest: false }));
    this.ring.renderOrder = 5; this.ring.visible = false;
    this.gruppe.add(this.bahn, this.ring, this.flaeche);
    const rm = new THREE.IcosahedronGeometry(0.2, 2);
    this.rauchDeck = new THREE.InstancedBufferAttribute(new Float32Array(48), 1).setUsage(THREE.DynamicDrawUsage);
    rm.setAttribute('deck', this.rauchDeck);
    const rauchStoff = new THREE.MeshBasicMaterial({ color: 0xd8d4cc, transparent: true, depthWrite: false });
    rauchStoff.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float deck; varying float vDeck;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = deck;');
      sh.fragmentShader = 'varying float vDeck;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ndiffuseColor.a *= vDeck;');
    };
    this.rauchNetz = new THREE.InstancedMesh(rm, rauchStoff, 48);
    this.rauchNetz.name = 'raketenrauch'; this.rauchNetz.count = 0; this.rauchNetz.frustumCulled = false;
    this.rauchNetz.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.gruppe.add(this.rauchNetz);
    for (let k = 0; k < 48; k++) this.rauch.push({ x: 0, y: 0, z: 0, t: 9 });
  }
  rakete(id: number, x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const o = (this.rakVorlage ??= this.raketeBauen()).clone();
    this.gruppe.add(o);
    this.raketen.set(id, { o, x, y, z, vx, vy, vz, t: 0, puff: 0 });
  }
  /** 21.12. (Robin: „Raketenwerfer freezt“, `notizen/raketenruckler.cjs`): einmal bauen, dann klonen, und KEIN eigenes Licht je Rakete –
   *  ändert sich die Zahl der Lichter in der Szene, übersetzt three alle beleuchteten Programme neu (gemessen: Einzelbilder bis 22 s).
   *  Der Schein kommt vom festen Explosionslicht (raketenlicht → explosionen.schein). */
  private rakVorlage?: THREE.Group;
  /** vorderste fliegende Rakete (für den Lichtschein), null = keine */
  raketenlicht(): THREE.Vector3 | null { for (const r of this.raketen.values()) return r.o.position; return null; }
  private raketeBauen() {
    const o = new THREE.Group();
    const koerper = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a5530, roughness: 0.7 }));
    const spitze = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb3221b, roughness: 0.5 }));
    spitze.position.z = 0.32;
    const flamme = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.5, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9, depthWrite: false }));
    flamme.position.z = -0.48;
    o.add(koerper, spitze, flamme);
    return o;
  }
  private puff(x: number, y: number, z: number) {
    const r = this.rauch[this.rauchNr++ % this.rauch.length];
    r.t = 0; r.x = x + (Math.random() - 0.5) * 0.1; r.y = z + (Math.random() - 0.5) * 0.1; r.z = -y;
  }

  /** Vorschau zeigen (an = F gehalten) für Figur an (x, y, z), Blick w, Fadenkreuz-Steigung s */
  vorschau(an: boolean, x = 0, y = 0, z = 0, w = 0, s?: number, vx = 0, vy = 0, molotow = false) {
    this.bahn.visible = this.ring.visible = this.flaeche.visible = an; if (!an) return;
    // Molotow: Bahn bis zum ersten Aufprall, kleiner Brandkreis dort
    const r = molotow ? MOLOTOW_R / GRANATE_R : 1; this.ring.scale.setScalar(r); this.flaeche.scale.setScalar(r);
    let aus = -1;
    const g = wurfStart(x, y, z, w, s, vx, vy), schritte = 40, d = ZUENDUNG / schritte;
    const unten = z - this.hoehe(x, y) > 1 ? z : -1e9, boden = (bx: number, by: number) => Math.max(this.hoehe(bx, by), unten);
    let prall = false; const wand = this.wand(() => { prall = true; });
    for (let k = 0; k <= schritte; k++) {
      if (aus < 0) { this.m4.makeTranslation(g.x, g.z, -g.y); this.bahn.setMatrixAt(k, this.m4); }
      if (aus >= 0) { this.m4.makeScale(0, 0, 0); this.bahn.setMatrixAt(k, this.m4); continue; } // nach dem Aufprall keine Punkte
      if (k < schritte) { prall = false; let p = wurfSchritt(g, d / 2, boden, wand); if (!(molotow && (p || prall))) p = wurfSchritt(g, d / 2, boden, wand); if (molotow && (p || prall)) aus = k; }
    }
    this.bahn.instanceMatrix.needsUpdate = true;
    this.ring.position.set(g.x, g.z + 0.05, -g.y); this.flaeche.position.copy(this.ring.position);
  }

  wurf(id: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, molotow = false) {
    const o = (molotow ? this.flasche : this.vorlage).clone(); this.gruppe.add(o);
    const z0 = z - 1.6; // wurfStart hebt um 1,6 m
    this.fluege.set(id, { o, x, y, z, vx, vy, vz, t: 0, dreh: (id % 2 ? 1 : -1) * 9, boden: z0 - this.hoehe(x, y) > 1 ? z0 : -1e9, molotow, aus: false });
  }
  private wand(bei: () => void) {
    const s = this.strahl; if (!s) return undefined;
    return (x0: number, y0: number, x1: number, y1: number, z: number) => { const zu = s(x0, y0, x1, y1, z) < 1; if (zu) bei(); return zu; };
  }
  /** gezündet: Modell weg, Lage für Blitz/Klang zurück */
  weg(id: number) {
    const f = this.fluege.get(id); if (f) { this.gruppe.remove(f.o); this.fluege.delete(id); }
    const r = this.raketen.get(id); if (r) { this.gruppe.remove(r.o); this.raketen.delete(id); }
  }

  aktualisieren(dt: number) {
    for (const [id, r] of this.raketen) {
      r.t += dt;
      if (r.t > 4.2) { this.weg(id); continue; }
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
      r.o.position.set(r.x, r.z, -r.y);
      r.o.lookAt(r.x + r.vx, r.z + r.vz, -(r.y + r.vy));
      (r.o.children[2] as THREE.Mesh).scale.setScalar(0.8 + Math.random() * 0.5);
      r.puff -= dt;
      if (r.puff <= 0) { r.puff = 0.018; const v = Math.hypot(r.vx, r.vy, r.vz) || 1; this.puff(r.x - (r.vx / v) * 0.6, r.y - (r.vy / v) * 0.6, r.z - (r.vz / v) * 0.6); }
    }
    let n = 0;
    for (const r of this.rauch) {
      if (r.t > 1.4) continue;
      r.t += dt;
      if (r.t > 1.4) continue;
      r.y += dt * 0.5;
      this.m4.makeScale(0.6 + r.t * 3.4, 0.6 + r.t * 3.4, 0.6 + r.t * 3.4).setPosition(r.x, r.y, r.z);
      this.rauchNetz.setMatrixAt(n, this.m4); this.rauchDeck.setX(n++, 0.42 * (1 - r.t / 1.4) ** 1.5);
    }
    this.rauchNetz.count = n; this.rauchNetz.visible = n > 0;
    if (n) { this.rauchNetz.instanceMatrix.needsUpdate = true; this.rauchDeck.needsUpdate = true; }
    for (const [id, f] of this.fluege) {
      f.t += dt;
      if (f.t > 3) { this.weg(id); continue; } // Zündung verpasst (Ereignis verloren)
      // Molotow zerbricht beim ersten Aufprall: liegen lassen, bis das Brand-Ereignis kommt
      if (!f.aus) {
        let prall = false; const wand = this.wand(() => { prall = true; }), boden = (bx: number, by: number) => Math.max(this.hoehe(bx, by), f.boden);
        for (let k = 0; k < 2 && !(f.molotow && prall); k++) if (wurfSchritt(f, dt / 2, boden, wand)) { f.dreh *= 0.8; prall = true; }
        if (f.molotow && prall) { f.aus = true; f.dreh = 0; }
      }
      f.o.position.set(f.x, f.z, -f.y);
      f.o.rotation.set(f.t * f.dreh, f.t * f.dreh * 0.4, 0);
      // kurz vor dem Zünden blinkt der Zünder (0,4 s, schneller werdend)
      const rest = 2 - f.t; f.o.visible = rest > 0.45 || Math.sin(f.t * (40 + (0.45 - rest) * 120)) > -0.3;
    }
  }
}
