// Sträucher und Hecken mit echter Tiefe: Astgerüst, Zweige und einzelne gewölbte Blätter als Geometrie (Bauplan: formen.ts, Shader:
// stoff.ts, Plätze: standorte.ts). Ersetzt die Laubkarten aus rasen.ts; alte Fassung zum Vergleich: ?ohnegebuesch.
// Je Bild wird nur eine kurze Liste „Zweig q von Pflanze p“ geschrieben, nach Entfernung ausgedünnt und auf den Bildausschnitt
// beschnitten. Vier Zeichenaufrufe (nahe, mittlere, ferne Blätter, Holz) plus zwei für den Schatten; das Handy kommt mit drei aus.
import * as THREE from 'three';
import type { UmweltBild, UmweltKontext, UmweltTeil } from '../umwelt/typen.ts';
import { bauplaene, type Bauplaene, type Plan } from './formen.ts';
import { FELD, Standorte, type Feld } from './standorte.ts';
import { PFLANZEN, SCHATTEN_ANTEIL, bodenStoff, schlauchForm, stoff, zweigForm, type Umfeld } from './stoff.ts';

interface Pflanze { platz: number; /** Fleck am Boden: zwei Halbachsen (x, Höhe, z) */ fleck: number[]; plan: Plan; hecke: boolean; x: number; h: number; z: number; /** Kugel für den Bildausschnitt */ my: number; r: number; befall: number; bluete: number }
interface Besetzt { i: number; j: number; pflanzen: Pflanze[] }

/** eine Liste gezeichneter Bauteile */
class Lage {
  readonly netz: THREE.Mesh; readonly dreiecke: number; zahl = 0;
  private ids: Uint32Array; private attribut: THREE.InstancedBufferAttribute;
  constructor(private geo: THREE.InstancedBufferGeometry, material: THREE.Material, platz: number) {
    this.ids = new Uint32Array(platz); this.attribut = new THREE.InstancedBufferAttribute(this.ids, 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('teil', this.attribut);
    this.dreiecke = geo.index!.count / 3; this.netz = new THREE.Mesh(geo, material); this.netz.frustumCulled = false; this.netz.matrixAutoUpdate = false;
  }
  dazu(pflanze: number, ab: number, zahl: number) { const { ids } = this, k = pflanze << 20; let n = this.zahl; const bis = Math.min(ids.length, n + zahl); while (n < bis) ids[n++] = (k | ab++) >>> 0; this.zahl = n; }
  fertig(zeichnen = true) { if (this.zahl) { this.attribut.clearUpdateRanges(); this.attribut.addUpdateRange(0, this.zahl); this.attribut.needsUpdate = true; } if (zeichnen) this.geo.instanceCount = this.zahl; }
  set gezeichnet(n: number) { this.geo.instanceCount = n; }
}

export class Gebuesch implements UmweltTeil {
  readonly gruppe = new THREE.Group();
  private plaene: Bauplaene; private orte: Standorte; private umfeld: Umfeld; private textur: THREE.DataTexture;
  private daten = new Float32Array(PFLANZEN * 16); private freiePlaetze = Array.from({ length: PFLANZEN }, (_, i) => PFLANZEN - 1 - i);
  private felder = new Map<string, Besetzt>(); private wartend: [number, number][] = [];
  /** Feld, an dem gerade gerechnet wird */ private arbeit: { i: number; j: number; lauf: Generator<void, Feld | null> } | null = null;
  private blatt: Lage[]; private holz: Lage; private schattenBlatt: Lage | null = null; private schattenHolz: Lage | null = null;
  private weite: number; private letzt = { x: 1e9, y: 1e9 }; private schattenBei = { x: 1e9, y: 1e9, alt: true };
  private flecken: THREE.InstancedMesh; private aufschub = 0;
  /** 1 = volle Dichte; sinkt, wenn mitten im Dickicht zu viele Dreiecke zusammenkämen */
  private dichte = 1;
  private bildschnitt = new THREE.Frustum(); private matrix = new THREE.Matrix4(); private kugel = new THREE.Sphere();
  /** Zählung fürs Messen */
  readonly stand = { pflanzen: 0, sichtbar: 0, dreiecke: 0, schatten: 0, ladeMs: 0 };

  constructor(private k: UmweltKontext) {
    const t0 = performance.now(), { handy } = k;
    this.weite = handy ? 48 : 95; this.orte = new Standorte(k); this.plaene = bauplaene(handy ? 1 : 3);
    const s = stoff(this.plaene.texel, this.plaene.zeilen, this.daten); this.umfeld = s.umfeld; this.textur = s.tPflanzen;
    // Handy: ohne die feinste Fassung (und ohne Schatten), das sind drei Aufrufe und rund ein Viertel der Dreiecke
    this.blatt = (handy ? [1, 0] as const : [2, 1, 0] as const).map((f) => new Lage(zweigForm(f, f === 0), s.material, f === 2 ? 1400 : f === 1 ? 6000 : 17000));
    this.holz = new Lage(schlauchForm(8, 3), s.material, 6000);
    for (const l of [...this.blatt, this.holz]) { l.netz.receiveShadow = !handy; this.gruppe.add(l.netz); }
    const fg = new THREE.PlaneGeometry(2, 2); fg.rotateX(-Math.PI / 2);
    this.flecken = new THREE.InstancedMesh(fg, bodenStoff(), handy ? 300 : 900); this.flecken.count = 0; this.flecken.frustumCulled = false; this.flecken.renderOrder = -1; this.gruppe.add(this.flecken);
    if (!handy) {
      this.schattenBlatt = new Lage(zweigForm(0, true), s.material, 10000); this.schattenHolz = new Lage(schlauchForm(6, 2), s.material, 3000);
      for (const l of [this.schattenBlatt, this.schattenHolz]) {
        // eigene Liste nur für die Schattenkarte der Sonne: auch Büsche hinter der Kamera werfen Schatten ins Bild
        const n = l.netz; n.castShadow = true; n.customDepthMaterial = s.tiefe; this.gruppe.add(n);
        n.onBeforeShadow = (_r, _o, _k, licht) => { l.gezeichnet = (licht as THREE.OrthographicCamera).isOrthographicCamera ? l.zahl : 0; }; n.onAfterShadow = () => { l.gezeichnet = 0; };
      }
    }
    this.stand.ladeMs = performance.now() - t0;
  }

  /** Anteil der Zweige in dieser Entfernung (gleiche Formel im Shader: stoff.ts, buschBauen) */
  private anteil(d: number, hecke: boolean) { const u = this.umfeld.uStufen.value; return Math.min(1.25, Math.max((hecke ? 0.6 : 1) * u.z * Math.min(1, Math.max(0.35, 28 / Math.max(d, 0.1))), Math.pow((hecke ? u.y : u.x) / Math.max(d, 0.1), 1.25))); }

  aktualisieren(b: UmweltBild) {
    this.felderPflegen(b.kx, b.ky);
    const u = this.umfeld, p = b.kamera.position, { handy } = this.k;
    u.uZeit.value.x = b.zeit % 3600; u.uAuge.value.copy(p); u.uHell.value = 0.03 + 0.3 * (1 - this.k.nacht.value);
    u.uStufen.value.set((handy ? 3.2 : 8) * this.dichte, (handy ? 2.4 : 7) * this.dichte, (handy ? 0.07 : 0.1) * (0.55 + 0.45 * this.dichte), this.weite);
    this.stoerer(b);
    // Kamera steht schon, ihre Matrizen rechnet haupt.ts erst nach uns
    b.kamera.updateMatrixWorld(); this.bildschnitt.setFromProjectionMatrix(this.matrix.multiplyMatrices(b.kamera.projectionMatrix, b.kamera.matrixWorldInverse));
    // Bodenflecken und Schatten warten, solange noch Felder gerechnet werden (höchstens zehn Bilder), sonst fiele beides in ein Bild
    this.listen(p); if (!this.arbeit || ++this.aufschub > 10) { this.aufschub = 0; this.bodenListen(p); }
  }

  private stoerer(b: UmweltBild) {
    const { uStoer, uIch } = this.umfeld, p = b.kamera.position; uIch.value.w = 0;
    const nah = b.stoerer.map((s) => ({ s, d: Math.hypot(s.x - b.kx, s.y - b.ky) })).filter((q) => q.d < 30).sort((a, c) => a.d - c.d);
    uStoer.value.forEach((v, i) => { const q = nah[i]; if (q) v.set(q.s.x, -q.s.y, q.s.art === 'auto' ? 2.6 : 0.95, q.s.z); else v.set(1e6, 1e6, 1, 0); });
    const ich = nah.find((q) => q.s.art === 'ich' && q.d < 9 && Math.abs(q.s.z - p.y) < 6); if (ich) uIch.value.set(ich.s.x, ich.s.z + 1.2, -ich.s.y, 1);
  }

  private listen(p: THREE.Vector3) {
    const { blatt, holz, kugel, bildschnitt, weite } = this, fein = blatt.length === 3 ? blatt[0] : null, mittel = blatt[blatt.length - 2], fern = blatt[blatt.length - 1];
    for (const l of blatt) l.zahl = 0; holz.zahl = 0; let sichtbar = 0;
    for (const f of this.felder.values()) {
      const fx = (f.i + 0.5) * FELD - p.x, fz = -(f.j + 0.5) * FELD - p.z; if (!f.pflanzen.length || Math.hypot(fx, fz) > weite + FELD * 0.75) continue;
      kugel.center.set(p.x + fx, f.pflanzen[0].h + 1, p.z + fz); kugel.radius = FELD * 0.75 + 4; if (!bildschnitt.intersectsSphere(kugel)) continue;
      for (const q of f.pflanzen) {
        const dx = q.x - p.x, dy = q.h - p.y, dz = q.z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > weite) continue;
        kugel.center.set(q.x, q.my, q.z); kugel.radius = q.r; if (!bildschnitt.intersectsSphere(kugel)) continue;
        sichtbar++; const { plan } = q, k = this.anteil(d, q.hecke), n = Math.ceil(Math.min(1, k) * plan.zweigZahl);
        // je Zweig versetzt wechseln: der Anteil in der feineren Fassung wandert mit der Entfernung, kein Busch springt als Ganzes
        const eng = 0.6 + 0.4 * this.dichte, grenzeF = (q.hecke ? 1.9 : 2.8) * eng, grenzeM = (q.hecke ? 5.5 : 9) * eng, nf = fein ? Math.round(n * Math.min(1, Math.max(0, (grenzeF * 1.35 - d) / (grenzeF * 0.7)))) : 0, nm = Math.round((n - nf) * Math.min(1, Math.max(0, (grenzeM * 1.35 - d) / (grenzeM * 0.7))));
        if (nf) fein!.dazu(q.platz, plan.zweige, nf); if (nm) mittel.dazu(q.platz, plan.zweige + nf, nm); if (n > nf + nm) fern.dazu(q.platz, plan.zweige + nf + nm, n - nf - nm);
        const lage = d < grenzeF && fein ? fein : d < grenzeM ? mittel : fern;
        if (q.befall > 0.02 && plan.wildZahl) { const w = Math.min(1, q.befall * Math.min(1.25, k * 1.8)); lage.dazu(q.platz, plan.wild, Math.ceil(w * plan.wildZahl)); if (d < 14) holz.dazu(q.platz, plan.wildholz, Math.ceil(w * plan.wildholzZahl)); }
        if (q.bluete && plan.blueteZahl) lage.dazu(q.platz, plan.bluete, Math.ceil(Math.min(1, q.bluete * Math.min(1.25, k * 3)) * plan.blueteZahl));
        // Holz: innen verdeckt, deshalb mit der Entfernung schnell nur noch die dicken Stämme (sie stehen vorn in der Liste)
        holz.dazu(q.platz, plan.holz, q.hecke ? (d > 5.5 ? 1 : plan.holzZahl) : Math.ceil(plan.holzZahl * (d < 4 ? 1 : Math.max(0.05, Math.min(0.6, 3.2 / d)))));
      }
    }
    let dreiecke = 0; for (const l of [...blatt, holz]) { l.fertig(); dreiecke += l.zahl * l.dreiecke; }
    const grenze = this.k.handy ? 100000 : 325000; this.dichte = Math.min(1, Math.max(0.3, this.dichte * (dreiecke > grenze ? 0.93 : dreiecke < grenze * 0.8 ? 1.015 : 1)));
    this.stand.sichtbar = sichtbar; this.stand.dreiecke = dreiecke;
  }

  /** Bodenflecken und Schatten bis 45 m, nur neu geschrieben, wenn die Kamera ein Stück weiter ist */
  private bodenListen(p: THREE.Vector3) {
    const m = this.schattenBei, a = this.schattenBlatt, h = this.schattenHolz, fl = this.flecken, fm = fl.instanceMatrix, max = fm.count, w = this.k.handy ? 22 : 42;
    if (!m.alt && Math.hypot(p.x - m.x, p.z - m.y) < 2) return;
    m.x = p.x; m.y = p.z; m.alt = false; let n = 0;
    for (const f of this.felder.values()) for (const q of f.pflanzen) {
      if (n >= max || Math.hypot(q.x - p.x, q.h - p.y, q.z - p.z) > w) continue;
      const [ax, ah, az, bx, bh, bz] = q.fleck; fm.array.set([ax, ah, az, 0, 0, 1, 0, 0, bx, bh, bz, 0, q.x, q.h + 0.07, q.z, 1], n++ * 16);
    }
    fl.count = n; fm.clearUpdateRanges(); fm.addUpdateRange(0, n * 16); fm.needsUpdate = true;
    if (!a || !h) return; a.zahl = h.zahl = 0;
    for (const f of this.felder.values()) for (const q of f.pflanzen) {
      const d = Math.hypot(q.x - p.x, q.h - p.y, q.z - p.z); if (d > 45) continue;
      const k = this.anteil(Math.max(0.1, d - 2.5), q.hecke) * SCHATTEN_ANTEIL, { plan } = q; a.dazu(q.platz, plan.zweige, Math.ceil(Math.min(1, k) * plan.zweigZahl));
      if (q.befall > 0.1) a.dazu(q.platz, plan.wild, Math.ceil(Math.min(1, q.befall * k * 1.8) * plan.wildZahl));
      h.dazu(q.platz, plan.holz, q.hecke ? 1 : Math.ceil(plan.holzZahl * (d < 14 ? 0.5 : 0.15)));
    }
    a.fertig(false); h.fertig(false); this.stand.schatten = a.zahl * a.dreiecke + h.zahl * h.dreiecke;
  }

  /** Felder rund um die Kamera anlegen (0,6 ms je Bild, das nächste zuerst) und weit entfernte abräumen */
  private felderPflegen(x: number, y: number) {
    if (Math.hypot(x - this.letzt.x, y - this.letzt.y) > 6 ) {
      this.letzt = { x, y }; const R = this.weite + 6, c = (i: number, j: number) => Math.hypot(Math.max(0, Math.abs((i + 0.5) * FELD - x) - FELD / 2), Math.max(0, Math.abs((j + 0.5) * FELD - y) - FELD / 2));
      for (const [n, f] of this.felder) if (c(f.i, f.j) > R + 20) { for (const p of f.pflanzen) this.freiePlaetze.push(p.platz); this.felder.delete(n); this.schattenBei.alt = true; }
      this.wartend = []; for (let i = Math.floor((x - R) / FELD); i <= Math.floor((x + R) / FELD); i++) for (let j = Math.floor((y - R) / FELD); j <= Math.floor((y + R) / FELD); j++) if (c(i, j) < R && !this.felder.has(i + ',' + j) && !(this.arbeit?.i === i && this.arbeit.j === j)) this.wartend.push([i, j]);
      this.wartend.sort((a, b) => c(b[0], b[1]) - c(a[0], a[1]));
    }
    const t0 = performance.now(); let schritte = 0;
    while ((this.arbeit || this.wartend.length) && performance.now() - t0 < 0.6 && schritte++ < 400) {
      if (!this.arbeit) { const [i, j] = this.wartend.pop()!; this.arbeit = { i, j, lauf: this.orte.feld(i, j) }; }
      const { i, j, lauf } = this.arbeit, z = lauf.next(); if (!z.done) continue;
      this.arbeit = null; if (!z.value) { this.wartend.unshift([i, j]); break; } // Bodenkarte lädt noch: hinten anstellen
      this.felder.set(i + ',' + j, { i, j, pflanzen: this.setzen(z.value) }); this.textur.needsUpdate = true; this.schattenBei.alt = true; break;
    }
    this.stand.pflanzen = PFLANZEN - this.freiePlaetze.length;
  }

  /** Halbachsen des Bodenflecks, dem Gelände angeschmiegt */
  private fleck(x: number, y: number, w: number, a: number, b: number) {
    const { k } = this, c = Math.cos(w), s = Math.sin(w), steigt = (dx: number, dy: number) => { const v = k.hoehe(x + dx, y + dy) - k.hoehe(x - dx, y - dy); return Math.abs(v) < Math.hypot(dx, dy) ? v / 2 : 0; };
    return [c * a, steigt(c * a, s * a), -s * a, s * b, -steigt(-s * b, c * b), c * b];
  }

  private setzen(f: Feld): Pflanze[] {
    const aus: Pflanze[] = [], { plaene, daten } = this;
    for (const s of f.straeucher) {
      const platz = this.freiePlaetze.pop(); if (platz === undefined) break;
      const plan = plaene.strauch[s.art][s.nr % plaene.strauch[s.art].length], o = platz * 16, t = s.hell;
      daten.set([s.x, s.h, -s.y, s.dreh, s.sx, s.sy, s.sx, Math.pow(s.sx, 0.55), t * (0.92 + s.warm * 0.2), t, t * (1.06 - s.warm * 0.22), s.befall, 1, s.bluete, 0, -1], o);
      const hoch = plan.hoehe * s.sy + (s.befall > 0.05 ? 1.2 : 0.1), r = plan.radius * s.sx + (s.befall > 0.05 ? 1.1 : 0.35);
      aus.push({ platz, fleck: this.fleck(s.x, s.y, s.dreh, plan.radius * s.sx * 1.05, plan.radius * s.sx * 0.95), plan, hecke: false, x: s.x, h: s.h, z: -s.y, my: s.h + hoch / 2, r: Math.hypot(hoch / 2, r), befall: s.befall, bluete: s.bluete });
    }
    for (const h of f.hecken) {
      const platz = this.freiePlaetze.pop(); if (platz === undefined) break;
      const l = h.ende ? plaene.ende[h.art] : plaene.hecke[h.art], plan = l[h.nr % l.length], t = h.hell;
      // Querrichtung in three-Koordinaten: Laufrichtung (cos, −sin) um 90° gedreht
      const quer = (w: number) => Math.atan2(Math.cos(w), Math.sin(w));
      daten.set([h.ax, h.ah, -h.ay, quer(h.na), h.bx, h.bh, -h.by, quer(h.nb), t, t, t, h.befall, h.hoeheA, h.hoeheB, h.breite, h.bogen], platz * 16);
      const x = (h.ax + h.bx) / 2, z = -(h.ay + h.by) / 2, y = (h.ah + h.bh) / 2, hoch = Math.max(h.hoeheA, h.hoeheB) + (h.befall > 0.05 ? 1.2 : 0.1);
      aus.push({ platz, fleck: h.ende ? [0, 0, 0, 0, 0, 0] : this.fleck(x, -z, Math.atan2(h.by - h.ay, h.bx - h.ax), 1.05, h.breite * 1.9), plan, hecke: true, x, h: y, z, my: y + hoch / 2, r: Math.hypot(hoch / 2, 1.0), befall: h.befall, bluete: 0 });
    }
    return aus;
  }
}
