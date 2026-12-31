// Kleine Szenen statt Streuung (Niklas, 23.12.: „mehr in Richtung Zombie-Apokalypse“): eine verlassene Kontrollstelle am Bordstein, ein
// geplünderter Laden mit Ware vor der Tür, ein Hauseingang mit stehengelassenem Gepäck, eine Sammelstelle mit Pavillon und eine
// Gedenkstelle mit Kerzen; dazu Aushänge an den Wänden. Jede Szene steht nur an wenigen Orten: die Stadt ist in Zellen geteilt, und nur
// gut jede dritte bekommt eine – wenn sich dort ein passender Platz findet. Alles fest aus der Lage gerechnet (h2), damit zwei Spieler
// dieselbe Ecke sehen. Türen, Gehwegmitten und die Orte in SCHUTZ bleiben frei; nichts steht auf der Fahrbahn, weil dort Autos parken
// können, die man von hier aus nicht sieht (raid-kern/parkplaetze.ts).
import { h2, rauschen, type UmweltKontext } from '../umwelt/typen.ts';
import { DING, ding, type Ding } from './dinge.ts';
import { geschuetzt } from './flecken.ts';
import type { Flaeche } from './ranken.ts';
import type { WandBild } from './waende.ts';

export const SZENE = { kontrolle: 0, laden: 1, eingang: 2, sammel: 3, gedenk: 4 } as const;
/** Kantenlänge einer Zelle (m) und Anteil der Zellen mit Szene */
const ZELLE = 160, ANTEIL = 0.42;
export interface Szene { id: string; typ: number; x: number; y: number }

const zellen = new Map<string, Szene | null>();
function zelle(i: number, j: number): Szene | null {
  const n = `${i},${j}`; if (zellen.has(n)) return zellen.get(n)!;
  let s: Szene | null = null;
  if (h2(i * 13.7 + 3.1, j * 11.3 + 7.9) < ANTEIL) {
    const x = (i + 0.2 + 0.6 * h2(i * 3.3 + 1, j * 9.1)) * ZELLE, y = (j + 0.2 + 0.6 * h2(i * 7.7, j * 2.9 + 5)) * ZELLE;
    if (geschuetzt(x, y) > 0.97) s = { id: n, typ: Math.floor(h2(i * 5.1 + 0.7, j * 7.9 + 2.3) * 4.999), x, y };
  }
  zellen.set(n, s); return s;
}
/** Szenen, deren Mittelpunkt näher als r an (x, y) liegt */
export function szenenNahe(x: number, y: number, r: number): Szene[] {
  const aus: Szene[] = [];
  for (let j = Math.floor((y - r) / ZELLE); j <= Math.floor((y + r) / ZELLE); j++) for (let i = Math.floor((x - r) / ZELLE); i <= Math.floor((x + r) / ZELLE); i++) { const s = zelle(i, j); if (s && Math.hypot(s.x - x, s.y - y) < r) aus.push(s); }
  return aus;
}
/** so weit darf eine Wand-Szene von ihrem Zellpunkt wandern: der Punkt liegt oft mitten im Block oder auf der Straße, mit 34 m blieben am 23.12. fünf von sechs Gedenkstellen aus */
const WAND_R = 60;
const WAND_SZENE = (t: number) => t === SZENE.laden || t === SZENE.eingang || t === SZENE.gedenk;
/** Aushänge: in einzelnen Vierteln viele, dazwischen keine (Tom: „an einzelnen Stellen viel und sonst so fleckig“), um Szenen immer */
const aushangViertel = (x: number, y: number) => rauschen(x + 210, y - 140, 70) > 0.63;
/** soll waendeSammeln diese Wand lesen, obwohl dort nichts wuchert? */
export const wandGewollt = (x: number, y: number) => (aushangViertel(x, y) && geschuetzt(x, y) > 0.97) || szenenNahe(x, y, WAND_R).some((s) => WAND_SZENE(s.typ));

const HART = (k: number) => k === 2 || k === 3 || k === 5 || k === 11 || k === 12 || k === 13 || k === 14;
const GRAS = (k: number) => k === 4 || k === 10;

/** Szenen am Boden (Kontrollstelle, Sammelstelle), deren Mittelpunkt in diesem Feld liegt. Der Platz wird in einer Spirale gesucht. */
export function* bodenSzenen(k: UmweltKontext, x0: number, y0: number, g: number): Generator<void, Ding[]> {
  const aus: Ding[] = [];
  for (const s of szenenNahe(x0 + g / 2, y0 + g / 2, g)) {
    if (s.x < x0 || s.x >= x0 + g || s.y < y0 || s.y >= y0 + g) continue;
    const d = s.typ === SZENE.kontrolle ? yield* kontrollPlatz(k, s) : s.typ === SZENE.sammel ? yield* sammelPlatz(k, s) : null;
    if (d) { aus.push(d); merken(s, d); }
  }
  return aus;
}
function* spirale(r: number, schritt: number): Generator<[number, number] | null> {
  yield [0, 0];
  for (let q = schritt; q <= r; q += schritt) { yield null; const n = Math.ceil((q * 6.28) / schritt); for (let i = 0; i < n; i++) { const w = (i / n) * 6.28; yield [Math.cos(w) * q, Math.sin(w) * q]; } }
}
/** Gehweg am Bordstein, gerade Kante über gut sechs Meter, dahinter bleibt ein Gang frei. Der Gang wird nur bis 1,4 m geprüft:
 * der Rand an den Häusern gilt als „frei“ (nichts soll dort wachsen), und mit 1,9 m fand die Probe am 23.12. in neun Zellen keinen einzigen Platz. */
function* kontrollPlatz(k: UmweltKontext, s: Szene): Generator<void, Ding | null> {
  const K = k.klasse, H = k.hoehe;
  for (const p of spirale(60, 1.5)) {
    if (!p) { yield; continue; }
    const x = s.x + p[0], y = s.y + p[1]; if (K(x, y) !== 2 || k.frei(x, y)) continue;
    // Richtung zur Fahrbahn: die nächste von acht
    let best = 9, dx = 0, dy = 0; for (let w = 0; w < 8; w++) { const cx = Math.cos(w * 0.785), cy = Math.sin(w * 0.785); for (let d = 0.4; d < Math.min(best, 3); d += 0.3) if (K(x + cx * d, y + cy * d) === 1) { best = d; dx = cx; dy = cy; break; } }
    if (best > 3) continue;
    let c = 0.1; while (c < 3.2 && K(x + dx * c, y + dy * c) === 2) c += 0.1; if (c >= 3.2) continue;
    const mx = x + dx * (c - 0.45), my = y + dy * (c - 0.45), tx = -dy, ty = dx, h = H(mx, my);
    const gut = [-2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.2].every((t) => { const ax = mx + tx * t, ay = my + ty * t; return K(ax, ay) === 2 && !k.frei(ax, ay) && K(ax + dx * 0.9, ay + dy * 0.9) === 1 && K(ax - dx * 1.4, ay - dy * 1.4) === 2 && !k.frei(ax - dx * 0.9, ay - dy * 0.9) && Math.abs(H(ax, ay) - h) < 0.25; });
    if (!gut || geschuetzt(mx, my) < 0.97 || k.baeume.some((b) => Math.abs((b[0] - mx) * dx + (b[1] - my) * dy) < 1.4 && Math.abs((b[0] - mx) * tx + (b[1] - my) * ty) < 5)) continue;
    return ding(DING.kontrolle, mx, h, -my, Math.atan2(dx, -dy));
  }
  return null;
}
/** Rasen oder Platz, 7 × 7 m eben und frei, kein Baum näher als 4,5 m */
function* sammelPlatz(k: UmweltKontext, s: Szene): Generator<void, Ding | null> {
  const K = k.klasse, H = k.hoehe;
  for (const p of spirale(45, 3)) {
    if (!p) { yield; continue; }
    const x = s.x + p[0], y = s.y + p[1], kl = K(x, y); if (!(GRAS(kl) || kl === 11) || k.frei(x, y)) continue;
    const h = H(x, y); let gut = true;
    for (let a = -3.5; a <= 3.5 && gut; a += 1.75) for (let c = -3.5; c <= 3.5 && gut; c += 1.75) { const q = K(x + a, y + c); gut = (GRAS(q) || q === 11) && !k.frei(x + a, y + c) && Math.abs(H(x + a, y + c) - h) < 0.3; }
    if (!gut || geschuetzt(x, y) < 0.97 || k.baeume.some((b) => Math.hypot(b[0] - x, b[1] - y) < 4.5)) continue;
    return ding(DING.pavillon, x, h, -y, Math.floor(h2(x * 3, y * 3) * 4) * (Math.PI / 2) + 0.2);
  }
  return null;
}

/** welche Wandstücke eine Szene schon trägt: dieselbe Szene nie zweimal, auch wenn das Stück später neu gebaut wird */
const traeger = new Map<string, string>();
/** wo jede Szene gelandet ist (Daten-Koordinaten): nur zum Nachsehen in Proben und Aufnahmen */
export const gesetzt = new Map<string, { typ: number; x: number; y: number; dreh: number }>();
const merken = (s: Szene, d: Ding) => gesetzt.set(s.id, { typ: s.typ, x: d.x, y: -d.z, dreh: Math.atan2(d.m.elements[8], d.m.elements[10]) });

/** Szenen und Aushänge an einer Wand. Trägt seine Plätze als Löcher ein – deshalb nur einmal je Wandstück rechnen. */
export function wandSzenen(k: UmweltKontext, b: WandBild, f: Flaeche, u0: number, u1: number, name: string): Ding[] {
  const w = b.w, aus: Ding[] = [], dreh = Math.atan2(w.nx, -w.ny), H = k.hoehe; if (w.foto) return aus;
  const wx = (u: number) => w.x0 + w.ux * u, wy = (u: number) => w.y0 + w.uy * u;
  /** draußen davor Gehweg oder Platz, nicht im Haus, nicht auf der Treppe */
  const vorne = (u: number) => { const x = wx(u) + w.nx * 1.2, y = wy(u) + w.ny * 1.2; return HART(k.klasse(x, y)) && !k.frei(x, y) && !k.frei(wx(u) + w.nx * 1.8, wy(u) + w.ny * 1.8); };
  const fuss = (u: number) => H(wx(u) + w.nx * 0.5, wy(u) + w.ny * 0.5);
  const tuerNah = (a: number, e: number) => b.loecher.some((l) => l.tuer && l.u1 > a && l.u0 < e);
  const frei = (u: number, v: number, du: number, dv: number) => { for (let a = -du; a <= du + 1e-6; a += du / 2) for (let c = -dv; c <= dv + 1e-6; c += dv / 2) if (f.sperre(u + a, v + c) > 0) return false; return true; };
  const um = (u0 + u1) / 2, mx = wx(um), my = wy(um);

  for (const s of szenenNahe(mx, my, WAND_R)) {
    if (!WAND_SZENE(s.typ)) continue; const t = traeger.get(s.id); if (t && t !== name) continue;
    const vorher = aus.length;
    if (s.typ === SZENE.laden) { // tief sitzende breite Öffnungen gibt es nur an Läden (Schaufenster, Fachwerk-Ladenzone)
      const l = b.loecher.filter((l) => !l.tuer && !l.zeichen && l.v0 < 1.4 && l.u1 - l.u0 > 1.3 && (l.u0 + l.u1) / 2 >= u0 && (l.u0 + l.u1) / 2 < u1).sort((a, c) => Math.abs((a.u0 + a.u1) / 2 - um) - Math.abs((c.u0 + c.u1) / 2 - um));
      for (const fe of l) {
        const u = (fe.u0 + fe.u1) / 2, br = fe.u1 - fe.u0, ho = fe.v1 - fe.v0, vm = (fe.v0 + fe.v1) / 2, h = fuss(u); if (tuerNah(u - 1.3, u + 1.3) || !vorne(u) || Math.abs(h - w.z0) > 0.8) continue;
        aus.push(ding(h2(u * 3, s.x) < 0.5 ? DING.ware : DING.ware2, wx(u) + w.nx * 0.02, h, -(wy(u) + w.ny * 0.02), dreh));
        const p = f.punkt(u, vm, 0.05); aus.push(ding(DING.bandX, p[0], p[1], p[2], dreh, undefined, Math.min(br, 2.2) * 0.9, ho * 0.85, 1));
        const q = f.punkt(u + br * 0.22, vm + 0.2, 0.06); aus.push(ding(DING.karton, q[0], q[1], q[2], dreh));
        fe.zeichen = true; // keine Bretter darüber (wandDinge), kein Ruß
        for (const n of l) if (n !== fe && Math.abs((n.u0 + n.u1) / 2 - u) < 7 && h2(n.u0, s.y) < 0.6) { const pn = f.punkt((n.u0 + n.u1) / 2, (n.v0 + n.v1) / 2, 0.05); aus.push(ding(DING.bandX, pn[0], pn[1], pn[2], dreh, undefined, Math.min(n.u1 - n.u0, 2.2) * 0.9, (n.v1 - n.v0) * 0.85, 1)); n.zeichen = true; }
        break;
      }
    } else if (s.typ === SZENE.eingang) {
      for (const t of [...w.tueren].sort((a, c) => Math.abs(a.u - um) - Math.abs(c.u - um))) {
        if (t.u < u0 || t.u >= u1) continue; const seite = h2(t.u, s.x) < 0.5 ? 1 : -1, ug = t.u + seite * (t.hb + 1.3), h = fuss(ug);
        if (ug < 0.8 || ug > w.L - 0.8 || b.loecher.some((l) => l.tuer && Math.abs((l.u0 + l.u1) / 2 - t.u) > 0.2 && l.u1 > ug - 1 && l.u0 < ug + 1) || !vorne(ug) || Math.abs(h - w.z0) > 0.6) continue;
        // Gepäck steht mit dem Rücken zur Wand; seine Ausdehnung zeigt von der Tür weg
        aus.push(ding(DING.gepaeck, wx(ug) + w.nx * 0.03, h, -(wy(ug) + w.ny * 0.03), dreh));
        const uz = t.u + seite * (t.hb + 0.5), vz = h - w.z0 + 1.45; if (frei(uz, vz, 0.12, 0.17)) { const p = f.punkt(uz, vz, 0.012); aus.push(ding(DING.zettel, p[0], p[1], p[2], dreh)); b.loecher.push({ u0: uz - 0.15, u1: uz + 0.15, v0: vz - 0.2, v1: vz + 0.2, tuer: false, zeichen: true }); }
        const uk = ug + seite * 1.5, hk = fuss(uk); if (uk > 0.6 && uk < w.L - 0.6 && !tuerNah(uk - 0.5, uk + 0.5) && vorne(uk) && Math.abs(hk - h) < 0.2) aus.push(ding(DING.koffer, wx(uk) + w.nx * 0.55, hk, -(wy(uk) + w.ny * 0.55), dreh + 2.6));
        break;
      }
    } else if (s.typ === SZENE.gedenk) {
      const plaetze: number[] = []; for (let u = Math.max(u0, 1.2); u < Math.min(u1, w.L - 1.2); u += 0.5) plaetze.push(u);
      plaetze.sort((a, c) => Math.abs(a - um) - Math.abs(c - um));
      for (const u of plaetze) { const h = fuss(u), v = h - w.z0; if (Math.abs(v) > 0.4 || tuerNah(u - 1.6, u + 1.6) || !frei(u, v + 0.75, 0.8, 0.45) || !vorne(u)) continue; aus.push(ding(DING.gedenk, wx(u) + w.nx * 0.02, h, -(wy(u) + w.ny * 0.02), dreh)); b.loecher.push({ u0: u - 0.9, u1: u + 0.9, v0: v - 0.2, v1: v + 1.3, tuer: false, zeichen: true }); break; }
    }
    if (aus.length > vorher) { traeger.set(s.id, name); merken(s, aus[vorher]); }
  }

  // Aushänge: zwischen den Fenstern in Augenhöhe, höchstens einer je Stück; um Szenen dichter
  const szeneDa = szenenNahe(mx, my, 45).length > 0, viertel = aushangViertel(mx, my) && geschuetzt(mx, my) > 0.97;
  if (szeneDa || viertel) for (let u = Math.max(u0, 1); u < Math.min(u1, w.L - 1); u += 0.7) {
    const x = wx(u), y = wy(u); if (h2(x * 11 + 2, y * 13 + 5) > (szeneDa ? 0.16 : 0.09)) continue;
    const h = fuss(u), v = h - w.z0 + 1.55; if (Math.abs(h - w.z0) > 1.2 || v + 0.5 > w.hoch || !frei(u, v, 0.7, 0.4) || tuerNah(u - 0.9, u + 0.9) || !vorne(u)) continue;
    const p = f.punkt(u, v, 0.012), a = h2(x * 5, y * 7); aus.push(ding(a < 0.4 ? DING.aushangA : a < 0.7 ? DING.aushangB : DING.aushangC, p[0], p[1], p[2], dreh));
    b.loecher.push({ u0: u - 0.75, u1: u + 0.75, v0: v - 0.45, v1: v + 0.45, tuer: false, zeichen: true }); break;
  }
  return aus;
}
