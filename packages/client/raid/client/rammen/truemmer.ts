// Straßenmöbel abreißen (22.12.): Laternen, Bänke, Eimer und Fahrradständer stecken fest gebacken in den Wänden der Kachel. Trifft ein
// Wagen eins, wandern genau seine Dreiecke in ein eigenes Netz mit denselben Stoffen, werden verbogen und fliegen als Körper davon.
// Welches Stück fällt, sagt die gemeinsame Rechnung (raid-kern/rammen.ts); der Flug ist nur Bild und darf auf jedem Rechner anders enden.
import * as THREE from 'three';
import { SORTE, type Gegenstand } from '../../../../raid-kern/src/rammen.ts';
import { h2 } from '../umwelt/typen.ts';
import type { Raeder } from '../raeder.ts';

const ZELLE = 16, zelle = (x: number, y: number) => (Math.floor(x / ZELLE) + 4096) * 8192 + Math.floor(y / ZELLE) + 4096;
const G = 9.81;

/** ein loses Teil: Kasten mit Masse, der fällt, rollt und liegen bleibt (three-Koordinaten) */
interface Koerper {
  netz: THREE.Object3D; mitte: THREE.Vector3; ort: THREE.Vector3; dreh: THREE.Quaternion; v: THREE.Vector3; w: THREE.Vector3; halb: THREE.Vector3;
  schlaf: number; alter: number; geo: THREE.BufferGeometry | null; hart: number; stoff: Stoff; sperre: number; i: number;
}
export type Stoff = 'metall' | 'holz' | 'glas';
/** Wagen, der etwas wegstoßen kann (Daten-x/y) */
export interface Stoesser { x: number; y: number; z: number; kurs: number; vx: number; vy: number; hl: number; hb: number }

const q1 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), m1 = new THREE.Matrix4(), EINS = new THREE.Vector3(1, 1, 1);

export class Truemmer {
  readonly gruppe = new THREE.Group();
  /** abgerissen (Index in der Liste) */
  readonly weg = new Set<number>();
  private raster = new Map<number, number[]>();
  private waende = new Map<string, THREE.Mesh>(); // Kachelname → Wandnetz
  private dreiecke = new WeakMap<THREE.Mesh, Map<number, number[]>>(); // je Netz: Gegenstand → Stellen im Index
  private gemerkt = new WeakMap<THREE.Mesh, Map<number, number>>(); // versteckte Indexwerte, fürs Wiederaufstellen
  private koerper: Koerper[] = [];
  /** Ereignis für Ton und Splitter: Stoff, Ort (Daten), Stärke m/s */
  aufschlag: (stoff: Stoff, x: number, y: number, z: number, stark: number) => void = () => {};

  constructor(private liste: readonly Gegenstand[], private hoehe: (x: number, y: number) => number, private raeder: Raeder | null, private wand: (p: { x: number; y: number }, r: number, z: number) => void, private handy = false) {
    this.gruppe.name = 'truemmer';
    liste.forEach((g, i) => { for (const dx of [-1.6, 0, 1.6]) for (const dy of [-1.6, 0, 1.6]) { const k = zelle(g.x + dx, g.y + dy), l = this.raster.get(k); if (!l) this.raster.set(k, [i]); else if (!l.includes(i)) l.push(i); } });
  }

  // ---------- Kacheln ----------
  /** neue Kachel (auch beim Stufenwechsel): was schon abgerissen ist, gleich verstecken */
  kachelNeu(name: string, wand: THREE.Mesh, x0: number, y0: number, seite: number) {
    this.waende.set(name, wand); wand.userData.feld = [x0, y0, seite];
    for (const i of this.weg) { const g = this.liste[i]; if (g.x >= x0 && g.y >= y0 && g.x < x0 + seite && g.y < y0 + seite) this.verstecken(wand, i); }
  }
  kachelWeg(name: string) { this.waende.delete(name); }
  private wandBei(x: number, y: number) { for (const w of this.waende.values()) { const [x0, y0, s] = w.userData.feld as number[]; if (x >= x0 && y >= y0 && x < x0 + s && y < y0 + s) return w; } return undefined; }

  /** einmal je Kachel: jedem Gegenstand seine Dreiecke zuordnen. Nur Möbelstoffe (art über 15), nie Hauswaende */
  private zuordnen(w: THREE.Mesh): Map<number, number[]> {
    let m = this.dreiecke.get(w); if (m) return m; this.dreiecke.set(w, m = new Map());
    const g = w.geometry, pos = g.attributes.position.array as Float32Array, art = g.attributes.art.array as ArrayLike<number>, idx = g.index!.array, n = pos.length / 3, von = new Int32Array(n).fill(-1);
    for (let p = 0; p < n; p++) {
      if (art[p] < 15.5) continue; const x = pos[p * 3], z = pos[p * 3 + 1], y = -pos[p * 3 + 2]; let best = 1e9;
      for (const i of this.raster.get(zelle(x, y)) ?? []) {
        const o = this.liste[i], dx = x - o.x, dy = y - o.y, s = Math.sin(o.kurs), c = Math.cos(o.kurs), hz = z - o.z, rand = o.h > 2 && hz > 1.9 ? 0.95 : 0.13;
        const a = Math.abs(dx * s + dy * c) - o.hl, b = Math.abs(dx * c - dy * s) - o.hb, d = Math.max(a, b); if (d > rand || hz < -0.4 || hz > o.h + 0.7 || d >= best) continue;
        best = d; von[p] = i;
      }
    }
    for (let d = 0; d < idx.length; d += 3) { const i = von[idx[d]]; if (i < 0 || von[idx[d + 1]] !== i || von[idx[d + 2]] !== i) continue; const l = m.get(i); if (l) l.push(d); else m.set(i, [d]); }
    return m;
  }
  /** Netze in der Nähe schon zuordnen, damit der erste Treffer nicht ruckt; höchstens eins je Aufruf */
  vorbereiten(x: number, y: number) { for (const [dx, dy] of [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]]) { const w = this.wandBei(x + dx, y + dy); if (w && !this.dreiecke.has(w)) { this.zuordnen(w); return; } } }

  private verstecken(w: THREE.Mesh, i: number): number[] {
    const l = this.zuordnen(w).get(i) ?? [], idx = w.geometry.index!, a = idx.array as Uint32Array; let m = this.gemerkt.get(w); if (!m) this.gemerkt.set(w, m = new Map());
    for (const d of l) { if (!m.has(d)) for (let k = 0; k < 3; k++) m.set(d + k, a[d + k]); a[d + 1] = a[d + 2] = a[d]; idx.addUpdateRange(d, 3); }
    if (l.length) idx.needsUpdate = true; return l;
  }

  // ---------- Abreißen ----------
  /** Gegenstand i fliegt mit dem Tempo des Wagens davon. vx/vy und Ort des Treffers in Datenkoordinaten; stumm: nur entfernen (Nachzügler) */
  los(i: number, vx: number, vy: number, tx: number, ty: number, stumm = false) {
    const g = this.liste[i]; if (!g || this.weg.has(i)) return; this.weg.add(i);
    const w = this.wandBei(g.x, g.y), raeder = this.raeder?.herausnehmen(g.x, g.y, g.kurs, g.hl + 0.25, g.hb + 0.25) ?? [];
    if (!w) return; const l = this.zuordnen(w).get(i) ?? [], alt = l.flatMap((d) => [0, 1, 2].map((k) => (w.geometry.index!.array as Uint32Array)[d + k]));
    this.verstecken(w, i); if (stumm) return;
    const tempo = Math.hypot(vx, vy), stoff: Stoff = g.sorte === SORTE.BANK || g.sorte === SORTE.KASTEN ? 'holz' : 'metall';
    if (alt.length) {
      const geo = this.herausloesen(w, l, alt), netz = new THREE.Mesh(geo, w.material); netz.castShadow = !this.handy; netz.receiveShadow = !this.handy; netz.matrixAutoUpdate = false;
      geo.computeBoundingBox(); const b = geo.boundingBox!, mitte = b.getCenter(new THREE.Vector3());
      const halb = new THREE.Vector3(g.hb, (b.max.y - b.min.y) / 2, g.hl).max(v1.set(0.06, 0.06, 0.06)); mitte.set(g.x, mitte.y, -g.y);
      this.verbiegen(geo, g, vx, vy, tx, ty, Math.min(1, tempo / 18));
      const k = this.dazu({ netz, mitte, halb, geo, stoff, i, hart: 0.25 }, mitte, q1.setFromAxisAngle(v1.set(0, 1, 0), Math.PI - g.kurs));
      this.anstossen(k, vx, vy, tx, ty, g.z + 0.55, g.h > 2 ? 0.75 : 1.05, i);
    }
    for (const r of raeder) { const k = this.dazu({ netz: r.netz, mitte: new THREE.Vector3(), halb: new THREE.Vector3(0.85, 0.5, 0.12), geo: r.netz.geometry, stoff: 'metall', i: -1, hart: 0.3 }, r.ort, r.dreh); this.anstossen(k, vx * (0.7 + 0.5 * h2(r.nr, 3)), vy * (0.7 + 0.5 * h2(r.nr, 5)), tx, ty, g.z + 0.4, 1.1, r.nr); this.knautschen(r.netz.geometry, vx, vy, Math.min(1, tempo / 20), r.dreh); }
  }

  /** loses Autoteil (Stoßstange, Radkappe, Spiegel) */
  teil(art: 'stange' | 'kappe' | 'spiegel', farbe: THREE.Color, x: number, y: number, z: number, vx: number, vy: number, nr: number) {
    const g = art === 'stange' ? new THREE.BoxGeometry(1.5, 0.17, 0.12, 10, 2, 1) : art === 'kappe' ? new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18, 1) : new THREE.BoxGeometry(0.2, 0.14, 0.1, 3, 3, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i); if (art === 'stange') { p.setZ(i, p.getZ(i) - a * a * 0.16 + Math.sin(a * 5 + nr) * 0.025); p.setY(i, p.getY(i) + Math.sin(a * 3.1 + nr * 2) * 0.03 + (a > 0.35 ? (a - 0.35) * 0.3 : 0)); } else p.setY(i, p.getY(i) + (h2(i + nr, i * 3) - 0.5) * 0.02); }
    g.computeVertexNormals(); const netz = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: art === 'kappe' ? 0x8c8f92 : farbe, roughness: art === 'kappe' ? 0.35 : 0.5, metalness: art === 'kappe' ? 0.8 : 0.1 })); netz.castShadow = !this.handy;
    const k = this.dazu({ netz, mitte: new THREE.Vector3(), halb: art === 'stange' ? new THREE.Vector3(0.75, 0.1, 0.1) : art === 'kappe' ? new THREE.Vector3(0.2, 0.03, 0.2) : new THREE.Vector3(0.1, 0.07, 0.06), geo: g, stoff: art === 'kappe' ? 'metall' : 'holz', i: -1, hart: 0.35 }, v4.set(x, z, -y), q1.setFromAxisAngle(v1.set(0, 1, 0), h2(nr, 9) * 6.28));
    k.v.set(vx + (h2(nr, 1) - 0.5) * 5, 2 + h2(nr, 2) * 3, -vy + (h2(nr, 4) - 0.5) * 5); k.w.set((h2(nr, 5) - 0.5) * 16, (h2(nr, 6) - 0.5) * 16, (h2(nr, 7) - 0.5) * 16);
  }

  /** alles wieder aufstellen (Rundenstart) */
  aufstellen() {
    for (const w of this.waende.values()) { const m = this.gemerkt.get(w); if (!m?.size) continue; const idx = w.geometry.index!; for (const [d, v] of m) { (idx.array as Uint32Array)[d] = v; idx.addUpdateRange(d, 1); } idx.needsUpdate = true; m.clear(); }
    this.weg.clear(); this.raeder?.zurueckstellen(); while (this.koerper.length) this.entfernen(0);
  }

  private herausloesen(w: THREE.Mesh, l: number[], alt: number[]): THREE.BufferGeometry {
    const q = w.geometry, geo = new THREE.BufferGeometry(), n = alt.length; // jede Fläche mit eigenen Ecken: nach dem Verbiegen scharfkantig wie geknicktes Blech
    for (const [name, a] of Object.entries(q.attributes)) { const f = a as THREE.BufferAttribute, s = f.itemSize, z = new (f.array.constructor as Float32ArrayConstructor)(n * s); alt.forEach((i, j) => { for (let k = 0; k < s; k++) z[j * s + k] = f.array[i * s + k]; }); geo.setAttribute(name, new THREE.BufferAttribute(z, s, f.normalized)); }
    // Stoffgruppen wie in der Kachel (Wahrzeichen-Gruppen haben eigene Programme)
    let ab = 0, gr = -1; const mat = (d: number) => q.groups.find((g) => d >= g.start && d < g.start + g.count)?.materialIndex ?? 0;
    l.forEach((d, j) => { const g = mat(d); if (g !== gr) { if (gr >= 0) geo.addGroup(ab, j * 3 - ab, gr); ab = j * 3; gr = g; } }); geo.addGroup(ab, n - ab, gr); return geo;
  }

  /** Pfosten knicken auf Stoßstangenhöhe, Bänke und Eimer knautschen auf der getroffenen Seite */
  private verbiegen(geo: THREE.BufferGeometry, g: Gegenstand, vx: number, vy: number, tx: number, ty: number, stark: number) {
    const p = geo.attributes.position, l = Math.hypot(vx, vy) || 1, dx = vx / l, dz = -vy / l, schlank = g.h > 1 && Math.max(g.hl, g.hb) < 0.35;
    if (schlank) {
      const knick = 0.5 + 0.25 * h2(g.x * 10, g.y * 10), win = 0.35 + 0.75 * stark;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) - g.z; if (y < knick) { const t = Math.max(0, 1 - Math.abs(y - knick) / 0.3); p.setXYZ(i, p.getX(i) - dx * 0.05 * t, p.getY(i), p.getZ(i) - dz * 0.05 * t); continue; }
        // die Trägheit hält die Spitze zurück: über dem Knick neigt er sich dem Wagen entgegen, weiter oben noch einmal
        const h = y - knick, a = win * Math.min(1, h / 0.5) + (h > 1.6 ? 0.28 * stark * Math.min(1, (h - 1.6) / 0.8) : 0), quer = (p.getX(i) - g.x) * dx + (p.getZ(i) + g.y) * dz;
        p.setXYZ(i, p.getX(i) - dx * (Math.sin(a) * h + quer * (1 - Math.cos(a))), g.z + knick + Math.cos(a) * h + Math.sin(a) * quer, p.getZ(i) - dz * (Math.sin(a) * h + quer * (1 - Math.cos(a))));
      }
    } else this.knautschen(geo, vx, vy, stark, null, tx, ty);
    p.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  }
  private knautschen(geo: THREE.BufferGeometry, vx: number, vy: number, stark: number, dreh: THREE.Quaternion | null, tx?: number, ty?: number) {
    const p = geo.attributes.position; geo.computeBoundingBox(); const b = geo.boundingBox!, c = b.getCenter(v1), r = b.getSize(v2).multiplyScalar(0.5), d = v3.set(vx, 0, -vy).normalize(); if (dreh) d.applyQuaternion(q1.copy(dreh).invert());
    const weit = Math.abs(d.x) * r.x + Math.abs(d.y) * r.y + Math.abs(d.z) * r.z || 1, fx = tx ?? c.x, fz = ty === undefined ? c.z : -ty, tief = Math.min(0.55, weit * 0.75) * stark;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = ((x - c.x) * d.x + (y - c.y) * d.y + (z - c.z) * d.z) / weit, nah = dreh ? 1 : Math.exp(-((x - fx) ** 2 + (z - fz) ** 2) * 0.9), n = h2(Math.round(x * 9), Math.round(y * 9 + z * 31)) - 0.5, s = Math.max(0, (1 - t) / 2);
      const k = tief * s * (0.35 + 0.85 * nah), falte = Math.sin(y * 13 + x * 9 + z * 7) * 0.035 * stark;
      p.setXYZ(i, x + d.x * k + n * 0.06 * stark + falte * d.z, y + d.y * k + (Math.sin((x + z) * 3.1) * 0.05 + n * 0.05) * stark - s * nah * 0.12 * stark * Math.sign(y - c.y), z + d.z * k - n * 0.06 * stark - falte * d.x);
    }
    p.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  }

  // ---------- Körper ----------
  private dazu(t: Pick<Koerper, 'netz' | 'mitte' | 'halb' | 'geo' | 'stoff' | 'i' | 'hart'>, ort: THREE.Vector3, dreh: THREE.Quaternion): Koerper {
    if (this.koerper.length >= (this.handy ? 24 : 70)) this.entfernen(0);
    const k: Koerper = { ...t, ort: ort.clone(), dreh: dreh.clone(), v: new THREE.Vector3(), w: new THREE.Vector3(), schlaf: 0, alter: 0, sperre: 0 };
    // aus der Kachel gelöste Netze behalten ihre Weltpunkte: erst zurück um die Mitte und die Ruhelage, dann drehen und setzen
    k.netz.userData.ruhe = t.i >= 0 ? new THREE.Matrix4().makeRotationFromQuaternion(q1.copy(dreh).invert()).multiply(new THREE.Matrix4().makeTranslation(-t.mitte.x, -t.mitte.y, -t.mitte.z)) : null;
    this.gruppe.add(k.netz); this.koerper.push(k); this.setzen(k); return k;
  }
  private setzen(k: Koerper) {
    const r = k.netz.userData.ruhe as THREE.Matrix4 | null; m1.compose(k.ort, k.dreh, EINS); k.netz.matrixAutoUpdate = false; if (r) k.netz.matrix.multiplyMatrices(m1, r); else k.netz.matrix.copy(m1); k.netz.matrixWorldNeedsUpdate = true;
  }
  private entfernen(n: number) { const [k] = this.koerper.splice(n, 1); this.gruppe.remove(k.netz); k.geo?.dispose(); }

  private anstossen(k: Koerper, vx: number, vy: number, tx: number, ty: number, hoch: number, mal: number, nr: number) {
    const t = Math.hypot(vx, vy); k.v.set(vx * mal, 1.2 + Math.min(4.5, t * 0.17) * (0.7 + 0.6 * h2(nr, 8)), -vy * mal);
    // getroffen unterhalb der Mitte: die Füße werden weggerissen, das Teil überschlägt sich zum Wagen hin
    const unter = k.ort.y - hoch; k.w.set((vy * unter) * 0.55 / Math.max(0.5, k.halb.y), 0, (vx * unter) * 0.55 / Math.max(0.5, k.halb.y)).clampLength(0, 7);
    const seite = (tx - k.ort.x) * -vy - (-ty - k.ort.z) * vx; k.w.y += Math.max(-6, Math.min(6, seite * 0.35)) + (h2(nr, 2) - 0.5) * 3; k.schlaf = 0; k.sperre = 0.25;
  }

  get lose() { return this.koerper.length; }
  schritt(dt: number, wagen: readonly Stoesser[]) {
    const n = Math.min(4, Math.max(1, Math.ceil(dt / 0.0125))), h = Math.min(dt, 0.05) / n;
    for (const k of this.koerper) {
      k.alter += dt; k.sperre -= dt;
      // ein Wagen fährt hinein: wieder losschlagen und weiter verbeulen
      for (const a of wagen) {
        const dx = k.ort.x - a.x, dy = -k.ort.z - a.y, t = Math.hypot(a.vx, a.vy); if (Math.abs(dx) > 4 || Math.abs(dy) > 4 || t < 1 || k.sperre > 0 || Math.abs(k.ort.y - a.z) > 2) continue;
        const s = Math.sin(a.kurs), c = Math.cos(a.kurs); if (Math.abs(dx * s + dy * c) > a.hl + 0.35 || Math.abs(dx * c - dy * s) > a.hb + 0.35 || k.v.x * a.vx - k.v.z * a.vy > t * t * 0.8) continue;
        this.anstossen(k, a.vx, a.vy, k.ort.x + (h2(k.i, k.alter * 9) - 0.5), -k.ort.z, a.z + 0.4, 1.05, Math.round(k.alter * 60)); this.aufschlag(k.stoff, k.ort.x, -k.ort.z, k.ort.y, t);
      }
      if (k.schlaf > 0.6) continue;
      for (let i = 0; i < n; i++) this.fallen(k, h);
      this.setzen(k);
    }
  }

  /** ein Rechenschritt: Schwerkraft, dann stützen sich die Ecken des Kastens am Boden ab */
  private fallen(k: Koerper, dt: number) {
    k.v.y -= G * dt; k.ort.addScaledVector(k.v, dt); const w = k.w.length(); if (w > 1e-4) k.dreh.premultiply(q1.setFromAxisAngle(v1.copy(k.w).divideScalar(w), w * dt)).normalize();
    // Hauswaende
    const p = { x: k.ort.x, y: -k.ort.z }; this.wand(p, 0.3, k.ort.y); const wx = p.x - k.ort.x, wy = p.y + k.ort.z, wl = Math.hypot(wx, wy);
    if (wl > 1e-4) { const nx = wx / wl, nz = -wy / wl, vn = k.v.x * nx + k.v.z * nz; k.ort.x = p.x; k.ort.z = -p.y; if (vn < 0) { k.v.x -= 1.3 * vn * nx; k.v.z -= 1.3 * vn * nz; if (vn < -3) this.aufschlag(k.stoff, k.ort.x, -k.ort.z, k.ort.y, -vn); } }
    const H = k.halb, traeg = 3 / (H.x * H.x + H.y * H.y + H.z * H.z + 0.05); let tiefst = 0, kontakt = 0, hart = 0;
    for (let e = 0; e < 8; e++) {
      const r = v1.set(e & 1 ? H.x : -H.x, e & 2 ? H.y : -H.y, e & 4 ? H.z : -H.z).applyQuaternion(k.dreh), boden = this.hoehe(k.ort.x + r.x, -(k.ort.z + r.z)), t = boden - (k.ort.y + r.y); if (t <= 0) continue;
      tiefst = Math.max(tiefst, t); kontakt++;
      const u = v2.crossVectors(k.w, r).add(k.v); // Geschwindigkeit der Ecke
      const rn = r.x * r.x + r.z * r.z, j = u.y < 0 ? (-(1 + (u.y < -1.2 ? k.hart : 0)) * u.y) / (1 + rn * traeg) : 0; if (u.y < hart) hart = u.y;
      const reib = Math.hypot(u.x, u.z), jr = Math.min(0.62 * j + 1.2 * dt, reib / (1 + (r.y * r.y + rn * 0.5) * traeg)), jx = reib > 1e-4 ? (-u.x / reib) * jr : 0, jz = reib > 1e-4 ? (-u.z / reib) * jr : 0;
      k.v.x += jx; k.v.y += j; k.v.z += jz; k.w.addScaledVector(v3.crossVectors(r, v2.set(jx, j, jz)), traeg);
    }
    if (tiefst > 0) { k.ort.y += tiefst * 0.7; if (hart < -2.2 && k.sperre < 0) { k.sperre = 0.12; this.aufschlag(k.stoff, k.ort.x, -k.ort.z, k.ort.y, -hart); } }
    if (kontakt) { const f = Math.exp(-dt * (kontakt > 2 ? 3.2 : 1.1)); k.w.multiplyScalar(f); if (k.v.lengthSq() < 0.05 && k.w.lengthSq() < 0.12 && kontakt > 1) k.schlaf += dt; else k.schlaf = 0; }
    if (k.ort.y < this.hoehe(k.ort.x, -k.ort.z) - 3) k.schlaf = 1;
  }
}
