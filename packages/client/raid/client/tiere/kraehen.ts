// Rabenkrähen: sitzen auf Dachkanten und Baumwipfeln, suchen am Boden, krächzen; tagsüber kreisen einige über den Befallsherden und
// ganze Schwärme um die Türme von Johannis und Jacobi und über dem Markt. Ein Schuss in der Nähe jagt den Schwarm hoch und auseinander.
import { befall, HERDE } from '../umwelt/befall.ts';
import { h2, type UmweltBild, type UmweltKontext } from '../umwelt/typen.ts';
import type { Bodenflecken } from './bodenflecken.ts';
import type { Form } from './formen.ts';
import { stimmen } from './stimmen.ts';
import type { Fahrwege } from './wagen.ts';
import type { Tiergruppe } from './tiermaterial.ts';
import { baumspitze, kanten, naechster, weiten, winkel } from './umgebung.ts';
import { eintragen, flieger, haltung, steuern, type Flieger, type Flugart } from './vogelflug.ts';

const ZELLE = 54, WEIT = 160, ART: Flugart = { steig: 4.4, reise: 3.2, gleiten: 0.3, wende: 4, hoch: 3.4 };
interface Platz { x: number; y: number; h: number; kurs: number; boden: boolean }
interface Kraehe extends Flieger { platz: Platz | null; fliegt: boolean; bis: number; tun: 'steht' | 'huepft' | 'hackt' | 'ruft' | 'putzt'; zx: number; zy: number; rufe: number }
/** Kreisflug: Mitte, Radius und Höhe über Grund (von, dazu Spanne), Zahl am PC und am Handy, Größe, ab hier nicht mehr gezeichnet (m) */
interface Kreis { x: number; y: number; r: number; dr: number; h: number; dh: number; zahl: number; wenig: number; gross: number; weit: number }
export const KREISE: Kreis[] = [
  ...HERDE.map(([x, y, r]): Kreis => ({ x, y, r: r * 0.28, dr: r * 0.42, h: 21, dh: 13, zahl: 5, wenig: 0, gross: 1.02, weit: 260 })),
  // Turmhelme von Johannis und Jacobi, oberhalb der Galerien; der Markt tiefer, sonst steht der Schwarm oben aus dem Bild
  { x: -251.5, y: 516, r: 13, dr: 13, h: 42, dh: 20, zahl: 18, wenig: 8, gross: 1.35, weit: 420 },
  { x: -110, y: 734.5, r: 11, dr: 11, h: 36, dh: 18, zahl: 14, wenig: 6, gross: 1.35, weit: 420 },
  { x: -133, y: 490, r: 11, dr: 12, h: 17, dh: 11, zahl: 10, wenig: 5, gross: 1.15, weit: 260 },
];
/** So weit scheucht ein Schuss den Kreis auf (m), so lange bleibt er unruhig (s) */
const SCHRECK_WEIT = 75, SCHRECK_DAUER = 14;

interface Schar { x: number; y: number; plaetze: Platz[]; tiere: Kraehe[]; saat: number }

export class Kraehen {
  private scharen = new Map<string, Schar | null>(); private suche = 0; private tick = 0;
  // Erst im Konstruktor: Ein Feld würde vor `k` angelegt und fände es noch nicht
  private kreise: { o: Kreis; schreck: number; unruhe: number; vor: number; tiere: (ReturnType<typeof flieger> & { auf: number; gross: number })[] }[];
  constructor(private k: UmweltKontext, private bild: Tiergruppe, private schatten: Tiergruppe | null, private form: Form, private flecken: Bodenflecken, private wege: Fahrwege) {
    this.kreise = KREISE.map((o, i) => ({ o, schreck: 0, unruhe: 0, vor: 0, tiere: Array.from({ length: k.handy ? o.wenig : o.zahl }, (_, n) => ({ ...flieger(0, 0, 0, 0, 5, h2(i * 9 + n, 7)), auf: 1, gross: o.gross })) }));
  }
  get liste() { return [...this.scharen.values()].filter((s): s is Schar => !!s); }

  private gruenden(i: number, j: number): Schar | null | undefined {
    const x = (i + 0.2 + 0.6 * h2(i * 3, j)) * ZELLE, y = (j + 0.2 + 0.6 * h2(i, j * 3)) * ZELLE;
    if (h2(i * 23 + 1, j * 19 - 7) > 0.34 + befall(x, y) * 0.6) return null; if (this.k.klasse(x, y) < 0) return undefined;
    return this.schar(x, y, i * 1000 + j);
  }
  schar(x: number, y: number, saat: number, zahl = 2 + Math.floor(h2(saat, 3) * 3)): Schar | null {
    const k = this.k, p: Platz[] = [], boden = k.hoehe(x, y);
    for (const e of kanten(k, x, y, 32, 3).filter((e) => e.h > boden + 4).slice(0, 3)) { const t = 0.2 + 0.6 * h2(e.ax * 7, e.ay * 7); p.push({ x: e.ax + (e.bx - e.ax) * t + e.nx * 0.05, y: e.ay + (e.by - e.ay) * t + e.ny * 0.05, h: e.h + 0.02, kurs: Math.atan2(e.ny, e.nx), boden: false }); }
    for (const b of k.baeume) { if (p.length > 6) break; if (Math.hypot(b[0] - x, b[1] - y) < 26) p.push({ x: b[0] + 0.3, y: b[1], h: baumspitze(k, b), kurs: h2(b[0], b[1]) * 6.28, boden: false }); }
    for (let v = 0; v < 14 && p.length < 10; v++) { const a = h2(saat + v, 31) * 6.283, r = 4 + h2(saat - v, 37) * 20, gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r, kl = k.klasse(gx, gy); if ([2, 4, 10, 7, 11, 1].includes(kl) && !k.frei(gx, gy) && Math.min(...weiten(k, gx, gy, 6)) > 2.2) p.push({ x: gx, y: gy, h: k.hoehe(gx, gy), kurs: a, boden: true }); }
    if (p.length < 3) return null; const s: Schar = { x, y, plaetze: p, tiere: [], saat };
    for (let n = 0; n < zahl; n++) { const q = p[Math.floor(h2(saat + n, 5) * p.length)]; if (s.tiere.some((t) => t.platz === q)) continue; s.tiere.push({ ...flieger(q.x, q.y, q.h, q.kurs, 5, h2(saat + n, 41)), gross: 0.95 + h2(n, saat) * 0.12, platz: q, fliegt: false, bis: h2(n, saat + 2) * 3, tun: 'steht', zx: q.x, zy: q.y, rufe: 0 }); }
    return s;
  }
  /** auffliegen zu einem Platz fern vom Störer */
  private weg(s: Schar, q: Kraehe, wo: { x: number; y: number } | null) {
    const frei = s.plaetze.filter((p) => p !== q.platz && !s.tiere.some((t) => t.platz === p) && (!wo || (!p.boden && Math.hypot(p.x - wo.x, p.y - wo.y) > 9))); const p = frei[Math.floor(Math.random() * frei.length)]; if (!p) return;
    q.platz = p; q.fliegt = true; q.bis = 0; if (!q.auf) q.vh = 2.6;
  }
  aktualisieren(b: UmweltBild) {
    const { kx, ky, dt } = b, nacht = this.k.nacht.value > 0.6;
    { const n = 25, i0 = this.suche++ % n, i = Math.floor(kx / ZELLE) + (i0 % 5) - 2, j = Math.floor(ky / ZELLE) + Math.floor(i0 / 5) - 2, name = i + ',' + j; if (!this.scharen.has(name)) { const s = this.gruenden(i, j); if (s !== undefined) this.scharen.set(name, s); }
      if (i0 === 0) for (const k2 of this.scharen.keys()) { const [a, c] = k2.split(',').map(Number); if (!k2.startsWith('p') && Math.hypot((a + 0.5) * ZELLE - kx, (c + 0.5) * ZELLE - ky) > 230) this.scharen.delete(k2); } }
    this.tick -= dt; const wache = this.tick <= 0; if (wache) this.tick = 0.15;
    for (const s of this.scharen.values()) {
      if (!s || Math.hypot(s.x - kx, s.y - ky) > WEIT) continue;
      for (const q of s.tiere) {
        if (!q.fliegt) {
          for (const e of b.knalle) if (Math.hypot(e.x - q.x, e.y - q.y) < 40 * Math.sqrt(e.staerke) && Math.random() < 0.9) this.weg(s, q, e);
          const spur = wache && !q.fliegt && q.platz!.boden ? this.wege.droht(q.x, q.y, 3.5, 2, 22) : null; if (spur) this.weg(s, q, spur);
          if (wache && !q.fliegt) { const n = naechster(b.stoerer, q.x, q.y, 11); if (n && (q.platz!.boden ? n.d < (n.s.art === 'zombie' ? 2 : n.s.art === 'auto' ? 10 : 5 + q.saat * 3) : Math.hypot(n.d, n.s.z - q.h) < 3)) this.weg(s, q, n.s); }
        }
        this.bewegen(s, q, dt, b, nacht); eintragen(q, this.form, this.bild, b, WEIT, 6, 22, this.k.hoehe(q.x, q.y), q.fliegt || q.platz?.boden ? this.schatten : null, 1.45, this.flecken);
      }
    }
    const da = Math.min(1, (0.6 - this.k.nacht.value) / 0.15); if (da > 0) this.kreisen(b, da);
  }
  /** weite Kreise, Ort allein aus der Uhr; nur nach einem Knall weichen sie davon ab. Mit der Nacht werden sie kleiner und sind fort */
  private kreisen(b: UmweltBild, da: number) {
    for (const s of this.kreise) {
      const { o } = s, fern = Math.hypot(o.x - b.kx, o.y - b.ky);
      if (!s.tiere.length || fern > o.weit) { s.schreck = s.unruhe = 0; continue; }
      s.schreck = Math.max(0, s.schreck - b.dt / SCHRECK_DAUER);
      if (b.knalle.some((e) => Math.hypot(e.x - o.x, e.y - o.y) < SCHRECK_WEIT * Math.sqrt(e.staerke))) { if (s.schreck < 0.5) stimmen.kraechzen(o.x, o.y, b, 4); s.schreck = 1; }
      // schnell hoch, langsam zurück
      s.unruhe += (s.schreck - s.unruhe) * Math.min(1, b.dt * (s.schreck > s.unruhe ? 1.6 : 0.5)); s.vor += b.dt * s.unruhe * 7;
      const boden = this.k.hoehe(o.x, o.y), u = s.unruhe;
      s.tiere.forEach((q, n) => {
        const R = o.r + q.saat * o.dr, w = q.saat * 6.28 + n * 1.7 + (b.zeit * 6.5 + s.vor) / R + Math.sin(b.zeit * 0.13 + n) * 0.5, wob = Math.sin(b.zeit * 0.21 + n * 2) * 0.3, W = R * (1 + u * (0.45 + q.saat * 0.7));
        q.x = o.x + Math.cos(w) * W * (1 + wob * 0.4); q.y = o.y + Math.sin(w) * W; q.h = boden + o.h + h2(n, 23) * o.dh + Math.sin(b.zeit * 0.17 + n * 1.7) * 2.5 + u * (3 + 8 * h2(n, 29)); q.kurs = w + Math.PI / 2; q.roll = -0.32 - wob * 0.4; q.neig = -0.26 + u * 0.2; q.kopf = -0.7;
        const gleitet = u < 0.25 && Math.sin(b.zeit * 0.5 + q.saat * 40) > -0.25; q.staerke += ((gleitet ? 0.05 : 0.75) - q.staerke) * Math.min(1, b.dt * 3); q.schlag += b.dt * (3 + u * 1.6); q.gross = o.gross * da; eintragen(q, this.form, this.bild, b, 460, 6, 22, boden, null);
      });
    }
  }
  private bewegen(s: Schar, q: Kraehe, dt: number, b: UmweltBild, nacht: boolean) {
    const p = q.platz!; q.bis -= dt;
    if (q.fliegt) {
      const d = Math.hypot(p.x - q.x, p.y - q.y), dh = p.h - q.h, nah = Math.max(0, 1 - Math.hypot(d, dh) / 5), weit = d > 9;
      steuern(q, p.x, p.y, p.h + (weit ? 5 : Math.min(3.5, d * 0.4)), Math.max(0.9, Math.min(9, d * 1.3)), nah, dt, b.zeit, ART, this.k.hoehe(q.x, q.y));
      if (d < 0.4 && Math.abs(dh) < 0.45) { const f = Math.min(1, dt * 10); q.x += (p.x - q.x) * f; q.y += (p.y - q.y) * f; q.h += (p.h - q.h) * f; if (Math.abs(q.h - p.h) < 0.05) { q.fliegt = false; q.h = p.h; q.vx = q.vy = q.vh = 0; q.bis = 1; q.tun = 'steht'; q.zx = p.x; q.zy = p.y; } }
      return;
    }
    if (q.bis <= 0) {
      const z = Math.random(); q.dreh = 0;
      if (nacht) { q.tun = 'steht'; q.bis = 3; if (p.boden) this.weg(s, q, q); }
      else if (z < 0.16) { q.tun = 'ruft'; q.rufe = 2 + Math.floor(Math.random() * 3); q.bis = q.rufe * 0.55; stimmen.kraechzen(q.x, q.y, b, q.rufe); }
      else if (z < 0.24) this.weg(s, q, null);
      else if (p.boden && z < 0.55) { const a = Math.random() * 6.28, r = 0.5 + Math.random() * 1.3; q.tun = 'huepft'; q.zx = p.x + Math.cos(a) * r; q.zy = p.y + Math.sin(a) * r; q.bis = 3; }
      else if (p.boden && z < 0.8) { q.tun = 'hackt'; q.bis = 0.7 * (1 + Math.floor(Math.random() * 4)); }
      else if (z < 0.88) { q.tun = 'putzt'; q.bis = 1.5; }
      else { q.tun = 'steht'; q.bis = 0.6 + Math.random() * 2; q.dreh = (Math.random() - 0.5) * 2; }
    }
    let kopf = 0, neig = 0.05, schritt = 0, hops = 0, dreh = q.tun === 'steht' ? q.dreh : 0;
    if (q.tun === 'huepft') {
      const dx = q.zx - q.x, dy = q.zy - q.y, d = Math.hypot(dx, dy), a = winkel(Math.atan2(dy, dx) - q.kurs), geht = q.saat < 0.5; q.kurs += Math.max(-5 * dt, Math.min(5 * dt, a)); if (d < 0.08) q.bis = 0;
      const v = (geht ? 0.42 : 1.1) * Math.max(0.1, Math.cos(a)); q.phase += dt * (geht ? v * 4.6 : 2.6); const f = q.phase % 1; hops = geht ? 0 : Math.max(0, Math.sin(f * Math.PI * 2)) * 0.09; const m = geht ? v : hops > 0 ? v * 1.6 : 0; schritt = geht ? 0.06 : 0; q.x += Math.cos(q.kurs) * m * dt; q.y += Math.sin(q.kurs) * m * dt;
    } else if (q.tun === 'hackt') { const f = Math.max(0, Math.sin((q.bis / 0.7) * 6.283)) ** 0.6; kopf = -0.95 - f * 0.55; neig = -0.4 - f * 0.22; }
    else if (q.tun === 'ruft') { const f = Math.max(0, Math.sin((q.bis / 0.55) * 6.283)); kopf = -0.5 + f * 0.25; neig = -0.2 - f * 0.12; }
    else if (q.tun === 'putzt') { kopf = 0.1 + Math.sin(b.zeit * 18) * 0.07; dreh = (q.saat < 0.5 ? 2 : -2) + Math.sin(b.zeit * 3) * 0.2; }
    haltung(q, dt, kopf, neig, nacht ? 0.9 : 0.15, schritt, dreh, q.tun === 'hackt' || q.tun === 'ruft' ? 22 : 9); q.h = p.boden ? this.k.hoehe(q.x, q.y) + hops : p.h;
  }
}
