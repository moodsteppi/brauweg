/**
 * Brosiedler-Kern: Raster, Zufall und Wegfinder.
 *
 * Alles hier ist rein und klein. Der Zufall ist ein xorshift aus der Saat —
 * `Math.random` würde jede Welt und jeden Piraten anders machen, und der
 * spätere Gleichschritt (Plan, Abschnitt 8) bräuchte auf jedem Gerät dasselbe.
 */

import { WASSER } from './katalog';
import type { Karte, Spielstand } from './typen';

export function feld(k: Karte, x: number, y: number): number {
  return y * k.breite + x;
}

export function imFeld(k: Karte, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < k.breite && y < k.hoehe;
}

/** xorshift32: ein Schritt. Der Zustand ist immer eine vorzeichenlose 32-Bit-Zahl ungleich 0. */
export function xorshift(s: number): number {
  let x = s >>> 0 || 1;
  x ^= x << 13;
  x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

/** Zufall für die Welterzeugung (nur lokal, nicht im Spielstand). */
export function zufallsquelle(saat: number): () => number {
  let s = (saat >>> 0) ^ 0x9e3779b9 || 1;
  return () => {
    s = xorshift(s);
    return s / 4294967296;
  };
}

/** Zufall im laufenden Spiel: Der Zustand steht im Spielstand und wird mitgespeichert. */
export function zufall(stand: Spielstand): number {
  stand.zufall = xorshift(stand.zufall);
  return stand.zufall / 4294967296;
}

/** So viele Felder nimmt ein Straßenbefehl höchstens an (`bauen.ts`). */
export const STRASSE_MAX = 2000;

/**
 * Die Felder von `von` nach `nach`, wie eine Straße dem Finger folgt: erst
 * entlang der längeren Achse, dann um die Ecke (aus der Insel-Probe). Ohne
 * Diagonalen, weil das Raster keine kennt.
 */
export function strassenweg(von: readonly [number, number], nach: readonly [number, number]): [number, number][] {
  const [x0, y0] = von;
  const [x1, y1] = nach;
  // Nur ganze Felder und höchstens so lang, wie ein Straßenbefehl annimmt:
  // Mit 1,5 als Ziel träfe `x !== x1` nie zu, und die Schleife füllte den
  // Speicher, bis die Seite abstürzt.
  const ganz = (v: number) => Number.isSafeInteger(v);
  if (!ganz(x0) || !ganz(y0) || !ganz(x1) || !ganz(y1)) return [];
  if (Math.abs(x1 - x0) + Math.abs(y1 - y0) >= STRASSE_MAX) return [];
  const weg: [number, number][] = [];
  const sx = Math.sign(x1 - x0);
  const sy = Math.sign(y1 - y0);
  let x = x0;
  let y = y0;
  weg.push([x, y]);
  if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) {
    while (x !== x1) weg.push([(x += sx), y]);
    while (y !== y1) weg.push([x, (y += sy)]);
  } else {
    while (y !== y1) weg.push([x, (y += sy)]);
    while (x !== x1) weg.push([(x += sx), y]);
  }
  return weg;
}

/** Die vier Nachbarn eines Feldes (nur die im Raster). */
export function nachbarn4(k: Karte, i: number): number[] {
  const x = i % k.breite;
  const y = (i - x) / k.breite;
  const r: number[] = [];
  if (x > 0) r.push(i - 1);
  if (x < k.breite - 1) r.push(i + 1);
  if (y > 0) r.push(i - k.breite);
  if (y < k.hoehe - 1) r.push(i + k.breite);
  return r;
}

/** Felder rund um eine quadratische Grundfläche (ohne Ecken), im Raster. */
export function rand(k: Karte, x: number, y: number, n: number): number[] {
  const r: number[] = [];
  for (let d = 0; d < n; d++) {
    if (imFeld(k, x + d, y - 1)) r.push(feld(k, x + d, y - 1));
    if (imFeld(k, x - 1, y + d)) r.push(feld(k, x - 1, y + d));
    if (imFeld(k, x + n, y + d)) r.push(feld(k, x + n, y + d));
    if (imFeld(k, x + d, y + n)) r.push(feld(k, x + d, y + n));
  }
  return r;
}

// ---------------------------------------------------------------------------
// Wegfinder auf dem Wasser (A*, acht Richtungen)
// ---------------------------------------------------------------------------

/** Kleiner Binärhaufen nach Schlüssel; bei Gleichstand gewinnt der kleinere Feldindex — sonst hinge der Weg an der Einfügereihenfolge. */
class Haufen {
  private schluessel: number[] = [];
  private werte: number[] = [];
  get leer(): boolean {
    return this.werte.length === 0;
  }
  private kleiner(a: number, b: number): boolean {
    const sa = this.schluessel[a];
    const sb = this.schluessel[b];
    return sa < sb || (sa === sb && this.werte[a] < this.werte[b]);
  }
  private tausche(a: number, b: number): void {
    [this.schluessel[a], this.schluessel[b]] = [this.schluessel[b], this.schluessel[a]];
    [this.werte[a], this.werte[b]] = [this.werte[b], this.werte[a]];
  }
  rein(s: number, w: number): void {
    this.schluessel.push(s);
    this.werte.push(w);
    let i = this.werte.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.kleiner(i, p)) break;
      this.tausche(i, p);
      i = p;
    }
  }
  raus(): number {
    const oben = this.werte[0];
    const letzt = this.werte.length - 1;
    this.tausche(0, letzt);
    this.schluessel.pop();
    this.werte.pop();
    let i = 0;
    const n = this.werte.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && this.kleiner(l, m)) m = l;
      if (r < n && this.kleiner(r, m)) m = r;
      if (m === i) break;
      this.tausche(i, m);
      i = m;
    }
    return oben;
  }
}

const WURZEL2 = Math.SQRT2;

/** Wiederverwendete Arbeitsfelder der Wegsuche (siehe `wasserweg`). Die Suche läuft synchron, also nie zweimal gleichzeitig. */
let suche: {
  n: number;
  kosten: Float64Array;
  vorher: Int32Array;
  marke: Uint32Array;
  zu: Uint32Array;
  generation: number;
} | null = null;

/**
 * Weg über Wasserfelder von `start` nach `ziel` (Feldindizes, beide Wasser),
 * ohne Start, mit Ziel. Diagonal nur, wenn beide Nachbarn Wasser sind —
 * sonst schnitte ein Schiff die Ecke einer Landzunge. `null`, wenn es keinen
 * Weg gibt.
 */
export function wasserweg(k: Karte, start: number, ziel: number): number[] | null {
  if (start === ziel) return [];
  if (k.boden[start] !== WASSER || k.boden[ziel] !== WASSER) return null;
  const n = k.breite * k.hoehe;
  // Arbeitsfelder einmal anlegen und je Suche über eine Generationsmarke
  // gültig machen: Neu angelegt wären es auf der 256er-Karte 832 KiB je
  // Suche, und Piraten suchen auf beweglichen Zielen ohne Wegespeicher.
  if (!suche || suche.n !== n) {
    suche = { n, kosten: new Float64Array(n), vorher: new Int32Array(n), marke: new Uint32Array(n), zu: new Uint32Array(n), generation: 0 };
  }
  suche.generation += 1;
  if (suche.generation >= 0xffffffff) {
    suche.marke.fill(0);
    suche.zu.fill(0);
    suche.generation = 1;
  }
  const gen = suche.generation;
  const { marke, vorher } = suche;
  const kostenFeld = suche.kosten;
  const zuFeld = suche.zu;
  const kostenVon = (i: number) => (marke[i] === gen ? kostenFeld[i] : Infinity);
  const istZu = (i: number) => zuFeld[i] === gen;
  const zx = ziel % k.breite;
  const zy = (ziel - zx) / k.breite;
  const schaetze = (i: number): number => {
    const x = i % k.breite;
    const y = (i - x) / k.breite;
    const dx = Math.abs(x - zx);
    const dy = Math.abs(y - zy);
    return Math.max(dx, dy) + (WURZEL2 - 1) * Math.min(dx, dy);
  };
  const haufen = new Haufen();
  kostenFeld[start] = 0;
  marke[start] = gen;
  vorher[start] = -1;
  haufen.rein(schaetze(start), start);
  while (!haufen.leer) {
    const i = haufen.raus();
    if (istZu(i)) continue;
    zuFeld[i] = gen;
    if (i === ziel) break;
    const x = i % k.breite;
    const y = (i - x) / k.breite;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= k.breite || ny >= k.hoehe) continue;
        const j = ny * k.breite + nx;
        if (istZu(j) || k.boden[j] !== WASSER) continue;
        if (dx !== 0 && dy !== 0) {
          if (k.boden[y * k.breite + nx] !== WASSER || k.boden[ny * k.breite + x] !== WASSER) continue;
        }
        const neu = kostenFeld[i] + (dx !== 0 && dy !== 0 ? WURZEL2 : 1);
        if (neu < kostenVon(j)) {
          kostenFeld[j] = neu;
          marke[j] = gen;
          vorher[j] = i;
          haufen.rein(neu + schaetze(j), j);
        }
      }
    }
  }
  if (!istZu(ziel)) return null;
  const weg: number[] = [];
  for (let i = ziel; i !== start; i = vorher[i]) weg.push(i);
  return weg.reverse();
}

/** Länge eines Weges in Feldern (diagonal √2). */
export function weglaenge(k: Karte, start: number, weg: number[]): number {
  let summe = 0;
  let vor = start;
  for (const i of weg) {
    const dx = Math.abs((i % k.breite) - (vor % k.breite));
    const dy = Math.abs(Math.floor(i / k.breite) - Math.floor(vor / k.breite));
    summe += dx !== 0 && dy !== 0 ? WURZEL2 : 1;
    vor = i;
  }
  return summe;
}
