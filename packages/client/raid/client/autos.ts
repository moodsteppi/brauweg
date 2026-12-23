// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/autos.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Autos zeichnen (22.12. neu): alle Wagen der Stadt, geparkt, gefahren oder kaputt. Modelle aus autobild/flotte.ts (Headless Blender),
// Stoffe aus stoff.ts, Rauch/Feuer/Funken aus schwaden.ts. Fremde Wagen werden wie die anderen Spieler mit 110 ms Verzug zwischen zwei
// Ständen geglättet; den eigenen (am Steuer) zeichnet haupt.ts aus der Vorhersage.
// Diese Datei gehört seit dem 22.12. ins Repo (nicht mehr aus der Werkstatt übernehmen).
import * as THREE from 'three';
import { FORMEN, FZ, sitzPunkt, type FahrzeugZeile } from '../../../raid-kern/src/fahrzeuge.ts';
import { befall } from './umwelt/befall.ts';
import { h2 } from './umwelt/typen.ts';
import { Flotte, SCHRITT } from './autobild/flotte.ts';
import { LACK } from './autobild/lack.ts';
import { Lichtschein } from './autobild/lichtschein.ts';
import { rammSchaden, schadenVon, type Schaden } from './autobild/schaden.ts';
import { ART, Schwaden } from './autobild/schwaden.ts';
import { Spuren } from './autobild/spuren.ts';
import { einheit } from './autobild/stoff.ts';

const VERZUG = 110;
export interface Lage { x: number; y: number; z: number; kurs: number }
/** der selbst gefahrene Wagen aus der Vorhersage (lenk −1…1 rechts +, boost 0–1, Vorrat 0–1) */
export interface Eigen extends Lage { id: number; tempo?: number; quer?: number; boost?: number; lenk?: number; vorrat?: number }

/** was sich an einem Wagen gerade bewegt (nur gefahrene) */
interface Fahrt { v: number; a: number; kurs: number; dreh: number; rad: number; lenk: number; nick: number; nickV: number; wank: number; wankV: number; hub: number; hubV: number; weg: number; boost: number; bremst: number; takt: number }
interface Fest { schaden: Schaden; dellen: number; zustand: number; werte: Float32Array; form: number; farbe: number; samen: number; neig: THREE.Quaternion | null; kurs: number; x: number; y: number }

const lochStrahl = new THREE.Raycaster(), lochGeo = new THREE.PlaneGeometry(1, 1), qYaw = new THREE.Quaternion(), qNeig = new THREE.Quaternion(), qHopp = new THREE.Quaternion(), eul = new THREE.Euler(), oben = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), LOECHER = 120;

export class Autos {
  readonly gruppe = new THREE.Group();
  /** je gemeldetem Wagen die letzten Stände; geparkte stehen nur in `zeilen` */
  private verlauf = new Map<number, { zeit: number; r: FahrzeugZeile }[]>();
  private gezeichnet = new Map<number, Lage>();
  /** Teilnehmer-Id → [Fahrzeug-Id, Platz] aus dem letzten Stand */
  readonly sitzt = new Map<number, [number, number]>();
  /** letzte Zeilen nach Id */
  readonly zeilen = new Map<number, FahrzeugZeile>();
  /** ab hier (m) die Fernstufe; Proben stellen den Wert um */
  fernAb: number;
  /** Geländehöhe (Daten-x/y): dann stehen die Wagen auf schrägen Straßen schräg */
  hoehe?: (x: number, y: number) => number;

  readonly flotte: Flotte;
  readonly schwaden: Schwaden;
  private spuren = new Spuren(); private schein = new Lichtschein();
  private fest = new Map<number, Fest>(); private fahrt = new Map<number, Fahrt>(); private hopp = new Map<number, number>(); private qualmTakt = new Map<number, number>();
  private nahAb = 9; private nahe = 0;
  private werte = new Float32Array(SCHRITT); private sonne: THREE.DirectionalLight | null = null;
  private loecher: THREE.InstancedMesh | null = null; private lochVon: { id: number; m: THREE.Matrix4 }[] = []; private lochNr = 0;

  /** handy: ohne Schatten und nur bis 120 m; nacht: Nachtanteil der Stadt (0..1) für die Lichter */
  constructor(private handy = false, private nacht: { value: number } = { value: 0 }) {
    this.fernAb = handy ? 26 : 55; this.gruppe.name = 'autos'; this.gruppe.userData.autos = this; // Proben greifen darüber zu
    this.flotte = new Flotte(handy, () => {}); this.schwaden = new Schwaden(handy);
    this.gruppe.add(this.flotte.gruppe, this.schwaden.netz, this.spuren.netz, this.schein.netz);
  }

  /** Explosion am Wagen (Ereignis 'bumm'): Hüpfer starten */
  bumm(id: number) { this.hopp.set(id, 0); }

  /** erster Aufruf mit allen Wagen der Stadt, danach nur noch die, die sich vom Anfang unterscheiden */
  stand(f: FahrzeugZeile[] | undefined, zeit: number) {
    if (!f) return;
    this.sitzt.clear();
    const alle = this.zeilen.size === 0;
    for (const r of f) {
      this.zeilen.set(r[0], r);
      for (let p = 0; p < FZ.SITZE; p++) if (r[8 + p] >= 0) this.sitzt.set(r[8 + p], [r[0], p]);
      if (alle) { this.gezeichnet.set(r[0], { x: r[1], y: r[2], z: r[3], kurs: r[4] }); continue; }
      let v = this.verlauf.get(r[0]); if (!v) this.verlauf.set(r[0], v = []);
      v.push({ zeit, r }); if (v.length > 24) v.shift();
    }
  }

  /** gezeichnete Lage eines Wagens (Figuren darin, Kamera der Mitfahrer) */
  lage(id: number): Lage | undefined { return this.gezeichnet.get(id); }

  /** Sitz in Weltkoordinaten (Daten-x/y) für eine Figur im Wagen */
  sitzLage(id: number): Lage | undefined {
    const s = this.sitzt.get(id); if (!s) return undefined;
    const l = this.gezeichnet.get(s[0]); if (!l) return undefined;
    return { ...sitzPunkt({ ...l, form: this.zeilen.get(s[0])?.[6] }, s[1]), z: l.z, kurs: l.kurs };
  }

  /** Bodenhöhe des Wagens am Punkt (näher als r), sonst null */
  wagenZ(x: number, y: number, r: number): number | null {
    for (const l of this.gezeichnet.values()) if (Math.abs(l.x - x) < r && Math.hypot(l.x - x, l.y - y) < r) return l.z;
    return null;
  }

  /** steht ein Wagen (gezeichnete Lage) näher als r am Punkt? – Einschlag als Metall */
  naheWagen(x: number, y: number, z: number, r: number): boolean {
    for (const l of this.gezeichnet.values()) if (Math.abs(l.x - x) < r && Math.abs(l.y - y) < r && Math.abs(l.z + 0.8 - z) < 1.6 && Math.hypot(l.x - x, l.y - y) < r) return true;
    return false;
  }

  /** Einschussloch im Blech: Strahl vom Schützen gegen die Hülle des nahen Wagens; das Loch merkt sich seinen Wagen und fährt mit.
   *  Datenkoordinaten. true, wenn ein Wagen getroffen wurde */
  einschuss(von: [number, number, number], bis: [number, number, number], mat: THREE.Material, gross = 1): boolean {
    const a = new THREE.Vector3(von[0], von[2], -von[1]), r = new THREE.Vector3(bis[0], bis[2], -bis[1]).sub(a), len = r.length();
    if (len < 0.01) return false;
    for (const [id, l] of this.gezeichnet) {
      if (Math.abs(l.x - bis[0]) > 3.5 || Math.hypot(l.x - bis[0], l.y - bis[1]) > 3.5) continue;
      const netz = this.flotte.treffNetz[this.zeilen.get(id)?.[6] ?? 0]; if (!netz) continue;
      const welt = new THREE.Matrix4().compose(new THREE.Vector3(l.x, l.z, -l.y), new THREE.Quaternion().setFromAxisAngle(oben, Math.PI - l.kurs), new THREE.Vector3(1, 1, 1)), inv = welt.clone().invert();
      lochStrahl.set(a.clone().applyMatrix4(inv), r.clone().divideScalar(len).transformDirection(inv)); lochStrahl.far = len + 0.8;
      netz.matrixWorld.identity(); const hit = lochStrahl.intersectObject(netz, false)[0]; if (!hit?.face) continue;
      const n = hit.face.normal.clone(); if (n.dot(lochStrahl.ray.direction) > 0) n.negate();
      if (!this.loecher) { this.loecher = new THREE.InstancedMesh(lochGeo, mat, LOECHER); this.loecher.count = 0; this.loecher.frustumCulled = false; this.loecher.renderOrder = 1; this.gruppe.add(this.loecher); }
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * Math.PI * 2)), s = (0.08 + Math.random() * 0.03) * gross;
      this.lochVon[this.lochNr++ % LOECHER] = { id, m: new THREE.Matrix4().compose(hit.point.addScaledVector(n, 0.012), q, new THREE.Vector3(s, s, 1)) };
      // Funken vom Blech weg
      const p = v3.set(bis[0], bis[2], -bis[1]), nw = n.clone().transformDirection(welt); for (let i = 0; i < 5; i++) this.schwaden.dazu(ART.FUNKE, p.x, p.y, p.z, nw.x * 3 + (Math.random() - 0.5) * 4, nw.y * 3 + Math.random() * 3, nw.z * 3 + (Math.random() - 0.5) * 4, 0.25 + Math.random() * 0.25, 0.022, 0.01, 1, 0.62, 0.25, 0.8, l.z);
      return true;
    }
    return false;
  }

  /** nächster fahrbarer Wagen zu Fuß (HUD-Hinweis): Abstand und freier Platz (−1 voll); Wracks bieten keinen Platz an */
  naechstes(x: number, y: number, z: number): { id: number; d: number; platz: number } | null {
    let best: { id: number; d: number; platz: number } | null = null;
    for (const r of this.zeilen.values()) {
      if (Math.abs(r[1] - x) > FZ.REICHWEITE || r[12] >= 3) continue;
      const d = Math.hypot(r[1] - x, r[2] - y);
      if (d < FZ.REICHWEITE && Math.abs(r[3] - z) < 2 && (!best || d < best.d)) best = { id: r[0], d, platz: [r[8], r[9], r[10], r[11]].indexOf(-1) };
    }
    return best;
  }

  /** feste Werte eines Wagens (Farbe, Schaden, Neigung der Straße); neu, wenn sich Zustand oder Platz ändern */
  private festVon(r: FahrzeugZeile, l: Lage): Fest {
    let f = this.fest.get(r[0]);
    if (!f || f.dellen !== r[16] || f.zustand !== r[12] || f.form !== r[6] || f.farbe !== r[7]) {
      const m = FORMEN[r[6]] ?? FORMEN[0], s = rammSchaden(schadenVon(r[0], r[12], r[12] === 4 || !f ? befall(l.x, l.y) : 0), r[16], r[17], r[0]), w = new Float32Array(SCHRITT), c = LACK[r[7]] ?? LACK[0], samen = h2(r[0] * 13 + 5, r[0] + 77);
      w.set([c[0], c[1], c[2], c[3], s.schmutz, s.rost, s.moos, s.kohle, 0, 0, 0, samen, 0, h2(r[0], 3) * 6.28, 0, 0, s.tuer, s.haube, s.fehlt + s.platt * 16 + s.glas * 256, s.delle, 0, 0, 0, r[6] === 4 ? 0 : s.klappe, r[16] % 64, Math.floor(r[16] / 64) % 64, Math.floor(r[16] / 4096) % 64, Math.floor(r[16] / 262144) % 64, m.breit / 2, m.lang / 2, m.hoch, 0], 8);
      // platte Reifen: der Aufbau hängt auf dieser Ecke
      const p = [0, 1, 2, 3].map((i) => (s.platt >> i) & 1 && !((s.fehlt >> i) & 1) ? 0.055 : 0); w[28] = (p[0] + p[1] - p[2] - p[3]) / 2 / 2.7; w[29] = (p[1] + p[3] - p[0] - p[2]) / 2 / 1.55; w[30] = -(p[0] + p[1] + p[2] + p[3]) / 4;
      this.fest.set(r[0], f = { schaden: s, dellen: r[16], zustand: r[12], werte: w, form: r[6], farbe: r[7], samen, neig: null, kurs: 0, x: 1e9, y: 0 });
    }
    if (Math.abs(f.x - l.x) + Math.abs(f.y - l.y) > 0.05 || f.kurs !== l.kurs) {
      f.x = l.x; f.y = l.y; f.kurs = l.kurs; qYaw.setFromAxisAngle(oben, Math.PI - l.kurs); f.neig ??= new THREE.Quaternion(); f.neig.copy(qYaw);
      if (this.hoehe) { const h = this.hoehe, nx = Math.sin(l.kurs), ny = Math.cos(l.kurs), vorn = h(l.x + nx * 1.35, l.y + ny * 1.35) - h(l.x - nx * 1.35, l.y - ny * 1.35), links = h(l.x - ny * 0.78, l.y + nx * 0.78) - h(l.x + ny * 0.78, l.y - nx * 0.78);
        if (Math.abs(vorn) < 1 && Math.abs(links) < 0.6) f.neig.multiply(qNeig.setFromEuler(eul.set(-Math.atan2(vorn, 2.7), 0, Math.atan2(links, 1.56)))); }
      f.neig.toArray(f.werte, 4);
    }
    return f;
  }

  /** eigen: der Wagen, den man selbst fährt, mit vorhergesagter Lage */
  zeichnen(dt: number, eigen?: Eigen, um?: { x: number; y: number }, gestossen?: Map<number, Lage & { vx: number; vy: number }>) {
    if (this.zeilen.size === 0) return;
    const jetzt = performance.now(), ziel = jetzt - VERZUG, weit = this.handy ? 120 : 260, n = Math.min(1, Math.max(0, (this.nacht.value - 0.15) / 0.5));
    einheit.uZeit.value = (jetzt / 1000) % 1000; einheit.uTag.value = 1 - 0.985 * Math.min(1, this.nacht.value * 1.05);
    if (!this.sonne) { let o: THREE.Object3D = this.gruppe; while (o.parent) o = o.parent; o.traverse((x) => { if (!this.sonne && (x as THREE.DirectionalLight).isDirectionalLight) this.sonne = x as THREE.DirectionalLight; }); }
    if (this.sonne) einheit.uSonne.value.copy(this.sonne.position).sub(this.sonne.target.position).normalize();
    // Lagen: gemeldete Wagen glätten, geparkte stehen
    for (const [id, v] of this.verlauf) {
      const rn = this.zeilen.get(id)!;
      if (eigen && eigen.id === id) { this.lageSetzen(id, eigen.x, eigen.y, eigen.z, eigen.kurs); continue; }
      let a = v[0], b = v[v.length - 1];
      for (let i = v.length - 2; i >= 0; i--) if (v[i].zeit <= ziel) { a = v[i]; b = v[i + 1]; break; }
      const t = b.zeit > a.zeit ? Math.min(1, Math.max(0, (ziel - a.zeit) / (b.zeit - a.zeit))) : 1, dk = Math.atan2(Math.sin(b.r[4] - a.r[4]), Math.cos(b.r[4] - a.r[4]));
      if (gestossen?.has(id)) continue;
      this.gleiten(id, a.r[1] + (b.r[1] - a.r[1]) * t, a.r[2] + (b.r[2] - a.r[2]) * t, a.r[3] + (b.r[3] - a.r[3]) * t, a.r[4] + dk * t, dt);
      if (rn[8] < 0 && Math.abs(rn[5]) < 0.05 && this.fahrt.has(id) && Math.abs(this.fahrt.get(id)!.v) < 0.05 && Math.abs(this.fahrt.get(id)!.nick) < 1e-3) this.fahrt.delete(id);
    }
    if (eigen && !this.verlauf.has(eigen.id)) this.lageSetzen(eigen.id, eigen.x, eigen.y, eigen.z, eigen.kurs);
    if (gestossen) for (const [id, q] of gestossen) { const l = this.gezeichnet.get(id); if (l) { l.x += q.vx * dt; l.y += q.vy * dt; } this.versatz.set(id, l ? { x: l.x - q.x, y: l.y - q.y, k: Math.atan2(Math.sin(l.kurs - q.kurs), Math.cos(l.kurs - q.kurs)) } : { x: 0, y: 0, k: 0 }); this.gleiten(id, q.x, q.y, q.z, q.kurs, dt); this.versatz.set(id, { x: 0, y: 0, k: 0 }); this.frisch.delete(id); }
    // Kamera vom letzten Bild: was sicher außerhalb liegt, gar nicht erst eintragen
    const kam = this.flotte.kamera as THREE.PerspectiveCamera | null; let kx = um?.x ?? 0, ky = um?.y ?? 0, bx = 0, by = 0, cosW = -2, zoom = 1;
    if (kam?.isPerspectiveCamera) { const e = kam.matrixWorld.elements; kx = e[12]; ky = -e[14]; const l = Math.hypot(e[8], e[10]) || 1; bx = -e[8] / l; by = e[10] / l; const th = Math.tan(kam.fov * Math.PI / 360); zoom = Math.min(1, th / 0.62); cosW = l < 0.45 ? -2 : Math.cos(Math.min(3, Math.atan(th * kam.aspect) / Math.max(0.5, l) + 0.3)); }
    // stehen viele Wagen dicht (Parkplatz), rückt die Nahstufe an den Betrachter heran, damit höchstens etwa vier voll gezeichnet werden
    const w = this.werte, voll = this.handy ? 2 : 4; this.nahAb = Math.min(this.handy ? 9 : 18, Math.max(this.handy ? 5 : 8, this.nahAb + (this.nahe > voll ? -0.4 : this.nahe < voll ? 0.1 : 0))); const nahAb = this.nahAb; this.nahe = 0;
    this.flotte.leeren(); this.schein.leeren();
    for (const [id, l] of this.gezeichnet) {
      const dx = l.x - kx, dy = l.y - ky, d = Math.hypot(dx, dy); if (d > weit) continue;
      const r = this.zeilen.get(id)!, z = r[12] ?? 0, faehrt = r[8] >= 0 || (eigen?.id === id), sicht = d < 14 || (dx * bx + dy * by) / d > cosW;
      const f = this.festVon(r, l), ma = this.flotte.masse[r[6]];
      let fa = this.fahrt.get(id); if (faehrt || fa || (this.verlauf.has(id) && Math.abs(r[5]) > 0.1)) fa = this.fahren(id, r, l, dt, eigen?.id === id ? eigen : undefined, d);
      if (d < 90 && z >= 1 && z <= 3) this.brennen(id, l, z, dt, r[6]);
      const schatten = d < 30; if (!sicht && !schatten) continue;
      w.set(f.werte); w[0] = l.x; w[1] = l.z; w[2] = -l.y;
      const h = this.hopp.get(id);
      if (h !== undefined) { // Hüpfer nach der Explosion: 1,1 s, bis 1,6 m hoch, kippt und dreht sich, landet wieder
        const t = Math.min(1, h / 1.1); w[1] += Math.sin(t * Math.PI) * 1.6; qHopp.fromArray(w, 4).multiply(qNeig.setFromEuler(eul.set(Math.sin(t * Math.PI * 2) * 0.25, 0, Math.sin(t * Math.PI) * 0.7))).toArray(w, 4);
        if (h + dt > 1.1) this.hopp.delete(id); else this.hopp.set(id, h + dt);
      }
      let licht = 0, bremse = 0;
      if (faehrt && z < 3) { licht = n; w[17] = 1; bremse = fa && (fa.bremst > 0.3) ? 1 : 0; }
      w[16] = licht; w[18] = bremse;
      if (fa) { w[20] = fa.lenk; w[21] += fa.rad; w[28] += fa.nick; w[29] += fa.wank; w[30] += fa.hub; }
      const dz = d * zoom, besetzt = r[8] >= 0 || r[9] >= 0 || r[10] >= 0 || r[11] >= 0;
      if (dz < nahAb) this.nahe++;
      this.flotte.dazu(r[6], dz < nahAb || (besetzt && dz < (this.handy ? 25 : 60)) ? 0 : dz < this.fernAb ? 1 : 2, w);
      if (z === 4 && f.schaden.moos > 0.38 && dz < (this.handy ? 14 : 42)) this.flotte.dazu(r[6], 3, w);
      if (ma && (d < 45 || licht > 0)) this.schein.dazu(w, ma.licht, licht, ma.heck, Math.max(licht * 0.4, bremse * (0.35 + 0.65 * n)), FORMEN[r[6]].breit, FORMEN[r[6]].lang, h === undefined ? 0.62 : 0);
    }
    this.flotte.abschliessen(); this.schein.abschliessen(); this.schwaden.schritt(Math.min(dt, 0.05)); this.spuren.fertig(); this.loecherSetzen();
  }
  /** Abstand zwischen gezeichneter und gemeldeter Lage, klingt ab: selbst gestoßene Wagen (Vorhersage) gehen so ohne Sprung in die gemeldete über */
  private versatz = new Map<number, { x: number; y: number; k: number }>();
  private gleiten(id: number, x: number, y: number, z: number, kurs: number, dt: number) {
    const v = this.versatz.get(id); if (!v) { this.lageSetzen(id, x, y, z, kurs); return; }
    const l = this.gezeichnet.get(id); if (l && !this.frisch.has(id)) { const w = Math.hypot(l.x - x, l.y - y); if (w < 6) { v.x = l.x - x; v.y = l.y - y; v.k = Math.atan2(Math.sin(l.kurs - kurs), Math.cos(l.kurs - kurs)); } this.frisch.add(id); }
    const f = Math.exp(-dt * 14); v.x *= f; v.y *= f; v.k *= f; if (Math.abs(v.x) + Math.abs(v.y) < 0.004 && Math.abs(v.k) < 0.002) { this.versatz.delete(id); this.frisch.delete(id); }
    this.lageSetzen(id, x + v.x, y + v.y, z, kurs + v.k);
  }
  private frisch = new Set<number>();
  private lageSetzen(id: number, x: number, y: number, z: number, kurs: number) { const l = this.gezeichnet.get(id); if (l) { l.x = x; l.y = y; l.z = z; l.kurs = kurs; } else this.gezeichnet.set(id, { x, y, z, kurs }); }

  /** Räder, Federung, Reifenrauch, Staubfahne, Auspuff und Funken eines gefahrenen Wagens */
  private fahren(id: number, r: FahrzeugZeile, l: Lage, dt: number, eigen: Eigen | undefined, d: number): Fahrt {
    let f = this.fahrt.get(id); const v = eigen?.tempo ?? r[5], boost = eigen?.boost ?? r[13] ?? 0, lenk = eigen?.lenk ?? r[14] ?? 0;
    if (!f) this.fahrt.set(id, f = { v, a: 0, kurs: l.kurs, dreh: 0, rad: 0, lenk: 0, nick: 0, nickV: 0, wank: 0, wankV: 0, hub: 0, hubV: 0, weg: 0, boost: 0, bremst: 0, takt: 0 });
    if (dt <= 0) return f;
    const t = Math.min(dt, 0.05), roh = (v - f.v) / dt, g = Math.min(1, dt * 9), ruck = Math.abs(v) < Math.abs(f.v) - 4 && Math.abs(roh) > 45 ? Math.abs(f.v) - Math.abs(v) : 0;
    f.a += (Math.max(-26, Math.min(26, roh)) - f.a) * g; const dk = Math.atan2(Math.sin(l.kurs - f.kurs), Math.cos(l.kurs - f.kurs)); f.dreh += (Math.max(-4, Math.min(4, dk / dt)) - f.dreh) * g; f.kurs = l.kurs; const zuendet = boost > 0 && f.boost <= 0; f.boost = boost;
    const form = FORMEN[r[6]] ?? FORMEN[0], ma = this.flotte.masse[r[6]], seitlich = eigen?.quer ?? r[21] ?? 0, winkel = Math.abs(seitlich) > 0.4 && v > 0 ? Math.atan2(-seitlich, v) : 0, quer = v * f.dreh + ((r[18] ?? 0) * Math.cos(l.kurs) - (r[19] ?? 0) * Math.sin(l.kurs)) * 1.6, brems = Math.abs(v) > 0.5 && roh * Math.sign(v) < -6 ? 1 : 0; f.bremst += (brems - f.bremst) * Math.min(1, dt * 14);
    f.v = v; f.rad = (f.rad + v * dt / form.rad) % (Math.PI * 2000); f.lenk += (Math.max(-0.62, Math.min(0.62, -lenk * 0.52 / (1 + Math.abs(v) / 20) + winkel * 0.9)) - f.lenk) /* im Drift zeigen die Vorderräder dorthin, wohin er rutscht */ * Math.min(1, dt * 11);
    // Federung: Gas hebt den Bug, Bremsen drückt ihn, in der Kurve hängt er nach außen; auf der Straße leichtes Zittern
    const zielN = -Math.max(-20, Math.min(24, f.a)) * 0.0032 - (boost > 0.62 ? 0.02 : 0), zielW = -Math.max(-18, Math.min(18, quer)) * 0.0052;
    f.nickV += ((zielN - f.nick) * 130 - f.nickV * 13) * t; f.nick += f.nickV * t; f.wankV += ((zielW - f.wank) * 110 - f.wankV * 12) * t; f.wank += f.wankV * t;
    f.hubV += ((Math.random() - 0.5) * Math.min(1, Math.abs(v) / 20) * 9 - f.hub * 190 - f.hubV * 15) * t; f.hub += f.hubV * t;
    if (d > 110 || !ma) return f;
    // ---- Rauch und Staub (three-Koordinaten: nx/nz = Fahrtrichtung, lx/lz = links)
    const nx = Math.sin(l.kurs), nz = -Math.cos(l.kurs), lx = nz, lz = -nx, spar = this.handy ? 0.4 : 1, s = this.schwaden, ort = (x: number, y: number, z: number) => v3.set(l.x + lx * x + nx * z, l.z + y, -l.y + lz * x + nz * z), z3 = () => Math.random() - 0.5;
    const start = r[8] >= 0 && Math.abs(v) < 11 && f.a > 4.5 ? Math.min(1, (f.a - 4) / 5) : 0, kick = boost > 0.62 ? (boost - 0.6) / 0.4 : 0, rutsch = Math.min(1, Math.max(0, (Math.abs(quer) - 11) / 14)), brem = f.a * Math.sign(v) < -13 && Math.abs(v) > 5 ? 0.8 : 0, drift = Math.min(1, Math.max(0, (Math.abs(seitlich) - 1.2) / 5));
    const hinten = Math.max(start * 0.7, kick, rutsch, brem, drift), vorn = Math.max(rutsch * 0.4, brem, drift * 0.35);
    for (let i = 0; i < 4; i++) {
      const stark = i < 2 ? vorn : hinten, p = ort((i % 2 ? -1 : 1) * ma.spur / 2, 0.06, i < 2 ? ma.zv : ma.zh); this.spuren.rad(`${id}/${i}`, p.x, l.z, p.z, d < 60 ? Math.min(1, stark * 1.2) : 0);
      if (stark > 0.08 && Math.random() < dt * (42 + 95 * kick + 60 * drift) * stark * spar) s.dazu(ART.RAUCH, p.x + z3() * 0.25, p.y + 0.14, p.z + z3() * 0.25, nx * v * 0.42 - nx * (kick * 3 + start * 2) + z3() * 2.0, 0.6 + Math.random() * 0.9, nz * v * 0.42 - nz * (kick * 3 + start * 2) + z3() * 2.0, 1.4 + Math.random() * 1.5, 0.32 + 0.12 * kick, 1.3 + stark * 1.1 + kick * 0.7 + drift * 0.9 + Math.random() * 0.6, 0.86, 0.86, 0.88, 0.50 + 0.42 * stark, l.z);
    }
    // Staubfahne: je gefahrenem Meter, mit dem Tempo dichter und höher
    const tv = Math.max(0, Math.abs(v) - 6) / 24; f.weg += Math.abs(v) * dt; const schritt = (this.handy ? 2.4 : 0.85) / (0.5 + tv);
    if (tv > 0 && f.weg > schritt) { f.weg = 0; const p = ort((Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5), 0.18, ma.zh - 0.5), k = Math.min(1.3, tv); s.dazu(ART.RAUCH, p.x, p.y, p.z, nx * v * 0.36 + z3() * 2.2, 0.5 + k * 1.1 + Math.random() * 0.6, nz * v * 0.36 + z3() * 2.2, 1.4 + k * 1.6 + Math.random() * 0.9, 0.35, 1.0 + k * 1.9 + Math.random() * 0.6, 0.56, 0.49, 0.39, 0.16 + 0.38 * k, l.z); } else if (tv <= 0) f.weg = 0;
    // Auspuff: Boost schlägt Flammen, im Stand und beim Anfahren dünner Dampf
    const aus = ma.auspuff, flammen = boost > 0 ? (kick > 0 ? 3 : 1) : 0;
    if (zuendet) for (let i = 0; i < 46 * spar; i++) { const p = ort((i % 2 ? 1 : -1) * (ma.spur / 2 + z3() * 0.3), 0.18 + Math.random() * 0.25, ma.zh - Math.random() * 0.9); s.dazu(ART.RAUCH, p.x, p.y + 0.05, p.z, nx * (v * 0.6 - 4 * Math.random()) + z3() * 3.4, 0.4 + Math.random() * 1.6, nz * (v * 0.6 - 4 * Math.random()) + z3() * 3.4, 1.5 + Math.random() * 1.6, 0.42, 2.1 + Math.random() * 1.1, 0.84, 0.84, 0.87, 0.88, l.z); }
    for (let i = 0; i < flammen; i++) for (const sx of [-1, 1]) { const p = ort(aus[0] * sx, aus[1], aus[2] - 0.14 - v * dt), h = Math.random(); s.dazu(ART.FEUER, p.x, p.y, p.z, nx * (v - 3 - 3 * h) + z3() * 0.8, z3() * 0.6, nz * (v - 3 - 3 * h) + z3() * 0.8, 0.06 + 0.07 * Math.random(), 0.15 + kick * 0.09, 0.05, h < 0.35 ? 0.22 : 1.0, h < 0.35 ? 0.4 : 0.30, h < 0.35 ? 1.0 : 0.05, 0.8 + kick * 0.5); }
    f.takt += dt; if (r[8] >= 0 && Math.abs(v) < 4 && f.takt > 0.16 / spar) { f.takt = 0; const p = ort(aus[0], aus[1], aus[2] - 0.08); s.dazu(ART.RAUCH, p.x, p.y, p.z, nx * (v * 0.6 - 0.9) + z3() * 0.2, 0.18, nz * (v * 0.6 - 0.9) + z3() * 0.2, 1.1, 0.06, 0.38, 0.6, 0.6, 0.62, 0.15, l.z); }
    // Aufprall: Funken und Staub am Bug
    if (ruck > 0) for (let i = 0; i < Math.min(26, ruck * 2.2) * spar; i++) { const p = ort(z3() * form.breit, 0.3 + Math.random() * 0.4, form.lang / 2 * Math.sign(f.v || 1)); s.dazu(i % 5 ? ART.FUNKE : ART.RAUCH, p.x, p.y, p.z, -nx * Math.random() * 5 + z3() * 7, 1 + Math.random() * 4, -nz * Math.random() * 5 + z3() * 7, i % 5 ? 0.35 + Math.random() * 0.5 : 1.4, i % 5 ? 0.028 : 0.3, i % 5 ? 0.01 : 1.2, i % 5 ? 1 : 0.5, i % 5 ? 0.62 : 0.46, i % 5 ? 0.22 : 0.4, i % 5 ? 0.9 : 0.35, l.z); }
    return f;
  }

  /** Rauch und Flammen je Zustand (1 angeschlagen, 2 brennt, 3 ausgebrannt) aus dem Motorraum */
  private brennen(id: number, l: Lage, zustand: number, dt: number, form: number) {
    const takt = (zustand === 2 ? 0.02 : zustand === 3 ? 0.4 : 0.16) * (this.handy ? 2.5 : 1), t = (this.qualmTakt.get(id) ?? Math.random() * takt) + dt; if (t < takt) { this.qualmTakt.set(id, t); return; } this.qualmTakt.set(id, 0);
    const nx = Math.sin(l.kurs), nz = -Math.cos(l.kurs), m = FORMEN[form].lang / 2 - 0.7, q = Math.random() - 0.5, x = l.x + nx * (m + (Math.random() - 0.5) * 0.6) + nz * q, y = l.z + FORMEN[form].hoch * 0.6, z = -l.y + nz * (m + (Math.random() - 0.5) * 0.6) - nx * q, h = Math.random(), s = this.schwaden;
    if (zustand === 1) s.dazu(ART.RAUCH, x, y, z, (h - 0.5) * 0.4, 1.1 + h * 0.6, (h - 0.5) * 0.4, 2.2 + h, 0.16, 1.0 + h * 0.4, 0.55, 0.55, 0.57, 0.3);
    else if (zustand === 3) s.dazu(ART.RAUCH, x, y, z, (h - 0.5) * 0.3, 0.8 + h * 0.5, (h - 0.5) * 0.3, 3.2 + h, 0.2, 1.3, 0.12, 0.11, 0.11, 0.32);
    else { s.dazu(ART.FEUER, x + (Math.random() - 0.5) * 0.7, y - 0.1, z + (Math.random() - 0.5) * 0.7, (h - 0.5) * 0.9, 1.0 + h * 2.2, (Math.random() - 0.5) * 0.9, 0.3 + h * 0.35, 0.30 + h * 0.22, 0.10, 1.0, 0.22, 0.02, 0.8); if (h < 0.4) s.dazu(ART.RAUCH, x, y + 0.6, z, (h - 0.5) * 0.7, 2.2 + h, (h - 0.5) * 0.7, 3.4 + h * 2, 0.4, 2.3 + h, 0.05, 0.045, 0.045, 0.75); if (h > 0.8) s.dazu(ART.FUNKE, x, y, z, (Math.random() - 0.5) * 3, 3 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.9, 0.02, 0.01, 1, 0.5, 0.15, 0.6, l.z); }
  }

  private lochMat = new THREE.Matrix4();
  private loecherSetzen() {
    const o = this.loecher; if (!o) return; o.count = this.lochVon.length;
    this.lochVon.forEach((q, i) => { const l = this.gezeichnet.get(q.id); if (!l) return; qYaw.setFromAxisAngle(oben, Math.PI - l.kurs); o.setMatrixAt(i, this.lochMat.makeRotationFromQuaternion(qYaw).setPosition(l.x, l.z, -l.y).multiply(q.m)); });
    o.instanceMatrix.needsUpdate = true;
  }
}
