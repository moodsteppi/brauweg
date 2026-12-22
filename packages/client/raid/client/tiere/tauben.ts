// Stadttauben: Trupps auf Plätzen, Gehwegen und bei Mülleimern. Wo ein Trupp lebt, folgt aus der Lage; ob er gerade unten oder auf der
// Dachkante sitzt, aus der Uhr. Nur das Auffliegen ist örtlich.
import { h2, type Stoerer, type UmweltBild, type UmweltKontext } from '../umwelt/typen.ts';
import type { Bodenflecken } from './bodenflecken.ts';
import type { Form } from './formen.ts';
import { stimmen } from './stimmen.ts';
import type { Tiergruppe } from './tiermaterial.ts';
import { hin, kanten, naechster, weiten, winkel, type Kante } from './umgebung.ts';
import type { Fahrwege } from './wagen.ts';
import { eintragen, flieger, haltung, steuern, type Flieger, type Flugart } from './vogelflug.ts';

const ZELLE = 40, WEIT = 85, BODEN = 0, START = 1, FLUG = 2, SITZT = 3;
const ART: Flugart = { steig: 8.5, reise: 6, gleiten: 0.18, wende: 7, hoch: 4.6 };
interface Taube extends Flieger { was: number; bis: number; tun: 'steht' | 'geht' | 'pickt' | 'gurrt' | 'putzt'; zx: number; zy: number; platz: number; landet: boolean }
interface Trupp { x: number; y: number; r: number; frei: number; dach: number; kante: Kante | null; tiere: Taube[]; ort: 'unten' | 'luft' | 'oben'; seit: number; dauer: number; drehsinn: number; scheu: number; schreck: number; tick: number; ruhe: number }

export class Tauben {
  private trupps = new Map<string, Trupp | null>();
  private suche = 0; uhr = 0;
  /** Sitzhöhe über dem Boden */
  constructor(private k: UmweltKontext, private bild: Tiergruppe, private form: Form, private flecken: Bodenflecken, private wege: Fahrwege) {}
  get liste() { return [...this.trupps.values()].filter((t): t is Trupp => !!t); }

  private gruenden(i: number, j: number): Trupp | null | undefined {
    if (h2(i * 13 + 5, j * 7 - 3) > 0.62) return null;
    const k = this.k, eimer = k.muelleimer.find((m) => Math.floor(m[0] / ZELLE) === i && Math.floor(m[1] / ZELLE) === j);
    for (let v = 0; v < 9; v++) {
      const w = h2(i + v * 31, j - v * 17) * 6.283, x = eimer && v < 3 ? eimer[0] + Math.cos(w) * 2.4 : (i + 0.1 + 0.8 * h2(i * 5 + v, j * 3)) * ZELLE, y = eimer && v < 3 ? eimer[1] + Math.sin(w) * 2.4 : (j + 0.1 + 0.8 * h2(i, j * 5 + v)) * ZELLE, kl = k.klasse(x, y);
      if (kl < 0) return undefined; // Kachel noch nicht da
      if (![2, 3, 7, 11, 12, 13, 14, 4, 10].includes(kl) || k.frei(x, y) || ((kl === 4 || kl === 10) && v < 5)) continue;
      const t = this.trupp(x, y, i * 1000 + j); if (t) return t;
    }
    return null;
  }
  /** Trupp an einem Ort einrichten (auch für Proben) */
  trupp(x: number, y: number, saat: number, zahl = 6 + Math.floor(h2(saat, 3) * 9)): Trupp | null {
    const k = this.k, w = weiten(k, x, y, 14), frei = Math.min(...w); if (frei < 2.6) return null;
    const boden = k.hoehe(x, y); let dach = boden + 7;
    for (let i = 0; i < 12; i++) for (const r of [8, 15]) { const d = k.welt.dachBei(x + Math.cos(i * 0.5236) * r, y + Math.sin(i * 0.5236) * r); if (d) dach = Math.max(dach, d.h + 3); }
    const ka = kanten(k, x, y, 30, 5).filter((e) => e.h > boden + 4 && e.h < boden + 17).sort((a, b) => h2(a.ax * 3, a.ay * 3) - h2(b.ax * 3, b.ay * 3))[0] ?? null;
    const slot = Math.floor(this.uhr / 170 + h2(saat, 11)), oben = !!ka && (this.k.nacht.value > 0.6 || h2(saat, slot) < 0.22);
    const t: Trupp = { x, y, r: Math.min(4.2, frei - 0.7), frei, dach: Math.min(dach, boden + 26), kante: ka, tiere: [], ort: oben ? 'oben' : 'unten', seit: 0, dauer: 40 + h2(saat, 5) * 60, drehsinn: h2(saat, 9) < 0.5 ? -1 : 1, scheu: 4.2 + h2(saat, 8) * 1.8, schreck: 0, tick: h2(saat, 2) * 0.2, ruhe: 0 };
    for (let n = 0; n < zahl; n++) {
      const z = h2(saat * 7 + n, 19), a = h2(saat + n, 23) * 6.283, r = Math.sqrt(h2(saat - n, 29)) * t.r;
      const q: Taube = { ...flieger(x + Math.cos(a) * r, y + Math.sin(a) * r, 0, h2(saat + n, 31) * 6.283, z < 0.5 ? 0 : z < 0.72 ? 1 : z < 0.81 ? 2 : z < 0.9 ? 3 : 4, h2(saat + n, 41)), gross: 0.94 + h2(n, saat) * 0.12, was: BODEN, bis: h2(n, saat + 4) * 1.5, tun: 'steht', zx: 0, zy: 0, platz: n, landet: false };
      if (k.klasse(q.x, q.y) === 1) { const p = this.stelle(t); q.x = p.x; q.y = p.y; }
      q.h = k.hoehe(q.x, q.y); if (oben) { const p = this.sitz(t, q); q.x = p.x; q.y = p.y; q.h = p.h; q.kurs = p.kurs; q.was = SITZT; } t.tiere.push(q);
    }
    return t;
  }
  /** Platz auf der Dachkante: dicht nebeneinander mit Lücken, Blick nach draußen oder längs */
  private sitz(t: Trupp, q: Taube) {
    const e = t.kante!, eng = Math.min(0.34, (e.lang - 0.9) / (t.tiere.length + 1)), a = (0.45 + q.platz * eng + h2(q.platz, e.ax) * eng * 0.45) / e.lang;
    const x = e.ax + (e.bx - e.ax) * a + e.nx * 0.05, y = e.ay + (e.by - e.ay) * a + e.ny * 0.05, aussen = Math.atan2(e.ny, e.nx);
    return { x, y, h: e.h + 0.02, kurs: aussen + (h2(q.platz, 77) - 0.5) * 1.5 + (h2(q.platz, 78) < 0.2 ? Math.PI : 0) };
  }

  /** Platz im Umkreis des Trupps, nie auf der Fahrbahn und nicht unter einem Wagen */
  private stelle(t: Trupp): { x: number; y: number } {
    for (let v = 0; v < 8; v++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * t.r * (1 - v * 0.08), x = t.x + Math.cos(a) * r, y = t.y + Math.sin(a) * r; if (this.k.klasse(x, y) !== 1 && !this.wege.darauf(x, y, 0.4)) return { x, y }; }
    return { x: t.x, y: t.y };
  }
  /** wagen = auf seiner Spur ausweichen: jede Taube quer zur Fahrt weg und die nächsten sofort */
  scheuchen(t: Trupp, wo: { x: number; y: number }, schnell = 1, wagen = false) {
    if (t.ort === 'luft' && t.seit > 0.5) { t.dauer = Math.max(t.dauer, t.seit + 6); return; }
    t.ort = 'luft'; t.seit = 0; t.dauer = 9 + Math.random() * 7; let n = 0;
    for (const q of [...t.tiere].sort((a, b) => Math.hypot(a.x - wo.x, a.y - wo.y) - Math.hypot(b.x - wo.x, b.y - wo.y))) {
      if (q.was === FLUG && !q.landet) continue; q.landet = false;
      if (q.was !== FLUG) { q.was = START; q.bis = (n < 2 ? n * 0.16 : 0.34 + Math.random() * 0.55) / schnell; }
      const eigen = wagen ? this.wege.droht(q.x, q.y, 9, 3, 30) : null, spur = eigen ?? wo; if (eigen && q.was === START) q.bis = Math.min(q.bis, Math.max(0, eigen.in - 1.1));
      const w = Math.atan2(q.y - spur.y, q.x - spur.x) + (Math.random() - 0.5) * (wagen ? 0.4 : 0.9); q.zx = Math.cos(w); q.zy = Math.sin(w); n++;
    }
  }

  aktualisieren(b: UmweltBild) {
    const { kx, ky, dt } = b, k = this.k; this.uhr = b.zeit;
    // reihum eine Zelle je Bild einrichten oder vergessen
    { const R = 2, n = (R * 2 + 1) ** 2, s = this.suche++ % n, i = Math.floor(kx / ZELLE) + (s % (R * 2 + 1)) - R, j = Math.floor(ky / ZELLE) + Math.floor(s / (R * 2 + 1)) - R, name = i + ',' + j;
      if (!this.trupps.has(name)) { const t = this.gruenden(i, j); if (t !== undefined) this.trupps.set(name, t); }
      if (s === 0) for (const k2 of this.trupps.keys()) { const [a, c] = k2.split(',').map(Number); if (!k2.startsWith('p') && Math.hypot((a + 0.5) * ZELLE - kx, (c + 0.5) * ZELLE - ky) > 170) this.trupps.delete(k2); } }
    for (const t of this.trupps.values()) {
      if (!t) continue; const d = Math.hypot(t.x - kx, t.y - ky); if (d > WEIT + 25) continue;
      t.tick -= dt; if (t.tick <= 0) { t.tick = 0.12; this.wachen(t, b.stoerer, 0.12); }
      for (const q of b.knalle) { const e = Math.hypot(q.x - t.x, q.y - t.y); if (e < 45 * Math.sqrt(q.staerke) && t.ort !== 'luft') this.scheuchen(t, q, 1.8); }
      t.seit += dt; this.lenken(t); this.gurren(t, d, b);
      if (t.ort !== 'luft' && d < 40) this.abstand(t, dt);
      for (const q of t.tiere) { this.bewegen(t, q, dt, b); eintragen(q, this.form, this.bild, b, WEIT * 1.6, 4.5, 17, k.hoehe(q.x, q.y), q.was === SITZT ? null : this.bild, 1, this.flecken); }
    }
  }
  /** nicht ineinander stehen: wer sich zu nahe kommt, rückt auseinander */
  private abstand(t: Trupp, dt: number) {
    const l = t.tiere;
    // um stehende Wagen herum: aus dem Umriss schieben und ein neues Ziel suchen
    for (const q of l) { if (q.was !== BODEN) continue; const w = this.wege.darauf(q.x, q.y, 0.15); if (!w || w.tempo >= 1) continue; const dx = q.x - w.x, dy = q.y - w.y, d = Math.hypot(dx, dy) || 1, s = Math.min(0.2, dt * 1.6) / d; q.x += dx * s; q.y += dy * s; if (q.tun === 'geht') { const p = this.stelle(t); q.zx = p.x; q.zy = p.y; } }
    for (let i = 0; i < l.length; i++) { const p = l[i]; if (p.was !== BODEN) continue; for (let j = i + 1; j < l.length; j++) { const q = l[j]; if (q.was !== BODEN) continue; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d > 0.3 || d < 1e-4) continue; const s = Math.min(0.3 - d, dt * 0.35) / 2 / d; p.x -= dx * s; p.y -= dy * s; q.x += dx * s; q.y += dy * s; } }
  }
  private wachen(t: Trupp, st: readonly Stoerer[], dt: number) {
    const oben = t.ort === 'oben', m = oben ? t.tiere[0] : t; t.ruhe -= dt; let nah = 1e9;
    // schneller Wagen auf dem Weg hierher: gut zwei Sekunden vorher hoch, ab 25 m
    const spur = this.wege.droht(t.x, t.y, t.r + 3, 2.2, 25); if (spur) { t.ruhe = 9; if (t.ort === 'unten') { this.scheuchen(t, spur, 1.8, true); return; } }
    for (const s of st) {
      if (s.art === 'auto' && !(s.tempo ?? 0)) continue;
      const d = Math.hypot(s.x - m.x, s.y - m.y) - (oben ? 0 : t.r * 0.45); if (d > 12) continue;
      const r = s.art === 'auto' ? 6 : s.art === 'zombie' ? 2.2 : t.scheu - 1.2 + ((s.tempo ?? 0) > 4 ? 1.6 : 0); nah = Math.min(nah, d);
      if (oben ? Math.hypot(d, s.z - t.kante!.h) < 3 : d < r && t.ort === 'unten') { this.scheuchen(t, s); return; }
    }
    if (nah < 12) t.ruhe = 9;
    // näher kommen macht unruhig: weggehen, bevor sie auffliegen
    if (t.ort === 'unten' && nah < t.scheu + 2.6) for (const q of t.tiere) if (q.was === BODEN && q.tun !== 'geht' && Math.random() < 0.3) { const s = naechster(st, q.x, q.y, 11); if (s) { const w = Math.atan2(q.y - s.s.y, q.x - s.s.x) + (Math.random() - 0.5); this.gehen(t, q, q.x + Math.cos(w) * 1.6, q.y + Math.sin(w) * 1.6); } }
  }
  /** Wechsel zwischen Boden, Luft und Dach */
  private lenken(t: Trupp) {
    const nacht = this.k.nacht.value > 0.6;
    if (t.ort === 'luft') {
      if (t.seit < t.dauer) return;
      const aufsDach = !!t.kante && (nacht || t.ruhe > 0 || Math.random() < 0.55); if (!aufsDach && t.ruhe > 0) { t.dauer += 6; return; }
      t.ort = aufsDach ? 'oben' : 'unten'; t.seit = 0; t.dauer = aufsDach ? 22 + Math.random() * 25 : 60 + Math.random() * 90;
      for (const q of t.tiere) if (q.was === FLUG || q.was === START) { q.was = FLUG; q.landet = false; q.bis = Math.random() * 3.5; const p = this.stelle(t); q.zx = p.x; q.zy = p.y; }
    } else if (t.ort === 'oben' && t.seit > t.dauer && t.ruhe <= 0 && !nacht) this.umziehen(t);
    else if (t.ort === 'unten' && t.kante && (nacht || t.seit > t.dauer * 3)) this.umziehen(t);
  }
  /** ohne Schreck auf und nach kurzer Runde woanders hin */
  private umziehen(t: Trupp) { this.scheuchen(t, { x: t.x + 3, y: t.y }, 0.5); t.dauer = 5; }
  private gehen(t: Trupp, q: Taube, x: number, y: number) { const d = Math.hypot(x - t.x, y - t.y); if (d > t.r) { x = t.x + ((x - t.x) / d) * t.r; y = t.y + ((y - t.y) / d) * t.r; } if (this.k.klasse(x, y) === 1 || this.wege.darauf(x, y, 0.4)) ({ x, y } = this.stelle(t)); q.tun = 'geht'; q.zx = x; q.zy = y; q.bis = 6; }

  private bewegen(t: Trupp, q: Taube, dt: number, b: UmweltBild) {
    q.bis -= dt;
    if (q.was === START && q.bis <= 0) { q.was = FLUG; q.vh = 3.2 + Math.random(); q.vx = q.zx * 2.5; q.vy = q.zy * 2.5; q.staerke = 1; q.bis = 0; stimmen.klatschen(q.x, q.y, b); }
    if (q.was === FLUG) return this.fliegen(t, q, dt);
    let kopf = 0, neig = 0, dick = 0, schritt = 0, dreh = q.dreh;
    if (q.was === SITZT) { // Kante: meist aufgeplustert, sieht sich um, putzt sich
      dick = this.k.nacht.value > 0.6 ? 1 : q.saat; if (q.bis <= 0) { q.bis = 0.7 + Math.random() * 3; q.dreh = (Math.random() - 0.5) * 2.2; q.tun = Math.random() < 0.2 ? 'putzt' : 'steht'; dreh = q.dreh; }
      if (q.tun === 'putzt') { kopf = 0.12 + Math.sin(b.zeit * 22 + q.saat * 9) * 0.07; dreh = (q.saat < 0.5 ? 2.1 : -2.1) + Math.sin(b.zeit * 3) * 0.2; }
    } else {
      if (q.bis <= 0) this.waehlen(t, q);
      if (q.was === START) { kopf = 0.15; neig = -0.12; } // geduckt vor dem Abflug
      else if (q.tun === 'geht') {
        const dx = q.zx - q.x, dy = q.zy - q.y, d = Math.hypot(dx, dy), ziel = Math.atan2(dy, dx), a = winkel(ziel - q.kurs), v = (0.32 + q.saat * 0.2) * Math.max(0.1, Math.cos(a));
        if (d < 0.08) q.bis = 0; q.kurs += Math.max(-4 * dt, Math.min(4 * dt, a)); schritt = 0.035; q.phase += v * dt * 8.6; q.x += Math.cos(q.kurs) * v * dt; q.y += Math.sin(q.kurs) * v * dt; dreh = 0; q.dreh = 0;
      } else if (q.tun === 'pickt') { const s = Math.max(0, Math.sin((q.bis / 0.42) * Math.PI * 2)) ** 0.7; kopf = -1.05 - s * 0.55; neig = -0.42 - s * 0.16; dreh = 0; }
      else if (q.tun === 'gurrt') { dick = 0.9; const s = Math.sin(b.zeit * 5 + q.saat * 6); kopf = -0.35 + s * 0.3; neig = -0.14 + s * 0.1; q.kurs += dt * 1.6 * Math.sign(q.saat - 0.5); schritt = 0.012; q.phase += dt * 2.2; dreh = 0; }
      else if (q.tun === 'putzt') { kopf = 0.12 + Math.sin(b.zeit * 20 + q.saat * 9) * 0.07; dreh = (q.saat < 0.5 ? 2.1 : -2.1) + Math.sin(b.zeit * 3) * 0.2; dick = 0.6; }
      q.h = this.k.hoehe(q.x, q.y);
    }
    haltung(q, dt, kopf, neig, dick, schritt, dreh, q.tun === 'pickt' ? 26 : 9);
  }
  private waehlen(t: Trupp, q: Taube) {
    const z = Math.random(); q.dreh = 0;
    if (z < 0.4) { const a = Math.random() * 6.283, r = 0.4 + Math.random() * 2; this.gehen(t, q, q.x + Math.cos(a) * r, q.y + Math.sin(a) * r); }
    else if (z < 0.78) { q.tun = 'pickt'; q.bis = 0.42 * (2 + Math.floor(Math.random() * 5)); }
    else if (z < 0.84) { q.tun = 'gurrt'; q.bis = 3 + Math.random() * 2; }
    else if (z < 0.9) { q.tun = 'putzt'; q.bis = 1.5 + Math.random() * 2; }
    else { q.tun = 'steht'; q.bis = 0.5 + Math.random() * 1.6; q.dreh = (Math.random() - 0.5) * 1.8; }
  }
  private fliegen(t: Trupp, q: Taube, dt: number) {
    const boden = this.k.hoehe(t.x, t.y); let zx: number, zy: number, zh: number, tempo = 9.5, nah = 0;
    if (t.ort === 'luft' || q.bis > 0) { // Runde: in der freien Mitte hochschrauben, über den Dächern weit kreisen
      const w = Math.atan2(q.y - t.y, q.x - t.x), ueber = q.h > t.dach - 0.5, R = ueber ? 13 + q.saat * 6 : Math.max(1.6, Math.min(t.frei * 0.72, 9)), vor = t.drehsinn * (ueber ? 0.75 : 1.1);
      zx = t.x + Math.cos(w + vor) * R; zy = t.y + Math.sin(w + vor) * R; zh = t.dach + 2 + q.saat * 3.5 + Math.sin(this.uhr * 0.7 + q.saat * 20) * 0.8; tempo = ueber ? 9.5 : Math.min(9, Math.sqrt(16 * R));
    } else {
      let p = { x: q.zx, y: q.zy, h: 0, kurs: q.kurs }; if (t.ort === 'oben') p = this.sitz(t, q); else p.h = this.k.hoehe(p.x, p.y);
      const mitte = Math.hypot(q.x - t.x, q.y - t.y), d = Math.hypot(p.x - q.x, p.y - q.y), dh = p.h - q.h; q.landet = true;
      if (t.ort === 'unten' && mitte > t.frei * 0.8 && q.h < t.dach + 6 && q.h > boden + 2.5) { zx = t.x; zy = t.y; zh = t.dach + 1; tempo = 8; }
      else {
        zx = p.x; zy = p.y; zh = p.h + Math.min(3, d * 0.45); nah = Math.max(0, 1 - Math.hypot(d, dh) / 4); tempo = Math.max(0.8, Math.min(8.5, d * 1.7));
        if (d < 0.3 && Math.abs(dh) < 0.35) { q.x = hin(q.x, p.x, dt * 12); q.y = hin(q.y, p.y, dt * 12); q.h = hin(q.h, p.h, dt * 12); if (Math.abs(q.h - p.h) < 0.04) { q.was = t.ort === 'oben' ? SITZT : BODEN; q.h = p.h; q.bis = 0.5 + Math.random(); q.tun = 'steht'; q.vx = q.vy = q.vh = 0; if (t.ort === 'oben') q.kurs = p.kurs; } }
      }
    }
    steuern(q, zx, zy, zh, tempo, nah, dt, this.uhr, ART, this.k.hoehe(q.x, q.y));
  }
  private gurren(t: Trupp, d: number, b: UmweltBild) { if (d < 14 && t.ort !== 'luft' && Math.random() < b.dt * 0.12) stimmen.gurren(t.x, t.y, b); }
}
