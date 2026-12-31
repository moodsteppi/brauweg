// Zombie-Mäuse: kleine Rudel zwischen Ritzen am Mauerfuß, Mülleimern und Gebüsch. Wo ein Rudel haust, folgt aus der Lage und dem Befall,
// wann es läuft, aus der Uhr. Sie tun niemandem weh; wer drauftritt oder darüberfährt, zerquetscht sie.
import { befall } from '../umwelt/befall.ts';
import { h2, type UmweltBild, type UmweltKontext } from '../umwelt/typen.ts';
import type { Bodenflecken } from './bodenflecken.ts';
import type { Form } from './formen.ts';
import { stimmen } from './stimmen.ts';
import type { Tiergruppe } from './tiermaterial.ts';
import { hin, kanten, naechster, winkel } from './umgebung.ts';
import { sichtbar } from './vogelflug.ts';
import type { Fahrwege } from './wagen.ts';

const ZELLE = 26, WEIT = 55;
/** Ausgang vor der Mauer oder am Stamm; (ix, iy) liegt dahinter im Verborgenen; r > 0 = Stamm oder Eimer, um den herum sie auftauchen */
interface Loch { x: number; y: number; ix: number; iy: number; r: number }
interface Maus { x: number; y: number; kurs: number; v: number; soll: number; bis: number; tut: 'weg' | 'rennt' | 'wittert' | 'platt'; loch: number; phase: number; gross: number; krank: boolean; auge: boolean; kopf: number; dreh: number; saat: number; angst: number; seit: number; nr: number; /** gerade auf dem Weg aus dem Loch */ raus: boolean; /** schlüpft gerade hinein */ rein: boolean; von: number }
interface Rudel { staemme: number[][]; x: number; y: number; loecher: Loch[]; tiere: Maus[]; ziel: number; warten: number; saat: number; neugierig: number }

export class Maeuse {
  private rudel = new Map<string, Rudel | null>();
  private suche = 0;
  private fleckNr = 0; private reste: { x: number; y: number; r: number; alt: number; g: number }[] = [];
  constructor(private k: UmweltKontext, private bild: Tiergruppe, private form: Form, private flecken: Bodenflecken, private wege: Fahrwege) {}
  get liste() { return [...this.rudel.values()].filter((r): r is Rudel => !!r); }

  private gruenden(i: number, j: number): Rudel | null | undefined {
    const mx = (i + 0.5) * ZELLE, my = (j + 0.5) * ZELLE, b = Math.max(befall(mx, my), befall(mx + 7, my), befall(mx, my + 7));
    if (h2(i * 17 - 5, j * 11 + 9) > 0.2 + b * 0.75 + this.k.nacht.value * 0.25) return null;
    if (this.k.klasse(mx, my) < 0) return undefined;
    return this.einrichten(mx, my, i * 1000 + j);
  }
  /** Ritzen suchen: Mauerfuß, Mülleimer, Baum; zwischen je zweien muss der Weg frei sein */
  einrichten(x: number, y: number, saat: number, zahl = 4 + Math.floor(h2(saat, 3) * 5)): Rudel | null {
    const k = this.k, l: Loch[] = [], zu = (a: number, b: number, ix: number, iy: number, r = 0) => { if (l.length < 4 && k.klasse(a, b) > 0 && l.every((q) => Math.hypot(q.x - a, q.y - b) > 3)) { const z = k.hoehe(a, b) + 0.12, o = l[0]; if (!o || k.welt.strahl(o.x, o.y, a, b, z) >= 1) l.push({ x: a, y: b, ix, iy, r }); } };
    for (const m of k.muelleimer) if (Math.hypot(m[0] - x, m[1] - y) < ZELLE * 0.7) zu(m[0] + 0.45, m[1], m[0], m[1], 0.45);
    for (const e of kanten(k, x, y, ZELLE * 0.6, 2).sort((a, b) => h2(a.ax * 5, a.ay * 5 + saat) - h2(b.ax * 5, b.ay * 5 + saat))) { const t = 0.15 + 0.7 * h2(e.ax * 9, e.by * 9), px = e.ax + (e.bx - e.ax) * t, py = e.ay + (e.by - e.ay) * t; zu(px + e.nx * 0.3, py + e.ny * 0.3, px - e.nx * 0.16, py - e.ny * 0.16); }
    const staemme = k.baeume.filter((m) => Math.abs(m[0] - x) < 22 && Math.abs(m[1] - y) < 22);
    for (const m of staemme) if (Math.abs(m[0] - x) < 14 && Math.abs(m[1] - y) < 14) zu(m[0] + 0.62, m[1], m[0], m[1], 0.62);
    if (l.length < 2) return null;
    const r: Rudel = { staemme, x: l[0].x, y: l[0].y, loecher: l, tiere: [], ziel: 1, warten: h2(saat, 7) * 5, saat, neugierig: 0 };
    for (let n = 0; n < zahl; n++) r.tiere.push({ nr: n, x: l[0].ix, y: l[0].iy, kurs: h2(n, saat) * 6.28, v: 0, soll: 0, bis: 0, tut: 'weg', loch: 0, phase: h2(n, 1), gross: 1.15 + h2(saat + n, 5) * 0.35, krank: h2(saat, n + 9) < 0.45, auge: n === 1, kopf: 0, dreh: 0, saat: h2(saat + n, 13), angst: 0, seit: 0, raus: false, rein: false, von: 0 });
    return r;
  }
  schreck(x: number, y: number, staerke: number, b: UmweltBild) {
    for (const r of this.rudel.values()) if (r) for (const m of r.tiere) { const d = Math.hypot(m.x - x, m.y - y); if (m.tut !== 'weg' && m.tut !== 'platt' && d < 22 * Math.sqrt(staerke)) { m.angst = 3 + Math.random() * 2; m.tut = 'rennt'; m.kurs = Math.atan2(m.y - y, m.x - x) + (Math.random() - 0.5) * 1.8; m.soll = 3 + Math.random(); m.bis = 0.3 + Math.random() * 0.5; stimmen.pfeifen(m.x, m.y, b, true); } }
  }
  aktualisieren(b: UmweltBild) {
    const { kx, ky, dt } = b;
    { const n = 25, s = this.suche++ % n, i = Math.floor(kx / ZELLE) + (s % 5) - 2, j = Math.floor(ky / ZELLE) + Math.floor(s / 5) - 2, name = i + ',' + j;
      if (!this.rudel.has(name)) { const r = this.gruenden(i, j); if (r !== undefined) this.rudel.set(name, r); }
      if (s === 0) for (const k2 of this.rudel.keys()) { const [a, c] = k2.split(',').map(Number); if (!k2.startsWith('p') && Math.hypot((a + 0.5) * ZELLE - kx, (c + 0.5) * ZELLE - ky) > 110) this.rudel.delete(k2); } }
    for (const q of b.knalle) this.schreck(q.x, q.y, q.staerke, b);
    const ich = b.stoerer.find((s) => s.art === 'ich');
    for (const r of this.rudel.values()) {
      if (!r) continue; const d = Math.hypot(r.x - kx, r.y - ky); if (d > WEIT) continue;
      // Rhythmus aus der Uhr: alle paar Sekunden huscht das Rudel zur nächsten Ritze
      r.warten -= dt; if (r.warten <= 0) { const zahl = r.loecher.length; r.ziel = (r.ziel + 1 + Math.floor(h2(Math.floor(b.zeit / 5), r.saat) * (zahl - 1))) % zahl; r.warten = 7 + h2(Math.floor(b.zeit / 5), r.saat + 1) * 9; r.neugierig = Math.random() < 0.5 ? 8 : 0; let n = 0; for (const m of r.tiere) if (m.tut === 'weg') { m.tut = 'rennt'; m.bis = 0; m.seit = -n++ * (0.24 + m.saat * 0.2); const o = r.loecher[m.loch], a = this.spot(m, o); m.kurs = m.dreh = Math.atan2(a.y - o.iy, a.x - o.ix); m.x = o.ix; m.y = o.iy; m.raus = true; m.rein = false; m.von = m.loch; m.loch = r.ziel; } else if (m.tut !== 'platt') m.loch = r.ziel; }
      r.neugierig -= dt; const L = r.loecher[r.ziel]; this.abstand(r, dt);
      for (const m of r.tiere) { this.bewegen(r, m, L, dt, b, ich && r.neugierig > 0 && (ich.tempo ?? 9) < 2.2 && Math.hypot(ich.x - m.x, ich.y - m.y) < 7 ? ich : null); this.zeichnen(m, b); }
    }
    this.resteZeichnen(dt);
  }
  /** eigener Ausgang je Maus: rund um Stamm und Eimer verteilt, an der Mauer alle durch dieselbe Ritze */
  private spot(m: Maus, l: Loch): { x: number; y: number } { if (!l.r) return l; const w = m.nr * 2.4 + 0.4; return { x: l.ix + Math.cos(w) * l.r, y: l.iy + Math.sin(w) * l.r }; }
  /** Rudel bleibt nebeneinander: zu nahe Mäuse schieben sich auseinander, Baumstämme sind im Weg (außer beim Hinein- und Herausschlüpfen) */
  private abstand(r: Rudel, dt: number) {
    const l = r.tiere, frei = (m: Maus) => m.tut !== 'weg' && m.tut !== 'platt' && m.seit >= 0;
    for (let i = 0; i < l.length; i++) {
      const p = l[i]; if (!frei(p)) continue;
      for (let j = i + 1; j < l.length; j++) { const q = l[j]; if (!frei(q)) continue; let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d > 0.2) continue; if (d < 0.01) { dx = Math.cos(p.saat * 6.28); dy = Math.sin(p.saat * 6.28); d = 1; } const s = Math.min(0.2 - Math.min(d, 0.19), dt * 1.4) / 2 / d; p.x -= dx * s; p.y -= dy * s; q.x += dx * s; q.y += dy * s; }
      if (!p.raus) for (const b of r.staemme) { const dx = p.x - b[0], dy = p.y - b[1], d = Math.hypot(dx, dy), z = r.loecher[p.loch]; if (d < 0.5 && d > 0.01 && !(z.r && Math.hypot(z.ix - b[0], z.iy - b[1]) < 0.1)) { p.x += (dx / d) * (0.5 - d); p.y += (dy / d) * (0.5 - d); } }
    }
  }
  private bewegen(r: Rudel, m: Maus, L: Loch, dt: number, b: UmweltBild, ich: { x: number; y: number } | null) {
    if (m.tut === 'weg') return; m.seit += dt;
    if (m.tut === 'platt') { if (m.seit > 25) { m.tut = 'weg'; m.loch = 0; } return; }
    if (m.seit < 0) return; // noch in der Ritze, gleich dran
    m.bis -= dt; m.angst -= dt;
    const ganz = this.wege.darauf(m.x, m.y), n = naechster(b.stoerer, m.x, m.y, 2.2), spur = this.wege.droht(m.x, m.y, 1.9, 1.3, 7);
    if ((ganz && ganz.tempo > 1) || (n && n.s.art !== 'auto' && n.d < 0.19 && (n.s.tempo ?? 1) > 0.6)) { this.zerquetschen(m, b); return; }
    if (spur && m.angst < 0.6) { m.angst = 1.2; m.bis = 0; } else if (n && n.s.art !== 'auto' && n.d < 1.0 && (n.s.tempo ?? (n.s.art === 'zombie' ? 1 : 2)) > 1.6) { m.angst = Math.max(m.angst, 1); if (m.bis > 0.12) m.bis = 0; }
    if (m.raus) { // aus der Ritze ins Freie
      const o = this.spot(m, r.loecher[m.von]); m.dreh = Math.atan2(o.y - m.y, o.x - m.x); m.soll = 1.5; if (Math.hypot(o.x - m.x, o.y - m.y) < 0.12) { m.raus = false; m.bis = 0; }
    } else if (m.bis <= 0) {
      const spot = this.spot(m, L), zx = ich ? ich.x + Math.cos(b.zeit * 1.7 + m.saat * 6.28) * (0.4 + m.saat * 0.7) : spot.x, zy = ich ? ich.y + Math.sin(b.zeit * 1.7 + m.saat * 6.28) * (0.4 + m.saat * 0.7) : spot.y, d = Math.hypot(zx - m.x, zy - m.y);
      if (!ich && Math.hypot(L.ix - m.x, L.iy - m.y) < 0.14) { m.tut = 'weg'; m.v = 0; return; }
      if (!ich && d < 0.3) m.rein = true; if (ich || m.angst > 0) m.rein = false;
      if (m.rein) { m.tut = 'rennt'; m.dreh = Math.atan2(L.iy - m.y, L.ix - m.x); m.soll = 1.5; m.bis = 0.03; } else
      if (m.tut === 'rennt' && m.angst <= 0 && Math.random() < 0.5) { m.tut = 'wittert'; m.soll = 0; m.bis = 0.25 + Math.random() * 1.2; if (Math.random() < 0.3) stimmen.pfeifen(m.x, m.y, b); }
      else {
        let w = Math.atan2(zy - m.y, zx - m.x) + (Math.random() - 0.5) * (d > 1.5 ? 1.3 : 0.5); const vor = spur ?? (n ? n.s : null); if (m.angst > 0 && vor) w = Math.atan2(m.y - vor.y, m.x - vor.x) + (Math.random() - 0.5) * (spur ? 0.4 : 1);
        const v = m.angst > 0 ? 3.2 + Math.random() * 0.9 : 1.3 + Math.random() * 1.3, lang = Math.min(d + 0.05, v * (0.25 + Math.random() * 0.5)), z = this.k.hoehe(m.x, m.y) + 0.12;
        if (this.k.welt.strahl(m.x, m.y, m.x + Math.cos(w) * (lang + 0.12), m.y + Math.sin(w) * (lang + 0.12), z) < 1) { m.bis = 0.05; m.soll = 0; return; }
        m.tut = 'rennt'; m.soll = v; m.bis = lang / v; m.dreh = w;
      }
    }
    if (m.tut === 'rennt') { const a = winkel(m.dreh - m.kurs); m.kurs += Math.max(-16 * dt, Math.min(16 * dt, a)); m.v = hin(m.v, m.soll * Math.max(0.25, Math.cos(a)), dt * 22); m.kopf = hin(m.kopf, -0.08, dt * 10); }
    else { m.v = hin(m.v, 0, dt * 25); m.kopf = hin(m.kopf, 0.42 + Math.sin(b.zeit * 24 + m.saat * 9) * 0.13, dt * 12); }
    m.x += Math.cos(m.kurs) * m.v * dt; m.y += Math.sin(m.kurs) * m.v * dt; m.phase += dt * m.v * 6.5;
  }
  private zerquetschen(m: Maus, b: UmweltBild) { m.tut = 'platt'; m.seit = 0; m.v = 0; stimmen.matsch(m.x, m.y, b); this.reste[this.fleckNr++ % 12] = { x: m.x, y: m.y, r: Math.random() * 6.28, alt: 0, g: 0.24 + Math.random() * 0.1 }; }
  private zeichnen(m: Maus, b: UmweltBild) {
    if (m.tut === 'weg' || m.tut === 'platt' || m.seit < 0) return; const e = Math.hypot(m.x - b.kx, m.y - b.ky, 1); if (e > 45) return; const boden = this.k.hoehe(m.x, m.y); if (e > 2.5 && !sichtbar(b, m.x, m.y, boden, 0.3)) return;
    const lauf = Math.min(1, m.v / 2), zit = m.tut === 'wittert' ? Math.sin(b.zeit * 37 + m.saat * 20) * 0.05 : Math.sin(m.phase * 6.28) * 0.09 * lauf;
    if (e < 20) this.flecken.setzen(m.x, m.y, boden, m.kurs, 0.17 * m.gross, 0.075 * m.gross);
    for (const st of [e < 4.5 ? 'nah' : 'fern', 'schatten'] as const) {
      if (st === 'schatten' && e > 20) continue; const p = this.bild.platz(st); if (!p) continue; const { a, o } = p;
      a[o] = m.x; a[o + 1] = boden + this.form.huefte * m.gross + Math.abs(Math.sin(m.phase * 6.28)) * 0.012 * lauf; a[o + 2] = -m.y; a[o + 3] = m.kurs + zit; a[o + 4] = Math.sin(m.phase * 6.28 + 0.8) * 0.1 * lauf; a[o + 5] = zit * 0.8; a[o + 6] = m.gross; a[o + 7] = this.form.kachel + (m.krank ? 1 : 0);
      a[o + 8] = m.phase % 64; a[o + 9] = 0.016 * lauf; a[o + 10] = m.kopf; a[o + 11] = m.tut === 'wittert' ? Math.sin(b.zeit * 5 + m.saat * 30) * 0.45 : 0; a[o + 12] = m.auge ? 1 : 0; a[o + 13] = 0.12 + 0.3 * lauf; a[o + 14] = 0.1 + 0.2 * lauf; a[o + 15] = 0; a[o + 16] = boden; a[o + 17] = a[o + 18] = a[o + 19] = 0;
    }
  }
  private resteZeichnen(dt: number) {
    for (const f of this.reste) { f.alt += dt; const s = f.g * Math.min(1, f.alt * 9) * Math.min(1, Math.max(0, (22 - f.alt) / 8)); if (s > 0.01) this.flecken.setzen(f.x, f.y, this.k.hoehe(f.x, f.y), f.r, s, s, true); }
  }
}
