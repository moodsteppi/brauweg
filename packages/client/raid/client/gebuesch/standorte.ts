// Wo Sträucher und Hecken stehen – je Feld von 32 m einmal aus der Bodenkarte gerechnet und dann behalten.
// Regeln wie in der alten Fassung (rasen.ts): nur im Gras, Sträucher am Wegrand und in Nestern, nie direkt an der Kante, kahle Plätze
// und Treppen frei. Hecken laufen jetzt als Linie im festen Abstand an der Rasenkante entlang statt als einzelne Quader im Raster:
// die Linie ist die Höhenlinie der weichgezeichneten Bodenkarte, deshalb rundet sie Ecken und setzt sich ins Nachbarfeld fort.
import { befall } from '../umwelt/befall.ts';
import { h2, rauschen, type UmweltKontext } from '../umwelt/typen.ts';
import type { Heckenart, Strauchart } from './formen.ts';

export const FELD = 32;
export interface Strauch { x: number; y: number; h: number; art: Strauchart; nr: number; dreh: number; sx: number; sy: number; hell: number; warm: number; befall: number; bluete: number }
/** Abschnitt einer Hecke von A nach B; na/nb = Querrichtung (Daten-Koordinaten), bogen = Strecke seit Beginn des Stücks */
export interface Hecke { ax: number; ay: number; ah: number; bx: number; by: number; bh: number; na: number; nb: number; hoeheA: number; hoeheB: number; breite: number; bogen: number; art: Heckenart; nr: number; hell: number; befall: number; ende: boolean }
export interface Feld { straeucher: Strauch[]; hecken: Hecke[] }

const GRAS = (k: number) => k === 4 || k === 10, HART = (k: number) => k === 1 || k === 2 || k === 7 || k === 11;
/** Plätze, deren Rasen auf den Fotos kahl ist [x0, y0, x1, y1] (wie rasen.ts) */
const KAHL: [number, number, number, number][] = [[-353, 842, -296, 925]]; // Waageplatz vor dem Obergericht
const kahl = (x: number, y: number) => KAHL.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);

const RAND = 4, SCHRITT = 0.5, N = (FELD + 2 * RAND) / SCHRITT + 1, WEICH = 5;
const KERN = (() => { const g: number[] = []; let s = 0; for (let i = -WEICH; i <= WEICH; i++) { g.push(Math.exp(-(i * i) / 8)); s += g[g.length - 1]; } return g.map((v) => v / s); })();
/** Anteil harter Fläche ringsum, bei dem die Hecke steht: rund 1,1 m hinter der Kante */
const LINIE = 0.14;
type P = [number, number];

export class Standorte {
  private roh = new Float32Array(N * N); private zeile = new Float32Array(N * N); private weich = new Float32Array(N * N); private gras = new Uint8Array(N * N);
  private baeume = new Map<number, number[]>();

  constructor(private k: UmweltKontext) { for (const [x, y] of k.baeume) { const s = Math.floor(x / 8) * 100003 + Math.floor(y / 8), l = this.baeume.get(s); if (l) l.push(x, y); else this.baeume.set(s, [x, y]); } }

  private amBaum(x: number, y: number, r: number) {
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) for (let j = Math.floor((y - r) / 8); j <= Math.floor((y + r) / 8); j++) {
      const l = this.baeume.get(i * 100003 + j); if (l) for (let q = 0; q < l.length; q += 2) if (Math.hypot(l[q] - x, l[q + 1] - y) < r) return true;
    }
    return false;
  }

  /** Rechnet ein Feld in kleinen Schritten (jeder yield eine Stelle zum Aufhören, zusammen rund 3 ms). Ergebnis null, solange die
   *  Bodenkarte dort noch fehlt. Die Zwischenfelder gibt es nur einmal: immer erst ein Feld fertig rechnen, dann das nächste */
  *feld(i: number, j: number): Generator<void, Feld | null> {
    const x0 = i * FELD, y0 = j * FELD, { k, roh, zeile, weich, gras } = this; let irgend = false;
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const kl = k.klasse(x0 - RAND + a * SCHRITT, y0 - RAND + b * SCHRITT); if (kl < 0) return null;
      const g = GRAS(kl); gras[b * N + a] = g ? 1 : 0; roh[b * N + a] = g ? 0 : HART(kl) ? 1 : 0.35; irgend ||= g; if (!a && b % 6 === 5) yield;
    }
    const aus: Feld = { straeucher: [], hecken: [] }; if (!irgend) return aus;
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { let s = 0; for (let q = -WEICH; q <= WEICH; q++) s += KERN[q + WEICH] * roh[b * N + Math.min(N - 1, Math.max(0, a + q))]; zeile[b * N + a] = s; if (!a && b % 20 === 19) yield; }
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { let s = 0; for (let q = -WEICH; q <= WEICH; q++) s += KERN[q + WEICH] * zeile[Math.min(N - 1, Math.max(0, b + q)) * N + a]; weich[b * N + a] = s; if (!a && b % 20 === 19) yield; }
    yield; yield* this.heckenLinien(x0, y0, aus);
    yield* this.straeucher(x0, y0, aus);
    return aus;
  }

  /** steht an diesem Punkt der Linie eine Hecke? hängt nur von der Lage ab, damit Nachbarfelder dasselbe sagen */
  private heckenPlatz(x: number, y: number) {
    if (rauschen(x + 300, y, 35) < 0.5 || rauschen(x - 60, y + 90, 7) < 0.16 || kahl(x, y)) return false;
    const { k } = this;
    if (!GRAS(k.klasse(x, y)) || this.amBaum(x, y, 0.75)) return false;
    // Platz dahinter: auf einem Rasenstreifen unter gut zwei Metern stünde sie im Weg
    let gras = 0; for (let w = 0; w < 8; w++) if (GRAS(k.klasse(x + Math.cos(w * 0.785) * 1.7, y + Math.sin(w * 0.785) * 1.7))) gras++;
    return gras >= 4 && !k.frei(x, y);
  }

  private *heckenLinien(x0: number, y0: number, aus: Feld): Generator<void> {
    const { weich } = this, S = 2, n = (N - 1) / S, folge = new Map<number, [number, number, number]>(), start = new Set<number>(); // Kante → [nächste Kante, x, y]
    const wert = (a: number, b: number) => weich[b * S * N + a * S] - LINIE, ort = (a: number, b: number): P => [x0 - RAND + a * S * SCHRITT, y0 - RAND + b * S * SCHRITT];
    // Kantennummer: waagrecht (a,b)–(a+1,b) gerade, senkrecht (a,b)–(a,b+1) ungerade
    const kw = (a: number, b: number) => (b * (n + 1) + a) * 2, ks = (a: number, b: number) => (b * (n + 1) + a) * 2 + 1;
    const punkt = new Map<number, P>();
    const schnitt = (id: number, a: number, b: number, c: number, d: number) => { if (!punkt.has(id)) { const v = wert(a, b), w = wert(c, d), t = v / (v - w), p = ort(a, b), q = ort(c, d); punkt.set(id, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } return id; };
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const v = [wert(a, b) > 0, wert(a + 1, b) > 0, wert(a + 1, b + 1) > 0, wert(a, b + 1) > 0], z = Number(v[0]) + Number(v[1]) * 2 + Number(v[2]) * 4 + Number(v[3]) * 8; if (z === 0 || z === 15) continue;
      const u = () => schnitt(kw(a, b), a, b, a + 1, b), r = () => schnitt(ks(a + 1, b), a + 1, b, a + 1, b + 1), o = () => schnitt(kw(a, b + 1), a, b + 1, a + 1, b + 1), l = () => schnitt(ks(a, b), a, b, a, b + 1);
      // hartes Gebiet immer links der Linie
      const paare: [number, number][] = z === 1 ? [[u(), l()]] : z === 2 ? [[r(), u()]] : z === 3 ? [[r(), l()]] : z === 4 ? [[o(), r()]] : z === 6 ? [[o(), u()]] : z === 7 ? [[o(), l()]] : z === 8 ? [[l(), o()]]
        : z === 9 ? [[u(), o()]] : z === 11 ? [[r(), o()]] : z === 12 ? [[l(), r()]] : z === 13 ? [[u(), r()]] : z === 14 ? [[l(), u()]] : z === 5 ? [[u(), r()], [o(), l()]] : [[r(), o()], [l(), u()]];
      for (const [von, nach] of paare) { const p = punkt.get(von)!; folge.set(von, [nach, p[0], p[1]]); start.add(von); }
    }
    for (const f of folge.values()) start.delete(f[0]);
    const kette = (von: number) => { const l: P[] = []; let e: number | undefined = von; while (e !== undefined) { const f = folge.get(e); if (!f) { l.push(punkt.get(e)!); break; } folge.delete(e); l.push([f[1], f[2]]); e = f[0]; } return l; };
    const ketten: P[][] = []; for (const s of start) if (folge.has(s)) ketten.push(kette(s)); while (folge.size) ketten.push(kette(folge.keys().next().value!));
    for (const roh of ketten) {
      yield;
      // zweimal glätten (nur Nachbarn, also in beiden Feldern gleich)
      let l = roh; for (let r = 0; r < 2; r++) l = l.map((p, i) => i && i < l.length - 1 ? [(l[i - 1][0] + p[0] * 2 + l[i + 1][0]) / 4, (l[i - 1][1] + p[1] * 2 + l[i + 1][1]) / 4] as P : p);
      let von = -1;
      for (let i = 0; i <= l.length; i++) {
        if (i % 24 === 23) yield;
        const steht = i < l.length && this.heckenPlatz(l[i][0], l[i][1]);
        if (steht && von < 0) von = i; if (steht || von < 0) continue;
        const st = l.slice(von, i); von = -1; let lang = 0; for (let q = 1; q < st.length; q++) lang += Math.hypot(st[q][0] - st[q - 1][0], st[q][1] - st[q - 1][1]);
        if (lang >= 2.6) { this.heckenStueck(st, x0, y0, aus); yield; }
      }
    }
  }

  /** ein zusammenhängendes Stück auf dieses Feld zuschneiden und in rund 1 m lange Abschnitte teilen */
  private heckenStueck(l: P[], x0: number, y0: number, aus: Feld) {
    const drin = (p: P) => p[0] >= x0 && p[0] < x0 + FELD && p[1] >= y0 && p[1] < y0 + FELD;
    const richtung = (p: P) => { // Laufrichtung der ganzen Linie rund um p, in beiden Feldern gleich
      let b = 0, bd = 1e9; l.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; b = i; } });
      const a = l[Math.max(0, b - 1)], c = l[Math.min(l.length - 1, b + 1)]; return Math.atan2(c[1] - a[1], c[0] - a[0]);
    };
    let st: P[] = [], anfang = false;
    const fertig = (schluss: boolean) => {
      if (st.length > 1) this.abschnitte(st, richtung, anfang, schluss, aus);
      st = [];
    };
    for (let i = 0; i < l.length; i++) {
      const p = l[i], hier = drin(p);
      if (i) {
        const a = l[i - 1], vorher = drin(a);
        if (hier !== vorher) { // Schnitt mit der Feldgrenze: aus denselben Punkten gerechnet wie im Nachbarfeld
          let t = 1; for (const [w, d] of [[x0, 0], [x0 + FELD, 0], [y0, 1], [y0 + FELD, 1]] as const) { const dv = p[d] - a[d]; if (dv === 0) continue; const q = (w - a[d]) / dv; if (q > 1e-6 && q < 1 - 1e-6 && drin([a[0] + (p[0] - a[0]) * (q + (hier ? 1e-6 : -1e-6)), a[1] + (p[1] - a[1]) * (q + (hier ? 1e-6 : -1e-6))])) t = q; }
          const s: P = [a[0] + (p[0] - a[0]) * t, a[1] + (p[1] - a[1]) * t];
          if (hier) { st = [s]; anfang = false; } else { st.push(s); fertig(false); }
        }
      }
      if (hier) { if (!st.length) anfang = i === 0; st.push(p); }
    }
    if (st.length) fertig(drin(l[l.length - 1]));
  }

  private abschnitte(st: P[], richtung: (p: P) => number, anfang: boolean, schluss: boolean, aus: Feld) {
    const { k } = this, weg = [0]; for (let i = 1; i < st.length; i++) weg.push(weg[i - 1] + Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]));
    const lang = weg[weg.length - 1]; if (lang < 0.25) return;
    const n = Math.max(1, Math.round(lang)), p: P[] = [], w: number[] = [], h: number[] = [], hoch: number[] = [];
    for (let i = 0, q = 0; i <= n; i++) {
      const s = (lang * i) / n; while (q < st.length - 2 && weg[q + 1] < s) q++;
      const t = Math.min(1, Math.max(0, (s - weg[q]) / Math.max(1e-6, weg[q + 1] - weg[q]))), pt: P = [st[q][0] + (st[q + 1][0] - st[q][0]) * t, st[q][1] + (st[q + 1][1] - st[q][1]) * t];
      p.push(pt); w.push(richtung(pt)); h.push(k.hoehe(pt[0], pt[1]) - 0.03);
      // Höhe je Grundstück verschieden, sanfter Übergang; verwildert höher und unruhiger
      const b = befall(pt[0], pt[1]); hoch.push(0.95 + rauschen(pt[0], pt[1] + 99, 26) * 0.65 + b * (0.25 + rauschen(pt[0] + 5, pt[1], 2.5) * 0.45));
    }
    for (let i = 0; i < n; i++) {
      const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2, sorte = rauschen(mx + 811, my - 433, 48), art: Heckenart = sorte < 0.42 ? 'liguster' : sorte < 0.72 ? 'hainbuche' : 'lorbeer';
      const breite = 0.36 + rauschen(mx - 40, my + 700, 40) * 0.1, bf = befall(mx, my), hell = 0.86 + h2(mx * 3, my * 3) * 0.22, z = Math.floor(h2(mx * 7, my * 5) * 1000);
      aus.hecken.push({ ax: p[i][0], ay: p[i][1], ah: h[i], bx: p[i + 1][0], by: p[i + 1][1], bh: h[i + 1], na: w[i], nb: w[i + 1], hoeheA: hoch[i], hoeheB: hoch[i + 1], breite, bogen: weg[0] + (lang * i) / n, art, nr: z, hell, befall: bf, ende: false });
      for (const e of [i === 0 && anfang ? 0 : -1, i === n - 1 && schluss ? 1 : -1]) if (e >= 0) { // Kopfenden: ein Meter „Linie“ über das Ende hinaus, die Kappe nutzt davon 27 cm
        const q = p[i + e], r = e ? w[i + 1] : w[i] + Math.PI;
        aus.hecken.push({ ax: q[0], ay: q[1], ah: h[i + e], bx: q[0] + Math.cos(r), by: q[1] + Math.sin(r), bh: h[i + e], na: r, nb: r, hoeheA: hoch[i + e], hoeheB: hoch[i + e], breite, bogen: 0, art, nr: 0, hell, befall: bf, ende: true });
      }
    }
  }

  private *straeucher(x0: number, y0: number, aus: Feld): Generator<void> {
    const { k } = this, s = 2.3, hart = (x: number, y: number) => this.weich[Math.round((y - y0 + RAND) / SCHRITT) * N + Math.round((x - x0 + RAND) / SCHRITT)];
    for (let j = Math.floor(y0 / s); j <= Math.ceil((y0 + FELD) / s); j++) for (let i = Math.floor(x0 / s); i <= Math.ceil((x0 + FELD) / s); i++) {
      if (i % 5 === 0) yield;
      const x = (i + h2(i * 3, j + 9)) * s, y = (j + h2(i + 4, j * 3)) * s; if (x < x0 || y < y0 || x >= x0 + FELD || y >= y0 + FELD || !GRAS(k.klasse(x, y))) continue;
      const f = hart(x, y); if (f > 0.1) continue; // näher als gut 1,3 m an der Kante ragte er über den Weg
      let rand = false; for (let w = 0; w < 8 && !rand; w++) rand = !GRAS(k.klasse(x + Math.cos(w * 0.785) * 3.2, y + Math.sin(w * 0.785) * 3.2));
      const bf = befall(x, y), nest = rauschen(x, y, 14), gruppe = rauschen(x + 210, y - 90, 8);
      // am Wegrand in Gruppen mit Lücken statt gleichmäßig verstreut, sonst in Nestern; verwildert fast überall
      const chance = (nest > 0.68 ? 0.62 : rand ? (gruppe > 0.52 ? 0.62 : 0.1) : 0.025) + bf * (0.2 + gruppe * 0.5); if (h2(i * 17, j * 31) > chance) continue;
      if (kahl(x, y) || this.amBaum(x, y, 0.9) || k.frei(x, y) || aus.hecken.some((h) => Math.hypot((h.ax + h.bx) / 2 - x, (h.ay + h.by) / 2 - y) < 1.25)) continue;
      const z = h2(i * 41, j * 43), z2 = h2(i * 5, j * 9), gegend = rauschen(x + 700, y - 300, 16) * 0.75 + z * 0.25, innen = !rand && nest > 0.72;
      // Nachbarn meist dieselbe Art (gepflanzte Gruppen); im Wildwuchs Brombeere, Holunder, Sommerflieder
      const art: Strauchart = bf > 0.3 && z < 0.35 + bf * 0.45 ? (z2 < 0.55 ? 'brombeere' : z2 < 0.75 ? 'holunder' : z2 < 0.9 ? 'sommerflieder' : 'rose')
        : gegend < 0.27 ? 'lorbeer' : gegend < 0.38 ? 'blasenspiere' : gegend < 0.5 ? 'rose' : gegend < 0.6 ? 'hasel' : gegend < 0.68 ? 'buchs' : gegend < 0.78 ? 'sommerflieder' : 'holunder';
      const gr = (0.72 + z2 * 0.4 + (innen ? 0.14 : 0) + bf * 0.18) * (art === 'hasel' || art === 'holunder' ? 0.88 : 1);
      aus.straeucher.push({ x, y, h: k.hoehe(x, y) - 0.04, art, nr: Math.floor(z * 977), dreh: h2(j, i * 3) * 6.283, sx: gr * (0.92 + h2(i, j) * 0.2), sy: gr * (0.88 + h2(j, i) * 0.26), hell: 0.82 + h2(i * 29, j * 3) * 0.34, warm: h2(i * 7, j * 53), befall: bf, bluete: h2(i * 61, j * 23) < 0.6 ? 0.35 + h2(i * 11, j * 71) * 0.75 : 0 });
    }
  }
}
