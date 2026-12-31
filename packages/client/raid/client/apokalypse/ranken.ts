// Ranken: Efeu und wilder Wein, die Trieb für Trieb wachsen – unten aus dem Boden, an der Wand hoch, um Fenster herum, nie über Türen,
// oben an der Traufe entlang und als hängende Triebe wieder herunter. Der ausgefranste Umriss ergibt sich aus dem Wachsen selbst.
import * as THREE from 'three';
import { rauschen } from '../umwelt/typen.ts';
import { aufWand } from '../hausdetail/raster.ts';
import { LAUB, FLACH, Packer, strangPacks, type Pack, type StrangPack } from './stapel.ts';
import type { WandBild } from './waende.ts';

export interface Gewachsenes { laub: Pack[]; blatt: Pack[]; flach: Pack[]; strang: StrangPack[] }
const zufall = (saat: number) => { let s = (Math.floor(saat * 2147483) % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
/** Lage an der Fläche: basis (Z nach außen), in der Fläche gedreht, Spitze nach vorn gekippt, um die eigene Achse gerollt */
export const lageAn = (basis: THREE.Quaternion, dreh: number, kipp: number, roll: number) => qa.copy(basis).multiply(qb.setFromAxisAngle(Z, dreh)).multiply(qc.setFromAxisAngle(X, kipp)).multiply(qb.setFromAxisAngle(Y, roll));

/** Fläche, auf der etwas wächst: Wand (v hoch) oder Boden (u, v waagerecht) */
export interface Flaeche { punkt(u: number, v: number, a: number): [number, number, number]; basis: THREE.Quaternion; /** 0 frei, 1 nur ungern (Fenster), 2 gesperrt */ sperre(u: number, v: number): number; oben: number; boden: boolean; /** gekrümmte Flächen: Lage an der Stelle u */ drehen?(u: number): THREE.Quaternion }
interface Trieb { u: number; v: number; w: number; r: number; l: number; ord: number; /** dieser Trieb des Weins ist schon rot */ rot?: boolean }

const GRUEN: [number, number, number] = [1, 1, 1], ROT: [number, number, number] = [2, 0.62, 0.62];
/** Rot trägt der Wein im Sommer nur an einzelnen Trieben und in wenigen zusammenhängenden Zonen – gleichmäßig verteilt wirkt es von
 *  weitem wie bunte Tupfen */
const herbst = (f: Flaeche, u: number, v: number, t: Trieb, wein: boolean) => { if (!wein || f.boden) return GRUEN; if (t.rot) return ROT; const p = f.punkt(0, 0, 0); return rauschen(u + p[0] * 1.7, v * 0.8 - p[2] * 1.3, 2.6) > 0.86 ? ROT : GRUEN; };

export class Wuchs {
  readonly laub = new Packer(); readonly blatt = new Packer(); readonly flach = new Packer(); private s: number[] = [];
  /** wie oft eine Stelle schon belegt ist – begrenzt Überzeichnung */
  private dichte = new Map<number, number>();
  private grund = (u: number, v: number) => -1 - Math.floor(u / 0.8 + 500) * 4099 - Math.floor(v / 0.8 + 500);
  private strangZu(p: [number, number, number], q: [number, number, number], r0: number, r1: number) { this.s.push(p[0], p[1], p[2], r0, q[0], q[1], q[2], r1); }

  /** eine Pflanze; kraft 0…1 = Befall am Ort, hoehe = wie weit sie höchstens kommt */
  *pflanze(f: Flaeche, u0: number, v0: number, saat: number, kraft: number, hoehe: number, wein: boolean): Generator<void, void> {
    const z = zufall(saat), offen: Trieb[] = [], n = 1 + Math.floor(z() * 2.2 * kraft + kraft), ton = 0.86 + z() * 0.24, schritt = 0.24;
    const zelle = (u: number, v: number) => Math.floor(u / 0.4) * 4099 + Math.floor(v / 0.4) + (f.boden ? 5e7 : 0);
    for (let i = 0; i < n; i++) offen.push({ u: u0 + (z() - 0.5) * 0.35, v: v0, w: (z() - 0.5) * (f.boden ? 6.28 : 0.9), r: 0.012 + 0.02 * kraft * z(), l: hoehe * (0.6 + 0.5 * z()), ord: 0 });
    let zahl = 0;
    while (offen.length && zahl < 520) {
      const t = offen.pop()!; let l = 0, kreuzt = z() < 0.12 * kraft;
      while (l < t.l && zahl < 520) {
        t.w += (z() - 0.5) * 0.85; if (!f.boden) t.w *= t.ord ? 0.9 : 0.82; else t.w += (z() - 0.5) * 0.3;
        let uu = 0, vv = 0, frei = false;
        for (const d of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.0, -2.0]) { const w = t.w + d * (z() < 0.5 ? 1 : -1); uu = t.u + Math.sin(w) * schritt; vv = t.v + Math.cos(w) * schritt; const sp = f.sperre(uu, vv); if (sp === 0 || (sp === 1 && kreuzt)) { t.w = w; frei = true; break; } }
        if (!frei) { if (!f.boden && t.v > 1.2 && z() < 0.75) this.haenger(f, t.u, t.v, z, wein, ton); break; }
        const rest = 1 - l / t.l, r0 = t.r * (0.25 + 0.75 * rest), r1 = t.r * (0.25 + 0.75 * Math.max(0, rest - schritt / t.l)), a0 = 0.015 + r0;
        this.strangZu(f.punkt(t.u, t.v, a0), f.punkt(uu, vv, 0.015 + r1), r0, r1); if (++zahl % 24 === 0) yield;
        t.u = uu; t.v = vv; l += schritt;
        this.belauben(f, t, z, kraft, rest, wein, ton, zelle);
        if (t.ord < 3 && z() < (t.ord ? 0.2 : 0.42)) offen.push({ u: t.u, v: t.v, w: t.w + (z() < 0.5 ? -1 : 1) * (0.7 + z() * 0.8), r: r0 * 0.6, l: (t.l - l) * (0.3 + z() * 0.45) + 0.3, ord: t.ord + 1, rot: t.rot || (t.ord > 0 && z() < 0.05) });
      }
    }
  }
  private belauben(f: Flaeche, t: Trieb, z: () => number, kraft: number, rest: number, wein: boolean, ton: number, zelle: (u: number, v: number) => number) {
    f.drehen?.(t.u);
    const jung = 1 - rest, c = zelle(t.u, t.v), d = this.dichte.get(c) ?? 0;
    // unten verholzt: am alten Stamm sieht man die Stränge
    const kahl = !f.boden && t.ord === 0 && t.v < 0.9 && z() < 0.45; if (kahl) return;
    const h = herbst(f, t.u, t.v, t, wein), rand = jung > 0.72 || t.ord > 2;
    const karte = (u: number, v: number, a: number, gr: number, hell: number, feld: number, dreh: number, weit: number) => { const p = f.punkt(u, v, a); this.laub.dazu(p[0], p[1], p[2], gr * (f.drehen ? 0.62 : 1), lageAn(f.basis, dreh, (z() - 0.5) * 0.16 + (f.boden ? 0 : 0.04), (z() - 0.5) * 0.2), hell * (0.96 + z() * 0.1) * h[0], hell * h[1], hell * 0.94 * h[2], weit, feld, f.boden ? 0 : 0.53, z() < 0.5 ? 0.92 : 1.05, 1); };
    // Abstand und Neigung so, dass nichts durch die Wand in die Zimmer ragt.
    // Grundlage: je 0,8 m ein großes Kissen dicht an der Wand. Es trägt die Form in der Ferne, davor liegen nah viele kleine
    const g = this.grund(t.u, t.v); if (!rand && !this.dichte.has(g)) {
      this.dichte.set(g, 1); const gr = (0.72 + 0.28 * kraft) * (0.85 + z() * 0.35); karte(t.u + (z() - 0.5) * 0.15, t.v + (z() - 0.5) * 0.15, f.boden ? 0.03 : 0.085 + z() * 0.03, gr, ton * (0.78 + z() * 0.14), wein ? LAUB.weinA : z() < 0.5 ? LAUB.efeuA : LAUB.efeuB, (z() - 0.5) * (f.boden ? 6 : 0.9), 88 + z() * 50);
      if (!f.drehen) { const s = f.punkt(t.u + 0.03, t.v - 0.07, 0.012); this.flach.dazu(s[0], s[1], s[2], gr * 1.4, lageAn(f.basis, 0, 0, 0), 1, 1, 1, 60, FLACH.schatten, 0); }
    }
    if (d < 3 && z() < 0.6) {
      this.dichte.set(c, d + 1);
      const gr = (rand ? 0.42 : 0.46 + 0.28 * kraft) * (0.8 + z() * 0.45), feld = wein ? (rand ? LAUB.weinRand : LAUB.weinA) : rand ? LAUB.efeuRand : z() < 0.5 ? LAUB.efeuA : LAUB.efeuB;
      karte(t.u + (z() - 0.5) * 0.24, t.v + (z() - 0.5) * 0.2, f.boden ? 0.03 + z() * 0.05 : 0.1 + z() * 0.1 * (1 + kraft) + d * 0.045, gr, ton * (0.86 + 0.1 * d + z() * 0.2) * (f.boden ? 0.95 : 1), feld, rand ? -t.w + (z() - 0.5) * 0.5 : (z() - 0.5) * (f.boden ? 6 : 0.9), rand ? 40 + z() * 60 : (d === 0 ? 30 : 16) + z() * 28);
    }
    // einzelne Blätter über dem Kissen: nur aus der Nähe, geben Tiefe und einen lebendigen Rand (dort mehr als mitten im Dichten)
    const n = d > 2 ? (z() < 0.25 ? 1 : 0) : Math.floor(z() * 1.7 + jung * 0.9);
    for (let i = 0; i < n; i++) {
      const u = t.u + (z() - 0.5) * 0.42, v = t.v + (z() - 0.5) * 0.36; if (f.sperre(u, v) === 2) continue;
      const a = f.boden ? 0.04 + z() * 0.1 : 0.06 + z() * 0.2 * (0.6 + kraft * 0.6), p = f.punkt(u, v, a), gr = (wein ? 0.13 : 0.1) * (0.7 + z() * 0.6) * (1 - jung * 0.35), hell = ton * (0.8 + z() * 0.4) * (0.8 + a * 1.4), gelb = jung > 0.6 && z() < 0.5 ? 0.18 : 0;
      this.blatt.dazu(p[0], p[1], p[2], gr, lageAn(f.basis, f.boden ? z() * 6.28 : Math.PI + (z() - 0.5) * 1.7, f.boden ? -0.1 - z() * 0.5 : z() * 0.7, (z() - 0.5) * 1.1), hell * (1 + gelb) * h[0], hell * (1 + gelb * 0.7) * h[1], hell * 0.95 * h[2], 4 + 15 * z() ** 1.8, wein ? LAUB.blattW : LAUB.blattE, 0);
    }
  }
  /** hängender Trieb: an Fensterstürzen, Traufen, Balkonen */
  private haenger(f: Flaeche, u: number, v: number, z: () => number, wein: boolean, ton: number) {
    for (let i = 0; i < 1 + z() * 2.5; i++) {
      const l = Math.min(v - 0.3, 0.7 + z() * 1.1), uu = u + (z() - 0.5) * 0.5; if (l < 0.5 || f.sperre(uu, v - l) === 2) continue;
      const p = f.punkt(uu, v - l / 2 + 0.08, 0.1 + z() * 0.12), h = ton * (0.9 + z() * 0.2); this.laub.dazu(p[0], p[1], p[2], l, lageAn(f.basis, (z() - 0.5) * 0.12, 0, (z() - 0.5) * 0.8), h, h, h * 0.95, 60 + z() * 40, wein ? LAUB.haengC : z() < 0.5 ? LAUB.haengA : LAUB.haengB, 0.62 + z() * 0.2, 0.3, 1);
    }
  }
  /** in Schritten, weil das Sortieren großer Wände sonst ein Bild lang dauert */
  *fertig(): Generator<void, Gewachsenes> {
    return { laub: yield* this.laub.fertig(8), blatt: yield* this.blatt.fertig(5), flach: yield* this.flach.fertig(10), strang: yield* strangPacks(this.s, 6) };
  }
}

/** Wand als Wuchsfläche; hoch(u) = wo davor ein anderes Haus steht, wächst nichts */
export function wandFlaeche(b: WandBild, zu: (u: number) => boolean): Flaeche {
  const w = b.w, basis = new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(w.nx, -w.ny));
  const zuJe = Array.from({ length: Math.ceil(w.L) + 1 }, (_, i) => zu(Math.min(w.L - 0.1, i + 0.5)));
  return { basis, boden: false, oben: w.hoch, punkt: (u, v, a) => [w.x0 + w.ux * u + w.nx * a, w.z0 + v, -(w.y0 + w.uy * u + w.ny * a)],
    sperre: (u, v) => { if (u < 0.12 || u > w.L - 0.12 || v > w.hoch - 0.12 || zuJe[Math.floor(u)]) return 2; let s = 0; for (const l of b.loecher) if (u > l.u0 && u < l.u1 && v > l.v0 && v < l.v1) { if (l.tuer) return 2; s = 1; } if (!s && (w.giebel || v > w.traufH - 0.3) && !aufWand(w, u, v + 0.1)) return 2; return s; } };
}
const LIEGT = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);
/** Boden als Wuchsfläche um einen Punkt (u = Ost, v = Nord) */
export function bodenFlaeche(x: number, y: number, hoehe: (x: number, y: number) => number, gesperrt: (x: number, y: number) => boolean): Flaeche {
  return { basis: LIEGT, boden: true, oben: 1e9, punkt: (u, v, a) => [x + u, hoehe(x + u, y + v) + a, -(y + v)], sperre: (u, v) => (gesperrt(x + u, y + v) ? 2 : 0) };
}
/** Laterne oder Pfosten: u läuft außen herum, v nach oben */
/** dick: Radius in der Höhe v, wenn die Säule nicht überall gleich stark ist (Baumstamm mit Wurzelanlauf) */
export function saeulenFlaeche(x: number, y: number, z: number, r: number, hoch: number, dick: (v: number) => number = () => r): Flaeche & { drehen(u: number): THREE.Quaternion } {
  const q = new THREE.Quaternion();
  return { basis: q, boden: false, oben: hoch, drehen: (u) => q.setFromAxisAngle(Y, u / r + Math.PI / 2), punkt: (u, v, a) => { const w = u / r, d = dick(v) + a * 0.7; return [x + Math.cos(w) * d, z + v, -(y + Math.sin(w) * d)]; }, sperre: (_u, v) => (v > hoch ? 2 : 0) };
}
export const weinHier = (x: number, y: number) => rauschen(x + 700, y - 300, 40) > 0.62;
