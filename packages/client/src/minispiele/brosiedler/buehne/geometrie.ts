/**
 * Kleiner Baukasten für Low-Poly-Formen mit Eckfarben: Quader, Satteldach,
 * Walmdach, Zylinder, Kegel, Klumpen. Alles flach schattiert (jede Fläche
 * eigene Ecken), wie es zum Diorama-Look passt, und mit zwei Zusatzkanälen
 * je Ecke:
 *
 * - `aGlanz` (0/1): Fenster, die nachts leuchten.
 * - `aTeil`: frei belegbar (Glied einer Figur, Rotorblatt der Mühle …).
 */

import * as THREE from 'three';

const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/**
 * Wandelt quantisierte Attribute (KHR_mesh_quantization: Int16/Int8, normiert)
 * in Float32 um. Muss vor `applyMatrix4` laufen: Auf normierten Int16-Werten
 * schneidet three alles über 1 ab, ein Haus mit Grundfläche 2 bekäme sonst
 * abgeschnittene Ecken (darum waren die Modelle bis zum 05.12.2026 float).
 */
export function alsFloat(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.getAttribute(name);
    if (a.array instanceof Float32Array && !a.normalized && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
    const k = a.itemSize;
    const neu = new Float32Array(a.count * k);
    for (let i = 0; i < a.count; i++) {
      neu[i * k] = a.getX(i);
      if (k > 1) neu[i * k + 1] = a.getY(i);
      if (k > 2) neu[i * k + 2] = a.getZ(i);
      if (k > 3) neu[i * k + 3] = a.getW(i);
    }
    geo.setAttribute(name, new THREE.BufferAttribute(neu, k));
  }
  return geo;
}

export interface Stil {
  glanz?: number;
  teil?: number;
}

export class Bauer {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  glanz: number[] = [];
  teil: number[] = [];
  private stapel: THREE.Matrix4[] = [new THREE.Matrix4()];
  private nm = new THREE.Matrix3();
  stil: Stil = {};

  get m(): THREE.Matrix4 {
    return this.stapel[this.stapel.length - 1];
  }

  /** Verschieben/Drehen/Skalieren für alles, was in `f` entsteht. */
  mit(x: number, y: number, z: number, drehY: number, f: () => void, s = 1, drehX = 0, drehZ = 0): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(drehX, drehY, drehZ, 'YXZ')),
      new THREE.Vector3(s, s, s),
    );
    this.stapel.push(this.m.clone().multiply(m));
    f();
    this.stapel.pop();
  }

  mitStil(s: Stil, f: () => void): void {
    const alt = this.stil;
    this.stil = { ...alt, ...s };
    f();
    this.stil = alt;
  }

  /** Dreieck in Gegenuhrzeigersinn (von außen gesehen). */
  dreieck(a: number[], b: number[], c: number[], farbe: THREE.ColorRepresentation, hell = 1): void {
    _c.set(farbe).multiplyScalar(hell);
    const m = this.m;
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _n.crossVectors(_a, _b);
    this.nm.getNormalMatrix(m);
    _n.applyMatrix3(this.nm).normalize();
    for (const p of [a, b, c]) {
      _v.set(p[0], p[1], p[2]).applyMatrix4(m);
      this.pos.push(_v.x, _v.y, _v.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(_c.r, _c.g, _c.b);
      this.glanz.push(this.stil.glanz ?? 0);
      this.teil.push(this.stil.teil ?? 0);
    }
  }

  viereck(a: number[], b: number[], c: number[], d: number[], farbe: THREE.ColorRepresentation, hell = 1): void {
    this.dreieck(a, b, c, farbe, hell);
    this.dreieck(a, c, d, farbe, hell);
  }

  /** Quader mit Mitte unten (cx, y0, cz). `farben`: oben, Seiten, unten weggelassen. */
  quader(cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, farbe: THREE.ColorRepresentation, oben?: THREE.ColorRepresentation, unten = false): void {
    const x0 = cx - sx / 2;
    const x1 = cx + sx / 2;
    const z0 = cz - sz / 2;
    const z1 = cz + sz / 2;
    const y1 = y0 + sy;
    const o = oben ?? farbe;
    this.viereck([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], o, 1.04);
    this.viereck([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], farbe, 1);
    this.viereck([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], farbe, 0.92);
    this.viereck([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], farbe, 0.97);
    this.viereck([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], farbe, 0.95);
    if (unten) this.viereck([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], farbe, 0.8);
  }

  /**
   * Satteldach über einem Rechteck (First entlang X), mit Überstand `ue`.
   * Giebeldreiecke in `giebel`-Farbe.
   */
  satteldach(cx: number, y0: number, cz: number, sx: number, sz: number, h: number, dach: THREE.ColorRepresentation, giebel: THREE.ColorRepresentation, ue = 0.06): void {
    const x0 = cx - sx / 2 - ue;
    const x1 = cx + sx / 2 + ue;
    const z0 = cz - sz / 2 - ue;
    const z1 = cz + sz / 2 + ue;
    const y1 = y0 + h;
    const yr = y0 - ue * 0.6;
    // Dachflächen
    this.viereck([x0, yr, z1], [x1, yr, z1], [x1, y1, cz], [x0, y1, cz], dach, 1);
    this.viereck([x1, yr, z0], [x0, yr, z0], [x0, y1, cz], [x1, y1, cz], dach, 0.86);
    // Unterseite des Überstands (dunkel)
    this.viereck([x0, yr, z0], [x1, yr, z0], [x1, y0, cz - sz / 2], [x0, y0, cz - sz / 2], dach, 0.45);
    this.viereck([x1, yr, z1], [x0, yr, z1], [x0, y0, cz + sz / 2], [x1, y0, cz + sz / 2], dach, 0.45);
    // Giebel
    const gx0 = cx - sx / 2;
    const gx1 = cx + sx / 2;
    this.dreieck([gx1, y0, cz + sz / 2], [gx1, y0, cz - sz / 2], [gx1, y1 - ue, cz], giebel, 0.97);
    this.dreieck([gx0, y0, cz - sz / 2], [gx0, y0, cz + sz / 2], [gx0, y1 - ue, cz], giebel, 0.93);
  }

  /** Walmdach: vier geneigte Flächen, First kürzer als das Haus. */
  walmdach(cx: number, y0: number, cz: number, sx: number, sz: number, h: number, dach: THREE.ColorRepresentation, ue = 0.06): void {
    const x0 = cx - sx / 2 - ue;
    const x1 = cx + sx / 2 + ue;
    const z0 = cz - sz / 2 - ue;
    const z1 = cz + sz / 2 + ue;
    const y1 = y0 + h;
    const yr = y0 - ue * 0.6;
    const f = Math.max(0, (sx - sz) / 2);
    this.viereck([x0, yr, z1], [x1, yr, z1], [cx + f, y1, cz], [cx - f, y1, cz], dach, 1);
    this.viereck([x1, yr, z0], [x0, yr, z0], [cx - f, y1, cz], [cx + f, y1, cz], dach, 0.84);
    this.dreieck([x1, yr, z1], [x1, yr, z0], [cx + f, y1, cz], dach, 0.93);
    this.dreieck([x0, yr, z0], [x0, yr, z1], [cx - f, y1, cz], dach, 0.9);
    this.viereck([x0, yr, z0], [x1, yr, z0], [x1, yr, z1], [x0, yr, z1], dach, 0.4);
  }

  /** Pyramide/Kegel mit `n` Seiten. */
  kegel(cx: number, y0: number, cz: number, r: number, h: number, n: number, farbe: THREE.ColorRepresentation, rOben = 0, boden = false): void {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r];
      const p1 = [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r];
      const hell = 0.86 + 0.14 * Math.cos(a0 - 0.8);
      if (rOben > 0) {
        const q0 = [cx + Math.cos(a0) * rOben, y0 + h, cz + Math.sin(a0) * rOben];
        const q1 = [cx + Math.cos(a1) * rOben, y0 + h, cz + Math.sin(a1) * rOben];
        this.viereck(p1, p0, q0, q1, farbe, hell);
        this.dreieck([cx, y0 + h, cz], q1, q0, farbe, 1.04);
      } else {
        this.dreieck(p1, p0, [cx, y0 + h, cz], farbe, hell);
      }
      if (boden) this.dreieck([cx, y0, cz], p0, p1, farbe, 0.7);
    }
  }

  zylinder(cx: number, y0: number, cz: number, r: number, h: number, n: number, farbe: THREE.ColorRepresentation, rOben = r): void {
    this.kegel(cx, y0, cz, r, h, n, farbe, rOben);
  }

  /** Unregelmäßiger Klumpen (Baumkrone, Fels, Busch): Ikosaeder mit verschobenen Ecken. */
  klumpen(cx: number, cy: number, cz: number, r: number, farbe: THREE.ColorRepresentation, zufall: () => number, ruck = 0.18, stufe = 1, sy = 1, dunkelUnten = 0.75): void {
    const g = new THREE.IcosahedronGeometry(1, stufe);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    // Gleiche Ecken gleich verschieben, sonst reißt die Form auf.
    const versatz = new Map<string, number>();
    const punkte: number[][] = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
      let s = versatz.get(k);
      if (s === undefined) {
        s = 1 + (zufall() - 0.5) * 2 * ruck;
        versatz.set(k, s);
      }
      punkte.push([cx + x * r * s, cy + y * r * s * sy, cz + z * r * s]);
    }
    for (let i = 0; i < punkte.length; i += 3) {
      const yMitte = (punkte[i][1] + punkte[i + 1][1] + punkte[i + 2][1]) / 3;
      const t = Math.max(0, Math.min(1, (yMitte - (cy - r * sy)) / (2 * r * sy)));
      this.dreieck(punkte[i], punkte[i + 1], punkte[i + 2], farbe, dunkelUnten + (1.08 - dunkelUnten) * t);
    }
    g.dispose();
  }

  /**
   * Abdunkeln nahe dem Boden — billige Umgebungsverdeckung, die Häuser und
   * Bäume „aufsetzen“ lässt statt zu schweben.
   */
  verdecke(bis: number, staerke = 0.3): void {
    for (let i = 0; i < this.pos.length / 3; i++) {
      const y = this.pos[i * 3 + 1];
      if (y >= bis) continue;
      const f = 1 - staerke * (1 - Math.max(0, y) / bis);
      this.col[i * 3] *= f;
      this.col[i * 3 + 1] *= f;
      this.col[i * 3 + 2] *= f;
    }
  }

  geometrie(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aGlanz', new THREE.Float32BufferAttribute(this.glanz, 1));
    g.setAttribute('aTeil', new THREE.Float32BufferAttribute(this.teil, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Glatt schattierte Variante: gleiche Ecken zusammenlegen und Normalen mitteln (Baumkronen nah). */
export function glaetten(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const summe = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    const s = summe.get(k) ?? [0, 0, 0];
    s[0] += n.getX(i);
    s[1] += n.getY(i);
    s[2] += n.getZ(i);
    summe.set(k, s);
  }
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    const s = summe.get(k)!;
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
  }
  n.needsUpdate = true;
  return g;
}
