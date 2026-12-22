// Bausteine für Tierkörper: Querschnitte entlang einer Achse, Flächen aus Stützpunkten, Röhren. Alles weich schattiert (Normalen aus der
// Fläche gerechnet), die Zeichnung kommt aus dem gemalten Fellbild (fell.ts), die Bewegung aus dem Shader (tiermaterial.ts).
// Modellachsen: +x vorn, +y oben, +z rechts vom Tier. Ursprung = Hüfte; der Boden liegt um die Beinlänge tiefer.
import * as THREE from 'three';

export type V3 = [number, number, number];
/** Gelenkarten, die tiermaterial.ts bewegt */
export const TEIL = { RUMPF: 0, HALS: 1, SCHWANZ: 2, BEIN: 3, FLUEGEL: 4, ZUGEKLAPPT: 5, PFOTE: 6, RUTE: 7, LEIB: 8, KOPF: 9, AUGE_RAUS: 10, AUGE_DRIN: 11 } as const;
/** Stoff: 0 Fell/Feder, 0…1 Schillern, 2 Auge, 3 Auge mit Nachtglimmen, 4 Horn/Haut (glatter), −1 offener Flügel (Unterseite liegt im Bild daneben) */
export interface Haut { teil: number; /** Biegeanteil 0…1 (Flügel: Abstand Schulter–Handgelenk) */ w?: number; /** Seite, Beinphase oder Nickanteil */ s?: number; stoff?: number; gelenk?: V3; /** Verdeckung 0 dunkel … 1 frei */ hell?: number; /** gehört zum Leib, den werkzeug/tiere_modelle.mjs in Baku zu einer Haut verschmilzt */ weich?: boolean }

export class Netzbau {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private teil: number[] = []; private gel: number[] = []; private idx: number[] = []; private weich: number[] = [];

  punkt(p: V3, u: number, v: number, h: Haut) {
    this.pos.push(...p); this.nor.push(0, 0, 0); this.uv.push(u, v);
    this.teil.push(h.teil, h.w ?? 0, h.s ?? 0, h.stoff ?? 0); this.gel.push(...(h.gelenk ?? [0, 0, 0]), h.hell ?? 1); this.weich.push(h.weich ? 1 : 0);
    return this.pos.length / 3 - 1;
  }
  dreieck(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  viereck(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }

  /** Gitter nu × nv; punkte liefern Ort, Bildlage und Haut. um = um die Fläche herum geschlossen (Röhre) */
  gitter(nu: number, nv: number, um: boolean, f: (i: number, j: number) => { p: V3; u: number; v: number; h: Haut }, wenden = false) {
    const start = this.pos.length / 3;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = f(i, j); this.punkt(q.p, q.u, q.v, q.h); }
    const nj = um ? nv : nv - 1;
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nj; j++) {
      const a = start + i * nv + j, b = start + i * nv + (j + 1) % nv, c = a + nv, d = b + nv;
      if (wenden) this.viereck(a, c, d, b); else this.viereck(a, b, d, c);
    }
    return start;
  }

  /** Röhre entlang einer Punktfolge mit Halbmesser je Punkt; Ende wahlweise als Spitze geschlossen */
  roehre(weg: V3[], r: (number | [number, number])[], seiten: number, u: (t: number, w: number) => [number, number], h: (t: number) => Haut, spitze = true, oben: V3 = [0, 1, 0]) {
    const n = weg.length, a = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3(), b = new THREE.Vector3();
    const start = this.gitter(n, seiten, true, (i, j) => {
      const v = weg[i], vor = weg[Math.min(n - 1, i + 1)], nach = weg[Math.max(0, i - 1)];
      t.set(vor[0] - nach[0], vor[1] - nach[1], vor[2] - nach[2]).normalize();
      a.set(...oben); if (Math.abs(a.dot(t)) > 0.95) a.set(1, 0, 0);
      q.crossVectors(t, a).normalize(); b.crossVectors(q, t).normalize();
      const w = (j / seiten) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), ri = r[i], rq = typeof ri === 'number' ? ri : ri[0], rb = typeof ri === 'number' ? ri : ri[1];
      const [uu, vv] = u(i / (n - 1), Math.abs(w > Math.PI ? 2 - w / Math.PI : w / Math.PI));
      return { p: [v[0] + b.x * c * rb + q.x * s * rq, v[1] + b.y * c * rb + q.y * s * rq, v[2] + b.z * c * rb + q.z * s * rq], u: uu, v: vv, h: h(i / (n - 1)) };
    }, false);
    if (spitze) {
      const e = weg[n - 1], [uu, vv] = u(1, 0), m = this.punkt(e, uu, vv, h(1));
      for (let j = 0; j < seiten; j++) this.dreieck(start + (n - 1) * seiten + j, start + (n - 1) * seiten + (j + 1) % seiten, m);
    }
    return start;
  }

  /** Halbkugel (Auge) an p mit Blickrichtung n */
  kuppel(p: V3, n: V3, r: number, ringe: number, seiten: number, uv: (rho: number, w: number) => [number, number], h: Haut, hoehe = 0.8) {
    const nn = new THREE.Vector3(...n).normalize(), a = new THREE.Vector3(0, 1, 0), q = new THREE.Vector3().crossVectors(a, nn).normalize(), b = new THREE.Vector3().crossVectors(nn, q);
    const [mu, mv] = uv(0, 0), m = this.punkt([p[0] + nn.x * r * hoehe, p[1] + nn.y * r * hoehe, p[2] + nn.z * r * hoehe], mu, mv, h);
    let vor = -1;
    for (let i = 1; i <= ringe; i++) {
      const phi = (i / ringe) * Math.PI / 2, rr = Math.sin(phi) * r, hh = Math.cos(phi) * r * hoehe, start = this.pos.length / 3;
      for (let j = 0; j < seiten; j++) {
        const w = (j / seiten) * Math.PI * 2, c = Math.cos(w) * rr, s = Math.sin(w) * rr, [u, v] = uv(i / ringe, w);
        this.punkt([p[0] + q.x * c + b.x * s + nn.x * hh, p[1] + q.y * c + b.y * s + nn.y * hh, p[2] + q.z * c + b.z * s + nn.z * hh], u, v, h);
      }
      for (let j = 0; j < seiten; j++) {
        const j2 = (j + 1) % seiten;
        if (vor < 0) this.dreieck(m, start + j, start + j2); else this.viereck(vor + j, start + j, start + j2, vor + j2);
      }
      vor = start;
    }
  }

  /** alles seit Ecke `ab` an der Mittelebene spiegeln und anhängen (linke Seite aus der rechten) */
  spiegeln(ab: number, idxAb: number, s?: (alt: number, teil: number) => number) {
    const n = this.pos.length / 3, versatz = n - ab;
    for (let i = ab; i < n; i++) {
      this.pos.push(this.pos[i * 3], this.pos[i * 3 + 1], -this.pos[i * 3 + 2]); this.nor.push(0, 0, 0); this.uv.push(this.uv[i * 2], this.uv[i * 2 + 1]);
      this.teil.push(this.teil[i * 4], this.teil[i * 4 + 1], s ? s(this.teil[i * 4 + 2], this.teil[i * 4]) : this.teil[i * 4 + 2], this.teil[i * 4 + 3]);
      this.gel.push(this.gel[i * 4], this.gel[i * 4 + 1], -this.gel[i * 4 + 2], this.gel[i * 4 + 3]); this.weich.push(this.weich[i]);
    }
    const m = this.idx.length;
    for (let k = idxAb; k < m; k += 3) this.idx.push(this.idx[k] + versatz, this.idx[k + 2] + versatz, this.idx[k + 1] + versatz);
  }
  get ecken() { return this.pos.length / 3; }
  get indexe() { return this.idx.length; }
  /** Punkte ab `ab` nachträglich verformen (Dellen, Fetzen) */
  verformen(ab: number, f: (p: V3, i: number) => V3) { for (let i = ab; i < this.pos.length / 3; i++) { const q = f([this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]], i); this.pos[i * 3] = q[0]; this.pos[i * 3 + 1] = q[1]; this.pos[i * 3 + 2] = q[2]; } }

  /** Normalen flächengewichtet; Ecken am selben Ort mit derselben Haut teilen sich die Normale (Naht am Rücken unsichtbar) */
  fertig(massstab = 1): THREE.BufferGeometry {
    const p = this.pos, n = this.nor, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let k = 0; k < this.idx.length; k += 3) {
      const [i, j, l] = [this.idx[k], this.idx[k + 1], this.idx[k + 2]];
      a.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); b.set(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]).sub(a); c.set(p[l * 3], p[l * 3 + 1], p[l * 3 + 2]).sub(a); b.cross(c);
      for (const e of [i, j, l]) { n[e * 3] += b.x; n[e * 3 + 1] += b.y; n[e * 3 + 2] += b.z; }
    }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; if (n[i] === 0 && n[i + 1] === 0 && n[i + 2] === 0) n[i + 1] = 1; }
    const g = new THREE.BufferGeometry(), f = (l: number[], m = 1) => { const x = new Float32Array(l.length); for (let i = 0; i < l.length; i++) x[i] = l[i] * m; return x; };
    // Flügel führen den Abstand zum Handgelenk mit, der wächst mit dem Maßstab
    const t = f(this.teil); if (massstab !== 1) for (let i = 0; i < t.length; i += 4) if (t[i] === TEIL.FLUEGEL) t[i + 1] *= massstab;
    g.setAttribute('position', new THREE.BufferAttribute(f(p, massstab), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(f(this.uv), 2));
    g.setAttribute('teil', new THREE.BufferAttribute(t, 4)); const gel = f(this.gel); for (let i = 0; i < gel.length; i++) if (i % 4 < 3) gel[i] *= massstab;
    g.setAttribute('gelenk', new THREE.BufferAttribute(gel, 4));
    g.userData.weich = this.weich;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    return g;
  }
}

/** weiche Kurve durch Stützwerte (Catmull-Rom), t 0…1 über die ganze Liste */
export function kurve(l: number[][], t: number): number[] {
  const n = l.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i;
  const a = l[Math.max(0, i - 1)], b = l[i], c = l[Math.min(n, i + 1)], d = l[Math.min(n, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
export const mische = (a: number, b: number, t: number) => a + (b - a) * t;
export const stufe = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** wiederholbarer Zufall für Formen und Malerei */
export const wuerfel = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
