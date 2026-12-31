// Alle Autos der Stadt zeichnen: autos.glb (aus werkzeug/autos, Headless Blender) laden, linke Hälfte spiegeln, vier Räder setzen und je
// Form und Stufe eine Instanzzeichnung. Stufen: 0 nah (mit Innenraum), 1 mittel, 2 fern (unter 700 Dreiecke, Scheiben dunkel), 3 Efeu für bewachsene Wracks.
// Schatten werfen nur nahe und mittlere Wagen, und zwar beide mit dem mittleren Modell.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FORMEN } from '../../../../raid-kern/src/fahrzeuge.ts';
import { blechStoff, einheit, FELDER, glasStoff, schattenStoff, schilderTextur } from './stoff.ts';

export const SCHRITT = FELDER.length * 4;
interface Masse { zv: number; zh: number; spur: number; rad: number; haube: [number, number]; tuer: [number, number]; klappe: [number, number]; lenkrad: [number, number, number]; licht: [number, number, number]; heck: [number, number, number]; auspuff: [number, number, number]; nr: number; stufe: number }
interface Zeichnung { netze: THREE.Mesh[]; geo: THREE.InstancedBufferGeometry[]; puffer: THREE.InstancedInterleavedBuffer; platz: number; zahl: number; schatten: number }

const feld = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, n: number, Art: typeof Int16Array | typeof Int8Array | typeof Uint8Array) => {
  const roh = (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data : null;
  const q = roh ? roh.array : (a as THREE.BufferAttribute).array, st = roh ? roh.stride : a.itemSize, o = roh ? (a as THREE.InterleavedBufferAttribute).offset : 0, z = new Art(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) z[i * n + k] = q[i * st + o + k];
  return z;
};

/** halbes Netz → ganzer Wagen: spiegeln, Räder und Steine viermal, Drehpunkt je Ecke */
function aufbauen(gs: THREE.BufferGeometry[], m: Masse, skala: number): THREE.InstancedBufferGeometry {
  const pos: number[] = [], nor: number[] = [], dat: number[] = [], pkt: number[] = [], idx: number[] = [];
  for (const g of gs) {
  const P = feld(g.attributes.position, 3, Int16Array), NA = g.attributes.normal, D = feld(g.attributes._daten, 4, Uint8Array), I = g.index!.array, nE = P.length / 3;
  const Nr = NA.array instanceof Int8Array || (NA as THREE.InterleavedBufferAttribute).data?.array instanceof Int8Array ? feld(NA, 3, Int8Array) : feld(NA, 3, Int16Array), nTeil = Nr instanceof Int8Array ? 127 : 32767;
  const teil = (i: number) => D[i * 4 + 1] & 31, einzeln = (i: number) => D[i * 4 + 1] >= 32, s = skala / 32767;
  const zug = (wahl: (t: number, i: number) => boolean, sp: number, nr: number, p: [number, number, number] | ((t: number) => [number, number, number])) => {
    const neu = new Int32Array(nE).fill(-1);
    for (let k = 0; k < I.length; k += 3) {
      if (!wahl(teil(I[k]), I[k])) continue;
      for (const j of sp > 0 ? [0, 1, 2] : [0, 2, 1]) {
        const i = I[k + j]; let n = neu[i];
        if (n < 0) { neu[i] = n = pos.length / 3; const t = teil(i), q = typeof p === 'function' ? p(t) : p; pos.push(P[i * 3] * s * sp, P[i * 3 + 1] * s, P[i * 3 + 2] * s); nor.push(Nr[i * 3] / nTeil * sp, Nr[i * 3 + 1] / nTeil, Nr[i * 3 + 2] / nTeil); dat.push(D[i * 4], t, D[i * 4 + 2], nr); pkt.push(...q); }
        idx.push(n);
      }
    }
  };
  const drehpunkt = (t: number, sp: number): [number, number, number] => t === 9 ? [0, ...m.haube] : t === 10 ? [m.tuer[0] * sp, 0, m.tuer[1]] : t === 13 ? [0, ...m.klappe] : [0, 0, 0];
  if (m.stufe === 3) { for (const nr of [0, 1]) zug((_t, i) => D[i * 4 + 3] === nr, 1, nr, (t) => drehpunkt(t, nr ? -1 : 1)); }
  const aufbau = (t: number) => m.stufe < 3 && (t === 0 || t === 9 || t === 10 || t === 13), dreh = (sp: number) => (t: number) => drehpunkt(t, sp);
  zug((t) => aufbau(t), 1, 0, dreh(1)); zug((t, i) => aufbau(t) && !einzeln(i), -1, 1, dreh(-1)); zug((t) => t === 12, 1, 0, m.lenkrad);
  for (let nr = 0; nr < 4; nr++) { const sp = nr % 2 ? -1 : 1; zug((t) => t === 1 || t === 5 || t === 14, sp, nr, [sp * m.spur / 2, m.rad, nr < 2 ? m.zv : m.zh]); }
  }
  const a = new THREE.InstancedBufferGeometry();
  a.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); a.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor.map((v) => Math.round(v * 127))), 3, true));
  a.setAttribute('_daten', new THREE.BufferAttribute(new Uint8Array(dat), 4)); a.setAttribute('punkt', new THREE.Float32BufferAttribute(pkt, 3));
  a.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1)); a.instanceCount = 0;
  return a;
}

export class Flotte {
  readonly gruppe = new THREE.Group();
  readonly masse: Masse[] = [];
  /** Netze der Mittelstufe zum Treffen (Einschusslöcher); die Fernstufe liegt bis zu 3 cm daneben */
  readonly treffNetz: THREE.Mesh[] = [];
  bereit = false;
  kamera: THREE.Camera | null = null;
  private z: Zeichnung[][] = FORMEN.map(() => []);
  private blech: THREE.Material; private glas: THREE.Material; private tiefe: THREE.Material;

  constructor(private handy: boolean, fertig: () => void) {
    this.blech = blechStoff(handy); this.glas = glasStoff(); this.tiefe = schattenStoff(); einheit.uSchilder.value = schilderTextur();
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('modelle/autos.glb').then(async (g) => {
      for (const kn of [...g.scene.children]) {
        const m = kn.userData as Masse, teile: THREE.Mesh[] = []; kn.traverse((o) => { if ((o as THREE.Mesh).isMesh) teile.push(o as THREE.Mesh); });
        this.anlegen(m, teile, kn.scale.x);
        if (m.stufe === 0) await new Promise((r) => setTimeout(r)); // aufteilen, sonst ruckt das Laden
      }
      this.bereit = true; fertig();
    }).catch((e) => console.error('autos.glb', e));
  }

  private anlegen(m: Masse, teile: THREE.Mesh[], skala: number) {
    const platz = m.stufe === 0 || m.stufe === 3 ? 24 : m.stufe === 1 ? 64 : 160, puffer = new THREE.InstancedInterleavedBuffer(new Float32Array(platz * SCHRITT), SCHRITT, 1); puffer.setUsage(THREE.DynamicDrawUsage);
    const z: Zeichnung = { netze: [], geo: [], puffer, platz, zahl: 0, schatten: 0 }; if (m.stufe < 3) this.masse[m.nr] = m;
    const istGlas = (t: THREE.Mesh) => (t.material as THREE.Material).name === 'Scheibe';
    if (m.stufe === 1) teile.sort((a, b) => +istGlas(a) - +istGlas(b)); // Mittelstufe: Scheiben undurchsichtig im selben Netz, spart je Form einen Aufruf
    for (const t of m.stufe === 1 ? teile.slice(0, 1) : teile) {
      const glas = istGlas(t), a = aufbauen(m.stufe === 1 ? teile.map((q) => q.geometry) : [t.geometry], m, skala);
      FELDER.forEach((n, i) => a.setAttribute(n, new THREE.InterleavedBufferAttribute(puffer, 4, i * 4)));
      const o = new THREE.Mesh(a, glas ? this.glas : this.blech); o.frustumCulled = false; o.name = `${FORMEN[m.nr].name}_${m.stufe}${glas ? '_glas' : ''}`; o.renderOrder = glas ? 1 : 0;
      o.onBeforeRender = (_r, szene, kam) => { if (kam instanceof THREE.PerspectiveCamera) this.kamera = kam; const nur = !!(szene as THREE.Scene).overrideMaterial; einheit.uNormalen.value = nur ? 1 : 0; a.instanceCount = nur && (glas || m.stufe >= 1) ? 0 : z.zahl; };
      if (!glas) {
        o.receiveShadow = !this.handy;
        if (m.stufe === 1 && !this.handy) { o.castShadow = true; o.customDepthMaterial = this.tiefe; o.onBeforeShadow = () => { a.instanceCount = z.schatten; }; o.onAfterShadow = () => { a.instanceCount = z.zahl; }; }
      }
      z.netze.push(o); z.geo.push(a); this.gruppe.add(o);
      if (m.stufe === 1 && !glas) { const t = new THREE.BufferGeometry(); t.setAttribute('position', a.attributes.position); t.setIndex(a.index); this.treffNetz[m.nr] = new THREE.Mesh(t, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); }
    }
    this.z[m.nr][m.stufe] = z;
  }

  /** neue Bildliste: leeren, dann je Wagen eintragen, dann abschließen */
  leeren() { for (const f of this.z) for (const z of f) if (z) z.zahl = z.schatten = 0; }
  private rest: [number, Float32Array][] = [];
  dazu(form: number, stufe: number, werte: Float32Array) {
    const z = this.z[form]?.[stufe]; if (!z || z.zahl >= z.platz) return;
    (z.puffer.array as Float32Array).set(werte, z.zahl++ * SCHRITT);
    if (stufe === 0 && !this.handy) this.rest.push([form, werte.slice()]);
  }
  abschliessen() {
    // nahe Wagen hinten an die mittlere Liste hängen: nur der Schatten zeichnet sie dort
    for (const f of this.z) for (const z of f) if (z) z.schatten = z.zahl;
    for (const [form, w] of this.rest) { const z = this.z[form]?.[1]; if (z && z.schatten < z.platz) (z.puffer.array as Float32Array).set(w, z.schatten++ * SCHRITT); }
    this.rest.length = 0;
    for (const f of this.z) for (const z of f) if (z) {
      const n = Math.max(z.zahl, z.schatten); for (const g of z.geo) g.instanceCount = z.zahl; for (const o of z.netze) o.visible = n > 0;
      if (n) { z.puffer.clearUpdateRanges(); z.puffer.addUpdateRange(0, n * SCHRITT); z.puffer.needsUpdate = true; }
    }
  }
  zaehlen() { return this.z.flatMap((f, i) => f.map((z, s) => `${i}/${s}:${z.zahl}`)).join(' '); }
}
