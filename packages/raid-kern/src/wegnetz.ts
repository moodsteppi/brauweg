// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/wegnetz.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Wegenetz aus den OSM-Straßen: Knoten an gemeinsamen Punkten, für Bots und später Zombie-Horden.
export interface Strasse { /** Asphaltgasse: Fußgängerzone mit Asphaltbahn und Granitrinnen */ ag?: 1; k: string; n: string; p: [number, number][]; /** Parken links/rechts (OSM): 1 ja, 0 nein, -1 unbekannt */ pk?: number[]; /** Fahrstreifen-Pfeile (OSM turn:lanes) vorwärts/rückwärts, links→rechts */ tl?: { f?: string[]; b?: string[] }; /** Einbahnstraße */ ow?: number }

export const BEGEHBAR = new Set(['pedestrian', 'footway', 'residential', 'living_street', 'service', 'tertiary', 'secondary', 'primary',
  'unclassified', 'path', 'cycleway', 'steps', 'secondary_link', 'tertiary_link']);

export class Wegenetz {
  readonly x: number[] = [];
  readonly y: number[] = [];
  readonly nachbarn: number[][] = [];
  private index = new Map<string, number>();
  private raster = new Map<string, number[]>();

  constructor(strassen: Strasse[], gebiet: readonly [number, number, number, number]) {
    const [x0, y0, x1, y1] = gebiet;
    for (const s of strassen) {
      if (!BEGEHBAR.has(s.k)) continue;
      let vorher = -1;
      for (const [px, py] of s.p) {
        if (px < x0 || px > x1 || py < y0 || py > y1) { vorher = -1; continue; }
        const k = this.knoten(px, py);
        if (vorher >= 0 && vorher !== k) this.verbinden(vorher, k);
        vorher = k;
      }
    }
  }

  private knoten(x: number, y: number) {
    const s = `${Math.round(x * 2)},${Math.round(y * 2)}`;
    let k = this.index.get(s);
    if (k === undefined) {
      k = this.x.length; this.x.push(x); this.y.push(y); this.nachbarn.push([]); this.index.set(s, k);
      const r = `${Math.floor(x / 40)},${Math.floor(y / 40)}`;
      (this.raster.get(r) ?? (this.raster.set(r, []), this.raster.get(r)!)).push(k);
    }
    return k;
  }
  private verbinden(a: number, b: number) {
    if (!this.nachbarn[a].includes(b)) this.nachbarn[a].push(b);
    if (!this.nachbarn[b].includes(a)) this.nachbarn[b].push(a);
  }

  get anzahl() { return this.x.length; }

  private geprueft = false;
  /** Kanten entfernen, die durch Wände gehen (Durchgänge unter Häusern, Passagen). Einmalig. */
  pruefen(frei: (ax: number, ay: number, bx: number, by: number) => boolean) {
    if (this.geprueft) return 0;
    this.geprueft = true;
    let weg = 0;
    for (let a = 0; a < this.anzahl; a++) {
      for (const b of [...this.nachbarn[a]]) {
        if (b < a) continue;
        if (frei(this.x[a], this.y[a], this.x[b], this.y[b])) continue;
        this.nachbarn[a] = this.nachbarn[a].filter((k) => k !== b);
        this.nachbarn[b] = this.nachbarn[b].filter((k) => k !== a);
        weg++;
      }
    }
    this.hauptnetz();
    return weg;
  }

  /** Größtes zusammenhängendes Netz markieren; naechster() nimmt nur noch Knoten daraus */
  private haupt: Uint8Array | null = null;
  private hauptnetz() {
    const komp = new Int32Array(this.anzahl).fill(-1);
    let beste = -1, groesse = 0, nr = 0;
    for (let s = 0; s < this.anzahl; s++) {
      if (komp[s] >= 0 || !this.nachbarn[s].length) continue;
      const stapel = [s]; komp[s] = nr; let n = 0;
      while (stapel.length) { const k = stapel.pop()!; n++; for (const m of this.nachbarn[k]) if (komp[m] < 0) { komp[m] = nr; stapel.push(m); } }
      if (n > groesse) { groesse = n; beste = nr; }
      nr++;
    }
    this.haupt = new Uint8Array(this.anzahl);
    for (let k = 0; k < this.anzahl; k++) this.haupt[k] = komp[k] === beste ? 1 : 0;
  }

  naechster(x: number, y: number): number {
    let best = -1, bd = Infinity;
    for (let r = 0; r < 6 && best < 0; r++) {
      const cx = Math.floor(x / 40), cy = Math.floor(y / 40);
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const k of this.raster.get(`${cx + i},${cy + j}`) ?? []) {
          const d = (this.x[k] - x) ** 2 + (this.y[k] - y) ** 2;
          if (d < bd && this.nachbarn[k].length && (!this.haupt || this.haupt[k])) { bd = d; best = k; }
        }
      }
    }
    return best;
  }

  /** Kürzester Weg (A*) als Knotenliste von → nach, null wenn nicht verbunden. strafe(k) macht Knoten teurer (Seuche) */
  route(von: number, nach: number, strafe?: (k: number) => number): number[] | null {
    if (von < 0 || nach < 0) return null;
    if (von === nach) return [von];
    const g = new Map<number, number>([[von, 0]]), her = new Map<number, number>();
    const h = (k: number) => Math.hypot(this.x[k] - this.x[nach], this.y[k] - this.y[nach]);
    // binärer Heap aus [f, knoten]
    const heap: [number, number][] = [[h(von), von]];
    const rein = (e: [number, number]) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const raus = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const zu = new Set<number>();
    let schritte = 0;
    while (heap.length && schritte++ < 40000) {
      const [, k] = raus();
      if (k === nach) {
        const weg = [k];
        let c = k;
        while (her.has(c)) { c = her.get(c)!; weg.push(c); }
        return weg.reverse();
      }
      if (zu.has(k)) continue;
      zu.add(k);
      const gk = g.get(k)!;
      for (const n of this.nachbarn[k]) {
        if (zu.has(n)) continue;
        const kosten = gk + Math.hypot(this.x[n] - this.x[k], this.y[n] - this.y[k]) * (strafe ? strafe(n) : 1);
        if (kosten < (g.get(n) ?? Infinity)) { g.set(n, kosten); her.set(n, k); rein([kosten + h(n), n]); }
      }
    }
    return null;
  }

  /** Nächster Knoten auf einem zufälligen Weg, ohne direkt umzudrehen */
  weiter(von: number, vorher: number, zufall: () => number): number {
    const n = this.nachbarn[von];
    if (!n.length) return von;
    const auswahl = n.length > 1 ? n.filter((k) => k !== vorher) : n;
    return auswahl[Math.floor(zufall() * auswahl.length)];
  }
}
