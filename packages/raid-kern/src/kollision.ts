// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/kollision.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 2,5-D-Kollision gegen Hausgrundrisse: Kanten in einem Raster, Kreis gegen Kanten.
// Client (Vorhersage, Kamera) und Server (Wahrheit) nutzen denselben Code.
import type { Paket } from './kachelformat.js';
import type { Autoplatz } from './parkplaetze.js';
import type { Gegenstand, Stoss } from './rammen.js';

const ZELLE = 8;

/** Möbel als Quader für die Kollision */
export interface KollKasten { x: number; y: number; ux: number; uy: number; w: number; t: number; boden: number; h: number }

/** Auto als festes Rechteck: Fahrtrichtung nx/ny, halbe Länge und Breite */
export interface AutoKasten { id: number; x: number; y: number; z: number; nx: number; ny: number; hl: number; hb: number; h: number }
/** Rasterweite der Autos: grob, denn es sind nur einige Hundert */
const AUTOZELLE = 16;

interface Fenster { haus: number; nr: number; team: number; offen: boolean; x: number; y: number; nx: number; ny: number }

export class Grundrisse {
  /** Kanten als x1,y1,x2,y2 */
  readonly kanten: Float32Array;
  /** Gebäude-Index je Kante (Möbel bekommen eigene Nummern hinter den Gebäuden) */
  readonly kanteGeb: Uint32Array;
  /** Bewegung: Kanten zählen nicht, wenn das Dach unter den Füßen liegt (Möbel: immer fest) */
  readonly dach: Float32Array;
  /** Sicht und Schüsse: echte Oberkante */
  readonly oben: Float32Array;
  readonly boden: Float32Array;
  private raster = new Map<number, number[]>();
  /** 20.12. (FPS beim Absprung): höchstes Dach je Rasterzelle (über die Grundriss-Box jedes Gebäudes) – wer klar darüber ist, braucht kein dachBei */
  private dachZelle = new Map<number, number>();
  readonly rpos: Float32Array;
  readonly rstart: Uint32Array;
  readonly rgeb: Uint32Array;
  readonly gebaeude: number;
  /** je Kante: Haus, dessen Tür sie sperrt (-1 = normale Wand) */
  readonly tuerHaus: Int32Array;
  /** je Haus: -2 = Tür offen, sonst Team, dem die Barrikade gehört (Team geht durch) */
  readonly sperre: Int16Array;
  /** 21.12.: dieselbe Welt mit eigenen Barrikaden – die Welt teilen sich alle Räume des Servers; vorher blieb eine verbarrikadierte Tür in
   *  der nächsten Runde und in den anderen Teamgrößen unsichtbar zu */
  fuerRaum(): Grundrisse { return Object.assign(Object.create(Grundrisse.prototype) as Grundrisse, this, { sperre: new Int16Array(this.sperre.length).fill(-2), kisten: new Map(), kistenRaster: new Map(), autoKasten: new Map(this.autoKasten), autoRaster: new Map([...this.autoRaster].map(([k, l]) => [k, [...l]])), loecher: new Map(), fenster: [], autoStoss: new Map(), beruehrt: new Set(), autoFelge: new Set(this.autoFelge) }); }
  private offen(e: number, team: number) { const h = this.tuerHaus[e]; if (h < 0) return false; const s = this.sperre[h]; return s === -2 || s === team; }

  /** 22.12.: Fenster der Verstecke – je Wandkante der Abschnitt a..b (Anteil). Das eigene Team sieht und schießt hindurch, gehen kann
   *  man erst, wenn es aufgebrochen ist (offen) */
  private loecher = new Map<number, { a: number; b: number; f: Fenster }[]>();
  private fenster: Fenster[] = [];
  /** Fenster nr eines Verstecks setzen oder ändern */
  fensterSetzen(haus: number, nr: number, team: number, offen: boolean, o: { x: number; y: number; nx: number; ny: number; hb: number }) {
    const alt = this.fenster.find((f) => f.haus === haus && f.nr === nr);
    if (alt) { alt.offen = offen; alt.team = team; return; }
    const f: Fenster = { haus, nr, team, offen, x: o.x, y: o.y, nx: o.nx, ny: o.ny }, ux = o.ny, uy = -o.nx, k = this.kanten;
    this.fenster.push(f);
    for (const e of [...this.kantenIm(o.x - 0.3, o.y - 0.3, o.x + 0.3, o.y + 0.3, this.tmpTuer)]) {
      if (this.kanteGeb[e] >= this.gebaeude) continue;
      const x1 = k[e * 4], y1 = k[e * 4 + 1], ex = k[e * 4 + 2] - x1, ey = k[e * 4 + 3] - y1, l2 = ex * ex + ey * ey;
      const t = [-1, 1].map((s) => { const px = o.x + ux * o.hb * s, py = o.y + uy * o.hb * s, q = ((px - x1) * ex + (py - y1) * ey) / l2; return { q, d: Math.hypot(px - x1 - ex * q, py - y1 - ey * q) }; });
      if (t.some((q) => q.d > 0.15) || Math.max(t[0].q, t[1].q) <= 0 || Math.min(t[0].q, t[1].q) >= 1) continue; // deckungsgleiche Ringe bekommen das Loch mit
      (this.loecher.get(e) ?? (this.loecher.set(e, []), this.loecher.get(e)!)).push({ a: Math.min(t[0].q, t[1].q), b: Math.max(t[0].q, t[1].q), f });
    }
  }
  /** alle Fenster eines Hauses wieder zur Wand machen */
  fensterWeg(haus: number) {
    this.fenster = this.fenster.filter((f) => f.haus !== haus);
    for (const [e, l] of this.loecher) { const rest = l.filter((q) => q.f.haus !== haus); if (rest.length) this.loecher.set(e, rest); else this.loecher.delete(e); }
  }

  /** 22.12.: Autos stehen einzeln in der Welt (parkplaetze.ts) statt als Wände, weil sie wegfahren können. Server und Client führen dieselbe Liste. */
  private autoKasten = new Map<number, AutoKasten>();
  /** Anfangsstand aller Autos (weltLaden.ts); leer in Testwelten */
  autoPlaetze: readonly Autoplatz[] = [];
  private autoRaster = new Map<number, AutoKasten[]>();
  autoFest(id: number, x: number, y: number, z: number, kurs: number, lang: number, breit: number, h: number) {
    const alt = this.autoKasten.get(id); if (alt && alt.x === x && alt.y === y && alt.z === z && alt.nx === Math.sin(kurs)) return;
    this.autoFrei(id);
    const k: AutoKasten = { id, x, y, z, nx: Math.sin(kurs), ny: Math.cos(kurs), hl: lang / 2, hb: breit / 2, h };
    this.autoKasten.set(id, k);
    this.autoZellen(k, (s) => { (this.autoRaster.get(s) ?? (this.autoRaster.set(s, []), this.autoRaster.get(s)!)).push(k); });
  }
  autoFrei(id: number) {
    const k = this.autoKasten.get(id); if (!k) return;
    this.autoKasten.delete(id);
    this.autoZellen(k, (s) => { const l = this.autoRaster.get(s); if (l) { const i = l.indexOf(k); if (i >= 0) l.splice(i, 1); } });
  }
  // ---- Rammen (rammen.ts): was von den Kästen gerade rutscht. Je Raum eigen, der Client führt seine Vorhersage darin
  /** Gegenstände der Straße (Nummer im Kasten = GEGENSTAND + Index); für alle Räume dieselbe Liste */
  gegenstaende: readonly Gegenstand[] = [];
  autoStoss = new Map<number, Stoss>();
  /** Masse je Wagen; Wagen auf Felgen rutschen schlechter */
  autoMassen = new Map<number, number>(); autoFelge = new Set<number>();
  /** seit dem letzten Leeren bewegte Wagen und abgerissene Gegenstände (Raum: melden, Client: vor dem Abspielen zurücksetzen) */
  beruehrt = new Set<number>();
  autoVon(id: number): AutoKasten | undefined { return this.autoKasten.get(id); }
  /** Gegenstand (wieder) hinstellen */
  gegenstandFest(id: number, i: number) { const g = this.gegenstaende[i]; if (g) this.autoFest(id, g.x, g.y, g.z, g.kurs, g.hl * 2, g.hb * 2, g.h); }
  /** Gegenstand abgerissen: kein Hindernis mehr */
  kastenWeg(id: number) { this.autoFrei(id); this.beruehrt.add(id); }
  /** Kästen, deren Rasterzellen der Kreis berührt */
  autosUm(x: number, y: number, r: number): AutoKasten[] {
    const aus: AutoKasten[] = [];
    for (let cx = Math.floor((x - r) / AUTOZELLE); cx <= Math.floor((x + r) / AUTOZELLE); cx++)
      for (let cy = Math.floor((y - r) / AUTOZELLE); cy <= Math.floor((y + r) / AUTOZELLE); cy++) for (const k of this.autoRaster.get(schluessel(cx, cy)) ?? []) {
        const d = r + k.hl + k.hb; if (Math.abs(k.x - x) < d && Math.abs(k.y - y) < d && !aus.includes(k)) aus.push(k);
      }
    return aus;
  }
  private autoZellen(k: AutoKasten, tun: (s: number) => void) {
    const rx = Math.abs(k.nx) * k.hl + Math.abs(k.ny) * k.hb, ry = Math.abs(k.ny) * k.hl + Math.abs(k.nx) * k.hb;
    for (let cx = Math.floor((k.x - rx) / AUTOZELLE); cx <= Math.floor((k.x + rx) / AUTOZELLE); cx++)
      for (let cy = Math.floor((k.y - ry) / AUTOZELLE); cy <= Math.floor((k.y + ry) / AUTOZELLE); cy++) tun(schluessel(cx, cy));
  }
  /** Kreis aus den Autos drücken; true, wenn einer im Weg stand */
  private autosSchieben(pos: { x: number; y: number }, r: number, fuss: number, ohne: number): boolean {
    let bewegt = false;
    for (let cx = Math.floor((pos.x - r) / AUTOZELLE); cx <= Math.floor((pos.x + r) / AUTOZELLE); cx++)
      for (let cy = Math.floor((pos.y - r) / AUTOZELLE); cy <= Math.floor((pos.y + r) / AUTOZELLE); cy++) for (const k of this.autoRaster.get(schluessel(cx, cy)) ?? []) {
        if (k.id === ohne || fuss > k.z + k.h - 0.4 || fuss < k.z - 2) continue;
        const dx = pos.x - k.x, dy = pos.y - k.y, a = dx * k.nx + dy * k.ny, b = dx * k.ny - dy * k.nx;
        if (Math.abs(a) >= k.hl + r || Math.abs(b) >= k.hb + r) continue;
        let na = Math.max(-k.hl, Math.min(k.hl, a)), nb = Math.max(-k.hb, Math.min(k.hb, b));
        const d = Math.hypot(a - na, b - nb); if (d >= r) continue;
        if (d > 1e-6) { na += ((a - na) / d) * r; nb += ((b - nb) / d) * r; }
        else if (k.hl - Math.abs(a) < k.hb - Math.abs(b)) { na = (a < 0 ? -1 : 1) * (k.hl + r); nb = b; } else { na = a; nb = (b < 0 ? -1 : 1) * (k.hb + r); }
        pos.x = k.x + na * k.nx + nb * k.ny; pos.y = k.y + na * k.ny - nb * k.nx; bewegt = true;
      }
    return bewegt;
  }
  /** Strahl gegen die Autos; best = Anteil bis zur nächsten Wand. Startet er in einem Auto (Insassen), zählt dieses nicht */
  private autosStrahl(x0: number, y0: number, rx: number, ry: number, z: number, dz: number, best: number): number {
    if (!this.autoKasten.size) return best;
    const x1 = x0 + rx, y1 = y0 + ry;
    for (let cx = Math.floor(Math.min(x0, x1) / AUTOZELLE); cx <= Math.floor(Math.max(x0, x1) / AUTOZELLE); cx++)
      for (let cy = Math.floor(Math.min(y0, y1) / AUTOZELLE); cy <= Math.floor(Math.max(y0, y1) / AUTOZELLE); cy++) for (const k of this.autoRaster.get(schluessel(cx, cy)) ?? []) {
        const ox = x0 - k.x, oy = y0 - k.y, a = ox * k.nx + oy * k.ny, b = ox * k.ny - oy * k.nx, da = rx * k.nx + ry * k.ny, db = rx * k.ny - ry * k.nx;
        if (Math.abs(a) < k.hl && Math.abs(b) < k.hb) continue;
        let t0 = 0, t1 = 1, frei = false;
        for (const [p, d, h] of [[a, da, k.hl], [b, db, k.hb]] as const) {
          if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) { frei = true; break; } continue; }
          const u = (-h - p) / d, v = (h - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
          if (t0 > t1) { frei = true; break; }
        }
        if (frei || t0 >= best) continue;
        const oben = k.z + k.h, h0 = z + dz * t0;
        if (h0 < k.z - 0.4) continue;
        if (h0 <= oben) { best = t0; continue; }
        if (dz < 0 && z + dz * t1 < oben) best = Math.min(best, (oben - z) / dz); // von oben aufs Dach
      }
    return best;
  }

  constructor(p: Paket, kaesten: Iterable<KollKasten> = [], ohneRinge?: ReadonlySet<number>) {
    this.rpos = p.felder.rpos as Float32Array;
    this.rstart = p.felder.rstart as Uint32Array;
    this.rgeb = p.felder.rgeb as Uint32Array;
    const gdach = p.felder.gdach as Float32Array, gboden = p.felder.gboden as Float32Array;
    this.gebaeude = gdach.length;
    // Türen: Lücke in der Kante ihres Rings – und in jedem anderen Ring desselben Gebäudes, auf dessen Kante die Tür liegt
    // (LoD2 hat oft deckungsgleiche Ringe je Gebäudeteil; sonst bleibt der Doppelgänger als Wand in der Türöffnung stehen)
    const tueren = new Map<number, number[][]>();
    const hring = p.felder.hring as Uint32Array | undefined, htuer = p.felder.htuer as Float32Array | undefined;
    if (hring && htuer) for (let h = 0; h < hring.length; h++) {
      const g = this.rgeb[hring[h]];
      (tueren.get(g) ?? (tueren.set(g, []), tueren.get(g)!)).push([htuer[h * 4], htuer[h * 4 + 1], htuer[h * 4 + 2], htuer[h * 4 + 3]]);
    }
    const k: number[] = [], kg: number[] = [];
    const n = this.rstart.length;
    for (let r = 0; r < n; r++) {
      if (ohneRinge?.has(r)) continue;
      const a = this.rstart[r], b = r + 1 < n ? this.rstart[r + 1] : this.rpos.length / 2;
      const ts = tueren.get(this.rgeb[r]);
      for (let i = a; i < b; i++) {
        const j = i + 1 < b ? i + 1 : a;
        const x1 = this.rpos[i * 2], y1 = this.rpos[i * 2 + 1], x2 = this.rpos[j * 2], y2 = this.rpos[j * 2 + 1];
        if (x1 === x2 && y1 === y2) continue;
        const t = ts?.find((t) => aufStrecke(t[0], t[1], x1, y1, x2, y2) && aufStrecke(t[2], t[3], x1, y1, x2, y2));
        if (t) {
          // vom Anfang zum näheren Türpfosten, vom anderen Pfosten zum Ende
          const erst = Math.hypot(t[0] - x1, t[1] - y1) < Math.hypot(t[2] - x1, t[3] - y1);
          const [ax, ay, bx, by] = erst ? t : [t[2], t[3], t[0], t[1]];
          k.push(x1, y1, ax, ay, bx, by, x2, y2); kg.push(this.rgeb[r], this.rgeb[r]);
          continue;
        }
        k.push(x1, y1, x2, y2); kg.push(this.rgeb[r]);
      }
    }
    const dach = [...gdach], oben = [...gdach], boden = [...gboden];
    // Barrikaden: je Tür eine Kante quer durch die Öffnung, nur aktiv, wenn verbarrikadiert
    const th: number[] = new Array(kg.length).fill(-1);
    const hboden = p.felder.hboden as Float32Array | undefined;
    if (hring && htuer && hboden) for (let h = 0; h < hring.length; h++) {
      const id = dach.length;
      dach.push(1e6); oben.push(hboden[h] + 2.3); boden.push(hboden[h] - 0.5);
      k.push(htuer[h * 4], htuer[h * 4 + 1], htuer[h * 4 + 2], htuer[h * 4 + 3]); kg.push(id); th.push(h);
    }
    this.sperre = new Int16Array(hring?.length ?? 0).fill(-2);
    for (const q of kaesten) {
      const id = dach.length;
      th.push(-1, -1, -1, -1);
      dach.push(1e6); oben.push(q.boden + q.h); boden.push(q.boden);
      const px = -q.uy, py = q.ux, w = q.w / 2, t = q.t / 2;
      const c = [[q.x - q.ux * w - px * t, q.y - q.uy * w - py * t], [q.x + q.ux * w - px * t, q.y + q.uy * w - py * t],
        [q.x + q.ux * w + px * t, q.y + q.uy * w + py * t], [q.x - q.ux * w + px * t, q.y - q.uy * w + py * t]];
      for (let e = 0; e < 4; e++) { k.push(c[e][0], c[e][1], c[(e + 1) % 4][0], c[(e + 1) % 4][1]); kg.push(id); }
    }
    this.dach = new Float32Array(dach); this.oben = new Float32Array(oben); this.boden = new Float32Array(boden);
    this.kanten = new Float32Array(k);
    this.kanteGeb = new Uint32Array(kg);
    this.tuerHaus = new Int32Array(th);
    for (let e = 0; e < kg.length; e++) {
      const x1 = k[e * 4], y1 = k[e * 4 + 1], x2 = k[e * 4 + 2], y2 = k[e * 4 + 3];
      const ax = Math.floor(Math.min(x1, x2) / ZELLE), bx = Math.floor(Math.max(x1, x2) / ZELLE);
      const ay = Math.floor(Math.min(y1, y2) / ZELLE), by = Math.floor(Math.max(y1, y2) / ZELLE);
      for (let cx = ax; cx <= bx; cx++) for (let cy = ay; cy <= by; cy++) {
        const s = schluessel(cx, cy);
        (this.raster.get(s) ?? (this.raster.set(s, []), this.raster.get(s)!)).push(e);
      }
    }
    const box = new Float64Array(this.gebaeude * 4).fill(NaN);
    for (let e = 0; e < kg.length; e++) {
      const g = kg[e]; if (g >= this.gebaeude) continue;
      for (const [x, y] of [[k[e * 4], k[e * 4 + 1]], [k[e * 4 + 2], k[e * 4 + 3]]]) {
        if (Number.isNaN(box[g * 4])) { box[g * 4] = box[g * 4 + 2] = x; box[g * 4 + 1] = box[g * 4 + 3] = y; }
        else { box[g * 4] = Math.min(box[g * 4], x); box[g * 4 + 1] = Math.min(box[g * 4 + 1], y); box[g * 4 + 2] = Math.max(box[g * 4 + 2], x); box[g * 4 + 3] = Math.max(box[g * 4 + 3], y); }
      }
    }
    for (let g = 0; g < this.gebaeude; g++) {
      if (Number.isNaN(box[g * 4])) continue;
      for (let cx = Math.floor(box[g * 4] / ZELLE); cx <= Math.floor(box[g * 4 + 2] / ZELLE); cx++)
        for (let cy = Math.floor(box[g * 4 + 1] / ZELLE); cy <= Math.floor(box[g * 4 + 3] / ZELLE); cy++) {
          const s = schluessel(cx, cy); if ((this.dachZelle.get(s) ?? -1e9) < this.dach[g]) this.dachZelle.set(s, this.dach[g]);
        }
    }
  }

  /** Kanten-Indizes im Rechteck */
  kantenIm(x0: number, y0: number, x1: number, y1: number, aus: Set<number>) {
    aus.clear();
    for (let cx = Math.floor(x0 / ZELLE); cx <= Math.floor(x1 / ZELLE); cx++)
      for (let cy = Math.floor(y0 / ZELLE); cy <= Math.floor(y1 / ZELLE); cy++)
        for (const e of this.raster.get(schluessel(cx, cy)) ?? []) aus.add(e);
    return aus;
  }

  /** 21.12.: große Kisten im Freien sind fest (seit sie hüfthoch sind, lief man sichtbar mitten hindurch). Kommen und gehen mit der Runde,
   *  daher nicht in den Kanten; Server (Raum) und Client (kisten.ts) führen dieselbe Liste, sonst zuckt die Vorhersage. */
  private kisten = new Map<number, { x: number; y: number; z: number; ux: number; uy: number; l: number; t: number; h: number }>();
  private kistenRaster = new Map<number, number[]>();
  kisteFest(id: number, x: number, y: number, z: number, dreh: number, l: number, t: number, h: number) {
    this.kisteFrei(id);
    this.kisten.set(id, { x, y, z, ux: Math.cos(dreh), uy: Math.sin(dreh), l: l / 2, t: t / 2, h });
    const s = schluessel(Math.floor(x / ZELLE), Math.floor(y / ZELLE)); (this.kistenRaster.get(s) ?? (this.kistenRaster.set(s, []), this.kistenRaster.get(s)!)).push(id);
  }
  kisteFrei(id: number) {
    const k = this.kisten.get(id); if (!k) return;
    this.kisten.delete(id);
    const s = schluessel(Math.floor(k.x / ZELLE), Math.floor(k.y / ZELLE)), l = this.kistenRaster.get(s)!; l.splice(l.indexOf(id), 1);
  }
  /** feste Kisten, die ein Rechteck (Mitte, Fahrtrichtung nx/ny, halbe Länge/Breite) berühren – fürs Umfahren */
  kistenUnter(x: number, y: number, nx: number, ny: number, hl: number, hb: number, z: number): number[] {
    const aus: number[] = []; if (!this.kisten.size) return aus;
    const cx = Math.floor(x / ZELLE), cy = Math.floor(y / ZELLE);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (const id of this.kistenRaster.get(schluessel(i, j)) ?? []) {
      const k = this.kisten.get(id)!, dx = k.x - x, dy = k.y - y, r = Math.min(k.l, k.t);
      if (Math.abs(k.z - z) < 1.2 && Math.abs(dx * nx + dy * ny) < hl + r && Math.abs(-dx * ny + dy * nx) < hb + r) aus.push(id);
    }
    return aus;
  }
  /** Kreis aus den Kisten drücken; rutsch (Bots, Zombies): je Aufruf so viele m seitlich weiter, damit niemand frontal davor hängen bleibt */
  kistenSchieben(pos: { x: number; y: number }, r: number, fuss: number, rutsch = 0) {
    if (!this.kisten.size) return;
    const cx = Math.floor(pos.x / ZELLE), cy = Math.floor(pos.y / ZELLE);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (const id of this.kistenRaster.get(schluessel(i, j)) ?? []) {
      const k = this.kisten.get(id)!;
      if (fuss > k.z + k.h - 0.15 || fuss < k.z - 1.6) continue; // drüber gesprungen oder ein Stockwerk tiefer
      const dx = pos.x - k.x, dy = pos.y - k.y, a = dx * k.ux + dy * k.uy, b = -dx * k.uy + dy * k.ux;
      if (Math.abs(a) >= k.l + r || Math.abs(b) >= k.t + r) continue;
      let na = Math.max(-k.l, Math.min(k.l, a)), nb = Math.max(-k.t, Math.min(k.t, b)); // nächster Punkt der Kiste
      const d = Math.hypot(a - na, b - nb);
      if (d >= r) continue;
      if (d > 1e-6) { na += ((a - na) / d) * r; nb += ((b - nb) / d) * r; }
      else if (k.l - Math.abs(a) < k.t - Math.abs(b)) { na = (a < 0 ? -1 : 1) * (k.l + r); nb = b; } else { na = a; nb = (b < 0 ? -1 : 1) * (k.t + r); } // mitten drin: kürzester Weg raus
      if (rutsch) { if (Math.abs(nb) >= k.t + r * 0.7) na += na < 0 ? -rutsch : rutsch; else nb += nb < 0 ? -rutsch : rutsch; }
      pos.x = k.x + na * k.ux - nb * k.uy; pos.y = k.y + na * k.uy + nb * k.ux;
    }
  }

  /**
   * Kreis (Radius r) von (x, y) aus verschieben und aus Wänden herausdrücken. Höhe z: Kanten von Gebäuden,
   * deren Dach unter den Füßen liegt, zählen nicht (Garagen-Dächer).
   */
  /** 20.12.: höchste Möbel-Oberkante (Kasten, nicht Barrikade) im Umkreis r, die zwischen fuss + 0,2 und fuss + bis liegt; sonst fuss.
   *  Für den sichtbaren Sprung über eine Theke beim Hinterhalt-Ausbruch. */
  moebelOben(x: number, y: number, r: number, fuss: number, bis: number): number {
    let h = fuss;
    for (const e of this.kantenIm(x - r, y - r, x + r, y + r, this.tmp)) {
      const g = this.kanteGeb[e];
      if (this.dach[g] < 1e6 || this.tuerHaus[e] >= 0 || this.oben[g] > fuss + bis || this.oben[g] < fuss + 0.2) continue;
      const k = this.kanten, x1 = k[e * 4], y1 = k[e * 4 + 1], ex = k[e * 4 + 2] - x1, ey = k[e * 4 + 3] - y1, l2 = ex * ex + ey * ey || 1;
      const t = Math.max(0, Math.min(1, ((x - x1) * ex + (y - y1) * ey) / l2));
      if (Math.hypot(x - x1 - ex * t, y - y1 - ey * t) < r) h = Math.max(h, this.oben[g]);
    }
    return h;
  }
  /** klettern > 0 (20.12., Hinterhalt-Ausbruch): Möbelkästen mit Oberkante unter fuss + klettern sind passierbar (Barrikaden nicht) */
  schieben(pos: { x: number; y: number }, dx: number, dy: number, r: number, fuss = -1e9, team = -1, klettern = 0, ohneAuto = -1) {
    const schritte = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (r * 0.8)));
    for (let s = 0; s < schritte; s++) {
      pos.x += dx / schritte; pos.y += dy / schritte;
      for (let iter = 0; iter < 3; iter++) {
        let bewegt = false;
        for (const e of this.kantenIm(pos.x - r, pos.y - r, pos.x + r, pos.y + r, this.tmp)) {
          // Dach unter den Füßen (Garage) oder Unterkante über dem Kopf (offene Überdachung): kein Hindernis
          if (this.dach[this.kanteGeb[e]] < fuss + 0.4 || this.boden[this.kanteGeb[e]] > fuss + 2.0 || this.offen(e, team)) continue;
          if (klettern > 0 && this.dach[this.kanteGeb[e]] >= 1e6 && this.tuerHaus[e] < 0 && this.oben[this.kanteGeb[e]] < fuss + klettern) continue;
          const k = this.kanten;
          const x1 = k[e * 4], y1 = k[e * 4 + 1], x2 = k[e * 4 + 2], y2 = k[e * 4 + 3];
          const ex = x2 - x1, ey = y2 - y1, l2 = ex * ex + ey * ey;
          let t = Math.max(0, Math.min(1, ((pos.x - x1) * ex + (pos.y - y1) * ey) / l2));
          // offenes Fenster: nur die Wandstücke links und rechts davon zählen
          if (this.loecher.size) for (const q of this.loecher.get(e) ?? []) if (q.f.offen && t > q.a && t < q.b) t = t - q.a < q.b - t ? q.a : q.b;
          const qx = x1 + ex * t, qy = y1 + ey * t;
          const vx = pos.x - qx, vy = pos.y - qy, d = Math.hypot(vx, vy);
          if (d < r && d > 1e-6) {
            pos.x = qx + (vx / d) * r; pos.y = qy + (vy / d) * r; bewegt = true;
          }
        }
        if (ohneAuto !== -2 && this.autoKasten.size && this.autosSchieben(pos, r, fuss, ohneAuto)) bewegt = true;
        if (!bewegt) break;
      }
    }
  }
  private tmp = new Set<number>();
  private tmpTuer = new Set<number>();
  /** Türkanten (Mitte und Normale) im Rechteck – für Zombies, die ein Opfer im Haus hören (13.12.); eigene Menge, weil strahl() tmp nutzt */
  tuerenIm(x0: number, y0: number, x1: number, y1: number): { x: number; y: number; nx: number; ny: number; haus: number; nr: number; zu: boolean }[] {
    const aus: { x: number; y: number; nx: number; ny: number; haus: number; nr: number; zu: boolean }[] = [];
    for (const f of this.fenster) if (f.x > x0 && f.x < x1 && f.y > y0 && f.y < y1) aus.push({ ...f, zu: !f.offen }); // 22.12.: Fenster der Verstecke
    for (const e of this.kantenIm(x0, y0, x1, y1, this.tmpTuer)) {
      if (this.tuerHaus[e] < 0) continue;
      const k = this.kanten, ax = k[e * 4], ay = k[e * 4 + 1], bx = k[e * 4 + 2], by = k[e * 4 + 3], l = Math.hypot(bx - ax, by - ay) || 1;
      aus.push({ x: (ax + bx) / 2, y: (ay + by) / 2, nx: -(by - ay) / l, ny: (bx - ax) / l, haus: this.tuerHaus[e], nr: 0, zu: this.sperre[this.tuerHaus[e]] !== -2 });
    }
    return aus;
  }
  /** hat das Haus Fenster-Eingänge (= ist ein Versteck)? */
  verteidigt(haus: number) { return this.fenster.some((f) => f.haus === haus); }
  private tmpDach = new Set<number>();
  /** Absprung: nächster Straßenpunkt (setzen Raum und Client aus dem Wegenetz) – dahin trägt der Gleiter, wer über einem Dach hängt */
  strasseBei: ((x: number, y: number) => { x: number; y: number } | null) | null = null;

  /**
   * Absprung (12.12.): Dach unter dem Punkt? Strahl nach Osten, ungerade Zahl gekreuzter Kanten eines Gebäudes = drin.
   * Gibt die Dachhöhe (Bewegung) und die Richtung zur nächsten Außenkante zurück (dahin rutscht man vom Dach), sonst null.
   */
  /** Belegungsraster (13.12., Zombie-Wegsuche um Höfe): Zelle (i, j) mit Mitte (x0 + (i+0,5)·g, y0 + (j+0,5)·g) ist belegt (1),
   *  wenn eine Gebäudewand näher als r an der Mitte vorbeiläuft. Nur die Wände, nicht die Innenflächen: die Grundrisse sind an
   *  Türen offen (Parität kippt dort), und durch Türen darf man ja. */
  belegung(x0: number, y0: number, g: number, w: number, h: number, r: number): Uint8Array {
    const k = this.kanten, aus = new Uint8Array(w * h);
    for (const e of this.kantenIm(x0 - r, y0 - r, x0 + w * g + r, y0 + h * g + r, this.tmpDach)) {
      if (this.kanteGeb[e] >= this.gebaeude) continue;
      const x1 = k[e * 4], y1 = k[e * 4 + 1], x2 = k[e * 4 + 2], y2 = k[e * 4 + 3], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x2) - r - x0) / g)), i1 = Math.min(w - 1, Math.floor((Math.max(x1, x2) + r - x0) / g));
      const j0 = Math.max(0, Math.floor((Math.min(y1, y2) - r - y0) / g)), j1 = Math.min(h - 1, Math.floor((Math.max(y1, y2) + r - y0) / g));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = j * w + i;
        if (aus[c]) continue;
        const px = x0 + (i + 0.5) * g - x1, py = y0 + (j + 0.5) * g - y1;
        const tt = l2 > 1e-9 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
        if ((px - dx * tt) ** 2 + (py - dy * tt) ** 2 < r * r) aus[c] = 1;
      }
    }
    for (const q of this.autoKasten.values()) {
      const w2 = q.hl + r; if (q.x + w2 < x0 || q.x - w2 > x0 + w * g || q.y + w2 < y0 || q.y - w2 > y0 + h * g) continue;
      for (let j = Math.max(0, Math.floor((q.y - w2 - y0) / g)); j <= Math.min(h - 1, Math.floor((q.y + w2 - y0) / g)); j++) for (let i = Math.max(0, Math.floor((q.x - w2 - x0) / g)); i <= Math.min(w - 1, Math.floor((q.x + w2 - x0) / g)); i++) {
        const dx = x0 + (i + 0.5) * g - q.x, dy = y0 + (j + 0.5) * g - q.y;
        if (Math.abs(dx * q.nx + dy * q.ny) < q.hl + r && Math.abs(dx * q.ny - dy * q.nx) < q.hb + r) aus[j * w + i] = 1;
      }
    }
    return aus;
  }

  /** z (optional): Höhe des Fragenden – liegt sie mehr als 2,5 m über dem höchsten Dach der Zelle, gibt es sofort null
   *  (alle Aufrufer vergleichen nur mit h + DACH_LUFT = h + 1,5) */
  dachBei(x: number, y: number, z?: number): { h: number } | null {
    if (z !== undefined && z > (this.dachZelle.get(schluessel(Math.floor(x / ZELLE), Math.floor(y / ZELLE))) ?? -1e9) + 2.5) return null;
    const k = this.kanten, n = this.dachZaehler; n.clear();
    for (const e of this.kantenIm(x, y - 0.01, x + 160, y + 0.01, this.tmpDach)) {
      const g = this.kanteGeb[e];
      if (g >= this.gebaeude) continue;
      const x1 = k[e * 4], y1 = k[e * 4 + 1], x2 = k[e * 4 + 2], y2 = k[e * 4 + 3];
      if ((y1 > y) === (y2 > y)) continue;
      const xs = x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
      if (xs > x) n.set(g, (n.get(g) ?? 0) + 1);
    }
    let best = -1, h = -1e9;
    for (const [g, c] of n) if (c % 2 === 1 && this.dach[g] > h) { h = this.dach[g]; best = g; }
    if (best < 0) return null;
    return { h };
  }
  private dachZaehler = new Map<number, number>();

  /**
   * Strahl in der Ebene von (x0,y0) nach (x1,y1): Anteil t (0..1) bis zur ersten Wand, deren Gebäude
   * über die Höhe z reicht. 1 = frei. dz: Höhenunterschied über die ganze Strecke (schräger Strahl).
   */
  strahl(x0: number, y0: number, x1: number, y1: number, z = -1e9, team = -1, ohneMoebel = false, dz = 0): number {
    let best = 1;
    const rx = x1 - x0, ry = y1 - y0;
    for (const e of this.kantenIm(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), this.tmp)) {
      if (!dz && (this.oben[this.kanteGeb[e]] < z || this.boden[this.kanteGeb[e]] > z) || this.offen(e, team)) continue;
      // 20.12.: ohneMoebel – Kästen (Möbel, Autos, Kübel: dach 1e6, keine Barrikade) zählen nicht, nur Wände/Barrikaden
      if (ohneMoebel && this.dach[this.kanteGeb[e]] >= 1e6 && this.tuerHaus[e] < 0) continue;
      const k = this.kanten;
      const ax = k[e * 4], ay = k[e * 4 + 1], sx = k[e * 4 + 2] - ax, sy = k[e * 4 + 3] - ay;
      const nenner = rx * sy - ry * sx;
      if (Math.abs(nenner) < 1e-9) continue;
      const t = ((ax - x0) * sy - (ay - y0) * sx) / nenner;
      const u = ((ax - x0) * ry - (ay - y0) * rx) / nenner;
      if (t >= 0 && t < best && u >= 0 && u <= 1 && (!dz || (this.oben[this.kanteGeb[e]] >= z + dz * t && this.boden[this.kanteGeb[e]] <= z + dz * t))
        && !(this.loecher.size && this.loecher.get(e)?.some((q) => (q.f.offen || q.f.team === team) && u > q.a && u < q.b))) best = t;
    }
    return ohneMoebel ? best : this.autosStrahl(x0, y0, rx, ry, z, dz, best);
  }
}

const schluessel = (cx: number, cy: number) => (cx + 4096) * 8192 + (cy + 4096);
function aufStrecke(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const ex = x2 - x1, ey = y2 - y1, l2 = ex * ex + ey * ey;
  const t = ((px - x1) * ex + (py - y1) * ey) / l2;
  return t > -0.001 && t < 1.001 && Math.hypot(px - (x1 + ex * t), py - (y1 + ey * t)) < 0.06;
}
