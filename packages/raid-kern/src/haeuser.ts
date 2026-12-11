// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/haeuser.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Begehbare Häuser: Erdgeschoss mit Tür, Art des Ladens (aus OSM), Möbel und Beuteplätze.
// Die Möbel entstehen fest aus dem Grundriss (gleicher Zufall auf Server und Client), damit Kollision,
// Beute und Bild überall gleich sind.
import type { Paket } from './kachelformat.js';

export const KAT = {
  WOHNUNG: 0, SUPERMARKT: 1, APOTHEKE: 2, ARZT: 3, GASTRO: 4, KNEIPE: 5, KLEIDUNG: 6, ELEKTRONIK: 7,
  JUWELIER: 8, BANK: 9, FRISEUR: 10, LADEN: 11, BUERO: 12, BAECKER: 13, RATSKELLER: 14,
} as const;
export const KAT_NAME = ['Wohnung', 'Supermarkt', 'Apotheke', 'Arztpraxis', 'Restaurant', 'Kneipe', 'Modeladen', 'Elektronik', 'Juwelier', 'Bank', 'Friseur', 'Laden', 'Büro', 'Bäckerei', 'Ratskeller'];

const REGELN: [RegExp, number][] = [
  [/jewelry/, KAT.JUWELIER], [/pharmacy|chemist/, KAT.APOTHEKE], [/doctors|dentist|clinic|hospital/, KAT.ARZT],
  [/supermarket|convenience|kiosk|deli|beverages|wine|variety_store/, KAT.SUPERMARKT], [/bakery|pastry|confectionery/, KAT.BAECKER],
  [/bank|atm/, KAT.BANK], [/mobile_phone|computer|electronics|photo|hearing_aids|copyshop/, KAT.ELEKTRONIK],
  [/restaurant|fast_food|cafe|ice_cream/, KAT.GASTRO], [/pub|bar|nightclub|hookah/, KAT.KNEIPE],
  [/clothes|shoes|tailor|fashion|boutique/, KAT.KLEIDUNG], [/hairdresser|beauty|massage|tattoo|cosmetics/, KAT.FRISEUR],
  [/post_office|library|college|social_facility|community_centre|driving_school|travel_agency|studio|music_school|kindergarten/, KAT.BUERO],
  [/^laden:/, KAT.LADEN],
];
/** Kategorie aus den OSM-Einträgen im Grundriss („art|name“); 0 = Wohnung */
export function kategorieVon(laeden: string[]): number {
  for (const [re, k] of REGELN) if (laeden.some((l) => re.test(l.split('|')[0]))) return k;
  return KAT.WOHNUNG;
}

export type MoebelArt = 'regal' | 'gondel' | 'kuehl' | 'theke' | 'kasse' | 'tisch' | 'stuhl' | 'sofa' | 'schrank' | 'bett' | 'kueche' | 'kommode'
  | 'liege' | 'schreibtisch' | 'vitrine' | 'stange' | 'tresor' | 'spiegel' | 'hocker' | 'pflanze' | 'fernseher';

/** Möbelstück als Quader: Mitte (x,y), Richtung der Breite (ux,uy), Breite w, Tiefe t, Höhe h über dem Boden ab z0 */
export interface Kasten { x: number; y: number; ux: number; uy: number; w: number; t: number; z0: number; h: number; art: MoebelArt; fest: boolean; v: number }
/** Beuteplatz: Höhe über dem Boden */
export interface Platz { x: number; y: number; z: number }
export interface Einrichtung { kaesten: Kasten[]; plaetze: Platz[] }

interface Teil { art: MoebelArt; w: number; t: number; h: number; fest?: boolean; plaetze?: number[] }
const T = (art: MoebelArt, w: number, t: number, h: number, plaetze: number[] = [], fest = true): Teil => ({ art, w, t, h, fest, plaetze });

/** An der Wand (Länge entlang der Wand) und frei im Raum, je Kategorie */
const SAETZE: Record<number, { wand: Teil[]; mitte: Teil[]; gitter: number; theke?: Teil; dichte: number }> = {
  [KAT.WOHNUNG]: { wand: [T('schrank', 1.0, 0.6, 2.0, [1.2]), T('regal', 1.0, 0.35, 1.8, [0.9, 1.4]), T('sofa', 2.0, 0.9, 0.8), T('kommode', 1.2, 0.5, 0.9, [0.9]), T('kueche', 2.4, 0.6, 0.9, [0.92]), T('bett', 2.0, 1.4, 0.5, [0.5]), T('fernseher', 1.4, 0.45, 0.55, [0.55])], mitte: [T('tisch', 1.4, 0.9, 0.75, [0.76])], gitter: 3.6, dichte: 0.75 },
  [KAT.SUPERMARKT]: { wand: [T('kuehl', 2.0, 0.8, 2.0, [1.0, 1.5]), T('regal', 2.0, 0.5, 1.9, [0.6, 1.2])], mitte: [T('gondel', 2.6, 1.0, 1.6, [0.5, 1.1])], gitter: 2.5, theke: T('kasse', 1.8, 0.7, 0.95, [0.96]), dichte: 0.95 },
  [KAT.BAECKER]: { wand: [T('regal', 1.6, 0.5, 1.9, [1.2])], mitte: [T('tisch', 0.8, 0.8, 0.75, [0.76]), T('stuhl', 0.45, 0.45, 0.9, [], false)], gitter: 2.2, theke: T('theke', 3.0, 0.8, 1.05, [1.06]), dichte: 0.7 },
  [KAT.APOTHEKE]: { wand: [T('regal', 2.0, 0.4, 2.2, [0.8, 1.4, 1.8])], mitte: [T('vitrine', 1.2, 0.6, 1.0, [1.0])], gitter: 3.0, theke: T('theke', 2.6, 0.7, 1.0, [1.01]), dichte: 0.9 },
  [KAT.ARZT]: { wand: [T('schrank', 1.0, 0.5, 2.0, [1.0]), T('liege', 1.9, 0.7, 0.7, [0.7]), T('stuhl', 0.5, 0.5, 0.9, [], false), T('stuhl', 0.5, 0.5, 0.9, [], false)], mitte: [T('schreibtisch', 1.6, 0.8, 0.75, [0.76])], gitter: 3.4, theke: T('theke', 2.2, 0.7, 1.05, [1.06]), dichte: 0.8 },
  [KAT.GASTRO]: { wand: [T('regal', 1.4, 0.4, 1.8, [1.2])], mitte: [T('tisch', 0.8, 0.8, 0.75, [0.76])], gitter: 2.1, theke: T('theke', 3.0, 0.8, 1.1, [1.11]), dichte: 0.9 },
  // Ratskeller unter dem Gewölbe: Wandbänke, lange Wirtshaustische, Schanktheke
  [KAT.RATSKELLER]: { wand: [T('sofa', 1.8, 0.55, 0.8), T('sofa', 1.8, 0.55, 0.8), T('schrank', 1.2, 0.5, 1.9, [1.2])], mitte: [T('tisch', 1.6, 0.8, 0.75, [0.76])], gitter: 2.3, theke: T('theke', 2.4, 0.7, 1.1, [1.11]), dichte: 0.85 },
  [KAT.KNEIPE]: { wand: [T('regal', 2.0, 0.4, 2.0, [1.2, 1.6]), T('sofa', 1.8, 0.7, 0.8)], mitte: [T('tisch', 0.8, 0.8, 0.75, [0.76]), T('hocker', 0.4, 0.4, 0.75, [], false)], gitter: 2.2, theke: T('theke', 3.6, 0.8, 1.1, [1.11]), dichte: 0.85 },
  [KAT.KLEIDUNG]: { wand: [T('regal', 2.0, 0.45, 2.0, [1.0, 1.6])], mitte: [T('stange', 1.4, 0.5, 1.5, [1.0]), T('tisch', 1.4, 0.8, 0.8, [0.81])], gitter: 2.6, theke: T('kasse', 1.6, 0.6, 1.0, [1.01]), dichte: 0.85 },
  [KAT.ELEKTRONIK]: { wand: [T('regal', 2.0, 0.45, 2.0, [1.0, 1.5])], mitte: [T('tisch', 1.6, 0.8, 0.9, [0.91])], gitter: 2.8, theke: T('kasse', 1.8, 0.6, 1.0, [1.01]), dichte: 0.9 },
  [KAT.JUWELIER]: { wand: [T('vitrine', 1.6, 0.5, 1.6, [1.0, 1.4])], mitte: [T('vitrine', 1.2, 0.6, 1.0, [1.0])], gitter: 2.4, theke: T('theke', 2.0, 0.7, 1.0, [1.01]), dichte: 0.9 },
  [KAT.BANK]: { wand: [T('tresor', 1.0, 0.8, 1.8, [1.0]), T('schrank', 1.2, 0.5, 2.0, [1.2]), T('regal', 1.6, 0.4, 2.0, [1.0, 1.6]), T('sofa', 1.8, 0.8, 0.8)], mitte: [T('schreibtisch', 1.6, 0.8, 0.75, [0.76])], gitter: 3.2, theke: T('theke', 3.2, 0.8, 1.15, [1.16]), dichte: 0.8 },
  [KAT.FRISEUR]: { wand: [T('spiegel', 0.9, 0.5, 1.0, [1.0]), T('regal', 1.2, 0.4, 1.8, [1.2])], mitte: [T('sofa', 1.6, 0.7, 0.8)], gitter: 3.4, theke: T('kasse', 1.4, 0.6, 1.0, [1.01]), dichte: 0.8 },
  [KAT.LADEN]: { wand: [T('regal', 2.0, 0.45, 2.0, [1.0, 1.5])], mitte: [T('tisch', 1.4, 0.8, 0.85, [0.86])], gitter: 2.8, theke: T('kasse', 1.6, 0.6, 1.0, [1.01]), dichte: 0.85 },
  [KAT.BUERO]: { wand: [T('schrank', 1.2, 0.5, 2.0, [1.2]), T('regal', 1.6, 0.4, 2.0, [1.0, 1.6])], mitte: [T('schreibtisch', 1.6, 0.8, 0.75, [0.76]), T('stuhl', 0.55, 0.55, 1.0, [], false)], gitter: 2.6, dichte: 0.8 },
};

function zufallAus(saat: number) {
  let s = (saat * 2654435761) % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function drinnen(px: number, py: number, r: Float32Array) {
  let drin = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2], yi = r[i * 2 + 1], xj = r[j * 2], yj = r[j * 2 + 1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}
function schneiden(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t > 0 && t < 1 && u > 0 && u < 1;
}
const ecken = (k: { x: number; y: number; ux: number; uy: number; w: number; t: number }, rand = 0) => {
  const px = -k.uy, py = k.ux, w = k.w / 2 + rand, t = k.t / 2 + rand;
  return [[k.x - k.ux * w - px * t, k.y - k.uy * w - py * t], [k.x + k.ux * w - px * t, k.y + k.uy * w - py * t],
    [k.x + k.ux * w + px * t, k.y + k.uy * w + py * t], [k.x - k.ux * w + px * t, k.y - k.uy * w + py * t]];
};
/** Zwei gedrehte Rechtecke überlappen (Trennachsen) */
function ueberlappt(a: number[][], b: number[][]) {
  for (const poly of [a, b]) for (let i = 0; i < 4; i++) {
    const p = poly[i], q = poly[(i + 1) % 4];
    const nx = q[1] - p[1], ny = p[0] - q[0];
    let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
    for (const c of a) { const v = c[0] * nx + c[1] * ny; amin = Math.min(amin, v); amax = Math.max(amax, v); }
    for (const c of b) { const v = c[0] * nx + c[1] * ny; bmin = Math.min(bmin, v); bmax = Math.max(bmax, v); }
    if (amax <= bmin || bmax <= amin) return false;
  }
  return true;
}

export class Haeuser {
  readonly anzahl: number;
  readonly geb: Uint32Array; readonly ring: Uint32Array; readonly tuer: Float32Array; readonly boden: Float32Array;
  readonly hoehe: Float32Array; readonly art: Uint8Array; readonly tuerH: Float32Array;
  private ringe: Float32Array[] = [];
  private raster = new Map<number, number[]>();
  private cache = new Map<number, Einrichtung>();
  /** Ring-Index → Haus */
  readonly hausVonRing = new Map<number, number>();

  constructor(p: Paket) {
    const f = p.felder;
    this.geb = (f.hgeb as Uint32Array) ?? new Uint32Array();
    this.anzahl = this.geb.length;
    this.ring = f.hring as Uint32Array; this.tuer = f.htuer as Float32Array; this.boden = f.hboden as Float32Array;
    this.hoehe = f.hhoehe as Float32Array; this.art = f.hart as Uint8Array; this.tuerH = f.htuerh as Float32Array;
    const rpos = f.rpos as Float32Array, rstart = f.rstart as Uint32Array;
    for (let h = 0; h < this.anzahl; h++) {
      const r = this.ring[h], a = rstart[r], b = r + 1 < rstart.length ? rstart[r + 1] : rpos.length / 2;
      const ring = rpos.slice(a * 2, b * 2);
      this.ringe.push(ring);
      this.hausVonRing.set(r, h);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]); }
      for (let cx = Math.floor(x0 / 16); cx <= Math.floor(x1 / 16); cx++) for (let cy = Math.floor(y0 / 16); cy <= Math.floor(y1 / 16); cy++) {
        const k = (cx + 4096) * 8192 + cy + 4096;
        (this.raster.get(k) ?? (this.raster.set(k, []), this.raster.get(k)!)).push(h);
      }
    }
  }

  ringVon(h: number) { return this.ringe[h]; }

  /** Haus, in dem der Punkt liegt, sonst -1 */
  bei(x: number, y: number): number {
    for (const h of this.raster.get((Math.floor(x / 16) + 4096) * 8192 + Math.floor(y / 16) + 4096) ?? []) if (drinnen(x, y, this.ringe[h])) return h;
    return -1;
  }
  /** Bodenhöhe im Haus, sonst NaN */
  bodenBei(x: number, y: number): number { const h = this.bei(x, y); return h < 0 ? NaN : this.boden[h]; }

  /** Häuser in der Nähe (für das Bild) */
  *nahe(x: number, y: number, r: number) {
    const gesehen = new Set<number>();
    for (let cx = Math.floor((x - r) / 16); cx <= Math.floor((x + r) / 16); cx++) for (let cy = Math.floor((y - r) / 16); cy <= Math.floor((y + r) / 16); cy++)
      for (const h of this.raster.get((cx + 4096) * 8192 + cy + 4096) ?? []) if (!gesehen.has(h)) { gesehen.add(h); yield h; }
  }

  /** Türmitte, nach innen zeigende Richtung, halbe Breite */
  tuerVon(h: number) {
    const t = this.tuer, x1 = t[h * 4], y1 = t[h * 4 + 1], x2 = t[h * 4 + 2], y2 = t[h * 4 + 3];
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, l = Math.hypot(x2 - x1, y2 - y1) || 1;
    let nx = -(y2 - y1) / l, ny = (x2 - x1) / l;
    if (!drinnen(mx + nx * 0.5, my + ny * 0.5, this.ringe[h])) { nx = -nx; ny = -ny; }
    return { x: mx, y: my, nx, ny, hb: l / 2, ux: (x2 - x1) / l, uy: (y2 - y1) / l };
  }

  einrichtung(h: number): Einrichtung {
    let e = this.cache.get(h);
    if (!e) { e = this.einrichten(h); this.cache.set(h, e); }
    return e;
  }

  private einrichten(h: number): Einrichtung {
    const ring = this.ringe[h], n = ring.length / 2;
    const kat = this.art[h];
    const satz = SAETZE[kat] ?? SAETZE[KAT.WOHNUNG];
    const zufall = zufallAus(h * 7919 + 17);
    const tuer = this.tuerVon(h);
    const kaesten: Kasten[] = [], plaetze: Platz[] = [];
    let flaeche = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) flaeche += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
    const umlauf = flaeche > 0 ? 1 : -1;
    const passt = (k: Kasten, abstandWand: number, abstandAndere: number) => {
      const c = ecken(k);
      for (const [x, y] of [...c, [k.x, k.y]]) if (!drinnen(x, y, ring)) return false;
      // keine Ringkante darf den Kasten (mit Rand) schneiden
      const cr = ecken(k, abstandWand);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        for (let e = 0; e < 4; e++) if (schneiden(cr[e][0], cr[e][1], cr[(e + 1) % 4][0], cr[(e + 1) % 4][1], ring[i * 2], ring[i * 2 + 1], ring[j * 2], ring[j * 2 + 1])) return false;
      }
      // Tür freihalten: Kreis vor der Tür und Gang nach innen
      const gx = tuer.x + tuer.nx * 1.6, gy = tuer.y + tuer.ny * 1.6;
      for (const [x, y] of [...c, [k.x, k.y]]) {
        if (Math.hypot(x - tuer.x, y - tuer.y) < 1.9 || Math.hypot(x - gx, y - gy) < 1.3) return false;
      }
      const ck = ecken(k, abstandAndere / 2);
      for (const o of kaesten) if (ueberlappt(ck, ecken(o, abstandAndere / 2))) return false;
      return true;
    };
    const hinzu = (teil: Teil, x: number, y: number, ux: number, uy: number) => {
      const k: Kasten = { x, y, ux, uy, w: teil.w, t: teil.t, z0: 0, h: teil.h, art: teil.art, fest: teil.fest !== false, v: Math.floor(zufall() * 8) };
      kaesten.push(k);
      for (const z of teil.plaetze ?? []) {
        // Platz vorn am Möbel, etwas zur Seite gestreut
        const s = (zufall() - 0.5) * teil.w * 0.6;
        plaetze.push({ x: x + ux * s + -uy * 0, y: y + uy * s, z });
      }
      return k;
    };

    // 1) Theke/Kasse nahe der Tür, quer im Raum
    if (satz.theke) {
      for (const seite of [1, -1, 0]) {
        const x = tuer.x + tuer.nx * 2.8 + tuer.ux * seite * (satz.theke.w / 2 + 1.2);
        const y = tuer.y + tuer.ny * 2.8 + tuer.uy * seite * (satz.theke.w / 2 + 1.2);
        const k: Kasten = { x, y, ux: tuer.ux, uy: tuer.uy, w: satz.theke.w, t: satz.theke.t, z0: 0, h: satz.theke.h, art: satz.theke.art, fest: true, v: 0 };
        if (passt(k, 0.5, 0.8)) { hinzu(satz.theke, x, y, tuer.ux, tuer.uy); break; }
      }
    }
    // 2) An den Wänden entlang
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
      const l = Math.hypot(bx - ax, by - ay);
      if (l < 1.3) continue;
      const ux = (bx - ax) / l, uy = (by - ay) / l;
      // nach innen: links bei Gegen-Uhrzeigersinn
      const ix = -uy * umlauf, iy = ux * umlauf;
      let s = 0.15;
      while (s < l - 0.6) {
        const teil = satz.wand[Math.floor(zufall() * satz.wand.length)];
        if (s + teil.w > l - 0.1) { s += 0.5; continue; }
        if (zufall() > satz.dichte) { s += teil.w * 0.6; continue; }
        const x = ax + ux * (s + teil.w / 2) + ix * (teil.t / 2 + 0.06), y = ay + uy * (s + teil.w / 2) + iy * (teil.t / 2 + 0.06);
        const k: Kasten = { x, y, ux, uy, w: teil.w, t: teil.t, z0: 0, h: teil.h, art: teil.art, fest: teil.fest !== false, v: 0 };
        if (passt(k, 0.02, 0.15)) { hinzu(teil, x, y, ux, uy); s += teil.w + 0.1 + zufall() * 0.4; } else s += 0.4;
      }
    }
    // 3) Frei im Raum: Gitter entlang der längsten Wand
    let bl = 0, gux = 1, guy = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ex = ring[j * 2] - ring[i * 2], ey = ring[j * 2 + 1] - ring[i * 2 + 1], l = Math.hypot(ex, ey);
      if (l > bl) { bl = l; gux = ex / l; guy = ey / l; }
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const a = ring[i * 2] * gux + ring[i * 2 + 1] * guy, b = -ring[i * 2] * guy + ring[i * 2 + 1] * gux;
      x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
    }
    const g = satz.gitter;
    for (let a = x0 + g * 0.75; a < x1 - g * 0.5; a += g) for (let b = y0 + g * 0.75; b < y1 - g * 0.5; b += g) {
      if (zufall() > satz.dichte) continue;
      const teil = satz.mitte[0];
      const x = a * gux - b * guy, y = a * guy + b * gux;
      const k: Kasten = { x, y, ux: gux, uy: guy, w: teil.w, t: teil.t, z0: 0, h: teil.h, art: teil.art, fest: true, v: 0 };
      if (!passt(k, 0.85, 0.9)) continue;
      hinzu(teil, x, y, gux, guy);
      // Stühle/Hocker um Tische
      const beiwerk = satz.mitte[1] ?? (teil.art === 'tisch' || teil.art === 'schreibtisch' ? T('stuhl', 0.45, 0.45, 0.9, [], false) : null);
      if (beiwerk && (teil.art === 'tisch' || teil.art === 'schreibtisch')) {
        for (const [sa, sb] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (teil.art === 'schreibtisch' && sb !== 1) continue;
          const da = sa * (teil.w / 2 + 0.35), db = sb * (teil.t / 2 + 0.35);
          const sx = x + gux * da - guy * db, sy = y + guy * da + gux * db;
          if (!drinnen(sx, sy, ring) || zufall() < 0.2) continue;
          kaesten.push({ x: sx, y: sy, ux: gux, uy: guy, w: beiwerk.w, t: beiwerk.t, z0: 0, h: beiwerk.h, art: beiwerk.art, fest: false, v: Math.floor(zufall() * 8) });
        }
      }
    }
    // 4) Bodenplätze, falls wenig Möbel
    for (let i = 0; plaetze.length < 3 && i < 20; i++) {
      const a = x0 + (x1 - x0) * zufall(), b = y0 + (y1 - y0) * zufall();
      const x = a * gux - b * guy, y = a * guy + b * gux;
      if (drinnen(x, y, ring) && Math.hypot(x - tuer.x, y - tuer.y) > 1.5) plaetze.push({ x, y, z: 0 });
    }
    return { kaesten, plaetze };
  }

  /** Alle festen Möbel als Kollisions-Quader (absolute Höhen) */
  *festeKaesten(): Generator<Kasten & { boden: number }> {
    for (let h = 0; h < this.anzahl; h++) for (const k of this.einrichtung(h).kaesten) if (k.fest) yield { ...k, boden: this.boden[h] };
  }
}
