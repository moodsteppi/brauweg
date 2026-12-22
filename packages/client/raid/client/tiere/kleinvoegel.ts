// Spatzen und Amseln: suchen neben einem Baum am Boden und verschwinden bei Störung in seiner Krone; nachts sind sie weg.
import { h2, type UmweltBild, type UmweltKontext } from '../umwelt/typen.ts';
import type { Bodenflecken } from './bodenflecken.ts';
import type { Form } from './formen.ts';
import { stimmen } from './stimmen.ts';
import type { Fahrwege } from './wagen.ts';
import type { Tiergruppe } from './tiermaterial.ts';
import { baumspitze, naechster, weiten, winkel } from './umgebung.ts';
import { eintragen, flieger, haltung, steuern, type Flieger, type Flugart } from './vogelflug.ts';

const ZELLE = 30, WEIT = 48, SPATZ: Flugart = { steig: 15, reise: 13, gleiten: 0.12, wende: 10, hoch: 4 }, AMSEL: Flugart = { steig: 10, reise: 8, gleiten: 0.15, wende: 8, hoch: 3.2 };
interface Klein extends Flieger { wo: 'boden' | 'hin' | 'krone' | 'her'; bis: number; tun: 'steht' | 'huepft' | 'pickt'; zx: number; zy: number; vor: number }
interface Schwarm { x: number; y: number; r: number; bx: number; by: number; bh: number; amsel: boolean; tiere: Klein[]; ruhe: number }

export class Kleinvoegel {
  private schwaerme = new Map<string, Schwarm | null>(); private suche = 0;
  constructor(private k: UmweltKontext, private bild: Tiergruppe, private schatten: Tiergruppe | null, private form: Form, private flecken: Bodenflecken, private wege: Fahrwege) {}
  get liste() { return [...this.schwaerme.values()].filter((s): s is Schwarm => !!s); }
  private gruenden(i: number, j: number): Schwarm | null | undefined {
    if (h2(i * 29 + 3, j * 31 + 5) > 0.5) return null; if (this.k.klasse((i + 0.5) * ZELLE, (j + 0.5) * ZELLE) < 0) return undefined;
    const b = this.k.baeume.filter((q) => Math.floor(q[0] / ZELLE) === i && Math.floor(q[1] / ZELLE) === j); if (!b.length) return null;
    return this.schwarm(b[Math.floor(h2(i, j) * b.length)], i * 1000 + j);
  }
  schwarm(b: number[], saat: number): Schwarm | null {
    const k = this.k, amsel = h2(saat, 17) < 0.42;
    for (let v = 0; v < 8; v++) {
      const a = h2(saat + v, 7) * 6.283, r = 2.4 + h2(saat - v, 9) * 2.6, x = b[0] + Math.cos(a) * r, y = b[1] + Math.sin(a) * r, kl = k.klasse(x, y); if (k.frei(x, y) || !(amsel ? [4, 10] : [2, 4, 10, 11, 7, 3, 12, 13, 14]).includes(kl)) continue; const frei = Math.min(...weiten(k, x, y, 5, 0.2)); if (frei < 1.6) continue;
      const s: Schwarm = { x, y, r: Math.min(2.4, frei - 0.4), bx: b[0], by: b[1], bh: baumspitze(k, b), amsel, tiere: [], ruhe: 0 }, n = amsel ? 1 + Math.floor(h2(saat, 3) * 2) : 4 + Math.floor(h2(saat, 3) * 5);
      for (let i = 0; i < n; i++) { const w = h2(saat + i, 23) * 6.283, q = Math.sqrt(h2(saat - i, 29)) * s.r, px = x + Math.cos(w) * q, py = y + Math.sin(w) * q; s.tiere.push({ ...flieger(px, py, k.hoehe(px, py), w * 3, amsel ? 7 : 6, h2(saat + i, 41)), gross: (amsel ? 1.62 : 0.96) + h2(i, saat) * 0.1, wo: 'boden', bis: h2(i, 5) * 2, tun: 'steht', zx: px, zy: py, vor: h2(i, saat + 7) * 0.35 }); }
      return s;
    }
    return null;
  }
  aktualisieren(b: UmweltBild) {
    const { kx, ky, dt } = b; if (this.k.nacht.value > 0.6) return;
    { const n = 25, i0 = this.suche++ % n, i = Math.floor(kx / ZELLE) + (i0 % 5) - 2, j = Math.floor(ky / ZELLE) + Math.floor(i0 / 5) - 2, name = i + ',' + j; if (!this.schwaerme.has(name)) { const s = this.gruenden(i, j); if (s !== undefined) this.schwaerme.set(name, s); }
      if (i0 === 0) for (const k2 of this.schwaerme.keys()) { const [a, c] = k2.split(',').map(Number); if (!k2.startsWith('p') && Math.hypot((a + 0.5) * ZELLE - kx, (c + 0.5) * ZELLE - ky) > 120) this.schwaerme.delete(k2); } }
    for (const s of this.schwaerme.values()) {
      if (!s) continue; const d = Math.hypot(s.x - kx, s.y - ky); if (d > WEIT) continue; s.ruhe -= dt;
      const st = naechster(b.stoerer, s.x, s.y, 12), schreck = b.knalle.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 40 * Math.sqrt(q.staerke)) || (!!st && st.d < (st.s.art === 'zombie' ? 2.2 : st.s.art === 'auto' ? 10 : s.amsel ? 6 : 4.5)) || !!this.wege.droht(s.x, s.y, s.r + 2.5, 1.8, 22);
      if (schreck) { if (s.ruhe <= 0 && s.tiere.some((q) => q.wo === 'boden')) stimmen.schimpfen(s.x, s.y, b, s.amsel); s.ruhe = 9 + s.tiere[0].saat * 8; for (const q of s.tiere) if (q.wo === 'boden' || q.wo === 'her') { q.wo = 'hin'; q.bis = q.wo === 'hin' ? q.vor : 0; } }
      else if (!s.amsel && d < 16 && Math.random() < dt * 0.35) stimmen.tschilpen(s.x, s.y, b);
      for (const q of s.tiere) { this.bewegen(s, q, dt, b); if (q.wo !== 'krone') eintragen(q, this.form, this.bild, b, WEIT, 7, 7, this.k.hoehe(q.x, q.y), this.schatten, 0.47, this.flecken); }
    }
  }
  private bewegen(s: Schwarm, q: Klein, dt: number, b: UmweltBild) {
    q.bis -= dt; const art = s.amsel ? AMSEL : SPATZ;
    if (q.wo === 'krone') { if (s.ruhe <= 0 && q.bis <= 0) { q.wo = 'her'; const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * s.r; q.zx = s.x + Math.cos(a) * r; q.zy = s.y + Math.sin(a) * r; } return; }
    if (q.wo === 'hin' && q.bis <= 0) { if (!q.auf) q.vh = 2.5; const zh = s.bh - 2.2 - q.saat * 1.6; steuern(q, s.bx + (q.saat - 0.5) * 2, s.by + (q.saat * 7 % 1 - 0.5) * 2, zh, 7, 0, dt, b.zeit, art, this.k.hoehe(q.x, q.y)); if (q.h > zh - 0.8) { q.wo = 'krone'; q.bis = Math.random() * 5; } return; }
    if (q.wo === 'her') { const h = this.k.hoehe(q.zx, q.zy), d = Math.hypot(q.zx - q.x, q.zy - q.y); steuern(q, q.zx, q.zy, h + Math.min(1.5, d * 0.5), Math.max(0.6, Math.min(6, d * 2)), Math.max(0, 1 - Math.hypot(d, q.h - h) / 1.6), dt, b.zeit, art, h); if (d < 0.25 && q.h - h < 0.2) { q.wo = 'boden'; q.tun = 'steht'; q.bis = 0.4; q.vx = q.vy = q.vh = 0; } return; }
    if (q.bis <= 0) { const z = Math.random(); if (z < 0.45) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * s.r; q.zx = s.x + Math.cos(a) * r; q.zy = s.y + Math.sin(a) * r; q.tun = 'huepft'; q.bis = s.amsel ? 0.5 + Math.random() * 0.6 : 0.4 + Math.random() * 0.9; } else if (z < 0.8) { q.tun = 'pickt'; q.bis = 0.26 * (1 + Math.floor(Math.random() * 4)); } else { q.tun = 'steht'; q.bis = 0.3 + Math.random() * (s.amsel ? 2 : 0.9); q.dreh = (Math.random() - 0.5) * 1.8; } }
    let kopf = 0, neig = s.amsel ? 0.1 : 0, hops = 0, schritt = 0;
    if (q.tun === 'huepft') { const dx = q.zx - q.x, dy = q.zy - q.y, d = Math.hypot(dx, dy), a = winkel(Math.atan2(dy, dx) - q.kurs); if (d < 0.06) q.bis = 0; q.kurs += Math.max(-12 * dt, Math.min(12 * dt, a)); q.phase += dt * (s.amsel ? 5 : 4.4); const f = Math.max(0, Math.sin(q.phase * 6.283)), v = s.amsel ? 1.1 : 1.0 * (f > 0 ? 1.4 : 0); if (s.amsel) schritt = 0.022; else hops = f * 0.035; q.x += Math.cos(q.kurs) * v * dt * Math.max(0, Math.cos(a)); q.y += Math.sin(q.kurs) * v * dt * Math.max(0, Math.cos(a)); neig = s.amsel ? -0.1 : 0; }
    else if (q.tun === 'pickt') { const f = Math.max(0, Math.sin((q.bis / 0.26) * 6.283)); kopf = -0.8 - f * 0.6; neig = -0.45 - f * 0.3; }
    haltung(q, dt, kopf, neig, 0.3 * q.saat, schritt, q.tun === 'steht' ? q.dreh : 0, 20); q.h = this.k.hoehe(q.x, q.y) + hops;
  }
}
