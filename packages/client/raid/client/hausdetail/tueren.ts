// Haustüren der aufgewerteten Häuser: bewegte Türblätter in den Öffnungen begehbarer Häuser (instanziert, öffnen vor jedem, der kommt),
// geschlossene Türen an den übrigen Häusern und die festen Portale. Rein fürs Bild: Kollision und Regeln bleiben, wie sie sind.
import * as THREE from 'three';
import type { Person, Teil, TeilUmfeld } from './index.ts';
import { Bauer } from './bauer.ts';
import { abschnitte, aufWand, h21, oeffnungen, type Oeffnung, type Wand } from './raster.ts';
import { BLATT, DICKE, FEST, LOKAL, LOKAL_LINKS, NENN, RAHMEN, SCHLOSS_V, blatt, blattMaterial, drueckerForm, instanzStoffe, ort, portal, tuerStil, type TuerStil } from './tuerform.ts';
import { ANTHRAZIT, TUER_TIEFE } from './stil.ts';
import { SCHATTEN_EBENE } from '../stadt.ts';

const fr = (x: number) => x - Math.floor(x), klemm = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const sanft = (a: number, b: number, x: number) => { const t = klemm((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const GRAD = Math.PI / 180, AUF = 95 * GRAD;

/** Unterkante einer aufgemalten Haustür über dem Wandfuß (m): Das Gelände liegt dort bis über einen halben Meter höher als der Fuß.
 *  Alles rund um die Tür (Klingel, Briefkasten, Vordach) bezieht seine Höhe hierauf */
export function tuerFuss(w: Wand, u: number, hoehe: (x: number, y: number) => number): number {
  const g = hoehe(w.x0 + w.ux * u + w.nx * 0.35, w.y0 + w.uy * u + w.ny * 0.35) - w.z0;
  return g > 0.02 ? Math.min(g + 0.03, 0.62) : 0;
}

interface Fluegel { /** Richtung vom Band zur Schlosskante längs ux; hand 1 = Form mit umgekehrtem x */ dir: number; hand: number; band: number; breite: number; platz: number; griff: number; schatten: number; winkel: number; tempo: number; /** verriegelt, bewegt sich nie */ fest: boolean }
const enum Lage { ZU, KLINKE, AUF, SCHLIESST }
interface Tuer {
  haus: number; x: number; y: number; z: number; ux: number; uy: number; nx: number; ny: number; hb: number; hoch: number;
  stil: TuerStil; zufall: number; waende: Map<string, Wand>;
  fluegel: Fluegel[]; fertig: boolean;
  /** Außenseite des Blatts vor der Wandfläche */
  aBlatt: number;
  /** Winkel in Ruhe (angelehnt) und Neigung des hängenden Blatts, größter Winkel */
  ruhe: number; schief: number; grenze: number;
  nah: boolean; lage: Lage; zeit: number; klinke: number; schwung: number; alter: number; zugenagelt: boolean;
  /** zuletzt nächste Person für Richtung und Tempo */
  px: number; py: number; pvx: number; pvy: number; bewegt: boolean;
}

const PLAETZE = 48, ORT = new THREE.Vector3(), HUELLE = new THREE.Sphere();
class Tueren implements Teil {
  readonly gruppe = new THREE.Group();
  private tueren = new Map<number, Tuer>();
  private formen: (THREE.InstancedMesh | undefined)[] = [];
  private klinken: THREE.InstancedMesh; private fern: THREE.InstancedMesh; private schatten: THREE.InstancedMesh | null = null;
  private mat: THREE.MeshStandardMaterial;
  private takt = 0; private uhr = 0; private naheListe: Tuer[] = []; private offen: Tuer[] = []; private kx = 1e9; private ky = 1e9; private geaendert = true;
  private weit: number;

  constructor(private u: TeilUmfeld) {
    this.gruppe.name = 'hausdetail-tueren'; this.weit = u.handy ? 35 : 60;
    this.mat = blattMaterial(u.nacht);
    const b = new Bauer(); drueckerForm(b, LOKAL, instanzStoffe());
    this.klinken = this.instanzen(b, PLAETZE * 4);
    // Ferne: schlichte Fläche in der Öffnung, damit dort kein Loch steht und nichts aufploppt (ein Zeichenaufruf für alle)
    const f = new Bauer(), L = instanzStoffe().lack;
    f.quader(LOKAL, -0.5, 0.5, 0, 1, 0, 0.04, L(0.92), 0.5, 0, ''); f.quader(LOKAL, -0.34, 0.34, 0.12, 0.42, 0.04, 0.044, L(0.8), 0.5, 0); f.quader(LOKAL, -0.34, 0.34, 0.53, 0.94, 0.04, 0.044, [0.05, 0.058, 0.066], 0.1, 2);
    this.fern = this.instanzen(f, 640); this.fern.visible = true;
    if (!u.handy) { // Schatten aller nahen Blätter wirft ein schlichter Stellvertreter (ein Aufruf statt einem je Form), wie bei den Hauswänden in stadt.ts
      const s = new Bauer(); s.quader(LOKAL, 0, 1, 0, 1, 0, DICKE, [0, 0, 0], 1, 0, '');
      const m = this.schatten = this.instanzen(s, PLAETZE * 2); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.layers.set(SCHATTEN_EBENE); m.name = 'schattenblatt';
    }
  }
  private instanzen(b: Bauer, n: number) {
    const g = b.geometrie(); g.setAttribute('iTuer', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    const m = new THREE.InstancedMesh(g, this.mat, n);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.visible = false; m.receiveShadow = !this.u.handy; m.matrixAutoUpdate = false; m.boundingSphere = new THREE.Sphere();
    this.gruppe.add(m); return m;
  }
  /** Form je Blattart und Anschlagseite (hand 0/1) */
  private form(art: number, hand: number) {
    const m = this.formen[art * 2 + hand]; if (m) return m;
    const b = new Bauer(), [B, H] = NENN[art]; blatt(b, hand ? LOKAL_LINKS : LOKAL, art, B, H, instanzStoffe(art), true);
    return (this.formen[art * 2 + hand] = this.instanzen(b, PLAETZE));
  }

  // ---------- Bestand ----------
  kachelNeu(name: string, waende: Wand[]) {
    const hs = this.u.haeuser;
    for (const w of waende) for (const t of w.tueren) {
      let q = this.tueren.get(t.haus);
      if (!q) {
        const v = t.h - hs.tuerH[t.haus], zufall = h21(t.haus * 1.37 + 3, w.s * 255 + 11), stil = tuerStil(w, this.samen(w, t.u), zufall, t.hb * 2, true);
        const z = fr(zufall * 53.7), schief = z < 0.045 ? (0.9 + 0.8 * fr(zufall * 97)) * GRAD : 0;
        q = { haus: t.haus, x: w.x0 + w.ux * t.u, y: w.y0 + w.uy * t.u, z: w.z0 + v, ux: w.ux, uy: w.uy, nx: w.nx, ny: w.ny, hb: t.hb, hoch: t.h - v,
          stil, zufall, waende: new Map(), fluegel: [], fertig: false, aBlatt: -TUER_TIEFE, ruhe: z < 0.15 ? (7 + 17 * fr(zufall * 71)) * GRAD : 0, schief, grenze: AUF,
          nah: false, lage: Lage.ZU, zeit: 0, klinke: 0, schwung: 6, alter: 0, zugenagelt: false, px: 0, py: 0, pvx: 0, pvy: 0, bewegt: false };
        this.tueren.set(t.haus, q);
      }
      if (!q.waende.has(name)) q.waende.set(name, w);
    }
    this.geaendert = true;
  }
  kachelWeg(name: string) { for (const [h, t] of this.tueren) if (t.waende.delete(name) && !t.waende.size) this.tueren.delete(h); this.geaendert = true; }
  /** Stil-Samen des Hausabschnitts an der Stelle u */
  private samen(w: Wand, u: number) { let s = w.s; for (const a of abschnitte(w)) if (u >= a.u0) s = a.s; return s; }

  /** Anschlag und größter Winkel: Das Blatt schlägt zur näheren Seitenwand auf und darf weder in Wände noch in Möbel */
  private einrichten(t: Tuer) {
    t.fertig = true;
    const hs = this.u.haeuser, hl = t.hb - RAHMEN - 0.003, zwei = t.stil.zwei, breite = zwei ? hl - 0.001 : hl * 2, kaesten = hs.einrichtung(t.haus).kaesten;
    const frei = (x: number, y: number) => hs.bei(x, y) === t.haus && !kaesten.some((k) => { const dx = x - k.x, dy = y - k.y; return k.z0 < 2 && Math.abs(dx * k.ux + dy * k.uy) < k.w / 2 + 0.02 && Math.abs(-dx * k.uy + dy * k.ux) < k.t / 2 + 0.02; });
    const hand = (dir: number) => (dir * (t.ux * t.ny - t.uy * t.nx) < 0 ? 0 : 1);
    const an = (u: number, tief: number) => frei(t.x + t.ux * u - t.nx * tief, t.y + t.uy * u - t.ny * tief);
    const luft = (s: number) => { let min = 3; for (const tief of [0.4, 0.8, 1.15]) for (let d = 0; d < min; d += 0.12) if (!an(s * (hl + d), tief)) { min = d; break; } return min; };
    const winkel = (s: number) => { for (let g = 95; g > 60; g -= 3) { let ok = true; for (const r of [0.45, 0.8, 1]) { const c = Math.cos(g * GRAD) * breite * r, q = Math.sin(g * GRAD) * breite * r; if (!an(s * (hl - c), 0.145 + q)) { ok = false; break; } } if (ok) return g * GRAD; } return 60 * GRAD; };
    if (zwei) {
      // einzelne Häuser (2 von 303) haben eine Trennwand mitten in der Ladentür: Blatt vor die Wandkante, der verbaute Flügel bleibt zu
      const verbaut = (s: number) => [0.2, 0.4, 0.6, 0.8].some((k) => [0.12, 0.3].some((tief) => !an(s * hl * k, tief)));
      const fest = verbaut(-1) ? -1 : verbaut(1) ? 1 : 0; if (fest) { t.aBlatt = 0.055; t.ruhe = 0; }
      t.grenze = fest ? Math.min(winkel(-fest), 90 * GRAD) : Math.min(winkel(-1), winkel(1)); const erst = fest ? -fest : t.zufall < 0.5 ? -1 : 1;
      t.fluegel = [erst, -erst].map((s) => ({ dir: -s, hand: hand(-s), band: s * hl, breite, platz: 0, griff: 0, schatten: 0, winkel: t.ruhe, tempo: 0, fest: s === fest }));
      if (t.ruhe) t.fluegel[1].winkel = 0;
    } else {
      const l = luft(-1), r = luft(1), wl = winkel(-1), wr = winkel(1), s = Math.abs(wl - wr) > 8 * GRAD ? (wl > wr ? -1 : 1) : Math.abs(l - r) < 0.15 ? (t.zufall < 0.5 ? -1 : 1) : l < r ? -1 : 1;
      t.grenze = s < 0 ? wl : wr; t.fluegel = [{ dir: -s, hand: hand(-s), band: s * hl, breite, platz: 0, griff: 0, schatten: 0, winkel: t.ruhe, tempo: 0, fest: false }];
    }
    t.schief = t.stil.zwei ? t.schief * 0.6 : t.schief;
  }

  // ---------- je Bild ----------
  aktualisieren(dt: number, x: number, y: number, personen: readonly Person[]) {
    dt = Math.min(dt, 0.1); this.uhr += dt; this.takt -= dt;
    if (this.geaendert || (this.takt <= 0 && Math.hypot(x - this.kx, y - this.ky) > 1.5)) { this.takt = 0.25; this.kx = x; this.ky = y; this.geaendert = false; this.sortieren(x, y); }
    // Anschlag im Voraus prüfen, höchstens eine Tür je Bild (die Einrichtung eines Hauses kostet beim ersten Mal einige Millisekunden)
    const o = this.offen.pop(); if (o && !o.fertig) this.einrichten(o);
    for (const t of this.naheListe) if (this.bewegen(t, dt, personen)) this.stellen(t);
  }

  /** nahe Türen bekommen einen Platz in den Instanzen, alle anderen die schlichte Fläche */
  private sortieren(x: number, y: number) {
    this.naheListe.length = this.offen.length = 0;
    for (const m of this.formen) if (m) m.count = 0;
    this.klinken.count = 0; let n = 0, schatten = 0; const F = this.fern; for (const m of [...this.formen, this.klinken]) m?.boundingSphere!.makeEmpty(); F.boundingSphere!.makeEmpty();
    for (const t of this.tueren.values()) {
      const d = Math.hypot(t.x - x, t.y - y), war = t.nah;
      if (!t.fertig && d < 160) this.offen.push(t);
      t.nah = d < this.weit + (war ? 4 : 0) && this.naheListe.length < PLAETZE;
      if (!t.nah) {
        if (war) { t.lage = Lage.ZU; t.klinke = 0; for (const f of t.fluegel) { f.winkel = f === t.fluegel[0] ? t.ruhe : 0; f.tempo = 0; } }
        if (n < 640) { this.fernSetzen(F, n++, t); } continue;
      }
      if (!t.fertig) this.einrichten(t);
      if (!war) { t.alter = 0; t.bewegt = false; }
      this.naheListe.push(t);
      for (const f of t.fluegel) { const m = this.form(t.stil.blatt, f.hand); f.platz = m.count++; f.schatten = schatten++; this.faerben(m, f.platz, t, t.stil.farbe); }
      // Drücker außen und innen; Stangentüren (modern) nur innen, Läden gar nicht
      t.fluegel[0].griff = -1;
      if (t.stil.hausart !== 'laden') { const k = this.klinken; t.fluegel[0].griff = k.count; for (let i = 0; i < (t.stil.druecker ? 2 : 1); i++) this.faerben(k, k.count++, t, t.stil.griff); }
      this.stellen(t);
    }
    if (this.schatten) { this.schatten.count = schatten; this.schatten.visible = schatten > 0; }
    F.count = n; F.instanceMatrix.needsUpdate = F.instanceColor!.needsUpdate = F.geometry.getAttribute('iTuer').needsUpdate = true;
    for (const m of [...this.formen, this.klinken]) if (m) { m.visible = m.count > 0; m.instanceColor!.needsUpdate = m.geometry.getAttribute('iTuer').needsUpdate = m.instanceMatrix.needsUpdate = true; }
  }
  private faerben(m: THREE.InstancedMesh, i: number, t: Tuer, f: readonly number[]) {
    (m.instanceColor!.array as Float32Array).set(f, i * 3);
    // Hülle um alle Türen dieser Form, mit Platz für den Schwenk: So fallen Formen hinter der Kamera ganz weg
    ORT.set(t.x, t.z + 1.2, -t.y); const h = m.boundingSphere!; if (h.isEmpty()) h.set(ORT, 2.4); else h.union(HUELLE.set(ORT, 2.4));
    const a = m.geometry.getAttribute('iTuer').array as Float32Array; a[i * 4] = t.x; a[i * 4 + 1] = -t.y; a[i * 4 + 2] = -t.nx; a[i * 4 + 3] = t.ny;
  }
  private fernSetzen(m: THREE.InstancedMesh, i: number, t: Tuer) {
    this.faerben(m, i, t, t.stil.blatt === BLATT.LADEN_METALL ? ANTHRAZIT : t.stil.farbe);
    const a = m.instanceMatrix.array as Float32Array, o = i * 16, a0 = t.aBlatt - DICKE, b = t.hb * 2 - 0.1;
    a[o] = t.ux * b; a[o + 1] = 0; a[o + 2] = -t.uy * b; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = t.hoch - 0.01; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = t.nx; a[o + 9] = 0; a[o + 10] = -t.ny; a[o + 11] = 0;
    a[o + 12] = t.x + t.nx * a0; a[o + 13] = t.z; a[o + 14] = -(t.y + t.ny * a0); a[o + 15] = 1;
  }

  /** Zustand einer Tür weiterrechnen; true = Lage hat sich geändert */
  private bewegen(t: Tuer, dt: number, personen: readonly Person[]): boolean {
    t.alter += dt; t.zeit += dt;
    if (this.u.vernagelt(t.haus)) { // Bretter davor: Blatt zu, nichts bewegt sich
      const neu = !t.zugenagelt; t.zugenagelt = true; t.lage = Lage.ZU; t.klinke = 0; for (const f of t.fluegel) { f.winkel = 0; f.tempo = 0; } return neu;
    }
    t.zugenagelt = false;
    // nächste Person auf dieser Höhe; Richtung und Tempo aus ihrer letzten Lage
    let best = 1e9, bx = 0, by = 0;
    for (const p of personen) { const dx = p.x - t.x, dy = p.y - t.y, d = dx * dx + dy * dy; if (d < best && Math.abs(p.z - t.z) < 2.4) { best = d; bx = p.x; by = p.y; } }
    const d = Math.sqrt(best); let reich = 2.2, an = 0;
    if (d < 9) {
      const sx = bx - t.px, sy = by - t.py, weg = Math.hypot(sx, sy);
      if (weg < 1.2 && dt > 0) { const k = 1 - Math.exp(-dt * 14); t.pvx += (sx / dt - t.pvx) * k; t.pvy += (sy / dt - t.pvy) * k; } else { t.pvx = t.pvy = 0; }
      t.px = bx; t.py = by;
      const v = Math.hypot(t.pvx, t.pvy); an = d > 0.05 ? (t.pvx * (t.x - bx) + t.pvy * (t.y - by)) / d : 0;
      t.bewegt = v > 0.3 && v < 14;
      // wer auf die Tür zuläuft, löst früher aus; wer im Vorbeigehen mehr als 1 m Abstand hielte, nur ganz nah
      const vorbei = v > 1 && Math.abs(t.pvx * (t.y - by) - t.pvy * (t.x - bx)) / v > 1;
      if (vorbei) reich = 1.25; else if (an > 0.4) reich += klemm(an * 0.3, 0, 1.8);
    }
    const da = d < (t.lage === Lage.AUF ? Math.max(reich, 2.7) : reich), G = t.fluegel[0], S = t.fluegel[1]?.fest ? undefined : t.fluegel[1];
    if (da) {
      if (t.lage === Lage.ZU || t.lage === Lage.SCHLIESST) {
        if (t.alter < 0.4 && !t.bewegt) { t.lage = Lage.AUF; t.zeit = 0; for (const f of t.fluegel) if (!f.fest) { f.winkel = t.grenze; f.tempo = 0; } return true; } // stand schon da: ohne Ton offen
        t.schwung = klemm(4.4 + 0.95 * Math.max(0, an), 4.4, 10.5);
        const imSchloss = t.lage === Lage.ZU && !t.ruhe;
        t.lage = imSchloss ? Lage.KLINKE : Lage.AUF; t.zeit = 0;
        if (imSchloss && t.bewegt) this.u.tuerKlang(t.x, t.y, true);
      }
      if (t.lage === Lage.AUF) t.zeit = Math.min(t.zeit, 1);
    } else if (t.lage === Lage.AUF && t.zeit > 2.5) { t.lage = Lage.SCHLIESST; t.zeit = 0; }

    const kAlt = t.klinke; let neu = false;
    if (t.lage === Lage.KLINKE) { // Drücker geht runter, erst dann schwingt das Blatt
      const dauer = 0.17 - 0.012 * t.schwung; t.klinke = Math.min(1, t.zeit / dauer);
      if (t.zeit >= dauer * 1.15) { t.lage = Lage.AUF; t.zeit = 0; }
    } else if (t.klinke > 0 && (t.lage !== Lage.AUF || G.winkel > 0.3)) t.klinke = Math.max(0, t.klinke - dt * 6);
    if (t.lage === Lage.AUF) {
      for (const f of t.fluegel) if (!f.fest) neu = this.feder(f, t.grenze, t.schwung * (f === S ? 0.88 : 1) * sanft(-0.04, 0.16, t.zeit - (f === S ? 0.12 : 0)), 0.6, dt, t.grenze + 5 * GRAD) || neu;
    } else if (t.lage === Lage.SCHLIESST) {
      if (S) neu = this.schliesser(S, dt, t.zeit) || neu; // Standflügel zuerst, sonst sperrt die Schlagleiste
      if (t.ruhe) { neu = this.feder(G, t.ruhe, 2.1, 1, dt, 9) || neu; if (Math.abs(G.winkel - t.ruhe) < 0.004 && !(S && S.winkel)) { t.lage = Lage.ZU; G.tempo = 0; } }
      else if (!S || S.winkel < 0.35) {
        neu = this.schliesser(G, dt, t.zeit) || neu;
        if (G.winkel <= 0 && !(S && S.winkel > 0)) { t.lage = Lage.ZU; t.klinke = 0.3; this.u.tuerKlang(t.x, t.y, false); } // Falle rastet ein, der Drücker zuckt
      }
    } else if (t.lage === Lage.ZU && t.ruhe) { // angelehnt: schwingt ganz leicht im Wind
      const w = this.uhr + t.zufall * 100, boe = 0.45 + 0.55 * Math.sin(w * 0.23);
      const z = t.ruhe * (1 + 0.11 * boe * (Math.sin(w * 0.93) + 0.55 * Math.sin(w * 2.17 + 1)));
      G.winkel += (z - G.winkel) * Math.min(1, dt * 2.5); neu = true;
    }
    return neu || t.klinke !== kAlt;
  }
  /** Feder mit Dämpfung; stößt das Blatt an die Grenze, federt es am Türstopper zurück */
  private feder(f: Fluegel, ziel: number, w: number, z: number, dt: number, grenze: number): boolean {
    if (Math.abs(f.winkel - ziel) < 2e-4 && Math.abs(f.tempo) < 2e-3) return false;
    for (let rest = dt; rest > 1e-6; rest -= 1 / 120) {
      const h = Math.min(rest, 1 / 120);
      f.tempo += (w * w * (ziel - f.winkel) - 2 * z * w * f.tempo) * h; f.winkel += f.tempo * h;
      if (f.winkel > grenze) { f.winkel = grenze; f.tempo *= -0.35; }
    }
    if (f.winkel < 0) { f.winkel = 0; f.tempo = Math.max(0, f.tempo); }
    return true;
  }
  /** Türschließer: zügig bis kurz vor die Zarge, dort stark gedämpft, zuletzt der Endschlag ins Schloss */
  private schliesser(f: Fluegel, dt: number, zeit: number): boolean {
    if (f.winkel <= 0) return false;
    const w = f.winkel, soll = -(w > 0.42 ? 1.1 : w > 0.06 ? 0.28 + 0.82 * sanft(0.1, 0.42, w) : 0.95) * sanft(0, 0.5, zeit + 0.05);
    f.tempo += (soll - f.tempo) * (1 - Math.exp(-dt * (w > 0.06 ? 7 : 14))); f.winkel = Math.max(0, w + f.tempo * dt);
    if (!f.winkel) f.tempo = 0;
    return true;
  }

  /** Instanzmatrizen der Flügel und Drücker */
  private stellen(t: Tuer) {
    const [B, H] = NENN[t.stil.blatt], a0 = t.aBlatt - DICKE;
    const hoch = t.stil.hausart === 'laden' && t.hoch > 2.3 ? 2.1 : t.hoch - 0.03;
    for (const f of t.fluegel) {
      const m = this.formen[t.stil.blatt * 2 + f.hand]!, M = m.instanceMatrix.array as Float32Array, kl = f.hand ? -1 : 1;
      // Blattachsen: X vom Band zur Schlosskante, Z nach außen; geschlossen = Wandrichtung, Drehung nach innen
      const c = Math.cos(f.winkel), s = Math.sin(f.winkel), Xx = t.ux * f.dir * c - t.nx * s, Xy = t.uy * f.dir * c - t.ny * s, Zx = t.nx * c + t.ux * f.dir * s, Zy = t.ny * c + t.uy * f.dir * s;
      const n = t.zugenagelt ? 0 : t.schief, cs = Math.cos(n), sn = Math.sin(n), hx = t.x + t.ux * f.band + t.nx * a0, hy = t.y + t.uy * f.band + t.ny * a0;
      // schiefes Blatt hängt am oberen Band und sackt vorn ab; um das Absacken kürzer, sonst steckt die Ecke im Boden
      const hs = hoch - Math.max(0, f.breite * sn - 0.008);
      const px = hx - Xx * sn * hs, py = hy - Xy * sn * hs, pz = t.z + 0.014 + hoch - hs * cs, kx = f.breite / B, ky = hs / H, o = f.platz * 16;
      M[o] = Xx * cs * kx * kl; M[o + 1] = -sn * kx * kl; M[o + 2] = -Xy * cs * kx * kl; M[o + 3] = 0;
      M[o + 4] = Xx * sn * ky; M[o + 5] = cs * ky; M[o + 6] = -Xy * sn * ky; M[o + 7] = 0;
      M[o + 8] = Zx; M[o + 9] = 0; M[o + 10] = -Zy; M[o + 11] = 0; M[o + 12] = px; M[o + 13] = pz; M[o + 14] = -py; M[o + 15] = 1; m.instanceMatrix.needsUpdate = true;
      if (this.schatten) { // gleiche Lage, Einheitskasten in Meter gestreckt
        const Q = this.schatten.instanceMatrix.array as Float32Array, q = f.schatten * 16; for (let i = 0; i < 16; i++) Q[q + i] = M[o + i];
        for (let i = 0; i < 3; i++) { Q[q + i] *= B * kl; Q[q + 4 + i] *= H; } this.schatten.instanceMatrix.needsUpdate = true;
      }
      if (f !== t.fluegel[0] || f.griff < 0) continue;
      const K = this.klinken.instanceMatrix.array as Float32Array, lu = f.breite - (t.stil.zwei ? 0.052 : 0.056), dreh = n - t.klinke * 0.62, cd = Math.cos(dreh), sd = Math.sin(dreh);
      for (let i = 0; i < (t.stil.druecker ? 2 : 1); i++) {
        const aussen = i === 1, z = aussen ? DICKE + 0.004 : -0.004, v = aussen ? 1 : -1, y = kl * v /* die Form ist oben wie unten gleich: Drehung statt Spiegelung */, q = (f.griff + i) * 16;
        // Drücker zeigt zum Band (−u); runterdrücken heißt, das freie Ende sinkt
        K[q] = Xx * cd; K[q + 1] = -sd; K[q + 2] = -Xy * cd; K[q + 3] = 0; K[q + 4] = Xx * sd * y; K[q + 5] = cd * y; K[q + 6] = -Xy * sd * y; K[q + 7] = 0;
        K[q + 8] = Zx * v; K[q + 9] = 0; K[q + 10] = -Zy * v; K[q + 11] = 0;
        const gu = lu * cs + SCHLOSS_V * ky * sn, gv = -lu * sn + SCHLOSS_V * ky * cs;
        K[q + 12] = px + Xx * gu + Zx * z; K[q + 13] = pz + gv; K[q + 14] = -(py + Xy * gu + Zy * z); K[q + 15] = 1;
      }
      this.klinken.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- feste Teile ----------
  wand(w: Wand, b: Bauer) {
    const { hoehe, haeuser: hs, handy } = this.u;
    const grund = (u: number, a: number) => hoehe(w.x0 + w.ux * u + w.nx * a, w.y0 + w.uy * u + w.ny * a) - w.z0;
    const alle = oeffnungen(w);
    for (const t of w.tueren) {
      const q = this.tueren.get(t.haus); if (!q || q.waende.values().next().value !== w) continue; // dieselbe Tür liegt manchmal in zwei Wandstücken
      if (!q.fertig) this.einrichten(q);
      const v = t.h - hs.tuerH[t.haus], g = Math.min(grund(t.u, 0.3), grund(t.u - 0.5, 0.3), grund(t.u + 0.5, 0.3)), g2 = grund(t.u, 0.6);
      portal(b, w, { u: t.u, v, hb: t.hb, h: t.h - v, aBlatt: q.aBlatt, echt: true, r: q.zufall, stufe: Math.max(0, v - g), oben: this.oben(w, alle, t.u, v, t.hb), matte: !handy && fr(q.zufall * 19.3) < 0.6 && Math.abs(g2 - g) < 0.05 }, q.stil);
    }
    for (const o of alle) if (o.art === 'tuerBild') this.gemalt(w, alle, o, b, grund, handy);
  }
  /** wie viel Platz ist über der Tür? (Höhe über Türboden) bis zum Wandrand oder zur Fensterbank darüber */
  private oben(w: Wand, alle: Oeffnung[], u: number, v: number, hb: number) {
    let platz = 2.3; for (const h of [3.05, 2.86, 2.72, 2.6, 2.42]) if (aufWand(w, u - hb - 0.2, v + h) && aufWand(w, u + hb + 0.2, v + h)) { platz = h; break; }
    for (const o of alle) if (o.stock > 0 && Math.abs(o.u - u) < o.b / 2 + hb + 0.35) platz = Math.min(platz, Math.max(2.3, o.v - 0.13 - v));
    return platz;
  }
  private gemalt(w: Wand, alle: Oeffnung[], o: Oeffnung, b: Bauer, grund: (u: number, a: number) => number, handy: boolean) {
    const v = tuerFuss(w, o.u, this.u.hoehe), g = grund(o.u, 0.35); if (g > 0.95) return; // Tür steckt im Hang
    const r = h21(o.s * 255 + 5, Math.round(w.x0 * 3 + w.y0 * 7) % 997), st = tuerStil(w, o.s, r, o.b, false), hb = o.b / 2, h = 2.2, hl = hb - RAHMEN - 0.003;
    portal(b, w, { u: o.u, v, hb, h, aBlatt: DICKE, echt: false, r, stufe: Math.max(0, v - Math.min(g, grund(o.u - 0.5, 0.35), grund(o.u + 0.5, 0.35))), oben: this.oben(w, alle, o.u, v, hb), matte: !handy && fr(r * 19.3) < 0.4 && Math.abs(grund(o.u, 0.75) - g) < 0.05 }, st);
    const m = FEST(st.farbe, st.griff), seite = r < 0.5 ? -1 : 1, breite = st.zwei ? hl - 0.001 : hl * 2;
    for (const s of st.zwei ? [seite, -seite] : [seite]) {
      const f = ort(w, o.u + s * hl, v + 0.014, 0, -s); blatt(b, f, st.blatt, breite, h - 0.03, m, false);
      if (s === seite && st.druecker) drueckerForm(b, ort(f, breite - (st.zwei ? 0.052 : 0.056), SCHLOSS_V, DICKE + 0.004), m);
    }
  }
  /** Prüfhilfe für Bildskripte (spiel.hausdetail) */
  stand(haus: number) { const t = this.tueren.get(haus); return t && { lage: t.lage, winkel: t.fluegel.map((f) => Math.round(f.winkel / GRAD * 10) / 10), klinke: t.klinke, stil: t.stil, ruhe: t.ruhe / GRAD, schief: t.schief / GRAD, grenze: t.grenze / GRAD, x: t.x, y: t.y, nx: t.nx, ny: t.ny }; }
}
export const tuerenTeil = (u: TeilUmfeld): Teil | null => new Tueren(u);
