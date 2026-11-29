/**
 * Bäume, Büsche, Felsen und Grasbüschel. Alles instanziert, je Art und
 * Detailstufe ein Topf; sichtbar wird nur, was im Bild liegt. Wind biegt
 * Kronen und Gras im Vertex-Shader, nach oben hin stärker.
 */

import * as THREE from 'three';

import { Bauer } from './geometrie';
import { CHUNK, hoeheAn, kachelZahl, kachelnVon } from './gelaende';
import { Instanzen, hash01, kugelSichtbar, schreibeMatrix } from './instanzen';
import { patche, type Gemeinsam } from './shader';
import { zufallsquelle } from './testwelt';
import type { Bild, Teil } from './typen';
import { BAUM, BODEN, type Qualitaet, type WeltDaten } from './welt';

/** Wind: Ausschlag wächst mit der Höhe im Modell; Phase aus dem Ort der Instanz. */
const WIND = /* glsl */ `
#ifdef USE_INSTANCING
{
  vec2 ort = instanceMatrix[3].xz;
  float hoch = max(position.y - 0.12, 0.0);
  float b = hoch * hoch * 0.9;
  float wind = length(uWind);
  float t = uZeit * (1.4 + wind * 0.4);
  float s = sin(t + ort.x * 0.37 + ort.y * 0.21) * 0.6 + sin(t * 2.3 + ort.x * 1.1) * 0.25;
  float boe = texture(uRausch, ort * 0.01 + uZeit * 0.02).r;
  vec2 d = normalize(uWind + 1e-4) * (0.25 + boe * 0.6) * wind;
  transformed.xz += (d * 0.1 + vec2(s, s * 0.6) * 0.035 * (0.5 + wind)) * b;
}
#endif
`;

const GRAS_WIND = /* glsl */ `
#ifdef USE_INSTANCING
{
  vec2 ort = instanceMatrix[3].xz;
  float b = position.y * position.y * 6.0;
  float t = uZeit * 2.2;
  float s = sin(t + ort.x * 0.9 + ort.y * 0.7) + texture(uRausch, ort * 0.03 + uZeit * 0.05).r - 0.5;
  transformed.xz += normalize(uWind + 1e-4) * s * 0.03 * b;
}
#endif
`;

type Art = 'laub' | 'nadel' | 'birke' | 'palme' | 'busch' | 'fels' | 'gras';

function baumGeometrie(art: Art, lod: number, saat: number): THREE.BufferGeometry {
  const b = new Bauer();
  const z = zufallsquelle(saat);
  const stamm = '#6b4a2f';
  if (art === 'laub') {
    b.zylinder(0, 0, 0, 0.06, 0.42, 5, stamm, 0.045);
    if (lod === 0) {
      b.klumpen(0, 0.62, 0, 0.34, '#5f9a3a', z, 0.2, 1, 0.95);
      b.klumpen(0.17, 0.5, 0.08, 0.22, '#6aa640', z, 0.25, 0);
      b.klumpen(-0.15, 0.52, -0.06, 0.21, '#538f35', z, 0.25, 0);
      b.klumpen(0.02, 0.88, -0.04, 0.18, '#74ad46', z, 0.25, 0);
    } else {
      b.klumpen(0, 0.64, 0, 0.38, '#5f9a3a', z, 0.12, 0, 0.95);
    }
  } else if (art === 'nadel') {
    b.zylinder(0, 0, 0, 0.05, 0.3, 5, stamm, 0.04);
    const n = lod === 0 ? 7 : 5;
    const stufen = lod === 0 ? 3 : 2;
    for (let i = 0; i < stufen; i++) {
      const r = 0.36 - i * 0.09;
      const y = 0.22 + i * 0.28;
      b.kegel(0, y, 0, r, 0.5 - i * 0.05, n, i % 2 ? '#2f5f37' : '#356a3c', 0, true);
    }
  } else if (art === 'birke') {
    b.zylinder(0, 0, 0, 0.04, 0.6, 5, '#e8e2d4', 0.03);
    if (lod === 0) {
      b.klumpen(0, 0.78, 0, 0.24, '#8fbf4a', z, 0.22, 1, 1.4);
      b.klumpen(0.1, 0.62, 0.05, 0.16, '#9ccc55', z, 0.25, 0, 1.3);
    } else {
      b.klumpen(0, 0.75, 0, 0.26, '#8fbf4a', z, 0.1, 0, 1.4);
    }
  } else if (art === 'palme') {
    // Gebogener Stamm aus Stücken, oben ein Fächer aus Wedeln.
    let x = 0;
    let y = 0;
    const n = lod === 0 ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const nx = x + 0.035 * (i + 1) * 0.6;
      b.mit(x, y, 0, 0, () => b.zylinder(0, 0, 0, 0.05 - i * 0.004, 0.2, 5, i % 2 ? '#8a6a44' : '#7a5c3a', 0.045 - i * 0.004), 1, 0, -0.12 - i * 0.03);
      x = nx;
      y += 0.19;
    }
    const wedel = lod === 0 ? 7 : 5;
    for (let i = 0; i < wedel; i++) {
      const a = (i / wedel) * Math.PI * 2;
      b.mit(x, y, 0, a, () => {
        b.dreieck([0, 0, -0.06], [0.55, -0.2, 0], [0, 0.02, 0.06], i % 2 ? '#4f9a3a' : '#5fae44');
        b.dreieck([0, 0.02, 0.06], [0.55, -0.2, 0], [0, 0, -0.06], '#3f7a2e');
      });
    }
  } else if (art === 'busch') {
    b.klumpen(0, 0.14, 0, 0.2, '#5a9338', z, 0.25, lod === 0 ? 1 : 0, 0.75);
    if (lod === 0) b.klumpen(0.13, 0.1, 0.05, 0.13, '#679f3e', z, 0.25, 1, 0.8);
  } else if (art === 'fels') {
    b.klumpen(0, 0.05, 0, 0.3, '#8e897e', z, 0.3, lod === 0 ? 1 : 0, 0.6, 0.6);
    if (lod === 0) b.klumpen(0.22, 0.02, 0.12, 0.16, '#7f7a70', z, 0.3, 0, 0.6, 0.6);
  } else if (art === 'gras') {
    // Ein Büschel aus sieben schmalen Halmen.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + z() * 0.6;
      const h = 0.09 + z() * 0.06;
      const r = 0.035 + z() * 0.03;
      const f = z() < 0.5 ? '#8cbb4e' : '#a3c85e';
      b.mit(Math.cos(a) * r, 0, Math.sin(a) * r, a, () => {
        b.dreieck([-0.018, 0, 0], [0.018, 0, 0], [0.04, h, 0.01], f);
        b.dreieck([0.018, 0, 0], [-0.018, 0, 0], [0.04, h, 0.01], '#76a843');
      });
    }
  }
  if (art !== 'gras') b.verdecke(0.3, 0.35);
  return b.geometrie();
}

interface Eintrag {
  x: number;
  y: number;
  z: number;
  dreh: number;
  s: number;
  r: number;
  g: number;
  b: number;
}

const ARTEN: Art[] = ['laub', 'nadel', 'birke', 'palme', 'busch', 'fels'];
const AUS_BAUM: Record<number, Art> = { [BAUM.laub]: 'laub', [BAUM.nadel]: 'nadel', [BAUM.birke]: 'birke', [BAUM.palme]: 'palme', [BAUM.busch]: 'busch' };
const KAP: Record<Art, number> = { laub: 9000, nadel: 6000, birke: 3000, palme: 800, busch: 3000, fels: 3000, gras: 6000 };
/** Ab diesem Abstand zur Kamera die einfache Form. */
const LOD_WEIT: Record<Qualitaet, number> = { hoch: 42, mittel: 30, niedrig: 20 };
/** Grasbüschel nur bis hier (nur „hoch“). */
const GRAS_WEIT = 26;

export class Vegetation implements Teil {
  readonly objekt = new THREE.Group();
  private stoff: THREE.MeshLambertMaterial;
  private grasStoff: THREE.MeshLambertMaterial;
  private toepfe = new Map<string, Instanzen>();
  /** Je Kachel und Art die Einträge. */
  private kacheln: Map<Art, Eintrag[]>[] = [];
  private kx = 0;
  /** Töpfe neu füllen (Kamera bewegt oder Karte geändert); sonst bleiben sie wie im letzten Bild. */
  private neuFuellen = true;
  private letzteKamera = new THREE.Matrix4();
  private letzteStufe = '';
  private welt: WeltDaten;
  private m = new Float32Array(16);
  private grasZiel = { x: -999, z: -999 };
  private gras: Eintrag[] = [];
  /** Gebäudebelegung, mit der `gras` gestreut wurde (siehe `belegung`). */
  private grasBelegung = 0;

  constructor(welt: WeltDaten, g: Gemeinsam) {
    this.welt = welt;
    this.objekt.name = 'vegetation';
    this.stoff = patche(new THREE.MeshLambertMaterial({ vertexColors: true }), g, { name: 'brosiedler-baum', vertexForm: WIND });
    this.grasStoff = patche(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), g, { name: 'brosiedler-gras', vertexForm: GRAS_WIND });
    for (const art of [...ARTEN, 'gras' as Art]) {
      for (let lod = 0; lod < 2; lod++) {
        if (art === 'gras' && lod > 0) continue;
        const geo = baumGeometrie(art, lod, 17 + ARTEN.indexOf(art) * 31);
        const t = new Instanzen(geo, art === 'gras' ? this.grasStoff : this.stoff, KAP[art], true);
        t.mesh.castShadow = art !== 'gras' && art !== 'fels';
        t.mesh.receiveShadow = true;
        this.toepfe.set(`${art}-${lod}`, t);
        this.objekt.add(t.mesh);
      }
    }
    this.baue(welt);
  }

  private baue(w: WeltDaten): void {
    this.welt = w;
    this.grasZiel = { x: -999, z: -999 };
    const [nx, ny] = kachelZahl(w);
    this.kx = nx;
    this.kacheln = Array.from({ length: nx * ny }, () => new Map<Art, Eintrag[]>());
    for (let k = 0; k < nx * ny; k++) this.baueKachel(w, k);
    this.neuFuellen = true;
  }

  /** Teil-Update: nur die Kacheln mit geänderten Feldern neu bestücken. */
  karteGeaendert(w: WeltDaten, felder: number[] | null): void {
    if (!felder || kachelZahl(w)[0] !== this.kx) {
      this.baue(w);
      return;
    }
    this.welt = w;
    for (const k of kachelnVon(w, felder)) this.baueKachel(w, k);
    this.neuFuellen = true;
    // Gras neu streuen: Es stünde sonst auf der frisch gezogenen Straße und an der alten Höhe.
    this.grasZiel = { x: -999, z: -999 };
  }

  /**
   * Fingerabdruck der Gebäudebelegung (Lage und Größe). Gebäude kommen ohne `version` in jedem
   * Bild neu; ändert sich die Belegung, muss das Gras darunter weg (oder auf dem Abriss neu wachsen).
   */
  private static belegung(w: WeltDaten): number {
    let h = w.gebaeude.length | 0;
    for (const g of w.gebaeude) h = (Math.imul(h, 31) + Math.imul(g.x + 1, 73856093) + Math.imul(g.y + 1, 19349663) + g.groesse) | 0;
    return h;
  }

  private baueKachel(w: WeltDaten, k: number): void {
    const karte = new Map<Art, Eintrag[]>();
    this.kacheln[k] = karte;
    const farbe = new THREE.Color();
    const kx = k % this.kx;
    const ky = (k - kx) / this.kx;
    const x0 = kx * CHUNK;
    const y0 = ky * CHUNK;
    for (let y = y0; y < Math.min(w.hoehe, y0 + CHUNK); y++) {
      for (let x = x0; x < Math.min(w.breite, x0 + CHUNK); x++) {
        const f = y * w.breite + x;
        const baum = w.baum[f];
        const bo = w.boden[f];
        const h1 = hash01(x, y);
        const h2 = hash01(y + 1013, x + 7);
        let art: Art | null = baum ? (AUS_BAUM[baum] ?? 'laub') : null;
        // Felsbrocken auf Fels und Bergen, ein paar am Strand.
        if (!art && !w.strasse[f]) {
          if ((bo === BODEN.fels && h1 < 0.22) || (bo === BODEN.berg && h1 < 0.08) || (bo === BODEN.strand && h1 < 0.012)) art = 'fels';
        }
        if (!art) continue;
        const px = x + 0.5 + (h1 - 0.5) * 0.5;
        const pz = y + 0.5 + (h2 - 0.5) * 0.5;
        const py = hoeheAn(w, px, pz);
        if (py < 0.05 && art !== 'fels') continue;
        const groesse = art === 'fels' ? 0.6 + h2 * 1.2 : art === 'busch' ? 0.8 + h1 * 0.6 : 0.85 + h2 * 0.5;
        // Farbschwankung je Baum: etwas heller/dunkler, mal gelblicher.
        const v = 0.86 + h1 * 0.26;
        farbe.setRGB(v * (0.95 + h2 * 0.12), v, v * (0.9 + h1 * 0.1));
        let liste = karte.get(art);
        if (!liste) karte.set(art, (liste = []));
        liste.push({ x: px, y: py - 0.03, z: pz, dreh: h2 * Math.PI * 2, s: groesse, r: farbe.r, g: farbe.g, b: farbe.b });
        // Dichter Wald: ein zweiter, kleinerer Baum im selben Feld.
        if (art !== 'fels' && art !== 'busch' && art !== 'palme' && hash01(x * 3 + 1, y * 5 + 2) < 0.35) {
          const qx = x + 0.5 - (h1 - 0.5) * 0.6;
          const qz = y + 0.5 - (h2 - 0.5) * 0.6 + 0.2;
          liste.push({ x: qx, y: hoeheAn(w, qx, qz) - 0.03, z: qz, dreh: h1 * 6.28, s: groesse * 0.72, r: farbe.r * 0.95, g: farbe.g, b: farbe.b * 0.95 });
        }
      }
    }
  }

  aktualisiere(b: Bild): void {
    const belegung = Vegetation.belegung(b.welt);
    if (belegung !== this.grasBelegung) {
      this.grasBelegung = belegung;
      this.grasZiel = { x: -999, z: -999 };
      this.neuFuellen = true;
    }
    // Bäume stehen still (Wind macht der Shader): Nur neu sortieren, wenn sich die Kamera bewegt hat.
    const m = b.kamera.matrixWorld;
    if (!this.neuFuellen && this.letzteStufe === b.qualitaet && m.equals(this.letzteKamera)) return;
    this.neuFuellen = false;
    this.letzteKamera.copy(m);
    this.letzteStufe = b.qualitaet;
    const zaehler = new Map<string, number>();
    for (const k of this.toepfe.keys()) zaehler.set(k, 0);
    const weit = LOD_WEIT[b.qualitaet];
    const cx = b.kameraPos.x;
    const cy = b.kameraPos.y;
    const cz = b.kameraPos.z;
    const ny = this.kacheln.length / this.kx;
    // Größere Abstände: Büsche und Felsen fallen zuerst weg.
    const buschWeit = b.qualitaet === 'niedrig' ? 50 : 110;
    for (let ky = 0; ky < ny; ky++) {
      for (let kx = 0; kx < this.kx; kx++) {
        const mx = (kx + 0.5) * CHUNK;
        const mz = (ky + 0.5) * CHUNK;
        if (!kugelSichtbar(b.frustum, mx, 2, mz, CHUNK * 0.75 + 4)) continue;
        const karte = this.kacheln[ky * this.kx + kx];
        for (const [art, liste] of karte) {
          for (const e of liste) {
            const r = e.s * 0.9;
            if (!kugelSichtbar(b.frustum, e.x, e.y + 0.5, e.z, r + 1.5)) continue;
            const d = Math.hypot(e.x - cx, e.y - cy, e.z - cz);
            if ((art === 'busch' || art === 'fels') && d > buschWeit) continue;
            const lod = d < weit ? 0 : 1;
            const key = `${art}-${lod}`;
            const t = this.toepfe.get(key)!;
            const i = zaehler.get(key)!;
            schreibeMatrix(this.m, 0, e.x, e.y, e.z, e.dreh, e.s);
            if (t.setze(i, this.m, 0, 0, 0, 0, 0, e.r, e.g, e.b)) zaehler.set(key, i + 1);
          }
        }
      }
    }
    // Grasbüschel nah an der Kamera, nur bei „hoch“.
    const grasTopf = this.toepfe.get('gras-0')!;
    let ng = 0;
    if (b.qualitaet === 'hoch' && b.abstand < 30) {
      if (Math.hypot(b.ziel.x - this.grasZiel.x, b.ziel.z - this.grasZiel.z) > 3) this.streueGras(b.ziel.x, b.ziel.z);
      for (const e of this.gras) {
        if (!kugelSichtbar(b.frustum, e.x, e.y, e.z, 0.4)) continue;
        schreibeMatrix(this.m, 0, e.x, e.y, e.z, e.dreh, e.s);
        if (grasTopf.setze(ng, this.m, 0, 0, 0, 0, 0, e.r, e.g, e.b)) ng++;
      }
    }
    zaehler.set('gras-0', ng);
    for (const [k, t] of this.toepfe) t.schliesse(zaehler.get(k) ?? 0);
  }

  /** Gras auf Wiesen rund um das Blickziel — fest je Feld, damit es nicht springt. */
  private streueGras(x0: number, z0: number): void {
    this.grasZiel = { x: x0, z: z0 };
    const w = this.welt;
    this.gras = [];
    const r = GRAS_WEIT;
    const belegt = new Uint8Array(w.breite * w.hoehe);
    for (const g of w.gebaeude) for (let j = g.y; j < g.y + g.groesse; j++) for (let i = g.x; i < g.x + g.groesse; i++) belegt[j * w.breite + i] = 1;
    for (let y = Math.max(0, Math.floor(z0 - r)); y < Math.min(w.hoehe, z0 + r); y++) {
      for (let x = Math.max(0, Math.floor(x0 - r)); x < Math.min(w.breite, x0 + r); x++) {
        const f = y * w.breite + x;
        const bo = w.boden[f];
        if ((bo !== BODEN.wiese && bo !== BODEN.huegel && bo !== BODEN.waldboden) || w.strasse[f]) continue;
        if (belegt[f]) continue;
        for (let k = 0; k < 3; k++) {
          const h1 = hash01(x * 7 + k, y * 13 + 3);
          if (h1 > 0.75) continue;
          const h2 = hash01(y * 5 + k * 11, x * 3 + 1);
          const px = x + h1 * 1.33;
          const pz = y + h2;
          const v = 0.85 + h2 * 0.3;
          this.gras.push({ x: px, y: hoeheAn(w, px, pz) - 0.01, z: pz, dreh: h1 * 6.28, s: 0.6 + h2 * 0.5, r: v, g: v, b: v * 0.9 });
        }
      }
    }
  }

  entsorge(): void {
    // `entsorge` gibt die Hülle samt geteilter Puffer frei; die Quellgeometrie war nie auf der GPU.
    for (const t of this.toepfe.values()) t.entsorge();
    this.stoff.dispose();
    this.grasStoff.dispose();
  }
}
