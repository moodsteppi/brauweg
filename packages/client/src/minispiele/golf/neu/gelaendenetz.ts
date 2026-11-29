/**
 * Das Geländenetz: aus den Höhenteilen einer Bahn wird ein Dreiecksnetz —
 * als reine Zahlenfelder, ohne three und ohne DOM, damit es sich prüfen lässt.
 *
 * Die Höhe selbst kommt ausschließlich aus `bodenhoehe` und `gefaelle`
 * (hoehe.ts): Der Ball rollt dort, wo die Physik den Boden sieht, also muss
 * die Bühne ihn genau dort zeichnen. Hier wird nichts über Plateaus und
 * Rampen noch einmal ausgerechnet.
 *
 * **Jede Zelle hat ihre eigenen vier Ecken.** Ein Höhenfeld mit einer Höhe
 * je Gitterpunkt verschmiert jede Stufe zu einer Schräge von einer
 * Zellenbreite — die Kante eines Plateaus sähe aus wie eine Rampe, und der
 * Ball prallte scheinbar an Luft ab. Deshalb:
 *  - die Gitterlinien laufen durch jede Kante eines Plateaus und einer Rampe;
 *  - jede Ecke wird von INNEN der Zelle her abgelesen (ein Haar zur
 *    Zellenmitte gerückt und mit dem Gefälle auf die Ecke zurückgerechnet —
 *    so ist die Rampe an der Ecke genau, und zwei Zellen derselben Rampe
 *    schließen ohne Spalt);
 *  - wo zwei Nachbarzellen an ihrer gemeinsamen Kante verschieden hoch sind,
 *    entsteht eine senkrechte Wand (in der Bühne: Mauerwerk).
 *
 * Eine flache Bahn ergibt genau ein Viereck — sie sieht aus wie vor dem Gelände.
 */

import { bodenhoehe, gefaelle, hatHoehe } from '../hoehe';
import type { Karte } from '../karte';

/** Ein Dreiecksnetz als Felder: je Ecke drei Orte, drei Normalen, zwei UV. */
export interface Netzdaten {
  orte: Float32Array;
  normalen: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
}

/** Ein Stück Bahnkante mit der Bodenhöhe an seinen beiden Enden. */
export interface Randstueck {
  /** Lage längs der Kante (Bahn-x bei Nord und Süd, Bahn-y bei West und Ost). */
  von: number;
  bis: number;
  hVon: number;
  hBis: number;
}

export interface Gelaendenetz {
  boden: Netzdaten;
  /** Senkrechte Wände an Stufen innerhalb der Bahn. */
  waende: Netzdaten;
  /** Die Gitterlinien. */
  xs: number[];
  ys: number[];
  /** Bodenhöhe längs der vier Bahnkanten — darauf stehen Bande und Sockel. */
  rand: { n: Randstueck[]; s: Randstueck[]; w: Randstueck[]; o: Randstueck[] };
  flach: boolean;
}

/** So weit wird eine Ecke zur Zellenmitte gerückt, um die Zelle zu treffen und nicht ihre Nachbarin. */
const HAAR = 1e-4;
/** Ab diesem Höhenunterschied an einer gemeinsamen Kante steht eine Wand. */
const STUFE = 1e-3;

type Hoehenkarte = Pick<Karte, 'breite' | 'hoehe' | 'hoehen'>;

/** Sammelt Ecken und Dreiecke; am Ende werden daraus feste Felder. */
class Sammler {
  orte: number[] = [];
  normalen: number[] = [];
  uv: number[] = [];
  index: number[] = [];

  ecke(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    this.orte.push(x, y, z);
    this.normalen.push(nx, ny, nz);
    this.uv.push(u, v);
    return this.orte.length / 3 - 1;
  }

  /**
   * Ein Viereck aus vier schon angelegten Ecken (reihum). Die Drehrichtung
   * richtet sich nach der gewünschten Normale: Vorder- und Rückseite müssen
   * zur Normale passen, sonst liegt die sichtbare Seite im Dunkeln.
   */
  viereck(a: number, b: number, c: number, d: number, nx: number, ny: number, nz: number): void {
    const o = this.orte;
    const e1x = o[b * 3] - o[a * 3];
    const e1y = o[b * 3 + 1] - o[a * 3 + 1];
    const e1z = o[b * 3 + 2] - o[a * 3 + 2];
    const e2x = o[d * 3] - o[a * 3];
    const e2y = o[d * 3 + 1] - o[a * 3 + 1];
    const e2z = o[d * 3 + 2] - o[a * 3 + 2];
    const gx = e1y * e2z - e1z * e2y;
    const gy = e1z * e2x - e1x * e2z;
    const gz = e1x * e2y - e1y * e2x;
    if (gx * nx + gy * ny + gz * nz >= 0) this.index.push(a, b, c, a, c, d);
    else this.index.push(a, c, b, a, d, c);
  }

  fertig(): Netzdaten {
    return {
      orte: Float32Array.from(this.orte),
      normalen: Float32Array.from(this.normalen),
      uv: Float32Array.from(this.uv),
      index: Uint32Array.from(this.index),
    };
  }
}

/** Sortierte Gitterlinien von 0 bis `ende`: das Raster und jede genannte Kante. */
function linien(ende: number, raster: number, kanten: readonly number[]): number[] {
  const roh: number[] = [0, ende];
  if (raster > 0 && Number.isFinite(raster)) {
    for (let v = raster; v < ende - 1e-6; v += raster) roh.push(v);
  }
  for (const k of kanten) if (k > 1e-6 && k < ende - 1e-6) roh.push(k);
  roh.sort((a, b) => a - b);
  const sauber: number[] = [];
  for (const v of roh) if (sauber.length === 0 || v - sauber[sauber.length - 1] > 1e-6) sauber.push(v);
  return sauber;
}

const gef: [number, number] = [0, 0];

/**
 * Bodenhöhe an der Ecke `(x, y)`, gesehen aus der Zelle mit der Mitte
 * `(mx, my)`: einen Hauch nach innen abgelesen und mit dem Gefälle auf die
 * Ecke zurückgerechnet. Schreibt die Normale des Bodens in `normale`.
 */
export function eckhoehe(karte: Hoehenkarte, x: number, y: number, mx: number, my: number, normale?: [number, number, number]): number {
  const px = x + (mx > x ? HAAR : -HAAR);
  const py = y + (my > y ? HAAR : -HAAR);
  const h = bodenhoehe(karte.hoehen, px, py);
  gefaelle(karte.hoehen, px, py, gef);
  if (normale) {
    const lang = Math.sqrt(gef[0] * gef[0] + 1 + gef[1] * gef[1]);
    normale[0] = -gef[0] / lang;
    normale[1] = 1 / lang;
    normale[2] = -gef[1] / lang;
  }
  return h + gef[0] * (x - px) + gef[1] * (y - py);
}

/**
 * Die Linien, an denen der Boden springen oder abknicken kann: die Kanten
 * jedes Plateaus und jeder Rampe (Hügel laufen glatt aus und haben keine).
 * Das Geländenetz legt seine Gitterlinien hindurch, die Flächen auf dem
 * Gelände teilen sich an denselben Linien (`aufsGelaende`).
 */
export function gelaendekanten(karte: Pick<Karte, 'hoehen'>): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  for (const t of karte.hoehen ?? []) {
    if (t.art === 'huegel') continue;
    x.push(t.x, t.x + t.w);
    y.push(t.y, t.y + t.h);
  }
  return { x, y };
}

/** Ein Vieleck in der Ebene als flache Liste `[x0, z0, x1, z1, …]`. */
type Vieleck = number[];

/**
 * Teilt ein konvexes Vieleck an der Geraden `achse = k` (0: x, 1: z) in die
 * Teile davor und dahinter. Die Reihenfolge der Ecken bleibt — und mit ihr
 * die Drehrichtung, an der die Vorderseite hängt.
 */
function teile(vieleck: Vieleck, achse: 0 | 1, k: number): [Vieleck, Vieleck] {
  const vor: Vieleck = [];
  const nach: Vieleck = [];
  const n = vieleck.length / 2;
  for (let i = 0; i < n; i += 1) {
    const ax = vieleck[i * 2];
    const az = vieleck[i * 2 + 1];
    const j = (i + 1) % n;
    const bx = vieleck[j * 2];
    const bz = vieleck[j * 2 + 1];
    const a = achse === 0 ? ax : az;
    const b = achse === 0 ? bx : bz;
    if (a <= k) vor.push(ax, az);
    if (a >= k) nach.push(ax, az);
    // Schneidet die Seite die Gerade echt, bekommen beide Teile den Schnittpunkt.
    if ((a < k && b > k) || (a > k && b < k)) {
      const f = (k - a) / (b - a);
      const sx = ax + (bx - ax) * f;
      const sz = az + (bz - az) * f;
      vor.push(sx, sz);
      nach.push(sx, sz);
    }
  }
  return [vor, nach];
}

/** So weit wird eine Ecke zur Mitte ihres Stücks gerückt, um es zu treffen und nicht den Nachbarn jenseits einer Stufe. */
const INNEN = 1e-4;

/**
 * Legt ein flaches Dreiecksnetz (Ecken als `[x0, z0, x1, z1, …]`, Dreiecke
 * als Index) auf das Gelände: für Sand, Eis, das Ufer des Wassers, das Loch
 * und die Abschlagmatte.
 *
 * **Geteilt wird an den Geländekanten.** Vorher bekam jede Ecke ihre Höhe
 * einzeln, und ein Dreieck, das über eine Plateaukante reichte, spannte
 * sich schräg von unten nach oben: Auf der tiefen Seite schwebte die Zone
 * über dem Boden, auf der hohen verschwand sie darin. Jetzt wird jedes
 * Dreieck an jeder Kante durchgeschnitten, die es kreuzt, und jedes Stück
 * liest seine Ecken von INNEN ab — genau wie das Geländenetz seine Zellen.
 * An einer Stufe reißt die Fläche also auf, wie der Boden darunter, und die
 * Stufenwand des Geländes deckt die Lücke.
 *
 * Die Ecken werden nicht geteilt (jedes Stück hat seine eigenen): Zwei
 * Stücke beiderseits einer Stufe haben an derselben Stelle zwei Höhen.
 */
export function aufsGelaende(karte: Hoehenkarte, punkte: readonly number[], index: readonly number[], hub: number, uvVon: (x: number, z: number) => [number, number]): Netzdaten {
  const { x: kantenX, y: kantenY } = gelaendekanten(karte);
  const s = new Sammler();
  const n: [number, number, number] = [0, 1, 0];
  for (let d = 0; d < index.length; d += 3) {
    let stuecke: Vieleck[] = [[punkte[index[d] * 2], punkte[index[d] * 2 + 1], punkte[index[d + 1] * 2], punkte[index[d + 1] * 2 + 1], punkte[index[d + 2] * 2], punkte[index[d + 2] * 2 + 1]]];
    for (const [achse, kanten] of [
      [0, kantenX],
      [1, kantenY],
    ] as const) {
      for (const k of kanten) {
        const neu: Vieleck[] = [];
        for (const v of stuecke) {
          let min = Infinity;
          let max = -Infinity;
          for (let i = achse; i < v.length; i += 2) {
            min = Math.min(min, v[i]);
            max = Math.max(max, v[i]);
          }
          // Nur was die Kante echt kreuzt, wird geteilt; ein Stück, das sie bloß berührt, bleibt ganz.
          if (min < k - 1e-9 && max > k + 1e-9) {
            for (const teil of teile(v, achse, k)) if (teil.length >= 6) neu.push(teil);
          } else {
            neu.push(v);
          }
        }
        stuecke = neu;
      }
    }
    for (const v of stuecke) {
      const ecken = v.length / 2;
      let mx = 0;
      let mz = 0;
      for (let i = 0; i < ecken; i += 1) {
        mx += v[i * 2] / ecken;
        mz += v[i * 2 + 1] / ecken;
      }
      const erste = s.orte.length / 3;
      for (let i = 0; i < ecken; i += 1) {
        const x = v[i * 2];
        const z = v[i * 2 + 1];
        const h = innenhoehe(karte, x, z, mx, mz, n);
        const [u, w] = uvVon(x, z);
        s.ecke(x, h + hub, z, n[0], n[1], n[2], u, w);
      }
      // Ein Fächer aus der ersten Ecke: Die Stücke sind konvex, und die Drehrichtung des Dreiecks bleibt erhalten.
      for (let i = 1; i < ecken - 1; i += 1) s.index.push(erste, erste + i, erste + i + 1);
    }
  }
  return s.fertig();
}

/**
 * Bodenhöhe an `(x, z)`, gesehen aus dem Stück mit der Mitte `(mx, mz)`: ein
 * Hauch auf die Mitte zu abgelesen und mit dem Gefälle auf die Ecke
 * zurückgerechnet (wie `eckhoehe`, nur längs der Richtung zur Mitte — ein
 * Stück ist kein achsengerades Viereck).
 */
function innenhoehe(karte: Hoehenkarte, x: number, z: number, mx: number, mz: number, normale: [number, number, number]): number {
  const dx = mx - x;
  const dz = mz - z;
  const lang = Math.hypot(dx, dz);
  const px = lang > 0 ? x + (dx / lang) * INNEN : x;
  const pz = lang > 0 ? z + (dz / lang) * INNEN : z;
  const h = bodenhoehe(karte.hoehen, px, pz);
  gefaelle(karte.hoehen, px, pz, gef);
  const l = Math.sqrt(gef[0] * gef[0] + 1 + gef[1] * gef[1]);
  normale[0] = -gef[0] / l;
  normale[1] = 1 / l;
  normale[2] = -gef[1] / l;
  return h + gef[0] * (x - px) + gef[1] * (z - pz);
}

/** Fasst Kantenstücke zusammen, die ohne Sprung und mit derselben Steigung aneinanderliegen. */
function verschmelze(stuecke: Randstueck[]): Randstueck[] {
  const fertig: Randstueck[] = [];
  for (const s of stuecke) {
    const letzter = fertig[fertig.length - 1];
    if (letzter) {
      const steigA = (letzter.hBis - letzter.hVon) / Math.max(1e-9, letzter.bis - letzter.von);
      const steigB = (s.hBis - s.hVon) / Math.max(1e-9, s.bis - s.von);
      if (Math.abs(letzter.hBis - s.hVon) < 1e-4 && Math.abs(steigA - steigB) < 1e-4) {
        letzter.bis = s.bis;
        letzter.hBis = s.hBis;
        continue;
      }
    }
    fertig.push({ ...s });
  }
  return fertig;
}

/**
 * Das Netz einer Bahn.
 *
 * @param raster         Kantenlänge einer Zelle auf Bahnen mit Höhe
 * @param bodenJeEinheit Kacheln je Einheit auf dem Boden (die Mähstreifen hängen daran)
 * @param wandJeEinheit  Kacheln je Einheit auf den Stufenwänden
 */
export function gelaendenetz(karte: Hoehenkarte, raster = 0.5, bodenJeEinheit = 0.25, wandJeEinheit = 0.5): Gelaendenetz {
  const flach = !hatHoehe(karte);
  const { x: kantenX, y: kantenY } = gelaendekanten(karte);
  const xs = linien(karte.breite, flach ? 0 : raster, kantenX);
  const ys = linien(karte.hoehe, flach ? 0 : raster, kantenY);
  const nx = xs.length - 1;
  const ny = ys.length - 1;

  // Eckhöhen je Zelle: 0 Nordwest, 1 Nordost, 2 Südwest, 3 Südost.
  const hoehen = new Float64Array(nx * ny * 4);
  const boden = new Sammler();
  const n: [number, number, number] = [0, 1, 0];
  const mxBahn = karte.breite / 2;
  const myBahn = karte.hoehe / 2;
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const x0 = xs[i];
      const x1 = xs[i + 1];
      const y0 = ys[j];
      const y1 = ys[j + 1];
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const ecken: number[] = [];
      for (let e = 0; e < 4; e += 1) {
        const x = e % 2 === 0 ? x0 : x1;
        const y = e < 2 ? y0 : y1;
        const h = flach ? 0 : eckhoehe(karte, x, y, mx, my, n);
        hoehen[(j * nx + i) * 4 + e] = h;
        // Dieselbe Lage der Kachel wie die Fläche der Stilprobe: von der Bahnmitte aus, Süden nach unten.
        ecken.push(boden.ecke(x, h, y, flach ? 0 : n[0], flach ? 1 : n[1], flach ? 0 : n[2], (x - mxBahn) * bodenJeEinheit, (myBahn - y) * bodenJeEinheit));
      }
      boden.viereck(ecken[0], ecken[2], ecken[3], ecken[1], 0, 1, 0);
    }
  }
  const h = (i: number, j: number, e: number): number => hoehen[(j * nx + i) * 4 + e];

  const waende = new Sammler();
  /** Eine Wand an einer gemeinsamen Kante; `(ax, az)`–`(bx, bz)` ist die Kante, 1 und 2 die beiden Seiten. */
  const wand = (ax: number, az: number, bx: number, bz: number, h1a: number, h1b: number, h2a: number, h2b: number, n1x: number, n1z: number): void => {
    if (Math.abs(h1a - h2a) < STUFE && Math.abs(h1b - h2b) < STUFE) return;
    const obenA = Math.max(h1a, h2a);
    const untenA = Math.min(h1a, h2a);
    const obenB = Math.max(h1b, h2b);
    const untenB = Math.min(h1b, h2b);
    // Die Wand schaut zur tieferen Seite. `(n1x, n1z)` zeigt von Seite 1 nach Seite 2.
    const zuZwei = h1a + h1b >= h2a + h2b ? 1 : -1;
    const wx = n1x * zuZwei;
    const wz = n1z * zuZwei;
    const lang = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
    const ua = (ax + az) * wandJeEinheit;
    const ub = ua + lang * wandJeEinheit;
    const a = waende.ecke(ax, obenA, az, wx, 0, wz, ua, obenA * wandJeEinheit);
    const b = waende.ecke(bx, obenB, bz, wx, 0, wz, ub, obenB * wandJeEinheit);
    const c = waende.ecke(bx, untenB, bz, wx, 0, wz, ub, untenB * wandJeEinheit);
    const d = waende.ecke(ax, untenA, az, wx, 0, wz, ua, untenA * wandJeEinheit);
    waende.viereck(a, b, c, d, wx, 0, wz);
  };
  if (!flach) {
    for (let j = 0; j < ny; j += 1) {
      for (let i = 1; i < nx; i += 1) {
        // Linie x = xs[i]: links die Zelle (i − 1), rechts die Zelle i.
        wand(xs[i], ys[j], xs[i], ys[j + 1], h(i - 1, j, 1), h(i - 1, j, 3), h(i, j, 0), h(i, j, 2), 1, 0);
      }
    }
    for (let j = 1; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        // Linie y = ys[j]: oben (Norden) die Zelle (j − 1), unten die Zelle j.
        wand(xs[i], ys[j], xs[i + 1], ys[j], h(i, j - 1, 2), h(i, j - 1, 3), h(i, j, 0), h(i, j, 1), 0, 1);
      }
    }
  }

  const rand = {
    n: verschmelze(Array.from({ length: nx }, (_, i) => ({ von: xs[i], bis: xs[i + 1], hVon: h(i, 0, 0), hBis: h(i, 0, 1) }))),
    s: verschmelze(Array.from({ length: nx }, (_, i) => ({ von: xs[i], bis: xs[i + 1], hVon: h(i, ny - 1, 2), hBis: h(i, ny - 1, 3) }))),
    w: verschmelze(Array.from({ length: ny }, (_, j) => ({ von: ys[j], bis: ys[j + 1], hVon: h(0, j, 0), hBis: h(0, j, 2) }))),
    o: verschmelze(Array.from({ length: ny }, (_, j) => ({ von: ys[j], bis: ys[j + 1], hVon: h(nx - 1, j, 1), hBis: h(nx - 1, j, 3) }))),
  };

  return { boden: boden.fertig(), waende: waende.fertig(), xs, ys, rand, flach };
}

/* --------------------------------------------------------------------------
 * Streifen: Bande, Deckleiste und Sockel längs einer Bahnkante
 * ----------------------------------------------------------------------- */

/** Ein Abschnitt eines Streifens: Lage längs der Kante und Unter- und Oberkante an beiden Enden. */
export interface Streifenstueck {
  von: number;
  bis: number;
  untenVon: number;
  untenBis: number;
  obenVon: number;
  obenBis: number;
}

export interface Streifenlage {
  /** Anfangspunkt der Kante in der Welt (x, z) bei Lage 0 und ihre Richtung als Einheitsvektor. */
  ax: number;
  az: number;
  rx: number;
  rz: number;
  /** Querrichtung als Einheitsvektor und die Lage der beiden Längsseiten darauf. */
  qx: number;
  qz: number;
  q0: number;
  q1: number;
  /** Lage längs der Kante, an der die Kachel ihren Nullpunkt hat (die Mitte der Bande). */
  mitte: number;
  /** Auf der Oberseite läuft die Kachel quer statt längs (so war die Deckleiste der Längsbanden bekachelt). */
  obenQuer?: boolean;
}

/**
 * Ein Balken längs einer Geraden, dessen Unter- und Oberkante dem Gelände
 * folgen: die Bande, ihre Deckleiste und der Sockel darunter. Auf flacher
 * Bahn ist das genau der Quader der Stilprobe, mit derselben Kachellage.
 * Ohne Boden — den sieht niemand.
 */
export function streifennetz(stuecke: readonly Streifenstueck[], lage: Streifenlage, jeEinheit: number): Netzdaten {
  const s = new Sammler();
  const { ax, az, rx, rz, qx, qz, q0, q1 } = lage;
  const qm = (q0 + q1) / 2;
  const wx = (lang: number, quer: number): number => ax + rx * lang + qx * quer;
  const wz = (lang: number, quer: number): number => az + rz * lang + qz * quer;
  stuecke.forEach((st, nr) => {
    const mVon = (st.untenVon + st.obenVon) / 2;
    const mBis = (st.untenBis + st.obenBis) / 2;
    const uVon = (st.von - lage.mitte) * jeEinheit;
    const uBis = (st.bis - lage.mitte) * jeEinheit;
    // Die beiden Längsseiten.
    for (const [q, vorz] of [
      [q0, -1],
      [q1, 1],
    ] as const) {
      const nxv = qx * vorz;
      const nzv = qz * vorz;
      const a = s.ecke(wx(st.von, q), st.obenVon, wz(st.von, q), nxv, 0, nzv, uVon, (st.obenVon - mVon) * jeEinheit);
      const b = s.ecke(wx(st.bis, q), st.obenBis, wz(st.bis, q), nxv, 0, nzv, uBis, (st.obenBis - mBis) * jeEinheit);
      const c = s.ecke(wx(st.bis, q), st.untenBis, wz(st.bis, q), nxv, 0, nzv, uBis, (st.untenBis - mBis) * jeEinheit);
      const d = s.ecke(wx(st.von, q), st.untenVon, wz(st.von, q), nxv, 0, nzv, uVon, (st.untenVon - mVon) * jeEinheit);
      s.viereck(a, b, c, d, nxv, 0, nzv);
    }
    // Die Oberseite, mit der Steigung in der Normale.
    {
      const steig = (st.obenBis - st.obenVon) / Math.max(1e-9, st.bis - st.von);
      const lang = Math.sqrt(steig * steig + 1);
      const nxv = (-rx * steig) / lang;
      const nyv = 1 / lang;
      const nzv = (-rz * steig) / lang;
      const uv = (langs: number, quer: number): [number, number] =>
        lage.obenQuer ? [(quer - qm) * jeEinheit, (langs - lage.mitte) * jeEinheit] : [(langs - lage.mitte) * jeEinheit, (quer - qm) * jeEinheit];
      const ecke = (langs: number, quer: number, y: number): number => {
        const [u, v] = uv(langs, quer);
        return s.ecke(wx(langs, quer), y, wz(langs, quer), nxv, nyv, nzv, u, v);
      };
      const a = ecke(st.von, q0, st.obenVon);
      const b = ecke(st.bis, q0, st.obenBis);
      const c = ecke(st.bis, q1, st.obenBis);
      const d = ecke(st.von, q1, st.obenVon);
      s.viereck(a, b, c, d, nxv, nyv, nzv);
    }
    // Stirnseiten: nur wo der Streifen anfängt, endet oder springt.
    const davor = stuecke[nr - 1];
    const danach = stuecke[nr + 1];
    const offenVorn = !davor || Math.abs(davor.bis - st.von) > 1e-6 || Math.abs(davor.obenBis - st.obenVon) > STUFE || Math.abs(davor.untenBis - st.untenVon) > STUFE;
    const offenHinten = !danach || Math.abs(danach.von - st.bis) > 1e-6 || Math.abs(danach.obenVon - st.obenBis) > STUFE || Math.abs(danach.untenVon - st.untenBis) > STUFE;
    const stirn = (langs: number, unten: number, oben: number, vorz: number): void => {
      const m = (unten + oben) / 2;
      const nxv = rx * vorz;
      const nzv = rz * vorz;
      const a = s.ecke(wx(langs, q0), oben, wz(langs, q0), nxv, 0, nzv, (q0 - qm) * jeEinheit, (oben - m) * jeEinheit);
      const b = s.ecke(wx(langs, q1), oben, wz(langs, q1), nxv, 0, nzv, (q1 - qm) * jeEinheit, (oben - m) * jeEinheit);
      const c = s.ecke(wx(langs, q1), unten, wz(langs, q1), nxv, 0, nzv, (q1 - qm) * jeEinheit, (unten - m) * jeEinheit);
      const d = s.ecke(wx(langs, q0), unten, wz(langs, q0), nxv, 0, nzv, (q0 - qm) * jeEinheit, (unten - m) * jeEinheit);
      s.viereck(a, b, c, d, nxv, 0, nzv);
    };
    if (offenVorn) stirn(st.von, st.untenVon, st.obenVon, -1);
    if (offenHinten) stirn(st.bis, st.untenBis, st.obenBis, 1);
  });
  return s.fertig();
}

/** Bodenhöhe längs einer Kante an der Lage `lage` (geradlinig zwischen den Enden des Stücks). */
export function randhoehe(stuecke: readonly Randstueck[], lage: number): number {
  for (const s of stuecke) {
    if (lage <= s.bis + 1e-9) {
      const f = Math.min(1, Math.max(0, (lage - s.von) / Math.max(1e-9, s.bis - s.von)));
      return s.hVon + (s.hBis - s.hVon) * f;
    }
  }
  const letzter = stuecke[stuecke.length - 1];
  return letzter ? letzter.hBis : 0;
}
