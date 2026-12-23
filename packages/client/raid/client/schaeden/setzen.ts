// Wo welcher Schaden sitzt: rein aus der Lage gerechnet (h2, befall, Wandraster), damit alle Spieler dieselben Häuser kaputt sehen.
// Niklas (23.12.): „mehr in Richtung Zombie Apokalypse … was kaputtes an den Gebäuden“; Tom (22.12.): „an einzelnen Stellen viel und sonst
// so fleckig“. Deshalb je HAUS eine Stufe (0 heil, 1 leicht, 2 schwer) aus befall() und einem festen Wurf: die meisten Häuser bleiben heil
// oder haben ein paar Einschüsse, einzelne brennen aus. Wände nur lesen (apokalypse/waende.ts, hausdetail/raster.ts).
import { befall } from '../umwelt/befall.ts';
import { h2, type UmweltKontext } from '../umwelt/typen.ts';
import { geschuetzt } from '../apokalypse/flecken.ts';
import { aufWand, oeffnungen, wandPunkt, type Oeffnung, type Wand } from '../hausdetail/raster.ts';
import { wandBild } from '../apokalypse/waende.ts';
import { ausschnitt, type Feldname } from './bild.ts';

/** ein fertiges Wandstück: Spiegel (Flächen) und Klötze (Läden, Rinnen, Sparren, Schutt) als fertige Instanzdaten */
export interface Schadenstueck {
  x: number; y: number; z: number; r: number;
  spiegel: { n: number; m: Float32Array; f: Float32Array; w: Float32Array; c: Float32Array };
  kloetze: { n: number; m: Float32Array; c: Float32Array };
}
type F3 = [number, number, number];

/** sammelt Instanzen in three-Koordinaten */
export class Sammler {
  sm: number[] = []; sf: number[] = []; sw: number[] = []; sc: number[] = []; km: number[] = []; kc: number[] = [];
  /** Fläche: Achsen X, Y (mit Länge = Maß), Normale Z (Länge 1), Mitte p */
  spiegel(p: F3, X: F3, Y: F3, Z: F3, feld: Feldname, farbe: F3 = [1, 1, 1], wind = 0) {
    this.sm.push(X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, p[0], p[1], p[2], 1); this.sf.push(...ausschnitt(feld)); this.sw.push(wind); this.sc.push(...farbe);
  }
  klotz(p: F3, X: F3, Y: F3, Z: F3, farbe: F3) { this.km.push(X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, p[0], p[1], p[2], 1); this.kc.push(...farbe); }
  get leer() { return !this.sw.length && !this.kc.length; }
  fertig(): Schadenstueck {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const m of [this.sm, this.km]) for (let i = 12; i < m.length; i += 16) { x0 = Math.min(x0, m[i]); x1 = Math.max(x1, m[i]); y0 = Math.min(y0, m[i + 1]); y1 = Math.max(y1, m[i + 1]); z0 = Math.min(z0, m[i + 2]); z1 = Math.max(z1, m[i + 2]); }
    // x, y, z in three-Koordinaten (wie Kamera); r mit Reserve für die halbe Größe der Flächen
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 2,
      spiegel: { n: this.sw.length, m: new Float32Array(this.sm), f: new Float32Array(this.sf), w: new Float32Array(this.sw), c: new Float32Array(this.sc) },
      kloetze: { n: this.kc.length / 3, m: new Float32Array(this.km), c: new Float32Array(this.kc) } };
  }
}

const mal = (a: F3, s: number): F3 => [a[0] * s, a[1] * s, a[2] * s];
const plus = (...l: F3[]): F3 => l.reduce((s, a) => [s[0] + a[0], s[1] + a[1], s[2] + a[2]], [0, 0, 0] as F3);
const kreuz = (a: F3, b: F3): F3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: F3): F3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const OBEN: F3 = [0, 1, 0];

/** Farben (linear, gedeckt) */
const FARBE = {
  vorhang: [[0.82, 0.78, 0.68], [0.6, 0.58, 0.54], [0.5, 0.3, 0.26], [0.36, 0.42, 0.46]] as F3[],
  laden: [[0.14, 0.2, 0.13], [0.24, 0.15, 0.08], [0.42, 0.42, 0.4], [0.2, 0.12, 0.07]] as F3[],
  verkohlt: [0.035, 0.028, 0.022] as F3, sparren: [0.16, 0.1, 0.06] as F3, rinne: [0.33, 0.33, 0.31] as F3, rinneZink: [0.45, 0.46, 0.45] as F3, gitter: [0.06, 0.06, 0.065] as F3,
  schutt: [[0.36, 0.17, 0.11], [0.42, 0.22, 0.14], [0.6, 0.57, 0.5], [0.48, 0.46, 0.42], [0.3, 0.26, 0.22], [0.22, 0.12, 0.08]] as F3[],
};

/** Häuser mit begehbarer Tür (Beutehäuser): einmal je Welt gesammelt */
const begehbarJe = new WeakMap<object, Set<number>>();
function begehbar(welt: UmweltKontext['welt'], g: number) {
  let s = begehbarJe.get(welt);
  if (!s) { s = new Set(); for (let e = 0; e < welt.tuerHaus.length; e++) if (welt.tuerHaus[e] >= 0) s.add(welt.kanteGeb[e]); begehbarJe.set(welt, s); }
  return s.has(g);
}
const nahe = new Set<number>();
/** Gebäudenummer einer Wand: die Grundrisskante, auf der ihre Mitte liegt; −1, wenn keine passt */
export function gebaeudeVon(welt: UmweltKontext['welt'], w: Wand): number {
  const mx = w.x0 + w.ux * w.L * 0.5, my = w.y0 + w.uy * w.L * 0.5, k = welt.kanten; let best = -1, bd = 0.6;
  for (const e of welt.kantenIm(mx - 0.6, my - 0.6, mx + 0.6, my + 0.6, nahe)) {
    if (welt.kanteGeb[e] >= welt.gebaeude) continue;
    const ax = k[e * 4], ay = k[e * 4 + 1], dx = k[e * 4 + 2] - ax, dy = k[e * 4 + 3] - ay, l = Math.hypot(dx, dy); if (l < 0.3 || Math.abs((dx * w.ux + dy * w.uy) / l) < 0.95) continue;
    const t = Math.max(0, Math.min(1, ((mx - ax) * dx + (my - ay) * dy) / (l * l))), d = Math.hypot(ax + dx * t - mx, ay + dy * t - my); if (d < bd) { bd = d; best = welt.kanteGeb[e]; }
  }
  return best;
}

/** 0 heil, 1 leicht, 2 schwer – je Haus gleich, damit ein Haus nicht nur an einer Wand brennt */
export function stufe(welt: UmweltKontext['welt'], g: number, x: number, y: number): 0 | 1 | 2 {
  const gs = geschuetzt(x, y); if (gs < 0.6) return 0;
  const bf = befall(x, y) * gs, wurf = g >= 0 ? h2(g * 7 + 3, 9173) : h2(x * 0.1, y * 0.1);
  const s = wurf < 0.035 + 0.42 * bf ? 2 : wurf < 0.15 + 0.5 * bf ? 1 : 0;
  return g >= 0 && s === 2 && begehbar(welt, g) ? 1 : s; // Beutehäuser bleiben erkennbar
}

/** Giebelwände mit brauchbarer Neigung. Je Gebäude reicht nicht: Ein Komplex mit einem Giebel irgendwo und Walmdach an anderer Stelle
 *  setzte sonst das Dachloch schräg in die Luft (Probe 23.12., Brauweg Süd). Deshalb muss der Giebel die Traufwand an einer Ecke treffen. */
export function giebelListe(waende: Wand[]): Wand[] {
  return waende.filter((w) => w.giebel && w.traufH > 2 && w.hoch > w.traufH + 0.8 && w.L > 4 && (w.hoch - w.traufH) / (w.L / 2) > 0.35 && (w.hoch - w.traufH) / (w.L / 2) < 2.2);
}
export interface Dachlage { tan: number; halb: number }
/** Neigung des Satteldachs über einer Traufwand: ein Giebel steht rechtwinklig an einer ihrer Ecken, seine Traufe liegt auf ihrer Oberkante */
export function traufNeigung(w: Wand, giebel: Wand[]): Dachlage | undefined {
  const ex = [[w.x0, w.y0], [w.x0 + w.ux * w.L, w.y0 + w.uy * w.L]];
  for (const g of giebel) {
    if (Math.abs(g.ux * w.ux + g.uy * w.uy) > 0.1 || Math.abs(g.z0 + g.traufH - (w.z0 + w.hoch)) > 0.4) continue;
    const gx = [[g.x0, g.y0], [g.x0 + g.ux * g.L, g.y0 + g.uy * g.L]];
    for (const [ax, ay] of ex) for (let i = 0; i < 2; i++) {
      if (Math.hypot(gx[i][0] - ax, gx[i][1] - ay) > 0.6) continue;
      const [bx, by] = gx[1 - i]; if ((bx - ax) * w.nx + (by - ay) * w.ny > -g.L * 0.8) continue; // der Giebel läuft ins Haus hinein
      return { tan: (g.hoch - g.traufH) / (g.L / 2), halb: g.L / 2 };
    }
  }
  return undefined;
}

interface Rechteck { u0: number; u1: number; v0: number; v1: number }
const ueber = (a: Rechteck, b: Rechteck) => a.u0 < b.u1 && b.u0 < a.u1 && a.v0 < b.v1 && b.v0 < a.v1;

/** alle Schäden einer Wand; leer, wenn das Haus heil bleibt */
export function wandSchaeden(k: UmweltKontext, w: Wand, g: number, st: 1 | 2, dachlage: Dachlage | undefined, mitKloetzen: boolean): Schadenstueck | null {
  if (w.fw || w.foto || w.L < 2) return null; // Fachwerk und nach Foto gebaute Häuser bleiben heil und erkennbar
  wandBild(w, k.welt); // trägt die echten Haustüren in w.tueren ein, oeffnungen() lässt sie dann aus
  const oe = oeffnungen(w), sa = new Sammler(), schwer = st === 2;
  const n3: F3 = [w.nx, 0, -w.ny], r3 = kreuz(OBEN, n3), sg = Math.sign(w.ux * r3[0] - w.uy * r3[2]) || 1;
  const P = (u: number, v: number, a: number): F3 => { const [x, y, z] = wandPunkt(w, u, v, a); return [x, z, -y]; };
  const wz = (u: number, v: number) => { const x = w.x0 + w.ux * u, y = w.y0 + w.uy * u; return h2(x * 13.1 + v * 7.3 + 1, y * 11.7 - v * 3.1 + 5); };
  /** Fläche an der Wand, gedreht um die Normale */
  const flaeche = (u: number, v: number, b: number, h: number, feld: Feldname, a = 0.025, dreh = 0, farbe?: F3) => {
    const c = Math.cos(dreh), s = Math.sin(dreh); sa.spiegel(P(u, v, a), mal(plus(mal(r3, c), mal(OBEN, s)), b), mal(plus(mal(r3, -s), mal(OBEN, c)), h), n3, feld, farbe);
  };
  const klotz = (p: F3, X: F3, Y: F3, gross: F3, farbe: F3) => { const Z = kreuz(X, Y); if (mitKloetzen) sa.klotz(p, mal(X, gross[0]), mal(Y, gross[1]), mal(Z, gross[2]), farbe); };
  // Freihalten: vor jeder Tür Breite + 0,5 m je Seite bis 2,8 m (docs/RAID-HAUSDETAIL.md, Regel 6); aufgemalte Türen ebenso
  const tuer: Rechteck[] = w.tueren.map((t) => ({ u0: t.u - t.hb - 0.5, u1: t.u + t.hb + 0.5, v0: -2, v1: 2.8 }));
  for (const o of oe) if (o.art === 'tuerBild') tuer.push({ u0: o.u - o.b / 2 - 0.5, u1: o.u + o.b / 2 + 0.5, v0: -2, v1: o.h + 0.5 });
  const fenster: Rechteck[] = oe.filter((o) => o.art !== 'tuerBild').map((o) => ({ u0: o.u - o.b / 2 - 0.12, u1: o.u + o.b / 2 + 0.12, v0: o.v - 0.12, v1: o.v + o.h + 0.12 }));
  const frei = (r: Rechteck, auchFenster = true) => !tuer.some((t) => ueber(r, t)) && !(auchFenster && fenster.some((f) => ueber(r, f))) && [[r.u0, r.v0], [r.u1, r.v0], [r.u0, r.v1], [r.u1, r.v1]].every(([u, v]) => aufWand(w, u, v));
  const fussBei = (u: number) => { const x = w.x0 + w.ux * u + w.nx * 0.6, y = w.y0 + w.uy * u + w.ny * 0.6; return k.hoehe(x, y) - w.z0; };

  // 1 und 2: Fenster. Ein schweres Haus brennt stockweise aus, sonst nur einzelne Scheiben
  for (const o of oe) {
    if (o.art === 'tuerBild') continue;
    const z = wz(o.u, o.v), brandStock = h2(g * 3 + o.stock * 17, 91 + o.stock) < (schwer ? 0.45 : 0.04), schau = o.art === 'schaufenster';
    const pBrand = (schwer ? (brandStock ? 0.78 : 0.1) : brandStock ? 0.35 : 0.012) * (schau ? 0.6 : 1), pBruch = schwer ? (schau ? 0.6 : 0.42) : schau ? 0.2 : 0.11;
    if (z < pBrand) brandfenster(o);
    else if (z < pBrand + pBruch) bruchfenster(o, (z - pBrand) / pBruch);
  }
  function brandfenster(o: Oeffnung) {
    const oben = o.v + o.h, platz = w.hoch - oben, hf = Math.min(2.8, Math.max(0, platz + 0.15)), mitte = o.u;
    if (hf > 0.7 && aufWand(w, mitte, oben + hf * 0.6)) flaeche(mitte, oben - 0.2 + hf / 2, o.b * 1.75, hf + 0.2, 'fahne', 0.022);
    flaeche(mitte, o.v + o.h / 2, o.b + 0.16, o.h + 0.16, o.art === 'schaufenster' || wz(o.u, 9) < 0.3 ? 'lochB' : 'loch', 0.03);
    if (mitKloetzen && o.stock > 0 && wz(o.u, 3) < 0.5) schutt(o.u, 0.5 + o.b * 0.4, 3 + Math.floor(wz(o.u, 4) * 4), true); // Verkohltes unten an der Wand
  }
  function bruchfenster(o: Oeffnung, z: number) {
    flaeche(o.u, o.v + o.h / 2, o.b - 0.16, o.h - 0.16, z < 0.5 ? 'scherbenA' : 'scherbenB', 0.03);
    const schau = o.art === 'schaufenster';
    if (!schau && wz(o.u, 5) < 0.5) { // Vorhang weht aus dem Fenster: oben im Rahmen eingehängt, unten nach außen
      const seite = wz(o.u, 6) < 0.5 ? -1 : 1, b = o.b * 0.46, h = o.h * (1.05 + wz(o.u, 7) * 0.25), kipp = 0.12 + wz(o.u, 8) * 0.3;
      const Y = plus(mal(OBEN, Math.cos(kipp)), mal(n3, -Math.sin(kipp))), Z = plus(mal(n3, Math.cos(kipp)), mal(OBEN, Math.sin(kipp)));
      const oben = P(o.u + seite * (o.b / 2 - b / 2 - 0.06), o.v + o.h - 0.08, 0.05), farbe = FARBE.vorhang[Math.floor(wz(o.u, 10) * 4)];
      sa.spiegel(plus(oben, mal(Y, -h / 2)), mal(r3, b), mal(Y, h), Z, 'vorhang', farbe, 1);
    }
    // schief hängender Laden: das untere Band ist ab, er dreht sich um das obere (nur wo das Raster keine Läden hat, sonst stünden zwei da)
    if (schwer && !schau && !o.laeden && !w.block && !w.modern && wz(o.u, 11) < 0.32) {
      const seite = wz(o.u, 12) < 0.5 ? -1 : 1, lb = o.b * 0.5, lh = o.h, winkel = (0.35 + wz(o.u, 13) * 0.55) * -seite * sg;
      const angel = P(o.u + seite * (o.b / 2 + 0.06), o.v + o.h - 0.06, 0.06), c = Math.cos(winkel), s = Math.sin(winkel);
      const X = plus(mal(r3, c), mal(OBEN, s)), Y = plus(mal(r3, -s), mal(OBEN, c)), aussen = seite * sg; // Laden liegt außen neben dem Fenster
      klotz(plus(angel, mal(X, aussen * lb / 2), mal(Y, -lh / 2), mal(n3, 0.03)), X, Y, [lb, lh, 0.035], FARBE.laden[Math.floor(wz(o.u, 14) * 4)]);
    }
    // abgerissenes Balkongitter, nur vor wirklich bodentiefen Fenstern: vor einem Brüstungsfenster sah es in der Probe (23.12., Norden)
    // aus wie ein schief aufgemalter Rahmen. Brüstung = Fenster beginnt über 0,5 m über dem Geschossboden
    if (schwer && o.stock > 0 && o.h > 1.9 && wz(o.u, 15) < 0.4) gitter(o);
  }
  function gitter(o: Oeffnung) {
    const winkel = (0.25 + wz(o.u, 16) * 0.35) * (wz(o.u, 17) < 0.5 ? 1 : -1), c = Math.cos(winkel), s = Math.sin(winkel), X = plus(mal(r3, c), mal(OBEN, s)), Y = plus(mal(r3, -s), mal(OBEN, c));
    // an einem Ende noch fest, das freie Ende sackt ab (X steigt mit sign(winkel), also liegt das freie Ende auf −X)
    const bb = o.b + 0.2, angel = P(o.u + (bb / 2) * Math.sign(winkel) * sg, o.v + 0.95, 0.16), mitte = plus(angel, mal(X, -(bb / 2) * Math.sign(winkel)));
    klotz(mitte, X, Y, [bb, 0.035, 0.035], FARBE.gitter);
    for (let i = 0; i <= 5; i++) { const t = (i / 5 - 0.5) * bb; klotz(plus(mitte, mal(X, t), mal(Y, -0.42)), X, Y, [0.018, 0.84, 0.018], FARBE.gitter); }
    klotz(plus(mitte, mal(Y, -0.84)), X, Y, [bb, 0.03, 0.03], FARBE.gitter);
  }

  /** Schutt am Wandfuß: kleine Klötze, flach und an der Wand – kein Hindernis im Laufweg */
  function schutt(u: number, breite: number, n: number, kohle = false) {
    if (!mitKloetzen || tuer.some((t) => u + breite > t.u0 - 1 && u - breite < t.u1 + 1)) return;
    for (let i = 0; i < n; i++) {
      const z1 = wz(u + i * 0.37, 20 + i), z2 = wz(u - i * 0.29, 30 + i), z3 = wz(u + i, 40 + i), uu = Math.min(w.L - 0.2, Math.max(0.2, u + (z1 - 0.5) * breite * 2)), aus = 0.12 + z2 * z2 * 0.55;
      const fuss = fussBei(uu); if (Math.abs(fuss) > 0.6) continue;
      const g = 0.08 + z3 * 0.22, gr: F3 = [g * (1 + z1), g * (0.5 + z2 * 0.5), g * (1 + z3 * 0.6)], [x, y] = wandPunkt(w, uu, 0, aus), boden = k.hoehe(x, y);
      if (Math.abs(boden - w.z0 - fuss) > 0.3) continue;
      const w1 = z1 * 6.28, X = norm([Math.cos(w1), (z2 - 0.5) * 0.5, Math.sin(w1)]), Y = norm(kreuz([-X[2], 0, X[0]], X)), f = kohle && z2 < 0.6 ? FARBE.verkohlt : FARBE.schutt[Math.floor(z3 * 6)];
      klotz([x, boden + gr[1] * 0.35, -y], X, Y[1] < 0 ? mal(Y, -1) : Y, gr, f);
    }
  }

  // 3: Putz ab, Mauerwerk frei; Einschüsse auf Brusthöhe
  const nPutz = schwer ? Math.round((w.L / 6) * (0.5 + wz(1, 50))) : wz(1, 51) < 0.25 ? 1 : 0;
  for (let i = 0; i < nPutz; i++) {
    const gr = 0.9 + wz(i, 52) * 1.4, u = 0.4 + gr / 2 + wz(i, 53) * Math.max(0, w.L - gr - 0.8), v = Math.max(0.15, fussBei(u)) + gr * 0.3 + wz(i, 54) * Math.min(6, Math.max(0, w.hoch - gr - 0.6));
    if (!frei({ u0: u - gr * 0.42, u1: u + gr * 0.42, v0: v - gr * 0.35, v1: v + gr * 0.35 })) continue;
    flaeche(u, v, gr, gr, w.block || w.modern ? 'beton' : gr < 1.4 ? 'putzKlein' : 'putz', 0.02, (wz(i, 55) - 0.5) * 0.6);
  }
  const nSchuss = schwer ? 1 + Math.floor((w.L / 8) * wz(2, 60)) : wz(2, 61) < 0.3 ? 1 : 0;
  for (let i = 0; i < nSchuss; i++) {
    const gr = 1.1 + wz(i, 62) * 0.6, u = 0.6 + wz(i, 63) * Math.max(0, w.L - 1.2), v = Math.max(0, fussBei(u)) + 1.1 + wz(i, 64) * 1.2;
    if (!frei({ u0: u - gr * 0.3, u1: u + gr * 0.3, v0: v - gr * 0.25, v1: v + gr * 0.25 })) continue;
    flaeche(u, v, gr, gr, wz(i, 65) < 0.5 ? 'schuesseA' : 'schuesseB', 0.021, wz(i, 66) * 6.28);
  }
  if (!schwer) return sa.leer ? null : sa.fertig();

  // Riss vom Sockel nach oben, Wasserspur unter der Traufe
  if (wz(3, 70) < 0.55) {
    const u = 0.8 + wz(3, 71) * Math.max(0, w.L - 1.6), h = Math.min(w.hoch - 0.3, 2.4 + wz(3, 72) * 2.2), v0 = Math.max(0, fussBei(u)) + 0.1;
    if (h > 1.5 && frei({ u0: u - 0.15, u1: u + 0.15, v0: v0, v1: v0 + h }, false)) flaeche(u, v0 + h / 2, h * 0.45, h, 'riss', 0.021, (wz(3, 73) - 0.5) * 0.4);
  }
  if (!w.giebel && w.hoch > 3 && wz(4, 80) < 0.45) { const u = 0.6 + wz(4, 81) * Math.max(0, w.L - 1.2), h = Math.min(4.5, w.hoch * 0.55); flaeche(u, w.hoch - h / 2, 0.9, h, 'ablauf', 0.019); }

  // 4: weggebrochene Mauerecke oben am Haus, Schutt darunter
  if (w.L > 5 && w.hoch > 5 && wz(5, 90) < 0.35) {
    const gr = 1.7 + wz(5, 91) * 0.9, links = wz(5, 92) < 0.5, u = links ? 0.25 + gr / 2 : w.L - 0.25 - gr / 2, v = (w.giebel ? Math.min(w.hoch, w.traufH || w.hoch) : w.hoch) - gr / 2 - 0.15;
    if (v > 2.8 && frei({ u0: u - gr * 0.4, u1: u + gr * 0.4, v0: v - gr * 0.4, v1: v + gr * 0.4 }, false) && !fenster.some((f) => ueber(f, { u0: u - gr * 0.3, u1: u + gr * 0.3, v0: v - gr * 0.3, v1: v + gr * 0.3 }))) {
      flaeche(u, v, gr, gr, 'mauerloch', 0.026); schutt(u, gr * 0.7, 10 + Math.floor(wz(5, 93) * 6));
    }
  }
  // Loch im Dach mit Sparren: nur, wo die Neigung aus einem anstoßenden Giebel bekannt ist
  if (dachlage && !w.giebel && w.traufH > 2.5 && w.L > 5 && Math.abs(w.hoch - w.traufH) < 0.6 && wz(6, 100) < 0.45) dach(dachlage.tan, dachlage.halb);
  function dach(tan: number, halb: number) {
    const len = 2 + wz(6, 101) * 1.6, u = 0.8 + len / 2 + wz(6, 102) * Math.max(0, w.L - len - 1.6), wi = Math.atan(tan), c = Math.cos(wi), s = Math.sin(wi);
    const hang = norm(plus(mal(n3, -c), mal(OBEN, s))), dn = kreuz(r3, hang), tief = Math.min(1.1 + wz(6, 103) * 0.8, (halb / c - 0.4) / 1.9); // dn = Dachnormale nach außen oben; nie über den First
    if (tief < 0.7) return;
    const am = (uu: number, d: number, ab: number) => plus(P(uu, w.hoch, 0), mal(hang, d), mal(dn, ab)); // d = entlang des Hangs ab der Traufe
    sa.spiegel(am(u, tief, 0.12), mal(r3, len), mal(hang, tief * 1.6), dn, 'dachloch');
    flaeche(u, w.hoch - 0.6, len * 1.1, 1.2, 'russ', 0.02);
    // Sparren alle 0,75 m, verkohlt, einige gebrochen; eine Latte quer
    for (let t = -len / 2 + 0.2; t <= len / 2 - 0.1; t += 0.75) {
      const z = wz(u + t, 104), l = z < 0.3 ? tief * (0.6 + z) : tief * 1.9 + 0.3, uu = u + t * sg;
      klotz(am(uu, l / 2 - 0.3, 0.02), hang, dn, [l, 0.14, 0.08], z < 0.5 ? FARBE.verkohlt : FARBE.sparren);
    }
    klotz(am(u, tief * 1.3, 0.1), r3, hang, [len * 0.8, 0.05, 0.03], FARBE.verkohlt);
    schutt(u, len * 0.5, 6 + Math.floor(wz(6, 105) * 5), true);
  }
  // 5: Regenrinne hängt an einer Seite herab
  if (!w.giebel && w.traufH > 2.5 && Math.abs(w.hoch - w.traufH) < 0.6 && wz(7, 110) < 0.4) {
    const l = 2.4 + wz(7, 111) * 1.8, winkel = 0.35 + wz(7, 112) * 0.45, rechts = wz(7, 113) < 0.5, u0 = rechts ? 0.3 : w.L - 0.3;
    if (w.hoch - Math.sin(winkel) * l > 1.2 && l * Math.cos(winkel) < w.L - 0.5) {
      const d = (rechts ? 1 : -1) * sg, X = norm(plus(mal(r3, d * Math.cos(winkel)), mal(OBEN, -Math.sin(winkel)))), Y = kreuz(n3, X);
      klotz(plus(P(u0, w.hoch - 0.08, 0.15), mal(X, l / 2)), X, Y[1] < 0 ? mal(Y, -1) : Y, [l, 0.1, 0.13], wz(7, 114) < 0.5 ? FARBE.rinne : FARBE.rinneZink);
    }
  }
  // Schutt hier und da an der Wand
  for (let i = 0; i < Math.floor(w.L / 9 + wz(8, 120)); i++) schutt(0.5 + wz(i, 121) * (w.L - 1), 0.6, 4 + Math.floor(wz(i, 122) * 5));
  return sa.leer ? null : sa.fertig();
}
