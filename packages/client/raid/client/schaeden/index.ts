// Beschädigte Häuser: ausgebrannte Fenster mit Rußfahnen, zerbrochene Scheiben mit wehenden Vorhängen, abgeplatzter Putz, Einschüsse,
// weggebrochene Mauerecken, Dachlöcher mit Sparren, hängende Läden, Rinnen und Balkongitter, Schutt am Wandfuß (Niklas, 23.12.2026).
// Wie viele Häuser es trifft, sagt befall() (setzen.ts). Reines Bild wie alle Umweltteile: keine Kollision, deshalb ist alles flach an der
// Wand, hängt oben oder liegt niedrig am Wandfuß. Zwei Zeichenaufrufe: Flächen (ein Bildatlas) und Klötze; am Handy nur die Flächen.
import * as THREE from 'three';
import { type UmweltBild, type UmweltKontext, type UmweltTeil } from '../umwelt/typen.ts';
import { geschuetzt } from '../apokalypse/flecken.ts';
import { waendeSammeln } from '../apokalypse/waende.ts';
import type { Wand } from '../hausdetail/raster.ts';
import { schadenAtlas } from './bild.ts';
import { gebaeudeVon, giebelListe, stufe, traufNeigung, wandSchaeden, type Dachlage, type Schadenstueck } from './setzen.ts';

/** Zeit fürs Setzen je Bild (ms): im Lauf knapp, nach einem Ortssprung großzügig, da steht ohnehin noch nichts */
const ZEIT = 0.8, ZEIT_EILIG = 4;
/** namen: Wände dieser Kachel – sie gehen erst mit der Kachel, sonst fehlten sie beim Zurückkommen, solange die Kachel als gelesen gilt */
interface Kachel { netz: THREE.Mesh; x: number; y: number; r: number; fertig: boolean; namen: string[] }
interface Offen { w: Wand; g: number; st: 1 | 2; dach?: Dachlage; x: number; y: number; kachel: Kachel }

const hell = { value: 0.16 }, zeit = { value: 0 };

/** Flächen an der Wand: Bildausschnitt je Instanz, Vorhänge wehen, am Sichtende blenden sie aus */
function flaechenMaterial(bild: THREE.Texture, weit: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: bild, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.93, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.forceSinglePass = true; // doppelseitig und durchsichtig zeichnet three sonst zweimal – das wäre ein dritter Aufruf
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uZeit: zeit, uHell: hell, uWeit: { value: weit } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iFeld; attribute float iWind; uniform float uZeit; uniform float uWeit; varying float vSicht;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = iFeld.xy + uv * iFeld.zw;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 wo = instanceMatrix[3].xyz; vSicht = 1.0 - smoothstep(uWeit * 0.75, uWeit, distance(wo, cameraPosition));
  if (iWind > 0.5) { float ph = wo.x * 0.7 + wo.z * 1.3, an = pow(1.0 - uv.y, 1.6), boe = 0.55 + 0.45 * sin(uZeit * 0.41 + wo.x * 0.05);
    transformed.z += an * boe * (0.12 + 0.08 * sin(uZeit * 1.7 + ph) + 0.05 * sin(uZeit * 4.1 + ph * 2.1));
    transformed.x += an * boe * 0.05 * sin(uZeit * 2.3 + ph * 1.4); } }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHell; varying float vSicht;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vSicht; if (diffuseColor.a < 0.004) discard;')
      // Schattenseiten aufhellen wie die Wände der Apokalypse; nachts verschwindet das, nichts hier leuchtet
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell * 0.6;');
  };
  m.customProgramCacheKey = () => 'schaden-flaeche1'; return m;
}
/** Klötze: Läden, Rinnen, Sparren, Gitter, Schutt. In der Ferne schrumpfen sie weg, statt abzureißen */
function klotzMaterial(weit: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uHell: hell, uWeit: { value: weit } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWeit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= 1.0 - smoothstep(uWeit * 0.8, uWeit, distance(instanceMatrix[3].xyz, cameraPosition));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHell;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell * 0.6;');
  };
  m.customProgramCacheKey = () => 'schaden-klotz1'; return m;
}

export class Schaeden implements UmweltTeil {
  readonly gruppe = new THREE.Group();
  private flaechen: THREE.InstancedMesh; private kloetze: THREE.InstancedMesh | null = null;
  private iFeld: THREE.InstancedBufferAttribute; private iWind: THREE.InstancedBufferAttribute;
  private kacheln = new Map<string, Kachel>(); private offen: Offen[] = []; private stuecke = new Map<string, Schadenstueck>(); private gesehen = new Set<string>();
  private arbeit: Generator<void, void> | null = null; private stadt: THREE.Object3D | null = null;
  private suche = 0; private neu = true; private eilig = 240; private bilder = 0; private ax = 1e9; private ay = 0;
  private letzt = new THREE.Vector3(1e9, 0, 0); private blick = new THREE.Vector3(0, 0, -1); private blickAlt = new THREE.Vector3(0, 0, -1);
  private weit: number; private weitK: number; private maxF: number; private maxK: number;

  constructor(private k: UmweltKontext) {
    this.gruppe.name = 'schaeden'; const h = k.handy;
    this.weit = h ? 55 : 115; this.weitK = 70; this.maxF = h ? 450 : 1800; this.maxK = 2600;
    this.flaechen = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 1, 4), flaechenMaterial(schadenAtlas(h), this.weit), this.maxF);
    this.iFeld = new THREE.InstancedBufferAttribute(new Float32Array(this.maxF * 4), 4); this.iWind = new THREE.InstancedBufferAttribute(new Float32Array(this.maxF), 1);
    this.flaechen.geometry.setAttribute('iFeld', this.iFeld); this.flaechen.geometry.setAttribute('iWind', this.iWind);
    this.flaechen.renderOrder = -1; // vor Glas und Rauch, wie die flachen Spuren der Apokalypse
    this.flaechen.receiveShadow = true; this.flaechen.castShadow = false; this.flaechen.frustumCulled = false; this.gruppe.add(this.flaechen);
    const null0 = new THREE.Matrix4().makeScale(0, 0, 0), weiss = new THREE.Color(1, 1, 1);
    // Instanzfarben gleich beim Anlegen, sonst übersetzt three beim ersten Setzen ein zweites Programm (docs/RAID-UMWELT.md)
    this.flaechen.setMatrixAt(0, null0); this.flaechen.setColorAt(0, weiss); this.flaechen.count = 1;
    if (!h) { // Handy: Klötze wären viele kleine Dinge, die man im kleinen Bild nicht sieht – und keine Schatten (Regel Handy)
      this.kloetze = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), klotzMaterial(this.weitK), this.maxK);
      this.kloetze.setMatrixAt(0, null0); this.kloetze.setColorAt(0, weiss); this.kloetze.count = 1;
      this.kloetze.receiveShadow = true; this.kloetze.castShadow = false; this.kloetze.frustumCulled = false; this.gruppe.add(this.kloetze);
    }
  }

  aktualisieren(b: UmweltBild) {
    this.bilder++; zeit.value = b.zeit; hell.value = 0.16 * (1 - this.k.nacht.value) + 0.004;
    if (Math.hypot(b.kx - this.ax, b.ky - this.ay) > 30) { this.eilig = 240; this.suche = 0; } this.ax = b.kx; this.ay = b.ky;
    if ((this.suche -= b.dt) <= 0) { this.suche = 0.5; this.kachelnSuchen(b.kx, b.ky); }
    const bis = performance.now() + (this.eilig > 0 ? ZEIT_EILIG : ZEIT); if (this.eilig > 0) this.eilig--;
    while (performance.now() < bis) { this.arbeit ??= this.naechste(b.kx, b.ky); if (!this.arbeit) break; if (this.arbeit.next().done) this.arbeit = null; }
    b.kamera.getWorldDirection(this.blick);
    if (this.letzt.distanceTo(b.kamera.position) > 4 || this.blick.dot(this.blickAlt) < 0.95 || this.neu) this.fuellen(b.kamera.position);
  }

  /** Wandnetze der Stadt finden (nur lesen), wie die Apokalypse: einmal ganz durchsuchen, danach nur die Kachelgruppen */
  private kachelnSuchen(x: number, y: number) {
    const wand = (o: THREE.Object3D) => { const m = o as THREE.Mesh; return m.isMesh && !!m.geometry.attributes.fass && !!m.geometry.attributes.stil && Array.isArray(m.material); };
    if (!this.stadt) { let o: THREE.Object3D = this.gruppe; while (o.parent) o = o.parent; o.traverse((q) => { if (!this.stadt && wand(q)) this.stadt = q.parent?.parent ?? null; }); if (!this.stadt) return; }
    for (const g of this.stadt.children) for (const o of g.children) {
      if (!wand(o) || this.kacheln.has(o.uuid)) continue; const m = o as THREE.Mesh, s = m.geometry.boundingSphere; if (!s || Math.hypot(s.center.x - x, -s.center.z - y) - s.radius > this.weit + 60) continue;
      this.kacheln.set(m.uuid, { netz: m, x: s.center.x, y: -s.center.z, r: s.radius, fertig: false, namen: [] });
    }
    for (const [id, k] of this.kacheln) if (!k.netz.parent?.parent || Math.hypot(k.x - x, k.y - y) - k.r > this.weit + 200) { this.kacheln.delete(id); for (const n of k.namen) { this.stuecke.delete(n); this.gesehen.delete(n); } this.offen = this.offen.filter((o) => o.kachel !== k); this.neu = true; }
  }
  private name = (w: Wand) => `${w.x0.toFixed(1)},${w.y0.toFixed(1)},${w.z0.toFixed(1)},${w.nx.toFixed(1)},${w.ny.toFixed(1)},${w.L.toFixed(1)}`;

  /** nahe Kacheln zuerst lesen, dann die nächste offene Wand */
  private naechste(x: number, y: number): Generator<void, void> | null {
    for (const k of this.kacheln.values()) if (!k.fertig && Math.hypot(k.x - x, k.y - y) - k.r < this.weit) return this.kachelLesen(k);
    let best = -1, bd = this.weit + 5; for (let i = 0; i < this.offen.length; i++) { const o = this.offen[i], d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = i; } }
    if (best < 0) return null; const o = this.offen.splice(best, 1)[0];
    return (function* (this: Schaeden) { const s = wandSchaeden(this.k, o.w, o.g, o.st, o.dach, !!this.kloetze); if (s) { this.stuecke.set(this.name(o.w), s); this.neu = true; } yield; }).call(this);
  }
  private *kachelLesen(k: Kachel): Generator<void, void> {
    k.fertig = true;
    const l = yield* waendeSammeln(k.netz.geometry, (x, y) => geschuetzt(x, y) > 0.6), mit: { w: Wand; g: number }[] = [];
    for (const w of l) { if (w.fw || w.foto) continue; mit.push({ w, g: gebaeudeVon(this.k.welt, w) }); if (mit.length % 40 === 0) yield; }
    const giebel = giebelListe(l);
    for (const { w, g } of mit) {
      const name = this.name(w); if (this.gesehen.has(name)) continue; this.gesehen.add(name); k.namen.push(name); // deckungsgleiche Wände benachbarter Kacheln nur einmal
      const x = w.x0 + w.ux * w.L * 0.5, y = w.y0 + w.uy * w.L * 0.5, st = stufe(this.k.welt, g, x, y); if (!st) continue;
      this.offen.push({ w, g, st, dach: w.giebel ? undefined : traufNeigung(w, giebel), x, y, kachel: k });
    }
  }

  /** Instanzen neu schreiben: Nahes zuerst, Stücke hinter der Kamera fallen weg */
  private fuellen(p: THREE.Vector3) {
    this.neu = false; this.letzt.copy(p); const v = this.blickAlt.copy(this.blick);
    const st = [...this.stuecke.values()].map((s) => { const dx = s.x - p.x, dy = s.y - p.y, dz = s.z - p.z, d = Math.hypot(dx, dy, dz); return { s, d: d > s.r + 8 && dx * v.x + dy * v.y + dz * v.z < d * 0.26 - s.r * 1.05 ? 1e9 : Math.max(0, d - s.r) }; })
      .filter((q) => q.d < this.weit).sort((a, b) => a.d - b.d);
    const F = this.flaechen, fm = F.instanceMatrix.array as Float32Array, fc = F.instanceColor!.array as Float32Array, ff = this.iFeld.array as Float32Array, fw = this.iWind.array as Float32Array;
    let nf = 1, nk = 1; const K = this.kloetze;
    for (const { s, d } of st) {
      const a = s.spiegel, n = Math.min(a.n, this.maxF - nf);
      if (n > 0) { fm.set(a.m.subarray(0, n * 16), nf * 16); ff.set(a.f.subarray(0, n * 4), nf * 4); fw.set(a.w.subarray(0, n), nf); fc.set(a.c.subarray(0, n * 3), nf * 3); nf += n; }
      if (K && d < this.weitK) { const c = s.kloetze, m = Math.min(c.n, this.maxK - nk); if (m > 0) { (K.instanceMatrix.array as Float32Array).set(c.m.subarray(0, m * 16), nk * 16); (K.instanceColor!.array as Float32Array).set(c.c.subarray(0, m * 3), nk * 3); nk += m; } }
    }
    F.count = nf; F.instanceMatrix.clearUpdateRanges(); F.instanceMatrix.addUpdateRange(0, nf * 16); F.instanceMatrix.needsUpdate = true;
    for (const [att, g] of [[F.instanceColor!, 3], [this.iFeld, 4], [this.iWind, 1]] as [THREE.InstancedBufferAttribute, number][]) { att.clearUpdateRanges(); att.addUpdateRange(0, nf * g); att.needsUpdate = true; }
    if (K) { K.count = nk; K.instanceMatrix.clearUpdateRanges(); K.instanceMatrix.addUpdateRange(0, nk * 16); K.instanceMatrix.needsUpdate = true; K.instanceColor!.clearUpdateRanges(); K.instanceColor!.addUpdateRange(0, nk * 3); K.instanceColor!.needsUpdate = true; }
  }
}
