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

/** Was die Nahwegsuche von der Welt braucht (Grundrisse erfüllt es) */
export interface Hindernisse {
  schieben(pos: { x: number; y: number }, dx: number, dy: number, r: number, fuss?: number, team?: number): void;
  kistenSchieben(pos: { x: number; y: number }, r: number, fuss: number, rutsch?: number): void;
  kantenIm(x0: number, y0: number, x1: number, y1: number, aus: Set<number>): Set<number>;
  autosUm(x: number, y: number, r: number): { x: number; y: number; z: number; nx: number; ny: number; hl: number; hb: number; h: number }[];
  readonly kanten: Float32Array; readonly kanteGeb: Uint32Array; readonly dach: Float32Array; readonly boden: Float32Array; readonly tuerHaus: Int32Array; readonly sperre: Int16Array;
}
export interface Punkt { x: number; y: number }

/** 25.12.: kurzer Weg für einen Körper mit Breite um Ecken, Möbel, Kübel, Autos und Kisten herum. Die Bots steuerten geradeaus auf den nächsten
 *  Knoten und prüften nur mit einem dünnen Strahl – eine Schulter an der Hausecke, ein Kübel oder ein Knoten hinter der Wand hielt sie fest, nach
 *  3–6 s wurden sie versetzt. Geprüft wird mit derselben Kollision wie beim Laufen (`schieben`), also auch, was kein Strahl sieht.
 *  Für die Suche holt sie die Kanten der Umgebung einmal in ein eigenes Raster: `schieben` je Zelle kostete ein Vielfaches (2.000 Abfragen je Suche). */
export class Nahweg {
  static readonly G = 0.5;
  private static readonly N = 97; // ±24 m um den Start
  /** so viele Zellen höchstens je Suche (Rechenzeit) */
  static zellen = 1500;
  private readonly stand = new Int32Array(Nahweg.N * Nahweg.N);
  private readonly zu = new Uint8Array(Nahweg.N * Nahweg.N);
  private readonly schief = new Uint8Array(Nahweg.N * Nahweg.N);
  private readonly her = new Int32Array(Nahweg.N * Nahweg.N);
  private readonly g = new Float32Array(Nahweg.N * Nahweg.N);
  private readonly px = new Float64Array(Nahweg.N * Nahweg.N);
  private readonly py = new Float64Array(Nahweg.N * Nahweg.N);
  private nr = 0;
  private readonly p = { x: 0, y: 0 };
  // Kanten der Umgebung: je Zelle eine verkettete Liste (kopf → naechste)
  private readonly kopf = new Int32Array(Nahweg.N * Nahweg.N);
  private naechste = new Int32Array(8192);
  private welche = new Int32Array(8192);
  private anzahl = 0;
  private readonly strecken: number[] = [];
  private readonly menge = new Set<number>();
  private ox = 0; private oy = 0; private fuss = 0;
  constructor(private readonly welt: Hindernisse, private readonly hoehe: (x: number, y: number) => number, private readonly r = 0.38) {}

  /** kommt der Körper geradeaus von a nach b? ab = so weit darf er unterwegs abgedrängt werden */
  gerade(ax: number, ay: number, bx: number, by: number, team = -1, ab = 0.2): boolean {
    if (this.leer(ax, ay, bx, by, team)) return true;
    const p = this.p, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5));
    p.x = ax; p.y = ay;
    for (let s = 1; s <= n; s++) {
      const tx = ax + ((bx - ax) * s) / n, ty = ay + ((by - ay) * s) / n, z = this.hoehe(p.x, p.y);
      this.welt.schieben(p, tx - p.x, ty - p.y, this.r, z, team);
      this.welt.kistenSchieben(p, this.r, z);
      if ((p.x - tx) ** 2 + (p.y - ty) ** 2 > ab * ab) return false;
    }
    return true;
  }

  /** Vorprüfung für `gerade`: steht gar nichts an der Strecke, muss der Körper nicht Schritt für Schritt geschoben werden (der Normalfall, etwa ein Zwanzigstel der Zeit) */
  private leer(ax: number, ay: number, bx: number, by: number, team: number): boolean {
    const w = this.welt, k = w.kanten, r = this.r, l = Math.hypot(bx - ax, by - ay), ha = this.hoehe(ax, ay), hb = this.hoehe(bx, by), tief = Math.min(ha, hb) - 0.3, hoch = Math.max(ha, hb) + 0.3;
    // in das Koordinatenkreuz der Strecke drehen und gegen das Rechteck mit halber Breite r prüfen
    const ux = l > 1e-6 ? (bx - ax) / l : 1, uy = l > 1e-6 ? (by - ay) / l : 0;
    for (const a of w.autosUm((ax + bx) / 2, (ay + by) / 2, l / 2 + r)) {
      if (tief > a.z + a.h - 0.4 || hoch < a.z - 2) continue;
      const mx = a.x - ax, my = a.y - ay, laengs = Math.abs(a.nx * ux + a.ny * uy), quer = Math.abs(a.nx * uy - a.ny * ux), m1 = mx * ux + my * uy, m2 = my * ux - mx * uy;
      const h1 = laengs * a.hl + quer * a.hb, h2 = quer * a.hl + laengs * a.hb;
      if (m1 + h1 > -r && m1 - h1 < l + r && m2 + h2 > -r && m2 - h2 < r) return false;
    }
    for (const e of w.kantenIm(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, this.menge)) {
      const px = k[e * 4]! - ax, py = k[e * 4 + 1]! - ay, qx = k[e * 4 + 2]! - ax, qy = k[e * 4 + 3]! - ay;
      const l1 = px * ux + py * uy, l2 = qx * ux + qy * uy, q1 = py * ux - px * uy, q2 = qy * ux - qx * uy;
      if ((l1 < -r && l2 < -r) || (l1 > l + r && l2 > l + r) || (q1 < -r && q2 < -r) || (q1 > r && q2 > r)) continue;
      const g = w.kanteGeb[e]!, h = w.tuerHaus[e]!;
      if (w.dach[g]! < tief + 0.4 || w.boden[g]! > hoch + 2 || (h >= 0 && (w.sperre[h] === -2 || w.sperre[h] === team))) continue;
      return false; // höchstens schräg an der Ecke vorbei – das klärt die genaue Prüfung
    }
    const p = this.p, n = Math.max(1, Math.ceil(l / 0.5));
    for (let s = 1; s <= n; s++) { const x = (p.x = ax + ((bx - ax) * s) / n), y = (p.y = ay + ((by - ay) * s) / n); w.kistenSchieben(p, r, tief + 0.3); if (p.x !== x || p.y !== y) return false; }
    return true;
  }

  private strecke(x1: number, y1: number, x2: number, y2: number, halb: number) {
    const N = Nahweg.N, G = Nahweg.G, m = N >> 1, weit = this.r + 0.45, nr = this.strecken.length >> 2, ex = x2 - x1, ey = y2 - y1, l2 = ex * ex + ey * ey;
    if (l2 < 1e-9) return;
    this.strecken.push(x1, y1, x2, y2);
    const zelle = (v: number, o: number, auf: number) => Math.max(m - halb, Math.min(m + halb, Math.floor((v - o) / G + 0.5) + m + auf));
    const i0 = zelle(Math.min(x1, x2) - weit, this.ox, 0), i1 = zelle(Math.max(x1, x2) + weit, this.ox, 0), j0 = zelle(Math.min(y1, y2) - weit, this.oy, 0), j1 = zelle(Math.max(y1, y2) + weit, this.oy, 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = this.ox + (i - m) * G - x1, py = this.oy + (j - m) * G - y1, t = Math.max(0, Math.min(1, (px * ex + py * ey) / l2));
      if ((px - ex * t) ** 2 + (py - ey * t) ** 2 > weit * weit) continue;
      if (this.anzahl >= this.welche.length) { const w = new Int32Array(this.welche.length * 2), n = new Int32Array(w.length); w.set(this.welche); n.set(this.naechste); this.welche = w; this.naechste = n; }
      this.welche[this.anzahl] = nr; this.naechste[this.anzahl] = this.kopf[j * N + i]!; this.kopf[j * N + i] = this.anzahl++;
    }
  }
  /** alles Feste um (ax, ay) einsammeln – gleiche Regeln wie `Grundrisse.schieben` (Dach unter den Füßen, Überdachung, offene Türen, eigene Barrikade) */
  private umgebung(ax: number, ay: number, halb: number, team: number) {
    const w = this.welt, k = w.kanten, l = (halb + 1) * Nahweg.G;
    this.ox = ax; this.oy = ay; const fuss = (this.fuss = this.hoehe(ax, ay));
    this.kopf.fill(-1); this.anzahl = 0; this.strecken.length = 0;
    for (const e of w.kantenIm(ax - l, ay - l, ax + l, ay + l, this.menge)) {
      const g = w.kanteGeb[e]!, h = w.tuerHaus[e]!;
      if (w.dach[g]! < fuss + 0.4 || w.boden[g]! > fuss + 2 || (h >= 0 && (w.sperre[h] === -2 || w.sperre[h] === team))) continue;
      this.strecke(k[e * 4]!, k[e * 4 + 1]!, k[e * 4 + 2]!, k[e * 4 + 3]!, halb);
    }
    for (const a of w.autosUm(ax, ay, l)) {
      if (fuss > a.z + a.h - 0.4 || fuss < a.z - 2) continue;
      const e = (p: number, q: number) => [a.x + a.nx * a.hl * p + a.ny * a.hb * q, a.y + a.ny * a.hl * p - a.nx * a.hb * q] as const, ecken = [e(1, 1), e(1, -1), e(-1, -1), e(-1, 1)];
      for (let i = 0; i < 4; i++) { const p = ecken[i]!, q = ecken[(i + 1) % 4]!; this.strecke(p[0], p[1], q[0], q[1], halb); }
    }
  }
  /** this.p aus allem herausdrücken, was in seiner Zelle steht */
  private druecken() {
    const p = this.p, s = this.strecken, r = this.r, N = Nahweg.N, m = N >> 1;
    for (let lauf = 0; lauf < 3; lauf++) {
      const c = (Math.floor((p.y - this.oy) / Nahweg.G + 0.5) + m) * N + Math.floor((p.x - this.ox) / Nahweg.G + 0.5) + m;
      let bewegt = false;
      for (let q = this.kopf[c] ?? -1; q >= 0; q = this.naechste[q]!) {
        const e = this.welche[q]! * 4, x1 = s[e]!, y1 = s[e + 1]!, ex = s[e + 2]! - x1, ey = s[e + 3]! - y1;
        const t = Math.max(0, Math.min(1, ((p.x - x1) * ex + (p.y - y1) * ey) / (ex * ex + ey * ey))), qx = x1 + ex * t, qy = y1 + ey * t, vx = p.x - qx, vy = p.y - qy, d2 = vx * vx + vy * vy;
        if (d2 < r * r && d2 > 1e-12) { const f = r / Math.sqrt(d2); p.x = qx + vx * f; p.y = qy + vy * f; bewegt = true; }
      }
      if (!bewegt) break;
    }
    this.welt.kistenSchieben(p, r, this.fuss);
  }
  /** wie `gerade`, aber im eingesammelten Raster */
  private frei(ax: number, ay: number, bx: number, by: number, ab: number): boolean {
    const p = this.p, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.3));
    p.x = ax; p.y = ay;
    for (let s = 1; s <= n; s++) {
      const tx = ax + ((bx - ax) * s) / n, ty = ay + ((by - ay) * s) / n;
      p.x = tx; p.y = ty; this.druecken();
      if ((p.x - tx) ** 2 + (p.y - ty) ** 2 > ab * ab) return false;
    }
    return true;
  }

  /** Zwischenpunkte von a nach b (ohne a). `da` = false: b ist nicht erreichbar, der Weg endet an der nächstgelegenen Stelle.
   *  null: von hier geht es nirgends näher heran. darf = nur über diese Stellen (z. B. nicht aus dem Haus) */
  suchen(ax: number, ay: number, bx: number, by: number, nah = 0.5, team = -1, darf?: (x: number, y: number) => boolean): { punkte: Punkt[]; da: boolean } | null {
    const N = Nahweg.N, G = Nahweg.G, m = N >> 1, halb = Math.min(m - 1, Math.ceil((Math.hypot(bx - ax, by - ay) + 9) / G)), nr = ++this.nr, { stand, zu, schief, her, g, px, py } = this;
    const h = (c: number) => Math.hypot(px[c]! - bx, py[c]! - by);
    /** Zelle anlegen: der Körper wird dorthin gestellt, wo die Kollision ihn lässt; mehr als eine halbe Zelle daneben = verstellt */
    const anlegen = (c: number) => {
      stand[c] = nr; her[c] = -1; g[c] = Infinity;
      const mx = ax + ((c % N) - m) * G, my = ay + (((c / N) | 0) - m) * G, p = this.p;
      p.x = mx; p.y = my; this.druecken();
      const weg = Math.hypot(p.x - mx, p.y - my);
      px[c] = p.x; py[c] = p.y; schief[c] = weg > 0.01 ? 1 : 0; zu[c] = weg > 0.3 || (darf && !darf(p.x, p.y)) ? 1 : 0;
    };
    const start = m * N + m;
    this.umgebung(ax, ay, halb, team);
    anlegen(start); px[start] = ax; py[start] = ay; zu[start] = 0; schief[start] = 1; g[start] = 0;
    const heap: number[] = [], f: number[] = [];
    const rein = (c: number, w: number) => { let i = heap.length; heap.push(c); f.push(w); while (i > 0) { const q = (i - 1) >> 1; if (f[q]! <= w) break; heap[i] = heap[q]!; f[i] = f[q]!; i = q; } heap[i] = c; f[i] = w; };
    const raus = () => {
      const top = heap[0]!, c = heap.pop()!, w = f.pop()!, n = heap.length;
      if (n) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= n) break; if (k + 1 < n && f[k + 1]! < f[k]!) k++; if (f[k]! >= w) break; heap[i] = heap[k]!; f[i] = f[k]!; i = k; } heap[i] = c; f[i] = w; }
      return top;
    };
    rein(start, h(start));
    let best = start, bd = h(start), ziel = -1, n = 0;
    while (heap.length && n++ < Nahweg.zellen) {
      const c = raus();
      if (zu[c]! > 1) continue;
      zu[c] = 2;
      const d = h(c);
      if (d < bd) { bd = d; best = c; }
      if (d < nah) { ziel = c; break; }
      const i = c % N, j = (c / N) | 0;
      if (i <= m - halb || j <= m - halb || i >= m + halb || j >= m + halb) continue;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const e = (j + dj) * N + i + di;
        if (stand[e] !== nr) anlegen(e);
        if (zu[e]) continue;
        // an Wänden etwas teurer, damit der Weg nicht an der Kante klebt
        const w = g[c]! + Math.hypot(px[e]! - px[c]!, py[e]! - py[c]!) * (schief[e] ? 1.25 : 1) + 1e-3;
        if (w >= g[e]!) continue;
        // steht eine der beiden Zellen an etwas an, entscheidet die echte Kollision (dünne Wände zwischen den Zellen)
        if ((schief[c] || schief[e]) && !this.frei(px[c]!, py[c]!, px[e]!, py[e]!, 0.12)) continue;
        g[e] = w; her[e] = c; rein(e, w + h(e));
      }
    }
    const ende = ziel >= 0 ? ziel : best;
    if (ziel < 0 && (best === start || h(start) - bd < 0.5)) return null;
    const kette: Punkt[] = [];
    for (let c = ende; c !== start && c >= 0; c = her[c]!) kette.push({ x: px[c]!, y: py[c]! });
    kette.reverse();
    // glätten: von jedem Punkt so weit wie möglich geradeaus
    const punkte: Punkt[] = [];
    let x = ax, y = ay;
    for (let i = 0; i < kette.length;) {
      let k = i;
      for (let schritt = Math.min(kette.length - 1 - i, 24); schritt > 0; schritt >>= 1) if (this.frei(x, y, kette[i + schritt]!.x, kette[i + schritt]!.y, 0.12)) { k = i + schritt; break; }
      punkte.push(kette[k]!); x = kette[k]!.x; y = kette[k]!.y; i = k + 1;
    }
    return { punkte, da: ziel >= 0 };
  }
}
